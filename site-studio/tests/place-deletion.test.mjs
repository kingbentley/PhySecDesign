// The person's own deletion of a floor or a building (version 6 story 2.6, part 4; E06-REQ-51 to 58, 60; INV-3, INV-4):
// the rules of src/placeDeletion.js, the request with the queue as the page has it (projects/projectChanges.js), and the
// restore of a revision without a server. What the store decides is in server-tests/project-place-deletion.test.ts.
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
const { sharedProjectModel } = await import('../src/projects/sharedProject.js');
const { withTakenIn } = await import('../src/sync/itemKinds.js');
const { floorAfter, focusAfter, isLastOne, isUnfinished, refusalLines } = await import('../src/placeDeletion.js');
const { liveProject, withoutPlaces } = await import('../src/deletedPlaces.js');
const { notSaved, CONFLICT } = await import('../src/sync/saveState.js');
const { REASONS } = await import('../src/sync/unsavedReasons.js');
const { refusalBody } = await import('../shared/refusal.ts');
const { NO_ANSWER } = await import('../src/admin/postJson.js');
const { restoredDesign } = await import('../src/restoredDesign.js');
const { createProjectHistory, projectHistoryReducer } = await import('../src/projectHistory.js');
const { createDemoProject, createProjectRevision, normalizeProject, createBlankPlan } = await import('../src/projectModel.js');

const uuid = () => crypto.randomUUID();
const text = value => ({ value, source: 'member', ref: 'account-1' });
const [PROJECT, BUILDING, ANNEXE, GROUND, LOFT, SHED] = [uuid(), uuid(), uuid(), uuid(), uuid(), uuid()];
const settle = () => new Promise(resolve => setTimeout(resolve));
const points = [{ lat: 41, lng: -87 }, { lat: 41.1, lng: -87 }];
const wall = (id = uuid()) => ({ id, name: 'New wall', kind: 'wall', points, height: 3, enabled: true });
const BOB = { accountId: 'account-2', name: 'Bob', tokenName: null };
const ME = { accountId: 'account-1', name: 'Me', tokenName: null };
const newsOfDeletion = (by, item, id) => [{ at: '2026-12-24T12:00:01.000Z', by, changed: { buildings: [], floors: [], items: [] }, deleted: [{ item, id, version: 1 }] }];
const saved = { status: 200, body: { buildings: [], floors: [], items: [], deleted: [] } };
const refused = (code, more) => { const body = refusalBody(code, more); return { status: 400, body }; };

/** The page as far as a deletion needs it: Building A with the ground floor and the loft, an Annexe with the shed. */
function page() {
  const floor = (id, buildingId, name) => ({ id, version: 1, buildingId, name: text(name), devices: 0 });
  const contents = {
    id: PROJECT, name: 'Plant', serverTime: new Date().toISOString(),
    buildings: [{ id: BUILDING, version: 1, name: text('Building A') }, { id: ANNEXE, version: 1, name: text('Annexe') }],
    floors: [floor(GROUND, BUILDING, 'Ground floor'), floor(LOFT, BUILDING, 'Loft'), floor(SHED, ANNEXE, 'Shed')],
    items: [], floorsRead: new Set([GROUND, LOFT, SHED]),
  };
  const made = {
    project: sharedProjectModel(contents), sent: [], rows: new Map(), places: [], pending: null, shown: GROUND,
    may: true, waits: [], roles: [], signedOut: [], unanswered: 0, ended: [], states: [], setupOwed: 0,
  };
  const queue = createItemQueue({
    contents, accountId: 'account-1', mayEdit: () => made.may,
    later: run => { made.waits.push(run); }, onNoAnswer: () => { made.unanswered += 1; },
    onSetupOwed: () => { made.setupOwed += 1; },
    onRole: role => made.roles.push(role), onSignedOut: reason => { made.signedOut.push(reason); return null; },
    isPlaceInUse: (item, id) => id === made.pending || (item === 'floor' && id === made.shown),
    onStates: rows => { made.rows = notSaved(rows); },
    onPlaces: ({ places, removed }) => {
      made.places = places;
      const before = made.project;
      made.project = withoutPlaces(made.project, removed);
      if (made.project !== before) queue.take(made.project);
    },
    onTakeIn: list => { made.project = withTakenIn(made.project, list); queue.take(made.project); },
    ask: request => new Promise(answer => { made.sent.push({ request, answer }); }),
  });
  queue.open();
  queue.take(made.project);
  made.queue = queue;
  made.edit = async update => { made.project = update(made.project); queue.take(made.project); await settle(); };
  made.answer = async (reply, at = made.sent.length - 1) => { made.sent[at].answer(reply); await settle(); };
  /** The wait before a request is sent again runs out. */
  made.wait = async () => { made.waits.splice(0).forEach(run => run()); await settle(); };
  made.remove = async (item, id, handlers = {}) => {
    made.pending = id;
    const started = queue.deletePlace({ item, id, version: 1 }, { onState: state => made.states.push(state), onEnd: result => made.ended.push(result), ...handlers });
    await settle();
    return started;
  };
  /** As App.jsx does once the answer has come. */
  made.learn = async (item, id, by) => { made.pending = null; await queue.placeDeleted({ item, id }, by ? { by, at: 'now' } : {}); await settle(); };
  made.has = id => made.project.floors.some(one => one.id === id) || made.project.buildings.some(one => one.id === id);
  made.addWall = floorId => { const added = wall(); return made.edit(p => ({ ...p, floors: p.floors.map(f => (f.id === floorId ? { ...f, barriers: [...f.barriers, added] } : f)) })); };
  return made;
}

