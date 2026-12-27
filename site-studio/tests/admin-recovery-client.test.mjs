// The recovery page's talk with the server (story 1.13, spec 4; D-9, D-10, D-11; wording.md):
// reading an administrator recovery code and using it, each mapped to what the page shows. The
// page's flows run in browser-tests/recover.spec.mjs. Every code here is made up for the test
// (a repeated letter, never one the command printed).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  ADMIN_RECOVERY_MESSAGES,
  ADMIN_RECOVERY_READ_TIMEOUT_MS,
  ADMIN_RECOVERY_USE_TIMEOUT_MS,
  adminRecoveryReadOutcome,
  adminRecoveryUseOutcome,
  isEmptyAdminRecoveryCode,
  readAdminRecovery,
  submitAdminRecoveryUse,
} from "../src/admin/adminRecoveryClient.js";

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code]?.message ?? "x", ...extra } });
const ACCOUNT = { name: "Robin Example", email: "robin@harbourside.example", installationName: "Harbourside", expiresAt: "2026-12-08T15:04:05.000Z" };
const CODE = "AAAA-BBBB-CCCC-DDDD-EEEE-FFFF";
const PASSWORD = "a made-up test passphrase";
const headers = async () => ({ "content-type": "application/json" });
const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });

// The refusals that say something about the code itself (wording.md): each shows on the code field.
const CODE_REFUSALS = [
  "admin_recovery_not_issued",
  "admin_recovery_clock",
  "admin_recovery_replaced",
  "admin_recovery_code_wrong",
  "admin_recovery_used",
  "admin_recovery_expired",
  "admin_recovery_account_unusable",
];

const WAIT = (time) => `Too many attempts with an administrator recovery code. Wait ${time} before trying again, or run the recovery command again for a new code.`;

test("the page's texts are wording.md's, word for word", () => {
  const m = ADMIN_RECOVERY_MESSAGES;
  assert.equal(m.title, "Recover administrator access · Site Survey Design");
  assert.equal(m.heading, "Recover administrator access");
  assert.equal(m.lead, "Enter the administrator recovery code printed by the recovery command.");
  assert.equal(m.label, "Administrator recovery code");
  assert.equal(m.hint, "24 letters and digits. Dashes and spaces do not matter.");
  assert.equal(m.empty, "Enter the administrator recovery code.");
  assert.equal(m.shape, "Enter all 24 letters and digits of the administrator recovery code.");
  assert.equal(m.continue, "Continue");
  assert.equal(m.checking, "Checking…");
  assert.equal(m.back, "Use a different code");
  assert.equal(m.doneHeading, "Password changed");
  assert.equal(m.done, "Your password was changed, two-step verification was turned off, every session of this account has ended and its access tokens were revoked. Sign in with your new password.");
  assert.equal(m.signIn, "Sign in");
  assert.equal(m.noAnswerRead, "The installation did not answer. Check your connection and try again.");
  assert.equal(m.noAnswerUse, "The installation did not answer, so your password may or may not have been changed. Try signing in with the new password; if that fails, run the recovery command again for a new code.");
  assert.equal(m.mayHaveChanged, "Your password may already have been changed with this code. Try signing in with the new password.");
  assert.equal(m.signedInElsewhere("Sam Other"), "This browser is still signed in as Sam Other. Sign out of that account first, then sign in with your new password.");
  assert.equal(m.stepTwoLead(ACCOUNT, "8 December 2026, 15:04"),
    "This code resets the password and two-step verification of Robin Example (robin@harbourside.example) on Harbourside, and revokes the account's access tokens. It works until 8 December 2026, 15:04.");
  assert.equal(m.busy, REFUSALS.signin_busy.message);
  assert.equal(m.updating, REFUSALS.updating.message);
  assert.equal(m.wait(90), WAIT("1 minute 30 seconds"));
  assert.equal(ADMIN_RECOVERY_READ_TIMEOUT_MS, 10000);
  assert.equal(ADMIN_RECOVERY_USE_TIMEOUT_MS, 30000);
});

test("the empty-field rule applies after normalising: spaces and dashes only is empty", () => {
  for (const value of ["", " ", "--", " - -\t", "‐− "]) assert.equal(isEmptyAdminRecoveryCode(value), true, JSON.stringify(value));
  for (const value of ["a", " A-", CODE]) assert.equal(isEmptyAdminRecoveryCode(value), false, JSON.stringify(value));
});

