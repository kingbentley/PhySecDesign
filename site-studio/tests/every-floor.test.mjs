// Not loaded is not empty (version 6 story 2.6, part 2; INV-1 to INV-3; E06-REQ-10, 16 to 23, 25, 27, 28, 30): the
// model of a project opened with one floor, what the bill of materials, the capacity plan, the report of all floors and
// the project file do with a floor that is not loaded, and what the queue does as a floor is taken in and as news of one
// arrives. The line of requests is in floor-loading.test.mjs, and against the real store in
// server-tests/project-floors-random.test.ts.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import test, { describe } from 'node:test';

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
const { sharedProjectModel, withLoaded, withoutCounts, withName } = await import('../src/projects/sharedProject.js');
const { ITEM_KINDS, everyItemIn, takeLabels, withItem, withNumbers, withPlaced, withPutBack, withTakenIn } = await import('../src/sync/itemKinds.js');
const { floorsNotLoaded, isLoaded, wholeProject } = await import('../src/floorLoaded.js');
const { buildBOM } = await import('../src/materials.js');
const { buildCapacityPlan } = await import('../src/capacity.js');
const { exportPortableProject } = await import('../src/projectModel.js');
const { buildDesignReport } = await import('../src/designReport.js');
const { decidePutBack, leftLine, putBackPage } = await import('../src/account/putBack.js');
const { unfinishedNumber } = await import('../src/deviceLabel.js');

const uuid = () => crypto.randomUUID();
const text = value => ({ value, source: 'member', ref: 'account-1' });
const [PROJECT, BUILDING, ONE, TWO, THREE] = [uuid(), uuid(), uuid(), uuid(), uuid()];
const points = n => [{ lat: 41 + n / 1000, lng: -87 }, { lat: 41.1, lng: -87 }, { lat: 41.1, lng: -87.1 }];
const camera = (label, name = label) => ({
  type: 'camera', label, name: text(name), lat: 41 + Number(label.slice(-1)) / 10000, lng: -87, bearing: 0, height: 3, fov: 72, range: 28, lens: 4, catalogId: '', model: text(''), mounting: text(''),
  requirement: text(''), notes: text(''), status: 'proposed', sensorWidth: 8 * Math.tan(Math.PI / 5), aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 6, bitrateMbps: 4, recordingPercent: 100,
});
const wall = (name, height = 3) => ({ type: 'wall', name: text(name), points: points(1), height, blocksViews: true });
const item = (kind, id, floorId, values, version = 1) => ({ item: kind, id, floorId, version, values });
const IDS = { gate: uuid(), door: uuid(), wallOne: uuid(), wallTwo: uuid(), wallThree: uuid(), hall: uuid(), yard: uuid() };

/** Everything the store holds, by floor: every kind of item on the second floor. */
const STORE = {
  [ONE]: [item('device', IDS.gate, ONE, camera('C-01', 'Gate')), item('obstruction', IDS.wallOne, ONE, wall('Wall 1'))],
  [TWO]: [
    item('device', IDS.door, TWO, camera('C-02', 'Door')), item('device', IDS.hall, TWO, camera('C-03', 'Hall')),
    item('obstruction', IDS.wallTwo, TWO, wall('Wall 2')),
    item('route', uuid(), TWO, { name: text('Run'), fromDeviceId: IDS.door, toDeviceId: IDS.hall, via: [], cableType: 'cat6', slackPercent: 10 }),
    item('zone', uuid(), TWO, { name: text('Vault'), type: 'other', targetLevel: null, targetPercent: 90, points: points(2) }),
    item('note', uuid(), TWO, { title: text('Ceiling'), notes: text(''), measurements: [], anchor: { kind: 'point', lat: 41, lng: -87 } }),
    item('placement', TWO, TWO, { lat: 41, lng: -87, width: 70, height: 50, rotation: 5, opacity: 0.6, visible: true, locked: false, name: text('Plan'), filename: text('plan.png'), sourcePdf: null }),
    item('analysis', TWO, TWO, { area: null, targetHeight: 2 }),
  ],
  [THREE]: [item('device', IDS.yard, THREE, camera('C-04', 'Yard')), item('obstruction', IDS.wallThree, THREE, wall('Wall 3'))],
};
const floorListed = (id, name) => ({ id, version: 1, buildingId: BUILDING, name: text(name), devices: STORE[id].filter(one => one.item === 'device').length });
/** A reading of the floors `read`, as `readFloors` of projectsClient.js joins one. */
const reading = (read = [ONE]) => ({
  id: PROJECT, name: 'Plant', serverTime: '2026-12-24T12:00:00.000Z',
  buildings: [{ id: BUILDING, version: 1, name: text('Building A') }],
  floors: [floorListed(ONE, 'Ground floor'), floorListed(TWO, 'First floor'), floorListed(THREE, 'Second floor')],
  items: read.flatMap(id => STORE[id]),
  floorsRead: new Set(read),
});

