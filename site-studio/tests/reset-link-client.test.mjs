// The reset page's talk with the server (story 1.11, spec 4; D-4, D-7, D-8; wording.md): reading a
// reset link and using it, each mapped to what the page shows. The page's flows run in
// browser-tests/reset-page.spec.mjs.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  RESET_MESSAGES,
  RESET_READ_TIMEOUT_MS,
  RESET_USE_TIMEOUT_MS,
  readResetLink,
  resetReadOutcome,
  resetUseOutcome,
  submitResetUse,
} from "../src/admin/resetLinkClient.js";

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code]?.message ?? "x", ...extra } });
const LINK = { issuerName: "Robin Example", installationName: "Harbourside", email: "sam@harbourside.example", name: "Sam" };
const SECRET = "A".repeat(43);
const headers = async () => ({ "content-type": "application/json" });
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("the page's texts are wording.md's", () => {
  assert.equal(RESET_MESSAGES.unusable, REFUSALS.reset_link_unusable.message);
  assert.equal(RESET_MESSAGES.cancelled, REFUSALS.reset_link_cancelled.message);
  assert.equal(RESET_MESSAGES.busy, REFUSALS.signin_busy.message);
  assert.equal(RESET_MESSAGES.noAnswer,
    "The password may have been changed. Try signing in with the new one; if it does not work, ask an administrator for a new link.");
  assert.equal(RESET_MESSAGES.reopen, "Open the reset link again to continue.");
  assert.equal(RESET_MESSAGES.updating, "Site Survey Design is updating. Try this reset link again in a moment.");
  assert.equal(RESET_MESSAGES.cannotCheckHeading, "Reset link");
  assert.equal(RESET_MESSAGES.cannotCheck, "We could not check this reset link. Check the connection and try again.");
  assert.equal(RESET_MESSAGES.revokesTokens, "Using it revokes the account's access tokens.");
  assert.equal(RESET_MESSAGES.success, "Your password was changed, every session of this account has ended and its access tokens were revoked. Sign in with your new password.");
  assert.equal(RESET_READ_TIMEOUT_MS, 10000);
  assert.equal(RESET_USE_TIMEOUT_MS, 30000);
});

describe("reading a reset link", () => {
  test("a reply of the declared shape gives the link's details", () => {
    assert.deepEqual(resetReadOutcome(200, LINK), { kind: "link", link: LINK });
    assert.deepEqual(resetReadOutcome(200, { ...LINK, extra: 1 }), { kind: "link", link: LINK });
  });

  test("an emailed link's reply, with a null issuer, gives the link's details (story 1.17, D-9)", () => {
    assert.deepEqual(resetReadOutcome(200, { ...LINK, issuerName: null }), { kind: "link", link: { ...LINK, issuerName: null } });
  });

  test("an issuer that is missing, or neither a string nor null, cannot be checked; no other field may be null", () => {
    const { issuerName: _issuerName, ...without } = LINK;
    assert.deepEqual(resetReadOutcome(200, without), { kind: "unknown" });
    for (const issuerName of [undefined, 0, false, {}, []]) assert.deepEqual(resetReadOutcome(200, { ...LINK, issuerName }), { kind: "unknown" });
    for (const key of ["installationName", "email", "name"]) assert.deepEqual(resetReadOutcome(200, { ...LINK, issuerName: null, [key]: null }), { kind: "unknown" }, key);
  });

  test("a reply of any other shape cannot be checked", () => {
    assert.deepEqual(resetReadOutcome(200, null), { kind: "unknown" });
    assert.deepEqual(resetReadOutcome(200, { ...LINK, email: 3 }), { kind: "unknown" });
    assert.deepEqual(resetReadOutcome(200, []), { kind: "unknown" });
  });

  test("an unusable link and a cancelled link each give their refusal's message (D-8)", () => {
    assert.deepEqual(resetReadOutcome(410, refusal("reset_link_unusable")), { kind: "refused", message: RESET_MESSAGES.unusable });
    assert.deepEqual(resetReadOutcome(410, refusal("reset_link_cancelled")), { kind: "refused", message: RESET_MESSAGES.cancelled });
    // A secret the input schema refuses is a link that does not work either.
    assert.deepEqual(resetReadOutcome(400, refusal("invalid_input", { field: "secret" })), { kind: "refused", message: RESET_MESSAGES.unusable });
  });

  test("updating says so; anything else cannot be checked", () => {
    assert.deepEqual(resetReadOutcome(503, refusal("updating")), { kind: "updating" });
    assert.deepEqual(resetReadOutcome(500, refusal("internal_error")), { kind: "unknown" });
    assert.deepEqual(resetReadOutcome(403, refusal("origin_refused")), { kind: "unknown" });
    assert.deepEqual(resetReadOutcome(502, null), { kind: "unknown" });
  });

  test("sends the secret only in a JSON body to the read route, with the app's headers", async () => {
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push({ url, method: init.method, headers: init.headers, body: JSON.parse(init.body) });
      return json(200, LINK);
    };
    const outcome = await readResetLink(SECRET, fetcher, { loadHeaders: async () => ({ "content-type": "application/json", "x-site-survey-design": "1" }) });
    assert.deepEqual(outcome, { kind: "link", link: LINK });
    assert.deepEqual(sent, [{ url: "/api/v1/reset-links/read", method: "POST", headers: { "content-type": "application/json", "x-site-survey-design": "1" }, body: { secret: SECRET } }]);
  });

  test("no answer within the deadline cannot be checked", async () => {
    const fetcher = (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
    assert.deepEqual(await readResetLink(SECRET, fetcher, { timeoutMs: 5, loadHeaders: headers }), { kind: "unknown" });
    assert.deepEqual(await readResetLink(SECRET, async () => { throw new TypeError("offline"); }, { loadHeaders: headers }), { kind: "unknown" });
  });
});

