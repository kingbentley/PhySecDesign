// The invite panel's and the invitation page's outcome mapping (story 1.4, CAP-1, CAP-3, CAP-5,
// CAP-7; review finding 7). The page's flows run in browser-tests/invitation.spec.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { register } from "node:module";
import { REFUSALS } from "../shared/refusal.ts";
import {
  INVITATION_EMAIL_LINES,
  INVITATION_MESSAGES,
  INVITATION_PROJECT_ROLES,
  acceptOutcome,
  emailOutcome,
  emailSentLine,
  invitationSecretOf,
  inviteOutcome,
  readEmailWorking,
  readOutcome,
  sendInvitationEmail,
  submitAccept,
  submitInvite,
} from "../src/admin/invitationClient.js";
import { EMAIL_SEND_TIMEOUT_MS } from "../src/admin/settingsClient.js";

// shared/email.ts imports its neighbours without an extension (as settings-rules.test.mjs says).
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const { EMAIL_SEND_OUTCOMES } = await import("../shared/email.ts");
const loadRules = async () => ({ EMAIL_SEND_OUTCOMES });
/** The outcomes of a list that have no line in a table, and the table's lines that are in no list (story 1.18, spec 7). */
// An entry is a line when it is a non-empty string or, for `accepted` alone, a function.
const isLine = (outcome, entry) => (outcome === "accepted" ? typeof entry === "function" : typeof entry === "string" && entry.length > 0);
const unmatched = (outcomes, table) => ({
  withoutLine: outcomes.filter((outcome) => !Object.prototype.hasOwnProperty.call(table, outcome) || !isLine(outcome, table[outcome])),
  notInList: Object.keys(table).filter((outcome) => !outcomes.includes(outcome)),
});

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code]?.message ?? "x", ...extra } });
const LINK = `https://ssd.example/invite#${"A".repeat(43)}`;
const INVITATION = { inviterName: "Robin Example", installationName: "Harbourside", email: "sam@harbourside.example", name: "Sam", role: "standard" };

