import { afterEach, describe, expect, it } from "vitest";
import type { SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createBlankPlan } from "../src/projectModel.js";
import { withAdded } from "../src/projects/sharedProject.js";
import { withPlaced } from "../src/sync/itemKinds.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { BUILDING, FLOOR, OTHER, POINTS, WALL, brokenRule, nameOf, pageWith, settled, uuid, wallOf, type Project } from "./save-queue-helpers";

// Another's changes in the save queue (version 6 story 2.4, story 2; E04-REQ-15 to 28), each case by itself; the random
// runs are in project-news-random.test.ts and the table alone in tests/intake.test.mjs.

const at = "2026-12-24T12:00:05.000Z";
const by = { accountId: "account-2", name: "Bo", tokenName: null };
type Page = ReturnType<typeof pageWith>;
const wall = (id: string, version: number, values: Record<string, unknown> = {}) => {
  const made = wallOf(id, version);
  return { ...made, values: { ...made.values, ...values } } as SavedItem;
};
/** One operation of a check's answer. */
const operation = (items: unknown[], deleted: unknown[] = [], more: Record<string, unknown[]> = {}) => ({ sequence: 1, at, by, changed: { buildings: [], floors: [], items, ...more }, deleted });
const gone = (id: string, version: number) => ({ item: "obstruction", id, version });
/** A check's answer comes: the queue takes it in. */
async function news(page: Page, ...operations: ReturnType<typeof operation>[]) {
  expect((page.queue as unknown as { takeNews(of: unknown): boolean }).takeNews(operations)).toBe(true);
  await settled();
}
const theirs = (page: Page, id: string, item = "obstruction") => (page.queue as unknown as { theirs(of: unknown): { version: number; values: Record<string, unknown> | null; by: unknown } | null }).theirs({ item, id });
const judge = async (page: Page) => { (page.queue as unknown as { judgeNews(): void }).judgeNews(); await settled(); };
const two = () => pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
const heights = (page: Page) => [page.barrier(WALL)?.height, page.barrier(OTHER)?.height];
// Whatever came in: the page was never asked to draw while it was inside a call of its own.
afterEach(() => expect(brokenRule.splice(0)).toEqual([]));

describe("what is not edited is shown (E04-REQ-15, 16, 18)", () => {
  it("a change, a new one and a deletion are shown with nothing sent and nothing listed; taken twice or older, they change nothing", async () => {
    const page = two();
    const id = uuid();
    const answer = [operation([wall(WALL, 2, { height: 5 }), wall(id, 1)], [gone(OTHER, 1)])];
    await news(page, ...answer);
    expect([page.barrier(WALL)?.height, page.barrier(OTHER), page.project().floors[0]!.barriers.map((one) => one.id)]).toEqual([5, undefined, [WALL, id]]);
    const shown = page.project();
    await news(page, ...answer);
    await news(page, operation([wall(WALL, 1, { height: 9 }), wall(OTHER, 1)]));
    expect(page.project()).toBe(shown);
    expect([page.sent.length, page.states()]).toEqual([0, []]);
  });

  it("a new building with its floor, a new floor and a name; a wall on the new floor in the next operation: all there, none sent as the page's own", async () => {
    const page = two();
    const [building, ground, basement, id] = [uuid(), uuid(), uuid(), uuid()];
    const place = (one: string, version: number, name: string, buildingId?: string) => ({ id: one, version, name: nameOf(name), ...(buildingId ? { buildingId } : {}) });
    await news(page,
      operation([], [], { buildings: [place(building, 1, "Shed")], floors: [place(ground, 1, "Ground floor", building)] }),
      operation([{ ...wallOf(id, 1), floorId: basement }], [], { floors: [place(basement, 1, "Basement", building)] }),
      operation([], [], { buildings: [place(BUILDING, 2, "Main")], floors: [place(FLOOR, 2, "Lobby", BUILDING)] }));
    const project = page.project();
    expect(project.buildings).toEqual([{ id: BUILDING, name: "Main" }, { id: building, name: "Shed" }]);
    expect(project.floors.map((floor) => [floor.id, floor.name, floor.barriers.map((one) => one.id)])).toEqual([[FLOOR, "Lobby", [WALL, OTHER]], [ground, "Ground floor", []], [basement, "Basement", [id]]]);
    expect([page.sent.length, page.states()]).toEqual([0, []]);
  });

  it("an answer that holds what cannot be read changes nothing at all, and a closed queue takes none", async () => {
    const page = two();
    const queue = page.queue as unknown as { takeNews(of: unknown): boolean };
    const before = page.project();
    expect(() => queue.takeNews([operation([wall(WALL, 2, { height: 5 }), { item: "obstruction", id: OTHER, version: 2, floorId: FLOOR }])])).toThrow();
    await settled();
    expect(page.project()).toBe(before);
    page.queue.close();
    expect(queue.takeNews([])).toBe(false);
  });

  it("news of the page's own save, before and after its reply, and from before the page's own deletion: nothing changes", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    await page.save(0);
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    expect([heights(page), page.states(), page.sent.length]).toEqual([[4, 3], [], 1]);
    await page.remove(WALL);
    await page.save(1);
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    expect([page.barrier(WALL), page.states(), page.sent.length]).toEqual([undefined, [], 2]);
  });
});

