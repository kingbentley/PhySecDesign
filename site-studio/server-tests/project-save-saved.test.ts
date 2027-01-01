import { afterEach, describe, expect, it, vi } from "vitest";
import type { SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { keptUpToDateLine } from "../src/projects/sharedProject.js";
import { unsavedText } from "../src/sync/unsavedText.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { FLOOR, OTHER, WALL, brokenRule, nameOf, pageWith, refused, settled, uuid, wallOf, type Project } from "./save-queue-helpers";

// What the page knows of the saved version (version 6 story 2.5, part 1; E05-REQ-01 to 07), each case by itself. The random
// runs of the queue are beside this file.

const at = "2026-12-24T12:00:05.000Z";
const by = { accountId: "account-2", name: "Bo", tokenName: null };
type Page = ReturnType<typeof pageWith>;
type Theirs = { version?: number; values: Record<string, unknown> | null; by?: unknown; at?: unknown } | null;
type Kept = { id: string; action: string; version: number | null; sent: unknown[]; values?: Record<string, unknown>; base?: Record<string, unknown>; why?: string };
type Queue = { takeNews(of: unknown): boolean; theirs(of: unknown): Theirs; kept(): Kept[]; unsaved(of: unknown): { values: Record<string, unknown> } | null; sendAgain(): void; tryNow(): void; lookAgain(): void; pressed(of: unknown): void; mayEditChanged(): void; resume(): void; isUnanswered(): boolean; hasFailed(): boolean };
const queueOf = (page: Page) => page.queue as unknown as Queue;

const wall = (id: string, version: number, values: Record<string, unknown> = {}) => {
  const made = wallOf(id, version);
  return { ...made, values: { ...made.values, ...values } } as SavedItem;
};
const operation = (items: unknown[], deleted: unknown[] = []) => ({ sequence: 1, at, by, changed: { buildings: [], floors: [], items }, deleted });
const gone = (id: string, version: number) => ({ item: "obstruction", id, version });
async function news(page: Page, ...operations: ReturnType<typeof operation>[]) {
  expect(queueOf(page).takeNews(operations)).toBe(true);
  await settled();
}
const theirs = (page: Page, id = WALL, item = "obstruction") => queueOf(page).theirs({ item, id });
const keptOf = (page: Page, id = WALL) => queueOf(page).kept().find((one) => one.id === id);
const two = () => pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
/** The reply is lost, and the request sent again is by then too old: the project is read for it. */
async function lostThenRead(page: Page, n: number) {
  await page.sent[n]!.answer(NO_ANSWER);
  await page.pass();
  await page.refuse(n + 1, "operation_expired");
}
const versions = (page: Page) => page.sent.map(({ body }) => body.changes[0].version);
afterEach(() => {
  expect(brokenRule.splice(0)).toEqual([]);
  vi.restoreAllMocks();
});

describe("the version that an edit was made on stays, and no other is sent (E05-REQ-01)", () => {
  const states: [string, (page: Page) => Promise<void>][] = [
    ["waits its turn", async (page) => { await page.edit(OTHER, { height: 4 }); await page.edit(WALL, { height: 4 }); }],
    ["was refused as changed", async (page) => { await page.edit(WALL, { height: 4 }); await page.refuse(0, "item_changed"); }],
    ["was made, and changed since", async (page) => {
      await page.edit(WALL, { height: 4 });
      await page.sent[0]!.answer(NO_ANSWER);
      await page.edit(WALL, { height: 6 });
      page.make(0);
      page.theirs(WALL, { enabled: false });
      page.reading.answer = async () => page.found();
      await page.pass();
      await page.refuse(1, "operation_expired");
    }],
    ["may have been saved, and was changed since", async (page) => {
      await page.edit(WALL, { height: 4 });
      page.theirs(WALL, { height: 7 });
      page.theirs(WALL, { height: 8 });
      page.reading.answer = async () => page.found();
      await lostThenRead(page, 0);
    }],
  ];
  for (const [what, arrange] of states) {
    it(`an edit that ${what}: newer news, a reading and a reply leave its version and that version's values, and nothing is sent over another`, async () => {
      const page = two();
      await arrange(page);
      const before = keptOf(page)!;
      const sentBefore = page.sent.length;
      // For an edit that waits, the news is the first the page hears.
      await news(page, operation([wall(WALL, 9, { height: 9 })]));
      page.reading.answer = async () => page.found();
      await page.pass();
      for (let n = 0; n < page.sent.length; n += 1) if (page.sent[n]!.body.changes[0].id === OTHER) await page.save(n);
      const after = keptOf(page)!;
      expect([after.version, after.base]).toEqual([before.version, before.base]);
      expect(theirs(page)).toMatchObject({ version: 9, by, values: { height: 9 } });
      expect(page.sent.slice(sentBefore).filter(({ body }) => body.changes[0].id === WALL)).toEqual([]);
      expect(versions(page).every((version) => version === 1 || version === 2)).toBe(true);
    });
  }

  it("changed by someone else before it was made, as a reading finds: the version and the values that it was made on stay", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    page.theirs(WALL, { height: 9 });
    page.reading.answer = async () => page.found();
    await lostThenRead(page, 0);
    expect(keptOf(page)).toMatchObject({ action: "change", version: 1, why: "changed", values: { height: 4 } });
    expect(theirs(page)).toMatchObject({ version: 2, values: { height: 9 } });
    await page.edit(WALL, { height: 3, enabled: false });
    // The height, put back to what it was, is still named: it was sent since the store last saved the wall.
    expect(keptOf(page)).toMatchObject({ version: 1, values: { height: 3, blocksViews: false } });
    expect(page.sent.length).toBe(2);
  });

  it("an addition that was made, changed by someone else, and edited since: kept on the version of the addition, with what the person changed alone", async () => {
    const page = two();
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    page.make(0);
    page.theirs(id, { blocksViews: false });
    await page.edit(id, { height: 6 });
    page.reading.answer = async () => page.found();
    await page.pass();
    await page.refuse(1, "item_exists");
    expect(keptOf(page, id)).toMatchObject({ action: "change", version: 1, why: "changed", values: { height: 6 } });
    expect(keptOf(page, id)!.values).not.toHaveProperty("blocksViews");
    expect([theirs(page, id)?.version, page.sent.length]).toEqual([2, 2]);
  });

  it("an addition that was sent with two heights and found changed since: the height sent last counts as the person's change", async () => {
    const page = two();
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(id, { height: 6 });
    page.reading.answer = async () => page.found();
    await page.pass();
    // Too old by now, and the project holds no such wall: it goes anew, with the height typed since.
    await page.refuse(1, "operation_expired");
    await page.sent[2]!.answer(NO_ANSWER);
    // The first arrives after all, and someone else changes it.
    page.make(0);
    page.theirs(id, { height: 9 });
    await page.pass();
    await page.refuse(3, "operation_expired");
    // It has been looked for once already: the next reading waits a while.
    await page.pass();
    expect(page.sent.map(({ body }) => body.changes[0].values!.height)).toEqual([3, 3, 6, 6]);
    // The base is the last sending's, as which made the version is not known: the height is named all the same.
    expect(keptOf(page, id)).toMatchObject({ version: 1, why: "changedSince", base: { height: 6 } });
    expect(keptOf(page, id)!.values).toMatchObject({ height: 6 });
  });

  it("made without an answer, changed by someone else and edited again: Copy and the kept edit hold what the person changed, and none of the other's", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    page.make(0);
    page.theirs(WALL, { name: { value: "Theirs", source: "member", ref: "account-2" }, enabled: false, blocksViews: false });
    await page.edit(WALL, { height: 6 });
    page.reading.answer = async () => page.found();
    await page.pass();
    await page.refuse(1, "operation_expired");
    expect(queueOf(page).unsaved({ item: "obstruction", id: WALL })!.values).toEqual({ height: 6 });
    expect(keptOf(page)).toMatchObject({ action: "change", version: 1, why: "changedSince", values: { height: 6 } });
    expect(theirs(page)).toMatchObject({ version: 3, values: { name: "Theirs", blocksViews: false } });
  });
});

