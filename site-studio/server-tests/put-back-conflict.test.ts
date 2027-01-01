import { describe, expect, it } from "vitest";
import { holdKept, parseKept, takeKept, writeKept } from "../src/account/keptEdits.js";
import { putBackKept, putBackPage } from "../src/account/putBack.js";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { compare } from "../src/sync/conflict.js";
import { ITEM_KINDS } from "../src/sync/itemKinds.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import {
  ACCOUNT, PLAN, browserStorage, count, keptRows, memoryStore, objectOf, openPage, refused, settled, tick, withItem,
  type Kept, type Page, type Storage, type Values,
} from "./put-back-helpers";

// Kept edits whose item was changed since are put back as conflicts (version 6 story 2.5, story 4; E05-REQ-36 to 39;
// INV-1 to INV-4): the page's queue as it is, against a store that answers as the server does. Which edit becomes one is in
// tests/put-back.test.mjs, every order of events in put-back-random.test.ts.

const uuid = () => crypto.randomUUID();
const POINTS = [{ lat: 41, lng: -87 }, { lat: 41.1, lng: -87 }, { lat: 41.1, lng: -87.1 }];
const camera = (name: string) => ITEM_KINDS.device.values({ type: "camera", name, lat: 41.5, lng: -87.5, bearing: 0, height: 3, fov: 90, range: 20, lens: 4, sensorWidth: 5, aspectRatio: 1.78, tilt: -15, targetHeight: 1.7, imageWidth: 1920 } as never) as Values;
const WALL = { type: "wall", name: "North", points: POINTS.slice(0, 2), height: 3, blocksViews: true };
const DRAWING = { lat: 41, lng: -87, width: 80, height: 50, rotation: 0, opacity: 0.5, visible: true, locked: false, name: "Survey", filename: "sheet.png", sourcePdf: null };

function seeded() {
  const store = memoryStore(uuid);
  const [project, building, floor, wall, gate, door, run] = [uuid(), uuid(), uuid(), uuid(), uuid(), uuid(), uuid()];
  store.apply({ action: "add", item: "building", id: building, name: "Building A", floor: { id: floor, name: "Ground floor" } });
  store.apply({ action: "add", item: "obstruction", id: wall, floorId: floor, values: WALL });
  store.apply({ action: "add", item: "device", id: gate, floorId: floor, values: camera("Gate") });
  store.apply({ action: "add", item: "device", id: door, floorId: floor, values: camera("Door") });
  store.apply({ action: "add", item: "route", id: run, floorId: floor, values: { name: "Run", fromDeviceId: gate, toDeviceId: door, via: [], cableType: "cat6", slackPercent: 10 } });
  store.apply({ action: "add", item: "placement", id: floor, floorId: floor, values: DRAWING });
  return { store, project, building, floor, wall, gate, door, run };
}
type Seeded = ReturnType<typeof seeded>;
const open = (of: Seeded) => openPage(of.store, of.project, uuid);

function set(page: Page, item: string, id: string, floorId: string, more: Values) {
  const kind = ITEM_KINDS[item as "zone"] as unknown as { list?: string; read?: (owner: unknown) => unknown[]; values: (object: unknown) => Values };
  page.change((before) => {
    const owner = before.floors.find((floor) => floor.id === floorId)!;
    const object = ((kind.read?.(owner) ?? (owner as unknown as Record<string, unknown[]>)[kind.list!]) as { id: string }[] | undefined)?.find((one) => one.id === id);
    const values = { ...(object ? kind.values(object) : {}), ...more };
    return withItem(before as never, { item, id, floorId } as never, objectOf(item, id, values, object) as never);
  });
}
const remove = (page: Page, item: string, id: string, floorId: string) => page.change((before) => withItem(before as never, { item, id, floorId } as never, null));
const changesOf = (page: Page) => page.sent.map(({ body }) => body.changes[0]);
/** Someone else changes the item in the store. */
const theirs = (of: Seeded, item: string, id: string, values: Values) => {
  const now = of.store.holds(item, id)!;
  of.store.apply({ action: "change", item, id, version: now.version, floorId: of.floor, values });
};
/** A page on which `edit` is made, and which another account then takes over. */
function kept(of: Seeded, edit: (page: Page) => void, storage = browserStorage()) {
  const page = open(of);
  page.queue.close();
  edit(page);
  expect(page.keep(storage)).toBe(true);
  return storage;
}
const rowsNow = (of: Seeded, storage: Storage) => keptRows(storage, of.project).map(({ edit }) => edit);
const comparing = (page: Page, item: string, id: string) => page.queue.comparing({ item, id }) as Compared;
type Compared = { stuck: string; isDeletedHere: boolean; base: Values | null; mine: Values; saved: { version: number; values: Values }; by?: unknown; sent: Values[] };
const rows = (page: Page, item: string, id: string) => (compare(item, comparing(page, item, id) as never) as { key: string; whose: string }[]).map(({ key, whose }) => [key, whose]);
const choose = (page: Page, item: string, id: string, use: { keep?: string[]; isDelete?: boolean }) => page.queue.choose({ item, id }, comparing(page, item, id), use);
/** "Put back" on a newly opened page: each kept edit a conflict, and nothing sent. */
async function putBack(of: Seeded, storage: Storage, compared = 1) {
  const page = open(of);
  const answer = page.putBack(storage);
  await settled();
  page.pass();
  await settled();
  expect([answer.put, answer.compared, answer.left.size, count(storage)]).toEqual([compared, compared, 0, 0]);
  expect(page.sent, "nothing is sent").toEqual([]);
  expect(page.rows().map(({ state }) => state)).toEqual(Array(compared).fill("conflict"));
  return page;
}