describe("while a request is out (E04-REQ-19)", () => {
  it("saved: news from before is ignored, and later news is shown as the reply comes, without another check", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await news(page, operation([wall(WALL, 3, { height: 7 })]));
    expect(heights(page)).toEqual([4, 3]);
    await page.save(0);
    expect([heights(page), page.states(), page.sent.length]).toEqual([[7, 3], [], 1]);
  });

  it("refused as changed: listed as changed, the person's value kept; refused for its value: the same, not the refusal's line", async () => {
    for (const code of ["item_changed", "invalid_input"] as const) {
      const page = two();
      await page.edit(WALL, { height: 4 });
      await news(page, operation([wall(WALL, 2, { height: 7 })]));
      await page.refuse(0, code);
      expect([heights(page), page.reasons()]).toEqual([[4, 3], [[WALL, REASONS.changed]]]);
      expect(theirs(page, WALL)).toMatchObject({ version: 2, values: { height: 7 }, by });
    }
  });

  it("not answered: decided from the news as from a reading", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    await page.sent[0]!.answer(NO_ANSWER);
    expect([heights(page), page.states()]).toEqual([[4, 3], []]);
    await page.pass();
    expect(page.sent.length, "not sent again").toBe(1);
  });

  it("while the project is read for it: kept, and a reading that then fails is made up for by the news, with no failure", async () => {
    const page = two();
    let fail!: () => void;
    page.reading.answer = () => new Promise((resolve) => { fail = () => resolve({ kind: "failed" }); });
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "operation_expired");
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    // It waits for the reading, not for anything the person began: nothing is said of it (E04-REQ-30).
    expect([page.states(), page.waiting]).toEqual([[[WALL, "unsaved"]], []]);
    fail();
    await settled();
    expect([heights(page), page.states()]).toEqual([[4, 3], []]);
    await page.pass();
    expect([page.reading.count, page.sent.length]).toEqual([1, 1]);
  });
});

describe("a save that had no answer (E04-REQ-20, INV-2)", () => {
  const unanswered = async (act: (page: Page) => Promise<void> = (page) => page.edit(WALL, { height: 4 })) => {
    const page = two();
    await act(page);
    await page.sent[0]!.answer(NO_ANSWER);
    return page;
  };

  it("made: saved, once", async () => {
    const page = await unanswered();
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    await page.pass();
    expect([heights(page), page.states(), page.sent.length]).toEqual([[4, 3], [], 1]);
  });

  it("not made, and someone else changed the item: listed as changed, and nothing more is sent", async () => {
    const page = await unanswered();
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    await page.pass();
    expect([heights(page), page.reasons(), page.sent.length]).toEqual([[4, 3], [[WALL, REASONS.changed]], 1]);
  });

  it("made and changed since: may have been saved, and stays so at later news", async () => {
    const page = await unanswered();
    await news(page, operation([wall(WALL, 3, { height: 7 })]));
    await news(page, operation([wall(WALL, 4, { height: 8 })]));
    await page.pass();
    expect([heights(page), page.reasons(), page.sent.length]).toEqual([[4, 3], [[WALL, REASONS.changedSince]], 1]);
    await news(page, operation([], [gone(WALL, 4)]));
    expect(page.reasons()).toEqual([[WALL, REASONS.deletedSince]]);
  });

  it("a deletion: deleted by the news, saved; changed by the news, taken back and listed", async () => {
    const deleted = await unanswered((page) => page.remove(WALL));
    await news(deleted, operation([], [gone(WALL, 1)]));
    expect([deleted.barrier(WALL), deleted.states()]).toEqual([undefined, []]);
    const changed = await unanswered((page) => page.remove(WALL));
    await news(changed, operation([wall(WALL, 2, { height: 7 })]));
    await changed.pass();
    expect([changed.restored, changed.reasons(), changed.sent.length]).toEqual([[WALL], [[WALL, REASONS.changed]], 1]);
  });
});

// A check answers only what is still so (version 6 story 2.27), and the parts of a long answer are taken in together: of
// an own save without an answer and a colleague's later change of it, the later alone is said, over one part or two.
describe("an own save without an answer, of which only what is still so is told (E27-REQ-12, 17)", () => {
  const added = uuid();
  const cases = [
    ["a change that was changed since", (page: Page) => page.edit(WALL, { height: 4 }), operation([wall(WALL, 3, { height: 9 })]), WALL, REASONS.changedSince],
    ["an addition that was deleted since", (page: Page) => page.draw(added), operation([], [gone(added, 1)]), added, REASONS.used],
  ] as const;
  for (const [name, edit, told, id, reason] of cases) {
    it(`${name}: listed so, and nothing is sent`, async () => {
      const page = two();
      await edit(page);
      await page.sent[0]!.answer(NO_ANSWER);
      await news(page, told);
      await page.pass();
      expect([page.reasons(), page.sent.length]).toEqual([[[id, reason]], 1]);
    });
  }

  it("an addition that was changed since: the store's is shown in place of the page's, nothing listed, and nothing is sent", async () => {
    const page = two();
    await page.draw(added);
    await page.sent[0]!.answer(NO_ANSWER);
    await news(page, operation([wall(added, 2, { height: 9 })]));
    await page.pass();
    expect([page.barrier(added)?.height, page.states(), page.sent.length]).toEqual([9, [], 1]);
  });
});

