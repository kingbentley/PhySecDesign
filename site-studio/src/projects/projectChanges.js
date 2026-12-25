// Saving a shared project's buildings and floors from the workspace (story 2.1; AD-5): each addition or rename is one
// operation sent to the project's change route, with an identifier made here and dated by the server's clock.
//
// - A refused save throws `NotSaved`, whose message starts with "not saved:" and says why (standing rule 11); the
//   form keeps what was typed. Nothing is sent again by itself.
// - A change the server did not answer may have been saved. It is kept, and the next save from the same form sends
//   that same request first, which the server answers with its first result, so it is never made twice. When the
//   name was changed meanwhile and the first one turns out to be saved, the new name is saved as a rename of it.
// - A form that was closed never writes again: what it sent without an answer is looked for in the project, and taken
//   into the page when it is there, before the next save from that form. So is a request too old to be sent again.
//
// Every other item is saved by a queue (story 2.2; ../sync/saveQueue.js), which is given its requests and outcomes here.
//
// No message repeats what was typed. The names' rules are the server's own (shared/projectItems.ts).
import { changedItems, cleanItemName, ITEM_NAME_MAX, itemNameField, itemNameKey } from '../../shared/projectItems.ts';
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER, postJson } from '../admin/postJson.js';
import { randomUuid } from '../projectModel.js';
import { createSaveQueue } from '../sync/saveQueue.js';
import { readProject } from './projectsClient.js';

export const CHANGE_URL = '/api/v1/project/change';
/** How long a save may take before it counts as no answer. */
export const CHANGE_TIMEOUT_MS = 15000;
/** How far the computer's two clocks may drift apart before the server's is asked for again. */
const CLOCK_DRIFT_MS = 60000;
/** The first floor of a new building. */
const FIRST_FLOOR_NAME = 'Ground floor';

export const NOT_SAVED = 'not saved:';
export const CHANGE_MESSAGES = {
  empty: 'Enter a name to continue.',
  tooLong: 'Use 80 characters or fewer.',
  hidden: 'Remove the hidden characters from this name.',
  buildingTaken: 'A building already uses this name.',
  floorTaken: 'A floor in this building already uses this name.',
  changed: 'someone else changed this. Reload the page to see the latest.',
  access: 'access changed',
  otherAccount: 'another account is signed in in this browser',
  noAnswer: 'the server did not answer, so this may have been saved. Save again to check: it is not saved twice.',
  // The same, for a person who may no longer edit and so has no form to save from again.
  noAnswerStanding: 'the server did not answer, so this may have been saved. Reload the page to check.',
};

/** `standing` is the message that stays where the form it was for is gone, when that is another one. */
export class NotSaved extends Error {
  constructor(reason, standing = reason) {
    super(`${NOT_SAVED} ${reason}`);
    this.standing = `${NOT_SAVED} ${standing}`;
  }
}
const mayBeSaved = (reason) => new NotSaved(reason, CHANGE_MESSAGES.noAnswerStanding);

const AGAIN = { updating: 'updating', data_newer_than_build: 'data', update_not_completed: 'data' };
const HIDDEN_CHARACTERS = /[\p{Cc}\p{Cs}]/gu;

/** Why a cleaned name is refused, or ''. */
function nameProblem(name) {
  if (itemNameField.safeParse(name).success) return '';
  if ([...name].length > ITEM_NAME_MAX) return CHANGE_MESSAGES.tooLong;
  // What is left without them says which is wrong: something in the name, or that there is nothing to see in it.
  return itemNameField.safeParse(name.replace(HIDDEN_CHARACTERS, '')).success ? CHANGE_MESSAGES.hidden : CHANGE_MESSAGES.empty;
}

/** The form's rules for a name in a shared project, as FloorManager.jsx takes them: the server's. */
export const SHARED_NAME_RULES = {
  clean: cleanItemName,
  same: (a, b) => itemNameKey(a) === itemNameKey(b),
  problem: nameProblem,
  refused: (reason) => `${NOT_SAVED} ${reason}`,
};

/**
 * What a change's reply means:
 * - `{ kind: 'saved', items }`.
 * - `{ kind: 'refused', code, reason }`, with `field` when the server named one, `signedOut: true` for a session that ended,
 *   `notEditor: true` for a person who may no longer edit, `settled: true` when the project's store refused, so that an
 *   earlier sending of the same request was not saved, and `expired: true` when its identifier's time is out of bounds,
 *   which says nothing of an earlier one.
 * - `{ kind: 'unanswered', reason }` for anything after which it may have been saved: no answer, a 5xx, or a reply that is
 *   not the declared one. It has `again` when the server asks for the same request again: 'updating' while it updates, 'data'
 *   while it cannot open the project's data (standing rule 11). That does not say that nothing was saved.
 */
