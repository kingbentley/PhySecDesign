import { describe, expect, it } from "vitest";
import type { RefusalCode } from "../shared/refusal";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { SAVED, UNSAVED } from "../src/sync/saveState.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { namesPage, seeded } from "./names-helpers";
import { OTHER, WALL, pageWith, settled, uuid, wallOf, type Row } from "./save-queue-helpers";

// What becomes of unsaved edits when the right to edit is lost (version 6 story 2.3, story 4; E03-REQ-11 to 13): marked,
// never sent by the page itself, and sent once, on the version each was made on, when the person chooses "Save again"
// (src/sync/saveQueue.js), the names of buildings and floors among them. The random run of the names is in
// project-save-names-random.test.ts.

const THIRD = uuid();
type Page = ReturnType<typeof pageWith>;

/** The person is made a Viewer and the page hears of it; then the role is given back, and the page hears of that. */
async function lose(page: Page) {
  page.editing.may = false;
  void page.queue.mayEditChanged();
  await settled();
}
async function giveBack(page: Page) {
  page.editing.may = true;
  void page.queue.resume();
  await settled();
}
/** Everything by which the page goes on by itself. */
async function goesOnByItself(page: Page) {
  void page.queue.resume();
  await settled();
  void page.queue.tryNow();
  await settled();
  await page.pass();
  await page.pass();
}
const rows = (page: Page) => page.list().map(({ key, row, reasons }) => [key.split(" ")[1], reasons, Boolean((row as Row).again)]);