describe("an edit that is not saved (E04-REQ-21, 22; INV-1, INV-2)", () => {
  it("waiting behind another, refused for its value, held for the role: the value stays, listed, and nothing is sent, also by Save again", async () => {
    for (const state of ["waits", "refused", "marked"] as const) {
      const page = two();
      await page.edit(OTHER, { height: 8 });
      await page.edit(WALL, { height: 4 });
      if (state === "refused") { await page.save(0); await page.refuse(1, "invalid_input"); }
      if (state === "marked") { page.editing.may = false; page.queue.mayEditChanged(); await page.save(0); }
      await news(page, operation([wall(WALL, 2, { height: 7 })]));
      expect([state, heights(page), page.reasons().filter(([id]) => id === WALL)]).toEqual([state, [4, 8], [[WALL, REASONS.changed]]]);
      if (state === "waits") await page.save(0);
      page.editing.may = true;
      void page.queue.sendAgain();
      await settled();
      expect([state, page.sent.filter(({ body }) => body.changes[0].id === WALL).length, page.header()]).toEqual([state, state === "refused" ? 1 : 0, ["conflict", 1]]);
    }
  });

  it("an edit of another value than the news: not merged; later news takes the news's place, and the reason follows a deletion", async () => {
    const page = two();
    await page.edit(OTHER, { height: 8 });
    await page.edit(WALL, { name: "Mine" });
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    expect([page.barrier(WALL)?.name, page.barrier(WALL)?.height, page.reasons()[1]]).toEqual(["Mine", 3, [WALL, REASONS.changed]]);
    await news(page, operation([wall(WALL, 3, { height: 9 })]));
    expect(theirs(page, WALL)).toMatchObject({ version: 3, values: { height: 9 } });
    await news(page, operation([], [gone(WALL, 3)]));
    expect([page.barrier(WALL)?.name, page.reasons()[1], theirs(page, WALL)?.values]).toEqual(["Mine", [WALL, REASONS.deleted], null]);
    expect((page.queue.kept() as { id: string }[]).find((edit) => edit.id === WALL)).toMatchObject({ action: "change", version: 1, why: "deleted", values: { name: "Mine" } });
  });

  it("a deletion that waits, the item changed: it is back on the page and listed, and the colleague's value is left", async () => {
    const page = two();
    await page.edit(OTHER, { height: 8 });
    await page.remove(WALL);
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    await page.save(0);
    expect([page.restored, page.reasons(), page.sent.length, page.held.get(WALL)?.version]).toEqual([[WALL], [[WALL, REASONS.changed]], 1, 1]);
  });

  it("the same height typed by both, and the same wall deleted by both: taken as saved, nothing listed, nothing sent", async () => {
    const page = two();
    await page.edit(OTHER, { height: 8 });
    await page.edit(WALL, { height: 4 });
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    expect([page.header(), page.sent.length]).toEqual([["saving", 1], 1]);
    await page.save(0);
    await page.edit(OTHER, { height: 9 });
    await page.remove(WALL);
    await news(page, operation([], [gone(WALL, 2)]));
    await page.save(1);
    expect([page.barrier(WALL), page.states(), page.sent.length]).toEqual([undefined, [], 2]);
  });

  it("a taken-back deletion of an item with an unsaved value is not counted as made by values that match", async () => {
    const page = two();
    await page.edit(OTHER, { height: 8 });
    await page.edit(WALL, { height: 4 });
    await page.remove(WALL);
    page.editing.may = false;
    page.queue.mayEditChanged();
    await settled();
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    expect(page.reasons().map(([id]) => id)).toContain(WALL);
  });

  it("news while the request is still being made: it is not sent", async () => {
    const page = two();
    page.clock.lost = true;
    let read!: () => void;
    page.clock.read = () => new Promise((resolve) => { read = () => resolve({ kind: "failed" }); });
    await page.edit(WALL, { height: 4 });
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    read();
    await settled();
    expect([page.sent.length, page.reasons()]).toEqual([0, [[WALL, REASONS.changed]]]);
  });

  it("both add a floor's first analysis settings: other values are listed as changed, the same are taken as saved", async () => {
    for (const [targetHeight, listed] of [[2, [[FLOOR, REASONS.changed]]], [1, []]] as const) {
      const page = two();
      await page.edit(OTHER, { height: 8 });
      await page.set((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, coverageArea: null, coverageTargetHeight: 1 })) }));
      await news(page, operation([{ item: "analysis", id: FLOOR, version: 1, floorId: FLOOR, values: { area: null, targetHeight } }]));
      await page.save(0);
      expect([page.reasons(), page.sent.length]).toEqual([listed, 1]);
    }
  });
});

describe("an own addition that arrives late (E04-REQ-23, INV-5)", () => {
  const drawn = async (reply: (page: Page) => Promise<void>) => {
    const page = two();
    const id = uuid();
    await page.draw(id);
    await reply(page);
    const made = wall(id, 1, { name: nameOf("Wall 9") });
    return { page, id, made };
  };

  it("after no answer, and after a refusal as the floor was full that left one open: shown and Saved, once", async () => {
    for (const reply of [(page: Page) => page.sent[0]!.answer(NO_ANSWER), async (page: Page) => { await page.sent[0]!.answer(NO_ANSWER); await page.pass(); await page.refuse(1, "item_limit"); }]) {
      const { page, id, made } = await drawn(reply);
      await news(page, operation([made]));
      await page.pass();
      expect([page.barrier(id)?.name, page.states()]).toEqual(["Wall 9", []]);
    }
  });

  it("deleted on the page since, with nothing left to send of that: back on the page and in the store, nothing listed", async () => {
    // Refused as the floor was full, with one addition still on its way: the removal then has nothing to send.
    const { page, id, made } = await drawn(async (page) => { await page.sent[0]!.answer(NO_ANSWER); await page.pass(); await page.refuse(1, "item_limit"); });
    await page.remove(id);
    expect(page.states()).toEqual([]);
    await news(page, operation([made]));
    await page.pass();
    expect([page.barrier(id)?.name, page.states(), page.sent.filter(({ body }) => body.changes[0].action === "delete").length]).toEqual(["Wall 9", [], 0]);
    // The page says so (E04-REQ-23).
    expect(page.shownAgain).toEqual([id]);
  });

  it("deleted while the addition is without an answer: the deletion waits, and goes on the version the news shows (E01-REQ-65)", async () => {
    const { page, id, made } = await drawn((page) => page.sent[0]!.answer(NO_ANSWER));
    await page.remove(id);
    await news(page, operation([made]));
    expect([page.barrier(id), page.sent.length, page.change(1)]).toEqual([undefined, 2, { action: "delete", item: "obstruction", id, version: 1 }]);
  });

  it("arrived and already deleted by someone else: listed as saved and deleted since, and nothing is sent again", async () => {
    const { page, id } = await drawn((page) => page.sent[0]!.answer(NO_ANSWER));
    await news(page, operation([], [gone(id, 1)]));
    await page.pass();
    expect([page.barrier(id)?.name, page.reasons(), page.sent.length]).toEqual(["Wall 9", [[id, REASONS.used]], 1]);
  });
});

