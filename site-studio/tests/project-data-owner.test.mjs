// Story 1.7, spec 2: the browser project data's owner (D-4). An in-memory IndexedDB stands in for
// the browser's, in the way project-storage.test.mjs injects adapters; no dependency is added.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoProject } from '../src/projectModel.js';
import { claimProjectData, createIndexedDbAdapter, createProjectPersistence } from '../src/projectStorage.js';

const DB = 'physec-site-studio';
const later = fn => setTimeout(fn, 0);

/** Enough of IndexedDB for the draft store: versions, versionchange and blocked, atomic transactions. */
function createFakeIndexedDB() {
  const databases = new Map();
  const faults = { open: null, write: null };
  function makeTransaction(base, mode) {
    const changes = new Map();
    let pending = 0;
    let finished = false;
    const tx = {
      error: null, oncomplete: null, onerror: null, onabort: null,
      abort() { if (finished) return; finished = true; later(() => tx.onabort?.({ target: tx })); },
      objectStore: () => store,
    };
    const commitSoon = () => later(() => {
      if (finished || pending) return;
      finished = true;
      for (const [key, change] of changes) change.deleted ? base.delete(key) : base.set(key, change.value);
      tx.oncomplete?.({ target: tx });
    });
    function request(run, isWrite) {
      if (finished) throw Object.assign(new Error('The transaction has finished.'), { name: 'TransactionInactiveError' });
      if (isWrite && mode !== 'readwrite') throw Object.assign(new Error('Read-only transaction.'), { name: 'ReadOnlyError' });
      const req = { result: undefined, error: null, onsuccess: null, onerror: null };
      pending++;
      later(() => {
        if (finished) return;
        if (isWrite && faults.write) {
          finished = true;
          req.error = tx.error = faults.write;
          req.onerror?.({ target: req });
          tx.onerror?.({ target: tx });
          tx.onabort?.({ target: tx });
          return;
        }
        req.result = run();
        req.onsuccess?.({ target: req });
        pending--;
        commitSoon();
      });
      return req;
    }
    const current = key => changes.has(key) ? (changes.get(key).deleted ? undefined : changes.get(key).value) : base.get(key);
    const store = {
      get: key => request(() => structuredClone(current(key))),
      put: (value, key) => request(() => { changes.set(key, { value: structuredClone(value) }); return key; }, true),
      delete: key => request(() => { changes.set(key, { deleted: true }); }, true),
    };
    return tx;
  }
  function makeConnection(db) {
    const connection = {
      closed: false, onversionchange: null,
      objectStoreNames: { contains: name => db.stores.has(name) },
      createObjectStore(name) { db.stores.set(name, new Map()); },
      close() {
        connection.closed = true;
        db.connections.delete(connection);
        // As in real IndexedDB, a versioned open reported blocked goes on once the others close.
        if (!db.connections.size && db.waiting.length) for (const resume of db.waiting.splice(0)) later(resume);
      },
      transaction(name, mode = 'readonly') {
        if (connection.closed) throw Object.assign(new Error('The connection is closed.'), { name: 'InvalidStateError' });
        return makeTransaction(db.stores.get(name), mode);
      },
    };
    return connection;
  }
  function open(name, version) {
    const request = { result: undefined, error: null, onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
    later(() => {
      if (faults.open) { request.error = faults.open; request.onerror?.({ target: request }); return; }
      let db = databases.get(name);
      if (!db) { db = { version: 0, stores: new Map(), connections: new Set(), waiting: [] }; databases.set(name, db); }
      const requested = version ?? Math.max(db.version, 1);
      if (requested < db.version) {
        request.error = Object.assign(new Error('The requested version is lower than the existing one.'), { name: 'VersionError' });
        request.onerror?.({ target: request });
        return;
      }
      if (requested > db.version) {
        for (const other of [...db.connections]) other.onversionchange?.({ oldVersion: db.version, newVersion: requested });
        if (db.connections.size) { // reported blocked, then finished once the others close
          request.onblocked?.({ target: request });
          db.waiting.push(() => finishOpen(db, request, requested));
          return;
        }
      }
      finishOpen(db, request, requested);
    });
    return request;
  }
  function finishOpen(db, request, requested) {
    const connection = makeConnection(db);
    request.result = connection;
    if (requested > db.version) {
      const oldVersion = db.version;
      db.version = requested;
      request.onupgradeneeded?.({ oldVersion, newVersion: requested, target: request });
    }
    db.connections.add(connection);
    request.onsuccess?.({ target: request });
  }
  return {
    open,
    faults,
    /** A store as the pre-1.7 code left it, at version 1, with optional keys. */
    seed(entries = {}, version = 1) {
      databases.set(DB, { version, stores: new Map([['drafts', new Map(Object.entries(entries))]]), connections: new Set(), waiting: [] });
    },
    entries: () => Object.fromEntries(databases.get(DB)?.stores.get('drafts') ?? []),
    /** Writes a key at once, outside any transaction, as another tab's committed write would land. */
    poke: (key, value) => { databases.get(DB).stores.get('drafts').set(key, value); },
    version: () => databases.get(DB)?.version,
    openConnections: () => databases.get(DB)?.connections.size ?? 0,
  };
}

function createFakeStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  const storage = {
    throwOnRemove: 0,
    get length() { return items.size; },
    key: index => [...items.keys()][index] ?? null,
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: key => {
      if (storage.throwOnRemove > 0) { storage.throwOnRemove--; throw Object.assign(new Error('Storage is disabled.'), { name: 'SecurityError' }); }
      items.delete(key);
    },
    keys: () => [...items.keys()].sort(),
  };
  return storage;
}