describe("held when the right to edit is lost (E03-REQ-11 to 13)", () => {
  it("an edit whose request was still being made as the role went and came back is not sent", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.clock.lost = true;
    let read: (answer: unknown) => void = () => undefined;
    page.clock.read = () => new Promise((resolve) => void (read = resolve));
    await page.edit(WALL, { height: 4 });
    await lose(page);
    await giveBack(page);
    page.clock.lost = false;
    read({ kind: "failed" });
    await settled();
    expect([page.sent.length, rows(page)]).toEqual([0, [[WALL, [REASONS.access], true]]]);
  });

  it("what Save again does not offer is not sent by it: an edit on its way, whose answer is then lost", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 5 });
    await lose(page);
    await giveBack(page);
    void page.queue.sendAgain();
    await settled();
    await page.sent[0]!.answer(NO_ANSWER);
    await page.save(1);
    await page.pass();
    await page.pass();
    expect([page.sent.map(({ body }) => body.changes[0].id), rows(page).map(([id]) => id)]).toEqual([[WALL, OTHER], [WALL]]);
  });

  it("a look that failed while the person could not edit is made once more when the page has read the role again", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    page.make(0);
    await page.sent[0]!.answer(NO_ANSWER);
    await lose(page);
    expect(page.reading.count).toBe(1);
    page.reading.answer = async () => page.found("viewer");
    // After a wait since the one that failed.
    await page.pass();
    void page.queue.lookAgain();
    await settled();
    expect([page.reading.count, page.header()]).toEqual([2, [SAVED, 0]]);
    void page.queue.lookAgain();
    await settled();
    expect(page.reading.count).toBe(2);
  });

  it("a look that failed is asked for again by a check only after 2, 5, 15 and then every 30 seconds, and at once when the person is back", async () => {
    for (const back of ["lookAtOnce", "tryNow"] as const) {
      const page = pageWith(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      await page.sent[0]!.answer(NO_ANSWER);
      await lose(page);
      const checked = async () => {
        void page.queue.lookAgain();
        await settled();
        return page.reading.count;
      };
      for (const [n, ms] of [2000, 5000, 15000, 30000, 30000].entries()) {
        expect([await checked(), await checked()], `before ${ms}`).toEqual([n + 1, n + 1]);
        expect(await page.pass()).toContain(ms);
        expect(await checked(), `after ${ms}`).toBe(n + 2);
      }
      expect(await checked()).toBe(6);
      void page.queue[back]();
      await settled();
      expect(await checked(), back).toBe(7);
      // And the waits begin again.
      expect(await page.pass()).toContain(2000);
    }
  });

  it("a reading that the page has heard the role past says nothing of it: no edit is marked and the page is told of no role", async () => {
    for (const overtaken of ["viewer", "removed"]) {
      const page = pageWith(wallOf(WALL, 1));
      let answer: (read: unknown) => void = () => undefined;
      page.reading.answer = () => new Promise((resolve) => void (answer = resolve));
      await page.edit(WALL, { height: 4 });
      await page.sent[0]!.answer(NO_ANSWER);
      // Too old to be sent again: it is looked for.
      page.clock.now += 25 * 3_600_000;
      await page.pass();
      expect(page.reading.count).toBe(1);
      // A check says Editor while that reading is out, and the reading, from before, says otherwise.
      page.said.times += 1;
      answer(overtaken === "viewer" ? page.found("viewer") : { kind: "notFound", message: "" });
      await settled();
      expect([page.told, page.list().map(({ row }) => Boolean((row as Row).marked))], overtaken).toEqual([[], [false]]);
    }
  });

  it("a deletion without an answer that is found not made once the role is back brings the wall back, and Save again deletes nothing", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.remove(WALL);
    await page.sent[0]!.answer(NO_ANSWER);
    await lose(page);
    page.reading.answer = async () => page.found();
    await giveBack(page);
    await goesOnByItself(page);
    expect([page.restored, rows(page), page.barrier(WALL)?.height]).toEqual([[WALL], [[WALL, [REASONS.access], true]], 3]);
    void page.queue.sendAgain();
    await settled();
    expect([page.sent.length, page.header(), page.held.has(WALL)]).toEqual([1, [SAVED, 0], true]);
  });

  it("a deletion that waited behind an edit without an answer is not made by Save again once the role is back", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    page.make(0);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.remove(WALL);
    await lose(page);
    await giveBack(page);
    page.reading.answer = async () => page.found();
    await page.pass();
    void page.queue.sendAgain();
    await settled();
    expect([page.sent.length, page.header(), page.barrier(WALL) !== undefined]).toEqual([1, [SAVED, 0], true]);
  });

  /** Two edits, an addition and a deletion, the first refused for access. */
  async function fourEdits() {
    const page = pageWith(wallOf(WALL, 3), wallOf(OTHER, 1, "Wall 2"), wallOf(THIRD, 2, "Wall 3"));
    const added = uuid();
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 5 });
    await page.draw(added);
    await page.remove(THIRD);
    await page.refuse(0, "access_changed");
    await lose(page);
    return { page, added };
  }

  it("each is marked, the deleted wall is back, and nothing more is sent, also once the role is back and whatever the page does by itself", async () => {
    const { page, added } = await fourEdits();
    const marked = (again: boolean) => [WALL, OTHER, added, THIRD].map((id) => [id, [REASONS.access], again]);
    expect(rows(page).toSorted()).toEqual(marked(true).toSorted());
    expect(page.restored).toEqual([THIRD]);
    await giveBack(page);
    await goesOnByItself(page);
    expect(rows(page).toSorted()).toEqual(marked(true).toSorted());
    expect([page.sent.length, page.header()]).toEqual([1, [UNSAVED, 4]]);
  });

  it("Save again sends the edits and the addition, one each, on the versions they were made on; the deletion's line goes and nothing is sent for it", async () => {
    const { page, added } = await fourEdits();
    await giveBack(page);
    void page.queue.sendAgain();
    await settled();
    for (const n of [1, 2, 3]) await page.save(n);
    expect(page.sent.slice(1).map(({ body: { changes: [change] } }) => [change.action, change.id, change.version])).toEqual([["change", WALL, 3], ["change", OTHER, 1], ["add", added, undefined]]);
    expect([page.sent.length, page.header(), page.barrier(THIRD)?.name, page.held.has(THIRD)]).toEqual([4, [SAVED, 0], "Wall 3", true]);
  });

  it("Save again does nothing for a person who may not edit", async () => {
    const { page } = await fourEdits();
    void page.queue.sendAgain();
    await settled();
    expect([page.sent.length, page.header()]).toEqual([1, [UNSAVED, 4]]);
  });

  it("one marked wall edited again is saved with both values, and the others still wait", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1, "Wall 2"));
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 5 });
    await lose(page);
    await page.refuse(0, "access_changed");
    await giveBack(page);
    await page.edit(WALL, { name: "Lobby" });
    expect(page.change(1)).toMatchObject({ id: WALL, version: 1, values: { height: 4, name: "Lobby" } });
    await page.save(1);
    expect([page.sent.length, rows(page)]).toEqual([2, [[OTHER, [REASONS.access], true]]]);
  });

  it("a wall that someone else changed meanwhile says so after Save again, and their value stays in the store", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1, "Wall 2"));
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 5 });
    await lose(page);
    await page.refuse(0, "access_changed");
    page.theirs(OTHER, { height: 9 });
    await giveBack(page);
    void page.queue.sendAgain();
    await settled();
    await page.save(1);
    expect(page.change(2)).toMatchObject({ id: OTHER, version: 1 });
    await page.refuse(2, "item_changed", { current: [] });
    expect([rows(page), page.held.get(OTHER)!.values.height]).toEqual([[[OTHER, [REASONS.changed], false]], 9]);
  });

  it("a value the store had refused keeps its own line and is not offered to be sent", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "invalid_input", { field: "changes.0.values.height" });
    await lose(page);
    await giveBack(page);
    expect(rows(page)).toEqual([[WALL, ["not saved: the server did not accept the height."], false]]);
  });

  it("an edit on its way as the role goes and then saved is not held; one made meanwhile to the same wall is", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.edit(WALL, { height: 5 });
    await lose(page);
    await page.save(0);
    await giveBack(page);
    await goesOnByItself(page);
    expect([page.sent.length, rows(page)]).toEqual([1, [[WALL, [REASONS.access], true]]]);
    void page.queue.sendAgain();
    await settled();
    expect(page.change(1)).toMatchObject({ version: 2, values: { height: 5 } });
  });

  it("an edit without an answer may have been saved: it is looked for and never sent by itself, and one not found waits for Save again", async () => {
    for (const isMade of [true, false]) {
      const page = pageWith(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      if (isMade) page.make(0);
      await page.sent[0]!.answer(NO_ANSWER);
      // The reading made as the role goes fails.
      await lose(page);
      expect(rows(page), "no line says that it was not saved").toEqual([[WALL, [REASONS.mayBeAccess], false]]);
      page.reading.answer = async () => page.found();
      await giveBack(page);
      await goesOnByItself(page);
      expect([page.sent.length, rows(page), page.header()], String(isMade)).toEqual(isMade ? [1, [], [SAVED, 0]] : [1, [[WALL, [REASONS.mayBeAccess], true]], [UNSAVED, 1]]);
    }
  });

  it("an addition without an answer, held for the role, is not sent as that comes back; deleted then, it goes at once as the same request, as its deletion waits for that answer", async () => {
    const page = pageWith();
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    // The role comes back while the project is still being read for it, and that reading finds another account.
    let read = (_: unknown) => {};
    page.reading.answer = () => new Promise((resolve) => { read = resolve; });
    await lose(page);
    await giveBack(page);
    await page.pass();
    read({ kind: "failed", otherAccount: true });
    await settled();
    expect([page.sent.length, rows(page)]).toEqual([1, [[id, [REASONS.mayBeOtherAccount], false]]]);
    void page.remove(id);
    // In the very step of the person's deletion, before anything else runs.
    expect(page.sent.map(({ body }) => body)).toEqual([page.sent[0]!.body, page.sent[0]!.body]);
    await page.save(1);
    expect([page.sent.length, page.change(2).action]).toEqual([3, "delete"]);
    await page.save(2);
    expect([page.states(), page.held.size]).toEqual([[], 0]);
  });

  it("a request that the server asked for again while it updates is not sent again after the right to edit was lost, and no line promises it", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "updating");
    await lose(page);
    await giveBack(page);
    expect(rows(page), "no line promises that it is sent again").toEqual([[WALL, [REASONS.unanswered], false]]);
    // Nor does Save again send what may have been saved: it is looked for.
    void page.queue.sendAgain();
    await settled();
    await page.pass();
    await page.pass();
    expect([page.sent.length, rows(page)]).toEqual([1, [[WALL, [REASONS.unanswered], false]]]);
  });

  it("a request on its way as the role goes, whose answer is then lost, is not sent again once the role is back", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found("viewer");
    await page.edit(WALL, { height: 4 });
    await lose(page);
    await page.sent[0]!.answer(NO_ANSWER);
    page.reading.answer = async () => ({ kind: "failed" });
    await giveBack(page);
    await goesOnByItself(page);
    expect(page.sent).toHaveLength(1);
  });
});