export function changeOutcome(reply, item) {
  const unanswered = { kind: 'unanswered', reason: CHANGE_MESSAGES.noAnswer };
  if (reply === NO_ANSWER) return unanswered;
  if (reply.status >= 200 && reply.status < 300) {
    const parsed = changedItems.safeParse(reply.body);
    return parsed.success ? { kind: 'saved', items: parsed.data } : unanswered;
  }
  const code = reply.body?.error?.code;
  const known = typeof code === 'string' && Object.hasOwn(REFUSALS, code) ? REFUSALS[code].message : null;
  if (known === null || code === 'internal_error') return unanswered;
  // Also an update's refusal, and one for the data's format: the server sends a change with an identifier twice by itself,
  // and one whose first sending was cut off may have been saved though the second is refused so (server/objects/call.ts).
  if (reply.status >= 500) return { kind: 'unanswered', reason: known, ...(Object.hasOwn(AGAIN, code) ? { again: AGAIN[code] } : {}) };
  const expired = code === 'operation_expired' || code === 'operation_from_future';
  const settled = !expired && /^(item|operation)_|^invalid_input$/.test(code);
  if (code === 'item_changed') return { kind: 'refused', code, settled, reason: CHANGE_MESSAGES.changed };
  // The gate's answer to a Viewer, and to a person who is no member any more.
  if (code === 'access_changed') return { kind: 'refused', code, reason: CHANGE_MESSAGES.access, notEditor: true };
  if (code === 'project_not_found') return { kind: 'refused', code, reason: CHANGE_MESSAGES.access };
  if (code === 'account_changed') return { kind: 'refused', code, reason: CHANGE_MESSAGES.otherAccount };
  if (code === 'item_name_taken') return { kind: 'refused', code, settled, reason: item === 'building' ? CHANGE_MESSAGES.buildingTaken : CHANGE_MESSAGES.floorTaken };
  // The server's own words name which limit was met.
  const reason = code === 'item_limit' && typeof reply.body.error.message === 'string' ? reply.body.error.message : known;
  const { field } = reply.body.error;
  return { kind: 'refused', code, settled, expired, reason, ...(typeof field === 'string' ? { field } : {}), ...(code === 'not_signed_in' ? { signedOut: true } : {}) };
}

/**
 * The server's clock, from its time at a reading. The computer's own clock may be wrong, or be set while the page is
 * open, and the page's running time may stop while the computer sleeps: `now()` answers null when the two disagree,
 * and `set` takes a new reading.
 */
export function serverClock(serverTime, { date = () => Date.now(), elapsed = () => performance.now() } = {}) {
  let start;
  const set = (time) => { start = { server: Date.parse(time), date: date(), elapsed: elapsed() }; };
  const running = () => elapsed() - start.elapsed;
  set(serverTime);
  return {
    set,
    now: () => (Math.abs(date() - start.date - running()) > CLOCK_DRIFT_MS ? null : start.server + running()),
    /** The best there is when the server cannot be asked. */
    guess: () => start.server + Math.max(running(), date() - start.date),
  };
}

/** An operation's identifier: the second it was made, by the server's clock, and a random part (shared/accessTokens.ts). */
export const operationIdFor = (time, random = randomUuid()) => `${new Date(time).toISOString().slice(0, 19)}Z.${random}`;

const send = (body) => postJson(fetch, CHANGE_URL, JSON.stringify(body), { timeoutMs: CHANGE_TIMEOUT_MS });

/**
 * Saves the buildings and floors of the project `contents` (the project read's reply) for the account the page shows.
 * An addition resolves to the identifier of the floor to show: the one added, or the new building's first. Each function calls `onSaved` with what the server
 * holds after each operation that was saved, and throws `NotSaved` otherwise; `onSignedOut` hears of an ended session,
 * and `onRole` of the person's role each time the project is read again, null when a save is refused because they may no longer edit. Nothing is
 * sent while `mayEdit()` is false.
 */