describe("the newest known (E05-REQ-02)", () => {
  const refusedEdit = async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_changed");
    expect(theirs(page), "the refusal says not yet to what").toBeNull();
    return page;
  };
  /** A reading that is made for the other wall, and finds `WALL` as the store holds it. */
  const readFor = async (page: Page) => {
    page.reading.answer = async () => page.found();
    await page.edit(OTHER, { height: 5 });
    await lostThenRead(page, page.sent.length - 1);
  };

  it("news of version 4, then a reading at 3: version 4 stays", async () => {
    const page = await refusedEdit();
    await news(page, operation([wall(WALL, 4, { height: 9 })]));
    page.theirs(WALL, { height: 7 });
    page.theirs(WALL, { height: 8 });
    page.theirs(OTHER, { height: 7 });
    await readFor(page);
    expect(page.reading.count).toBe(1);
    expect(theirs(page)).toMatchObject({ version: 4, by, at, values: { height: 9 } });
  });

  it("a reading at 4, then news of 4: the name and the time are added, and nothing else changes", async () => {
    const page = await refusedEdit();
    for (const height of [6, 7, 8]) page.theirs(WALL, { height });
    page.theirs(OTHER, { height: 7 });
    await readFor(page);
    expect(theirs(page)).toEqual({ version: 4, values: expect.objectContaining({ height: 8 }) });
    await news(page, operation([wall(WALL, 4, { height: 8 })]));
    expect(theirs(page)).toEqual({ version: 4, by, at, values: expect.objectContaining({ height: 8 }) });
    expect(page.named()).toContainEqual([WALL, by]);
  });

  it("a reading that finds the item gone, then the news of its deletion: deleted, and then by whom", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    page.held.delete(WALL);
    page.reading.answer = async () => page.found();
    await lostThenRead(page, 0);
    expect(theirs(page)).toEqual({ values: null });
    expect(page.reasons()).toEqual([[WALL, REASONS.deletedSince]]);
    await news(page, operation([], [gone(WALL, 1)]));
    expect(theirs(page)).toEqual({ version: 1, values: null, by, at });
    expect(page.named()).toEqual([[WALL, by]]);
    await news(page, operation([wall(WALL, 1, { height: 9 })]));
    expect(theirs(page)).toEqual({ version: 1, values: null, by, at });
  });

  it("a reply that did not find the item says that it is gone", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "item_not_found");
    expect(theirs(page)).toEqual({ values: null });
  });

  it("a reading made for another item tells of an item that is kept from the page too: newer is kept, and just the same is saved", async () => {
    for (const height of [9, 4]) {
      const page = await refusedEdit();
      page.theirs(WALL, { height });
      page.theirs(OTHER, { height: 7 });
      await readFor(page);
      if (height === 9) expect([theirs(page), page.states().map(([id]) => id)]).toEqual([expect.objectContaining({ version: 2 }), [WALL, OTHER]]);
      else expect([theirs(page), page.states().map(([id]) => id)]).toEqual([null, [OTHER]]);
    }
  });
});

