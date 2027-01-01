import { afterEach, describe, expect, it, vi } from "vitest";
import type { SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { comparison, heldChoices } from "../src/sync/conflict.js";
import { ITEM_KINDS, everyItemIn, objectOf, withItem, withTakenIn } from "../src/sync/itemKinds.js";
import { CONFLICT, SAVING, UNSAVED } from "../src/sync/saveState.js";
import { OTHER, SERVER_TIME, WALL, brokenRule, nameOf, pageWith, refused, settled, uuid, wallOf } from "./save-queue-helpers";

// A person chooses in a comparison (version 6 story 2.5, story 3; E05-REQ-21 to 34; `choose` of src/sync/saveQueue.js and
// the table of src/sync/conflict.js): what is sent and on which version, what a press on something else does, and each
// way a state of the table is left. The random runs of project-conflict-random.test.ts try the same in any order.

const at = "2026-12-24T12:00:05.000Z";
const by = { accountId: "account-2", name: "Bo", tokenName: null };
type Obj = Record<string, any>;
type Data = { stuck: string; isDeletedHere: boolean; base: Obj | null; mine: Obj; saved: { version?: number; values: Obj | null } | null };
type Use = { keep?: string[]; isDelete?: boolean; isLetGo?: boolean; addAs?: string };
type Queue = { comparing(of: unknown): Data | null; choose(of: unknown, shown: unknown, use: Use): { refused?: string; isSent?: boolean }; takeNews(of: unknown): boolean };
type Page = ReturnType<typeof pageWith>;

const asQueue = (page: { queue: unknown }) => page.queue as Queue;
const wallRef = (id = WALL) => ({ item: "obstruction", id });
const comparing = (page: Page, id = WALL) => asQueue(page).comparing(wallRef(id))!;
const choose = (page: Page, use: Use, shown: Data = comparing(page), id = WALL) => asQueue(page).choose(wallRef(id), shown, use);
const wall = (id: string, version: number, values: Obj = {}) => {
  const made = wallOf(id, version);
  return { ...made, values: { ...made.values, ...values } } as SavedItem;
};
let sequence = 0;
const operation = (items: unknown[], deleted: unknown[] = [], names: { buildings?: unknown[]; floors?: unknown[] } = {}) => ({ sequence: (sequence += 1), at, by, changed: { buildings: names.buildings ?? [], floors: names.floors ?? [], items }, deleted });
async function news(page: { queue: unknown }, ...operations: ReturnType<typeof operation>[]) {
  expect(asQueue(page).takeNews(operations)).toBe(true);
  await settled();
}
const gone = (version: number, id = WALL) => ({ item: "obstruction", id, version });
/** Someone else changes the wall in the store, and the page hears of it. */
async function theyChange(page: Page, values: Obj, version: number) {
  const changed = { ...page.held.get(WALL)!, version, values: { ...page.held.get(WALL)!.values, ...(wall(WALL, version, values).values as Obj) } } as never;
  page.held.set(WALL, changed);
  await news(page, operation([changed]));
}
/** The page has set the wall's height to 4, and someone else's change of `theirs` holds it back. */
async function clash(mine: Obj = { height: 4 }, theirs: Obj = { height: 7 }) {
  const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
  page.type(WALL, mine);
  await theyChange(page, theirs, 2);
  expect(state(page)).toBe(CONFLICT);
  return page;
}
/** Someone else deletes the wall that the page has edited. */
async function deletedByThem(mine: Obj = { height: 4 }) {
  const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
  page.type(WALL, mine);
  page.held.delete(WALL);
  await news(page, operation([], [gone(1)]));
  expect([state(page), comparing(page).saved]).toEqual([CONFLICT, { values: null }]);
  return page;
}
/** The person deletes the wall, after `mine` if given, and someone else's change has the deletion taken back. */
async function deletedHere(mine?: Obj) {
  const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
  // Their own edit was sent and refused, and then they delete it; or the deletion is what is refused.
  if (mine) {
    await page.edit(WALL, mine);
    await page.refuse(0, "item_changed");
    await page.remove(WALL);
  } else {
    await page.remove(WALL);
    await page.refuse(0, "item_changed");
  }
  await theyChange(page, { blocksViews: false }, 2);
  expect([state(page), comparing(page).isDeletedHere]).toEqual([CONFLICT, true]);
  return page;
}
const state = (page: Page, id = WALL) => page.states().find(([one]) => one === id)?.[1];
afterEach(() => {
  expect(brokenRule.splice(0)).toEqual([]);
  vi.restoreAllMocks();
});

describe("the chosen own values alone, on the version that was compared (E05-REQ-24; INV-1, INV-2)", () => {
  it("one value as one's own and one as saved, while the other also changed a third", async () => {
    const page = await clash({ height: 4, name: "Mine" }, { height: 7, blocksViews: false });
    expect(choose(page, { keep: ["name"] })).toEqual({ isSent: true });
    await settled();
    expect(page.barrier(WALL)).toMatchObject({ name: "Mine", height: 7, enabled: false });
    expect([page.sent.length, page.change(0)]).toEqual([1, { action: "change", item: "obstruction", id: WALL, version: 2, values: { name: "Mine" } }]);
    await page.save(0);
    expect([page.states(), page.held.get(WALL)!.values.height, asQueue(page).comparing(wallRef())]).toEqual([[], 7, null]);
  });

  it("a change that the store refused and that was set back since is not sent with the chosen ones", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    await page.edit(WALL, { height: 3, name: "Mine" });
    await theyChange(page, { height: 7 }, 2);
    expect(choose(page, { keep: ["name"] })).toEqual({ isSent: true });
    await settled();
    expect(page.change(1)).toMatchObject({ version: 2, values: { name: "Mine" } });
    expect(Object.keys(page.change(1).values!)).toEqual(["name"]);
    // Nor with a later edit of something else.
    await page.save(1);
    await page.edit(WALL, { enabled: false });
    expect(page.change(2)).toMatchObject({ version: 3, values: { blocksViews: false } });
    expect(Object.keys(page.change(2).values!)).toEqual(["blocksViews"]);
  });

  it("the saved value for every one: nothing is sent, and the next edit goes on the saved version (E05-REQ-25)", async () => {
    const page = await clash({ height: 4, name: "Mine" }, { height: 7 });
    expect(choose(page, { keep: [] })).toEqual({ isSent: false });
    await settled();
    expect([page.sent, page.states(), page.header()]).toEqual([[], [], ["saved", 0]]);
    expect(page.barrier(WALL)).toMatchObject({ name: "Wall 1", height: 7 });
    await page.edit(WALL, { enabled: false });
    expect([page.change(0).version, page.change(0).values]).toEqual([2, { blocksViews: false }]);
  });

  it("own values that were set back: no value of one's own, and the conflict ends with what is saved (E05-REQ-25)", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    await page.edit(WALL, { height: 3 });
    await theyChange(page, { height: 7 }, 2);
    expect([state(page), comparison("obstruction", comparing(page)).own]).toEqual([CONFLICT, []]);
    expect(choose(page, { keep: [] })).toEqual({ isSent: false });
    await settled();
    expect([page.sent.length, page.states(), page.barrier(WALL)!.height]).toEqual([1, [], 7]);
  });

  it("offline it waits as every edit does, and is sent when the queue goes on", async () => {
    const page = await clash();
    choose(page, { keep: ["height"] });
    await settled();
    await page.sent[0]!.answer(NO_ANSWER);
    expect(state(page)).toBe(UNSAVED);
    await page.pass();
    expect([page.sent.length, page.change(1)]).toEqual([2, page.change(0)]);
    await page.save(1);
    expect(page.states()).toEqual([]);
  });
});