export function createItemSaver({ contents, accountId, onSaved, onSignedOut, onRole, mayEdit = () => true, ask = send, look = () => readProject(contents.id), clock = serverClock(contents.serverTime) }) {
  /** Each item as the server last answered it. */
  const held = new Map([...contents.buildings, ...contents.floors].map((item) => [item.id, item]));
  /**
   * What each form left open: `request`, sent and not known to be saved or not, with `closed` once its form was; and
   * `added`, the addition that turned out to be saved while the form asks for another name, which is then its rename.
   */
  const open = new Map();

  /**
   * Reads the project and tells the page the person's role in it, null when there is no such project for them. Answers
   * the reading, with `barred: true` for a person who may save nothing more.
   */
  async function readProjectAgain() {
    const read = await look();
    if (read.kind === 'found') onRole?.(read.project.role);
    if (read.kind === 'notFound') onRole?.(null);
    return { ...read, barred: read.kind === 'notFound' || read.project?.role === 'viewer' };
  }

  async function serverTime() {
    if (clock.now() === null) {
      const read = await readProjectAgain();
      if (read.barred) throw new NotSaved(CHANGE_MESSAGES.access);
      if (read.kind === 'signedOut') {
        onSignedOut?.(read.message);
        throw new NotSaved(read.message);
      }
      if (read.project) clock.set(read.project.serverTime);
    }
    return clock.now() ?? clock.guess();
  }

  function takeIn(items) {
    for (const item of [...items.buildings, ...items.floors]) held.set(item.id, item);
    onSaved(items);
  }

  /**
   * Reads the project for what `change` did, sending nothing: takes the items it names into the page as the server holds
   * them when it had arrived, and answers `{ found }`, whether it had, and `barred` as the reading has it. When the
   * project could not be read, answers `{ unread }`, the reason.
   */
  async function arrived(change) {
    const read = await readProjectAgain();
    if (read.kind !== 'found') {
      if (read.kind === 'signedOut') onSignedOut?.(read.message);
      return { unread: read.kind === 'signedOut' ? read.message : read.kind === 'notFound' ? CHANGE_MESSAGES.access : CHANGE_MESSAGES.noAnswer };
    }
    const named = ({ id }) => id === change.id || id === change.floor?.id;
    const items = { buildings: read.project.buildings.filter(named), floors: read.project.floors.filter(named) };
    const now = [...items.buildings, ...items.floors].find(({ id }) => id === change.id);
    const found = Boolean(now) && (change.action !== 'rename' || now.version > change.version);
    if (found) takeIn(items);
    return { found, barred: read.barred };
  }

  /** Sends `request` ({ change, body }); answers its outcome, with a saved one's items taken in. */
  async function sent(request) {
    if (!mayEdit()) throw new NotSaved(CHANGE_MESSAGES.access);
    const outcome = changeOutcome(await ask(request.body), request.change.item);
    if (outcome.kind === 'saved') takeIn(outcome.items);
    return outcome;
  }

  /** The identifier saved, or the reason thrown. */
  function finished({ change }, outcome) {
    if (outcome.kind === 'saved') return change.id;
    if (outcome.signedOut) onSignedOut?.(outcome.reason);
    if (outcome.notEditor) onRole?.(null);
    throw outcome.kind === 'unanswered' ? mayBeSaved(outcome.reason) : new NotSaved(outcome.reason);
  }

  /** The change to `name` of an item held, from the version held. */
  const renamed = (item, id, name) => ({ action: 'rename', item, id, version: held.get(id).version, name });

  /** Saves `name` from `form`; `make` makes the change, once what the form left open is settled. */
  async function save(form, name, make) {
    const left = open.get(form);
    if (left?.request) {
      const { change } = left.request;
      const outcome = left.closed ? null : await sent(left.request);
      // Refused to a person who may no longer edit, which says nothing of the first sending: it is looked for once.
      const notEditor = Boolean(outcome?.notEditor);
      if (notEditor) onRole?.(null);
      const looks = left.closed || outcome.expired || notEditor;
      // No answer again, or refused before the project's store looked: whether the first was saved is still not known.
      if (!looks && outcome.kind !== 'saved' && !outcome.settled) return finished(left.request, outcome);
      const looked = looks ? await arrived(change) : null;
      if (looked?.unread !== undefined) {
        const own = change.name === name;
        if (notEditor || looked.unread === CHANGE_MESSAGES.access) {
          // Whether the name typed was saved cannot be told; another name typed since was never sent.
          throw new NotSaved(own ? CHANGE_MESSAGES.noAnswerStanding : CHANGE_MESSAGES.access);
        }
        throw own ? mayBeSaved(looked.unread) : new NotSaved(looked.unread);
      }
      const saved = looks ? looked.found : outcome.kind === 'saved';
      open.delete(form);
      if (!looks && change.name === name) return finished(left.request, outcome);
      if (saved && change.action === 'add' && !left.closed) open.set(form, { added: change });
      else if (left.added) open.set(form, { added: left.added });
      if (looks && saved) {
        const now = held.get(change.id);
        // Also when it was added under this name, and renamed by someone else before the page could look.
        if (now.name.value === name || (notEditor && change.action === 'add' && change.name === name)) {
          open.delete(form);
          return change.id;
        }
        // Changed again since by someone else: the name typed was not meant for that one, which the page shows only now.
        const own = now.name.value === change.name && now.version === (change.version ?? 0) + 1;
        if (!own && !(left.closed && change.action === 'add')) throw new NotSaved(CHANGE_MESSAGES.changed);
      }
      if (notEditor || looked?.barred) throw new NotSaved(CHANGE_MESSAGES.access);
    }
    const added = open.get(form)?.added;
    const change = added ? renamed(added.item, added.id, name) : make();
    // A rename that was closed and never arrived, and now the name it has: there is nothing to save.
    if (change.action === 'rename' && held.get(change.id).name.value === name) {
      open.delete(form);
      return change.id;
    }
    const request = { change, body: { projectId: contents.id, accountId, operationId: operationIdFor(await serverTime()), changes: [change] } };
    const outcome = await sent(request);
    if (outcome.kind === 'saved') open.delete(form);
    if (outcome.kind === 'unanswered') open.set(form, { request, added });
    return finished(request, outcome);
  }

  const rename = (item) => async (id, name) => {
    const form = `rename ${id}`;
    // Nothing to save, unless an earlier rename may have been saved.
    if (held.get(id).name.value === name && !open.has(form)) return id;
    return save(form, name, () => renamed(item, id, name));
  };
  return {
    addBuilding: async (name) => {
      const id = await save('add a building', name, () => ({ action: 'add', item: 'building', id: randomUuid(), name, floor: { id: randomUuid(), name: FIRST_FLOOR_NAME } }));
      return [...held.values()].find((item) => item.buildingId === id).id;
    },
    addFloor: (buildingId, name) => save(`add a floor to ${buildingId}`, name, () => ({ action: 'add', item: 'floor', id: randomUuid(), buildingId, name })),
    renameBuilding: rename('building'),
    renameFloor: rename('floor'),
    /** The form was closed or another opened: what it sent is not sent again, and another name is another item. */
    formClosed() {
      for (const [form, { request }] of [...open]) {
        if (request) open.set(form, { request, closed: true });
        else open.delete(form);
      }
    },
  };
}

