import assert from "node:assert/strict";
import { test } from "node:test";
import { parseKept } from "../src/account/keptEdits.js";
import { NOTHING_LEFT, NOTHING_PUT, decidePutBack, leftLine, putBackKept, putBackPage, rowId, saidAfter, savedLine } from "../src/account/putBack.js";
import { ITEM_KINDS, objectOf } from "../src/sync/itemKinds.js";

// What "Put back" does with each kept edit (version 6 story 2.3, story 7): every row of the table at the head of
// account/putBack.js, and its promises over kept edits made at random. The page's and the queue's part is in
// server-tests/put-back.test.ts and put-back-random.test.ts.

const WALL = { type: "wall", name: "North", points: [], height: 3, blocksViews: true };
const wallObject = (id, values = WALL) => ({ id, name: values.name, kind: values.type, points: values.points, height: values.height, enabled: values.blocksViews });
const device = (id) => ({ id, type: "camera", label: "CAM-01", name: id, lat: 0, lng: 0 });
const projectOf = ({ walls = ["wall-1"], devices = [], buildings = 1, floors = 1 } = {}) => ({
  id: "project-1",
  buildings: Array.from({ length: buildings }, (_, n) => ({ id: `building-${n + 1}`, name: `B${n}` })),
  floors: Array.from({ length: floors }, (_, n) => ({
    id: `floor-${n + 1}`, buildingId: "building-1", name: `F${n}`,
    barriers: n === 0 ? walls.map((id) => wallObject(id)) : [], devices: n === 0 ? devices.map(device) : [], routes: [],
  })),
});

const edit = (more = {}) => ({ item: "obstruction", id: "wall-1", floorId: "floor-1", kind: "Wall", name: "North", place: "", action: "change", version: 2, values: { height: 5 }, sent: [], ...more });
const added = (more = {}) => edit({ id: "new-wall", action: "add", version: null, values: WALL, ...more });
const deletion = (more = {}) => edit({ action: "delete", values: undefined, ...more });
/** The entries are kept one after another, from time 10. */
const rowsOf = (...edits) => edits.map((each, n) => ({ key: `key-${n}`, item: each.item, id: each.id, keptAt: 10 + n, edit: each }));

/** The page: `store` is what it knows of each item, `busy` the items with an unsaved edit. */
const withSettings = (project) => ({ ...project, floors: project.floors.map((floor) => ({ ...floor, coverageTargetHeight: 0 })) });
const pageOf = ({ store = { "wall-1": { version: 2, values: WALL } }, busy = [], openedAt, arriving = [], settings, ...project } = {}) => ({
  project: settings ? withSettings(projectOf(project)) : projectOf(project),
  known: ({ id }) => store[id] ?? null,
  busy: ({ id }) => busy.includes(id),
  openedAt,
  mayArrive: ({ id }) => arriving.includes(id),
});
const at = (version, values = WALL) => ({ "wall-1": { version, values } });
const judged = (edits, page = pageOf()) => decidePutBack(rowsOf(...edits), page).map(({ outcome, action, version }) => (outcome === "put" ? `put ${action} ${version}` : outcome));

