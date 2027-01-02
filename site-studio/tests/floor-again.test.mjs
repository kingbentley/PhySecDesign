// Unsaved work on a deleted floor, added again as a new floor (version 6 story 2.6, part 5; E06-REQ-61 to 65; INV-2,
// INV-3): the floor that is made (src/floorAgain.js), and the queue as the page has it (src/sync/saveQueue.js).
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
const { createItemQueue, SHARED_NAME_RULES } = await import('../src/projects/projectChanges.js');
const { sharedProjectModel, withLoaded, withName, nameRemoved, withAdded } = await import('../src/projects/sharedProject.js');
const { ITEM_KINDS, floorKinds, listOf, takeLabels, withItem, withNumbers, withTakenIn } = await import('../src/sync/itemKinds.js');
const { liveProject, rowsOn, withoutPlaces } = await import('../src/deletedPlaces.js');
const { countOn, floorAgain } = await import('../src/floorAgain.js');
const { notSaved, SAVING, UNSAVED } = await import('../src/sync/saveState.js');
const { REASONS, waitingFor } = await import('../src/sync/unsavedReasons.js');
const { refusalBody } = await import('../shared/refusal.ts');
const { NO_ANSWER } = await import('../src/admin/postJson.js');
const { createBlankPlan } = await import('../src/projectModel.js');
const { decidePutBack, putBackKept, putBackPage } = await import('../src/account/putBack.js');

const uuid = () => crypto.randomUUID();
const text = value => ({ value, source: 'member', ref: 'account-1' });
const [PROJECT, BUILDING, ANNEXE, SHOWN, OTHER] = [uuid(), uuid(), uuid(), uuid(), uuid()];
const points = [{ lat: 41, lng: -87 }, { lat: 41.1, lng: -87 }];
const wallOn = (floorId, id = uuid(), name = 'Wall', version = 1) => ({ item: 'obstruction', id, floorId, version, values: { type: 'wall', name: text(name), points, height: 3, blocksViews: true } });
const camera = (floorId, id = uuid()) => ({ item: 'device', id, floorId, version: 1, values: { type: 'camera', label: 'C-01', name: text('Yard'), lat: 41, lng: -87, bearing: 0, height: 3, fov: 72, range: 28, lens: 4, catalogId: '', model: text(''), mounting: text(''), requirement: text(''), notes: text(''), status: 'proposed', sensorWidth: 8 * Math.tan(Math.PI / 5), aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 6, bitrateMbps: 4, recordingPercent: 100 } });
const placement = floorId => ({ item: 'placement', id: floorId, floorId, version: 1, values: { lat: 41, lng: -87, width: 70, height: 50, rotation: 5, opacity: 0.6, visible: true, locked: false, name: text('Plan'), filename: text('plan.png'), sourcePdf: null } });
const barrier = (id = uuid(), name = 'New wall') => ({ id, name, kind: 'wall', points, height: 3, enabled: true });

const BOB = { accountId: 'account-2', name: 'Bob', tokenName: null };
const deletion = (...deleted) => [{ at: '2026-12-24T12:00:01.000Z', by: BOB, changed: { buildings: [], floors: [], items: [] }, deleted: deleted.map(([item, id, version = 1]) => ({ item, id, version })) }];
const settle = () => new Promise(resolve => setTimeout(resolve));

/**
 * The page as App.jsx wires the queue to it: a project of two buildings, `SHOWN` in the first, which is shown, and
 * `OTHER` in the second. What the page shows, has begun or has a form for is `made.shown`, `made.begun` and `made.form`.
 */