/** The page as App.jsx wires the queue to it, on a project opened with the first floor. */
function page({ read = [ONE], contents = reading(read), ...more } = {}) {
  const made = { project: sharedProjectModel(contents), sent: [], rows: [], counted: [], failed: 0, fails: false };
  const taken = new Map();
  const queue = createItemQueue({
    contents, accountId: 'account-1', mayEdit: () => true, isInUse: () => false, later: () => {},
    onStates: rows => { made.rows = rows; },
    onFailed: () => { made.failed += 1; },
    onFloor({ floorId, items }) {
      if (made.fails) throw new Error('cannot draw');
      made.project = withLoaded(made.project, floorId, items);
      queue.take(made.project);
    },
    onDeviceNews(floors) { made.counted.push(...floors); made.project = withoutCounts(made.project, floors); queue.take(made.project); },
    onTakeIn: items => { made.project = withTakenIn(made.project, items); queue.take(made.project); },
    onNumbered: devices => { takeLabels(taken, devices); made.project = withNumbers(made.project, devices, [...taken.values()]); queue.take(made.project); },
    ask: async request => { made.sent.push(request.changes[0]); return new Promise(() => {}); },
    ...more,
  });
  queue.open();
  queue.take(made.project);
  made.queue = queue;
  made.taken = taken;
  made.edit = update => { made.project = update(made.project); queue.take(made.project); };
  made.floor = id => made.project.floors.find(floor => floor.id === id);
  return made;
}
const settle = () => new Promise(resolve => setTimeout(resolve));
const news = (changed = {}, deleted = []) => [{ at: '2026-12-24T12:00:01.000Z', by: { accountId: 'account-2', name: 'Bob', tokenName: null }, changed: { buildings: [], floors: [], items: [], ...changed }, deleted }];
const names = (project, floorId, list = 'barriers') => project.floors.find(floor => floor.id === floorId)[list].map(one => one.name);

describe('a floor that is not loaded has no lists (INV-1; E06-REQ-10, 16)', () => {
  test('only its name, its building, that it is not loaded and the number of its devices', () => {
    const project = sharedProjectModel(reading());
    assert.deepEqual(Object.keys(project.floors[1]).sort(), ['buildingId', 'devicesTold', 'id', 'name', 'notLoaded']);
    assert.equal(project.floors[1].devicesTold, 2);
    assert.deepEqual([isLoaded(project.floors[0]), isLoaded(project.floors[1])], [true, false]);
    assert.equal(wholeProject(project), null);
    assert.deepEqual(floorsNotLoaded(project), [TWO, THREE]);
    assert.deepEqual(everyItemIn(project).filter(one => one.floorId === TWO && !ITEM_KINDS[one.item].isName), []);
  });

  test('a reading that does not say which floors it read has every one loaded, as a project without a server (E06-REQ-30)', () => {
    const { floorsRead, ...every } = reading([ONE, TWO, THREE]);
    const project = sharedProjectModel(every);
    assert.equal(wholeProject(project), project);
  });

  test('a floor that is taken in is just as one that the opening read', () => {
    const late = withLoaded(sharedProjectModel(reading()), TWO, STORE[TWO]);
    const early = sharedProjectModel(reading([ONE, TWO]));
    assert.deepEqual(late.floors[1], early.floors[1]);
    assert.deepEqual(late.floors[0], early.floors[0]);
    assert.equal(withLoaded(late, TWO, []), late, 'one that is loaded stays as it is');
  });

  test('nothing gives it a part: what changes a floor refuses it, and what names items of others leaves it as it is', () => {
    const project = sharedProjectModel(reading());
    const shaped = ITEM_KINDS.obstruction.shown(STORE[TWO][2]);
    assert.throws(() => withItem(project, { item: 'obstruction', id: IDS.wallTwo, floorId: TWO }, shaped), /not loaded/);
    assert.throws(() => withPutBack(project, [{ item: 'obstruction', id: IDS.wallTwo, floorId: TWO, after: [], object: shaped }]), /not loaded/);
    assert.throws(() => withTakenIn(project, [{ item: 'obstruction', id: IDS.wallTwo, floorId: TWO, object: shaped }]), /not loaded/);
    assert.throws(() => withPlaced(project, TWO, { id: uuid(), type: 'camera' }, 'C', []), /not loaded/);
    assert.deepEqual(withNumbers(project, [{ id: IDS.door, type: 'camera', label: 'C-02' }], []).floors[1], project.floors[1]);
    assert.deepEqual(withName(project, 'floor', TWO, 'Loft').floors[1], { ...project.floors[1], name: 'Loft' }, 'a name needs no floor');
  });
});

