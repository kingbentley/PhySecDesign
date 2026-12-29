import assert from "node:assert/strict";
import { test } from "node:test";
import { createPageAccount } from "../src/account/pageAccount.js";

// What a page does when its session is another account's (version 6 story 2.3, story 5; src/account/pageAccount.js): its
// states and events, and then the events in random orders.

/** A page of account "a", with what the machine asked of it in `done`. */
function page({ edits = ["edit"], isKeeping = true } = {}) {
  const held = { edits, isKeeping, done: [], written: 0 };
  const machine = createPageAccount({
    gather: () => { held.done.push("gather"); return held.edits && { projectId: "p", edits: held.edits }; },
    keep: (account) => { held.done.push(`keep ${account}`); if (held.isKeeping === "throws") throw new Error("no"); if (held.isKeeping) held.written += 1; return held.isKeeping; },
    cover: () => held.done.push("cover"),
    uncover: () => held.done.push("uncover"),
    forget: () => held.done.push("forget"),
    leave: (other, { isKept }) => held.done.push(`leave ${other}${isKept ? " kept" : ""}`),
  });
  machine.shows("a");
  return { machine, held, asked: () => held.done.splice(0) };
}

test("Another account: with nothing unsaved the page goes, with edits it keeps them first", () => {
  for (const edits of [[], null]) {
    const { machine, asked } = page({ edits });
    machine.another("b");
    assert.deepEqual(asked(), ["gather", "leave b"]);
    assert.equal(machine.state(), "gone");
  }
  const { machine, asked } = page();
  machine.another("b");
  assert.deepEqual(asked(), ["gather", "keep a", "leave b kept"]);
  machine.another("b");
  machine.shows("a");
  machine.discard();
  assert.deepEqual(asked(), [], "gone, nothing more is done");
});

test("Not kept: the page is covered, keeps nothing again, goes on for its account, and goes when discarded", () => {
  for (const isKeeping of [false, "throws"]) {
    const { machine, held, asked } = page({ isKeeping });
    machine.another("b");
    assert.deepEqual(asked(), ["gather", "keep a", "cover"]);
    assert.equal(machine.isCovered(), true);
    held.isKeeping = true;
    machine.another("b");
    machine.another("c");
    assert.deepEqual(asked(), [], "covered, the page is not loaded again and nothing is written");
    machine.shows("b");
    assert.equal(machine.isCovered(), true);
    machine.shows("a");
    assert.deepEqual(asked(), ["uncover"]);
    assert.equal(machine.state(), "open");
    machine.another("b");
    assert.deepEqual(asked(), ["gather", "keep a", "leave b kept"]);
  }
  const { machine, asked } = page({ isKeeping: false });
  machine.another("b");
  asked();
  machine.another("c");
  machine.discard();
  assert.deepEqual(asked(), ["leave c"], "for the account last found, keeping nothing");
});

test("Signed out in another tab: nothing is written, until a reading sent since finds the account signed in", () => {
  const { machine, asked } = page();
  const before = machine.mark();
  machine.signedOut();
  machine.saw("a", before);
  machine.another("b");
  assert.deepEqual(asked(), ["gather", "cover"]);
  machine.saw("b", machine.mark());
  machine.shows("a");
  asked();
  machine.another("b");
  assert.deepEqual(asked(), ["gather", "cover"], "the page shows its account again, which no reading sent since has said");
  machine.saw("a", machine.mark());
  machine.shows("a");
  asked();
  machine.another("b");
  assert.deepEqual(asked(), ["gather", "keep a", "leave b kept"]);
});

test("What the machine calls may tell it of the same account again: once is enough", () => {
  let machine;
  const done = [];
  machine = createPageAccount({
    gather: () => { machine.another("b"); done.push("gather"); return { projectId: "p", edits: [1] }; },
    keep: () => true, cover: () => done.push("cover"), uncover: () => {}, forget: () => {}, leave: () => done.push("leave"),
  });
  machine.shows("a");
  machine.another("b");
  assert.deepEqual(done, ["gather", "leave"]);
});