describe("A kept edit whose item was changed since", () => {
  it("is on the page in conflict with the person's value, nothing chosen where what it was made from is not known, and only what they choose is sent (E05-REQ-36, 37)", async () => {
    const of = seeded();
    const { floor, wall, store } = of;
    const storage = kept(of, (page) => set(page, "obstruction", wall, floor, { height: 5 }));
    theirs(of, "obstruction", wall, { name: "East" });
    theirs(of, "obstruction", wall, { height: 4 });
    const page = await putBack(of, storage);
    expect(page.rows()).toMatchObject([{ state: "conflict", reason: REASONS.changedSinceEdit }]);
    expect(page.project().floors[0]).toMatchObject({ barriers: [{ name: "East", height: 5 }] });
    expect(rows(page, "obstruction", wall)).toEqual([["height", "unknown"]]);
    expect(comparing(page, "obstruction", wall)).toMatchObject({ stuck: "changed", isDeletedHere: false, saved: { version: 3, values: { name: "East", height: 4 } }, sent: [] });
    expect(comparing(page, "obstruction", wall).by).toBeUndefined();

    // Another value comes, and the name again: the height is still to be chosen, the name is theirs.
    theirs(of, "obstruction", wall, { height: 6, name: "West" });
    await page.check();
    expect(rows(page, "obstruction", wall)).toEqual([["name", "other"], ["height", "unknown"]]);
    expect(page.sent).toEqual([]);
    // A check said who.
    expect(page.rows()).toMatchObject([{ reason: REASONS.changed }]);
    expect(choose(page, "obstruction", wall, { keep: ["height"] })).toEqual({ isSent: true });
    await page.saveAll();
    expect(changesOf(page)).toEqual([{ action: "change", item: "obstruction", id: wall, version: 4, values: { height: 5 } }]);
    expect(store.holds("obstruction", wall)!.values).toMatchObject({ name: "West", height: 5 });
    expect(page.rows()).toEqual([]);
  });

  it("with what it was made from, is compared as on an open page: the other's value alone is not offered (E05-REQ-37, INV-2)", async () => {
    const of = seeded();
    const { floor, wall, store } = of;
    const storage = browserStorage();
    const first = open(of);
    set(first, "obstruction", wall, floor, { height: 4 });
    await settled();
    await first.answer(0, NO_ANSWER);
    set(first, "obstruction", wall, floor, { height: 5 });
    first.keep(storage);
    expect(rowsNow(of, storage)).toMatchObject([{ base: { height: 3, name: "North" }, sent: [{ height: 4 }] }]);
    theirs(of, "obstruction", wall, { name: "East" });
    theirs(of, "obstruction", wall, { height: 6 });
    const page = await putBack(of, storage);
    expect(page.rows()).toMatchObject([{ reason: REASONS.changedSince }]);
    // Written again, it still says all of the version that it was made on, by which the build before judges it too.
    expect(page.edits()).toMatchObject([{ version: 1, base: { name: "North", height: 3 }, sent: [{ height: 4 }] }]);
    expect(comparing(page, "obstruction", wall)).toMatchObject({ stuck: "changedSince", base: { height: 3 }, sent: [{ height: 4 }] });
    expect(rows(page, "obstruction", wall)).toEqual([["height", "both"]]);
    theirs(of, "obstruction", wall, { name: "West" });
    await page.check();
    expect(rows(page, "obstruction", wall)).toEqual([["name", "other"], ["height", "both"]]);
    expect(choose(page, "obstruction", wall, { keep: [] })).toEqual({ isSent: false });
    await settled();
    expect(page.sent).toEqual([]);
    expect(store.holds("obstruction", wall)!.values).toMatchObject({ name: "West", height: 6 });
  });

  it("where the saved value is one that the person sent without an answer, nothing is chosen beforehand (E05-REQ-36)", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = browserStorage();
    const first = open(of);
    set(first, "obstruction", wall, floor, { height: 4 });
    await settled();
    await first.answer(0, NO_ANSWER);
    set(first, "obstruction", wall, floor, { height: 5 });
    first.keep(storage);
    theirs(of, "obstruction", wall, { height: 4 });
    theirs(of, "obstruction", wall, { name: "East" });
    const page = await putBack(of, storage);
    expect(rows(page, "obstruction", wall)).toEqual([["height", "unknown"]]);
  });

  it("a deletion: the item stays as saved, and is kept or deleted on the saved version (E05-REQ-36)", async () => {
    for (const isDelete of [false, true]) {
      const of = seeded();
      const { floor, wall, store } = of;
      const storage = kept(of, (page) => remove(page, "obstruction", wall, floor));
      theirs(of, "obstruction", wall, { height: 4 });
      const page = await putBack(of, storage);
      expect(page.project().floors[0]).toMatchObject({ barriers: [{ height: 4 }] });
      expect(comparing(page, "obstruction", wall)).toMatchObject({ isDeletedHere: true, saved: { version: 2 } });
      expect(rows(page, "obstruction", wall)).toEqual([]);
      expect(choose(page, "obstruction", wall, isDelete ? { isDelete: true } : { keep: [] })).toEqual({ isSent: isDelete });
      await page.saveAll();
      expect(changesOf(page)).toEqual(isDelete ? [{ action: "delete", item: "obstruction", id: wall, version: 2 }] : []);
      expect(store.holds("obstruction", wall) === null).toBe(isDelete);
      expect(page.rows()).toEqual([]);
    }
  });

  it("an addition of settings that another added too: each value to be chosen, and their addition is not written over unseen (E05-REQ-36)", async () => {
    const of = seeded();
    const { floor, store } = of;
    const storage = kept(of, (page) => set(page, "analysis", floor, floor, { area: null, targetHeight: 2 }));
    store.apply({ action: "add", item: "analysis", id: floor, floorId: floor, values: { area: { points: POINTS }, targetHeight: 0.5 } });
    const page = await putBack(of, storage);
    expect(comparing(page, "analysis", floor)).toMatchObject({ base: null, saved: { version: 1 } });
    expect(rows(page, "analysis", floor)).toEqual([["area", "unknown"], ["targetHeight", "unknown"]]);
    expect(choose(page, "analysis", floor, { keep: ["targetHeight"] })).toEqual({ isSent: true });
    await page.saveAll();
    expect(store.holds("analysis", floor)!.values).toEqual({ area: { points: POINTS }, targetHeight: 2 });
  });

  it("an addition of the person's that arrived and was changed: compared, and kept again on version 1 (E05-REQ-36, 39)", async () => {
    const of = seeded();
    const { floor, store } = of;
    const added = uuid();
    const storage = browserStorage();
    const first = open(of);
    set(first, "obstruction", added, floor, { ...WALL, name: "Fence" });
    await settled();
    await first.answer(0, NO_ANSWER);
    store.serve(first.sent[0]!.body.operationId, first.sent[0]!.body.changes[0]);
    set(first, "obstruction", added, floor, { height: 5 });
    first.keep(storage);
    theirs(of, "obstruction", added, { height: 4 });
    const page = await putBack(of, storage);
    expect(comparing(page, "obstruction", added).stuck).toBe("changedSince");
    expect(rows(page, "obstruction", added)).toEqual([["height", "unknown"]]);
    page.queue.close();
    page.keep(storage);
    expect(rowsNow(of, storage)).toMatchObject([{ action: "change", version: 1, why: "changedSince", values: { height: 5, name: "Fence" } }]);
    const again = await putBack(of, storage);
    expect(rows(again, "obstruction", added)).toEqual([["height", "unknown"]]);
  });

  it("of which it is not known what its version had: kept again without its sendings, and so without saying what the version had (E05-REQ-39)", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = browserStorage();
    const first = open(of);
    remove(first, "obstruction", wall, floor);
    await settled();
    // The deletion has no answer, and an earlier change of the height neither: the entry says what the version had.
    await first.answer(0, NO_ANSWER);
    first.keep(storage);
    // The same of a deletion of an addition that had no answer, of which an entry says nothing of the version.
    const [key, text] = [...storage.data][0]!;
    const entry = JSON.parse(text) as { edits: Kept[] };
    const { base: _, ...edit } = entry.edits[0]!;
    storage.data.set(key, JSON.stringify({ ...entry, edits: [{ ...edit, version: null, sent: [WALL] }] }));
    theirs(of, "obstruction", wall, { height: 4 });
    const page = await putBack(of, storage);
    expect(comparing(page, "obstruction", wall)).toMatchObject({ stuck: "changedSince", isDeletedHere: true });
    const again = page.edits();
    expect(again).toMatchObject([{ action: "delete", version: 1, sent: [], why: "changedSince" }]);
    expect(again[0]).not.toHaveProperty("base");
  });

  it("on the page as another account signs in: kept with the person's values and the version they were made on, never the saved one's, and put back as a conflict again (E05-REQ-39, INV-1, INV-3)", async () => {
    const of = seeded();
    const { floor, wall, gate, store } = of;
    const storage = kept(of, (page) => { set(page, "obstruction", wall, floor, { height: 5 }); remove(page, "device", gate, floor); });
    theirs(of, "obstruction", wall, { name: "East" });
    theirs(of, "device", gate, { name: "Front gate" });
    const page = await putBack(of, storage, 2);
    page.queue.close();
    page.keep(storage);
    const again = rowsNow(of, storage);
    expect(again).toMatchObject([
      { item: "obstruction", action: "change", version: 1, values: { height: 5 }, why: "changed", sent: [] },
      { item: "device", action: "delete", version: 1, why: "changed" },
    ]);
    // The deletion still waits for the choice, and goes back into the browser as one that can be put back.
    expect(again[1]).not.toHaveProperty("deletionNotSaved");
    expect(Object.keys(again[0]!.values!)).toEqual(["height"]);
    const third = await putBack(of, storage, 2);
    expect(comparing(third, "device", gate)).toMatchObject({ isDeletedHere: true });
    // Nobody is named: it may have been the person.
    expect(third.rows().map(({ reason }) => reason)).toEqual([REASONS.changedSinceEdit, REASONS.changedSinceEdit]);
    expect(store.holds("obstruction", wall)!.values).toMatchObject({ height: 3, name: "East" });
  });

  it("is put back by one of two tabs alone, and is at each moment in the browser or on a page (E05-REQ-36, INV-2)", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = kept(of, (page) => set(page, "obstruction", wall, floor, { height: 5 }));
    theirs(of, "obstruction", wall, { height: 4 });
    const [one, two] = [open(of), open(of)];
    // A browser that takes nothing: the edit stays in it, and the page is not touched.
    storage.state.mode = "keeps nothing";
    expect(one.putBack(storage).put).toBe(0);
    expect([one.rows(), one.project().floors[0]]).toMatchObject([[], { barriers: [{ height: 4 }] }]);
    storage.state.mode = "ok";
    expect(count(storage)).toBe(1);
    expect(one.putBack(storage).put).toBe(1);
    expect(one.edits()).toMatchObject([{ values: { height: 5 } }]);
    expect(two.putBack(storage).put).toBe(0);
    expect(two.edits()).toEqual([]);
  });

  it("stays in the offer while its item is in use or has an edit of the page's (E05-REQ-36, INV-3)", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = kept(of, (page) => set(page, "obstruction", wall, floor, { height: 5 }));
    const page = open(of);
    page.inUse.add(`obstruction ${wall}`);
    theirs(of, "obstruction", wall, { height: 4 });
    await page.check();
    const answer = page.putBack(storage, () => true);
    expect([answer.put, [...answer.left.values()], count(storage)]).toEqual([0, ["mine"], 1]);
    // News that waits, without the page having called it busy.
    expect([...page.putBack(storage, () => false).left.values()]).toEqual(["changed"]);
    expect(page.sent).toEqual([]);
  });
});

