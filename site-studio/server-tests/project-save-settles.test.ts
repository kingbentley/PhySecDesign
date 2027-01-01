import { describe, expect, it } from "vitest";
import { OPERATION_ID_KEPT_MS, operationIdAge } from "../shared/accessTokens";
import { REFUSALS, type RefusalCode } from "../shared/refusal";
import type { SavedItem } from "../shared/savedItems";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { whatBecame } from "../src/sync/arrived.js";
import { withPutBack, withTakenIn } from "../src/sync/itemKinds.js";
import { SAVED, SAVING, UNSAVED, CONFLICT, notSaved, projectState } from "../src/sync/saveState.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { BUILDING, asRead, FLOOR, OTHER, POINTS, PROJECT, SERVER_TIME, WALL, nameOf, pageWith, refused, settled, uuid, wallOf, type Barrier, type Body, type Change, type Project, type Row } from "./save-queue-helpers";

// What becomes of a save without an answer (story 2.2, story 4; src/sync/saveQueue.js, arrived.js): sent again by itself, or
// looked for in the project, until it is known; what is said meanwhile; and, at the end, random runs against a store that
// behaves as the server's does.

const DAY = OPERATION_ID_KEPT_MS;
type Page = ReturnType<typeof pageWith>;
const heightIn = (page: Page, id = WALL) => page.held.get(id)?.values.height;
/** What the store answers to the `n`th request when it had made it before. */
const unreadable = { status: 200, body: "saved" };

describe("sent again by itself (E01-REQ-23, 24)", () => {
  it("no answer five times running, whether it was made or not: after 2, 5 and 15 seconds and then every 30, each time the same request, Unsaved with one line all the while; then Saved, once in the store", async () => {
    for (const isMade of [true, false]) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await page.edit(WALL, { height: 4 });
      const result = isMade ? page.make(0) : null;
      const waits: number[] = [];
      for (let n = 0; n < 5; n += 1) {
        await page.sent[n]!.answer(n % 2 ? refused("may_have_been_saved") : NO_ANSWER);
        expect([page.states(), page.reasons()]).toEqual([[[WALL, UNSAVED]], [[WALL, REASONS.unansweredAgain]]]);
        waits.push(...(await page.pass()));
        expect(page.sent).toHaveLength(n + 2);
        expect(page.states(), "on its way again").toEqual([[WALL, UNSAVED]]);
      }
      expect(waits).toEqual([2000, 5000, 15000, 30000, 30000]);
      expect(new Set(page.sent.map(({ body }) => JSON.stringify(body))).size).toBe(1);
      await (result ? page.sent[5]!.answer(result) : page.save(5));
      expect([page.states(), page.header(), heightIn(page), page.held.get(WALL)!.version, await page.pass(), page.reading.count]).toEqual([[], [SAVED, 0], 4, 2, [], 0]);
    }
  });

  it("other walls are saved meanwhile, a later edit of the wall waits and goes on the version the first made", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(WALL, { height: 5 });
    await page.edit(OTHER, { height: 6 });
    expect(page.change(1).id).toBe(OTHER);
    // Its time comes while the other is on its way: it waits for that.
    expect(await page.pass()).toEqual([2000]);
    expect(page.sent).toHaveLength(2);
    await page.save(1);
    expect(page.sent[2]!.body).toEqual(page.sent[0]!.body);
    await page.save(2);
    expect(page.change(3)).toMatchObject({ id: WALL, version: 2, values: { height: 5 } });
    await page.save(3);
    expect(page.states()).toEqual([]);
  });

  it("an answer that the page cannot read, four times running: the project is read in place of a fifth sending; made, it is Saved", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    page.make(0);
    for (let n = 0; n < 4; n += 1) {
      await page.sent[n]!.answer(unreadable);
      if (n < 3) await page.pass();
    }
    expect([page.sent.length, page.reading.count, page.states(), await page.pass()]).toEqual([4, 1, [], []]);
  });

  it("unreadable, and the project cannot be read either: it promises no repeat but says to reload, and looks again every 30 seconds; not made, it goes once more as a new request, and is refused when that ends the same way", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    for (let n = 0; n < 4; n += 1) {
      await page.sent[n]!.answer(unreadable);
      if (n < 3) await page.pass();
    }
    expect([page.reasons(), page.sent.length]).toEqual([[[WALL, REASONS.mayBeReload]], 4]);
    expect([await page.pass(), await page.pass(), page.reading.count, page.sent.length]).toEqual([[30000], [30000], 3, 4]);
    page.reading.answer = async () => page.found();
    await page.pass();
    expect([page.sent.length, page.reading.count]).toEqual([5, 4]);
    expect(page.sent[4]!.body.operationId).not.toBe(page.sent[0]!.body.operationId);
    for (let n = 4; n < 8; n += 1) {
      await page.sent[n]!.answer(unreadable);
      expect(await page.pass()).toEqual([30000]);
    }
    expect([page.sent.length, page.reading.count, page.reasons(), await page.pass()]).toEqual([8, 5, [[WALL, REASONS.refused]], []]);
    // Another value is another request.
    await page.edit(WALL, { height: 5 });
    await page.save(8);
    expect(page.states()).toEqual([]);
  });

  it("an answer that never came is none that cannot be read: four of those do not stop the repeats", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    for (const reply of [unreadable, unreadable, unreadable, NO_ANSWER, unreadable, { status: 502, body: null }, unreadable]) {
      await page.sent.at(-1)!.answer(reply);
      await page.pass();
    }
    expect([page.sent.length, page.reading.count, page.reasons()]).toEqual([8, 0, [[WALL, REASONS.unansweredAgain]]]);
  });
});

/** The three ways in which a request is not sent again but looked for. */
const TOO_OLD: [string, (page: Page) => Promise<void>][] = [
  ["more than 24 hours old", async (page) => {
    await page.sent[0]!.answer(NO_ANSWER);
    page.clock.now += DAY + 1000;
    await page.pass();
  }],
  ["refused as expired after a lost reply", async (page) => {
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(1, "operation_expired");
  }],
  ["refused for its time at once", async (page) => page.refuse(0, "operation_from_future")],
];

describe("a value put back while the earlier change may still arrive (INV-2)", () => {
  it("is sent, on the version there is, and the page says Saved only when the store has it: also when the earlier one then arrives first", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    page.editing.may = false;
    page.reading.answer = async () => page.found("viewer");
    void page.queue.mayEditChanged();
    await settled();
    page.editing.may = true;
    await page.edit(WALL, { height: 3 });
    expect(page.change(1)).toEqual({ action: "change", item: "obstruction", id: WALL, version: 1, values: { height: 3 } });
    expect(page.states()).toEqual([[WALL, SAVING]]);
    // The first request arrives before this one does.
    page.make(0);
    page.reading.answer = async () => page.found();
    await page.refuse(1, "item_changed", { current: [] });
    await page.pass();
    await page.save(2);
    expect([page.states(), heightIn(page)]).toEqual([[], 3]);
  });
});

