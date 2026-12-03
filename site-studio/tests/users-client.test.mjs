// The Users page's client (story 1.10, spec 4; D-2 to D-5, D-18, D-20; wording.md): the Users read's
// reply mapped to what the page shows, the read itself (a GET without the app's header, under one
// deadline), and the table's cell wording. The shared reply schema (spec 1's, tested there) is
// replaced here by a stand-in, as shared/accounts.ts cannot be loaded under `node --test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  USERS_MESSAGES,
  USERS_URL,
  invitedText,
  lastSignInText,
  projectsText,
  readUsers,
  roleText,
  twoStepText,
  usersOutcome,
} from "../src/admin/usersClient.js";

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code].message, ...extra } });

/** A stand-in for a zod schema: accepts what `accepts` says, answering the value unchanged. */
const schema = (accepts) => ({ safeParse: (value) => (accepts(value) ? { success: true, data: value } : { success: false }) });
const USERS = schema((value) => value !== null && typeof value === "object" && Array.isArray(value.accounts) && Array.isArray(value.invitations));
const RULES = { accountsReply: USERS };
const loadRules = async () => RULES;

const ACCOUNT = {
  id: "u1", name: "Ada Admin", email: "ada@example.test", role: "administrator", active: true, version: 3,
  twoStep: true, lastSignedInAt: "2026-12-03T09:05:00.000Z", projectCount: 0,
};
const INVITATION = { email: "ivy@example.test", name: "Ivy Invitee", role: "standard", expiresAt: "2026-12-10T09:05:00.000Z", invitedBy: "Ada Admin", projectCount: 1 };
const BODY = { accounts: [ACCOUNT], invitations: [INVITATION], activeAdministrators: 1, accountsTruncated: false, invitationsTruncated: true };

const reply = (status, body) => ({ status, text: async () => JSON.stringify(body) });

describe("the wording", () => {
  test("is wording.md's, word for word", () => {
    assert.equal(USERS_MESSAGES.menuItem, "Administration");
    assert.equal(USERS_MESSAGES.heading, "Administration");
    assert.equal(USERS_MESSAGES.usersItem, "Users");
    assert.equal(USERS_MESSAGES.usersHeading, "Users");
    assert.equal(USERS_MESSAGES.standardOnly, "Only an administrator can open Administration.");
    assert.equal(USERS_MESSAGES.toProjects, "Go to Projects");
    assert.equal(USERS_MESSAGES.loadFailed, "Users could not be loaded. Check the connection and try again.");
    assert.equal(USERS_MESSAGES.tryAgain, "Try again");
    assert.equal(USERS_MESSAGES.caption, "People on this installation");
    assert.deepEqual(USERS_MESSAGES.columns, ["Name", "Email", "Role", "State", "Two-step verification", "Projects", "Last sign-in"]);
    assert.equal(USERS_MESSAGES.active, "Active");
    assert.equal(USERS_MESSAGES.deactivated, "Deactivated");
    assert.equal(USERS_MESSAGES.never, "Never");
    assert.equal(USERS_MESSAGES.accountsCapped, "Only the first 2,000 people, by name, are shown.");
    assert.equal(USERS_MESSAGES.invitationsCapped, "Only the first 2,000 invitations, by email, are shown.");
  });

  test("the role as its chip says it", () => {
    assert.equal(roleText("administrator"), "Administrator");
    assert.equal(roleText("standard"), "Standard user");
  });

  test("two-step: On or Off", () => {
    assert.equal(twoStepText(true), "On");
    assert.equal(twoStepText(false), "Off");
  });

  test("projects: All projects for an administrator, whatever the count; otherwise the count (D-5)", () => {
    assert.equal(projectsText("administrator", 0), "All projects");
    assert.equal(projectsText("administrator", 3), "All projects");
    assert.equal(projectsText("standard", 0), "None");
    assert.equal(projectsText("standard", 1), "1 project");
    assert.equal(projectsText("standard", 2), "2 projects");
    assert.equal(projectsText("standard", 2000), "2,000 projects");
  });

  test("an invitation's state: Invited with its expiry's date in the viewer's time zone", () => {
    assert.equal(invitedText("2026-12-10T09:05:00.000Z", "UTC"), "Invited, expires 10 December 2026");
    assert.equal(invitedText("2026-12-10T23:30:00.000Z", "Pacific/Auckland"), "Invited, expires 11 December 2026");
  });

  test("last sign-in: the date and a short time in the viewer's time zone, as My account's session list; Never when there is none (D-3)", () => {
    assert.equal(lastSignInText("2026-12-03T09:05:00.000Z", "UTC"), "3 December 2026, 09:05");
    assert.equal(lastSignInText("2026-12-03T09:05:00.000Z", "Pacific/Auckland"), "3 December 2026, 22:05");
    assert.equal(lastSignInText(null, "UTC"), "Never");
  });
});

