// The Users page's client (story 1.10, spec 4; D-2 to D-5, D-18, D-20; wording.md): the Users read's
// reply mapped to what the page shows, the read itself (a GET without the app's header, under one
// deadline), and the table's cell wording. The shared reply schema (spec 1's, tested there) is
// replaced here by a stand-in, as shared/accounts.ts cannot be loaded under `node --test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  ACCOUNT_CHANGE_URLS,
  DETAIL_MESSAGES,
  DETAIL_URL,
  USERS_MESSAGES,
  USERS_URL,
  accountChangeInput,
  changeOutcome,
  detailOutcome,
  emailUnchanged,
  invitedText,
  lastSignInText,
  mergeEntry,
  notSaved,
  projectsText,
  readDetail,
  readUsers,
  roleText,
  SECURITY_CHANGE_URLS,
  SECURITY_MESSAGES,
  linkExpiryText,
  securityChangeInput,
  securityOutcome,
  sendAccountChange,
  sendSecurityChange,
  twoStepLabel,
  twoStepState,
  UNUSED_LINKS_MESSAGES,
  cancelChangeFor,
  cancelLabel,
  cancelLabels,
  waitingText,
  unusedLinks,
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
const INVITATION = { linkId: "I".repeat(22), email: "ivy@example.test", name: "Ivy Invitee", role: "standard", expiresAt: "2026-12-10T09:05:00.000Z", invitedBy: "Ada Admin", projectCount: 1 };
const RESET_LINK = { linkId: "R".repeat(22), userId: "u1", name: "Ada Admin", email: "ada@example.test", issuedBy: "Bo Boss", expiresAt: "2026-12-06T09:05:00.000Z" };
const BODY = {
  accounts: [ACCOUNT], invitations: [INVITATION], resetLinks: [RESET_LINK], activeAdministrators: 1,
  accountsTruncated: false, invitationsTruncated: true, resetLinksTruncated: false,
};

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
    assert.deepEqual(USERS_MESSAGES.columns, ["Name", "Email", "Role", "State", "Two-step verification", "Projects", "Active tokens", "Last sign-in"]);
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

  test("formatters reused per option set keep each zone and each form apart (pull request 21, round 1, finding 5)", () => {
    // Alternating zones and forms: a formatter shared across option sets would answer the wrong one.
    for (let round = 0; round < 2; round += 1) {
      assert.equal(lastSignInText("2026-12-03T23:30:00.000Z", "UTC"), "3 December 2026, 23:30");
      assert.equal(invitedText("2026-12-03T23:30:00.000Z", "UTC"), "Invited, expires 3 December 2026");
      assert.equal(lastSignInText("2026-12-03T23:30:00.000Z", "Pacific/Auckland"), "4 December 2026, 12:30");
      assert.equal(invitedText("2026-12-03T23:30:00.000Z", "Pacific/Auckland"), "Invited, expires 4 December 2026");
    }
  });
});