describe("What a kept edit set is the person's, whatever its version had (INV-2, INV-5)", () => {
  /** A height sent without an answer and another typed, kept with what the version had. */
  async function sentAndKept(of: Seeded, storage: Storage, then: (page: Page) => void = () => {}) {
    const first = open(of);
    set(first, "obstruction", of.wall, of.floor, { height: 4 });
    await settled();
    await first.answer(0, NO_ANSWER);
    set(first, "obstruction", of.wall, of.floor, { height: 5 });
    then(first);
    first.keep(storage);
  }

  it("a name that the person set back to what it was is offered over the colleague's, also after it was kept again", async () => {
    const of = seeded();
    const { floor, wall, store } = of;
    const storage = browserStorage();
    await sentAndKept(of, storage);
    theirs(of, "obstruction", wall, { name: "East" });
    const page = await putBack(of, storage);
    set(page, "obstruction", wall, floor, { name: "North" });
    await settled();
    page.queue.close();
    page.keep(storage);
    expect(rowsNow(of, storage)).toMatchObject([{ version: 1, values: { name: "North", height: 5 }, base: { name: "North", height: 3 } }]);
    const again = await putBack(of, storage);
    expect(rows(again, "obstruction", wall)).toEqual([["name", "both"], ["height", "own"]]);
    expect(choose(again, "obstruction", wall, { keep: ["name", "height"] })).toEqual({ isSent: true });
    await again.saveAll();
    expect(store.holds("obstruction", wall)!.values).toMatchObject({ name: "North", height: 5 });
  });

  it("a kept value that is what is saved is written again, and offered once that changes", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = kept(of, (page) => set(page, "obstruction", wall, floor, { height: 5, name: "Mine" }));
    theirs(of, "obstruction", wall, { height: 5 });
    const page = await putBack(of, storage);
    expect(page.queue.unsaved({ item: "obstruction", id: wall })).toMatchObject({ values: { height: 5, name: "Mine" } });
    theirs(of, "obstruction", wall, { height: 7 });
    await page.check();
    expect(rows(page, "obstruction", wall)).toEqual([["name", "unknown"], ["height", "unknown"]]);
  });

  it("a page that fails as it shows a choice keeps the edit on the version that it was made on, never the saved one", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = kept(of, (page) => set(page, "obstruction", wall, floor, { height: 5, name: "Mine" }));
    theirs(of, "obstruction", wall, { height: 4 });
    const page = await putBack(of, storage);
    page.showing.fails = true;
    expect(choose(page, "obstruction", wall, { keep: ["name"] })).toEqual({ isFailed: true });
    expect(page.edits()).toMatchObject([{ version: 1, values: { height: 5, name: "Mine" }, why: "changed" }]);
  });

  it("set to what is saved, it is over, and nothing is sent", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = kept(of, (page) => set(page, "obstruction", wall, floor, { height: 5 }));
    theirs(of, "obstruction", wall, { height: 4 });
    const page = await putBack(of, storage);
    set(page, "obstruction", wall, floor, { height: 4 });
    await settled();
    expect([page.rows(), page.sent, page.edits()]).toEqual([[], [], []]);
  });

  it("a conflict that was settled leaves nothing of the kept edit to the next one", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = kept(of, (page) => set(page, "obstruction", wall, floor, { height: 5 }));
    theirs(of, "obstruction", wall, { height: 4 });
    const page = await putBack(of, storage);
    expect(choose(page, "obstruction", wall, { keep: [] })).toEqual({ isSent: false });
    set(page, "obstruction", wall, floor, { name: "Mine" });
    await settled();
    theirs(of, "obstruction", wall, { height: 8 });
    await page.answer(0, of.store.serve(page.sent[0]!.body.operationId, page.sent[0]!.body.changes[0]));
    await page.check();
    expect(page.rows().map(({ reason }) => reason)).toEqual([REASONS.changed]);
    expect(rows(page, "obstruction", wall)).toEqual([["name", "own"], ["height", "other"]]);
    expect(page.edits()).toMatchObject([{ version: 2, values: { name: "Mine" } }]);
  });

  it("a deletion kept with a sending: what the other changes afterwards is theirs; the entry keeps the sending, and no empty one", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = browserStorage();
    await sentAndKept(of, storage, (page) => remove(page, "obstruction", wall, floor));
    theirs(of, "obstruction", wall, { name: "East" });
    const page = await putBack(of, storage);
    // The entry says what its version had: what was changed since is shown.
    expect(rows(page, "obstruction", wall)).toEqual([["name", "other"]]);
    expect(comparing(page, "obstruction", wall)).toMatchObject({ isNotKnown: false });
    theirs(of, "obstruction", wall, { height: 6 });
    await page.check();
    expect(rows(page, "obstruction", wall)).toEqual([["name", "other"], ["height", "other"]]);
    expect(page.edits()).toMatchObject([{ action: "delete", version: 1, sent: [{ height: 4 }], base: { height: 3, name: "North" } }]);
  });

  it("a deletion put back, then renamed and deleted again: the new name is the person's and \"Keep it\" saves it", async () => {
    const of = seeded();
    const { floor, wall, store } = of;
    const storage = browserStorage();
    await sentAndKept(of, storage, (page) => remove(page, "obstruction", wall, floor));
    theirs(of, "obstruction", wall, { height: 6 });
    const page = await putBack(of, storage);
    set(page, "obstruction", wall, floor, { name: "Mine" });
    remove(page, "obstruction", wall, floor);
    await settled();
    expect(comparing(page, "obstruction", wall)).toMatchObject({ isDeletedHere: true });
    expect(rows(page, "obstruction", wall)).toEqual([["name", "own"]]);
    expect(choose(page, "obstruction", wall, { keep: ["name"] })).toEqual({ isSent: true });
    await page.saveAll();
    expect(store.holds("obstruction", wall)!.values).toMatchObject({ name: "Mine", height: 6 });
  });

  it("a deletion put back whose earlier change arrives late, then taken back for the role: the item comes back as it was found, and nothing is sent", async () => {
    const of = seeded();
    const { floor, wall, store } = of;
    const storage = browserStorage();
    const first = open(of);
    set(first, "obstruction", wall, floor, { height: 4 });
    await settled();
    await first.answer(0, NO_ANSWER);
    remove(first, "obstruction", wall, floor);
    first.keep(storage);
    const page = open(of);
    page.putBack(storage);
    await settled();
    store.serve(first.sent[0]!.body.operationId, first.sent[0]!.body.changes[0]);
    // The deletion is refused as the item has another version: the project is read, and the role goes meanwhile.
    await page.save(0);
    page.editing.may = false;
    page.readings.shift()!(page.found());
    await settled();
    expect(page.project().floors[0]).toMatchObject({ barriers: [{ height: 4 }] });
    page.editing.may = true;
    void page.queue.sendAgain();
    await settled();
    expect(page.sent).toHaveLength(1);
  });

  it("the same where the person had typed a value before deleting: that one comes back, and is what is sent", async () => {
    const of = seeded();
    const { floor, wall, store } = of;
    const page = open(of);
    set(page, "obstruction", wall, floor, { height: 4 });
    await settled();
    // Too old to be sent again, and not made: a new request is sent, with what was typed meanwhile.
    await page.answer(0, refused("operation_expired"));
    set(page, "obstruction", wall, floor, { height: 5 });
    page.readings.shift()!(page.found());
    await settled();
    remove(page, "obstruction", wall, floor);
    await page.answer(1, refused("operation_expired"));
    page.pass();
    await settled();
    store.serve(page.sent[0]!.body.operationId, page.sent[0]!.body.changes[0]);
    page.editing.may = false;
    page.readings.shift()!(page.found());
    await settled();
    expect(page.project().floors[0]).toMatchObject({ barriers: [{ height: 5 }] });
    page.editing.may = true;
    const before = page.sent.length;
    void page.queue.sendAgain();
    await settled();
    expect(page.sent.slice(before).map(({ body }) => body.changes[0].values)).toEqual([{ height: 5 }]);
  });

  it("a deletion of which the entry says nothing of its version: what was changed is not known", async () => {
    const of = seeded();
    const { floor, wall } = of;
    const storage = kept(of, (page) => remove(page, "obstruction", wall, floor));
    theirs(of, "obstruction", wall, { name: "East" });
    const page = await putBack(of, storage);
    expect(rows(page, "obstruction", wall)).toEqual([]);
    expect(comparing(page, "obstruction", wall)).toMatchObject({ isNotKnown: true });
  });

  it("an entry that says it may have been saved, without a sending, is still said so", async () => {
    const of = seeded();
    const { floor, wall, project } = of;
    const storage = browserStorage();
    const edit = { item: "obstruction", id: wall, floorId: floor, kind: "Wall", name: "North", place: "", action: "change", version: 1, values: { height: 5 }, sent: [], why: "changedSince" };
    expect(writeKept({ storage, accountId: ACCOUNT, entry: { v: 1, projectId: project, keptAt: tick(), edits: [edit] } as never })).toBe(true);
    theirs(of, "obstruction", wall, { height: 4 });
    const page = await putBack(of, storage);
    expect(page.rows().map(({ reason }) => reason)).toEqual([REASONS.changedSince]);
  });

  it("settings added too are not taken by a later reading for an addition of the page's that arrived", async () => {
    const of = seeded();
    const { floor, wall, store, project } = of;
    const storage = browserStorage();
    const edit = { item: "analysis", id: floor, floorId: floor, kind: "Analysis settings", name: "Analysis settings", place: "", action: "add", version: null, values: { area: null, targetHeight: 2 }, sent: [{ area: null, targetHeight: 1 }] };
    expect(writeKept({ storage, accountId: ACCOUNT, entry: { v: 1, projectId: project, keptAt: tick(), edits: [edit] } as never })).toBe(true);
    store.apply({ action: "add", item: "analysis", id: floor, floorId: floor, values: { area: null, targetHeight: 0.5 } });
    const page = await putBack(of, storage);
    // Another item's request is too old to be sent again: the project is read.
    set(page, "obstruction", wall, floor, { height: 4 });
    await settled();
    await page.answer(0, refused("operation_expired"));
    page.readings.shift()!(page.found());
    await settled();
    expect(page.rows().find(({ item }) => item === "analysis")).toMatchObject({ state: "conflict", reason: REASONS.changedSince });
  });
});

