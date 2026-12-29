// The sign-in page's refusal mapping and wait wording (story 1.3, CAP-2, CAP-7, D-8, A-19), and
// the start-up reads that tell "no server" apart from "cannot be checked" (D-7 amended and amended
// again).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  FORGOT_MESSAGES,
  SIGN_IN_MESSAGES,
  createSecondStepRun,
  newSignInRun,
  requestLeaveSignIn,
  passwordForgotOutcome,
  requestPasswordReset,
  requestSignOut,
  secondStepOutcome,
  signInOutcome,
  signOutConfirmed,
  submitSecondStep,
  submitSignIn,
  waitMessage,
} from "../src/admin/signInClient.js";
import { waitWording } from "../src/admin/waitWording.js";
import { isSessionReply, readSession, readSetupState } from "../src/admin/setupState.js";

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code]?.message ?? "x", ...extra } });

describe("sign-in refusals", () => {
  test("a success with the declared reply signs in with the name", () => {
    assert.deepEqual(signInOutcome(200, { name: "Robin Example" }), { kind: "signedIn", name: "Robin Example" });
    assert.equal(signInOutcome(200, {}).kind, "refused");
    assert.equal(signInOutcome(200, null).kind, "refused");
  });

  test("a failed sign-in shows the server's one message, whatever the email", () => {
    const outcome = signInOutcome(401, refusal("signin_failed"));
    assert.deepEqual(outcome, { kind: "refused", message: "That email and password do not match." });
    assert.equal(SIGN_IN_MESSAGES.failed, "That email and password do not match.");
    assert.equal(signInOutcome(401, { error: { code: "signin_failed" } }).message, "That email and password do not match.");
    assert.doesNotMatch(outcome.message, /no account|not found|unknown/i);
  });

  test("a wait is composed from the refusal's seconds, or the Retry-After header", () => {
    assert.equal(signInOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 })).message, "Too many attempts. Wait 1 minute before trying again.");
    assert.equal(signInOutcome(429, refusal("signin_wait", { retryAfterSeconds: 150 })).message, "Too many attempts. Wait 2 minutes 30 seconds before trying again.");
    assert.equal(signInOutcome(429, refusal("signin_wait"), "45").message, "Too many attempts. Wait 45 seconds before trying again.");
    assert.equal(signInOutcome(429, refusal("signin_wait")).message, "Too many attempts. Wait a few minutes before trying again.");
    assert.equal(waitMessage(900), "Too many attempts. Wait 15 minutes before trying again.");
  });

  test("an invalid field is named for the page to word; other refusals have their own messages", () => {
    assert.deepEqual(signInOutcome(400, refusal("invalid_input", { field: "email" })), { kind: "field", field: "email" });
    assert.deepEqual(signInOutcome(400, refusal("invalid_input", { field: "password" })), { kind: "field", field: "password" });
    assert.equal(signInOutcome(400, refusal("invalid_input", { field: "other" })).message, SIGN_IN_MESSAGES.invalid_input);
    assert.equal(signInOutcome(503, refusal("signin_busy")).message, SIGN_IN_MESSAGES.busy);
    // The set-up page uses the same words (server-tests/setup-client.test.ts).
    assert.equal(SIGN_IN_MESSAGES.busy, "Site Survey Design is busy. Try again in a moment.");
    assert.equal(signInOutcome(403, refusal("origin_refused")).message, SIGN_IN_MESSAGES.origin_refused);
    assert.equal(signInOutcome(503, refusal("updating")).message, SIGN_IN_MESSAGES.updating);
    assert.equal(signInOutcome(405, refusal("method_not_allowed")).message, SIGN_IN_MESSAGES.not_found);
    assert.equal(signInOutcome(500, refusal("internal_error")).message, SIGN_IN_MESSAGES.other);
    assert.equal(signInOutcome(502, null).message, SIGN_IN_MESSAGES.other);
  });

  test("a sign-in that may have been completed asks to sign in again, and says nothing of the email or password (story 12.1, E01-REQ-10)", () => {
    const outcome = signInOutcome(500, refusal("may_have_been_saved"));
    assert.deepEqual(outcome, { kind: "refused", message: "The server was updating. Sign in again." });
    assert.doesNotMatch(outcome.message, /email|password|code|match|wrong/i);
  });

  test("sign-out counts only a confirmed reply (E-6)", () => {
    assert.equal(signOutConfirmed(500, refusal("may_have_been_saved")), false);
    assert.equal(signOutConfirmed(503, refusal("updating")), false);
    assert.equal(signOutConfirmed(200, { signedIn: false }), true);
    assert.equal(signOutConfirmed(500, null), false);
    assert.equal(signOutConfirmed(200, null), false);
    assert.equal(signOutConfirmed(403, refusal("origin_refused")), false);
  });
});