describe('whether anything unsaved or begun is there (E06-REQ-52)', () => {
  const place = { item: 'floor', id: LOFT };
  const house = { item: 'building', id: BUILDING };
  const shed = { item: 'building', id: ANNEXE };

  test('nothing: both may be deleted', () => {
    const made = page();
    for (const of of [place, house]) assert.equal(isUnfinished(of, { project: made.project, rows: made.rows }), false);
  });

  test('a wall that is not sent, on that floor alone', async () => {
    const made = page();
    await made.addWall(LOFT);
    assert.equal(isUnfinished(place, { project: made.project, rows: made.rows }), true);
    assert.equal(isUnfinished(house, { project: made.project, rows: made.rows }), true);
    assert.equal(isUnfinished({ item: 'floor', id: GROUND }, { project: made.project, rows: made.rows }), false);
    assert.equal(isUnfinished(shed, { project: made.project, rows: made.rows }), false);
  });

  test('an item in conflict, and a name that is not saved', () => {
    const { project } = page();
    const row = (item, id, floorId, state = CONFLICT) => new Map([[`${item} ${id}`, { item, id, floorId, state }]]);
    assert.equal(isUnfinished(place, { project, rows: row('obstruction', uuid(), LOFT) }), true);
    assert.equal(isUnfinished(place, { project, rows: row('floor', LOFT, LOFT, 'unsaved') }), true);
    assert.equal(isUnfinished(shed, { project, rows: row('building', ANNEXE, SHED, 'unsaved') }), true);
    assert.equal(isUnfinished(shed, { project, rows: row('building', BUILDING, GROUND, 'unsaved') }), false);
  });

  test('a value typed, a name typed in a form, and a shape half drawn', () => {
    const { project } = page();
    const ask = (of, more) => isUnfinished(of, { project, rows: new Map(), ...more });
    assert.equal(ask(place, { typed: [{ of: { floorId: LOFT } }] }), true);
    assert.equal(ask(place, { typed: [{ of: { floorId: GROUND } }] }), false);
    assert.equal(ask(place, { formOpen: { item: 'floor', id: LOFT } }), true);
    assert.equal(ask(place, { formOpen: { item: 'floor', id: GROUND } }), false);
    assert.equal(ask(house, { formOpen: { item: 'floor', id: LOFT } }), true);
    assert.equal(ask(shed, { formOpen: { item: 'building', id: ANNEXE } }), true);
    assert.equal(ask(shed, { formOpen: { item: 'newFloor', buildingId: ANNEXE } }), true);
    assert.equal(ask(shed, { formOpen: { item: 'newFloor', buildingId: BUILDING } }), false);
    assert.equal(ask(place, { shownFloorId: LOFT, isBegunOnShown: true }), true);
    assert.equal(ask(place, { shownFloorId: GROUND, isBegunOnShown: true }), false);
    assert.equal(ask(house, { shownFloorId: GROUND, isBegunOnShown: true }), true);
  });
});