describe("only what was seen (E05-REQ-26; INV-1)", () => {
  const cases: [string, (page: Page) => Promise<void>, string][] = [
    ["newer news", async (page) => theyChange(page, { height: 8 }, 3), "changed"],
    ["a deletion", async (page) => news(page, operation([], [gone(2)])), "changed"],
    ["an own edit that is set and not yet drawn", async (page) => page.type(WALL, { height: 5 }), "changed"],
    ["an own edit of another value", async (page) => page.type(WALL, { name: "Later" }), "changed"],
    ["a role taken", async (page) => void (page.editing.may = false), "viewer"],
    ["something begun with it", async (page) => void (page.reading.inUse = WALL), "inUse"],
    ["a role taken and news that waits", async (page) => {
      page.reading.inUse = WALL;
      await theyChange(page, { height: 8 }, 3);
      page.editing.may = false;
    }, "viewer"],
  ];
  for (const [what, between, why] of cases) {
    it(`${what} between the drawing and the press: nothing is sent and nothing changed`, async () => {
      const page = await clash();
      const shown = comparing(page);
      await between(page);
      await settled();
      const height = page.barrier(WALL)!.height;
      expect(choose(page, { keep: ["height"] }, shown)).toEqual({ refused: why });
      await settled();
      expect([page.sent, state(page)]).toEqual([[], CONFLICT]);
      // The edit that was set and not drawn is on the page by now, and nothing else has changed.
      expect(page.barrier(WALL)!.height).toBe(what === "an own edit that is set and not yet drawn" ? 5 : height);
    });
  }

  it("news that waits for an item in use, the use having ended without a word: the press does nothing, and what waited is judged", async () => {
    // A deletion of the person's that was taken back, and is now another's: it waits while the item is in use.
    const page = await deletedHere();
    const shown = comparing(page);
    page.reading.inUse = WALL;
    await news(page, operation([], [gone(2)]));
    expect([comparing(page).saved, choose(page, { isDelete: true }, shown)]).toEqual([{ values: null }, { refused: "inUse" }]);
    page.reading.inUse = null;
    expect(choose(page, { isDelete: true }, shown)).toEqual({ refused: "changed" });
    await settled();
    expect([page.states(), page.sent.length, page.barrier(WALL)]).toEqual([[], 1, undefined]);
  });

  it("pressed twice: the second finds no conflict", async () => {
    const page = await clash();
    const shown = comparing(page);
    expect(choose(page, { keep: ["height"] }, shown)).toEqual({ isSent: true });
    expect(choose(page, { keep: ["height"] }, shown)).toEqual({ refused: "over" });
    await settled();
    expect(page.sent.length).toBe(1);
  });

  it("while the saved version is not known there is nothing to press", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    expect([comparing(page).saved, choose(page, { keep: ["height"] })]).toEqual([null, { refused: "changed" }]);
  });

  it("something that is begun and then ended lets the same press work (E05-REQ-32)", async () => {
    const page = await clash();
    page.reading.inUse = WALL;
    expect(choose(page, { keep: ["height"] })).toEqual({ refused: "inUse" });
    page.reading.inUse = null;
    expect(choose(page, { keep: ["height"] })).toEqual({ isSent: true });
  });
});