/**
 * The queue that saves the project's other items (../sync/saveQueue.js), for the project `contents` and the account the
 * page shows. `onSignedOut` and `onRole` are told what `createItemSaver`'s are when a refusal stops the queue.
 * `onSignedOut` may resolve to another line than the reason it was given when the same person turns out to be signed in
 * still (`readAfterRefusal` in main.jsx): the queue then goes on by itself, once, until something is saved again.
 * `onStates` hears how the items not saved stand, and `onPutBack` which are to be shown again, as `createSaveQueue` has it;
 * `later` is its clock.
 */
export function createItemQueue({ contents, accountId, onSignedOut, onRole, onStates, onPutBack, mayEdit, later, ask = send, look = () => readProject(contents.id), clock = serverClock(contents.serverTime) }) {
  async function serverTime() {
    if (clock.now() === null) {
      const read = await look();
      if (read.kind === 'found') clock.set(read.project.serverTime);
    }
    return clock.now() ?? clock.guess();
  }
  let wentOn = false;
  const queue = createSaveQueue({
    items: contents.items,
    mayEdit,
    onStates,
    onPutBack,
    later,
    requestFor: async (change) => ({ projectId: contents.id, accountId, operationId: operationIdFor(await serverTime()), changes: [change] }),
    send: async (request, { item }) => {
      const outcome = changeOutcome(await ask(request), item);
      if (outcome.kind === 'saved') wentOn = false;
      return outcome;
    },
    async onStopped({ code, signedOut, notEditor, reason }) {
      // A project that is not there for this person any more is one they may not edit.
      if (notEditor || code === 'project_not_found') onRole?.(null);
      if (!signedOut) return;
      const line = await onSignedOut?.(reason);
      if (typeof line !== 'string' || line === reason || wentOn) return;
      wentOn = true;
      queue.resume();
    },
  });
  return queue;
}

/** What the workspace is given to save a shared project (App.jsx's `saving`). */
export const ITEM_SAVING = { createSaver: createItemSaver, createQueue: createItemQueue, nameRules: SHARED_NAME_RULES };
