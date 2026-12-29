import { describe, expect, it } from "vitest";
import { keptText, parseKept } from "../src/account/keptEdits.js";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createTypedValues } from "../src/sync/typedValues.js";
import { editsToKeep } from "../src/sync/unsavedWork.js";
import { namesPage, seeded, settled, uuid } from "./names-helpers";
import { FLOOR, OTHER, PROJECT, WALL, pageWith, refused, wallOf } from "./save-queue-helpers";

// What the page's queue and typed values say of its unsaved edits as it goes for another account (version 6 story 2.3,
// story 5; E03-REQ-22; INV-3, INV-5), in the form of account/keptEdits.js.

type Edit = Record<string, unknown> & { item: string; id: string; action: string };
const noTyped = createTypedValues({ mayEdit: () => true, onRows: () => {} });
/** The edits kept of `queue`, which the form takes as they are. */
function kept(queue: unknown, typed: unknown = noTyped) {
  const edits = editsToKeep(queue as never, typed as never) as unknown as Edit[];
  if (edits.length) expect(parseKept(keptText({ v: 1, projectId: PROJECT, keptAt: 1, edits } as never)), JSON.stringify(edits)).not.toBeNull();
  return edits;
}
const north = () => pageWith(wallOf(WALL, 1, "North"), wallOf(OTHER, 1, "South"));