describe("invite", () => {
  test("a success with the declared reply gives the link and expiry", () => {
    assert.deepEqual(inviteOutcome(200, { link: LINK, expiresAt: "2026-11-28T22:00:00.000Z" }),
      { kind: "invited", link: LINK, expiresAt: "2026-11-28T22:00:00.000Z" });
    // A success without a usable link: the invitation may have been made (SCRUM-306).
    const maybe = { kind: "noAnswer", message: INVITATION_MESSAGES.mayBeInvited };
    assert.deepEqual(inviteOutcome(200, { link: "https://ssd.example/invite#short", expiresAt: "2026-11-28T22:00:00.000Z" }), maybe);
    assert.deepEqual(inviteOutcome(200, { link: LINK, expiresAt: "soon" }), maybe);
    assert.deepEqual(inviteOutcome(200, null), maybe);
  });

  test("an email with an account is shown by the Email field, with D-11's words", () => {
    assert.deepEqual(inviteOutcome(409, refusal("invitation_email_taken", { field: "email" })),
      { kind: "field", field: "email", message: "That email already has an account." });
  });

  test("an invalid field is named for the panel to word; not signed in shows the sign-in page", () => {
    assert.deepEqual(inviteOutcome(400, refusal("invalid_input", { field: "name" })), { kind: "field", field: "name", message: null });
    assert.deepEqual(inviteOutcome(400, refusal("invalid_input", { field: "x" })), { kind: "refused", message: INVITATION_MESSAGES.invalidInput });
    assert.deepEqual(inviteOutcome(401, refusal("not_signed_in")), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
  });

  test("access_changed is the session's (story 1.9's D-10)", () => {
    assert.deepEqual(inviteOutcome(403, refusal("access_changed")), { kind: "signedOut", message: REFUSALS.access_changed.message });
  });

  test("refusals that name no field show their server message; failures to answer the network message", () => {
    for (const [status, body] of [[500, refusal("internal_error")], [500, refusal("made_up")], [502, null], [504, {}]]) {
      assert.deepEqual(inviteOutcome(status, body), { kind: "noAnswer", message: INVITATION_MESSAGES.mayBeInvited }, `${status} ${body?.error?.code}`);
    }
    // A 503 that says nothing was changed stays a refusal.
    for (const code of ["data_newer_than_build", "update_not_completed"]) {
      assert.deepEqual(inviteOutcome(503, refusal(code)), { kind: "refused", message: REFUSALS[code].message });
    }
    assert.equal(inviteOutcome(503, refusal("updating")).message, "Site Survey Design is updating. Try again in a moment.");
  });

  test("once the request is sent, no answer and a reply cut off may have been made; a request never sent is refused (SCRUM-306)", async () => {
    const input = { accountId: "page-account", email: "sam@harbourside.example", name: "Sam", role: "standard" };
    const loadHeaders = async () => ({ "content-type": "application/json" });
    const maybe = { kind: "noAnswer", message: INVITATION_MESSAGES.mayBeInvited };
    const lost = async () => { throw new TypeError("connection reset"); };
    assert.deepEqual(await submitInvite(input, lost, { loadHeaders }), maybe);
    assert.deepEqual(await submitInvite(input, () => new Promise(() => {}), { loadHeaders, timeoutMs: 20 }), maybe);
    const cut = async () => ({ status: 200, headers: new Headers(), text: async () => { throw new TypeError("cut off"); } });
    assert.deepEqual(await submitInvite(input, cut, { loadHeaders }), maybe);
    let sent = 0;
    const never = await submitInvite(input, async () => { sent += 1; }, { loadHeaders: async () => { throw new Error("chunk failed"); } });
    assert.deepEqual(never, { kind: "refused", message: INVITATION_MESSAGES.network });
    assert.equal(sent, 0);
  });

  test("sends the account the page shows with the panel's fields, as one JSON body to the invite route (story 1.10, D-6)", async () => {
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push({ url, method: init.method, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ link: LINK, expiresAt: "2026-11-28T22:00:00.000Z" }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const input = { accountId: "page-account", email: "sam@harbourside.example", name: "Sam", role: "standard" };
    const outcome = await submitInvite(input, fetcher, { loadHeaders: async () => ({ "content-type": "application/json" }) });
    assert.deepEqual(outcome, { kind: "invited", link: LINK, expiresAt: "2026-11-28T22:00:00.000Z" });
    assert.deepEqual(sent, [{ url: "/api/v1/invitations", method: "POST", body: input }]);
  });

  // Story 1.10, spec 5 (D-6, D-9, D-17, D-18): the panel in Users.
  test("the chosen projects travel in the invite's body as `projects` (D-6)", async () => {
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ link: LINK, expiresAt: "2026-11-28T22:00:00.000Z" }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const projects = [{ projectId: "p-1", role: "editor" }, { projectId: "p-2", role: "viewer" }];
    const input = { accountId: "page-account", email: "sam@harbourside.example", name: "Sam", role: "standard", projects };
    await submitInvite(input, fetcher, { loadHeaders: async () => ({ "content-type": "application/json" }) });
    assert.deepEqual(sent, [input]);
  });

  test("a deactivated account's email is a field error on Email with its message, in story 1.4's form, without \"Not saved:\" (D-9, D-18)", () => {
    assert.deepEqual(inviteOutcome(409, refusal("invitation_account_deactivated", { field: "email" })),
      { kind: "field", field: "email", message: "That email belongs to a deactivated account. Reactivate it in Users instead." });
  });

  test("a full list of waiting invitations is said above the button, in the server's words (SCRUM-291)", () => {
    assert.deepEqual(inviteOutcome(409, refusal("invitations_full")), {
      kind: "refused",
      message: "2,000 invitations are waiting to be accepted, the most there can be. Cancel some in Users, or wait until they are accepted or expire.",
    });
  });

  test("a chosen project that is gone has wording.md's line, for the projects section (D-18)", () => {
    const gone = "Not saved: one of the chosen projects is no longer on this installation. The list was read again.";
    assert.deepEqual(inviteOutcome(404, refusal("project_not_found", { field: "projects" })), { kind: "projectGone", message: gone });
    assert.equal(INVITATION_MESSAGES.projectGone, gone);
  });

  test("invalid_input naming projects, or a nested projects path, is \"Not saved: \" and its message, for the projects section (D-18)", () => {
    const expected = { kind: "projects", message: "Not saved: The request is not valid." };
    for (const field of ["projects", "projects.0", "projects.3.role", "projects.199.projectId"]) {
      assert.deepEqual(inviteOutcome(400, refusal("invalid_input", { field })), expected, field);
    }
    // A field whose name only begins with the word is not the section's.
    assert.deepEqual(inviteOutcome(400, refusal("invalid_input", { field: "projectsx" })), { kind: "refused", message: INVITATION_MESSAGES.invalidInput });
  });

  test("account_changed shows \"Not saved: \" and its message, as a user's detail does, and brings the session read (D-18; whole-story review, ruling 2)", () => {
    assert.deepEqual(inviteOutcome(409, refusal("account_changed")), { kind: "accountChanged", message: `Not saved: ${REFUSALS.account_changed.message}` });
  });

  test("administrator_only says \"Not saved: access changed.\" and brings the session read (D-17)", () => {
    assert.deepEqual(inviteOutcome(403, refusal("administrator_only")), { kind: "adminOnly", message: "Not saved: access changed." });
  });

  test("the projects section's text is wording.md's (D-6)", () => {
    assert.equal(INVITATION_MESSAGES.projectsHeading, "Projects (optional)");
    assert.equal(INVITATION_MESSAGES.projectsHint, "They are added to these projects when they accept the invitation.");
    assert.equal(INVITATION_MESSAGES.noProjects, "There are no projects yet.");
    assert.equal(INVITATION_MESSAGES.projectsCapped, "Only the first 2,000 projects, by name, and any already chosen are listed.");
    assert.equal(INVITATION_MESSAGES.projectsNotLoaded, "Projects could not be loaded. You can invite without them, or close and try again.");
    assert.deepEqual(INVITATION_PROJECT_ROLES.map(([, label]) => label), ["Not added", "Editor", "Viewer"]);
  });

});

describe("invitation read", () => {
  test("a live invitation gives the five fields, and anything else of a success cannot be checked", () => {
    assert.deepEqual(readOutcome(200, { ...INVITATION, extra: 1 }), { kind: "invitation", invitation: INVITATION });
    assert.deepEqual(readOutcome(200, { ...INVITATION, role: "owner" }), { kind: "unknown" });
    assert.deepEqual(readOutcome(200, null), { kind: "unknown" });
  });

  test("an unusable link, or a secret the schema refuses, no longer works (D-3)", () => {
    assert.deepEqual(readOutcome(410, refusal("invitation_unusable")), { kind: "unusable" });
    assert.deepEqual(readOutcome(400, refusal("invalid_input", { field: "secret" })), { kind: "unusable" });
  });

  test("a cancelled invitation is the unusable view with invitation_cancelled's message, never \"cannot be checked\" (story 1.11, D-8)", () => {
    assert.deepEqual(readOutcome(410, refusal("invitation_cancelled")), { kind: "unusable", message: INVITATION_MESSAGES.cancelled });
    assert.equal(INVITATION_MESSAGES.cancelled, "This invitation was cancelled and is no longer valid. Ask an administrator for a new one.");
    assert.equal(INVITATION_MESSAGES.cancelled, REFUSALS.invitation_cancelled.message);
  });

  test("an update in progress is told apart from a read that cannot be checked (Kevin, 2026-11-21)", () => {
    assert.deepEqual(readOutcome(503, refusal("updating")), { kind: "updating" });
  });

  test("a 5xx or a refusal of another kind cannot be checked", () => {
    assert.deepEqual(readOutcome(500, ""), { kind: "unknown" });
    assert.deepEqual(readOutcome(403, refusal("origin_refused")), { kind: "unknown" });
  });
});

// The requests themselves (the secret in the JSON body only, the app's header, no answer, a
// timeout) are tested in server-tests/invitation-page-text.test.ts, where shared/routes.ts, which
// the client loads for the app's header, can be imported.

describe("accept", () => {
  test("a success gives the name; a success of another shape may not have set the password", () => {
    assert.deepEqual(acceptOutcome(200, { name: "Sam", accountId: "acc-1" }), { kind: "accepted", name: "Sam", accountId: "acc-1" });
    assert.deepEqual(acceptOutcome(200, null), { kind: "failed" });
    // The offer's requests are bound to the new account (SCRUM-298), so its identifier is part of the reply.
    assert.deepEqual(acceptOutcome(200, { name: "Sam" }), { kind: "failed" });
    assert.deepEqual(acceptOutcome(200, { name: "Sam", accountId: 7 }), { kind: "failed" });
  });

  test("an unusable link, a full queue and named fields have their own outcomes", () => {
    assert.deepEqual(acceptOutcome(410, refusal("invitation_unusable")), { kind: "unusable" });
    assert.deepEqual(acceptOutcome(503, refusal("signin_busy")), { kind: "busy" });
    assert.deepEqual(acceptOutcome(400, refusal("invalid_input", { field: "password" })), { kind: "field", field: "password" });
    assert.deepEqual(acceptOutcome(400, refusal("invalid_input", { field: "name" })), { kind: "field", field: "name" });
    // Story 12.2: the refusal of a password too easy to guess, at the password field.
    assert.deepEqual(acceptOutcome(400, refusal("password_too_common", { field: "password" })), { kind: "field", field: "password", tooCommon: true });
    assert.deepEqual(acceptOutcome(400, refusal("password_too_common", { field: "password" }), { afterNoAnswer: true }), { kind: "field", field: "password", tooCommon: true });
  });

  test("a cancelled invitation is the unusable view with invitation_cancelled's message (story 1.11, D-8)", () => {
    assert.deepEqual(acceptOutcome(410, refusal("invitation_cancelled")), { kind: "unusable", message: INVITATION_MESSAGES.cancelled });
  });

  test("an accept that may have been completed says the account may exist (story 12.1, E01-REQ-11)", () => {
    assert.deepEqual(acceptOutcome(500, refusal("may_have_been_saved")), { kind: "mayExist" });
    assert.equal(INVITATION_MESSAGES.mayExist, "Your account may already exist. Try signing in with the password you chose.");
  });

  test("after an accept that was not settled, a link that no longer works may be used up by it; a cancelled one is still cancelled (story 12.1, E01-REQ-11)", () => {
    const after = { afterNoAnswer: true };
    assert.deepEqual(acceptOutcome(410, refusal("invitation_unusable"), after), { kind: "mayExist" });
    assert.deepEqual(acceptOutcome(410, refusal("invitation_cancelled"), after), { kind: "unusable", message: INVITATION_MESSAGES.cancelled });
    assert.deepEqual(acceptOutcome(503, refusal("signin_busy"), after), { kind: "busy" });
    assert.deepEqual(acceptOutcome(200, { name: "Sam", accountId: "acc-1" }, after), { kind: "accepted", name: "Sam", accountId: "acc-1" });
  });

  test("an accept answered with a success that cannot be used says the session may be set; a refusal and no answer do not", async () => {
    const accept = (fetcher) => submitAccept({ secret: "s", name: "Sam", password: "p" }, fetcher, { loadHeaders: async () => ({}) });
    const replying = (status, body) => async () => new Response(body, { status });
    const cut = async () => new Response(new ReadableStream({ start(controller) { controller.error(new TypeError("reset")); } }), { status: 200 });
    for (const fetcher of [replying(200, "{}"), replying(200, "<html>"), cut]) {
      assert.deepEqual(await accept(fetcher), { kind: "failed", sessionMayBeSet: true });
    }
    assert.deepEqual(await accept(replying(500, "")), { kind: "failed" });
    assert.deepEqual(await accept(async () => { throw new TypeError("offline"); }), { kind: "failed" });
    assert.deepEqual(await accept(replying(200, '{"name":"Sam","accountId":"acc-1"}')), { kind: "accepted", name: "Sam", accountId: "acc-1" });
  });

  test("updating says so, as nothing was saved (story 12.1, E01-REQ-23)", () => {
    assert.deepEqual(acceptOutcome(503, refusal("updating")), { kind: "updating" });
  });

  test("any other failure says the password may have been set (review finding 7)", () => {
    for (const [status, body] of [[500, refusal("internal_error")], [403, refusal("origin_refused")], [400, refusal("invalid_input", { field: "cookies" })], [502, null]]) {
      assert.deepEqual(acceptOutcome(status, body), { kind: "failed" }, `${status} ${body?.error?.code}`);
    }
    assert.equal(INVITATION_MESSAGES.acceptFailed,
      "Your password may not have been set. Try again; if the link then no longer works, try signing in with your email and this password.");
  });

  test("no message repeats an entered value", () => {
    const typed = "sam.typed@harbourside.example";
    for (const outcome of [inviteOutcome(409, refusal("invitation_email_taken", { field: "email" })), inviteOutcome(500, refusal("internal_error"))]) {
      assert.equal(JSON.stringify(outcome).includes(typed), false);
    }
    // The wait's words are made from the seconds (SCRUM-291).
    for (const message of Object.values(INVITATION_MESSAGES)) assert.equal((typeof message === "function" ? message(60) : message).includes(typed), false);
  });
});

// Story 1.17, spec 9 (D-10, D-11; wording.md "Invite panel"; criteria 4, 15, 20): "Email it" beside Copy
// link. The panel's flows run in browser-tests/email.spec.mjs and users-invite.spec.mjs.
describe("Email it (story 1.17, spec 9)", () => {
  const SECRET = "B".repeat(43);
  const EMAILED_LINK = `https://ssd.example/invite#${SECRET}`;
  const RECIPIENT = "sam@harbourside.example";
  const outcomeOf = (status, body) => emailOutcome(status, body, EMAIL_SEND_OUTCOMES);
  const headers = async () => ({ "content-type": "application/json" });
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const NO_ANSWER_LINE = "Not known whether it was sent: there was no answer. Copy the link to be sure.";

  test("the panel's words are wording.md's, word for word; the key line is the Email group's own", () => {
    assert.equal(INVITATION_MESSAGES.emailIt, "Email it");
    assert.equal(INVITATION_MESSAGES.emailAgain, "Email it again");
    assert.equal(INVITATION_MESSAGES.emailSending, "Sending…");
    assert.equal(emailSentLine(RECIPIENT), `Sent to ${RECIPIENT}. You can still copy the link.`);
    assert.equal(INVITATION_MESSAGES.emailRefused, "Not sent: the email service refused the message. Copy the link instead.");
    assert.equal(INVITATION_MESSAGES.emailUnconfirmed, "Not known whether it was sent: the email service did not confirm it. Copy the link to be sure.");
    assert.equal(INVITATION_MESSAGES.emailNoAnswer, NO_ANSWER_LINE);
    assert.equal(INVITATION_MESSAGES.emailUpdating, `Not sent: ${REFUSALS.updating.message}`);
    assert.equal(INVITATION_MESSAGES.emailLimit, `Not sent: ${REFUSALS.email_limit.message} Copy the link instead.`);
    assert.equal(INVITATION_MESSAGES.emailOff, `Not sent: ${REFUSALS.email_off.message} Copy the link instead.`);
    // The panel's own sentence, whatever the service: the email settings, not "the service key" (wording.md, build 7).
    assert.equal(INVITATION_MESSAGES.emailKey, "Not sent: this installation's deployment key is missing or does not match, so the email settings cannot be read. Ask the person who deployed it. Copy the link instead.");
    assert.equal(INVITATION_MESSAGES.emailNotSent, "Not sent: the mail server could not take the message. Copy the link instead. A test message in Settings shows why.");
  });

  test("the service's three outcomes: accepted names the invited email; refused and not confirmed have their lines", () => {
    assert.deepEqual(outcomeOf(200, { outcome: "accepted", status: 200, recipient: RECIPIENT }), { kind: "sent", message: emailSentLine(RECIPIENT) });
    assert.deepEqual(outcomeOf(200, { outcome: "refused", status: 403, recipient: RECIPIENT }), { kind: "line", message: INVITATION_MESSAGES.emailRefused });
    assert.deepEqual(outcomeOf(200, { outcome: "unconfirmed", status: null, recipient: RECIPIENT }), { kind: "line", message: INVITATION_MESSAGES.emailUnconfirmed });
    // The installation object stopped during the send (build 6's note): the outcome alone, worded without an address.
    assert.deepEqual(outcomeOf(200, { outcome: "unconfirmed", status: null, recipient: null }), { kind: "line", message: INVITATION_MESSAGES.emailUnconfirmed });
  });

  test("each outcome of the shared list has its line: the seven that sent nothing share one, and the table matches the list", () => {
    const NOT_SENT_LINE = "Not sent: the mail server could not take the message. Copy the link instead. A test message in Settings shows why.";
    for (const outcome of ["not_reached", "secure_failed", "no_secure", "sign_in_not_offered", "not_smtp", "connection_lost", "timed_out"]) {
      assert.deepEqual(outcomeOf(200, { outcome, status: null, recipient: RECIPIENT }), { kind: "line", message: NOT_SENT_LINE }, outcome);
      assert.deepEqual(outcomeOf(200, { outcome, status: null, recipient: null }), { kind: "line", message: NOT_SENT_LINE }, outcome);
    }
    assert.deepEqual(unmatched(EMAIL_SEND_OUTCOMES, INVITATION_EMAIL_LINES), { withoutLine: [], notInList: [] });
  });

  test("a test fails for an outcome added to the list without a line, and for a line of no outcome", () => {
    assert.deepEqual(unmatched([...EMAIL_SEND_OUTCOMES, "planted_outcome"], INVITATION_EMAIL_LINES), { withoutLine: ["planted_outcome"], notInList: [] });
    assert.deepEqual(unmatched(EMAIL_SEND_OUTCOMES.slice(1), INVITATION_EMAIL_LINES), { withoutLine: [], notInList: [EMAIL_SEND_OUTCOMES[0]] });
    // An entry that is not a line counts as none: undefined, an empty string, a function for another outcome than accepted.
    for (const entry of [undefined, "", () => "x"]) {
      assert.deepEqual(unmatched(EMAIL_SEND_OUTCOMES, { ...INVITATION_EMAIL_LINES, timed_out: entry }), { withoutLine: ["timed_out"], notInList: [] });
    }
  });

  test("an outcome whose entry is not a line reads as no answer and never throws", () => {
    const body = { outcome: "accepted", status: 200, recipient: RECIPIENT };
    assert.deepEqual(outcomeOf(200, { ...body, outcome: "refused" }), { kind: "line", message: INVITATION_MESSAGES.emailRefused });
    const saved = INVITATION_EMAIL_LINES.accepted;
    try {
      INVITATION_EMAIL_LINES.accepted = undefined;
      assert.deepEqual(outcomeOf(200, body), { kind: "line", message: NO_ANSWER_LINE });
    } finally {
      INVITATION_EMAIL_LINES.accepted = saved;
    }
  });

  test("an outcome not in the list given, or in it without a line, reads as no answer; so does a list that is not given", () => {
    const body = { outcome: "planted_outcome", status: null, recipient: RECIPIENT };
    assert.deepEqual(emailOutcome(200, body, [...EMAIL_SEND_OUTCOMES, "planted_outcome"]), { kind: "line", message: NO_ANSWER_LINE });
    assert.deepEqual(emailOutcome(200, { outcome: "accepted", status: 200, recipient: RECIPIENT }, EMAIL_SEND_OUTCOMES.slice(1)), { kind: "line", message: NO_ANSWER_LINE });
    assert.deepEqual(emailOutcome(200, { outcome: "accepted", status: 200, recipient: RECIPIENT }), { kind: "line", message: NO_ANSWER_LINE });
  });

  test("the rules that cannot be loaded read as no answer, since the message may have gone, and nothing is sent again", async () => {
    let calls = 0;
    const fetcher = async () => { calls += 1; return json(200, { outcome: "accepted", status: 200, recipient: RECIPIENT }); };
    const broken = async () => { throw new Error("chunk"); };
    assert.deepEqual(await sendInvitationEmail({ accountId: "a", secret: SECRET }, fetcher, { loadHeaders: headers, loadRules: broken }), { kind: "line", message: NO_ANSWER_LINE });
    assert.equal(calls, 1);
  });

  test("with the rules not loaded a definite refusal keeps its own reading, and only a success reads as no answer", async () => {
    const broken = async () => { throw new Error("chunk"); };
    const send = (status, body) => sendInvitationEmail({ accountId: "a", secret: SECRET }, async () => json(status, body), { loadHeaders: headers, loadRules: broken });
    assert.deepEqual(await send(401, refusal("not_signed_in")), inviteOutcome(401, refusal("not_signed_in")));
    assert.deepEqual(await send(403, refusal("administrator_only")), { kind: "adminOnly", message: "Not sent: access changed." });
    assert.deepEqual(await send(429, refusal("email_limit")), { kind: "line", message: INVITATION_MESSAGES.emailLimit });
    assert.deepEqual(await send(200, { outcome: "accepted", status: 200, recipient: RECIPIENT }), { kind: "line", message: NO_ANSWER_LINE });
  });

  test("rules that never load hold up no refusal, and a success no longer than the one wait", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const stalled = () => new Promise(() => {});
    const send = (status, body) => sendInvitationEmail({ accountId: "a", secret: SECRET }, async () => json(status, body), { loadHeaders: headers, loadRules: stalled });
    assert.deepEqual(await send(429, refusal("email_limit")), { kind: "line", message: INVITATION_MESSAGES.emailLimit });
    let settled = false;
    const result = send(200, { outcome: "accepted", status: 200, recipient: RECIPIENT }).then((outcome) => { settled = true; return outcome; });
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(EMAIL_SEND_TIMEOUT_MS - 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, false);
    t.mock.timers.tick(1);
    assert.deepEqual(await result, { kind: "line", message: NO_ANSWER_LINE });
  });

  test("with no timeoutMs the request waits 65 seconds: unsettled just before, no answer after", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const never = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
    let settled = false;
    const result = sendInvitationEmail({ accountId: "a", secret: SECRET }, never, { loadHeaders: headers, loadRules }).then((outcome) => { settled = true; return outcome; });
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(64_999);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, false);
    t.mock.timers.tick(1);
    assert.deepEqual(await result, { kind: "line", message: NO_ANSWER_LINE });
  });

  test("the module's start imports nothing of shared/ but refusal.ts", () => {
    const source = readFileSync(new URL("../src/admin/invitationClient.js", import.meta.url), "utf8");
    assert.deepEqual([...source.matchAll(/^import .* from '(\.\.\/\.\.\/shared\/[^']+)'/gm)].map((match) => match[1]), ["../../shared/refusal.ts"]);
  });

  test("a success that is not the declared reply is not known to have been sent", () => {
    for (const body of [null, {}, { outcome: "sent", status: 200, recipient: RECIPIENT }, { outcome: "accepted", status: 200, recipient: null },
      { outcome: "accepted", status: "200", recipient: RECIPIENT }, { outcome: "refused", status: 1.5, recipient: RECIPIENT }, [], "accepted"]) {
      assert.deepEqual(outcomeOf(200, body), { kind: "line", message: NO_ANSWER_LINE }, JSON.stringify(body));
    }
  });

  test("the limit, email off and either deployment key refusal: \"Not sent: \", their line, and \"Copy the link instead.\"; updating its own text", () => {
    assert.deepEqual(outcomeOf(429, refusal("email_limit")), { kind: "line", message: INVITATION_MESSAGES.emailLimit });
    assert.deepEqual(outcomeOf(409, refusal("email_off")), { kind: "line", message: INVITATION_MESSAGES.emailOff });
    assert.deepEqual(outcomeOf(503, refusal("deployment_key_missing")), { kind: "line", message: INVITATION_MESSAGES.emailKey });
    assert.deepEqual(outcomeOf(503, refusal("deployment_key_mismatch")), { kind: "line", message: INVITATION_MESSAGES.emailKey });
    assert.deepEqual(outcomeOf(503, refusal("updating")), { kind: "line", message: INVITATION_MESSAGES.emailUpdating });
  });

  test("an invitation cancelled or no longer usable meanwhile shows the refusal's own text", () => {
    assert.deepEqual(outcomeOf(410, refusal("invitation_cancelled")), { kind: "line", message: REFUSALS.invitation_cancelled.message });
    assert.deepEqual(outcomeOf(410, refusal("invitation_unusable")), { kind: "line", message: REFUSALS.invitation_unusable.message });
  });

  test("a lost session, a demotion and account_changed behave as the invite does", () => {
    assert.deepEqual(outcomeOf(401, refusal("not_signed_in")), inviteOutcome(401, refusal("not_signed_in")));
    assert.deepEqual(outcomeOf(403, refusal("access_changed")), inviteOutcome(403, refusal("access_changed")));
    // Nothing was being saved, so these two read "Not sent: " (D-32).
    assert.deepEqual(outcomeOf(403, refusal("administrator_only")), { kind: "adminOnly", message: "Not sent: access changed." });
    assert.deepEqual(outcomeOf(409, refusal("account_changed")), { kind: "accountChanged", message: `Not sent: ${REFUSALS.account_changed.message}` });
  });

  test("any other failure is not known to have been sent: internal_error, invalid_input, an unknown code, a 5xx without one", () => {
    for (const [status, body] of [[500, refusal("internal_error")], [400, refusal("invalid_input", { field: "secret" })], [403, refusal("origin_refused")],
      [409, { error: { code: "no_such_code", message: "x" } }], [502, null], [500, ""]]) {
      assert.deepEqual(outcomeOf(status, body), { kind: "line", message: NO_ANSWER_LINE }, `${status} ${body?.error?.code}`);
    }
  });

  test("the secret is the link's fragment", () => {
    assert.equal(invitationSecretOf(EMAILED_LINK) === SECRET, true);
  });

  test("sends the page's account and the link's secret, nothing else, once, as JSON to the email route; its reply mapped", async () => {
    const sent = [];
    const fetcher = async (url, init) => {
      sent.push({ url, method: init.method, body: JSON.parse(init.body) });
      return json(200, { outcome: "accepted", status: 200, recipient: RECIPIENT });
    };
    const outcome = await sendInvitationEmail({ accountId: "page-account", secret: SECRET }, fetcher, { loadHeaders: headers, loadRules });
    assert.deepEqual(outcome, { kind: "sent", message: emailSentLine(RECIPIENT) });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, "/api/v1/invitations/email");
    assert.equal(sent[0].method, "POST");
    assert.deepEqual(Object.keys(sent[0].body).sort(), ["accountId", "secret"]);
    assert.equal(sent[0].body.accountId, "page-account");
    assert.equal(sent[0].body.secret === SECRET, true, "the secret sent is the link's");
  });

  test("no answer, a body cut off or a timeout is not known to have been sent, and nothing is sent again", async () => {
    let calls = 0;
    const hangUp = async () => { calls += 1; throw new TypeError("reset"); };
    assert.deepEqual(await sendInvitationEmail({ accountId: "a", secret: SECRET }, hangUp, { loadHeaders: headers, loadRules }), { kind: "line", message: NO_ANSWER_LINE });
    assert.equal(calls, 1);
    const cut = async () => ({ status: 200, headers: new Headers(), text: async () => { throw new TypeError("cut"); } });
    assert.deepEqual(await sendInvitationEmail({ accountId: "a", secret: SECRET }, cut, { loadHeaders: headers, loadRules }), { kind: "line", message: NO_ANSWER_LINE });
    const never = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
    assert.deepEqual(await sendInvitationEmail({ accountId: "a", secret: SECRET }, never, { loadHeaders: headers, loadRules, timeoutMs: 20 }), { kind: "line", message: NO_ANSWER_LINE });
    // The one wait of both requests that send a message: past a mail server's 50 seconds (D-10).
    assert.equal(EMAIL_SEND_TIMEOUT_MS, 65_000);
  });

  test("no line but the accepted one repeats the invited email, and none the secret", () => {
    for (const outcome of [outcomeOf(200, { outcome: "refused", status: 403, recipient: RECIPIENT }), outcomeOf(410, refusal("invitation_cancelled")), outcomeOf(500, null)]) {
      const text = JSON.stringify(outcome);
      assert.equal(text.includes(SECRET) || text.includes(RECIPIENT), false);
    }
  });

  test("email is working only when the settings read says so; a failed read, or one that throws, means no button (D-11)", async () => {
    const settings = (email) => ({ kind: "settings", settings: { email } });
    assert.equal(await readEmailWorking({ read: async () => settings({ service: "resend", working: true }) }), true);
    assert.equal(await readEmailWorking({ read: async () => settings({ service: "resend", working: false }) }), false);
    assert.equal(await readEmailWorking({ read: async () => settings({ service: "off", working: false }) }), false);
    for (const kind of ["noAnswer", "failed", "signedOut", "adminOnly", "accountChanged"]) {
      assert.equal(await readEmailWorking({ read: async () => ({ kind }) }), false, kind);
    }
    assert.equal(await readEmailWorking({ read: async () => { throw new Error("x"); } }), false);
  });
});

describe("too many attempts, and a refused secret", () => {
  test("too many attempts gives the wait, read or accepted, and settles that nothing was saved (SCRUM-291)", () => {
    const minute = { kind: "wait", message: "Too many attempts. Wait 1 minute before trying again." };
    assert.deepEqual(readOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 })), minute);
    assert.deepEqual(acceptOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 })), minute);
    assert.deepEqual(acceptOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 }), { afterNoAnswer: true }), minute);
    assert.equal(readOutcome(429, refusal("signin_wait")).message, "Too many attempts. Wait a few minutes before trying again.");
  });

  test("a secret the server's input check refuses is a link that does not work, read or accepted", () => {
    const refused = refusal("invalid_input", { field: "secret" });
    assert.deepEqual(readOutcome(400, refused), { kind: "unusable" });
    assert.deepEqual(acceptOutcome(400, refused), { kind: "unusable" });
  });
});
