// The limits of a project's items that the page's model and the store share (story 2.2; standing rule 6). No import
// here: the package with no server loads this through src/projectModel.js, without the server's rules.

/** The most walls and solid obstructions on one floor. */
export const OBSTRUCTIONS_PER_FLOOR = 100;
/** What they are called together, in a message on that limit. */
export const OBSTRUCTIONS_CALLED = "walls and obstructions";
/** The most characters an obstruction's name has. */
export const OBSTRUCTION_NAME_MAX = 100;
/** From the floor to the top, in metres. */
export const OBSTRUCTION_HEIGHT = { min: 0.1, max: 50 } as const;
/** The most points a drawn line or outline has. */
export const POINTS_MAX = 100;
/** Where the map ends, in degrees: north and south, east and west. */
export const LATITUDE_LIMIT = 85;
export const LONGITUDE_LIMIT = 180;
