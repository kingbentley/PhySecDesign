// What the list of access tokens says of a token (story 1.19, builds 10 and 12; D-2, D-3; `wording.md`): its state, the
// chips' words and why it ended. Used by My account and by a user's detail in Administration. It imports nothing, so
// both clients and the unit tests can load it.

export const DAY_MS = 24 * 60 * 60 * 1000;
/** A token with this long left, or less, expires soon. */
const EXPIRES_SOON_MS = 7 * DAY_MS;

/** The chip's word for each answer of `tokenState`. */
export const STATE_LABELS = { active: 'Active', expiresSoon: 'Expires soon', expired: 'Expired', revoked: 'Revoked' };

export const EXPIRY_LOWERED = 'The longest lifetime was lowered.';

/** Why a token was revoked, in Activity's words (shared/activity.ts keeps its own; a test compares the two). */
const REVOKED_LINES = {
  administrator: 'Revoked by an administrator.',
  deactivated: 'The account was deactivated.',
  reset_link: 'A password reset link was used.',
  recovery_code: 'An administrator recovery code was used.',
};

/** The line under Revoked, or null for a token its owner revoked. */
export function revokedReasonLine(reason) {
  return Object.hasOwn(REVOKED_LINES, reason) ? REVOKED_LINES[reason] : null;
}

/** A token's state now: `active`, `expiresSoon` (7 days left or less), `expired` (also when its time passed since the read) or `revoked`. */
export function tokenState({ state, expiresAt }, now = Date.now()) {
  if (state !== 'active') return state;
  const left = Date.parse(expiresAt) - now;
  if (left <= 0) return 'expired';
  return left <= EXPIRES_SOON_MS ? 'expiresSoon' : 'active';
}