describe("the second step (story 1.5, spec 8, D-12, D-13)", () => {
  test("a sign-in reply of exactly { secondStep: true } asks for the second step; nothing else does", () => {
    assert.deepEqual(signInOutcome(200, { secondStep: true }), { kind: "secondStep" });
    assert.equal(signInOutcome(200, { secondStep: false }).kind, "refused");
    assert.equal(signInOutcome(200, { secondStep: "true" }).kind, "refused");
    assert.equal(signInOutcome(200, { secondStep: true, token: "x" }).kind, "refused");
    assert.equal(signInOutcome(401, { secondStep: true }).kind, "refused");
  });

  test("a correct code signs in with the name, as a sign-in does", () => {
    assert.deepEqual(secondStepOutcome(200, { name: "Robin Example" }), { kind: "signedIn", name: "Robin Example" });
    assert.deepEqual(secondStepOutcome(200, { name: 7 }), { kind: "refused", message: SIGN_IN_MESSAGES.other });
    assert.deepEqual(secondStepOutcome(200, { secondStep: true }), { kind: "refused", message: SIGN_IN_MESSAGES.other });
    assert.deepEqual(secondStepOutcome(200, null), { kind: "refused", message: SIGN_IN_MESSAGES.other });
  });

  // Story 1.11, spec 2 (review A3), spec 4 (D-6) and spec 7 (D-14): the replies' optional notice and
  // offer are accepted; the notice is returned with the name, and so is the offer when it is true.
  test("Page parser: a sign-in or second-step reply with passwordReset returns the notice with the name; offerTwoStep: true is returned too", () => {
    const passwordReset = { by: "Ann Admin", at: "2026-12-05T10:00:00.000Z" };
    for (const outcome of [signInOutcome, secondStepOutcome]) {
      assert.deepEqual(outcome(200, { name: "Robin", passwordReset }), { kind: "signedIn", name: "Robin", passwordReset });
      assert.deepEqual(outcome(200, { name: "Robin", passwordReset, offerTwoStep: true }), { kind: "signedIn", name: "Robin", passwordReset, offerTwoStep: true });
      assert.deepEqual(outcome(200, { name: "Robin", offerTwoStep: true }), { kind: "signedIn", name: "Robin", offerTwoStep: true });
      // Spec 7: anything but `true` is no offer, and there is then no `offerTwoStep` key at all.
      for (const odd of [false, "true", 1, null]) {
        assert.deepEqual(outcome(200, { name: "Robin", offerTwoStep: odd }), { kind: "signedIn", name: "Robin" });
      }
      // Without a notice there is no `passwordReset` key at all.
      assert.equal(Object.hasOwn(outcome(200, { name: "Robin" }), "passwordReset"), false);
      // A notice of another shape is dropped: the sign-in itself completed.
      for (const odd of [{ by: 3, at: passwordReset.at }, { by: "Ann Admin", at: "yesterday" }, { by: "Ann Admin" }, "Ann Admin", null]) {
        assert.deepEqual(outcome(200, { name: "Robin", passwordReset: odd }), { kind: "signedIn", name: "Robin" });
      }
      // The notice returned is a copy holding only `by` and `at`.
      const returned = outcome(200, { name: "Robin", passwordReset: { ...passwordReset } }).passwordReset;
      assert.deepEqual(Object.keys(returned).sort(), ["at", "by"]);
    }
    // A field this page does not know is left out, so a newer server's reply still signs in (SCRUM-321).
    for (const outcome of [signInOutcome, secondStepOutcome]) {
      assert.deepEqual(outcome(200, { name: "Robin", offerTwoStep: true, added: "x" }), { kind: "signedIn", name: "Robin", offerTwoStep: true });
    }
    // Without a name it is no completed sign-in, and the second step keeps its own shape.
    assert.equal(signInOutcome(200, { secondStep: true, passwordReset }).kind, "refused");
    assert.equal(signInOutcome(200, { passwordReset }).kind, "refused");
  });

  test("a completed sign-in carries the reply's accountId when it is a string, and completes without one (SCRUM-321)", () => {
    for (const outcome of [signInOutcome, secondStepOutcome]) {
      assert.deepEqual(outcome(200, { name: "Robin", accountId: "acc-1", offerTwoStep: true }), { kind: "signedIn", name: "Robin", accountId: "acc-1", offerTwoStep: true });
      for (const odd of [undefined, 7, null]) {
        assert.deepEqual(outcome(200, { name: "Robin", accountId: odd }), { kind: "signedIn", name: "Robin" });
      }
    }
  });

  test("submitSignIn and submitSecondStep pass the notice on (D-6)", async () => {
    const passwordReset = { by: "Ann Admin", at: "2026-12-05T10:00:00.000Z" };
    const fetcher = async () => new Response(JSON.stringify({ name: "Robin", passwordReset }), { status: 200, headers: { "content-type": "application/json" } });
    const loadHeaders = async () => ({ "content-type": "application/json" });
    assert.deepEqual(await submitSignIn({ email: "r@example.com", password: "p" }, fetcher, { loadHeaders }), { kind: "signedIn", name: "Robin", passwordReset });
    assert.deepEqual(await submitSecondStep({ method: "code", code: "123456" }, fetcher, { loadHeaders }), { kind: "signedIn", name: "Robin", passwordReset });
    assert.deepEqual(await createSecondStepRun(fetcher, { loadHeaders }).send({ method: "recovery", code: "ABCD" }), { kind: "signedIn", name: "Robin", passwordReset });
  });

  test("a wrong code and a wrong recovery code stay on the second step with the server's message", () => {
    assert.deepEqual(secondStepOutcome(401, refusal("second_step_code_wrong")),
      { kind: "refused", message: "That code does not match or was already used. Wait for the next code in your authenticator app and try again." });
    assert.deepEqual(secondStepOutcome(401, refusal("second_step_recovery_code_wrong")),
      { kind: "refused", message: "That recovery code does not match, or it has already been used." });
    // Without a message in the reply, shared/refusal.ts's.
    assert.equal(secondStepOutcome(401, { error: { code: "second_step_code_wrong" } }).message, REFUSALS.second_step_code_wrong.message);
    assert.equal(secondStepOutcome(401, { error: { code: "second_step_recovery_code_wrong" } }).message, REFUSALS.second_step_recovery_code_wrong.message);
  });

  test("an expired pending sign-in and a wait return to the password form, the wait composed as story 1.3 does", () => {
    assert.deepEqual(secondStepOutcome(401, refusal("second_step_expired")),
      { kind: "restart", message: "This sign-in has expired. Sign in again with your email and password." });
    assert.equal(secondStepOutcome(401, { error: { code: "second_step_expired" } }).message, REFUSALS.second_step_expired.message);
    assert.deepEqual(secondStepOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 })),
      { kind: "restart", message: "Too many attempts. Wait 1 minute before trying again." });
    assert.equal(secondStepOutcome(429, refusal("signin_wait"), "150").message, "Too many attempts. Wait 2 minutes 30 seconds before trying again.");
    assert.equal(secondStepOutcome(429, refusal("signin_wait")).message, "Too many attempts. Wait a few minutes before trying again.");
  });

  test("a second step that may have been completed returns to the password form: its pending sign-in may be used up (story 12.1, E01-REQ-10)", async () => {
    const expected = { kind: "restart", message: "The server was updating. Sign in again." };
    assert.deepEqual(secondStepOutcome(500, refusal("may_have_been_saved")), expected);
    // The page's own run: one request, no session read, nothing to sign out.
    let requests = 0;
    const fetcher = async () => { requests += 1; return new Response(JSON.stringify(refusal("may_have_been_saved")), { status: 500 }); };
    const run = createSecondStepRun(fetcher, { loadHeaders: async () => ({}) });
    assert.deepEqual(await run.send({ method: "code", code: "123456" }), expected);
    assert.equal(requests, 1);
  });

  test("the run says whether the server may have done the step unseen: no reply, a 200 cut off, may_have_been_saved, a server fault (SCRUM-293)", async () => {
    const unanswered = async (fetcher) => {
      const run = createSecondStepRun(fetcher, { loadHeaders: async () => ({}), sessionReader: async () => ({ kind: "signedOut" }) });
      await run.send({ method: "code", code: "123456" });
      return run.unanswered;
    };
    const replying = (status, body) => async () => new Response(body, { status });
    const refused = (status, code) => replying(status, JSON.stringify(refusal(code)));
    assert.equal(await unanswered(async () => { throw new TypeError("offline"); }), true);
    const cut = async () => new Response(new ReadableStream({ start(controller) { controller.error(new TypeError("connection reset")); } }), { status: 200 });
    assert.equal(await unanswered(cut), true);
    assert.equal(await unanswered(refused(500, "may_have_been_saved")), true);
    assert.equal(await unanswered(refused(500, "internal_error")), true);
    assert.equal(await unanswered(replying(502, "Bad gateway")), true);
    assert.equal(await unanswered(replying(200, '{"name":"Robin"}')), false);
    // A complete success of another shape: it may have made the session.
    for (const body of ["{}", '{"secondStep":true}', "<html>", ""]) assert.equal(await unanswered(replying(200, body)), true, body);
    assert.equal(await unanswered(refused(401, "second_step_code_wrong")), false);
    assert.equal(await unanswered(refused(503, "deployment_key_mismatch")), false);
    assert.equal(await unanswered(refused(503, "updating")), false);
  });

  test("a deployment key mismatch is its own kind with its message (finding 26)", () => {
    assert.deepEqual(secondStepOutcome(503, refusal("deployment_key_mismatch")),
      { kind: "keyMismatch", message: REFUSALS.deployment_key_mismatch.message });
    assert.equal(secondStepOutcome(503, { error: { code: "deployment_key_mismatch" } }).message, REFUSALS.deployment_key_mismatch.message);
  });

  test("an invalid code is named for the page to word; other codes are worded as the first step words them", () => {
    assert.deepEqual(secondStepOutcome(400, refusal("invalid_input", { field: "code" })), { kind: "field", field: "code" });
    assert.deepEqual(secondStepOutcome(400, refusal("invalid_input", { field: "method" })), { kind: "refused", message: SIGN_IN_MESSAGES.invalid_input });
    assert.deepEqual(secondStepOutcome(400, refusal("invalid_input", { field: "email" })), { kind: "refused", message: SIGN_IN_MESSAGES.invalid_input });
    assert.deepEqual(secondStepOutcome(400, refusal("invalid_input")), { kind: "refused", message: SIGN_IN_MESSAGES.invalid_input });
    assert.deepEqual(secondStepOutcome(503, refusal("signin_busy")), { kind: "refused", message: SIGN_IN_MESSAGES.busy });
    assert.deepEqual(secondStepOutcome(403, refusal("origin_refused")), { kind: "refused", message: SIGN_IN_MESSAGES.origin_refused });
    assert.deepEqual(secondStepOutcome(503, refusal("updating")), { kind: "refused", message: SIGN_IN_MESSAGES.updating });
    assert.deepEqual(secondStepOutcome(403, refusal("https_required")), { kind: "refused", message: SIGN_IN_MESSAGES.https_required });
    assert.deepEqual(secondStepOutcome(404, refusal("not_found")), { kind: "refused", message: SIGN_IN_MESSAGES.not_found });
    assert.deepEqual(secondStepOutcome(405, refusal("method_not_allowed")), { kind: "refused", message: SIGN_IN_MESSAGES.not_found });
    assert.deepEqual(secondStepOutcome(500, refusal("internal_error")), { kind: "refused", message: SIGN_IN_MESSAGES.other });
    assert.deepEqual(secondStepOutcome(502, null), { kind: "refused", message: SIGN_IN_MESSAGES.other });
  });

  test("the request posts only the method and the code to the second-step route, with the app's headers and a deadline", async () => {
    const headers = { "content-type": "application/json", accept: "application/json", "x-site-survey-design": "1" };
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push({ url, init });
      return new Response(JSON.stringify({ name: "Robin Example" }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const loaded = { loadHeaders: async () => headers };
    assert.deepEqual(await submitSecondStep({ method: "code", code: "123456", extra: "x" }, fetcher, loaded), { kind: "signedIn", name: "Robin Example" });
    assert.equal(sent[0].url, "/api/v1/session/second-step");
    assert.equal(sent[0].init.method, "POST");
    assert.deepEqual(sent[0].init.headers, headers);
    assert.deepEqual(JSON.parse(sent[0].init.body), { method: "code", code: "123456" });
    const wait = async () => new Response(JSON.stringify({ error: { code: "signin_wait", message: "x" } }), { status: 429, headers: { "retry-after": "60" } });
    assert.deepEqual(await submitSecondStep({ method: "recovery", code: "x" }, wait, loaded), { kind: "restart", message: "Too many attempts. Wait 1 minute before trying again." });
    const never = (_url, init) => new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    assert.deepEqual(await submitSecondStep({ method: "code", code: "123456" }, never, { timeoutMs: 20, ...loaded }), { kind: "refused", message: SIGN_IN_MESSAGES.network });
  });
});

