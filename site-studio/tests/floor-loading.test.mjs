// A floor is read when it is first needed (version 6 story 2.6, part 2; E06-REQ-14, 19 to 26): each cell of the table of
// a floor's states at the head of src/projects/newsChecks.js that does something, and the events of the epic's second
// table that the line decides. The clock and the sending are the test's. What news does to a floor that is not loaded is
// the queue's, and tests/every-floor.test.mjs has it.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createNewsChecks } from "../src/projects/newsChecks.js";

const OWN = "account-own";
const flush = () => new Promise((resolve) => setImmediate(resolve));
const news = (more = {}) => ({ kind: "news", accountId: OWN, role: "editor", sequence: 0, isMore: false, ...more });
const content = (floorId, more = {}) => ({ kind: "found", project: { accountId: OWN, role: "editor", floor: floorId === null ? null : { floorId, items: [`on ${floorId}`] }, ...more } });
const NONE = { kind: "failed", noAnswer: true };
const UNUSABLE = { kind: "failed" };

/**
 * A page: its line, the clock, and every request in the order sent, a check as `"check"` and a reading as the floor's
 * name. `out()` is how many requests are out, which is never to be more than one.
 */
function page() {
  let now = 0;
  const timers = [];
  const asked = [];
  const heard = [];
  const taken = [];
  const sessions = [];
  const failed = [];
  const statuses = [];
  let waitsEnded = 0;
  let [noAnswers, most, takes] = [0, 0, () => true];
  const out = () => asked.filter((one) => !one.isDone && !one.signal.aborted).length;
  const send = (what, signal) => {
    const one = { what, signal, at: now, isDone: false };
    one.reply = new Promise((resolve) => { one.resolve = (value) => { one.isDone = true; resolve(value); }; });
    asked.push(one);
    most = Math.max(most, out());
    return one;
  };
  const checks = createNewsChecks({
    accountId: OWN,
    since: 0,
    ask: (number, signal) => send("check", signal).reply,
    take: (outcome) => { heard.push(outcome); return true; },
    askFloor: (floorId, signal) => send(floorId, signal).reply,
    takeFloor(floorId, items, role) {
      const answer = takes(floorId);
      if (answer) taken.push({ floorId, items, role });
      return answer;
    },
    readSession(outcome) {
      let done;
      const read = new Promise((resolve) => { done = resolve; });
      sessions.push({ outcome, done });
      return read;
    },
    onStatus: (status) => statuses.push(status),
    onNoAnswer: () => { noAnswers += 1; },
    onWaitEnded: () => { waitsEnded += 1; },
    later: (run, ms) => timers.push({ at: now + ms, run }),
    now: () => now,
  });
  async function advance(ms) {
    const end = now + ms;
    await flush();
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > end) break;
      const [timer] = timers.splice(0, 1);
      now = timer.at;
      timer.run();
      await flush();
    }
    now = end;
  }
  const last = () => asked.at(-1);
  const answer = async (outcome) => { last().resolve(outcome); await flush(); };
  checks.start();
  return {
    checks, asked, heard, taken, sessions, failed, statuses, advance, answer, last,
    sent: () => asked.map(({ what }) => what),
    most: () => most,
    out,
    noAnswers: () => noAnswers,
    waitsEnded: () => waitsEnded,
    takes: (run) => { takes = run; },
    choose: async (floorId) => { checks.choose(floorId, (id) => failed.push(id)); await flush(); },
    need(ids) {
      const told = [];
      const end = checks.need(ids, (id, isRead) => told.push([id, isRead]));
      return { ids, told, end: async () => { end(); await flush(); } };
    },
    silence: async (next) => { checks.silence({ hidden: false, barred: false, ...next }); await flush(); },
    back: async (how) => { checks.back(how); await flush(); },
  };
}
/** A page whose reading of the floor `f2`, chosen, is out. */
async function reading() {
  const p = page();
  await p.choose("f2");
  assert.deepEqual(p.sent(), ["f2"]);
  return p;
}