function page({ items = [], read = [SHOWN, OTHER], ...more } = {}) {
  const floor = (id, buildingId, name) => ({ id, version: 1, buildingId, name: text(name), devices: items.filter(one => one.item === 'device' && one.floorId === id).length });
  const contents = {
    id: PROJECT, name: 'Plant', serverTime: '2026-12-24T12:00:00.000Z',
    buildings: [{ id: BUILDING, version: 1, name: text('Building A') }, { id: ANNEXE, version: 1, name: text('Annexe') }],
    floors: [floor(SHOWN, BUILDING, 'Ground floor'), floor(OTHER, ANNEXE, 'Loft')],
    items: items.filter(one => read.includes(one.floorId)),
    floorsRead: new Set(read),
  };
  const made = { project: sharedProjectModel(contents), sent: [], rows: new Map(), places: [], removed: [], shown: SHOWN, form: null, typed: new Set(), may: true, inUse: new Set(), tries: [] };
  const taken = new Map();
  const queue = createItemQueue({
    contents, accountId: 'account-1', mayEdit: () => made.may, later: run => { made.tries.push(run); },
    isInUse: ({ id }) => made.inUse.has(id),
    isPlaceInUse: (item, id) => (item === 'floor' ? made.shown === id || made.typed.has(id) || (made.form?.item === 'floor' && made.form.id === id)
      : Boolean(made.form) && (made.form.item === 'building' ? made.form.id === id : made.form.item === 'newFloor' && made.form.buildingId === id)),
    onStates: rows => { made.rows = notSaved(rows); },
    onPlaces: ({ places, removed }) => {
      made.places = places;
      made.removed.push(...removed);
      // As App.jsx has it: the queue is given the project only where that is another.
      const before = made.project;
      made.project = withoutPlaces(made.project, removed);
      if (made.project !== before) queue.take(made.project);
    },
    onTakeIn: list => { made.project = withTakenIn(made.project, list); queue.take(made.project); },
    onNumbered: devices => { takeLabels(taken, devices); made.project = withNumbers(made.project, devices, [...taken.values()]); queue.take(made.project); },
    onFloor: ({ floorId, items: found }) => { made.project = withLoaded(made.project, floorId, found); queue.take(made.project); },
    ask: request => new Promise(answer => { made.sent.push({ change: request.changes[0], answer }); }),
    ...more,
  });
  queue.open();
  queue.take(made.project);
  made.queue = queue;
  made.edit = async update => { made.project = update(made.project); queue.take(made.project); await settle(); };
  made.news = async operations => { queue.takeNews(operations); await settle(); };
  /** Another floor is shown, or a form is closed: what App.jsx has the queue judge again. */
  made.judge = async () => { queue.judgeNews(); await settle(); };
  made.answer = async (outcome, at = made.sent.length - 1) => { made.sent[at].answer(outcome); await settle(); };
  made.has = id => made.project.floors.some(one => one.id === id) || made.project.buildings.some(one => one.id === id);
  made.floor = id => made.project.floors.find(one => one.id === id);
  made.row = (item, id) => made.rows.get(`${item} ${id}`);
  return made;
}
const addWall = (floorId, wall = barrier()) => project => withItem(project, { item: 'obstruction', id: wall.id, floorId }, wall);
const notFound = field => ({ status: 404, body: refusalBody('item_not_found', { field }) });
const saved = (...items) => ({ status: 200, body: { buildings: [], floors: [], items, deleted: [] } });


const cameraNamed = (name, label) => ({ id: uuid(), type: 'camera', label, name, lat: 41, lng: -87, bearing: 0, height: 3, fov: 72, range: 28, lens: 4, catalogId: '', model: '', mounting: '', requirement: '', notes: '', status: 'proposed', sensorWidth: 5.8, aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, capacity: { networked: true, poeWatts: 6, bitrateMbps: 4, recordingPercent: 100 } });
const outline = [{ lat: 41, lng: -87 }, { lat: 41.1, lng: -87 }, { lat: 41.1, lng: -87.1 }];
const drawing = () => ({ ...createBlankPlan(), url: 'data:image/png;base64,AAAA', name: 'Plan', filename: 'plan.png', lat: 42, lng: -88, rotation: 12 });

