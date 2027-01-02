// A floor or a building that was deleted and the page of someone else (version 6 story 2.6, part 3; E06-REQ-40, 42 to
// 49; INV-1, INV-3): the rows of the table of src/deletedPlaces.js, with the queue as the page has it. The store itself
// is in server-tests/project-place-deletion.test.ts, and the two against each other in project-floors-random.test.ts.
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
const { takeLabels, withItem, withNumbers, withTakenIn } = await import('../src/sync/itemKinds.js');
const { wholeProject } = await import('../src/floorLoaded.js');
const { goneFloor, liveProject, rowsOn, withoutPlaces } = await import('../src/deletedPlaces.js');
const { notSaved, CONFLICT, UNSAVED } = await import('../src/sync/saveState.js');
const { REASONS, waitingFor } = await import('../src/sync/unsavedReasons.js');
const { refusalBody } = await import('../shared/refusal.ts');
const { NO_ANSWER } = await import('../src/admin/postJson.js');
const { buildBOM } = await import('../src/materials.js');
const { buildCapacityPlan } = await import('../src/capacity.js');
const { exportPortableProject, createBlankPlan } = await import('../src/projectModel.js');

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

describe('a deleted floor that nothing needs goes from the page (E06-REQ-42, 47)', () => {
  for (const [what, read] of [['loaded', [SHOWN, OTHER]], ['not loaded', [SHOWN]]]) {
    test(`one that is ${what}, neither shown nor holding anything unsaved`, async () => {
      const made = page({ read, items: [wallOn(SHOWN)] });
      const shown = made.floor(SHOWN);
      await made.news(deletion(['floor', OTHER]));
      assert.deepEqual([made.has(OTHER), made.places, made.rows.size, made.sent.length], [false, [], 0, 0]);
      assert.equal(made.floor(SHOWN), shown, 'the floor shown stays as it is');
    });
  }

  test('one with its clean items and settings, and with its building, whatever the order of the store’s entries', async () => {
    const entries = [['building', ANNEXE], ['floor', OTHER], ['placement', OTHER], ['analysis', OTHER]];
    for (const order of [entries, entries.toReversed(), [entries[1], entries[3], entries[0], entries[2]]]) {
      const made = page({ items: [placement(OTHER)] });
      await made.news(deletion(...order));
      assert.deepEqual([made.has(OTHER), made.has(ANNEXE), made.has(BUILDING), made.rows.size, made.sent.length], [false, false, true, 0, 0]);
    }
  });

  test('a floor deleted while it is shown stays, marked with who, and goes once another is shown; its drawing stays and nothing is sent', async () => {
    const made = page({ items: [placement(SHOWN)] });
    await made.news(deletion(['placement', SHOWN], ['floor', SHOWN]));
    assert.deepEqual([made.has(SHOWN), made.places.map(({ item, id, by }) => [item, id, by.name])], [true, [['floor', SHOWN, 'Bob']]]);
    assert.equal(made.floor(SHOWN).plan.filename, 'plan.png');
    assert.deepEqual([made.rows.size, made.sent.length], [0, 0]);
    // The same news again changes nothing.
    await made.news(deletion(['floor', SHOWN]));
    assert.equal(made.places.length, 1);
    made.shown = OTHER;
    await made.judge();
    assert.deepEqual([made.has(SHOWN), made.places], [false, []]);
  });

  test('its name’s form with a text typed keeps it until the form is closed; so does a value being typed', async () => {
    for (const keep of [made => { made.form = { item: 'floor', id: OTHER, buildingId: ANNEXE }; }, made => { made.typed.add(OTHER); }]) {
      const made = page();
      keep(made);
      await made.news(deletion(['floor', OTHER]));
      assert.equal(made.has(OTHER), true);
      made.form = null;
      made.typed.clear();
      await made.judge();
      assert.equal(made.has(OTHER), false);
    }
  });

  test('a new floor being typed in a deleted building keeps the building and its deleted floor', async () => {
    const made = page();
    made.form = { item: 'newFloor', buildingId: ANNEXE };
    await made.news(deletion(['floor', OTHER], ['building', ANNEXE]));
    assert.deepEqual([made.has(OTHER), made.has(ANNEXE)], [true, true]);
    made.form = null;
    await made.judge();
    assert.deepEqual([made.has(OTHER), made.has(ANNEXE)], [false, false]);
  });
});