const BASE = { ...WALL };
const CASES = [
  ["a half-typed text alone", edit({ action: "typed", values: undefined, typed: [{ field: "Height", text: "1." }] }), {}, "copy"],
  ["a deletion that was refused and taken back", deletion({ deletionNotSaved: true, why: "access" }), {}, "copy"],
  ["a change of no value", edit({ values: {}, why: "changed" }), {}, "copy"],
  ["the page has an unsaved edit of the item", edit(), { busy: ["wall-1"] }, "mine"],
  ["an unsaved edit, also of one that was saved", edit(), { busy: ["wall-1"], store: at(3, { ...WALL, height: 5 }) }, "mine"],
  ["the store holds it, at a later version", edit(), { store: at(3, { ...WALL, height: 5 }) }, "saved"],
  ["the store holds it at the kept version, nothing sent", edit({ values: { height: 3 } }), {}, "saved"],
  ["the store holds it at the kept version, and another value was sent", edit({ values: { height: 3 }, sent: [{ height: 4 }], base: BASE }), {}, "put change 2"],
  ["the store holds it at the kept version, and a deletion was sent", edit({ values: { height: 3 }, sent: [null] }), {}, "put change 2"],
  ["the store holds it at the kept version, and only that was sent", edit({ values: { height: 3 }, sent: [{ height: 3 }], base: BASE }), {}, "saved"],
  ["a kept addition that the store holds, changed or not", added(), { store: { "new-wall": { version: 4, values: WALL } } }, "saved"],
  ["a deletion that the store has made", deletion(), { store: {} }, "saved"],
  ["a deletion of an addition that was deleted since it was sent", deletion({ version: null, sent: [WALL], why: "used" }), { store: {} }, "saved"],
  ["a change that the store refused, kept so: put back on its version", edit({ why: "refused", line: "not saved: the server did not accept the height." }), {}, "put change 2"],
  ["changed by someone else, as `why` has it", edit({ why: "changed" }), {}, "changed"],
  ["changed since it was sent, as `why` has it", edit({ why: "changedSince", sent: [{ height: 5 }], base: BASE }), {}, "changed"],
  ["deleted, as `why` has it, and gone", edit({ why: "deleted" }), { store: {} }, "deleted"],
  ["deleted, as `why` has it, on a page read before that, which still has the item", edit({ why: "deleted" }), {}, "deleted"],
  ["deleted since it was sent, on a page that still has the item", edit({ why: "deletedSince", sent: [{ height: 5 }], base: BASE }), {}, "deleted"],
  ["deleted since it was sent, and gone", added({ why: "used", sent: [WALL] }), { store: {} }, "deleted"],
  ["an addition that the store has nothing of", added(), { store: {} }, "put add null"],
  ["an addition that may have arrived, and did not", added({ sent: [WALL] }), { store: {} }, "put add null"],
  ["an addition that arrived with an earlier value", added({ values: { ...WALL, height: 5 }, sent: [WALL] }), { store: { "new-wall": { version: 1, values: WALL } }, walls: ["wall-1", "new-wall"] }, "put change 1"],
  ["an addition that the store has, with what was never sent", added({ values: { ...WALL, height: 5 }, sent: [] }), { store: { "new-wall": { version: 1, values: WALL } }, walls: ["wall-1", "new-wall"] }, "changed"],
  ["an addition that arrived and was changed", added({ values: { ...WALL, height: 5 }, sent: [WALL] }), { store: { "new-wall": { version: 2, values: { ...WALL, height: 9 } } }, walls: ["wall-1", "new-wall"] }, "conflict"],
  ["a deletion of an unanswered addition that is not there", deletion({ version: null, sent: [WALL] }), { store: {} }, "absent"],
  ["a deletion of an unanswered addition that arrived", deletion({ version: null, sent: [WALL] }), { store: at(1) }, "put delete 1"],
  ["a deletion of an unanswered addition, and the item is another's", deletion({ version: null, sent: [{ ...WALL, height: 7 }] }), { store: at(1) }, "changed"],
  ["a change of an item that the page does not have, the page read before the edit was kept", edit(), { store: {}, openedAt: 10 }, "stale"],
  ["a deletion of it", deletion(), { store: {}, openedAt: 10 }, "stale"],
  ["a deletion of it, the page read after it was kept", deletion(), { store: {}, openedAt: 11 }, "saved"],
  ["a deletion of an item of which an addition of the page's may still arrive", deletion(), { store: {}, arriving: ["wall-1"] }, "stale"],
  ["a deletion of an unanswered addition that the page may have yet to see", deletion({ version: null, sent: [WALL] }), { store: {}, openedAt: 10 }, "stale"],
  ["found changed, not on a page read before it was kept", edit({ why: "changed" }), { store: {}, openedAt: 10 }, "stale"],
  ["a change of an item that is gone", edit(), { store: {} }, "deleted"],
  ["at the kept version", edit(), {}, "put change 2"],
  ["a deletion at the kept version", deletion(), {}, "put delete 2"],
  ["at the next, the person's own unanswered change", edit({ values: { height: 5 }, sent: [{ height: 4 }], base: BASE }), { store: at(3, { ...WALL, height: 4 }) }, "put change 3"],
  ["a deletion on the person's own unanswered change", deletion({ sent: [{ height: 4 }, null], base: BASE }), { store: at(3, { ...WALL, height: 4 }) }, "put delete 3"],
  ["at the next, their value and more: a colleague's (INV-3)", edit({ sent: [{ height: 4 }], base: BASE }), { store: at(3, { ...WALL, height: 4, name: "Theirs" }) }, "conflict"],
  ["two versions on, though it is as one that was sent", edit({ sent: [{ height: 4 }], base: BASE }), { store: at(4, { ...WALL, height: 4 }) }, "conflict"],
  ["at an earlier version: the page is older than the edit", edit({ version: 5 }), {}, "stale"],
  ["at a later version", edit(), { store: at(3) }, "conflict"],
  ["changed by someone else, as `why` has it, and the change is there", edit({ why: "changed" }), { store: at(3) }, "conflict"],
  ["changed since it was sent, as `why` has it, and the change is there", edit({ why: "changedSince", sent: [{ height: 5 }], base: BASE }), { store: at(4) }, "conflict"],
  ["a deletion of an item changed since", deletion(), { store: at(3) }, "conflict"],
  ["a deletion of an unanswered addition that was changed since", deletion({ version: null, sent: [WALL] }), { store: at(2) }, "conflict"],
  ["settings that another added too, whatever version they have", added({ item: "analysis", id: "floor-1", values: { area: null, targetHeight: 2 } }), { store: { "floor-1": { version: 1, values: { area: null, targetHeight: 0 } } }, settings: true }, "conflict"],
  ["changed, its floor gone", edit({ floorId: "floor-9" }), { store: at(3) }, "floorDeleted"],
  ["changed, its item not on the page", edit({ id: "wall-9" }), { store: { "wall-9": { version: 3, values: WALL } } }, "noPlace"],
  ["changed, of a route to a device that is gone", edit({ item: "route", id: "wall-1", values: { fromDeviceId: "cam-9" } }), { store: at(3) }, "noPlace"],
  ["its floor is not in the project", added({ floorId: "floor-9" }), { store: {} }, "floorDeleted"],
  ["its floor is not in the project, on a page read before it was kept", added({ floorId: "floor-9" }), { store: {}, openedAt: 10 }, "stale"],
  ["its item is not on the page", edit({ id: "wall-9" }), { store: { "wall-9": { version: 2, values: WALL } } }, "noPlace"],
  ["a route to a device that is not there", added({ item: "route", values: { fromDeviceId: "cam-1", toDeviceId: "cam-9" } }), { store: {}, devices: ["cam-1"] }, "noPlace"],
  ["a floor of a building that is not there", added({ item: "floor", id: "new-floor", floorId: "new-floor", values: { name: "Roof", buildingId: "building-9" } }), { store: {} }, "buildingDeleted"],
  ["a building with 100 on the page", added({ item: "building", id: "new-building", floorId: "new-floor", values: { name: "Annex" }, floor: { id: "new-floor", name: "Ground floor" } }), { store: {}, buildings: 100 }, "noRoom"],
  ["a building with 250 floors on the page", added({ item: "building", id: "new-building", floorId: "new-floor", values: { name: "Annex" }, floor: { id: "new-floor", name: "Ground floor" } }), { store: {}, floors: 250 }, "noRoom"],
  ["a floor with 250 on the page", added({ item: "floor", id: "new-floor", floorId: "new-floor", values: { name: "Roof", buildingId: "building-1" } }), { store: {}, floors: 250 }, "noRoom"],
  ["a floor with 249 on the page", added({ item: "floor", id: "new-floor", floorId: "new-floor", values: { name: "Roof", buildingId: "building-1" } }), { store: {}, floors: 249 }, "put add null"],
];