/** `floor` with one of each kind that a floor holds, and its analysis settings and drawing. */
function furnished(floor) {
  const [a, b] = [cameraNamed('Gate', 'C-01'), cameraNamed('Yard', 'C-02')];
  return {
    ...floor, plan: drawing(), coverageArea: { points: outline }, coverageTargetHeight: 1.5,
    devices: [a, b],
    barriers: [barrier()],
    routes: [{ id: uuid(), name: 'Run', fromDeviceId: a.id, toDeviceId: b.id, via: [], cableType: 'cat6', slackPercent: 10 }],
    zones: [{ id: uuid(), name: 'Vault', type: 'restricted', targetLevel: null, targetPercent: 80, points: outline }],
    surveyNotes: [{ id: uuid(), title: 'Pole', notes: 'Rusty', anchor: { kind: 'device', deviceId: b.id }, measurements: [], photos: [] }],
  };
}
const furnish = floorId => project => ({ ...project, floors: project.floors.map(floor => (floor.id === floorId ? furnished(floor) : floor)) });
/** Every identifier of the floor and of what is on it. */
const idsOn = floor => [floor.id, ...floorKinds().flatMap(kind => (ITEM_KINDS[kind].list ? listOf(floor, kind).map(({ id }) => id) : []))];
/** What the store would have of each item of the floor, its identifiers named by their place in `ids`. */
const contentsOf = (floor, ids) => floorKinds().flatMap(kind => listOf(floor, kind).map(object => {
  const text_ = JSON.stringify(ITEM_KINDS[kind].values(object));
  return `${kind} ${ids.reduce((all, id, at) => all.replaceAll(id, `#${at}`), text_)}`;
}));
const compose = (project, floorId, more = {}) => {
  const ids = new Map();
  return floorAgain(project, floorId, { newId: key => ids.get(key) ?? ids.set(key, uuid()).get(key), isGone: () => false, plan: createBlankPlan(), ...more });
};
const plain = () => furnish(OTHER)(sharedProjectModel({ id: PROJECT, name: 'Plant', serverTime: '2026-12-24T12:00:00.000Z', buildings: [{ id: BUILDING, version: 1, name: text('Building A') }], floors: [{ id: OTHER, version: 1, buildingId: BUILDING, name: text('Loft') }], items: [], floorsRead: new Set([OTHER]) }));

describe('the floor that is added again (E06-REQ-61, 62; INV-2)', () => {
  test('has the name, the drawing’s place, the settings and every item, each under a new identifier, and nothing names an old one', () => {
    const project = plain();
    const old = project.floors[0];
    const made = compose(project, OTHER);
    const floor = made.project.floors.find(one => one.id === made.floorId);
    assert.deepEqual([made.project.floors.length, floor.name, floor.buildingId, made.count], [2, 'Loft', BUILDING, 6]);
    assert.equal(made.project.floors[0], old, 'the deleted floor is left as it is');
    const added = JSON.stringify(floor) + JSON.stringify(floorKinds().map(kind => listOf(floor, kind)));
    for (const id of idsOn(old)) assert.ok(!added.includes(id), `${id} is on the new floor`);
    // Every kind that a floor holds is on the floor that was furnished, so that one added later is tried too.
    for (const kind of floorKinds()) assert.ok(listOf(old, kind).length > 0, `the test has no ${kind}`);
    assert.deepEqual(contentsOf(floor, idsOn(floor)), contentsOf(old, idsOn(old)));
    assert.equal(floor.plan.url, old.plan.url);
    assert.deepEqual(floor.devices.map(device => [device.label, device.provisional]), [['C-03', true], ['C-04', true]]);
    assert.equal(countOn(floor), 6);
  });

  test('is not made where something on it names a device that is not on it', () => {
    const project = plain();
    project.floors[0] = { ...project.floors[0], devices: project.floors[0].devices.slice(0, 1) };
    assert.equal(compose(project, OTHER), null);
  });

  test('of a deleted building goes into the building of that name, or else into a new one of that name', () => {
    const project = plain();
    const isGone = ({ id }) => id === BUILDING;
    const alone = compose(project, OTHER, { isGone });
    const building = alone.project.buildings.at(-1);
    assert.deepEqual([building.name, building.id !== BUILDING, alone.project.floors.at(-1).buildingId, alone.project.floors.at(-1).name, alone.project.floors.length],
      ['Building A', true, building.id, 'Loft', 2]);
    const there = { ...project, buildings: [...project.buildings, { id: ANNEXE, name: 'building a' }] };
    const joined = compose(there, OTHER, { isGone });
    assert.deepEqual([joined.project.buildings.length, joined.project.floors.at(-1).buildingId], [2, ANNEXE]);
  });

  test('a new device takes no number that the store has named to this page, also of a device that is not on it', () => {
    const made = compose(plain(), OTHER, { taken: [cameraNamed('Gone', 'C-07')] });
    assert.deepEqual(made.project.floors.at(-1).devices.map(device => device.label), ['C-08', 'C-09']);
  });

  test('of a floor that was never loaded is a blank one with its name', () => {
    const project = { buildings: [{ id: BUILDING, name: 'Building A' }], floors: [{ id: OTHER, buildingId: BUILDING, name: 'Loft', notLoaded: true, devicesTold: 0 }] };
    const made = compose(project, OTHER);
    const floor = made.project.floors.at(-1);
    assert.deepEqual([made.count, floor.name, floor.notLoaded, floor.devicesTold, floor.devices], [0, 'Loft', undefined, undefined, []]);
  });
});

