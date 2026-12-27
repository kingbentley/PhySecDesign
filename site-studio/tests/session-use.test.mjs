import assert from "node:assert/strict";
import { test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  USE_WINDOW_MS,
  createUsePing,
  firstShowPingDue,
  openingPingDue,
  useOutcome,
} from "../src/sessionUse.js";
import {
  CONFIRM_WINDOW_MS,
  SESSION_CHANNEL_NAME,
  messageKind,
  needsConfirmingRead,
  postSessionChange,
  subscribeSessionChanges,
} from "../src/sessionChannel.js";
import { NO_ANSWER } from "../src/admin/postJson.js";

// The page's use ping and the cross-tab message (story 1.6, spec 7b; D-1, D-11; SPEC.md's "The
// session on the page", the ping rule and the confirming read). The browser parts are tested in
// browser-tests/session-use.spec.mjs; here, the pure decisions.

test("the window is pinned at 60 000 ms", () => {
  assert.equal(USE_WINDOW_MS, 60_000);
});

test("a deliberate opening is due with no ping yet, skipped 59 999 ms after the last ping, and due at 60 000 ms", () => {
  assert.equal(openingPingDue(null, 5), true);
  assert.equal(openingPingDue(1_000, 1_000), false);
  assert.equal(openingPingDue(1_000, 1_000 + 59_999), false);
  assert.equal(openingPingDue(1_000, 1_000 + 60_000), true);
  assert.equal(openingPingDue(1_000, 1_000 + 600_000), true);
});

test("the first show of a page loaded hidden is the only show that sends the page-open ping", () => {
  assert.equal(firstShowPingDue({ loadedHidden: true, pageOpenSent: false, visibilityState: "visible" }), true);
  // Still hidden: nothing.
  assert.equal(firstShowPingDue({ loadedHidden: true, pageOpenSent: false, visibilityState: "hidden" }), false);
  // A page loaded visible, or one whose page-open ping already went out: never on a visibility change.
  assert.equal(firstShowPingDue({ loadedHidden: false, pageOpenSent: false, visibilityState: "visible" }), false);
  assert.equal(firstShowPingDue({ loadedHidden: true, pageOpenSent: true, visibilityState: "visible" }), false);
  assert.equal(firstShowPingDue({ loadedHidden: false, pageOpenSent: true, visibilityState: "visible" }), false);
});

test("the page-open and sign-in-in-place pings are always sent and start the window; a deliberate opening inside it sends none", async () => {
  let now = 10_000;
  const sent = [];
  const usePing = createUsePing({ clock: () => now, send: async () => { sent.push(now); return "used"; } });
  assert.equal(await usePing.pageOpened(), "used");
  now += 30_000;
  assert.equal(await usePing.deliberateOpening(), null);
  now += 29_999;
  assert.equal(await usePing.deliberateOpening(), null);
  // Always sent, inside the window too; it starts the window again.
  assert.equal(await usePing.signedInInPlace(), "used");
  now += 59_999;
  assert.equal(await usePing.deliberateOpening(), null);
  now += 1;
  assert.equal(await usePing.deliberateOpening(), "used");
  // A deliberate opening's ping starts the window too.
  now += 59_999;
  assert.equal(await usePing.deliberateOpening(), null);
  assert.deepEqual(sent, [10_000, 69_999, 129_999]);
});

test("the clock is read through the injected function, never Date.now", async () => {
  const realNow = Date.now;
  let reads = 0;
  Date.now = () => { throw new Error("Date.now read"); };
  try {
    const usePing = createUsePing({ clock: () => { reads += 1; return 0; }, send: async () => "used" });
    await usePing.pageOpened();
    await usePing.deliberateOpening();
  } finally {
    Date.now = realNow;
  }
  assert.ok(reads >= 2);
});

test("the ping's reply: signed in, refused as not signed in, or anything else", () => {
  assert.equal(useOutcome({ status: 200, body: { signedIn: true } }), "used");
  assert.equal(useOutcome({ status: 401, body: { error: { code: "not_signed_in", message: "Sign in to do this." } } }), "signedOut");
  assert.equal(useOutcome({ status: 200, body: { signedIn: false } }), "other");
  assert.equal(useOutcome({ status: 200, body: { signedIn: true, extra: 1 } }), "other");
  assert.equal(useOutcome({ status: 403, body: { error: { code: "origin_refused" } } }), "other");
  // Story 1.9 (D-10): a session ended by deactivation is refused access_changed; the page reads the session.
  assert.equal(useOutcome({ status: 403, body: { error: { code: "access_changed", message: REFUSALS.access_changed.message } } }), "signedOut");
  assert.equal(useOutcome({ status: 503, body: null }), "other");
  assert.equal(useOutcome(NO_ANSWER), "other");
  assert.equal(useOutcome(Symbol("no answer")), "other");
  assert.equal(useOutcome(null), "other");
});