describe("the Users read's reply", () => {
  test("a declared reply answers both lists, the administrators' count and both caps", () => {
    assert.deepEqual(usersOutcome(200, BODY, USERS), {
      kind: "users", accounts: [ACCOUNT], invitations: [INVITATION], activeAdministrators: 1, accountsTruncated: false, invitationsTruncated: true,
    });
  });

  test("a reply that is not the declared one is a failure", () => {
    assert.deepEqual(usersOutcome(200, { accounts: "none" }, USERS), { kind: "failed" });
    assert.deepEqual(usersOutcome(200, null, USERS), { kind: "failed" });
  });

  test("not_signed_in and access_changed are a lost session, each with its own message", () => {
    assert.deepEqual(usersOutcome(401, refusal("not_signed_in"), USERS), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(usersOutcome(403, refusal("access_changed"), USERS), { kind: "signedOut", message: REFUSALS.access_changed.message });
    // The code's message when the reply carries none.
    assert.deepEqual(usersOutcome(403, { error: { code: "access_changed" } }, USERS), { kind: "signedOut", message: REFUSALS.access_changed.message });
  });

  test("administrator_only: the standard user's text in place of the table (D-18)", () => {
    assert.deepEqual(usersOutcome(403, refusal("administrator_only"), USERS), { kind: "adminOnly" });
  });

  test("account_changed: the session is read (D-18)", () => {
    assert.deepEqual(usersOutcome(409, refusal("account_changed"), USERS), { kind: "accountChanged" });
  });

  test("a 5xx, internal_error, updating, an unknown code or a body that is not JSON is a failure", () => {
    assert.deepEqual(usersOutcome(500, refusal("internal_error"), USERS), { kind: "failed" });
    assert.deepEqual(usersOutcome(503, refusal("updating"), USERS), { kind: "failed" });
    assert.deepEqual(usersOutcome(502, null, USERS), { kind: "failed" });
    assert.deepEqual(usersOutcome(400, { error: { code: "no_such_code", message: "x" } }, USERS), { kind: "failed" });
    assert.deepEqual(usersOutcome(400, null, USERS), { kind: "failed" });
    // A 5xx carrying a known refusal is still a failure.
    assert.deepEqual(usersOutcome(500, refusal("administrator_only"), USERS), { kind: "failed" });
  });

  test("any other known refusal is refused, with its message", () => {
    assert.deepEqual(usersOutcome(403, refusal("origin_refused"), USERS), { kind: "refused", message: REFUSALS.origin_refused.message });
    assert.deepEqual(usersOutcome(400, refusal("invalid_input"), USERS), { kind: "refused", message: REFUSALS.invalid_input.message });
  });
});

describe("the Users read", () => {
  test("one GET of the read's address, without the app's header, answering the mapped reply", async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, BODY); };
    const outcome = await readUsers({ fetcher, loadRules });
    assert.equal(outcome.kind, "users");
    assert.equal(calls.length, 1);
    assert.equal(USERS_URL, "/api/v1/accounts");
    assert.equal(calls[0].url, USERS_URL);
    assert.equal(calls[0].init.method ?? "GET", "GET");
    assert.deepEqual(calls[0].init.headers, { accept: "application/json" });
    assert.equal(calls[0].init.credentials, "same-origin");
    assert.equal(calls[0].init.cache, "no-store");
    assert.equal(calls[0].init.body, undefined);
  });

  test("a refusal is mapped as usersOutcome maps it", async () => {
    const outcome = await readUsers({ fetcher: async () => reply(403, refusal("administrator_only")), loadRules });
    assert.deepEqual(outcome, { kind: "adminOnly" });
  });

  test("a failure to send, a body cut off, or rules that cannot be loaded is no answer", async () => {
    assert.deepEqual(await readUsers({ fetcher: async () => { throw new TypeError("network"); }, loadRules }), { kind: "noAnswer" });
    const cut = { status: 200, text: async () => { throw new TypeError("reset"); } };
    assert.deepEqual(await readUsers({ fetcher: async () => cut, loadRules }), { kind: "noAnswer" });
    assert.deepEqual(await readUsers({ fetcher: async () => reply(200, BODY), loadRules: async () => { throw new Error("chunk"); } }), { kind: "noAnswer" });
  });

  test("past the deadline the request is abandoned and the read is no answer", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readUsers({ fetcher, loadRules, timeoutMs: 20 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });
});