describe("in use (E04-REQ-24, 25; INV-1)", () => {
  it("the use ends as the role goes, with another item's request out: shown once the page says that the use has ended, not first after that answer", async () => {
    const page = two();
    await page.edit(OTHER, { height: 4 });
    page.reading.inUse = WALL;
    await news(page, operation([wall(WALL, 2, { height: 5 })]));
    page.reading.inUse = null;
    page.editing.may = false;
    void page.queue.mayEditChanged();
    await settled();
    // The queue is still at the other wall's request, and nobody has told it of the use.
    expect(heights(page)).toEqual([3, 4]);
    await judge(page);
    expect([heights(page), page.sent.length]).toEqual([[5, 4], 1]);
  });

  it("news of a change and of a deletion waits; dropped, it is shown at the next judging; a hold nobody saw end is over at the next answer", async () => {
    for (const answer of [[operation([wall(WALL, 2, { height: 7 })])], [operation([], [gone(WALL, 1)])]]) {
      const page = two();
      page.reading.inUse = WALL;
      await news(page, ...answer);
      expect([page.barrier(WALL)?.height, page.sent.length]).toEqual([3, 0]);
      page.reading.inUse = null;
      // As the next check does, with nothing new.
      await news(page);
      expect(page.barrier(WALL)?.height).toBe(answer[0]!.deleted.length ? undefined : 7);
      expect(page.states()).toEqual([]);
    }
  });

  it("finished with an edit: listed as changed, not sent, and the colleague's value is in the store", async () => {
    const page = two();
    page.reading.inUse = WALL;
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    page.reading.inUse = null;
    await page.edit(WALL, { height: 4 });
    await judge(page);
    expect([page.barrier(WALL)?.height, page.reasons(), page.sent.length]).toEqual([4, [[WALL, REASONS.changed]], 0]);
  });
});

describe("an edit that the page has set and not drawn as news comes (INV-2)", () => {
  it("is drawn first: listed as changed, kept on the page, not sent, and on the version that it was made on", async () => {
    const page = two();
    page.type(WALL, { height: 4 });
    await news(page, operation([wall(WALL, 2, { height: 7, name: nameOf("Theirs") })]));
    expect([heights(page), page.sent.length, page.reasons()]).toEqual([[4, 3], 0, [[WALL, REASONS.changed]]]);
    expect(page.queue.kept()).toEqual([expect.objectContaining({ id: WALL, version: 1, values: { height: 4 } })]);
    expect(theirs(page, WALL)).toMatchObject({ version: 2, values: { height: 7 }, by, at });
  });

  it("made while a save of the item is out, and not drawn when the reply and the waiting news come: the same", async () => {
    const page = two();
    await page.edit(OTHER, { height: 8 });
    await news(page, operation([wall(OTHER, 3, { height: 9 })]));
    page.type(OTHER, { height: 6 });
    await page.save(0);
    expect([heights(page)[1], page.reasons(), page.sent.length]).toEqual([6, [[OTHER, REASONS.changed]], 1]);
  });
});

describe("devices' numbers (E04-REQ-26)", () => {
  it("a colleague's camera takes the number that the page's own new one was guessed: theirs has it, the other another", async () => {
    const page = pageWith();
    const [mine, other] = [uuid(), uuid()];
    const camera = { id: mine, provisional: true, type: "camera", name: "Camera", lat: POINTS[0]!.lat, lng: POINTS[0]!.lng, bearing: 0, height: 3, fov: 72, range: 28, lens: 4 };
    await page.set((now) => withPlaced(now as never, FLOOR, camera as never, "C", []) as unknown as Project);
    const devices = () => (page.project().floors[0] as unknown as { devices: { id: string; label: string; provisional?: boolean }[] }).devices;
    const guess = devices()[0]!.label;
    await page.sent[0]!.answer(NO_ANSWER);
    const values = { type: "camera", label: guess, name: nameOf("Theirs"), lat: 1, lng: 1, bearing: 0, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: nameOf("Generic"), mounting: nameOf(""), requirement: nameOf(""), notes: nameOf(""), status: "proposed" };
    await news(page, operation([{ item: "device", id: other, version: 1, floorId: FLOOR, values }]));
    expect(devices().map((device) => [device.id, device.label, device.provisional])).toEqual([[mine, expect.not.stringMatching(new RegExp(`^${guess}$`)), true], [other, guess, undefined]]);
  });
});