describe("too old to be sent again: the project decides (E01-REQ-53)", () => {
  it("whatBecame, for each action and each version it can find", () => {
    const table: [string, number | undefined, number | null, boolean, string][] = [
      ["add", undefined, null, false, "notMade"], ["add", undefined, 1, true, "made"], ["add", undefined, 3, true, "made"], ["add", undefined, 2, false, "madeThenChanged"],
      ["change", 4, 4, false, "notMade"], ["change", 4, 5, true, "made"], ["change", 4, 5, false, "changedFirst"], ["change", 4, 6, true, "changedSince"], ["change", 4, 6, false, "changedSince"], ["change", 4, null, false, "deletedSince"],
      ["rename", 1, 2, true, "made"], ["rename", 1, 1, false, "notMade"],
      ["delete", 4, null, false, "made"], ["delete", 4, 4, false, "notMade"], ["delete", 4, 5, false, "changedFirst"],
    ];
    for (const [action, base, version, isAsSent, became] of table) expect(whatBecame({ action, version: base }, version, isAsSent), `${action} on ${base}, now ${version}`).toBe(became);
  });

  /** What comes of an edit, from the change made or not and what others did, to what the page says. */
  async function lookedFor(how: (page: Page) => Promise<void>, kind: "add" | "change" | "delete", { isMade = false, since = () => undefined, behind }: { isMade?: boolean; since?: (page: Page) => void; behind?: (page: Page) => Promise<void> }) {
    const page = kind === "add" ? pageWith() : pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await (kind === "add" ? page.draw(WALL) : kind === "change" ? page.edit(WALL, { height: 4 }) : page.remove(WALL));
    if (behind) await behind(page);
    if (isMade) page.make(0);
    since(page);
    await how(page);
    return page;
  }
  const theirs = (page: Page) => page.theirs(WALL, { height: 9 });
  const deleted = (page: Page) => void page.held.delete(WALL);

  it("an addition: there as sent, Saved; there with others, Saved with the server's values on the page; not there, sent as a new request; then its identifier used and still not there, deleted since", async () => {
    for (const [what, how] of TOO_OLD) {
      const made = await lookedFor(how, "add", { isMade: true });
      expect([made.states(), made.reading.count, made.takenIn, await made.pass()], what).toEqual([[], 1, [], []]);
      // And a later edit goes on the version that the addition made.
      await made.edit(WALL, { height: 5 });
      expect(made.sent.at(-1)!.body.changes[0], what).toMatchObject({ action: "change", version: 1 });

      const changed = await lookedFor(how, "add", { isMade: true, since: theirs });
      expect([changed.states(), changed.barrier(WALL)!.height, changed.takenIn], what).toEqual([[], 9, [WALL]]);
      const count = changed.sent.length;
      await changed.edit(WALL, { name: "Lobby" });
      expect([changed.sent.length, changed.sent.at(-1)!.body.changes[0]], what).toMatchObject([count + 1, { action: "change", version: 2, values: { name: "Lobby" } }]);

      const missing = await lookedFor(how, "add", {});
      const last = missing.sent.at(-1)!;
      expect(last.body.changes, what).toEqual(missing.sent[0]!.body.changes);
      expect(last.body.operationId, what).not.toBe(missing.sent[0]!.body.operationId);
      await missing.save(missing.sent.length - 1);
      expect([missing.states(), missing.held.size], what).toEqual([[], 1]);

      const used = await lookedFor(how, "add", {});
      await used.refuse(used.sent.length - 1, "item_exists", { field: "changes.0.id" });
      // The project is read once more: it might have been there after all.
      await used.pass();
      expect([used.reasons(), used.barrier(WALL)!.height, await used.pass()], what).toEqual([[[WALL, REASONS.used]], 3, []]);
      const sent = used.sent.length;
      await used.edit(WALL, { height: 5 });
      expect(used.reasons()).toEqual([[WALL, REASONS.used]]);
      await used.remove(WALL);
      expect([used.states(), used.sent.length], `${what}: gone with its deletion, and nothing sent`).toEqual([[], sent]);
    }
  });

  it("an addition not there when it was read, and made late: its identifier is used, and it is there now, so it is Saved", async () => {
    const page = await lookedFor(TOO_OLD[1]![1], "add", {});
    page.make(0);
    await page.refuse(2, "item_exists", { field: "changes.0.id" });
    await page.pass();
    expect([page.states(), page.held.size, page.sent.length]).toEqual([[], 1, 3]);
  });

  it("a change not made when it was read, and made late: the new request finds the wall changed, by this very edit, so it is Saved", async () => {
    const page = await lookedFor(TOO_OLD[1]![1], "change", {});
    page.make(0);
    await page.refuse(2, "item_changed", { current: [] });
    await page.pass();
    expect([page.states(), page.sent.length]).toEqual([[], 3]);
    // Someone else's change says so all the same.
    const other = await lookedFor(TOO_OLD[1]![1], "change", {});
    theirs(other);
    await other.refuse(2, "item_changed", { current: [] });
    await other.pass();
    expect([other.reasons(), heightIn(other)]).toEqual([[[WALL, REASONS.changed]], 9]);
  });

  it("the request not made when it was read arrives after all, and the wall was edited meanwhile: that is this page's own, and the last value goes on its version, never lost", async () => {
    for (const kind of ["add", "change"] as const) for (const then of ["edit", "remove"]) {
      const page = await lookedFor(async () => undefined, kind, { behind: (at) => (then === "edit" ? at.edit(WALL, { height: 5 }) : kind === "change" ? at.remove(WALL) : at.edit(WALL, { height: 5 })) });
      await page.refuse(0, "operation_expired");
      // The first one, late, and then the one sent in its place.
      page.make(0);
      await page.refuse(1, kind === "add" ? "item_exists" : "item_changed", { current: [] });
      await page.pass();
      const isRemoved = kind === "change" && then === "remove";
      expect(page.change(2), `${kind}, ${then}`).toMatchObject({ action: isRemoved ? "delete" : "change", version: kind === "add" ? 1 : 2, ...(isRemoved ? {} : { values: { height: 5 } }) });
      await page.save(2);
      expect([page.states(), heightIn(page), page.barrier(WALL)?.height], `${kind}, ${then}`).toEqual([[], isRemoved ? undefined : 5, isRemoved ? undefined : 5]);
    }
  });

  it("sent again and refused as another request with its identifier, as a server updated meanwhile may: only what was made is kept, so the project is read, and it is Saved", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    page.make(0);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(1, "operation_reused", { field: "operationId" });
    expect([page.states(), page.reading.count, page.sent.length]).toEqual([[], 1, 2]);
  });

  it("a change: one version on as sent, Saved; one on with others, changed by someone else; the base, sent as a new request; further on, changed since; gone, deleted since", async () => {
    for (const [what, how] of TOO_OLD) {
      const made = await lookedFor(how, "change", { isMade: true });
      expect([made.states(), await made.pass()], what).toEqual([[], []]);
      const cases: [boolean, (page: Page) => void, string][] = [[false, theirs, REASONS.changed], [true, theirs, REASONS.changedSince], [true, deleted, REASONS.deletedSince]];
      for (const [isMade, since, line] of cases) {
        const page = await lookedFor(how, "change", { isMade, since });
        const sent = page.sent.length;
        expect([page.reasons(), page.barrier(WALL)!.height, page.takenIn], `${what}, ${line}`).toEqual([[[WALL, line]], 4, []]);
        await page.edit(WALL, { height: 6 });
        void page.queue.resume();
        await settled();
        expect([page.sent.length, page.reasons(), page.reading.count, await page.pass()], `${what}, ${line}`).toEqual([sent, [[WALL, line]], 1, []]);
      }
      const missing = await lookedFor(how, "change", {});
      expect(missing.sent.at(-1)!.body.changes, what).toEqual(missing.sent[0]!.body.changes);
      expect(missing.sent.at(-1)!.body.operationId).not.toBe(missing.sent[0]!.body.operationId);
      await missing.save(missing.sent.length - 1);
      expect(missing.states(), what).toEqual([]);
    }
  });

  it("someone else set the same value, and another one with it: that is their change, not this one", async () => {
    const page = await lookedFor(TOO_OLD[1]![1], "change", { since: (at) => at.theirs(WALL, { height: 4, name: nameOf("Theirs") }) });
    expect([page.reasons(), page.takenIn]).toEqual([[[WALL, REASONS.changed]], []]);
  });

  it("a deletion: gone, done; on its base, sent as a new request; on a later version, the wall is back with the reason", async () => {
    for (const [what, how] of TOO_OLD) {
      const made = await lookedFor(how, "delete", { isMade: true });
      expect([made.states(), made.restored, await made.pass()], what).toEqual([[], [], []]);
      const missing = await lookedFor(how, "delete", {});
      expect(missing.sent.at(-1)!.body.changes, what).toEqual([{ action: "delete", item: "obstruction", id: WALL, version: 1 }]);
      expect([missing.restored, missing.sent.at(-1)!.body.operationId === missing.sent[0]!.body.operationId], what).toEqual([[], false]);
      await missing.save(missing.sent.length - 1);
      expect([missing.states(), missing.held.size], what).toEqual([[], 0]);
      const changed = await lookedFor(how, "delete", { since: theirs });
      expect([changed.reasons(), changed.restored, Boolean(changed.barrier(WALL)), heightIn(changed)], what).toEqual([[[WALL, REASONS.changed]], [WALL], true, 9]);
    }
  });

  it("with a second edit, or a deletion, waiting behind it, and the wall changed by someone else since: nothing more is sent, both edits stay on the page, and the other person's value stays in the store (INV-3)", async () => {
    for (const [what, how] of TOO_OLD) for (const kind of ["add", "change"] as const) for (const isMade of kind === "add" ? [true] : [true, false]) {
      const line = kind === "change" && isMade ? REASONS.changedSince : REASONS.changed;
      const edited = await lookedFor(how, kind, { isMade, since: theirs, behind: (page) => page.edit(WALL, { height: 5, name: "Mine" }) });
      const sent = edited.sent.length;
      void edited.queue.resume();
      await settled();
      expect([edited.reasons(), edited.barrier(WALL)!.height, edited.barrier(WALL)!.name, heightIn(edited), edited.takenIn], `${what}, ${kind}`).toEqual([[[WALL, line]], 5, "Mine", 9, []]);
      expect([edited.sent.length, await edited.pass()], `${what}, ${kind}`).toEqual([sent, []]);
      const removed = await lookedFor(how, kind, { isMade, since: theirs, behind: (page) => page.remove(WALL) });
      expect([removed.reasons(), removed.restored, heightIn(removed), await removed.pass()], `${what}, ${kind}`).toEqual([[[WALL, line]], [WALL], 9, []]);
    }
  });

  it("a second edit behind one that was made goes on the version that made; behind one that was not, it goes in its place", async () => {
    for (const [what, how] of TOO_OLD) for (const kind of ["add", "change"] as const) for (const isMade of [true, false]) {
      const page = await lookedFor(how, kind, { isMade, behind: (at) => at.edit(WALL, { height: 5 }) });
      const version = kind === "add" ? 1 : 2;
      const change = page.sent.at(-1)!.body.changes[0];
      expect(change, `${what}, ${kind}, ${isMade}`).toMatchObject(isMade ? { action: "change", version, values: { height: 5 } } : kind === "add" ? { action: "add", values: { height: 5 } } : { action: "change", version: 1, values: { height: 5 } });
      await page.save(page.sent.length - 1);
      expect([page.states(), heightIn(page)], what).toEqual([[], 5]);
    }
  });

  it("an addition found changed while a field of that wall holds a typed value: that is an edit made before the reading, so the page keeps its own", async () => {
    const page = pageWith();
    page.reading.answer = async () => page.found();
    page.reading.inUse = WALL;
    await page.draw(WALL);
    page.make(0);
    page.theirs(WALL, { height: 9 });
    await page.refuse(0, "operation_expired");
    expect([page.takenIn, page.reasons(), page.barrier(WALL)!.height]).toEqual([[], [[WALL, REASONS.changed]], 3]);
    await page.edit(WALL, { height: 5 });
    expect([page.sent.length, heightIn(page)]).toEqual([1, 9]);
  });

  it("an addition found changed, and the wall edited as the reading comes, before the page has drawn that: it was made before the reading, so it is not sent on the version that was read", async () => {
    for (const then of ["edit", "remove"]) {
      const page = pageWith();
      page.reading.answer = async () => {
        if (then === "edit") page.type(WALL, { height: 5 });
        else page.typeWith((now) => ({ ...now, floors: now.floors.map((floor) => ({ ...floor, barriers: [] })) }));
        return page.found();
      };
      await page.draw(WALL);
      page.make(0);
      page.theirs(WALL, { height: 9 });
      await page.refuse(0, "operation_expired");
      expect([page.sent.length, page.reasons(), heightIn(page), page.barrier(WALL)?.height], then).toEqual([1, [[WALL, REASONS.changed]], 9, then === "edit" ? 5 : 3]);
    }
  });

  it("the project cannot be read: possibly saved, with no promise to send it, and read again after 2, 5, 15 and every 30 seconds, never at once", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    page.make(0);
    await page.refuse(0, "operation_expired");
    const waits: number[] = [];
    for (let n = 0; n < 5; n += 1) {
      expect(page.reasons()).toEqual([[WALL, REASONS.unanswered]]);
      waits.push(...(await page.pass()));
    }
    expect([waits, page.reading.count, page.sent.length]).toEqual([[2000, 5000, 15000, 30000, 30000], 6, 1]);
    page.reading.answer = async () => page.found();
    await page.pass();
    expect([page.states(), page.sent.length]).toEqual([[], 1]);
  });

  it("refused for its time again and again: one reading at once, and every later one after a while", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    const waits: number[] = [];
    for (let n = 0; n < 5; n += 1) {
      await page.refuse(n, "operation_from_future");
      if (n > 0) waits.push(...(await page.pass()));
      expect([page.sent.length, page.reading.count]).toEqual([n + 2, n + 1]);
    }
    expect(waits).toEqual([5000, 15000, 30000, 30000]);
  });

  it("several too old, and the project cannot be read: one reading for all each time, after 2, 5, 15 and every 30 seconds, however many there are", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(OTHER, { height: 5 });
    await page.sent[1]!.answer(NO_ANSWER);
    page.clock.now += DAY + 1000;
    // The first one's time comes, and the reading is for both. When the other's comes there is nothing to do.
    await page.passFirst();
    await page.passFirst();
    expect(page.reading.count).toBe(1);
    const counts: number[] = [];
    for (let n = 0; n < 5; n += 1) { await page.pass(); counts.push(page.reading.count); }
    expect(counts).toEqual([2, 3, 4, 5, 6]);
    expect((await page.pass()).length, "one timer for each").toBe(2);
  });

  it("several too old at once: one reading settles them all", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(OTHER, { height: 5 });
    page.make(1);
    await page.sent[1]!.answer(NO_ANSWER);
    page.clock.now += DAY + 1000;
    page.reading.answer = async () => page.found();
    await page.pass();
    expect([page.reading.count, page.states(), page.change(2)]).toMatchObject([1, [[WALL, SAVING]], { id: WALL }]);
  });
});

