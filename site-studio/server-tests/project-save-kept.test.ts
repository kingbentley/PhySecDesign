import { describe, expect, it } from "vitest";
import { keptText, parseKept } from "../src/account/keptEdits.js";
import { keptView } from "../src/account/keptText.js";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { ITEM_KINDS } from "../src/sync/itemKinds.js";
import { createTypedValues } from "../src/sync/typedValues.js";
import { editsToKeep } from "../src/sync/unsavedWork.js";
import { namesPage, seeded, settled, uuid } from "./names-helpers";
import { BUILDING, FLOOR, OTHER, POINTS, PROJECT, SERVER_TIME, WALL, nameOf, pageWith, refused, wallOf } from "./save-queue-helpers";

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
    expect(kept(page.queue)).toEqual([{ item: "obstruction", id: WALL, floorId: FLOOR, kind: "Wall", name: "North", place: "Building A · Ground floor", version: 1, action: "change", values: { height: 5 }, sent: [{ height: 4 }], base: { type: "wall", name: "North", points: POINTS, height: 3, blocksViews: true } }]);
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

  it("keeps every earlier addition that may have been saved, once a reading finds the item changed since (INV-5)", async () => {
    for (const which of [0, 1]) {
      const page = north();
      const added = uuid();
      page.reading.answer = async () => page.found();
      await page.draw(added);
      await page.edit(added, { height: 7 });
      // The first addition is too old to say: not found made, the wall goes again with what the page has now.
      await page.refuse(0, "operation_expired");
      // One of the two arrives, and a colleague changes the wall.
      page.make(which);
      page.theirs(added, { height: 9 });
      await page.refuse(1, "operation_expired");
      await page.pass();
      const [edit] = kept(page.queue);
      expect(edit, `made was ${which}`).toMatchObject({ why: "changedSince" });
      expect((edit!.sent as { height: number }[]).map(({ height }) => height).sort(), `made was ${which}`).toEqual([3, 7]);
    }
  });

  it("drops a deletion that can no longer arrive once the item's version has moved: found so by a reading, and refused as changed", async () => {
    for (const how of ["a reading", "a refusal"]) {
      const page = north();
      page.reading.answer = async () => page.found();
      await page.remove(WALL);
      // Not found made, so it goes again, and the first may still arrive on version 1.
      await page.refuse(0, "operation_expired");
      expect(kept(page.queue), how).toEqual([expect.objectContaining({ action: "delete", version: 1, sent: [null] })]);
      page.theirs(WALL, { height: 9 });
      await page.refuse(1, how === "a reading" ? "operation_expired" : "item_changed", how === "a reading" ? {} : { current: [] });
      await page.pass();
      expect(kept(page.queue), how).toEqual([expect.objectContaining({ action: "delete", version: 1, sent: [], why: "changed" })]);
    }
  });

  it("drops such a deletion also where the version moved under an edit made after a refused value", async () => {
    const page = north();
    page.reading.answer = async () => page.found("viewer");
    await page.remove(WALL);
    // The role goes: the deletion is not found made, and the wall is back on the page.
    page.editing.may = false;
    await page.refuse(0, "operation_expired");
    await page.queue.mayEditChanged();
    page.editing.may = true;
    page.reading.answer = async () => page.found();
    await page.queue.resume();
    await page.edit(WALL, { height: 500 });
    await page.refuse(1, "invalid_input", { field: "changes.0.values.height" });
    expect(kept(page.queue)).toEqual([expect.objectContaining({ why: "refused", sent: [null] })]);
    page.theirs(WALL, { height: 9 });
    await page.edit(WALL, { height: 6 });
    await page.refuse(2, "item_changed", { current: [] });
    expect(kept(page.queue)).toEqual([expect.objectContaining({ why: "changed", version: 1, sent: [] })]);
  });

  it("keeps a deletion of the person's own that arrived late, under a change without an answer, once the item is found gone (INV-5)", async () => {
    const page = north();
    page.reading.answer = async () => page.found("viewer");
    await page.remove(WALL);
    page.editing.may = false;
    await page.refuse(0, "operation_expired");
    await page.queue.mayEditChanged();
    page.editing.may = true;
    page.reading.answer = async () => page.found();
    await page.queue.resume();
    await page.edit(WALL, { height: 6 });
    await page.sent[1]!.answer(NO_ANSWER);
    // The first deletion arrives.
    page.held.delete(WALL);
    await page.pass();
    await page.refuse(2, "operation_expired");
    await page.pass();
    expect(kept(page.queue)).toEqual([expect.objectContaining({ why: "deletedSince", version: 1, sent: [{ height: 6 }, null] })]);
  });

  it("keeps a change of the person's own that arrived late, under a colleague's, when the deletion is what is looked for (INV-5)", async () => {
    // Refused as changed, or with no answer the page can use: either way the deletion is looked for.
    for (const code of ["item_changed", "operation_expired"] as const) {
      const page = north();
      let answer: (read: unknown) => void = () => {};
      page.reading.answer = () => new Promise((resolve) => void (answer = resolve));
      await page.edit(WALL, { height: 4 });
      await page.refuse(0, "operation_expired");
      // Removed while the project is read, so that the deletion goes in place of the change found not made.
      await page.remove(WALL);
      page.reading.answer = async () => page.found();
      answer(page.found());
      await settled();
      expect(page.change(1), code).toMatchObject({ action: "delete", version: 1 });
      // The first change arrives, and a colleague changes the wall.
      page.make(0);
      page.theirs(WALL, { blocksViews: false });
      await page.refuse(1, code, code === "item_changed" ? { current: [] } : {});
      await page.pass();
      const [edit] = kept(page.queue);
      expect(edit, code).toMatchObject({ why: "changedSince", version: 1, sent: [{ height: 4 }], deletionNotSaved: true, base: { height: 3 } });
      expect(page.reasons(), code).toEqual([[WALL, "This may have been saved, and was changed since. Reload the page to see the latest."]]);
      // The deletion was not made, and can no longer arrive: the wall is there.
      expect(edit!.sent, code).not.toContain(null);
    }
  });

  it("keeps no deletion as sent with the item added again, once it was found gone and removed from the page (INV-5)", async () => {
    const page = north();
    const wall = page.barrier(WALL)!;
    page.reading.answer = async () => page.found("viewer");
    await page.remove(WALL);
    page.editing.may = false;
    await page.refuse(0, "operation_expired");
    await page.queue.mayEditChanged();
    // Not found made, so the deletion may still arrive. Then the wall is gone, under a change that gets no answer.
    page.editing.may = true;
    page.reading.answer = async () => page.found();
    await page.queue.resume();
    await page.edit(WALL, { height: 6 });
    page.held.delete(WALL);
    await page.refuse(1, "operation_expired");
    await page.pass();
    expect(kept(page.queue)).toEqual([expect.objectContaining({ why: "deletedSince", sent: [{ height: 6 }, null] })]);
    // With the item gone nothing of it can arrive. It is removed, and then the removal is undone.
    await page.remove(WALL);
    expect(kept(page.queue)).toEqual([]);
    await page.putBack(wall);
    const [edit] = kept(page.queue);
    expect(edit).toMatchObject({ action: "add", version: null });
    expect(edit!.sent).toEqual([page.change(2).values]);
  });

  it("takes a refusal that the item is gone for what a reading would find: an earlier change may have been saved, and cannot arrive (INV-5)", async () => {
    for (const isDeleted of [false, true]) {
      const page = north();
      const wall = page.barrier(WALL)!;
      let answer: (read: unknown) => void = () => {};
      page.reading.answer = () => new Promise((resolve) => void (answer = resolve));
      await page.edit(WALL, { height: 4 });
      await page.refuse(0, "operation_expired");
      // Found not made: it goes again, or the deletion made meanwhile goes in its place.
      if (isDeleted) await page.remove(WALL);
      answer(page.found());
      await settled();
      page.held.delete(WALL);
      await page.refuse(1, "item_not_found");
      if (!isDeleted) {
        expect(kept(page.queue)).toEqual([expect.objectContaining({ why: "deleted", sent: [{ height: 4 }] })]);
        continue;
      }
      expect(kept(page.queue)).toEqual([]);
      await page.putBack(wall);
      expect(kept(page.queue)[0]!.sent).toEqual([page.change(2).values]);
    }
  });

  it("says that a deletion met someone else's change, where one step alone came since and no change of the person's made it", async () => {
    const page = north();
    let answer: (read: unknown) => void = () => {};
    page.reading.answer = () => new Promise((resolve) => void (answer = resolve));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "operation_expired");
    await page.remove(WALL);
    page.reading.answer = async () => page.found();
    answer(page.found());
    await settled();
    page.theirs(WALL, { blocksViews: false });
    await page.refuse(1, "item_changed", { current: [] });
    await page.pass();
    expect(kept(page.queue)).toEqual([expect.objectContaining({ why: "changed", version: 1, sent: [] })]);
  });

  it("keeps no values as sent that were never sent, where a reading for another item finds an addition in the store (INV-5)", async () => {
    const page = north();
    page.reading.answer = async () => page.found();
    const retention = (retentionDays: number) => page.set((now) => ({ ...now, capacity: { retentionDays } }) as never);
    await retention(30);
    await page.refuse(0, "operation_expired");
    // The second addition is refused, so nothing of the settings is open.
    await page.refuse(1, "invalid_input", { field: "changes.0.values.retentionDays" });
    // The first addition arrives after all, and a colleague changes it.
    page.held.set(PROJECT, { item: "capacity", id: PROJECT, version: 2, values: { retentionDays: 90 } } as never);
    await page.edit(WALL, { height: 4 });
    // Typed while the wall's change is on its way: it has never been sent.
    await retention(45);
    expect(page.sent).toHaveLength(3);
    // The reading for the wall finds the settings.
    await page.refuse(2, "operation_expired");
    const edit = kept(page.queue).find(({ item }) => item === "capacity");
    expect(edit).toMatchObject({ action: "add", why: "changedSince", values: { retentionDays: 45 } });
    expect(edit!.sent).toEqual([{ retentionDays: 30 }]);
  });

  it("keeps the item's values as the store had them at the version, where a change has no answer (INV-3)", async () => {
    const page = north();
    const before = { type: "wall", name: "North", points: POINTS, height: 3, blocksViews: true };
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(WALL, { height: 5 });
    const [edit] = kept(page.queue);
    expect(edit).toMatchObject({ version: 1, values: { height: 5 }, sent: [{ height: 4 }] });
    expect(edit!.base).toEqual(before);
    // A colleague who sets the same height and changes something else is told apart by it: the person's own sending alone
    // would have left the rest of the wall as it was.
    const own = { ...before, ...(edit!.sent as object[])[0] };
    page.theirs(WALL, { height: 4, blocksViews: false });
    expect({ ...page.held.get(WALL)!.values, name: "North" }).not.toEqual(own);
  });

  it("keeps no values of the store's where no change is without an answer", async () => {
    const page = north();
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 6 });
    page.queue.close();
    await page.draw(uuid());
    const [first, second, third] = kept(page.queue);
    expect(first).toHaveProperty("base");
    expect(second).not.toHaveProperty("base");
    expect(third).not.toHaveProperty("base");
  });

  it("keeps the values of the version that the person's own addition made, not of one that a reading found someone else's", async () => {
    const page = north();
    const added = uuid();
    page.reading.answer = async () => page.found();
    await page.draw(added);
    await page.refuse(0, "operation_expired");
    await page.edit(added, { height: 7 });
    // The second goes the same way, so that a third goes with the 7.
    await page.refuse(1, "operation_expired");
    await page.pass();
    expect(page.change(2).values).toMatchObject({ height: 7 });
    await page.sent[2]!.answer(NO_ANSWER);
    // Back to what the earlier ones had; the last is made, and a colleague changes it.
    await page.edit(added, { height: 3 });
    page.make(2);
    page.theirs(added, { height: 9 });
    await page.pass();
    await page.sent.at(-1)!.answer(refused("operation_expired"));
    await page.pass();
    const [edit] = kept(page.queue);
    expect(edit).toMatchObject({ action: "change", why: "changedSince", version: 1 });
    // What the last addition made, and nothing of the colleague's.
    expect(edit!.base).toEqual(page.sent[2]!.body.changes[0].values);
    expect(edit!.base).not.toMatchObject({ height: 9 });
  });

  it("keeps a deletion of an addition that had no answer, with no version, as the store is not known to have it", async () => {
    const page = north();
    const added = uuid();
    await page.draw(added);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.remove(added);
    const [edit] = kept(page.queue);
    expect(edit).toMatchObject({ action: "delete", version: null, sent: [expect.objectContaining({ height: 3 })] });
    expect(edit).not.toHaveProperty("base");
  });

  it("has an edit of each kind of item, a device moved in latitude alone with both of its position", async () => {
    const [building, floor, camera, moved, route, zone, note] = [uuid(), uuid(), uuid(), uuid(), uuid(), uuid(), uuid()];
    const deviceValues = ITEM_KINDS.device.values({ type: "camera", name: "Gate", lat: 41.5, lng: -87.5, bearing: 0, height: 3, fov: 90, range: 20, lens: 4, sensorWidth: 5, aspectRatio: 1.78, tilt: -15, targetHeight: 1.7, imageWidth: 1920 });
    const saved = { ...deviceValues, label: "CAM-01", name: nameOf("Gate"), model: nameOf(""), mounting: nameOf(""), requirement: nameOf(""), notes: nameOf("") };
    const contents = { id: PROJECT, name: "Plant", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items: [{ item: "device", id: moved, version: 2, floorId: FLOOR, values: saved }] };
    const queue = createItemQueue({ contents, accountId: "account-1", mayEdit: () => true, onStates: () => {}, later: () => {}, clock: { now: () => Date.parse(SERVER_TIME), guess: () => 0, set: () => {} }, ask: () => new Promise(() => {}) } as never);
    let project = sharedProjectModel(contents as never) as any;
    void queue.open();
    void queue.take(project);
    await settled();
    const one = project.floors[0];
    project = {
      ...project,
      capacity: { retentionDays: 45 },
      buildings: project.buildings.map((each: { id: string }) => (each.id === BUILDING ? { ...each, name: "Works" } : each)),
      floors: [{
        ...one,
        name: "Mezzanine",
        plan: { ...one.plan, name: "Survey sheet", filename: "sheet.png", url: "data:drawing" },
        devices: [{ ...one.devices[0], lat: 41.75 }, { ...one.devices[0], id: camera, name: "Door", label: "CAM-02", provisional: true }],
        barriers: [{ id: floor, name: "Fence", kind: "wall", points: POINTS, height: 2, enabled: true }],
        routes: [{ id: route, name: "Run", fromDeviceId: moved, toDeviceId: camera, via: [], cableType: "cat6", slackPercent: 10 }],
        zones: [{ id: zone, name: "Yard", type: "perimeter", targetLevel: "detect", targetPercent: 80, points: POINTS }],
        surveyNotes: [{ id: note, title: "Post", notes: "Loose", anchor: { kind: "device", deviceId: camera }, measurements: [], photos: [] }],
        coverageTargetHeight: 1.5,
      }],
    };
    void queue.take(project);
    await settled();
    queue.close();
    const edits = kept(queue);
    const of = (item: string, id?: string) => edits.find((edit) => edit.item === item && (id === undefined || edit.id === id))!;
    expect([...new Set(edits.map(({ item }) => item))].sort()).toEqual(Object.keys(ITEM_KINDS).sort());
    expect(of("building")).toMatchObject({ action: "change", version: 1, values: { name: "Works" } });
    expect(of("floor")).toMatchObject({ action: "change", version: 1, values: { name: "Mezzanine" } });
    expect(of("placement")).toMatchObject({ action: "add", version: null, values: { name: "Survey sheet", filename: "sheet.png" } });
    expect(of("device", moved)).toMatchObject({ action: "change", version: 2 });
    expect(of("device", moved).values).toEqual({ lat: 41.75, lng: -87.5 });
    expect(of("device", camera)).toMatchObject({ action: "add", version: null, values: { type: "camera", name: "Door" } });
    expect(of("obstruction")).toMatchObject({ action: "add", values: { name: "Fence", height: 2 } });
    expect(of("route")).toMatchObject({ action: "add", values: { fromDeviceId: moved, toDeviceId: camera } });
    expect(of("zone")).toMatchObject({ action: "add", values: { name: "Yard", targetPercent: 80 } });
    expect(of("note")).toMatchObject({ action: "add", values: { title: "Post", anchor: { kind: "device", deviceId: camera } } });
    expect(of("analysis")).toMatchObject({ action: "add", values: { area: null, targetHeight: 1.5 } });
    expect(of("capacity")).toMatchObject({ action: "add", values: { retentionDays: 45 }, floorId: null });
    // Nothing of the drawing itself is kept.
    expect(JSON.stringify(edits)).not.toContain("data:drawing");
  });
});