describe("an abandoned second step (pull request 13, review round 2)", () => {
  const loaded = { loadHeaders: async () => ({ "content-type": "application/json" }), timeoutMs: 60_000 };
  const input = { method: "code", code: "123456" };

  test("the request the page can abandon carries the password step's run (SCRUM-293)", async () => {
    const bodies = [];
    const fetcher = async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ name: "Robin Example" }), { status: 200, headers: { "content-type": "application/json" } });
    };
    await createSecondStepRun(fetcher, loaded).send({ ...input, run: "ab", extra: "x" });
    assert.deepEqual(bodies, [{ method: "code", code: "123456", run: "ab" }]);
  });
  // A fetch that answers only when the test lets it, and fails as a browser does when aborted.
  function heldFetch() {
    const state = { signal: null };
    const fetcher = (_url, init) => new Promise((resolve, reject) => {
      state.signal = init.signal;
      state.answer = resolve;
      init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
    return { state, fetcher };
  }

  test("abandoned before its headers arrive: the request is aborted, the page learns nothing, and no session needs ending", async () => {
    const { state, fetcher } = heldFetch();
    const run = createSecondStepRun(fetcher, loaded);
    const sent = run.send(input);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(run.abandon(), false, "no success had arrived");
    assert.equal(state.signal.aborted, true, "the request was aborted");
    assert.deepEqual(await sent, { kind: "refused", message: SIGN_IN_MESSAGES.network });
  });

  test("abandoned after a success's headers arrived, while its body is still coming: abandon answers true, so the page ends that session", async () => {
    let releaseBody;
    const body = new ReadableStream({ start(controller) { releaseBody = () => { controller.enqueue(new TextEncoder().encode('{"name":"Ada"}')); controller.close(); }; } });
    let signal;
    const fetcher = async (_url, init) => { signal = init.signal; return new Response(body, { status: 200 }); };
    const run = createSecondStepRun(fetcher, loaded);
    const sent = run.send(input);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(run.abandon(), true, "a success's headers had arrived");
    assert.equal(signal.aborted, true);
    releaseBody();
    assert.equal((await sent).kind, "refused", "the abandoned reply is not acted on");
  });

  test("a 200 whose body misses the time limit is settled by the session (review round 3); an abandoned one is not", async () => {
    const stalled = () => new Response(new ReadableStream({ start() {} }), { status: 200 });
    const reads = [];
    const reader = (session) => async () => { reads.push(session.kind); return session; };
    const signedIn = { kind: "signedIn", name: "Ada", accountId: "a1", role: "member", installationName: "Site" };
    assert.deepEqual(await createSecondStepRun(async () => stalled(), { ...loaded, timeoutMs: 30, sessionReader: reader(signedIn) }).send(input), { kind: "signedIn", name: "Ada", accountId: "a1" });
    assert.deepEqual(
      await createSecondStepRun(async () => stalled(), { ...loaded, timeoutMs: 30, sessionReader: reader({ kind: "signedOut", installationName: "Site" }) }).send(input),
      { kind: "refused", message: SIGN_IN_MESSAGES.other },
      "signed out: the existing refusal, no sign-in, and no session to end",
    );
    // A read that fails: the existing refusal, and the page is asked to end the session (review round 4).
    assert.deepEqual(
      await createSecondStepRun(async () => stalled(), { ...loaded, timeoutMs: 30, sessionReader: reader({ kind: "unknown" }) }).send(input),
      { kind: "refused", message: SIGN_IN_MESSAGES.other, endSession: true },
      "unknown: the existing refusal, no sign-in, the session ended",
    );
    assert.deepEqual(reads, ["signedIn", "signedOut", "unknown"]);
    // A complete 200 body of the wrong shape (an intermediary's page) stays a refusal; no session read.
    reads.length = 0;
    const page = await createSecondStepRun(async () => new Response("<html>maintenance</html>", { status: 200 }), { ...loaded, sessionReader: reader(signedIn) }).send(input);
    assert.deepEqual(page, { kind: "refused", message: SIGN_IN_MESSAGES.other });
    assert.deepEqual(reads, []);
    // A 200 whose body is cut off (the stream errors) is settled by the session the same way (review layer).
    reads.length = 0;
    const cut = () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('{"na')); controller.error(new TypeError("connection reset")); } }), { status: 200 });
    assert.deepEqual(await createSecondStepRun(async () => cut(), { ...loaded, sessionReader: reader(signedIn) }).send(input), { kind: "signedIn", name: "Ada", accountId: "a1" });
    assert.deepEqual(reads, ["signedIn"]);
    // A read that throws is treated as one that failed: the page is asked to end the session (review round 4).
    assert.deepEqual(
      await createSecondStepRun(async () => cut(), { ...loaded, sessionReader: async () => { throw new Error("read failed"); } }).send(input),
      { kind: "refused", message: SIGN_IN_MESSAGES.other, endSession: true },
    );
    // Only that settling read's failure asks for it: an ordinary refusal and a request with no answer do not.
    assert.equal((await createSecondStepRun(async () => Response.json(refusal("second_step_code_wrong"), { status: 401 }), loaded).send(input)).endSession, undefined);
    assert.equal((await createSecondStepRun(async () => new Response("<html>maintenance</html>", { status: 200 }), loaded).send(input)).endSession, undefined);
    const neverAnswers = (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    assert.equal((await createSecondStepRun(neverAnswers, { ...loaded, timeoutMs: 20 }).send(input)).endSession, undefined);
    const abandonedRun = createSecondStepRun(async () => stalled(), { ...loaded, timeoutMs: 60_000, sessionReader: reader(signedIn) });
    const pending = abandonedRun.send(input);
    await new Promise((resolve) => setTimeout(resolve, 0));
    abandonedRun.abandon();
    assert.equal((await pending).kind, "refused");
  });

  test("abandoned during the session read: the read's result is discarded and abandon answers true (review layer)", async () => {
    let readStarted;
    const started = new Promise((resolve) => { readStarted = resolve; });
    let answerRead;
    const sessionReader = () => { readStarted(); return new Promise((resolve) => { answerRead = resolve; }); };
    const run = createSecondStepRun(async () => new Response(new ReadableStream({ start() {} }), { status: 200 }), { ...loaded, timeoutMs: 20, sessionReader });
    const pending = run.send(input);
    await started;
    assert.equal(run.abandon(), true, "a success's headers had arrived");
    answerRead({ kind: "signedIn", name: "Ada", accountId: "a1", role: "member", installationName: "Site" });
    assert.deepEqual(await pending, { kind: "refused", message: SIGN_IN_MESSAGES.network }, "the signed-in read is not acted on");
    // A read that fails after the abandon asks for no second sign-out: the page already signed out (review round 4).
    for (const failing of [(resolve) => resolve({ kind: "unknown" }), (_resolve, reject) => reject(new Error("read failed"))]) {
      let begun;
      const begunRead = new Promise((resolve) => { begun = resolve; });
      let settle;
      const failingRun = createSecondStepRun(async () => new Response(new ReadableStream({ start() {} }), { status: 200 }), {
        ...loaded,
        timeoutMs: 20,
        sessionReader: () => { begun(); return new Promise((resolve, reject) => { settle = () => failing(resolve, reject); }); },
      });
      const sent = failingRun.send(input);
      await begunRead;
      assert.equal(failingRun.abandon(), true);
      settle();
      assert.deepEqual(await sent, { kind: "refused", message: SIGN_IN_MESSAGES.network });
    }
  });

  test("a refusal's headers, or a request that has already settled, never call for a sign-out", async () => {
    const refusedRun = createSecondStepRun(async () => new Response(new ReadableStream({ start() {} }), { status: 401 }), loaded);
    const pending = refusedRun.send(input);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(refusedRun.abandon(), false);
    await pending;
    const settledRun = createSecondStepRun(async () => Response.json({ name: "Ada" }), loaded);
    assert.equal((await settledRun.send(input)).kind, "signedIn");
    assert.equal(settledRun.abandon(), false);
  });
});