describe("changed once more, or refused (E05-REQ-28, 29)", () => {
  const afterwards: [string, (page: Page) => Promise<void>][] = [
    ["refused as changed", async (page) => {
      await page.refuse(0, "item_changed");
      await theyChange(page, { height: 9 }, 3);
    }],
    ["heard of before the store has answered", async (page) => {
      await theyChange(page, { height: 9 }, 3);
      await page.refuse(0, "item_changed");
    }],
    ["with the reply lost, and found changed since", async (page) => {
      page.theirs(WALL, { height: 7 });
      page.theirs(WALL, { height: 9 });
      page.reading.answer = async () => page.found();
      await page.sent[0]!.answer(NO_ANSWER);
      await page.pass();
      await page.refuse(1, "operation_expired");
    }],
  ];
  for (const [what, then] of afterwards) {
    it(`${what}: nothing is written over, and a new conflict has the chosen values as one's own`, async () => {
      const page = await clash({ height: 4, name: "Mine" });
      choose(page, { keep: ["name"] });
      await settled();
      await then(page);
      expect(state(page)).toBe(CONFLICT);
      const data = comparing(page);
      expect([data.mine.name, data.mine.height, data.base!.height]).toEqual(["Mine", 7, 7]);
      expect(comparison("obstruction", data).own.map(({ key }) => key)).toEqual(["name"]);
      expect(page.sent.every(({ body }) => body.changes[0].version === 2)).toBe(true);
    });
  }

  it("three times in a row", async () => {
    const page = await clash();
    for (let version = 3; version < 6; version += 1) {
      expect(choose(page, { keep: ["height"] })).toEqual({ isSent: true });
      await settled();
      const n = page.sent.length - 1;
      expect([page.change(n).version, page.change(n).values]).toEqual([version - 1, { height: 4 }]);
      await page.refuse(n, "item_changed");
      expect(comparing(page).saved).toBeNull();
      await theyChange(page, { height: 7 + version }, version);
      expect(state(page)).toBe(CONFLICT);
    }
  });

  it("deleted before the store has the change: a conflict with a deleted item", async () => {
    const page = await clash();
    choose(page, { keep: ["height"] });
    await settled();
    await page.refuse(0, "item_not_found");
    expect([state(page), comparing(page).saved, comparing(page).mine.height]).toEqual([CONFLICT, { values: null }, 4]);
  });

  it("refused for another reason: Unsaved with that reason, and sent on the compared version once corrected", async () => {
    const page = await clash();
    choose(page, { keep: ["height"] });
    await settled();
    await page.refuse(0, "invalid_input", { field: "changes.0.values.height" });
    expect([state(page), page.barrier(WALL)!.height]).toEqual([UNSAVED, 4]);
    await page.edit(WALL, { height: 5 });
    expect([page.change(1).version, page.change(1).values]).toEqual([2, { height: 5 }]);
  });

  for (const keep of [["height"], []]) {
    it(`the page fails as it shows the result of ${keep.length ? "one's own value" : "the saved values"}: nothing is sent, and the edit is listed (E05-REQ-06)`, async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const page = await clash();
      page.cannotShow.next = true;
      // Nothing is said to be being saved or shown: the page failed.
      expect(choose(page, { keep })).toEqual({ isFailed: true });
      await settled();
      expect([page.sent, state(page), page.barrier(WALL)!.height, page.failures.count]).toEqual([[], UNSAVED, 4, 1]);
      expect(asQueue(page).comparing(wallRef())).toBeNull();
      // The edit is kept and can be copied, against the version it was made on.
      expect(page.queue.kept()).toEqual([expect.objectContaining({ id: WALL, action: "change", version: 1, values: { height: 4 } })]);
    });
  }
});

describe("deleted by someone else (E05-REQ-30)", () => {
  it("let go: gone from the page, and nothing is sent", async () => {
    const page = await deletedByThem();
    expect(choose(page, { isLetGo: true })).toEqual({ isSent: false });
    await settled();
    expect([page.barrier(WALL), page.states(), page.sent]).toEqual([undefined, [], []]);
  });

  it("added again: one new item with a new identifier and the person's values, once for two presses", async () => {
    const page = await deletedByThem({ height: 4, name: "Mine" });
    const [shown, id] = [comparing(page), uuid()];
    expect(choose(page, { addAs: id }, shown)).toEqual({ isSent: true });
    expect(choose(page, { addAs: uuid() }, shown)).toEqual({ refused: "over" });
    await settled();
    expect([page.barrier(WALL), page.barrier(id)]).toEqual([undefined, expect.objectContaining({ name: "Mine", height: 4 })]);
    expect([page.sent.length, page.change(0).action, page.change(0).id, page.change(0).values!.height]).toEqual([1, "add", id, 4]);
    expect(page.states()).toEqual([[id, SAVING]]);
  });

  it("added again on a full floor: listed as Unsaved with the floor's reason, and nothing is gone", async () => {
    const page = await deletedByThem();
    const id = uuid();
    choose(page, { addAs: id });
    await settled();
    await page.refuse(0, "item_limit");
    expect([state(page, id), page.barrier(id)!.height]).toEqual([UNSAVED, 4]);
    expect(page.reasons()[0]![1]).toContain("already has");
  });

  it("added again without a connection: sent later", async () => {
    const page = await deletedByThem();
    const id = uuid();
    choose(page, { addAs: id });
    await settled();
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    expect([page.sent.length, page.change(1).id]).toEqual([2, id]);
    await page.save(1);
    expect(page.states()).toEqual([]);
  });

  it("the page fails as it shows them: the old item stays, and nothing is sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await deletedByThem();
    page.cannotShow.next = true;
    choose(page, { addAs: uuid() });
    await settled();
    expect([page.sent, page.barrier(WALL)!.height, state(page)]).toEqual([[], 4, UNSAVED]);
  });

  it("a press for keeping values of an item that is gone, and one for letting go an item that is there, do nothing", async () => {
    const deleted = await deletedByThem();
    expect(choose(deleted, { keep: ["height"] })).toEqual({ refused: "changed" });
    const there = await clash();
    expect([choose(there, { isLetGo: true }), choose(there, { addAs: uuid() }), choose(there, { isDelete: true })]).toEqual([{ refused: "changed" }, { refused: "changed" }, { refused: "changed" }]);
    expect([deleted.sent, there.sent, there.barrier(WALL)!.height]).toEqual([[], [], 4]);
  });
});