/** Answers the checks and lets time pass until a reading of `floorId` is out; a floor that is asked for no more fails here. */
async function turnOfFloor(p, floorId) {
  for (let n = 0; n < 200 && !(p.last().what === floorId && !p.last().isDone); n += 1) {
    if (p.last().isDone) await p.advance(500);
    else await p.answer(news());
  }
  assert.deepEqual([p.last().what, p.last().isDone], [floorId, false], "the floor is asked for again");
}

describe("a floor that is not loaded", () => {
  test("is read at once when chosen, and when needed; a floor chosen while a check is out takes its place, and the check is asked again from the same number", async () => {
    const p = page();
    await p.advance(3000);
    assert.deepEqual(p.sent(), ["check"]);
    await p.choose("f2");
    assert.equal(p.asked[0].signal.aborted, true);
    assert.deepEqual(p.sent(), ["check", "f2"]);
    await p.answer(content("f2"));
    assert.deepEqual(p.sent(), ["check", "f2", "check"]);
    assert.equal(p.most(), 1);

    const q = page();
    q.need(["f2"]);
    await flush();
    assert.deepEqual(q.sent(), ["f2"]);
  });

  test("a window's floors wait for a check that is out, which no window gives up", async () => {
    const p = page();
    await p.advance(3000);
    p.need(["f2"]);
    await flush();
    assert.deepEqual(p.sent(), ["check"]);
    assert.equal(p.asked[0].signal.aborted, false);
    await p.answer(news());
    assert.deepEqual(p.sent(), ["check", "f2"]);
  });

  test("a late answer, whole or without the floor, is nothing", async () => {
    for (const late of [content("f2"), content(null), NONE, UNUSABLE]) {
      const p = await reading();
      await p.choose(null);
      assert.equal(p.asked[0].signal.aborted, true);
      p.asked[0].resolve(late);
      await flush();
      assert.deepEqual([p.taken, p.failed, p.noAnswers()], [[], [], 0]);
      await p.advance(3000);
      assert.deepEqual(p.sent(), ["f2", "check"]);
    }
  });
});

describe("the turn of a wanted floor", () => {
  test("the floor chosen last goes first, then a check that is due, then the other floors that are wanted", async () => {
    const p = page();
    p.need(["f1", "f2", "f3"]);
    await flush();
    await p.choose("f3");
    assert.deepEqual(p.sent(), ["f1", "f3"], "the choice takes the place of what is under way");
    assert.equal(p.asked[0].signal.aborted, true);
    // A check falls due while it is read.
    await p.advance(3000);
    assert.deepEqual(p.sent(), ["f1", "f3"]);
    await p.answer(content("f3"));
    assert.deepEqual(p.sent(), ["f1", "f3", "check"]);
    await p.answer(news());
    assert.deepEqual(p.sent(), ["f1", "f3", "check", "f1"]);
    assert.equal(p.most(), 1);
  });

  test("between the floors of a window a check goes only when it is due, and at once after the last", async () => {
    const p = page();
    const window = p.need(["f1", "f2", "f3"]);
    await flush();
    await p.answer(content("f1"));
    assert.deepEqual(p.sent(), ["f1", "f2"], "no check is due yet");
    await p.advance(3000);
    await p.answer(content("f2"));
    assert.deepEqual(p.sent(), ["f1", "f2", "check"], "one fell due while f2 was read");
    await p.answer(news());
    await p.answer(content("f3"));
    assert.deepEqual(p.sent(), ["f1", "f2", "check", "f3", "check"], "at once after the last");
    assert.deepEqual(window.told, [["f1", true], ["f2", true], ["f3", true]]);
    assert.equal(p.most(), 1);
  });

  test("a long answer of a check has a reading between two parts, and the parts are still judged together", async () => {
    const p = page();
    await p.advance(3000);
    p.need(["f2"]);
    await flush();
    await p.answer(news({ sequence: 4, isMore: true, operations: ["first"] }));
    assert.deepEqual(p.sent(), ["check", "check"], "the next part was due at once, and goes before a window's floor");
    await p.choose("f3");
    await p.answer(content("f3"));
    await p.answer(news({ sequence: 9, operations: ["second"] }));
    assert.deepEqual(p.heard.at(-1).operations, ["first", "second"]);
  });
});

