import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { createDemoProject, normalizeProject } from './projectModel.js';
import { createProjectHistory, projectHistoryReducer } from './projectHistory.js';

const DATABASE_NAME = 'physec-site-studio';
// Version 2 adds nothing to version 1. Opening it makes a tab still running the pre-1.7 code close
// its connection, and that code's re-open at version 1 then fails, so it can never write again
// (story 1.7, D-4).
export const PROJECT_DATABASE_VERSION = 2;
const DRAFT_KEY = 'current';
// The account id whose project data the `drafts` store holds (story 1.7, D-4). Absent on the Sites
// package's own origin and in data written before story 1.7, which belongs to nobody known.
const OWNER_KEY = 'owner';
// Present (true) while the review owner keys are owed a removal: written in the transaction that
// changes the owner, deleted only once the keys are gone, so a removal that fails or is cut off is
// finished by the next claim, whoever the owner then is (review round 2, D-4 amended 2026-11-30).
const SWEEP_OWED_KEY = 'review-keys-sweep-owed';
// The prefix of the review owner keys `src/reviewClient.js` writes in localStorage.
const REVIEW_OWNER_KEY_PREFIX = 'physec-review-owner:';

function openProjectDatabase(indexedDB, databaseName) {
  const request = indexedDB.open(databaseName, PROJECT_DATABASE_VERSION);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains('drafts')) request.result.createObjectStore('drafts');
  };
  return request;
}

/** A write refused because this browser's project data belongs to another account, or to none. */
export class ProjectDataOwnerError extends Error {
  constructor() {
    // No message of its own: the app shows its existing "Local save failed…" text unchanged.
    super('');
    this.name = 'ProjectDataOwnerError';
    this.code = 'project_data_not_owned';
  }
}

/** A claim that did not complete; `reason` is "blocked" (another tab) or "failed". */
export class ProjectDataClaimError extends Error {
  constructor(reason, cause) {
    super(reason === 'blocked' ? 'Local project storage is blocked by another open tab.' : 'Local project data could not be checked.', { cause });
    this.name = 'ProjectDataClaimError';
    this.reason = reason;
  }
}

// The claims' opens that were reported blocked and are still waiting for the other tab, by IndexedDB
// factory and database name (review round 1). A browser queues a later open of the same database
// behind such an open, silently: it would wait without being reported blocked, and the project page
// would show "Opening the project…" with no way on. So while one waits, a claim is refused as blocked
// at once without opening; once the other tab lets go, the waiting open finishes (and is closed
// unused) and the next claim opens as usual.
const waitingOpens = new WeakMap();
function waitingFor(indexedDB) {
  let names = waitingOpens.get(indexedDB);
  if (!names) { names = new Set(); waitingOpens.set(indexedDB, names); }
  return names;
}

// What this page's claims and stores share, by IndexedDB factory and database name (review round
// 2): `chain`, settled once every claim asked for so far has finished, which a write waits for
// before its owner check; and `listeners`, the mounted stores told of each claim that completes.
const coordination = new WeakMap();
function coordinationFor(indexedDB, databaseName) {
  if (!indexedDB) return null;
  let names = coordination.get(indexedDB);
  if (!names) { names = new Map(); coordination.set(indexedDB, names); }
  let shared = names.get(databaseName);
  if (!shared) { shared = { chain: Promise.resolve(), listeners: new Set() }; names.set(databaseName, shared); }
  return shared;
}

/**
 * The claim's IndexedDB part. One read-write transaction reads the owner and whether a removal of
 * the review owner keys is owed; another owner, or none recorded, has its draft deleted, `accountId`
 * recorded and the removal marked owed, all in that transaction. Then, if a removal is owed (just
 * marked, or left by an earlier claim whose removal failed), `sweep` runs and a second transaction
 * clears the mark. Resolves whether the draft was cleared.
 */