describe("A kind a floor has one of, which someone else added first (the queue must write no entry that the form refuses)", () => {
  it("leaves nothing of the page's own once the person removes it, before it was ever sent", async () => {
    const page = north();
    const settings = (targetHeight?: number) => page.set((now) => ({
      ...now,
      floors: now.floors.map((floor) => {
        const { coverageArea: _, coverageTargetHeight: __, ...rest } = floor as typeof floor & { coverageArea?: unknown; coverageTargetHeight?: number };
        return targetHeight === undefined ? rest : { ...rest, coverageTargetHeight: targetHeight };
      }) as typeof now.floors,
    }));
    await page.edit(WALL, { height: 4 });
    await settings(2);
    // The wall's request is too old, so the project is read, and it holds someone else's settings.
    page.reading.answer = async () => {
      const found = page.found();
      return { ...found, project: { ...found.project, items: [...found.project.items, { item: "analysis", id: FLOOR, version: 1, floorId: FLOOR, values: { area: null, targetHeight: 5 } }] } };
    };
    page.make(0);
    await page.refuse(0, "operation_expired");
    expect(page.states()).toEqual([[FLOOR, "unsaved"]]);
    await settings();
    expect(kept(page.queue)).toEqual([]);
    expect(page.states()).toEqual([]);
    expect(page.sent).toHaveLength(1);
  });
});

