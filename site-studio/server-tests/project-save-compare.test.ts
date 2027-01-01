import { afterEach, describe, expect, it, vi } from "vitest";
import type { SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { comparison } from "../src/sync/conflict.js";
import { CONFLICT, SAVING, UNSAVED } from "../src/sync/saveState.js";
import { OTHER, WALL, brokenRule, pageWith, settled, uuid, wallOf } from "./save-queue-helpers";

// What the queue answers of an item in conflict (version 6 story 2.5, story 2; E05-REQ-08, 09, 12, 17): when an item is one,
// and the four things that are compared, all of one moment.

const at = "2026-12-24T12:00:05.000Z";
const by = { accountId: "account-2", name: "Bo", tokenName: null };
type Page = ReturnType<typeof pageWith>;
type Compared = { stuck: string; isDeletedHere: boolean; base: Record<string, unknown> | null; mine: Record<string, unknown>; saved: { version?: number; values: Record<string, unknown> | null } | null; by?: unknown; at?: unknown; sent: Record<string, unknown>[] } | null;
const comparing = (page: Page, id = WALL) => (page.queue as unknown as { comparing(of: unknown): Compared }).comparing({ item: "obstruction", id });
const takeNews = (page: Page, operations: unknown[]) => (page.queue as unknown as { takeNews(of: unknown): boolean }).takeNews(operations);

const wall = (id: string, version: number, values: Record<string, unknown> = {}) => {
  const made = wallOf(id, version);
  return { ...made, values: { ...made.values, ...values } } as SavedItem;
};
let sequence = 0;
const operation = (items: unknown[], deleted: unknown[] = []) => ({ sequence: (sequence += 1), at, by, changed: { buildings: [], floors: [], items }, deleted });
async function news(page: Page, ...operations: ReturnType<typeof operation>[]) {
  expect(takeNews(page, operations)).toBe(true);
  await settled();
}
const gone = (version: number) => ({ item: "obstruction", id: WALL, version });
const two = () => pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
/** The reply is lost, and the request sent again is by then too old: the project is read for it. */
async function lostThenRead(page: Page) {
  page.reading.answer = async () => page.found();
  await page.sent[0]!.answer(NO_ANSWER);
  await page.pass();
  await page.refuse(1, "operation_expired");
}
const state = (page: Page, id = WALL) => page.states().find(([one]) => one === id)?.[1];
afterEach(() => {
  expect(brokenRule.splice(0)).toEqual([]);
  vi.restoreAllMocks();
});

describe("each cause is a conflict (E05-REQ-08)", () => {
  const causes: [string, (page: Page) => Promise<void>, { stuck: string; saved: "values" | "deleted" | "unknown"; by?: boolean; isDeletedHere?: boolean }][] = [
    ["changed, told by news", async (page) => { page.type(WALL, { height: 4 }); await news(page, operation([wall(WALL, 2, { height: 7 })])); }, { stuck: "changed", saved: "values", by: true }],
    ["deleted, told by news", async (page) => { page.type(WALL, { height: 4 }); await news(page, operation([], [gone(1)])); }, { stuck: "deleted", saved: "deleted", by: true }],
    ["changed, by a refusal", async (page) => { await page.edit(WALL, { height: 4 }); await page.refuse(0, "item_changed"); }, { stuck: "changed", saved: "unknown" }],
    ["deleted, by a refusal", async (page) => { await page.edit(WALL, { height: 4 }); await page.refuse(0, "item_not_found"); }, { stuck: "deleted", saved: "deleted" }],
    ["may have been saved, and changed since, by a reading", async (page) => {
      await page.edit(WALL, { height: 4 });
      page.theirs(WALL, { height: 7 });
      page.theirs(WALL, { height: 8 });
      await lostThenRead(page);
    }, { stuck: "changedSince", saved: "values" }],
    ["may have been saved, and deleted since, by a reading", async (page) => {
      await page.edit(WALL, { height: 4 });
      page.held.delete(WALL);
      await lostThenRead(page);
    }, { stuck: "deletedSince", saved: "deleted" }],
    ["a deletion taken back as the item was changed", async (page) => { await page.remove(WALL); await page.refuse(0, "item_changed"); }, { stuck: "changed", saved: "unknown", isDeletedHere: true }],
  ];
  for (const [what, make, expected] of causes) {
    it(`${what}: Conflict, with what the edit was made on and the person's values`, async () => {
      const page = two();
      await make(page);
      expect([state(page), page.header()]).toEqual([CONFLICT, [CONFLICT, 1]]);
      const data = comparing(page)!;
      expect([data.stuck, data.isDeletedHere]).toEqual([expected.stuck, Boolean(expected.isDeletedHere)]);
      expect(data.base).toMatchObject({ height: 3 });
      expect(data.mine).toMatchObject({ height: expected.isDeletedHere ? 3 : 4 });
      expect(data.saved === null ? "unknown" : data.saved.values === null ? "deleted" : "values").toBe(expected.saved);
      expect(data.by !== undefined).toBe(Boolean(expected.by));
    });
  }

  it("the header counts them alone, with an item that is Unsaved and one on its way beside them", async () => {
    const page = two();
    const [waits, mine] = [uuid(), uuid()];
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    await page.edit(OTHER, { height: 5 });
    await page.refuse(1, "item_changed");
    await page.draw(waits);
    await page.refuse(2, "invalid_input");
    await page.draw(mine);
    expect(page.states()).toEqual([[WALL, CONFLICT], [OTHER, CONFLICT], [waits, UNSAVED], [mine, SAVING]]);
    expect(page.header()).toEqual([CONFLICT, 2]);
    expect([comparing(page, waits), comparing(page, mine), comparing(page, uuid())]).toEqual([null, null, null]);
  });

  it("an item that is saved, unsent, without an answer or on a page that failed is none", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = two();
    expect(comparing(page)).toBeNull();
    await page.edit(WALL, { height: 4 });
    expect(comparing(page)).toBeNull();
    await page.sent[0]!.answer(NO_ANSWER);
    expect([state(page), comparing(page)]).toEqual([UNSAVED, null]);
    const failed = two();
    await failed.edit(WALL, { height: 4 });
    await failed.refuse(0, "item_changed");
    failed.cannotShow.next = true;
    await news(failed, operation([wall(OTHER, 2, { height: 8 })]));
    expect([failed.states().map(([, one]) => one), comparing(failed)]).toEqual([[UNSAVED], null]);
  });
});

