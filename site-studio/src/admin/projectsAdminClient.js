// Administration's Projects table's talk with the server (story 1.12, spec 2; D-1, D-2, D-4;
// wording.md): the administrator's read of every project (`GET /api/v1/projects/all`, spec 1's
// `allProjects`), its reply mapped to what the page shows by a pure function as `usersClient.js`
// maps the Users read, and the table's wording, word for word. No message repeats an entered value
// (AD-22); the table shows only stored names.
//
// The reply schema is spec 1's, in shared/projects.ts, loaded only when a request is sent (as
// `usersClient.js` loads its own), so `tests/` loads this module under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';
import { PROJECTS_MESSAGES, createdLine } from '../projects/projectsClient.js';

export const ALL_PROJECTS_URL = '/api/v1/projects/all';

/** How long the read may take before it counts as no answer, as the Users read's. */
export const ALL_PROJECTS_TIMEOUT_MS = 10000;

/** The Projects table's wording (story 1.12's `wording.md`, Left-hand list and Projects table). */
export const PROJECTS_ADMIN_MESSAGES = {
  projectsItem: 'Projects',
  heading: 'Projects',
  // Story 1.7's, reused.
  loading: PROJECTS_MESSAGES.loading,
  loadFailed: 'Projects could not be loaded. Check the connection and try again.',
  tryAgain: 'Try again',
  caption: 'Projects on this installation',
  // The work scope and the last activity since story 2.1.
  columns: ['Name', 'Work scope', 'Members', 'Last activity', 'Created'],
  noMembers: 'None',
  // Story 1.7's, reused.
  empty: PROJECTS_MESSAGES.administratorEmpty,
  capped: PROJECTS_MESSAGES.capped,
  // Story 1.7's, reused (D-4).
  create: PROJECTS_MESSAGES.create,
  created: PROJECTS_MESSAGES.created,
};

/** The most rows the read answers (shared/projects.ts `PROJECTS_READ_LIMIT`, pinned by a server test). */
export const PROJECTS_TABLE_CAP = 2000;

/** The server's name order (server/installation/projectStore.ts `NAME_ORDER`): letter case ignored, accents not. */
const NAME_ORDER = new Intl.Collator('en', { sensitivity: 'accent' });

/**
 * The table `shown` (`{ projects, projectsTruncated }`) with `added`, a project just created whose
 * read failed, shown from the create's reply (D-4) in the read's order (D-2: by name; a new project
 * is the newest, so it goes after the rows of the same name). A table cut at the cap, or one that
 * already holds it, is answered unchanged: a project beyond the cap has no row (whole-story review,
 * finding 7). A table of exactly the cap's size is full too.
 */
export function withCreatedProject(shown, added) {
  if (shown.projectsTruncated || shown.projects.length >= PROJECTS_TABLE_CAP) return shown;
  if (shown.projects.some((project) => project.id === added.id)) return shown;
  const at = shown.projects.findIndex((project) => NAME_ORDER.compare(added.name, project.name) < 0);
  const projects = at === -1 ? [...shown.projects, added] : [...shown.projects.slice(0, at), added, ...shown.projects.slice(at)];
  return { projects, projectsTruncated: shown.projectsTruncated };
}

/** The Members cell (D-2): "None", "1 member" or "‹n› members", ‹n› with `en-GB` grouping. */
export function membersText(count) {
  if (count === 0) return PROJECTS_ADMIN_MESSAGES.noMembers;
  return count === 1 ? '1 member' : `${count.toLocaleString('en-GB')} members`;
}

const CREATED_PREFIX = 'Created ';

/** The Created cell (D-2): the date as story 1.7's `createdLine` gives it, without the word. `timeZone` is for tests. */
export function createdDate(createdAt, timeZone) {
  return createdLine(createdAt, timeZone).slice(CREATED_PREFIX.length);
}

/** The rules this client checks replies against, loaded when a request is sent. */
const loadProjectRules = () => import('../../shared/projects.ts');

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const errorOf = (body) => (isObject(body?.error) ? body.error : {});
const isKnownCode = (code) => typeof code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, code);
/** A known refusal's message: the reply's own, else the code's. */
const refusalMessage = (error) => (typeof error.message === 'string' && error.message.length > 0 ? error.message : REFUSALS[error.code].message);

/**
 * Maps the read's reply, checked against `schema` (`allProjectsReply`), as `usersClient.js`'s
 * `usersOutcome` maps the Users read (story 1.10's D-18): `{ kind: 'projects', projects,
 * projectsTruncated }`; `{ kind: 'signedOut', message }` (`not_signed_in`, or `access_changed`, which
 * the gate answers every request of a session ended by deactivation); `{ kind: 'adminOnly' }`
 * (`administrator_only`: the standard user's text in place of the table, then the session read);
 * `{ kind: 'accountChanged' }` (the session read); `{ kind: 'refused', message }` (any other known
 * refusal); `{ kind: 'failed' }` for a reply that is not the declared one, a 5xx, `internal_error`,
 * `updating` or a reply with no known code.
 */
export function allProjectsOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return { kind: 'failed' };
    const { projects, projectsTruncated } = parsed.data;
    return { kind: 'projects', projects, projectsTruncated };
  }
  const error = errorOf(body);
  if (status >= 500 || !isKnownCode(error.code) || error.code === 'internal_error' || error.code === 'updating') return { kind: 'failed' };
  if (error.code === 'not_signed_in' || error.code === 'access_changed') return { kind: 'signedOut', message: refusalMessage(error) };
  if (error.code === 'administrator_only') return { kind: 'adminOnly' };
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
 * `usersClient.js`'s `getJson` (copied, not shared: spec 4 owns that file). The reply is mapped by
 * `map(status, body, rules)`. Resolves to that, or `{ kind: 'noAnswer' }` when it could not be sent,
 * its body was cut off, its rules could not be loaded, or the deadline passed (the request is then
 * abandoned, as it is once the read has ended).
 */
async function getJson(url, map, { fetcher, timeoutMs, loadRules }) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(NO_ANSWER);
    }, timeoutMs);
  });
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
    // A request still out (its rules could not be loaded first) is abandoned, so none is left
    // running without a deadline; a read that answered has read its body already (pull request 24,
    // review round 1).
    controller.abort();
  }
}

/** One GET of every project; resolves as `allProjectsOutcome` does, or `{ kind: 'noAnswer' }` (`getJson`). */
export function readAllProjects({ fetcher = fetch, timeoutMs = ALL_PROJECTS_TIMEOUT_MS, loadRules = loadProjectRules } = {}) {
  return getJson(ALL_PROJECTS_URL, (status, body, rules) => allProjectsOutcome(status, body, rules.allProjectsReply), { fetcher, timeoutMs, loadRules });
}