describe("reading an administrator recovery code", () => {
  test("a reply of the declared shape gives the account", () => {
    assert.deepEqual(adminRecoveryReadOutcome(200, ACCOUNT), { kind: "account", account: ACCOUNT });
  });

  test("a success of another shape is no answer", () => {
    for (const body of [null, {}, [], { ...ACCOUNT, name: 1 }, { name: "x" }, { ...ACCOUNT, expiresAt: "not a date" }, { ...ACCOUNT, expiresAt: "" }]) {
      assert.deepEqual(adminRecoveryReadOutcome(200, body), { kind: "noAnswer", message: ADMIN_RECOVERY_MESSAGES.noAnswerRead });
    }
  });

  test("every code refusal shows its own message on the code field", () => {
    for (const code of CODE_REFUSALS) {
      assert.deepEqual(adminRecoveryReadOutcome(REFUSALS[code].status, refusal(code)), { kind: "code", message: REFUSALS[code].message }, code);
    }
  });

  test("the wait is worded from Retry-After, or from the body's seconds, else 'a few minutes'", () => {
    assert.deepEqual(adminRecoveryReadOutcome(429, refusal("admin_recovery_wait"), { retryAfter: "120" }), { kind: "code", message: WAIT("2 minutes") });
    assert.deepEqual(adminRecoveryReadOutcome(429, refusal("admin_recovery_wait", { retryAfterSeconds: 45 }), { retryAfter: null }), { kind: "code", message: WAIT("45 seconds") });
    assert.deepEqual(adminRecoveryReadOutcome(429, refusal("admin_recovery_wait")), { kind: "code", message: WAIT("a few minutes") });
  });

  test("a code of the wrong shape asks for all 24 letters and digits", () => {
    assert.deepEqual(adminRecoveryReadOutcome(400, refusal("invalid_input", { field: "code" })), { kind: "code", message: ADMIN_RECOVERY_MESSAGES.shape });
  });

  test("busy and updating are general lines; anything else is no answer", () => {
    assert.deepEqual(adminRecoveryReadOutcome(503, refusal("signin_busy")), { kind: "general", message: ADMIN_RECOVERY_MESSAGES.busy });
    assert.deepEqual(adminRecoveryReadOutcome(503, refusal("updating")), { kind: "general", message: ADMIN_RECOVERY_MESSAGES.updating });
    for (const [status, body] of [[403, refusal("https_required")], [403, refusal("origin_refused")], [500, refusal("internal_error")], [400, refusal("invalid_input", { field: "other" })], [502, null], [404, "x"]]) {
      assert.deepEqual(adminRecoveryReadOutcome(status, body), { kind: "noAnswer", message: ADMIN_RECOVERY_MESSAGES.noAnswerRead });
    }
  });

  test("sends the code in the body only, with the app's headers, and maps the reply", async () => {
    const calls = [];
    const fetcher = async (url, init) => {
      calls.push([url, init]);
      return json(200, ACCOUNT);
    };
    assert.deepEqual(await readAdminRecovery(CODE, fetcher, { loadHeaders: headers }), { kind: "account", account: ACCOUNT });
    assert.equal(calls.length, 1);
    const [url, init] = calls[0];
    assert.equal(url, "/api/v1/admin-recovery/read");
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(init.body), { code: CODE });
  });

  test("the wait read through Retry-After", async () => {
    const fetcher = async () => json(429, refusal("admin_recovery_wait"), { "retry-after": "61" });
    assert.deepEqual(await readAdminRecovery(CODE, fetcher, { loadHeaders: headers }), { kind: "code", message: WAIT("1 minute 1 second") });
  });

  test("no answer (a failed request or the deadline) is the read's no-answer line", async () => {
    const failing = async () => { throw new TypeError("network"); };
    assert.deepEqual(await readAdminRecovery(CODE, failing, { loadHeaders: headers }), { kind: "noAnswer", message: ADMIN_RECOVERY_MESSAGES.noAnswerRead });
    const never = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
    assert.deepEqual(await readAdminRecovery(CODE, never, { loadHeaders: headers, timeoutMs: 5 }), { kind: "noAnswer", message: ADMIN_RECOVERY_MESSAGES.noAnswerRead });
  });
});

