import assert from "node:assert/strict";
import { test } from "node:test";
import { createPageAccount } from "../src/account/pageAccount.js";
import { createSessionFor } from "../src/account/sessionFor.js";

// "Read the session for this account, then do this" (version 6 story 2.3, story 6; INV-1, INV-2): every answer, every late
// press and event, without a page. The page's use of it is tested in browser-tests/kept-offer.spec.mjs.

const signedIn = (accountId, more = {}) => ({ kind: "signedIn", accountId, ...more });
const OUT = { kind: "signedOut" };
const SILENT = { kind: "unknown", noAnswer: true };
const UNSAID = { kind: "unknown" };

/** A page signed in as `a`, whose readings are answered by hand: `sent` for a reading, `again` for the page's own. */
function page() {
  /** `latest` is what the reading sent last of those that said who is signed in said, by the order of sending. */
  const state = { shown: "a", underWay: null, marks: 0, orders: 0, latest: null };
  const hear = (order, next) => {
    if ((next.kind === "signedIn" || next.kind === "signedOut") && order > (state.latest?.order ?? 0)) state.latest = { order, next };
  };
  const sent = [];
  const again = [];
  const found = [];
  const later = (list) => new Promise((resolve) => list.push(resolve));
  const session = createSessionFor({
    send: () => {
      const order = (state.orders += 1);
      let resolve;
      const read = new Promise((done) => { resolve = done; });
      sent.push((next) => { hear(order, next); resolve(next); });
      state.underWay = read;
      return read;
    },
    underWay: () => state.underWay,
    // The page's own reading is one of the module's, sent now, as it is on the page. Null where the page retired it.
    reread: () => {
      const order = (state.orders += 1);
      let reply;
      const read = session.read(() => new Promise((resolve) => { reply = resolve; }));
      return later(again).then(async (next) => {
        if (next) { hear(order, next); reply(next); await read; }
        return next;
      });
    },
    shows: (accountId) => state.shown === accountId,
    take: () => ({ number: (state.marks += 1) }),
    takeAtJoin: () => ({ joinedAt: (state.marks += 1) }),
    found: (next, marks) => found.push([next.kind, marks.number ?? `joined ${marks.joinedAt}`]),
  });
  return { session, state, sent, again, found };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** One press: `act` counted, and the answer once it has come. */
function press(made, more = {}) {
  const run = { acted: 0, answer: null, wanted: true };
  made.session.run("a", { isWanted: () => run.wanted, act: () => { run.acted += 1; }, ...more }).then((answer) => { run.answer = answer; });
  return run;
}

/** `first` is the reading's answer and `second` the page's own, where one is made. */
async function answered(first, second, more) {
  const made = page();
  const run = press(made, more);
  made.sent[0](first);
  await settle();
  assert.equal(made.again.length, second === undefined ? 0 : 1, "whether the page reads for itself");
  made.again[0]?.(second);
  await settle();
  return [run.answer, run.acted];
}

test("Each answer of the reading, and of the page's own where the first says otherwise", async () => {
  assert.deepEqual(await answered(signedIn("a")), ["own", 1]);
  for (const first of [signedIn("b"), OUT, signedIn("a", { twoStepSetupRequired: true })]) {
    assert.deepEqual(await answered(first, signedIn("a")), ["own", 1], "this tab's own new cookie");
    assert.deepEqual(await answered(first, signedIn("b")), ["other", 0]);
    assert.deepEqual(await answered(first, OUT), ["other", 0]);
    assert.deepEqual(await answered(first, signedIn("a", { twoStepSetupRequired: true })), ["other", 0]);
    for (const failed of [SILENT, UNSAID, null]) assert.deepEqual(await answered(first, failed, { orSilent: true }), ["unknown", 0]);
  }
  assert.deepEqual(await answered(UNSAID, undefined, { orSilent: true }), ["unknown", 0]);
  assert.deepEqual(await answered(SILENT), ["unknown", 0], "no answer at all does nothing, unless asked to");
  assert.deepEqual(await answered(SILENT, undefined, { orSilent: true }), ["unknown", 1], "and may show");
});

test("A press that is no longer wanted does nothing, whenever it stops being wanted", async () => {
  for (const [first, second, at] of [[signedIn("a"), undefined, 0], [SILENT, undefined, 0], [OUT, signedIn("a"), 0], [OUT, signedIn("a"), 1]]) {
    const made = page();
    const run = press(made, { orSilent: true });
    if (at === 0) run.wanted = false;
    made.sent[0](first);
    await settle();
    if (at === 1) run.wanted = false;
    made.again[0]?.(second);
    await settle();
    assert.deepEqual([run.answer, run.acted], ["unwanted", 0]);
    if (at === 0) assert.equal(made.again.length, 0, "and the page reads nothing more for it");
  }
});

test("A page that does not show the account signed in reads nothing for it, and one that stops showing it does nothing", async () => {
  const made = page();
  made.state.shown = null;
  const run = press(made);
  await settle();
  assert.deepEqual([run.answer, run.acted, made.sent.length], ["unwanted", 0, 0]);
  for (const first of [signedIn("a"), SILENT]) {
    const late = page();
    const pressed = press(late, { orSilent: true });
    late.state.shown = null;
    late.sent[0](first);
    await settle();
    assert.deepEqual([pressed.answer, pressed.acted], ["unwanted", 0]);
  }
});

test("A change that another tab told of is not known until a reading sent after it says who is signed in", async () => {
  const made = page();
  made.session.changeSaid();
  const tryOne = async (answer) => {
    const run = press(made, { orSilent: true });
    made.sent.at(-1)(answer);
    await settle();
    return [run.answer, run.acted];
  };
  assert.deepEqual(await tryOne(SILENT), ["unknown", 0], "not offline");
  assert.deepEqual(await tryOne(UNSAID), ["unknown", 0]);
  assert.deepEqual(await tryOne(signedIn("a")), ["own", 1]);
  assert.deepEqual(await tryOne(SILENT), ["unknown", 1], "answered since, so without an answer is without a connection");

  // Told of while the reading is out: it says nothing of after.
  const crossed = press(made, { orSilent: true });
  made.session.changeSaid();
  made.sent.at(-1)(signedIn("a"));
  await settle();
  assert.deepEqual([crossed.answer, crossed.acted], ["unknown", 0]);
  assert.deepEqual(await tryOne(SILENT), ["unknown", 0]);
  // Any reading of the page's settles it, a signed-out one too.
  made.session.read();
  made.state.underWay = null;
  made.sent.at(-1)(OUT);
  await settle();
  assert.deepEqual(await tryOne(SILENT), ["unknown", 0], "what was said last is that nobody is signed in");
  made.session.read();
  made.state.underWay = null;
  made.sent.at(-1)(signedIn("a"));
  await settle();
  assert.deepEqual(await tryOne(SILENT), ["unknown", 1]);
});

test("A joined reading has the marks of when it was sent; one that another part of the page sent has none", async () => {
  const made = page();
  const join = () => made.state.underWay;
  const first = made.session.read();
  const joined = made.session.read(join);
  made.sent[0](signedIn("a"));
  await Promise.all([first, joined]);
  assert.deepEqual(made.found, [["signedIn", 1], ["signedIn", 1]], "not marked again as it was joined");
  assert.equal(made.state.marks, 1);

  // Sent past this module: when, is not known.
  made.session.changeSaid();
  let reply;
  made.state.underWay = new Promise((resolve) => { reply = resolve; });
  const unknown = made.session.read(join);
  reply(signedIn("a"));
  await unknown;
  assert.deepEqual(made.found.at(-1), ["signedIn", "joined 2"], "marked as it was joined, which is not as a reading that was sent");
  const run = press(made, { orSilent: true });
  made.sent.at(-1)(SILENT);
  await settle();
  assert.equal(run.acted, 0, "it settles nothing that was told of");
});

test("Any order of presses, events and answers: something is done only on an answer that the account is its own, or on none at all with nothing told since, while still wanted and shown", async () => {
  let seed = 7;
  const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const answers = [signedIn("a"), signedIn("b"), signedIn("a", { twoStepSetupRequired: true }), OUT, SILENT, UNSAID];
  const own = (next) => next?.kind === "signedIn" && next.accountId === "a" && !next.twoStepSetupRequired;
  for (let run = 0; run < 2000; run += 1) {
    const made = page();
    let said = 0;
    let settled = 0;
    const presses = [];
    /** What each reading waiting was told of when it was sent. */
    const at = [];
    const reply = (list, place) => {
      const [resolve] = list.splice(place, 1);
      const next = answers[random(answers.length)];
      return [resolve, next];
    };
    for (let step = 0; step < 20; step += 1) {
      const what = random(6);
      if (what === 0) {
        const one = { wanted: true, orSilent: random(2) === 0, seen: [], acted: 0, answer: null };
        presses.push(one);
        const before = made.sent.length;
        made.session.run("a", {
          isWanted: () => one.wanted, orSilent: one.orSilent,
          act: () => {
            one.acted += 1;
            assert.ok(one.wanted, "done for a press that was taken back");
            assert.equal(made.state.shown, "a", "done on a page that no longer shows the account");
            assert.ok(!made.state.latest || own(made.state.latest.next), "done against what a reading sent later said");
          },
        }).then((answer) => { one.answer = answer; });
        if (made.sent.length > before) {
          const resolve = made.sent[before];
          const sentAt = said;
          at.push(sentAt);
          made.sent[before] = (next) => {
            if (next.kind === "signedIn" || next.kind === "signedOut") settled = Math.max(settled, sentAt);
            one.seen.push(next);
            resolve(next);
          };
        }
      } else if (what === 1) { made.session.changeSaid(); said += 1; }
      else if (what === 2) made.state.shown = ["a", "a", "b", null][random(4)];
      else if (what === 3 && presses.length) presses[random(presses.length)].wanted = false;
      else if (what === 4 && made.sent.length) {
        const [resolve, next] = reply(made.sent, random(made.sent.length));
        resolve(next);
      } else if (what === 5 && made.again.length) {
        const [resolve, next] = reply(made.again, random(made.again.length));
        // The page's own reading is one like any other to who is signed in.
        resolve(random(5) === 0 ? null : next);
      }
      const counts = presses.map((one) => one.acted);
      await settle();
      presses.forEach((one, place) => {
        if (one.acted === counts[place]) return;
        assert.equal(one.acted, 1, "done twice");
        const first = one.seen[0];
        assert.ok(own(first) || first.kind === "signedIn" || first.kind === "signedOut" || (first.noAnswer && one.orSilent), "done on an answer that says nothing");
        if (first.noAnswer) assert.equal(settled, said, "done with no answer while a change was told of");
      });
    }
  }
});

test("A joined reading that another part of the page sent undoes no sign-out made while it was out", async () => {
  const kept = [];
  const account = createPageAccount({ gather: () => ({ projectId: "p", edits: [1] }), keep: (id) => (kept.push(id), true), cover() {}, uncover() {}, leave() {} });
  account.shows("a");
  let reply;
  const underWay = new Promise((resolve) => { reply = resolve; });
  const session = createSessionFor({
    send: () => underWay, underWay: () => underWay, reread: async () => null, shows: () => true,
    take: () => ({ account: account.mark() }), takeAtJoin: () => ({ account: account.mark() }),
    found: (next, marks) => { if (next.kind === "signedIn") account.saw(next.accountId, marks.account); },
  });
  const joined = session.read(() => underWay);
  // Another tab signs out while it is out.
  account.signedOut();
  reply(signedIn("a"));
  await joined;
  account.another("b");
  assert.deepEqual([kept, account.state()], [[], "covered"]);
});

test("An own that is older than what a reading sent later said is not acted on", async () => {
  for (const later of [signedIn("b"), OUT, signedIn("a", { twoStepSetupRequired: true })]) {
    const made = page();
    const run = press(made, { orSilent: true });
    made.state.underWay = null;
    made.session.read();
    made.sent[1](later);
    await settle();
    made.sent[0](signedIn("a"));
    await settle();
    assert.deepEqual([run.answer, run.acted], ["unknown", 0]);
    // And with no answer at all after that, it is not the page without a connection.
    const silent = press(made, { orSilent: true });
    made.sent.at(-1)(SILENT);
    await settle();
    assert.deepEqual([silent.answer, silent.acted], ["unknown", 0]);
    // A reading sent after it that finds the account again is believed.
    const again = press(made);
    made.sent.at(-1)(signedIn("a"));
    await settle();
    assert.deepEqual([again.answer, again.acted], ["own", 1]);
  }
  // One sent earlier that answers later does not undo it.
  const made = page();
  made.session.read();
  made.state.underWay = null;
  const run = press(made);
  made.sent[1](signedIn("a"));
  made.sent[0](signedIn("b"));
  await settle();
  assert.deepEqual([run.answer, run.acted], ["own", 1]);
});

test("What is only shown is in doubt from a change told of until a reading sent since finds the account or nobody", async () => {
  const made = page();
  let told = 0;
  made.session.subscribe(() => { told += 1; });
  assert.equal(made.session.isInDoubt("a"), false);
  // One sent before the message says nothing of after it.
  made.session.read();
  made.session.changeSaid();
  assert.deepEqual([made.session.isInDoubt("a"), told], [true, 1]);
  made.state.underWay = null;
  made.sent[0](OUT);
  await settle();
  assert.equal(made.session.isInDoubt("a"), true);
  for (const [next, isInDoubt] of [[UNSAID, true], [SILENT, true], [signedIn("b"), true], [signedIn("a"), false], [signedIn("b"), true], [OUT, false]]) {
    made.state.underWay = null;
    made.session.read();
    made.sent.at(-1)(next);
    await settle();
    assert.equal(made.session.isInDoubt("a"), isInDoubt, JSON.stringify(next));
  }
  assert.ok(told > 1, "a reading that says tells the listeners");
});