describe("A page that cannot show what was put back (E05-REQ-36, INV-2)", () => {
  for (const what of ["the change throws", "the queue fails as it takes it in"] as const) {
    it(`${what}: the kept edit is in the browser still`, () => {
      const of = seeded();
      const { floor, wall, gate } = of;
      const storage = kept(of, (page) => { set(page, "obstruction", wall, floor, { height: 5 }); set(page, "device", gate, floor, { height: 4 }); });
      theirs(of, "obstruction", wall, { height: 4 });
      const before = [...storage.data];
      const isThrown = what === "the change throws";
      const page = open(of);
      const put = () => putBackKept({
        rows: keptRows(storage, of.project),
        page: putBackPage({ project: page.project() as never, queue: page.queue, busy: () => false, openedAt: Infinity }),
        take: (refs: never) => takeKept({ storage, accountId: ACCOUNT, refs }),
        hold: ((all: never) => holdKept({ storage, accountId: ACCOUNT, refs: all })) as never,
        queue: isThrown ? page.queue : { enter: () => {}, enterConflict: () => {}, resume: () => {}, hasFailed: () => true },
        change: (() => { if (isThrown) throw new Error("made up"); }) as never,
        plan: PLAN,
      });
      if (isThrown) expect(put).toThrow("made up");
      else put();
      expect([...storage.data]).toEqual(before);
    });
  }
});

