import { describe, expect, it } from "vitest";
import { REFUSALS, refusalBody, type RefusalCode } from "../shared/refusal";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createItemSaver } from "../src/projects/projectChanges.js";
import { SAVED, SAVING, UNSAVED } from "../src/sync/saveState.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { OTHER, WALL, pageWith, refused, settled, uuid, wallOf, type Row } from "./save-queue-helpers";

// What becomes of unsaved edits when the right to edit is lost (version 6 story 2.3, story 4; E03-REQ-11 to 13): marked,
// never sent by the page itself, and sent once, on the version each was made on, when the person chooses "Save again"
// (src/sync/saveQueue.js; buildings and floors in src/projects/projectChanges.js).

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

const refusal = (code: RefusalCode) => ({ status: REFUSALS[code].status, body: refusalBody(code) });
const named = (value: string) => ({ value, source: "member", ref: "account-1" });

/** A saver of one building with one floor, whose requests wait in `sent`; `role.may` is whether the person may edit. */
function saverWith() {
  const [project, building, floor] = [uuid(), uuid(), uuid()];
  const role = { may: true };
  const sent: { body: { changes: [{ action: string; item: string; id: string; name: string; version?: number }] }; answer: (reply: unknown) => Promise<void> }[] = [];
  const roles: unknown[] = [];
  let shown: (Row & { named: { name: string } })[] = [];
  const saver = createItemSaver({
    contents: { id: project, serverTime: "2026-12-23T12:00:00.000Z", buildings: [{ id: building, version: 3, name: named("Building A") }], floors: [{ id: floor, version: 2, name: named("Ground floor"), buildingId: building }] },
    accountId: "account-1",
    mayEdit: () => role.may,
    onSaved: () => undefined,
    onRole: (next: unknown) => void roles.push(next),
    onStates: (states: typeof shown) => void (shown = states),
    look: async () => ({ kind: "failed" }),
    later: () => undefined,
    ask: (body: (typeof sent)[number]["body"]) => new Promise((resolve) => void sent.push({ body, answer: async (reply) => { resolve(reply); await settled(); } })),
  } as never);
  const saved = (n: number) => {
    const [change] = sent[n]!.body.changes;
    const item = { id: change.id, version: (change.version ?? 0) + 1, name: named(change.name), ...(change.item === "floor" ? { buildingId: building } : {}) };
    return sent[n]!.answer({ status: 200, body: { buildings: change.item === "building" ? [item] : [], floors: change.item === "floor" ? [item] : [], items: [], deleted: [] } });
  };
  const failed = (work: Promise<unknown>) => work.then(() => "saved", (error: Error) => error.message);
  return { saver, sent, role, roles, saved, failed, building, floor, rows: () => shown.map(({ named: { name }, state, reason, again }) => [name, state, reason, Boolean(again)]) };
}

describe("a name of a building or a floor refused for access", () => {
  it("is listed as not saved, stays when the role is back, and is sent by Save again alone, on the version it was made on", async () => {
    for (const code of ["access_changed", "project_not_found"] as const) {
      const page = saverWith();
      const renaming = page.failed(page.saver.renameFloor(page.floor, "Lobby"));
      await settled();
      await page.sent[0]!.answer(refusal(code));
      expect(await renaming).toBe("not saved: access changed");
      expect([page.rows(), page.roles], code).toEqual([[["Lobby", UNSAVED, REASONS.access, true]], [null]]);
      page.role.may = false;
      await page.saver.sendAgain();
      page.role.may = true;
      page.saver.resume();
      page.saver.tryNow();
      await settled();
      expect([page.sent.length, page.rows().length], code).toEqual([1, 1]);
      void page.saver.sendAgain();
      void page.saver.sendAgain();
      await settled();
      expect([page.sent.length, page.rows()], code).toEqual([2, [["Lobby", SAVING, undefined, false]]]);
      expect(page.sent[1]!.body.changes[0]).toMatchObject({ action: "rename", id: page.floor, version: 2, name: "Lobby" });
      await page.saved(1);
      expect(page.rows(), code).toEqual([]);
    }
  });

  it("asked for by a form after the role has gone is listed too, and an addition is sent with Save again", async () => {
    const page = saverWith();
    page.role.may = false;
    expect(await page.failed(page.saver.addFloor(page.building, "Basement"))).toBe("not saved: access changed");
    expect([page.sent.length, page.rows()]).toEqual([0, [["Basement", UNSAVED, REASONS.access, true]]]);
    page.role.may = true;
    void page.saver.sendAgain();
    await settled();
    expect(page.sent[0]!.body.changes[0]).toMatchObject({ action: "add", item: "floor", name: "Basement" });
    await page.saved(0);
    expect(page.rows()).toEqual([]);
  });

  it("refused by Save again for another reason stays listed with it and is not sent again; the same name saved by its form takes it away", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.addFloor(page.building, "Basement"));
    page.role.may = true;
    void page.saver.sendAgain();
    await settled();
    await page.sent[0]!.answer(refused("item_name_taken"));
    expect(page.rows()).toEqual([["Basement", UNSAVED, "not saved: A floor in this building already uses this name.", false]]);
    await page.saver.sendAgain();
    expect(page.sent).toHaveLength(1);
    const adding = page.failed(page.saver.addFloor(page.building, "basement"));
    await settled();
    await page.saved(1);
    expect([await adding !== "", page.rows()]).toEqual([true, []]);
  });

  it("sends one name at a time, however often Save again is pressed", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.addFloor(page.building, "Basement"));
    await page.failed(page.saver.addFloor(page.building, "Attic"));
    page.role.may = true;
    void page.saver.sendAgain();
    void page.saver.sendAgain();
    await settled();
    expect(page.sent).toHaveLength(1);
    await page.saved(0);
    expect(page.sent).toHaveLength(2);
    await page.saved(1);
    expect([page.sent.map(({ body: { changes: [change] } }) => change.name), page.rows()]).toEqual([["Basement", "Attic"], []]);
  });

  it("answered nothing after Save again may have been saved, and is looked for like a closed form's", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.renameBuilding(page.building, "Main block"));
    page.role.may = true;
    void page.saver.sendAgain();
    await settled();
    await page.sent[0]!.answer(NO_ANSWER);
    expect(page.rows()).toEqual([["Main block", UNSAVED, REASONS.mayBeReload, false]]);
  });
});
