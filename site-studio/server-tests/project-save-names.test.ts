import { describe, expect, it } from "vitest";
import { BUILDINGS_MAX, FLOORS_MAX } from "../shared/projectItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { withItems } from "../src/sync/itemKinds.js";
import { SAVED, SAVING, UNSAVED } from "../src/sync/saveState.js";
import { REASONS, waitingFor } from "../src/sync/unsavedReasons.js";
import { memoryStore, namesPage, seeded, settled, uuid, type Store } from "./names-helpers";

// The names of buildings and floors as items of the page's queue (version 6 story 2.3, story 8; E03-REQ-13, 41 to 53):
// the real queue against a store that does what the server does with names.

/** A page on a new project: "Building A" with "Ground floor" and "Level 1". */
function opened(store: Store = memoryStore()) {
  const at = seeded(store);
  return { ...at, page: namesPage(at.store) };
}
const sentChanges = (page: ReturnType<typeof namesPage>) => page.sent.map(({ change }) => change);
const nameInStore = (store: Store, id: string) => [...store.read().buildings, ...store.read().floors].find((one) => one.id === id)?.name.value;
const lineOf = (page: ReturnType<typeof namesPage>) => page.reasons()[0];

describe("one way to save (E03-REQ-41, 42)", () => {
  it("a rename of a building and of a floor goes as the route's rename, an addition as its add, a new building with its first floor", async () => {
    const { page, building, ground } = opened();
    page.rename("building", building, "Main block");
    await settled();
    expect(page.header()).toEqual([SAVING, 1]);
    expect(sentChanges(page)).toEqual([{ action: "rename", item: "building", id: building, version: 1, name: "Main block" }]);
    await page.save(0);
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.save(1);
    const floor = page.addFloor(building, "Level 2");
    await settled();
    await page.save(2);
    const added = page.addBuilding("Annex");
    await settled();
    await page.save(3);
    expect(sentChanges(page).slice(1)).toEqual([
      { action: "rename", item: "floor", id: ground, version: 1, name: "Lobby" },
      { action: "add", item: "floor", id: floor, buildingId: building, name: "Level 2" },
      { action: "add", item: "building", id: added.id, name: "Annex", floor: { id: added.floorId, name: "Ground floor" } },
    ]);
    expect([page.header(), page.sent.length]).toEqual([[SAVED, 0], 4]);
    expect([page.queue.isHeld({ item: "floor", id: floor }), page.queue.isHeld({ item: "floor", id: added.floorId })]).toEqual([true, true]);
  });

  it("a lost reply to a rename, a new floor and a new building: may have been saved, the same request again by itself, then Saved once", async () => {
    for (const kind of ["rename", "floor", "building"] as const) {
      for (const isMade of [true, false]) {
        const { page, store, building, ground } = opened();
        if (kind === "rename") page.rename("floor", ground, "Lobby");
        else if (kind === "floor") page.addFloor(building, "Lobby");
        else page.addBuilding("Lobby");
        await settled();
        await page.lose(0, isMade);
        expect([page.reasons(), page.header()], `${kind} ${isMade}`).toEqual([[REASONS.unansweredAgain], [UNSAVED, 1]]);
        await page.pass();
        expect(page.sent[1]!.body, kind).toEqual(page.sent[0]!.body);
        await page.save(1);
        expect([page.header(), page.sent.length]).toEqual([[SAVED, 0], 2]);
        expect([...store.read().buildings, ...store.read().floors].filter((one) => one.name.value === "Lobby")).toHaveLength(1);
      }
    }
  });

  it("a second name while the first is on its way or without an answer: the last is saved on the version the first made, never a second floor, one row throughout", async () => {
    for (const isAddition of [false, true]) {
      for (const isLost of [false, true]) {
        const { page, store, building, ground } = opened();
        const id = isAddition ? page.addFloor(building, "AAA") : ground;
        if (!isAddition) page.rename("floor", id, "AAA");
        await settled();
        if (isLost) await page.lose(0, true);
        page.rename("floor", id, "BBB");
        await settled();
        expect(page.rows()).toHaveLength(1);
        if (isLost) {
          await page.pass();
          await page.save(1);
        } else await page.save(0);
        const rename = page.sent.length - 1;
        expect(page.sent[rename]!.change).toEqual({ action: "rename", item: "floor", id, version: isAddition ? 1 : 2, name: "BBB" });
        await page.save(rename);
        expect([page.header(), nameInStore(store, id), store.read().floors.length]).toEqual([[SAVED, 0], "BBB", isAddition ? 3 : 2]);
      }
    }
  });

  it("a request too old, the server updating, an ended session, two-step set-up owed, no network and back: as for any item, then saved by itself", async () => {
    const { page, ground } = opened();
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.refuse(0, "updating");
    expect(lineOf(page)).toBe(REASONS.updating);
    await page.pass();
    await page.refuse(1, "not_signed_in");
    expect(lineOf(page)).toBe(REASONS.mayBeSignedOut);
    void page.queue.resume();
    await settled();
    await page.refuse(2, "two_step_setup_required");
    expect(lineOf(page)).toBe(REASONS.mayBeTwoStep);
    void page.queue.resume();
    await settled();
    await page.sent[3]!.answer(NO_ANSWER);
    expect(lineOf(page)).toBe(REASONS.unansweredAgain);
    void page.queue.tryNow();
    await settled();
    expect(page.sent).toHaveLength(5);
    await page.sent[4]!.answer(NO_ANSWER);
    page.clock.now += 25 * 3_600_000;
    await page.pass();
    expect([page.sent.length, page.readings.length]).toEqual([5, 1]);
    await page.read();
    await page.save(5);
    expect([page.header(), page.sent[5]!.body.operationId === page.sent[4]!.body.operationId]).toEqual([[SAVED, 0], false]);
  });

  it("a floor renamed by a colleague before the save, and between a lost reply and the reading: their name stays in the store and no later name of the floor goes", async () => {
    const before = opened();
    before.page.colleague("floor", before.ground, "Atrium");
    before.page.rename("floor", before.ground, "Lobby");
    await settled();
    await before.page.save(0);
    expect(before.page.reasons()).toEqual([REASONS.changed]);
    before.page.rename("floor", before.ground, "Hall");
    await settled();
    expect([before.page.sent.length, nameInStore(before.store, before.ground), before.page.named(before.ground)]).toEqual([1, "Atrium", "Hall"]);

    const after = opened();
    after.page.rename("floor", after.ground, "Lobby");
    await settled();
    await after.page.lose(0);
    after.page.colleague("floor", after.ground, "Atrium");
    after.page.clock.now += 25 * 3_600_000;
    await after.page.pass();
    await after.page.read();
    expect(after.page.reasons()).toEqual([REASONS.changedSince]);
    after.page.rename("floor", after.ground, "Hall");
    await settled();
    expect([after.page.sent.length, nameInStore(after.store, after.ground)]).toEqual([1, "Atrium"]);
  });

  it("an addition found renamed by a colleague while its form is open: their name is shown, the first Save is refused in the form, the second saved on their version", async () => {
    for (const isCancelled of [false, true]) {
      const { page, store, building } = opened();
      const id = page.addFloor(building, "AAA");
      await settled();
      await page.lose(0);
      const editor = { kind: "floor" as const, id, buildingId: building, opened: "AAA" };
      page.colleague("floor", id, "Theirs");
      page.clock.now += 25 * 3_600_000;
      await page.pass();
      await page.read();
      expect([page.named(id), page.header()]).toEqual(["Theirs", [SAVED, 0]]);
      if (!isCancelled) {
        expect(page.form(editor, "Typed")).toBe("someone else changed this.");
        expect(page.sent).toHaveLength(1);
        expect(page.form({ ...editor, opened: "Theirs" }, "Typed")).toBe("");
      }
      page.rename("floor", id, "Typed");
      await settled();
      expect(page.sent[1]!.change).toEqual({ action: "rename", item: "floor", id, version: 2, name: "Typed" });
      await page.save(1);
      expect([page.header(), nameInStore(store, id)]).toEqual([[SAVED, 0], "Typed"]);
    }
  });

  it("a floor or a new floor's building that is not there: the reason, and sent once", async () => {
    for (const [isAddition, line] of [[false, REASONS.floorDeleted], [true, REASONS.buildingDeleted]] as const) {
      const { page, building, ground } = opened();
      if (isAddition) page.addFloor(building, "Level 2");
      else page.rename("floor", ground, "Lobby");
      await settled();
      await page.refuse(0, "item_not_found", { field: isAddition ? "changes.0.buildingId" : "changes.0.id" });
      await page.pass();
      expect([page.reasons(), page.sent.length]).toEqual([[line], 1]);
    }
  });

  it("an edit of a floor that is not of its name sends no rename, a name of 80 emoji too", async () => {
    const store = memoryStore();
    const at = seeded(store);
    store.apply({ action: "rename", item: "floor", id: at.ground, version: 1, name: "\u{1F3E2}".repeat(80) });
    const page = namesPage(store);
    for (const part of [{ barriers: [] }, { plan: {} }, { devices: [] }]) {
      page.change((before) => ({ ...before, floors: before.floors.map((floor) => ({ ...floor, ...part })) }));
      await settled();
    }
    expect([page.sent.length, page.header()]).toEqual([0, [SAVED, 0]]);
    expect(withItems(page.project() as never, [])).toBeTruthy();
  });

  it("two tabs of one person: a floor renamed in both, and one new name added in both", async () => {
    const { store, building, ground } = seeded();
    const [one, two] = [namesPage(store), namesPage(store)];
    one.rename("floor", ground, "One");
    two.rename("floor", ground, "Two");
    await settled();
    await one.save(0);
    await two.save(0);
    expect([two.reasons(), nameInStore(store, ground)]).toEqual([[REASONS.changed], "One"]);
    const [first, second] = [namesPage(store), namesPage(store)];
    first.addFloor(building, "Level 2");
    second.addFloor(building, "Level 2");
    await settled();
    await first.save(0);
    await second.save(0);
    expect([second.reasons(), store.read().floors.length]).toEqual([["not saved: another floor in this building already uses this name."], 3]);
  });
});

