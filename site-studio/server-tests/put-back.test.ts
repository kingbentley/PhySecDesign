import { describe, expect, it } from "vitest";
import { writeKept } from "../src/account/keptEdits.js";
import { putBackKept } from "../src/account/putBack.js";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { withAdded, withName } from "../src/projects/sharedProject.js";
import { ITEM_KINDS, withPlaced } from "../src/sync/itemKinds.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import {
  ACCOUNT, PLAN, browserStorage, count, keptRows, memoryStore, objectOf, openPage, refused, settled, tick, withItem,
  type Page, type Store, type Values,
} from "./put-back-helpers";

// Kept edits put back and saved (version 6 story 2.3, story 7; E03-REQ-31 to 35, 37, 40; INV-2, INV-3, INV-5): the page's
// queue as it is, against a store that answers as the server does. The decision for each edit is in
// tests/put-back.test.mjs, every order of events in put-back-random.test.ts, and the page in
// browser-tests/put-back.spec.mjs.

const uuid = () => crypto.randomUUID();
const POINTS = [{ lat: 41, lng: -87 }, { lat: 41.1, lng: -87 }, { lat: 41.1, lng: -87.1 }];
const camera = (name: string) => ITEM_KINDS.device.values({ type: "camera", name, lat: 41.5, lng: -87.5, bearing: 0, height: 3, fov: 90, range: 20, lens: 4, sensorWidth: 5, aspectRatio: 1.78, tilt: -15, targetHeight: 1.7, imageWidth: 1920 } as never) as Values;
const wallValues = (name: string, height = 3) => ({ type: "wall", name, points: POINTS.slice(0, 2), height, blocksViews: true });

/** A project with Building A, its ground floor, two walls, a zone and a camera. */
function seeded() {
  const store = memoryStore(uuid);
  const [project, building, floor, north, south, zone, gate] = [uuid(), uuid(), uuid(), uuid(), uuid(), uuid(), uuid()];
  store.apply({ action: "add", item: "building", id: building, name: "Building A", floor: { id: floor, name: "Ground floor" } });
  for (const [id, name] of [[north, "North"], [south, "South"]] as const) store.apply({ action: "add", item: "obstruction", id, floorId: floor, values: wallValues(name) });
  store.apply({ action: "add", item: "zone", id: zone, floorId: floor, values: { name: "Yard", type: "perimeter", targetLevel: null, targetPercent: 80, points: POINTS } });
  store.apply({ action: "add", item: "device", id: gate, floorId: floor, values: camera("Gate") });
  return { store, project, building, floor, north, south, zone, gate };
}
type Seeded = ReturnType<typeof seeded>;
const open = (of: Seeded) => openPage(of.store, of.project, uuid);

/** An edit of an item as a control of the page makes it. */
function set(page: Page, item: string, id: string, floorId: string, more: Values) {
  const kind = ITEM_KINDS[item as "zone"] as unknown as { list?: string; read?: (owner: unknown) => unknown[]; values: (object: unknown) => Values };
  page.change((before) => {
    const owner = item === "capacity" ? before : before.floors.find((floor) => floor.id === floorId)!;
    const object = ((kind.read?.(owner) ?? (owner as unknown as Record<string, unknown[]>)[kind.list!]) as { id: string }[] | undefined)?.find((one) => one.id === id);
    const values = { ...(object ? kind.values(object) : {}), ...more };
    return withItem(before as never, { item, id, floorId } as never, objectOf(item, id, values, object) as never);
  });
}
const remove = (page: Page, item: string, id: string, floorId: string) => page.change((before) => withItem(before as never, { item, id, floorId } as never, null));
const valuesOf = (store: Store, item: string, id: string) => store.holds(item, id)?.values;
const changesOf = (page: Page) => page.sent.map(({ body }) => body.changes[0]);

