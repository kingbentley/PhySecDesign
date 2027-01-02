import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';

// What another changes or deletes reaches the page's lists for every kind of item (version 6 story 2.4; E04-REQ-15, 16):
// through the queue's own `onTakeIn` and `withTakenIn`, one of a floor or of the project too, which its identifier names.

// The shared files import each other without an extension, as in access-tokens-client.test.mjs.
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('.') || specifier.endsWith('.ts')) throw error;
    return nextResolve(specifier + '.ts', context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const { createItemQueue } = await import('../src/projects/projectChanges.js');
const { sharedProjectModel } = await import('../src/projects/sharedProject.js');
const { ITEM_KINDS, everyItemIn, withTakenIn } = await import('../src/sync/itemKinds.js');
const { withoutPlaces } = await import('../src/deletedPlaces.js');

const uuid = () => crypto.randomUUID();
const text = value => ({ value, source: 'member', ref: 'account-1' });
const [PROJECT, BUILDING, FLOOR, CAMERA, DOOR] = [uuid(), uuid(), uuid(), uuid(), uuid()];
const points = n => [{ lat: 41 + n / 1000, lng: -87 }, { lat: 41.1, lng: -87 }, { lat: 41.1, lng: -87.1 }];
const camera = name => ({
  type: 'camera', label: 'C-01', name: text(name), lat: 41, lng: -87, bearing: 0, height: 3, fov: 72, range: 28, lens: 4, catalogId: '', model: text(''), mounting: text(''),
  requirement: text(''), notes: text(''), status: 'proposed', sensorWidth: 6, aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 6, bitrateMbps: 4, recordingPercent: 100,
});

/** The values of one item of each kind, as the server answers them, first and as changed. */
const VALUES = {
  placement: n => ({ lat: 41, lng: -87, width: 70, height: 50, rotation: n, opacity: 0.6, visible: true, locked: false, name: text('Plan'), filename: text('plan.png'), sourcePdf: null }),
  device: n => camera(`Camera ${n}`),
  obstruction: n => ({ type: 'wall', name: text(`Wall ${n}`), points: points(1), height: 3, blocksViews: true }),
  route: n => ({ name: text(`Route ${n}`), fromDeviceId: CAMERA, toDeviceId: DOOR, via: [], cableType: 'cat6', slackPercent: 10 }),
  zone: n => ({ name: text(`Zone ${n}`), type: 'other', targetLevel: null, targetPercent: 90, points: points(2) }),
  note: n => ({ title: text(`Note ${n}`), notes: text(''), measurements: [], anchor: { kind: 'point', lat: 41, lng: -87 } }),
  analysis: n => ({ area: null, targetHeight: n }),
  capacity: n => ({ retentionDays: 30 + n }),
};
const idOf = kind => (ITEM_KINDS[kind].namedByFloor ? FLOOR : ITEM_KINDS[kind].namedByProject ? PROJECT : ITEM_KINDS[kind].isName ? { building: BUILDING, floor: FLOOR }[kind] : uuid());

for (const kind of Object.keys(ITEM_KINDS)) {
  test(`a changed and a deleted item of the kind ${kind} is taken in`, async () => {
    const id = idOf(kind);
    const isName = ITEM_KINDS[kind].isName;
    const device = (one, name) => ({ item: 'device', id: one, version: 1, floorId: FLOOR, values: camera(name) });
    const item = version => ({ item: kind, id, version, ...(ITEM_KINDS[kind].namedByProject ? {} : { floorId: FLOOR }), values: VALUES[kind](version) });
    const named = (version) => ({ id, version, name: text(`Name ${version}`), ...(kind === 'floor' ? { buildingId: BUILDING } : {}) });
    const contents = {
      id: PROJECT, name: 'Plant', serverTime: '2026-12-24T12:00:00.000Z',
      buildings: [{ id: BUILDING, version: 1, name: text('Name 1') }],
      floors: [{ id: FLOOR, version: 1, buildingId: BUILDING, name: text('Name 1') }],
      items: [device(CAMERA, 'Gate'), device(DOOR, 'Door'), ...(isName ? [] : [item(1)])],
    };
    let project = sharedProjectModel(contents);
    const queue = createItemQueue({
      contents, accountId: 'account-1', mayEdit: () => true, isInUse: () => false, later: () => {},
      onTakeIn: items => { project = withTakenIn(project, items); queue.take(project); },
      // A deleted building or floor goes by a way of its own (version 6 story 2.6).
      onPlaces: ({ removed }) => { project = withoutPlaces(project, removed); queue.take(project); },
    });
    queue.take(project);
    queue.open();
    const listed = () => everyItemIn(project).find(one => one.item === kind && one.id === id)?.object;
    assert.equal(listed()?.id, id, 'the object that the page lists is named as the queue names it');
    const news = async (more, deleted = []) => {
      queue.takeNews([{ at: 't', by: {}, deleted, changed: { buildings: [], floors: [], items: [], ...more } }]);
      // Judged in a microtask.
      await new Promise(setImmediate);
    };

    await news(isName ? { [`${kind}s`]: [named(2)] } : { items: [item(2)] });
    const shown = isName ? { name: 'Name 2' } : ITEM_KINDS[kind].shown(item(2));
    assert.deepEqual(ITEM_KINDS[kind].values(listed()), ITEM_KINDS[kind].values(isName ? { ...listed(), ...shown } : shown), 'changed');

    // A building goes only once it has no floor, so its floor is deleted with it.
    await news({}, [...(kind === 'building' ? [{ item: 'floor', id: FLOOR, version: 1 }] : []), { item: kind, id, version: 2 }]);
    // A drawing's placement is never deleted: the floor keeps it.
    assert.equal(Boolean(listed()), kind === 'placement', 'deleted');
    queue.close();
  });
}

// What the page takes in replaces only an object with the values it was decided on, whatever its identifier. This is no
// guard of INV-2: the queue has by then moved to the store's version, so a value kept here would be sent over it. That the
// page draws what it has set before the queue decides (`drawNow`, saveQueue.js) is the guard, in
// browser-tests/project-news-changes.spec.mjs.
test('what the page has changed or removed since it was decided on is not replaced, taken away or brought back', () => {
  const wall = height => ({ id: DOOR, name: 'Wall 1', kind: 'wall', points: points(1), height, enabled: true });
  const project = { floors: [{ id: FLOOR, barriers: [wall(4)] }] };
  const taken = object => withTakenIn(project, [{ item: 'obstruction', id: DOOR, floorId: FLOOR, object, before: wall(3) }]).floors[0].barriers;
  assert.deepEqual([taken(wall(7)), taken(null)], [[wall(4)], [wall(4)]]);
  const gone = { floors: [{ id: FLOOR, barriers: [] }] };
  assert.deepEqual(withTakenIn(gone, [{ item: 'obstruction', id: DOOR, floorId: FLOOR, object: wall(7), before: wall(3) }]).floors[0].barriers, []);
});