describe('nothing unsaved is dropped with a deleted floor (E06-REQ-40, 43, 44; INV-3)', () => {
  test('an addition refused earlier for another reason takes the reason that its floor was deleted', async () => {
    const made = page();
    made.shown = OTHER;
    const one = barrier();
    await made.edit(addWall(OTHER, one));
    await made.answer({ status: 409, body: refusalBody('item_floor_full') });
    assert.notDeepEqual(made.row('obstruction', one.id).reasons, [REASONS.floorDeleted]);
    await made.news(deletion(['floor', OTHER]));
    assert.deepEqual([made.row('obstruction', one.id).reasons, made.sent.length], [[REASONS.floorDeleted], 1]);
  });

  test('an addition on its way and one not sent yet: each stays with the reason, the second is never sent', async () => {
    const made = page();
    made.shown = OTHER;
    const [one, two] = [barrier(), barrier()];
    await made.edit(addWall(OTHER, one));
    await made.edit(addWall(OTHER, two));
    assert.equal(made.sent.length, 1);
    await made.news(deletion(['floor', OTHER]));
    await made.answer(notFound('changes.0.floorId'));
    made.shown = SHOWN;
    await made.judge();
    for (const { id } of [one, two]) assert.deepEqual([made.row('obstruction', id).state, made.row('obstruction', id).reasons], [UNSAVED, [REASONS.floorDeleted]]);
    assert.deepEqual([made.has(OTHER), made.floor(OTHER).barriers.length, made.sent.length], [true, 2, 1]);
    assert.equal(rowsOn(made.rows, made.project, { item: 'floor', id: OTHER }).length, 2);
    // Edited again, it is still not sent, and still says why.
    await made.edit(project => withItem(project, { item: 'obstruction', id: two.id, floorId: OTHER }, { ...two, height: 9 }));
    assert.deepEqual([made.sent.length, made.row('obstruction', two.id).reasons], [1, [REASONS.floorDeleted]]);
    // Removed by hand, the last goes the floor with it.
    await made.edit(project => withItem(project, { item: 'obstruction', id: one.id, floorId: OTHER }, null));
    assert.equal(made.has(OTHER), true);
    await made.edit(project => withItem(project, { item: 'obstruction', id: two.id, floorId: OTHER }, null));
    await made.judge();
    assert.equal(made.has(OTHER), false);
  });

  test('a refusal alone says that the floor was deleted: its other additions are not sent', async () => {
    const made = page();
    await made.edit(addWall(OTHER));
    await made.edit(addWall(OTHER));
    await made.answer(notFound('changes.0.floorId'));
    assert.deepEqual([made.sent.length, made.places.map(({ id, by }) => [id, by]), [...made.rows.values()].map(row => row.reasons)], [1, [[OTHER, undefined]], [[REASONS.floorDeleted], [REASONS.floorDeleted]]]);
    // Who did it comes with the check.
    await made.news(deletion(['floor', OTHER]));
    assert.equal(made.places[0].by.name, 'Bob');
  });

  test('an addition without an answer is sent again and refused: Unsaved with the reason, and may be removed', async () => {
    const made = page();
    const wall = barrier();
    await made.edit(addWall(OTHER, wall));
    await made.answer(NO_ANSWER);
    await made.news(deletion(['floor', OTHER]));
    assert.equal(made.has(OTHER), true);
    made.tries.shift()();
    await settle();
    await made.answer(notFound('changes.0.floorId'));
    assert.deepEqual([made.sent.length, made.row('obstruction', wall.id).reasons], [2, [REASONS.floorDeleted]]);
    assert.equal(made.queue.isUnsent({ item: 'obstruction', id: wall.id }), true);
  });

  test('an addition made before the deletion, answered with its first success: saved, deleted since, and gone as any other', async () => {
    const made = page();
    const wall = barrier();
    await made.edit(addWall(OTHER, wall));
    await made.news(deletion(['obstruction', wall.id], ['floor', OTHER]));
    assert.equal(made.has(OTHER), true, 'its addition is on its way');
    await made.answer(saved(wallOn(OTHER, wall.id, wall.name)));
    await made.judge();
    assert.deepEqual([made.rows.size, made.has(OTHER), made.sent.length], [0, false, 1]);
  });

  test('a wall edited and deleted by another with its floor stays in conflict, says that the floor was deleted, and is not offered again', async () => {
    const wall = wallOn(OTHER);
    const made = page({ items: [wall] });
    made.may = true;
    const object = made.floor(OTHER).barriers[0];
    await made.edit(project => withItem(project, { item: 'obstruction', id: wall.id, floorId: OTHER }, { ...object, height: 7 }));
    await made.news(deletion(['obstruction', wall.id], ['floor', OTHER]));
    await made.answer(notFound('changes.0.id'));
    const row = made.row('obstruction', wall.id);
    assert.deepEqual([row.state, row.reasons, made.has(OTHER)], [CONFLICT, [REASONS.floorDeleted], true]);
    assert.equal(made.queue.isOnDeleted({ item: 'obstruction', id: wall.id }), true);
    const shown = made.queue.comparing({ item: 'obstruction', id: wall.id });
    assert.deepEqual(made.queue.choose({ item: 'obstruction', id: wall.id }, shown, { addAs: uuid() }), { refused: 'changed' });
    assert.deepEqual(made.queue.choose({ item: 'obstruction', id: wall.id }, shown, { isLetGo: true }), { isSent: false });
    await made.judge();
    assert.equal(made.has(OTHER), false);
  });

  test('a floor’s name being saved, and a drawing’s place moved after the deletion, are listed with the reason', async () => {
    const made = page({ items: [placement(SHOWN)] });
    await made.edit(project => withName(project, 'floor', SHOWN, 'Lobby'));
    await made.news(deletion(['placement', SHOWN], ['floor', SHOWN]));
    await made.answer(notFound('changes.0.id'));
    assert.deepEqual([made.row('floor', SHOWN).state, made.row('floor', SHOWN).reasons], [CONFLICT, [REASONS.floorDeleted]]);
    await made.edit(project => ({ ...project, floors: project.floors.map(one => (one.id === SHOWN ? { ...one, plan: { ...one.plan, rotation: 40 } } : one)) }));
    await made.answer(notFound('changes.0.id'));
    assert.deepEqual([made.row('placement', SHOWN).reasons, made.floor(SHOWN).plan.rotation], [[REASONS.floorDeleted], 40]);
  });

  test('a new floor in a deleted building stays with it, not sent, until it is removed', async () => {
    const made = page();
    const [id] = [uuid()];
    // An earlier request holds the line, so that the floor is not sent yet.
    await made.edit(addWall(SHOWN));
    await made.edit(project => withAdded(project, { item: 'floor', id, buildingId: ANNEXE, floorId: id, name: 'Cellar' }, createBlankPlan()));
    await made.news(deletion(['floor', OTHER], ['building', ANNEXE]));
    await made.answer(saved(wallOn(SHOWN, made.sent[0].change.id, 'New wall')));
    // The building’s deleted floor stays too, as something is unsaved in its building (E06-REQ-43).
    assert.deepEqual([made.has(OTHER), made.has(ANNEXE), made.has(id), made.sent.length], [true, true, true, 1]);
    assert.deepEqual(made.row('floor', id).reasons, [REASONS.buildingDeleted]);
    assert.equal(goneFloor(made.places, made.floor(id)).item, 'building');
    assert.equal(nameRemoved(made.queue, update => { made.project = update(made.project); made.queue.take(made.project); }, 'floor', id), true);
    await made.judge();
    assert.deepEqual([made.has(OTHER), made.has(ANNEXE), made.rows.size], [false, false, 0]);
  });
});