test("too many attempts gives the wait, read or used, and settles that nothing was changed (SCRUM-322)", () => {
  const minute = { kind: "wait", message: "Too many attempts. Wait 1 minute before trying again." };
  assert.deepEqual(resetReadOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 })), minute);
  assert.deepEqual(resetUseOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 })), minute);
  assert.deepEqual(resetUseOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 }), { afterNoAnswer: true }), minute);
  assert.equal(resetReadOutcome(429, refusal("signin_wait")).message, "Too many attempts. Wait a few minutes before trying again.");
});

describe("using a reset link", () => {
  test("the declared empty reply is done", () => {
    assert.deepEqual(resetUseOutcome(200, {}), { kind: "done" });
  });

  test("an unusable or cancelled link gives its refusal's message (D-8)", () => {
    assert.deepEqual(resetUseOutcome(410, refusal("reset_link_unusable")), { kind: "refused", message: RESET_MESSAGES.unusable });
    assert.deepEqual(resetUseOutcome(410, refusal("reset_link_cancelled")), { kind: "refused", message: RESET_MESSAGES.cancelled });
    assert.deepEqual(resetUseOutcome(400, refusal("invalid_input", { field: "secret" })), { kind: "refused", message: RESET_MESSAGES.unusable });
  });

  test("a full hash queue is busy; a refused password names the field", () => {
    assert.deepEqual(resetUseOutcome(503, refusal("signin_busy")), { kind: "busy" });
    assert.deepEqual(resetUseOutcome(400, refusal("invalid_input", { field: "password" })), { kind: "field", field: "password" });
  });

  test("updating says so, as nothing was changed", () => {
    assert.deepEqual(resetUseOutcome(503, refusal("updating")), { kind: "updating" });
  });

  test("a password too easy to guess names the field and says why (story 12.2), after no answer too", () => {
    for (const afterNoAnswer of [false, true]) {
      assert.deepEqual(resetUseOutcome(400, refusal("password_too_common", { field: "password" }), { afterNoAnswer }), { kind: "field", field: "password", tooCommon: true });
    }
  });

  test("any other reply may have changed the password: the no-answer line", () => {
    assert.deepEqual(resetUseOutcome(500, refusal("may_have_been_saved")), { kind: "noAnswer" });
    assert.deepEqual(resetUseOutcome(500, refusal("internal_error")), { kind: "noAnswer" });
    assert.deepEqual(resetUseOutcome(200, { unexpected: true }), { kind: "noAnswer" });
    assert.deepEqual(resetUseOutcome(200, null), { kind: "noAnswer" });
    assert.deepEqual(resetUseOutcome(400, refusal("invalid_input", { field: "other" })), { kind: "noAnswer" });
  });

  test("after a use that was not settled, a link that no longer works may be used up by it; a cancelled one is still cancelled (story 12.1, E01-REQ-12)", async () => {
    const after = { afterNoAnswer: true };
    assert.deepEqual(resetUseOutcome(410, refusal("reset_link_unusable"), after), { kind: "mayHaveChanged" });
    assert.deepEqual(resetUseOutcome(410, refusal("reset_link_cancelled"), after), { kind: "refused", message: RESET_MESSAGES.cancelled });
    assert.deepEqual(resetUseOutcome(503, refusal("updating"), after), { kind: "updating" });
    assert.deepEqual(resetUseOutcome(200, {}, after), { kind: "done" });
    // The page's flag reaches the mapping and is not sent.
    const sent = [];
    const used = async (_url, init) => { sent.push(JSON.parse(init.body)); return json(410, refusal("reset_link_unusable")); };
    const input = { secret: SECRET, password: "a generated test passphrase" };
    assert.deepEqual(await submitResetUse({ ...input, ...after }, used, { loadHeaders: headers }), { kind: "mayHaveChanged" });
    assert.deepEqual(sent, [input]);
  });

  test("sends the secret and the password as typed in one JSON body to the use route", async () => {
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push({ url, method: init.method, body: JSON.parse(init.body) });
      return json(200, {});
    };
    const input = { secret: SECRET, password: "a generated test passphrase" };
    assert.deepEqual(await submitResetUse(input, fetcher, { loadHeaders: headers }), { kind: "done" });
    assert.deepEqual(sent, [{ url: "/api/v1/reset-links/use", method: "POST", body: input }]);
  });

  test("no answer (aborted, failed or past the deadline) gives the no-answer line", async () => {
    assert.deepEqual(await submitResetUse({ secret: SECRET, password: "p" }, async () => { throw new TypeError("aborted"); }, { loadHeaders: headers }), { kind: "noAnswer" });
    const stalled = (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
    assert.deepEqual(await submitResetUse({ secret: SECRET, password: "p" }, stalled, { timeoutMs: 5, loadHeaders: headers }), { kind: "noAnswer" });
  });
});