describe("deleted by the person (E05-REQ-31)", () => {
  for (const mine of [undefined, { height: 4 }]) {
    const what = mine ? "with an edit of their own before it" : "with no edit before it";
    it(`${what}: delete it, on the version that was shown`, async () => {
      const page = await deletedHere(mine);
      expect(choose(page, { isDelete: true })).toEqual({ isSent: true });
      await settled();
      expect([page.barrier(WALL), page.change(1)]).toEqual([undefined, { action: "delete", item: "obstruction", id: WALL, version: 2 }]);
      await page.save(1);
      expect(page.states()).toEqual([]);
    });

    it(`${what}: delete it, and it changes once more: back with the saved values, and a new comparison`, async () => {
      const page = await deletedHere(mine);
      choose(page, { isDelete: true });
      await settled();
      await page.refuse(1, "item_changed");
      await theyChange(page, { height: 9, blocksViews: false }, 3);
      expect([state(page), comparing(page).isDeletedHere, comparing(page).saved!.version]).toEqual([CONFLICT, true, 3]);
      // Nothing of the person's that they gave up with the deletion is back.
      expect(comparison("obstruction", comparing(page)).own).toEqual([]);
      expect(page.barrier(WALL)).toMatchObject({ height: 3, enabled: false });
      expect(page.held.has(WALL)).toBe(true);
    });
  }

  it("keep it: shown as saved, with the chosen own value over it", async () => {
    const page = await deletedHere({ height: 4 });
    expect(choose(page, { keep: ["height"] })).toEqual({ isSent: true });
    await settled();
    expect(page.barrier(WALL)).toMatchObject({ height: 4, enabled: false });
    expect([page.change(1).version, page.change(1).values]).toEqual([2, { height: 4 }]);
  });

  it("delete it, and the page fails as it takes the item away: listed as changed, not as deleted by someone else", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await deletedHere();
    page.cannotShow.next = true;
    choose(page, { isDelete: true });
    await settled();
    expect([page.sent.length, state(page), page.barrier(WALL) !== undefined]).toEqual([1, UNSAVED, true]);
    expect(page.reasons()[0]![1]).toBe("not saved: someone else changed this.");
  });

  it("keep it with nothing of one's own: nothing is sent", async () => {
    const page = await deletedHere();
    expect(choose(page, { keep: [] })).toEqual({ isSent: false });
    await settled();
    expect([page.sent.length, page.states(), page.barrier(WALL)!.enabled]).toEqual([1, [], false]);
  });

  it("both deleted it: it is done", async () => {
    const page = await deletedHere();
    page.held.delete(WALL);
    await news(page, operation([], [gone(2)]));
    expect([page.states(), page.barrier(WALL), page.sent.length]).toEqual([[], undefined, 1]);
  });
});

describe("it stays until one of three things ends it (E05-REQ-34; INV-3, INV-4)", () => {
  it("newer values, a deletion, own edits and a role lost and given back leave it in conflict", async () => {
    const page = await clash();
    await theyChange(page, { height: 8 }, 3);
    await page.edit(WALL, { height: 5 });
    page.editing.may = false;
    page.queue.mayEditChanged();
    await settled();
    expect([state(page), comparing(page).mine.height, comparing(page).saved!.version, page.sent]).toEqual([CONFLICT, 5, 3, []]);
    page.editing.may = true;
    page.queue.resume();
    await settled();
    // A choice clears the mark of the time without the right to edit.
    expect(choose(page, { keep: ["height"] })).toEqual({ isSent: true });
    await settled();
    expect([page.change(0).version, page.change(0).values]).toEqual([3, { height: 5 }]);
  });

  it("set to what is saved, or saved by another with just the person's values", async () => {
    const set = await clash();
    await set.edit(WALL, { height: 7 });
    expect([set.states(), set.sent]).toEqual([[], []]);
    const theirs = await clash();
    await theyChange(theirs, { height: 4 }, 3);
    expect([theirs.states(), theirs.sent]).toEqual([[], []]);
  });

  it("deleted by another and then by the person: over", async () => {
    const page = await deletedByThem();
    await page.remove(WALL);
    expect([page.states(), page.sent]).toEqual([[], []]);
  });
});

