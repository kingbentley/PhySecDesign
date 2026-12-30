import { describe, expect, it } from "vitest";
import type { SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { withPlaced } from "../src/sync/itemKinds.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { BUILDING, FLOOR, OTHER, POINTS, WALL, nameOf, pageWith, settled, uuid, wallOf, type Project } from "./save-queue-helpers";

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
    expect(page.states()).toEqual([[WALL, "unsaved"]]);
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
      expect([state, page.sent.filter(({ body }) => body.changes[0].id === WALL).length, page.header()]).toEqual([state, state === "refused" ? 1 : 0, ["unsaved", 1]]);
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

describe("an edit made before the news was drawn (INV-2)", () => {
  it("is not sent, and keeps the version that it was made on", async () => {
    const page = two();
    page.reading.isShownLater = true;
    await news(page, operation([wall(WALL, 2, { height: 7 })]));
    await page.edit(WALL, { height: 4 });
    expect([page.sent.length, page.reasons()]).toEqual([0, [[WALL, REASONS.changed]]]);
    expect(page.queue.kept()).toEqual([expect.objectContaining({ id: WALL, version: 1, values: { height: 4 } })]);
    expect(theirs(page, WALL)).toMatchObject({ version: 2, values: { height: 7 } });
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