describe("refused in the form (E03-REQ-43, 52)", () => {
  const floorTaken = "A floor in this building already uses this name.";
  const stillFloor = "another floor in this building is still saved under this name. Use it once that floor’s new name is saved.";
  const stillBuilding = "another building is still saved under this name. Use it once that building’s new name is saved.";

  it("an empty, long or unseen name, one beside it shows, and the saved one of a rename not saved or maybe saved; not another building's", async () => {
    const { page, building, ground, first } = opened();
    const form = { kind: "floor" as const, buildingId: building };
    expect([page.form(form, ""), page.form(form, "x".repeat(81)), page.form(form, "\u200b"), page.form(form, "ground FLOOR")])
      .toEqual(["Enter a name to continue.", "Use 80 characters or fewer.", "Enter a name to continue.", floorTaken]);
    expect(page.form({ kind: "building" }, "building a")).toBe("A building already uses this name.");
    page.rename("floor", ground, "Lobby");
    await settled();
    expect([page.form(form, "Ground floor"), page.form({ ...form, id: ground, opened: "Lobby" }, "Ground floor")]).toEqual([stillFloor, ""]);
    await page.lose(0, false);
    expect(page.form(form, "Ground floor")).toBe(stillFloor);
    // A name on its way or without an answer.
    page.rename("floor", ground, "Hall");
    await settled();
    expect(page.form({ ...form, id: first, opened: "Level 1" }, "Lobby")).toBe(stillFloor);
    page.rename("building", building, "Main");
    await settled();
    expect(page.form({ kind: "building" }, "Building A")).toBe(stillBuilding);
    const other = page.addBuilding("Annex");
    await settled();
    expect(page.form({ kind: "floor", buildingId: other.id }, "Level 1")).toBe("");
  });

  it("the saved name of a floor that someone else is known to have renamed does not count", async () => {
    const { page, building, ground } = opened();
    page.colleague("floor", ground, "Atrium");
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.save(0);
    expect(page.form({ kind: "floor", buildingId: building }, "Ground floor")).toBe("");
  });

  it("one building or floor more than a project holds", () => {
    const { store, building } = seeded();
    const floors = (count: number) => {
      for (let n = store.read().floors.length; n < count; n += 1) store.apply({ action: "add", item: "floor", id: uuid(), buildingId: building, name: `F${n}` });
    };
    const full = "a project holds at most 100 buildings and 250 floors.";
    for (let n = 1; n < BUILDINGS_MAX; n += 1) store.apply({ action: "add", item: "building", id: uuid(), name: `B${n}`, floor: { id: uuid(), name: "Ground floor" } });
    expect(namesPage(store).form({ kind: "building" }, "One more")).toBe(full);
    floors(FLOORS_MAX);
    expect(namesPage(store).form({ kind: "floor", buildingId: building }, "One more")).toBe(full);
    const { store: other, building: at } = seeded();
    for (let n = 2; n < FLOORS_MAX; n += 1) other.apply({ action: "add", item: "floor", id: uuid(), buildingId: at, name: `F${n}` });
    expect(namesPage(other).form({ kind: "building" }, "One more")).toBe(full);
  });
});