// The page and the queue.

const wrapped = (values, names) => Object.fromEntries(Object.entries(values).map(([name, value]) => [name, names.includes(name) ? text(value) : value]));
/** The reply of a store that made `change` as it was sent. */
function made_(change) {
  const { action, item, id, floorId, values } = change;
  assert.equal(action, 'add');
  const body = { buildings: [], floors: [], items: [], deleted: [] };
  if (item === 'building') {
    body.buildings.push({ id, version: 1, name: text(change.name) });
    body.floors.push({ id: change.floor.id, version: 1, buildingId: id, name: text(change.floor.name) });
  } else if (item === 'floor') body.floors.push({ id, version: 1, buildingId: change.buildingId, name: text(change.name) });
  else {
    const named = { device: ['name', 'model', 'mounting', 'requirement', 'notes'], obstruction: ['name'], route: ['name'], zone: ['name'], note: ['title', 'notes'], placement: ['name', 'filename'] }[item] ?? [];
    const saved = wrapped(values, named);
    if (item === 'device') saved.label = 'C-09';
    if (item === 'placement') saved.sourcePdf = null;
    body.items.push({ item, id, floorId, version: 1, values: saved });
  }
  return { status: 200, body };
}
/** Saves all that the page sends, from the request at `from`. */
async function saveAll(made, from) {
  for (let at = from; at < made.sent.length; at += 1) await made.answer(made_(made.sent[at].change), at);
}

/** A page whose floor `OTHER` holds one of each kind, none of it sent, and was then deleted by another. */
async function deletedWithWork({ show, ...more } = {}) {
  const made = page(more);
  made.shown = OTHER;
  // Nothing goes while the queue has no answer about the first of it.
  await made.edit(furnish(OTHER));
  await made.answer(notFound('changes.0.floorId'), 0);
  await made.news(deletion(['floor', OTHER]));
  made.old = made.floor(OTHER);
  made.before = made.sent.length;
  /** "Add it again", as App.jsx has it: the page draws the new floor and gives the queue the project. */
  made.again = async (draw = show) => {
    const ids = new Map();
    let composed = null;
    const answer = made.queue.addAgain(OTHER, draw ?? (() => {
      composed = floorAgain(made.project, OTHER, { newId: key => ids.get(key) ?? ids.set(key, uuid()).get(key), isGone: of => made.queue.isOnDeleted(of), plan: createBlankPlan() });
      made.project = composed.project;
      made.queue.take(made.project);
    }));
    await settle();
    return { ...answer, floorId: composed?.floorId };
  };
  return made;
}

