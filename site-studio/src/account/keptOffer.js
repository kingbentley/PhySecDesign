// What is offered of the edits kept in the browser, and to whom (version 6 story 2.3, story 6; E03-REQ-25, 27, 30; INV-1,
// INV-2, INV-5): the one place that answers it, for the notices, the panel, the projects list and the front page's choice.
// No React and no DOM, so that any order of events can be run against it (tests/kept-offer.test.mjs).
//
// What is in storage for the account, `all`, is every entry of its own key that is not 7 days old (keptEdits.js). What may
// be shown, `shown`, is that without the entries that wait: an entry that another tab has just written says that a page of
// this account was replaced, which is done when another account is found. It waits until a reading of the session, or a
// sign-in that the page shows, says that the account is still this one.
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

import { KEPT_MAX_AGE_MS, KEPT_PREFIX, readKept, takeKept } from './keptEdits.js';

/**
 * The entries of `readKept` by project, the project whose edits go first at the front: `{ projectId, count, until, rows }`.
 * `until` is when the first of them goes, so that the date is true of every one. A row is one edit, `{ key, item, id, edit }`,
 * by which it can be taken out alone.
 */
export function groupKept(entries) {
  const groups = new Map();
  for (const { key, entry } of entries) {
    const { projectId } = entry;
    const group = groups.get(projectId) ?? { projectId, count: 0, until: entry.keptAt + KEPT_MAX_AGE_MS, rows: [] };
    group.until = Math.min(group.until, entry.keptAt + KEPT_MAX_AGE_MS);
    group.rows.push(...entry.edits.map(edit => ({ key, item: edit.item, id: edit.id, edit })));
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

/** Day, month name and year, in the viewer's time zone. */
const dateText = at => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(at));

const OF = {
  here: () => 'you made here',
  listed: name => `in ${name}`,
  unreachable: () => 'in a project that you cannot open',
  unlisted: () => 'in a project that is not in this list',
};

export function noticeText({ count, until, reach, name }) {
  const [edits, they] = count === 1 ? ['1 edit', 'It is'] : [`${count} edits`, 'They are'];
  return `${edits} ${OF[reach](name)} may not be saved. ${they} kept in this browser until ${dateText(until)}.`;
}

/**
 * The page's watch over its storage. `confirm(accountId)` answers, after a reading of the session, whether that account is
 * signed in. `version()` changes whenever `all` or `shown` may answer otherwise, and the listeners of `subscribe` are told.
 */
export function createKeptWatch({ storage, now = Date.now, confirm }) {
  const listeners = new Set();
  /** The keys of entries that wait for a reading of the session. */
  const waiting = new Set();
  let version = 0;
  let read = null;

  function changed() {
    version += 1;
    read = null;
    for (const listener of [...listeners]) listener();
  }
  function all(accountId) {
    if (read?.accountId !== accountId) read = { accountId, groups: groupKept(readKept({ storage, accountId, now: now() })) };
    return read.groups;
  }
  const waitingFor = accountId => [...waiting].filter(key => key.startsWith(`${KEPT_PREFIX}${accountId}:`));
  function release(keys) {
    if (keys.length === 0) return;
    for (const key of keys) waiting.delete(key);
    changed();
  }
  async function recheck(accountId) {
    const keys = waitingFor(accountId);
    if (keys.length === 0) return;
    let isSame = false;
    try {
      isSame = await confirm(accountId);
    } catch {
      // Not known: they go on waiting.
    }
    if (isSame) release(keys);
  }

  return {
    version: () => version,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changed,
    all,
    shown(accountId) {
      const keys = new Set(waitingFor(accountId));
      if (keys.size === 0) return all(accountId);
      return groupKept(readKept({ storage, accountId, now: now() }).filter(({ key }) => !keys.has(key)));
    },
    /** A `storage` event, `accountId` being the account that the page shows, or null. */
    heard({ key, oldValue, newValue }, accountId) {
      if (key !== null && !String(key).startsWith(KEPT_PREFIX)) return;
      const isNew = accountId !== null && key !== null && key.startsWith(`${KEPT_PREFIX}${accountId}:`) && oldValue === null && newValue !== null;
      if (isNew) waiting.add(key);
      changed();
      if (isNew) recheck(accountId);
    },
    recheck,
    /** The page shows `accountId` signed in, as a reading or a sign-in has just said. */
    confirmed: accountId => release(waitingFor(accountId)),
    /** Takes the rows out of the account's entries (E03-REQ-27). */
    discard(accountId, rows) {
      takeKept({ storage, accountId, refs: rows });
      changed();
    },
  };
}
