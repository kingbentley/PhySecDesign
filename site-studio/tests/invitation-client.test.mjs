// The invite panel's and the invitation page's outcome mapping (story 1.4, CAP-1, CAP-3, CAP-5,
// CAP-7; review finding 7). The page's flows run in browser-tests/invitation.spec.mjs.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import { INVITATION_MESSAGES, INVITATION_PROJECT_ROLES, acceptOutcome, inviteOutcome, readOutcome, submitInvite } from "../src/admin/invitationClient.js";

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