describe('“Let it all go” (E06-REQ-46)', () => {
  /** A deleted floor, not shown, with an addition refused, a changed wall that was deleted, and a name not saved. */
  async function withUnsaved() {
    const wall = wallOn(OTHER);
    const made = page({ items: [wall, placement(OTHER)] });
    const object = made.floor(OTHER).barriers[0];
    await made.edit(addWall(OTHER));
    await made.news(deletion(['obstruction', wall.id], ['placement', OTHER], ['floor', OTHER]));
    await made.edit(project => withItem(project, { item: 'obstruction', id: wall.id, floorId: OTHER }, { ...object, height: 7 }));
    await made.answer(notFound('changes.0.floorId'));
    await made.edit(project => withName(project, 'floor', OTHER, 'Attic'));
    await made.edit(project => ({ ...project, floors: project.floors.map(one => (one.id === OTHER ? { ...one, plan: { ...one.plan, rotation: 40 } } : one)) }));
    return made;
  }

  test('gives up all of it, takes it from the page and sends nothing; the floor goes at once where it is not shown', async () => {
    const made = await withUnsaved();
    const before = made.sent.length;
    assert.ok(rowsOn(made.rows, made.project, { item: 'floor', id: OTHER }).length >= 2);
    assert.deepEqual(made.queue.letGo({ item: 'floor', id: OTHER }), { isDone: true });
    await settle();
    assert.deepEqual([made.rows.size, made.has(OTHER), made.sent.length], [0, false, before]);
  });

  test('where it is shown, it stays, empty and with the name the store had, until another is shown', async () => {
    const made = await withUnsaved();
    made.shown = OTHER;
    assert.deepEqual(made.queue.letGo({ item: 'floor', id: OTHER }), { isDone: true });
    await settle();
    assert.deepEqual([made.rows.size, made.floor(OTHER).name, made.floor(OTHER).barriers], [0, 'Loft', []]);
    made.shown = SHOWN;
    await made.judge();
    assert.equal(made.has(OTHER), false);
  });

  test('is refused without the right to edit, and while something of it is begun', async () => {
    const made = await withUnsaved();
    made.may = false;
    assert.deepEqual(made.queue.letGo({ item: 'floor', id: OTHER }), { refused: 'viewer' });
    made.may = true;
    made.inUse.add([...made.rows.values()].find(row => row.item === 'obstruction').id);
    assert.deepEqual(made.queue.letGo({ item: 'floor', id: OTHER }), { refused: 'busy' });
    assert.deepEqual(made.queue.letGo({ item: 'floor', id: SHOWN }), { refused: 'over' });
  });

  test('of a building gives up the new floor in it too', async () => {
    const made = page();
    const id = uuid();
    await made.edit(addWall(SHOWN));
    await made.edit(project => withAdded(project, { item: 'floor', id, buildingId: ANNEXE, floorId: id, name: 'Cellar' }, createBlankPlan()));
    await made.news(deletion(['floor', OTHER], ['building', ANNEXE]));
    await made.answer(saved(wallOn(SHOWN, made.sent[0].change.id, 'New wall')));
    assert.deepEqual(made.queue.letGo({ item: 'building', id: ANNEXE }), { isDone: true });
    await settle();
    assert.deepEqual([made.has(ANNEXE), made.has(id), made.rows.size, made.sent.length], [false, false, 0, 1]);
  });
});