describe("what the store holds of an item, for the page's own rules (E05-REQ-02)", () => {
  it("is the newest heard of, but not where that names a device which the page does not have: then what the page's value was made on", async () => {
    const [from, to, unknown, id] = [uuid(), uuid(), uuid(), uuid()];
    const camera = (of: string) => ({ item: "device", id: of, version: 1, floorId: FLOOR, values: { type: "camera", name: nameOf("Gate"), model: nameOf(""), mounting: nameOf(""), requirement: nameOf(""), notes: nameOf(""), lat: 41.88, lng: -87.63, label: "C-01" } });
    const route = (version: number, toDeviceId: string, slackPercent: number) => ({ item: "route", id, version, floorId: FLOOR, values: { name: nameOf("Back"), fromDeviceId: from, toDeviceId, via: [], cableType: "cat6", slackPercent } });
    const page = pageWith(camera(from) as never, camera(to) as never, route(1, to, 10) as never);
    const stored = () => (page.queue as unknown as { stored(of: unknown): { toDeviceId: string; slackPercent: number } }).stored({ item: "route", id });
    await page.set((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, routes: (floor as never as { routes: object[] }).routes.map((one) => ({ ...one, slackPercent: 20 })) })) }) as Project);
    await page.refuse(0, "item_changed");
    await news(page, operation([route(2, to, 30)]));
    expect(stored()).toMatchObject({ toDeviceId: to, slackPercent: 30 });
    await news(page, operation([route(3, unknown, 40)]));
    expect(stored()).toMatchObject({ toDeviceId: to, slackPercent: 10 });
  });
});