describe("refused afterwards, and saved again in its form (E03-REQ-44 to 46)", () => {
  it("a name that a colleague's floor took stays with its reason, in the list with kind, building and saved name, and is not tried again by itself", async () => {
    const { page, store, building, ground, first } = opened();
    page.colleague("floor", first, "Lobby");
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.save(0);
    const line = "not saved: another floor in this building already uses this name.";
    expect(page.list()).toEqual([["Floor", "Lobby", "Building A · Ground floor", UNSAVED, line]]);
    void page.queue.resume();
    await page.pass();
    void page.queue.tryNow();
    await settled();
    expect(page.sent).toHaveLength(1);
    const added = page.addFloor(building, "Lobby");
    await settled();
    await page.save(1);
    expect(page.list()[1]).toEqual(["Floor", "Lobby", "Building A", UNSAVED, line]);
    // Saved in its form, unchanged: sent again, and refused again.
    page.rename("floor", added, "Lobby");
    await settled();
    expect(page.sent[2]!.change).toMatchObject({ action: "add", id: added, name: "Lobby" });
    page.colleague("floor", first, "Level 1");
    await page.save(2);
    page.rename("floor", ground, "Lobby");
    await settled();
    expect(page.sent).toHaveLength(3 + 1);
    await page.save(3);
    expect([nameInStore(store, added), nameInStore(store, ground), page.header()]).toEqual(["Lobby", "Ground floor", [UNSAVED, 1]]);
  });

  it("a building's taken name, and a project that is full, say so", async () => {
    const { page, building } = opened();
    page.addBuilding("Annex");
    await settled();
    await page.refuse(0, "item_name_taken", { current: [] });
    page.addFloor(building, "Level 2");
    await settled();
    await page.refuse(1, "item_limit");
    expect(page.reasons()).toEqual(["not saved: another building already uses this name.", "not saved: a project holds at most 100 buildings and 250 floors."]);
  });

  it("the saved name typed back over a refused one: nothing is sent, the row goes", async () => {
    const { page, ground } = opened();
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.refuse(0, "item_name_taken", { current: [] });
    page.rename("floor", ground, "Ground floor");
    await settled();
    expect([page.sent.length, page.header()]).toEqual([1, [SAVED, 0]]);
  });

  it("a sending refused for a name that is then freed may still arrive: once it has, the person's next name goes on it, and nobody is said to have changed the item", async () => {
    const { page, store, ground, first } = opened();
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.lose(0, false);
    page.colleague("floor", first, "Lobby");
    await page.pass();
    await page.save(1);
    const line = "not saved: another floor in this building already uses this name.";
    expect(page.reasons()).toEqual([line]);
    // The name is freed, and the first sending arrives after all.
    page.colleague("floor", first, "Attic");
    page.serve(0);
    expect(nameInStore(store, ground)).toBe("Lobby");
    page.rename("floor", ground, "Hall");
    await settled();
    await page.save(2);
    await page.read();
    await page.save(3);
    expect([nameInStore(store, ground), page.header(), page.sent.length]).toEqual(["Hall", [SAVED, 0], 4]);
  });

  it("saved unchanged in its form, a refused name goes again, but not one of an item that someone else changed", async () => {
    const { page, ground } = opened();
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.refuse(0, "item_name_taken", { current: [] });
    page.rename("floor", ground, "Lobby");
    await settled();
    expect(page.sent).toHaveLength(2);
    await page.refuse(1, "item_changed", { current: [] });
    page.rename("floor", ground, "Lobby");
    await settled();
    expect([page.sent.length, page.reasons()]).toEqual([2, [REASONS.changed]]);
  });
});

