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
  // For one that may have been made after an invitation whose link was held: "cancel it" could mean the good one.
  mayBeMadeAfterLink: (who) => `A later invitation for ${who} may have been created: the invite panel was closed before the outcome was known. Its link cannot be shown. If it was made, the earlier link no longer works. The one in Unused links may be either, so to be sure of a working link, invite the person again and send the new one.`,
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
 * Holds a late result of the invite sent at `sentAt`; `link` null for one that may have been made. An
 * account and email hold at most one entry with a link and one without (an entry marked gone counts as
 * one with a link until a later one without takes its place). Of two of a kind, the one that
 * `outlives` the other stays, whichever ends first. One that may have been made never takes a link's
 * place, as it may never have been: the Users read that follows drops the link if its invitation is
 * gone. `besideLink` marks one without a link that was held beside one.
 */
export function addLateInvitation({ accountId, name, email, link = null, expiresAt = null, sentAt = lateStamp() }) {
  // For a reply also given to `noteInvited` this stamp is the higher of the two; neither outlives the other.
  const told = { sentAt, expiresAt, answeredAt: lateStamp() };
  const success = invited.get(invitedKey(accountId, email));
  if (success && outlives(success, told)) return;
  const held = entries.filter((entry) => sameInvitee(entry, accountId, email));
  if (held.some((entry) => (!link || entry.link || entry.gone) && outlives(entry, told))) return;
  const replaced = new Set(held.filter((entry) => (link ? !outlives(entry, told) : !entry.link)));
  const kept = held.filter((entry) => !replaced.has(entry));
  const besideLink = !link && (kept.some((entry) => entry.link) || [...replaced].some((entry) => entry.besideLink));
  const id = lateStamp();
  set([
    ...entries.filter((entry) => !replaced.has(entry)).map((entry) => (link && kept.includes(entry) ? { ...entry, besideLink: true } : entry)),
    { id, sentAt, answeredAt: told.answeredAt, accountId, name, email, link, expiresAt, gone: false, besideLink },
  ]);
}

/** `list` with no entry still speaking of the link of one of `ended`: that invitation waits no more. */
function forgetLinks(list, ended) {
  const over = ended.filter((entry) => entry.link);
  return list.map((entry) => (entry.besideLink && over.some((each) => sameInvitee(entry, each.accountId, each.email))
    ? { ...entry, besideLink: false } : entry));
}

/** Removes the entries whose invitations are no longer waiting. */
export function endLateInvitations(matches) {
  const ended = entries.filter(matches);
  if (ended.length) set(forgetLinks(entries.filter((entry) => !ended.includes(entry)), ended));
}

export function removeLateInvitations(matches) {
  const next = entries.filter((entry) => !matches(entry));
  if (next.length !== entries.length) set(next);
}

/** A press found the invitation no longer waiting: the notice says so, and the link is dropped. */
export function markLateInvitationGone(id) {
  const ended = entries.filter((entry) => entry.id === id);
  set(forgetLinks(entries, ended).map((entry) => (entry.id === id ? { ...entry, link: null, gone: true } : entry)));
}

/**
 * Whether the Cancel of the invitation `row`, pressed at `pressedAt`, stands for the entry, of the same
 * account: a link by its email and expiry, as `goneByRead` matches; without one, only a notice already
 * held at the press (`id`, of the same count). One held later may be of an invite that reached the
 * server after the Cancel, though sent before it, and so be live.
 */
export function cancelledBy(entry, row, pressedAt) {
  if (!sameEmail(entry.email, row.email)) return false;
  return entry.link ? Date.parse(entry.expiresAt) === Date.parse(row.expiresAt) : entry.id < pressedAt;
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