for (const [what, one, page, expected] of CASES) {
  test(`A kept edit: ${what}: ${expected}`, () => {
    assert.deepEqual(judged([Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined))], pageOf(page)), [expected]);
  });
}

test("Two kept edits of one item: the later is put back, the earlier stays; so also where the later was saved (E03-REQ-40)", () => {
  assert.deepEqual(judged([edit({ values: { height: 4 } }), edit({ values: { height: 5 } })]), ["later", "put change 2"]);
  // A later one that is not put back leaves the earlier its own answer.
  assert.deepEqual(judged([edit({ values: { height: 4 } }), edit({ why: "changed" })]), ["put change 2", "changed"]);
  // Both changed since: the later is the conflict, the earlier stays with today's line (version 6 story 2.5, E05-REQ-36).
  assert.deepEqual(judged([edit({ values: { height: 4 } }), edit({ values: { height: 5 } })], pageOf({ store: at(3) })), ["later", "conflict"]);
});

test("A conflict says what it was made on: the kept version, 1 for an addition, none for settings added too (version 6 story 2.5, E05-REQ-37)", () => {
  const of = (one, page) => decidePutBack(rowsOf(one), pageOf(page)).map(({ outcome, action, version }) => [outcome, action, version])[0];
  assert.deepEqual(of(edit(), { store: at(3) }), ["conflict", "change", 2]);
  assert.deepEqual(of(deletion(), { store: at(3) }), ["conflict", "delete", 2]);
  assert.deepEqual(of(added(), { store: { "new-wall": { version: 2, values: WALL } }, walls: ["new-wall"], busy: [] }), ["saved", undefined, undefined]);
  assert.deepEqual(of(added({ values: { ...WALL, height: 5 } }), { store: { "new-wall": { version: 2, values: WALL } }, walls: ["new-wall"] }), ["conflict", "change", 1]);
  assert.deepEqual(of(added({ item: "analysis", id: "floor-1", values: { area: null, targetHeight: 2 } }), { store: { "floor-1": { version: 1, values: { area: null, targetHeight: 0 } } }, settings: true }), ["conflict", "change", null]);
});

test("Nothing is a conflict where there is nothing to compare with: news that waits, an item in use, a browser that gives nothing up (version 6 story 2.5, INV-3)", () => {
  assert.deepEqual(judged([edit()], { ...pageOf({ store: at(3) }), isBehind: () => true }), ["changed"]);
  assert.deepEqual(judged([edit()], pageOf({ store: at(3), busy: ["wall-1"] })), ["mine"]);
  const told = [];
  const queue = { enter: () => told.push("enter"), enterConflict: () => told.push("conflict"), resume: () => told.push("resume") };
  const answer = putBackKept({ rows: rowsOf(edit(), deletion({ id: "wall-2" })), page: pageOf({ store: { ...at(3), "wall-2": { version: 3, values: WALL } }, walls: ["wall-1", "wall-2"] }), take: () => [], queue, change: () => told.push("change"), plan: {} });
  assert.deepEqual([answer.put, answer.compared, told, [...answer.left.values()]], [0, 0, [], ["left", "left"]]);
});

