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
  machine.signedOutElsewhere();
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
    keep: () => true, cover: () => done.push("cover"), uncover: () => {}, leave: () => done.push("leave"),
  });
  machine.shows("a");
  machine.another("b");
  assert.deepEqual(done, ["gather", "leave"]);
});

const randomFrom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test("Random orders of events: nothing is written after a sign-out that no later reading has answered, the page goes once and only when its edits are kept or given up", () => {
  for (let seed = 1; seed <= 3000; seed += 1) {
    const random = randomFrom(seed);
    const pick = (of) => of[Math.floor(random() * of.length)];
    const { machine, held, asked } = page();
    const log = [];
    let [isSignedOut, isCovered, isGone] = [false, false, false];
    const marks = [machine.mark()];
    let sentBeforeSignOut = 0;
    for (let turn = 0; turn < 40; turn += 1) {
      held.edits = random() < 0.2 ? [] : ["edit"];
      held.isKeeping = pick([true, true, false, "throws"]);
      const writtenBefore = held.written;
      const act = pick(["signOut", "send", "answer", "shows", "another", "discard"]);
      log.push(act);
      const said = `seed ${seed}: ${log.join(" ")}`;
      if (act === "signOut") { machine.signedOutElsewhere(); isSignedOut = true; sentBeforeSignOut = marks.length; }
      if (act === "send") marks.push(machine.mark());
      if (act === "answer") {
        const at = Math.floor(random() * marks.length);
        const who = pick(["a", "a", "b"]);
        machine.saw(who, marks[at]);
        if (who === "a" && at >= sentBeforeSignOut) isSignedOut = false;
      }
      // Another account than its own is shown only by an app opened anew, or never, on a covered page.
      if (act === "shows") machine.shows(isCovered ? pick(["a", "a", "b"]) : "a");
      if (act === "another") machine.another("b");
      if (act === "discard") machine.discard();
      const done = asked();
      if (isGone) assert.deepEqual(done, [], said);
      if (held.written > writtenBefore) assert.equal(isSignedOut, false, `${said}: written after a sign-out`);
      const left = done.find((one) => one.startsWith("leave"));
      if (left && act === "another") assert.ok(held.edits.length === 0 || held.written > writtenBefore, `${said}: gone with edits that are nowhere`);
      if (left && act !== "another") assert.ok(act === "discard" && isCovered, `${said}: gone by ${act}`);
      if (done.includes("cover")) isCovered = true;
      if (done.includes("uncover")) { assert.equal(act, "shows", said); isCovered = false; }
      isGone ||= Boolean(left);
      assert.equal(machine.isCovered(), isCovered && !isGone, said);
    }
  }
});