describe("whose reading it is (E01-REQ-61)", () => {
  it("another account's, or a session that cannot be read: it settles nothing, the role stays, and nothing is sent", async () => {
    for (const [answer, line] of [[{ kind: "failed", otherAccount: true }, REASONS.mayBeOtherAccount], [{ kind: "failed" }, REASONS.unanswered]] as const) {
      const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      page.reading.answer = async () => answer;
      await page.edit(WALL, { height: 4 });
      page.make(0);
      await page.refuse(0, "operation_expired");
      // Of another account the page is told, which goes for it or is covered (version 6 story 2.3, E03-REQ-24).
      const told = line === REASONS.unanswered ? [] : [REFUSALS.account_changed.message];
      expect([page.reasons(), page.told, page.sent.length, page.reading.count], line).toEqual([[[WALL, line]], told, 1, 1]);
      // The page's account is back, and the page may go on.
      page.reading.answer = async () => page.found();
      if (line === REASONS.unanswered) await page.pass();
      else void page.queue.resume();
      await settled();
      expect([page.states(), page.sent.length], line).toEqual([[], 1]);
    }
  });

  it("the session has ended by then: the page is told, and it is looked for again once the person is back", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => ({ kind: "signedOut", message: REFUSALS.not_signed_in.message });
    await page.edit(WALL, { height: 4 });
    page.make(0);
    await page.refuse(0, "operation_expired");
    expect([page.reasons(), page.told, await page.pass()]).toEqual([[[WALL, REASONS.mayBeSignedOut]], [REFUSALS.not_signed_in.message], []]);
    page.reading.answer = async () => page.found();
    void page.queue.resume();
    await settled();
    expect(page.states()).toEqual([]);
  });
});

