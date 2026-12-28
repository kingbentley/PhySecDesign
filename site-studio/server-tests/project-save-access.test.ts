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
    void page.queue.lookAgain();
    await settled();
    expect([page.reading.count, page.header()]).toEqual([2, [SAVED, 0]]);
    void page.queue.lookAgain();
    await settled();
    expect(page.reading.count).toBe(2);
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

/**
 * A saver of one building with one floor, whose requests wait in `sent`; `role.may` is whether the person may edit.
 * `reading.answer` is what a reading of the project answers; `stored(name)` has it find the floor named so.
 */
function saverWith() {
  const [project, building, floor] = [uuid(), uuid(), uuid()];
  const role = { may: true };
  const sent: { body: { changes: [{ action: string; item: string; id: string; name: string; version?: number }] }; answer: (reply: unknown) => Promise<void> }[] = [];
  const roles: unknown[] = [];
  let shown: (Row & { named: { name: string } })[] = [];
  const contents = () => ({ id: project, serverTime: "2026-12-23T12:00:00.000Z", buildings: [{ id: building, version: 3, name: named("Building A") }], floors: [{ id: floor, version: 2, name: named("Ground floor"), buildingId: building }] });
  const reading = { answer: { kind: "failed" } as unknown };
  const clock = { off: false };
  const stored = (name: string, version = 3, role = "editor") => { reading.answer = { kind: "found", project: { ...contents(), role, floors: [{ id: floor, version, name: named(name), buildingId: building }] } }; };
  const saver = createItemSaver({
    contents: contents(),
    accountId: "account-1",
    mayEdit: () => role.may,
    onSaved: () => undefined,
    onRole: (next: unknown) => void roles.push(next),
    onStates: (states: typeof shown) => void (shown = states),
    look: async () => reading.answer,
    later: () => undefined,
    clock: { now: () => (clock.off ? null : Date.parse("2026-12-23T12:00:00.000Z")), guess: () => Date.parse("2026-12-23T12:00:00.000Z"), set: () => undefined },
    ask: (body: (typeof sent)[number]["body"]) => new Promise((resolve) => void sent.push({ body, answer: async (reply) => { resolve(reply); await settled(); } })),
  } as never);
  const saved = (n: number) => {
    const [change] = sent[n]!.body.changes;
    const item = { id: change.id, version: (change.version ?? 0) + 1, name: named(change.name), ...(change.item === "floor" ? { buildingId: building } : {}) };
    return sent[n]!.answer({ status: 200, body: { buildings: change.item === "building" ? [item] : [], floors: change.item === "floor" ? [item] : [], items: [], deleted: [] } });
  };
  const failed = (work: Promise<unknown>) => work.then(() => "saved", (error: Error) => error.message);
  return { saver, sent, role, roles, saved, failed, building, floor, reading, clock, stored, marked: () => shown.map(({ marked }) => Boolean(marked)), rows: () => shown.map(({ named: { name }, state, reason, again }) => [name, state, reason, Boolean(again)]) };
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
    page.saver.formClosed();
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

  /** A floor's name refused for the role, which is then given back and "Save again" pressed. */
  async function sentAgain(add = false) {
    const page = saverWith();
    page.role.may = false;
    await page.failed(add ? page.saver.addFloor(page.building, "Basement") : page.saver.renameFloor(page.floor, "Lobby"));
    page.role.may = true;
    page.stored("Ground floor", 2);
    void page.saver.sendAgain();
    await settled();
    return page;
  }

  it("answered nothing after Save again, and not found by the reading, is marked again and never gone", async () => {
    for (const add of [false, true]) {
      const page = await sentAgain(add);
      await page.sent[0]!.answer(NO_ANSWER);
      await settled();
      expect(page.rows(), String(add)).toEqual([[add ? "Basement" : "Lobby", UNSAVED, REASONS.access, true]]);
    }
  });

  it("refused by Save again before the store looked may be sent again", async () => {
    for (const code of ["two_step_setup_required", "account_changed", "not_signed_in"] as const) {
      const page = await sentAgain();
      await page.sent[0]!.answer(refusal(code));
      expect(page.rows(), code).toEqual([["Lobby", UNSAVED, REASONS.access, true]]);
      void page.saver.sendAgain();
      await settled();
      await page.saved(1);
      expect(page.rows(), code).toEqual([]);
    }
  });

  it("is listed and may be sent when the session ends while another is being sent", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.addFloor(page.building, "Basement"));
    page.saver.formClosed();
    await page.failed(page.saver.addFloor(page.building, "Attic"));
    page.role.may = true;
    void page.saver.sendAgain();
    await settled();
    await page.sent[0]!.answer(refusal("not_signed_in"));
    await page.sent[1]!.answer(refusal("not_signed_in"));
    expect(page.rows().map(([name, , reason, again]) => [name, reason, again]).toSorted()).toEqual([["Attic", REASONS.access, true], ["Basement", REASONS.access, true]]);
  });

  /** A floor's addition or rename without an answer. */
  async function unanswered(add = false) {
    const page = saverWith();
    const asked = page.failed(add ? page.saver.addFloor(page.building, "AAA") : page.saver.renameFloor(page.floor, "AAA"));
    await settled();
    await page.sent[0]!.answer(NO_ANSWER);
    await asked;
    return page;
  }

  it("without an answer as the form closes for the lost role stays listed, and marked once it is found not made, also when the role is back by then", async () => {
    for (const add of [false, true]) {
      const page = await unanswered(add);
      page.role.may = false;
      page.saver.resume();
      page.saver.formClosed();
      await settled();
      expect([page.rows(), page.marked()], String(add)).toEqual([[["AAA", UNSAVED, REASONS.mayBeAccess, false]], [true]]);
      page.role.may = true;
      page.stored("Ground floor", 2);
      page.saver.resume();
      await settled();
      expect(page.rows(), String(add)).toEqual([["AAA", UNSAVED, REASONS.access, true]]);
    }
  });

  it("of a form closed by an Editor, found not made, leaves the list as before (E01-REQ-55)", async () => {
    const page = await unanswered();
    page.stored("Ground floor", 2);
    page.saver.formClosed();
    await settled();
    expect(page.rows()).toEqual([]);
  });

  it("of a form closed for the lost role that the look finds not made is listed as not saved", async () => {
    const page = await unanswered();
    page.role.may = false;
    page.stored("Ground floor", 2, "viewer");
    page.saver.formClosed();
    await settled();
    expect(page.rows()).toEqual([["AAA", UNSAVED, REASONS.access, true]]);
  });

  it("typed over a rename without an answer is the item's row, waits for that one, and goes on the version it made", async () => {
    const page = await unanswered();
    const second = page.failed(page.saver.renameFloor(page.floor, "BBB"));
    await settled();
    await page.sent[1]!.answer(refusal("access_changed"));
    await second;
    expect(page.rows(), "the item's row shows the later name").toEqual([["BBB", UNSAVED, REASONS.access, false]]);
    // Not while the first may still be settled.
    await page.saver.sendAgain();
    expect(page.sent).toHaveLength(2);
    page.stored("AAA");
    page.saver.formClosed();
    await settled();
    expect(page.rows()).toEqual([["BBB", UNSAVED, REASONS.access, true]]);
    void page.saver.sendAgain();
    await settled();
    expect(page.sent[2]!.body.changes[0]).toMatchObject({ name: "BBB", version: 3 });
  });

  it("typed later is not replaced by the earlier one that a look finds not made", async () => {
    const page = await unanswered();
    const second = page.failed(page.saver.renameFloor(page.floor, "BBB"));
    await settled();
    await page.sent[1]!.answer(refusal("access_changed"));
    await second;
    page.role.may = false;
    page.stored("Ground floor", 2, "viewer");
    page.saver.formClosed();
    await settled();
    expect(page.rows()).toEqual([["BBB", UNSAVED, REASONS.access, true]]);
    page.role.may = true;
    void page.saver.sendAgain();
    await settled();
    expect(page.sent[2]!.body.changes[0]).toMatchObject({ name: "BBB", version: 2 });
  });

  it("typed over one without an answer, by a person who is no member any more, is marked and the page is told", async () => {
    for (const add of [false, true]) {
      const page = await unanswered(add);
      page.reading.answer = { kind: "notFound", message: "" };
      const second = page.failed(add ? page.saver.addFloor(page.building, "BBB") : page.saver.renameFloor(page.floor, "BBB"));
      await settled();
      await page.sent[1]!.answer(refusal("project_not_found"));
      expect(await second).toBe("not saved: access changed");
      expect(page.roles, String(add)).toContain(null);
      // The name typed last takes the first one's place, and waits while that one's request is open.
      expect(page.rows().map(([name, , , again]) => [name, again]), String(add)).toEqual([["BBB", false]]);
    }
  });

  it("goes when the form's next name takes its place and that one is refused as changed by someone else: the form says it", async () => {
    const page = await unanswered();
    const second = page.failed(page.saver.renameFloor(page.floor, "BBB"));
    await settled();
    await page.sent[1]!.answer(refusal("access_changed"));
    await second;
    page.stored("Theirs", 4);
    page.saver.formClosed();
    await settled();
    expect(await page.failed(page.saver.renameFloor(page.floor, "CCC"))).toBe("not saved: someone else changed this. Reload the page to see the latest.");
    expect([page.rows(), page.sent.length]).toEqual([[], 2]);
  });

  it("kept in the list as someone else has named the floor meanwhile, says so when it is found not saved", async () => {
    const page = await unanswered();
    page.role.may = false;
    page.saver.resume();
    page.saver.formClosed();
    await settled();
    page.role.may = true;
    page.stored("Theirs", 3);
    page.saver.resume();
    await settled();
    expect(page.rows()).toEqual([["AAA", UNSAVED, REASONS.changed, false]]);
  });

  it("sent by Save again and refused after the form has asked for another name is not marked over that one", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.renameFloor(page.floor, "Lobby"));
    page.role.may = true;
    void page.saver.sendAgain();
    await settled();
    const next = page.failed(page.saver.renameFloor(page.floor, "Hall"));
    await settled();
    await page.sent[0]!.answer(refusal("access_changed"));
    await page.saved(1);
    expect([await next !== "", page.rows()]).toEqual([true, []]);
  });

  it("typed over one without an answer stays listed as the role goes, however the sending again is answered, and is offered once the first is found not made", async () => {
    for (const answer of [NO_ANSWER, refusal("two_step_setup_required"), refusal("not_signed_in")]) {
      const page = await unanswered();
      const second = page.failed(page.saver.renameFloor(page.floor, "BBB"));
      await settled();
      await page.sent[1]!.answer(answer);
      await second;
      page.role.may = false;
      page.saver.resume();
      page.saver.formClosed();
      await settled();
      expect(page.rows()).toEqual([["BBB", UNSAVED, REASONS.access, false]]);
      page.stored("Ground floor", 2, "viewer");
      page.saver.resume();
      await settled();
      expect(page.rows()).toEqual([["BBB", UNSAVED, REASONS.access, true]]);
    }
  });

  it("typed over one without an answer and given up by an Editor who closes the form leaves that one to be looked for", async () => {
    const page = await unanswered();
    const second = page.failed(page.saver.renameFloor(page.floor, "BBB"));
    await settled();
    await page.sent[1]!.answer(NO_ANSWER);
    await second;
    expect(page.rows().map(([name]) => name)).toEqual(["BBB"]);
    page.saver.formClosed();
    await settled();
    expect(page.rows().map(([name]) => name)).toEqual(["AAA"]);
    page.stored("Ground floor", 2);
    page.saver.resume();
    page.saver.formClosed();
    await settled();
    // Found not made, for an Editor whose form is closed: gone, as ever (E01-REQ-55).
    expect(page.rows()).toEqual([]);
  });

  it("of a floor added earlier stays when another floor is added in a form opened since", async () => {
    const page = await unanswered(true);
    page.role.may = false;
    page.saver.resume();
    page.saver.formClosed();
    await settled();
    page.role.may = true;
    page.saver.resume();
    await settled();
    page.stored("Ground floor", 2);
    const next = page.failed(page.saver.addFloor(page.building, "CCC"));
    await settled();
    await page.saved(1);
    await next;
    expect(page.rows()).toEqual([["AAA", UNSAVED, REASONS.access, true]]);
  });

  it("refused for access after someone else named the floor is listed with that line, and not offered", async () => {
    for (const name of ["AAA", "BBB"]) {
      const page = await unanswered();
      page.stored("Theirs", 3, "viewer");
      const second = page.failed(page.saver.renameFloor(page.floor, name));
      await settled();
      await page.sent[1]!.answer(refusal("access_changed"));
      await second;
      expect(page.rows(), name).toEqual([[name, UNSAVED, REASONS.changed, false]]);
    }
  });

  it("sent by Save again with its reply lost while the form asks for another is looked for, so the next goes on the version it made", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.renameFloor(page.floor, "BBB"));
    page.role.may = true;
    void page.saver.sendAgain();
    await settled();
    const next = page.failed(page.saver.renameFloor(page.floor, "CCC"));
    await settled();
    page.stored("BBB", 3);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.sent[1]!.answer(refused("item_changed", { current: [] }));
    await next;
    void page.saver.renameFloor(page.floor, "DDD").catch(() => undefined);
    await settled();
    expect(page.sent[2]!.body.changes[0]).toMatchObject({ name: "DDD", version: 3 });
  });

  it("asked for again by the same name by one who is no member, with the project not readable, is said as what may have been saved", async () => {
    const page = await unanswered();
    page.reading.answer = { kind: "notFound", message: "" };
    const again = page.failed(page.saver.renameFloor(page.floor, "AAA"));
    await settled();
    await page.sent[1]!.answer(refusal("project_not_found"));
    expect(await again).toBe(REASONS.mayBeInForm);
    expect([page.rows(), page.marked()]).toEqual([[["AAA", UNSAVED, REASONS.mayBeAccess, false]], [true]]);
  });

  it("sends no more by Save again once the role has gone, also when it is back before the one on its way is answered", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.addFloor(page.building, "Basement"));
    page.saver.formClosed();
    await page.failed(page.saver.addFloor(page.building, "Attic"));
    page.saver.formClosed();
    page.role.may = true;
    void page.saver.sendAgain();
    await settled();
    page.role.may = false;
    page.saver.resume();
    page.role.may = true;
    page.saver.resume();
    await page.saved(0);
    expect([page.sent.length, page.rows()]).toEqual([1, [["Attic", UNSAVED, REASONS.access, true]]]);
  });

  it("the person's save that was still asking for the time as the role went and came back is not sent", async () => {
    const page = saverWith();
    page.clock.off = true;
    let read: () => void = () => undefined;
    page.reading.answer = new Promise((resolve) => void (read = () => resolve({ kind: "failed" })));
    const renaming = page.failed(page.saver.renameFloor(page.floor, "Lobby"));
    await settled();
    page.role.may = false;
    page.saver.resume();
    page.role.may = true;
    page.saver.resume();
    page.clock.off = false;
    read();
    expect(await renaming).toBe("not saved: access changed");
    expect([page.sent.length, page.rows()]).toEqual([0, [["Lobby", UNSAVED, REASONS.access, true]]]);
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

const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const RUNS = 300;

describe("names of a building's floors at random, as the role goes and comes (INV-2, E03-REQ-11, 12)", () => {
  type Change = { action: "add" | "rename"; item: string; id: string; name: string; version?: number; buildingId?: string };

  /**
   * One person renames and adds floors through forms, against a store that does what the server does with them. Every reply
   * and reading waits until the run lets it come. No name that was listed as held is sent unless the person chooses it, and
   * none leaves the list unless the store has had it or the person typed another of that floor.
   */
  async function run(seed: number) {
    const random = randomFrom(seed);
    const [project, building, floor] = [uuid(), uuid(), uuid()];
    const store = new Map<string, { version: number; name: string }>([[floor, { version: 1, name: "Ground floor" }]]);
    const hadName = new Set<string>();
    let [role, clockOff] = [true, false];
    const requests: { change: Change; answer: (reply: unknown) => void }[] = [];
    const readings: ((read: unknown) => void)[] = [];
    let putOff: (() => void)[] = [];
    let rows: { id: string; state: string; reason?: string; named: { name: string }; marked?: boolean; again?: boolean }[] = [];
    /** Names listed as held, by name, with the floor each is of; and those the person has chosen to send. */
    const kept = new Map<string, string>();
    /** The name typed last for each floor. */
    const latest = new Map<string, string>();
    /** The names asked for through the one form that adds a floor, where each takes the place of the one before. */
    const added = new Set<string>();
    /** Those of the form that is open: once it closes, another floor added there is another item. */
    const inForm = new Set<string>();
    const chosen = new Set<string>();
    const problems: string[] = [];
    /** What the run did, for the message of a failure. */
    const log: unknown[] = [];
    const floors = () => [...store].map(([id, { version, name }]) => ({ id, version, name: named(name), buildingId: building }));
    const contents = () => ({ id: project, serverTime: "2026-12-23T12:00:00.000Z", buildings: [{ id: building, version: 1, name: named("Building A") }], floors: floors() });
    const saver = createItemSaver({
      contents: contents(),
      accountId: "account-1",
      mayEdit: () => role,
      onSaved: () => undefined,
      onStates: (states: typeof rows) => void (rows = states),
      look: () => new Promise((resolve) => void readings.push(resolve)),
      later: (callback: () => void) => void putOff.push(callback),
      clock: { now: () => (clockOff ? null : Date.parse("2026-12-23T12:00:00.000Z")), guess: () => Date.parse("2026-12-23T12:00:00.000Z"), set: () => void (clockOff = false) },
      ask: (body: { changes: [Change] }) => new Promise((resolve) => {
        const [change] = body.changes;
        if (kept.has(change.name) && !chosen.has(change.name)) problems.push(`"${change.name}" was held and was sent without being chosen`);
        log.push(["ask", change.name, change.version]); requests.push({ change, answer: resolve });
      }),
    } as never);
    const found = () => ({ kind: "found", project: { ...contents(), role: role ? "editor" : "viewer" } });
    const apply = (change: Change) => {
      const now = store.get(change.id);
      if (change.action === "add" ? now : now?.version !== change.version) return refused(change.action === "add" ? "item_exists" : "item_changed", { current: [] });
      store.set(change.id, { version: (change.version ?? 0) + 1, name: change.name });
      hadName.add(change.name);
      return { status: 200, body: { buildings: [], floors: floors().filter(({ id }) => id === change.id), items: [], deleted: [] } };
    };
    const reply = () => {
      const { change, answer } = requests.shift()!;
      const how = random(); log.push(["reply", change.name, role, how]);
      if (!role) return answer(refusal("access_changed"));
      if (how < 0.5) return answer(apply(change));
      if (how < 0.7) { if (random() < 0.5) apply(change); return answer(NO_ANSWER); }
      return answer(refusal(how < 0.8 ? "access_changed" : how < 0.9 ? "two_step_setup_required" : "account_changed"));
    };
    const read = () => readings.shift()!(random() < 0.65 ? found() : { kind: "failed" });
    /** A form's name is being saved: the form takes no other meanwhile. */
    let isSaving = false;
    /** Whether the page still has to close its form, as the person may no longer edit. */
    let owes = false;
    /** The floor's version as a held name of it was typed, while that name must stay listed; and as one was last typed. */
    let [keptItem, typedAt, typed] = [0, 1, 0];
    let wasMarked = new Set<string>();
    const type = () => {
      const name = `Name ${(typed += 1)}`;
      const id = random() < 0.6 ? floor : null;
      chosen.add(name);
      // The name typed takes the place of those held of the same floor.
      if (id) {
        latest.set(id, name); keptItem = 0; typedAt = store.get(floor)!.version;
        for (const [old, of] of kept) if (of === id) kept.delete(old);
      } else {
        for (const old of inForm) kept.delete(old);
        added.add(name); inForm.add(name);
      }
      isSaving = true; log.push(["type", name, id ? "rename" : "add"]);
      void (id ? saver.renameFloor(id, name) : saver.addFloor(building, name)).catch(() => undefined).finally(() => void (isSaving = false));
    };
    const check = async (step: number | string) => {
      await settled();
      if (owes && !isSaving) {
        owes = false;
        if (!role) {
          saver.formClosed();
          inForm.clear();
          await settled();
        }
      }
      const failed = (what: string) => `seed ${seed}, step ${step}: ${what} ${JSON.stringify(log.slice(-16))}`;
      // What is newly held is not chosen any more: only "Save again" chooses it, or typing it anew.
      for (const row of rows) if (row.marked && !wasMarked.has(row.named.name)) chosen.delete(row.named.name);
      wasMarked = new Set(rows.filter((row) => row.marked).map((row) => row.named.name));
      for (const row of rows) {
        const isOld = added.has(row.named.name) ? inForm.has(row.named.name) && row.named.name !== [...inForm].at(-1) : (latest.get(row.id) ?? row.named.name) !== row.named.name;
        if (row.marked && !isOld) kept.set(row.named.name, row.id);
      }
      for (const row of rows) {
        const isSaved = [...store.values()].some(({ name }) => name === row.named.name);
        expect(isSaved && Boolean(row.reason?.startsWith("not saved:")), failed(`"${row.named.name}" is saved and listed as ${row.reason}`)).toBe(false);
      }
      // A floor with a held name stays listed until the store's version of it moves on.
      if (keptItem && store.get(floor)!.version !== keptItem) keptItem = 0;
      expect(Boolean(keptItem) && !rows.some((row) => row.id === floor), failed("the floor left the list")).toBe(false);
      if (rows.some((row) => row.id === floor && row.marked && row.named.name === latest.get(floor))) keptItem = store.get(floor)!.version === typedAt ? typedAt : 0;
      const listed = new Set(rows.map(({ named: { name } }) => name));
      for (const [name] of kept) if (hadName.has(name)) kept.delete(name);
      expect(problems, failed("sent")).toEqual([]);
      expect([...kept.keys()].filter((name) => !listed.has(name)), failed("left the list unsaved")).toEqual([]);
    };
    for (let step = 0; step < 80; step += 1) {
      const what = random();
      if (what < 0.25 && requests.length > 0) reply();
      else if (what < 0.4 && readings.length > 0) read();
      else if (what < 0.45) { const now = putOff; putOff = []; for (const callback of now) callback(); }
      else if (what < 0.55) { role = !role; log.push(["role", role]); if (!role) for (const row of rows as any[]) if (row.marked) chosen.delete(row.named.name); saver.resume(); if (!role) owes = true; }
      else if (what < 0.6) clockOff = true;
      else if (what < 0.68 && !isSaving) { saver.formClosed(); inForm.clear(); }
      else if (what < 0.8) { for (const row of rows) if (row.again && role) chosen.add(row.named.name); log.push(["SAVE AGAIN"]); void saver.sendAgain(); }
      else if (what < 0.85) saver.resume();
      else if (role && !isSaving) type();
      await check(step);
    }
    // Everything answers from here on.
    role = true;
    saver.resume();
    for (let turn = 0; turn < 200; turn += 1) {
      if (requests.length > 0) { const { change, answer } = requests.shift()!; answer(apply(change)); }
      else if (readings.length > 0) readings.shift()!(found());
      else if (putOff.length > 0) { const now = putOff; putOff = []; for (const callback of now) callback(); }
      else break;
      await check(`end ${turn}`);
    }
    // With nothing on its way, nothing is said to be.
    expect(rows.filter(({ state }) => state === SAVING), `seed ${seed}: saving for ever`).toEqual([]);
  }

  it("300 runs of 80 steps: nothing held is sent unless chosen, nothing unsaved leaves the list and no line says of a saved name that it is not", async () => {
    for (let seed = 1; seed <= RUNS; seed += 1) await run(seed);
  }, 600_000);
});