describe('what needs every floor (E06-REQ-18; INV-1)', () => {
  const part = () => sharedProjectModel(reading());
  const loaded = () => withLoaded(withLoaded(part(), TWO, STORE[TWO]), THREE, STORE[THREE]);

  test('the bill of materials is not made of a part, and of the whole counts every floor', () => {
    assert.throws(() => buildBOM(part()), /Not every floor/);
    const rows = buildBOM(loaded());
    assert.equal(rows.filter(row => row.category === 'equipment').reduce((sum, row) => sum + row.quantity, 0), 4);
    assert.equal(rows.filter(row => row.category === 'cable').length, 1, 'the route of the second floor');
  });

  test('the capacity plan is not made of a part, and of the whole holds the cameras of every floor', () => {
    assert.throws(() => buildCapacityPlan(part()), /Not every floor/);
    assert.equal(buildCapacityPlan(loaded()).cameras.length, 4);
  });

  test('no project file is made of a part; of the whole it holds an item of every floor', async () => {
    await assert.rejects(exportPortableProject({ ...part(), revisions: [] }), /Not every floor/);
    const file = await exportPortableProject({ ...loaded(), revisions: [] });
    assert.deepEqual(file.floors.map(floor => floor.barriers.map(one => one.name)), [['Wall 1'], ['Wall 2'], ['Wall 3']]);
  });

  test('no report is made of a floor that is not loaded; a report of the floor shown needs no other', async () => {
    await assert.rejects(buildDesignReport(part(), { floorIds: [ONE, TWO, THREE], paper: 'letter', coverage: 'none' }), /Not every floor of this report is loaded/);
    // Past the model's rules, the report is drawn on a canvas, which there is none of here.
    await assert.rejects(buildDesignReport(part(), { floorIds: [ONE], paper: 'letter', coverage: 'none' }), { name: 'ReferenceError', message: /document is not defined/ });
  });

  test('a guess of a number is only ever on a floor that the page has, so no other floor holds a file back', () => {
    assert.equal(unfinishedNumber(part()), '');
  });
});

describe('a floor taken in edits nothing (E06-REQ-22; INV-3)', () => {
  test('every kind of item, while an edit waits on another floor: no request, no row, no deletion, and the edit goes as it would have', async () => {
    const alone = page();
    alone.edit(project => withItem(project, { item: 'obstruction', id: IDS.wallOne, floorId: ONE }, { ...project.floors[0].barriers[0], height: 4 }));
    await settle();
    const withoutLoading = alone.sent.map(({ action, item: kind, id, values }) => ({ action, item: kind, id, values }));

    const made = page();
    made.edit(project => withItem(project, { item: 'obstruction', id: IDS.wallOne, floorId: ONE }, { ...project.floors[0].barriers[0], height: 4 }));
    await settle();
    assert.equal(made.queue.load(TWO, STORE[TWO]), true);
    await settle();
    assert.deepEqual(made.sent.map(({ action, item: kind, id, values }) => ({ action, item: kind, id, values })), withoutLoading);
    assert.deepEqual(made.rows.map(row => row.id), [IDS.wallOne]);
    assert.deepEqual(names(made.project, TWO), ['Wall 2']);
    for (const one of STORE[TWO]) assert.equal(made.queue.isHeld(one), true, `${one.item} is held`);
    // The floor taken in again is nothing.
    const before = made.project;
    assert.equal(made.queue.load(TWO, []), true);
    assert.equal(made.project, before);
  });

  test('a page that fails as it is given the floor: nothing more is sent, and the floor is not loaded', async () => {
    const made = page();
    made.fails = true;
    const { error } = console;
    console.error = () => {};
    try {
      assert.throws(() => made.queue.load(TWO, STORE[TWO]), /cannot show/);
    } finally {
      console.error = error;
    }
    assert.equal(made.failed, 1);
    assert.equal(isLoaded(made.floor(TWO)), false);
    assert.equal(made.queue.isHeld(STORE[TWO][0]), false);
    made.edit(project => withItem(project, { item: 'obstruction', id: IDS.wallOne, floorId: ONE }, { ...project.floors[0].barriers[0], height: 5 }));
    await settle();
    assert.deepEqual(made.sent, []);
  });
});