describe("a reading that finds the item just as the page has it (E05-REQ-03)", () => {
  /** A new wall whose addition got no answer, changed since to the height that someone else then gives it. */
  const addedThenSet = async () => {
    const page = two();
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    page.make(0);
    page.theirs(id, { height: 6 });
    await page.edit(id, { height: 6 });
    page.reading.answer = async () => page.found();
    return { page, id };
  };

  it("an addition without an answer, set since to what a reading then finds: saved, nothing listed, nothing sent", async () => {
    const { page, id } = await addedThenSet();
    await page.pass();
    await page.refuse(1, "item_changed");
    expect([page.states(), page.sent.length, theirs(page, id), keptOf(page, id)]).toEqual([[], 2, null, undefined]);
    await page.edit(id, { height: 7 });
    expect(page.change(2)).toMatchObject({ action: "change", version: 2, values: { height: 7 } });
  });

  it("the same with a deletion taken back: still listed", async () => {
    const { page, id } = await addedThenSet();
    await page.remove(id);
    page.editing.may = false;
    queueOf(page).mayEditChanged();
    await settled();
    expect(page.barrier(id)?.height).toBe(6);
    expect(page.states().map(([one]) => one)).toEqual([id]);
    expect(page.sent.length).toBe(1);
  });
});

describe("a stopped or refused edit that the store has just so (E05-REQ-03)", () => {
  it("set to what a reading found while the news of it waited: saved, nothing listed", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    page.theirs(WALL, { height: 7 });
    page.reading.answer = async () => page.found();
    await lostThenRead(page, 0);
    expect([page.states(), theirs(page)?.version]).toEqual([[[WALL, "conflict"]], 2]);
    // Typed and not yet drawn as the check's news of that version is judged.
    page.type(WALL, { height: 7 });
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    expect([page.states(), page.sent.length]).toEqual([[], 2]);
  });

  /** Has the project read for another wall's edit, which has no answer. */
  async function readForOther(page: Page) {
    const n = page.sent.length;
    await page.edit(OTHER, { height: 4 });
    page.reading.answer = async () => page.found();
    await lostThenRead(page, n);
  }

  it("refused as invalid, and a reading for another item finds just its value, saved since by someone else: saved", async () => {
    const page = two();
    await page.edit(WALL, { height: 5 });
    await page.refuse(0, "invalid_input");
    page.theirs(WALL, { height: 5 });
    await readForOther(page);
    // Only the other wall, whose own request goes again, is listed.
    expect([page.states().map(([id]) => id), keptOf(page)]).toEqual([[OTHER], undefined]);
  });

  it("not at the version it was made on: an earlier sending may still arrive, and the edit stays listed", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(WALL, { height: 3 });
    page.reading.answer = async () => page.found();
    await page.pass();
    // The 4 has not arrived by now: the 3 goes as a change of its own, which the store refuses.
    await page.refuse(1, "operation_expired");
    expect(page.change(2).values).toEqual({ height: 3 });
    await page.refuse(2, "invalid_input");
    await readForOther(page);
    expect(page.states().map(([id]) => id)).toEqual([WALL, OTHER]);
    expect(keptOf(page)!.sent).toContainEqual({ height: 4 });
  });
});

describe("settings that two people add (E05-REQ-04)", () => {
  const setHeight = (page: Page, coverageTargetHeight: number) => page.set((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, coverageArea: null, coverageTargetHeight })) }));
  const settings = (version: number, targetHeight: number) => ({ item: "analysis", id: FLOOR, version, floorId: FLOOR, values: { area: null, targetHeight } });
  const analysisOf = (page: Page) => [page.states().length, theirs(page, FLOOR, "analysis"), keptOf(page, FLOOR)] as const;

  for (const how of ["a reading", "a check"]) {
    for (const isEdited of [false, true]) {
      it(`${how} finds them at version 2, the page's own addition unanswered${isEdited ? " and edited since" : ""}: someone else's`, async () => {
        const page = two();
        await setHeight(page, 1);
        await page.sent[0]!.answer(NO_ANSWER);
        // Someone else added others, and has since set just the values of the person's.
        page.held.set(FLOOR, settings(2, 1) as never);
        if (isEdited) await setHeight(page, 3);
        if (how === "a check") await news(page, operation([settings(2, 1)]));
        else {
          page.reading.answer = async () => page.found();
          await page.pass();
          await page.refuse(1, "item_changed");
        }
        if (!isEdited) return expect(analysisOf(page)).toEqual([0, null, undefined]);
        expect(page.reasons()).toEqual([[FLOOR, REASONS.changedSince]]);
        expect(theirs(page, FLOOR, "analysis")).toMatchObject({ version: 2, values: { targetHeight: 1 } });
        // Made on no version, so nothing is said of what it was made on.
        expect(keptOf(page, FLOOR)).toMatchObject({ action: "add", version: null, values: { targetHeight: 3 } });
        expect(keptOf(page, FLOOR)!.base).toBeUndefined();
        expect(page.sent.filter(({ body }) => body.changes[0].action === "change")).toEqual([]);
      });
    }
  }
});