describe("wait wording", () => {
  test("words minutes and seconds as set-up does", () => {
    assert.equal(waitWording(1), "1 second");
    assert.equal(waitWording(59.2), "1 minute");
    assert.equal(waitWording(61), "1 minute 1 second");
    assert.equal(waitWording(120), "2 minutes");
    assert.equal(waitWording(0), "a few minutes");
    assert.equal(waitWording(undefined), "a few minutes");
    assert.equal(waitWording("abc"), "a few minutes");
  });
});

function reply(status, body, contentType = "application/json") {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return async () => new Response(text, { status, headers: { "content-type": contentType } });
}

describe("start-up reads", () => {
  test("the set-up state: open, closed, no server or cannot be checked", async () => {
    assert.equal(await readSetupState(reply(200, { state: "open" })), "open");
    assert.equal(await readSetupState(reply(200, { state: "closed" })), "closed");
    assert.equal(await readSetupState(reply(404, "")), "none");
    assert.equal(await readSetupState(reply(200, "<!doctype html>", "text/html")), "none");
    // JSON without the declared state still comes from a server: fail closed (CodeRabbit, PR 11).
    assert.equal(await readSetupState(reply(200, { state: "maybe" })), "unknown");
    assert.equal(await readSetupState(reply(200, {})), "unknown");
    // A field a later release adds does not hide the state (story 1.3 code review).
    assert.equal(await readSetupState(reply(200, { state: "open", users: 0 })), "open");
    assert.equal(await readSetupState(reply(404, refusal("not_found"))), "none");
    assert.equal(await readSetupState(reply(500, "")), "unknown");
    assert.equal(await readSetupState(reply(503, refusal("updating"))), "unknown");
    // Only a server answers in the refusal envelope: fail closed (story 1.3 code review).
    assert.equal(await readSetupState(reply(403, refusal("https_required"))), "unknown");
    assert.equal(await readSetupState(reply(401, refusal("not_signed_in"))), "unknown");
    assert.equal(await readSetupState(reply(429, refusal("signin_wait"))), "unknown");
    assert.equal(await readSetupState(reply(403, "<html>Forbidden</html>", "text/html")), "none");
    // JSON with a failure status other than 404, outside the refusal envelope: still something
    // answered, so it cannot be checked (CodeRabbit, PR 11).
    assert.equal(await readSetupState(reply(403, { message: "Forbidden" })), "unknown");
    assert.equal(await readSetupState(async () => { throw new TypeError("network"); }), "unknown");
    const never = (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    assert.equal(await readSetupState(never, { timeoutMs: 20 }), "unknown");
  });

  test("the session: signed in, signed out, or cannot be checked, never no server (fail closed)", async () => {
    // Story 1.4 (D-5, CAP-9): the account's identifier and role are passed on.
    assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Robin", accountId: "acc-1", role: "administrator", installationName: "Harbourside" })),
      { kind: "signedIn", name: "Robin", accountId: "acc-1", role: "administrator", installationName: "Harbourside" });
    assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Sam", accountId: "acc-2", role: "standard", installationName: "Harbourside" })),
      { kind: "signedIn", name: "Sam", accountId: "acc-2", role: "standard", installationName: "Harbourside" });
    assert.deepEqual(await readSession(reply(200, { signedIn: false, installationName: "Harbourside" })),
      { kind: "signedOut", installationName: "Harbourside" });
    // A field a later story adds is ignored.
    assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Robin", accountId: "acc-1", role: "administrator", installationName: "Harbourside", team: "x" })),
      { kind: "signedIn", name: "Robin", accountId: "acc-1", role: "administrator", installationName: "Harbourside" });
    // Story 1.11, spec 7 (D-16, D-17): a session that must set up two-step verification first says so;
    // any other value is no requirement, and there is then no key at all.
    assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Robin", accountId: "acc-1", role: "standard", installationName: "Harbourside", twoStepSetupRequired: true })),
      { kind: "signedIn", name: "Robin", accountId: "acc-1", role: "standard", installationName: "Harbourside", twoStepSetupRequired: true });
    for (const odd of [false, "true", 1, null]) {
      assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Robin", accountId: "acc-1", role: "standard", installationName: "Harbourside", twoStepSetupRequired: odd })),
        { kind: "signedIn", name: "Robin", accountId: "acc-1", role: "standard", installationName: "Harbourside" });
    }
    // A signed-in reply without the identifier or a known role cannot be checked (review finding 2).
    assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Robin", installationName: "Harbourside" })), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Robin", accountId: "acc-1", installationName: "Harbourside" })), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Robin", accountId: "acc-1", role: "owner", installationName: "Harbourside" })), { kind: "unknown" });
    // The session is read only after the set-up state answered, so a server is there: a 404, a page
    // that is not JSON, a reply of the wrong shape or a 4xx refusal cannot be checked.
    assert.deepEqual(await readSession(reply(404, refusal("not_found"))), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(404, "")), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(200, "<!doctype html>", "text/html")), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(200, { signedIn: "yes" })), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(403, refusal("origin_refused"))), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(429, refusal("signin_wait"))), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(403, { message: "Forbidden" })), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(500, "")), { kind: "unknown" });
    assert.deepEqual(await readSession(reply(503, refusal("updating"))), { kind: "unknown" });
    assert.deepEqual(await readSession(async () => { throw new TypeError("network"); }), { kind: "unknown", noAnswer: true });
    // A connection dropped while the body is read is a failure to answer, not "no server".
    const dropped = async () => new Response(new ReadableStream({ start(controller) { controller.error(new TypeError("dropped")); } }),
      { status: 200, headers: { "content-type": "application/json" } });
    assert.deepEqual(await readSession(dropped), { kind: "unknown" });
    assert.equal(await readSetupState(dropped), "unknown");
    const never = (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    assert.deepEqual(await readSession(never, { timeoutMs: 20 }), { kind: "unknown", noAnswer: true });
  });

  test("the declared session reply is accepted, with any extra field ignored", () => {
    assert.equal(isSessionReply({ signedIn: false, installationName: null }), true);
    assert.equal(isSessionReply({ signedIn: true, name: "Robin", accountId: "acc-1", role: "administrator", installationName: "Harbourside" }), true);
    assert.equal(isSessionReply({ signedIn: true, name: "Robin", accountId: "acc-1", role: "standard", installationName: null }), true);
    // Story 1.4 (review finding 2): signed in needs a string accountId and a known role.
    assert.equal(isSessionReply({ signedIn: true, name: "Robin", installationName: "Harbourside" }), false);
    assert.equal(isSessionReply({ signedIn: true, name: "Robin", accountId: 7, role: "standard", installationName: "Harbourside" }), false);
    assert.equal(isSessionReply({ signedIn: true, name: "Robin", accountId: "acc-1", role: "owner", installationName: "Harbourside" }), false);
    assert.equal(isSessionReply({ signedIn: true, name: "Robin", accountId: "acc-1", installationName: "Harbourside" }), false);
    assert.equal(isSessionReply({ signedIn: true, installationName: "Harbourside" }), false);
    assert.equal(isSessionReply({ signedIn: false, installationName: "x", role: "y" }), true);
    assert.equal(isSessionReply({ signedIn: false }), false);
    assert.equal(isSessionReply({ signedIn: "yes", installationName: null }), false);
    assert.equal(isSessionReply([]), false);
  });
});