describe('"Add it again" (E06-REQ-61, 63, 64; INV-3)', () => {
  test('puts the floor on the page, lets the old one’s work go, and sends the floor first; then each item, and nothing under an old identifier', async () => {
    const made = await deletedWithWork();
    const old = idsOn(made.old);
    assert.equal(rowsOn(made.rows, made.project, { item: 'floor', id: OTHER }).length, 8);
    const { floorId, refused } = await made.again();
    assert.equal(refused, undefined);
    assert.deepEqual([rowsOn(made.rows, made.project, { item: 'floor', id: OTHER }), countOn(made.floor(OTHER)), countOn(made.floor(floorId))], [[], 0, 6]);
    assert.equal(made.sent.length, made.before + 1);
    assert.deepEqual([made.sent[made.before].change.item, made.sent[made.before].change.id], ['floor', floorId]);
    // Every item of it waits, with the line that says for what.
    const waiting = rowsOn(made.rows, made.project, { item: 'floor', id: floorId }).filter(row => row.item !== 'floor');
    assert.equal(waiting.length, 8);
    for (const row of waiting) assert.deepEqual([row.state, row.reasons], [UNSAVED, [waitingFor('Loft')]]);
    await saveAll(made, made.before);
    const sent = made.sent.slice(made.before).map(one => one.change);
    assert.deepEqual(sent.map(change => change.item).toSorted(), ['analysis', 'device', 'device', 'floor', 'note', 'obstruction', 'placement', 'route', 'zone']);
    for (const id of old) assert.ok(!JSON.stringify(sent).includes(id), `${id} was sent`);
    const [from, to] = ['device', 'device'].map((_, at) => sent.filter(change => change.item === 'device')[at].id);
    const route = sent.find(change => change.item === 'route');
    assert.deepEqual([route.values.fromDeviceId, route.values.toDeviceId, sent.find(change => change.item === 'note').values.anchor.deviceId], [from, to, to]);
    assert.equal(made.rows.size, 0);
    // Nothing needs the old floor once another is shown.
    made.shown = floorId;
    await made.judge();
    assert.equal(made.has(OTHER), false);
  });

  test('pressed twice, it is added once', async () => {
    const made = await deletedWithWork();
    await made.again();
    assert.deepEqual(await made.again(), { refused: 'over', floorId: undefined });
    assert.equal(made.project.floors.length, 3);
  });

  for (const [what, draw] of [['throws as it draws', () => { throw new Error('made up'); }], ['does not draw it', () => false]]) {
    test(`a page that ${what}: the old floor and all its items are still listed, and nothing is done (E06-REQ-64)`, async () => {
      const made = await deletedWithWork();
      const [project, rows] = [made.project, [...made.rows.keys()]];
      const report = console.error;
      console.error = () => {};
      try {
        assert.equal((await made.again(draw)).refused, 'failed');
      } finally {
        console.error = report;
      }
      assert.deepEqual([made.project, [...made.rows.keys()], made.sent.length], [project, rows, made.before]);
    });
  }

  test('the role goes as the button is pressed, and it is not a deleted floor: nothing is done', async () => {
    const made = await deletedWithWork();
    made.may = false;
    const project = made.project;
    assert.equal((await made.again()).refused, 'viewer');
    assert.equal(made.project, project);
    assert.equal(made.queue.addAgain(SHOWN, () => assert.fail('drawn')).refused, 'over');
  });

  test('refused while something on it is begun', async () => {
    const made = await deletedWithWork();
    made.inUse.add(made.old.barriers[0].id);
    const project = made.project;
    assert.equal((await made.again()).refused, 'busy');
    assert.equal(made.project, project);
  });

  test('refused while something on it is on its way; one without an answer is given up with the rest, and said', async () => {
    const made = page();
    made.shown = OTHER;
    await made.edit(addWall(OTHER));
    await made.edit(addWall(OTHER));
    await made.news(deletion(['floor', OTHER]));
    let drawn = 0;
    const draw = () => { drawn += 1; made.project = compose(made.project, OTHER).project; made.queue.take(made.project); };
    assert.equal(made.queue.addAgain(OTHER, draw).refused, 'busy');
    assert.equal(drawn, 0);
    await made.answer(NO_ANSWER);
    assert.deepEqual(made.queue.addAgain(OTHER, draw), { mayBeSaved: true });
    await settle();
    assert.equal(countOn(made.floor(OTHER)), 0);
    // The request that had no answer is not sent again.
    const sent = made.sent.length;
    for (const run of made.tries.splice(0)) run();
    await settle();
    assert.equal(made.sent.length, sent);
  });

  test('a floor with its name alone unsaved is added again with that name', async () => {
    const made = page();
    made.shown = OTHER;
    await made.edit(project => withName(project, 'floor', OTHER, 'Attic'));
    await made.news(deletion(['floor', OTHER]));
    await made.answer(notFound('changes.0.id'));
    let floorId;
    const answer = made.queue.addAgain(OTHER, () => { const composed = compose(made.project, OTHER); floorId = composed.floorId; made.project = composed.project; made.queue.take(made.project); });
    await settle();
    assert.equal(answer.refused, undefined);
    assert.deepEqual([countOn(made.floor(floorId)), made.floor(floorId).name, made.sent.at(-1).change.name], [0, 'Attic', 'Attic']);
  });
});