test("A conflict is the queue's before the page shows it, a deletion's item stays as the page has it, and it counts as put back (version 6 story 2.5, INV-2, INV-3)", () => {
  const told = [];
  const queue = { enter: () => told.push("enter"), enterConflict: (ref, one, version) => told.push(`conflict ${ref.id} ${version}`), resume: () => told.push("resume") };
  let project;
  const page = pageOf({ store: { ...at(3), "wall-2": { version: 3, values: WALL } }, walls: ["wall-1", "wall-2"] });
  const answer = putBackKept({ rows: rowsOf(edit(), deletion({ id: "wall-2" })), page, take: (refs) => refs, queue, change: (update) => { told.push("change"); project = update(page.project); }, plan: {} });
  assert.deepEqual(told, ["conflict wall-1 2", "conflict wall-2 2", "change", "resume"]);
  assert.deepEqual([answer.put, answer.compared, answer.left.size], [2, 2, 0]);
  assert.deepEqual(project.floors[0].barriers.map(({ id, height }) => [id, height]), [["wall-1", 5], ["wall-2", 3]]);
  // Nothing of it says that nothing could be put back.
  assert.deepEqual(saidAfter(answer, true), []);
});

test("Of a device or a building too, a later kept edit of it goes before an earlier kept addition (E03-REQ-40)", () => {
  const camera = { type: "camera", name: "Door", height: 3 };
  const addition = added({ item: "device", id: "cam-2", values: { ...camera, height: 4 }, sent: [camera] });
  const later = edit({ item: "device", id: "cam-2", version: 1, values: { height: 5 } });
  // It arrived, as sent.
  const page = pageOf({ store: { "cam-2": { version: 1, values: camera } }, devices: ["cam-2"] });
  assert.deepEqual(judged([addition, later], page), ["later", "put change 1"]);
  // Arrived as made: the addition is saved, and the later change goes on it.
  assert.deepEqual(judged([{ ...addition, values: camera }, later], page), ["saved", "put change 1"]);
});

test("Where the later edit of an item was saved, the earlier one says so", () => {
  assert.deepEqual(judged([edit({ values: { height: 4 } }), edit({ values: { height: 3 } })]), ["laterSaved", "saved"]);
});

test("What it belongs to is not called gone by a page that was read before the edit was kept", () => {
  assert.deepEqual(judged([added({ floorId: "floor-9" })], pageOf({ store: {}, openedAt: 10 })), ["stale"]);
});

test("A building, its floor, a device and what names them are put back together, whatever their order in the entry", () => {
  const building = added({ item: "building", id: "annex", floorId: "annex-ground", values: { name: "Annex" }, floor: { id: "annex-ground", name: "Ground floor" } });
  const floor = added({ item: "floor", id: "annex-roof", floorId: "annex-roof", values: { name: "Roof", buildingId: "annex" } });
  const camera = added({ item: "device", id: "cam-2", values: { type: "camera" } });
  const route = added({ item: "route", id: "run", values: { fromDeviceId: "cam-1", toDeviceId: "cam-2" } });
  const note = added({ item: "note", id: "post", values: { anchor: { kind: "device", deviceId: "cam-2" } } });
  assert.deepEqual(judged([note, route, camera, floor, building], pageOf({ store: {}, devices: ["cam-1"] })), Array(5).fill("put add null"));
  // Where the building has no room, its floor has no place; where the device is busy, what names it has none either.
  assert.deepEqual(judged([floor, building], pageOf({ store: {}, buildings: 100 })), ["noPlace", "noRoom"]);
  assert.deepEqual(judged([route, camera], pageOf({ store: {}, devices: ["cam-1"], busy: ["cam-2"] })), ["noPlace", "mine"]);
});

test("What cannot be taken out of the browser stays, with what belongs to it and the earlier edits of its item (INV-2)", () => {
  const camera = added({ item: "device", id: "cam-2", values: { type: "camera" } });
  const route = added({ item: "route", id: "run", values: { fromDeviceId: "cam-1", toDeviceId: "cam-2" } });
  const rows = rowsOf(route, camera, edit({ values: { height: 4 } }), edit({ values: { height: 5 } }));
  const page = pageOf({ store: { "wall-1": { version: 2, values: WALL } }, devices: ["cam-1"] });
  const unavailable = new Set([rowId(rows[1]), rowId(rows[3])]);
  assert.deepEqual(decidePutBack(rows, page, { unavailable }).map(({ outcome }) => outcome), ["noPlace", "left", "left", "left"]);
});

test("Nothing is told to the queue or the page where the browser gives nothing up (INV-2)", () => {
  const told = [];
  const rows = rowsOf(edit(), added());
  const answer = putBackKept({ rows, page: pageOf({ store: { "wall-1": { version: 2, values: WALL } } }), take: () => [], queue: { enter: () => told.push("enter"), resume: () => told.push("resume") }, change: () => told.push("change"), plan: {} });
  assert.deepEqual([answer.put, answer.saved, [...answer.left.values()], told], [0, [], ["left", "left"], []]);
});

