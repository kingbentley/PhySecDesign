// The checks of an open shared project for what has changed (version 6 story 2.4, story 1; src/projects/newsChecks.js):
// each cell of the table at the head of that module that does something, and random runs over all of it. The clock and
// the sending are the test's.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createNewsChecks } from "../src/projects/newsChecks.js";

const OWN = "account-own";
const flush = () => new Promise((resolve) => setImmediate(resolve));
const news = (more = {}) => ({ kind: "news", accountId: OWN, role: "editor", sequence: 0, isMore: false, ...more });

/** A page: its checks, the clock, what was sent and what was heard. */
function page({ since = 0 } = {}) {
  let now = 0;
  const timers = [];
  const asked = [];
  const taken = [];
  const sessions = [];
  const statuses = [];
  let noAnswers = 0;
  let answers = 0;
  let onAsk = () => {};
  let onTake = () => true;
  const checks = createNewsChecks({
    accountId: OWN,
    since,
    ask(number, signal, onReply) {
      const one = { at: now, since: number, signal, onReply };
      one.reply = new Promise((resolve, reject) => { one.resolve = resolve; one.reject = reject; });
      asked.push(one);
      onAsk(one);
      return one.reply;
    },
    take: (outcome) => { taken.push(outcome); return onTake(outcome); },
    readSession(outcome) {
      let done;
      const read = new Promise((resolve) => { done = resolve; });
      sessions.push({ outcome, done });
      return read;
    },
    onStatus: (status) => statuses.push(status),
    onNoAnswer: () => { noAnswers += 1; },
    onAnswer: () => { answers += 1; },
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
  const answer = async (outcome = news()) => { asked.at(-1).resolve(outcome); await flush(); };
  return {
    checks, asked, taken, sessions, statuses, advance, answer,
    watch: (run) => { onAsk = run; },
    takes: (run) => { onTake = run; },
    noAnswers: () => noAnswers,
    answers: () => answers,
    status: () => statuses.at(-1) ?? { isGone: false, cannotLoad: null },
    silence: async (next) => { checks.silence({ hidden: false, barred: false, ...next }); await flush(); },
    back: async (how) => { checks.back(how); await flush(); },
    now: () => now,
  };
}
async function started(options) {
  const p = page(options);
  p.checks.start();
  return p;
}
/** A page whose first check is out. */
async function asking(options) {
  const p = await started(options);
  await p.advance(3000);
  assert.equal(p.asked.length, 1);
  return p;
}

test("the last part of news says when its check was sent, also with nothing in it; a part with more to come does not (E04-REQ-38)", async () => {
  const p = await asking();
  await p.answer(news({ sequence: 4, isMore: true }));
  assert.equal("askedAt" in p.taken.at(-1), false);
  await p.advance(7000);
  await p.answer(news({ sequence: 4 }));
  // The next part was asked for as the first was taken, at 3000, however late it was answered.
  assert.equal(p.taken.at(-1).askedAt, 3000);
});

describe("when a check is sent (E04-REQ-01, 02, 03)", () => {
  test("three checks in 9 seconds, 3 seconds after each answer; one more at once for shown, focus and network together; none beside one that is out", async () => {
    const p = await started();
    for (let n = 0; n < 3; n += 1) {
      await p.advance(2999);
      assert.equal(p.asked.length, n);
      await p.advance(1);
      assert.equal(p.asked.length, n + 1);
      await p.answer();
    }
    await p.back(); await p.back(); await p.back();
    assert.equal(p.asked.length, 4);
    await p.back(); await p.back(); await p.back();
    assert.equal(p.asked.length, 4);
    await p.answer();
    assert.equal(p.asked.length, 4, "answered: the next waits its turn");
    await p.advance(3000);
    assert.equal(p.asked.length, 5);
  });

  test("one asked for while a check is out is made at once when that one gets no answer", async () => {
    const p = await asking();
    await p.back();
    await p.answer({ kind: "noAnswer" });
    assert.equal(p.asked.length, 2);
  });

  test("a check is sent after the number that the last answer reached, and the next part at once", async () => {
    const p = await asking({ since: 4 });
    assert.equal(p.asked[0].since, 4);
    await p.answer(news({ sequence: 104, isMore: true }));
    assert.equal(p.asked.length, 2);
    assert.equal(p.asked[1].since, 104);
    await p.answer(news({ sequence: 110 }));
    assert.equal(p.asked.length, 2);
    await p.advance(3000);
    assert.equal(p.asked[2].since, 110);
    assert.equal(p.taken.length, 2);
  });

  test("a part that reaches no further is not asked for again at once", async () => {
    const p = await asking({ since: 4 });
    await p.answer(news({ sequence: 4, isMore: true }));
    assert.equal(p.asked.length, 1);
  });
});

// The parts of a long answer (version 6 story 2.27; E27-REQ-17, 18): each cell of the second table at the head of the module.
describe("the parts of a long answer", () => {
  const part = (operations, sequence, more = {}) => news({ operations, sequence, isMore: true, ...more });
  const last = (operations, sequence, more = {}) => news({ operations, sequence, ...more });
  /** What `take` heard: the operations, or null where it was given none, and the role. */
  const heard = (p) => p.taken.map(({ operations, role }) => [operations ?? null, role]);

  test("each part with more brings the role alone and the next is asked for at once from its number; the last brings all of them in order, once, and they are dropped", async () => {
    const p = await asking({ since: 1 });
    await p.answer(part(["a"], 2));
    await p.answer(part([], 3, { role: "viewer" }));
    await p.answer(last(["b"], 4));
    assert.deepEqual(heard(p), [[null, "editor"], [null, "viewer"], [["a", "b"], "editor"]]);
    assert.deepEqual(p.asked.map(({ since }) => since), [1, 2, 3]);
    assert.equal("askedAt" in p.taken.at(-1), true);
    await p.advance(3000);
    await p.answer(last(["c"], 5));
    assert.deepEqual(p.taken.at(-1).operations, ["c"]);
  });

  for (const [name, between] of [
    ["no answer", async (p) => { await p.answer({ kind: "noAnswer" }); await p.advance(2000); }],
    ["an answer the page cannot use", async (p) => { await p.answer({ kind: "unusable" }); await p.advance(2000); }],
    ["hidden and shown", async (p) => { await p.silence({ hidden: true }); await p.silence({}); }],
    ["covered and back", async (p) => { await p.silence({ barred: true }); await p.silence({}); }],
    ["a role heard elsewhere", async (p) => { p.checks.again(); await p.advance(0); }],
    ["the project is gone for a while", async (p) => { await p.answer({ kind: "notFound" }); await p.advance(30_000); }],
    ["the session ends and is back", async (p) => { await p.answer({ kind: "signedOut" }); p.sessions[0].done(); await p.advance(3000); }],
  ]) {
    test(`${name} between two parts: the parts are kept, and the rest is asked from the number reached`, async () => {
      const p = await asking({ since: 1 });
      await p.answer(part(["a"], 2));
      await between(p);
      assert.equal(p.asked.at(-1).since, 2);
      await p.answer(last(["b"], 3));
      assert.deepEqual(p.taken.at(-1).operations, ["a", "b"]);
    });
  }

  test("left between two parts: nothing is taken in, then or later", async () => {
    const p = await asking();
    await p.answer(part(["a"], 2));
    p.checks.stop();
    await p.answer(last(["b"], 3));
    await p.advance(60_000);
    assert.deepEqual(heard(p), [[null, "editor"]]);
  });

  for (const [name, fails] of [["answers false", () => false], ["throws", () => { throw new Error("cannot be taken"); }]]) {
    test(`taking in ${name} once: the number stays at the part before, and all of them are taken in with the next good answer`, async () => {
      const p = await asking({ since: 1 });
      await p.answer(part(["a"], 2));
      p.takes(fails);
      await p.answer(last(["b"], 3));
      p.takes(() => true);
      await p.advance(3000);
      assert.equal(p.asked.at(-1).since, 2);
      await p.answer(last(["b", "c"], 4));
      assert.deepEqual(p.taken.at(-1).operations, ["a", "b", "c"]);
    });
  }
});

describe("silent: hidden, or barred (E04-REQ-05)", () => {
  for (const [name, silent] of [["hidden", { hidden: true }], ["under a dialog, covered or signing out", { barred: true }]]) {
    test(`${name}: no check for a minute, whatever is heard; one at once when over`, async () => {
      const p = await started();
      await p.silence(silent);
      await p.back();
      await p.advance(60_000);
      assert.equal(p.asked.length, 0);
      await p.silence({});
      assert.equal(p.asked.length, 1);
    });
  }

  test("hidden with one out: its answer is taken, and no next one is made", async () => {
    const p = await asking();
    await p.silence({ hidden: true });
    await p.answer(news({ role: "viewer", sequence: 1 }));
    assert.equal(p.taken.length, 1);
    await p.advance(60_000);
    assert.equal(p.asked.length, 1);
    await p.silence({});
    assert.equal(p.asked[1].since, 1);
  });

  test("hidden and shown again while one is out: no second one; it goes on", async () => {
    const p = await asking();
    await p.silence({ hidden: true });
    await p.silence({});
    await p.back();
    assert.equal(p.asked.length, 1);
    await p.answer(news({ sequence: 2 }));
    assert.equal(p.taken.length, 1);
    await p.advance(3000);
    assert.equal(p.asked.length, 2);
  });

  for (const hidden of [false, true]) {
    test(`barred while one is out${hidden ? " that was out while hidden" : ""}: nothing is taken of its answer, also once the bar is over, and one is made anew`, async () => {
      const p = await asking({ since: 3 });
      if (hidden) await p.silence({ hidden: true });
      await p.silence({ hidden, barred: true });
      assert.equal(p.asked[0].signal.aborted, true);
      await p.silence({});
      assert.equal(p.asked.length, 2, "one at once");
      p.asked[0].resolve(news({ sequence: 9, role: "viewer" }));
      await p.advance(0);
      assert.equal(p.taken.length, 0, "a late answer, from before the sign-in");
      assert.equal(p.asked[1].since, 3);
      assert.equal(p.asked.length, 2);
    });
  }

  test("a late \"session ended\" from before a sign-in in place reads nothing", async () => {
    const p = await asking();
    await p.silence({ barred: true });
    await p.silence({});
    p.asked[0].resolve({ kind: "signedOut" });
    await p.advance(0);
    assert.equal(p.sessions.length, 0);
  });

  test("left with one out: nothing happens, then or later", async () => {
    const p = await asking();
    p.checks.stop();
    assert.equal(p.asked[0].signal.aborted, true);
    await p.answer(news({ sequence: 1 }));
    await p.back();
    await p.silence({});
    await p.advance(60_000);
    assert.equal(p.asked.length, 1);
    assert.equal(p.taken.length, 0);
    assert.equal(p.checks.isUnanswered(), false);
  });
});

describe("what an answer counts for", () => {
  test("no answer: again after 2, 5, 15 and then every 30 seconds, or at once when back, with the waits begun again (E04-REQ-12)", async () => {
    const p = await asking();
    for (const wait of [2000, 5000, 15000, 30000, 30000]) {
      await p.answer({ kind: "noAnswer" });
      assert.equal(p.checks.isUnanswered(), true);
      const before = p.asked.length;
      await p.advance(wait - 1);
      assert.equal(p.asked.length, before, `not before ${wait}`);
      await p.advance(1);
      assert.equal(p.asked.length, before + 1, `after ${wait}`);
    }
    assert.equal(p.noAnswers(), 5);
    await p.answer({ kind: "noAnswer" });
    await p.back();
    assert.equal(p.asked.length, 7);
    await p.answer({ kind: "noAnswer" });
    await p.advance(2000);
    assert.equal(p.asked.length, 8);
    await p.answer();
    assert.equal(p.checks.isUnanswered(), false);
  });

  test("a check never answered counts as none after 10 seconds, is abandoned, and the next is made; its late answer is nothing", async () => {
    const p = await asking({ since: 2 });
    await p.advance(9999);
    assert.equal(p.noAnswers(), 0);
    await p.advance(1);
    assert.equal(p.noAnswers(), 1);
    assert.equal(p.asked[0].signal.aborted, true);
    await p.advance(2000);
    assert.equal(p.asked.length, 2);
    p.asked[0].resolve(news({ sequence: 9 }));
    await p.advance(0);
    assert.equal(p.taken.length, 0);
    assert.equal(p.asked[1].since, 2);
    await p.answer(news({ sequence: 3 }));
    assert.equal(p.taken.length, 1);
  });

  test("the number moves only once the answer is taken in: not taken, or a throw, has the same number asked from again, and the next part is asked for after the part before", async () => {
    const p = await asking({ since: 2 });
    p.takes(() => false);
    await p.answer(news({ sequence: 9, isMore: true }));
    assert.equal(p.asked.length, 1, "not at once");
    await p.advance(3000);
    assert.equal(p.asked[1].since, 2);
    p.takes(() => { throw new Error("cannot be taken"); });
    await p.answer(news({ sequence: 9 }));
    await p.advance(2000);
    assert.equal(p.asked[2].since, 2);
    p.takes(() => assert.equal(p.asked.length, 3, "the next part is not out yet"));
    await p.answer(news({ sequence: 9, isMore: true }));
    assert.equal(p.asked[3].since, 9);
  });

  test("four answers that cannot be taken in are four that the page cannot use", async () => {
    const p = await asking();
    p.takes(() => { throw new Error("cannot be taken"); });
    for (const wait of [2000, 5000, 15000, 30000]) {
      await p.answer(news({ sequence: 9 }));
      await p.advance(wait);
    }
    assert.equal(p.status().cannotLoad, "reload");
    assert.equal(p.asked.at(-1).since, 0);
  });

  test("a reply that has begun is a connection, and its body has 60 seconds; a part that takes longer than 10 to arrive is taken, not asked for again", async () => {
    const p = await asking({ since: 2 });
    await p.answer({ kind: "noAnswer" });
    await p.advance(2000);
    assert.equal(p.checks.isUnanswered(), true);
    await p.advance(9999);
    p.asked[1].onReply();
    assert.equal(p.answers(), 1, "connected while the body arrives");
    assert.equal(p.checks.isUnanswered(), false);
    await p.advance(59_999);
    assert.equal(p.asked.length, 2);
    assert.equal(p.noAnswers(), 1);
    await p.answer(news({ sequence: 9 }));
    assert.equal(p.taken.length, 1);
    assert.equal(p.answers(), 1, "heard once");
    await p.advance(3000);
    assert.equal(p.asked[2].since, 9);
  });

  test("a body that is not all there 60 seconds after the reply began is no answer", async () => {
    const p = await asking();
    await p.advance(5000);
    p.asked[0].onReply();
    await p.advance(59_999);
    assert.equal(p.noAnswers(), 0);
    await p.advance(1);
    assert.equal(p.noAnswers(), 1);
    assert.equal(p.asked[0].signal.aborted, true);
    assert.equal(p.checks.isUnanswered(), true);
    await p.advance(2000);
    assert.equal(p.asked.length, 2);
  });

  test("the network back drops a check whose reply has begun and asks anew; a focus, and the network back before the reply, leave it", async () => {
    const p = await asking();
    await p.back({ isOnline: true });
    assert.equal(p.asked.length, 1, "nothing has begun");
    p.asked[0].onReply();
    await p.back();
    assert.equal(p.asked.length, 1, "a slow body is not started over at a focus");
    await p.back({ isOnline: true });
    assert.equal(p.asked.length, 2);
    assert.equal(p.asked[0].signal.aborted, true);
  });

  test("a reply that begins for an abandoned check is nothing", async () => {
    const p = await asking();
    p.checks.again();
    p.asked[0].onReply();
    assert.equal(p.answers(), 0);
    await p.advance(10_000);
    assert.equal(p.noAnswers(), 1, "the new one has its own 10 seconds");
  });

  test("a check that ends with its request still out abandons it, so that none is left without a time limit", async () => {
    for (const outcome of [{ kind: "noAnswer" }, { kind: "unusable" }]) {
      const p = await asking();
      // As `readNews` does when the rules cannot be loaded: it answers while the request is still pending.
      await p.answer(outcome);
      assert.equal(p.asked[0].signal.aborted, true, outcome.kind);
    }
    const p = await asking();
    p.asked[0].onReply();
    p.asked[0].reject(new Error("chunk"));
    await p.advance(0);
    assert.equal(p.asked[0].signal.aborted, true, "after the reply began");
  });

  test("a sending that throws is no answer", async () => {
    const p = await asking();
    p.asked[0].reject(new Error("offline"));
    await p.advance(2000);
    assert.equal(p.noAnswers(), 1);
    assert.equal(p.asked.length, 2);
  });

  test("four answers in a row that the page cannot use: a line, gone with the good one; three and a good one: none (E04-REQ-14)", async () => {
    const p = await asking();
    const next = async (outcome) => { await p.answer(outcome); await p.advance(30_000); };
    for (let n = 0; n < 3; n += 1) await next({ kind: "unusable" });
    assert.equal(p.status().cannotLoad, null);
    await next(news());
    assert.equal(p.statuses.length, 0);
    for (let n = 0; n < 3; n += 1) await next({ kind: "unusable" });
    await next({ kind: "noAnswer" });
    await next({ kind: "unusable" });
    assert.equal(p.status().cannotLoad, null, "no answer ends the row");
    for (let n = 0; n < 3; n += 1) await next({ kind: "unusable" });
    assert.equal(p.status().cannotLoad, "reload");
    await next({ kind: "unusable", isBriefly: true });
    assert.equal(p.status().cannotLoad, "briefly");
    await next({ kind: "noAnswer" });
    assert.equal(p.status().cannotLoad, "briefly", "until one succeeds");
    await next(news());
    assert.equal(p.status().cannotLoad, null);
  });

  test("an answer that cannot be used has the same waits as none, and is no lost connection", async () => {
    const p = await asking();
    await p.answer({ kind: "unusable" });
    await p.advance(1999);
    assert.equal(p.asked.length, 1);
    await p.advance(1);
    assert.equal(p.asked.length, 2);
    await p.answer({ kind: "unusable" });
    await p.advance(4999);
    assert.equal(p.asked.length, 2);
    assert.equal(p.noAnswers(), 0);
  });

  test("no such project: taken, a line, and a check every 30 seconds until one is answered (E04-REQ-10)", async () => {
    const p = await asking();
    await p.answer({ kind: "notFound" });
    assert.equal(p.status().isGone, true);
    assert.deepEqual(p.taken, [{ kind: "notFound" }]);
    await p.advance(29_999);
    assert.equal(p.asked.length, 1);
    await p.advance(1);
    await p.answer({ kind: "notFound" });
    await p.advance(30_000);
    await p.answer();
    assert.equal(p.status().isGone, false);
    await p.advance(3000);
    assert.equal(p.asked.length, 4);
  });

  for (const [name, outcome, takes] of [
    ["the session ended", { kind: "signedOut" }, 1],
    ["the own account was deactivated", { kind: "deactivated", accountId: OWN }, 1],
    ["news of another account", news({ accountId: "account-other", sequence: 7 }), 0],
    ["news that names nobody", { kind: "news", sequence: 7, isMore: false }, 0],
    ["another account was deactivated", { kind: "deactivated", accountId: "account-other" }, 0],
    ["no such project, for another account", { kind: "notFound", accountId: "account-other" }, 0],
  ]) {
    test(`${name}: the session is read, and no check is made until it has been (E04-REQ-08, 11)`, async () => {
      const p = await asking({ since: 1 });
      await p.answer(outcome);
      assert.equal(p.sessions.length, 1);
      assert.equal(p.taken.length, takes);
      await p.back();
      await p.advance(60_000);
      assert.equal(p.asked.length, 1);
      p.sessions[0].done();
      await p.advance(0);
      assert.equal(p.asked.length, 2, "one was asked for meanwhile");
      assert.equal(p.asked[1].since, 1, "another's number is not taken");
    });
  }

  test("the session read and nothing asked for meanwhile: the next check after the usual wait", async () => {
    const p = await asking();
    await p.answer({ kind: "signedOut" });
    p.sessions[0].done();
    await p.advance(2999);
    assert.equal(p.asked.length, 1);
    await p.advance(1);
    assert.equal(p.asked.length, 2);
  });

  test("set-up owed: nothing taken, asked again after the usual wait", async () => {
    const p = await asking();
    await p.answer({ kind: "setupOwed" });
    assert.equal(p.taken.length + p.sessions.length, 0);
    await p.advance(3000);
    assert.equal(p.asked.length, 2);
  });

  test("heard elsewhere that the role went: the one out is abandoned and asked anew", async () => {
    const p = await asking();
    p.checks.again();
    await p.advance(0);
    assert.equal(p.asked[0].signal.aborted, true);
    assert.equal(p.asked.length, 2);
  });
});

test("random runs: never two checks at once, never one while silent, one again within 30 seconds, nothing taken of another account or of an abandoned one", async () => {
  const counts = {};
  const count = (name) => { counts[name] = (counts[name] ?? 0) + 1; };
  for (let seed = 1; seed <= 2000; seed += 1) {
    let state = seed;
    const random = (n) => { state = (state * 48271) % 2147483647; return Math.floor((state / 2147483647) * n); };
    const p = await started();
    let [hidden, barred, left, number] = [false, false, false, 0];
    /** The operations of the parts read and not taken in, each by the step that answered it. */
    let kept = [];
    const wrong = [];
    const open = (one) => !one.signal.aborted && !one.isAnswered;
    p.watch((one) => {
      if (hidden || barred) wrong.push("sent while silent");
      if (left) wrong.push("sent after it was left");
      if (p.asked.slice(0, -1).some(open)) wrong.push("a second while one is out");
      if (p.sessions.some((read) => !read.isDone)) wrong.push("sent while the session is read");
      if (one.since !== number) wrong.push("sent after a number that was not taken");
    });
    const give = async (one, outcome) => {
      const isWanted = open(one) && !barred && !left;
      one.isAnswered = true;
      const before = p.taken.length;
      one.outcome = outcome;
      const isOwnNews = isWanted && outcome.kind === "news" && outcome.accountId === OWN;
      const isPart = isOwnNews && outcome.isMore && outcome.sequence > number;
      if (isOwnNews) { number = outcome.sequence; kept.push(...outcome.operations); }
      one.resolve(outcome);
      await flush();
      const took = p.taken.slice(before);
      if (isOwnNews && isPart && took[0]?.operations !== undefined) wrong.push("operations of a part that more follow");
      if (isOwnNews && !isPart) {
        if (JSON.stringify(took[0]?.operations) !== JSON.stringify(kept)) wrong.push("not all the parts, once");
        if (kept.length > 1) count("parts together");
        kept = [];
      }
      if (took.length && !isWanted) wrong.push("taken of an abandoned one");
      if (took.some((each) => each.accountId === "account-other")) wrong.push("taken of another account");
      if (isWanted && outcome.accountId === OWN && !took.length) wrong.push("own news not taken");
      count(isWanted ? `${outcome.kind}${outcome.accountId === "account-other" ? " of another" : ""}` : "late");
    };
    for (let step = 0; step < 80; step += 1) {
      const out = p.asked.filter((one) => !one.isAnswered);
      switch (random(11)) {
        case 0: hidden = !hidden; await p.silence({ hidden, barred }); count("shown or hidden"); break;
        case 1: barred = !barred; await p.silence({ hidden, barred }); count(barred ? "barred" : "unbarred"); break;
        case 2: await p.back(); count("back"); break;
        case 3: await p.advance(random(seed % 5 ? 12_000 : 3000)); break;
        case 4: await p.advance(seed % 5 ? 30_000 : 3000); break;
        case 5: case 6: case 7: {
          if (!out.length) { await p.advance(3000); break; }
          const one = out[random(2) ? out.length - 1 : random(out.length)];
          const whose = random(8) === 0 ? "account-other" : OWN;
          const next = number + random(3);
          const outcome = [
            news({ accountId: whose, sequence: next, isMore: random(2) === 0, operations: [step] }), news({ accountId: whose, sequence: next, operations: [step] }),
            { kind: "noAnswer" }, { kind: "unusable" }, { kind: "unusable" }, { kind: "notFound" }, { kind: "signedOut" }, { kind: "deactivated", accountId: whose },
          ][seed % 5 === 0 && random(8) ? 3 : random(8)];
          await give(one, outcome);
          break;
        }
        case 10: {
          const one = out.at(-1);
          if (one && open(one) && !one.hasReplied) { one.hasReplied = true; one.onReply(); await flush(); count("reply begun"); }
          break;
        }
        case 8: {
          const read = p.sessions.find((each) => !each.isDone);
          if (read) { read.isDone = true; read.done(); await flush(); count("session read"); }
          break;
        }
        default:
          if (random(20) === 0) { p.checks.stop(); left = true; count("left"); }
          else { p.checks.again(); await flush(); }
      }
      assert.deepEqual(wrong, [], `seed ${seed}, step ${step}`);
      assert.ok(p.asked.filter(open).length <= 1, `seed ${seed}, step ${step}: two checks open`);
    }
    for (const read of p.sessions) if (!read.isDone) { read.isDone = true; read.done(); }
    await flush();
    if (!left) {
      if (hidden || barred) { [hidden, barred] = [false, false]; await p.silence({}); }
      const before = p.asked.length;
      const openOne = p.asked.find(open);
      // Nothing is answered from here: the one out runs out, and another follows.
      await p.advance(openOne ? (openOne.hasReplied ? 90_000 : 40_000) : 30_000);
      assert.deepEqual(wrong, [], `seed ${seed}, at the end`);
      assert.ok(p.asked.length > before, `seed ${seed}: no check within 30 seconds of being shown`);
      count("goes on");
    }
    if (p.statuses.some((status) => status.cannotLoad)) count("line of four");
    if (p.statuses.some((status) => status.isGone)) count("gone");
  }
  const least = {
    "shown or hidden": 2000, barred: 1000, unbarred: 1000, back: 2000, news: 800, "news of another": 100, noAnswer: 300, unusable: 600,
    "reply begun": 500, notFound: 300, signedOut: 300, deactivated: 200, "deactivated of another": 20, late: 500, "session read": 500, left: 100, "goes on": 200, "line of four": 20, gone: 200, "parts together": 30,
  };
  for (const [name, at] of Object.entries(least)) assert.ok((counts[name] ?? 0) >= at, `${name}: ${counts[name] ?? 0}, at least ${at}`);
  console.log(JSON.stringify(counts));
});
