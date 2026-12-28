// Saving a shared project's buildings and floors from the workspace (story 2.1; AD-5): each addition or rename is one
// operation sent to the project's change route, with an identifier made here and dated by the server's clock.
//
// - A refused save throws `NotSaved`, whose message starts with "not saved:" and says why (standing rule 11); the
//   form keeps what was typed. Nothing is sent again by itself.
// - A change the server did not answer may have been saved. It is kept, and the next save from the same form sends
//   that same request first, which the server answers with its first result, so it is never made twice. When the
//   name was changed meanwhile and the first one turns out to be saved, the new name is saved as a rename of it.
// - A form that was closed never writes again: what it sent without an answer is looked for in the project by itself, and
//   taken into the page when it is there (story 2.2, E01-REQ-55). When the project cannot be read it is looked for again
//   after a while, and before the next save from that form. So is a request too old to be sent again.
// - What is being saved, or may have been, is told to the page as the queue's items are (`onStates`).
// - For each item the latest name that the person asked to have saved, and that is not known to be saved, is kept in one
//   record, from before anything is sent (version 6 story 2.3, E03-REQ-11 to 13). What is listed of names, and copied, is
//   those records. One goes when the store is known to have the name, when the person asks for another of the same item or
//   in the same form, or when an Editor's save is refused or found not made for a reason that is not access, which the
//   form then says. When the right to edit is lost every record is marked: it stays, and is sent only when the person
//   chooses it (`sendAgain`), on the version it was made on.
//
// Every other item is saved by a queue (story 2.2; ../sync/saveQueue.js), which is given its requests and outcomes here.
//
// No message repeats what was typed. The names' rules are the server's own (shared/projectItems.ts).
import { changedItems, cleanItemName, ITEM_NAME_MAX, itemNameField, itemNameKey } from '../../shared/projectItems.ts';
import { operationIdAge } from '../../shared/accessTokens.ts';
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER, postJson } from '../admin/postJson.js';
import { joinSessionRead } from '../admin/setupState.js';
import { randomUuid } from '../projectModel.js';
import { whatBecame } from '../sync/arrived.js';
import { noteNoAnswer } from '../sync/connection.js';
import { createSaveQueue } from '../sync/saveQueue.js';
import { SAVING, UNSAVED } from '../sync/saveState.js';
import { REASONS, stopReason } from '../sync/unsavedReasons.js';
import { createWait, waitAfter } from '../sync/waits.js';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';
import { readProject, readProjectFor } from './projectsClient.js';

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

/**
 * `standing` is the message that stays where the form it was for is gone, when that is another one, and `openId` names the
 * item of a change that may have been saved: once its form is closed it is looked for, and told of by `onStates` and
 * `onLooked`.
 */
export class NotSaved extends Error {
  constructor(reason, standing = reason, openId = null) {
    super(`${NOT_SAVED} ${reason}`);
    this.standing = `${NOT_SAVED} ${standing}`;
    this.openId = openId;
  }
}
const mayBeSaved = (reason, { id }) => new NotSaved(reason, CHANGE_MESSAGES.noAnswerStanding, id);
/** What a person who may no longer edit is told of a closed form's change once the project was read for it; null when it is there. */
const LOOKED = { made: null, notMade: REASONS.access, changedFirst: REASONS.changed, madeThenChanged: REASONS.changedSince, changedSince: REASONS.changedSince, deletedSince: REASONS.deletedSince };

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
 *   not the declared one. It has `noAnswer: true` when there was no answer at all, `again` when the server asks for the same request again: 'updating' while it updates, 'data'
 *   while it cannot open the project's data (standing rule 11). That does not say that nothing was saved. It has
 *   `isUnreadable: true` for a whole reply, not a 5xx, that this build cannot read: sending again may bring the same.
 */