describe("What the offer says of entries the queue writes, which hold more values than were sent (INV-5)", () => {
  const view = (queue: unknown) => kept(queue).map((edit) => keptView(edit as never, () => null));
  const listed = (values: string[]) => values.filter((line) => line.startsWith("Sent without an answer:"));

  it("says of a change that was sent and then found deleted, with every value of the item, that it may have been saved", async () => {
    const page = north();
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    page.make(0);
    page.held.delete(WALL);
    await page.refuse(0, "operation_expired");
    const [edit] = kept(page.queue);
    expect(Object.keys(edit!.values as object).length, "the queue writes the whole item").toBeGreaterThan(1);
    expect(edit!.sent).toEqual([{ height: 4 }]);
    const [one] = view(page.queue);
    expect(one!.reasons).toEqual(["This may have been saved, and was deleted since."]);
    expect(listed(one!.values)).toEqual([]);
  });

  it.each([["in one direction", { lat: 41.75 }], ["in both", { lat: 41.75, lng: -87.6 }]])("says of a device moved %s, sent without an answer, that it may have been saved", async (_, move) => {
    const id = uuid();
    const values = ITEM_KINDS.device.values({ type: "camera", name: "Gate", lat: 41.5, lng: -87.5, bearing: 0, height: 3, fov: 90, range: 20, lens: 4, sensorWidth: 5, aspectRatio: 1.78, tilt: -15, targetHeight: 1.7, imageWidth: 1920 } as never);
    const saved = { ...values, label: "CAM-01", name: nameOf("Gate"), model: nameOf(""), mounting: nameOf(""), requirement: nameOf(""), notes: nameOf("") };
    const contents = { id: PROJECT, name: "P", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("G"), buildingId: BUILDING }], items: [{ item: "device", id, version: 2, floorId: FLOOR, values: saved }] };
    let answer: (reply: unknown) => void = () => {};
    const queue = createItemQueue({
      contents, accountId: "a", mayEdit: () => true, onStates: () => {}, later: () => {},
      clock: { now: () => Date.parse(SERVER_TIME), guess: () => 0, set: () => {} }, ask: () => new Promise((resolve) => { answer = resolve; }),
    } as never);
    const project = sharedProjectModel(contents as never) as unknown as { floors: { devices: object[] }[] };
    void queue.open();
    void queue.take(project as never);
    await settled();
    void queue.take({ ...project, floors: [{ ...project.floors[0]!, devices: [{ ...project.floors[0]!.devices[0]!, ...move }] }] } as never);
    await settled();
    answer(NO_ANSWER);
    await settled();
    queue.close();
    const [one] = view(queue);
    expect(one!.reasons).toEqual(["This may have been saved."]);
    expect(listed(one!.values)).toEqual([]);
  });
});