describe("the sign-in and sign-out requests (pull request 12)", () => {
  const input = { email: "robin@harbourside.example", password: "a long and correct sign-in passphrase" };
  const headers = { "content-type": "application/json", accept: "application/json", "x-site-survey-design": "1" };
  const replying = (status, body, extraHeaders = {}) => {
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push({ url, init });
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extraHeaders } });
    };
    return { fetcher, sent };
  };
  const never = (_url, init) => new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))));

  // shared/routes.ts uses imports only the bundler and workerd resolve, so here the header load is
  // a stand-in; server-tests/setup-client.test.ts sends the real header.
  const loaded = { loadHeaders: async () => headers };

  test("send the loaded headers and map the reply, the Retry-After header included", async () => {
    const signIn = replying(200, { name: "Robin Example" });
    assert.deepEqual(await submitSignIn(input, signIn.fetcher, loaded), { kind: "signedIn", name: "Robin Example" });
    assert.equal(signIn.sent[0].url, "/api/v1/session/sign-in");
    assert.equal(signIn.sent[0].init.method, "POST");
    assert.deepEqual(signIn.sent[0].init.headers, headers);
    assert.deepEqual(JSON.parse(signIn.sent[0].init.body), input);
    const wait = replying(429, { error: { code: "signin_wait", message: "x" } }, { "retry-after": "60" });
    assert.equal((await submitSignIn(input, wait.fetcher, loaded)).message, "Too many attempts. Wait 1 minute before trying again.");
    const signOut = replying(200, { signedIn: false });
    assert.equal(await requestSignOut(signOut.fetcher, loaded), true);
    assert.equal(signOut.sent[0].url, "/api/v1/session/sign-out");
    assert.equal(await requestSignOut(replying(200, { signedIn: true }).fetcher, loaded), false);
  });

  test("a request with no answer before the deadline is the network message, or an unconfirmed sign-out", async () => {
    assert.deepEqual(await submitSignIn(input, never, { timeoutMs: 20 }), { kind: "refused", message: SIGN_IN_MESSAGES.network });
    assert.equal(await requestSignOut(never, { timeoutMs: 20 }), false);
  });

  test("loading the app's header counts against the deadline: stalled, late or failed, no request is started", async () => {
    let requests = 0;
    const counted = async () => {
      requests += 1;
      return new Response(JSON.stringify({ name: "Robin Example" }), { status: 200 });
    };
    const stalled = () => new Promise(() => {});
    assert.deepEqual(await submitSignIn(input, counted, { timeoutMs: 20, loadHeaders: stalled }), { kind: "refused", message: SIGN_IN_MESSAGES.network });
    assert.equal(await requestSignOut(counted, { timeoutMs: 20, loadHeaders: stalled }), false);
    const late = [];
    const slow = () => {
      const loaded = new Promise((resolve) => setTimeout(() => resolve(headers), 60));
      late.push(loaded.then(() => new Promise((resolve) => setTimeout(resolve, 10))));
      return loaded;
    };
    assert.deepEqual(await submitSignIn(input, counted, { timeoutMs: 20, loadHeaders: slow }), { kind: "refused", message: SIGN_IN_MESSAGES.network });
    assert.equal(await requestSignOut(counted, { timeoutMs: 20, loadHeaders: slow }), false);
    const failing = () => Promise.reject(new Error("chunk failed"));
    assert.deepEqual(await submitSignIn(input, counted, { timeoutMs: 60_000, loadHeaders: failing }), { kind: "refused", message: SIGN_IN_MESSAGES.network });
    assert.equal(await requestSignOut(counted, { timeoutMs: 60_000, loadHeaders: failing }), false);
    await Promise.all(late);
    assert.equal(requests, 0);
    // In time, the request goes out as before.
    assert.deepEqual(await submitSignIn(input, counted, { timeoutMs: 1000, loadHeaders: async () => headers }), { kind: "signedIn", name: "Robin Example" });
    assert.equal(requests, 1);
  });
});

