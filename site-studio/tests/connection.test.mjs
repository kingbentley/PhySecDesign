// Version 6 story 2.3, story 2 (E03-REQ-06 to 09): what the page knows of its connection, the waits of what it tries
// again, and which reads say that nothing answered.
import assert from "node:assert/strict";
import { test } from "node:test";

import { forgetSessionRead, joinSessionRead, readSession } from "../src/admin/setupState.js";
import { postJson } from "../src/admin/postJson.js";
import { readProject, readProjectFor } from "../src/projects/projectsClient.js";
import { createConnection, forgetAnswers, noteAnswered, noteCheckAnswered, noteNoAnswer, noteWaitEnded, onBack, watchUnanswered } from "../src/sync/connection.js";
import { createWait, waitAfter } from "../src/sync/waits.js";

/** A window with a network the test says it has, taking the events that the request layer raises. */
function page(t, { onLine = true } = {}) {
  const target = Object.assign(new EventTarget(), { navigator: { onLine } });
  forgetAnswers();
  const before = globalThis.window;
  globalThis.window = target;
  t.after(() => { globalThis.window = before; });
  return target;
}
function connected(t, options) {
  const window = page(t, options);
  const connection = createConnection(window);
  const told = [];
  connection.subscribe(() => told.push(connection.isDown()));
  connection.open();
  t.after(() => connection.close());
  return { window, connection, told, event: (name) => window.dispatchEvent(new Event(name)) };
}

test("not connected: when the browser says so, or a repeated request got no answer; an answer of any kind ends it", (t) => {
  const { connection, told, event } = connected(t);
  assert.equal(connection.isDown(), false);
  event("offline");
  assert.equal(connection.isDown(), true);
  // The server answers all the same, as on a computer that runs both.
  noteAnswered();
  assert.equal(connection.isDown(), false);
  noteNoAnswer();
  noteNoAnswer();
  assert.deepEqual(told, [true, false, true]);
});

test("back online: gone with nothing without an answer, and there while something is", (t) => {
  const { connection, event } = connected(t, { onLine: false });
  assert.equal(connection.isDown(), true);
  event("online");
  assert.equal(connection.isDown(), false);
  let waiting = true;
  t.after(watchUnanswered(() => waiting));
  event("offline");
  event("online");
  assert.equal(connection.isDown(), true);
  waiting = false;
  event("online");
  assert.equal(connection.isDown(), false);
});

test("an answered check is a connection, but for while a repeated request is still without an answer", (t) => {
  const { connection, event } = connected(t);
  let waiting = true;
  t.after(watchUnanswered(() => waiting));
  noteNoAnswer();
  noteCheckAnswered();
  assert.equal(connection.isDown(), true);
  waiting = false;
  noteCheckAnswered();
  assert.equal(connection.isDown(), false);
  event("offline");
  noteCheckAnswered();
  assert.equal(connection.isDown(), false);
});

test("the browser says offline, but the server has answered since: a page that starts to watch is connected", (t) => {
  const window = page(t, { onLine: false });
  noteAnswered();
  const connection = createConnection(window);
  connection.open();
  t.after(() => connection.close());
  assert.equal(connection.isDown(), false);
  // The browser says it again: what came before says nothing of now.
  window.dispatchEvent(new Event("offline"));
  connection.close();
  const after = createConnection(window);
  assert.equal(after.isDown(), true);
});

test("a read of the session under way is joined, and one that has ended is not", async () => {
  let reads = 0;
  let go;
  const fetcher = () => { reads += 1; return new Promise((resolve) => { go = () => resolve(new Response("{}")); }); };
  const first = readSession(fetcher);
  assert.equal(joinSessionRead(), first);
  go();
  await first;
  assert.equal(reads, 1);
  const before = globalThis.fetch;
  globalThis.fetch = fetcher;
  try {
    const next = joinSessionRead();
    assert.notEqual(next, first);
    assert.equal(reads, 2);
    go();
    await next;
  } finally {
    globalThis.fetch = before;
  }
});

/** Every read of the session in this test waits until the test lets it go: `reads` are those sent. */
function held(t) {
  const reads = [];
  const fetcher = () => new Promise((resolve) => void reads.push(() => resolve(new Response("{}"))));
  const before = globalThis.fetch;
  globalThis.fetch = fetcher;
  t.after(() => { globalThis.fetch = before; });
  return { reads, fetcher };
}

test("a read made before the session changed is not joined", async (t) => {
  const { reads } = held(t);
  const first = readSession();
  forgetSessionRead();
  const next = joinSessionRead();
  assert.notEqual(next, first);
  for (const go of reads) go();
  await Promise.all([first, next]);
  assert.equal(reads.length, 2);
});