function claimDraftStore(indexedDB, databaseName, accountId, sweep) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (reason, cause) => {
      if (settled) return;
      settled = true;
      reject(new ProjectDataClaimError(reason, cause));
    };
    const waiting = waitingFor(indexedDB);
    if (waiting.has(databaseName)) { fail('blocked'); return; }
    let request;
    try { request = openProjectDatabase(indexedDB, databaseName); } catch (cause) { fail('failed', cause); return; }
    let reportedBlocked = false;
    const stopWaiting = () => { if (reportedBlocked) waiting.delete(databaseName); };
    request.onblocked = () => {
      if (!settled) { reportedBlocked = true; waiting.add(databaseName); }
      fail('blocked');
    };
    request.onerror = () => { stopWaiting(); fail('failed', request.error); };
    request.onsuccess = () => {
      stopWaiting();
      const db = request.result;
      if (settled) { db.close(); return; } // opened only after being reported blocked: not used
      db.onversionchange = () => db.close();
      const finish = cleared => {
        db.close();
        if (settled) return;
        settled = true;
        resolve(cleared);
      };
      const failClosed = cause => { db.close(); fail('failed', cause); };
      let tx;
      try { tx = db.transaction('drafts', 'readwrite'); } catch (cause) { failClosed(cause); return; }
      let cleared = false;
      let owed = false;
      const store = tx.objectStore('drafts');
      const ownerRequest = store.get(OWNER_KEY);
      const owedRequest = store.get(SWEEP_OWED_KEY);
      owedRequest.onsuccess = () => {
        owed = owedRequest.result === true;
        if (ownerRequest.result === accountId) return;
        // Another account's data, or data nobody is recorded for: cleared, and the review owner keys
        // marked owed a removal, in the same transaction that records the new owner.
        cleared = true;
        owed = true;
        store.delete(DRAFT_KEY);
        store.put(accountId, OWNER_KEY);
        store.put(true, SWEEP_OWED_KEY);
      };
      tx.oncomplete = () => {
        if (!owed) { finish(cleared); return; }
        try { sweep(); } catch (cause) { failClosed(cause); return; } // still owed: the next claim removes them
        let done;
        try { done = db.transaction('drafts', 'readwrite'); } catch (cause) { failClosed(cause); return; }
        done.objectStore('drafts').delete(SWEEP_OWED_KEY);
        done.oncomplete = () => finish(cleared);
        done.onerror = () => failClosed(done.error);
        done.onabort = () => failClosed(done.error);
      };
      tx.onerror = () => failClosed(tx.error);
      tx.onabort = () => failClosed(tx.error);
    };
  });
}

