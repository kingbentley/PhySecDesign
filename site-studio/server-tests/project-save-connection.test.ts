import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHANGE_MESSAGES, changeOutcome, createItemSaver, sendChange } from "../src/projects/projectChanges.js";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { createConnection, noteAnswered, watchUnanswered } from "../src/sync/connection.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { TWO_STEP_SETUP_REQUIRED_EVENT } from "../src/twoStepRequired.js";
import { REFUSALS } from "../shared/refusal";
import { BUILDING, FLOOR, OTHER, PROJECT, SERVER_TIME, WALL, nameOf, pageWith, refused, settled, uuid, wallOf } from "./save-queue-helpers";

// The connection, the tries made at once and the session a page hears of (version 6 story 2.3, story 2; E03-REQ-06 to 10),
// with the queue and the saver as the page has them.

/** The page's window: the events that the queue and the request layer raise, and a connection that hears them. */
let target: EventTarget;
let connection: ReturnType<typeof createConnection>;
let owed = 0;
const ends: (() => void)[] = [];
beforeEach(() => {
  target = new EventTarget();
  owed = 0;
  target.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, () => { owed += 1; });
  vi.stubGlobal("window", target);
  connection = createConnection(target as never);
  connection.open();
});
afterEach(() => {
  for (const end of ends.splice(0)) end();
  connection.close();
  vi.unstubAllGlobals();
});
const event = (name: string) => void target.dispatchEvent(new Event(name));

function watched(...walls: Parameters<typeof pageWith>) {
  const page = pageWith(...walls);
  ends.push(watchUnanswered(page.queue.isUnanswered));
  return page;
}