describe('a deleted floor is no part of the project (E06-REQ-45, 49; INV-1)', () => {
  test('no count, schedule, bill of materials, capacity plan or project file holds it or what is on it', async () => {
    const made = page({ items: [camera(SHOWN)] });
    made.shown = OTHER;
    await made.edit(project => withItem(project, { item: 'device', id: uuid(), floorId: OTHER }, { ...project.floors[0].devices[0], id: uuid(), label: 'C-02' }));
    await made.news(deletion(['floor', OTHER]));
    assert.equal(made.floor(OTHER).devices.length, 1);
    const live = liveProject(made.project, made.places);
    assert.deepEqual([live.floors.map(({ id }) => id), live.buildings.length, live.activeFloorId], [[SHOWN], 2, SHOWN]);
    const whole = wholeProject(live);
    const without = { floors: [SHOWN], buildings: [BUILDING, ANNEXE] };
    assert.deepEqual([whole.floors.map(({ id }) => id), whole.buildings.map(({ id }) => id)], [without.floors, without.buildings]);
    const both = buildBOM(wholeProject(made.project));
    assert.notDeepEqual(buildBOM(whole), both, 'the deleted floor’s camera would be counted');
    assert.notDeepEqual(buildCapacityPlan(whole), buildCapacityPlan(wholeProject(made.project)));
    const file = JSON.stringify(exportPortableProject(whole));
    assert.equal(file.includes(OTHER), false);
    assert.equal(liveProject(made.project, []), made.project);
  });

  test('its name is free, also where the page’s own rename of it had no answer', async () => {
    const made = page();
    await made.edit(project => withName(project, 'floor', OTHER, 'Attic'));
    await made.answer(NO_ANSWER);
    const mayHold = (item, id) => made.queue.mayHold({ item, id });
    const form = (name) => SHARED_NAME_RULES.form({ kind: 'floor', buildingId: ANNEXE, opened: '' }, name, liveProject(made.project, made.places), mayHold);
    assert.match(form('Attic'), /already uses this name/);
    assert.match(form('Loft'), /still saved under this name/);
    await made.news(deletion(['floor', OTHER]));
    assert.deepEqual([made.has(OTHER), form('Attic'), form('Loft')], [true, '', '']);
    assert.deepEqual(mayHold('floor', OTHER), []);
  });
});