describe('what the press may meet, and what is left behind it', () => {
  /** "Add it again" of `floorId`, with the page drawing it. */
  const addIt = (made, floorId = OTHER) => made.queue.addAgain(floorId, () => { made.project = compose(made.project, floorId, { isGone: of => made.queue.isOnDeleted(of) }).project; made.queue.take(made.project); });

  test('a page that fails as the old floor’s work is let go says that it failed, not that the work was added or let go', async () => {
    for (const press of [made => made.again(), made => made.queue.letGo({ item: 'floor', id: OTHER })]) {
      let isFailing = false, failed = 0;
      const made = await deletedWithWork({ onFailed: () => { failed += 1; } , onPlaces: () => { if (isFailing) throw new Error('made up'); } });
      // The old floor goes from the page with the press, as no window shows it.
      made.shown = SHOWN;
      isFailing = true;
      const report = console.error;
      console.error = () => {};
      let answer;
      try {
        answer = await press(made);
      } finally {
        console.error = report;
      }
      assert.deepEqual([answer.isFailed, answer.mayBeSaved, answer.isDone, failed], [true, undefined, undefined, 1]);
    }
  });

  test('refused while something on it is looked for in the project, for both ways out', async () => {
    const made = page({ look: () => new Promise(() => {}) });
    made.shown = OTHER;
    await made.edit(addWall(OTHER));
    await made.answer(NO_ANSWER);
    await made.news(deletion(['floor', OTHER]));
    made.tries.shift()();
    await settle();
    // Too old to be sent again: it is looked for, and the reading has not answered.
    await made.answer({ status: 409, body: refusalBody('operation_expired') });
    assert.equal(made.queue.addAgain(OTHER, () => assert.fail('drawn')).refused, 'busy');
    assert.equal(made.queue.letGo({ item: 'floor', id: OTHER }).refused, 'busy');
  });

  test('nothing of the deleted floor is sent between drawing the new one and letting the old one go', async () => {
    const made = page();
    made.shown = OTHER;
    await made.edit(addWall(OTHER));
    await made.answer(NO_ANSWER);
    // The queue stops, so that the request of the old floor waits, due, until something is edited.
    await made.edit(addWall(SHOWN));
    await made.answer({ status: 401, body: refusalBody('not_signed_in') });
    for (const run of made.tries.splice(0)) run();
    await settle();
    await made.news(deletion(['floor', OTHER]));
    const before = made.sent.length;
    assert.equal(addIt(made).refused, undefined);
    await settle();
    // What waits elsewhere goes on; of the old floor nothing does.
    assert.ok(made.sent.length > before);
    assert.deepEqual(made.sent.slice(before).filter(one => one.change.floorId === OTHER), []);
  });

  test('of what was on a deleted floor the page knows nothing in the store, also of a drawing’s place that it kept', async () => {
    const made = page({ items: [placement(OTHER)] });
    made.shown = OTHER;
    assert.notEqual(made.queue.known({ item: 'placement', id: OTHER }), null);
    await made.news(deletion(['floor', OTHER]));
    assert.equal(made.has(OTHER), true);
    assert.equal(made.queue.known({ item: 'placement', id: OTHER }), null);
  });

  test('a new floor in a deleted building that was let go is known to be gone, so that nothing kept of it is put back', async () => {
    const building = page();
    building.shown = OTHER;
    const attic = uuid();
    await building.edit(project => withAdded(project, { item: 'floor', id: attic, buildingId: ANNEXE, name: 'Attic' }, createBlankPlan()));
    await building.news(deletion(['building', ANNEXE]));
    await building.answer(notFound('changes.0.buildingId'));
    assert.equal(building.queue.hasGone({ item: 'floor', id: attic }), true);
    assert.deepEqual(building.queue.letGo({ item: 'building', id: ANNEXE }), { isDone: true });
    await settle();
    assert.equal(building.has(attic), false);
    assert.equal(building.queue.hasGone({ item: 'floor', id: attic }), true);
  });
});