const reviewKeys = {
  'physec-review-owner:project-1:revision-1': 'owner-key-1',
  'physec-review-owner:project-1:revision-2': 'owner-key-2',
};
const otherKeys = { 'site-survey-design:pending:account-a': '{}', 'unrelated': 'kept', 'physec-review-owner': 'kept' };
const draft = name => { const project = createDemoProject(); project.name = name; return project; };

test('a first claim clears an unowned draft and every review owner key, and records the owner', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ current: draft('Before story 1.7') });
  const storage = createFakeStorage({ ...reviewKeys, ...otherKeys });
  assert.deepEqual(await claimProjectData({ accountId: 'account-a', indexedDB, storage }), { cleared: true });
  assert.deepEqual(indexedDB.entries(), { owner: 'account-a' });
  assert.deepEqual(storage.keys(), Object.keys(otherKeys).sort());
  assert.equal(indexedDB.version(), 2);
  assert.equal(indexedDB.openConnections(), 0, 'the claim closes its connection');
});

test('the same account claiming again keeps its draft', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-a', current: draft('A draft') }, 2);
  const storage = createFakeStorage({ ...otherKeys });
  assert.deepEqual(await claimProjectData({ accountId: 'account-a', indexedDB, storage }), { cleared: false });
  assert.equal(indexedDB.entries().owner, 'account-a');
  assert.equal(indexedDB.entries().current.name, 'A draft');
  assert.deepEqual(storage.keys(), Object.keys(otherKeys).sort());
});

test('another account claiming clears the draft and the review keys and becomes the owner', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-a', current: draft('A draft') }, 2);
  const storage = createFakeStorage({ ...reviewKeys, ...otherKeys });
  assert.deepEqual(await claimProjectData({ accountId: 'account-b', indexedDB, storage }), { cleared: true });
  assert.deepEqual(indexedDB.entries(), { owner: 'account-b' });
  assert.deepEqual(storage.keys(), Object.keys(otherKeys).sort());
});

test('an adapter of an account that is no longer the owner writes nothing and reads nothing', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-a', current: draft('A draft') }, 2);
  const stale = createIndexedDbAdapter({ indexedDB, accountId: 'account-a' });
  assert.equal((await stale.read()).name, 'A draft');
  await claimProjectData({ accountId: 'account-b', indexedDB, storage: createFakeStorage() });
  await assert.rejects(stale.write(draft('A written back')), error => error.code === 'project_data_not_owned');
  assert.deepEqual(indexedDB.entries(), { owner: 'account-b' }, 'nothing written');
  assert.equal(await stale.read(), null);
  // Through the app's persistence, the refused write rejects the save (the app shows "Local save failed").
  const persistence = createProjectPersistence(createIndexedDbAdapter({ indexedDB, accountId: 'account-a' }));
  assert.equal(await persistence.load(), null);
  await assert.rejects(persistence.save(draft('Again')), error => error.code === 'project_data_not_owned');
  assert.deepEqual(indexedDB.entries(), { owner: 'account-b' });
});

test('the owner reads and writes its own draft', async () => {
  const indexedDB = createFakeIndexedDB();
  await claimProjectData({ accountId: 'account-b', indexedDB, storage: createFakeStorage() });
  const adapter = createIndexedDbAdapter({ indexedDB, accountId: 'account-b' });
  await adapter.write(draft('B draft'));
  assert.equal((await adapter.read()).name, 'B draft');
  assert.equal(indexedDB.entries().owner, 'account-b');
});

