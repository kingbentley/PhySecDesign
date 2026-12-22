// Administration's Activity talk with the server (story 1.14, spec 4; D-8, D-9; wording.md): the
// administrator's read of the activity log (`GET /api/v1/activity`, spec 1's `activity`) with the
// applied filters and the cursor, its reply mapped to what the page shows by a pure function as
// `usersClient.js` and `projectsAdminClient.js` map theirs, and the page's own wording, word for
// word. An entry's words are never here: they come from `describeEntry` and `marksOf` in
// shared/activity.ts (D-10).
//
// The reply schema is spec 1's, in shared/activity.ts, loaded only when a request is sent (as the
// other admin clients load theirs), so `tests/` loads this module under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';

export const ACTIVITY_URL = '/api/v1/activity';

/** How long the read may take before it counts as no answer, as the Users read's. */
export const ACTIVITY_TIMEOUT_MS = 10000;

/** The entries a read asks for (D-9): 100, then Show older entries reads 100 more. */
export const ACTIVITY_PAGE_SIZE = 100;

/** The page's wording (story 1.14's `wording.md`, Left-hand list and The page). */
export const ACTIVITY_MESSAGES = {
  activityItem: 'Activity',
  heading: 'Activity',
  lead: 'Sign-ins and changes to accounts, links, projects and settings on this installation, newest first. Entries are never removed. A failed sign-in\'s count can still rise during its first minute.',
  filtersLabel: 'Filter the log',
  personLabel: 'Person',
  everyone: 'Everyone',
  peopleCapped: 'Only the first 2,000 people are listed here.',
  peopleFailed: 'People could not be loaded, so only Everyone can be chosen.',
  kindLabel: 'Kind',
  allKinds: 'All kinds',
  // Story 1.19's wording.md, Activity (D-19).
  agentsLabel: 'Agent actions only',
  fromLabel: 'From',
  toLabel: 'To',
  datesHint: 'Dates are in your time zone.',
  toBeforeFrom: '"To" must be on or after "From".',
  apply: 'Apply filters',
  clear: 'Clear filters',
  loading: 'Loading activity…',
  loadFailed: 'Activity could not be loaded. Check the connection and try again.',
  tryAgain: 'Try again',
  badFilter: 'The filters could not be used. Clear them and try again.',
  caption: 'Activity on this installation, newest first',
  columns: ['Time', 'Who', 'What', 'Detail'],
  nothingYet: 'Nothing has been recorded yet.',
  noMatch: 'No entries match these filters.',
  showOlder: 'Show older entries',
  loadingOlder: 'Loading…',
  olderFailed: 'Older entries could not be loaded. Check the connection and try again.',
  // The export (wording.md, Export; spec 5, D-11).
  exportButton: 'Export CSV',
  exportCancel: 'Cancel',
  exportCancelled: 'Export cancelled. Nothing was saved.',
};

/** A count as the page writes numbers (wording.md's "2,000"). */
const countText = (count) => count.toLocaleString('en-GB');

/** "1 entry" or "‹n› entries" (wording.md's amendment of 2026-12-10, the whole-story review's #3). */
const entriesText = (count) => (count === 1 ? '1 entry' : `${countText(count)} entries`);

/** The export's status while it reads (wording.md): "Exporting… ‹n› entries", "Exporting… 1 entry". */
export function exportingText(count) {
  return `Exporting… ${entriesText(count)}`;
}

/** The export's status once the file is saved (wording.md): "Exported ‹n› entries.", "Exported 1 entry.". */
export function exportedText(count) {
  return `Exported ${entriesText(count)}.`;
}

/** A message without its closing full stop, to sit inside a sentence. */
const withoutFullStop = (message) => message.replace(/\.$/, '');

/**
 * The export's failure status (wording.md): "The export stopped: ‹the read's message›. Nothing was
 * saved.", the read's message being the refusal's own (`administrator_only`'s for that refusal, the
 * page's refused-filter line for `invalid_input`); with no answer, and for any reply the page shows as
 * its failure line (a changed account among them), "Activity could not be loaded" and the sentence
 * ends "Check the connection and try again. Nothing was saved." `message` is the session read's own
 * line, when the page has one for a lost session.
 */
export function exportFailedText(outcome, message) {
  let read;
  if (outcome.kind === 'refused' || outcome.kind === 'signedOut') read = message ?? outcome.message;
  else if (outcome.kind === 'adminOnly') read = REFUSALS.administrator_only.message;
  else if (outcome.kind === 'invalidInput') read = ACTIVITY_MESSAGES.badFilter;
  else read = ACTIVITY_MESSAGES.loadFailed;
  return `The export stopped: ${withoutFullStop(read)}. Nothing was saved.`;
}

/** A Person choice (wording.md): "‹name› (‹email›)". */
export function personChoice(account) {
  return `${account.name} (${account.email})`;
}