describe('the floor first, and what the server refuses (E06-REQ-63, 65)', () => {
  /** The floor is added again; `made.floorId` is the new one, and its addition is the request out. */
  async function addedAgain() {
    const made = await deletedWithWork();
    made.floorId = (await made.again()).floorId;
    made.shown = SHOWN;
    return made;
  }
  const itemRows = made => rowsOn(made.rows, made.project, { item: 'floor', id: made.floorId }).filter(row => row.item !== 'floor');
  const areWaiting = made => {
    assert.equal(itemRows(made).length, 8);
    for (const row of itemRows(made)) assert.deepEqual(row.reasons, [waitingFor(made.floor(made.floorId).name)]);
  };

  test('no answer to the floor’s addition: nothing on it is sent before it is saved', async () => {
    const made = await addedAgain();
    await made.answer(NO_ANSWER);
    areWaiting(made);
    assert.equal(made.sent.length, made.before + 1);
    made.tries.shift()();
    await settle();
    assert.deepEqual([made.sent.length, made.sent.at(-1).change.item], [made.before + 2, 'floor']);
    await saveAll(made, made.before + 1);
    assert.equal(made.rows.size, 0);
  });

  test('the name is taken: each waits; corrected, all go', async () => {
    const made = await addedAgain();
    await made.answer({ status: 409, body: refusalBody('item_name_taken', { field: 'changes.0.name' }) });
    areWaiting(made);
    assert.equal(made.sent.length, made.before + 1);
    await made.edit(project => withName(project, 'floor', made.floorId, 'Loft 2'));
    await saveAll(made, made.before + 1);
    assert.deepEqual([made.rows.size, made.sent.length], [0, made.before + 10]);
  });

  test('the project is full: each waits; once a floor is deleted, all go', async () => {
    const made = await addedAgain();
    await made.answer({ status: 409, body: refusalBody('item_limit', { field: 'changes.0' }) });
    areWaiting(made);
    assert.equal(made.sent.length, made.before + 1);
    // A deletion that the page hears of frees room.
    await made.news(deletion(['floor', SHOWN]));
    assert.equal(made.sent.length, made.before + 2);
    await saveAll(made, made.before + 1);
    assert.equal(made.rows.size, 0);
  });

  test('one device of the new floor refused: it stays Unsaved with its reason, what names it waits, and the rest is saved', async () => {
    const made = await addedAgain();
    let refusedId = null;
    for (let at = made.before; at < made.sent.length; at += 1) {
      const { change } = made.sent[at];
      if (change.item === 'device' && !refusedId) { refusedId = change.id; await made.answer({ status: 422, body: refusalBody('invalid_input', { field: 'changes.0.values.name' }) }, at); }
      else await made.answer(made_(change), at);
    }
    assert.deepEqual(itemRows(made).map(row => row.item).toSorted(), ['device', 'route']);
    assert.deepEqual(made.row('device', refusedId).reasons, ['not saved: the server did not accept the name.']);
    assert.equal(countOn(made.floor(made.floorId)), 6);
  });

  test('the building was deleted too: the floor goes as the first of a new one, under its own name, and its items after it', async () => {
    const made = await deletedWithWork();
    await made.news(deletion(['building', ANNEXE]));
    const { floorId } = await made.again();
    const first = made.sent[made.before].change;
    assert.deepEqual([first.item, first.name, first.floor], ['building', 'Annexe', { id: floorId, name: 'Loft' }]);
    assert.equal(made.sent.length, made.before + 1);
    // The new floor has no row of its own: each item names the building, which has one.
    assert.equal(made.row('floor', floorId), undefined);
    assert.deepEqual(made.row('route', made.floor(floorId).routes[0].id).reasons, [waitingFor('Annexe')]);
    assert.deepEqual(made.row('device', made.floor(floorId).devices[0].id).reasons, [waitingFor('Annexe')]);
    await saveAll(made, made.before);
    assert.deepEqual([made.rows.size, made.floor(floorId).name], [0, 'Loft']);
  });

  test('the new floor’s building is deleted before the floor is saved: it is marked deleted with it, and can be added again', async () => {
    const made = await addedAgain();
    const first = made.floorId;
    // The floor goes to a building that another then deletes: its addition is refused.
    await made.news(deletion(['building', ANNEXE]));
    await made.answer(notFound('changes.0.buildingId'));
    assert.equal(made.queue.isOnDeleted({ item: 'floor', id: first }), true);
    let floorId;
    assert.equal(made.queue.addAgain(first, () => { const composed = compose(made.project, first, { isGone: of => made.queue.isOnDeleted(of) }); floorId = composed.floorId; made.project = composed.project; made.queue.take(made.project); }).refused, undefined);
    await settle();
    // All of it is on the one floor, and none of it is taken for deleted by the person.
    assert.deepEqual([countOn(made.floor(floorId)), made.floor(first), itemRows({ ...made, floorId: first }).length], [6, undefined, 0]);
    await saveAll(made, made.sent.length - 1);
    assert.equal(made.rows.size, 0);
  });
});

