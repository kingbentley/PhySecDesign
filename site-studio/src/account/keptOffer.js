// What is offered of the edits kept in the browser, and to whom (version 6 story 2.3, story 6; E03-REQ-25, 27, 30; INV-1,
// INV-2, INV-5): the one place that answers it, for the notices, the panel, the projects list and the front page's choice.
// No React and no DOM, so that any order of events can be run against it (tests/kept-offer.test.mjs).
//
// What is in storage for the account, `all`, is every entry of its own key that is not 7 days old (keptEdits.js). What may
// be shown, `shown`, is of those the ones that a reading of the session has seen: one sent while the entry was there already,
// that found the account signed in. An entry written since says that a page of this account was replaced, which is done when
// another account is found, so it waits for the next reading, whether or not the event of its writing has been heard.
//
// A project's notice, by the page that asks (`where`), each only for the account that the page shows signed in:
//
// | Page                                      | Says of the project's edits                       | reach       |
// | the project's page, open                  | those of this project                              | here        |
// | "Project not found"                       | those of this project                              | unreachable |
// | the projects list, not read (or failed)   | nothing of any project                             | -           |
// | the list, read, with the project          | them, by the name in the list                      | listed      |
// | the list, read whole, without it          | them, as of a project that cannot be opened        | unreachable |
// | the list, cut at its limit, without it    | them, as of a project that is not in this list     | unlisted    |
// | any other page                            | nothing                                            | -           |
//
// Nothing is offered on: the sign-in page, a reviewer link, the session-ended dialog, a covered page, a page of a set-up-only
// sign-in, Administration. What makes a notice untrue takes it away: a discard here or in another tab, a sign-out, the 7
// days (at the next load or showing of a page), another account.

import { KEPT_MAX_AGE_MS, KEPT_PREFIX, holdKept, readKept, takeKept } from './keptEdits.js';

/**
 * The entries of `readKept` by project, the project whose edits go first at the front: `{ projectId, count, until, rows }`.
 * `until` is when the first of them goes, so that the date is true of every one. A row is one edit,
 * `{ key, item, id, keptAt, edit }`, `keptAt` being its entry's, by which it can be taken out alone.
 */
export function groupKept(entries) {
  const groups = new Map();
  for (const { key, entry } of entries) {
    const { projectId } = entry;
    const group = groups.get(projectId) ?? { projectId, count: 0, until: entry.keptAt + KEPT_MAX_AGE_MS, rows: [] };
    group.until = Math.min(group.until, entry.keptAt + KEPT_MAX_AGE_MS);
    group.rows.push(...entry.edits.map(edit => ({ key, item: edit.item, id: edit.id, keptAt: entry.keptAt, edit })));
    group.count = group.rows.length;
    groups.set(projectId, group);
  }
  return [...groups.values()];
}

/**
 * The notices of `groups` for the page `where`: `{ page: 'project' | 'notFound', projectId }` or `{ page: 'list', list }`,
 * `list` being `{ projects, projectsTruncated }` once it is read and null until then. Each is its group with `reach`, and
 * `name` where the list has the project.
 */
export function keptNotices({ groups, where }) {
  const { page, projectId, list } = where;
  if (page === 'project' || page === 'notFound') {
    return groups.filter(group => group.projectId === projectId).map(group => ({ ...group, reach: page === 'project' ? 'here' : 'unreachable' }));
  }
  if (page !== 'list' || !list) return [];
  const names = new Map(list.projects.map(({ id, name }) => [id, name]));
  return groups.map(group => (names.has(group.projectId)
    ? { ...group, reach: 'listed', name: names.get(group.projectId) }
    : { ...group, reach: list.projectsTruncated ? 'unlisted' : 'unreachable' }));
}

/** Whether a sign-in at the front page may open the one project there is: not while edits of another are kept. */
export const opensOnlyProject = (projects, groups) => projects.length === 1 && groups.every(({ projectId }) => projectId === projects[0].id);

/** Day, month name and year, in the viewer's time zone. `timeZone` is for tests. */
const dateText = (at, timeZone) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone }).format(new Date(at));

const OF = {
  here: () => 'you made here',
  listed: name => `in ${name}`,
  unreachable: () => 'in a project that you cannot open',
  unlisted: () => 'in a project that is not in this list',
};

export function noticeText({ count, until, reach, name }, timeZone) {
  const [edits, they] = count === 1 ? ['1 edit', 'It is'] : [`${count} edits`, 'They are'];
  return `${edits} ${OF[reach](name)} may not be saved. ${they} kept in this browser until ${dateText(until, timeZone)}.`;
}

/**
 * The page's watch over its storage. `confirm(accountId)` reads the session and answers whether that account is signed in.
 * `version()` changes whenever `all` or `shown` may answer otherwise, and the listeners of `subscribe` are told.
 */
export function createKeptWatch({ storage, now = Date.now, confirm }) {
  const listeners = new Set();
  /** The keys that a reading of the session has seen: theirs may be shown. */
  const seen = new Set();
  let version = 0;
  let read = null;
  let readShown = null;

  function changed() {
    version += 1;
    read = null;
    readShown = null;
    for (const listener of [...listeners]) listener();
  }
  const entries = accountId => readKept({ storage, accountId, now: now() });
  function all(accountId) {
    if (read?.accountId !== accountId) read = { accountId, groups: groupKept(entries(accountId)) };
    return read.groups;
  }
  /**
   * To be taken as a reading of the session is sent. Answers `vouch(accountId)`, for a reading that found that account: what
   * of its entries was there as the reading was sent may be shown, and nothing written since.
   */
  function mark() {
    const there = [];
    try {
      for (let index = 0; index < (storage?.length ?? 0); index += 1) there.push(storage.key(index));
    } catch {
      // Storage that cannot be read holds nothing to show.
    }
    return accountId => {
      const own = there.filter(key => key?.startsWith(`${KEPT_PREFIX}${accountId}:`) && !seen.has(key));
      if (own.length === 0) return;
      for (const key of own) seen.add(key);
      changed();
    };
  }
  /** Reads the session where the account has an entry that no reading has seen. */
  async function recheck(accountId) {
    if (entries(accountId).every(({ key }) => seen.has(key))) return;
    const vouch = mark();
    try {
      if (await confirm(accountId)) vouch(accountId);
    } catch {
      // Not known: it goes on waiting.
    }
  }

  return {
    version: () => version,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changed,
    all,
    mark,
    recheck,
    shown(accountId) {
      if (readShown?.accountId !== accountId) readShown = { accountId, groups: groupKept(entries(accountId).filter(({ key }) => seen.has(key))) };
      return readShown.groups;
    },
    /** A `storage` event, `accountId` being the account that the page shows, or null. */
    heard({ key }, accountId) {
      if (key !== null && !String(key).startsWith(KEPT_PREFIX)) return;
      changed();
      if (accountId !== null) recheck(accountId);
    },
    /** As `holdKept` of keptEdits.js: the offer is worked out again where the entries are written back. */
    hold(accountId, rows) {
      const giveBack = holdKept({ storage, accountId, refs: rows });
      return () => {
        giveBack();
        changed();
      };
    },
    /** Takes the rows out of the account's entries (E03-REQ-27), and answers those that it took out. */
    discard(accountId, rows) {
      const taken = takeKept({ storage, accountId, refs: rows });
      changed();
      return taken;
    },
  };
}