// A sign-out whose answer comes late (the review of the whole of version 6 story 2.3, F1, F2 and F5).

test("Covered, and the sign-out confirmed late: the page leaves, keeping nothing", () => {
  const { machine, held, asked } = page();
  const token = machine.signOutSent(true);
  machine.another("b");
  assert.deepEqual(asked(), ["gather", "cover"]);
  machine.signOutAnswered(token, true);
  assert.equal(machine.signOutConfirmed(true), "gone");
  assert.deepEqual(asked(), ["leave b"]);
  assert.equal(held.written, 0);
  assert.equal(machine.state(), "gone");
});

test("Signed in again in place before the late answer: with work the session is read, and the edits are kept as any", () => {
  const { machine, asked } = page();
  const token = machine.signOutSent(true);
  machine.signedInAgain();
  machine.signOutAnswered(token, true);
  assert.equal(machine.signOutConfirmed(true), "read");
  assert.equal(machine.signOutConfirmed(false), "apply", "with nothing to lose it is taken as confirmed");
  assert.equal(machine.state(), "open");
  machine.another("b");
  assert.deepEqual(asked(), ["gather", "keep a", "leave b kept"]);
});

test("Signed in again in place, then another tab says signed out: nothing undoes that message", () => {
  const { machine, asked } = page();
  machine.signOutSent(true);
  machine.signedOut();
  machine.signedInAgain();
  machine.another("b");
  assert.deepEqual(asked(), ["gather", "cover"]);
});

test("A reading that finds the account while a confirmed sign-out is on its way clears nothing, nor does it after no confirmation", () => {
  for (const isAnswered of [false, true]) {
    const { machine, asked } = page();
    const token = machine.signOutSent(true);
    const mark = machine.mark();
    machine.saw("a", mark);
    if (isAnswered) machine.signOutAnswered(token, false);
    machine.saw("a", mark);
    machine.another("b");
    assert.deepEqual(asked(), ["gather", "cover"]);
  }
  const { machine, asked } = page();
  machine.signOutAnswered(machine.signOutSent(true), false);
  machine.saw("a", machine.mark());
  machine.another("b");
  assert.deepEqual(asked(), ["gather", "keep a", "leave b kept"], "a reading sent after the answer");
});

test("Left for the sign-in page or a session that cannot be checked: no account, and a covered page is covered no more", () => {
  const { machine, asked } = page({ isKeeping: false });
  machine.signOutSent(true);
  machine.another("b");
  asked();
  machine.left();
  assert.deepEqual(asked(), ["forget"]);
  assert.equal(machine.state(), "open");
  assert.equal(machine.isCovered(), false);
  machine.shows("b");
  machine.another("c");
  assert.deepEqual(asked(), ["gather", "keep b", "cover"], "the next account's edits are its own to keep");
});

test("Signed in on the sign-in page before the late answer: it is not applied to whoever signed in since", () => {
  for (const isChosen of [true, false]) {
    for (const isKeeping of [true, false]) {
      const { machine, held, asked } = page({ isKeeping });
      machine.signOutSent(false);
      const first = machine.signOutSent(isChosen);
      // Another sign-out, answered first, shows the sign-in page, where "b" signs in.
      machine.left();
      machine.shows("b");
      asked();
      if (!isKeeping) machine.another("c");
      machine.signOutAnswered(first, true);
      assert.equal(machine.signOutConfirmed(true), "read");
      assert.equal(machine.state(), isKeeping ? "open" : "covered");
      assert.equal(held.done.includes("leave b"), false);
    }
  }
});

const randomFrom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const SEEDS = Number(process.env.PAGE_ACCOUNT_SEEDS || 3000);

