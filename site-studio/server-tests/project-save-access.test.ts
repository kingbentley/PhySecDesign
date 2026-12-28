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
  let shown: (Row & { named: { name: string; form?: { key: string; kind: string; id?: string; buildingId?: string } } })[] = [];
  const contents = () => ({ id: project, serverTime: "2026-12-23T12:00:00.000Z", buildings: [{ id: building, version: 3, name: named("Building A") }], floors: [{ id: floor, version: 2, name: named("Ground floor"), buildingId: building }] });
  /** `waiting`, once set, holds each reading until the test answers it. */
  const reading = { answer: { kind: "failed" } as unknown, waiting: null as ((read: unknown) => void)[] | null };
  const clock = { off: false };
  const stored = (name: string, version = 3, role = "editor", more: { id: string; version: number; name: string }[] = []) => {
    const floors = [{ id: floor, version, name }, ...more].map((one) => ({ ...one, name: named(one.name), buildingId: building }));
    reading.answer = { kind: "found", project: { ...contents(), role, floors } };
  };
  const saver = createItemSaver({
    contents: contents(),
    accountId: "account-1",
    mayEdit: () => role.may,
    onSaved: () => undefined,
    onRole: (next: unknown) => void roles.push(next),
    onStates: (states: typeof shown) => void (shown = states),
    look: () => (reading.waiting ? new Promise((resolve) => void reading.waiting!.push(resolve)) : Promise.resolve(reading.answer)),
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
  return { saver, sent, role, roles, saved, failed, building, floor, reading, clock, stored, forms: () => shown.map(({ named }) => named.form), marked: () => shown.map(({ marked }) => Boolean(marked)), rows: () => shown.map(({ named: { name }, state, reason, again }) => [name, state, reason, Boolean(again)]) };
}

describe("a name of a building or a floor refused for access", () => {
  it("is listed with no Save again and saved by its form alone, which its row opens once the person may edit again (E03-REQ-13, 37)", async () => {
    for (const code of ["access_changed", "project_not_found"] as const) {
      const page = saverWith();
      const renaming = page.failed(page.saver.renameFloor(page.floor, "Lobby"));
      await settled();
      await page.sent[0]!.answer(refusal(code));
      expect(await renaming).toBe("not saved: access changed");
      expect([page.rows(), page.roles], code).toEqual([[["Lobby", UNSAVED, REASONS.accessInForm, false]], [null]]);
      page.role.may = false;
      page.saver.resume();
      // For a Viewer, choosing the row goes to the floor as ever.
      expect([page.rows(), page.forms()], code).toEqual([[["Lobby", UNSAVED, REASONS.access, false]], [undefined]]);
      page.role.may = true;
      page.saver.resume();
      page.saver.tryNow();
      await settled();
      expect([page.sent.length, page.forms()], code).toEqual([1, [{ key: `rename ${page.floor}`, name: "Lobby", kind: "floor", id: page.floor, buildingId: page.building }]]);
      page.saver.reopen(page.forms()[0]!.key);
      expect([page.sent.length, page.rows().length], code).toEqual([1, 1]);
      void page.saver.renameFloor(page.floor, "Lobby");
      await settled();
      expect(page.rows(), code).toEqual([["Lobby", SAVING, undefined, false]]);
      expect(page.sent[1]!.body.changes[0]).toMatchObject({ action: "rename", id: page.floor, version: 2, name: "Lobby" });
    }
  });

  it("asked for by a form after the role has gone is listed too, and an addition is a form for a new one in its place", async () => {
    const page = saverWith();
    page.role.may = false;
    expect(await page.failed(page.saver.addFloor(page.building, "Basement"))).toBe("not saved: access changed");
    page.saver.formClosed();
    expect(await page.failed(page.saver.addBuilding("Annex"))).toBe("not saved: access changed");
    page.role.may = true;
    page.saver.resume();
    expect([page.sent.length, page.rows().map(([name, , reason]) => [name, reason]), page.forms().map((form) => [form?.kind, form?.id, form?.buildingId])]).toEqual([
      0, [["Basement", REASONS.accessInForm], ["Annex", REASONS.accessInForm]], [["newFloor", undefined, page.building], ["newBuilding", undefined, undefined]],
    ]);
  });

  it("stays listed while its form is open: closed for a lost role or for another, it is still there, and only one who may edit and cancels gives it up", async () => {
    for (const add of [false, true]) {
      const page = saverWith();
      page.role.may = false;
      await page.failed(add ? page.saver.addFloor(page.building, "Basement") : page.saver.renameFloor(page.floor, "Basement"));
      page.saver.formClosed();
      page.role.may = true;
      page.saver.resume();
      const open = () => page.saver.reopen(page.forms()[0]!.key);
      open();
      // Another row chosen, or another form.
      page.saver.formClosed();
      expect(page.rows().map(([name]) => name), String(add)).toEqual(["Basement"]);
      open();
      page.role.may = false;
      page.saver.resume();
      page.saver.discard();
      page.saver.formClosed();
      expect(page.rows().map(([name]) => name), String(add)).toEqual(["Basement"]);
      page.role.may = true;
      page.saver.resume();
      open();
      page.saver.discard();
      expect(page.rows(), String(add)).toEqual([]);
    }
  });

  it("is replaced by what its form saves, also a new one in place of an addition", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.addFloor(page.building, "Basement"));
    page.saver.formClosed();
    page.role.may = true;
    page.saver.resume();
    page.saver.reopen(page.forms()[0]!.key);
    const adding = page.failed(page.saver.addFloor(page.building, "Cellar"));
    await settled();
    expect(page.rows().map(([name]) => name)).toEqual(["Cellar"]);
    await page.saved(0);
    expect([await adding !== "", page.rows()]).toEqual([true, []]);
  });

  it("is offered no form while the request for it, or the addition it was typed over, has no answer", async () => {
    for (const over of [false, true]) {
      const page = saverWith();
      const asked = page.failed(page.saver.addFloor(page.building, "AAA"));
      await settled();
      await page.sent[0]!.answer(NO_ANSWER);
      await asked;
      if (over) {
        const second = page.failed(page.saver.addFloor(page.building, "BBB"));
        await settled();
        await page.sent[1]!.answer(refusal("access_changed"));
        await second;
      } else {
        page.role.may = false;
        page.saver.resume();
        page.role.may = true;
      }
      page.saver.resume();
      expect([page.rows().map(([name]) => name), page.marked(), page.forms()], String(over)).toEqual([[over ? "BBB" : "AAA"], [true], [undefined]]);
    }
  });

  it("asked for twice over in two forms, both looked for and the readings answered in the other order, is not left on its way", async () => {
    const page = saverWith();
    page.reading.waiting = [];
    const answer = async (n: number) => {
      page.reading.waiting![n]!(page.reading.answer);
      await settled();
    };
    const first = page.failed(page.saver.addFloor(page.building, "N1"));
    await settled();
    await page.sent[0]!.answer(NO_ANSWER);
    await first;
    const second = page.failed(page.saver.addFloor(page.building, "N2"));
    await settled();
    await page.saved(1);
    await page.sent[2]!.answer(NO_ANSWER);
    await second;
    const id = page.sent[0]!.body.changes[0].id;
    page.saver.formClosed();
    await settled();
    const third = page.failed(page.saver.renameFloor(id, "N3"));
    await settled();
    await page.sent[3]!.answer(NO_ANSWER);
    await third;
    page.saver.formClosed();
    await settled();
    // Neither of the later two arrived.
    page.stored("Ground floor", 2, "editor", [{ id, version: 1, name: "N1" }]);
    // The name asked for last goes by its own look, though the earlier one of the floor is still looked for.
    await answer(1);
    expect(page.rows()).toEqual([]);
    await answer(0);
    expect(page.rows()).toEqual([]);
  });

  it("asked for again in a new form, by the same name, while the first is looked for, goes once that is found not made", async () => {
    const page = await unanswered(true);
    page.saver.formClosed();
    await settled();
    expect(await page.failed(page.saver.addFloor(page.building, "AAA"))).not.toBe("saved");
    page.stored("Ground floor", 2);
    page.saver.resume();
    await settled();
    expect(page.rows()).toEqual([]);
  });

  it("that is the name the item has goes once the reading shows it, and not as access was what refused it", async () => {
    const page = await unanswered();
    const back = page.failed(page.saver.renameFloor(page.floor, "Ground floor"));
    await settled();
    page.stored("Ground floor", 2, "viewer");
    page.role.may = false;
    await page.sent[1]!.answer(refusal("access_changed"));
    await back;
    await settled();
    expect(page.rows()).toEqual([]);
  });

  it("of an addition, chosen while the form that asked for it is still open, goes with that form's Cancel and with its Save", async () => {
    for (const how of ["cancel", "save"]) {
      const page = saverWith();
      const adding = page.failed(page.saver.addFloor(page.building, "Basement"));
      await settled();
      await page.sent[0]!.answer(refusal("access_changed"));
      await adding;
      page.saver.resume();
      page.saver.reopen(page.forms()[0]!.key);
      if (how === "cancel") page.saver.discard();
      else {
        const saving = page.failed(page.saver.addFloor(page.building, "Basement"));
        await settled();
        await page.saved(1);
        await saving;
      }
      expect(page.rows(), how).toEqual([]);
    }
  });

  /** A floor's name, "Lobby", held since the role was lost, with its form opened now that the role is back. */
  async function chosen() {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.renameFloor(page.floor, "Lobby"));
    page.saver.formClosed();
    page.role.may = true;
    page.saver.resume();
    page.saver.reopen(page.forms()[0]!.key);
    return page;
  }
  const stillHeld = [["Lobby", UNSAVED, REASONS.accessInForm, false]];

  it("stays listed as another name from its form is refused, or has no answer and is then not made; Cancel still gives it up", async () => {
    for (const answer of [refused("item_changed", { current: [] }), refused("item_name_taken"), refusal("two_step_setup_required"), refusal("not_signed_in"), NO_ANSWER]) {
      const page = await chosen();
      const saving = page.failed(page.saver.renameFloor(page.floor, "Hall"));
      await settled();
      await page.sent[0]!.answer(answer);
      await saving;
      if (answer === NO_ANSWER) {
        expect(page.rows().map(([name]) => name)).toEqual(["Hall"]);
        page.stored("Ground floor", 2);
        page.saver.formClosed();
        await settled();
      }
      expect(page.rows(), JSON.stringify(answer)).toEqual(stillHeld);
      if (answer !== NO_ANSWER) {
        page.saver.discard();
        expect(page.rows(), JSON.stringify(answer)).toEqual([]);
      }
    }
  });

  it("goes once another name from its form is saved, also where only a later look shows that", async () => {
    for (const lost of [false, true]) {
      const page = await chosen();
      const saving = page.failed(page.saver.renameFloor(page.floor, "Hall"));
      await settled();
      if (lost) {
        await page.sent[0]!.answer(NO_ANSWER);
        await saving;
        page.stored("Hall", 3);
        page.saver.formClosed();
        await settled();
      } else await page.saved(0);
      expect(page.rows(), String(lost)).toEqual([]);
    }
  });

  it("stays listed where the form says that someone else changed the item, which a look found while the form was open", async () => {
    const page = saverWith();
    page.reading.waiting = [];
    const first = page.failed(page.saver.addFloor(page.building, "AAA"));
    await settled();
    await page.sent[0]!.answer(NO_ANSWER);
    await first;
    const second = page.failed(page.saver.addFloor(page.building, "BBB"));
    await settled();
    await page.saved(1);
    await page.sent[2]!.answer(NO_ANSWER);
    await second;
    const id = page.sent[0]!.body.changes[0].id;
    page.saver.formClosed();
    await settled();
    const third = page.failed(page.saver.renameFloor(id, "CCC"));
    await settled();
    await page.sent[3]!.answer(refusal("access_changed"));
    await third;
    page.saver.resume();
    page.saver.reopen(page.forms()[0]!.key);
    page.stored("Ground floor", 2, "editor", [{ id, version: 5, name: "Theirs" }]);
    page.reading.waiting[0]!(page.reading.answer);
    await settled();
    expect(await page.failed(page.saver.renameFloor(id, "CCC"))).toContain("someone else changed this");
    expect(page.rows().map(([name]) => name)).toEqual(["CCC"]);
  });

  it("of a building is saved also where its floor has been deleted by the time it is found", async () => {
    const page = saverWith();
    const adding = page.failed(page.saver.addBuilding("Annex"));
    await settled();
    await page.saved(0);
    expect(await adding).toBe("saved");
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

  /** The role goes and the form closes; then it is back. */
  async function lostAndBack(page: ReturnType<typeof saverWith>) {
    page.role.may = false;
    page.saver.resume();
    page.saver.formClosed();
    await settled();
    page.role.may = true;
    page.saver.resume();
    await settled();
  }

  it("without an answer as the form closes for the lost role may have been saved, with no form until a reading has settled it", async () => {
    for (const add of [false, true]) {
      const page = await unanswered(add);
      page.role.may = false;
      page.saver.resume();
      page.saver.formClosed();
      await settled();
      expect([page.rows(), page.marked(), page.forms()], String(add)).toEqual([[["AAA", UNSAVED, REASONS.mayBeAccess, false]], [true], [undefined]]);
      page.role.may = true;
      page.stored("Ground floor", 2);
      page.saver.resume();
      await settled();
      expect([page.rows(), page.forms()[0]?.kind], String(add)).toEqual([[["AAA", UNSAVED, REASONS.accessInForm, false]], add ? "newFloor" : "floor"]);
    }
  });

  it("of a form closed by an Editor, found not made, leaves the list as before (E01-REQ-55)", async () => {
    const page = await unanswered();
    page.stored("Ground floor", 2);
    page.saver.formClosed();
    await settled();
    expect(page.rows()).toEqual([]);
  });

  it("typed over a rename without an answer is the item's row, and its form saves on the version the earlier one turns out to have made", async () => {
    const page = await unanswered();
    const second = page.failed(page.saver.renameFloor(page.floor, "BBB"));
    await settled();
    await page.sent[1]!.answer(refusal("access_changed"));
    await second;
    expect(page.rows()).toEqual([["BBB", UNSAVED, REASONS.accessInForm, false]]);
    page.stored("AAA");
    page.saver.formClosed();
    await settled();
    expect([page.rows(), page.forms()[0]?.kind]).toEqual([[["BBB", UNSAVED, REASONS.accessInForm, false]], "floor"]);
    page.saver.reopen(page.forms()[0]!.key);
    void page.saver.renameFloor(page.floor, "BBB");
    await settled();
    expect(page.sent[2]!.body.changes[0]).toMatchObject({ name: "BBB", version: 3 });
  });

  it("typed over an addition that turns out to have been made opens the rename form of that floor, so no second one is made", async () => {
    const page = await unanswered(true);
    const second = page.failed(page.saver.addFloor(page.building, "BBB"));
    await settled();
    await page.sent[1]!.answer(refusal("access_changed"));
    await second;
    const id = page.sent[0]!.body.changes[0].id;
    page.stored("Ground floor", 2, "editor", [{ id, version: 1, name: "AAA" }]);
    await lostAndBack(page);
    page.saver.resume();
    await settled();
    expect([page.rows().map(([name]) => name), page.forms().map((form) => [form?.kind, form?.id])]).toEqual([["BBB"], [["floor", id]]]);
    expect(page.sent).toHaveLength(2);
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
      expect(page.rows().map(([name]) => name), String(add)).toEqual(["BBB"]);
      expect(page.marked()).toEqual([true]);
    }
  });

  it("stays listed as another floor is saved", async () => {
    const page = await unanswered();
    const back = page.failed(page.saver.renameFloor(page.floor, "Ground floor"));
    await settled();
    await page.sent[1]!.answer(refusal("access_changed"));
    await back;
    await lostAndBack(page);
    const attic = page.failed(page.saver.addFloor(page.building, "Attic"));
    await settled();
    await page.saved(2);
    await attic;
    expect(page.rows().map(([name]) => name)).toEqual(["Ground floor"]);
  });

  it("stays while another request for its item has no answer, and asking for the name the floor has is not then nothing to save", async () => {
    const page = await unanswered();
    const second = page.failed(page.saver.renameFloor(page.floor, "Ground floor"));
    await settled();
    await page.sent[1]!.answer(refusal("access_changed"));
    await second;
    page.saver.formClosed();
    await settled();
    expect(page.rows().map(([name]) => name)).toEqual(["Ground floor"]);
    expect(await page.failed(page.saver.renameFloor(page.floor, "Ground floor"))).not.toBe("saved");
  });

  it("typed over one without an answer, and not sent as that one still has none, says so", async () => {
    const page = await unanswered();
    const second = page.failed(page.saver.renameFloor(page.floor, "BBB"));
    await settled();
    await page.sent[1]!.answer(NO_ANSWER);
    await second;
    expect(page.rows()).toEqual([["BBB", UNSAVED, REASONS.earlierUnconfirmed, false]]);
    // An Editor who closes the form gives it up, and the one without an answer is looked for.
    page.saver.formClosed();
    await settled();
    expect(page.rows().map(([name]) => name)).toEqual(["AAA"]);
  });

  it("sent again and answered that the server is updating may have been saved", async () => {
    const page = await unanswered();
    const again = page.failed(page.saver.renameFloor(page.floor, "AAA"));
    await settled();
    await page.sent[1]!.answer(refusal("updating"));
    expect(await again).toBe(REASONS.mayBeInForm);
    expect(page.rows().map(([, , reason]) => reason)).toEqual([REASONS.mayBeInForm]);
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
    expect([page.sent.length, page.rows()]).toEqual([0, [["Lobby", UNSAVED, REASONS.accessInForm, false]]]);
  });

  it("asked for again from its kind of form, while the first request is looked for and then found not made, goes once it is saved", async () => {
    const page = saverWith();
    page.role.may = false;
    await page.failed(page.saver.addFloor(page.building, "Basement"));
    page.saver.formClosed();
    page.role.may = true;
    page.saver.resume();
    page.saver.reopen(page.forms()[0]!.key);
    const first = page.failed(page.saver.addFloor(page.building, "Basement"));
    await settled();
    await page.sent[0]!.answer(NO_ANSWER);
    await first;
    page.saver.formClosed();
    await settled();
    page.stored("Ground floor", 2);
    const second = page.failed(page.saver.addFloor(page.building, "Basement"));
    await settled();
    await page.saved(1);
    expect(await second).toBe("saved");
    expect(page.rows()).toEqual([]);
  });

  it("is not given up by the Cancel of an ordinary form that never showed it", async () => {
    const page = await chosen();
    page.role.may = false;
    page.saver.resume();
    await page.failed(page.saver.renameFloor(page.floor, "Hall"));
    page.saver.formClosed();
    page.role.may = true;
    page.saver.resume();
    // The floor's form is opened from its pencil.
    page.saver.formClosed();
    const saving = page.failed(page.saver.renameFloor(page.floor, "Foyer"));
    await settled();
    await page.sent[0]!.answer(refused("item_name_taken"));
    await saving;
    page.saver.discard();
    page.saver.formClosed();
    await settled();
    expect(page.rows().map(([name]) => name)).toEqual(["Hall"]);
  });

  it("from a form whose floor turned out to be added stays that floor's form where the rename is refused, so it adds no second one", async () => {
    const page = await unanswered(true);
    const id = page.sent[0]!.body.changes[0].id;
    const second = page.failed(page.saver.addFloor(page.building, "BBB"));
    await settled();
    await page.saved(1);
    await page.sent[2]!.answer(NO_ANSWER);
    await second;
    const third = page.failed(page.saver.addFloor(page.building, "BBB"));
    await settled();
    await page.sent[3]!.answer(refused("item_changed", { current: [] }));
    await third;
    void page.failed(page.saver.addFloor(page.building, "BBB"));
    await settled();
    expect(page.sent[4]!.body.changes[0]).toMatchObject({ action: "rename", id });
  });

  it("stays listed as the Cancel of a later form gives up nothing that it never showed, where its own form's save had no answer", async () => {
    for (const again of ["Foyer", "Hall"]) {
      const page = await chosen();
      const saving = page.failed(page.saver.renameFloor(page.floor, "Hall"));
      await settled();
      await page.sent[0]!.answer(NO_ANSWER);
      await saving;
      page.saver.formClosed();
      await settled();
      // The floor's form is opened from its pencil. The first request is found not made, or the floor changed since.
      page.saver.formClosed();
      await settled();
      if (again === "Foyer") page.stored("Ground floor", 2);
      else page.stored("Theirs", 9);
      const next = page.failed(page.saver.renameFloor(page.floor, again));
      await settled();
      if (again === "Foyer") await page.sent[1]!.answer(refused("item_name_taken"));
      await next;
      page.saver.discard();
      page.saver.formClosed();
      await settled();
      expect(page.rows().map(([name]) => name), again).toEqual(["Lobby"]);
    }
  });

  it("asked for again while the first request is looked for, by one who has lost the role by then, says that it may have been saved and was changed since", async () => {
    const page = await unanswered();
    page.reading.waiting = [];
    page.saver.formClosed();
    await settled();
    const again = page.failed(page.saver.renameFloor(page.floor, "AAA"));
    await settled();
    page.role.may = false;
    page.saver.resume();
    page.stored("Theirs", 9, "viewer");
    page.reading.waiting[0]!(page.reading.answer);
    await again;
    expect(page.rows()).toEqual([["AAA", UNSAVED, REASONS.changedSince, false]]);
  });
});