describe("refused before the store looked, after a lost reply (E01-REQ-30, 52)", () => {
  const STOPS = [["not_signed_in", REASONS.mayBeSignedOut, REASONS.signedOut], ["two_step_setup_required", REASONS.mayBeTwoStep, REASONS.twoStep], ["account_changed", REASONS.mayBeOtherAccount, REASONS.otherAccount]] as const;

  it("the session, two-step set-up or another account: possibly saved with that line, and not saved for an edit that was never sent; the same request once it may go on, then Saved, one entry", async () => {
    for (const [code, line, other] of STOPS) for (const kind of ["add", "change", "delete"]) {
      const what = `${code}, ${kind}`;
      const page = kind === "add" ? pageWith(wallOf(OTHER, 1)) : pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
      await (kind === "add" ? page.draw(WALL) : kind === "change" ? page.edit(WALL, { height: 4 }) : page.remove(WALL));
      const result = page.make(0);
      await page.sent[0]!.answer(NO_ANSWER);
      await page.pass();
      // Of another account the page is told first; here its own reading could not be made, so the queue waits for one.
      if (code === "account_changed") page.session.line = REFUSALS.account_changed.message;
      await page.refuse(1, code);
      await page.edit(OTHER, { height: 7 });
      // The edit had the queue go on, in vain.
      await page.refuse(2, code);
      expect(page.reasons().map(([id, reason]) => [id, reason]), what).toEqual([[WALL, line], [OTHER, other]]);
      // Nothing is sent or read; after all but an ended session the session is waited for (the latest wait alone counts).
      const waits = code === "not_signed_in" ? [] : [2000, 5000];
      expect([page.restored, page.reading.count, await page.pass()], what).toEqual([[], 0, waits]);
      expect(page.sent, what).toHaveLength(3);
      void page.queue.resume();
      await settled();
      await page.sent[3]!.answer(result);
      await page.save(4);
      expect(new Set(page.sent.slice(0, 4).map(({ body }) => body.operationId)).size, what).toBe(1);
      expect([page.states(), page.sent.length, heightIn(page, OTHER)], what).toEqual([[], 5, 7]);
    }
  });

  it("the role: the project is read once; as a Viewer it settles what it can, and nothing is sent", async () => {
    for (const kind of ["add", "change", "delete"]) for (const isMade of [true, false]) {
      const what = `${kind}, made: ${isMade}`;
      const page = kind === "add" ? pageWith() : pageWith(wallOf(WALL, 1));
      page.reading.answer = async () => page.found("viewer");
      await (kind === "add" ? page.draw(WALL) : kind === "change" ? page.edit(WALL, { height: 4 }) : page.remove(WALL));
      if (isMade) page.make(0);
      await page.sent[0]!.answer(NO_ANSWER);
      await page.pass();
      await page.refuse(1, "access_changed");
      page.editing.may = false;
      void page.queue.mayEditChanged();
      await settled();
      expect([page.told, page.reading.count, page.sent.length, await page.pass()], what).toEqual([[null, "viewer"], 1, 2, []]);
      // Not there as it was read: a wall whose deletion was not made is back, and that is not saved. An addition and a
      // change may still arrive, so they are not said to be not saved (E01-REQ-52).
      const line = kind === "delete" ? REASONS.access : REASONS.mayBeAccess;
      expect([page.reasons(), page.restored], what).toEqual(isMade ? [[], []] : [[[WALL, line]], kind === "delete" ? [WALL] : []]);
    }
  });

  it("the role, changed or deleted by someone else since: said as possibly saved, with what came of it", async () => {
    for (const [since, line] of [[(page: Page) => page.theirs(WALL, { height: 9 }), REASONS.changedSince], [(page: Page) => void page.held.delete(WALL), REASONS.deletedSince]] as const) {
      const page = pageWith(wallOf(WALL, 1));
      page.reading.answer = async () => page.found("viewer");
      await page.edit(WALL, { height: 4 });
      page.make(0);
      since(page);
      await page.sent[0]!.answer(NO_ANSWER);
      await page.pass();
      await page.refuse(1, "access_changed");
      expect(page.reasons()).toEqual([[WALL, line]]);
    }
  });

  it("the role, and no reading: no member any more, someone else to ask; not readable or another account's, access changed; read once, no deleted wall comes back, and once the role is back it is looked for, not sent", async () => {
    const readings = [[{ kind: "notFound", message: "" }, REASONS.mayBeNoMember], [{ kind: "failed" }, REASONS.mayBeAccess], [{ kind: "failed", otherAccount: true }, REASONS.mayBeAccess]] as const;
    for (const [answer, line] of readings) for (const kind of ["change", "delete"]) {
      const page = pageWith(wallOf(WALL, 1));
      page.reading.answer = async () => answer;
      await (kind === "change" ? page.edit(WALL, { height: 4 }) : page.remove(WALL));
      const result = page.make(0);
      await page.sent[0]!.answer(NO_ANSWER);
      await page.pass();
      await page.refuse(1, "access_changed");
      page.editing.may = false;
      void page.queue.mayEditChanged();
      await settled();
      expect(line).not.toContain("not saved:");
      expect(line).not.toContain("Reload");
      expect([page.reasons()[0]![1], page.restored, page.reading.count, page.told.every((role) => role === null || role === REFUSALS.account_changed.message), await page.pass(), page.sent.length], `${kind}, ${line}`).toEqual([line, [], 1, true, answer.kind === "notFound" ? [] : [2000], 2]);
      page.editing.may = true;
      page.reading.answer = async () => page.found();
      void page.queue.resume();
      await settled();
      expect([page.sent.length, page.states()], kind).toEqual([2, []]);
    }
  });

  it("still a Viewer when the project was not readable, and the page has read it again since: it is looked for once more", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    page.make(0);
    await page.sent[0]!.answer(NO_ANSWER);
    page.editing.may = false;
    void page.queue.mayEditChanged();
    await settled();
    expect(page.reasons()).toEqual([[WALL, REASONS.mayBeAccess]]);
    page.reading.answer = async () => page.found("viewer");
    void page.queue.resume();
    await settled();
    expect([page.states(), page.reading.count, page.sent.length]).toEqual([[], 2, 1]);
  });

  it("the page learns of the role without a refusal, as a reply is still open: it is looked for all the same, once", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    page.make(0);
    await page.sent[0]!.answer(NO_ANSWER);
    page.editing.may = false;
    page.reading.answer = async () => page.found("viewer");
    void page.queue.mayEditChanged();
    await settled();
    expect([page.states(), page.reading.count, page.sent.length]).toEqual([[], 1, 1]);
  });

  it("refused for the role, and an Editor by the time it is read: the page goes on, once and not for ever", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(1, "access_changed");
    // Taken and given back between two answers: marked all the same, and sent when the person says (version 6 story 2.3).
    expect([page.told, page.sent.length, page.reasons()]).toEqual([[null, "editor"], 2, [[WALL, REASONS.mayBeAccess]]]);
    void page.queue.sendAgain();
    await settled();
    expect(page.sent.length).toBe(3);
    await page.sent[2]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(3, "access_changed");
    expect([page.told, page.sent.length, await page.pass(), page.reading.count]).toEqual([[null, "editor", null], 4, [], 2]);
  });

  it("signed out, and the session was renewed or cannot be read: it goes on by itself after a while, and never in a tight loop; with the sign-in dialog open it waits", async () => {
    for (const [line, waits] of [["Your session was renewed meanwhile.", [5000, 15000, 30000]], [REFUSALS.not_signed_in.message, [2000, 5000, 15000]], [null, []]] as const) {
      const page = pageWith(wallOf(WALL, 1));
      page.session.line = line;
      await page.edit(WALL, { height: 4 });
      const passed: number[] = [];
      for (let n = 0; n < 4; n += 1) {
        if (page.sent.length > n) await page.refuse(n, "not_signed_in");
        if (page.sent.length === n + 1) passed.push(...(await page.pass()));
      }
      expect(passed.slice(0, 3), String(line)).toEqual(waits);
      expect(page.reasons()[0]![1] ?? REASONS.signedOut).toBe(REASONS.signedOut);
    }
  });
});