describe("a building with its first floor, and a floor in one not saved (E03-REQ-47 to 50)", () => {
  it("one request, one row, counted once; a rename before it is saved goes in the same way; both saved or neither", async () => {
    const { page, store } = opened();
    const added = page.addBuilding("Annex");
    await settled();
    expect([page.rows().length, page.header(), page.queue.isHeld({ item: "floor", id: added.floorId })]).toEqual([1, [SAVING, 1], false]);
    expect(page.floorNames()).toEqual(["Ground floor", "Level 1", "Ground floor"]);
    await page.refuse(0, "item_name_taken", { current: [] });
    expect([page.rows().length, store.read().floors.length]).toEqual([1, 2]);
    page.rename("building", added.id, "Store");
    await settled();
    expect(page.sent[1]!.change).toEqual({ action: "add", item: "building", id: added.id, name: "Store", floor: { id: added.floorId, name: "Ground floor" } });
    await page.save(1);
    expect([page.header(), store.read().floors.length]).toEqual([[SAVED, 0], 3]);
  });

  it("found without its first floor: the building is saved, the floor goes from the page, and nothing is sent for it", async () => {
    const { page, store } = opened();
    const added = page.addBuilding("Annex");
    await settled();
    await page.lose(0);
    page.clock.now += 25 * 3_600_000;
    await page.pass();
    const held = store.read();
    page.readings.shift()!({ kind: "found", project: { ...page.contents, role: "editor", buildings: held.buildings, floors: held.floors.filter(({ id }) => id !== added.floorId) } });
    await settled();
    expect([page.header(), page.floorNames(), page.sent.length]).toEqual([[SAVED, 0], ["Ground floor", "Level 1"], 1]);
  });

  it("found with its first floor renamed by a colleague: their name is shown, and a later rename goes on that version", async () => {
    for (const isFound of [true, false]) {
      const { page } = opened();
      const added = page.addBuilding("Annex");
      await settled();
      if (isFound) {
        await page.lose(0);
        page.colleague("floor", added.floorId, "Theirs");
        page.clock.now += 25 * 3_600_000;
        await page.pass();
        await page.read();
      } else {
        const reply = page.serve(0) as { body: { floors: { name: { value: string } }[] } };
        reply.body.floors[0]!.name.value = "Theirs";
        page.colleague("floor", added.floorId, "Theirs");
        await page.sent[0]!.answer(reply);
      }
      expect([page.named(added.floorId), page.header()]).toEqual(["Theirs", [SAVED, 0]]);
      page.rename("floor", added.floorId, "Mine");
      await settled();
      expect(page.sent[1]!.change).toMatchObject({ action: "rename", id: added.floorId, version: isFound ? 2 : 1, name: "Mine" });
    }
  });

  it("a floor added to a building on its way, or refused and then corrected, waits for it: the building first, then each floor once", async () => {
    for (const isRefused of [false, true]) {
      const { page, store } = opened();
      const added = page.addBuilding("Annex");
      await settled();
      if (isRefused) await page.refuse(0, "item_name_taken", { current: [] });
      const [one, two] = [page.addFloor(added.id, "Level 2"), page.addFloor(added.id, "Level 3")];
      await settled();
      expect(page.reasons().slice(1)).toEqual([waitingFor("Annex"), waitingFor("Annex")]);
      expect(page.sent).toHaveLength(1);
      if (isRefused) {
        page.rename("building", added.id, "Store");
        await settled();
      }
      let at = isRefused ? 1 : 0;
      await page.save(at);
      await page.save(at += 1);
      await page.save(at += 1);
      expect(sentChanges(page).slice(-3).map(({ item, id }) => [item, id])).toEqual([["building", added.id], ["floor", one], ["floor", two]]);
      expect([page.header(), store.read().floors.length]).toEqual([[SAVED, 0], 5]);
    }
  });
});