test("An edit whose values the page cannot make an item of is not taken out of the browser (INV-2)", () => {
  const broken = added({ item: "note", id: "post", values: { title: "Post", anchor: { kind: "point", lat: 0, lng: 0 } } });
  const taken = [];
  const answer = putBackKept({ rows: rowsOf(broken), page: pageOf({ store: {} }), take: (refs) => (taken.push(...refs), refs), queue: { enter() {}, resume() {} }, change() {}, plan: {} });
  assert.deepEqual([answer.put, taken, [...answer.left.values()]], [0, [], ["unfit"]]);
});

test("The words of a row that stays: what may have been saved is named, and not saved is said only where that is known (INV-5)", () => {
  const said = (more, outcome) => leftLine(edit(more), outcome);
  assert.deepEqual(said({}, "changed"), ["not saved: this was changed since."]);
  assert.deepEqual(said({}, "deleted"), ["not saved: this was deleted since."]);
  assert.deepEqual(said({ values: { height: 4 }, sent: [{ height: 4 }], base: WALL }, "changed"), ["This may have been saved, and was changed since."]);
  // A 4 was sent, and a 5 typed after it, which never went out.
  assert.deepEqual(said({ sent: [{ height: 4 }], base: WALL }, "changed"), ["An earlier change of it may have been saved, and was changed since."]);
  assert.deepEqual(said({ sent: [null] }, "changed"), ["Its deletion may have been saved.", "not saved: this was changed since."]);
  assert.deepEqual(said({ action: "add", values: WALL, sent: [WALL], why: "used" }, "deleted"), ["This may have been saved, and was deleted since."]);
  assert.deepEqual(said({}, "mine"), ["not put back: this page has another edit of it."]);
  assert.deepEqual(said({ values: { height: 4 }, sent: [{ height: 4 }], base: WALL }, "later"), ["This may have been saved.", "not put back: a later edit of it was."]);
  assert.deepEqual(said({}, "laterSaved"), ["not put back: a later edit of it was saved."]);
  assert.deepEqual(said({}, "noRoom"), ["not put back: a project holds at most 100 buildings and 250 floors."]);
  assert.deepEqual(said({}, "left"), ["not put back: it could not be taken out of the browser."]);
  assert.equal(said({}, "copy"), null);
});

test("What was saved is named, a deletion as a deletion (E03-REQ-34, INV-5)", () => {
  assert.equal(savedLine({ name: "North", isDeletion: false }), "North was saved after all.");
  assert.equal(savedLine({ name: "Yard", isDeletion: true }), "The deletion of Yard was saved after all.");
});

test("An entry whose values the page cannot read back from the item it would make stays in the browser (INV-2)", () => {
  // A switch with more PoE ports than ports, as another build's rules might have let it through.
  const broken = added({ item: "device", id: "switch-1", values: { type: "switch", name: "Core", model: "", mounting: "", requirement: "", notes: "", lat: 0, lng: 0, copperPorts: 4, poePorts: 8 } });
  const taken = [];
  const answer = putBackKept({ rows: rowsOf(broken), page: pageOf({ store: {} }), take: (refs) => (taken.push(...refs), refs), queue: { enter() {}, resume() {} }, change() {}, plan: {} });
  assert.deepEqual([answer.put, taken, [...answer.left.values()]], [0, [], ["unfit"]]);
  assert.deepEqual(leftLine(broken, "unfit"), ["not put back: its values do not fit what is saved now."]);
  // An earlier edit of the same item says why it stays, and not that the browser kept it (version 6 story 2.5).
  const fine = { ...broken, values: { ...broken.values, poePorts: 4 } };
  const both = putBackKept({ rows: rowsOf(fine, broken), page: pageOf({ store: {} }), take: (refs) => refs, queue: { enter() {}, resume() {} }, change() {}, plan: {} });
  assert.deepEqual([...both.left.values()], ["laterUnfit", "unfit"]);
  assert.deepEqual(leftLine(fine, "laterUnfit"), ["not put back: a later edit of it does not fit what is saved now."]);
});