test('without an account id, an owned store reads nothing and refuses writes', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-a', current: draft('A draft') }, 2);
  const adapter = createIndexedDbAdapter({ indexedDB });
  assert.equal(await adapter.read(), null);
  await assert.rejects(adapter.write(draft('Sites write')), error => error.code === 'project_data_not_owned');
  assert.equal(indexedDB.entries().current.name, 'A draft');
});

test('the Sites package (no account id, no owner) reads and writes as before, at version 2', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ current: draft('Sites draft') });
  const adapter = createIndexedDbAdapter({ indexedDB });
  assert.equal((await adapter.read()).name, 'Sites draft');
  await adapter.write(draft('Sites edit'));
  assert.equal((await adapter.read()).name, 'Sites edit');
  assert.deepEqual(Object.keys(indexedDB.entries()), ['current']);
  assert.equal(indexedDB.version(), 2);
  const empty = createFakeIndexedDB();
  assert.equal(await createIndexedDbAdapter({ indexedDB: empty }).read(), undefined);
  assert.equal(empty.version(), 2);
});

test('an IndexedDB open that fails rejects the claim and sweeps nothing', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.faults.open = new Error('Disk unavailable');
  const storage = createFakeStorage({ ...reviewKeys });
  await assert.rejects(claimProjectData({ accountId: 'account-a', indexedDB, storage }), error => error.reason === 'failed');
  assert.equal(storage.keys().length, Object.keys(reviewKeys).length);
});

test('an IndexedDB open blocked by another tab rejects the claim as blocked', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ current: draft('A draft') });
  await new Promise((resolve, reject) => { // a tab that ignores versionchange
    const request = indexedDB.open(DB, 1);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
  await assert.rejects(claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() }), error => error.reason === 'blocked');
  assert.equal(indexedDB.entries().current.name, 'A draft');
});

test('a claim rejected as blocked whose open later succeeds changes nothing and leaves no connection open', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ current: draft('A draft') });
  const holder = await new Promise((resolve, reject) => { // a tab that ignores versionchange
    const request = indexedDB.open(DB, 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await assert.rejects(claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() }), error => error.reason === 'blocked');
  holder.close(); // the blocked open now finishes, after the claim has already rejected
  for (let i = 0; i < 10; i++) await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(indexedDB.version(), 2, 'the late open did complete');
  assert.deepEqual(Object.keys(indexedDB.entries()), ['current']);
  assert.equal(indexedDB.entries().current.name, 'A draft');
  assert.equal(indexedDB.openConnections(), 0);
});

test('a failing transaction rejects the claim and changes nothing', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-a', current: draft('A draft') }, 2);
  indexedDB.faults.write = new Error('Quota exceeded');
  await assert.rejects(claimProjectData({ accountId: 'account-b', indexedDB, storage: createFakeStorage() }), error => error.reason === 'failed');
  assert.equal(indexedDB.entries().owner, 'account-a');
  assert.equal(indexedDB.entries().current.name, 'A draft');
});

test('a localStorage that throws rejects the claim, the removal stays owed, and the next claim by the new owner finishes it (review round 2)', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-a', current: draft('A draft') }, 2);
  const storage = createFakeStorage({ ...reviewKeys, ...otherKeys });
  storage.throwOnRemove = 1;
  await assert.rejects(claimProjectData({ accountId: 'account-b', indexedDB, storage }), error => error.reason === 'failed');
  assert.deepEqual(indexedDB.entries(), { owner: 'account-b', 'review-keys-sweep-owed': true }, 'the owner change and the owed removal had committed');
  assert.ok(storage.keys().some(key => key.startsWith('physec-review-owner:')));
  assert.deepEqual(await claimProjectData({ accountId: 'account-b', indexedDB, storage }), { cleared: false });
  assert.deepEqual(storage.keys(), Object.keys(otherKeys).sort());
  assert.deepEqual(indexedDB.entries(), { owner: 'account-b' }, 'the mark cleared once the keys were gone');
});

test('a localStorage whose reads throw rejects the claim', async () => {
  const storage = { get length() { throw new Error('Storage is disabled.'); }, key() { return null; }, removeItem() {} };
  await assert.rejects(claimProjectData({ accountId: 'account-a', indexedDB: createFakeIndexedDB(), storage }), error => error.reason === 'failed');
});