describe('news of a floor that is not loaded (E06-REQ-17, 20, 23)', () => {
  const newDevice = item('device', uuid(), TWO, camera('C-09', 'New'));

  test('a wall added, changed and deleted there puts nothing on the page, and the number of devices stays', async () => {
    const made = page();
    made.queue.takeNews(news({ items: [item('obstruction', uuid(), TWO, wall('Theirs')), item('obstruction', IDS.wallTwo, TWO, wall('Renamed'), 2)] }));
    await settle();
    assert.equal(isLoaded(made.floor(TWO)), false);
    assert.equal(made.floor(TWO).devicesTold, 2);
    assert.deepEqual([made.counted, made.sent, made.rows], [[], [], []]);
    assert.equal(made.queue.known({ item: 'obstruction', id: IDS.wallTwo }), null, 'nothing of it is kept');
  });

  test('a device there takes the number from that floor alone', async () => {
    const made = page();
    made.queue.takeNews(news({ items: [newDevice] }));
    await settle();
    assert.deepEqual([made.floor(TWO).devicesTold, made.floor(THREE).devicesTold, made.counted], [undefined, 1, [TWO]]);
    assert.equal(made.queue.known(newDevice), null);
  });

  test('a deletion of a device that the page does not have says no floor: the number goes from every floor not loaded', async () => {
    const made = page();
    made.queue.takeNews(news({}, [{ item: 'device', id: IDS.door, version: 1 }]));
    await settle();
    assert.deepEqual([made.floor(TWO).devicesTold, made.floor(THREE).devicesTold], [undefined, undefined]);
    const known = page();
    known.queue.takeNews(news({}, [{ item: 'device', id: IDS.gate, version: 1 }]));
    await settle();
    assert.equal(known.floor(TWO).devicesTold, 2, 'one that the page has is on a floor that is loaded');
  });

  test('a name goes in, and the floor keeps being not loaded', async () => {
    const made = page();
    made.queue.takeNews(news({ floors: [{ id: TWO, version: 2, buildingId: BUILDING, name: text('Loft') }] }));
    await settle();
    assert.deepEqual([made.floor(TWO).name, isLoaded(made.floor(TWO))], ['Loft', false]);
  });

  test('a floor that a check adds is loaded, with what the same answer holds of it and what comes later', async () => {
    for (const isOneAnswer of [true, false]) {
      const made = page();
      const [building, floor, id] = [uuid(), uuid(), uuid()];
      const added = { buildings: [{ id: building, version: 1, name: text('Annex') }], floors: [{ id: floor, version: 1, buildingId: building, name: text('Ground floor') }] };
      const onIt = { items: [item('obstruction', id, floor, wall('Annex wall'))] };
      if (isOneAnswer) made.queue.takeNews(news({ ...added, ...onIt }));
      else { made.queue.takeNews(news(added)); await settle(); made.queue.takeNews(news(onIt)); }
      await settle();
      assert.deepEqual(names(made.project, floor), ['Annex wall'], `in ${isOneAnswer ? 'one answer' : 'two'}`);
      assert.equal(isLoaded(made.floor(floor)), true);
    }
  });

  test('news after a floor was read is judged by its version: older nothing, newer shown, and an item deleted before the reading does not come back', async () => {
    const made = page();
    // The check's part before the reading told of a wall that was deleted before the reading, which does not hold it.
    const gone = uuid();
    made.queue.load(TWO, [item('obstruction', IDS.wallTwo, TWO, wall('Newest'), 3)]);
    made.queue.takeNews([...news({ items: [item('obstruction', gone, TWO, wall('Gone')), item('obstruction', IDS.wallTwo, TWO, wall('Older'), 2)] }), ...news({}, [{ item: 'obstruction', id: gone, version: 1 }])]);
    await settle();
    assert.deepEqual(names(made.project, TWO), ['Newest']);
    made.queue.takeNews(news({ items: [item('obstruction', IDS.wallTwo, TWO, wall('Later'), 4)] }));
    await settle();
    assert.deepEqual(names(made.project, TWO), ['Later']);
    made.queue.takeNews(news({}, [{ item: 'obstruction', id: IDS.wallTwo, version: 4 }]));
    await settle();
    assert.deepEqual([names(made.project, TWO), made.sent, made.rows], [[], [], []]);
  });
});