describe("the Users read's reply", () => {
  test("a declared reply answers the three lists, the administrators' count and the three caps (story 1.11, D-11)", () => {
    assert.deepEqual(usersOutcome(200, BODY, USERS), {
      kind: "users", accounts: [ACCOUNT], invitations: [INVITATION], resetLinks: [RESET_LINK], activeAdministrators: 1,
      accountsTruncated: false, invitationsTruncated: true, resetLinksTruncated: false,
    });
    assert.equal(usersOutcome(200, { ...BODY, resetLinksTruncated: true }, USERS).resetLinksTruncated, true);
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

  test("rules that cannot be loaded abandon the request still out, so no read is left running without a deadline (pull request 24, review round 2)", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readUsers({ fetcher, loadRules: async () => { throw new Error("chunk"); }, timeoutMs: 60_000 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });
});

// Spec 6: a user's detail (D-2, D-10, D-15, D-18, D-19, D-20; wording.md).

const DETAIL = { ...ACCOUNT, role: "standard", projectCount: 1, projects: [{ id: "p1", name: "Alpha", role: "editor" }] };
const DETAIL_SCHEMA = schema((value) => value !== null && typeof value === "object" && typeof value.id === "string" && Array.isArray(value.projects));
const ENTRY = { id: "u1", name: "Ada Renamed", email: "ada@example.test", role: "standard", active: true, version: 4 };
const ENTRY_SCHEMA = schema((value) => value !== null && typeof value === "object" && typeof value.id === "string" && Number.isInteger(value.version) && !("projects" in value));
const DETAIL_RULES = { accountDetailReply: DETAIL_SCHEMA, accountEntry: ENTRY_SCHEMA };
const loadDetailRules = async () => DETAIL_RULES;
const headers = async () => ({ "content-type": "application/json", accept: "application/json", "x-site-survey-design": "1" });

describe("the detail's wording", () => {
  test("is wording.md's, word for word, the confirmations split only between their question and the rest", () => {
    assert.equal(DETAIL_MESSAGES.backToUsers, "Back to Users");
    assert.equal(DETAIL_MESSAGES.loadFailed, "This person's details could not be loaded. Check the connection and try again.");
    assert.deepEqual(DETAIL_MESSAGES.sections, { name: "Name", email: "Email", role: "Installation role", sessions: "Sessions", account: "Account" });
    assert.equal(DETAIL_MESSAGES.saveName, "Save name");
    assert.equal(DETAIL_MESSAGES.changeRole, "Change role");
    assert.equal(DETAIL_MESSAGES.deactivate, "Deactivate");
    assert.equal(DETAIL_MESSAGES.reactivate, "Reactivate");
    assert.equal(DETAIL_MESSAGES.cancel, "Cancel");
    assert.equal(DETAIL_MESSAGES.projects, "Projects:");
    assert.deepEqual(DETAIL_MESSAGES.memberRoles, { editor: "Editor", viewer: "Viewer" });
    assert.deepEqual(DETAIL_MESSAGES.status, {
      rename: "Name saved.",
      role: "Role changed.",
      deactivate: "Deactivated.",
      reactivate: "Reactivated. They can sign in with their password.",
      email: "Email changed. Their sessions have ended.",
      ownEmail: "Email changed. Your sessions have ended.",
      emailDeactivated: "Email changed.",
      signOut: "Signed out everywhere.",
    });
    const toAdministrator = DETAIL_MESSAGES.confirmRole("Bo", "administrator");
    assert.equal(`${toAdministrator.question} ${toAdministrator.detail}`, "Make Bo an administrator? They will be able to open every project and manage every person.");
    assert.equal(toAdministrator.confirm, "Make administrator");
    const toStandard = DETAIL_MESSAGES.confirmRole("Bo", "standard");
    assert.equal(`${toStandard.question} ${toStandard.detail}`, "Make Bo a standard user? They keep only the projects they are a member of, and invitations they sent stop working.");
    assert.equal(toStandard.confirm, "Make standard user");
    const deactivate = DETAIL_MESSAGES.confirmDeactivate("Bo");
    assert.equal(
      `${deactivate.question} ${deactivate.detail}`,
      "Deactivate Bo? They can no longer sign in, every session they have ends now, their access tokens are revoked for good, and invitations they sent stop working. Their name stays on everything they did. You can reactivate them later.",
    );
    assert.equal(deactivate.confirm, "Deactivate");
    assert.equal(DETAIL_MESSAGES.selfDemotion, "This is your account: you lose Administration as soon as you confirm.");
    assert.equal(DETAIL_MESSAGES.selfDeactivate, "This is your account: you are signed out at once and cannot sign in until another administrator reactivates you.");
    assert.equal(DETAIL_MESSAGES.lastAdministrator, "This is the only active administrator. Make another person an administrator first.");
    assert.equal(DETAIL_MESSAGES.accessChanged, "Not saved: access changed.");
    assert.equal(DETAIL_MESSAGES.noAnswer, "Not known whether this was saved: there was no answer from the server. Read this person again before trying once more.");
    assert.equal(DETAIL_MESSAGES.readFirst, "Not sent: this person was read again first. Check what is shown, then try once more.");
    assert.equal(DETAIL_MESSAGES.readAgain, "Read again");
  });

  test("spec 7's text is wording.md's: Email and Sessions, their confirmations and the self sentence (D-15, D-18)", () => {
    assert.equal(DETAIL_MESSAGES.changeEmail, "Change email");
    assert.equal(DETAIL_MESSAGES.signOutEverywhere, "Sign out everywhere");
    assert.equal(DETAIL_MESSAGES.emailUnchanged, "That is already their email. Nothing was sent.");
    const email = DETAIL_MESSAGES.confirmEmail("Bo", true);
    assert.equal(`${email.question} ${email.detail}`, "Change Bo's email? Every session they have ends now, and from now on they sign in with the new email. Their access tokens keep working; revoke them under Access tokens.");
    assert.equal(email.confirm, "Change email");
    const deactivatedEmail = DETAIL_MESSAGES.confirmEmail("Bo", false);
    assert.equal(`${deactivatedEmail.question} ${deactivatedEmail.detail}`, "Change Bo's email? When they are reactivated they sign in with the new email.");
    assert.equal(deactivatedEmail.confirm, "Change email");
    const signOut = DETAIL_MESSAGES.confirmSignOut("Bo");
    assert.equal(`${signOut.question} ${signOut.detail}`, "Sign Bo out everywhere? Every session they have ends now. Their password and two-step verification are unchanged. Their access tokens keep working; revoke them under Access tokens.");
    assert.equal(signOut.confirm, "Sign out everywhere");
    assert.equal(DETAIL_MESSAGES.selfSignedOut, "This is your account: this browser is signed out too.");
  });

  test("on one's own account the same lines speak of you, and another person's do not (SCRUM-296, SCRUM-308)", () => {
    assert.equal(DETAIL_MESSAGES.ownEmailUnchanged, "That is already your email. Nothing was sent.");
    assert.equal(DETAIL_MESSAGES.confirmEmail("Bo", true, true).detail, "Every session you have ends now, and from now on you sign in with the new email. Your access tokens keep working; revoke them under Access tokens.");
    assert.equal(DETAIL_MESSAGES.confirmSignOut("Bo", true).detail, "Every session you have ends now. Your password and two-step verification are unchanged. Your access tokens keep working; revoke them under Access tokens.");
    const demotion = DETAIL_MESSAGES.confirmRole("Bo", "standard", [], true);
    assert.equal(demotion.detail, "You keep only the projects you are a member of, and invitations you sent stop working.");
    assert.equal(demotion.kept, "You are not a member of any project, so you will see none until added.");
    const projects = Array.from({ length: 12 }, (_, index) => ({ id: `p${index}`, name: `P${index}`, role: "editor" }));
    assert.match(DETAIL_MESSAGES.confirmRole("Bo", "standard", projects, true).kept, /^You will keep: P0 \(Editor\), .* and 2 more\.$/);
    assert.match(DETAIL_MESSAGES.confirmRole("Bo", "standard", projects).kept, /^They will keep: P0 \(Editor\), .* and 2 more\.$/);
    assert.equal(DETAIL_MESSAGES.confirmDeactivate("Bo", true).detail, "You can no longer sign in, every session you have ends now, your access tokens are revoked for good, and invitations you sent stop working. Your name stays on everything you did.");
    assert.equal(SECURITY_MESSAGES.confirmRequire("Bo", true).detail, "If you have not set it up, you must do so before anything else, from your next request.");
    assert.equal(SECURITY_MESSAGES.tokens.ownAllProjects, "All of your projects");
  });

  test("an email equal to the stored one after trimming and lower case is unchanged (D-18)", () => {
    assert.equal(emailUnchanged("  Ada@Example.TEST ", "ada@example.test"), true);
    assert.equal(emailUnchanged("ada@example.test", "ada@example.test"), true);
    assert.equal(emailUnchanged("ada2@example.test", "ada@example.test"), false);
    assert.equal(emailUnchanged("", "ada@example.test"), false);
  });

  test("a refused change's line is \"Not saved: \" and the reason", () => {
    assert.equal(notSaved(REFUSALS.account_changed.message), `Not saved: ${REFUSALS.account_changed.message}`);
  });

  test("the last administrator's reason is last_administrator's first two sentences (D-19)", () => {
    assert.ok(REFUSALS.last_administrator.message.startsWith(DETAIL_MESSAGES.lastAdministrator));
  });
});

// Story 1.12, spec 4: an administrator's memberships and the demotion step's kept projects (D-10,
// Kevin's; story 1.12's wording.md, "A user's detail").
describe("story 1.12: an administrator's memberships in the detail (D-10)", () => {
  const memberships = (count) => Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`, name: `Project ${String(index + 1).padStart(2, "0")}`, role: index % 2 === 0 ? "editor" : "viewer",
  }));

  test("the administrator's lines are wording.md's, word for word", () => {
    assert.equal(`${DETAIL_MESSAGES.projects} ${DETAIL_MESSAGES.allProjectsAdministrator}`, "Projects: All projects, as an administrator.");
    assert.equal(DETAIL_MESSAGES.memberOf, "Member of:");
    assert.equal(DETAIL_MESSAGES.memberOfNone, "Member of: no project.");
  });

  test("the demotion step keeps its text, and adds the kept projects as its own paragraph, each with its role", () => {
    const step = DETAIL_MESSAGES.confirmRole("Bo", "standard", [
      { id: "a", name: "Alpha", role: "editor" },
      { id: "b", name: "Beta", role: "viewer" },
    ]);
    assert.equal(`${step.question} ${step.detail}`, "Make Bo a standard user? They keep only the projects they are a member of, and invitations they sent stop working.");
    assert.equal(step.confirm, "Make standard user");
    assert.equal(step.kept, "They will keep: Alpha (Editor), Beta (Viewer).");
  });

  test("with no membership, the step says they will see none until added", () => {
    assert.equal(DETAIL_MESSAGES.confirmRole("Bo", "standard", []).kept, "They are not a member of any project, so they will see none until added.");
  });

  test("more than ten: the first ten named, then \"and ‹n› more\"", () => {
    const kept = DETAIL_MESSAGES.confirmRole("Bo", "standard", memberships(12)).kept;
    const named = memberships(10).map((project) => `${project.name} (${project.role === "editor" ? "Editor" : "Viewer"})`).join(", ");
    assert.equal(kept, `They will keep: ${named} and 2 more.`);
    assert.ok(!kept.includes("Project 11"));
    assert.equal(DETAIL_MESSAGES.confirmRole("Bo", "standard", memberships(10)).kept, `They will keep: ${named}.`);
  });

  test("a promotion, or a step built without the memberships, has no kept paragraph", () => {
    assert.equal(DETAIL_MESSAGES.confirmRole("Bo", "administrator", memberships(2)).kept, undefined);
    assert.equal(DETAIL_MESSAGES.confirmRole("Bo", "standard").kept, undefined);
  });
});

describe("the detail read's reply", () => {
  test("a declared reply is the person, memberships included", () => {
    assert.deepEqual(detailOutcome(200, DETAIL, DETAIL_SCHEMA), { kind: "detail", person: DETAIL });
  });

  test("a reply that is not the declared one is a failure", () => {
    assert.deepEqual(detailOutcome(200, { id: "u1" }, DETAIL_SCHEMA), { kind: "failed" });
  });

  test("account_not_found, or an id the input refuses, is an unknown person with account_not_found's message", () => {
    assert.deepEqual(detailOutcome(404, refusal("account_not_found"), DETAIL_SCHEMA), { kind: "notFound", message: REFUSALS.account_not_found.message });
    assert.deepEqual(detailOutcome(400, refusal("invalid_input", { field: "userId" }), DETAIL_SCHEMA), { kind: "notFound", message: REFUSALS.account_not_found.message });
  });

  test("administrator_only, a lost session and account_changed map as the Users read maps them", () => {
    assert.deepEqual(detailOutcome(403, refusal("administrator_only"), DETAIL_SCHEMA), { kind: "adminOnly" });
    assert.deepEqual(detailOutcome(401, refusal("not_signed_in"), DETAIL_SCHEMA), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(detailOutcome(403, refusal("access_changed"), DETAIL_SCHEMA), { kind: "signedOut", message: REFUSALS.access_changed.message });
    assert.deepEqual(detailOutcome(409, refusal("account_changed"), DETAIL_SCHEMA), { kind: "accountChanged" });
  });

  test("a 5xx, updating, another refusal or an unknown code is a failure", () => {
    assert.deepEqual(detailOutcome(500, refusal("internal_error"), DETAIL_SCHEMA), { kind: "failed" });
    assert.deepEqual(detailOutcome(503, refusal("updating"), DETAIL_SCHEMA), { kind: "failed" });
    assert.deepEqual(detailOutcome(403, refusal("origin_refused"), DETAIL_SCHEMA), { kind: "failed" });
    assert.deepEqual(detailOutcome(400, { error: { code: "no_such_code" } }, DETAIL_SCHEMA), { kind: "failed" });
  });
});

describe("the detail read", () => {
  test("one GET of the detail's address with the id as its query, without the app's header", async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, DETAIL); };
    const outcome = await readDetail("u 1/é", { fetcher, loadRules: loadDetailRules });
    assert.deepEqual(outcome, { kind: "detail", person: DETAIL });
    assert.equal(DETAIL_URL, "/api/v1/accounts/detail");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `${DETAIL_URL}?userId=${encodeURIComponent("u 1/é")}`);
    assert.equal(calls[0].init.method ?? "GET", "GET");
    assert.deepEqual(calls[0].init.headers, { accept: "application/json" });
    assert.equal(calls[0].init.credentials, "same-origin");
    assert.equal(calls[0].init.cache, "no-store");
  });

  test("a failure to send or a deadline passed is no answer", async () => {
    assert.deepEqual(await readDetail("u1", { fetcher: async () => { throw new TypeError("network"); }, loadRules: loadDetailRules }), { kind: "noAnswer" });
    const outcome = await readDetail("u1", { fetcher: () => new Promise(() => {}), loadRules: loadDetailRules, timeoutMs: 20 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
  });

  test("rules that cannot be loaded abandon the request still out, so no read is left running without a deadline (pull request 24, review round 2)", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readDetail("u1", { fetcher, loadRules: async () => { throw new Error("chunk"); }, timeoutMs: 60_000 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });
});

describe("a change's reply (D-17, D-18)", () => {
  test("a declared reply is the bare entry", () => {
    assert.deepEqual(changeOutcome(200, ENTRY, ENTRY_SCHEMA), { kind: "changed", entry: ENTRY });
  });

  test("a reply that is not the declared one is a failure, with internal_error's message", () => {
    assert.deepEqual(changeOutcome(200, { name: "x" }, ENTRY_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS.internal_error.message}` });
  });

  test("administrator_only is \"Not saved: access changed.\" (D-17)", () => {
    assert.deepEqual(changeOutcome(403, refusal("administrator_only"), ENTRY_SCHEMA), { kind: "adminOnly", message: "Not saved: access changed." });
  });

  test("user_changed is stale: \"Not saved: \" and its message, to be read again", () => {
    assert.deepEqual(changeOutcome(409, refusal("user_changed"), ENTRY_SCHEMA), { kind: "stale", message: `Not saved: ${REFUSALS.user_changed.message}` });
  });

  test("last_administrator, account_not_found and updating are refused with \"Not saved: \" and their message", () => {
    for (const [status, code] of [[409, "last_administrator"], [404, "account_not_found"], [503, "updating"], [400, "invalid_input"]]) {
      assert.deepEqual(changeOutcome(status, refusal(code), ENTRY_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS[code].message}` }, code);
    }
  });

  test("account_email_taken and account_email_invited are refused on the Email field with \"Not saved: \" and their message (D-11, D-18)", () => {
    for (const code of ["account_email_taken", "account_email_invited"]) {
      assert.deepEqual(changeOutcome(409, refusal(code, { field: "email" }), ENTRY_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS[code].message}`, field: "email" }, code);
      assert.deepEqual(changeOutcome(409, refusal(code), ENTRY_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS[code].message}`, field: "email" }, `${code} without a field`);
    }
    assert.deepEqual(changeOutcome(400, refusal("invalid_input", { field: "email" }), ENTRY_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}`, field: "email" });
    // invalid_input naming the name is refused on the Name field (whole-story review, ruling 9).
    assert.deepEqual(changeOutcome(400, refusal("invalid_input", { field: "name" }), ENTRY_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}`, field: "name" });
    // Any other refusal keeps its own handling, whatever field it names.
    assert.deepEqual(changeOutcome(409, refusal("user_changed", { field: "email" }), ENTRY_SCHEMA), { kind: "stale", message: `Not saved: ${REFUSALS.user_changed.message}` });
    assert.deepEqual(changeOutcome(401, refusal("not_signed_in", { field: "email" }), ENTRY_SCHEMA), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
  });

  test("account_changed brings the session read, with its line", () => {
    assert.deepEqual(changeOutcome(409, refusal("account_changed"), ENTRY_SCHEMA), { kind: "accountChanged", message: `Not saved: ${REFUSALS.account_changed.message}` });
  });

  test("not_signed_in and access_changed are a lost session, each with its own message (story 1.9's D-10)", () => {
    assert.deepEqual(changeOutcome(401, refusal("not_signed_in"), ENTRY_SCHEMA), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(changeOutcome(403, refusal("access_changed"), ENTRY_SCHEMA), { kind: "signedOut", message: REFUSALS.access_changed.message });
  });

  test("a 5xx with no known code, as something between the page and the server answers, is as no answer: the change may have been saved", () => {
    for (const [status, body] of [[502, null], [503, "Not available."], [520, "<html></html>"], [500, { error: { code: "no_such_code", message: "typed text" } }]]) {
      assert.deepEqual(changeOutcome(status, body, ENTRY_SCHEMA), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer }, String(status));
    }
  });

  test("internal_error, which the router also answers after the work is done, is not known whether it was saved", () => {
    assert.deepEqual(changeOutcome(500, refusal("internal_error"), ENTRY_SCHEMA), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer });
    assert.match(DETAIL_MESSAGES.noAnswer, /^Not known whether this was saved: /);
  });

  test("a 4xx with an unknown code or a body that is not JSON is a failure, with internal_error's message", () => {
    assert.deepEqual(changeOutcome(413, null, ENTRY_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS.internal_error.message}` });
    assert.deepEqual(changeOutcome(400, { error: { code: "no_such_code", message: "typed text" } }, ENTRY_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS.internal_error.message}` });
  });
});

describe("sending a change", () => {
  test("each change posts its input as JSON to its route, with the app's header", async () => {
    assert.deepEqual(ACCOUNT_CHANGE_URLS, {
      rename: "/api/v1/accounts/name",
      role: "/api/v1/accounts/role",
      deactivate: "/api/v1/accounts/deactivate",
      reactivate: "/api/v1/accounts/reactivate",
      email: "/api/v1/accounts/email",
      signOut: "/api/v1/accounts/sign-out",
    });
    for (const change of Object.keys(ACCOUNT_CHANGE_URLS)) {
      const calls = [];
      const fetcher = async (url, init) => { calls.push({ url, init }); return { status: 200, text: async () => JSON.stringify(ENTRY), headers: new Map() }; };
      const input = {
        accountId: "me", userId: "u1", version: 3,
        ...(change === "rename" ? { name: "Ada" } : {}), ...(change === "role" ? { role: "administrator" } : {}), ...(change === "email" ? { email: "ada@example.test" } : {}),
      };
      const outcome = await sendAccountChange(change, input, { fetcher, loadHeaders: headers, loadRules: loadDetailRules });
      assert.deepEqual(outcome, { kind: "changed", entry: ENTRY }, change);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, ACCOUNT_CHANGE_URLS[change]);
      assert.equal(calls[0].init.method, "POST");
      // Sign out everywhere sends no version (D-16; its input is strict); every other change does.
      const { version, ...unversioned } = input;
      assert.deepEqual(JSON.parse(calls[0].init.body), change === "signOut" ? unversioned : input, change);
      assert.equal(JSON.parse(calls[0].init.body).version, change === "signOut" ? undefined : version, change);
      assert.equal(calls[0].init.headers["x-site-survey-design"], "1");
    }
  });

  test("a change's input: the email change carries the version (D-12); sign out everywhere drops it (D-16)", () => {
    const input = { accountId: "me", userId: "u1", version: 4 };
    assert.deepEqual(accountChangeInput("email", { ...input, email: "a@b" }), { ...input, email: "a@b" });
    assert.deepEqual(accountChangeInput("signOut", input), { accountId: "me", userId: "u1" });
    assert.deepEqual(accountChangeInput("rename", { ...input, name: "x" }), { ...input, name: "x" });
  });

  test("a refusal is mapped as changeOutcome maps it, and sent once", async () => {
    let sent = 0;
    const fetcher = async () => { sent += 1; return { status: 403, text: async () => JSON.stringify(refusal("administrator_only")), headers: new Map() }; };
    const outcome = await sendAccountChange("rename", { accountId: "me", userId: "u1", name: "x", version: 1 }, { fetcher, loadHeaders: headers, loadRules: loadDetailRules });
    assert.deepEqual(outcome, { kind: "adminOnly", message: "Not saved: access changed." });
    assert.equal(sent, 1);
  });

  test("a hang-up, a deadline passed or rules that cannot be loaded is no answer, never sent again", async () => {
    let sent = 0;
    const hangUp = async () => { sent += 1; throw new TypeError("reset"); };
    assert.deepEqual(await sendAccountChange("rename", { accountId: "me", userId: "u1", name: "x", version: 1 }, { fetcher: hangUp, loadHeaders: headers, loadRules: loadDetailRules }), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer });
    assert.equal(sent, 1);
    const stall = () => new Promise(() => {});
    assert.deepEqual(await sendAccountChange("deactivate", { accountId: "me", userId: "u1", version: 1 }, { fetcher: stall, loadHeaders: headers, loadRules: loadDetailRules, timeoutMs: 20 }), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer });
    const ok = async () => ({ status: 200, text: async () => JSON.stringify(ENTRY), headers: new Map() });
    assert.deepEqual(await sendAccountChange("reactivate", { accountId: "me", userId: "u1", version: 1 }, { fetcher: ok, loadHeaders: headers, loadRules: async () => { throw new Error("chunk"); } }), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer });
  });
});

describe("merging a change's bare entry", () => {
  test("keeps the read's other fields (two-step, last sign-in, projects) and takes the entry's own", () => {
    assert.deepEqual(mergeEntry(DETAIL, ENTRY), { ...DETAIL, ...ENTRY });
    assert.deepEqual(mergeEntry(DETAIL, ENTRY).projects, DETAIL.projects);
    assert.equal(mergeEntry(DETAIL, ENTRY).twoStep, true);
  });

  test("ignores an entry of another person", () => {
    assert.equal(mergeEntry(DETAIL, { ...ENTRY, id: "u2" }), DETAIL);
  });
});

// Story 1.11, spec 5 (D-2, D-3, D-10, D-13, D-15, D-19, D-20, D-28; wording.md "A user's detail" and
// "Users"): the detail's Password and Two-step verification sections, their four changes and the
// table's two-step chip. Every link in these tests is made up; none is a real secret.
const LINK_REPLY = { link: "https://example.test/reset#made-up", expiresAt: "2026-12-06T14:05:00.000Z", linkId: "L".repeat(22), replaced: false };
const CANCEL_REPLY = { cancelledAt: "2026-12-05T14:05:00.000Z" };
const TWO_STEP_DETAIL = { ...DETAIL, twoStep: false, twoStepRequired: true, resetLink: null };
const ENDED_TOKEN = { id: "token-1", name: "Claude on my laptop", state: "revoked", reason: "administrator" };
const isObject = (value) => value !== null && typeof value === "object";
const SECURITY_RULES = {
  accountResetLinkReply: schema((value) => isObject(value) && typeof value.link === "string" && typeof value.replaced === "boolean"),
  linkCancelReply: schema((value) => isObject(value) && typeof value.cancelledAt === "string" && Object.keys(value).length === 1),
  accountDetailReply: schema((value) => isObject(value) && typeof value.id === "string" && Array.isArray(value.projects) && "twoStepRequired" in value),
  accessTokenRevokeReply: schema((value) => isObject(value) && typeof value.entry?.state === "string"),
};
const loadSecurityRules = async () => SECURITY_RULES;
const answer = (status, body) => async () => ({ status, text: async () => JSON.stringify(body), headers: new Map() });
const ALL_INPUT = { accountId: "me", userId: "u1", version: 4, linkId: "L".repeat(22), required: true, tokenId: "token-1" };

describe("spec 5: the detail's Password and Two-step verification wording", () => {
  test("is wording.md's, word for word", () => {
    const T = SECURITY_MESSAGES;
    assert.deepEqual(T.sections, { password: "Password", twoStep: "Two-step verification", tokens: "Access tokens" });
    assert.equal(T.issue, "Issue a reset link");
    assert.equal(T.issueHint, "The current password keeps working until the link is used. The link works once, for 24 hours. Using it revokes their access tokens.");
    assert.equal(T.waiting("6 December 2026, 14:05"), "A reset link is waiting, expires 6 December 2026, 14:05.");
    assert.equal(T.cancelLink, "Cancel");
    assert.equal(T.reactivateFirst, "Reactivate this person to issue a reset link.");
    assert.equal(T.panelHeading("Bo"), "Reset link for Bo");
    assert.equal(T.linkLabel, "Reset link");
    assert.equal(T.copyLink, "Copy link");
    assert.equal(T.copied, "Copied");
    assert.equal(T.copyFailed, "Select the link and copy it.");
    assert.equal(T.expires("6 December 2026, 14:05"), "Expires 6 December 2026, 14:05. Copy it now: it is not shown again.");
    assert.equal(T.ownAccount, "This is your account: change your password or two-step verification in My account.");
    assert.equal(T.required, "Required by an administrator.");
    assert.equal(T.resetTwoStep, "Reset two-step verification");
    assert.equal(T.requireTwoStep, "Require two-step verification");
    assert.equal(T.removeRequirement, "Remove the requirement");
    assert.deepEqual(T.status, {
      issued: "Reset link issued.",
      issuedReplaced: "Reset link issued. The earlier link no longer works.",
      twoStepReset: "Two-step verification reset.",
      required: "Two-step verification required.",
      removed: "Requirement removed.",
      cancelled: "Cancelled. The link no longer works.",
    });
  });

  test("the confirmations are split only between their question and the rest; Reset has its required variant (D-13, D-15, D-20)", () => {
    const reset = SECURITY_MESSAGES.confirmTwoStepReset("Bo", false);
    assert.equal(
      `${reset.question} ${reset.detail}`,
      "Reset Bo's two-step verification? Their authenticator app and recovery codes stop working. They sign in with their password alone and are offered set-up again. Their sessions stay signed in.",
    );
    assert.equal(reset.question, "Reset Bo's two-step verification?");
    assert.equal(reset.confirm, "Reset two-step verification");
    const required = SECURITY_MESSAGES.confirmTwoStepReset("Bo", true);
    assert.equal(
      `${required.question} ${required.detail}`,
      "Reset Bo's two-step verification? Their authenticator app and recovery codes stop working. Two-step verification is required for them, so they must set it up again before doing anything else, from their next request.",
    );
    assert.equal(required.confirm, "Reset two-step verification");
    const require = SECURITY_MESSAGES.confirmRequire("Bo");
    assert.equal(`${require.question} ${require.detail}`, "Require two-step verification for Bo? If they have not set it up, they must do so before anything else, from their next request.");
    assert.equal(require.question, "Require two-step verification for Bo?");
    assert.equal(require.confirm, "Require");
  });

  test("a link's expiry: day, month name, year and 24-hour time in the viewer's time zone", () => {
    assert.equal(linkExpiryText("2026-12-06T14:05:00.000Z", "UTC"), "6 December 2026, 14:05");
    assert.equal(linkExpiryText("2026-12-06T23:30:00.000Z", "Asia/Tokyo"), "7 December 2026, 08:30");
  });
});

describe("spec 5: the two-step chip (D-19; criterion 12)", () => {
  test("On, Off, or Required but not set up only while required and off", () => {
    // Story 1.16: the chip reads `twoStepRequiredEffective`, which is true whenever the account's own flag is.
    assert.equal(twoStepState({ twoStep: true, twoStepRequired: false, twoStepRequiredEffective: false }), "on");
    assert.equal(twoStepState({ twoStep: true, twoStepRequired: true, twoStepRequiredEffective: true }), "on");
    assert.equal(twoStepState({ twoStep: false, twoStepRequired: false, twoStepRequiredEffective: false }), "off");
    assert.equal(twoStepState({ twoStep: false, twoStepRequired: true, twoStepRequiredEffective: true }), "required");
    assert.equal(USERS_MESSAGES.twoStep.required, "Required but not set up");
    assert.equal(twoStepLabel("on"), "On");
    assert.equal(twoStepLabel("off"), "Off");
    assert.equal(twoStepLabel("required"), "Required but not set up");
  });

  test("story 1.16 (D-3, D-13): the chip reads the effective requirement, the account's own flag no longer decides it", () => {
    assert.equal(twoStepState({ twoStep: false, twoStepRequired: false, twoStepRequiredEffective: true }), "required");
    assert.equal(twoStepState({ twoStep: false, twoStepRequired: true, twoStepRequiredEffective: true }), "required");
    assert.equal(twoStepState({ twoStep: false, twoStepRequired: false, twoStepRequiredEffective: false }), "off");
    assert.equal(twoStepState({ twoStep: true, twoStepRequired: false, twoStepRequiredEffective: true }), "on");
    // An Invited row has no `twoStep` and no own flag: only the setting's value decides it.
    assert.equal(twoStepState({ twoStepRequiredEffective: true }), "required");
    assert.equal(twoStepState({ twoStepRequiredEffective: false }), "off");
  });

  test("story 1.16 (D-10): the detail's Settings note", () => {
    assert.equal(SECURITY_MESSAGES.requiredForEveryone, "Required for everyone in Settings.");
    assert.equal(SECURITY_MESSAGES.required, "Required by an administrator.");
  });
});

describe("spec 5: the detail's link and two-step changes", () => {
  test("a 5xx with no known code may have been saved: a reset link may have been made, every other change is as no answer", () => {
    assert.deepEqual(securityOutcome("resetLink", 502, null, null), { kind: "noAnswer", message: SECURITY_MESSAGES.mayBeIssued });
    for (const change of ["resetLinkCancel", "twoStepReset", "twoStepRequire", "invitationCancel", "tokenRevoke"]) {
      assert.deepEqual(securityOutcome(change, 503, "Not available.", null), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer }, change);
    }
  });

  test("each change's route (shared/routes.ts) and what it sends: the requirement alone carries the version (D-3)", () => {
    assert.deepEqual(SECURITY_CHANGE_URLS, {
      resetLink: "/api/v1/accounts/reset-link",
      resetLinkCancel: "/api/v1/accounts/reset-link/cancel",
      twoStepReset: "/api/v1/accounts/two-step/reset",
      twoStepRequire: "/api/v1/accounts/two-step/require",
      // Spec 6 (D-10): Unused links cancels an invitation by its link id.
      invitationCancel: "/api/v1/invitations/cancel",
      // Story 1.19, build 12: a person's access token, by its id.
      tokenRevoke: "/api/v1/accounts/tokens/revoke",
    });
    assert.deepEqual(securityChangeInput("resetLink", ALL_INPUT), { accountId: "me", userId: "u1" });
    assert.deepEqual(securityChangeInput("resetLinkCancel", ALL_INPUT), { accountId: "me", linkId: "L".repeat(22) });
    assert.deepEqual(securityChangeInput("twoStepReset", ALL_INPUT), { accountId: "me", userId: "u1" });
    assert.deepEqual(securityChangeInput("twoStepRequire", ALL_INPUT), { accountId: "me", userId: "u1", required: true, version: 4 });
    assert.deepEqual(securityChangeInput("twoStepRequire", { ...ALL_INPUT, required: false }), { accountId: "me", userId: "u1", required: false, version: 4 });
    assert.deepEqual(securityChangeInput("tokenRevoke", ALL_INPUT), { accountId: "me", userId: "u1", tokenId: "token-1" });
  });

  test("each posts JSON once to its route with the app's header and answers its success", async () => {
    const replies = { resetLink: LINK_REPLY, resetLinkCancel: CANCEL_REPLY, invitationCancel: CANCEL_REPLY, twoStepReset: TWO_STEP_DETAIL, twoStepRequire: TWO_STEP_DETAIL, tokenRevoke: { entry: ENDED_TOKEN } };
    for (const change of Object.keys(SECURITY_CHANGE_URLS)) {
      const calls = [];
      const fetcher = async (url, init) => { calls.push({ url, init }); return { status: 200, text: async () => JSON.stringify(replies[change]), headers: new Map() }; };
      const outcome = await sendSecurityChange(change, ALL_INPUT, { fetcher, loadHeaders: headers, loadRules: loadSecurityRules });
      assert.equal(calls.length, 1, change);
      assert.equal(calls[0].url, SECURITY_CHANGE_URLS[change]);
      assert.equal(calls[0].init.method, "POST");
      assert.equal(calls[0].init.headers["x-site-survey-design"], "1");
      assert.deepEqual(JSON.parse(calls[0].init.body), securityChangeInput(change, ALL_INPUT), change);
      if (change === "resetLink") {
        // Compared without printing the link on failure.
        assert.equal(outcome.kind, "issued");
        assert.ok(outcome.link === LINK_REPLY.link, "the link answered");
        assert.deepEqual({ expiresAt: outcome.expiresAt, linkId: outcome.linkId, replaced: outcome.replaced }, { expiresAt: LINK_REPLY.expiresAt, linkId: LINK_REPLY.linkId, replaced: false });
      } else if (change === "resetLinkCancel" || change === "invitationCancel") {
        assert.deepEqual(outcome, { kind: "cancelled", cancelledAt: CANCEL_REPLY.cancelledAt });
      } else if (change === "tokenRevoke") {
        assert.deepEqual(outcome, { kind: "tokenRevoked", entry: ENDED_TOKEN });
      } else {
        assert.deepEqual(outcome, { kind: "changed", entry: TWO_STEP_DETAIL }, change);
      }
    }
  });

  test("issuing answers whether an earlier link was replaced (D-2, D-20)", async () => {
    const outcome = await sendSecurityChange("resetLink", ALL_INPUT, { fetcher: answer(200, { ...LINK_REPLY, replaced: true }), loadHeaders: headers, loadRules: loadSecurityRules });
    assert.equal(outcome.replaced, true);
  });

  test("internal_error is not known whether it was saved, and a reset link then may have been made", async () => {
    for (const change of Object.keys(SECURITY_CHANGE_URLS)) {
      const outcome = await sendSecurityChange(change, ALL_INPUT, { fetcher: answer(500, { error: { code: "internal_error" } }), loadHeaders: headers, loadRules: loadSecurityRules });
      assert.deepEqual(outcome, { kind: "noAnswer", message: change === "resetLink" ? SECURITY_MESSAGES.mayBeIssued : DETAIL_MESSAGES.noAnswer }, change);
    }
  });

  test("a reply that is not the declared one is refused with internal_error's message", async () => {
    for (const change of Object.keys(SECURITY_CHANGE_URLS)) {
      const outcome = await sendSecurityChange(change, ALL_INPUT, { fetcher: answer(200, { nope: true }), loadHeaders: headers, loadRules: loadSecurityRules });
      assert.deepEqual(outcome, { kind: "refused", message: `Not saved: ${REFUSALS.internal_error.message}` }, change);
    }
  });

  test("refusals map as story 1.10's: access changed, stale with Read again, a lost session, account_changed, others \"Not saved: ‹message›\"", async () => {
    const send = (status, body) => sendSecurityChange("twoStepRequire", ALL_INPUT, { fetcher: answer(status, body), loadHeaders: headers, loadRules: loadSecurityRules });
    assert.deepEqual(await send(403, refusal("administrator_only")), { kind: "adminOnly", message: "Not saved: access changed." });
    assert.deepEqual(await send(409, refusal("user_changed")), { kind: "stale", message: `Not saved: ${REFUSALS.user_changed.message}` });
    assert.deepEqual(await send(401, refusal("not_signed_in")), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(await send(409, refusal("account_changed")), { kind: "accountChanged", message: `Not saved: ${REFUSALS.account_changed.message}` });
    for (const code of ["two_step_self_required", "deployment_key_missing", "account_not_found", "two_step_off", "account_is_yours", "account_deactivated"]) {
      assert.deepEqual(await send(409, refusal(code)), { kind: "refused", message: `Not saved: ${REFUSALS[code].message}` }, code);
    }
    // invalid_input never marks the detail's Name or Email field.
    assert.deepEqual(await send(400, refusal("invalid_input", { field: "email" })), { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}` });
  });

  test("a two-step reset refused for the deployment key says the way on, which the same refusal of a requirement does not (SCRUM-321)", async () => {
    const wayOn = "To reset it now, first remove the requirement: here, and in Settings if it is required for everyone.";
    for (const code of ["deployment_key_missing", "deployment_key_mismatch"]) {
      const send = (change) => sendSecurityChange(change, ALL_INPUT, { fetcher: answer(503, refusal(code)), loadHeaders: headers, loadRules: loadSecurityRules });
      assert.deepEqual(await send("twoStepReset"), { kind: "refused", message: `Not saved: ${REFUSALS[code].message} ${wayOn}` });
      assert.deepEqual(await send("twoStepRequire"), { kind: "refused", message: `Not saved: ${REFUSALS[code].message}` });
    }
    const off = await sendSecurityChange("twoStepReset", ALL_INPUT, { fetcher: answer(409, refusal("two_step_off")), loadHeaders: headers, loadRules: loadSecurityRules });
    assert.equal(off.message, `Not saved: ${REFUSALS.two_step_off.message}`);
  });

  test("link_gone on Cancel is its own outcome, so the detail reads the person and Users again (D-10, D-19)", async () => {
    const outcome = await sendSecurityChange("resetLinkCancel", ALL_INPUT, { fetcher: answer(409, refusal("link_gone")), loadHeaders: headers, loadRules: loadSecurityRules });
    assert.deepEqual(outcome, { kind: "gone", message: `Not saved: ${REFUSALS.link_gone.message}` });
  });

  test("Story 1.19, build 12: a token that is not there is gone in the same way, with its own sentence", async () => {
    const outcome = await sendSecurityChange("tokenRevoke", ALL_INPUT, { fetcher: answer(404, refusal("access_token_not_found")), loadHeaders: headers, loadRules: loadSecurityRules });
    assert.deepEqual(outcome, { kind: "gone", message: "Not saved: There is no such access token." });
  });

  test("Story 1.19, builds 12 and 12b: the Access tokens section's text is wording.md's, for another person and for one's own detail", () => {
    const text = SECURITY_MESSAGES.tokens;
    assert.equal(SECURITY_MESSAGES.sections.tokens, "Access tokens");
    assert.equal(text.none, "They have no access tokens.");
    assert.equal(text.off, "Agent access is off, so none of these work now.");
    assert.equal(text.allProjects, "All of their projects");
    assert.equal(text.revokeDetail, "It stops working at once and cannot be turned on again. They are not told.");
    assert.equal(text.list, "Their access tokens");
    assert.equal(text.ownNone, "You have no access tokens.");
    assert.equal(text.ownRevokeDetail, "It stops working at once and cannot be turned on again.");
    assert.equal(text.ownList, "Your access tokens");
    assert.equal(text.revoke, "Revoke token");
    assert.equal(text.keep, "Keep it");
  });

  test("a hang-up, a deadline passed or rules that cannot be loaded is no answer, sent once", async () => {
    let sent = 0;
    const hangUp = async () => { sent += 1; throw new TypeError("reset"); };
    assert.deepEqual(await sendSecurityChange("resetLink", ALL_INPUT, { fetcher: hangUp, loadHeaders: headers, loadRules: loadSecurityRules }), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer });
    assert.equal(sent, 1);
    const stall = () => new Promise(() => {});
    assert.deepEqual(await sendSecurityChange("twoStepReset", ALL_INPUT, { fetcher: stall, loadHeaders: headers, loadRules: loadSecurityRules, timeoutMs: 20 }), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer });
    assert.deepEqual(await sendSecurityChange("twoStepReset", ALL_INPUT, { fetcher: answer(200, TWO_STEP_DETAIL), loadHeaders: headers, loadRules: async () => { throw new Error("chunk"); } }), { kind: "noAnswer", message: DETAIL_MESSAGES.noAnswer });
  });
});