describe("Put back", () => {
  it("sends nothing until it is chosen, then each edit of every kind once, on the version it was made on, and it is saved (E03-REQ-31, 32)", async () => {
    const of = seeded();
    const { store, floor, north, zone, project } = of;
    const storage = browserStorage();
    const first = open(of);
    first.queue.close();
    const wall = uuid();
    set(first, "obstruction", north, floor, { height: 4 });
    set(first, "obstruction", wall, floor, wallValues("Fence"));
    remove(first, "zone", zone, floor);
    set(first, "analysis", floor, floor, { area: { points: POINTS }, targetHeight: 1.5 });
    set(first, "capacity", project, floor, { retentionDays: 45 });
    set(first, "placement", floor, floor, { lat: 41, lng: -87, width: 80, height: 50, rotation: 0, opacity: 0.5, visible: true, locked: false, name: "Survey", filename: "sheet.png", sourcePdf: null });
    expect(first.keep(storage)).toBe(true);

    const page = open(of);
    await settled();
    page.pass();
    await settled();
    expect(page.sent, "nothing before the press").toEqual([]);
    const answer = page.putBack(storage);
    expect([answer.put, answer.saved, answer.left.size, count(storage)]).toEqual([6, [], 0, 0]);
    await page.saveAll();
    expect(page.rows()).toEqual([]);
    expect(changesOf(page).map(({ action, item, version }) => [action, item, version]).sort()).toEqual([
      ["add", "analysis", undefined], ["add", "capacity", undefined], ["add", "obstruction", undefined], ["add", "placement", undefined],
      ["change", "obstruction", 1], ["delete", "zone", 1],
    ]);
    expect(valuesOf(store, "obstruction", north)).toMatchObject({ height: 4 });
    expect(valuesOf(store, "obstruction", wall)).toMatchObject({ name: "Fence" });
    expect(store.holds("zone", zone)).toBeNull();
    expect(valuesOf(store, "analysis", floor)).toEqual({ area: { points: POINTS }, targetHeight: 1.5 });
    expect(valuesOf(store, "capacity", project)).toEqual({ retentionDays: 45 });
    expect(valuesOf(store, "placement", floor)).toMatchObject({ name: "Survey", filename: "sheet.png" });
  });

  it("sends a new device first, then the route and the note on it, and the server numbers it (E03-REQ-31)", async () => {
    const of = seeded();
    const { store, floor, gate } = of;
    const storage = browserStorage();
    const first = open(of);
    first.queue.close();
    const [added, route, note] = [uuid(), uuid(), uuid()];
    first.change((before) => withPlaced(before as never, floor, { ...(objectOf("device", added, camera("Door"), undefined) as object), provisional: true } as never, "C", []));
    set(first, "route", route, floor, { name: "Run", fromDeviceId: gate, toDeviceId: added, via: [], cableType: "cat6", slackPercent: 10 });
    set(first, "note", note, floor, { title: "Post", notes: "", measurements: [], anchor: { kind: "device", deviceId: added } });
    first.keep(storage);
    // Someone else places a camera meanwhile, which takes the number the first page had guessed.
    store.apply({ action: "add", item: "device", id: uuid(), floorId: floor, values: camera("Theirs") });

    const page = open(of);
    expect(page.putBack(storage).put).toBe(3);
    await settled();
    const placed = () => page.project().floors[0]!.devices.find((device) => device.id === added)!;
    expect([placed().label, placed().provisional]).toEqual(["C-03", true]);
    expect(changesOf(page).map(({ item }) => item)).toEqual(["device"]);
    await page.save(0);
    await page.saveAll();
    expect(changesOf(page).map(({ item }) => item)).toEqual(["device", "route", "note"]);
    expect(page.rows()).toEqual([]);
    expect(store.items.get(`device ${added}`)!.values.label).toBe(placed().label);
    expect(placed().provisional).toBeUndefined();
  });

  it("sends a new building with its first floor as one change, then the floor in it, and the name on its version; none is opened (E03-REQ-31)", async () => {
    const of = seeded();
    const { store, floor, building } = of;
    const storage = browserStorage();
    const first = open(of);
    first.queue.close();
    const [annex, annexGround, roof] = [uuid(), uuid(), uuid()];
    first.change((before) => withName(before as never, "floor", floor, "Mezzanine"));
    first.change((before) => withAdded(before as never, { item: "building", id: annex, floorId: annexGround, name: "Annex" } as never, PLAN));
    first.change((before) => withAdded(before as never, { item: "floor", id: roof, buildingId: annex, name: "Roof" } as never, PLAN));
    first.keep(storage);

    const page = open(of);
    expect(page.putBack(storage).put).toBe(3);
    await page.saveAll();
    expect(changesOf(page).map(({ action, item, id, version }) => [action, item, id, version])).toEqual([
      ["add", "building", annex, undefined], ["rename", "floor", floor, 1], ["add", "floor", roof, undefined],
    ]);
    expect(store.floors.map(({ name }) => name.value)).toEqual(["Mezzanine", "Ground floor", "Roof"]);
    expect(store.buildings.map(({ id }) => id)).toEqual([building, annex]);
    expect(page.rows()).toEqual([]);
  });

  it("puts back a name that someone else renamed as a conflict, and a new name that another floor has taken, which the store refuses (E03-REQ-33)", async () => {
    const of = seeded();
    const { store, floor, building } = of;
    const other = uuid();
    store.apply({ action: "add", item: "floor", id: other, buildingId: building, name: "Level 1" });
    const storage = browserStorage();
    const first = open(of);
    first.queue.close();
    first.change((before) => withName(before as never, "floor", floor, "Mezzanine"));
    first.change((before) => withName(before as never, "floor", other, "Basement"));
    first.keep(storage);
    store.apply({ action: "rename", item: "floor", id: floor, version: 1, name: "Lobby" });
    store.apply({ action: "add", item: "floor", id: uuid(), buildingId: building, name: "Basement" });

    const page = open(of);
    const answer = page.putBack(storage);
    expect([answer.put, answer.compared, [...answer.left.values()]]).toEqual([2, 1, []]);
    await page.saveAll();
    expect(changesOf(page).map(({ id }) => id)).toEqual([other]);
    expect(page.rows()).toEqual([
      expect.objectContaining({ item: "floor", id: floor, state: "conflict", reason: REASONS.changedSinceEdit }),
      expect.objectContaining({ item: "floor", id: other, state: "unsaved", reason: "not saved: another floor in this building already uses this name." }),
    ]);
    expect(count(storage)).toBe(0);
    expect(store.floors.find(({ id }) => id === floor)!.name.value).toBe("Lobby");
  });

  it("saves another item's edit beside the page's own, and leaves the kept one of the same item, also once the page's own is saved (E03-REQ-40)", async () => {
    const of = seeded();
    const { store, floor, north, south } = of;
    const storage = browserStorage();
    const first = open(of);
    first.queue.close();
    set(first, "obstruction", north, floor, { height: 4 });
    set(first, "obstruction", south, floor, { height: 6 });
    first.keep(storage);

    const page = open(of);
    set(page, "obstruction", north, floor, { height: 9 });
    const answer = page.putBack(storage);
    expect([answer.put, [...answer.left.values()]]).toEqual([1, ["mine"]]);
    await page.saveAll();
    expect([valuesOf(store, "obstruction", north), valuesOf(store, "obstruction", south)]).toEqual([expect.objectContaining({ height: 9 }), expect.objectContaining({ height: 6 })]);
    expect(keptRows(storage, of.project).map(({ id }) => id)).toEqual([north]);
  });

  it("saves the later of two entries' heights of one wall, and leaves the earlier (E03-REQ-40)", async () => {
    const of = seeded();
    const { store, floor, north } = of;
    const storage = browserStorage();
    const tabs = [open(of), open(of)];
    for (const [at, tab] of tabs.entries()) {
      tab.queue.close();
      set(tab, "obstruction", north, floor, { height: 4 + at });
      tab.keep(storage);
    }
    const page = open(of);
    const answer = page.putBack(storage);
    expect([answer.put, [...answer.left.values()]]).toEqual([1, ["later"]]);
    await page.saveAll();
    expect(valuesOf(store, "obstruction", north)).toMatchObject({ height: 5 });
    expect(keptRows(storage, of.project).map(({ edit }) => edit.values)).toEqual([{ height: 4 }]);
  });

  /** A 4 sent without an answer and made, then a 5 typed, and the page taken over. */
  async function unanswered(isNew = false) {
    const of = seeded();
    const id = isNew ? uuid() : of.north;
    const storage = browserStorage();
    const first = open(of);
    set(first, "obstruction", id, of.floor, isNew ? wallValues("Fence", 4) : { height: 4 });
    await settled();
    of.store.serve(first.sent[0]!.body.operationId, first.sent[0]!.body.changes[0]);
    await first.answer(0, NO_ANSWER);
    set(first, "obstruction", id, of.floor, { height: 5 });
    first.keep(storage);
    return { of, id, storage };
  }

  it("saves a 5 on the version that the person's own unanswered 4 made; a new wall is made once, with the 5 (E03-REQ-31, INV-3)", async () => {
    for (const isNew of [false, true]) {
      const { of, id, storage } = await unanswered(isNew);
      const page = open(of);
      expect(page.putBack(storage).put, `new ${isNew}`).toBe(1);
      await page.saveAll();
      expect(changesOf(page).map(({ action, version, values }) => [action, version, values])).toEqual([["change", isNew ? 1 : 2, { height: 5 }]]);
      expect(of.store.holds("obstruction", id)).toMatchObject({ version: isNew ? 2 : 3, values: { height: 5 } });
      expect([...of.store.items.values()].filter((one) => one.item === "obstruction")).toHaveLength(isNew ? 3 : 2);
      expect(page.rows()).toEqual([]);
    }
  });

  it("puts it back as a conflict where another member has changed the item since, and sends nothing (INV-3, INV-5)", async () => {
    const { of, id, storage } = await unanswered();
    of.store.apply({ action: "change", item: "obstruction", id, version: 2, values: { name: "Theirs" } });
    const page = open(of);
    const answer = page.putBack(storage);
    expect([answer.put, answer.compared, count(storage)]).toEqual([1, 1, 0]);
    await page.saveAll();
    expect(page.sent).toEqual([]);
    expect(page.rows()).toEqual([expect.objectContaining({ state: "conflict", reason: REASONS.changedSince })]);
    expect(of.store.holds("obstruction", id)).toMatchObject({ version: 3, values: { height: 4, name: "Theirs" } });
  });

  it("does not delete what a refusal for access had brought back, which stays to be read", async () => {
    const of = seeded();
    const storage = browserStorage();
    const first = open(of);
    remove(first, "zone", of.zone, of.floor);
    await settled();
    await first.answer(0, refused("access_changed"));
    first.keep(storage);
    const page = open(of);
    const answer = page.putBack(storage);
    expect([answer.put, [...answer.left.values()], count(storage)]).toEqual([0, ["copy"], 1]);
    await page.saveAll();
    expect(page.sent).toEqual([]);
    expect(of.store.holds("zone", of.zone)).not.toBeNull();
  });

  it("is refused by the store where the item was changed after the page was opened: their value stays (E03-REQ-33, INV-3)", async () => {
    const of = seeded();
    const storage = browserStorage();
    const first = open(of);
    first.queue.close();
    set(first, "obstruction", of.north, of.floor, { height: 4 });
    first.keep(storage);
    const page = open(of);
    of.store.apply({ action: "change", item: "obstruction", id: of.north, version: 1, values: { height: 7 } });
    expect(page.putBack(storage).put).toBe(1);
    await page.saveAll();
    expect(changesOf(page)[0]!.version).toBe(1);
    expect(page.rows()).toEqual([expect.objectContaining({ id: of.north, reason: REASONS.changed })]);
    expect(valuesOf(of.store, "obstruction", of.north)).toMatchObject({ height: 7 });
  });

  it("leaves an addition whose floor, device or building is no longer there, and sends nothing (E03-REQ-33)", async () => {
    const of = seeded();
    const { store, floor, building, gate } = of;
    const roof = uuid();
    store.apply({ action: "add", item: "floor", id: roof, buildingId: building, name: "Roof" });
    const storage = browserStorage();
    const first = open(of);
    first.queue.close();
    set(first, "obstruction", uuid(), roof, wallValues("Fence"));
    set(first, "note", uuid(), floor, { title: "Post", notes: "", measurements: [], anchor: { kind: "device", deviceId: gate } });
    first.change((before) => withAdded(before as never, { item: "floor", id: uuid(), buildingId: building, name: "Attic" } as never, PLAN));
    first.keep(storage);
    store.floors.splice(store.floors.findIndex(({ id }) => id === roof), 1);
    store.items.delete(`device ${gate}`);
    // A project has a building always, but another may stand in this one's place.
    const works = { id: uuid(), version: 1, name: { value: "Works", source: "member" as const, ref: "account-1" } };
    store.buildings.splice(0, 1, works);
    for (const each of store.floors) each.buildingId = works.id;

    const page = open(of);
    const answer = page.putBack(storage);
    await page.saveAll();
    // The wall's floor is gone, and the new floor's building, which each says (version 6 story 2.6, E06-REQ-66).
    expect([answer.put, [...answer.left.values()], count(storage), page.sent.length]).toEqual([0, ["floorDeleted", "noPlace", "buildingDeleted"], 3, 0]);
  });

  it("takes out what the project already holds, and says so: on its way and made; changed since; made and deleted (E03-REQ-34, INV-5)", async () => {
    for (const [what, isNew, since, expected] of [
      ["made", false, () => {}, ["saved", undefined]],
      ["changed since", false, (of: Seeded) => void of.store.apply({ action: "change", item: "obstruction", id: of.north, version: 2, values: { height: 7 } }), ["changed", 2]],
      ["a new wall made and deleted", true, (of: Seeded, id: string) => void of.store.apply({ action: "delete", item: "obstruction", id, version: 1 }), ["used", 3]],
    ] as const) {
      const of = seeded();
      const id = isNew ? uuid() : of.north;
      const storage = browserStorage();
      const first = open(of);
      set(first, "obstruction", id, of.floor, isNew ? wallValues("Fence", 4) : { height: 4 });
      await settled();
      of.store.serve(first.sent[0]!.body.operationId, first.sent[0]!.body.changes[0]);
      first.keep(storage);
      since(of, id);
      const page = open(of);
      const answer = page.putBack(storage);
      if (expected[0] === "saved") expect([answer.saved, answer.put, count(storage)], what).toEqual([[{ name: "North", isDeletion: false }], 0, 0]);
      else if (expected[0] === "changed") expect([answer.compared, answer.saved, count(storage), page.rows().map(({ state }) => state)], what).toEqual([1, [], 0, ["conflict"]]);
      else {
        // The addition goes again under the same identifier, and the store's refusal and reading say what became of it.
        expect(answer.put, what).toBe(1);
        await settled();
        await page.save(0);
        page.readings.shift()!(page.found());
        await settled();
        expect(page.rows().map(({ reason }) => reason), what).toEqual([REASONS.used]);
        expect([...of.store.items.values()].filter((one) => one.item === "obstruction"), "no second wall").toHaveLength(2);
      }
    }
  });

  it("has a store that answers an addition of settings that are there as changed, as the server does", () => {
    const of = seeded();
    for (const [item, id, floorId, values] of [
      ["analysis", of.floor, of.floor, { area: null, targetHeight: 1 }], ["capacity", of.project, null, { retentionDays: 30 }],
      ["placement", of.floor, of.floor, { lat: 41, lng: -87, width: 80, height: 50, rotation: 0, opacity: 0.5, visible: true, locked: false, name: "Survey", filename: "sheet.png", sourcePdf: null }],
    ] as const) {
      const add = { action: "add" as const, item, id, floorId, values };
      expect(of.store.apply(add).status).toBe(200);
      expect((of.store.apply(add) as { body: { error: { code: string } } }).body.error.code, item).toBe("item_changed");
    }
  });

  it("saves each once from two tabs, one after the other and both having taken them (E03-REQ-35)", async () => {
    const of = seeded();
    const { store, floor, north } = of;
    const storage = browserStorage();
    const first = open(of);
    first.queue.close();
    set(first, "obstruction", north, floor, { height: 4 });
    const wall = uuid();
    set(first, "obstruction", wall, floor, wallValues("Fence"));
    first.keep(storage);
    const [one, two] = [open(of), open(of)];
    const rows = keptRows(storage, of.project);
    expect(one.putBack(storage).put).toBe(2);
    expect(two.putBack(storage)).toEqual({ saved: [], put: 0, compared: 0, left: new Map() });
    // Without the browser's lock both may take them: each is judged on what its own page knows, and the store saves it once.
    const change = (update: never) => two.change(update);
    putBackKept({ rows: rows as never, page: { project: two.project() as never, known: (at: object) => two.queue.known(at), busy: () => false }, take: (refs: never) => refs, queue: two.queue, change: change as never, plan: PLAN });
    await one.saveAll();
    await two.saveAll();
    expect(store.holds("obstruction", north)).toMatchObject({ version: 2, values: { height: 4 } });
    expect([...store.items.values()].filter((each) => each.item === "obstruction")).toHaveLength(3);
  });

  it("puts back the values of an edit that has a half-typed text too, which stays to be copied (E03-REQ-37)", async () => {
    const of = seeded();
    const storage = browserStorage();
    const edit = { item: "obstruction", id: of.north, floorId: of.floor, kind: "Wall", name: "North", place: "Building A", action: "change", version: 1, values: { height: 4 }, sent: [], typed: [{ field: "Name", text: "" }] };
    const typed = { item: "obstruction", id: of.south, floorId: of.floor, kind: "Wall", name: "South", place: "Building A", action: "typed", version: 1, sent: [], typed: [{ field: "Height above floor", text: "1." }] };
    writeKept({ storage, accountId: ACCOUNT, entry: { v: 1, projectId: of.project, keptAt: tick(), edits: [edit, typed] } as never });
    const page = open(of);
    const answer = page.putBack(storage);
    expect([answer.put, [...answer.left.values()]]).toEqual([1, ["copy"]]);
    await page.saveAll();
    expect(valuesOf(of.store, "obstruction", of.north)).toMatchObject({ height: 4, name: "North" });
    expect(keptRows(storage, of.project).map(({ id, edit: kept }) => [id, kept.action, kept.typed])).toEqual([
      [of.north, "typed", [{ field: "Name", text: "" }]], [of.south, "typed", [{ field: "Height above floor", text: "1." }]],
    ]);
  });

  it("keeps the line that a deletion was not saved, where the same edit's values are put back or were saved", async () => {
    for (const isSaved of [false, true]) {
      const of = seeded();
      const storage = browserStorage();
      const edit = { item: "obstruction", id: of.north, floorId: of.floor, kind: "Wall", name: "North", place: "Building A", action: "change", version: 1, values: { height: isSaved ? 3 : 4 }, sent: [], why: "access", deletionNotSaved: true };
      writeKept({ storage, accountId: ACCOUNT, entry: { v: 1, projectId: of.project, keptAt: tick(), edits: [edit] } as never });
      const page = open(of);
      const answer = page.putBack(storage);
      expect([answer.put, answer.saved.length]).toEqual(isSaved ? [0, 1] : [1, 0]);
      await page.saveAll();
      expect(keptRows(storage, of.project).map(({ edit: kept }) => [kept.action, kept.deletionNotSaved, kept.values])).toEqual([["delete", true, undefined]]);
      expect(of.store.holds("obstruction", of.north)).toMatchObject({ values: { height: isSaved ? 3 : 4 } });
    }
  });

  it("keeps a value put back to what the store holds again, where the page goes before that is sent (INV-2)", async () => {
    const of = seeded();
    const storage = browserStorage();
    const first = open(of);
    set(first, "obstruction", of.north, of.floor, { height: 5 });
    await settled();
    await first.answer(0, NO_ANSWER);
    set(first, "obstruction", of.north, of.floor, { height: 3, name: "Mine" });
    first.keep(storage);
    const kept = keptRows(storage, of.project).map(({ edit }) => edit);
    expect(kept.map(({ values }) => values)).toEqual([{ height: 3, name: "Mine" }]);
    const second = open(of);
    // Another wall's edit is on its way, so that the one put back waits.
    set(second, "obstruction", of.south, of.floor, { height: 9 });
    await settled();
    expect(second.putBack(storage).put).toBe(1);
    expect(second.edits().filter(({ id }) => id === of.north)).toEqual(kept);
    second.keep(storage);
    // The 5 arrives after all, and the 3 is still to be saved over it by nobody.
    expect(of.store.serve(first.sent[0]!.body.operationId, first.sent[0]!.body.changes[0]).status).toBe(200);
    const third = open(of);
    const answer = third.putBack(storage, (at) => at.id === of.south);
    expect([answer.put, answer.saved.length]).toEqual([1, 0]);
    await third.saveAll();
    expect(of.store.holds("obstruction", of.north)).toMatchObject({ values: { height: 3, name: "Mine" } });
  });

  it("keeps a deletion again as a deletion where its earlier change had no answer and the role goes before it is sent", async () => {
    const of = seeded();
    const storage = browserStorage();
    const first = open(of);
    set(first, "obstruction", of.north, of.floor, { name: "Mine" });
    await settled();
    await first.answer(0, NO_ANSWER);
    remove(first, "obstruction", of.north, of.floor);
    first.keep(storage);
    const page = open(of);
    set(page, "obstruction", of.south, of.floor, { height: 9 });
    await settled();
    expect(page.putBack(storage).put).toBe(1);
    page.editing.may = false;
    await page.queue.mayEditChanged();
    await settled();
    expect(page.edits().filter(({ id }) => id === of.north).map(({ action, values, deletionNotSaved }) => [action, values, deletionNotSaved])).toEqual([["delete", undefined, true]]);
  });

  it("on a page opened before an item was added and its deletion kept says to reload, and keeps the deletion (E03-REQ-34, INV-5)", async () => {
    const of = seeded();
    const storage = browserStorage();
    const older = open(of);
    const later = open(of);
    const wall = uuid();
    set(later, "obstruction", wall, of.floor, wallValues("Fence"));
    await later.saveAll();
    later.queue.close();
    remove(later, "obstruction", wall, of.floor);
    later.keep(storage);
    const answer = older.putBack(storage);
    expect([answer.put, answer.saved, [...answer.left.values()], count(storage)]).toEqual([0, [], ["stale"], 1]);
    await older.saveAll();
    expect(older.sent).toEqual([]);
    expect(of.store.holds("obstruction", wall)).not.toBeNull();
  });

  it("keeps what is listed of settings that were sent and found another's, when the page removes them, though the store holds nothing the page knows as its own (INV-2)", async () => {
    const of = seeded();
    const page = open(of);
    set(page, "analysis", of.floor, of.floor, { area: null, targetHeight: 1 });
    await settled();
    await page.answer(0, NO_ANSWER);
    // Someone else added the floor's settings first, and changed them since.
    of.store.apply({ action: "add", item: "analysis", id: of.floor, floorId: of.floor, values: { area: null, targetHeight: 2 } });
    of.store.apply({ action: "change", item: "analysis", id: of.floor, version: 1, values: { targetHeight: 3 } });
    page.pass();
    await settled();
    await page.save(1);
    page.readings.shift()!(page.found());
    await settled();
    remove(page, "analysis", of.floor, of.floor);
    await settled();
    expect(page.rows().map(({ item, state }) => [item, state])).toEqual([["analysis", "conflict"]]);
    expect(page.edits().map(({ item, action, version, sent }) => [item, action, version, sent])).toEqual([["analysis", "delete", null, [{ area: null, targetHeight: 1 }]]]);
  });

  it("sends a value put back to what the store holds, where an earlier sending of another may still arrive", async () => {
    const of = seeded();
    const storage = browserStorage();
    const first = open(of);
    first.change((before) => withName(before as never, "floor", of.floor, "Mezzanine"));
    await settled();
    await first.answer(0, NO_ANSWER);
    first.change((before) => withName(before as never, "floor", of.floor, "Ground floor"));
    first.keep(storage);
    const page = open(of);
    expect(page.putBack(storage).put).toBe(1);
    await page.saveAll();
    expect(changesOf(page).map(({ action, name, version }) => [action, name, version])).toEqual([["rename", "Ground floor", 1]]);
    // The first request arrives at last, on a version that is no more.
    expect(of.store.serve(first.sent[0]!.body.operationId, first.sent[0]!.body.changes[0]).status).toBe(409);
    expect(of.store.floors[0]!.name.value).toBe("Ground floor");
  });
});

