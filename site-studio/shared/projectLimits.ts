// The most buildings and floors a project holds: what the workspace opens (`normalizeProject` in src/projectModel.js). On
// their own so that the page's lines can name them too, which projectItems.ts, the schema of them, cannot be loaded for.
export const BUILDINGS_MAX = 100;
export const FLOORS_MAX = 250;

/**
 * The most that the items of one floor may take, in bytes of their values as they are stored (version 6 story 2.6): a
 * floor is what one reading of a project answers, and what a check has 60 seconds to receive.
 */
export const FLOOR_BYTES_MAX = 10_000_000;