// Story 1.11, spec 6 (D-10, D-11, D-12; wording.md "Users"): the Unused links section under the
// people table. Both kinds merged and sorted by expiry on the page; each cancelled by its link id,
// never by its email (D-10 (b), rejected). Every link id here is made up.
const INVITE_ROW = { linkId: "I".repeat(22), email: "ivy@example.test", name: "Ivy Invitee", role: "standard", expiresAt: "2026-12-10T09:05:00.000Z", invitedBy: "Ada Admin", projectCount: 1 };
const RESET_ROW = { linkId: "R".repeat(22), userId: "u2", name: "Bo Reset", email: "bo@example.test", issuedBy: "Cy Admin", expiresAt: "2026-12-06T09:05:00.000Z" };

describe("spec 6: Unused links", () => {
  test("the wording is wording.md's, word for word", () => {
    const T = UNUSED_LINKS_MESSAGES;
    assert.equal(T.heading, "Unused links");
    assert.equal(T.caption, "Invitations and reset links not yet used");
    assert.deepEqual(T.columns, ["Link", "For", "Issued by", "Expires"]);
    assert.equal(T.actions, "Actions");
    assert.deepEqual(T.kinds, { invitation: "Invitation", resetLink: "Password reset" });
    assert.equal(T.forText("Ivy Invitee", "ivy@example.test"), "Ivy Invitee (ivy@example.test)");
    assert.equal(T.cancel, "Cancel");
    assert.equal(T.none, "No unused links.");
    assert.equal(T.resetLinksCapped, "Only the first 2,000 reset links, by expiry, are shown.");
    assert.equal(T.invitationsCapped, "Only the first 2,000 invitations, by email, are shown.");
    assert.equal(T.invitationsCapped, USERS_MESSAGES.invitationsCapped);
    assert.equal(T.cancelled, "Cancelled. The link no longer works.");
    assert.equal(T.cancelled, SECURITY_MESSAGES.status.cancelled);
    // The orchestrator's ruling of 2026-12-05 (not in wording.md).
    assert.equal(T.noAnswer, "Not known whether this was saved: there was no answer from the server. Check the list before trying once more.");
  });

  test("each Cancel button's accessible name says which link and whose (D-10)", () => {
    assert.equal(cancelLabel({ kind: "invitation", name: "Ivy Invitee", email: "ivy@acme.test" }), "Cancel the invitation for Ivy Invitee (ivy@acme.test)");
    assert.equal(cancelLabel({ kind: "resetLink", name: "Bo Reset", email: "bo@acme.test" }), "Cancel the password reset for Bo Reset (bo@acme.test)");
    // Two people with one name (SCRUM-322).
    const [first, second] = ["bo@acme.test", "bo.reset@acme.test"].map((email) => cancelLabel({ kind: "resetLink", name: "Bo Reset", email }));
    assert.notEqual(first, second);
  });

  test("two rows that would share a Cancel name also say who issued each and when it expires; a row alone keeps its name (SCRUM-322)", () => {
    const row = (extra) => ({ kind: "resetLink", linkId: "x", name: "Bo Reset", email: "bo@acme.test", issuedBy: "Cy Admin", expiresAt: "2026-12-10T09:05:00.000Z", ...extra });
    const alone = row({ name: "Di Alone", email: "di@acme.test" });
    const issued = row({});
    const emailed = row({ issuedBy: "Forgot password", expiresAt: "2026-12-10T10:05:00.000Z" });
    const when = (iso) => linkExpiryText(iso);
    assert.deepEqual(cancelLabels([alone, issued, emailed]), [
      "Cancel the password reset for Di Alone (di@acme.test)",
      `Cancel the password reset for Bo Reset (bo@acme.test), issued by Cy Admin, expires ${when(issued.expiresAt)}`,
      `Cancel the password reset for Bo Reset (bo@acme.test), asked for with Forgot password, expires ${when(emailed.expiresAt)}`,
    ]);
    // Alike in all of it (two emailed links within one minute): a number tells them apart.
    const same = cancelLabels([emailed, { ...emailed, linkId: "y", expiresAt: "2026-12-10T10:05:30.000Z" }]);
    assert.deepEqual(same, [1, 2].map((n) => `Cancel the password reset for Bo Reset (bo@acme.test), asked for with Forgot password, expires ${when(emailed.expiresAt)}, number ${n}`));
    // Another kind for the same person is another name already.
    assert.deepEqual(cancelLabels([issued, row({ kind: "invitation" })]), [cancelLabel(issued), cancelLabel(row({ kind: "invitation" }))]);
  });

  test("a waiting link without its panel says that its address cannot be shown, and the way on that is true of it (SCRUM-322)", () => {
    const start = "A reset link is waiting, expires 10 December.";
    assert.equal(waitingText("10 December", { shown: true }), start);
    assert.equal(waitingText("10 December"), `${start} Its address cannot be shown again. If nobody has it, issue a new one, which stops this one.`);
    assert.equal(waitingText("10 December", { emailed: true }), `${start} It was asked for with Forgot password, so its address cannot be shown here. If the email did not reach them, issue a new one, which stops this one.`);
    // On one's own account there is no Issue.
    assert.equal(waitingText("10 December", { self: true }), `${start} Its address cannot be shown again.`);
    assert.equal(waitingText("10 December", { self: true, emailed: true }), `${start} It was asked for with Forgot password, so its address cannot be shown here.`);
    // While another line already says to issue a new one, the waiting line does not repeat it.
    assert.equal(waitingText("10 December", { advise: false }), `${start} Its address cannot be shown again.`);
    assert.equal(SECURITY_MESSAGES.madeNotReceived, "A reset link is waiting under your name, and this page did not receive its address. Issue a new one, which stops that one.");
  });

  test("both kinds merged into one list, sorted by expiry, the earliest first (D-11)", () => {
    const later = { ...RESET_ROW, linkId: "S".repeat(22), name: "Di Later", expiresAt: "2026-12-11T09:05:00.000Z" };
    const rows = unusedLinks([INVITE_ROW], [later, RESET_ROW]);
    assert.deepEqual(rows.map((row) => row.linkId), [RESET_ROW.linkId, INVITE_ROW.linkId, later.linkId]);
    assert.deepEqual(rows[0], { kind: "resetLink", linkId: RESET_ROW.linkId, name: "Bo Reset", email: "bo@example.test", issuedBy: "Cy Admin", expiresAt: RESET_ROW.expiresAt });
    assert.deepEqual(rows[1], { kind: "invitation", linkId: INVITE_ROW.linkId, name: "Ivy Invitee", email: "ivy@example.test", issuedBy: "Ada Admin", expiresAt: INVITE_ROW.expiresAt });
  });

  test("an invitation's expiry earlier than a reset link's comes first, whatever order the read gave", () => {
    const early = { ...INVITE_ROW, expiresAt: "2026-12-05T10:00:00.000Z" };
    assert.deepEqual(unusedLinks([early], [RESET_ROW]).map((row) => row.kind), ["invitation", "resetLink"]);
    assert.deepEqual(unusedLinks([], []), []);
  });

  test("the same expiry keeps a stable order: invitations first, then by link id", () => {
    const at = "2026-12-07T09:05:00.000Z";
    const rows = unusedLinks([{ ...INVITE_ROW, expiresAt: at }], [{ ...RESET_ROW, linkId: "B".repeat(22), expiresAt: at }, { ...RESET_ROW, linkId: "A".repeat(22), expiresAt: at }]);
    assert.deepEqual(rows.map((row) => row.linkId), [INVITE_ROW.linkId, "A".repeat(22), "B".repeat(22)]);
  });

  // Story 1.17, spec 9 (wording.md, "Users"): an emailed link has no issuer; its Issued by reads "Forgot password".
  test("an emailed reset link, with no issuer, is issued by \"Forgot password\"; an administrator's keeps their name (story 1.17, spec 9)", () => {
    assert.equal(UNUSED_LINKS_MESSAGES.forgotPassword, "Forgot password");
    const emailed = { ...RESET_ROW, linkId: "E".repeat(22), issuedBy: null };
    const rows = unusedLinks([], [emailed, RESET_ROW]);
    assert.equal(rows.find((row) => row.linkId === emailed.linkId).issuedBy, "Forgot password");
    assert.equal(rows.find((row) => row.linkId === RESET_ROW.linkId).issuedBy, "Cy Admin");
    assert.deepEqual(Object.keys(rows[0]).sort(), ["email", "expiresAt", "issuedBy", "kind", "linkId", "name"]);
  });

  test("never shows a link or a hash: a row holds only what wording.md lists and the link id (D-12)", () => {
    const [row] = unusedLinks([{ ...INVITE_ROW, link: "https://example.test/invite#made-up" }], []);
    assert.deepEqual(Object.keys(row).sort(), ["email", "expiresAt", "issuedBy", "kind", "linkId", "name"]);
  });

  test("each kind's cancel change; each sends the page's account and the link id, never an email (D-10)", () => {
    assert.equal(cancelChangeFor("invitation"), "invitationCancel");
    assert.equal(cancelChangeFor("resetLink"), "resetLinkCancel");
    const input = { accountId: "me", linkId: INVITE_ROW.linkId, email: INVITE_ROW.email, userId: "u2" };
    assert.deepEqual(securityChangeInput("invitationCancel", input), { accountId: "me", linkId: INVITE_ROW.linkId });
    assert.deepEqual(securityChangeInput("resetLinkCancel", input), { accountId: "me", linkId: INVITE_ROW.linkId });
  });

  test("an invitation's cancel: cancelled, link_gone its own outcome, refusals as story 1.10's, sent once", async () => {
    const send = (status, body) => sendSecurityChange("invitationCancel", ALL_INPUT, { fetcher: answer(status, body), loadHeaders: headers, loadRules: loadSecurityRules });
    assert.deepEqual(await send(200, CANCEL_REPLY), { kind: "cancelled", cancelledAt: CANCEL_REPLY.cancelledAt });
    assert.deepEqual(await send(409, refusal("link_gone")), { kind: "gone", message: `Not saved: ${REFUSALS.link_gone.message}` });
    assert.deepEqual(await send(403, refusal("administrator_only")), { kind: "adminOnly", message: "Not saved: access changed." });
    assert.deepEqual(await send(401, refusal("not_signed_in")), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(await send(409, refusal("account_changed")), { kind: "accountChanged", message: `Not saved: ${REFUSALS.account_changed.message}` });
    let sent = 0;
    const hangUp = async () => { sent += 1; throw new TypeError("reset"); };
    const outcome = await sendSecurityChange("invitationCancel", ALL_INPUT, { fetcher: hangUp, loadHeaders: headers, loadRules: loadSecurityRules });
    assert.equal(outcome.kind, "noAnswer");
    assert.equal(sent, 1);
  });
});

// Story 1.11, spec 7 (D-17): the reads that fetch outside `postJson` raise the set-up-only event
// once for a `two_step_setup_required` refusal; their outcomes are unchanged.
describe("the set-up-only event (story 1.11, spec 7)", () => {
  test("readUsers and readDetail raise it once for two_step_setup_required, and not for other replies", async () => {
    const { TWO_STEP_SETUP_REQUIRED_EVENT } = await import("../src/twoStepRequired.js");
    const target = new EventTarget();
    let raised = 0;
    target.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, () => { raised += 1; });
    globalThis.window = target;
    try {
      const refused = async () => reply(403, refusal("two_step_setup_required"));
      const before = usersOutcome(403, refusal("two_step_setup_required"), USERS);
      assert.deepEqual(await readUsers({ fetcher: refused, loadRules }), before);
      assert.equal(raised, 1);
      await readDetail("u1", { fetcher: refused, loadRules: async () => ({ accountDetailReply: USERS }) });
      assert.equal(raised, 2);
      await readUsers({ fetcher: async () => reply(200, BODY), loadRules });
      await readUsers({ fetcher: async () => reply(401, refusal("not_signed_in")), loadRules });
      assert.equal(raised, 2);
    } finally {
      delete globalThis.window;
    }
  });
});