describe("removed (E03-REQ-51)", () => {
  it("a refused floor and a refused building with a floor waiting in it go from the page and the list, and nothing is sent for them", async () => {
    const { page, building } = opened();
    const floor = page.addFloor(building, "Level 2");
    await settled();
    await page.refuse(0, "item_name_taken", { current: [] });
    expect(page.rows().map(({ unsent }) => unsent)).toEqual([true]);
    page.remove("floor", floor);
    await settled();
    expect([page.rows(), page.floorNames()]).toEqual([[], ["Ground floor", "Level 1"]]);
    const added = page.addBuilding("Annex");
    await settled();
    await page.refuse(1, "item_name_taken", { current: [] });
    page.addFloor(added.id, "Level 2");
    await settled();
    expect(page.rows().map(({ unsent }) => unsent)).toEqual([true, true]);
    page.remove("building", added.id);
    await settled();
    await page.pass();
    void page.queue.resume();
    await settled();
    expect([page.rows(), page.sent.length, page.project().buildings.length]).toEqual([[], 2, 1]);
  });

  it("one never sent, after access came back, can be removed", async () => {
    const { page, building } = opened();
    await page.role("viewer");
    await page.role("editor");
    page.editing.may = false;
    const floor = page.addFloor(building, "Level 2");
    await settled();
    await page.role("editor");
    expect(page.rows().map(({ unsent, marked }) => [unsent, marked])).toEqual([[true, true]]);
    page.remove("floor", floor);
    await settled();
    expect([page.rows(), page.sent.length]).toEqual([[], 0]);
  });

  it("not offered for one that is saved, on its way, may have been saved, or was refused while an earlier addition may still arrive", async () => {
    const { page, building } = opened();
    const id = page.addFloor(building, "Level 2");
    await settled();
    expect(page.rows()[0]!.unsent).toBeUndefined();
    await page.lose(0, false);
    expect(page.rows()[0]!.unsent).toBeUndefined();
    await page.pass();
    await page.refuse(1, "item_name_taken", { current: [] });
    expect([page.rows()[0]!.unsent, page.queue.isUnsent({ item: "floor", id })]).toEqual([undefined, false]);
    page.rename("floor", id, "Level 3");
    await settled();
    await page.save(2);
    expect(page.queue.isUnsent({ item: "floor", id })).toBe(false);
  });
});