describe('the list: the last one, the next floor and the focus (E06-REQ-51, 57, 58)', () => {
  const { project } = page();
  const gone = [{ item: 'floor', id: LOFT }];

  test('the last floor or building that the store has; a deleted one that is still shown does not count', () => {
    const held = () => true;
    assert.equal(isLastOne({ item: 'floor' }, project, held), false);
    assert.equal(isLastOne({ item: 'floor' }, liveProject(project, [...gone, { item: 'floor', id: SHED }]), held), true);
    assert.equal(isLastOne({ item: 'floor' }, project, (item, id) => id === GROUND), true, 'the others are on the page alone');
    assert.equal(isLastOne({ item: 'building' }, project, held), false);
    assert.equal(isLastOne({ item: 'building' }, liveProject(project, [{ item: 'building', id: ANNEXE }]), held), true);
  });

  test('the next floor in the list, or else the one before it', () => {
    const open = () => true;
    assert.equal(floorAfter(project, [], open, GROUND), LOFT);
    assert.equal(floorAfter(project, [], open, LOFT), SHED, 'the next building');
    assert.equal(floorAfter(project, [], open, SHED), LOFT, 'none after it');
    assert.equal(floorAfter(project, gone, open, GROUND), SHED, 'a deleted one is passed over');
    assert.equal(floorAfter(project, [], id => id !== LOFT, GROUND), SHED, 'and one that the store does not have');
    assert.equal(floorAfter(project, [], () => false, GROUND), undefined);
  });

  test('the control that stands in its place', () => {
    assert.equal(focusAfter(project, [], { item: 'floor', id: GROUND }), `floor ${LOFT}`);
    assert.equal(focusAfter(project, [], { item: 'floor', id: LOFT }), `add floor ${BUILDING}`, 'the last of its building');
    assert.equal(focusAfter(project, [], { item: 'floor', id: SHED }), `add floor ${ANNEXE}`);
    assert.equal(focusAfter(project, [], { item: 'building', id: BUILDING }), `building ${ANNEXE}`);
    assert.equal(focusAfter(project, [], { item: 'building', id: ANNEXE }), 'add building');
  });
});

describe('what is said of a refusal (E06-REQ-54)', () => {
  const standing = (counts, first) => ({ kind: 'refused', outcome: { code: 'item_not_empty', standing: { counts, first } } });
  const device = name => ({ item: 'device', id: uuid(), label: 'C-01', name: text(name) });

  test('one record', () => {
    assert.deepEqual(refusalLines('Loft', standing([{ item: 'device', count: 1 }], [device('<b>Yard</b>')])),
      { title: '\u201cLoft\u201d was not deleted. It holds 1 device:', names: ['C-01 <b>Yard</b>'], more: '' });
  });

  test('25 records of three kinds: counts, the names given, and how many more', () => {
    const first = [...Array(18)].map((each, n) => device(`Camera ${n}`)).concat({ item: 'obstruction', type: 'wall', id: uuid(), name: text('') }, { item: 'obstruction', type: 'obstacle', id: uuid(), name: text('Tank') });
    const lines = refusalLines('Loft', standing([{ item: 'device', count: 23 }, { item: 'obstruction', type: 'wall', count: 1 }, { item: 'obstruction', type: 'obstacle', count: 1 }], first));
    assert.equal(lines.title, '\u201cLoft\u201d was not deleted. It holds 23 devices, 1 wall and 1 solid obstruction:');
    assert.equal(lines.names.length, 20);
    assert.deepEqual(lines.names.slice(-2), ['Wall', 'Tank']);
    assert.equal(lines.more, 'and 5 more');
  });

  test('a building with floors', () => {
    assert.deepEqual(refusalLines('Annexe', standing([{ item: 'floor', count: 2 }], [{ item: 'floor', id: SHED, name: text('Shed') }, { item: 'floor', id: LOFT, name: text('Loft') }])),
      { title: '\u201cAnnexe\u201d was not deleted. It has 2 floors:', names: ['Shed', 'Loft'], more: '' });
  });

  test('renamed, the last one, and any other reason', () => {
    const of = outcome => refusalLines('Loft', { kind: 'refused', outcome }).title;
    assert.equal(of({ code: 'item_changed' }), '\u201cLoft\u201d was not deleted: it was renamed in the meantime.');
    assert.equal(of({ code: 'item_last', reason: 'A project keeps at least one floor and one building. Nothing was deleted.' }),
      '\u201cLoft\u201d was not deleted: A project keeps at least one floor and one building. Nothing was deleted.');
    assert.equal(refusalLines('Loft', { kind: 'maybe' }).title, 'Loft may have been deleted. The list shows it once the page is up to date.');
  });
});