describe("what counts as not connected (E03-REQ-06, INV-5)", () => {
  it("a save with no answer; not one answered that the server updates, refused or answered 500", async () => {
    for (const [reply, down] of [[NO_ANSWER, true], [refused("updating"), false], [refused("invalid_input"), false], [refused("internal_error"), false]] as const) {
      const page = watched(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      await page.sent[0]!.answer(reply);
      expect([connection.isDown(), page.queue.isUnanswered()], String(down)).toEqual([down, down]);
      noteAnswered();
      ends.pop()!();
    }
  });

  it("a reading that the queue makes again, with no answer; not one that failed otherwise", async () => {
    for (const [read, down] of [[{ kind: "failed", noAnswer: true }, true], [{ kind: "failed" }, false]] as const) {
      const page = watched(wallOf(WALL, 1));
      page.reading.answer = async () => read;
      await page.edit(WALL, { height: 4 });
      await page.refuse(0, "operation_expired");
      expect([page.reading.count, connection.isDown(), page.queue.isUnanswered()]).toEqual([1, down, down]);
      noteAnswered();
      ends.pop()!();
    }
  });
});

describe("a reply that began", () => {
  it("and whose body did not arrive in time is an answer, to a save too", async () => {
    const stalled = async () => ({ status: 200, headers: new Headers(), text: () => new Promise(() => {}) });
    const limits = { timeoutMs: 20, loadHeaders: async () => ({}) };
    const reply = await sendChange({}, { fetcher: stalled as never, ...limits });
    expect(changeOutcome(reply as never, "floor")).toEqual({ kind: "unanswered", reason: CHANGE_MESSAGES.noAnswer });
    const none = await sendChange({}, { fetcher: (async () => { throw new TypeError("network"); }) as never, ...limits });
    expect(changeOutcome(none as never, "floor")).toMatchObject({ noAnswer: true });
  });
});

describe("nothing that is not made again brings the banner (E03-REQ-06)", () => {
  it("a save without an answer of a queue left, or of a person who may no longer edit", async () => {
    for (const lose of [(page: ReturnType<typeof watched>) => page.queue.close(), (page: ReturnType<typeof watched>) => void (page.editing.may = false)]) {
      const page = watched(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      lose(page);
      await page.sent[0]!.answer(NO_ANSWER);
      expect(connection.isDown()).toBe(false);
      ends.pop()!();
    }
  });

  it("a closed form's look that ends without an answer after the page was left", async () => {
    let unheard = 0;
    let go: (read: unknown) => void = () => undefined;
    const contents = { id: PROJECT, serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }] };
    const saver = createItemSaver({
      contents, accountId: "account-1", onSaved: () => undefined, ask: async () => NO_ANSWER,
      look: () => new Promise((resolve) => void (go = resolve)),
      later: () => undefined,
      onNoAnswer: () => { unheard += 1; },
    } as never);
    await expect(saver.addFloor(BUILDING, "Level 2")).rejects.toThrow();
    saver.formClosed();
    saver.close();
    go({ kind: "failed", noAnswer: true });
    await settled();
    expect([unheard, saver.isUnanswered()]).toEqual([0, false]);
  });

  it("a reading of the project that is not made again, for a person who may no longer edit", async () => {
    const page = watched(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    noteAnswered();
    page.reading.answer = async () => ({ kind: "failed", noAnswer: true });
    page.editing.may = false;
    void page.queue.mayEditChanged();
    await settled();
    expect([page.reading.count, connection.isDown(), page.queue.isUnanswered()]).toEqual([1, false, false]);
    // Given back: that one try is no longer counted as without an answer.
    page.editing.may = true;
    void page.queue.resume();
    await settled();
    expect(page.queue.isUnanswered()).toBe(false);
  });

  it("a save without an answer behind a refusal that stopped the queue, and after that refusal's answer", async () => {
    const page = watched(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.edit(OTHER, { height: 5 });
    expect(page.queue.isUnanswered()).toBe(true);
    await page.refuse(1, "not_signed_in");
    expect(page.queue.isUnanswered()).toBe(false);
  });

  it("a reading with no answer after a save was refused as no longer the person's to make, before the page has heard so", async () => {
    const page = watched(wallOf(WALL, 1), wallOf(OTHER, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    noteAnswered();
    page.reading.answer = async () => ({ kind: "failed", noAnswer: true });
    await page.edit(OTHER, { height: 5 });
    await page.refuse(1, "access_changed");
    expect([page.editing.may, page.reading.count, connection.isDown()]).toEqual([true, 1, false]);
  });

  it("a try refused before the store looked is an answer: nothing is without one while it is sent again", async () => {
    const page = watched(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    await page.refuse(1, "not_signed_in");
    void page.queue.resume();
    await settled();
    expect([page.sent.length, page.queue.isUnanswered()]).toEqual([3, false]);
  });

  it("a session that could not be read is not counted against a later wait for it", async () => {
    const page = watched(wallOf(WALL, 1));
    page.session.read = async () => ({ kind: "unknown", noAnswer: true });
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "account_changed");
    await page.pass();
    expect(page.queue.isUnanswered()).toBe(true);
    void page.queue.resume();
    await settled();
    await page.refuse(1, "account_changed");
    expect(page.queue.isUnanswered()).toBe(false);
  });
});

describe("connected again (E03-REQ-07)", () => {
  it("back online with a save still without an answer the banner stays, until an answer comes; saved or refused, nothing of it is left", async () => {
    for (const code of [null, "item_changed"] as const) {
      const page = watched(wallOf(WALL, 1));
      await page.edit(WALL, { height: 4 });
      await page.sent[0]!.answer(NO_ANSWER);
      event("offline");
      event("online");
      expect(connection.isDown()).toBe(true);
      await page.pass();
      // As the request layer does for any reply.
      noteAnswered();
      await (code ? page.refuse(1, code) : page.save(1));
      event("offline");
      event("online");
      expect([connection.isDown(), page.queue.isUnanswered()]).toEqual([false, false]);
      ends.pop()!();
    }
  });
});

describe("at once (E03-REQ-08, 09)", () => {
  it("four tries without an answer, and the next in 30 seconds: made at once as the same request; after one that fails too, 2, 5 and 15 seconds", async () => {
    const page = watched(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    const waits: number[] = [];
    for (let n = 0; n < 3; n += 1) {
      await page.sent[n]!.answer(NO_ANSWER);
      waits.push(...(await page.pass()));
    }
    await page.sent[3]!.answer(NO_ANSWER);
    expect(waits).toEqual([2000, 5000, 15000]);
    void page.queue.tryNow();
    await settled();
    expect(page.sent).toHaveLength(5);
    await page.sent[4]!.answer(NO_ANSWER);
    // The wait of 30 seconds that was overtaken does nothing.
    await page.passFirst();
    expect(page.sent).toHaveLength(5);
    const after: number[] = [];
    for (let n = 5; n < 8; n += 1) {
      after.push(...(await page.pass()));
      await page.sent[n]!.answer(NO_ANSWER);
    }
    expect(after).toEqual([2000, 5000, 15000]);
    expect(new Set(page.sent.map(({ body }) => body.operationId)).size).toBe(1);
  });

  it("a request sent anew after a reading begins its waits again too", async () => {
    const page = watched(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    for (let n = 0; n < 3; n += 1) {
      await page.sent[n]!.answer(NO_ANSWER);
      await page.pass();
    }
    // Too old by now: the project is read, which finds it not made, and a new request goes.
    page.reading.answer = async () => page.found();
    await page.refuse(3, "operation_expired");
    expect(page.sent).toHaveLength(5);
    void page.queue.tryNow();
    await page.sent[4]!.answer(NO_ANSWER);
    expect(await page.pass()).toEqual([2000]);
  });

  it("a try already on its way is left as it is: without an answer it waits again, from 2 seconds", async () => {
    const page = watched(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.sent[0]!.answer(NO_ANSWER);
    await page.pass();
    expect(page.sent).toHaveLength(2);
    void page.queue.tryNow();
    await page.sent[1]!.answer(NO_ANSWER);
    expect(page.sent).toHaveLength(2);
    expect(await page.pass()).toEqual([2000]);
    expect(page.sent).toHaveLength(3);
  });

  it("a reading of the project that waits is made at once, and not again while it is made", async () => {
    const page = watched(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    // The first reading fails, and the next is put off.
    await page.refuse(0, "operation_expired");
    let go: (read: unknown) => void = () => undefined;
    page.reading.answer = () => new Promise((resolve) => void (go = resolve));
    expect(page.reading.count).toBe(1);
    void page.queue.tryNow();
    await settled();
    expect(page.reading.count).toBe(2);
    for (let n = 0; n < 3; n += 1) void page.queue.tryNow();
    await settled();
    expect(page.reading.count).toBe(2);
    go(page.found());
    await settled();
    expect(page.sent).toHaveLength(2);
  });

  it("a wait for the session is made at once, and not again while the session is read", async () => {
    const page = watched(wallOf(WALL, 1));
    let reads = 0;
    let go: (read: unknown) => void = () => undefined;
    page.session.read = () => { reads += 1; return new Promise((resolve) => void (go = resolve)); };
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "account_changed");
    for (let n = 0; n < 4; n += 1) void page.queue.tryNow();
    await settled();
    expect(reads).toBe(1);
    go({ kind: "unknown", noAnswer: true });
    await settled();
    expect([connection.isDown(), page.queue.isUnanswered()]).toEqual([true, true]);
    // The waits began again.
    // The session's wait and no other: it began again.
    expect(await page.pass()).toEqual([2000, 2000]);
  });

  it("a wait after a refusal for a session that was only renewed is made at once", async () => {
    const page = watched(wallOf(WALL, 1));
    page.session.line = REFUSALS.not_signed_in.message;
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, "not_signed_in");
    expect(page.sent).toHaveLength(1);
    void page.queue.tryNow();
    await settled();
    expect(page.sent).toHaveLength(2);
  });

  it("after several waits for a renewed session, made at once: the next is 2 seconds again, and nothing more goes at once", async () => {
    const page = watched(wallOf(WALL, 1));
    page.session.line = "Your session was renewed meanwhile.";
    await page.edit(WALL, { height: 4 });
    // Gone on at once, the one time; refused again, it waits.
    await page.refuse(0, "not_signed_in");
    expect(page.sent).toHaveLength(2);
    await page.refuse(1, "not_signed_in");
    expect(await page.pass()).toEqual([5000]);
    await page.refuse(2, "not_signed_in");
    void page.queue.tryNow();
    await settled();
    expect(page.sent).toHaveLength(4);
    await page.refuse(3, "not_signed_in");
    expect(page.sent).toHaveLength(4);
    // The wait that was made at once does nothing later; the new one is of 2 seconds.
    expect(await page.pass()).toEqual([15000, 2000]);
    expect(page.sent).toHaveLength(5);
  });

  it("a closed form's waits begin again too", async () => {
    const waits: { run: () => void; ms: number }[] = [];
    let looks = 0;
    const contents = { id: PROJECT, serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }] };
    const saver = createItemSaver({
      contents, accountId: "account-1", onSaved: () => undefined, ask: async () => NO_ANSWER,
      look: async () => { looks += 1; return { kind: "failed" }; },
      later: (run: () => void, ms: number) => void waits.push({ run, ms }),
    } as never);
    await expect(saver.addFloor(BUILDING, "Level 2")).rejects.toThrow();
    saver.formClosed();
    await settled();
    for (let n = 0; n < 3; n += 1) {
      waits.at(-1)!.run();
      await settled();
    }
    expect(waits.at(-1)!.ms).toBe(30000);
    saver.tryNow();
    await settled();
    expect([looks, waits.at(-1)!.ms]).toEqual([5, 2000]);
  });

  it("offline and online ten times: one request at a time, each edit under one identifier, in the order made", async () => {
    const page = watched(wallOf(WALL, 1), wallOf(OTHER, 1));
    const drawn = uuid();
    const flap = async () => {
      for (let n = 0; n < 10; n += 1) {
        event("offline");
        event("online");
        void page.queue.tryNow();
      }
      await settled();
    };
    await page.edit(WALL, { height: 4 });
    await page.edit(OTHER, { height: 5 });
    await page.draw(drawn);
    await flap();
    expect(page.sent).toHaveLength(1);
    await page.sent[0]!.answer(NO_ANSWER);
    await flap();
    expect(page.sent).toHaveLength(2);
    await flap();
    expect(page.sent).toHaveLength(2);
    for (let n = 1; n < 4; n += 1) await page.save(n);
    expect(page.sent.map(({ body }) => body.changes[0].id)).toEqual([WALL, OTHER, WALL, drawn]);
    expect(page.sent[2]!.body).toEqual(page.sent[0]!.body);
    expect(new Set(page.sent.map(({ body }) => body.operationId)).size).toBe(3);
    await page.pass();
    expect([page.header(), page.sent.length]).toEqual([["saved", 0], 4]);
  });

  it("a closed form's look for its change is made at once, not twice, and with no answer counts as not connected", async () => {
    const waits: (() => void)[] = [];
    let looks = 0;
    let unheard = 0;
    let go: (read: unknown) => void = () => undefined;
    const contents = { id: PROJECT, serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }] };
    const saver = createItemSaver({
      contents,
      accountId: "account-1",
      onSaved: () => undefined,
      ask: async () => NO_ANSWER,
      look: () => { looks += 1; return new Promise((resolve) => void (go = resolve)); },
      later: (run: () => void) => void waits.push(run),
      onNoAnswer: () => { unheard += 1; },
    } as never);
    await expect(saver.addFloor(BUILDING, "Level 2")).rejects.toThrow("may have been saved");
    // A form that is open repeats nothing by itself.
    expect([saver.isUnanswered(), unheard]).toEqual([false, 0]);
    saver.formClosed();
    go({ kind: "failed", noAnswer: true });
    await settled();
    expect([looks, saver.isUnanswered(), unheard]).toEqual([1, true, 1]);
    saver.tryNow();
    saver.tryNow();
    await settled();
    expect(looks).toBe(2);
    go({ kind: "found", project: { ...contents, role: "editor" } });
    await settled();
    expect(saver.isUnanswered()).toBe(false);
    for (const run of waits) run();
    saver.tryNow();
    await settled();
    expect(looks).toBe(2);
  });
});

describe("the page hears of the session (E03-REQ-10)", () => {
  const stopped = async (code: "account_changed" | "two_step_setup_required") => {
    const page = watched(wallOf(WALL, 1));
    await page.edit(WALL, { height: 4 });
    await page.refuse(0, code);
    return page;
  };

  it("a wait that finds nobody signed in tells the page, and the line is the signed-out one", async () => {
    for (const code of ["account_changed", "two_step_setup_required"] as const) {
      const page = await stopped(code);
      page.session.read = async () => ({ kind: "signedOut" });
      await page.pass();
      expect([page.told, page.reasons()], code).toEqual([[REFUSALS.not_signed_in.message], [[WALL, REASONS.signedOut]]]);
      // The dialog is open: nothing is read again, and the edit goes once the person is back.
      expect(await page.pass(), code).toEqual([]);
      void page.queue.resume();
      await settled();
      await page.save(1);
      expect(page.header(), code).toEqual(["saved", 0]);
    }
  });

  it("after set-up was owed, another account changes the line and tells the page nothing", async () => {
    const page = await stopped("two_step_setup_required");
    page.session.read = async () => ({ kind: "unknown" });
    await page.pass();
    expect(page.reasons()).toEqual([[WALL, REASONS.twoStep]]);
    page.session.read = async () => ({ kind: "signedIn", accountId: "account-2" });
    await page.pass();
    expect([page.told, page.reasons()]).toEqual([[], [[WALL, REASONS.otherAccount]]]);
    page.session.read = async () => ({ kind: "signedIn", accountId: "account-1" });
    await page.pass();
    await page.save(1);
    expect(page.header()).toEqual(["saved", 0]);
  });

  it("a wait that finds set-up owed tells the page; another account is told of to nobody", async () => {
    const page = await stopped("account_changed");
    page.session.read = async () => ({ kind: "signedIn", accountId: "account-2" });
    await page.pass();
    expect([page.told, owed, page.reasons()]).toEqual([[], 0, [[WALL, REASONS.otherAccount]]]);
    page.session.read = async () => ({ kind: "signedIn", accountId: "account-1", twoStepSetupRequired: true });
    await page.pass();
    expect([page.told, owed, page.reasons()]).toEqual([[], 1, [[WALL, REASONS.twoStep]]]);
    page.session.read = async () => ({ kind: "signedIn", accountId: "account-1" });
    await page.pass();
    await page.save(1);
    expect(page.header()).toEqual(["saved", 0]);
  });
});