describe("What belongs together is kept whole (E05-REQ-38)", () => {
  const cases = [
    { what: "a camera's lens", item: "device", id: "gate" as const, edit: { lens: 6 }, other: { fov: 70 }, whole: ["lens", "sensorWidth", "fov"], key: "lens" },
    { what: "a drawing's rotation", item: "placement", id: "floor" as const, edit: { rotation: 30 }, other: { width: 90 }, whole: ["filename", "sourcePdf", "lat", "lng", "width", "height", "rotation"], key: "filename" },
    { what: "a route's path", item: "route", id: "run" as const, edit: { via: [POINTS[2]] }, other: { fromDeviceId: "door", toDeviceId: "gate" }, whole: ["fromDeviceId", "toDeviceId", "via"], key: "fromDeviceId" },
  ];
  for (const one of cases) {
    it(`${one.what}: the whole of it kept; one change of what differs where nothing was changed, and a comparison of the whole where another part was`, async () => {
      for (const isChanged of [false, true]) {
        const of = seeded();
        const { floor } = of;
        const id = of[one.id];
        const storage = kept(of, (page) => set(page, one.item, id, floor, one.edit));
        expect(Object.keys(rowsNow(of, storage)[0]!.values!).sort()).toEqual([...one.whole].sort());
        if (!isChanged) {
          const page = open(of);
          expect(page.putBack(storage)).toMatchObject({ put: 1, compared: 0 });
          await page.saveAll();
          expect(changesOf(page)).toMatchObject([{ action: "change", version: 1, values: one.edit }]);
          expect(Object.keys(changesOf(page)[0]!.values!)).toEqual(Object.keys(one.edit));
          continue;
        }
        const other = Object.fromEntries(Object.entries(one.other).map(([name, value]) => [name, value === "door" ? of.door : value === "gate" ? of.gate : value]));
        theirs(of, one.item, id, other);
        const page = await putBack(of, storage);
        expect(rows(page, one.item, id)).toEqual([[one.key, "unknown"]]);
        expect(comparing(page, one.item, id).mine).toMatchObject(one.edit);
        expect(choose(page, one.item, id, { keep: one.whole })).toEqual({ isSent: true });
        await page.saveAll();
        const { values } = of.store.holds(one.item, id)!;
        const mine = rowsNow(of, storage);
        expect([mine, values]).toMatchObject([[], one.edit]);
      }
    });
  }

  it("a switch's copper and PoE ports", () => {
    const of = seeded();
    const { floor, store } = of;
    const id = uuid();
    const box = { type: "switch", name: "Core", lat: 41, lng: -87, bearing: 0, height: 1, fov: 0, range: 0, lens: 0, catalogId: "", model: "", mounting: "", requirement: "", notes: "", status: "proposed", copperPorts: 24, poePorts: 24, poeBudgetWatts: 370, poePerPortWatts: 30 };
    store.apply({ action: "add", item: "device", id, floorId: floor, values: box });
    const storage = kept(of, (page) => set(page, "device", id, floor, { copperPorts: 48 }));
    expect(rowsNow(of, storage)[0]!.values).toEqual({ copperPorts: 48, poePorts: 24 });
  });
});