const randomFrom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test("At random: one edit of an item at most, none of a busy item, none but on the version it was made on or the person's own next, none of what was found changed", () => {
  const seen = {};
  for (let seed = 1; seed <= 20_000; seed += 1) {
    const random = randomFrom(seed);
    const pick = (of) => of[Math.floor(random() * of.length)];
    const value = () => ({ ...WALL, height: 3 + Math.floor(random() * 4), name: pick(["North", "South"]) });
    const ids = ["wall-1", "wall-2", "new-wall"];
    const store = Object.fromEntries(ids.filter(() => random() < 0.7).map((id) => [id, { version: 1 + Math.floor(random() * 4), values: value() }]));
    const busy = ids.filter(() => random() < 0.1);
    const edits = Array.from({ length: 1 + Math.floor(random() * 5) }, () => {
      const id = pick(ids);
      const action = pick(["add", "change", "change", "delete"]);
      const sent = Array.from({ length: pick([0, 0, 1, 2]) }, () => (action !== "add" && random() < 0.2 ? null : { height: value().height }));
      const version = action === "add" || (action === "delete" && random() < 0.2) ? null : 1 + Math.floor(random() * 4);
      return {
        item: "obstruction", id, floorId: "floor-1", kind: "Wall", name: id, place: "", action, version,
        ...(action === "add" ? { values: value() } : action === "change" ? { values: { height: value().height } } : {}),
        sent: action === "add" ? sent.map((each) => ({ ...value(), ...each })) : sent,
        ...(action !== "add" && version !== null && sent.some(Boolean) ? { base: value() } : {}),
        ...(random() < 0.15 ? { why: pick(["access", "refused", "changed", "used", "deletedSince"]) } : {}),
      };
    });
    const rows = rowsOf(...edits);
    const decided = decidePutBack(rows, pageOf({ store, busy, walls: ["wall-1", "wall-2", ...(store["new-wall"] ? ["new-wall"] : [])] }));
    const put = new Set();
    decided.forEach(({ row: { edit: one }, outcome, action, version }) => {
      seen[outcome] = (seen[outcome] ?? 0) + 1;
      if (outcome !== "put") return;
      const said = `seed ${seed}: ${JSON.stringify({ one, now: store[one.id], action, version })}`;
      assert.ok(!put.has(one.id), `two edits of one item. ${said}`);
      put.add(one.id);
      assert.ok(!busy.includes(one.id), said);
      assert.ok(!["changed", "used", "deletedSince"].includes(one.why), said);
      const now = store[one.id];
      // It goes on what the store holds: never an earlier or a later version than that.
      assert.equal(version, now?.version ?? null, said);
      if (now && now.version !== one.version) {
        const made = one.version === null ? one.sent.some((each) => each && Object.entries(each).every(([name, its]) => now.values[name] === its)) && now.version === 1
          : now.version === one.version + 1 && one.sent.some((each) => each && Object.entries({ ...one.base, ...each }).every(([name, its]) => JSON.stringify(now.values[name]) === JSON.stringify(its)));
        assert.ok(one.action === "add" ? now.version === 1 && one.sent.some((each) => each && Object.entries(each).every(([name, its]) => JSON.stringify(now.values[name]) === JSON.stringify(its))) : made, said);
      }
    });
  }
  for (const outcome of ["put", "saved", "changed", "deleted", "mine", "later", "stale", "absent"]) assert.ok(seen[outcome] > 100, `${outcome} ${seen[outcome]}`);
});

test("At random, with a floor that is not loaded (version 6 story 2.6, E06-REQ-27): nothing of it is judged by what the page lacks, and the other floor's edits are judged as before", () => {
  const seen = {};
  for (let seed = 1; seed <= 20_000; seed += 1) {
    const random = randomFrom(seed);
    const pick = (of) => of[Math.floor(random() * of.length)];
    const value = () => ({ ...WALL, height: 3 + Math.floor(random() * 4), name: pick(["North", "South"]) });
    // "wall-1" and "new-wall" are on the floor that is loaded, "far" and "farther" on the one that is not.
    const ids = ["wall-1", "new-wall", "far", "farther"];
    const floorOf = (id) => (id.startsWith("far") ? "floor-2" : "floor-1");
    const store = Object.fromEntries(ids.filter(() => random() < 0.7).map((id) => [id, { version: 1 + Math.floor(random() * 4), values: value() }]));
    const edits = Array.from({ length: 1 + Math.floor(random() * 5) }, () => {
      const id = pick(ids);
      const action = pick(["add", "change", "change", "delete"]);
      return {
        item: "obstruction", id, floorId: floorOf(id), kind: "Wall", name: id, place: "", action,
        version: action === "add" ? null : 1 + Math.floor(random() * 4),
        ...(action === "add" ? { values: value() } : action === "change" ? { values: { height: value().height } } : {}),
        sent: [],
        ...(random() < 0.15 ? { why: pick(["access", "refused", "changed", "used", "deletedSince"]) } : {}),
      };
    });
    // The page has nothing of the floor that is not loaded, and knows nothing of its items.
    const known = Object.fromEntries(Object.entries(store).filter(([id]) => floorOf(id) === "floor-1"));
    const page = pageOf({ store: known, walls: ["wall-1", ...(known["new-wall"] ? ["new-wall"] : [])], floors: 2 });
    page.project.floors[1] = { id: "floor-2", buildingId: "building-1", name: "F1", notLoaded: true };
    const decided = decidePutBack(rowsOf(...edits), page);
    const near = decidePutBack(rowsOf(...edits).filter((row) => row.edit.floorId === "floor-1"), page);
    for (const { row: { edit: one }, outcome } of decided) {
      if (one.floorId !== "floor-2") continue;
      assert.equal(outcome, "notLoaded", `seed ${seed}: ${JSON.stringify(one)}`);
      seen.notLoaded = (seen.notLoaded ?? 0) + 1;
    }
    assert.deepEqual(decided.filter((each) => each.row.edit.floorId === "floor-1").map((each) => each.outcome), near.map((each) => each.outcome), `seed ${seed}`);
    for (const { outcome } of near) seen[outcome] = (seen[outcome] ?? 0) + 1;
  }
  for (const outcome of ["notLoaded", "put", "saved", "changed", "deleted"]) assert.ok(seen[outcome] > 100, `${outcome} ${seen[outcome]}`);
});

