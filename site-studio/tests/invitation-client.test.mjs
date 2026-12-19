// The invite panel's and the invitation page's outcome mapping (story 1.4, CAP-1, CAP-3, CAP-5,
// CAP-7; review finding 7). The page's flows run in browser-tests/invitation.spec.mjs.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  EMAIL_TIMEOUT_MS,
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
  submitInvite,
} from "../src/admin/invitationClient.js";
import { SETTINGS_MESSAGES } from "../src/admin/settingsClient.js";

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code]?.message ?? "x", ...extra } });
const LINK = `https://ssd.example/invite#${"A".repeat(43)}`;
const INVITATION = { inviterName: "Robin Example", installationName: "Harbourside", email: "sam@harbourside.example", name: "Sam", role: "standard" };

describe("invite", () => {
  test("a success with the declared reply gives the link and expiry", () => {
    assert.deepEqual(inviteOutcome(200, { link: LINK, expiresAt: "2026-11-28T22:00:00.000Z" }),
      { kind: "invited", link: LINK, expiresAt: "2026-11-28T22:00:00.000Z" });
    assert.equal(inviteOutcome(200, { link: "https://ssd.example/invite#short", expiresAt: "2026-11-28T22:00:00.000Z" }).kind, "refused");
    assert.equal(inviteOutcome(200, { link: LINK, expiresAt: "soon" }).kind, "refused");
    assert.equal(inviteOutcome(200, null).kind, "refused");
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
    assert.equal(inviteOutcome(500, refusal("internal_error")).message, REFUSALS.internal_error.message);
    assert.equal(inviteOutcome(503, refusal("updating")).message, "Site Survey Design is updating. Try again in a moment.");
    assert.equal(inviteOutcome(502, null).message, "The server could not be reached. Check the connection and try again.");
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
    assert.deepEqual(acceptOutcome(200, { name: "Sam" }), { kind: "accepted", name: "Sam" });
    assert.deepEqual(acceptOutcome(200, null), { kind: "failed" });
  });

  test("an unusable link, a full queue and named fields have their own outcomes", () => {
    assert.deepEqual(acceptOutcome(410, refusal("invitation_unusable")), { kind: "unusable" });
    assert.deepEqual(acceptOutcome(503, refusal("signin_busy")), { kind: "busy" });
    assert.deepEqual(acceptOutcome(400, refusal("invalid_input", { field: "password" })), { kind: "field", field: "password" });
    assert.deepEqual(acceptOutcome(400, refusal("invalid_input", { field: "name" })), { kind: "field", field: "name" });
  });

  test("a cancelled invitation is the unusable view with invitation_cancelled's message (story 1.11, D-8)", () => {
    assert.deepEqual(acceptOutcome(410, refusal("invitation_cancelled")), { kind: "unusable", message: INVITATION_MESSAGES.cancelled });
  });

  test("any other failure says the password may have been set (review finding 7)", () => {
    for (const [status, body] of [[500, refusal("internal_error")], [503, refusal("updating")], [403, refusal("origin_refused")], [400, refusal("invalid_input", { field: "secret" })], [502, null]]) {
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
    for (const message of Object.values(INVITATION_MESSAGES)) assert.equal(message.includes(typed), false);
  });
});

// Story 1.17, spec 9 (D-10, D-11; wording.md "Invite panel"; criteria 4, 15, 20): "Email it" beside Copy
// link. The panel's flows run in browser-tests/email.spec.mjs and users-invite.spec.mjs.
describe("Email it (story 1.17, spec 9)", () => {
  const SECRET = "B".repeat(43);
  const EMAILED_LINK = `https://ssd.example/invite#${SECRET}`;
  const RECIPIENT = "sam@harbourside.example";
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
    assert.equal(INVITATION_MESSAGES.emailKey, `Not sent: ${SETTINGS_MESSAGES.email.deploymentKey} Copy the link instead.`);
  });

  test("the service's three outcomes: accepted names the invited email; refused and not confirmed have their lines", () => {
    assert.deepEqual(emailOutcome(200, { outcome: "accepted", status: 200, recipient: RECIPIENT }), { kind: "sent", message: emailSentLine(RECIPIENT) });
    assert.deepEqual(emailOutcome(200, { outcome: "refused", status: 403, recipient: RECIPIENT }), { kind: "line", message: INVITATION_MESSAGES.emailRefused });
    assert.deepEqual(emailOutcome(200, { outcome: "unconfirmed", status: null, recipient: RECIPIENT }), { kind: "line", message: INVITATION_MESSAGES.emailUnconfirmed });
    // The installation object stopped during the send (build 6's note): the outcome alone, worded without an address.
    assert.deepEqual(emailOutcome(200, { outcome: "unconfirmed", status: null, recipient: null }), { kind: "line", message: INVITATION_MESSAGES.emailUnconfirmed });
  });

  test("a success that is not the declared reply is not known to have been sent", () => {
    for (const body of [null, {}, { outcome: "sent", status: 200, recipient: RECIPIENT }, { outcome: "accepted", status: 200, recipient: null },
      { outcome: "accepted", status: "200", recipient: RECIPIENT }, { outcome: "refused", status: 1.5, recipient: RECIPIENT }, [], "accepted"]) {
      assert.deepEqual(emailOutcome(200, body), { kind: "line", message: NO_ANSWER_LINE }, JSON.stringify(body));
    }
  });

  test("the limit, email off and either deployment key refusal: \"Not sent: \", their line, and \"Copy the link instead.\"; updating its own text", () => {
    assert.deepEqual(emailOutcome(429, refusal("email_limit")), { kind: "line", message: INVITATION_MESSAGES.emailLimit });
    assert.deepEqual(emailOutcome(409, refusal("email_off")), { kind: "line", message: INVITATION_MESSAGES.emailOff });
    assert.deepEqual(emailOutcome(503, refusal("deployment_key_missing")), { kind: "line", message: INVITATION_MESSAGES.emailKey });
    assert.deepEqual(emailOutcome(503, refusal("deployment_key_mismatch")), { kind: "line", message: INVITATION_MESSAGES.emailKey });
    assert.deepEqual(emailOutcome(503, refusal("updating")), { kind: "line", message: INVITATION_MESSAGES.emailUpdating });
  });

  test("an invitation cancelled or no longer usable meanwhile shows the refusal's own text", () => {
    assert.deepEqual(emailOutcome(410, refusal("invitation_cancelled")), { kind: "line", message: REFUSALS.invitation_cancelled.message });
    assert.deepEqual(emailOutcome(410, refusal("invitation_unusable")), { kind: "line", message: REFUSALS.invitation_unusable.message });
  });

  test("a lost session, a demotion and account_changed behave as the invite does", () => {
    assert.deepEqual(emailOutcome(401, refusal("not_signed_in")), inviteOutcome(401, refusal("not_signed_in")));
    assert.deepEqual(emailOutcome(403, refusal("access_changed")), inviteOutcome(403, refusal("access_changed")));
    // Nothing was being saved, so these two read "Not sent: " (D-32).
    assert.deepEqual(emailOutcome(403, refusal("administrator_only")), { kind: "adminOnly", message: "Not sent: access changed." });
    assert.deepEqual(emailOutcome(409, refusal("account_changed")), { kind: "accountChanged", message: `Not sent: ${REFUSALS.account_changed.message}` });
  });

  test("any other failure is not known to have been sent: internal_error, invalid_input, an unknown code, a 5xx without one", () => {
    for (const [status, body] of [[500, refusal("internal_error")], [400, refusal("invalid_input", { field: "secret" })], [403, refusal("origin_refused")],
      [409, { error: { code: "no_such_code", message: "x" } }], [502, null], [500, ""]]) {
      assert.deepEqual(emailOutcome(status, body), { kind: "line", message: NO_ANSWER_LINE }, `${status} ${body?.error?.code}`);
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
    const outcome = await sendInvitationEmail({ accountId: "page-account", secret: SECRET }, fetcher, { loadHeaders: headers });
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
    assert.deepEqual(await sendInvitationEmail({ accountId: "a", secret: SECRET }, hangUp, { loadHeaders: headers }), { kind: "line", message: NO_ANSWER_LINE });
    assert.equal(calls, 1);
    const cut = async () => ({ status: 200, headers: new Headers(), text: async () => { throw new TypeError("cut"); } });
    assert.deepEqual(await sendInvitationEmail({ accountId: "a", secret: SECRET }, cut, { loadHeaders: headers }), { kind: "line", message: NO_ANSWER_LINE });
    const never = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
    assert.deepEqual(await sendInvitationEmail({ accountId: "a", secret: SECRET }, never, { loadHeaders: headers, timeoutMs: 20 }), { kind: "line", message: NO_ANSWER_LINE });
    // Well past the server's 10 seconds for the service (D-2): a service that never answers is the server's "not confirmed".
    assert.equal(EMAIL_TIMEOUT_MS > 10_000, true);
  });

  test("no line but the accepted one repeats the invited email, and none the secret", () => {
    for (const outcome of [emailOutcome(200, { outcome: "refused", status: 403, recipient: RECIPIENT }), emailOutcome(410, refusal("invitation_cancelled")), emailOutcome(500, null)]) {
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
