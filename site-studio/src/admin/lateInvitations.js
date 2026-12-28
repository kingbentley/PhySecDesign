// Invitations whose reply came after the invite panel closed (SCRUM-306, story 1.9 row 11): a link
// that was made and never shown, or an invitation that may have been made and whose link cannot be
// shown. They are held in this page's memory only, never in storage or the address, since a link is a
// secret; a full page load drops them, and Unused links still lists the invitation. Each is its
// sender's (`accountId`): AdministrationPage shows an account its own, at whatever Administration
// address it is mounted, and drops the rest. Kept apart from React so `tests/` loads it under
// `node --test`.

/** The notices' wording. `who` is "‹name› (‹email›)". */
export const LATE_INVITATION_MESSAGES = {
  made: (who) => `The invitation for ${who} was created, but the invite panel was closed before its link could be shown.`,
  mayBeMade: (who) => `The invitation for ${who} may have been created: the invite panel was closed before the outcome was known. Its link cannot be shown. Look in Unused links, under Users: if it is there, cancel it and invite again.`,
  gone: (who) => `The invitation for ${who} is no longer waiting: it was accepted, cancelled or replaced. Its link would not work.`,
  show: 'Show the link',
  dismiss: 'Dismiss',
};

let entries = [];
// One count for the entries' ids, the order invites were sent and answered in, and the reads judged
// against the entries.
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

/**
 * A number higher than any before: taken as an invite is sent and as its reply comes, for `outlives`, and
 * as a Users read starts, for `goneByRead`.
 */
export function lateStamp() {
  stamp += 1;
  return stamp;
}

/**
 * Whether the invite `a` outlives `b`, of one account and email. An invite sent after the other was
 * answered is the later one, whatever the expiries say: the life may have been shortened in Settings
 * between them. Of two that overlapped, the one the server made last is the live one, and it expires
 * later, though it may have been sent first. Without two expiries (one had no reply), or with equal
 * ones, the one sent later. (A life shortened between two that overlapped misleads this; accepted.)
 * `answeredAt` is when the reply came.
 */
function outlives(a, b) {
  const overlapped = a.sentAt < b.answeredAt && b.sentAt < a.answeredAt;
  const difference = overlapped && a.expiresAt && b.expiresAt ? Date.parse(a.expiresAt) - Date.parse(b.expiresAt) : 0;
  return difference ? difference > 0 : a.sentAt > b.sentAt;
}

// The successful invite of each account and email that outlives the others, so that one it outlives,
// whose reply comes after, has nothing to tell.
const invited = new Map();
const invitedKey = (accountId, email) => JSON.stringify([accountId, email.trim().toLowerCase()]);
const sameInvitee = (entry, accountId, email) => entry.accountId === accountId && sameEmail(entry.email, email);

/** An invite sent at `sentAt` succeeded: what was held of one it outlives, for that email, goes. */
export function noteInvited({ accountId, email, sentAt, expiresAt = null }) {
  const key = invitedKey(accountId, email);
  const made = { sentAt, expiresAt, answeredAt: lateStamp() };
  if (!invited.has(key) || outlives(made, invited.get(key))) invited.set(key, made);
  removeLateInvitations((entry) => sameInvitee(entry, accountId, email) && outlives(made, entry));
}

/**
 * Holds a late result of the invite sent at `sentAt`; `link` null for one that may have been made. One
 * entry an account and email: of two, the one that `outlives` the other stays, whichever ends first.
 */
export function addLateInvitation({ accountId, name, email, link = null, expiresAt = null, sentAt = lateStamp() }) {
  // For a reply also given to `noteInvited` this stamp is the higher of the two; neither outlives the other.
  const told = { sentAt, expiresAt, answeredAt: lateStamp() };
  const success = invited.get(invitedKey(accountId, email));
  if (success && outlives(success, told)) return;
  const held = entries.find((entry) => sameInvitee(entry, accountId, email));
  if (held && outlives(held, told)) return;
  const id = lateStamp();
  set([...entries.filter((entry) => entry !== held), { id, sentAt, answeredAt: told.answeredAt, accountId, name, email, link, expiresAt, gone: false }]);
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