describe("found by the build's review", () => {
  it("Remove pressed as the floor's own sending has begun takes nothing: it is saved, and stays on the page (E03-REQ-51)", async () => {
    const { page, store, building } = opened();
    page.addFloor(building, "Level 2");
    await settled();
    const queued = page.addFloor(building, "Level 3");
    await settled();
    // The first is saved and the second goes at once, before the page has drawn that.
    await page.save(0);
    expect([page.sent.length, page.remove("floor", queued)]).toEqual([2, false]);
    await page.save(1);
    expect([page.floorNames(), store.read().floors.length]).toEqual([["Ground floor", "Level 1", "Level 2", "Level 3"], 4]);
  });

  it("a held name whose request is still open, saved unchanged in its form, goes by itself once it is found not made (E03-REQ-46)", async () => {
    const { page, store, ground } = opened();
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.lose(0, false);
    await page.role("none");
    await page.read("none");
    page.editing.may = true;
    void page.queue.resume();
    await settled();
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.pass();
    expect(page.sent).toHaveLength(2);
    await page.save(1);
    expect([nameInStore(store, ground), page.header()]).toEqual(["Lobby", [SAVED, 0]]);
  });

  it("no saved name is given for an item whose request is on its way or without an answer (INV-5)", async () => {
    const { page, ground } = opened();
    expect(page.queue.saved({ item: "floor", id: ground })).toMatchObject({ name: "Ground floor" });
    page.rename("floor", ground, "Lobby");
    await settled();
    expect(page.queue.saved({ item: "floor", id: ground })).toBeNull();
    await page.lose(0);
    expect(page.queue.saved({ item: "floor", id: ground })).toBeNull();
    await page.pass();
    await page.save(1);
    expect(page.queue.saved({ item: "floor", id: ground })).toMatchObject({ name: "Lobby" });
  });
});

