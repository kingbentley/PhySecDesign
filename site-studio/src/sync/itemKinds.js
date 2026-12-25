// How the workspace holds each kind of item that the project's store saves (story 2.2; shared/savedItems.ts), one entry
// for each kind: `list` is where a floor keeps them, `shown` makes the page's object of what the server answers, and
// `values` reads the values to save back from it. Neither changes a value: what another person or an agent saved is
// shown as it is, and a name with spaces around it, say, is not taken for an edit.
export const ITEM_KINDS = {
  obstruction: {
    list: 'barriers',
    shown: ({ id, values }) => ({
      id, name: values.name.value, kind: values.type, points: values.points, height: values.height, enabled: values.blocksViews,
    }),
    values: ({ name, kind, points, height, enabled }) => ({
      type: kind, name, points: points.map(({ lat, lng }) => ({ lat, lng })), height, blocksViews: enabled !== false,
    }),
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
