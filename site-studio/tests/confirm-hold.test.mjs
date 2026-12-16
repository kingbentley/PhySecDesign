import assert from "node:assert/strict";
import { test } from "node:test";
import { createConfirmHold } from "../src/confirmHold.js";

/** A request the test settles by hand. */
function pending() {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

test("run answers the request's result and marks a confirm in flight only while it runs", async () => {
  const hold = createConfirmHold();
  assert.equal(hold.inFlight(), false);
  const request = pending();
  const running = hold.run(() => request.promise);
  assert.equal(hold.inFlight(), true);
  request.resolve({ kind: "codes" });
  assert.deepEqual(await running, { kind: "codes" });
  assert.equal(hold.inFlight(), false);
});

test("run is settled before the caller sees the result", async () => {
  const hold = createConfirmHold();
  let inFlightAtResult = null;
  await hold.run(async () => "done").then(() => { inFlightAtResult = hold.inFlight(); });
  assert.equal(inFlightAtResult, false);
});

test("a rejected request is rethrown and the confirm is settled", async () => {
  const hold = createConfirmHold();
  await assert.rejects(hold.run(async () => { throw new Error("lost"); }), /lost/);
  assert.equal(hold.inFlight(), false);
  await hold.settled();
});

test("overlapping runs are counted: settled waits for the last", async () => {
  const hold = createConfirmHold();
  const first = pending();
  const second = pending();
  const one = hold.run(() => first.promise);
  const two = hold.run(() => second.promise);
  let released = false;
  const waiting = hold.settled().then(() => { released = true; });
  first.resolve(1);
  await one;
  await Promise.resolve();
  assert.equal(hold.inFlight(), true);
  assert.equal(released, false);
  second.resolve(2);
  await two;
  await waiting;
  assert.equal(released, true);
  assert.equal(hold.inFlight(), false);
});

test("settled resolves at once when none is in flight", async () => {
  const hold = createConfirmHold();
  await hold.settled();
});

test("crossed: a read sent before a confirm, answered after it settled, crossed it", async () => {
  const hold = createConfirmHold();
  const mark = hold.mark();
  assert.equal(hold.crossed(mark), false);
  await hold.run(async () => "x");
  assert.equal(hold.crossed(mark), true);
});

test("crossed: a read sent during a confirm crossed it, in flight or after", async () => {
  const hold = createConfirmHold();
  const request = pending();
  const running = hold.run(() => request.promise);
  const mark = hold.mark();
  assert.equal(hold.crossed(mark), true);
  request.resolve("x");
  await running;
  assert.equal(hold.crossed(mark), true);
});

test("crossed: a read sent after a confirm settled did not cross it, unless another is in flight", async () => {
  const hold = createConfirmHold();
  await hold.run(async () => "x");
  const mark = hold.mark();
  assert.equal(hold.crossed(mark), false);
  const request = pending();
  const running = hold.run(() => request.promise);
  assert.equal(hold.crossed(mark), true);
  request.resolve("y");
  await running;
  assert.equal(hold.crossed(mark), true);
  assert.equal(hold.crossed(hold.mark()), false);
});