test("Random orders of events: nothing is written after a sign-out that no later reading has answered, the page goes once and only when its edits are kept or given up, and is no account's once left", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const random = randomFrom(seed);
    const pick = (of) => of[Math.floor(random() * of.length)];
    const { machine, held, asked } = page();
    const log = [];
    // The model. `current` is the account the machine shows, or null after it was left.
    let [isSignedOut, isCovered, isGone, current, fromMessage] = [false, false, false, "a", false];
    const marks = [machine.mark()];
    let sentBeforeSignOut = 0;
    let [signIns, sentAfter] = [0, 0];
    /** The sign-outs on their way: `{ token, isHeld }`. */
    let out = [];
    const nowSignedOut = () => { isSignedOut = true; sentBeforeSignOut = marks.length; };
    for (let turn = 0; turn < 40; turn += 1) {
      held.edits = random() < 0.2 ? [] : ["edit"];
      held.isKeeping = pick([true, true, false, "throws"]);
      const writtenBefore = held.written;
      const act = pick(["signOut", "send", "answer", "shows", "another", "discard", "sent", "answered", "signedInAgain", "left"]);
      log.push(act);
      const said = `seed ${seed}: ${log.join(" ")}`;
      let confirmed = null;
      let isHolding = false;
      if (act === "signOut") { machine.signedOut(); nowSignedOut(); fromMessage = true; }
      if (act === "send") marks.push(machine.mark());
      if (act === "answer") {
        const at = Math.floor(random() * marks.length);
        const who = pick(["a", "a", "b"]);
        machine.saw(who, marks[at]);
        if (who === current && at >= sentBeforeSignOut && !out.some((one) => one.isHeld)) isSignedOut = false;
      }
      // Another account than its own is shown only by an app opened anew, or never, on a covered page.
      if (act === "shows") {
        const who = isCovered ? pick(["a", "a", "b"]) : current ?? pick(["a", "b"]);
        machine.shows(who);
        if (!isGone && current === null && !isCovered) { current = who; isSignedOut = false; signIns += 1; }
      }
      if (act === "another") machine.another("c");
      if (act === "discard") machine.discard();
      if (act === "sent") {
        const isChosen = random() < 0.7;
        out.push({ token: machine.signOutSent(isChosen), isHeld: isChosen && !isGone });
        sentAfter = signIns;
        if (isChosen && !isGone) { nowSignedOut(); fromMessage = false; }
      }
      if (act === "answered" && out.length) {
        const [one] = out.splice(Math.floor(random() * out.length), 1);
        const isConfirmed = random() < 0.5;
        machine.signOutAnswered(one.token, isConfirmed);
        if (one.isHeld && !isConfirmed) nowSignedOut();
        if (isConfirmed) {
          isHolding = random() < 0.7;
          confirmed = machine.signOutConfirmed(isHolding);
          log.push(`confirmed ${confirmed}`);
          if (!isGone) assert.equal(confirmed, isHolding && signIns !== sentAfter ? "read" : isCovered ? "gone" : "apply", said);
          if (confirmed === "apply") { machine.left(); current = null; isSignedOut = false; out = out.map((other) => ({ ...other, isHeld: false })); }
        }
      }
      if (act === "signedInAgain" && !isCovered) {
        machine.signedInAgain();
        signIns += 1;
        // What another tab said meanwhile stays.
        if (out.some((one) => one.isHeld)) { if (!fromMessage) isSignedOut = false; out = out.map((one) => ({ ...one, isHeld: false })); }
      }
      if (act === "left") {
        machine.left();
        if (!isGone) { current = null; isSignedOut = false; isCovered = false; out = out.map((one) => ({ ...one, isHeld: false })); }
      }
      const done = asked();
      if (isGone) assert.deepEqual(done, [], said);
      if (held.written > writtenBefore) assert.equal(isSignedOut, false, `${said}: written after a sign-out`);
      const left = done.find((one) => one.startsWith("leave"));
      if (left && act === "another") assert.ok(held.edits.length === 0 || held.written > writtenBefore, `${said}: gone with edits that are nowhere`);
      if (left && act !== "another") assert.ok((act === "discard" || confirmed === "gone") && isCovered, `${said}: gone by ${act}`);
      if (done.includes("cover")) isCovered = true;
      if (done.includes("uncover")) { assert.equal(act, "shows", said); isCovered = false; }
      isGone ||= Boolean(left);
      assert.equal(machine.isCovered(), isCovered && !isGone, said);
    }
  }
});