test("the channel's name, and the confirming read's window of 2 seconds", () => {
  assert.equal(SESSION_CHANNEL_NAME, "site-survey-design-session");
  assert.equal(CONFIRM_WINDOW_MS, 2_000);
});

test("a message is exactly a known kind, two of the session and two of recovery codes; anything else is not acted on", () => {
  assert.equal(messageKind({ kind: "session-changed" }), "session-changed");
  assert.equal(messageKind({ kind: "signed-out" }), "signed-out");
  assert.equal(messageKind({ kind: "signed-out", accountId: "x" }), null);
  assert.equal(messageKind({ kind: "recovery-codes-ended" }), "recovery-codes-ended");
  assert.equal(messageKind({ kind: "recovery-codes-ended", accountId: "x" }), null);
  assert.equal(messageKind({ kind: "recovery-codes-may-have-ended" }), "recovery-codes-may-have-ended");
  assert.equal(messageKind({ kind: "other" }), null);
  assert.equal(messageKind("signed-out"), null);
  assert.equal(messageKind(null), null);
  assert.equal(messageKind([]), null);
});

test("a read answered signed out is confirmed when a session-changed message came within the last 2 seconds or while it was in flight", () => {
  const base = { answer: "signedOut", messagesBefore: 3, messagesNow: 3, lastMessageAt: null, now: 50_000 };
  assert.equal(needsConfirmingRead(base), false);
  // Arrived while the read was in flight.
  assert.equal(needsConfirmingRead({ ...base, messagesNow: 4, lastMessageAt: 49_000 }), true);
  // Within the last 2 seconds, before the read started.
  assert.equal(needsConfirmingRead({ ...base, lastMessageAt: 48_001 }), true);
  assert.equal(needsConfirmingRead({ ...base, lastMessageAt: 48_000 }), false);
  // Only a signed-out answer is confirmed.
  assert.equal(needsConfirmingRead({ ...base, answer: "signedIn", messagesNow: 4, lastMessageAt: 49_999 }), false);
  assert.equal(needsConfirmingRead({ ...base, answer: "unknown", messagesNow: 4, lastMessageAt: 49_999 }), false);
});

test("with a channel: one object for the module, posts carry only the kind, and a listener gets well-formed messages only until it unsubscribes", async (t) => {
  const made = [];
  class FakeChannel {
    constructor(name) {
      this.name = name;
      this.posted = [];
      this.listeners = new Set();
      made.push(this);
    }
    postMessage(data) { this.posted.push(data); }
    addEventListener(type, listener) { if (type === "message") this.listeners.add(listener); }
    removeEventListener(type, listener) { if (type === "message") this.listeners.delete(listener); }
    deliver(data) { for (const listener of this.listeners) listener({ data }); }
  }
  for (const [key, value] of Object.entries({ window: {}, BroadcastChannel: FakeChannel })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  const channel = await import(`../src/sessionChannel.js?with-channel`);
  assert.equal(made.length, 1);
  assert.equal(made[0].name, "site-survey-design-session");
  channel.postSessionChange("session-changed");
  channel.postSessionChange("signed-out");
  channel.postSessionChange("anything else");
  assert.deepEqual(made[0].posted, [{ kind: "session-changed" }, { kind: "signed-out" }]);
  const heard = [];
  const unsubscribe = channel.subscribeSessionChanges((kind) => heard.push(kind));
  made[0].deliver({ kind: "signed-out" });
  made[0].deliver({ kind: "signed-out", accountId: "x" });
  made[0].deliver("session-changed");
  made[0].deliver({ kind: "session-changed" });
  unsubscribe();
  made[0].deliver({ kind: "signed-out" });
  assert.deepEqual(heard, ["signed-out", "session-changed"]);

  // Recovery codes that ended (SCRUM-294): posted with the kind alone, heard only by who asks for them,
  // and never by the session's listener, which would read the session.
  channel.postSessionChange("recovery-codes-ended");
  assert.deepEqual(made[0].posted.at(-1), { kind: "recovery-codes-ended" });
  const session = [];
  const codes = [];
  const stopSession = channel.subscribeSessionChanges((kind) => session.push(kind));
  const stopCodes = channel.subscribeRecoveryCodesEnded((kind) => codes.push(kind));
  made[0].deliver({ kind: "recovery-codes-ended" });
  made[0].deliver({ kind: "signed-out" });
  stopCodes();
  made[0].deliver({ kind: "recovery-codes-ended" });
  stopSession();
  assert.deepEqual(session, ["signed-out"]);
  assert.deepEqual(codes, ["recovery-codes-ended"]);
  assert.equal(made.length, 1, "no further channel object");
});

test("without a window (Node, or a browser without BroadcastChannel), posting and subscribing do nothing and throw nothing", () => {
  assert.doesNotThrow(() => postSessionChange("session-changed"));
  const unsubscribe = subscribeSessionChanges(() => { throw new Error("no message expected"); });
  assert.equal(typeof unsubscribe, "function");
  assert.doesNotThrow(() => unsubscribe());
});