// The findings of the separate reviews of story 2.
type Named = { floors: { id: string; name: string; barriers: { id: string }[]; devices: { id: string; name: string; label: string }[]; coverageTargetHeight?: number }[] };
const floorsOf = (page: Page) => (page.project() as unknown as Named).floors;
const settingsAt = (version: number, targetHeight: number) => ({ item: "analysis", id: FLOOR, version, floorId: FLOOR, values: { area: null, targetHeight } });
const setHeight = (page: Page, coverageTargetHeight: number) => page.set((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, coverageArea: null, coverageTargetHeight })) }));
const known = (page: Page, id: string, item = "obstruction") => (page.queue as unknown as { known(of: unknown): { version: number; values: Record<string, unknown> } | null }).known({ item, id });
const mayHold = (page: Page, id: string) => (page.queue as unknown as { mayHold(of: unknown): Record<string, unknown>[] }).mayHold({ item: "obstruction", id }).map((values) => values.height);

describe("first settings, begun before a colleague's came (E04-REQ-24, INV-2)", () => {
  it("wait while in use, also of an item that the page has nothing of; the edit is then listed, and nothing is sent", async () => {
    const page = pageWith();
    page.reading.inUse = FLOOR;
    await news(page, operation([settingsAt(1, 2)]));
    expect(floorsOf(page)[0]!.coverageTargetHeight, "not shown under what is begun").toBeUndefined();
    page.reading.inUse = null;
    await setHeight(page, 1);
    await judge(page);
    expect([floorsOf(page)[0]!.coverageTargetHeight, page.reasons(), page.sent.length]).toEqual([1, [[FLOOR, REASONS.changed]], 0]);
    expect(theirs(page, FLOOR, "analysis")).toMatchObject({ version: 1, values: { targetHeight: 2 } });
  });

  it("set in the moment between the news and its drawing: listed as not saved, with theirs beside it", async () => {
    const page = pageWith();
    page.typeWith((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, coverageArea: null, coverageTargetHeight: 1 })) }));
    await news(page, operation([settingsAt(1, 2)]));
    expect([page.reasons(), page.header(), page.sent.length]).toEqual([[[FLOOR, REASONS.changed]], ["conflict", 1], 0]);
    expect(page.queue.kept()).toEqual([expect.objectContaining({ id: FLOOR, action: "add", version: null, why: "changed" })]);
    expect(theirs(page, FLOOR, "analysis")).toMatchObject({ version: 1, by, values: { targetHeight: 2 } });
  });
});

describe("what goes from the page without the person (INV-2)", () => {
  const shed = async () => {
    const page = two();
    const [id, floorId, wallId] = [uuid(), uuid(), uuid()];
    await page.set((now) => withAdded(now as never, { item: "building", id, buildingId: undefined, floorId, name: "Shed" } as never, createBlankPlan() as never) as unknown as Project);
    const named = (one: string, version: number, name: string, buildingId?: string) => ({ id: one, version, name: nameOf(name), ...(buildingId ? { buildingId } : {}) });
    await news(page, operation([{ ...wall(wallId, 1), floorId }], [], { buildings: [named(id, 1, "Shed")], floors: [named(floorId, 2, "Lobby", id)] }));
    return { page, id, floorId, wallId, named };
  };

  it("a colleague's change of a new building's floor is shown while the building's addition is out, and nothing of it is the person's", async () => {
    const { page, id, floorId } = await shed();
    expect([floorsOf(page)[1]!.name, page.states()]).toEqual(["Lobby", [[id, "saving"]]]);
    await page.sent[0]!.answer(NO_ANSWER);
    expect(page.states().map(([one]) => one)).not.toContain(floorId);
  });

  it("the building renamed since, and its reply lost: the floor and the wall on it stay, and no deletion is sent", async () => {
    const { page, id, floorId, wallId, named } = await shed();
    await news(page, operation([], [], { buildings: [named(id, 2, "Barn")] }));
    await page.sent[0]!.answer(NO_ANSWER);
    expect([floorsOf(page)[1]?.name, floorsOf(page)[1]?.barriers.map((one) => one.id), page.states()]).toEqual(["Lobby", [wallId], []]);
    expect(page.sent.map(({ body }) => body.changes[0].id)).not.toContain(wallId);
    expect(page.sent.filter(({ body }) => body.changes[0].action === "delete")).toEqual([]);
    expect(known(page, floorId, "floor")).toMatchObject({ version: 2 });
  });

  it("a floor taken off by the news takes what is on it off the page, and no deletion of that is sent", async () => {
    const page = two();
    await news(page, operation([], [{ item: "floor", id: FLOOR, version: 1 }]));
    expect([floorsOf(page), page.states(), page.sent.length]).toEqual([[], [], 0]);
  });
});