describe('the request (E06-REQ-53, 55, 56)', () => {
  test('one deletion of one floor, at its version; nothing is taken off before the answer; a second press does nothing', async () => {
    const made = page();
    assert.equal(await made.remove('floor', LOFT), true);
    assert.deepEqual(made.sent[0].request.changes, [{ action: 'delete', item: 'floor', id: LOFT, version: 1 }]);
    assert.equal(made.has(LOFT), true);
    assert.equal(made.queue.deletePlace({ item: 'floor', id: SHED, version: 1 }), false);
    await made.answer(saved);
    assert.deepEqual(made.ended.map(({ kind }) => kind), ['deleted']);
    await made.learn('floor', LOFT, ME);
    assert.equal(made.has(LOFT), false);
    assert.deepEqual(made.places, []);
    assert.equal(made.rows.size, 0);
    assert.equal(made.sent.length, 1, 'no deletion is sent by the queue');
  });

  test('something was begun while the request was made: it is not sent', async () => {
    const made = page();
    await made.remove('floor', LOFT, { mayStill: () => false });
    assert.equal(made.sent.length, 0);
    assert.deepEqual(made.ended.map(({ kind }) => kind), ['held']);
  });

  test('no answer: the same request is sent again, also at once when the network is back, and counts as not connected', async () => {
    const made = page();
    await made.remove('floor', LOFT);
    await made.answer(NO_ANSWER);
    assert.deepEqual(made.states, ['unknown']);
    assert.equal(made.queue.isUnanswered(), true);
    assert.equal(made.unanswered, 1);
    assert.equal(made.has(LOFT), true);
    await made.wait();
    await made.answer({ status: 503, body: refusalBody('updating') });
    assert.equal(made.queue.isUnanswered(), false, 'the server answered: it is updating, and the page is connected');
    made.queue.tryNow();
    await settle();
    assert.equal(made.sent.length, 3);
    assert.equal(made.sent[1].request, made.sent[0].request);
    assert.equal(made.sent[2].request, made.sent[0].request);
    assert.deepEqual(made.ended, []);
  });

  /** A deletion whose first sending has no answer, and what the second is answered. */
  async function afterNoAnswer(reply) {
    const made = page();
    await made.remove('floor', LOFT);
    await made.answer(NO_ANSWER);
    await made.wait();
    await made.answer(reply);
    return made;
  }

  test('no answer, then: deleted, already gone, refused by the store', async () => {
    assert.deepEqual((await afterNoAnswer(saved)).ended.map(({ kind }) => kind), ['deleted']);
    assert.deepEqual((await afterNoAnswer(refused('item_not_found', { field: 'changes.0.id' }))).ended.map(({ kind }) => kind), ['already']);
    const standing = { counts: [{ item: 'device', count: 1 }], first: [{ item: 'device', id: uuid(), name: text('Yard') }] };
    const made = await afterNoAnswer(refused('item_not_empty', { standing }));
    assert.deepEqual(made.ended.map(({ kind }) => kind), ['refused']);
    assert.deepEqual(made.ended[0].outcome.standing, standing);
  });

  test('refused as two-step verification is owed: the page opens its set-up', async () => {
    const made = page();
    await made.remove('floor', LOFT);
    await made.answer(refused('two_step_setup_required'));
    assert.equal(made.setupOwed, 1);
  });

  test('no answer, then a refusal that is not the store\u2019s: it may have been deleted, and the page hears of the person', async () => {
    const signedOut = await afterNoAnswer(refused('not_signed_in'));
    assert.deepEqual(signedOut.ended.map(({ kind }) => kind), ['maybe']);
    assert.equal(signedOut.signedOut.length, 1);
    const viewer = await afterNoAnswer(refused('access_changed'));
    assert.deepEqual(viewer.ended.map(({ kind }) => kind), ['maybe']);
    assert.deepEqual(viewer.roles, [null]);
    assert.deepEqual((await afterNoAnswer(refused('operation_expired'))).ended.map(({ kind }) => kind), ['maybe']);
  });

  test('the same refusals of a first sending say that it was not deleted', async () => {
    for (const code of ['not_signed_in', 'access_changed', 'operation_expired']) {
      const made = page();
      await made.remove('floor', LOFT);
      await made.answer(refused(code));
      assert.deepEqual(made.ended.map(({ kind }) => kind), ['failed'], code);
      assert.equal(made.has(LOFT), true);
    }
  });

  test('a refusal that comes after the page was closed says nothing of the person to it', async () => {
    for (const code of ['not_signed_in', 'account_changed', 'access_changed', 'two_step_setup_required']) {
      const made = page();
      await made.remove('floor', LOFT);
      made.queue.close();
      await made.answer(refused(code));
      assert.deepEqual([made.signedOut, made.roles, made.setupOwed], [[], [], 0], code);
      assert.deepEqual(made.ended.map(({ kind }) => kind), ['failed'], code);
    }
  });

  test('a page that is closed sends nothing more, and sends when it is open again', async () => {
    const made = page();
    await made.remove('floor', LOFT);
    await made.answer(NO_ANSWER);
    made.queue.close();
    await made.wait();
    assert.equal(made.sent.length, 1);
    made.queue.open();
    await settle();
    assert.equal(made.sent.length, 2);
    assert.equal(made.sent[1].request, made.sent[0].request);
  });

  test('the news of the person\u2019s own deletion before the answer: the floor stays until the answer', async () => {
    const made = page();
    await made.remove('floor', LOFT);
    made.queue.takeNews(newsOfDeletion(ME, 'floor', LOFT));
    await settle();
    assert.equal(made.has(LOFT), true);
    await made.answer(saved);
    await made.learn('floor', LOFT, ME);
    assert.equal(made.has(LOFT), false);
  });

  test('a colleague deleted it first: "already", and the news keeps who did it (E06-REQ-56)', async () => {
    const made = page();
    await made.remove('floor', LOFT);
    made.queue.takeNews(newsOfDeletion(BOB, 'floor', LOFT));
    await settle();
    await made.answer(refused('item_not_found', { field: 'changes.0.id' }));
    assert.deepEqual(made.ended.map(({ kind }) => kind), ['already']);
    assert.equal(made.queue.isOnDeleted({ item: 'floor', id: LOFT }), true);
    made.shown = LOFT;
    await made.learn('floor', LOFT);
    assert.equal(made.places[0].by.name, 'Bob');
  });

  test('the floor shown stays, marked with the person\u2019s own name, until another is shown; a building goes at once', async () => {
    const made = page();
    made.shown = LOFT;
    await made.learn('floor', LOFT, ME);
    assert.equal(made.has(LOFT), true);
    assert.equal(made.places[0].by.accountId, 'account-1');
    made.shown = GROUND;
    made.queue.judgeNews();
    await settle();
    assert.equal(made.has(LOFT), false);
    await made.learn('floor', SHED, ME);
    await made.learn('building', ANNEXE, ME);
    assert.equal(made.has(ANNEXE), false);
  });

  test('a wall added while the deletion is on its way, refused before its answer comes, is listed and stays (INV-3)', async () => {
    const made = page();
    await made.remove('floor', LOFT);
    await made.addWall(LOFT);
    assert.equal(made.sent.length, 2);
    await made.answer(refused('item_not_found', { field: 'changes.0.floorId' }), 1);
    await made.answer(saved, 0);
    await made.learn('floor', LOFT, ME);
    assert.equal(made.has(LOFT), true);
    assert.deepEqual([...made.rows.values()].map(row => [row.item, ...row.reasons]), [['obstruction', REASONS.floorDeleted]]);
    assert.equal(made.project.floors.find(f => f.id === LOFT).barriers.length, 1);
    assert.equal(made.places[0].by.accountId, 'account-1', 'and it is not said to be someone else');
  });

  test('a wall added whose answer comes after the deletion\u2019s is listed all the same', async () => {
    const made = page();
    await made.remove('floor', LOFT);
    await made.addWall(LOFT);
    await made.answer(saved, 0);
    await made.learn('floor', LOFT, ME);
    assert.equal(made.has(LOFT), true, 'its addition is on its way');
    await made.answer(refused('item_not_found', { field: 'changes.0.floorId' }), 1);
    assert.deepEqual([...made.rows.values()].map(row => [row.item, ...row.reasons]), [['obstruction', REASONS.floorDeleted]]);
    assert.equal(made.has(LOFT), true);
  });
});