/** The deletion of a floor or a building is given up in its window alone: a press in a comparison that was drawn does nothing. */
async function letGoInComparison(made, of) {
  const shown = made.queue.comparing(of);
  const answer = made.queue.choose(of, shown ?? {}, { isLetGo: true });
  await settle();
  return { shown, answer };
}

/** What a reading of the project finds: these buildings and floors, and nothing on any floor. */
const found = (buildings, floors = []) => async () => ({ kind: 'found', project: { role: 'editor', serverTime: '2026-12-24T12:00:02.000Z', buildings, floors, items: [], floorsRead: new Set() } });

describe('a name or a drawing’s place on a deleted floor is not given up in a comparison (E06-REQ-43, 44; INV-3)', () => {
  const offered = { shown: null, answer: { refused: 'over' } };

  test('a floor’s name: the refused wall beside it stays listed, and the floor on the page', async () => {
    const made = page();
    const wall = barrier();
    await made.edit(addWall(OTHER, wall));
    await made.edit(project => withName(project, 'floor', OTHER, 'Attic'));
    await made.news(deletion(['floor', OTHER]));
    await made.answer(notFound('changes.0.floorId'));
    await made.answer(notFound('changes.0.id'));
    assert.equal(made.row('floor', OTHER).state, CONFLICT);
    assert.deepEqual(await letGoInComparison(made, { item: 'floor', id: OTHER }), offered);
    assert.deepEqual([made.has(OTHER), made.row('obstruction', wall.id).reasons, made.row('floor', OTHER).state], [true, [REASONS.floorDeleted], CONFLICT]);
  });

  test('the name of the only loaded floor: the floor stays on the page', async () => {
    const made = page({ read: [SHOWN] });
    await made.edit(project => withName(project, 'floor', SHOWN, 'Lobby'));
    await made.news(deletion(['floor', SHOWN]));
    await made.answer(notFound('changes.0.id'));
    assert.deepEqual(await letGoInComparison(made, { item: 'floor', id: SHOWN }), offered);
    assert.equal(made.has(SHOWN), true);
  });

  test('a building’s name, with a new floor in it that is not saved: both stay', async () => {
    const made = page();
    const id = uuid();
    await made.edit(project => withName(project, 'building', ANNEXE, 'Barn'));
    await made.edit(project => withAdded(project, { item: 'floor', id, buildingId: ANNEXE, floorId: id, name: 'Cellar' }, createBlankPlan()));
    await made.news(deletion(['floor', OTHER], ['building', ANNEXE]));
    await made.answer(notFound('changes.0.id'));
    assert.deepEqual(await letGoInComparison(made, { item: 'building', id: ANNEXE }), offered);
    assert.deepEqual([made.has(ANNEXE), made.has(id), made.row('floor', id).reasons], [true, true, [REASONS.buildingDeleted]]);
  });

  test('a drawing’s place moved after the deletion is not said to be let go', async () => {
    const made = page({ items: [placement(SHOWN)] });
    await made.news(deletion(['placement', SHOWN], ['floor', SHOWN]));
    await made.edit(project => ({ ...project, floors: project.floors.map(one => (one.id === SHOWN ? { ...one, plan: { ...one.plan, rotation: 40 } } : one)) }));
    assert.deepEqual([made.row('placement', SHOWN).state, made.sent.length], [CONFLICT, 0]);
    assert.deepEqual(await letGoInComparison(made, { item: 'placement', id: SHOWN }), offered);
    // The window of the floor gives it up, and for good.
    assert.deepEqual(made.queue.letGo({ item: 'floor', id: SHOWN }), { isDone: true });
    await settle();
    assert.deepEqual([made.rows.size, made.floor(SHOWN).plan.rotation], [0, 40]);
  });

  test('a rename found by a reading before any check: the deletion is learned from it', async () => {
    const made = page({ look: found([{ id: ANNEXE, version: 1, name: text('Annexe') }]) });
    await made.edit(project => withName(project, 'floor', OTHER, 'Attic'));
    await made.answer(NO_ANSWER);
    made.tries.shift()();
    await settle();
    // An answer that does not say whether the rename was made: the project is read.
    await made.answer({ status: 409, body: refusalBody('operation_reused') });
    assert.deepEqual(await letGoInComparison(made, { item: 'floor', id: OTHER }), offered);
    assert.deepEqual([made.has(OTHER), made.places.map(({ id }) => id), made.row('floor', OTHER).state], [true, [OTHER], CONFLICT]);
  });
});