// Story 1.17, spec 8 (D-11, D-16, D-22): "Forgot password" on the sign-in page.
describe("Forgot password: the session read and the request", () => {
  const headers = { "content-type": "application/json", accept: "application/json", "x-site-survey-design": "1" };
  const loaded = { loadHeaders: async () => headers };
  const replying = (status, body) => {
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push({ url, init });
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    };
    return { fetcher, sent };
  };
  const never = (_url, init) => new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))));

  test("the signed-out read carries whether a reset can be sent by email, only when it is a boolean", async () => {
    assert.deepEqual(await readSession(reply(200, { signedIn: false, installationName: "Harbourside", passwordResetByEmail: true })),
      { kind: "signedOut", installationName: "Harbourside", passwordResetByEmail: true });
    assert.deepEqual(await readSession(reply(200, { signedIn: false, installationName: "Harbourside", passwordResetByEmail: false })),
      { kind: "signedOut", installationName: "Harbourside", passwordResetByEmail: false });
    for (const odd of ["true", 1, null]) {
      assert.deepEqual(await readSession(reply(200, { signedIn: false, installationName: "Harbourside", passwordResetByEmail: odd })),
        { kind: "signedOut", installationName: "Harbourside" });
    }
    // A signed-in session has no use for it.
    assert.deepEqual(await readSession(reply(200, { signedIn: true, name: "Robin", accountId: "acc-1", role: "standard", installationName: "Harbourside", passwordResetByEmail: true })),
      { kind: "signedIn", name: "Robin", accountId: "acc-1", role: "standard", installationName: "Harbourside" });
  });

  test("the page's words are the wording file's, word for word", () => {
    assert.deepEqual(FORGOT_MESSAGES, {
      control: "Forgot password",
      withoutEmail: "Ask an administrator for a reset link.",
      heading: "Reset your password",
      lead: "Enter your email. If it has an account here, we will send a link to set a new password.",
      field: "Email",
      send: "Send reset link",
      sending: "Sending…",
      reply: "If that email has an account here, a message with a reset link is on its way. The link works for 1 hour. If nothing arrives in a few minutes, check your spam folder or ask an administrator.",
      failed: "We could not send that request. Check the connection and try again.",
      mayBeReceived: "Your request may have been received. If no message arrives in a few minutes, try again.",
      back: "Back to sign in",
    });
    assert.equal(FORGOT_MESSAGES.withoutEmail, REFUSALS.password_reset_email_off.message);
  });

  test("the reply maps to one of sent, off, field, failed or may have been received, whatever the email", () => {
    const outcome = passwordForgotOutcome;
    assert.deepEqual(outcome(200, {}), { kind: "sent" });
    assert.deepEqual(outcome(409, refusal("password_reset_email_off")), { kind: "off" });
    assert.deepEqual(outcome(400, refusal("invalid_input", { field: "email" })), { kind: "field", field: "email" });
    // A refusal that says the request was not received is the one failure: a limit, a refusal of the origin, an update.
    for (const [status, body] of [[429, refusal("signin_wait")], [403, refusal("origin_refused")], [503, refusal("updating")], [503, refusal("data_newer_than_build")], [503, refusal("update_not_completed")], [400, refusal("invalid_input", { field: "password" })], [404, ""]]) {
      assert.deepEqual(outcome(status, body), { kind: "failed" }, `${status} ${body?.error?.code}`);
    }
    // Not known: the one line that says it may have been received (story 12.1, E01-REQ-22).
    for (const [status, body] of [[500, refusal("may_have_been_saved")], [500, refusal("internal_error")], [502, null], [200, { sent: true }], [200, null]]) {
      assert.deepEqual(outcome(status, body), { kind: "mayBeReceived" }, `${status} ${body?.error?.code}`);
    }
  });

  test("it posts the typed email to the forgot route and maps the answer; no answer may have been received", async () => {
    const answered = replying(200, {});
    assert.deepEqual(await requestPasswordReset({ email: "Robin@Harbourside.example" }, answered.fetcher, loaded), { kind: "sent" });
    assert.equal(answered.sent.length, 1);
    assert.equal(answered.sent[0].url, "/api/v1/password/forgot");
    assert.equal(answered.sent[0].init.method, "POST");
    assert.deepEqual(answered.sent[0].init.headers, headers);
    assert.deepEqual(JSON.parse(answered.sent[0].init.body), { email: "Robin@Harbourside.example" });
    assert.deepEqual(await requestPasswordReset({ email: "a@b.example" }, replying(409, refusal("password_reset_email_off")).fetcher, loaded), { kind: "off" });
    assert.deepEqual(await requestPasswordReset({ email: "a@b.example" }, never, { ...loaded, timeoutMs: 20 }), { kind: "mayBeReceived" });
    assert.deepEqual(await requestPasswordReset({ email: "a@b.example" }, async () => { throw new TypeError("network"); }, loaded), { kind: "mayBeReceived" });
  });
});

