// How the workspace holds each kind of item that the project's store saves (story 2.2; shared/savedItems.ts), one entry
// for each kind. No part changes a value: what another person or an agent saved is shown as it is, and a name with spaces
// around it, say, is not taken for an edit.
//
// - `list` is where a floor keeps them, `shown` makes the page's object of what the server answers, and `values` reads
//   the values to save back from it.
// - What the list of unsaved items (SaveStatus.jsx, unsavedList.js) shows and does: `about` answers the object's kind and name, `select`
//   what the workspace selects to show where it is edited, and `at` its place on the map.
// - Why the store refused a value (unsavedReasons.js): `fields` has each value's name and, in `wrong(value, values)`, the
//   rule it breaks, or undefined when that cannot be told; `limit` how many there may be, on each floor or in the project
//   (`per`), and what they are called.
import { OBSTRUCTIONS_CALLED, OBSTRUCTIONS_PER_FLOOR, OBSTRUCTION_HEIGHT, OBSTRUCTION_NAME_MAX } from '../../shared/itemLimits.ts';
import { outlineProblem } from '../../shared/outline.ts';

/** The rule for a text of at most `max` characters, counted as the server counts them. */
const atMost = max => value => (typeof value === 'string' && [...value].length > max ? `use ${max} characters or fewer.` : undefined);
/** The rule for a number, with its name as a sentence has it. */
const between = (called, { min, max }) => value => (value >= min && value <= max ? undefined : `${called} must be from ${min} to ${max}.`);

export const ITEM_KINDS = {
  obstruction: {
    list: 'barriers',
    shown: ({ id, values }) => ({
      id, name: values.name.value, kind: values.type, points: values.points, height: values.height, enabled: values.blocksViews,
    }),
    values: ({ name, kind, points, height, enabled }) => ({
      type: kind, name, points: points.map(({ lat, lng }) => ({ lat, lng })), height, blocksViews: enabled !== false,
    }),
    about: ({ kind, name }) => ({ kind: kind === 'wall' ? 'Wall' : 'Solid obstruction', name }),
    select: id => ({ kind: 'barrier', id }),
    at: ({ points }) => {
      const middle = values => (Math.min(...values) + Math.max(...values)) / 2;
      return { lat: middle(points.map(({ lat }) => lat)), lng: middle(points.map(({ lng }) => lng)) };
    },
    fields: {
      name: { called: 'the name', wrong: atMost(OBSTRUCTION_NAME_MAX) },
      height: { called: 'the height', wrong: between('the height', OBSTRUCTION_HEIGHT) },
      // A wall is a line and may cross itself.
      points: { called: 'the outline', wrong: (points, { type } = {}) => (type === 'obstacle' && outlineProblem(points) === 'crossing' ? 'this outline crosses itself.' : undefined) },
      blocksViews: { called: 'whether it blocks views' },
      type: { called: 'its type' },
    },
    limit: { per: 'floor', max: OBSTRUCTIONS_PER_FLOOR, called: OBSTRUCTIONS_CALLED },
  },
};

/** `project` with `items`, as the server answers them, each on its floor in the order given. */
export function withItems(project, items) {
  const on = new Map(project.floors.map(({ id }) => [id, []]));
  for (const saved of items) on.get(saved.floorId)?.push(saved);
  return {
    ...project,
    floors: project.floors.map(floor => {
      const lists = Object.entries(ITEM_KINDS).map(([kind, { list, shown }]) => [list, on.get(floor.id).filter(({ item }) => item === kind).map(shown)]);
      return { ...floor, ...Object.fromEntries(lists) };
    }),
  };
}

/** Every item of a saved kind in `project`, as `{ item, id, floorId, object }`, `object` being the page's own. */
export function itemsIn(project) {
  return project.floors.flatMap(floor => Object.entries(ITEM_KINDS).flatMap(([item, { list }]) =>
    (floor[list] ?? []).map(object => ({ item, id: object.id, floorId: floor.id, object }))));
}

/**
 * `project` with `items`, as `itemsIn` answers them, back where they were: each before the first that is in its `after`, the
 * identifiers of those that come after it. One that is there already stays as it is.
 */
export function withPutBack(project, items) {
  return items.reduce((before, { item, id, floorId, after, object }) => {
    const { list } = ITEM_KINDS[item];
    return {
      ...before,
      floors: before.floors.map(floor => {
        const now = floor[list] ?? [];
        if (floor.id !== floorId || now.some(other => other.id === id)) return floor;
        const next = now.findIndex(other => after.includes(other.id));
        return { ...floor, [list]: now.toSpliced(next < 0 ? now.length : next, 0, object) };
      }),
    };
  }, project);
}

/**
 * `project` with `items`, `{ item, id, floorId, object, before }`, each as the store holds it, `object`, in place of the
 * page's own, `before`. One that the page has changed or removed since stays as it is.
 */
export function withTakenIn(project, items) {
  return items.reduce((all, { item, floorId, object, before }) => {
    const { list } = ITEM_KINDS[item];
    return { ...all, floors: all.floors.map(floor => (floor.id === floorId ? { ...floor, [list]: (floor[list] ?? []).map(now => (now === before ? object : now)) } : floor)) };
  }, project);
}

/** What the project has of the item that a row of the save state names, as `itemsIn` answers it, or undefined. */
export const itemOf = (project, { item, id }) => itemsIn(project).find(found => found.item === item && found.id === id);