const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const RUNS = 300;

describe("names at random in two tabs, as the role goes and comes and someone else renames (INV-2, E03-REQ-11 to 13, 37)", () => {
  type Change = { action: "add" | "rename"; item: "building" | "floor"; id: string; name: string; version?: number; buildingId?: string; floor?: { id: string; name: string } };
  type Stored = { id: string; item: "building" | "floor"; version: number; name: string; buildingId?: string; by: string };
  type Form = { kind: string; id?: string; buildingId?: string; number: number; made: Set<string>; from?: string };
  type Shown = { id: string; state: string; reason?: string; marked?: boolean; named: { name: string; form?: { key: string; kind: string; id?: string; buildingId?: string } } };

  /**
   * Two tabs of one person type names into forms, against a store that does what the server does with them; a colleague
   * renames too, and each tab learns of the role late. Every reply and reading waits until the run lets it come. Nothing
   * goes but by a form's Save, one form makes one item, no name of the colleague's is written over unseen, and a name held
   * stays listed until the store has had it, the person asks for another of its item, or its form is opened.
   */
  async function run(seed: number) {
    const random = randomFrom(seed);
    const pick = <T>(of: T[]) => of[Math.floor(random() * of.length)]!;
    const [project, building, first, second] = [uuid(), uuid(), uuid(), uuid()];
    const store = new Map<string, Stored>();
    /** Every name each item has had, and when. */
    const history: { id: string; name: string; by: string; at: number }[] = [];
    let clock = 0;
    const put = (item: Stored) => { store.set(item.id, item); history.push({ id: item.id, name: item.name, by: item.by, at: (clock += 1) }); };
    put({ id: building, item: "building", version: 1, name: "Building A", by: "init" });
    for (const [id, name] of [[first, "Ground floor"], [second, "Level 1"]] as const) put({ id, item: "floor", version: 1, name, buildingId: building, by: "init" });
    let role = "editor";
    let typed = 0;
    const log: string[] = [];
    const operations = new Map<string, unknown>();
    const said = (what: string) => `seed ${seed}: ${what} ${JSON.stringify(log.slice(-30))}`;
    const out = ({ id, version, name, item, buildingId }: Stored) => ({ id, version, name: named(name), ...(item === "floor" ? { buildingId } : {}) });
    const of = (kind: string) => [...store.values()].filter(({ item }) => item === kind).map(out);
    const contents = () => ({ id: project, serverTime: "2026-12-23T12:00:00.000Z", buildings: of("building"), floors: of("floor") });

    function tab(who: string) {
      const requests: { change: Change; operationId: string; reply?: unknown; answer: (reply: unknown) => void }[] = [];
      const readings: ((read: unknown) => void)[] = [];
      let putOff: (() => void)[] = [];
      let rows: Shown[] = [];
      let may = true;
      let heard: string[] = [];
      let form: Form | null = null;
      let forms = 0;
      /** The save a form is waiting for: its name, and the versions the page showed as it was pressed. */
      let pending: { name: string; saw: Map<string, number>; isLost: boolean } | null = null;
      const shown = new Map([...store.values()].map(({ id, name, version }) => [id, { name, version }]));
      const sentBefore = new Set<string>();
      /** The names listed as held, each with its item, since when it has been asked for, and those saved over it since. */
      const held = new Map<string, { id: string; at: number; heirs: string[] }>();
      const asked = new Map<string, number>();
      /** What was found wrong as a save ended, where the run cannot stop. */
      const faults: string[] = [];
      /** The form that added under each name, by its number, and the items each name's forms have made. */
      const addedBy = new Map<string, number>();
      const madeFor = new Map<string, Set<string>>();
      const saver = createItemSaver({
        contents: contents(),
        accountId: "account-1",
        mayEdit: () => may,
        onSaved: (items: { buildings: { id: string; version: number; name: { value: string } }[]; floors: { id: string; version: number; name: { value: string } }[] }) => {
          for (const { id, version, name } of [...items.buildings, ...items.floors]) shown.set(id, { version, name: name.value });
        },
        onSignedOut: () => new Promise(() => undefined),
        onRole: (next: string | null) => void heard.push(next ?? "none"),
        onStates: (next: Shown[]) => void (rows = next),
        look: () => new Promise((resolve) => void readings.push(resolve)),
        later: (callback: () => void) => void putOff.push(callback),
        clock: { now: () => Date.parse("2026-12-23T12:00:00.000Z"), guess: () => Date.parse("2026-12-23T12:00:00.000Z"), set: () => undefined },
        ask: (body: { operationId: string; changes: [Change] }) => new Promise((resolve) => {
          const [change] = body.changes;
          const isNew = !sentBefore.has(body.operationId);
          sentBefore.add(body.operationId);
          log.push(`${who} sends ${change.name}@${change.version}${isNew ? "" : " again"}`);
          expect(may, said("sent by one who may not edit")).toBe(true);
          expect(pending !== null && (!isNew || (change.name === pending.name && !pending.isLost)), said(`"${change.name}" was sent and no form saved it`)).toBe(true);
          requests.push({ change, operationId: body.operationId, answer: resolve });
        }),
      } as never);
      /** The server, on a request of this tab. */
      const serve = ({ change, operationId }: { change: Change; operationId: string }) => {
        if (role === "none") return refusal("project_not_found");
        if (role === "viewer") return refusal("access_changed");
        if (operations.has(operationId)) return operations.get(operationId);
        const now = store.get(change.id);
        const siblings = [...store.values()].filter((item) => item.item === change.item && item.id !== change.id && item.buildingId === (now?.buildingId ?? change.buildingId));
        if (siblings.some((item) => item.name === change.name)) return refused("item_name_taken", { current: [] });
        if (change.action === "add") {
          if (now) return refused("item_exists", { current: [] });
          if (form) {
            form.made.add(change.id);
            expect(form.made.size, said(`one form made two items`)).toBe(1);
          }
          put({ id: change.id, item: change.item, version: 1, name: change.name, buildingId: change.buildingId, by: who });
          // A new building's first floor is not a name anyone typed.
          if (change.floor) put({ ...change.floor, item: "floor", version: 1, buildingId: change.id, by: "its building" });
        } else {
          if (now?.version !== change.version) return refused("item_changed", { current: [] });
          if (now!.by === "colleague") expect(pending?.saw.get(change.id) ?? 0, said(`"${change.name}" was written over the colleague's "${now!.name}", unseen`)).toBeGreaterThanOrEqual(now!.version);
          put({ ...now!, version: now!.version + 1, name: change.name, by: who });
        }
        const ids = [change.id, change.floor?.id];
        const answered = (kind: string) => of(kind).filter(({ id }) => ids.includes(id));
        const reply = { status: 200, body: { buildings: answered("building"), floors: answered("floor"), items: [], deleted: [] } };
        operations.set(operationId, reply);
        return reply;
      };
      const lost = () => { if (pending) pending.isLost = true; };
      return {
        rows: () => rows,
        isQuiet: () => !requests.length && !readings.length && !putOff.length,
        /** The page takes up the role it has heard of. */
        async learn() {
          while (heard.length > 0) {
            const next = heard.shift() === "editor";
            if (next === may) continue;
            may = next;
            if (!may) lost();
            log.push(`${who} may ${may}`);
            saver.resume();
          }
          await settled();
          if (!may && form && !pending) { saver.formClosed(); form = null; await settled(); }
        },
        hear: () => void heard.push(role),
        process(calm = false) {
          const request = requests.find(({ reply }) => reply === undefined);
          if (!request) return;
          const how = random();
          if (!calm && how < 0.15) request.reply = refusal(pick(["two_step_setup_required", "account_changed", "not_signed_in", "updating"]));
          else if (!calm && how < 0.22) request.reply = NO_ANSWER;
          else {
            const reply = serve(request);
            request.reply = !calm && how < 0.45 ? NO_ANSWER : reply;
          }
        },
        deliver() {
          const at = requests.findIndex(({ reply }) => reply !== undefined);
          if (at < 0) return;
          const [request] = requests.splice(at, 1);
          const code = (request!.reply as { body?: { error?: { code?: string } } }).body?.error?.code;
          if (code === "access_changed" || code === "project_not_found") lost();
          log.push(`${who} reply ${request!.change.name} ${code ?? (request!.reply === NO_ANSWER ? "none" : "saved")}`);
          request!.answer(request!.reply);
        },
        read(calm = false) {
          if (!readings.length) return;
          const reading = readings.splice(Math.floor(random() * readings.length), 1)[0]!;
          if (!calm && random() < 0.25) return reading(pick([{ kind: "failed" }, { kind: "signedOut", message: "Signed out." }, { kind: "failed", setupRequired: true }]));
          log.push(`${who} reads ${role}`);
          if (role !== "editor") lost();
          reading(role === "none" ? { kind: "notFound", message: "" } : { kind: "found", project: { ...contents(), role } });
        },
        timer() { const now = putOff; putOff = []; for (const callback of now) callback(); },
        resume: () => void saver.resume(),
        close() { if (form && !pending) { saver.formClosed(); log.push(`${who} closes`); form = null; } },
        /** "Cancel": a held name that the form was opened with goes with it, for one who may edit. */
        cancel() {
          if (!form || pending || !may) return;
          const { from } = form;
          if (from) held.delete(from);
          saver.discard();
          saver.formClosed();
          if (from) expect(rows.some(({ named }) => named.name === from), said(`"${from}" was cancelled and is listed`)).toBe(false);
          log.push(`${who} cancels`);
          form = null;
        },
        /** As the list is pressed: names have no "Save again", and pressing it for other items leaves them as they are. */
        saveAgain: () => void (saver as { sendAgain?: () => Promise<void> }).sendAgain?.(),
        open() {
          if (!may || pending) return;
          saver.formClosed();
          const kind = pick(["floor", "floor", "floor", "building", "newFloor", "newFloor", "newBuilding"]);
          const id = kind === "floor" ? pick([...shown.keys()].filter((one) => store.get(one)!.item === "floor")) : kind === "building" ? building : undefined;
          form = { kind, id, buildingId: building, number: (forms += 1), made: new Set() };
          log.push(`${who} opens ${kind}`);
        },
        /** Chooses a row that offers its form. */
        choose() {
          if (!may || pending) return;
          const offered = rows.filter(({ named }) => named.form);
          if (!offered.length) return;
          const row = pick(offered);
          const { key, kind, id, buildingId } = row.named.form!;
          expect(row.marked, said("a form is offered for a name that is not held")).toBe(true);
          // A form for a new item in the place of one that asked for this name makes no second one.
          form = { kind, id, buildingId, number: (forms += 1), made: (!id && madeFor.get(row.named.name)) || new Set(), from: row.named.name };
          log.push(`${who} chooses ${row.named.name}`);
          saver.reopen(key);
        },
        save() {
          if (!may || pending) return;
          if (!form) this.open();
          const { kind, id, buildingId } = form!;
          const name = id && random() < 0.3 ? shown.get(id)!.name : `Name ${(typed += 1)}`;
          // The name asked for takes the place of those held of the same item, and of the form's own, once it is saved or
          // held in its turn: refused, unanswered or found not made, it lets nothing go.
          for (const [old, entry] of held) if (old !== name && (old === form!.from || (id ? entry.id === id : addedBy.get(old) === form!.number))) entry.heirs.push(name);
          if (!id) addedBy.set(name, form!.number);
          if (!id) madeFor.set(name, form!.made);
          asked.set(name, clock);
          const from = form!.from;
          const mine = { name, saw: new Map([...shown].map(([one, { version }]) => [one, version])), isLost: false };
          pending = mine;
          log.push(`${who} saves ${kind} ${name}`);
          const work = kind === "floor" ? saver.renameFloor(id!, name) : kind === "building" ? saver.renameBuilding(id!, name) : kind === "newFloor" ? saver.addFloor(buildingId!, name) : saver.addBuilding(name);
          void work.then(() => {
            // Saved, or the name its item already has: another name saved in the place of those held.
            for (const [old, { heirs }] of held) if (heirs.includes(name)) held.delete(old);
            saver.formClosed();
            form = null;
            // Another name saved from the form that a held one was in: that one is listed no more.
            if (from && from !== name && rows.some(({ named }) => named.name === from)) faults.push(`"${from}" was replaced and is listed`);
          }, () => undefined).finally(() => { pending = null; });
        },
        check() {
          expect(faults, said("after a save")).toEqual([]);
          const listed = new Set(rows.map(({ named }) => named.name));
          for (const row of rows) {
            const { name } = row.named;
            const isMineStored = history.some((one) => one.name === name && one.by === who && one.at > (asked.get(name) ?? 0));
            expect(isMineStored && Boolean(row.reason?.startsWith("not saved:")), said(`"${name}" is stored and listed as ${row.reason}`)).toBe(false);
            if (row.marked) held.set(name, { id: row.id, at: asked.get(name) ?? 0, heirs: held.get(name)?.heirs ?? [] });
            if (!may) expect(row.marked || /changed|deleted|not saved/.test(row.reason ?? ""), said(`"${name}" is not marked`)).toBe(true);
          }
          const isStored = (name: string, at: number) => history.some((one) => one.name === name && one.at > at) || [...store.values()].some((item) => item.name === name);
          for (const [name, { at, heirs }] of held) {
            // The store has it or a name saved over it; or one of those is held in its place now.
            const isReplaced = heirs.some((heir) => isStored(heir, asked.get(heir) ?? 0) || rows.some((row) => row.marked && row.named.name === heir));
            if (isStored(name, at) || isReplaced) held.delete(name);
            // One on its way stands for it until it is settled.
            else expect(listed.has(name) || heirs.some((heir) => listed.has(heir)), said(`"${name}" was held and has left the list`)).toBe(true);
          }
        },
      };
    }

    const tabs = [tab("one"), tab("two")];
    const step = async () => {
      await settled();
      // A page does not take up at once what it has heard: a form may stay open while its name is already held.
      for (const one of tabs) { if (random() < 0.6) await one.learn(); else await settled(); one.check(); }
    };
    const acts = [["process", 14], ["deliver", 14], ["read", 9], ["timer", 5], ["open", 6], ["save", 24], ["choose", 8], ["close", 3], ["cancel", 2], ["saveAgain", 4], ["hear", 6], ["resume", 3]] as const;
    const total = acts.reduce((sum, [, weight]) => sum + weight, 0);
    for (let turn = 0; turn < 90; turn += 1) {
      const how = random();
      if (how < 0.04) { role = role === "editor" ? pick(["viewer", "none"]) : "editor"; log.push(`role ${role}`); }
      else if (how < 0.1) {
        const item = pick([...store.values()]);
        put({ ...item, version: item.version + 1, name: `Theirs ${turn}`, by: "colleague" });
        log.push(`colleague: Theirs ${turn}`);
      } else {
        let at = random() * total;
        const [act] = acts.find(([, weight]) => (at -= weight) < 0)!;
        pick(tabs)[act]();
      }
      await step();
    }
    // Everything answers from here on.
    role = "editor";
    for (let turn = 0; turn < 60 && (turn < 3 || tabs.some((one) => !one.isQuiet())); turn += 1) {
      for (const one of tabs) {
        one.hear(); await step();
        one.process(true); one.deliver(); await step();
        one.read(true); await step();
        one.timer(); one.resume(); await step();
      }
    }
    // With nothing on its way, nothing is said to be.
    for (const one of tabs) expect(one.rows().filter(({ state }) => state === SAVING), said("saving for ever")).toEqual([]);
  }

  it("300 runs of 90 steps, and two that found a held name kept or dropped wrongly", async () => {
    for (let seed = 1; seed <= RUNS; seed += 1) await run(seed);
    await run(2159);
    await run(890);
  }, 600_000);
});