describe("What is kept of the page's unsaved edits", () => {
  it("is nothing when all is saved", async () => {
    const page = north();
    expect(kept(page.queue)).toEqual([]);
    await page.edit(WALL, { height: 4 });
    await page.save(0);
    expect(kept(page.queue)).toEqual([]);
  });

  it("has a height 5 typed after a 4 that was sent without an answer, and the version both were made on (INV-5)", async () => {
    const page = north();
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(WALL, { height: 5 });
    expect(kept(page.queue)).toEqual([{ item: "obstruction", id: WALL, floorId: FLOOR, kind: "Wall", name: "North", place: "Building A · Ground floor", version: 1, action: "change", values: { height: 5 }, sent: [{ height: 4 }] }]);
  });

  it("says so of one on its way, and of a closed queue, which sends nothing more", async () => {
    const page = north();
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 6 });
    page.queue.close();
    expect(kept(page.queue).map(({ id, sent }) => [id, sent])).toEqual([[WALL, [{ height: 4 }]], [OTHER, []]]);
    await page.save(0);
    expect(page.sent).toHaveLength(1);
  });

  it("has a change, an addition and a deletion, and why the store or the page holds one back", async () => {
    const page = north();
    const added = uuid();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed", { current: [] });
    await page.edit(OTHER, { height: 500 });
    await page.refuse(1, "invalid_input", { field: "changes.0.values.height" });
    await page.draw(added);
    page.queue.close();
    await page.remove(WALL);
    expect(kept(page.queue).map(({ id, action, version, values, sent, why, line }) => ({ id, action, version, values, sent, why, line }))).toEqual([
      { id: WALL, action: "delete", version: 1, values: undefined, sent: [], why: "changed", line: undefined },
      { id: OTHER, action: "change", version: 1, values: { height: 500 }, sent: [], why: "refused", line: "not saved: the height must be from 0.1 to 50." },
      { id: added, action: "add", version: null, values: expect.objectContaining({ height: 3, name: "Wall 9" }), sent: [expect.objectContaining({ name: "Wall 9" })], why: undefined, line: undefined },
    ]);
  });

  it("marks those refused for access, and a deletion that was taken back", async () => {
    const page = north();
    await page.edit(WALL, { height: 4 });
    await page.remove(OTHER);
    await page.refuse(0, "access_changed");
    expect(kept(page.queue).map(({ id, action, why, deletionNotSaved }) => [id, action, why, deletionNotSaved])).toEqual([[WALL, "change", "access", undefined], [OTHER, "delete", "access", true]]);
  });

  it("keeps the version that the page's value was made on, not one that a reading found someone else's (INV-3)", async () => {
    const page = north();
    const added = uuid();
    await page.draw(added);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(added, { height: 7 });
    // The addition was made, and then changed by someone else.
    page.make(0);
    page.theirs(added, { height: 9 });
    page.reading.answer = async () => page.found();
    page.editing.may = false;
    await page.queue.mayEditChanged();
    expect(kept(page.queue)).toEqual([expect.objectContaining({ id: added, action: "change", version: 1, values: expect.objectContaining({ height: 7 }) })]);
  });

  it("takes a half-typed value as if its field were left, and keeps any other as typed", async () => {
    const page = north();
    const typed = createTypedValues({ mayEdit: () => true, onRows: () => {} });
    const [valid, half] = [{}, {}];
    typed.hold(valid, { item: "obstruction", id: WALL, floorId: FLOOR }, () => ({ field: "Height above floor", text: "8" }), () => { typed.drop(valid); void page.edit(WALL, { height: 8 }); });
    typed.hold(half, { item: "obstruction", id: OTHER, floorId: FLOOR }, () => ({ field: "Height above floor", text: "" }), () => {});
    page.queue.close();
    typed.leaveAll();
    expect(kept(page.queue, typed).map(({ id, action, version, values, typed: texts }) => [id, action, version, values, texts])).toEqual([
      [WALL, "change", 1, { height: 8 }, undefined],
      [OTHER, "typed", 1, undefined, [{ field: "Height above floor", text: "" }]],
    ]);
  });

  it("has a new name of a building, and a new building with its first floor's identifier and name", async () => {
    const { store, building, first } = seeded();
    const page = namesPage(store);
    page.queue.close();
    page.rename("building", building, "Works");
    page.rename("floor", first, "Mezzanine");
    const annex = page.addBuilding("Annex");
    expect(kept(page.queue)).toEqual([
      { item: "building", id: building, floorId: expect.any(String), kind: "Building", name: "Works", place: "Building A", version: 1, action: "change", values: { name: "Works" }, sent: [] },
      { item: "floor", id: first, floorId: first, kind: "Floor", name: "Mezzanine", place: "Works · Level 1", version: 1, action: "change", values: { name: "Mezzanine" }, sent: [] },
      { item: "building", id: annex.id, floorId: annex.floorId, kind: "Building", name: "Annex", place: "", version: null, action: "add", values: { name: "Annex" }, sent: [], floor: { id: annex.floorId, name: "Ground floor" } },
    ]);
  });

  it("keeps the sending of an edit that may have been saved and was changed or deleted since (INV-5)", async () => {
    for (const [why, since] of [["changedSince", (page: ReturnType<typeof north>) => page.theirs(WALL, { height: 9 })], ["deletedSince", (page: ReturnType<typeof north>) => void page.held.delete(WALL)]] as const) {
      const page = north();
      page.reading.answer = async () => page.found();
      await page.edit(WALL, { height: 4 });
      page.make(0);
      since(page);
      await page.refuse(0, "operation_expired");
      expect(kept(page.queue), why).toEqual([expect.objectContaining({ why, version: 1, sent: [{ height: 4 }] })]);
    }
  });

  it("keeps a deletion's sending that was not found made, as it may still arrive (INV-5)", async () => {
    const page = north();
    page.reading.answer = async () => page.found();
    await page.remove(WALL);
    // Found not made, it goes anew, and that sending is refused before the store looks.
    await page.refuse(0, "operation_expired");
    await page.refuse(1, "not_signed_in");
    expect(kept(page.queue)).toEqual([expect.objectContaining({ action: "delete", version: 1, sent: [null] })]);
  });

  it("names the version that the person's own addition made once that is found saved (INV-3)", async () => {
    const page = north();
    const added = uuid();
    await page.draw(added);
    await page.sent[0]!.answer(NO_ANSWER);
    // A colleague changes it and changes it back before the page reads the project.
    page.make(0);
    page.theirs(added, { height: 9 });
    page.theirs(added, { height: 3 });
    page.reading.answer = async () => page.found();
    page.editing.may = false;
    await page.queue.mayEditChanged();
    page.editing.may = true;
    await page.queue.resume();
    await page.edit(added, { height: 5 });
    expect(kept(page.queue)).toEqual([expect.objectContaining({ action: "change", version: 3, values: { height: 5 }, sent: [{ height: 5 }] })]);
  });

  it("keeps a value put back over an unanswered change when a deletion of it was taken back", async () => {
    const page = north();
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(WALL, { height: 3 });
    await page.remove(WALL);
    page.editing.may = false;
    await page.queue.mayEditChanged();
    expect(kept(page.queue)).toEqual([expect.objectContaining({ action: "change", values: { height: 3 }, sent: [{ height: 4 }], deletionNotSaved: true })]);
  });

  it("says that a refused name may have been saved by no sending that is known to be refused", async () => {
    const { store, first } = seeded();
    const page = namesPage(store);
    page.rename("floor", first, "Basement");
    await settled();
    await page.sent[0]!.answer(refused("item_name_taken"));
    expect(kept(page.queue)).toEqual([expect.objectContaining({ why: "refused", line: "not saved: another floor in this building already uses this name.", sent: [] })]);
  });
});