describe("what is chosen beforehand, and what a change takes back (E05-REQ-22, 27)", () => {
  const data = (saved: Obj, mine: Obj) => ({ base: { height: 3, name: "W", blocksViews: true }, mine: { height: 3, name: "W", blocksViews: true, ...mine }, saved: { version: 2, values: { height: 3, name: "W", blocksViews: true, ...saved } }, sent: [] });
  const held = (before: Obj, of: ReturnType<typeof data>, mayChoose = true) => heldChoices(before as never, of, comparison("obstruction", of), mayChoose) as Obj;
  const sides = (chosen: Obj) => Object.fromEntries(Object.entries(chosen).map(([key, { side, again }]: [string, any]) => [key, [side, again]]));

  it("one's own where the saved one is as it was, and nothing where both changed or the base is not known", () => {
    expect(sides(held({}, data({ name: "Theirs", height: 7 }, { height: 4, blocksViews: false })))).toEqual({ height: [null, false], blocksViews: ["mine", false] });
    const unknown = { ...data({ height: 7 }, { height: 4 }), base: null } as never;
    expect(sides(heldChoices({}, unknown, comparison("obstruction", unknown), true) as Obj)).toEqual({ height: [null, false] });
  });

  it("only the choice between the changed values goes, one chosen beforehand too", () => {
    const before = held({}, data({}, { height: 4, name: "Mine" }));
    expect(sides(before)).toEqual({ height: ["mine", false], name: ["mine", false] });
    expect(sides(held(before, data({ height: 7 }, { height: 4, name: "Mine" })))).toEqual({ height: [null, true], name: ["mine", false] });
    // One's own value changes too, as by a text's two seconds.
    expect(sides(held(before, data({}, { height: 4, name: "Mine, again" })))).toEqual({ height: ["mine", false], name: [null, true] });
    // And back again: the choice that was taken back stays taken back.
    const taken = held(before, data({ height: 7 }, { height: 4, name: "Mine" }));
    expect(sides(held(taken, data({}, { height: 4, name: "Mine" }))).height).toEqual([null, true]);
  });

  it("a choice whose row left, as both sides came to be the same, is taken back when it returns with a saved value that changed in between", () => {
    const first = data({ height: 5 }, { height: 4 });
    const chosen = { ...held({}, first), height: { ...held({}, first).height, side: "mine" } };
    const same = held(chosen, data({ height: 4 }, { height: 4 }));
    expect(sides(same).height).toEqual([null, true]);
    expect(sides(held(same, first)).height).toEqual([null, true]);
    // And one that never left is kept.
    expect(sides(held(chosen, first)).height).toEqual(["mine", false]);
  });

  it("without the right to edit, and for a deleted item, none is kept; while the saved version is not known, all wait", () => {
    const of = data({}, { height: 4 });
    const before = held({}, of);
    expect(held(before, of, false)).toEqual({});
    const deleted = { ...of, saved: { values: null } } as never;
    expect(heldChoices(before as never, deleted, comparison("obstruction", deleted), true)).toEqual({});
    const waiting = { ...of, saved: null } as never;
    expect(heldChoices(before as never, waiting, comparison("obstruction", waiting), true)).toEqual(before);
  });
});

// Every kind of item (E05-REQ-23, 24): one change with just the chosen own values, on the version that was shown.

const [PROJECT, BUILDING, FLOOR, C1, C2, ITEM] = [uuid(), uuid(), uuid(), uuid(), uuid(), uuid()];
const POINT = (n: number) => ({ lat: 41.88 + n / 10000, lng: -87.63 });
const camera = { type: "camera", name: "Gate", ...POINT(1), bearing: 180, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed", sensorWidth: 8 * Math.tan(Math.PI / 5), aspectRatio: 16 / 9, tilt: 0, targetHeight: 0, imageWidth: 1920, networked: true, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 };
const TEXTS: Record<string, string[]> = { device: ["name", "model", "mounting", "requirement", "notes"], obstruction: ["name"], route: ["name"], zone: ["name"], note: ["title", "notes"], placement: ["name", "filename"] };
/** An item as the server answers it, from the values that the page saves. */
function served(item: string, id: string, version: number, values: Obj, floorId: string | null = FLOOR) {
  const made = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, TEXTS[item]?.includes(name) ? nameOf(value as string) : value]));
  if (item === "device") made.label = "C-01";
  if (item === "note") made.measurements = (values.measurements as Obj[]).map((row) => ({ ...row, label: nameOf(row.label as string) }));
  return { item, id, version, floorId: item === "capacity" ? null : floorId, values: made };
}

function kindPage(item: string, id: string, values: Obj) {
  const contents = {
    id: PROJECT, name: "Plant", serverTime: SERVER_TIME,
    buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }],
    floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }],
    items: [served("device", C1, 1, item === "device" ? values : camera), served("device", C2, 1, { ...camera, name: "Door", ...POINT(2) }), ...(item === "device" || item === "building" || item === "floor" ? [] : [served(item, id, 1, values)])],
  };
  const sent: Obj[] = [];
  const answers: ((reply: unknown) => void)[] = [];
  const queue = createItemQueue({
    contents, accountId: "account-1", mayEdit: () => true, isInUse: () => false, later: () => {}, clock: { now: () => Date.parse(SERVER_TIME), guess: () => Date.parse(SERVER_TIME), set: () => {} },
    onTakeIn: (items: unknown) => { project = withTakenIn(project as never, items as never) as never; void queue.take(project); },
    ask: (body: Obj) => new Promise((resolve) => { sent.push(body); answers.push(resolve); }),
  } as never) as any;
  let project = sharedProjectModel(contents as never) as unknown as Obj;
  queue.open();
  void queue.take(project);
  const find = () => (everyItemIn(project as never) as Obj[]).find((one) => one.item === item && one.id === id)!;
  return {
    queue, sent,
    values: () => (ITEM_KINDS as any)[item].values(find().object) as Obj,
    async edit(part: Obj) {
      const now = find();
      const next = { ...(ITEM_KINDS as any)[item].values(now.object), ...part };
      if (item === "building" || item === "floor") project = { ...project, [`${item}s`]: project[`${item}s`].map((one: Obj) => (one.id === id ? { ...one, name: next.name } : one)) };
      else project = withItem(project as never, now as never, objectOf(item as never, id, next as never, now.object as never) as never) as never;
      void queue.take(project);
      await settled();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    /** The store refuses what was sent, as made on an old version. */
    async refuse() {
      answers.at(-1)!(refused("item_changed"));
      await settled();
    },
    /** Someone else saves version 2, changing `part`. */
    async theirs(part: Obj) {
      const now = { ...(item === "building" ? { name: "Building A" } : item === "floor" ? { name: "Ground floor", buildingId: BUILDING } : values), ...part };
      const named = item === "building" || item === "floor" ? { id, version: 2, name: nameOf(now.name as string), ...(item === "floor" ? { buildingId: BUILDING } : {}) } : null;
      await news({ queue }, operation(named ? [] : [served(item, id, 2, now)], [], named ? { [`${item}s`]: [named] } : {}));
    },
  };
}