// The check of an entry as the builds before this one have it (version 6 story 2.3): a tab of one still open removes what
// it does not read. Copied, so that a change of the form here is found.
const isObject = (value: unknown) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
type Check = (value: never) => boolean;
const shaped = (value: unknown, parts: Record<string, Check>, optional: Record<string, Check> = {}): boolean => isObject(value)
  && Object.entries(parts).every(([name, check]) => Object.hasOwn(value as object, name) && check((value as Record<string, never>)[name]!))
  && Object.entries(value as Record<string, never>).every(([name, part]) => Object.hasOwn(parts, name) || (Object.hasOwn(optional, name) && optional[name]!(part)));
const isText = (value: unknown) => typeof value === "string";
const isId = (value: unknown) => isText(value) && value !== "";
const isValues = (value: object) => isObject(value) && Object.keys(value).every((name) => !["__proto__", "constructor", "prototype"].includes(name));
const isEditBefore = (edit: Kept) => shaped(edit, {
  item: (item: string) => ["building", "floor", "placement", "device", "obstruction", "route", "zone", "note", "analysis", "capacity"].includes(item),
  id: isId, floorId: (id: unknown) => id === null || isId(id), kind: isText, name: isText, place: isText,
  action: (action: string) => ["add", "change", "delete", "typed"].includes(action),
  version: (version: number | null) => version === null || (Number.isInteger(version) && version > 0),
  sent: (sent: unknown[]) => Array.isArray(sent) && sent.every((values) => values === null || isValues(values as object)),
}, {
  values: isValues, base: isValues, why: (why: string) => ["access", "changed", "changedSince", "deleted", "deletedSince", "used", "refused"].includes(why),
  line: isText, deletionNotSaved: (is: unknown) => is === true, typed: (typed: unknown[]) => Array.isArray(typed) && typed.length > 0,
  floor: (floor: unknown) => shaped(floor, { id: isId, name: isText }),
}) && (edit.action === "add" || edit.action === "change") === Object.hasOwn(edit, "values")
  && (edit.action !== "typed" || Object.hasOwn(edit, "typed")) && (!Object.hasOwn(edit, "line") || edit.why === "refused")
  && (edit.version !== null || edit.action === "add" || edit.action === "typed" || (edit.action === "delete" && !edit.deletionNotSaved && edit.sent.some(Boolean)))
  && Object.hasOwn(edit, "base") === (edit.action !== "add" && edit.version !== null && edit.sent.some(Boolean));

