// Administration's addresses (story 1.10, spec 4; D-1; story 1.12, spec 2, D-1). `/administration/users`
// shows the Users table; `/administration/users/<id>`, the id decoded once, names a person's detail
// (spec 6's `UserDetail.jsx`). `/administration/projects` shows the Projects table (story 1.12);
// `/administration/projects/<id>`, the id decoded once, names a project's members, and a segment
// that is not a project identifier (a lower-case UUID) is replaced by `/administration/projects`, so
// no request is sent that `invalid_input` would refuse for ever (review E1). Every other address
// under `/administration`, an empty or multi-segment id included, is replaced by
// `/administration/users` (through `projectAddress.js`'s `replaceAddress`, so no history entry is
// added). Every address outside `/administration` keeps story 1.7's rules (main.jsx's `Signed`).
// `/administration/activity` shows the Activity section (story 1.14, spec 4; D-9); an address under
// it is replaced by `/administration/users`, as every other address is. `/administration/settings`
// shows the Settings section (story 1.15, spec 6; D-14), and an address under it is replaced the same way.
//
// No imports, so `tests/` loads it under `node --test`.

/** Administration's own address, and the start of every address under it. */
export const ADMINISTRATION_PATH = '/administration';

/** The Users table's address, which every other Administration address is replaced by. */
export const USERS_PATH = `${ADMINISTRATION_PATH}/users`;

/** The Projects table's address (story 1.12, D-1). */
export const PROJECTS_PATH = `${ADMINISTRATION_PATH}/projects`;

/** The Activity section's address (story 1.14, D-9). */
export const ACTIVITY_PATH = `${ADMINISTRATION_PATH}/activity`;

/** The Settings section's address (story 1.15, D-14). */
export const SETTINGS_PATH = `${ADMINISTRATION_PATH}/settings`;

/**
 * A project's identifier: a lower-case UUID. A copy of shared/projects.ts's `PROJECT_ID_PATTERN`
 * (this module has no imports), pinned equal to it by `tests/administration-address.test.mjs`.
 */
export const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** True for `/administration` and every address under it. */
export function isAdministrationPath(pathname) {
  return pathname === ADMINISTRATION_PATH || pathname.startsWith(`${ADMINISTRATION_PATH}/`);
}

/** The one segment after `prefix`, decoded once; null when it is empty, holds a slash or cannot be decoded. */
function oneSegment(pathname, prefix) {
  const segment = pathname.slice(prefix.length);
  if (segment.length === 0 || segment.includes('/')) return null;
  try {
    return decodeURIComponent(segment);
  } catch {
    // Not decodable: no id can be read from it, so it is replaced like any other address.
    return null;
  }
}

/**
 * What an Administration address shows: `{ view: 'users' }`, `{ view: 'detail', userId }` (the one
 * segment after `/administration/users/`, decoded once), `{ view: 'projects' }`, `{ view: 'activity' }`
 * (story 1.14), `{ view: 'settings' }` (story 1.15), `{ view: 'members', projectId }` (the one segment after `/administration/projects/`,
 * decoded once, a project identifier), or `{ view: 'replace', path }`: `/administration/projects` for
 * a segment there that is not a project identifier, otherwise `/administration/users` for every other
 * address under `/administration` (an empty or multi-segment id, or one that cannot be decoded).
 */
export function administrationView(pathname) {
  if (pathname === USERS_PATH) return { view: 'users' };
  if (pathname === PROJECTS_PATH) return { view: 'projects' };
  if (pathname === ACTIVITY_PATH) return { view: 'activity' };
  if (pathname === SETTINGS_PATH) return { view: 'settings' };
  const usersPrefix = `${USERS_PATH}/`;
  if (pathname.startsWith(usersPrefix)) {
    const userId = oneSegment(pathname, usersPrefix);
    if (userId !== null) return { view: 'detail', userId };
  }
  const projectsPrefix = `${PROJECTS_PATH}/`;
  if (pathname.startsWith(projectsPrefix)) {
    const projectId = oneSegment(pathname, projectsPrefix);
    if (projectId !== null) {
      return PROJECT_ID_PATTERN.test(projectId) ? { view: 'members', projectId } : { view: 'replace', path: PROJECTS_PATH };
    }
  }
  return { view: 'replace', path: USERS_PATH };
}

/** The detail address of the person `id`: the id encoded once, so `administrationView` gives it back. */
export function userPath(id) {
  return `${USERS_PATH}/${encodeURIComponent(id)}`;
}

/** The members address of the project `id`: the id encoded once, so `administrationView` gives it back. */
export function projectAdminPath(id) {
  return `${PROJECTS_PATH}/${encodeURIComponent(id)}`;
}