function sweepReviewOwnerKeys(storage) {
  if (storage == null) return;
  const keys = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (typeof key === 'string' && key.startsWith(REVIEW_OWNER_KEY_PREFIX)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}

/**
 * Claims this browser's project data for `accountId` (story 1.7, D-4, amended in review round 2 on
 * 2026-11-30). In one read-write transaction on `drafts`: the same owner changes nothing; another
 * owner, or none recorded, has its draft deleted, `accountId` recorded as the owner and a removal of
 * the review owner keys marked owed. Every review owner key in localStorage is removed only while
 * that removal is owed, so the keys survive a claim by the current owner. Resolves `{ cleared }`;
 * rejects with a ProjectDataClaimError when IndexedDB is blocked or fails, or localStorage throws.
 * With no IndexedDB at all there is no owner to compare, and the keys are removed as before.
 * Pending-input entries are never touched.
 *
 * Claims of one database run one after another, in the order asked for, and a draft write waits for
 * every claim asked for before it. A claim that completes is told to the mounted stores (the
 * adapter's `onClaimed`), so a store whose draft it cleared writes its project again (review round 2).
 */
export function claimProjectData({ accountId, indexedDB = globalThis.indexedDB, storage, databaseName = DATABASE_NAME } = {}) {
  if (typeof accountId !== 'string' || accountId === '') return Promise.reject(new TypeError('A claim needs an account id.'));
  const sweep = () => sweepReviewOwnerKeys(storage === undefined ? globalThis.localStorage : storage);
  const shared = coordinationFor(indexedDB, databaseName);
  if (!shared) {
    try { sweep(); } catch (cause) { return Promise.reject(new ProjectDataClaimError('failed', cause)); }
    return Promise.resolve({ cleared: false });
  }
  const run = shared.chain.then(() => claimDraftStore(indexedDB, databaseName, accountId, sweep)).then(cleared => {
    for (const listener of [...shared.listeners]) {
      try { listener({ accountId, cleared }); } catch { /* a store's own trouble never fails the claim */ }
    }
    return { cleared };
  });
  shared.chain = run.then(() => {}, () => {});
  return run;
}

/**
 * One local draft. IndexedDB stores embedded raster/PDF sheets without localStorage limits.
 * With `accountId`, only that account's claimed data is read or written; without one (the Sites
 * package), only data no account owns. A write checks the owner inside its own transaction, so a
 * tab of an account that is no longer the owner cannot write its draft back (story 1.7, D-4).
 */
export function createIndexedDbAdapter({ indexedDB = globalThis.indexedDB, databaseName = DATABASE_NAME, accountId = null } = {}) {
  const expectedOwner = accountId ?? null;
  const ownedHere = owner => (owner ?? null) === expectedOwner;
  let connection;
  function open() {
    if (!indexedDB) return Promise.reject(new Error('This browser does not support local project storage.'));
    if (!connection) {
      let rejected = false;
      const mine = new Promise((resolve, reject) => {
        const request = openProjectDatabase(indexedDB, databaseName);
        request.onerror = () => { rejected = true; reject(request.error || new Error('Could not open local project storage.')); };
        request.onblocked = () => { rejected = true; reject(new Error('Local project storage is blocked by another open tab. Close it and reload.')); };
        request.onsuccess = () => {
          const db = request.result;
          // Opened only after being reported blocked: nothing can use it, so it is closed, not kept
          // (review round 1, as `claimDraftStore` does).
          if (rejected) { db.close(); return; }
          db.onversionchange = () => { db.close(); if (connection === mine) connection = undefined; };
          resolve(db);
        };
      }).catch(error => { if (connection === mine) connection = undefined; throw error; });
      connection = mine;
    }
    return connection;
  }
  // `operation(store, { done, refuse })` issues the requests; `done` sets the result, `refuse`
  // aborts the transaction so that nothing in it is written.
  // The transactions under way, which `close` lets finish before it closes their connection.
  const underWay = new Set();
  function transaction(mode, operation) {
    const running = runTransaction(mode, operation);
    underWay.add(running);
    const forget = () => { underWay.delete(running); };
    running.then(forget, forget);
    return running;
  }
  async function runTransaction(mode, operation) {
    // Opened first, so `close` called meanwhile closes this connection once the transaction is done.
    const opening = open();
    opening.catch(() => {}); // its failure is answered below, once awaited
    // A write waits for the claims this page has asked for, so one made while the page claims the
    // data back is checked against the owner that claim records (review round 2).
    if (mode === 'readwrite') await coordinationFor(indexedDB, databaseName)?.chain;
    const db = await opening;
    return new Promise((resolve, reject) => {
      let result;
      let refusal;
      const tx = db.transaction('drafts', mode);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('Could not access the local project draft.'));
      tx.onabort = () => reject(refusal || tx.error || new Error('The local project save was interrupted.'));
      operation(tx.objectStore('drafts'), {
        done: value => { result = value; },
        refuse: error => { refusal = error; tx.abort(); },
      });
    });
  }
  return {
    read: () => transaction('readonly', (store, { done }) => {
      const owner = store.get(OWNER_KEY);
      const draft = store.get(DRAFT_KEY);
      draft.onsuccess = () => done(ownedHere(owner.result) ? draft.result : null);
    }),
    write: project => transaction('readwrite', (store, { done, refuse }) => {
      const owner = store.get(OWNER_KEY);
      owner.onsuccess = () => {
        if (!ownedHere(owner.result)) { refuse(new ProjectDataOwnerError()); return; }
        const put = store.put(project, DRAFT_KEY);
        put.onsuccess = () => done(put.result);
      };
    }),
    /**
     * Calls `listener` after each claim of this database completes for this adapter's account, with
     * `{ accountId, cleared }`; answers a function that stops it (review round 2).
     */
    onClaimed: listener => {
      const shared = coordinationFor(indexedDB, databaseName);
      if (!shared || expectedOwner === null) return () => {};
      const mine = claim => { if (claim.accountId === expectedOwner) listener(claim); };
      shared.listeners.add(mine);
      return () => { shared.listeners.delete(mine); };
    },
    /**
     * Lets go of the connection (review round 1): transactions already started finish, as closing
     * an IndexedDB connection waits for them; an open still running is closed as it completes. A
     * later read or write opens a new connection.
     */
    close: () => {
      const current = connection;
      connection = undefined;
      if (!current) return Promise.resolve();
      return Promise.allSettled([...underWay]).then(() => current).then(db => db.close(), () => {});
    },
  };
}

/** Serial writes prevent an older, slower save from replacing newer project changes. */
export function createProjectPersistence(adapter = createIndexedDbAdapter()) {
  let loadPromise;
  let writeQueue = Promise.resolve();
  function load() {
    if (!loadPromise) {
      loadPromise = Promise.resolve().then(() => adapter.read()).then(data =>
        data == null ? null : normalizeProject(data, { allowLocalAssets: true }));
    }
    return loadPromise;
  }
  function save(project) {
    let snapshot;
    try { snapshot = normalizeProject(project, { allowLocalAssets: true }); }
    catch (error) { return Promise.reject(error); }
    const next = writeQueue.catch(() => {}).then(async () => {
      await load(); // A failed initial read must never overwrite the unread draft.
      await adapter.write(snapshot);
      return snapshot;
    });
    writeQueue = next;
    return next;
  }
  // Lets go of the adapter's connection once the saves already queued have finished (review round
  // 1); used when the workspace unmounts. A later load or save opens it again.
  function close() {
    return writeQueue.catch(() => {}).then(() => adapter.close?.());
  }
  const onClaimed = listener => adapter.onClaimed?.(listener) ?? (() => {});
  return { load, save, flush: () => writeQueue, close, onClaimed };
}