test("of two reads under way, the end of the older one leaves the newer to be joined", async (t) => {
  const { reads } = held(t);
  const older = readSession();
  const newer = readSession();
  // The requests are made a turn later.
  while (reads.length < 2) await new Promise((resolve) => setImmediate(resolve));
  reads[0]();
  await older;
  assert.equal(joinSessionRead(), newer);
  reads[1]();
  await newer;
  assert.equal(reads.length, 2);
});

test("a closed connection hears nothing", (t) => {
  const { connection, event } = connected(t);
  connection.close();
  event("offline");
  noteNoAnswer();
  assert.equal(connection.isDown(), false);
});

test("back: at the network's return and as the page is shown again, not as it is hidden", (t) => {
  const window = page(t);
  const document = Object.assign(new EventTarget(), { visibilityState: "hidden" });
  const came = [];
  const end = onBack((source) => came.push(source), window, document);
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("online"));
  document.visibilityState = "visible";
  document.dispatchEvent(new Event("visibilitychange"));
  end();
  window.dispatchEvent(new Event("online"));
  document.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(came, ["online", "visible"]);
});

test("one wait at a time: made at once when asked, once, and one that was overtaken or made does nothing later", () => {
  const timers = [];
  const wait = createWait((run, ms) => timers.push({ run, ms }));
  const made = [];
  wait.now();
  wait.after(2000, () => made.push("first"));
  wait.after(5000, () => made.push("second"));
  timers[0].run();
  assert.deepEqual([made, wait.isWaiting()], [[], true]);
  wait.now();
  wait.now();
  timers[1].run();
  assert.deepEqual([made, wait.isWaiting()], [["second"], false]);
  wait.after(2000, () => made.push("third"));
  wait.drop();
  wait.now();
  timers[2].run();
  assert.deepEqual(made, ["second"]);
  assert.deepEqual([0, 1, 2, 3, 9].map(waitAfter), [2000, 5000, 15000, 30000, 30000]);
});

const answer = (status, body) => async () => new Response(JSON.stringify(body), { status });
const nothing = async () => { throw new TypeError("network"); };
const rules = async () => ({ projectReply: { safeParse: () => ({ success: false }) } });

test("a read says when nothing answered, and each reply that came is heard", async (t) => {
  const window = page(t);
  let heard = 0;
  window.addEventListener("site-survey-design:answered", () => { heard += 1; });
  assert.deepEqual(await readSession(nothing), { kind: "unknown", noAnswer: true });
  assert.deepEqual(await readSession(() => new Promise(() => {}), { timeoutMs: 5 }), { kind: "unknown", noAnswer: true });
  assert.deepEqual(await readProject("p", { fetcher: nothing, loadRules: rules }), { kind: "failed", noAnswer: true });
  assert.equal(heard, 0);
  const error = { error: { code: "updating", message: "Updating." } };
  assert.deepEqual(await readSession(answer(503, error)), { kind: "unknown" });
  assert.deepEqual(await readProject("p", { fetcher: answer(500, { error: { code: "internal_error" } }), loadRules: rules }), { kind: "failed" });
  await postJson(answer(503, error), "/x", "{}", { timeoutMs: 100, loadHeaders: async () => ({}) });
  assert.equal(heard, 3);
});

/** A reply whose headers arrive and whose body never ends. */
const stalled = async () => ({ status: 200, ok: true, headers: new Headers(), text: () => new Promise(() => {}), json: () => new Promise(() => {}) });

test("a reply that began and did not end in time is an answer all the same", async (t) => {
  page(t);
  assert.deepEqual(await readSession(stalled, { timeoutMs: 20 }), { kind: "unknown" });
  assert.deepEqual(await readProject("p", { fetcher: stalled, loadRules: rules, timeoutMs: 20, bodyTimeoutMs: 20 }), { kind: "failed", isCutOff: true });
});

test("a reading for the page's account says when the session got no answer", async () => {
  // "Not found" names no account, so the session is read after it.
  const read = async () => ({ kind: "notFound", message: "" });
  assert.deepEqual(await readProjectFor("p", "a", { read, session: async () => ({ kind: "unknown", noAnswer: true }) }), { kind: "failed", noAnswer: true });
  assert.deepEqual(await readProjectFor("p", "a", { read, session: async () => ({ kind: "unknown" }) }), { kind: "failed" });
});

test("a floor that is wanted no more is connected again, with no answer to say so, but not where the network is gone", (t) => {
  const { connection, window } = connected(t);
  let waiting = true;
  t.after(watchUnanswered(() => waiting));
  noteNoAnswer();
  noteWaitEnded();
  assert.equal(connection.isDown(), true, "another still waits");
  waiting = false;
  noteWaitEnded();
  assert.equal(connection.isDown(), false);
  window.navigator.onLine = false;
  window.dispatchEvent(new Event("offline"));
  noteWaitEnded();
  assert.equal(connection.isDown(), true);
});
