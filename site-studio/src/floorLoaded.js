// Whether the page has a floor's content (version 6 story 2.6, part 2; INV-1). A shared project opens with one floor, and
// another is read when it is first needed. One that is not loaded is `{ id, buildingId, name, notLoaded: true }`, with
// `devicesTold`, the number of its devices, while no news has made that untrue. It has no drawing and no list at all, not
// empty ones, so that code which forgets to ask fails and does not count a floor as one with nothing on it. Without a
// server every floor is loaded. These two functions are the ones that are asked; no imports, so that any module can.

/** Whether the page has all that the project holds of the floor. */
export const isLoaded = floor => !floor.notLoaded;

/** `project` with every floor's content, or null while a floor is not loaded: never the floors that happen to be there. */
export const wholeProject = project => (project.floors.every(isLoaded) ? project : null);

/** The identifiers of the floors that are not loaded, in the order of the list. */
export const floorsNotLoaded = project => project.floors.filter(floor => !isLoaded(floor)).map(floor => floor.id);
