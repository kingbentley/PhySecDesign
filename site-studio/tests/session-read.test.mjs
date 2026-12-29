import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmedRead } from "../src/sessionRead.js";

// The reading of the session under the generation rule (src/sessionRead.js): which read is made when it is read again.

/** A page's reading, with answers in turn: `made` says which way each read was made, 'joined' for the first way. */
function reading(answers, { onRead = () => {}, crossedOnce = false } = {}) {
  const made = [];
  const generation = { current: 0 };
  let count = 0;
  let crossed = crossedOnce;
  const read = (how) => async () => {
    made.push(how);
    onRead({ generation, message: () => { count += 1; }, turn: made.length });
    return { kind: answers[made.length - 1] };
  };
  const run = () => confirmedRead({
    first: read("joined"), again: read("own"), generation,
    hold: { inFlight: () => false, mark: () => 0, crossed: () => { const was = crossed; crossed = false; return was; } },
    messages: () => ({ count, lastAt: null }), isLive: () => true, isSignedIn: () => true,
  });
  return { made, run };
}

test("the confirming read after a session-changed message is one of its own, and joins none sent before the message", async () => {
  const { made, run } = reading(["signedOut", "signedIn"], { onRead: ({ message, turn }) => { if (turn === 1) message(); } });
  assert.deepEqual(await run(), { kind: "signedIn" });
  assert.deepEqual(made, ["joined", "own"]);
});

test("a read that crossed a set-up's confirm is made again as one of its own", async () => {
  const { made, run } = reading(["signedOut", "signedIn"], { crossedOnce: true });
  assert.deepEqual(await run(), { kind: "signedIn" });
  assert.deepEqual(made, ["joined", "own"]);
});

test("signed out with no message is one read; one that a newer read retired answers null", async () => {
  const quiet = reading(["signedOut"]);
  assert.deepEqual(await quiet.run(), { kind: "signedOut" });
  assert.deepEqual(quiet.made, ["joined"]);
  const retired = reading(["signedIn"], { onRead: ({ generation }) => { generation.current += 1; } });
  assert.equal(await retired.run(), null);
});
