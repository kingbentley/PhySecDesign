// Administration's addresses (story 1.10, spec 4; D-1). `/administration/users` shows the Users
// table; `/administration/users/<id>`, the id decoded once, names a person's detail (spec 6 draws
// it; until then the table shows there); every other address under `/administration`, an empty or
// multi-segment id included, is replaced by `/administration/users` (through
// `projectAddress.js`'s `replaceAddress`, so no history entry is added). Every address outside
// `/administration` keeps story 1.7's rules (main.jsx's `Signed`).
//
// No imports, so `tests/` loads it under `node --test`.

/** Administration's own address, and the start of every address under it. */
export const ADMINISTRATION_PATH = '/administration';

/** The Users table's address, which every other Administration address is replaced by. */
export const USERS_PATH = `${ADMINISTRATION_PATH}/users`;

/** True for `/administration` and every address under it. */
export function isAdministrationPath(pathname) {
  return pathname === ADMINISTRATION_PATH || pathname.startsWith(`${ADMINISTRATION_PATH}/`);
}

/**
 * What an Administration address shows: `{ view: 'users' }`, `{ view: 'detail', userId }` (the one
 * segment after `/administration/users/`, decoded once), or `{ view: 'replace', path }` for every
 * other address under `/administration`: an empty or multi-segment id, or one that cannot be decoded.
 */
export function administrationView(pathname) {
  if (pathname === USERS_PATH) return { view: 'users' };
  const prefix = `${USERS_PATH}/`;
  if (pathname.startsWith(prefix)) {
    const segment = pathname.slice(prefix.length);
    if (segment.length > 0 && !segment.includes('/')) {
      try {
        return { view: 'detail', userId: decodeURIComponent(segment) };
      } catch {
        // Not decodable: no id can be read from it, so it is replaced like any other address.
      }
    }
  }
  return { view: 'replace', path: USERS_PATH };
}

/** The detail address of the person `id`: the id encoded once, so `administrationView` gives it back. */
export function userPath(id) {
  return `${USERS_PATH}/${encodeURIComponent(id)}`;
}