describe("the four things are of one moment (E05-REQ-12, 17)", () => {
  it("after a refusal nothing is known of the saved version until the check tells it; then each value is on its side, and a later version is drawn anew", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    expect(comparing(page)!.saved).toBeNull();
    await news(page, operation([wall(WALL, 2, { blocksViews: false })]));
    expect(comparing(page)!.saved!.version).toBe(2);
    let data = comparing(page)!;
    expect([data.by, data.at, data.sent]).toEqual([by, at, []]);
    const view = comparison("obstruction", data);
    expect(view.own.map(({ key, whose, saved, mine }) => [key, whose, saved, mine])).toEqual([["height", "own", [{ label: null, text: "3 m" }], [{ label: null, text: "4 m" }]]]);
    expect(view.other.map(({ key, saved, mine }) => [key, saved, mine])).toEqual([["blocksViews", [{ label: null, text: "No" }], null]]);
    // What the page is told of the row changes with it, so that the comparison is drawn again.
    const told = () => (page.list()[0]!.row as unknown as { seen: string }).seen;
    const before = told();
    await news(page, operation([wall(WALL, 3, { blocksViews: false, height: 9 })]));
    expect(told()).not.toBe(before);
    data = comparing(page)!;
    expect(comparison("obstruction", data).own.map(({ whose, saved }) => [whose, saved![0]!.text])).toEqual([["both", "9 m"]]);
    expect([data.saved!.version, data.base, data.mine.height]).toEqual([3, expect.objectContaining({ height: 3 }), 4]);
  });

  it("the deletion of an item whose own deletion was taken back, waiting for an edit begun, has been heard of too", async () => {
    const page = two();
    await page.remove(WALL);
    await page.refuse(0, "item_changed");
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    expect(comparing(page)!.saved).toEqual({ version: 2, values: expect.objectContaining({ height: 7 }) });
    page.reading.inUse = WALL;
    await news(page, operation([], [gone(2)]));
    expect([comparing(page)!.saved, comparing(page)!.by, page.waiting.at(-1)!.length]).toEqual([{ values: null }, by, 1]);
  });

  it("a value sent without an answer that the saved version has is not said to be changed by another", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    page.theirs(WALL, { blocksViews: false });
    page.theirs(WALL, { height: 4 });
    await lostThenRead(page);
    await page.edit(WALL, { height: 6 });
    const data = comparing(page)!;
    expect([data.stuck, data.sent]).toEqual(["changedSince", [expect.objectContaining({ height: 4 })]]);
    expect(comparison("obstruction", data).own.map(({ key, whose }) => [key, whose])).toEqual([["height", "unknown"]]);
  });

  it("a change that the store refused as made on an old version was not saved: set back, it is not the person's", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    await page.edit(WALL, { height: 3 });
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    expect(comparison("obstruction", comparing(page)!).own).toEqual([]);
    expect(comparison("obstruction", comparing(page)!).other.map(({ key, mine }) => [key, mine])).toEqual([["height", null]]);
  });

  it("nothing is sent by asking, and nothing changes", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    const before = JSON.stringify([page.states(), page.queue.kept(), page.barrier(WALL), page.reading.count]);
    for (let n = 0; n < 3; n += 1) comparing(page)!.mine.height = 99;
    expect([page.sent.length, JSON.stringify([page.states(), page.queue.kept(), page.barrier(WALL), page.reading.count])]).toEqual([1, before]);
  });
});