describe("room on a full floor (E05-REQ-05)", () => {
  it("a deletion of an item that the page never had: the refused addition is sent again once; still full, it is listed with the same reason", async () => {
    const page = two();
    const [id, unknown] = [uuid(), uuid()];
    await page.draw(id);
    await page.refuse(0, "item_limit");
    const full = page.reasons();
    await news(page, operation([], [gone(unknown, 1)]));
    expect(page.sent.map(({ body }) => [body.changes[0].action, body.changes[0].id])).toEqual([["add", id], ["add", id]]);
    await page.refuse(1, "item_limit");
    expect([page.reasons(), page.sent.length]).toEqual([full, 2]);
  });
});

describe("what cannot be shown (E05-REQ-06)", () => {
  it("a check's change that the page fails to show keeps who and when of that version; a reading's names nobody", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const checked = two();
    checked.cannotShow.next = true;
    await news(checked, operation([wall(OTHER, 2, { height: 8 })]));
    await checked.edit(OTHER, { height: 6 });
    expect([theirs(checked, OTHER), checked.named()]).toEqual([expect.objectContaining({ version: 2, by, at }), [[OTHER, by]]]);

    const read = two();
    await read.draw(uuid());
    await read.sent[0]!.answer(NO_ANSWER);
    read.make(0);
    const id = read.change(0).id;
    read.theirs(id, { height: 8 });
    read.reading.answer = async () => read.found();
    await read.pass();
    read.cannotShow.next = true;
    await read.refuse(1, "item_exists");
    expect(theirs(read, id)).toMatchObject({ version: 2 });
    expect(theirs(read, id)).not.toHaveProperty("by");
  });

  /** Each way in by which the page is given something to show, failing once. */
  const ways: [string, (page: Page) => Promise<void>][] = [
    ["a colleague's change", async (page) => {
      page.cannotShow.next = true;
      await news(page, operation([wall(OTHER, 2, { height: 8 })]));
    }],
    ["a reply, to a deletion that is refused", async (page) => {
      await page.remove(OTHER);
      page.cannotShow.next = true;
      await page.refuse(0, "invalid_input");
    }],
    ["a reading, which finds an addition made and changed since", async (page) => {
      await page.draw(uuid());
      await page.sent[0]!.answer(NO_ANSWER);
      page.make(0);
      page.theirs(page.change(0).id, { height: 8 });
      page.reading.answer = async () => page.found();
      await page.pass();
      page.cannotShow.next = true;
      await page.refuse(1, "item_exists");
    }],
  ];
  for (const [what, fail] of ways) {
    it(`the page fails on ${what}: nothing more is sent, every unsaved edit is listed and can be copied`, async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const page = two();
      await fail(page);
      expect([page.cannotShow.next, page.failures.count]).toEqual([false, 1]);
      const sent = page.sent.length;
      const read = page.reading.count;
      await page.edit(WALL, { height: 5 });
      expect(() => queueOf(page).takeNews([operation([wall(WALL, 2, { height: 9 })])])).toThrow();
      const queue = queueOf(page);
      queue.sendAgain();
      queue.pressed({ item: "obstruction", id: WALL });
      queue.tryNow();
      queue.resume();
      page.editing.may = false;
      queue.mayEditChanged();
      queue.lookAgain();
      page.editing.may = true;
      queue.mayEditChanged();
      queue.resume();
      await page.pass();
      await page.pass();
      expect([page.sent.length, page.reading.count, queue.isUnanswered()]).toEqual([sent, read, false]);
      expect(page.states().find(([id]) => id === WALL)).toEqual([WALL, "unsaved"]);
      const row = page.list().find(({ row }) => (row as unknown as { id: string }).id === WALL)!;
      expect(row.reasons).toEqual([REASONS.pageFailed]);
      expect(unsavedText({ ...row, item: "obstruction", ...queue.unsaved({ item: "obstruction", id: WALL }) } as never)).toContain("The height: 5");
      expect(keptOf(page)).toMatchObject({ action: "change", version: 1, values: { height: 5 } });
      expect(keptUpToDateLine({ isFailed: true, isDown: true, holdsEntries: true, upkeep: { cannotLoad: "reload" } })).toBe(REASONS.pageFailed);
    });
  }

  it("the page fails on the store's labels alone: nothing more is sent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = two();
    page.cannotShow.next = "labels";
    const texts = Object.fromEntries(["name", "model", "mounting", "requirement", "notes"].map((key) => [key, nameOf("Dome")]));
    const device = { item: "device", id: uuid(), version: 1, floorId: FLOOR, values: { type: "camera", label: "C-001", lat: 41.8898, lng: -87.6366, ...texts } };
    await news(page, operation([device]));
    expect([page.cannotShow.next, page.failures.count, queueOf(page).hasFailed()]).toEqual([false, 1, true]);
    await page.edit(WALL, { height: 5 });
    expect([page.sent.length, page.reasons()]).toEqual([0, [[WALL, REASONS.pageFailed]]]);
  });

  it("the page fails in the tell that comes just before a request goes: that request does not go", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = two();
    await page.edit(OTHER, { height: 4 });
    await page.refuse(0, "item_changed");
    await page.edit(WALL, { height: 4 });
    await page.sent[1]!.answer(NO_ANSWER);
    await page.pass();
    // It goes again once the person is signed in: the queue waits for the next edit with it.
    await page.refuse(2, "not_signed_in");
    page.cannotShow.next = true;
    // Deleting the wall that someone else changed brings it back, which is where the page fails.
    await page.remove(OTHER);
    expect([page.cannotShow.next, page.failures.count, page.sent.length]).toEqual([false, 1, 3]);
  });

  it("an edit that may still arrive keeps its line that it may have been saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    // The right to edit goes: the project is read for the wall, and does not have the change yet.
    page.editing.may = false;
    page.reading.answer = async () => ({ ...(page.found() as object), isBarred: true });
    queueOf(page).mayEditChanged();
    await settled();
    expect([page.reading.count, page.reasons()]).toEqual([1, [[WALL, REASONS.mayBeAccess]]]);
    page.cannotShow.next = true;
    await news(page, operation([wall(OTHER, 2, { height: 8 })]));
    expect([page.failures.count, page.reasons()]).toEqual([1, [[WALL, REASONS.unanswered]]]);
  });

  it("what was not shown is not taken for the person's edit, and an edit on the value the page still has stays on its version", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = two();
    page.cannotShow.next = true;
    await news(page, operation([wall(WALL, 2, { height: 8 })], [gone(OTHER, 1)]));
    // Another edit, with which the queue is given the page as it is.
    await page.draw(uuid());
    expect([page.barrier(WALL)?.height, page.barrier(OTHER)?.height, page.states().length]).toEqual([3, 3, 1]);
    await page.edit(WALL, { enabled: false });
    expect(keptOf(page)).toMatchObject({ action: "change", version: 1, why: "changed", values: { blocksViews: false } });
    expect(page.reasons()).toContainEqual([WALL, REASONS.changed]);
    expect(page.sent).toEqual([]);
  });

  it("a page that has it after all, as one that failed only afterwards, has nothing to save of it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = two();
    page.cannotShow.next = "after";
    await news(page, operation([wall(WALL, 2, { height: 8 })], [gone(OTHER, 1)]));
    await page.draw(uuid());
    expect([page.barrier(WALL)?.height, page.barrier(OTHER), page.states().length]).toEqual([8, undefined, 1]);
    await page.edit(WALL, { enabled: false });
    expect(keptOf(page)).toMatchObject({ version: 2, values: { blocksViews: false } });
  });
});