describe("using an administrator recovery code", () => {
  test("an empty object is done; any other success is no answer", () => {
    assert.deepEqual(adminRecoveryUseOutcome(200, {}), { kind: "done" });
    for (const body of [null, [], { ok: true }]) {
      assert.deepEqual(adminRecoveryUseOutcome(200, body), { kind: "noAnswer", message: ADMIN_RECOVERY_MESSAGES.noAnswerUse });
    }
  });

  test("every code refusal returns to the code field with its message", () => {
    for (const code of CODE_REFUSALS) {
      assert.deepEqual(adminRecoveryUseOutcome(REFUSALS[code].status, refusal(code)), { kind: "code", message: REFUSALS[code].message }, code);
    }
    assert.deepEqual(adminRecoveryUseOutcome(429, refusal("admin_recovery_wait"), { retryAfter: "30" }), { kind: "code", message: WAIT("30 seconds") });
    assert.deepEqual(adminRecoveryUseOutcome(400, refusal("invalid_input", { field: "code" })), { kind: "code", message: ADMIN_RECOVERY_MESSAGES.shape });
  });

  test("after no answer on the use, 'used', 'not issued' or 'replaced' says the password may already have been changed", () => {
    assert.deepEqual(adminRecoveryUseOutcome(410, refusal("admin_recovery_used"), { afterNoAnswer: true }), { kind: "mayHaveChanged", message: ADMIN_RECOVERY_MESSAGES.mayHaveChanged });
    // The server answers a used current code "not issued" (D-4): the case that matters (ruling of 2026-12-08).
    assert.deepEqual(adminRecoveryUseOutcome(409, refusal("admin_recovery_not_issued"), { afterNoAnswer: true }), { kind: "mayHaveChanged", message: ADMIN_RECOVERY_MESSAGES.mayHaveChanged });
    // Without a preceding no answer, "not issued" keeps its own line on the code field.
    assert.deepEqual(adminRecoveryUseOutcome(409, refusal("admin_recovery_not_issued")), { kind: "code", message: REFUSALS.admin_recovery_not_issued.message });
    // A Worker copy still holding an older code answers "replaced" whether or not the lost use changed the password (whole-story review #6).
    assert.deepEqual(adminRecoveryUseOutcome(409, refusal("admin_recovery_replaced"), { afterNoAnswer: true }), { kind: "mayHaveChanged", message: ADMIN_RECOVERY_MESSAGES.mayHaveChanged });
    assert.deepEqual(adminRecoveryUseOutcome(409, refusal("admin_recovery_replaced")), { kind: "code", message: REFUSALS.admin_recovery_replaced.message });
    // Only these three: any other code refusal after no answer still returns to the code field.
    assert.deepEqual(adminRecoveryUseOutcome(410, refusal("admin_recovery_expired"), { afterNoAnswer: true }), { kind: "code", message: REFUSALS.admin_recovery_expired.message });
    assert.deepEqual(adminRecoveryUseOutcome(403, refusal("admin_recovery_code_wrong"), { afterNoAnswer: true }), { kind: "code", message: REFUSALS.admin_recovery_code_wrong.message });
  });

  test("a refused password stays on its field", () => {
    assert.deepEqual(adminRecoveryUseOutcome(400, refusal("invalid_input", { field: "password" })), { kind: "field", field: "password" });
  });

  test("a password too easy to guess stays on its field and says why (story 12.2), after no answer too", () => {
    for (const afterNoAnswer of [false, true]) {
      assert.deepEqual(adminRecoveryUseOutcome(400, refusal("password_too_common", { field: "password" }), { afterNoAnswer }), { kind: "field", field: "password", tooCommon: true });
    }
  });

  test("busy and updating are general lines; anything else is the use's no answer", () => {
    assert.deepEqual(adminRecoveryUseOutcome(503, refusal("signin_busy")), { kind: "general", message: ADMIN_RECOVERY_MESSAGES.busy });
    assert.deepEqual(adminRecoveryUseOutcome(503, refusal("updating")), { kind: "general", message: ADMIN_RECOVERY_MESSAGES.updating });
    for (const [status, body] of [[403, refusal("https_required")], [403, refusal("origin_refused")], [500, refusal("may_have_been_saved")], [500, refusal("internal_error")], [400, refusal("invalid_input", { field: "other" })], [502, null]]) {
      assert.deepEqual(adminRecoveryUseOutcome(status, body), { kind: "noAnswer", message: ADMIN_RECOVERY_MESSAGES.noAnswerUse });
    }
  });

  test("sends the code and the password as typed in the body, and maps the reply", async () => {
    const calls = [];
    const fetcher = async (url, init) => {
      calls.push([url, init]);
      return json(200, {});
    };
    assert.deepEqual(await submitAdminRecoveryUse({ code: CODE, password: PASSWORD }, fetcher, { loadHeaders: headers }), { kind: "done" });
    const [url, init] = calls[0];
    assert.equal(url, "/api/v1/admin-recovery/use");
    assert.deepEqual(JSON.parse(init.body), { code: CODE, password: PASSWORD });
  });

  test("passes afterNoAnswer and Retry-After through", async () => {
    const used = async () => json(410, refusal("admin_recovery_used"));
    assert.deepEqual(await submitAdminRecoveryUse({ code: CODE, password: PASSWORD, afterNoAnswer: true }, used, { loadHeaders: headers }), { kind: "mayHaveChanged", message: ADMIN_RECOVERY_MESSAGES.mayHaveChanged });
    const wait = async () => json(429, refusal("admin_recovery_wait"), { "retry-after": "5" });
    assert.deepEqual(await submitAdminRecoveryUse({ code: CODE, password: PASSWORD }, wait, { loadHeaders: headers }), { kind: "code", message: WAIT("5 seconds") });
  });

  test("no answer is the use's no-answer line", async () => {
    const failing = async () => { throw new TypeError("network"); };
    assert.deepEqual(await submitAdminRecoveryUse({ code: CODE, password: PASSWORD }, failing, { loadHeaders: headers }), { kind: "noAnswer", message: ADMIN_RECOVERY_MESSAGES.noAnswerUse });
  });
});