describe('a restore without a server deletes nothing and renames nothing (E06-REQ-60)', () => {
  const later = () => {
    const base = createDemoProject();
    const [floor] = base.floors;
    const upper = { ...floor, id: 'floor-upper', name: 'Level 2', plan: createBlankPlan(), devices: [{ ...floor.devices[0], id: 'C-07', name: 'Upper camera' }], routes: [], barriers: [], zones: [], surveyNotes: [] };
    // Two cameras with a cable between them, both of whose numbers are given again.
    upper.devices.push({ ...upper.devices[0], id: 'C-08', name: 'Second upper camera' });
    upper.routes = [{ id: 'route-upper', name: 'Upper cable', fromDeviceId: 'C-07', toDeviceId: 'C-08', via: [], cableType: 'cat6', slackPercent: 10 }];
    const first = normalizeProject({ ...base, floors: [{ ...floor, barriers: [wall('wall-1')] }, upper] }, { allowLocalAssets: true });
    const revision = createProjectRevision(first, 'Before');
    // Since then: the upper floor was removed, a floor was added that has the number again, the building renamed, the wall moved.
    const [ground, removed] = first.floors;
    const added = { ...removed, id: 'floor-added', name: 'Roof', devices: removed.devices.map(device => ({ ...device, name: 'Roof ' + device.name })), routes: removed.routes.map(route => ({ ...route, id: 'route-roof' })), surveyNotes: [{ id: 'note-1', title: 'Seen', notes: '', anchor: { kind: 'device', deviceId: 'C-07' }, measurements: [], photos: [] }] };
    const now = normalizeProject({ ...first, activeFloorId: ground.id, buildings: [{ id: 'building-a', name: 'Head office' }],
      floors: [{ ...ground, name: 'Lobby', barriers: [{ ...ground.barriers[0], height: 5 }] }, added] }, { allowLocalAssets: true });
    return { revision, now };
  };

  test('the added floor and the new names stay, the removed floor is back, and the wall is as in the revision', () => {
    const { revision, now } = later();
    const { design, isRenumbered } = restoredDesign(now, revision.design);
    assert.deepEqual(design.floors.map(f => f.name), ['Lobby', 'Level 2', 'Roof']);
    assert.deepEqual(design.buildings.map(b => b.name), ['Head office']);
    assert.equal(design.floors[0].barriers[0].height, revision.design.floors[0].barriers[0].height);
    assert.equal(isRenumbered, true);
    const roof = design.floors[2];
    assert.equal(design.floors[1].devices[0].id, 'C-07', 'the revision\u2019s device keeps its number');
    assert.notEqual(roof.devices[0].id, 'C-07');
    assert.equal(roof.surveyNotes[0].anchor.deviceId, roof.devices[0].id);
    assert.notEqual(roof.devices[1].id, roof.devices[0].id, 'each takes a number of its own');
    assert.deepEqual([roof.routes[0].fromDeviceId, roof.routes[0].toDeviceId], roof.devices.map(device => device.id), 'and the cable goes with them');
    assert.doesNotThrow(() => normalizeProject(design, { allowLocalAssets: true }), 'it can be opened again');
  });

  test('Undo gives back exactly the design from before the restore', () => {
    const { revision, now } = later();
    let state = createProjectHistory(now);
    const before = state.project;
    state = projectHistoryReducer(state, { type: 'edit', update: restoredDesign(state.project, revision.design).design, time: 1 });
    assert.notDeepEqual(state.project, before);
    state = projectHistoryReducer(state, { type: 'undo' });
    assert.equal(state.project, before);
  });

  test('with nothing added, removed or renamed since, it is the revision to the letter', () => {
    const { revision } = later();
    const same = normalizeProject(revision.design, { allowLocalAssets: true });
    assert.deepEqual(restoredDesign(same, revision.design), { design: revision.design, isRenumbered: false });
  });
});
