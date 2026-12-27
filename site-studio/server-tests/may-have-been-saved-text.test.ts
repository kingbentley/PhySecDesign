import { describe, expect, it } from "vitest";
import { OPERATIONS } from "../server/objects/operations";
import { REFUSALS } from "../shared/refusal";
import { changePassword, saveName, signOutOthers } from "../src/account/accountClient.js";
import { createAccessToken, revokeAccessToken } from "../src/account/accessTokensClient.js";
import { confirmTwoStep, freshRecoveryCodes, startTwoStep, turnOffTwoStep } from "../src/account/twoStepClient.js";
import { sendInvitationEmail, submitInvite } from "../src/admin/invitationClient.js";
import { sendMemberChange } from "../src/admin/membersClient.js";
import { SETTINGS_MESSAGES, sendEmailTest, sendSettingsSave } from "../src/admin/settingsClient.js";
import { sendAccountChange, sendSecurityChange } from "../src/admin/usersClient.js";
import { createProject } from "../src/projects/projectsClient.js";

// What a signed-in page says when the server answers that a change may have been saved (story 12.1, story 3; INV-2):
// every change and every sent message the objects know, by its operation, through the client function that sends it.
// The table must name each of them, so a change added later fails here until it is given its line, or the reason why
// no signed-in page sends it.

type Outcome = { kind: string; message?: string | null };
type Row = { path: string; says: string; send: (fetcher: typeof fetch) => Promise<Outcome> };

const GENERAL = "The server stopped before it could answer, so this may have been saved. Check before you try again.";
const PERSON = "Not known whether this was saved: there was no answer from the server. Read this person again before trying once more.";
const MEMBERS = "Not known whether this was saved: there was no answer from the server. The members were read again: check them before trying once more.";
const SETTINGS = "Not known whether this was saved: there was no answer. Reload to check before saving again.";

const ME = "account-1";
const account = (change: string, path: string): Row =>
  ({ path, says: PERSON, send: (fetcher) => sendAccountChange(change, { accountId: ME, userId: "user-1", version: 1 }, { fetcher }) });
const security = (change: string, path: string, says = PERSON): Row => ({
  path, says, send: (fetcher) => sendSecurityChange(change, { accountId: ME, userId: "user-1", version: 1, linkId: "link-1", required: true, tokenId: "token-1" }, { fetcher }),
});
const member = (change: string, path: string): Row =>
  ({ path, says: MEMBERS, send: (fetcher) => sendMemberChange(change, { accountId: ME, projectId: "project-1", memberId: "user-1", role: "viewer", version: 1 }, { fetcher }) });
// These outcomes hold no line: the page shows the group's own.
const settings = (group: string, path: string): Row =>
  ({ path, says: SETTINGS, send: async (fetcher) => ({ message: SETTINGS_MESSAGES.noAnswer, ...(await sendSettingsSave(group, { accountId: ME, version: 1 }, { fetcher })) }) });

const NOT_SIGNED_IN = "a page for a person who is not signed in (story 2)";
const TESTS_ONLY = "no page: only in an acceptance build or the test build";

