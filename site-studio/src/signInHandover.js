// SCRUM-321: the password-reset notice and the two-step offer of a sign-in, handed across the reload
// made when the session is found to be another account's: the one a sign-in in the session-ended
// dialog signed in. One `sessionStorage` entry, `{ accountId, at, passwordReset?, offerTwoStep? }`,
// written just before the reload and taken out by the next page load. Never a password, a code, a
// cookie or a token. Storage that throws hands nothing over. No imports, so Node tests load it.

export const SIGN_IN_HANDOVER_KEY = 'site-survey-design:sign-in-handover';
/** An entry older than this is dropped: the reload follows the write at once. */
export const SIGN_IN_HANDOVER_MAX_AGE_MS = 60_000;

/** The tab's `sessionStorage`, or null when there is none or it cannot be reached. */
export function tabStorage() {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Writes the entry, when there is a notice or an offer to hand over. */
export function writeSignInHandover({ storage, accountId, passwordReset, offerTwoStep, now }) {
  if (!storage || (!passwordReset && !offerTwoStep)) return;
  const entry = { accountId, at: now };
  if (passwordReset) entry.passwordReset = { by: passwordReset.by, at: passwordReset.at };
  if (offerTwoStep) entry.offerTwoStep = true;
  try {
    storage.setItem(SIGN_IN_HANDOVER_KEY, JSON.stringify(entry));
  } catch {
    // Nothing is handed over.
  }
}

/**
 * Removes the entry and answers `{ accountId, passwordReset?, offerTwoStep }`, or null when there is
 * none, when it is malformed, dated in the future or too old, or when storage cannot be reached.
 */
export function takeSignInHandover({ storage, now }) {
  if (!storage) return null;
  let entry;
  try {
    const text = storage.getItem(SIGN_IN_HANDOVER_KEY);
    if (text === null) return null;
    storage.removeItem(SIGN_IN_HANDOVER_KEY);
    entry = JSON.parse(text);
  } catch {
    return null;
  }
  if (!entry || typeof entry.accountId !== 'string' || typeof entry.at !== 'number') return null;
  if (!(entry.at <= now && now - entry.at <= SIGN_IN_HANDOVER_MAX_AGE_MS)) return null;
  const notice = entry.passwordReset;
  if (notice !== undefined && !(notice && typeof notice.by === 'string' && typeof notice.at === 'string' && !Number.isNaN(Date.parse(notice.at)))) return null;
  const taken = { accountId: entry.accountId, offerTwoStep: entry.offerTwoStep === true };
  if (notice) taken.passwordReset = { by: notice.by, at: notice.at };
  return taken;
}