describe("what a sending, and a reading, leave behind", () => {
  const empty = { status: 200, body: { buildings: [], floors: [], items: [], deleted: [] } };

  it("an edit that went in place of a deletion, sent with Save again and then found made: the deletion's line goes with the sending", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    page.reading.answer = async () => page.found();
    await page.edit(OTHER, { height: 5 });
    await page.edit(WALL, { height: 4 });
    await page.remove(WALL);
    await page.refuse(0, "access_changed");
    expect([page.restored, page.reasons().find(([id]) => id === WALL)![1]]).toEqual([[WALL], REASONS.access]);
    void page.queue.sendAgain();
    await settled();
    await page.save(1);
    page.make(2);
    await page.refuse(2, "operation_expired");
    expect([page.states(), heightIn(page)]).toEqual([[], 4]);
  });

  it("an addition without an answer, refused as full, sent again once there is room, and only then the first arrives: the project is read, not said to be refused; a value typed since goes on its version", async () => {
    for (const height of [3, 5]) {
      const page = pageWith(wallOf(OTHER, 1));
      page.reading.answer = async () => page.found();
      await page.draw(WALL);
      await page.sent[0]!.answer(NO_ANSWER);
      await page.pass();
      await page.refuse(1, "item_limit");
      if (height === 3) {
        await page.remove(OTHER);
        await page.save(2);
      } else await page.edit(WALL, { height });
      const again = page.sent.length - 1;
      page.make(0);
      await page.refuse(again, "item_exists", { field: "changes.0.id" });
      expect(page.reading.count, `${height}`).toBe(1);
      if (height === 5) {
        expect(page.change(again + 1)).toMatchObject({ action: "change", version: 1, values: { height: 5 } });
        await page.save(again + 1);
      }
      expect([page.states(), heightIn(page)], `${height}`).toEqual([[], height]);
    }
  });

  it("two additions left open and both refused as full, and the second arrives: the value typed last goes on its version", async () => {
    const page = pageWith();
    page.reading.answer = async () => page.found();
    await page.draw(WALL);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(1, "item_limit");
    await page.edit(WALL, { height: 4 });
    await page.sent[2]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(3, "item_limit");
    await page.edit(WALL, { height: 5 });
    page.make(2);
    await page.refuse(4, "item_exists", { field: "changes.0.id" });
    expect([page.change(5), page.takenIn]).toMatchObject([{ action: "change", version: 1, values: { height: 5 } }, []]);
    await page.save(5);
    expect([page.states(), heightIn(page)]).toEqual([[], 5]);
  });

  it("refused as full, then one too old and sent anew, and the first arrives: the value typed since goes on its version, not said to be someone else's", async () => {
    const page = pageWith();
    page.reading.answer = async () => page.found();
    await page.draw(WALL);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(1, "item_limit");
    await page.edit(WALL, { height: 4 });
    await page.refuse(2, "operation_expired");
    await page.edit(WALL, { height: 5 });
    page.make(0);
    await page.refuse(3, "item_exists", { field: "changes.0.id" });
    await page.pass();
    expect([page.change(4), page.takenIn]).toMatchObject([{ action: "change", version: 1, values: { height: 5 } }, []]);
    await page.save(4);
    expect([page.states(), heightIn(page)]).toEqual([[], 5]);
  });

  it("an addition refused as full arrives after all and someone else changes it: the value typed since stays on the page, not saved", async () => {
    const page = pageWith();
    page.reading.answer = async () => page.found();
    await page.draw(WALL);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(1, "item_limit");
    await page.edit(WALL, { height: 5 });
    page.make(0);
    page.theirs(WALL, { height: 9 });
    await page.refuse(2, "item_exists", { field: "changes.0.id" });
    expect([page.reasons(), page.barrier(WALL)!.height, page.takenIn, heightIn(page)]).toEqual([[[WALL, REASONS.changed]], 5, [], 9]);
  });

  it("an earlier addition arrives and someone else changes it: the value typed since stays on the page, not saved", async () => {
    const page = pageWith();
    page.reading.answer = async () => page.found();
    await page.draw(WALL);
    await page.edit(WALL, { height: 5 });
    await page.refuse(0, "operation_expired");
    page.make(0);
    page.theirs(WALL, { height: 9 });
    await page.refuse(1, "item_exists", { field: "changes.0.id" });
    await page.pass();
    expect([page.reasons(), page.barrier(WALL)!.height, page.takenIn, heightIn(page)]).toEqual([[[WALL, REASONS.changed]], 5, [], 9]);
  });

  it("an addition sent anew with the value typed last is made, and someone else changes another value of it: possibly saved, never said to be not saved", async () => {
    const page = pageWith();
    page.reading.answer = async () => page.found();
    await page.draw(WALL);
    await page.edit(WALL, { height: 5 });
    await page.refuse(0, "operation_expired");
    await page.sent[1]!.answer(NO_ANSWER);
    page.make(1);
    page.theirs(WALL, { blocksViews: false });
    await page.pass();
    await page.refuse(2, "operation_expired");
    await page.pass();
    expect(heightIn(page)).toBe(5);
    expect([page.reasons(), page.barrier(WALL)!.height, page.takenIn]).toEqual([[[WALL, REASONS.changedSince]], 5, []]);
  });

  it("an addition found with the values sent, on a later version: someone else has been at it, and a later edit is not sent over that", async () => {
    const page = pageWith();
    page.reading.answer = async () => page.found();
    await page.draw(WALL);
    page.make(0);
    await page.edit(WALL, { height: 5 });
    page.theirs(WALL, { height: 9 });
    page.theirs(WALL, { height: 3 });
    await page.refuse(0, "operation_expired");
    expect([page.reasons(), page.sent.length, heightIn(page)]).toEqual([[[WALL, REASONS.changed]], 1, 3]);
  });

  it("someone else comes to the values of a request that was not made, two versions on: they are not taken as the page's own late one", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "operation_expired");
    await page.pass();
    await page.edit(WALL, { height: 5 });
    page.theirs(WALL, { height: 9 });
    page.theirs(WALL, { height: 4 });
    await page.refuse(1, "item_changed", { current: [] });
    await page.pass();
    expect([page.reasons(), page.sent.length, heightIn(page)]).toEqual([[[WALL, REASONS.changedSince]], 2, 4]);
  });

  it("the server asks for two-step set-up as the project is read for an edit: that line, the same for an edit not sent, and the project is not read again until the page goes on", async () => {
    const page = pageWith(wallOf(WALL, 1), wallOf(OTHER, 1));
    page.reading.answer = async () => ({ kind: "failed", setupRequired: true });
    await page.edit(WALL, { height: 4 });
    page.make(0);
    await page.refuse(0, "operation_expired");
    await page.edit(OTHER, { height: 5 });
    expect(page.reasons()).toEqual([[WALL, REASONS.mayBeTwoStep], [OTHER, REASONS.twoStep]]);
  });

  it("answers that say saved and do not name the item count as unreadable: after four the project is read", async () => {
    const page = pageWith(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    for (let n = 0; n < 4; n += 1) {
      await page.sent[n]!.answer(empty);
      if (n < 3) await page.pass();
    }
    expect([page.sent.length, page.reading.count]).toEqual([4, 1]);
  });

  it("saved as a new request after a reading: the next refusal of someone else's change is said at once, with no reading", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "operation_expired");
    await page.pass();
    await page.save(1);
    await page.edit(WALL, { height: 5 });
    await page.refuse(2, "item_changed", { current: [] });
    expect([page.reasons(), page.reading.count]).toEqual([[[WALL, REASONS.changed]], 1]);
  });

  it("a deletion that a reading finds made gives room: what was refused as full goes again", async () => {
    const page = pageWith(wallOf(OTHER, 1));
    page.reading.answer = async () => page.found();
    await page.draw(WALL);
    await page.refuse(0, "item_limit");
    await page.remove(OTHER);
    page.make(1);
    await page.refuse(1, "operation_expired");
    expect(page.sent.length).toBe(3);
    expect(page.change(2)).toMatchObject({ action: "add", id: WALL });
  });

  it("edited again while its request is being made: the value typed last is what is sent, once", async () => {
    const page = pageWith(wallOf(WALL, 1));
    let read = (_: unknown) => {};
    page.clock.lost = true;
    page.clock.read = () => new Promise((resolve) => void (read = resolve));
    await page.edit(WALL, { height: 4 });
    await page.edit(WALL, { height: 5 });
    page.clock.lost = false;
    read({ kind: "failed" });
    await settled();
    expect(page.sent.map(({ body }) => body.changes[0].values)).toEqual([{ height: 5 }]);
  });

  it("a reading sets the queue's clock by the server's time", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "operation_expired");
    expect(page.clock.sets).toEqual([SERVER_TIME]);
  });

  it("the page knows before any refusal that the person may not edit, and the reading says Editor: the page is told the role", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    page.editing.may = false;
    void page.queue.mayEditChanged();
    await settled();
    expect(page.told).toEqual(["editor"]);
  });

  it("refused for the role, an Editor, saved, and refused again later: the reading is believed again", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    for (const [n, height] of [[0, 4], [3, 5]] as const) {
      await page.edit(WALL, { height });
      await page.sent[n]!.answer(NO_ANSWER);
      await page.pass();
      await page.refuse(n + 1, "access_changed");
      void page.queue.sendAgain();
      await settled();
      await page.save(n + 2);
    }
    expect([page.told, page.states()]).toEqual([[null, "editor", null, "editor"], []]);
  });
});

describe("a deletion of a wall whose addition is not saved yet (E01-REQ-65)", () => {
  it("held while the addition is on its way or unanswered, then sent on the version that made; dropped with it when the store refuses", async () => {
    for (const isLost of [false, true]) {
      const page = pageWith();
      await page.draw(WALL);
      const result = page.make(0);
      if (isLost) await page.sent[0]!.answer(NO_ANSWER);
      await page.remove(WALL);
      expect([page.sent.length, page.states().length]).toEqual([1, 1]);
      if (isLost) await page.pass();
      await page.sent.at(-1)!.answer(result);
      expect(page.sent.at(-1)!.body.changes[0]).toEqual({ action: "delete", item: "obstruction", id: WALL, version: 1 });
      await page.save(page.sent.length - 1);
      expect([page.states(), page.held.size]).toEqual([[], 0]);

      const other = pageWith();
      await other.draw(WALL);
      if (isLost) await other.sent[0]!.answer(NO_ANSWER);
      await other.remove(WALL);
      if (isLost) await other.pass();
      await other.refuse(other.sent.length - 1, "item_limit");
      expect([other.states(), other.header(), other.sent.length, await other.pass()]).toEqual([[], [SAVED, 0], isLost ? 2 : 1, []]);
    }
  });

  it("the addition without an answer is then refused for the session: both are kept, and go after signing in again; one that was never made has nothing to delete, and nothing is sent", async () => {
    const page = pageWith();
    await page.draw(WALL);
    const result = page.make(0);
    await page.sent[0]!.answer(NO_ANSWER);
    await page.remove(WALL);
    await page.pass();
    await page.refuse(1, "not_signed_in");
    expect(page.reasons()).toEqual([[WALL, REASONS.mayBeSignedOut, "Wall 9"]]);
    void page.queue.resume();
    await settled();
    await page.sent[2]!.answer(result);
    await page.save(3);
    expect([page.states(), page.held.size, page.change(3).action]).toEqual([[], 0, "delete"]);

    const never = pageWith();
    await never.draw(WALL);
    await never.remove(WALL);
    await never.refuse(0, "not_signed_in");
    void never.queue.resume();
    await settled();
    expect([never.states(), never.sent.length]).toEqual([[], 1]);
  });
});

/** How the line of a wall begins that the floor has no room for (`refusalReason`). */
const FULL = "not saved: this floor already has";

/** Random numbers that are the same in every run (mulberry32). */
const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
interface Held { version: number; floorId: string; values: Record<string, unknown>; by: "page" | "other" }

/** How many walls the random store's floor holds. */
const FLOOR_HOLDS = 5;

/**
 * A page and a store that does what the server does, in its order: the identifier's age, the session, two-step set-up, the
 * account and the role, then the first result of a request made before, then the versions. Every reply and every reading
 * waits until the run lets it come.
 */
