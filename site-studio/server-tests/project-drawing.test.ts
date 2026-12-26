import { evictDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { PDF_PAGE_LABEL_MAX, PLAN_TEXT_MAX } from "../shared/itemLimits";
import type { ItemChange } from "../shared/projectItems";
import type { SavedItem } from "../shared/savedItems";
import {
  activityOf,
  addFloor,
  agentChange,
  callersOf,
  change,
  changeItem,
  logOf,
  opened,
  read,
  refusal,
  roomClock,
  roomOf,
  saved,
  SECOND,
  store,
  uuid,
  worldOf,
  type World,
} from "./project-change-helpers";
import { tokenOf } from "./token-helpers";

// Where a floor's drawing lies, in a project's own store (story 2.2; E01-REQ-04, 11 to 18, 37 for placements): one item
// for each floor, under the floor's identifier, on the change route of every other item. No image is in it.

let world: World;
beforeAll(async () => {
  world = await worldOf("drawing");
}, 120_000);

type Placement = Extract<SavedItem, { item: "placement" }>;
const PLAN = { lat: 41.8898, lng: -87.6366, width: 140, height: 105, rotation: 0, opacity: 0.75, visible: true, locked: false, name: "Ground", filename: "Ground.png", sourcePdf: null };
const PDF = { filename: "Set.pdf", pageNumber: 2, pageCount: 3, pageLabel: "A-101", widthPoints: 1224, heightPoints: 792, rasterWidth: 3200, rasterHeight: 2071 };
const addPlacement = (floorId: string, values: Record<string, unknown> = {}) =>
  ({ action: "add", item: "placement", id: floorId, floorId, values: { ...PLAN, ...values } }) as Extract<ItemChange, { action: "add"; item: "placement" }>;
const placementsOf = async (projectId: string) => (await read(world.viewer, projectId)).items.filter(({ item }) => item === "placement") as Placement[];
const texts = ({ values }: Placement) => [values.name, values.filename, ...(values.sourcePdf ? [values.sourcePdf.filename, values.sourcePdf.pageLabel] : [])].map(({ value, source }) => [value, source]);

describe("a floor's placement (E01-REQ-04, 14)", { timeout: 120_000 }, () => {
  it("is one item at versions 1, 2 and 3, read by a second member also after a restart, and each operation is one entry of the log", async () => {
    const p = await opened(world, "Placement");
    const at = Date.now() + 40 * SECOND;
    await roomClock(p.id, at);
    const [first] = (await saved(change(world.editor, p.id, [addPlacement(p.floor.id)]))).items as Placement[];
    expect(await activityOf(world.admin, p.id)).toBe(at);
    await roomClock(p.id, null);
    const [moved] = (await saved(change(world.editor, p.id, [changeItem(first!, { lat: 41.9, rotation: -12.5, locked: true, visible: false })]))).items as Placement[];
    const [faded] = (await saved(change(world.editor, p.id, [changeItem(moved!, { opacity: 0.3 })]))).items as Placement[];
    expect([first!.version, moved!.version, faded!.version, faded!.id]).toEqual([1, 2, 3, p.floor.id]);
    await evictDurableObject(roomOf(p.id));
    expect(await placementsOf(p.id)).toEqual([faded]);
    expect(faded!.values).toMatchObject({ lat: 41.9, rotation: -12.5, locked: true, visible: false, opacity: 0.3, width: 140, sourcePdf: null });
    expect((await logOf(p.id)).map(({ changes }) => changes)).toEqual([
      [{ item: "placement", before: null, after: first }],
      [{ item: "placement", before: first, after: moved }],
      [{ item: "placement", before: moved, after: faded }],
    ]);
  });

  it("what an import read is from the file name or the PDF's text, what a member types is the member's, and a token's texts are the agent's", async () => {
    const { installed, editor } = world;
    const p = await opened(world, "Sources");
    const [added] = (await saved(change(editor, p.id, [addPlacement(p.floor.id)]))).items as Placement[];
    expect(texts(added!)).toEqual([["Ground", "file_name"], ["Ground.png", "file_name"]]);
    // Another page is imported: its names and its page's label are read from the file.
    const [pdf] = (await saved(change(editor, p.id, [changeItem(added!, { name: "Set · A-101", filename: "Set.pdf · Page 2", sourcePdf: PDF })]))).items as Placement[];
    expect(texts(pdf!)).toEqual([["Set · A-101", "file_name"], ["Set.pdf · Page 2", "file_name"], ["Set.pdf", "file_name"], ["A-101", "pdf_text"]]);
    expect(pdf!.values.name.ref).toBe(editor.accountId);
    const [typed] = (await saved(change(editor, p.id, [changeItem(pdf!, { name: "East wing" })]))).items as Placement[];
    expect(texts(typed!)).toEqual([["East wing", "member"], ["Set.pdf · Page 2", "file_name"], ["Set.pdf", "file_name"], ["A-101", "pdf_text"]]);
    // The next page of the same file: the text of the file's name stays as it was read.
    const [next] = (await saved(change(editor, p.id, [changeItem(typed!, { filename: "Set.pdf · Page 3", sourcePdf: { ...PDF, pageNumber: 3, pageLabel: "A-102" } })]))).items as Placement[];
    expect(texts(next!)).toEqual([["East wing", "member"], ["Set.pdf · Page 3", "file_name"], ["Set.pdf", "file_name"], ["A-102", "pdf_text"]]);
    // A file of the same name in place of the drawing sends the name the import read, without the file's.
    const [swapped] = (await saved(change(editor, p.id, [changeItem(next!, { name: "Set · A-102" })]))).items as Placement[];
    expect(texts(swapped!)[0]).toEqual(["Set · A-102", "file_name"]);
    const [image] = (await saved(change(editor, p.id, [changeItem(swapped!, { filename: "Hall.png", sourcePdf: null, name: "Lobby" })]))).items as Placement[];
    const [own] = (await saved(change(editor, p.id, [changeItem(image!, { name: "Mine" })]))).items as Placement[];
    const [read] = (await saved(change(editor, p.id, [changeItem(own!, { name: "Hall" })]))).items as Placement[];
    expect([texts(own!)[0], texts(read!)[0]]).toEqual([["Mine", "member"], ["Hall", "file_name"]]);
    const token = await tokenOf(editor, { name: "Drawing agent" });
    const level = addFloor(p.building.id, "Level 1");
    await saved(change(editor, p.id, [level]));
    const [drawn] = (await saved(agentChange(installed, token, p.id, [addPlacement(level.id, { sourcePdf: PDF })]))).items as Placement[];
    expect(texts(drawn!).map(([, source]) => source)).toEqual(["agent", "agent", "agent", "agent"]);
  });

  it("of two pages that import the first drawing of one floor at once, the second is refused as changed and the first stays", async () => {
    const { admin, editor } = world;
    const p = await opened(world, "Two imports");
    const [first] = (await saved(change(editor, p.id, [addPlacement(p.floor.id)]))).items as Placement[];
    const before = await store(p.id);
    expect(await refusal(change(admin, p.id, [addPlacement(p.floor.id, { filename: "Theirs.png" })]))).toEqual(expect.objectContaining({ code: "item_changed", field: "changes.0.id", current: [first] }));
    expect(await refusal(change(admin, p.id, [changeItem(first!, { width: 20 }), addPlacement(p.floor.id)]))).toMatchObject({ code: "invalid_input", field: "changes.1.id" });
    expect(await refusal(change(admin, p.id, [{ ...addPlacement(p.floor.id), id: uuid() }]))).toMatchObject({ code: "invalid_input", field: "changes.0.id" });
    expect(await refusal(change(admin, p.id, [addPlacement(uuid())]))).toMatchObject({ code: "item_not_found", field: "changes.0.floorId" });
    // No placement is deleted.
    expect(await refusal(change(admin, p.id, [{ action: "delete", item: "placement", id: p.floor.id, version: 1 }]))).toMatchObject({ code: "invalid_input", field: "changes.0.item" });
    expect(await store(p.id)).toBe(before);
  });

  it("a wrong value is refused naming the field, an image and a password among them, and each text at its limit is kept whole", async () => {
    const { editor } = world;
    const p = await opened(world, "Wrong placement");
    const wrong: [Record<string, unknown>, string][] = [
      [{ lat: 86 }, "lat"],
      [{ lng: -181 }, "lng"],
      [{ width: 0 }, "width"],
      [{ height: 100_001 }, "height"],
      [{ rotation: 361 }, "rotation"],
      [{ opacity: 1.1 }, "opacity"],
      [{ visible: "yes" }, "visible"],
      [{ locked: null }, "locked"],
      [{ name: "a".repeat(PLAN_TEXT_MAX + 1) }, "name"],
      [{ name: "Two\nlines" }, "name"],
      [{ filename: "" }, "filename"],
      [{ filename: "a".repeat(PLAN_TEXT_MAX + 1) }, "filename"],
      [{ sourcePdf: { ...PDF, pageNumber: 4 } }, "sourcePdf"],
      [{ sourcePdf: { ...PDF, pageNumber: 1.5 } }, "sourcePdf.pageNumber"],
      [{ sourcePdf: { ...PDF, pageLabel: "a".repeat(PDF_PAGE_LABEL_MAX + 1) } }, "sourcePdf.pageLabel"],
      [{ sourcePdf: { ...PDF, password: "x" } }, "sourcePdf"],
      [{ url: "data:image/png;base64,AAAA" }, ""],
    ];
    const before = await store(p.id);
    for (const [values, field] of wrong) {
      expect(await refusal(change(editor, p.id, [addPlacement(p.floor.id, values)])), `${field} ${JSON.stringify(values).slice(0, 60)}`).toMatchObject({ code: "invalid_input", field: `changes.0.values${field ? `.${field}` : ""}` });
    }
    expect(await store(p.id)).toBe(before);
    const longest = { name: "é".repeat(PLAN_TEXT_MAX), filename: "é".repeat(PLAN_TEXT_MAX), sourcePdf: { ...PDF, pageLabel: "é".repeat(PDF_PAGE_LABEL_MAX) } };
    await saved(change(editor, p.id, [addPlacement(p.floor.id, longest)]));
    const [held] = await placementsOf(p.id);
    expect([held!.values.name.value, held!.values.filename.value, held!.values.sourcePdf!.pageLabel.value]).toEqual([longest.name, longest.filename, longest.sourcePdf.pageLabel]);
  });

  it("who may not is refused with the store unchanged; who may is saved (E01-REQ-15, 16)", async () => {
    const p = await opened(world, "Callers of placement");
    const { refused, admitted } = await callersOf(world, p.id);
    const before = await store(p.id);
    for (const [who, asks, code] of refused) {
      expect((await refusal(asks([addPlacement(p.floor.id)]))).code, who).toBe(code);
      expect(await store(p.id), who).toBe(before);
    }
    let now = (await saved(admitted[0]![1]([addPlacement(p.floor.id)]))).items[0] as Placement;
    for (const [who, asks] of admitted) {
      now = (await saved(asks([changeItem(now, { rotation: now.version })]))).items[0] as Placement;
      expect((await placementsOf(p.id))[0]!.values.rotation, who).toBe(now.version - 1);
    }
  });
});
