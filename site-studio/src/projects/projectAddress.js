// The addresses of the projects list and of a project (story 1.7, D-1, D-5, D-6), and the page's own
// replacements of its address. The page never adds an entry to the history: it only replaces the
// address (`history.replaceState`), so Back never returns to an address it left this way. Whoever
// shows a page by its address (`main.jsx`'s `Signed`) follows `currentPath` through
// `observeAddress`, so a replacement shows the page the new address asks for.
//
// No imports, so `tests/` loads it under `node --test`.

/** The projects list's address. */
export const LIST_PATH = '/projects';

const ADDRESS_EVENT = 'site-survey-design:address';

/** The address of the project `id`. */
export function projectPath(id) {
  return `${LIST_PATH}/${id}`;
}

/** True for any address under `/projects/` with something after it: the project page's (D-6). */
export function isProjectPath(pathname) {
  return pathname.startsWith(`${LIST_PATH}/`) && pathname.length > LIST_PATH.length + 1;
}

/** True for the addresses a signed-in landing is redirected from (D-5): `/` and `/index.html`. */
export function isLandingPath(pathname) {
  return pathname === '/' || pathname === '/index.html';
}

/** The page's path now. */
export function currentPath() {
  return location.pathname;
}

/** Replaces the address with `path` (no history entry) and tells `observeAddress`'s subscribers. */
export function replaceAddress(path) {
  history.replaceState(null, '', path);
  window.dispatchEvent(new Event(ADDRESS_EVENT));
}

/** Calls `callback` whenever the path may have changed: a replacement here, or Back and Forward. */
export function observeAddress(callback) {
  window.addEventListener(ADDRESS_EVENT, callback);
  window.addEventListener('popstate', callback);
  return () => {
    window.removeEventListener(ADDRESS_EVENT, callback);
    window.removeEventListener('popstate', callback);
  };
}