test('a review key written after a claim survives the same account claiming again, and another account claiming removes it (review round 2, D-4 amended)', async () => {
  const indexedDB = createFakeIndexedDB();
  const storage = createFakeStorage({ ...otherKeys });
  await claimProjectData({ accountId: 'account-b', indexedDB, storage });
  storage.setItem('physec-review-owner:project-1:revision-3', 'owner-key-3');
  assert.deepEqual(await claimProjectData({ accountId: 'account-b', indexedDB, storage }), { cleared: false });
  assert.deepEqual(storage.keys(), [...Object.keys(otherKeys), 'physec-review-owner:project-1:revision-3'].sort());
  assert.deepEqual(indexedDB.entries(), { owner: 'account-b' });
  assert.deepEqual(await claimProjectData({ accountId: 'account-c', indexedDB, storage }), { cleared: true });
  assert.deepEqual(storage.keys(), Object.keys(otherKeys).sort());
  assert.deepEqual(indexedDB.entries(), { owner: 'account-c' });
});

test('with no IndexedDB the claim sweeps the review keys and resolves', async () => {
  const storage = createFakeStorage({ ...reviewKeys, ...otherKeys });
  assert.deepEqual(await claimProjectData({ accountId: 'account-a', indexedDB: undefined, storage }), { cleared: false });
  assert.deepEqual(storage.keys(), Object.keys(otherKeys).sort());
});

test('a claim closes a version 1 connection, and version 1 code cannot open the store again', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ current: draft('Old tab draft') });
  const old = await new Promise((resolve, reject) => { // as the pre-1.7 code opened it
    const request = indexedDB.open(DB, 1);
    request.onsuccess = () => { const db = request.result; db.onversionchange = () => db.close(); resolve(db); };
    request.onerror = () => reject(request.error);
  });
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  assert.equal(old.closed, true);
  assert.throws(() => old.transaction('drafts', 'readwrite'), /closed/);
  const reopen = await new Promise(resolve => {
    const request = indexedDB.open(DB, 1);
    request.onsuccess = () => resolve('opened');
    request.onerror = () => resolve(request.error.name);
  });
  assert.equal(reopen, 'VersionError');
  assert.deepEqual(indexedDB.entries(), { owner: 'account-a' });
});

// Pull request 18, review round 1 (findings 5 to 7).

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setTimeout(resolve, 0)); };
/** A tab of the pre-1.7 code that ignores versionchange, holding the database open at version 1. */
const holdAtVersion1 = indexedDB => new Promise((resolve, reject) => {
  const request = indexedDB.open(DB, 1);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

test('an adapter open rejected as blocked that later succeeds is closed, not kept (review round 1, finding 5)', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ current: draft('A draft') });
  const holder = await holdAtVersion1(indexedDB);
  const adapter = createIndexedDbAdapter({ indexedDB });
  await assert.rejects(adapter.read(), /blocked/);
  holder.close(); // the blocked open now finishes, after its promise has already rejected
  await settle();
  assert.equal(indexedDB.version(), 2, 'the late open did complete');
  assert.equal(indexedDB.openConnections(), 0, 'and its connection was closed');
  // The adapter is still usable: the next read opens afresh.
  assert.equal((await adapter.read()).name, 'A draft');
});

test('closing the adapter lets go of its connection, lets a transaction already started finish, and a later use opens again (review round 1, finding 6)', async () => {
  const indexedDB = createFakeIndexedDB();
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  const adapter = createIndexedDbAdapter({ indexedDB, accountId: 'account-a' });
  await adapter.write(draft('Before closing'));
  assert.equal(indexedDB.openConnections(), 1);
  await adapter.close();
  assert.equal(indexedDB.openConnections(), 0);
  // A write already on its way when the adapter is closed still lands; the open it started is closed after.
  const writing = adapter.write(draft('Written while closing'));
  const closing = adapter.close();
  await writing;
  await closing;
  await settle();
  assert.equal(indexedDB.entries().current.name, 'Written while closing');
  assert.equal(indexedDB.openConnections(), 0);
  // An open still running when the adapter is closed is closed as it completes.
  const fresh = createIndexedDbAdapter({ indexedDB, accountId: 'account-a' });
  const reading = fresh.read();
  await fresh.close();
  assert.equal((await reading).name, 'Written while closing');
  await settle();
  assert.equal(indexedDB.openConnections(), 0);
  assert.equal((await fresh.read()).name, 'Written while closing');
  await fresh.close();
  assert.equal(indexedDB.openConnections(), 0);
});

