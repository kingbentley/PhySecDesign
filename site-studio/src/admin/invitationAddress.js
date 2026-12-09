// The link pages' address (story 1.4, D-1, D-8; review finding 3; story 1.11, D-7). `main.jsx`
// imports this module first, so it runs before any other module of the app and before any read: at
// `/invite` or `/invite/` (an invitation) and at `/reset` or `/reset/` (a password reset link) it
// takes the fragment (the link's secret) into memory and replaces the address with the bare path,
// dropping any query string too (story 1.11, review E22), so the secret is gone from the address bar
// on every page that may follow (set-up open, "cannot be checked", no server). The secret is kept in
// this module's memory only, never in storage; a reload finds no fragment and the page asks to open
// the link again.
//
// No imports, so the prototype's bundle carries nothing of the link pages.

/** True for the invitation page's address, with or without a trailing slash. */
export function isInvitePath(pathname) {
  return pathname === '/invite' || pathname === '/invite/';
}

/** True for the reset page's address, with or without a trailing slash (story 1.11, D-7). */
export function isResetPath(pathname) {
  return pathname === '/reset' || pathname === '/reset/';
}

/**
 * True for the recovery page's address, with or without a trailing slash (story 1.13, D-9, D-10).
 * It carries no secret: the administrator recovery code is typed into the page, so nothing is taken
 * from this address or replaced in it.
 */
export function isRecoverPath(pathname) {
  return pathname === '/recover' || pathname === '/recover/';
}

/** True for the pages shown before the session read: the two link pages and the recovery page. */
export function isLinkPath(pathname) {
  return isInvitePath(pathname) || isResetPath(pathname) || isRecoverPath(pathname);
}

/** True for a link page whose address carries a secret in its fragment: the invitation and the reset link. */
function carriesSecret(pathname) {
  return isInvitePath(pathname) || isResetPath(pathname);
}

let secret = null;
let kind = null;

if (typeof location !== 'undefined' && carriesSecret(location.pathname)) {
  const fragment = location.hash;
  secret = fragment.length > 1 ? fragment.slice(1) : null;
  kind = isInvitePath(location.pathname) ? 'invite' : 'reset';
  history.replaceState(history.state, '', location.pathname);
}

// Opening another link in a tab already at a link page changes only the fragment, so the page does
// not load again: reload it, and this module then takes and removes the new secret.
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    if (carriesSecret(location.pathname) && location.hash.length > 1) location.reload();
  });
}

/** The invitation's secret taken from the address when the page started, or null when there was none. */
export function invitationSecret() {
  return kind === 'invite' ? secret : null;
}

/** The reset link's secret taken from the address when the page started, or null when there was none. */
export function resetSecret() {
  return kind === 'reset' ? secret : null;
}
