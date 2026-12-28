import { describe, expect, it } from "vitest";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { OTHER, WALL, type Barrier, pageWith, wallOf } from "./save-queue-helpers";

// What the queue says of an item that the store does not have as the page has it (version 6 story 2.3, story 3;
// E03-REQ-16), with the queue as the page has it.

const unsaved = (page: ReturnType<typeof pageWith>, id = WALL) => (page.queue as unknown as { unsaved: (item: unknown) => unknown }).unsaved({ item: "obstruction", id });
const WALL_VALUES = { type: "wall", name: "Wall 2", height: 3, blocksViews: true };

describe("what is not saved of an item (E03-REQ-16)", () => {
  it("of a change the changed values alone, while it is on its way and without an answer; nothing once it is saved", async () => {
    const page = pageWith(wallOf(WALL, 1));
    expect(unsaved(page)).toBeNull();
    await page.edit(WALL, { height: 4 });
    expect(unsaved(page)).toMatchObject({ values: { height: 4 }, deletionNotSaved: false });
    expect(Object.keys((unsaved(page) as { values: object }).values)).toEqual(["height"]);
    await page.sent[0]!.answer(NO_ANSWER);
    expect((unsaved(page) as { values: object }).values).toEqual({ height: 4 });
    await page.pass();
    await page.save(1);
    expect(unsaved(page)).toBeNull();
  });

  it("a value that was sent without an answer and put back is still one the store may not have so", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(WALL, { height: 3 });
    expect((unsaved(page) as { values: object }).values).toEqual({ height: 3 });
  });

  it("a value refused as someone else changed the item, put back, the same; and a later one beside it", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed", { current: null });
    await page.edit(WALL, { height: 3, name: "Gate" });
    expect((unsaved(page) as { values: object }).values).toEqual({ height: 3, name: "Gate" });
  });

  it("a refused value that was put back is not listed with a later change, as it was not made", async () => {
    for (const code of ["invalid_input", "not_signed_in"] as const) {
      const page = pageWith(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      await page.refuse(0, code);
      await page.edit(WALL, { height: 3, name: "Gate" });
      expect((unsaved(page) as { values: object }).values, code).toEqual({ name: "Gate" });
    }
  });

  it("all of an addition; of one someone else deleted, all too; of a deletion, that it is one", async () => {
    const page = pageWith(wallOf(WALL, 1));
    const added: Barrier = { id: OTHER, name: "Wall 2", kind: "wall", points: [{ lat: 1, lng: 2 }], height: 3, enabled: true };
    await page.putBack(added);
    expect(unsaved(page, OTHER)).toMatchObject({ values: { ...WALL_VALUES, points: added.points } });
    await page.save(0);
    await page.edit(WALL, { height: 4 });
    await page.refuse(1, "item_not_found");
    expect(Object.keys((unsaved(page) as { values: object }).values).sort()).toEqual(["blocksViews", "height", "name", "points", "type"]);
    await page.remove(OTHER);
    expect(unsaved(page, OTHER)).toEqual({ isDeleted: true });
  });

  it("a deletion that was taken back, as the role went: not saved, with no value of its own", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.remove(WALL);
    await page.refuse(0, "access_changed");
    expect(unsaved(page)).toMatchObject({ values: {}, deletionNotSaved: true });
  });
});