test('closing the persistence waits for the saves already queued, then lets go of the connection (review round 1, finding 6)', async () => {
  const indexedDB = createFakeIndexedDB();
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  const persistence = createProjectPersistence(createIndexedDbAdapter({ indexedDB, accountId: 'account-a' }));
  await persistence.load();
  const saving = persistence.save(draft('Queued before closing'));
  await persistence.close();
  await saving;
  assert.equal(indexedDB.entries().current.name, 'Queued before closing');
  await settle();
  assert.equal(indexedDB.openConnections(), 0);
});

test('a claim asked again while an earlier open still waits for the other tab is refused as blocked at once, without another open; once the tab lets go, a claim completes (review round 1, finding 7)', async () => {
  const fake = createFakeIndexedDB();
  fake.seed({ current: draft('A draft') });
  let opens = 0;
  const indexedDB = { open: (...args) => { opens += 1; return fake.open(...args); } };
  const holder = await holdAtVersion1(fake);
  const storage = createFakeStorage(reviewKeys);
  await assert.rejects(claimProjectData({ accountId: 'account-a', indexedDB, storage }), error => error.reason === 'blocked');
  assert.equal(opens, 1);
  await assert.rejects(claimProjectData({ accountId: 'account-a', indexedDB, storage }), error => error.reason === 'blocked');
  assert.equal(opens, 1, 'no second open queued behind the waiting one');
  assert.equal(storage.keys().length, 2, 'nothing swept by a refused claim');
  holder.close();
  await settle();
  assert.equal(fake.openConnections(), 0, 'the waiting open finished and was closed unused');
  assert.deepEqual(await claimProjectData({ accountId: 'account-a', indexedDB, storage }), { cleared: true });
  assert.equal(opens, 2);
  assert.deepEqual(fake.entries(), { owner: 'account-a' });
  assert.deepEqual(storage.keys(), []);
});

// Pull request 18, review round 2.

test('a write asked for while a claim of the page runs waits for it, and is saved once the claim records its owner (review round 2)', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-b', current: draft('B draft') }, 2);
  const adapter = createIndexedDbAdapter({ indexedDB, accountId: 'account-a' });
  const claiming = claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  const writing = adapter.write(draft('A written during the claim'));
  assert.deepEqual(await claiming, { cleared: true });
  await writing;
  assert.equal(indexedDB.entries().owner, 'account-a');
  assert.equal(indexedDB.entries().current.name, 'A written during the claim');
});

test('a write asked for while another account claims still waits, and is then refused by the owner check (review round 2)', async () => {
  const indexedDB = createFakeIndexedDB();
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  const adapter = createIndexedDbAdapter({ indexedDB, accountId: 'account-a' });
  const claiming = claimProjectData({ accountId: 'account-b', indexedDB, storage: createFakeStorage() });
  const writing = adapter.write(draft('A written back'));
  await claiming;
  await assert.rejects(writing, error => error.code === 'project_data_not_owned');
  assert.deepEqual(indexedDB.entries(), { owner: 'account-b' });
});

test('claims run in the order asked for, so an earlier account cannot end up the owner after a later one (review round 2)', async () => {
  const indexedDB = createFakeIndexedDB();
  const first = claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  const second = claimProjectData({ accountId: 'account-b', indexedDB, storage: createFakeStorage() });
  await Promise.all([first, second]);
  assert.equal(indexedDB.entries().owner, 'account-b');
});

test("a mounted store is told of a claim for its account with whether it cleared the draft, and not of another account's (review round 2)", async () => {
  const indexedDB = createFakeIndexedDB();
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  const persistence = createProjectPersistence(createIndexedDbAdapter({ indexedDB, accountId: 'account-a' }));
  const heard = [];
  const stop = persistence.onClaimed(claim => heard.push(claim));
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  await claimProjectData({ accountId: 'account-b', indexedDB, storage: createFakeStorage() });
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  assert.deepEqual(heard, [{ accountId: 'account-a', cleared: false }, { accountId: 'account-a', cleared: true }]);
  stop();
  await claimProjectData({ accountId: 'account-b', indexedDB, storage: createFakeStorage() });
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  assert.equal(heard.length, 2, 'nothing heard once stopped');
  // Without an account (the Sites package) nothing is heard. The claim's dispatcher swallows a
  // listener's errors, so the calls are counted, not asserted inside the listener (review round 3).
  const sites = createProjectPersistence(createIndexedDbAdapter({ indexedDB }));
  let sitesHeard = 0;
  assert.equal(typeof sites.onClaimed(() => { sitesHeard += 1; }), 'function');
  await claimProjectData({ accountId: 'account-b', indexedDB, storage: createFakeStorage() });
  await claimProjectData({ accountId: 'account-a', indexedDB, storage: createFakeStorage() });
  assert.equal(sitesHeard, 0, 'an accountless store hears no claim');
});