function world(seed: number, ids: string[]) {
  const random = randomFrom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const store = { items: new Map<string, Held>(ids.map((id) => [id, { version: 1, floorId: FLOOR, values: { type: "wall", name: "Wall 1", points: POINTS, height: 3, blocksViews: true }, by: "page" }])), used: new Set(ids), results: new Map<string, unknown>(), log: [] as string[], now: Date.parse(SERVER_TIME), role: "editor" as "editor" | "viewer" | null, session: "account-1" as string | null, owesSetup: false };
  const items = (): SavedItem[] => [...store.items].map(([id, { version, floorId, values }]) => ({ item: "obstruction", id, version, floorId, values: { ...values, name: nameOf(values.name as string) } }) as never);
  /** The version of each wall whose values the page last saw, read or shown; and every change it has sent. */
  const shownAt = new Map<string, number>();
  const asked: Change[] = [];
  /** The values with which the store took each wall's addition. */
  const added = new Map<string, Record<string, unknown>>();
  /** Whether the page's own change made these values: it then knows them without having read them. */
  const isOwnValues = (id: string, now: Held) => asked.some((change) => change.id === id && (change.version ?? 0) + 1 === now.version && Object.entries(change.values ?? {}).every(([key, value]) => JSON.stringify(now.values[key]) === JSON.stringify(value)));
  const problems: string[] = [];
  /** The walls whose addition stored the values that were typed last, with no edit since: of one, "not saved" is false. */
  const storedLast = new Set<string>();
  /**
   * The walls that were not saved when the right to edit was lost, and that the person has not edited or sent since, by
   * "Save again" or an edit: the page sends nothing of them (version 6 story 2.3, E03-REQ-12).
   */
  const heldBack = new Set<string>();
  const holdBack = () => { for (const { id } of page.rows) heldBack.add(id); };

  /** The store's answer to a request that reaches it now. */
  function handle(body: Body) {
    const [change] = body.changes;
    const age = operationIdAge(body.operationId, store.now);
    if (age !== "ok") return refused(age);
    if (store.session === null) return refused("not_signed_in");
    if (store.owesSetup) return refused("two_step_setup_required");
    if (store.session !== body.accountId) return refused("account_changed");
    if (store.role !== "editor") return refused("access_changed");
    const first = store.results.get(body.operationId);
    if (first) return first;
    const now = store.items.get(change.id);
    const reply = { buildings: [], floors: [], items: [] as unknown[], deleted: [] as unknown[] };
    if (change.action === "add") {
      if (store.used.has(change.id)) return refused("item_exists", { field: "changes.0.id" });
      if (store.items.size >= FLOOR_HOLDS) return refused("item_limit");
      store.used.add(change.id);
      added.set(change.id, structuredClone(change.values!));
      const shown = barriers().find((wall) => wall.id === change.id);
      if (shown && shown.height === change.values!.height && shown.name === change.values!.name && shown.enabled === change.values!.blocksViews) storedLast.add(change.id);
      store.items.set(change.id, { version: 1, floorId: change.floorId!, values: change.values!, by: "page" });
    } else {
      if (!now) return refused("item_not_found", { field: "changes.0.id" });
      if (now.version !== change.version) return refused("item_changed", { current: [] });
      if (now.by === "other" && shownAt.get(change.id) !== now.version && !isOwnValues(change.id, now)) problems.push(`${change.action} made over a value of someone else's that the page never showed`);
      if (change.action === "delete") {
        store.items.delete(change.id);
        reply.deleted.push({ item: "obstruction", id: change.id });
      } else store.items.set(change.id, { ...now, version: now.version + 1, values: { ...now.values, ...change.values }, by: "page" });
    }
    if (change.action !== "delete") reply.items.push(items().find(({ id }) => id === change.id));
    store.log.push(`${body.operationId} ${change.action} ${change.id}`);
    const answer = structuredClone({ status: 200, body: reply });
    store.results.set(body.operationId, answer);
    return answer;
  }

  const requests: { body: Body; answer: (reply: unknown) => void }[] = [];
  const readings: ((read: unknown) => void)[] = [];
  const times: ((read: unknown) => void)[] = [];
  let putOff: (() => void)[] = [];
  /** Requests whose reply is lost and that reach the store only later. */
  const late: Body[] = [];
  /** The walls that such a request has changed: a reading before that said rightly that it was not made. */
  const cameLate = new Set<string>();
  /** Those that such a request changed or deleted, rather than added. */
  const cameLateAltered = new Set<string>();
  /** Those of them that the page has sent nothing for since: it cannot know of the change. */
  const unnoticed = new Set<string>();
  const page = { may: true, clockLost: false, rows: [] as Row[], restored: new Set<string>() };
  const contents = { id: PROJECT, name: "Plant", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items: items() };
  let project = sharedProjectModel(contents) as unknown as Project;
  const take = (next: Project) => { project = next; see(); void queue.take(project); };
  const queue = createItemQueue({
    contents,
    accountId: "account-1",
    mayEdit: () => page.may,
    // Of another account the page is told (version 6 story 2.3, E03-REQ-24); here it cannot read the session, so the queue
    // waits for one. Otherwise its dialog opens, and it says nothing.
    onSignedOut: async (reason: string) => (reason === REFUSALS.account_changed.message ? reason : null),
    // As the page does, a moment later.
    onRole: (role: string | null) => void Promise.resolve().then(() => {
      const may = role === "editor";
      if (may === page.may) return;
      page.may = may;
      if (!may) holdBack();
      void (may ? queue.resume() : queue.mayEditChanged());
    }),
    onStates: (rows: Row[]) => void (page.rows = rows),
    onPutBack: (back: { id: string }[]) => {
      for (const { id } of back) page.restored.add(id);
      take(withPutBack(project as never, back as never) as unknown as Project);
    },
    onTakeIn: (taken: { id: string; before: Barrier }[]) => {
      for (const { id, before } of taken) {
        shownAt.set(id, store.items.get(id)?.version ?? 0);
        // The store's own takes the place of what the addition had, never of a value typed since.
        const sent = added.get(id);
        if (sent && (before.height !== sent.height || before.name !== sent.name || before.enabled !== sent.blocksViews)) problems.push("a value typed since the addition was made was replaced by the store's");
      }
      // Now and then the person edits one of them as the page is about to show the store's own.
      const [first] = taken;
      if (page.may && barriers().includes(first!.before) && random() < 0.5) {
        storedLast.delete(first!.id);
        // That is an edit like any other: it may be sent (E03-REQ-12).
        heldBack.delete(first!.id);
        show((list) => list.map((wall) => (wall === first!.before ? { ...wall, height: wall.height + 1 } : wall)));
      }
      take(withTakenIn(project as never, taken as never) as unknown as Project);
    },
    later: (run: () => void) => void putOff.push(run),
    ask: (body: Body) => new Promise((resolve) => {
      asked.push(body.changes[0]);
      if (heldBack.has(body.changes[0].id)) problems.push(`${body.changes[0].action} sent by itself after the right to edit was lost`);
      unnoticed.delete(body.changes[0].id);
      requests.push({ body, answer: (reply: unknown) => {
        if ((reply as { body?: { error?: { code?: string } } } | null)?.body?.error?.code === "access_changed") holdBack();
        resolve(reply);
      } });
    }),
    look: (floors: string[]) => new Promise((resolve) => void readings.push((answer: unknown) => resolve(asRead(answer, floors)))),
    lookAtClock: () => new Promise((resolve) => void times.push(resolve)),
    session: async () => (store.session === null ? { kind: "signedOut" } : { kind: "signedIn", accountId: store.session, ...(store.owesSetup ? { twoStepSetupRequired: true } : {}) }),
    clock: { now: () => (page.clockLost ? null : store.now), guess: () => store.now, set: () => void (page.clockLost = false) },
  } as never);
  queue.open();
  void queue.take(project);

  const barriers = () => project.floors[0]!.barriers;
  const show = (update: (list: Barrier[]) => Barrier[]) => take({ ...project, floors: project.floors.map((floor) => ({ ...floor, barriers: update(floor.barriers) })) });
  const found = () => (store.role === null ? { kind: "notFound", message: "" } : { kind: "found", project: { ...contents, role: store.role, serverTime: new Date(store.now).toISOString(), items: structuredClone(items()) } });
  /** A wall that the page has as the store holds it is seen at that version: the queue counts it as saved (version 6 story 2.5, E05-REQ-03). */
  const see = () => {
    for (const [id, { version, values }] of store.items) {
      const on = barriers().find((wall) => wall.id === id);
      if (on && on.height === values.height && on.name === values.name && on.enabled === values.blocksViews) shownAt.set(id, version);
    }
  };
  /** What a reading for the page's account answers now, as `readProjectFor` has it. */
  const read = () => {
    see();
    return store.session === null ? { kind: "signedOut", message: "" } : store.session !== "account-1" ? { kind: "failed", otherAccount: true } : store.owesSetup ? { kind: "failed" } : found();
  };
  return {
    random, pick, store, problems, requests, readings, times, late, page, queue, handle, cameLate, cameLateAltered, unnoticed, storedLast,
    arriveLate() {
      const body = late.shift()!;
      const { id } = body.changes[0];
      const isNew = !store.results.has(body.operationId);
      if ((handle(body) as { status: number }).status !== 200 || !isNew) return;
      cameLate.add(id);
      if (body.changes[0].action !== "add") cameLateAltered.add(id);
      unnoticed.add(id);
    },
    read, found, barriers, show,
    holdBack,
    /** The person edits the wall `id`, or presses "Save again" for it: it may be sent. */
    chosen: (id: string) => void heldBack.delete(id),
    sameAsStore: (id: string) => {
      const [on, held] = [barriers().find((wall) => wall.id === id), store.items.get(id)];
      return on && held ? on.height === held.values.height && on.name === held.values.name && on.enabled === held.values.blocksViews : !on && !held;
    },
    waits: () => putOff.length,
    async pass() { const now = putOff; putOff = []; for (const run of now) run(); await settled(); },
  };
}