describe("held when the right to edit is lost, and Save again (E03-REQ-11 to 13)", () => {
  /** A rename, a new building and a floor in it, none saved, as the role goes. */
  async function held(code: "access_changed" | "project_not_found") {
    const at = opened();
    at.page.rename("floor", at.ground, "Lobby");
    await settled();
    const added = at.page.addBuilding("Annex");
    const floor = at.page.addFloor(added.id, "Level 2");
    await settled();
    await at.page.refuse(0, code);
    await at.page.role("viewer");
    return { ...at, added, floor };
  }

  it("all marked and none sent by itself; after Save again each saved once, the building before its floor, on the version it was made on", async () => {
    for (const code of ["access_changed", "project_not_found"] as const) {
      const { page, store, ground, added, floor } = await held(code);
      expect(page.reasons()).toEqual([REASONS.access, REASONS.access, REASONS.access]);
      await page.role("editor");
      void page.queue.tryNow();
      await page.pass();
      expect([page.sent.length, page.rows().map(({ again }) => again)]).toEqual([1, [true, true, true]]);
      void page.queue.sendAgain();
      await settled();
      for (const n of [1, 2, 3]) await page.save(n);
      expect(sentChanges(page).slice(1).map(({ action, id, version }) => [action, id, version])).toEqual([["rename", ground, 1], ["add", added.id, undefined], ["add", floor, undefined]]);
      expect([page.header(), page.sent.length, store.read().floors.length]).toEqual([[SAVED, 0], 4, 4]);
    }
  });

  it("changed or taken by a colleague meanwhile: says so, and theirs stays in the store", async () => {
    const { page, store, building, ground } = opened();
    page.rename("floor", ground, "Lobby");
    await settled();
    const floor = page.addFloor(building, "Level 2");
    await settled();
    await page.refuse(0, "access_changed");
    await page.role("viewer");
    page.colleague("floor", ground, "Theirs");
    store.apply({ action: "add", item: "floor", id: uuid(), buildingId: building, name: "Level 2" });
    await page.role("editor");
    void page.queue.sendAgain();
    await settled();
    await page.save(1);
    await page.save(2);
    expect(page.reasons()).toEqual([REASONS.changed, "not saved: another floor in this building already uses this name."]);
    expect([nameInStore(store, ground), nameInStore(store, floor)]).toEqual(["Theirs", undefined]);
  });

  it("one of two marked names saved unchanged in its form: that one is saved and the other waits", async () => {
    const { page, store, ground, first } = opened();
    await page.role("viewer");
    await page.role("editor");
    page.editing.may = false;
    page.rename("floor", ground, "Lobby");
    page.rename("floor", first, "Attic");
    await settled();
    await page.role("editor");
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.save(0);
    expect([page.sent.length, nameInStore(store, ground), nameInStore(store, first), page.reasons()]).toEqual([1, "Lobby", "Level 1", [REASONS.access]]);
  });
});