describe('a look for a lost save (E06-REQ-08, 20)', () => {
  test('asks for the floors of the items not saved, and what it finds elsewhere puts nothing on the page', async () => {
    const asked = [];
    const timers = [];
    const made = page({
      later: run => timers.push(run),
      // A reply that cannot be read, four times, has the queue look in the project.
      ask: async () => ({ status: 200, body: {} }),
      look: async floors => {
        asked.push(floors);
        // The reading holds a floor that was not asked for, as the first floor comes where none is named.
        return { kind: 'found', project: { role: 'editor', serverTime: '2026-12-24T12:00:00.000Z', buildings: [], floors: [], items: [...STORE[ONE], ...STORE[TWO]], floorsRead: new Set([ONE, TWO]) } };
      },
    });
    made.edit(project => withItem(project, { item: 'obstruction', id: IDS.wallOne, floorId: ONE }, { ...project.floors[0].barriers[0], height: 9 }));
    for (let n = 0; n < 40 && !asked.length; n += 1) { await settle(); timers.splice(0).forEach(run => run()); }
    await settle();
    assert.deepEqual(asked[0], [ONE]);
    assert.equal(isLoaded(made.floor(TWO)), false);
  });
});

describe('a new device before the store numbers it (E06-REQ-28)', () => {
  test('is guessed from the devices that the page knows, marked provisional, and gives way as the floor with its number is read', async () => {
    const made = page();
    const id = uuid();
    const device = { ...ITEM_KINDS.device.shown(STORE[ONE][0]), id, name: 'Placed', label: undefined, provisional: true };
    made.edit(project => withPlaced(project, ONE, device, 'C', [...made.taken.values()]));
    const label = () => made.floor(ONE).devices.find(one => one.id === id);
    assert.deepEqual([label().label, label().provisional], ['C-02', true]);
    made.queue.load(TWO, STORE[TWO]);
    await settle();
    assert.deepEqual([label().label, label().provisional], ['C-04', true]);
  });
});

describe('a kept edit of a floor that is not loaded is not judged (E06-REQ-27)', () => {
  const edit = (more = {}) => ({ item: 'obstruction', id: IDS.wallTwo, floorId: TWO, kind: 'Wall', name: 'Wall 2', place: '', action: 'change', version: 1, values: { height: 5 }, sent: [], ...more });
  const rows = (...edits) => edits.map((each, n) => ({ key: `key-${n}`, item: each.item, id: each.id, keptAt: 10 + n, edit: each }));
  const judged = (made, ...edits) => decidePutBack(rows(...edits), putBackPage({ project: made.project, queue: made.queue, busy: () => false, openedAt: 1000 })).map(one => one.outcome);

  test('none is called deleted or saved because its floor was not there; read, it is judged as any', async () => {
    const edits = [edit(), edit({ action: 'delete', values: undefined }), edit({ action: 'add', id: uuid(), version: null, values: ITEM_KINDS.obstruction.values(ITEM_KINDS.obstruction.shown(STORE[TWO][2])) }), edit({ why: 'deleted' })];
    const made = page();
    for (const one of edits) assert.deepEqual(judged(made, one), ['notLoaded'], one.action);
    assert.deepEqual(judged(made, edit({ action: 'typed', values: undefined, typed: [] })), ['copy']);
    assert.equal(judged(made, edit({ item: 'floor', id: TWO, floorId: TWO, values: { name: 'Loft' } }))[0], 'put', 'a name needs no floor');
    made.queue.load(TWO, STORE[TWO]);
    await settle();
    assert.deepEqual(judged(made, edit()), ['put']);
  });

  test('its line in the offer', () => {
    assert.deepEqual(leftLine(edit(), 'notLoaded'), ['not put back: its floor could not be loaded. Try again.']);
  });
});