const ring = (n: number) => [POINT(n), { lat: 41.885, lng: -87.64 }, { lat: 41.89, lng: -87.64 }];
const plan = { ...POINT(1), width: 140, height: 105, rotation: 0, opacity: 0.6, visible: true, locked: false, name: "Plan", filename: "plan.png", sourcePdf: null };
/** For each kind: its values, what the person changes, what the other does, which of the person's are chosen, and what is then sent. */
const KINDS: [string, string, Obj, Obj, Obj, string[], Obj][] = [
  ["a camera: its name as own, its height as saved", "device", camera, { name: "Mine", height: 4 }, { height: 7, bearing: 90 }, ["name"], { name: "Mine" }],
  ["a camera's position, of which the other changed one part: the whole as shown under Yours", "device", camera, { lat: POINT(5).lat, lng: POINT(5).lng - 0.001 }, { lat: POINT(7).lat }, ["lat", "lng"], { lat: POINT(5).lat, lng: POINT(5).lng - 0.001 }],
  ["a camera's lens", "device", camera, { lens: 8, fov: 40 }, { lens: 6 }, ["lens", "sensorWidth", "fov"], { lens: 8, fov: 40 }],
  // A reader has a lens and no sensor width, which the row of its lens names all the same.
  ["a reader's lens", "device", { type: "reader", name: "R", ...POINT(1), bearing: 180, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed", networked: true, poeWatts: 5 }, { lens: 8, fov: 40 }, { lens: 6 }, ["lens", "sensorWidth", "fov"], { lens: 8, fov: 40 }],
  ["a wall", "obstruction", { type: "wall", name: "W", points: [POINT(1), POINT(2)], height: 3, blocksViews: true }, { height: 4, name: "Mine" }, { blocksViews: false }, ["height"], { height: 4 }],
  ["a route's path, of which the other changed a part", "route", { name: "R", fromDeviceId: C1, toDeviceId: C2, via: [], cableType: "cat6", slackPercent: 10 }, { via: [POINT(3)] }, { fromDeviceId: C2, toDeviceId: C1, slackPercent: 20 }, ["fromDeviceId", "toDeviceId", "via"], { fromDeviceId: C1, toDeviceId: C2, via: [POINT(3)] }],
  ["a zone", "zone", { name: "Z", type: "other", targetLevel: null, targetPercent: 80, points: ring(1) }, { targetPercent: 90, name: "Mine" }, { points: ring(2) }, ["targetPercent"], { targetPercent: 90 }],
  ["a note", "note", { title: "N", notes: "", measurements: [], anchor: { kind: "point", ...POINT(1) } }, { title: "Mine", notes: "Text" }, { anchor: { kind: "point", ...POINT(3) } }, ["notes"], { notes: "Text" }],
  ["a drawing's place, of which the other changed a part", "placement", plan, { lat: POINT(5).lat }, { rotation: 30, opacity: 0.4 }, ["filename", "sourcePdf", "lat", "lng", "width", "height", "rotation"], { lat: POINT(5).lat, rotation: 0 }],
  ["analysis settings", "analysis", { area: null, targetHeight: 0 }, { area: { points: ring(1) }, targetHeight: 1 }, { targetHeight: 2 }, ["area"], { area: { points: ring(1) } }],
  ["capacity settings", "capacity", { retentionDays: 30 }, { retentionDays: 60 }, { retentionDays: 90 }, ["retentionDays"], { retentionDays: 60 }],
  ["a building's name", "building", { name: "Building A" }, { name: "Mine" }, { name: "Theirs" }, ["name"], { name: "Mine" }],
  ["a floor's name", "floor", { name: "Ground floor", buildingId: BUILDING }, { name: "Mine" }, { name: "Theirs" }, ["name"], { name: "Mine" }],
];
const idOf = (item: string) => (item === "device" ? C1 : item === "placement" || item === "analysis" ? FLOOR : item === "capacity" ? PROJECT : item === "building" ? BUILDING : item === "floor" ? FLOOR : ITEM);

describe("every kind of item (E05-REQ-23, 24)", () => {
  for (const [what, item, values, mine, theirs, keep, expected] of KINDS) {
    it(what, async () => {
      const id = idOf(item);
      const other = kindPage(item, id, values);
      await other.edit(mine);
      await other.refuse();
      await other.theirs(theirs);
      const data = other.queue.comparing({ item, id }) as Data;
      expect(data, "in conflict").not.toBeNull();
      const sent = other.sent.length;
      expect(other.queue.choose({ item, id }, data, { keep })).toEqual({ isSent: true });
      await settled();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(other.sent.length).toBe(sent + 1);
      const [change] = other.sent.at(-1)!.changes;
      expect(change.version).toBe(2);
      expect(change.action === "rename" ? { name: change.name } : change.values).toEqual(expected);
      // The page has the saved values with the chosen own ones over them.
      const chosen = Object.fromEntries(keep.filter((name) => name in data.mine).map((name) => [name, data.mine[name]]));
      expect(other.values()).toEqual({ ...data.saved!.values, ...chosen });
      // The queue holds no name that the kind does not have: with one, the item would never again be as the store has it.
      expect(Object.entries(other.queue.unsaved({ item, id }).page).filter(([, value]) => value === undefined)).toEqual([]);
    });
  }

  it("settings that two people add, the saved ones for all: nothing is sent, and the next edit goes on the saved version (E05-REQ-25)", async () => {
    const id = PROJECT;
    const contents = { id, name: "Plant", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items: [] };
    // A page whose project has no capacity settings yet, which it adds as another does.
    let project = sharedProjectModel(contents as never) as unknown as Obj;
    const sent: Obj[] = [];
    const queue = createItemQueue({
      contents, accountId: "account-1", mayEdit: () => true, isInUse: () => false, later: () => {}, clock: { now: () => Date.parse(SERVER_TIME), guess: () => Date.parse(SERVER_TIME), set: () => {} },
      onTakeIn: (items: unknown) => { project = withTakenIn(project as never, items as never) as never; void queue.take(project); },
      ask: (body: Obj) => new Promise(() => void sent.push(body)),
    } as never) as any;
    queue.open();
    void queue.take(project);
    project = { ...project, capacity: { retentionDays: 45 } };
    void queue.take(project);
    await news({ queue }, operation([served("capacity", id, 1, { retentionDays: 90 })]));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const data = queue.comparing({ item: "capacity", id }) as Data;
    expect([data.base, comparison("capacity", data as never).own.map(({ whose }) => whose)]).toEqual([null, ["unknown"]]);
    const before = sent.length;
    expect(queue.choose({ item: "capacity", id }, data, { keep: [] })).toEqual({ isSent: false });
    await settled();
    expect([sent.length, project.capacity.retentionDays, queue.comparing({ item: "capacity", id })]).toEqual([before, 90, null]);
  });
});

describe("the other cells of the table (E05-REQ-34)", () => {
  it("while the saved version is not known: an own edit is the person's value, and a deletion is shown as one", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    await page.edit(WALL, { height: 5 });
    expect([state(page), comparing(page).saved, comparing(page).mine.height, page.sent.length]).toEqual([CONFLICT, null, 5, 1]);
    await news(page, operation([], [gone(1)]));
    expect(comparing(page).saved).toEqual({ values: null });
  });

  it("deleted by someone else: an own edit stays deleted, and a Viewer can press nothing", async () => {
    const page = await deletedByThem();
    await page.edit(WALL, { height: 6 });
    expect([state(page), comparing(page).saved, comparing(page).mine.height]).toEqual([CONFLICT, { values: null }, 6]);
    page.editing.may = false;
    expect([choose(page, { isLetGo: true }), choose(page, { addAs: uuid() })]).toEqual([{ refused: "viewer" }, { refused: "viewer" }]);
    expect([page.sent, page.barrier(WALL)!.height]).toEqual([[], 6]);
  });

  it("deleted by the person: an edit of the item that is back says that they want it, and it is no longer a deletion", async () => {
    const page = await deletedHere();
    await page.edit(WALL, { height: 6 });
    expect([state(page), comparing(page).isDeletedHere, comparison("obstruction", comparing(page)).own.map(({ key }) => key)]).toEqual([CONFLICT, false, ["height"]]);
    expect([choose(page, { isDelete: true }), page.sent.length]).toEqual([{ refused: "changed" }, 1]);
  });

  it("while the choice is being saved, an edit waits and goes after it, on the version that the save made", async () => {
    const page = await clash();
    choose(page, { keep: ["height"] });
    await settled();
    await page.edit(WALL, { height: 6 });
    expect([state(page), page.sent.length, asQueue(page).comparing(wallRef())]).toEqual([SAVING, 1, null]);
    await page.save(0);
    expect([page.change(1).version, page.change(1).values]).toEqual([3, { height: 6 }]);
  });
});

describe("a route and a zone that were deleted are added again (E05-REQ-30)", () => {
  for (const [what, item, values, mine] of [KINDS[5]!, KINDS[6]!].map(([what, item, values, mine]) => [what, item, values, mine] as const)) {
    it(`${item}: ${what}`, async () => {
      const page = kindPage(item, ITEM, values);
      await page.edit(mine);
      await page.refuse();
      await news({ queue: page.queue }, operation([], [{ item, id: ITEM, version: 1 }]));
      const data = page.queue.comparing({ item, id: ITEM }) as Data;
      const id = uuid();
      expect(page.queue.choose({ item, id: ITEM }, data, { addAs: id })).toEqual({ isSent: true });
      await settled();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const [change] = page.sent.at(-1)!.changes;
      expect([change.action, change.item, change.id, change.values]).toEqual(["add", item, id, data.mine]);
    });
  }
});

describe("only what may be the person's own save is said to be theirs (E05-REQ-14, 23)", () => {
  /** Bo saves `values` of the item, and the page hears of it. */
  async function bo(page: Page, id: string, values: Obj) {
    page.theirs(id, values);
    await news(page, operation([structuredClone(page.held.get(id))]));
  }
  const rowsOf = (page: Page, id: string) => {
    const view = comparison("obstruction", comparing(page, id));
    return [...view.own, ...view.other].map(({ key, whose }) => [key, whose]).sort();
  };
  /** After the person's own save: Bo's height is shown, the person renames, and Bo changes the height again. */
  async function later(page: Page, id: string) {
    await bo(page, id, { height: 5 });
    expect([state(page, id), page.barrier(id)!.height]).toEqual([undefined, 5]);
    page.type(id, { name: "Mine" });
    await bo(page, id, { height: 6 });
    // The height is Bo's alone, and no press can take it back.
    expect(rowsOf(page, id)).toEqual([["height", "other"], ["name", "own"]]);
    expect(choose(page, { keep: ["name"] }, comparing(page, id), id)).toEqual({ isSent: true });
    await settled();
    expect(page.change(page.sent.length - 1).values).toEqual({ name: "Mine" });
  }

  for (const lost of [false, true]) {
    it(`an own addition, its reply ${lost ? "lost and the repeat saved" : "come"}`, async () => {
      const page = pageWith(wallOf(OTHER, 1));
      const id = uuid();
      await page.draw(id);
      if (lost) {
        await page.sent[0]!.answer(NO_ANSWER);
        await page.pass();
        await page.save(1);
      } else await page.save(0);
      await later(page, id);
    });
  }

  for (const [what, read] of [["the repeat saved", false], ["found made by a reading", true]] as const) {
    it(`an own change, its reply lost and ${what}`, async () => {
      const page = pageWith(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      if (read) {
        const reply = page.make(0);
        page.reading.answer = async () => page.found();
        await page.sent[0]!.answer(NO_ANSWER);
        await page.pass();
        await page.refuse(1, "operation_expired");
        expect([reply.status, page.states()]).toEqual([200, []]);
      } else {
        await page.sent[0]!.answer(NO_ANSWER);
        await page.pass();
        await page.save(1);
      }
      await later(page, WALL);
    });
  }

  it("once a later version is the base, no addition counts, though a value of it was tried since", async () => {
    const page = pageWith(wallOf(OTHER, 1));
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.save(1);
    await bo(page, id, { height: 5 });
    await page.edit(id, { height: 7 });
    await page.refuse(2, "item_changed");
    await page.edit(id, { height: 5 });
    await bo(page, id, { height: 6 });
    expect(rowsOf(page, id)).toEqual([["height", "other"]]);
  });

  it("a sending of an addition that was never saved: once another of them is, what it set is not the person's change", async () => {
    const page = pageWith(wallOf(OTHER, 1));
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(1, "invalid_input", { field: "changes.0.values.height" });
    await page.edit(id, { height: 4 });
    await page.save(2);
    page.type(id, { name: "Mine" });
    await bo(page, id, { height: 6 });
    expect(rowsOf(page, id)).toEqual([["height", "other"], ["name", "own"]]);
  });

  it("an addition found made and changed since, whose sendings differed: a value of an earlier one may be the person's own save", async () => {
    const page = pageWith(wallOf(OTHER, 1));
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(id, { height: 4 });
    // The first sending is not found, and the wall goes anew, with the present values.
    await page.pass();
    page.reading.answer = async () => page.found();
    await page.refuse(1, "operation_expired");
    expect([page.sent.length, page.change(2).values!.height]).toEqual([3, 4]);
    await page.sent[2]!.answer(NO_ANSWER);
    // A value set since, so that what the reading finds is not taken for what may have been saved of the page's present one.
    await page.edit(id, { height: 5 });
    // The first arrives after all, with its height of 3, and Bo renames the wall.
    page.make(0);
    page.theirs(id, { name: nameOf("Bo's") });
    await page.pass();
    await page.refuse(3, "operation_expired");
    // An addition that was tried before is looked for after a wait.
    await page.pass();
    expect([state(page, id), comparing(page, id).stuck, comparing(page, id).base!.height]).toEqual([CONFLICT, "changed", 4]);
    expect(rowsOf(page, id)).toEqual([["height", "unknown"], ["name", "other"]]);
  });
});

describe("what keeps a press from acting where the values shown are still there", () => {
  it("the queue stopped for the role, though the page still says that the person may edit", async () => {
    const page = await clash();
    await page.edit(OTHER, { height: 5 });
    await page.refuse(0, "access_changed");
    expect([choose(page, { keep: ["height"] }), page.sent.length]).toEqual([{ refused: "viewer" }, 1]);
  });

  it("the queue stopped for the session: the choice has it go on, as an edit does", async () => {
    const page = await clash();
    await page.edit(OTHER, { height: 5 });
    await page.refuse(0, "not_signed_in");
    expect(page.sent.length).toBe(1);
    expect(choose(page, { keep: ["height"] })).toEqual({ isSent: true });
    await settled();
    expect(page.sent.length).toBe(2);
  });

  it("the person deleted the item after the panel was drawn: Use these choices would take the deletion back", async () => {
    const page = await clash();
    const shown = comparing(page);
    await page.remove(WALL);
    expect([comparing(page).isDeletedHere, comparing(page).mine]).toEqual([true, shown.mine]);
    expect(choose(page, { keep: ["height"] }, shown)).toEqual({ refused: "changed" });
  });

  it("an item of a kind that nobody can delete yet, said to be deleted, is not added again", async () => {
    const page = kindPage("device", C1, camera);
    await page.edit({ height: 4 });
    await page.refuse();
    await news({ queue: page.queue }, operation([], [{ item: "device", id: C1, version: 1 }]));
    const data = page.queue.comparing({ item: "device", id: C1 }) as Data;
    expect([data.saved, page.queue.choose({ item: "device", id: C1 }, data, { addAs: uuid() })]).toEqual([{ values: null }, { refused: "changed" }]);
  });

  it("a choice leaves nothing tried: what is kept of it are the chosen values alone", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    await page.edit(WALL, { height: 3, name: "Mine" });
    await theyChange(page, { height: 7 }, 2);
    choose(page, { keep: ["name"] });
    await settled();
    expect(page.queue.kept()).toEqual([expect.objectContaining({ values: { name: "Mine" } })]);
  });
});