test("The page that is judged by has when its project was read, and that an addition it sent may still arrive (E03-REQ-34, INV-5)", () => {
  const queueOf = (isUnsent, isHeld = false) => ({ known: () => null, isUnsent: () => isUnsent, isHeld: () => isHeld, hasGone: () => false });
  const judgedBy = (queue, openedAt) => decidePutBack(rowsOf(deletion()), putBackPage({ project: projectOf(), queue, busy: () => false, openedAt }))[0].outcome;
  assert.equal(judgedBy(queueOf(true), 11), "saved");
  assert.equal(judgedBy(queueOf(true), 10), "stale", "the page was read no later than the edit was kept");
  assert.equal(judgedBy(queueOf(false), 11), "stale", "an addition of the page's may still arrive");
  // Its deletion by another still waits, the item in use: no addition of it can be on its way (version 6 story 2.4, E04-REQ-38).
  assert.equal(judgedBy(queueOf(false, true), 11), "saved");
  assert.equal(decidePutBack(rowsOf(edit()), putBackPage({ project: projectOf(), queue: queueOf(false, true), busy: () => false, openedAt: 11 }))[0].outcome, "deleted");
});

test("An edit is not put back on a version that the page does not show yet (version 6 story 2.4, E04-REQ-38, INV-2)", () => {
  const behind = { ...pageOf(), isBehind: () => true };
  assert.deepEqual(judged([edit()], behind), ["stale"]);
  assert.deepEqual(judged([deletion()], behind), ["stale"]);
  // What the news itself settles is judged by it.
  assert.deepEqual(judged([edit()], { ...pageOf({ store: at(3) }), isBehind: () => true }), ["changed"]);
  assert.deepEqual(judged([edit()], { ...pageOf({ store: at(3, { ...WALL, height: 5 }) }), isBehind: () => true }), ["saved"]);
});

test("Where the browser gives up the wall and not the new floor that it is on, the wall stays too (INV-2)", () => {
  const floor = added({ item: "floor", id: "new-floor", floorId: "new-floor", values: { name: "Roof", buildingId: "building-1" } });
  const wall = added({ floorId: "new-floor" });
  const asked = [];
  const answer = putBackKept({
    rows: rowsOf(floor, wall), page: pageOf({ store: {} }), take: (refs) => { asked.push(...refs.map((ref) => ref.item)); return refs.filter((ref) => ref.item !== "floor"); },
    queue: { enter() {}, resume() {} }, change() {}, plan: {},
  });
  assert.deepEqual(asked, ["floor"]);
  assert.deepEqual([answer.put, [...answer.left.values()]], [0, ["left", "noPlace"]]);
});

test("Of an edit with a half-typed text and a deletion that was not saved, what stays is of the form of a kept edit (E03-REQ-37)", () => {
  const typed = [{ field: "Height", text: "1." }];
  const full = edit({ sent: [{ height: 5 }, null], base: BASE, typed, deletionNotSaved: true, why: "access" });
  const refs = [];
  putBackKept({ rows: rowsOf(full), page: pageOf(), take: (asked) => (refs.push(...asked), []), queue: { enter() {}, resume() {} }, change() {}, plan: {} });
  const { item, id, floorId, kind, name, place, version } = full;
  assert.deepEqual(refs.map((ref) => ref.leaves), [{ item, id, floorId, kind, name, place, action: "delete", version, sent: [null], deletionNotSaved: true, why: "access", typed }]);
  assert.notEqual(parseKept(JSON.stringify({ v: 1, projectId: "project-1", keptAt: 1, edits: [refs[0].leaves] })), null);
});