describe("a floor being read", () => {
  test("its answer whole: taken in with the role, the asker hears, and a check goes at once", async () => {
    const p = await reading();
    await p.answer(content("f2", { role: "viewer" }));
    assert.deepEqual(p.taken, [{ floorId: "f2", items: ["on f2"], role: "viewer" }]);
    assert.deepEqual(p.failed, []);
    assert.deepEqual(p.sent(), ["f2", "check"]);
  });

  test("a check moves the number to ask from, and a reading of a floor does not (E06-REQ-21)", async () => {
    const asked = [];
    const checks = createNewsChecks({
      accountId: OWN, since: 7, readSession: () => {}, take: () => true,
      ask: async (since) => { asked.push(since); return news({ sequence: 20 }); },
      askFloor: async () => content("f2", { sequence: 99 }), takeFloor: () => true, later: () => {},
    });
    checks.start();
    checks.choose("f2");
    await flush();
    assert.deepEqual(asked, [7]);
  });

  test("its answer without the floor: not taken, a check at once, asked again after the wait, and after four loaded by nobody", async () => {
    const p = await reading();
    for (const [n, wait] of [[1, 2000], [2, 5000], [3, 15000]]) {
      await p.answer(content(null));
      assert.equal(p.last().what, "check", `after answer ${n}`);
      await p.answer(news());
      await p.advance(wait - 1);
      assert.notEqual(p.last().what, "f2", `held ${wait} ms`);
      // A check of its own may be out by then: the floor follows it.
      await p.advance(1);
      if (p.last().what === "check" && !p.last().isDone) await p.answer(news());
      assert.equal(p.last().what, "f2", `asked again ${n}`);
    }
    await p.answer(content(null));
    assert.deepEqual([p.failed, p.taken], [["f2"], []]);
  });

  test("no answer: not connected, asked again after the waits of a check, and the checks go on between (E06-REQ-25)", async () => {
    const p = await reading();
    for (const wait of [2000, 5000, 15000, 30000, 30000]) {
      await p.answer(NONE);
      const from = p.last().at;
      for (let passed = 0; passed < wait + 30000 && !(p.last().what === "f2" && !p.last().isDone); passed += 500) {
        if (p.last().what === "check" && !p.last().isDone) await p.answer(news());
        await p.advance(500);
      }
      assert.equal(p.last().what, "f2");
      assert.ok(p.last().at - from >= wait, `waited ${wait} ms`);
    }
    assert.equal(p.noAnswers(), 5);
    assert.ok(p.sent().filter((what) => what === "check").length >= 5, "the checks went on");
    assert.deepEqual(p.failed, [], "a floor without an answer is never given up");
    assert.equal(p.checks.isUnanswered(), true, "checks that are answered do not unsay that the floor is not");
  });

  test("not connected stays over answered checks while the floor is wanted, and ends with the floor read or a press of another", async () => {
    for (const none of [NONE, { kind: "failed", isCutOff: true }]) {
      const p = await reading();
      assert.equal(p.checks.isUnanswered(), false);
      await p.answer(none);
      assert.equal(p.noAnswers(), 1);
      for (let n = 0; n < 3; n += 1) {
        await p.advance(3000);
        while (!p.last().isDone) {
          // The floor's turn can be between two checks: it hangs, and is cut again.
          if (p.last().what === "check") await p.answer(news());
          else await p.answer(none);
          assert.equal(p.checks.isUnanswered(), true);
        }
      }
      await turnOfFloor(p, "f2");
      await p.answer(content("f2"));
      assert.equal(p.checks.isUnanswered(), false);
      assert.equal(p.waitsEnded(), 0, "an answer tells of itself");
    }
  });

  test("not connected ends when the last wish for a floor ends, which is told, and not while one is left", async () => {
    const p = await reading();
    const window = p.need(["f3"]);
    await p.answer(NONE);
    await p.choose(null);
    assert.deepEqual([p.checks.isUnanswered(), p.waitsEnded()], [true, 0], "the window still wants one");
    await window.end();
    assert.deepEqual([p.checks.isUnanswered(), p.waitsEnded()], [false, 1]);

    const q = await reading();
    await q.answer(NONE);
    await q.choose(null);
    assert.deepEqual([q.checks.isUnanswered(), q.waitsEnded()], [false, 1]);
    q.need(["f3"]);
    assert.equal(q.checks.isUnanswered(), false, "a new wish says nothing before its answer");
  });

  test("a body that stalled or broke off is no answer, however often: the floor is never given up", async () => {
    const p = await reading();
    for (let n = 0; n < 6; n += 1) {
      await turnOfFloor(p, "f2");
      await p.answer({ kind: "failed", isCutOff: true });
    }
    assert.deepEqual([p.failed, p.noAnswers()], [[], 6]);
  });

  test("no such project, and one who ends their need as they hear of it: no reading of a floor follows", async () => {
    const p = await reading();
    let end = () => {};
    end = p.checks.need(["f3", "f4"], () => end());
    p.need(["f5"]);
    await p.answer({ kind: "notFound" });
    assert.deepEqual(p.sent(), ["f2", "check"]);
  });

  test("the page back asks for the floor at once, and anew where its network was gone", async () => {
    const p = await reading();
    await p.answer(NONE);
    await p.back();
    assert.deepEqual(p.sent(), ["f2", "f2"]);
    await p.back({ isOnline: true });
    assert.equal(p.asked[1].signal.aborted, true);
    assert.deepEqual(p.sent(), ["f2", "f2", "f2"]);
    await p.back();
    assert.equal(p.sent().length, 3, "a focus leaves the one that is out");
    assert.equal(p.most(), 1);
  });

  test("four answers in a row that cannot be used end the reading, and a press starts anew (E06-REQ-26)", async () => {
    const p = await reading();
    const answerFloor = async (outcome) => {
      for (let n = 0; n < 200 && !(p.last().what === "f2" && !p.last().isDone); n += 1) {
        if (!p.last().isDone) await p.answer(news());
        else await p.advance(500);
      }
      await p.answer(outcome);
    };
    // One without an answer between them is no answer that cannot be used, and does not start the four anew.
    for (const outcome of [UNUSABLE, UNUSABLE, NONE, UNUSABLE]) await answerFloor(outcome);
    assert.deepEqual(p.failed, []);
    await answerFloor(UNUSABLE);
    assert.deepEqual(p.failed, ["f2"]);
    const count = p.sent().filter((what) => what === "f2").length;
    await p.advance(120000);
    while (!p.last().isDone) await p.answer(news());
    assert.equal(p.sent().filter((what) => what === "f2").length, count, "asked for no more");
    await p.choose("f2");
    assert.equal(p.last().what, "f2");
    await answerFloor(UNUSABLE);
    assert.deepEqual(p.failed, ["f2"], "pressed anew, it has four tries again");
  });

  test("an answer of another floor is never taken for the one asked for (E06-REQ-07; INV-2)", async () => {
    const p = await reading();
    await p.answer(content("f3"));
    assert.deepEqual(p.taken, []);
    await p.advance(2000);
    assert.equal(p.sent().filter((what) => what === "f2").length, 2);
  });

  test("an answer that the page does not take, or fails on, is one it cannot use", async () => {
    for (const takes of [() => false, () => { throw new Error("cannot draw"); }]) {
      const p = await reading();
      p.takes(takes);
      await p.answer(content("f2"));
      await p.advance(2000);
      assert.equal(p.sent().filter((what) => what === "f2").length, 2);
      assert.deepEqual(p.taken, []);
    }
  });

  test("another floor chosen: abandoned, and wanted again only where a window needs it (E06-REQ-14)", async () => {
    const p = await reading();
    await p.choose("f3");
    assert.equal(p.asked[0].signal.aborted, true);
    await p.answer(content("f3"));
    p.asked[0].resolve(content("f2"));
    await flush();
    assert.deepEqual(p.taken.map(({ floorId }) => floorId), ["f3"]);
    await p.answer(news());
    await p.advance(2999);
    assert.deepEqual(p.sent(), ["f2", "f3", "check"], "the first floor is not asked for again");

    const q = await reading();
    q.need(["f2", "f3"]);
    await flush();
    await q.choose("f3");
    await q.answer(content("f3"));
    await q.answer(news());
    assert.deepEqual(q.sent(), ["f2", "f3", "check", "f2"]);
  });

  test("the same floor pressed again leaves its reading out", async () => {
    const p = await reading();
    await p.choose("f2");
    assert.deepEqual(p.sent(), ["f2"]);
    assert.equal(p.asked[0].signal.aborted, false);
  });

  test("a window closed abandons the reading that served it alone", async () => {
    const p = page();
    const window = p.need(["f2", "f3"]);
    await flush();
    await window.end();
    assert.equal(p.asked[0].signal.aborted, true);
    await p.advance(3000);
    assert.deepEqual(p.sent(), ["f2", "check"]);

    const q = await reading();
    const other = q.need(["f2"]);
    await other.end();
    assert.equal(q.asked[0].signal.aborted, false, "the floor is chosen too");
  });

  test("a floor that a window and the person both want is read once, and each hears of it", async () => {
    const p = page();
    const first = p.need(["f2", "f3"]);
    const second = p.need(["f2"]);
    await flush();
    await p.choose("f2");
    await p.answer(content("f2"));
    assert.deepEqual([first.told, second.told], [[["f2", true]], [["f2", true]]]);
    assert.equal(p.sent().filter((what) => what === "f2").length, 1);
  });

  test("hidden: it goes on and is taken, and no further floor is asked for until the page is shown", async () => {
    const p = page();
    p.need(["f2", "f3"]);
    await flush();
    await p.silence({ hidden: true });
    assert.equal(p.asked[0].signal.aborted, false);
    await p.answer(content("f2"));
    await p.advance(60000);
    assert.deepEqual([p.taken.map(({ floorId }) => floorId), p.sent()], [["f2"], ["f2"]]);
    await p.silence({});
    assert.deepEqual(p.sent(), ["f2", "check"], "a page that is shown asks what changed first");
    await p.answer(news());
    assert.deepEqual(p.sent(), ["f2", "check", "f3"]);
  });

  test("covered by a dialog, or signing in or out: abandoned, wanted still, and asked anew afterwards", async () => {
    const p = await reading();
    await p.silence({ barred: true });
    assert.equal(p.asked[0].signal.aborted, true);
    p.asked[0].resolve(content("f2"));
    await p.advance(60000);
    assert.deepEqual([p.taken, p.sent()], [[], ["f2"]]);
    await p.silence({});
    assert.deepEqual(p.sent(), ["f2", "f2"]);
    await p.answer(content("f2"));
    assert.equal(p.taken.length, 1);
  });

  test("left: nothing more, whatever comes", async () => {
    const p = await reading();
    p.checks.stop();
    assert.equal(p.asked[0].signal.aborted, true);
    p.asked[0].resolve(content("f2"));
    await p.choose("f3");
    await p.advance(60000);
    assert.deepEqual([p.taken, p.sent()], [[], ["f2"]]);
  });

  test("a save refused for access meanwhile has the floor read anew, as a check", async () => {
    const p = await reading();
    p.checks.again();
    await flush();
    assert.equal(p.asked[0].signal.aborted, true);
    assert.deepEqual(p.sent(), ["f2", "f2"]);
    await p.answer(content("f2"));
    assert.equal(p.last().what, "check");
  });
});