describe('a floor leaves the page by `onPlaces` alone', () => {
  test('a new floor that is let go with its deleted building', async () => {
    const made = page();
    const id = uuid();
    await made.edit(addWall(SHOWN));
    await made.edit(project => withAdded(project, { item: 'floor', id, buildingId: ANNEXE, floorId: id, name: 'Cellar' }, createBlankPlan()));
    await made.news(deletion(['floor', OTHER], ['building', ANNEXE]));
    made.queue.letGo({ item: 'building', id: ANNEXE });
    await settle();
    assert.deepEqual([made.has(id), made.removed.some(one => one.id === id)], [false, true]);
  });

  test('the first floor of a new building that a reading no longer finds, its addition having had no answer', async () => {
    const [building, floor] = [uuid(), uuid()];
    const made = page({ look: found([{ id: building, version: 1, name: text('Barn') }]) });
    await made.edit(project => withAdded(project, { item: 'building', id: building, floorId: floor, name: 'Barn' }, createBlankPlan()));
    await made.answer(NO_ANSWER);
    made.tries.shift()();
    await settle();
    await made.answer({ status: 409, body: refusalBody('item_exists', { field: 'changes.0.id' }) });
    assert.deepEqual([made.has(floor), made.has(building), made.removed.map(one => one.id)], [false, true, [floor]]);
  });
});