test("Every kind of item is made of its values and read back as the same ones, its texts as texts", () => {
  const points = [{ lat: 1, lng: 2 }, { lat: 1, lng: 3 }, { lat: 2, lng: 3 }];
  const device = ITEM_KINDS.device.values({ type: "camera", name: "Gate", lat: 1, lng: 2, bearing: 10, height: 3, fov: 90, range: 20, lens: 4, sensorWidth: 5, aspectRatio: 1.78, tilt: -15, targetHeight: 1.7, imageWidth: 1920, catalogId: "cam", model: "M1", mounting: "Pole", requirement: "Faces", notes: "North side", status: "installed" });
  const each = {
    placement: { lat: 1, lng: 2, width: 40, height: 30, rotation: 5, opacity: 0.5, visible: true, locked: true, name: "Survey", filename: "sheet.pdf", sourcePdf: { filename: "set.pdf", pageNumber: 2, pageCount: 3, pageLabel: "A-2", widthPoints: 612, heightPoints: 792, rasterWidth: 1224, rasterHeight: 1584 } },
    device,
    obstruction: { type: "wall", name: "North", points: points.slice(0, 2), height: 3, blocksViews: false },
    route: { name: "Run", fromDeviceId: "cam-1", toDeviceId: "cam-2", via: points.slice(0, 1), cableType: "cat6", slackPercent: 10 },
    zone: { name: "Yard", type: "perimeter", targetLevel: null, targetPercent: 80, points },
    note: { title: "Post", notes: "Loose", measurements: [{ label: "Width", value: 2, unit: "m" }], anchor: { kind: "device", deviceId: "cam-1" } },
    analysis: { area: { points }, targetHeight: 1.5 },
    capacity: { retentionDays: 45 },
  };
  assert.deepEqual(Object.keys(each).sort(), Object.keys(ITEM_KINDS).filter((kind) => !ITEM_KINDS[kind].isName).sort());
  for (const [item, values] of Object.entries(each)) assert.deepEqual(ITEM_KINDS[item].values(objectOf(item, "item-1", values, undefined)), values, item);
  const numbered = objectOf("device", "item-1", device, { label: "CAM-07", provisional: true });
  assert.deepEqual([numbered.label, numbered.provisional, numbered.name, numbered.notes], ["CAM-07", true, "Gate", "North side"]);
});

test("Nothing here can be put back is said only where rows were judged and left (E03-REQ-37)", () => {
  const outcome = (left, more = {}) => ({ saved: [], put: 0, left: new Map(left), ...more });
  assert.deepEqual(saidAfter(outcome([["a", "copy"]]), false), [NOTHING_PUT]);
  assert.deepEqual(saidAfter(outcome([]), false), [], "another tab took what was asked for, and has kept something since");
  assert.deepEqual(saidAfter(outcome([]), true), [NOTHING_LEFT]);
  assert.deepEqual(saidAfter(outcome([["a", "changed"]]), false), []);
  assert.deepEqual(saidAfter(outcome([["a", "copy"]], { saved: [{ name: "East", isDeletion: false }] }), false), ["East was saved after all."]);
});

test("Nothing is put back on a floor that was deleted, and nothing there is called saved: each says that the floor was deleted (version 6 story 2.6, E06-REQ-66)", () => {
  // The page still has the floor, marked: what it would else be judged as is beside each.
  const gone = { ...pageOf({ store: { ...at(3, { ...WALL, height: 5 }) } }), isDeleted: ({ item, id }) => item === "floor" && id === "floor-1" };
  for (const one of [added(), edit(), deletion({ id: "wall-9" }), edit({ values: { height: 5 } })]) assert.deepEqual(judged([one], gone), ["floorDeleted"]);
  assert.deepEqual(judged([added(), edit(), deletion({ id: "wall-9" })], { ...gone, isDeleted: () => false }), ["put add null", "saved", "saved"]);
  // Deleted and gone from the page, as after a reload: the same, unless a kept addition makes the floor.
  assert.deepEqual(judged([edit({ floorId: "floor-9" })], pageOf({ store: {} })), ["floorDeleted"]);
  assert.deepEqual(judged([deletion({ floorId: "floor-9" })], pageOf({ store: {} })), ["floorDeleted"]);
  const floor = added({ item: "floor", id: "floor-9", floorId: "floor-9", values: { name: "Roof", buildingId: "building-1" } });
  assert.deepEqual(judged([floor, added({ floorId: "floor-9" })], pageOf({ store: {} })), ["put add null", "put add null"]);
  assert.equal(leftLine(added(), "floorDeleted")[0], "not put back: its floor was deleted.");
  assert.equal(leftLine(added(), "buildingDeleted")[0], "not put back: its building was deleted.");
  // Nor is a kept addition of the deleted floor itself, which the page would take up no more: it would be lost.
  const itself = { ...pageOf({ store: {} }), isDeleted: ({ id }) => id === "floor-9" };
  assert.deepEqual(judged([floor, added({ floorId: "floor-9" })], itself), ["floorDeleted", "floorDeleted"]);
  const building = added({ item: "building", id: "new-building", floorId: "floor-9", values: { name: "Annex" }, floor: { id: "floor-9", name: "Loft" } });
  assert.deepEqual(judged([building], itself), ["floorDeleted"]);
  // A deleted building takes no kept new floor.
  const inGone = { ...pageOf({ store: {} }), isDeleted: ({ item }) => item === "building" };
  assert.deepEqual(judged([floor], inGone), ["buildingDeleted"]);
});

test("A kept new building is put back with its first floor under the name that the floor had (version 6 story 2.6, E06-REQ-62)", () => {
  const building = added({ item: "building", id: "new-building", floorId: "new-floor", values: { name: "Annex" }, floor: { id: "new-floor", name: "Loft" } });
  let project = projectOf();
  putBackKept({ rows: rowsOf(building), page: pageOf({ store: {} }), take: (refs) => refs, queue: { enter() {}, resume() {} }, change: (update) => { project = update(project); }, plan: {} });
  assert.deepEqual(project.floors.filter((floor) => floor.id === "new-floor").map((floor) => floor.name), ["Loft"]);
});