describe("who the answer says the person is (E06-REQ-24)", () => {
  const cases = [
    ["another account's reading", content("f2", { accountId: "account-other" }), "otherAccount", false],
    ["another account, found by the session", { kind: "failed", otherAccount: true }, "otherAccount", false],
    ["another account's deactivation", { kind: "signedOut", message: "", deactivated: true, accountId: "account-other" }, "otherAccount", false],
    ["an ended session", { kind: "signedOut", message: "ended" }, "signedOut", false],
    ["a deactivated account", { kind: "signedOut", message: "", deactivated: true, accountId: OWN }, "deactivated", true],
  ];
  for (const [what, outcome, kind, isHeard] of cases) {
    test(`${what}: nothing is taken, the session is read as after a check, and the floor is asked for afterwards`, async () => {
      const p = await reading();
      await p.answer(outcome);
      assert.deepEqual([p.taken, p.sessions.map((one) => one.outcome.kind)], [[], [kind]]);
      assert.equal(p.heard.some((one) => one.kind === "deactivated"), isHeard);
      assert.deepEqual(p.sent(), ["f2"], "nothing while the session is read");
      p.sessions[0].done();
      await flush();
      await p.advance(3000);
      assert.equal(p.sent().filter((one) => one === "f2").length, 2);
      assert.equal(p.most(), 1);
    });
  }

  test("two-step verification owed: nothing taken, and asked again after the wait of a check", async () => {
    const p = await reading();
    await p.answer({ kind: "failed", setupRequired: true });
    await p.advance(2999);
    assert.deepEqual(p.sent(), ["f2"]);
    await p.advance(1);
    // The check that fell due at the same moment goes first.
    await p.answer(news());
    assert.equal(p.sent().filter((one) => one === "f2").length, 2);
  });

  test("no such project: the page stays, view only, and no floor that is wanted is asked for again", async () => {
    const p = await reading();
    const window = p.need(["f3"]);
    await p.answer({ kind: "notFound" });
    assert.deepEqual([p.failed, window.told], [["f2"], [["f3", false]]]);
    assert.deepEqual(p.heard, [{ kind: "notFound" }]);
    assert.equal(p.statuses.at(-1).isGone, true);
    assert.equal(p.last().what, "check");
    await p.answer({ kind: "notFound" });
    await p.advance(29999);
    assert.deepEqual(p.sent(), ["f2", "check"]);
  });
});