/**
 * Saves only after restoration has completed. Callers use ordinary immutable
 * setProject updates; ready=false should gate edits until the initial read ends.
 * `accountId` is the signed-in account whose claimed draft this is, or null where there is no
 * server (the Sites package); a write refused for another owner shows the save error.
 */
export function useProjectStore(initial = createDemoProject, { accountId = null } = {}) {
  const [{ project, revisions, past, future }, dispatch] = useReducer(projectHistoryReducer, initial,
    value => createProjectHistory(typeof value === 'function' ? value() : value));
  const setProject = useCallback((update, group = null) => dispatch({ type: 'edit', update, group, time: Date.now() }), []);
  const replaceProject = useCallback(value => dispatch({ type: 'load', history: createProjectHistory(value) }), []);
  const setActiveFloor = useCallback(id => dispatch({ type: 'navigate', id }), []);
  const addRevision = useCallback(revision => dispatch({ type: 'save-revision', revision }), []);
  const removeRevision = useCallback(id => dispatch({ type: 'remove-revision', id }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const [persistence] = useState(() => createProjectPersistence(createIndexedDbAdapter({ accountId })));
  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState('loading');
  const [error, setError] = useState('');
  const [readFailed, setReadFailed] = useState(false);
  const lastSaved = useRef(null);
  const saveSequence = useRef(0);
  // Raised when a claim for this account cleared the stored draft: the project shown is written
  // again without another edit, and shows saved only once that write succeeds (review round 2).
  const [rewrite, setRewrite] = useState(0);

  useEffect(() => {
    let active = true;
    persistence.load().then(stored => {
      if (!active) return;
      if (stored) {
        const history = createProjectHistory(stored);
        lastSaved.current = history;
        dispatch({ type: 'load', history });
      }
      setReady(true);
      setSaveStatus(stored ? 'saved' : 'saving');
    }).catch(cause => {
      if (!active) return;
      setReadFailed(true);
      setError('Could not restore the local draft. ' + (cause?.message || 'Export your current work before reloading.'));
      setSaveStatus('error');
      setReady(true);
    });
    return () => { active = false; };
  }, [persistence]);

  // The workspace unmounting (an in-place sign-out, say) lets go of its IndexedDB connection once its
  // queued saves have finished, so repeated sign-ins do not keep one connection each (review round 1).
  useEffect(() => () => { persistence.close(); }, [persistence]);

  useEffect(() => persistence.onClaimed(({ cleared }) => {
    // Also when the claim cleared nothing but the last save did not land (it was refused, say, while
    // another account owned the data): `lastSaved` is null from a save's start until it succeeds.
    if (!cleared && lastSaved.current !== null) return;
    lastSaved.current = null;
    setRewrite(count => count + 1);
  }), [persistence]);

  useEffect(() => {
    if (!ready || readFailed) return;
    if (project === lastSaved.current?.project && revisions === lastSaved.current?.revisions) {
      setSaveStatus('saved');
      setError('');
      return;
    }
    const sequence = ++saveSequence.current;
    setSaveStatus('saving');
    setError('');
    let active = true;
    const timer = setTimeout(() => {
      // A queued write can supersede the previous disk state, even if the next edit undoes it.
      lastSaved.current = null;
      persistence.save({ ...project, revisions }).then(() => {
        if (!active || sequence !== saveSequence.current) return;
        lastSaved.current = { project, revisions };
        setSaveStatus('saved');
      }).catch(cause => {
        if (!active || sequence !== saveSequence.current) return;
        setError('Local save failed. Export your project to keep changes. ' + (cause?.message || ''));
        setSaveStatus('error');
      });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [project, revisions, ready, readFailed, persistence, rewrite]);

  return {
    project, revisions, setProject, replaceProject, setActiveFloor, addRevision, removeRevision,
    undo, redo, undoTarget: past.at(-1)?.before, redoTarget: future.at(-1)?.after, ready, saveStatus, error,
  };
}