describe("the person's own new item, changed by a colleague (E04-REQ-19, INV-3)", () => {
  const cameraValues = (label: string, name: string) => ({ type: "camera", label, name: nameOf(name), lat: 1, lng: 1, bearing: 0, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: nameOf("Generic"), mounting: nameOf(""), requirement: nameOf(""), notes: nameOf(""), status: "proposed" });
  it("a colleague's change of the person's own new camera is shown after the reply", async () => {
    const page = pageWith();
    const id = uuid();
    const camera = { id, provisional: true, type: "camera", name: "Camera", lat: 1, lng: 1, bearing: 0, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed" };
    await page.set((now) => withPlaced(now as never, FLOOR, camera as never, "C", []) as unknown as Project);
    await news(page, operation([{ item: "device", id, version: 2, floorId: FLOOR, values: cameraValues("C-01", "Theirs") }]));
    await page.sent[0]!.answer({ status: 200, body: { buildings: [], floors: [], deleted: [], items: [{ item: "device", id, version: 1, floorId: FLOOR, values: cameraValues("C-01", "Camera") }] } });
    expect([floorsOf(page)[0]!.devices.map((device) => [device.name, device.label]), page.states()]).toEqual([[["Theirs", "C-01"]], []]);
  });
});

describe("listed only while the store differs (E04-REQ-22)", () => {
  it("after a conflict the person types the colleague's own value: saved, nothing sent, and the next edit goes on theirs", async () => {
    const page = two();
    page.reading.inUse = WALL;
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    page.reading.inUse = null;
    await page.edit(WALL, { height: 4 });
    await judge(page);
    await page.edit(WALL, { height: 7 });
    expect([page.states(), page.sent.length]).toEqual([[], 0]);
    await page.edit(WALL, { height: 9 });
    expect(page.change(0)).toMatchObject({ action: "change", version: 2, values: { height: 9 } });
  });

  it("a save without an answer, then news further on with just the page's values: saved", async () => {
    for (const [act, answer] of [
      [(page: Page) => page.edit(WALL, { height: 4 }), operation([wall(WALL, 3, { height: 4 })])],
      [(page: Page) => page.remove(WALL), operation([], [gone(WALL, 2)])],
    ] as const) {
      const page = two();
      await act(page);
      await page.sent[0]!.answer(NO_ANSWER);
      await news(page, answer);
      await page.pass();
      expect([page.states(), page.sent.length, page.reading.count]).toEqual([[], 1, 0]);
    }
  });
});

describe("what the queue answers others of an item with an edit kept from it", () => {
  const conflicted = async () => {
    const page = two();
    await page.edit(OTHER, { height: 8 });
    await page.edit(WALL, { height: 4 });
    await news(page, operation([wall(WALL, 3, { height: 7 })]));
    return page;
  };

  it("known answers the news, not what was held, and older news does not take its place", async () => {
    const page = await conflicted();
    expect(known(page, WALL)).toMatchObject({ version: 3, values: { height: 7 } });
    await news(page, operation([wall(WALL, 2, { height: 5 })]));
    expect([theirs(page, WALL)?.version, known(page, WALL)?.values.height]).toEqual([3, 7]);
  });

  it("mayHold has the values kept beside the edit", async () => {
    const page = await conflicted();
    expect(mayHold(page, WALL)).toContain(7);
  });
});

describe("a deletion that was taken back, its line gone, and a sending of it still listed", () => {
  it("a colleague's change is shown", async () => {
    const page = two();
    await page.remove(WALL);
    await page.sent[0]!.answer(NO_ANSWER);
    page.editing.may = false;
    page.reading.answer = async () => page.found("viewer");
    void page.queue.mayEditChanged();
    await settled();
    page.editing.may = true;
    void (page.queue as unknown as { sendAgain(): unknown }).sendAgain();
    await settled();
    expect([page.states(), page.barrier(WALL)?.height]).toEqual([[], 3]);
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    expect([page.barrier(WALL)?.height, page.states()]).toEqual([7, []]);
  });
});

describe("an addition without an answer, set since to what a colleague made of it (E04-REQ-22)", () => {
  it("saved: nothing is listed", async () => {
    const page = two();
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(id, { height: 8 });
    await news(page, operation([wall(id, 2, { height: 8, name: nameOf("Wall 9") })]));
    expect([page.states(), page.barrier(id)?.height]).toEqual([[], 8]);
  });
});

describe("older news while newer waits (E04-REQ-18)", () => {
  it("does not take its place", async () => {
    const page = two();
    page.reading.inUse = WALL;
    await news(page, operation([wall(WALL, 3, { height: 8 })]));
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    page.reading.inUse = null;
    await judge(page);
    expect(page.barrier(WALL)?.height).toBe(8);
  });
});

// The cases of the second review of story 2's queue, each a moment between taking in and drawing that there is no longer.
describe("what is taken in is on the page at once (INV-2, INV-3)", () => {
  it("a new wall without an answer, found changed by the news: shown, and the next edit is made on it", async () => {
    const page = two();
    const id = uuid();
    await page.draw(id);
    await page.sent[0]!.answer(NO_ANSWER);
    await news(page, operation([wall(id, 2, { height: 7, name: nameOf("Wall 9") })]));
    expect(page.barrier(id)?.height).toBe(7);
    await page.edit(id, { height: 4 });
    expect([page.states(), page.change(1)]).toEqual([[[id, "saving"]], expect.objectContaining({ action: "change", version: 2, values: { height: 4 } })]);
  });

  it("a new floor is renamed once a check has shown it: the reply to its building does not put the older name back", async () => {
    const page = two();
    const [building, floorId] = [uuid(), uuid()];
    const named = (one: string, version: number, name: string, buildingId?: string) => ({ id: one, version, name: nameOf(name), ...(buildingId ? { buildingId } : {}) });
    await page.set((now) => withAdded(now as never, { item: "building", id: building, buildingId: undefined, floorId, name: "Shed" } as never, createBlankPlan() as never) as unknown as Project);
    await news(page, operation([], [], { buildings: [named(building, 1, "Shed")], floors: [named(floorId, 2, "Lobby", building)] }));
    await page.set((now) => ({ ...now, floors: now.floors.map((floor) => (floor.id === floorId ? { ...floor, name: "Mine" } : floor)) }));
    await page.sent[0]!.answer({ status: 200, body: { deleted: [], items: [], buildings: [named(building, 1, "Shed")], floors: [named(floorId, 1, "Ground floor", building)] } });
    expect([floorsOf(page)[1]!.name, page.sent[1]?.body.changes[0]]).toEqual(["Mine", expect.objectContaining({ id: floorId, version: 2 })]);
  });

  it("a new building's floor renamed since, both in one check's answer to an addition without a reply: brought with its building, it is shown and nothing is listed", async () => {
    const page = two();
    const [building, floorId] = [uuid(), uuid()];
    const named = (one: string, version: number, name: string, buildingId?: string) => ({ id: one, version, name: nameOf(name), ...(buildingId ? { buildingId } : {}) });
    await page.set((now) => withAdded(now as never, { item: "building", id: building, buildingId: undefined, floorId, name: "Shed" } as never, createBlankPlan() as never) as unknown as Project);
    await page.sent[0]!.answer(NO_ANSWER);
    await news(page,
      operation([], [], { buildings: [named(building, 1, "Shed")], floors: [named(floorId, 1, "Ground floor", building)] }),
      operation([], [], { floors: [named(floorId, 2, "Lobby", building)] }));
    expect([floorsOf(page)[1]!.name, page.states()]).toEqual(["Lobby", []]);
  });

  it("news of a new building that waits, replaced by news that says nothing of its floor: the floor is not taken off the page", async () => {
    const page = two();
    const [building, floorId] = [uuid(), uuid()];
    const named = (one: string, version: number, name: string, buildingId?: string) => ({ id: one, version, name: nameOf(name), ...(buildingId ? { buildingId } : {}) });
    await page.set((now) => withAdded(now as never, { item: "building", id: building, buildingId: undefined, floorId, name: "Shed" } as never, createBlankPlan() as never) as unknown as Project);
    await page.sent[0]!.answer(NO_ANSWER);
    // The person's own wall on it, which waits for the floor: it would go from the page with the floor.
    const drawn = uuid();
    await page.draw(drawn, { floorId });
    page.reading.isAllHeld = true;
    await news(page, operation([], [], { buildings: [named(building, 2, "Barn")], floors: [named(floorId, 1, "Ground floor", building)] }));
    await news(page, operation([], [], { buildings: [named(building, 3, "Shack")] }));
    page.reading.isAllHeld = false;
    await judge(page);
    expect([floorsOf(page)[1]?.id, floorsOf(page)[1]?.name, floorsOf(page)[1]?.barriers.map((one) => one.id)]).toEqual([floorId, "Ground floor", [drawn]]);
  });

  it("two answers, then the value of the first set: an edit of its own, sent on the second", async () => {
    const page = pageWith();
    for (const n of [1, 2, 3]) await news(page, operation([settingsAt(n, n)]));
    await setHeight(page, 2);
    expect([page.states(), page.change(0)]).toEqual([[[FLOOR, "saving"]], expect.objectContaining({ version: 3, values: { targetHeight: 2 } })]);
  });

  /** A floor's first settings by two people, with the project being read for another item since before the check came. */
  const readingOut = async (read: ReturnType<typeof settingsAt>, told: ReturnType<typeof settingsAt>) => {
    const page = two();
    let give!: () => void;
    const found = page.found();
    page.reading.answer = () => new Promise((resolve) => { give = () => resolve({ ...found, project: { ...found.project, items: [...found.project.items, read] } }); });
    await page.edit(WALL, { height: 4 });
    await setHeight(page, 2);
    await page.refuse(0, "operation_expired");
    await news(page, operation([told]));
    give();
    await settled();
    return page;
  };

  it("a reading older than what a check said of a listed item leaves it listed, with what the check said", async () => {
    const page = await readingOut(settingsAt(1, 2), settingsAt(2, 3));
    expect([floorsOf(page)[0]!.coverageTargetHeight, page.reasons().filter(([id]) => id === FLOOR)]).toEqual([2, [[FLOOR, REASONS.changed]]]);
    expect([theirs(page, FLOOR, "analysis"), known(page, FLOOR, "analysis")]).toEqual([expect.objectContaining({ version: 2, by }), expect.objectContaining({ version: 2 })]);
  });

  it("a reading newer than what a check said: the check that follows settles it, and nothing is left beside an item that is not listed", async () => {
    const page = await readingOut(settingsAt(2, 2), settingsAt(1, 3));
    await news(page, operation([settingsAt(2, 2)]));
    expect([page.reasons().filter(([id]) => id === FLOOR), theirs(page, FLOOR, "analysis"), known(page, FLOOR, "analysis")?.version]).toEqual([[], null, 2]);
  });

  it("a deletion taken back, its line gone, the wall edited, and then the old deletion arrives: listed as deleted, and no addition of it is sent", async () => {
    const page = two();
    await page.remove(WALL);
    await page.sent[0]!.answer(NO_ANSWER);
    page.editing.may = false;
    page.reading.answer = async () => page.found("viewer");
    void page.queue.mayEditChanged();
    await settled();
    page.editing.may = true;
    void (page.queue as unknown as { sendAgain(): unknown }).sendAgain();
    await settled();
    await page.edit(OTHER, { height: 5 });
    await page.edit(WALL, { height: 4 });
    await news(page, operation([], [gone(WALL, 1)]));
    expect([page.barrier(WALL)?.height, page.reasons().filter(([id]) => id === WALL)]).toEqual([4, [[WALL, REASONS.deletedSince]]]);
    await page.save(page.sent.length - 1);
    expect(page.sent.map(({ body }) => body.changes[0].action)).not.toContain("add");
  });
});

describe("a colleague's deletion makes room for what was refused as full (E01-REQ-22)", () => {
  it("shown, or of an item with an edit of the person's, or found by a refused change: the refused wall goes again, once", async () => {
    const taken = async (page: Page) => { await news(page, operation([], [gone(WALL, 1)])); };
    const edited = async (page: Page) => {
      await page.edit(WALL, { height: 60 });
      await page.refuse(1, "invalid_input");
      await taken(page);
    };
    const refusedChange = async (page: Page) => {
      await page.edit(WALL, { height: 4 });
      await page.refuse(1, "item_not_found", { field: "changes.0.id" });
      await taken(page);
    };
    for (const [name, act] of [["shown", taken], ["edited", edited], ["a refused change", refusedChange]] as const) {
      const page = two();
      const id = uuid();
      await page.draw(id);
      await page.refuse(0, "item_limit");
      await act(page);
      const additions = () => page.sent.filter(({ body }) => body.changes[0].action === "add" && body.changes[0].id === id).length;
      expect(additions(), name).toBe(2);
      // The same news again, with the addition on its way and after it: it is not sent a third time.
      await taken(page);
      await page.save(page.sent.length - 1);
      await taken(page);
      expect([additions(), page.states().filter(([one]) => one === id)], name).toEqual([2, []]);
    }
  });
});

describe("room made by a deletion that a reading finds (E01-REQ-22)", () => {
  it("the refused wall goes again, once, also when the check that follows says nothing new", async () => {
    const page = two();
    const id = uuid();
    await page.edit(WALL, { height: 4 });
    page.held.delete(WALL);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.draw(id);
    await page.refuse(1, "item_limit");
    page.clock.now += 40 * 24 * 60 * 60 * 1000;
    page.reading.answer = async () => page.found();
    for (let n = 0; n < 4 && page.reading.count === 0; n += 1) await page.pass();
    await news(page, operation([], [gone(WALL, 1)]));
    expect(page.reasons()).toContainEqual([WALL, REASONS.deletedSince]);
    expect(page.sent.filter(({ body }) => body.changes[0].action === "add" && body.changes[0].id === id)).toHaveLength(2);
  });
});

describe("who is named (E04-REQ-30 to 34)", () => {
  it("news of an item in use is said to wait, with who and when and whether it deletes; said once per change, and no more when the use ends", async () => {
    const page = two();
    page.reading.inUse = WALL;
    await news(page, operation([wall(WALL, 2, { height: 5 })]));
    await judge(page);
    const waits = { item: "obstruction", id: WALL, by, at };
    expect(page.waiting).toEqual([[{ ...waits, isDeletion: false }]]);
    await news(page, operation([], [gone(WALL, 2)]));
    expect(page.waiting.slice(1)).toEqual([[{ ...waits, isDeletion: true }]]);
    page.reading.inUse = null;
    await judge(page);
    expect([page.waiting.slice(2), page.takenIn, page.barrier(WALL)]).toEqual([[[]], [WALL], undefined]);
  });

  it("news that waits only for a request of the page's own is not said: it may be that save, heard of before its answer", async () => {
    const page = two();
    page.reading.isAllHeld = true;
    await page.edit(WALL, { height: 4 });
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    await page.save(0);
    expect([page.waiting, page.states()]).toEqual([[], []]);
  });

  it("an edit not sent is named after the one whose news made it so", async () => {
    const page = two();
    page.reading.inUse = WALL;
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    page.reading.inUse = null;
    await page.edit(WALL, { height: 4 });
    expect([page.named(), page.waiting.at(-1), page.sent.length]).toEqual([[[WALL, by]], [], 0]);
  });

  it("refused as changed before any check: nobody is named, and the news of just that version names them", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    page.theirs(WALL, { height: 7 });
    await page.refuse(0, "item_changed");
    expect(page.named()).toEqual([[WALL, undefined]]);
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    expect([page.named(), heights(page)]).toEqual([[[WALL, by]], [4, 3]]);
  });

  it("found deleted by the refusal of a change: the news of that deletion names who", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    page.held.delete(WALL);
    await page.refuse(0, "item_not_found");
    expect(page.named()).toEqual([[WALL, undefined]]);
    await news(page, operation([], [gone(WALL, 1)]));
    expect(page.named()).toEqual([[WALL, by]]);
  });

  it("found changed by a reading: the check of the version that was read names who (part 2's third review, L2)", async () => {
    const page = two();
    const id = uuid();
    await page.draw(id);
    page.make(0);
    await page.sent[0]!.answer(NO_ANSWER);
    page.theirs(id, { height: 7 });
    await page.edit(id, { height: 6 });
    page.clock.now += 40 * 24 * 60 * 60 * 1000;
    page.reading.answer = async () => page.found();
    for (let n = 0; n < 3 && page.reading.count === 0; n += 1) await page.pass();
    expect([page.reasons(), page.named()]).toEqual([[[id, REASONS.changed]], [[id, undefined]]]);
    await news(page, operation([wall(id, 2, { height: 7 })]));
    expect(page.named()).toEqual([[id, by]]);
  });

  it("a change that news brings over an own addition without an answer is shown with who and when", async () => {
    const page = two();
    const id = uuid();
    await page.draw(id);
    page.make(0);
    await page.sent[0]!.answer(NO_ANSWER);
    page.theirs(id, { height: 7 });
    await news(page, operation([wall(id, 1)]), operation([wall(id, 2, { height: 7 })]));
    expect([page.barrier(id)?.height, page.takenBy]).toEqual([7, [{ id, by, at }]]);
  });

  it("refused as changed, and only then the news of the version the edit was made on: nobody is named by it", async () => {
    const page = two();
    await page.edit(WALL, { height: 4 });
    await page.save(0);
    await page.edit(WALL, { height: 5 });
    await page.refuse(1, "item_changed");
    await news(page, operation([wall(WALL, 2, { height: 4 })]));
    expect(page.named()).toEqual([[WALL, undefined]]);
  });
});
