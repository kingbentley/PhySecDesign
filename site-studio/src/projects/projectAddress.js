// The addresses of the projects list and of a project (story 1.7, D-1, D-5, D-6), and the page's own
// replacements of its address. A replacement (`replaceAddress`, `history.replaceState`) adds no entry
// to the history, so Back never returns to an address left this way. The one place that adds an entry
// is Administration's `openInPage` (src/admin/openInPage.js, SCRUM-308), from which Back returns in the
// same document. Whoever shows a page by its address (`main.jsx`'s `Signed`) follows `currentPath`
// through `observeAddress`, so a replacement, Back and Forward show the page the address asks for.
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

/**
 * The canonical address of the project a path under `/projects/` names (story 1.7, spec 4; D-8):
 * `/projects/<id>` with the identifier in lower case, for a path that is `/projects/<id>` or
 * `/projects/<id>/` and whose identifier, in lower case, matches `idPattern` (shared/projects.ts's
 * `PROJECT_ID_PATTERN`, passed in so that this module keeps no imports). Null for anything else:
 * "Project not found", with no request.
 */
export function canonicalProjectPath(pathname, idPattern) {
  const rest = pathname.startsWith(`${LIST_PATH}/`) ? pathname.slice(LIST_PATH.length + 1) : null;
  if (rest === null) return null;
  const id = (rest.endsWith('/') ? rest.slice(0, -1) : rest).toLowerCase();
  if (id.includes('/') || !idPattern.test(id)) return null;
  return projectPath(id);
}