describe("leaving a second step (SCRUM-293)", () => {
  const loaded = { loadHeaders: async () => ({}) };

  test("a run is 32 hex digits and new each time", () => {
    const runs = new Set(Array.from({ length: 20 }, newSignInRun));
    assert.equal(runs.size, 20);
    for (const run of runs) assert.match(run, /^[0-9a-f]{32}$/);
  });

  test("sends the run to the leave route and answers whether it had made a session, or null when not confirmed", async () => {
    let sent;
    const answer = (reply) => async (url, init) => { sent = [url, init.body]; return reply; };
    assert.equal(await requestLeaveSignIn("ab", answer(Response.json({ sessionEnded: true })), loaded), true);
    assert.deepEqual(sent, ["/api/v1/session/leave-sign-in", '{"run":"ab"}']);
    assert.equal(await requestLeaveSignIn("ab", answer(Response.json({ sessionEnded: false })), loaded), false);
    assert.equal(await requestLeaveSignIn("ab", answer(Response.json({ signedIn: false })), loaded), null);
    assert.equal(await requestLeaveSignIn("ab", answer(Response.json({ sessionEnded: true }, { status: 503 })), loaded), null);
    assert.equal(await requestLeaveSignIn("ab", async () => { throw new TypeError("offline"); }, loaded), null);
  });
});