/** What the page says must hold after every step of a run. */
function checkPage(run: ReturnType<typeof world>, where: string, others: boolean) {
  const { page, store, requests, readings, times } = run;
  expect(run.problems, where).toEqual([]);
  expect(requests.length + readings.length + times.length, `${where}: one thing on its way at a time`).toBeLessThanOrEqual(1);
  const rows = new Map(page.rows.map((row) => [row.id, row]));
  const adds = store.log.filter((entry) => entry.includes(" add ")).map((entry) => entry.split(" ")[2]);
  expect(new Set(adds).size, `${where}: no wall added twice`).toBe(adds.length);
  for (const id of new Set([...run.barriers().map((wall) => wall.id), ...store.items.keys()])) {
    if (!others && !rows.has(id) && !run.cameLate.has(id)) expect(run.sameAsStore(id), `${where}: Saved, and so in the store as on the page`).toBe(true);
  }
  for (const { id, state, reason } of page.rows) {
    expect(Boolean(reason), `${where}: a reason for every row but Saving`).toBe(state !== SAVING);
    if (!others && reason?.startsWith("not saved:") && !page.restored.has(id) && !run.cameLate.has(id)) expect(run.sameAsStore(id), `${where}: "${reason}" of what is saved`).toBe(false);
    if (run.storedLast.has(id)) expect(reason, `${where}: of an addition that stored what was typed last`).not.toBe(REASONS.changed);
    if (reason?.includes("again by itself")) expect(run.waits() + requests.length + readings.length + times.length, `${where}: a repeat is promised`).toBeGreaterThan(0);
  }
  const [state, count] = [CONFLICT, UNSAVED].map((one) => [one, page.rows.filter((row) => row.state === one).length] as const).find(([, many]) => many) ?? [];
  if (state) expect(projectState(notSaved(page.rows)), where).toEqual({ state, count });
}

/** With `comesBack` the network comes back, or the page is shown again, after some of the steps, once or twice over. */
async function randomRun(seed: number, others: boolean, seen: Set<string>, comesBack = false) {
  const back = randomFrom(seed + 5_000);
  const ids = [uuid(), uuid(), uuid()];
  const run = world(seed, ids);
  const press = randomFrom(seed + 7_000);
  // Every fourth run is one where most replies cannot be read, as behind a network's own sign-in page.
  const isGarbled = seed % 4 === 0;
  // For each wall, how many answers in a row the run gave that the page cannot read, and how many rounds of four that made
  // (`UNREADABLE_MAX` of the queue): only after two may the page say that the server did not accept a change nobody refused.
  const garbled = new Map<string, { inRow: number; rounds: number }>();
  const count = (id: string, reply: unknown) => {
    const { inRow, rounds } = garbled.get(id) ?? { inRow: 0, rounds: 0 };
    if (reply === unreadable) garbled.set(id, inRow === 3 ? { inRow: 0, rounds: rounds + 1 } : { inRow: inRow + 1, rounds });
    // A save or a refusal that the page can read ends what came before; no answer and "try again" end the row alone.
    else garbled.set(id, { inRow: 0, rounds: (reply as { status?: number } | null)?.status === 200 ? 0 : rounds });
  };
  const { random, pick, store, page, queue, requests, readings, times, late } = run;
  await settled();
  /** The person is back in every way, and the page has read the project again, or could not. */
  const recover = async () => {
    Object.assign(store, { session: "account-1", owesSetup: false, role: "editor" });
    page.may = true;
    void queue.resume();
    await settled();
    if (press() < 0.5) await saveAgain();
  };
  const saveAgain = async () => {
    // Only what "Save again" sends is chosen: not what is still without an answer.
    for (const { id, again } of page.rows) if (again) run.chosen(id);
    void queue.sendAgain();
    await settled();
  };
  const OPEN = ["updating", "data_newer_than_build", "update_not_completed", "may_have_been_saved"] as const satisfies readonly RefusalCode[];
  for (let step = 0; step < 160; step += 1) {
    // The role goes and comes back at any moment, also between two answers (version 6 story 2.3).
    if (press() < 0.04) {
      page.may = !page.may;
      if (!page.may) run.holdBack();
      void (page.may ? queue.resume() : queue.mayEditChanged());
      await settled();
    }
    const what = random();
    const where = `seed ${seed}${others ? ", others" : ""}, step ${step}`;
    if (requests.length > 0 && what < 0.5) {
      const { body, answer } = requests.shift()!;
      const how = isGarbled && random() < 0.7 ? 0.85 : random();
      let reply: unknown;
      if (how < 0.5) reply = run.handle(body);
      else {
        // Something is lost: the request, its reply, or its meaning; and it is made, not made, or made later.
        reply = how < 0.65 ? NO_ANSWER : how < 0.8 ? refused(pick(OPEN)) : how < 0.88 ? unreadable : null;
        const made = random();
        if (reply !== null && made < 0.45) run.handle(body);
        else if (reply !== null && made < 0.7) late.push(body);
        if (reply === null) {
          pick([() => { store.session = null; }, () => { store.owesSetup = true; }, () => { store.session = "account-2"; }, () => { store.role = "viewer"; }, () => { store.role = null; }, () => { reply = refused("origin_refused"); }])();
          reply ??= run.handle(body);
        }
      }
      count(body.changes[0].id, reply);
      answer(reply);
      await settled();
    } else if (readings.length > 0 && what < 0.5) {
      const how = random();
      readings.shift()!(how < 0.7 ? run.read() : how < 0.9 ? { kind: "failed" } : { kind: "failed", otherAccount: true });
      await settled();
    } else if (times.length > 0 && what < 0.5) {
      times.shift()!(random() < 0.5 ? { kind: "failed" } : run.found());
      page.clockLost = false;
      await settled();
    } else if (what < 0.54) await run.pass();
    else if (what < 0.58 && late.length > 0) run.arriveLate();
    else if (what < 0.6) { store.now += DAY + 60_000; store.results.clear(); }
    else if (what < 0.62) page.clockLost = true;
    else if (what < 0.68) await recover();
    // The project is read again while something is open: the page's own effect.
    else if (what < 0.71) { void queue.resume(); await settled(); }
    else if (others && what < 0.76) {
      const id = pick([...store.items.keys(), ids[0]!]);
      const held = store.items.get(id);
      if (held && random() < 0.7) store.items.set(id, { ...held, version: held.version + 1, by: "other", values: { ...held.values, height: 2 + Math.floor(random() * 4) } });
      else store.items.delete(id);
    } else if (page.may) {
      const on = run.barriers();
      const wall = on.length > 0 && what >= 0.8 ? pick(on) : null;
      // Before the edit: the queue may send for it at once, as for a deletion behind an addition without an answer.
      if (wall) run.chosen(wall.id);
      if (!wall) run.show((list) => [...list, { id: uuid(), name: "New", kind: "wall", points: POINTS, height: 3, enabled: true }]);
      else if (what < 0.87) run.show((list) => list.filter((other) => other !== wall));
      else run.show((list) => list.map((other) => (other === wall ? { ...wall, ...pick([{ height: 2 + Math.floor(random() * 4) }, { name: `Wall ${Math.floor(random() * 4)}` }, { enabled: !wall.enabled }]) } : other)));
      page.restored.delete(wall?.id ?? "");
      run.storedLast.delete(wall?.id ?? "");
      await settled();
    }
    if (comesBack && back() < 0.25) {
      void queue.tryNow();
      if (back() < 0.5) void queue.tryNow();
      await settled();
    }
    for (const { reason } of page.rows) if (reason) seen.add(reason);
    checkPage(run, where, others);
  }
  // From here on everything answers, and every edit settles by itself.
  await recover();
  while (late.length > 0) run.arriveLate();
  for (let turn = 0; turn < 200; turn += 1) {
    if (requests.length > 0) { const { body, answer } = requests.shift()!; answer(run.handle(body)); }
    else if (readings.length > 0) readings.shift()!(run.read());
    else if (times.length > 0) { times.shift()!(run.found()); page.clockLost = false; }
    else if (run.waits() > 0) await run.pass();
    else if (page.rows.some(({ again }) => again)) await saveAgain();
    else {
      // Where most replies cannot be read, the page may have been told twice over nothing it could read of an edit that the
      // project does not hold: it then says that the server did not accept it, and the person's next edit sends it.
      const unread = isGarbled ? page.rows.find(({ id, reason }) => reason === REASONS.refused && (garbled.get(id)?.rounds ?? 0) >= 2 && run.barriers().some((wall) => wall.id === id)) : undefined;
      if (unread) {
        run.storedLast.delete(unread.id);
        run.chosen(unread.id);
        run.show((list) => list.map((wall) => (wall.id === unread.id ? { ...wall, height: wall.height + 1 } : wall)));
        await settled();
        checkPage(run, `seed ${seed}, at the end, turn ${turn}`, others);
        continue;
      }
      // A wall that came back when the role went: the person deletes it again. Of those refused as more than the floor
      // holds, the person makes room for the last two, and deletes the others, as each freed place has them all sent again.
      const back = page.rows.find(({ id, reason }) => reason === REASONS.access && run.barriers().some((wall) => wall.id === id));
      const full = page.rows.filter(({ reason }) => reason?.startsWith(FULL));
      const saved = run.barriers().find(({ id }) => !page.rows.some((row) => row.id === id));
      const gone = back?.id ?? (full.length > 2 || !saved ? full[0]?.id : full.length > 0 ? saved.id : undefined);
      if (!gone) break;
      run.storedLast.delete(gone);
      run.chosen(gone);
      run.show((list) => list.filter(({ id }) => id !== gone));
    }
    await settled();
    checkPage(run, `seed ${seed}, at the end, turn ${turn}`, others);
  }
  expect([requests.length, readings.length, run.waits()], `seed ${seed}: it comes to rest`).toEqual([0, 0, 0]);
  return run;
}