describe('edits of a deleted floor that are kept for another account (E06-REQ-66; INV-3)', () => {
  const rowsOfKept = kept => kept.map(edit => ({ key: 'kept', item: edit.item, id: edit.id, keptAt: 10, edit }));

  test('each is kept with its reason; after a reload each stays in the offer as its floor’s deletion, none saved, none sent', async () => {
    const made = await deletedWithWork();
    const kept = made.queue.kept();
    assert.deepEqual(kept.map(edit => edit.item).toSorted(), ['analysis', 'device', 'device', 'note', 'obstruction', 'placement', 'route', 'zone']);
    for (const edit of kept) assert.equal(edit.line, REASONS.floorDeleted);
    // The project as the account that comes back reads it: the floor is gone.
    const after = page({ read: [SHOWN] });
    after.project = { ...after.project, floors: after.project.floors.filter(floor => floor.id !== OTHER) };
    after.queue.take(after.project);
    const judgePage = putBackPage({ project: after.project, queue: after.queue, busy: () => false, openedAt: 11 });
    assert.deepEqual([...new Set(decidePutBack(rowsOfKept(kept), judgePage).map(each => each.outcome))], ['floorDeleted']);
    const answer = putBackKept({ rows: rowsOfKept(kept), page: judgePage, take: () => assert.fail('taken out of the browser'), queue: after.queue, change: () => assert.fail('put on the page'), plan: createBlankPlan() });
    assert.deepEqual([answer.put, answer.saved, answer.left.size], [0, [], 8]);
    assert.equal(after.sent.length, 0);
    // Also on a page that still has the floor, marked Deleted.
    const marked = putBackPage({ project: made.project, queue: made.queue, busy: () => false, openedAt: 11 });
    assert.deepEqual([...new Set(decidePutBack(rowsOfKept(kept), marked).map(each => each.outcome))], ['floorDeleted']);
  });

  test('a floor that has left the page is known to be gone: a kept addition of it is not put back', async () => {
    const made = page();
    await made.news(deletion(['floor', OTHER]));
    assert.equal(made.has(OTHER), false);
    assert.deepEqual([made.queue.hasGone({ item: 'floor', id: OTHER }), made.queue.hasGone({ item: 'floor', id: SHOWN })], [true, false]);
    const kept = [{ item: 'floor', id: OTHER, floorId: OTHER, kind: 'Floor', name: 'Loft', place: '', action: 'add', version: null, values: { name: 'Loft', buildingId: BUILDING }, sent: [] }];
    const [one] = decidePutBack(rowsOfKept(kept), putBackPage({ project: made.project, queue: made.queue, busy: () => false, openedAt: 11 }));
    assert.equal(one.outcome, 'floorDeleted');
  });

  test('of a floor added again and not saved, they are put back and wait for the floor (E06-REQ-63)', async () => {
    const made = await deletedWithWork();
    const { floorId } = await made.again();
    const kept = made.queue.kept();
    const after = page();
    const draw = update => { after.project = update(after.project); after.queue.take(after.project); };
    const answer = putBackKept({ rows: rowsOfKept(kept), page: putBackPage({ project: after.project, queue: after.queue, busy: () => false, openedAt: 11 }), take: refs => refs, queue: after.queue, change: draw, plan: createBlankPlan() });
    await settle();
    assert.equal(answer.left.size, 0);
    assert.deepEqual([after.sent.length, after.sent[0].change.item, after.sent[0].change.id], [1, 'floor', floorId]);
    await after.answer({ status: 409, body: refusalBody('item_name_taken', { field: 'changes.0.name' }) });
    assert.equal(after.sent.length, 1);
    for (const row of rowsOn(after.rows, after.project, { item: 'floor', id: floorId }).filter(row => row.item !== 'floor')) assert.deepEqual(row.reasons, [waitingFor('Loft')]);
    await after.edit(project => withName(project, 'floor', floorId, 'Loft 2'));
    await saveAll(after, 1);
    assert.deepEqual([after.rows.size, after.sent.length], [0, 10]);
  });
});