// Version 6 story 2.3 (INV-1): the dialog hears of every sign-in that may have made a session.
describe("a sign-in that may have made a session", () => {
  const loadHeaders = async () => ({});
  const reply = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const heard = async (fetcher) => {
    let times = 0;
    await submitSignIn({ email: "r@example.com", password: "p" }, fetcher, { loadHeaders, timeoutMs: 20, onUnsure: () => { times += 1; } });
    return times;
  };

  test("is told of once: no answer, a success, or a refusal that is not the server's own; not of one of its own, nor of a second step asked for", async () => {
    assert.equal(await heard(() => new Promise(() => {})), 1);
    assert.equal(await heard(reply(200, { name: "Robin" })), 0);
    assert.equal(await heard(reply(200, { unknown: true })), 1);
    assert.equal(await heard(reply(502, {})), 1);
    assert.equal(await heard(reply(500, { error: { code: "internal_error" } })), 1);
    assert.equal(await heard(reply(401, { error: { code: "signin_failed", message: "No." } })), 0);
    assert.equal(await heard(reply(200, { secondStep: true })), 0);
  });

  test("is told of as a success begins, before a body that never comes", async () => {
    let told = false;
    const stalled = async () => ({ status: 200, ok: true, headers: new Headers(), json: () => new Promise(() => {}), text: () => new Promise(() => {}) });
    const sent = submitSignIn({ email: "r@example.com", password: "p" }, stalled, { loadHeaders, timeoutMs: 200, onBegun: () => { told = true; } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(told, true);
    await sent;
  });

  test("a second step says so as its success begins, and not of a wrong code", async () => {
    for (const [status, times] of [[200, 1], [401, 0]]) {
      let begun = 0;
      const run = createSecondStepRun(reply(status, status === 200 ? { name: "Robin" } : { error: { code: "second_step_code_wrong" } }), { loadHeaders, onBegun: () => { begun += 1; } });
      await run.send({ method: "code", code: "123456" });
      assert.equal(begun, times);
    }
  });
});