test('nothing is sent on a floor that the store does not have, so no refusal can mark it deleted (E06-REQ-63)', async () => {
  const made = page();
  const id = uuid();
  await made.edit(project => withAdded(project, { item: 'floor', id, buildingId: BUILDING, floorId: id, name: 'Cellar' }, createBlankPlan()));
  await made.answer(NO_ANSWER);
  const wall = barrier();
  await made.edit(addWall(id, wall));
  assert.deepEqual([made.sent.length, made.row('obstruction', wall.id).reasons], [1, [waitingFor('Cellar')]]);
  // A check tells that the floor is saved: the wall goes, and a refusal of it now says that the floor was deleted since.
  await made.news([{ at: '2026-12-24T12:00:01.000Z', by: BOB, changed: { buildings: [], floors: [{ id, version: 1, buildingId: BUILDING, name: text('Cellar') }], items: [] }, deleted: [] }]);
  assert.equal(made.sent.length, 2);
  await made.answer(notFound('changes.0.floorId'));
  assert.deepEqual([made.places.map(place => place.id), made.row('obstruction', wall.id).reasons], [[id], [REASONS.floorDeleted]]);
});

describe('a new floor refused for its name goes again once the floor that had it is deleted (E06-REQ-49)', () => {
  const taken = { status: 409, body: refusalBody('item_name_taken', { field: 'changes.0.name' }) };

  for (const [what, name, sends] of [['that had the name', 'Loft', 2], ['that had another name', 'Garage', 1]]) {
    test(`the deletion of a floor ${what}`, async () => {
      const made = page();
      const id = uuid();
      await made.edit(project => withAdded(project, { item: 'floor', id, buildingId: ANNEXE, floorId: id, name }, createBlankPlan()));
      await made.answer(taken);
      await made.news(deletion(['floor', OTHER]));
      assert.deepEqual([made.has(OTHER), made.sent.length], [false, sends]);
    });
  }
});

const newFloor = (id, name, buildingId = ANNEXE) => project => withAdded(project, { item: 'floor', id, buildingId, floorId: id, name }, createBlankPlan());

describe('nothing more is done with what the queue holds no longer (E06-REQ-46)', () => {
  for (const [what, reads] of [['is read', true], ['cannot be read', false]]) {
    test(`a new floor let go while its request waits for the server’s time, which then ${what}: nothing is sent for it, and the queue goes on`, async () => {
      const now = Date.parse('2026-12-24T12:00:00Z');
      let isUnset = false, give, refuse;
      const made = page({
        clock: { now: () => (isUnset ? null : now), guess: () => now, set: () => {} },
        lookAtClock: () => new Promise((resolve, reject) => { [give, refuse] = [resolve, reject]; }),
      });
      const id = uuid();
      isUnset = true;
      await made.edit(newFloor(id, 'Cellar'));
      await made.news(deletion(['floor', OTHER], ['building', ANNEXE]));
      assert.deepEqual(made.queue.letGo({ item: 'building', id: ANNEXE }), { isDone: true });
      await settle();
      isUnset = false;
      if (reads) give({ kind: 'failed' });
      else refuse(new Error('no time'));
      await settle();
      assert.deepEqual([made.sent.length, made.has(id), made.rows.size, made.queue.isStopped('notSent')], [0, false, 0, false]);
      const wall = barrier();
      await made.edit(addWall(SHOWN, wall));
      assert.deepEqual(made.sent.map(({ change }) => change.id), [wall.id]);
    });
  }
});