// What "Put back" judges by is what the checks have brought, and not the page's opening (version 6 story 2.4, story 4).
describe("Put back, on a page that checks have told of others' changes (E04-REQ-38, INV-2)", () => {
  const leftOf = (answer: { left: Map<string, string> }) => [...answer.left.values()].sort();

  for (const isInUse of [false, true]) {
    it(`does not write over a wall changed, or bring back one deleted, since the page was opened, and puts one back on a floor added since${isInUse ? ", with their news waiting" : ""}`, async () => {
      const of = seeded();
      const { store, floor, north, south, building } = of;
      const storage = browserStorage();
      const page = open(of);
      await settled();
      const [upper, fence] = [uuid(), uuid()];
      store.apply({ action: "add", item: "floor", id: upper, buildingId: building, name: "Level 1" });
      const first = open(of);
      first.queue.close();
      set(first, "obstruction", north, floor, { height: 4 });
      set(first, "obstruction", south, floor, { height: 4 });
      set(first, "obstruction", fence, upper, wallValues("Fence"));
      expect(first.keep(storage)).toBe(true);
      store.apply({ action: "change", item: "obstruction", id: north, version: 1, values: { height: 9 } });
      store.apply({ action: "delete", item: "obstruction", id: south, version: 1 });
      if (isInUse) for (const id of [north, south]) page.inUse.add(`obstruction ${id}`);
      await page.check();

      const answer = page.putBack(storage);
      // With their news waiting there is nothing to compare with yet: else the changed one is a conflict.
      expect([answer.put, answer.compared, leftOf(answer)]).toEqual(isInUse ? [1, 0, ["changed", "deleted"]] : [2, 1, ["deleted"]]);
      await page.saveAll();
      expect([valuesOf(store, "obstruction", north)!.height, store.holds("obstruction", south), store.holds("obstruction", fence)?.version]).toEqual([9, null, 1]);
      expect(page.rows().map(({ state }) => state)).toEqual(isInUse ? [] : ["conflict"]);
    });
  }

  it("leaves an edit kept since the last check as older than the page, and judges it a check later, also one that brought nothing", async () => {
    const of = seeded();
    const { store, floor, north } = of;
    const storage = browserStorage();
    const page = open(of);
    await page.check();
    const wall = uuid();
    store.apply({ action: "add", item: "obstruction", id: wall, floorId: floor, values: wallValues("Fence") });
    const first = open(of);
    first.queue.close();
    set(first, "obstruction", wall, floor, { height: 4 });
    set(first, "obstruction", north, floor, { height: 4 });
    expect(first.keep(storage)).toBe(true);
    expect(leftOf(page.putBack(storage, (which) => which.id === north))).toEqual(["mine", "stale"]);
    await page.check();
    await page.check();
    const answer = page.putBack(storage);
    expect([answer.put, answer.left.size]).toEqual([2, 0]);
    await page.saveAll();
    expect([valuesOf(store, "obstruction", wall)!.height, valuesOf(store, "obstruction", north)!.height]).toEqual([4, 4]);
  });

  it("does not put an edit on the person's own version that the page does not show yet, and does once it is shown", async () => {
    const of = seeded();
    const { store, floor, north } = of;
    const storage = browserStorage();
    const page = open(of);
    await settled();
    const first = open(of);
    set(first, "obstruction", north, floor, { height: 4 });
    await settled();
    // Sent and saved, the reply never read: kept with the sending.
    store.serve("own", { action: "change", item: "obstruction", id: north, version: 1, values: { height: 4 } });
    set(first, "obstruction", north, floor, { height: 5 });
    await settled();
    expect(first.keep(storage)).toBe(true);
    page.inUse.add(`obstruction ${north}`);
    await page.check();
    expect(leftOf(page.putBack(storage))).toEqual(["stale"]);
    expect(page.sent).toEqual([]);
    page.inUse.clear();
    page.queue.judgeNews();
    await settled();
    expect(page.putBack(storage).put).toBe(1);
    await page.saveAll();
    expect([valuesOf(store, "obstruction", north)!.height, page.rows()]).toEqual([5, []]);
  });
});
