// Invitations whose reply came after the invite panel closed (SCRUM-306, story 1.9 row 11): a link
// that was made and never shown, or an invitation that may have been made and whose link cannot be
// shown. They are held in this page's memory only, never in storage or the address, since a link is a
// secret; a full page load drops them, and Unused links still lists the invitation. Each is its
// sender's (`accountId`): AdministrationPage shows an account its own, at whatever Administration
// address it is mounted, and drops the rest. Kept apart from React so `tests/` loads it under
// `node --test`.

/** The notices' wording. `who` is "‹name› (‹email›)". */
export const LATE_INVITATION_MESSAGES = {
  made: (who) => `The invitation for ${who} was created after the invite panel was closed, and its link has not been shown.`,
  mayBeMade: (who) => `The invitation for ${who} may have been created after the invite panel was closed. Its link cannot be shown. Look in Unused links, under Users: if it is there, cancel it and invite again.`,
  gone: (who) => `The invitation for ${who} is no longer waiting: it was accepted, cancelled or replaced. Its link would not work.`,
  show: 'Show the link',
  dismiss: 'Dismiss',
};

let entries = [];
// One count for the entries' ids, the order they were held in, and the reads judged against them.
let stamp = 0;
const listeners = new Set();

function set(next) {
  entries = next;
  for (const listener of listeners) listener();
}

export const sameEmail = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The entries held, oldest first; the same array until one changes. */
export const readLateInvitations = () => entries;

export function subscribeLateInvitations(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A number higher than any before: taken as a Users read starts, for `goneByRead`. */
export function lateStamp() {
  stamp += 1;
  return stamp;
}

/** Holds a late result; `link` null for one that may have been made. It replaces the account's earlier one for that email. */
export function addLateInvitation({ accountId, name, email, link = null, expiresAt = null }) {
  const id = lateStamp();
  const others = entries.filter((entry) => entry.accountId !== accountId || !sameEmail(entry.email, email));
  set([...others, { id, accountId, name, email, link, expiresAt, gone: false }]);
}

export function removeLateInvitations(matches) {
  const next = entries.filter((entry) => !matches(entry));
  if (next.length !== entries.length) set(next);
}

/** A press found the invitation no longer waiting: the notice says so, and the link is dropped. */
export function markLateInvitationGone(id) {
  set(entries.map((entry) => (entry.id === id ? { ...entry, link: null, gone: true } : entry)));
}

/**
 * Whether a Users read that started at `startedAt` shows the entry to be no longer true. A link's
 * invitation is the one with its email and expiry (the invite's reply names no link id); a cut list
 * cannot show that one is absent. One that may have been made is stale once its person has an account.
 */
export function goneByRead(entry, { accounts, invitations, invitationsTruncated }, startedAt) {
  if (entry.gone || entry.id > startedAt) return false;
  if (!entry.link) return accounts.some((account) => sameEmail(account.email, entry.email));
  if (invitationsTruncated) return false;
  return !invitations.some((invitation) => sameEmail(invitation.email, entry.email)
    && Date.parse(invitation.expiresAt) === Date.parse(entry.expiresAt));
}