/** A page on "Building A" with "Ground floor" and "Level 1", for the names of buildings and floors. */
function named() {
  const at = seeded();
  return { ...at, page: namesPage(at.store) };
}
const sentOf = (page: ReturnType<typeof namesPage>) => page.sent.map(({ change: { action, id, version, name } }) => [action, id, version, name]);
const rowsOf = (page: ReturnType<typeof namesPage>) => page.rows().map((row) => [page.named(row.id), row.reason, Boolean(row.marked), Boolean(row.again)]);

describe("the name of a building or a floor, held when the right to edit is lost (version 6 story 2.3, story 8)", () => {
  it("a rename, an addition and a removed member's are listed with Save again, and not sent when the role comes back", async () => {
    for (const code of ["access_changed", "project_not_found"] as const) {
      for (const isAddition of [false, true]) {
        const { page, building, ground } = named();
        const id = isAddition ? page.addFloor(building, "Lobby") : ground;
        if (!isAddition) page.rename("floor", id, "Lobby");
        await settled();
        await page.refuse(0, code);
        await page.role("viewer");
        expect(rowsOf(page), code).toEqual([["Lobby", REASONS.access, true, true]]);
        await page.role("editor");
        void page.queue.tryNow();
        await page.pass();
        expect([rowsOf(page), page.sent.length], code).toEqual([[["Lobby", REASONS.access, true, true]], 1]);
      }
    }
  });

  it("one whose request was still asking for the time as the role went and came back is not sent", async () => {
    const { page, ground } = named();
    page.clock.lost = true;
    let read: () => void = () => undefined;
    page.clock.read = () => new Promise((resolve) => void (read = () => resolve({ kind: "failed" })));
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.role("viewer");
    await page.role("editor");
    page.clock.lost = false;
    read();
    await settled();
    expect([page.sent.length, rowsOf(page)]).toEqual([0, [["Lobby", REASONS.access, true, true]]]);
  });

  it("two names of one floor asked for one after the other, both without an answer and looked for, leave nothing on its way", async () => {
    const { page, store, ground } = named();
    page.rename("floor", ground, "N1");
    await settled();
    await page.lose(0, false);
    page.rename("floor", ground, "N2");
    await settled();
    // Found not made, the floor's later name goes; lost in turn, it is looked for again.
    page.clock.now += 25 * 3_600_000;
    await page.pass();
    await page.read();
    expect(page.sent[1]!.change).toMatchObject({ version: 1, name: "N2" });
    await page.lose(1);
    page.clock.now += 25 * 3_600_000;
    await page.pass();
    await page.read();
    expect([page.rows(), page.named(ground), store.read().floors[0]!.name.value]).toEqual([[], "N2", "N2"]);
  });

  it("the same name asked for again adds nothing, and goes once", async () => {
    const { page, building } = named();
    const id = page.addFloor(building, "AAA");
    await settled();
    await page.lose(0, false);
    page.rename("floor", id, "AAA");
    await settled();
    await page.pass();
    expect([page.rows().length, page.sent[1]!.body]).toEqual([1, page.sent[0]!.body]);
    await page.save(1);
    expect([page.rows(), page.sent.length]).toEqual([[], 2]);
  });

  it("a name typed over a rename without an answer goes on the version that one made", async () => {
    const { page, ground } = named();
    page.rename("floor", ground, "AAA");
    await settled();
    await page.lose(0);
    page.rename("floor", ground, "BBB");
    await settled();
    await page.pass();
    await page.refuse(1, "access_changed");
    await page.role("viewer");
    expect(rowsOf(page)).toEqual([["BBB", REASONS.mayBeAccess, true, false]]);
    await page.role("editor");
    void page.queue.lookAgain();
    await settled();
    while (page.readings.length) await page.read();
    expect(rowsOf(page)).toEqual([["BBB", REASONS.access, true, true]]);
    void page.queue.sendAgain();
    await settled();
    expect(page.sent.at(-1)!.change).toMatchObject({ action: "rename", id: ground, version: 2, name: "BBB" });
  });

  it("a name typed over an addition that was made makes no second floor, also when that rename is refused", async () => {
    const { page, store, building } = named();
    const id = page.addFloor(building, "AAA");
    await settled();
    await page.lose(0);
    page.rename("floor", id, "BBB");
    await settled();
    await page.pass();
    await page.save(1);
    expect(page.sent[2]!.change).toMatchObject({ action: "rename", id, version: 1, name: "BBB" });
    await page.refuse(2, "item_name_taken", { current: [] });
    page.rename("floor", id, "CCC");
    await settled();
    expect(page.sent[3]!.change).toMatchObject({ action: "rename", id, version: 1, name: "CCC" });
    await page.save(3);
    expect([page.rows(), store.read().floors.map(({ name }) => name.value)]).toEqual([[], ["Ground floor", "Level 1", "CCC"]]);
  });

  it("a held name stays as another item is saved", async () => {
    const { page, building, ground } = named();
    page.rename("floor", ground, "Lobby");
    await settled();
    await page.refuse(0, "access_changed");
    await page.role("viewer");
    await page.role("editor");
    page.addFloor(building, "Attic");
    await settled();
    await page.save(1);
    expect(rowsOf(page)).toEqual([["Lobby", REASONS.access, true, true]]);
  });

  it("with a request open for the floor, the name it had is not nothing to save", async () => {
    const { page, store, ground } = named();
    page.rename("floor", ground, "AAA");
    await settled();
    await page.lose(0);
    page.rename("floor", ground, "Ground floor");
    await settled();
    expect(page.header()).toEqual([UNSAVED, 1]);
    await page.pass();
    await page.save(1);
    expect(page.sent[2]!.change).toMatchObject({ version: 2, name: "Ground floor" });
    await page.save(2);
    expect([page.rows(), store.read().floors[0]!.name.value]).toEqual([[], "Ground floor"]);
  });

  it("may have been saved: while the server updates, for a removed member, and for a project that cannot be read", async () => {
    const { page, ground } = named();
    page.rename("floor", ground, "AAA");
    await settled();
    await page.refuse(0, "updating");
    expect(page.reasons()).toEqual([REASONS.updating]);
    await page.role("viewer");
    expect([page.reasons(), page.readings.length]).toEqual([[REASONS.mayBeAccess], 1]);
    page.readings.shift()!({ kind: "failed" });
    await settled();
    expect(page.reasons()).toEqual([REASONS.mayBeAccess]);
    await page.pass();
    void page.queue.lookAgain();
    await settled();
    await page.read("none");
    expect(rowsOf(page)).toEqual([["AAA", REASONS.mayBeNoMember, true, false]]);
  });

  it("found changed since by one who has lost the role: it may have been saved, and was changed since", async () => {
    const { page, ground } = named();
    page.rename("floor", ground, "AAA");
    await settled();
    await page.lose(0);
    page.colleague("floor", ground, "Theirs");
    await page.role("viewer");
    await page.read("viewer");
    expect(page.reasons()).toEqual([REASONS.changedSince]);
  });

  it("a new building whose floor is gone by the time it is saved is saved", async () => {
    const { page } = named();
    const added = page.addBuilding("Annex");
    await settled();
    const reply = page.serve(0) as { body: { floors: unknown[] } };
    reply.body.floors = [];
    await page.sent[0]!.answer(reply);
    expect([page.header(), page.project().floors.some(({ id }) => id === added.floorId)]).toEqual([[SAVED, 0], false]);
  });
});