// Pull request 18, review round 3.

test('the owed mark is cleared only while the claiming account is still the owner: one a newer owner left stays for its claim (review round 3)', async () => {
  const fake = createFakeIndexedDB();
  fake.seed({ owner: 'account-a', current: draft('A draft') }, 2);
  const storage = createFakeStorage({ ...reviewKeys, ...otherKeys });
  const removeItem = storage.removeItem;
  let raced = false;
  storage.removeItem = key => {
    if (!raced) {
      raced = true;
      // Between this claim's two transactions, another tab's claim makes account-c the owner and
      // marks a removal owed of its own, and its own removal then fails (so the mark stays).
      // Accepted by D-4 as amended: a claim that finds a removal owed finishes it, whoever the owner
      // is, so account-c's next claim also removes a key written in the meantime.
      fake.poke('owner', 'account-c');
      fake.poke('review-keys-sweep-owed', true);
    }
    removeItem(key);
  };
  assert.deepEqual(await claimProjectData({ accountId: 'account-b', indexedDB: fake, storage }), { cleared: true });
  assert.deepEqual(fake.entries(), { owner: 'account-c', 'review-keys-sweep-owed': true }, 'the newer owner\'s mark stays');
  // That owner's next claim finishes it.
  storage.setItem('physec-review-owner:project-2:revision-1', 'a key written meanwhile');
  assert.deepEqual(await claimProjectData({ accountId: 'account-c', indexedDB: fake, storage }), { cleared: false });
  assert.deepEqual(fake.entries(), { owner: 'account-c' });
  assert.deepEqual(storage.keys(), Object.keys(otherKeys).sort());
});

test('a claim that cleared the draft is told to the store as its owner transaction commits, even when the removal of the review keys then fails (review round 3)', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-b', current: draft('B draft') }, 2);
  const persistence = createProjectPersistence(createIndexedDbAdapter({ indexedDB, accountId: 'account-a' }));
  const heard = [];
  persistence.onClaimed(claim => heard.push(claim));
  const storage = createFakeStorage({ ...reviewKeys });
  storage.throwOnRemove = 1;
  await assert.rejects(claimProjectData({ accountId: 'account-a', indexedDB, storage }), error => error.reason === 'failed');
  assert.deepEqual(heard, [{ accountId: 'account-a', cleared: true }], 'told of the clear although the claim failed');
  // With the claim finished (failed after its clear), the owner is account-a, so a save lands.
  await persistence.save(draft('A written after the clear'));
  assert.equal(indexedDB.entries().current.name, 'A written after the clear');
  // The claim that finishes the removal is told too, clearing nothing.
  assert.deepEqual(await claimProjectData({ accountId: 'account-a', indexedDB, storage }), { cleared: false });
  assert.deepEqual(heard, [{ accountId: 'account-a', cleared: true }, { accountId: 'account-a', cleared: false }]);
  assert.deepEqual(storage.keys(), []);
});

test('a save asked for while hearing the clear waits for the claim, and lands even though the claim fails (review round 3)', async () => {
  const indexedDB = createFakeIndexedDB();
  indexedDB.seed({ owner: 'account-b', current: draft('B draft') }, 2);
  const persistence = createProjectPersistence(createIndexedDbAdapter({ indexedDB, accountId: 'account-a' }));
  await persistence.load();
  let saving = null;
  const order = [];
  persistence.onClaimed(({ cleared }) => {
    if (!cleared) return;
    saving = persistence.save(draft('A shown when the clear was told'));
    saving.then(() => order.push('saved'), () => order.push('save failed'));
  });
  const storage = createFakeStorage({ ...reviewKeys });
  storage.throwOnRemove = 1;
  const claiming = claimProjectData({ accountId: 'account-a', indexedDB, storage });
  claiming.catch(() => order.push('claim settled'));
  await assert.rejects(claiming, error => error.reason === 'failed');
  assert.ok(saving, 'the store asked for a save on hearing the clear');
  await saving;
  assert.deepEqual(order, ['claim settled', 'saved'], 'the save waited for the claim to finish');
  assert.equal(indexedDB.entries().owner, 'account-a');
  assert.equal(indexedDB.entries().current.name, 'A shown when the clear was told');
});