describe("Beside the builds before (E05-REQ-39)", () => {
  it("what this build writes of conflicts that were put back, the build before reads", async () => {
    const of = seeded();
    const { floor, wall, gate, door } = of;
    const added = uuid();
    const storage = browserStorage();
    const first = open(of);
    set(first, "obstruction", added, floor, WALL);
    set(first, "obstruction", wall, floor, { height: 5 });
    set(first, "device", gate, floor, { lens: 6 });
    remove(first, "device", door, floor);
    await settled();
    await first.answer(0, NO_ANSWER);
    of.store.serve(first.sent[0]!.body.operationId, first.sent[0]!.body.changes[0]);
    first.keep(storage);
    theirs(of, "obstruction", added, { height: 4 });
    theirs(of, "obstruction", wall, { name: "East" });
    theirs(of, "device", gate, { height: 4 });
    theirs(of, "device", door, { height: 4 });
    const page = open(of);
    expect(page.putBack(storage).compared).toBe(4);
    await settled();
    page.queue.close();
    page.keep(storage);
    const edits = [...storage.data.values()].flatMap((text) => parseKept(text)!.edits as Kept[]);
    expect(edits).toHaveLength(4);
    for (const edit of edits) expect(isEditBefore(JSON.parse(JSON.stringify(edit)) as Kept), JSON.stringify(edit)).toBe(true);
  });

  it("an entry with half of such a value, as an earlier build wrote it: put back, the other half from what is saved", async () => {
    for (const isChanged of [false, true]) {
      const of = seeded();
      const { floor, gate, project } = of;
      const storage = browserStorage();
      const edit = { item: "device", id: gate, floorId: floor, kind: "Camera", name: "Gate", place: "", action: "change", version: 1, values: { lens: 6 }, sent: [] };
      expect(writeKept({ storage, accountId: ACCOUNT, entry: { v: 1, projectId: project, keptAt: tick(), edits: [edit] } as never })).toBe(true);
      if (isChanged) theirs(of, "device", gate, { fov: 70 });
      const page = open(of);
      expect(page.putBack(storage)).toMatchObject({ put: 1, compared: isChanged ? 1 : 0 });
      await settled();
      expect(page.project().floors[0]!.devices[0]).toMatchObject({ lens: 6, sensorWidth: 5, fov: isChanged ? 70 : 90 });
      if (!isChanged) {
        await page.saveAll();
        expect(changesOf(page)).toMatchObject([{ values: { lens: 6 } }]);
        continue;
      }
      expect(comparing(page, "device", gate).mine).toMatchObject({ lens: 6, sensorWidth: 5, fov: 70 });
      expect(rows(page, "device", gate)).toEqual([["lens", "unknown"]]);
      expect(page.sent).toEqual([]);
    }
  });
});