describe('what was typed over a name since it was sent is not taken for saved (E06-REQ-44; INV-3)', () => {
  const used = { status: 409, body: refusalBody('item_exists', { field: 'changes.0.id' }) };
  const gone = () => found([{ id: BUILDING, version: 1, name: text('Building A') }, { id: ANNEXE, version: 1, name: text('Annexe') }]);

  /** The floor stays, listed as deleted, with the typed name. */
  const isKept = (made, id) => assert.deepEqual(
    [made.has(id), made.floor(id)?.name, made.row('floor', id)?.state, made.row('floor', id)?.reasons, made.removed],
    [true, 'Wine store', CONFLICT, [REASONS.floorDeleted], []]);

  /** A new floor whose addition got no answer, with another name typed over it. */
  async function typedOver(more) {
    const made = page(more);
    const id = uuid();
    await made.edit(newFloor(id, 'Cellar'));
    await made.answer(NO_ANSWER);
    await made.edit(project => withName(project, 'floor', id, 'Wine store'));
    return { made, id };
  }

  test('where a reading does not find the floor, its addition sent again and answered as used', async () => {
    const { made, id } = await typedOver({ look: gone() });
    made.tries.shift()();
    await settle();
    await made.answer(used);
    isKept(made, id);
  });

  test('where a check says that it was deleted', async () => {
    const { made, id } = await typedOver();
    await made.news(deletion(['floor', id]));
    isKept(made, id);
  });

  test('where two additions may have been made, with different names: which was is not known', async () => {
    const made = page({ look: gone() });
    const id = uuid();
    await made.edit(newFloor(id, 'Cellar'));
    await made.edit(project => withName(project, 'floor', id, 'Wine store'));
    // Too old to say anything: the project is read, which has no such floor, and the floor is added as it is now.
    await made.answer({ status: 400, body: refusalBody('operation_expired') });
    assert.deepEqual(made.sent.map(({ change }) => change.name), ['Cellar', 'Wine store']);
    await made.answer(NO_ANSWER);
    await made.news(deletion(['floor', id]));
    isKept(made, id);
  });
});

test('a new building whose addition got no answer, deleted by another, goes with its first floor', async () => {
  const made = page();
  const [building, floor] = [uuid(), uuid()];
  await made.edit(project => withAdded(project, { item: 'building', id: building, floorId: floor, name: 'Barn' }, createBlankPlan()));
  await made.answer(NO_ANSWER);
  await made.news(deletion(['floor', floor], ['building', building]));
  assert.deepEqual([made.has(floor), made.has(building), made.rows.size], [false, false, 0]);
});

test('a new building’s first floor goes where one check tells that the building is saved and that the floor is deleted', async () => {
  const made = page();
  const [building, floor] = [uuid(), uuid()];
  await made.edit(project => withAdded(project, { item: 'building', id: building, floorId: floor, name: 'Barn' }, createBlankPlan()));
  await made.answer(NO_ANSWER);
  await made.news([{ at: '2026-12-24T12:00:01.000Z', by: BOB,
    changed: { buildings: [{ id: building, version: 1, name: text('Barn') }], floors: [], items: [] }, deleted: [{ item: 'floor', id: floor, version: 1 }] }]);
  assert.deepEqual([made.has(floor), made.has(building), made.places, made.rows.size], [false, true, [], 0]);
});

// The building is learned first (`latestOf`), which stops the floor’s addition and drops its sendings.
test('a new floor goes with its building, as it was sent, where a reading had not found it and it waited to go again', async () => {
  const made = page({ look: found([{ id: BUILDING, version: 1, name: text('Building A') }, { id: ANNEXE, version: 1, name: text('Annexe') }]) });
  const id = uuid();
  await made.edit(newFloor(id, 'Cellar'));
  await made.answer(NO_ANSWER);
  // A person who may only view: the project is read, and nothing goes again.
  made.may = false;
  made.queue.mayEditChanged();
  await settle();
  await made.news(deletion(['floor', OTHER], ['floor', id], ['building', ANNEXE]));
  assert.deepEqual([made.sent.length, made.has(id), made.has(ANNEXE), made.rows.size], [1, false, false, 0]);
});

test('a deletion learned from a refusal takes the floor off at once, where the refused item was removed meanwhile (E06-REQ-42)', async () => {
  const made = page();
  const wall = barrier();
  await made.edit(addWall(OTHER, wall));
  await made.edit(project => withItem(project, { item: 'obstruction', id: wall.id, floorId: OTHER }, null));
  await made.answer(notFound('changes.0.floorId'));
  assert.deepEqual([made.has(OTHER), made.places, made.rows.size], [false, [], 0]);
});