describe("whatever happens (INV-2 to 4, the extra check of a high-risk story)", () => {
  const RUNS = 150;
  /** Runs that ten times as many found: an edit held for the role that is then deleted, or changed as a reading comes, and one refused as unreadable. */
  const FOUND = { own: [339], back: [2628], others: [1318] };
  // Once each, also a seed that a larger range takes in: a second run of one fails in its set-up.
  const seeds = (first: number, found: number[]) => [...new Set([...Array.from({ length: RUNS }, (_, n) => first + n), ...found])];
  const conflicts = new Set<string>([REASONS.changed, REASONS.deleted, REASONS.changedSince, REASONS.deletedSince, REASONS.used]);

  it("160 random steps, with replies made and not made, lost, late or unreadable, an updating server, every stop, requests grown too old and readings that fail or are another account's: in the end every edit is Saved, and the store holds what the page shows, each wall added once", async () => {
    const seen = new Set<string>();
    for (const seed of seeds(1, FOUND.own)) {
      const run = await randomRun(seed, false, seen);
      // A request that comes after the project was read, and after the person has edited the wall again, is as another person's.
      // One that was only added late is as any other, as nobody else is at work, unless the page had deleted it by the time
      // it arrived, which the page cannot see (the accepted limit in the epic).
      const isExempt = (id: string) => run.cameLateAltered.has(id) || (run.cameLate.has(id) && !run.barriers().some((wall) => wall.id === id));
      const settledIds = (ids: Iterable<string>) => [...ids].filter((id) => !isExempt(id)).sort();
      for (const { id, reason } of run.page.rows) expect([isExempt(id), conflicts.has(reason!)], `seed ${seed}: ${reason}`).toEqual([true, true]);
      expect(settledIds(run.barriers().map(({ id }) => id)), `seed ${seed}`).toEqual(settledIds(run.store.items.keys()));
      for (const id of settledIds(run.store.items.keys())) expect(run.sameAsStore(id), `seed ${seed}`).toBe(true);
      // One that came late is as the store has it too, where the page has no line for it and has sent for it since.
      for (const id of run.cameLate) if (!run.unnoticed.has(id) && !run.page.rows.some((row) => row.id === id)) expect(run.sameAsStore(id), `seed ${seed}: came late`).toBe(true);
    }
    for (const line of [REASONS.mayBeReload, REASONS.unanswered, REASONS.unansweredAgain, REASONS.updating, REASONS.data, REASONS.signedOut, REASONS.twoStep, REASONS.otherAccount, REASONS.access, REASONS.mayBeSignedOut, REASONS.mayBeTwoStep, REASONS.mayBeOtherAccount, REASONS.mayBeAccess, REASONS.mayBeNoMember]) expect(seen, line).toContain(line);
  }, 120_000);

  it("the same with the network coming back and the page shown again between them (version 6 story 2.3; E03-REQ-08, 09): 160 random steps, with replies made and not made, lost, late or unreadable, an updating server, every stop, requests grown too old and readings that fail or are another account's: in the end every edit is Saved, and the store holds what the page shows, each wall added once", async () => {
    const seen = new Set<string>();
    for (const seed of seeds(2001, FOUND.back)) {
      const run = await randomRun(seed, false, seen, true);
      // A request that comes after the project was read, and after the person has edited the wall again, is as another person's.
      // One that was only added late is as any other, as nobody else is at work, unless the page had deleted it by the time
      // it arrived, which the page cannot see (the accepted limit in the epic).
      const isExempt = (id: string) => run.cameLateAltered.has(id) || (run.cameLate.has(id) && !run.barriers().some((wall) => wall.id === id));
      const settledIds = (ids: Iterable<string>) => [...ids].filter((id) => !isExempt(id)).sort();
      for (const { id, reason } of run.page.rows) expect([isExempt(id), conflicts.has(reason!)], `seed ${seed}: ${reason}`).toEqual([true, true]);
      expect(settledIds(run.barriers().map(({ id }) => id)), `seed ${seed}`).toEqual(settledIds(run.store.items.keys()));
      for (const id of settledIds(run.store.items.keys())) expect(run.sameAsStore(id), `seed ${seed}`).toBe(true);
      // One that came late is as the store has it too, where the page has no line for it and has sent for it since.
      for (const id of run.cameLate) if (!run.unnoticed.has(id) && !run.page.rows.some((row) => row.id === id)) expect(run.sameAsStore(id), `seed ${seed}: came late`).toBe(true);
    }
  }, 120_000);

  it("the same with someone else at work: their value is never written over unseen, and what is not saved in the end says that they changed or deleted the wall", async () => {
    const seen = new Set<string>();
    for (const seed of seeds(1001, FOUND.others)) {
      const run = await randomRun(seed, true, seen);
      for (const { reason } of run.page.rows) expect(conflicts, `seed ${seed}`).toContain(reason);
    }
    for (const line of [REASONS.changed, REASONS.deleted, REASONS.changedSince, REASONS.deletedSince]) expect(seen, line).toContain(line);
  }, 120_000);
});

describe("what a reading did not find may still arrive (the second separate review of saved devices)", () => {
  /** The `n`th request gets no answer and grows too old to be sent again: the project is read, and does not hold it. */
  async function lost(page: Page, n: number) {
    await page.sent[n]!.answer(NO_ANSWER);
    page.clock.now += DAY + 60_000;
    await page.pass();
  }

  it("three changes that readings did not find: the first arrives, and is this page's own", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    await lost(page, 0);
    await page.edit(WALL, { height: 5 });
    await lost(page, 1); // height 4 again
    await lost(page, 2); // height 5
    expect([0, 1, 2, 3].map((n) => page.change(n).values)).toEqual([{ height: 4 }, { height: 4 }, { height: 5 }, { height: 5 }]);
    page.make(0); // the first arrives late
    await page.refuse(3, "item_changed");
    await page.pass();
    expect(page.reasons()).toEqual([[WALL, undefined]]);
    await page.save(4);
    expect([page.states(), page.held.get(WALL)!.values.height]).toEqual([[], 5]);
  });

  it("a refusal between: the earlier change arrives, and is this page's own", async () => {
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    await lost(page, 0);
    await page.edit(WALL, { height: 99 });
    await page.sent[1]!.answer(refused("invalid_input", { field: "changes.0.values.height" }));
    if (page.sent[2]) await page.sent[2].answer(refused("invalid_input", { field: "changes.0.values.height" }));
    const n = page.sent.length;
    await page.edit(WALL, { height: 5 });
    page.make(0);
    await page.refuse(n, "item_changed");
    expect(page.reasons()).toEqual([[WALL, undefined]]);
    await page.save(n + 1);
    expect([page.states(), page.held.get(WALL)!.values.height]).toEqual([[], 5]);
  });

  it("while the person is barred or the queue stopped, it is said that it may have been saved, not that it is not; a refusal of the values comes first (E01-REQ-52)", async () => {
    for (const [code, line] of [["access_changed", REASONS.mayBeAccess], ["not_signed_in", REASONS.mayBeSignedOut]] as const) {
      for (const isAddition of [true, false]) {
        const what = `${code}, ${isAddition ? "an addition" : "a change"}`;
        const page = pageWith(wallOf(WALL, 1));
        const id = isAddition ? uuid() : WALL;
        if (isAddition) await page.draw(id);
        else await page.edit(WALL, { height: 4 });
        await page.sent[0]!.answer(NO_ANSWER);
        // The role is lost, a reading does not find the request, the role returns and the person presses "Save again".
        page.reading.answer = async () => page.found("viewer");
        page.editing.may = false;
        void page.queue.mayEditChanged();
        await settled();
        page.editing.may = true;
        void page.queue.sendAgain();
        await settled();
        // Sent anew, it is refused before the store looks.
        await page.refuse(1, code);
        page.make(0); // the first arrives late: the store holds what the page shows
        expect(page.reasons(), what).toEqual([[id, line]]);
      }
    }
    const page = pageWith(wallOf(WALL, 1));
    page.reading.answer = async () => page.found();
    await page.edit(WALL, { height: 4 });
    await lost(page, 0);
    await page.refuse(1, "invalid_input", { field: "changes.0.values.height" });
    page.editing.may = false;
    void page.queue.mayEditChanged();
    await settled();
    expect(page.reasons()[0]![1]).toMatch(/^not saved: /);
    expect(page.reasons()[0]![1]).not.toBe(REASONS.access);
  });
});