export function changeOutcome(reply, item) {
  const unanswered = { kind: 'unanswered', reason: CHANGE_MESSAGES.noAnswer };
  if (reply === NO_ANSWER) return { ...unanswered, noAnswer: true };
  const unreadable = reply.bodyUnreadable ? unanswered : { ...unanswered, isUnreadable: true };
  if (reply.status >= 200 && reply.status < 300) {
    const parsed = changedItems.safeParse(reply.body);
    return parsed.success ? { kind: 'saved', items: parsed.data } : unreadable;
  }
  const code = reply.body?.error?.code;
  const known = typeof code === 'string' && Object.hasOwn(REFUSALS, code) ? REFUSALS[code].message : null;
  if (known === null || code === 'internal_error') return reply.status >= 500 ? unanswered : unreadable;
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

/** Whether the gate's answer says that the person may not edit: a Viewer, a deactivated account, or no member any more. */
const isBarring = (outcome) => Boolean(outcome?.notEditor) || outcome?.code === 'project_not_found';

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

/** Sends a change. A reply whose body did not arrive in time is an answer all the same, one that cannot be read. */
export async function sendChange(body, { fetcher = fetch, timeoutMs = CHANGE_TIMEOUT_MS, loadHeaders } = {}) {
  let answered = null;
  const reply = await postJson(fetcher, CHANGE_URL, JSON.stringify(body), { timeoutMs, loadHeaders, onResponse: ({ status }) => { answered = { status, body: null, bodyUnreadable: true }; } });
  return reply === NO_ANSWER && answered ? answered : reply;
}

/**
 * Saves the buildings and floors of the project `contents` (the project read's reply) for the account the page shows.
 * An addition resolves to the identifier of the floor to show: the one added, or the new building's first. Each function calls `onSaved` with what the server
 * holds after each operation that was saved, and throws `NotSaved` otherwise; `onSignedOut` hears of an ended session,
 * and `onRole` of the person's role each time the project is read again, null when a save is refused because they may no longer edit. Nothing is
 * sent while `mayEdit()` is false.
 *
 * `onStates(rows)` hears of the name of every record (above) each time that changes: rows as `createSaveQueue` has them, with `named`, `{ kind, name, place, buildingId }`, as the name is not on the page.
 * `onLooked(id, reason)` hears what became of a closed form's change to the item `id`: null when it is there as sent, or why
 * it is not. `later` is the clock of what looks for one again, and `onNoAnswer` hears of such a look that got no answer.
 */
export function createItemSaver({ contents, accountId, onSaved, onSignedOut, onRole, onStates, onLooked, mayEdit = () => true, later = (run, ms) => setTimeout(run, ms), ask = sendChange, look = () => readProjectFor(contents.id, accountId), clock = serverClock(contents.serverTime), onNoAnswer = noteNoAnswer }) {
  /** Each item as the server last answered it. */
  const held = new Map([...contents.buildings, ...contents.floors].map((item) => [item.id, item]));
  /**
   * What each form left open: `request`, sent and not known to be saved or not, with `closed` once its form was, and `of`,
   * the key of the record it was sent for; and `added`, the addition that turned out to be saved while the form asks for
   * another name, which is then its rename.
   * A closed one has `looking`, what `arrived` will answer, while the project is read for it, `tries`, how often that failed,
   * and `line`, why it is still not known, `REASONS.mayBeReload` for a project that could not be read; `wait`, before the
   * next reading (waits.js), and `noAnswer` when the last one, which is made again, got no answer.
   */
  const open = new Map();
  /** The requests on their way for the first time, each with `of`, its record's key. */
  const onTheirWay = new Set();
  /** The items that someone else renamed, as a closed form's reading found, since the form in use was opened. */
  const renamedSince = new Set();
  /**
   * The records, by the form that asked, and for an addition whose form has closed by its item: `{ key, change, marked,
   * line, over, note, before }`, `over` being the addition without an answer that the name was typed over, `note` the form's
   * words for a name that was not sent as an earlier one is without an answer, and `before` that one's record. `change` is what would be sent, with the name
   * asked for and the version it was made on; `marked` since the right to edit was lost; `line` why the store refused it
   * when "Save again" sent it, or what a look found that "Save again" may not write over.
   */
  const records = new Map();
  /** How often the right to edit was found lost. */
  let losses = 0;
  let [isLive, isSendingAgain] = [true, false];
  let toldRows = '[]';

  /** The row of `change` (`onStates`): an addition is shown at its building, with the name that was typed. */
  function rowOf(change, state, reason) {
    const floors = [...held.values()].filter((item) => item.buildingId !== undefined);
    const nameOf = (id) => held.get(id)?.name.value ?? '';
    const now = change.action === 'rename' ? nameOf(change.id) : '';
    const buildingId = change.item === 'building' ? change.id : change.buildingId ?? held.get(change.id)?.buildingId;
    const place = change.item === 'building' ? [now] : [nameOf(buildingId), now];
    const floorId = change.item === 'floor' && change.action === 'rename' ? change.id : floors.find((floor) => floor.buildingId === buildingId)?.id;
    return {
      item: change.item, id: change.id, floorId, state, ...(reason ? { reason } : {}),
      named: { kind: change.item === 'building' ? 'Building' : 'Floor', name: change.name, place: place.filter(Boolean).join(' · '), buildingId },
    };
  }

  /** Why a closed form's change is not known. One who may no longer edit may not be able to open the project again either. */
  const lineOf = (line = REASONS.unanswered) => (line === REASONS.mayBeReload && !mayEdit() ? REASONS.mayBeAccess : line);

  /** The right to edit is lost: every record is marked, whatever its requests are doing. */
  function lose() {
    losses += 1;
    for (const record of records.values()) record.marked = true;
  }

  /** The requests without an answer, and those on their way, that are of the item or the form of `record`. */
  const isOfRecord = ({ key, change }) => ({ of, request }) => Boolean(request) && (of === key || request.change.id === change.id);
  const openOf = (record) => [...open.values()].filter(isOfRecord(record));
  const isOnItsWay = (record) => [...onTheirWay].some((request) => isOfRecord(record)({ of: request.of, request }));
  const isBusy = (record) => openOf(record).length > 0 || isOnItsWay(record);
  /** Whether "Save again" would send it. */
  const isOffered = (record) => record.marked && !record.line && !isBusy(record);

  /** The row of a record: "may have been saved" while a request with its name is open. */
  function recordRow(record) {
    const { change, marked, line, note } = record;
    const same = openOf(record).find(({ request }) => request.change.name === change.name);
    let state = UNSAVED;
    let reason = line ?? (same?.closed ? lineOf(same.line) : same ? (marked ? REASONS.mayBeAccess : REASONS.mayBeInForm) : marked ? REASONS.access : note ?? null);
    // On its way, or about to be.
    if (reason === null || (!line && isOnItsWay(record))) [state, reason] = [SAVING, undefined];
    return { ...rowOf(change, state, reason), ...(marked && !line ? { marked: true, ...(isOffered(record) ? { again: true } : {}) } : {}) };
  }

  /** Tells the page how the records stand, when that has changed. */
  function tell() {
    if (!isLive) return;
    if (!mayEdit()) for (const record of records.values()) record.marked = true;
    const rows = [...records.values()].map(recordRow);
    const now = JSON.stringify(rows);
    if (now === toldRows) return;
    toldRows = now;
    onStates?.(rows);
  }

  /** The person asks for a name, from the form `key`: it takes the place of any asked for in that form or of that item. */
  function write(key, change) {
    for (const [other, record] of records) if (record.change.id === change.id) records.delete(other);
    const record = { key, change, marked: !mayEdit(), line: null };
    records.delete(key);
    records.set(key, record);
    return record;
  }

  /**
   * Reads the project and tells the page the person's role in it, null when there is no such project for them. Answers
   * the reading, with `barred: true` for a person who may save nothing more.
   */
  async function readProjectAgain() {
    const read = await look();
    if (read.kind === 'found') onRole?.(read.project.role);
    if (read.kind === 'notFound') onRole?.(null);
    const barred = read.kind === 'notFound' || read.project?.role === 'viewer';
    if (barred) lose();
    return { ...read, barred };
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

  /** Takes in what the store holds, and lets the records go that it is now known to have. */
  function takeIn(items) {
    for (const item of [...items.buildings, ...items.floors]) held.set(item.id, item);
    for (const [key, { change }] of records) {
      const now = held.get(change.id);
      // An addition that is there is saved, also when someone has renamed it since.
      if (now && (change.action === 'add' || now.name.value === change.name)) records.delete(key);
    }
    onSaved(items);
  }

  /**
   * The person's own `change` is saved: a record of a rename of the same item made on the version it was made on goes on
   * the one that this save made, as it would otherwise be refused as someone else's.
   */
  function rebase({ id, version = 0 }) {
    for (const record of records.values()) {
      const { change } = record;
      if (change.id === id && change.action === 'rename' && change.version === version && held.get(id)?.version === version + 1) record.change = { ...change, version: version + 1 };
    }
  }

  /**
   * The addition `first`, sent by the form `key`, turns out to be there: a name asked for in that form since is then its
   * rename, under the rename form's key.
   */
  function renameAdded(key, first) {
    const record = records.get(key);
    // Only a name typed over it in the form that sent it: one from a form opened since is another item (story 2.2).
    if (!record || record.over !== first) return;
    records.delete(key);
    if (held.get(first.id)?.name.value === record.change.name) return;
    const form = `rename ${first.id}`;
    // A record of that item is there already: it was asked for since.
    if (records.has(form)) return;
    records.set(form, { ...record, key: form, change: { action: 'rename', item: first.item, id: first.id, version: held.get(first.id).version, name: record.change.name } });
  }

  /**
   * Reads the project for what `change` did, sending nothing: takes the items it names into the page as the server holds
   * them when it had arrived, and answers `{ found }`, whether it had, and `barred` as the reading has it. When the
   * project could not be read, answers `{ unread, read }`, the reason and the reading. `became` is what `whatBecame` says.
   */
  async function arrived(change) {
    const read = await readProjectAgain();
    if (read.kind !== 'found') {
      if (read.kind === 'signedOut') read.heard = onSignedOut?.(read.message);
      return { unread: read.kind === 'signedOut' ? read.message : read.kind === 'notFound' ? CHANGE_MESSAGES.access : CHANGE_MESSAGES.noAnswer, read, barred: read.barred };
    }
    const named = ({ id }) => id === change.id || id === change.floor?.id;
    const items = { buildings: read.project.buildings.filter(named), floors: read.project.floors.filter(named) };
    const now = [...items.buildings, ...items.floors].find(({ id }) => id === change.id);
    const became = whatBecame(change, now?.version ?? null, now?.name.value === change.name);
    const found = Boolean(now) && became !== 'notMade';
    if (found) takeIn(items);
    if (became === 'made') rebase(change);
    return { found, became, barred: read.barred };
  }

  /**
   * Sends `request` ({ change, body }); answers its outcome, with a saved one's items taken in. Nothing goes where `mayGo()`
   * is false: the right to edit was lost since the person asked, though it may be back.
   */
  async function sent(request, mayGo = () => true) {
    if (!mayEdit() || !mayGo()) {
      lose();
      throw new NotSaved(CHANGE_MESSAGES.access);
    }
    const outcome = changeOutcome(await ask(request.body), request.change.item);
    if (outcome.kind === 'saved') {
      takeIn(outcome.items);
      rebase(request.change);
    }
    if (isBarring(outcome)) lose();
    return outcome;
  }

  /** Makes the request for `change`, of the record `key`, and sends it; answers both. */
  async function sentFirst(change, key, mayGo) {
    const request = { change, of: key };
    onTheirWay.add(request);
    tell();
    try {
      request.body = { projectId: contents.id, accountId, operationId: operationIdFor(await serverTime()), changes: [change] };
      return { request, outcome: await sent(request, mayGo) };
    } finally {
      onTheirWay.delete(request);
    }
  }

  /** The project could not be read for the closed `left`, as `read` says: it stays in the list, and is looked for again. */
  function stillOpen(form, left, read) {
    // Nothing but the person can change these: it waits for `resume`, or for the next form.
    const waits = { signedOut: REASONS.mayBeSignedOut, notFound: REASONS.mayBeNoMember }[read.kind] ?? (read.otherAccount ? REASONS.mayBeOtherAccount : null);
    // A session that must set up two-step verification is told so, and the reading is made again all the same.
    left.line = waits ?? (read.setupRequired ? REASONS.mayBeTwoStep : REASONS.mayBeReload);
    left.wait ??= createWait(later, 'repeat');
    left.wait.drop();
    left.noAnswer = isLive && !waits && Boolean(read.noAnswer);
    if (left.noAnswer) onNoAnswer();
    const again = () => {
      left.wait.after(waitAfter(left.tries ?? 0), () => void lookForClosed(form, left));
      left.tries = (left.tries ?? 0) + 1;
    };
    if (!waits) again();
    // The same person is signed in after all, or it could not be told: no sign-in dialog will say when to go on.
    else if (read.kind === 'signedOut') Promise.resolve(read.heard).then((line) => { if (typeof line === 'string') again(); }, () => {});
  }

  /** What the project says of the closed `left`: one reading at a time, whoever asks. */
  function lookedFor(left) {
    left.looking ??= arrived(left.request.change)
      .catch(() => ({ unread: CHANGE_MESSAGES.noAnswer, read: { kind: 'failed' } }))
      .finally(() => { left.looking = null; });
    return left.looking;
  }

  /** Looks in the project for what a closed form sent, unless that is done already: a save from that form does it too. */
  async function lookForClosed(form, left) {
    if (!isLive || left.looking || open.get(form) !== left) return;
    left.isTaken = false;
    const looked = await lookedFor(left);
    // A save took the reading for its own, or has settled it since.
    if (left.isTaken || open.get(form) !== left) return;
    if (looked.unread !== undefined) stillOpen(form, left, looked.read);
    else {
      const { change } = left.request;
      open.delete(form);
      settleFound(left, looked);
      if (looked.found && looked.became !== 'made' && change.action === 'rename') renamedSince.add(change.id);
      if (isLive) onLooked?.(change.id, LOOKED[looked.became]);
    }
    tell();
  }

  /**
   * A look that finds the item changed by someone else says so of a name asked for on an earlier version, which is never
   * written over theirs: `sent` is what was looked for.
   */
  function noteTheirs(record, sent, looked) {
    if (!looked.found || looked.became === 'made' || record.change.id !== sent.id || record.change.action !== 'rename') return;
    if (record.change.version >= held.get(sent.id).version) return;
    if (record.change.name !== sent.name) record.line = REASONS.changed;
    else if (looked.became !== 'madeThenChanged') record.line = LOOKED[looked.became];
  }

  /** What a look for the closed `left` says of the record it was sent for. */
  function settleFound({ of, request: { change } }, looked) {
    if (looked.found && change.action === 'add') renameAdded(of, change);
    const record = records.get(of);
    if (record) noteTheirs(record, change, looked);
    // Another name asked for since is not settled by this.
    if (!record || record.change.id !== change.id || record.change.name !== change.name) return;
    // An Editor's form that was closed and did not get its name saved: the record goes (E01-REQ-55).
    if (!record.marked) records.delete(of);
    else if (looked.became === 'madeThenChanged') records.delete(of);
  }

  /** The identifier saved, or the reason thrown. */
  function finished({ change }, outcome) {
    if (outcome.kind === 'saved') return change.id;
    if (outcome.signedOut) onSignedOut?.(outcome.reason);
    if (isBarring(outcome)) onRole?.(null);
    throw outcome.kind === 'unanswered' ? mayBeSaved(outcome.reason, change) : new NotSaved(outcome.reason);
  }

  /** The change to `name` of an item held, from the version held. */
  const renamed = (item, id, name) => ({ action: 'rename', item, id, version: held.get(id).version, name });

  /**
   * Saves `name` from `form`; `make` makes the change, once what the form left open is settled. The record of what was
   * asked is written first, and goes again where the form says why it is not saved and access is not the reason.
   */
  async function save(form, name, make) {
    const left = open.get(form);
    const before = records.get(form);
    const change = left?.request && left.request.change.name === name ? left.request.change : left?.added ? renamed(left.added.item, left.added.id, name) : make();
    const record = write(form, change);
    if (left?.request && !left.closed && change.action === 'add' && change !== left.request.change) record.over = left.request.change;
    try {
      const id = await saveName(form, name, record, make);
      if (records.get(form) === record) records.delete(form);
      return id;
    } catch (error) {
      if (!mayEdit()) record.marked = true;
      const still = open.get(form)?.request;
      if (records.get(form) === record && !record.marked && still?.change.name !== record.change.name) {
        // Not sent, as an earlier one is still without an answer: nothing has refused it, so it stays.
        if (still && before?.change === still.change) Object.assign(record, { note: error.message, before });
        else records.delete(form);
      }
      throw error;
    } finally {
      tell();
    }
  }

  async function saveName(form, name, record, make) {
    const left = open.get(form);
    if (left?.request) {
      const { change } = left.request;
      if (!left.closed) left.of = form;
      const outcome = left.closed ? null : await sent(left.request);
      // Refused to a person who may no longer edit, which says nothing of the first sending: it is looked for once.
      const notEditor = isBarring(outcome);
      if (notEditor) onRole?.(null);
      // Too old, or kept for another request, as a build before may have: neither says that it was not saved.
      const looks = left.closed || outcome.expired || outcome.code === 'operation_reused' || notEditor;
      // No answer again, or refused before the project's store looked: whether the first was saved is still not known.
      if (!looks && outcome.kind !== 'saved' && !outcome.settled) {
        const isOwn = change.name === name;
        if (isOwn && outcome.kind === 'unanswered') return finished(left.request, outcome);
        if (outcome.signedOut) onSignedOut?.(outcome.reason);
        // Of a name that may have been saved, "not saved:" is not said: the form says what the list does.
        if (isOwn) throw Object.assign(mayBeSaved(outcome.reason, change), { message: REASONS.mayBeInForm });
        // The name typed since was never sent: nothing of the first, which may be found saved, stays with it.
        throw new NotSaved(outcome.reason, CHANGE_MESSAGES.access);
      }
      left.isTaken = true;
      const looked = left.closed ? await lookedFor(left) : looks ? await arrived(change) : null;
      if (looked && looked.unread === undefined && !left.closed) noteTheirs(record, change, looked);
      if (looked?.unread !== undefined) {
        if (left.closed) stillOpen(form, left, looked.read);
        const own = change.name === name;
        if (notEditor || looked.unread === CHANGE_MESSAGES.access) {
          // Whether the name typed was saved cannot be told; another name typed since was never sent.
          if (!own) throw new NotSaved(CHANGE_MESSAGES.access);
          const unsure = mayBeSaved(CHANGE_MESSAGES.noAnswerStanding, change);
          // The answer to one who is no member says nothing of the sendings before: "not saved:" is not said.
          throw outcome?.code === 'project_not_found' ? Object.assign(unsure, { message: REASONS.mayBeInForm }) : unsure;
        }
        // Of a name that may have been saved, "not saved:" is not said of an ended session either (E01-REQ-52).
        if (own && looked.read.kind === 'signedOut') throw Object.assign(mayBeSaved(looked.unread, change), { message: REASONS.mayBeInForm });
        throw own ? mayBeSaved(looked.unread, change) : new NotSaved(looked.unread, CHANGE_MESSAGES.access);
      }
      const saved = looks ? looked.found : outcome.kind === 'saved';
      open.delete(form);
      // What a closed form sent is settled by this form's reading: an addition's record is by its own item by now.
      if (left.closed) settleFound(left, looked);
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
        if (!own && !(left.closed && change.action === 'add')) {
          // Nor is it said of a name that was, or may have been, saved and was changed since.
          if (change.name === name && (looked.became === 'changedSince' || looked.became === 'madeThenChanged')) throw Object.assign(new NotSaved(REASONS.changedSince), { message: REASONS.changedSince, standing: REASONS.changedSince });
          throw new NotSaved(CHANGE_MESSAGES.changed);
        }
      }
      if (notEditor || looked?.barred) throw new NotSaved(CHANGE_MESSAGES.access);
    }
    const added = open.get(form)?.added;
    // What would be sent may have changed since the record was written: an addition that was found is renamed.
    // A rename is made on the version held by now, and an addition is the one the record has, unless that went unanswered.
    const change = added ? renamed(added.item, added.id, name) : record.change.action === 'add' && record.change !== left?.request?.change ? record.change : make();
    // A rename that was closed and never arrived, and now the name it has: there is nothing to save.
    if (change.action === 'rename' && held.get(change.id).name.value === name) {
      open.delete(form);
      return change.id;
    }
    record.change = change;
    records.set(form, record);
    const { request, outcome } = await sentFirst(change, form, () => !record.marked);
    if (outcome.kind === 'saved') open.delete(form);
    if (outcome.kind === 'unanswered') open.set(form, { request, added, of: form });
    return finished(request, outcome);
  }

  /** The records of the item `id` go: what is asked of it now takes their place. */
  function drop(id) {
    for (const [key, { change }] of records) if (change.id === id) records.delete(key);
  }

  const rename = (item) => async (id, name) => {
    const form = `rename ${id}`;
    // Nothing to save, unless an earlier rename may have been saved.
    if (held.get(id).name.value === name && !open.has(form)) {
      drop(id);
      tell();
      return id;
    }
    // The page has shown their name only since this form was opened.
    if (renamedSince.delete(id)) {
      drop(id);
      tell();
      throw new NotSaved(CHANGE_MESSAGES.changed);
    }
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
    /** The form was closed or another opened: what it sent is not sent again but looked for, and another name is another item. */
    formClosed() {
      renamedSince.clear();
      // An Editor who closes the form gives up the name that was not sent: the one without an answer is the record again.
      for (const [key, record] of [...records]) {
        if (!record.note || record.marked || !mayEdit()) continue;
        records.delete(key);
        if (open.get(key)?.request?.change === record.before.change) records.set(key, record.before);
      }
      // What a form that adds asked for is that form's until it closes: from then on another one there is another item.
      for (const [key, record] of [...records]) {
        if (!key.startsWith('add ')) continue;
        records.delete(key);
        record.key = record.change.action === 'add' ? record.change.id : `rename ${record.change.id}`;
        records.set(record.key, record);
        for (const left of open.values()) if (left.of === key) left.of = record.key;
      }
      for (const [form, left] of [...open]) {
        if (!left.request) { open.delete(form); continue; }
        if (!left.closed) open.set(form, { request: left.request, of: left.of ?? form, closed: true });
        void lookForClosed(form, open.get(form));
      }
      tell();
    },
    /**
     * The person chooses to send the names that are marked (E03-REQ-13), those marked at the press, one after another.
     * Once the right to edit is lost again no more is sent without a new press.
     */
    async sendAgain() {
      if (isSendingAgain || !mayEdit()) return;
      isSendingAgain = true;
      const lossesBefore = losses;
      try {
        for (const record of [...records.values()].filter(isOffered)) {
          if (!isLive || !mayEdit() || losses !== lossesBefore) return;
          const { key, change } = record;
          // Gone meanwhile, or another name of it was asked for.
          if (records.get(key) !== record || !isOffered(record)) continue;
          try {
            const { request, outcome } = await sentFirst(change, key, () => losses === lossesBefore);
            // Looked for, whatever has been asked for since: the page learns the version from it.
            if (outcome.kind === 'unanswered') {
              const form = `again ${key}`;
              open.set(form, { request, of: key, closed: true });
              void lookForClosed(form, open.get(form));
            } else if (outcome.kind === 'refused') {
              if (isBarring(outcome)) onRole?.(null);
              else if (outcome.signedOut) onSignedOut?.(outcome.reason);
              else if (outcome.settled && records.get(key) === record) record.line = `${NOT_SAVED} ${outcome.reason}`;
            }
          } catch {
            // Not sent: it stays as it is.
          } finally {
            tell();
          }
        }
      } finally {
        isSendingAgain = false;
      }
    },
    /** The person can use the page again, or no longer edit: what closed forms left open is looked for now. */
    resume() {
      if (!mayEdit()) lose();
      for (const [form, left] of [...open]) if (left.closed) void lookForClosed(form, left);
      tell();
    },
    open() {
      isLive = true;
    },
    /** The network is back, or the page is shown again: what waits to be looked for is looked for at once (E03-REQ-08). */
    tryNow() {
      for (const left of [...open.values()].filter(({ closed }) => closed)) {
        left.tries = 0;
        left.wait?.now();
      }
    },
    /** Whether a reading that it repeats by itself is without an answer. */
    isUnanswered: () => isLive && [...open.values()].some(({ closed, noAnswer }) => closed && noAnswer),
    /** Looks for nothing more by itself, and tells the page nothing more. */
    close() {
      isLive = false;
    },
  };
}

/**
 * The queue that saves the project's other items (../sync/saveQueue.js), for the project `contents` and the account the
 * page shows. `onSignedOut` and `onRole` are told what `createItemSaver`'s are when a refusal stops the queue.
 * `onSignedOut` may resolve to another line than the reason it was given when the same person turns out to be signed in
 * still (`readAfterRefusal` in main.jsx): the queue then goes on by itself, at once the first time, and after a while when it
 * is refused again before anything was saved, or when the session could not be read.
 * After `two_step_setup_required` or `account_changed` the queue reads the session itself (`session`, `readSession`),
 * with the same waits, and goes on once the page's account is signed in and owes no set-up. A reading that finds nobody
 * signed in is told to `onSignedOut`, and one that finds set-up owed to `onSetupOwed` (E03-REQ-10); of another account the
 * page is not told. `onNoAnswer` hears of a save or a reading that got no answer.
 * `onStates` hears how the items not saved stand, `onPutBack` which are to be shown again, `onTakeIn` which as the store
 * has them and `onNumbered` the labels the store named, as `createSaveQueue` has it; so are `isInUse` and `later`, its clock.
 */
export function createItemQueue({ contents, accountId, onSignedOut, onRole, onStates, onPutBack, onTakeIn, onNumbered, isInUse, mayEdit, later = (run, ms) => setTimeout(run, ms), ask = sendChange, look = () => readProjectFor(contents.id, accountId), lookAtClock = () => readProject(contents.id), session = () => joinSessionRead(), clock = serverClock(contents.serverTime), onNoAnswer = noteNoAnswer, onSetupOwed = () => noteTwoStepSetupRequired({ error: { code: 'two_step_setup_required' } }) }) {
  async function serverTime() {
    if (clock.now() === null) {
      // The time is the server's, whoever is signed in.
      const read = await lookAtClock();
      if (read.kind === 'found') clock.set(read.project.serverTime);
    }
    return clock.now() ?? clock.guess();
  }
  /** How often the queue went on by itself after `not_signed_in` since something was saved, for how long it waits. */
  let wentOn = 0;
  /** Whether it has gone on at once since then, which it does once. */
  let wentAtOnce = false;
  /** How often it waited for the session after another refusal of the session since something was saved. */
  let waited = 0;
  /** The wait for the session that counts, so that a later refusal's takes an earlier one's place; and whether the queue is open. */
  let [turn, isOpen] = [0, false];
  const [sessionWait, renewedWait] = [createWait(later), createWait(later)];
  /** Whether the last reading of the session got no answer. */
  let sessionUnheard = false;
  /** Whether a refusal said that the person may not edit, and whether a reading then said once that they may. */
  let [roleLost, roleBack] = [false, false];

  /** Whether a request of the queue's without an answer is made again: not of a queue left, or of a person who may no longer edit. */
  const repeats = () => isOpen && mayEdit?.() !== false && !queue.isStopped('access');

  /** Reads the project for the queue (`look` of `createSaveQueue`), and tells the page the person's role in it. */
  async function lookFor() {
    const read = await look();
    if (read.kind === 'found') {
      const { role, items, serverTime: time } = read.project;
      clock.set(time);
      if (role !== 'editor') { onRole?.(role); return { items, isBarred: true }; }
      if (!roleLost && mayEdit?.() !== false) return { items };
      // Refused, and yet an Editor: given back meanwhile. Believed once, or the two could go on for ever.
      if (roleBack) return { items, isBarred: true };
      [roleLost, roleBack] = [false, true];
      onRole?.(role);
      return { items, isBack: true };
    }
    if (read.kind === 'notFound') { onRole?.(null); return { isGone: true }; }
    if (read.kind === 'signedOut') return { refusal: { kind: 'refused', code: 'not_signed_in', signedOut: true, reason: read.message } };
    if (read.setupRequired) return { refusal: { kind: 'refused', code: 'two_step_setup_required', reason: REFUSALS.two_step_setup_required.message } };
    if (read.otherAccount) return { refusal: { kind: 'refused', code: 'account_changed', reason: CHANGE_MESSAGES.otherAccount } };
    if (!read.noAnswer) return {};
    if (repeats()) onNoAnswer();
    return { noAnswer: true };
  }

  const queue = createSaveQueue({
    items: contents.items,
    mayEdit,
    onStates,
    onPutBack,
    onTakeIn,
    onNumbered,
    isInUse,
    later,
    look: lookFor,
    isTooOld: ({ operationId }) => operationIdAge(operationId, clock.now() ?? clock.guess()) === 'operation_expired',
    requestFor: async (change) => ({ projectId: contents.id, accountId, operationId: operationIdFor(await serverTime()), changes: [change] }),
    send: async (request, { item }) => {
      const outcome = changeOutcome(await ask(request), item);
      if (outcome.kind === 'saved') { [wentOn, waited, wentAtOnce, roleBack] = [0, 0, false, false]; }
      if (outcome.noAnswer && repeats()) onNoAnswer();
      return outcome;
    },
    async onStopped({ code, signedOut, notEditor, reason }) {
      // A project that is not there for this person any more is one they may not edit.
      if (notEditor || code === 'project_not_found') { roleLost = true; onRole?.(null); }
      // The page may hear nothing more of these: its own read may fail, or find nothing changed (story 2.2, E01-REQ-30).
      if (code === 'two_step_setup_required' || code === 'account_changed') { sessionUnheard = false; waitForSession(stopReason({ code })); return; }
      if (signedOut) await nobody(reason);
    },
  });

  /** A refusal or a reading says that nobody is signed in: the page reads the session, and the queue goes on if it may. */
  async function nobody(reason) {
    const line = await onSignedOut?.(reason);
    // Null: the sign-in dialog is open, or the page is left. The page says when the person is back.
    if (typeof line !== 'string') return;
    if (line !== reason && !wentAtOnce) { [wentOn, wentAtOnce] = [1, true]; void queue.resumeFrom('signedOut'); return; }
    renewedWait.after(waitAfter(wentOn), () => void queue.resumeFrom('signedOut'));
    wentOn += 1;
  }

  /** Reads the session after a while, until it lets the queue that `reason` stopped go on, or the queue has gone on. */
  function waitForSession(reason) {
    const mine = ++turn;
    const isWanted = () => isOpen && mine === turn && queue.isStopped(reason);
    // Stopped by something else, a lost role say: there is nothing for the session to let go on.
    if (!isWanted()) return;
    sessionWait.after(waitAfter(waited++), async () => {
      if (!isWanted()) return;
      const now = await session();
      if (!isWanted()) return;
      sessionUnheard = Boolean(now.noAnswer);
      if (sessionUnheard) onNoAnswer();
      if (now.kind === 'signedOut') {
        queue.stopAs('signedOut');
        void nobody(REFUSALS.not_signed_in.message).catch(() => {});
        return;
      }
      const isOwn = now.kind === 'signedIn' && now.accountId === accountId;
      if (isOwn && now.twoStepSetupRequired !== true) { void queue.resumeFrom(reason); return; }
      // Nobody can be told of: a reading that could not say leaves the line, another account's changes it.
      if (now.kind !== 'signedIn') { waitForSession(reason); return; }
      const next = isOwn ? 'twoStep' : 'otherAccount';
      if (isOwn) onSetupOwed();
      queue.stopAs(next);
      waitForSession(next);
    });
  }

  return {
    ...queue,
    tryNow() {
      [wentOn, waited] = [0, 0];
      sessionWait.now();
      renewedWait.now();
      return queue.tryNow();
    },
    isUnanswered: () => queue.isUnanswered() || (isOpen && sessionUnheard && ['twoStep', 'otherAccount'].some(reason => queue.isStopped(reason))),
    open() {
      isOpen = true;
      // One stopped when it was closed waits again.
      for (const reason of ['twoStep', 'otherAccount']) if (queue.isStopped(reason)) waitForSession(reason);
      return queue.open();
    },
    close() {
      isOpen = false;
      queue.close();
    },
  };
}

/** What the workspace is given to save a shared project (App.jsx's `saving`). */
export const ITEM_SAVING = { createSaver: createItemSaver, createQueue: createItemQueue, nameRules: SHARED_NAME_RULES };