/** The read's query string (D-8): each applied filter that is set, the cursor when there is one, and the page size. */
export function activityQuery(filters, before, limit = ACTIVITY_PAGE_SIZE) {
  const query = new URLSearchParams();
  for (const key of ['person', 'group', 'agents', 'from', 'to']) {
    if (filters[key]) query.set(key, String(filters[key]));
  }
  if (before) query.set('before', before);
  query.set('limit', String(limit));
  return query.toString();
}

/** The rules this client checks replies against, loaded when a request is sent. */
const loadActivityRules = () => import('../../shared/activity.ts');

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const errorOf = (body) => (isObject(body?.error) ? body.error : {});
const isKnownCode = (code) => typeof code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, code);
/** A known refusal's message: the reply's own, else the code's. */
const refusalMessage = (error) => (typeof error.message === 'string' && error.message.length > 0 ? error.message : REFUSALS[error.code].message);

/**
 * Maps the read's reply, checked against `schema` (`activityReadReply`), as the other admin clients
 * map theirs (story 1.10's D-18): `{ kind: 'entries', entries, next }`; `{ kind: 'signedOut', message }`
 * (`not_signed_in`, or `access_changed`, which the gate answers every request of a session ended by
 * deactivation); `{ kind: 'adminOnly' }` (`administrator_only`: the standard user's text, then the
 * session read); `{ kind: 'invalidInput' }` (`invalid_input`: a filter the route refused, D-8);
 * `{ kind: 'accountChanged' }` (the session read); `{ kind: 'refused', message }` (any other known
 * refusal); `{ kind: 'failed' }` for a reply that is not the declared one, a 5xx, `internal_error`,
 * `updating` or a reply with no known code.
 */
export function activityOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return { kind: 'failed' };
    return { kind: 'entries', entries: parsed.data.entries, next: parsed.data.next };
  }
  const error = errorOf(body);
  if (status >= 500 || !isKnownCode(error.code) || error.code === 'internal_error' || error.code === 'updating') return { kind: 'failed' };
  if (error.code === 'not_signed_in' || error.code === 'access_changed') return { kind: 'signedOut', message: refusalMessage(error) };
  if (error.code === 'administrator_only') return { kind: 'adminOnly' };
  if (error.code === 'invalid_input') return { kind: 'invalidInput' };
  if (error.code === 'account_changed') return { kind: 'accountChanged' };
  return { kind: 'refused', message: refusalMessage(error) };
}

const NO_ANSWER = Symbol('no answer');

/** Reads a reply's body as JSON: null when it is not JSON; `NO_ANSWER` when it could not be read to its end. */
async function readJson(response) {
  let text;
  try {
    text = await response.text();
  } catch {
    return NO_ANSWER;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * One GET of `url` under one deadline, without the app's header (a read needs none), in the shape of
 * `usersClient.js`'s `getJson` (copied, as `projectsAdminClient.js` copies it). Resolves to
 * `map(status, body, rules)`, or `{ kind: 'noAnswer' }` when it could not be sent, its body was cut
 * off, its rules could not be loaded, or the deadline passed (the request is then abandoned, as it is
 * once the read has ended).
 */
async function getJson(url, map, { fetcher, timeoutMs, loadRules, signal }) {
  const controller = new AbortController();
  let timer;
  let stop;
  const deadline = new Promise((resolve) => {
    stop = () => {
      controller.abort();
      resolve(NO_ANSWER);
    };
    timer = setTimeout(stop, timeoutMs);
  });
  // The caller's signal (the export's Cancel) aborts the request itself and answers at once.
  if (signal?.aborted) stop();
  else signal?.addEventListener('abort', stop, { once: true });
  const attempt = (async () => {
    const [rules, response] = await Promise.all([
      loadRules(),
      fetcher(url, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: controller.signal }),
    ]);
    const body = await readJson(response);
    if (body === NO_ANSWER) return NO_ANSWER;
    // Story 1.11, spec 7 (D-17): a session that must set up two-step verification first.
    noteTwoStepSetupRequired(body);
    return map(response.status, body, rules);
  })().catch(() => NO_ANSWER);
  try {
    const outcome = await Promise.race([attempt, deadline]);
    return outcome === NO_ANSWER ? { kind: 'noAnswer' } : outcome;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    controller.abort();
  }
}

/**
 * One read of the log with the applied `filters` (`{ person?, group?, agents?, from?, to? }`, as
 * activityRules.js's `appliedFilters` gives them) and the cursor `before` (null for the newest
 * entries), `limit` entries (the page's 100, the export's 500); resolves as `activityOutcome` does,
 * or `{ kind: 'noAnswer' }`, which is also the answer, at once, when `signal` fires (the request is
 * aborted).
 */
export function readActivity(filters, before, {
  fetcher = fetch, timeoutMs = ACTIVITY_TIMEOUT_MS, loadRules = loadActivityRules, limit = ACTIVITY_PAGE_SIZE, signal,
} = {}) {
  const url = `${ACTIVITY_URL}?${activityQuery(filters, before, limit)}`;
  return getJson(url, (status, body, rules) => activityOutcome(status, body, rules.activityReadReply), { fetcher, timeoutMs, loadRules, signal });
}