test("any order of presses, windows, answers, hiding and dialogs: never two requests out, and every floor wanted is read or said to have failed", async () => {
  const counts = { taken: 0, failed: 0, givenUp: 0, unanswered: 0, unusable: 0, barred: 0, hidden: 0, checksBetween: 0 };
  for (let seed = 1; seed <= 300; seed += 1) {
    let state = seed;
    const random = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
    const p = page();
    const floors = ["f1", "f2", "f3", "f4"];
    const pick = () => floors[Math.floor(random() * floors.length)];
    const loaded = new Set();
    const windows = [];
    let shape = { hidden: false, barred: false };
    // Noted and asserted outside: thrown inside `takes`, it is caught by the line as a floor that cannot be shown.
    const wrong = [];
    p.takes((id) => { if (loaded.has(id)) wrong.push(`${id} read twice`); loaded.add(id); counts.taken += 1; return true; });
    for (let step = 0; step < 80; step += 1) {
      const move = Math.floor(random() * 9);
      const open = floors.filter((id) => !loaded.has(id));
      if (move === 0 && open.length) await p.choose(open[Math.floor(random() * open.length)]);
      else if (move === 1) await p.choose(null);
      else if (move === 2 && open.length) windows.push(p.need(open.filter(() => random() < 0.6).concat(open[0]).filter((id, at, all) => all.indexOf(id) === at)));
      else if (move === 3 && windows.length) { await windows.splice(Math.floor(random() * windows.length), 1)[0].end(); counts.givenUp += 1; }
      else if (move === 4 && p.out()) {
        const one = p.asked.findLast((each) => !each.isDone && !each.signal.aborted);
        const of = random();
        if (of < 0.15) counts.unanswered += 1;
        else if (of < 0.35) counts.unusable += 1;
        // In every third run one floor is never answered so that the page can use it.
        const isSick = seed % 3 === 0 && one.what === "f4";
        one.resolve(of < 0.15 ? (one.what === "check" ? { kind: "noAnswer" } : NONE) : of < 0.35 || isSick ? (one.what === "check" ? { kind: "unusable" } : UNUSABLE) : one.what === "check" ? news() : content(one.what));
        await flush();
      } else if (move === 5) { shape = { ...shape, hidden: !shape.hidden }; counts.hidden += 1; await p.silence(shape); }
      else if (move === 6) { shape = { ...shape, barred: !shape.barred }; counts.barred += 1; await p.silence(shape); }
      else await p.advance(Math.floor(random() * 4000));
      assert.ok(p.most() <= 1, `seed ${seed}, step ${step}: two requests out: ${p.sent().slice(-6).join(", ")}`);
      assert.deepEqual(wrong, [], `seed ${seed}, step ${step}`);
    }
    // Everything answered and the page shown: what is still wanted arrives.
    await p.silence({});
    for (let n = 0; n < 400; n += 1) {
      if (p.out()) await p.answer(p.last().what === "check" ? news() : seed % 3 === 0 && p.last().what === "f4" ? UNUSABLE : content(p.last().what));
      else await p.advance(500);
    }
    assert.deepEqual(wrong, [], `seed ${seed}, at the end`);
    counts.failed += p.failed.length;
    // A window still open has heard once of every floor it asked for, and of a loaded one only that it is.
    for (const window of windows) {
      assert.deepEqual(window.told.map(([id]) => id).sort(), [...window.ids].sort(), `seed ${seed}: a floor wanted was never told of`);
      for (const [id, isRead] of window.told) assert.ok(!isRead || loaded.has(id), `seed ${seed}: ${id}`);
    }
    const names = p.sent();
    for (let n = 2; n < names.length; n += 1) if (names[n - 1] === "check" && names[n] !== "check" && names[n - 2] !== "check") counts.checksBetween += 1;
  }
  console.log(`floor line, random orders: ${JSON.stringify(counts)}`);
  assert.ok(counts.taken >= 300 && counts.givenUp >= 100 && counts.unanswered >= 100 && counts.unusable >= 100 && counts.barred >= 100 && counts.checksBetween >= 100 && counts.failed >= 10, JSON.stringify(counts));
});

describe("a floor that was deleted (version 6 story 2.6, part 3; E06-REQ-48)", () => {
  test("its wish ends with no word of a failure: the reading out is given up, and whoever needed it hears as of one that is there", async () => {
    const p = page();
    await p.choose("two");
    const needed = p.need(["two", "three"]);
    assert.equal(p.last().what, "two");
    p.checks.gone(["two"]);
    await flush();
    assert.equal(p.asked[0].signal.aborted, true);
    assert.deepEqual([p.failed, needed.told], [[], [["two", true]]]);
    // The next in the line goes on, and the floor is asked for no more.
    assert.equal(p.last().what, "three");
    await p.answer(content("three"));
    await p.advance(60000);
    assert.equal(p.sent().filter((what) => what === "two").length, 1);
  });
});