const CHANGES: Record<string, Row | string> = {
  createFirstAdministrator: NOT_SIGNED_IN,
  completeSignIn: NOT_SIGNED_IN,
  secondStep: NOT_SIGNED_IN,
  useResetLink: NOT_SIGNED_IN,
  askPasswordReset: NOT_SIGNED_IN,
  adminRecoveryUse: NOT_SIGNED_IN,
  acceptInvitation: NOT_SIGNED_IN,
  activitySeed: TESTS_ONLY,
  testChange: TESTS_ONLY,
  endOtherSessions: { path: "/api/v1/account/sessions/sign-out-others", says: GENERAL, send: (fetcher) => signOutOthers({ accountId: ME }, fetcher) },
  changeName: { path: "/api/v1/account/name", says: GENERAL, send: (fetcher) => saveName({ accountId: ME, name: "Sam" }, fetcher) },
  changePassword: {
    path: "/api/v1/account/password", says: "The change may have been made. If your current password no longer works, sign in with the new one.",
    send: (fetcher) => changePassword({ accountId: ME, currentPassword: "x", newPassword: "y" }, fetcher),
  },
  createAccessToken: {
    path: "/api/v1/account/access-tokens",
    says: "Not known whether the token was created: there was no answer. Look in the list. If it is there, revoke it and create another.",
    send: (fetcher) => createAccessToken({ accountId: ME }, fetcher),
  },
  revokeAccessToken: {
    path: "/api/v1/account/access-tokens/revoke", says: "Not known whether the token was revoked: there was no answer. The list was read again.",
    send: (fetcher) => revokeAccessToken({ accountId: ME, tokenId: "token-1" }, fetcher),
  },
  startTwoStep: { path: "/api/v1/account/two-step/start", says: GENERAL, send: (fetcher) => startTwoStep({ password: "x" }, fetcher) },
  confirmTwoStep: {
    path: "/api/v1/account/two-step/confirm",
    says: "Two-step verification may be on, but its recovery codes cannot be shown. Sign in with your authenticator app, then make new codes in My account.",
    send: (fetcher) => confirmTwoStep({ setupId: "0".repeat(32), code: "000000" }, fetcher),
  },
  turnOffTwoStep: { path: "/api/v1/account/two-step/turn-off", says: GENERAL, send: (fetcher) => turnOffTwoStep({ password: "x" }, fetcher) },
  renewRecoveryCodes: {
    path: "/api/v1/account/two-step/recovery-codes",
    says: "New recovery codes may have been made, but they cannot be shown. The old ones may no longer work. Make new ones.",
    send: (fetcher) => freshRecoveryCodes({ password: "x", code: "000000" }, fetcher),
  },
  createProject: {
    path: "/api/v1/projects", says: "The project may have been created. Check the list before trying again.",
    send: (fetcher) => createProject({ accountId: ME, name: "Harbour", scopeName: "Site" }, { fetcher }),
  },
  addProjectMember: member("add", "/api/v1/project/members"),
  changeProjectMemberRole: member("role", "/api/v1/project/members/role"),
  removeProjectMember: member("remove", "/api/v1/project/members/remove"),
  renameAccount: account("rename", "/api/v1/accounts/name"),
  changeAccountRole: account("role", "/api/v1/accounts/role"),
  deactivateAccount: account("deactivate", "/api/v1/accounts/deactivate"),
  reactivateAccount: account("reactivate", "/api/v1/accounts/reactivate"),
  changeAccountEmail: account("email", "/api/v1/accounts/email"),
  signAccountOut: account("signOut", "/api/v1/accounts/sign-out"),
  issueResetLink: security("resetLink", "/api/v1/accounts/reset-link", "The reset link may have been made, but it cannot be shown. Issue a new one."),
  // Unused links shows its own line for these two; users-links.spec.mjs reads it on the page.
  cancelResetLink: security("resetLinkCancel", "/api/v1/accounts/reset-link/cancel"),
  cancelInvitation: security("invitationCancel", "/api/v1/invitations/cancel"),
  resetAccountTwoStep: security("twoStepReset", "/api/v1/accounts/two-step/reset"),
  requireAccountTwoStep: security("twoStepRequire", "/api/v1/accounts/two-step/require"),
  revokeAccountToken: security("tokenRevoke", "/api/v1/accounts/tokens/revoke"),
  settingsInstallation: settings("installation", "/api/v1/settings/installation"),
  settingsSignIn: settings("signIn", "/api/v1/settings/sign-in"),
  settingsMaps: settings("maps", "/api/v1/settings/maps"),
  settingsEmail: settings("email", "/api/v1/settings/email"),
  settingsAgentAccess: settings("agentAccess", "/api/v1/settings/agent-access"),
  settingsEmailTest: {
    path: "/api/v1/settings/email/test", says: "Not known whether the message was sent: there was no answer. Check the mailbox before trying again.",
    send: async (fetcher) => ({ message: SETTINGS_MESSAGES.email.testNoAnswer, ...(await sendEmailTest({ accountId: ME, version: 1 }, { fetcher })) }),
  },
  createInvitation: {
    path: "/api/v1/invitations", says: "The invitation may have been made, but its link cannot be shown. Make a new one.",
    send: (fetcher) => submitInvite({ accountId: ME, email: "sam@example.com", name: "Sam", role: "standard", projects: [] }, fetcher),
  },
  emailInvitation: {
    path: "/api/v1/invitations/email", says: "Not known whether it was sent: there was no answer. Copy the link to be sure.",
    send: (fetcher) => sendInvitationEmail({ accountId: ME, secret: "x" }, fetcher),
  },
};

describe("a change that may have been saved, on the pages of a signed-in person", () => {
  it("names every change and every sent message of the objects, and nothing else", () => {
    const changing = Object.entries(OPERATIONS).filter(([, kind]) => kind === "change" || kind === "sending").map(([operation]) => operation);
    expect(Object.keys(CHANGES).sort()).toEqual(changing.sort());
  });

  for (const [operation, row] of Object.entries(CHANGES)) {
    if (typeof row === "string") continue;
    it(`${operation}: says so, never that it was not saved, not sent or that the server could not be reached; sent once`, async () => {
      const sent: string[] = [];
      const { status, message } = REFUSALS.may_have_been_saved;
      const outcome = await row.send((async (url: string) => {
        sent.push(url);
        return new Response(JSON.stringify({ error: { code: "may_have_been_saved", message } }), { status, headers: { "content-type": "application/json" } });
      }) as unknown as typeof fetch);
      expect(sent).toEqual([row.path]);
      expect(outcome.message).toBe(row.says);
      expect(outcome.message).not.toMatch(/not saved|not sent|could not be reached/i);
      // "Email it" shows every line the same way; the others act on the kind: they read again.
      expect(outcome.kind).toBe(operation === "emailInvitation" ? "line" : "noAnswer");
    });
  }

  it("a confirm that may have turned two-step verification on has the session read again; an issued reset link's line outlasts a read that finds it", async () => {
    expect(await (CHANGES.confirmTwoStep as Row).send(answered)).toMatchObject({ noAnswer: true });
    expect(await (CHANGES.issueResetLink as Row).send(answered)).toMatchObject({ notShown: true });
    expect(await (CHANGES.cancelResetLink as Row).send(answered)).not.toHaveProperty("notShown");
  });
});

const answered = (async () => new Response(JSON.stringify({ error: { code: "may_have_been_saved", message: "" } }), { status: 500 })) as unknown as typeof fetch;
