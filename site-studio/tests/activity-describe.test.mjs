// The activity log's words and marks (story 1.14, spec 1; D-7, D-10): `describeEntry` answers each
// kind's Who, What and Detail cells in `wording.md`'s exact text, for every variant, and `marksOf`
// answers D-7's marks. Also pins the kinds, groups and failure reasons to `wording.md`, and the read's
// query string (D-8). Every name, email and address is made up for the test.
import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";

// shared/activity.ts imports shared/accounts without an extension, as the bundler and workerd resolve
// it, so a relative import that is not found is resolved to the same path with `.ts` (the hook
// admin-recovery-secret.test.mjs uses).
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const {
  ACTIVITY_DETAILS,
  ACTIVITY_GROUPS,
  ACTIVITY_KINDS,
  ACTIVITY_MARK_LABELS,
  activityActor,
  activityEntry,
  activityReadInput,
  activityReadReply,
  describeEntry,
  FAILURE_REASONS,
  marksOf,
} = await import("../shared/activity.ts");
const { csvCell, csvFile } = await import("../src/admin/activityExport.js");
const { ACCESS_TOKEN_KINDS, ACCESS_TOKEN_REVOKED_REASONS } = await import("../shared/accessTokens.ts");

const AT = "2026-12-09T14:03:22.000Z";
const LATER = "2026-12-09T14:03:59.000Z";
const EXPIRES = "2026-12-10T14:03:22.000Z";
/** The caller's time format (D-19): marked so the test sees where a time goes. */
const formatTime = (iso) => `<${iso}>`;

const ANA = { id: "account-ana", name: "Ana Admin", email: "ana@acme.test" };
const BEN = { id: "account-ben", name: "Ben Builder", email: "ben@acme.test" };
const PROJECT = { id: "8f0c2a1e-0000-4000-8000-000000000001", name: "Harbour depot" };

/** An entry as the read answers it: by Ana unless said, about nobody, no project, no network address. */
function entry(kind, detail, extra = {}) {
  return {
    id: 1,
    at: AT,
    lastAt: AT,
    kind,
    actor: { kind: "account", id: ANA.id, name: ANA.name, email: ANA.email, via: null },
    subject: null,
    project: null,
    networkAddress: null,
    count: 1,
    detail,
    accounts: [],
    ...extra,
  };
}

const admin = { viaAdministration: true };
/** Ana, acting through the access token named `tokenName` (story 1.19, D-19). */
const viaAgent = (tokenName) => ({ actor: { kind: "account", id: ANA.id, name: ANA.name, email: ANA.email, via: { tokenId: "token-1", tokenName } } });
const NO_ONE = { id: null, name: null, email: null, via: null };
const about = (person = BEN) => ({ subject: person });
const from = (address) => ({ networkAddress: address });
const network = (address) => ({ actor: { kind: "network", id: null, name: null, email: null, via: null }, networkAddress: address });

/** Every kind and variant of `wording.md`, with its Who, What and Detail, and its marks. */
const CASES = [
  // Sign-ins and sign-outs.
  ["signed_in, password", entry("signed_in", { method: "password" }, from("192.0.2.7")), "Ana Admin", "Signed in", "With a password. From 192.0.2.7.", []],
  [
    "signed_in, two-step code",
    entry("signed_in", { method: "password_and_code" }, from("2001:db8:1:2::/64")),
    "Ana Admin",
    "Signed in",
    "With a password and a two-step code. From 2001:db8:1:2::/64.",
    [],
  ],
  [
    "signed_in, recovery code, unknown network address",
    entry("signed_in", { method: "password_and_recovery_code" }, from("unknown")),
    "Ana Admin",
    "Signed in",
    "With a password and a recovery code. From a network address not known.",
    [],
  ],
  ["signed_out", entry("signed_out", {}), "Ana Admin", "Signed out", "This browser's session ended.", []],
  ["signed_out_elsewhere, ended", entry("signed_out_elsewhere", { sessionsEnded: true }), "Ana Admin", "Signed out everywhere else", "Every other session of this account ended.", []],
  ["signed_out_elsewhere, none live", entry("signed_out_elsewhere", { sessionsEnded: false }), "Ana Admin", "Signed out everywhere else", "No other session was live.", []],
  [
    "signed_out_everywhere, ended",
    entry("signed_out_everywhere", { sessionsEnded: true, ...admin }, about()),
    "Ana Admin",
    "Signed out everywhere",
    "Account: Ben Builder (ben@acme.test). Every session ended.",
    ["administrative"],
  ],
  [
    "signed_out_everywhere, none live",
    entry("signed_out_everywhere", { sessionsEnded: false, ...admin }, about()),
    "Ana Admin",
    "Signed out everywhere",
    "Account: Ben Builder (ben@acme.test). No session was live.",
    ["administrative"],
  ],
  // Failed sign-ins.
  [
    "signin_failed, one unknown address",
    entry("signin_failed", { reasons: { unknown_address: 1 }, otherAccounts: 0 }, network("192.0.2.7")),
    "192.0.2.7",
    "Failed sign-in",
    "1 failed: unknown address ×1. Accounts tried: none.",
    ["failed"],
  ],
  [
    "signin_failed, a second step not completed beside wrong codes",
    entry(
      "signin_failed",
      { reasons: { second_step_not_completed: 1, wrong_code: 2 }, otherAccounts: 0 },
      { ...network("192.0.2.7"), count: 3, lastAt: LATER, accounts: [{ ...ANA, count: 3 }] },
    ),
    "192.0.2.7",
    "Failed sign-in",
    "3 failed: wrong two-step code ×2, second step not completed after a correct password ×1. " +
      `Accounts tried: Ana Admin (ana@acme.test) ×3. 3 attempts, the last at <${LATER}>.`,
    ["failed"],
  ],
  [
    "signin_failed, grouped, accounts named, others counted",
    entry(
      "signin_failed",
      { reasons: { wrong_password: 3, unknown_address: 2, deactivated: 1, wrong_code: 0 }, otherAccounts: 5 },
      {
        ...network("2001:db8:1:2::/64"),
        count: 6,
        lastAt: LATER,
        accounts: [
          { ...ANA, count: 2 },
          { ...BEN, count: 1 },
        ],
      },
    ),
    "2001:db8:1:2::/64",
    "Failed sign-in",
    "6 failed: wrong password ×3, unknown address ×2, deactivated account ×1. " +
      "Accounts tried: Ana Admin (ana@acme.test) ×2, Ben Builder (ben@acme.test) ×1; and 5 more failures on other accounts. " +
      `6 attempts, the last at <${LATER}>.`,
    ["failed"],
  ],
  [
    "signin_failed, one more failure on another account (singular)",
    entry(
      "signin_failed",
      { reasons: { wrong_password: 2 }, otherAccounts: 1 },
      { ...network("192.0.2.7"), count: 2, lastAt: LATER, accounts: [{ ...ANA, count: 1 }] },
    ),
    "192.0.2.7",
    "Failed sign-in",
    "2 failed: wrong password ×2. " + `Accounts tried: Ana Admin (ana@acme.test) ×1; and 1 more failure on another account. 2 attempts, the last at <${LATER}>.`,
    ["failed"],
  ],
  [
    "signin_failed, second-step reasons and waits, unknown network address",
    entry(
      "signin_failed",
      { reasons: { wait: 1, wrong_recovery_code: 1, wrong_code: 2 }, otherAccounts: 0 },
      { ...network("unknown"), count: 4, lastAt: LATER, accounts: [{ ...ANA, count: 4 }] },
    ),
    "Network address not known",
    "Failed sign-in",
    "4 failed: wrong two-step code ×2, wrong recovery code ×1, refused while waiting ×1. " +
      `Accounts tried: Ana Admin (ana@acme.test) ×4. 4 attempts, the last at <${LATER}>.`,
    ["failed"],
  ],
  [
    "signin_failed, overflow",
    entry("signin_failed", { reasons: { unknown_address: 2 }, otherAccounts: 0 }, { ...network(null), count: 2, lastAt: LATER }),
    "Many network addresses",
    "Failed sign-in",
    `2 failed: unknown address ×2. Accounts tried: none. 2 attempts, the last at <${LATER}>.`,
    ["failed"],
  ],
  [
    "admin_recovery_failed, one",
    entry("admin_recovery_failed", { reasons: { wrong_code: 1 } }, network("192.0.2.7")),
    "192.0.2.7",
    "Failed administrator recovery",
    "1 failed: wrong administrator recovery code ×1.",
    ["failed"],
  ],
  [
    "admin_recovery_failed, several",
    entry("admin_recovery_failed", { reasons: { wrong_code: 2, wait: 1 } }, { ...network("192.0.2.7"), count: 3, lastAt: LATER }),
    "192.0.2.7",
    "Failed administrator recovery",
    `3 failed: wrong administrator recovery code ×2, refused while waiting ×1. 3 attempts, the last at <${LATER}>.`,
    ["failed"],
  ],
  // Passwords and two-step verification.
  ["password_changed, ended", entry("password_changed", { sessionsEnded: true, resetLinkCancelled: false }), "Ana Admin", "Password changed", "Other sessions ended.", []],
  [
    "password_changed, ended, link cancelled",
    entry("password_changed", { sessionsEnded: true, resetLinkCancelled: true }),
    "Ana Admin",
    "Password changed",
    "Other sessions ended. The unused reset link was cancelled.",
    [],
  ],
  ["password_changed, none live", entry("password_changed", { sessionsEnded: false, resetLinkCancelled: false }), "Ana Admin", "Password changed", "No other session was live.", []],
  [
    "password_changed, none live, link cancelled",
    entry("password_changed", { sessionsEnded: false, resetLinkCancelled: true }),
    "Ana Admin",
    "Password changed",
    "No other session was live. The unused reset link was cancelled.",
    [],
  ],
  [
    "password_reset",
    entry("password_reset", { issuerName: "Ana Admin" }, { ...about(), ...from("192.0.2.7"), actor: { kind: "link_holder", id: null, name: null, email: null, via: null } }),
    "Holder of a reset link",
    "Password reset with a reset link",
    "Account: Ben Builder (ben@acme.test). Link issued by Ana Admin. Every session ended. From 192.0.2.7.",
    [],
  ],
  // Story 1.17 (spec 3, D-9, D-15): the same kind for an emailed link, which has no issuer.
  [
    "password_reset, with an emailed link (story 1.17, D-15)",
    entry("password_reset", { emailed: true }, { ...about(), ...from("192.0.2.7"), actor: { kind: "link_holder", id: null, name: null, email: null, via: null } }),
    "Holder of a reset link",
    "Password reset with a reset link",
    "Account: Ben Builder (ben@acme.test). Used an emailed reset link. Every session ended. From 192.0.2.7.",
    [],
  ],
  ["recovery_codes_renewed", entry("recovery_codes_renewed", {}), "Ana Admin", "Recovery codes renewed", "The earlier recovery codes no longer work.", []],
  ["two_step_on", entry("two_step_on", {}), "Ana Admin", "Two-step verification turned on", "", []],
  ["two_step_off", entry("two_step_off", {}), "Ana Admin", "Two-step verification turned off", "", []],
  [
    "two_step_reset",
    entry("two_step_reset", admin, about()),
    "Ana Admin",
    "Two-step verification reset",
    "Account: Ben Builder (ben@acme.test). Set-up is offered at their next sign-in.",
    ["administrative"],
  ],
  ["two_step_required", entry("two_step_required", admin, about()), "Ana Admin", "Two-step verification required", "Account: Ben Builder (ben@acme.test).", ["administrative"]],
  [
    "two_step_not_required",
    entry("two_step_not_required", admin, about()),
    "Ana Admin",
    "Two-step verification no longer required",
    "Account: Ben Builder (ben@acme.test).",
    ["administrative"],
  ],
  // Invitations and reset links.
  [
    "invitation_issued, with projects",
    entry("invitation_issued", {
      email: "cara@acme.test",
      role: "standard",
      projects: [
        { name: "Harbour depot", role: "editor" },
        { name: "Head office", role: "viewer" },
      ],
      expiresAt: EXPIRES,
      replaced: false,
      ...admin,
    }),
    "Ana Admin",
    "Invitation issued",
    `To cara@acme.test as Standard user. Projects: Harbour depot (Editor), Head office (Viewer). Expires <${EXPIRES}>.`,
    ["administrative"],
  ],
  [
    "invitation_issued, no project",
    entry("invitation_issued", { email: "cara@acme.test", role: "administrator", projects: [], expiresAt: EXPIRES, replaced: false, ...admin }),
    "Ana Admin",
    "Invitation issued",
    `To cara@acme.test as Administrator. Projects: none. Expires <${EXPIRES}>.`,
    ["administrative"],
  ],
  [
    "invitation_issued, replacing an earlier one",
    entry("invitation_issued", { email: "cara@acme.test", role: "standard", projects: [], expiresAt: EXPIRES, replaced: true, ...admin }),
    "Ana Admin",
    "Invitation issued",
    `To cara@acme.test as Standard user. Projects: none. Expires <${EXPIRES}>. It replaces the earlier invitation to this email.`,
    ["administrative"],
  ],
  [
    "invitation_accepted, several projects",
    entry("invitation_accepted", { role: "standard", inviterName: "Ana Admin", projectsAdded: 3 }, { ...from("192.0.2.7"), actor: { kind: "account", ...BEN, via: null } }),
    "Ben Builder",
    "Invitation accepted",
    "Account created as Standard user, invited by Ana Admin. Added to 3 projects. Signed in. From 192.0.2.7.",
    [],
  ],
  [
    "invitation_accepted, one project",
    entry("invitation_accepted", { role: "standard", inviterName: "Ana Admin", projectsAdded: 1 }, { ...from("192.0.2.7"), actor: { kind: "account", ...BEN, via: null } }),
    "Ben Builder",
    "Invitation accepted",
    "Account created as Standard user, invited by Ana Admin. Added to 1 project. Signed in. From 192.0.2.7.",
    [],
  ],
  [
    "invitation_accepted, no project",
    entry("invitation_accepted", { role: "administrator", inviterName: "Ana Admin", projectsAdded: 0 }, { ...from("unknown"), actor: { kind: "account", ...BEN, via: null } }),
    "Ben Builder",
    "Invitation accepted",
    "Account created as Administrator, invited by Ana Admin. Added to no project. Signed in. From a network address not known.",
    [],
  ],
  ["invitation_cancelled", entry("invitation_cancelled", { email: "cara@acme.test", ...admin }), "Ana Admin", "Invitation cancelled", "To cara@acme.test.", ["administrative"]],
  [
    "reset_link_issued",
    entry("reset_link_issued", { expiresAt: EXPIRES, ...admin }, about()),
    "Ana Admin",
    "Reset link issued",
    `Account: Ben Builder (ben@acme.test). Expires <${EXPIRES}>.`,
    ["administrative"],
  ],
  ["reset_link_cancelled", entry("reset_link_cancelled", admin, about()), "Ana Admin", "Reset link cancelled", "Account: Ben Builder (ben@acme.test).", ["administrative"]],
  // Story 1.17 (D-15): a reset link sent by email, confirmed by the service or not.
  [
    "reset_link_emailed, confirmed",
    entry("reset_link_emailed", { expiresAt: EXPIRES, confirmed: true }, { ...network("192.0.2.7"), ...about() }),
    "192.0.2.7",
    "Reset link emailed",
    `Account: Ben Builder (ben@acme.test). Asked for on the sign-in page. Expires <${EXPIRES}>.`,
    [],
  ],
  // The whole-story review (D-33): it cancelled an administrator's unused link.
  [
    "reset_link_emailed, an administrator's earlier link cancelled",
    entry("reset_link_emailed", { expiresAt: EXPIRES, confirmed: true, issuedLinkCancelled: true }, { ...network("192.0.2.7"), ...about() }),
    "192.0.2.7",
    "Reset link emailed",
    `Account: Ben Builder (ben@acme.test). Asked for on the sign-in page. Expires <${EXPIRES}>. The earlier unused reset link was cancelled.`,
    [],
  ],
  [
    "reset_link_emailed, not confirmed, unknown network address",
    entry("reset_link_emailed", { expiresAt: EXPIRES, confirmed: false }, { ...network("unknown"), ...about() }),
    "Network address not known",
    "Reset link emailed",
    `Account: Ben Builder (ben@acme.test). Asked for on the sign-in page. Expires <${EXPIRES}>. The email service did not confirm the message.`,
    [],
  ],
  // Story 1.17 (D-8, D-15): an owner's notice not sent, by the administrator whose issue made it.
  [
    "reset_notice_not_sent",
    entry("reset_notice_not_sent", admin, about()),
    "Ana Admin",
    "Reset notice not sent",
    "Account: Ben Builder (ben@acme.test). The email telling the account's owner that an administrator issued a reset link was not sent or not confirmed.",
    ["administrative"],
  ],
  // Story 1.17 (D-15): a message limit reached, each of wording.md's four sentences.
  [
    "email_limit_reached, the installation's, through Administration",
    entry("email_limit_reached", { limit: "installation", ...admin }),
    "Ana Admin",
    "Message limit reached",
    "100 messages an hour from this installation.",
    ["administrative"],
  ],
  [
    "email_limit_reached, a network address's",
    entry("email_limit_reached", { limit: "address" }, network("192.0.2.7")),
    "192.0.2.7",
    "Message limit reached",
    '10 "Forgot password" requests an hour from this network address.',
    [],
  ],
  [
    "email_limit_reached, an account's",
    entry("email_limit_reached", { limit: "account" }, { ...network("unknown"), ...about() }),
    "Network address not known",
    "Message limit reached",
    "Account: Ben Builder (ben@acme.test). 3 reset messages an hour to this account.",
    [],
  ],
  [
    "email_limit_reached, more network addresses",
    entry("email_limit_reached", { limit: "more_addresses" }, network("192.0.2.7")),
    "192.0.2.7",
    "Message limit reached",
    'More network addresses reached the "Forgot password" limit.',
    [],
  ],
  // Accounts and roles.
  [
    "setup_completed",
    entry("setup_completed", { installationName: "Acme Security" }, from("192.0.2.7")),
    "Ana Admin",
    "Set-up completed",
    "Installation Acme Security created. First administrator: Ana Admin (ana@acme.test). From 192.0.2.7.",
    ["administrative"],
  ],
  [
    "name_changed, through Administration",
    entry("name_changed", { from: "Ben B", to: "Ben Builder", ...admin }, about()),
    "Ana Admin",
    "Name changed",
    "Account: Ben Builder (ben@acme.test). From Ben B to Ben Builder.",
    ["administrative"],
  ],
  ["name_changed, own", entry("name_changed", { from: "Ana A", to: "Ana Admin" }), "Ana Admin", "Name changed", "From Ana A to Ana Admin.", []],
  [
    "email_changed, nothing ended",
    entry("email_changed", { from: "ben@old.test", to: "ben@acme.test", sessionsEnded: false, resetLinkCancelled: false, ...admin }, about()),
    "Ana Admin",
    "Email changed",
    "Account: Ben Builder. From ben@old.test to ben@acme.test.",
    ["administrative"],
  ],
  [
    "email_changed, sessions ended and link cancelled",
    entry("email_changed", { from: "ben@old.test", to: "ben@acme.test", sessionsEnded: true, resetLinkCancelled: true, ...admin }, about()),
    "Ana Admin",
    "Email changed",
    "Account: Ben Builder. From ben@old.test to ben@acme.test. Every session ended. Their unused reset link was cancelled.",
    ["administrative"],
  ],
  [
    "email_changed, link cancelled only",
    entry("email_changed", { from: "ben@old.test", to: "ben@acme.test", sessionsEnded: false, resetLinkCancelled: true, ...admin }, about()),
    "Ana Admin",
    "Email changed",
    "Account: Ben Builder. From ben@old.test to ben@acme.test. Their unused reset link was cancelled.",
    ["administrative"],
  ],
  [
    "role_changed, plain",
    entry("role_changed", { from: "standard", to: "administrator", sentLinksCancelled: false, resetLinkCancelled: false, ...admin }, about()),
    "Ana Admin",
    "Installation role changed",
    "Account: Ben Builder (ben@acme.test). From Standard user to Administrator.",
    ["administrative"],
  ],
  [
    "role_changed, demotion cancelling sent links",
    entry("role_changed", { from: "administrator", to: "standard", sentLinksCancelled: true, resetLinkCancelled: false, ...admin }, about()),
    "Ana Admin",
    "Installation role changed",
    "Account: Ben Builder (ben@acme.test). From Administrator to Standard user. Invitations and reset links they sent were cancelled.",
    ["administrative"],
  ],
  [
    "role_changed, promotion cancelling their link",
    entry("role_changed", { from: "standard", to: "administrator", sentLinksCancelled: false, resetLinkCancelled: true, ...admin }, about()),
    "Ana Admin",
    "Installation role changed",
    "Account: Ben Builder (ben@acme.test). From Standard user to Administrator. Their unused reset link was cancelled.",
    ["administrative"],
  ],
  [
    "account_deactivated, nothing else",
    entry("account_deactivated", { sessionsEnded: false, resetLinkCancelled: false, sentLinksCancelled: false, ...admin }, about()),
    "Ana Admin",
    "Account deactivated",
    "Account: Ben Builder (ben@acme.test).",
    ["administrative"],
  ],
  [
    "account_deactivated, everything",
    entry("account_deactivated", { sessionsEnded: true, resetLinkCancelled: true, sentLinksCancelled: true, ...admin }, about()),
    "Ana Admin",
    "Account deactivated",
    "Account: Ben Builder (ben@acme.test). Every session ended. Their unused reset link was cancelled. Invitations and reset links they sent were cancelled.",
    ["administrative"],
  ],
  [
    "account_deactivated, sessions and sent links",
    entry("account_deactivated", { sessionsEnded: true, resetLinkCancelled: false, sentLinksCancelled: true, ...admin }, about()),
    "Ana Admin",
    "Account deactivated",
    "Account: Ben Builder (ben@acme.test). Every session ended. Invitations and reset links they sent were cancelled.",
    ["administrative"],
  ],
  ["account_reactivated", entry("account_reactivated", admin, about()), "Ana Admin", "Account reactivated", "Account: Ben Builder (ben@acme.test).", ["administrative"]],
  // Projects and members.
  ["project_created", entry("project_created", admin, { project: PROJECT }), "Ana Admin", "Project created", "Project: Harbour depot.", ["administrative"]],
  ["project_created, not through Administration", entry("project_created", {}, { project: PROJECT }), "Ana Admin", "Project created", "Project: Harbour depot.", []],
  // Story 1.15 (spec 4; D-8, D-11): a standard user's creation, which made them its Editor, unmarked.
  [
    "project_created, by a standard user made its Editor",
    entry("project_created", { creatorMadeEditor: true }, { project: PROJECT }),
    "Ana Admin",
    "Project created",
    "Project: Harbour depot. The creator became its Editor.",
    [],
  ],
  [
    "member_added",
    entry("member_added", { role: "editor", ...admin }, { ...about(), project: PROJECT }),
    "Ana Admin",
    "Member added",
    "Project: Harbour depot. Account: Ben Builder (ben@acme.test), as Editor.",
    ["administrative"],
  ],
  [
    "member_role_changed",
    entry("member_role_changed", { from: "editor", to: "viewer", ...admin }, { ...about(), project: PROJECT }),
    "Ana Admin",
    "Project role changed",
    "Project: Harbour depot. Account: Ben Builder (ben@acme.test). From Editor to Viewer.",
    ["administrative"],
  ],
  [
    "member_removed",
    entry("member_removed", { role: "viewer", ...admin }, { ...about(), project: PROJECT }),
    "Ana Admin",
    "Member removed",
    "Project: Harbour depot. Account: Ben Builder (ben@acme.test), who was Viewer.",
    ["administrative"],
  ],
  // Administrator recovery.
  [
    "admin_recovery_issued, an active administrator",
    entry("admin_recovery_issued", { expiresAt: EXPIRES }, { ...about(ANA), actor: { kind: "host", id: null, name: null, email: null, via: null } }),
    "The host (administrator recovery command)",
    "Administrator recovery code issued",
    `For Ana Admin (ana@acme.test). Expires <${EXPIRES}>. Recorded when the installation first saw the code.`,
    ["administrative"],
  ],
  [
    "admin_recovery_issued, not an active administrator",
    entry("admin_recovery_issued", { expiresAt: EXPIRES, email: "gone@acme.test" }, { actor: { kind: "host", id: null, name: null, email: null, via: null } }),
    "The host (administrator recovery command)",
    "Administrator recovery code issued",
    `For gone@acme.test, which is not an active administrator. Expires <${EXPIRES}>. Recorded when the installation first saw the code.`,
    ["administrative"],
  ],
  [
    "admin_recovery_used, two-step reset",
    entry("admin_recovery_used", { twoStepReset: true }, { ...about(ANA), ...from("192.0.2.7"), actor: { kind: "code_holder", id: null, name: null, email: null, via: null } }),
    "Holder of an administrator recovery code",
    "Administrator access recovered",
    "Account: Ana Admin (ana@acme.test). Password set. Two-step verification reset. Every session ended. From 192.0.2.7.",
    ["administrative"],
  ],
  [
    "admin_recovery_used, two-step off",
    entry("admin_recovery_used", { twoStepReset: false }, { ...about(ANA), ...from("192.0.2.7"), actor: { kind: "code_holder", id: null, name: null, email: null, via: null } }),
    "Holder of an administrator recovery code",
    "Administrator access recovered",
    "Account: Ana Admin (ana@acme.test). Password set. Every session ended. From 192.0.2.7.",
    ["administrative"],
  ],
  [
    "admin_recovery_used, a live reset link cancelled (whole-story review #5)",
    entry(
      "admin_recovery_used",
      { twoStepReset: true, resetLinkCancelled: true },
      { ...about(ANA), ...from("192.0.2.7"), actor: { kind: "code_holder", id: null, name: null, email: null, via: null } },
    ),
    "Holder of an administrator recovery code",
    "Administrator access recovered",
    "Account: Ana Admin (ana@acme.test). Password set. Two-step verification reset. Every session ended. Their unused reset link was cancelled. From 192.0.2.7.",
    ["administrative"],
  ],
  // Settings (story 1.15, spec 1; D-11): one entry per changed setting, each value in wording.md's words.
  [
    "setting_changed, the installation name",
    entry("setting_changed", { setting: "installation_name", from: "Acme Security", to: "Acme Surveys", ...admin }),
    "Ana Admin",
    "Setting changed",
    "Installation name: from Acme Security to Acme Surveys.",
    ["administrative"],
  ],
  [
    "setting_changed, the public address (a stored http: address by the loose rule)",
    entry("setting_changed", { setting: "public_address", from: "http://survey.acme.test", to: "https://survey.acme.test", ...admin }),
    "Ana Admin",
    "Setting changed",
    "Public address: from http://survey.acme.test to https://survey.acme.test.",
    ["administrative"],
  ],
  [
    "setting_changed, the session period",
    entry("setting_changed", { setting: "session_idle_minutes", from: 1440, to: 480, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Session period: from 1 day to 8 hours.",
    ["administrative"],
  ],
  [
    "setting_changed, the session period in minutes",
    entry("setting_changed", { setting: "session_idle_minutes", from: 90, to: 43_200, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Session period: from 90 minutes to 30 days.",
    ["administrative"],
  ],
  [
    "setting_changed, the invitation life",
    entry("setting_changed", { setting: "invitation_days", from: 7, to: 1, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Invitation life: from 7 days to 1 day.",
    ["administrative"],
  ],
  [
    "setting_changed, project creation allowed",
    entry("setting_changed", { setting: "standard_users_create", from: false, to: true, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Project creation by standard users: from Not allowed to Allowed.",
    ["administrative"],
  ],
  [
    "setting_changed, project creation no longer allowed",
    entry("setting_changed", { setting: "standard_users_create", from: true, to: false, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Project creation by standard users: from Allowed to Not allowed.",
    ["administrative"],
  ],
  [
    "setting_changed, two-step verification required for everyone (story 1.16, D-11)",
    entry("setting_changed", { setting: "require_two_step", from: false, to: true, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Two-step verification for everyone: from Not required to Required.",
    ["administrative"],
  ],
  [
    "setting_changed, two-step verification no longer required for everyone (story 1.16, D-11)",
    entry("setting_changed", { setting: "require_two_step", from: true, to: false, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Two-step verification for everyone: from Required to Not required.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, saved",
    entry("setting_secret_changed", { setting: "google_maps_key", change: "saved", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Google Maps key saved.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, replaced",
    entry("setting_secret_changed", { setting: "google_maps_key", change: "replaced", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Google Maps key replaced.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, removed",
    entry("setting_secret_changed", { setting: "google_maps_key", change: "removed", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Google Maps key removed.",
    ["administrative"],
  ],
  // Story 1.17 (spec 1, D-15): the Email group's settings and its key.
  [
    "setting_changed, the email service turned on (story 1.17, D-15)",
    entry("setting_changed", { setting: "email_service", from: "off", to: "resend", ...admin }),
    "Ana Admin",
    "Setting changed",
    "Email service: from Off to Resend.",
    ["administrative"],
  ],
  [
    "setting_changed, the email service turned off (story 1.17, D-15)",
    entry("setting_changed", { setting: "email_service", from: "postmark", to: "off", ...admin }),
    "Ana Admin",
    "Setting changed",
    "Email service: from Postmark to Off.",
    ["administrative"],
  ],
  [
    "setting_changed, the sender address from none (story 1.17, D-15)",
    entry("setting_changed", { setting: "email_sender", from: null, to: "survey@acme.test", ...admin }),
    "Ana Admin",
    "Setting changed",
    "Sender address: from None to survey@acme.test.",
    ["administrative"],
  ],
  [
    "setting_changed, the sender address to none (story 1.17, D-15)",
    entry("setting_changed", { setting: "email_sender", from: "survey@acme.test", to: null, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Sender address: from survey@acme.test to None.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, the email service key saved (story 1.17, D-15)",
    entry("setting_secret_changed", { setting: "email_service_key", change: "saved", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Email service key saved.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, the email service key replaced (story 1.17, D-15)",
    entry("setting_secret_changed", { setting: "email_service_key", change: "replaced", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Email service key replaced.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, the email service key removed (story 1.17, D-15)",
    entry("setting_secret_changed", { setting: "email_service_key", change: "removed", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Email service key removed.",
    ["administrative"],
  ],
  // Story 1.18 (spec 2): the mail server's settings and its password, and an earlier service not known.
  [
    "setting_changed, the email service from an unknown one",
    entry("setting_changed", { setting: "email_service", from: "unknown", to: "smtp", ...admin }),
    "Ana Admin",
    "Setting changed",
    "Email service: from Unknown service to SMTP server.",
    ["administrative"],
  ],
  [
    "setting_changed, the mail server from none",
    entry("setting_changed", { setting: "email_smtp_server", from: null, to: { host: "mail.acme.test", port: 465 }, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Mail server: from None to mail.acme.test, port 465.",
    ["administrative"],
  ],
  [
    "setting_changed, the mail server to none",
    entry("setting_changed", { setting: "email_smtp_server", from: { host: "mail.acme.test", port: 587 }, to: null, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Mail server: from mail.acme.test, port 587 to None.",
    ["administrative"],
  ],
  [
    "setting_changed, the mail server's encryption",
    entry("setting_changed", { setting: "email_smtp_encryption", from: "tls", to: "starttls", ...admin }),
    "Ana Admin",
    "Setting changed",
    "Mail server encryption: from From the start to STARTTLS.",
    ["administrative"],
  ],
  [
    "setting_changed, the mail server's user name",
    entry("setting_changed", { setting: "email_smtp_user", from: "mailer", to: "survey", ...admin }),
    "Ana Admin",
    "Setting changed",
    "Mail server user name: from mailer to survey.",
    ["administrative"],
  ],
  [
    "setting_changed, agent access",
    entry("setting_changed", { setting: "agent_access", from: false, to: true, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Agent access: from Off to On.",
    ["administrative"],
  ],
  [
    "setting_changed, the longest token lifetime",
    entry("setting_changed", { setting: "agent_access_max_days", from: 30, to: 1, ...admin }),
    "Ana Admin",
    "Setting changed",
    "Longest token lifetime: from 30 days to 1 day.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, the mail server's password saved",
    entry("setting_secret_changed", { setting: "email_smtp_password", change: "saved", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Mail server password saved.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, the mail server's password replaced",
    entry("setting_secret_changed", { setting: "email_smtp_password", change: "replaced", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Mail server password replaced.",
    ["administrative"],
  ],
  [
    "setting_secret_changed, the mail server's password removed",
    entry("setting_secret_changed", { setting: "email_smtp_password", change: "removed", ...admin }),
    "Ana Admin",
    "Secret setting changed",
    "Mail server password removed.",
    ["administrative"],
  ],
  // Story 1.19 (build 3; D-18, its wording.md, Activity): access tokens.
  [
    "token_created, read only, every project",
    entry("token_created", { name: "Claude on my laptop", tokenKind: "read", projects: "all", expiresAt: EXPIRES }),
    "Ana Admin",
    "Access token created",
    `"Claude on my laptop", Read only. Projects: all of their projects. Expires <${EXPIRES}>.`,
    [],
  ],
  [
    "token_created, read and draft, chosen projects",
    entry("token_created", { name: "Claude", tokenKind: "draft", projects: ["Annex", "Harbour depot"], expiresAt: EXPIRES }),
    "Ana Admin",
    "Access token created",
    `"Claude", Read and draft. Projects: Annex, Harbour depot. Expires <${EXPIRES}>.`,
    [],
  ],
  ["token_revoked, by its owner", entry("token_revoked", { name: "Claude", reason: "owner" }, about(ANA)), "Ana Admin", "Access token revoked", 'Account: Ana Admin (ana@acme.test). "Claude".', []],
  [
    "token_revoked, by an administrator",
    entry("token_revoked", { name: "Claude", reason: "administrator", ...admin }, about()),
    "Ana Admin",
    "Access token revoked",
    'Account: Ben Builder (ben@acme.test). "Claude". Revoked by an administrator.',
    ["administrative"],
  ],
  [
    "token_revoked, deactivation",
    entry("token_revoked", { name: "Claude", reason: "deactivated", ...admin }, about()),
    "Ana Admin",
    "Access token revoked",
    'Account: Ben Builder (ben@acme.test). "Claude". The account was deactivated.',
    ["administrative"],
  ],
  [
    "token_revoked, a reset link",
    entry("token_revoked", { name: "Claude", reason: "reset_link" }, { ...about(), actor: { kind: "link_holder", id: null, name: null, email: null, via: null } }),
    "Holder of a reset link",
    "Access token revoked",
    'Account: Ben Builder (ben@acme.test). "Claude". A password reset link was used.',
    [],
  ],
  [
    "token_revoked, an administrator recovery code",
    entry("token_revoked", { name: "Claude", reason: "recovery_code" }, { ...about(), actor: { kind: "code_holder", id: null, name: null, email: null, via: null } }),
    "Holder of an administrator recovery code",
    "Access token revoked",
    'Account: Ben Builder (ben@acme.test). "Claude". An administrator recovery code was used.',
    [],
  ],
  [
    "token_expired, by this installation",
    entry("token_expired", { name: "Claude", expiresAt: EXPIRES }, { ...about(), actor: { kind: "installation", id: null, name: null, email: null, via: null } }),
    "This installation",
    "Access token expired",
    `Account: Ben Builder (ben@acme.test). "Claude". It expired on <${EXPIRES}>.`,
    [],
  ],
  [
    "token_expired, by a lower maximum",
    entry("token_expired", { name: "Claude", expiresAt: EXPIRES, maximumLowered: true, ...admin }, about()),
    "Ana Admin",
    "Access token expired",
    `Account: Ben Builder (ben@acme.test). "Claude". It expired on <${EXPIRES}>. The longest lifetime was lowered.`,
    ["administrative"],
  ],
  [
    "token_shortened",
    entry("token_shortened", { name: "Claude", from: "2026-12-30T10:00:00.000Z", to: EXPIRES, ...admin }, about()),
    "Ana Admin",
    "Access token expires sooner",
    `Account: Ben Builder (ben@acme.test). "Claude". From <2026-12-30T10:00:00.000Z> to <${EXPIRES}>. The longest lifetime was lowered.`,
    ["administrative"],
  ],
  // Story 1.19 (build 9; D-19, its wording.md, Activity): an agent's action, whatever its kind.
  [
    "an agent's action, through Administration",
    entry("member_added", { role: "viewer", ...admin }, { ...about(), project: PROJECT, ...viaAgent("Claude on my laptop") }),
    "Ana Admin via agent Claude on my laptop",
    "Member added",
    "Project: Harbour depot. Account: Ben Builder (ben@acme.test), as Viewer.",
    ["administrative"],
  ],
  [
    "an agent's action, a token's name with a formula, a quote, a comma and right-to-left text: as typed",
    entry("name_changed", { from: "Ana A", to: "Ana Admin" }, viaAgent('=1+1, "\u05E9\u05DC\u05D5\u05DD"')),
    'Ana Admin via agent =1+1, "\u05E9\u05DC\u05D5\u05DD"',
    "Name changed",
    "From Ana A to Ana Admin.",
    [],
  ],
  // An entry this version does not know (D-8).
  ["unknown", entry("unknown", null), "Ana Admin", "Unknown entry", "Recorded by a later version of the software.", []],
  ["unknown, by an agent", entry("unknown", null, viaAgent("Claude")), "Ana Admin via agent Claude", "Unknown entry", "Recorded by a later version of the software.", []],
];

describe("describeEntry and marksOf (D-7, D-10): every kind and variant of wording.md", () => {
  for (const [name, value, who, what, detail, marks] of CASES) {
    it(name, () => {
      assert.ok(activityEntry.safeParse(value).success, `the case is an entry the read could answer: ${JSON.stringify(activityEntry.safeParse(value).error?.issues)}`);
      assert.deepEqual(describeEntry(value, formatTime), { who, what, detail });
      assert.deepEqual(marksOf(value), marks);
    });
  }

  it("cover all 40 kinds", () => {
    const covered = new Set(CASES.map(([, value]) => value.kind));
    for (const kind of ACTIVITY_KINDS) assert.ok(covered.has(kind), kind);
    // Story 1.15 (D-11): the two settings kinds join story 1.14's 31; story 1.17 (D-15): the message limit, the emailed reset link and the notice not sent; story 1.19 (D-18): access tokens, four kinds.
    assert.equal(ACTIVITY_KINDS.length, 40);
  });

  it("Each new kind (story 1.19, D-18): every kind of token, every reason and every actor of wording.md has its case above", () => {
    const cases = CASES.map(([, value]) => value).filter((value) => value.kind.startsWith("token_"));
    const seen = (kind, valueOf) => [...new Set(cases.filter((value) => value.kind === kind).map(valueOf))].sort();
    assert.deepEqual(seen("token_created", (value) => value.detail.tokenKind), [...ACCESS_TOKEN_KINDS].sort());
    assert.deepEqual(seen("token_revoked", (value) => value.detail.reason), [...ACCESS_TOKEN_REVOKED_REASONS].sort());
    assert.deepEqual(seen("token_revoked", (value) => value.actor.kind), ["account", "code_holder", "link_holder"]);
    assert.deepEqual(seen("token_expired", (value) => `${value.actor.kind} ${value.detail.maximumLowered ?? false}`), ["account true", "installation false"]);
    assert.deepEqual(seen("token_shortened", (value) => value.actor.kind), ["account"]);
  });

  it("Show nothing of a token's id in the four kinds' details: the words and the export's row are the same with and without it (story 1.19)", () => {
    const tokenId = "3f6c1f0e-0000-4000-8000-00000000000a";
    const cases = CASES.filter(([, value]) => value.kind.startsWith("token_"));
    assert.equal(new Set(cases.map(([, value]) => value.kind)).size, 4);
    for (const [name, value] of cases) {
      const withId = { ...value, detail: { ...value.detail, tokenId } };
      for (const each of [value, withId]) assert.equal(activityEntry.safeParse(each).success, true, name);
      const words = describeEntry(withId, formatTime);
      assert.deepEqual(words, describeEntry(value, formatTime), name);
      assert.equal(csvFile([withId]), csvFile([value]), name);
      assert.equal(JSON.stringify(words).includes(tokenId) || csvFile([withId]).includes(tokenId), false, name);
    }
  });

  it("give the export no apostrophe in an ordinary Detail or time (SCRUM-345: the guard after \";\" and line breaks)", () => {
    for (const [name, value] of CASES) {
      const { detail } = describeEntry(value, (iso) => iso);
      assert.equal(csvCell(detail).replace(/^"|"$/g, "").replaceAll("\"\"", "\""), detail, name);
    }
    assert.equal(csvCell(AT), AT);
  });

  it("label the marks as wording.md does", () => {
    assert.deepEqual(ACTIVITY_MARK_LABELS, { failed: "Failed", administrative: "Administrative change" });
  });
});

describe("the kinds, groups and reasons (D-4, D-7)", () => {
  it("are the nine groups, in the Kind filter's order, each kind in exactly one", () => {
    // Each group's kinds, as wording.md's table of entries assigns them (D-7), in that table's order;
    // not only each group's size (pull request 26, review round 1).
    assert.deepEqual(
      ACTIVITY_GROUPS.map((group) => [group.label, group.kinds]),
      [
        ["Sign-ins and sign-outs", ["signed_in", "signed_out", "signed_out_elsewhere", "signed_out_everywhere"]],
        ["Failed sign-ins", ["signin_failed"]],
        [
          "Passwords and two-step verification",
          ["password_changed", "password_reset", "recovery_codes_renewed", "two_step_on", "two_step_off", "two_step_reset", "two_step_required", "two_step_not_required"],
        ],
        [
          "Invitations and reset links",
          ["invitation_issued", "invitation_accepted", "invitation_cancelled", "reset_link_issued", "reset_link_cancelled", "reset_link_emailed", "reset_notice_not_sent", "email_limit_reached"],
        ],
        ["Accounts and roles", ["setup_completed", "name_changed", "email_changed", "role_changed", "account_deactivated", "account_reactivated"]],
        ["Projects and members", ["project_created", "member_added", "member_role_changed", "member_removed"]],
        ["Administrator recovery", ["admin_recovery_failed", "admin_recovery_issued", "admin_recovery_used"]],
        // Story 1.15 (D-11): the eighth group.
        ["Settings", ["setting_changed", "setting_secret_changed"]],
        // Story 1.19 (D-18): the ninth, the Kind filter's last choice.
        ["Access tokens", ["token_created", "token_revoked", "token_expired", "token_shortened"]],
      ],
    );
    assert.equal(ACTIVITY_GROUPS.length, 9);
    assert.equal(ACTIVITY_GROUPS.at(-1).id, "access_tokens");
    // The read's group filter accepts the newer groups.
    for (const group of ["settings", "access_tokens"]) assert.equal(activityReadInput.safeParse({ group }).success, true);
    const grouped = ACTIVITY_GROUPS.flatMap((group) => group.kinds);
    assert.deepEqual([...grouped].sort(), [...ACTIVITY_KINDS].sort());
    assert.equal(new Set(grouped).size, grouped.length);
    assert.deepEqual(Object.keys(ACTIVITY_DETAILS).sort(), [...ACTIVITY_KINDS].sort());
  });

  it("list the failure reasons of wording.md, by event", () => {
    assert.deepEqual(
      FAILURE_REASONS.map((row) => `${row.event}:${row.reason}:${row.label}`),
      [
        "signin:wrong_password:wrong password",
        "signin:unknown_address:unknown address",
        "signin:deactivated:deactivated account",
        "signin:wrong_code:wrong two-step code",
        "signin:wrong_recovery_code:wrong recovery code",
        "signin:wait:refused while waiting",
        "signin:second_step_not_completed:second step not completed after a correct password",
        "admin_recovery:wrong_code:wrong administrator recovery code",
        "admin_recovery:wait:refused while waiting",
      ],
    );
  });
});

describe("the detail schemas (D-1)", () => {
  it("refuse an extra field, and a name, email or project name beyond its bound", () => {
    assert.equal(ACTIVITY_DETAILS.name_changed.safeParse({ from: "A", to: "B" }).success, true);
    assert.equal(ACTIVITY_DETAILS.name_changed.safeParse({ from: "A", to: "B", note: "typed text" }).success, false);
    assert.equal(ACTIVITY_DETAILS.name_changed.safeParse({ from: "A".repeat(200), to: "B" }).success, true);
    assert.equal(ACTIVITY_DETAILS.name_changed.safeParse({ from: "A".repeat(201), to: "B" }).success, false);
    assert.equal(ACTIVITY_DETAILS.invitation_cancelled.safeParse({ email: `${"e".repeat(321)}` }).success, false);
    const project = (name) => ({ email: "c@acme.test", role: "standard", projects: [{ name, role: "editor" }], expiresAt: EXPIRES, replaced: false });
    assert.equal(ACTIVITY_DETAILS.invitation_issued.safeParse(project("P".repeat(120))).success, true);
    assert.equal(ACTIVITY_DETAILS.invitation_issued.safeParse(project("P".repeat(121))).success, false);
    const many = { ...project("P"), projects: Array.from({ length: 201 }, () => ({ name: "P", role: "editor" })) };
    assert.equal(ACTIVITY_DETAILS.invitation_issued.safeParse(many).success, false);
    assert.equal(ACTIVITY_DETAILS.signed_in.safeParse({ method: "magic" }).success, false);
    assert.equal(ACTIVITY_DETAILS.two_step_reset.safeParse({ viaAdministration: false }).success, false);
  });

  it("give project_created the flag creatorMadeEditor, true or absent (story 1.15, spec 4; D-8, D-11)", () => {
    const created = (detail) => ACTIVITY_DETAILS.project_created.safeParse(detail).success;
    assert.equal(created({}), true);
    assert.equal(created({ viaAdministration: true }), true);
    assert.equal(created({ creatorMadeEditor: true }), true);
    assert.equal(created({ creatorMadeEditor: false }), false);
    assert.equal(created({ creatorMadeEditor: "yes" }), false);
    assert.equal(created({ creatorMadeEditor: true, note: "typed text" }), false);
    // An administrator's creation is marked and makes no Editor; a standard user's is never marked.
    assert.equal(created({ creatorMadeEditor: true, viaAdministration: true }), false);
  });

  it("give password_reset an issuer's name or the flag emailed, never both or neither (story 1.17, D-9)", () => {
    const reset = (detail) => ACTIVITY_DETAILS.password_reset.safeParse(detail).success;
    assert.equal(reset({ issuerName: "Ana Admin" }), true);
    assert.equal(reset({ emailed: true }), true);
    for (const detail of [{}, { emailed: false }, { issuerName: null }, { issuerName: "Ana Admin", emailed: true }, { emailed: true, note: "typed text" }]) assert.equal(reset(detail), false, JSON.stringify(detail));
  });

  it("give reset_link_emailed its expiry, whether the service confirmed it and, only when true, that an issued link was cancelled, and nothing else (story 1.17, D-15, D-33)", () => {
    const emailed = (detail) => ACTIVITY_DETAILS.reset_link_emailed.safeParse(detail).success;
    for (const confirmed of [true, false]) assert.equal(emailed({ expiresAt: EXPIRES, confirmed }), true);
    assert.equal(emailed({ expiresAt: EXPIRES, confirmed: true, issuedLinkCancelled: true }), true);
    for (const detail of [{ expiresAt: EXPIRES }, { confirmed: true }, { expiresAt: EXPIRES, confirmed: true, issuedLinkCancelled: false }, { expiresAt: EXPIRES, confirmed: true, email: "typed@acme.test" }]) assert.equal(emailed(detail), false, JSON.stringify(detail));
  });

  it("give reset_notice_not_sent the administrative flag alone, and nothing of the notice (story 1.17, D-8)", () => {
    const notSent = (detail) => ACTIVITY_DETAILS.reset_notice_not_sent.safeParse(detail).success;
    assert.equal(notSent({ viaAdministration: true }), true);
    for (const detail of [{ viaAdministration: false }, { viaAdministration: true, email: "ben@acme.test" }, { viaAdministration: true, link: "https://survey.acme.test/reset#x" }]) {
      assert.equal(notSent(detail), false, JSON.stringify(detail));
    }
  });

  it("type a setting's from and to by the setting, and hold nothing of a secret (story 1.15, D-11)", () => {
    const changed = (detail) => ACTIVITY_DETAILS.setting_changed.safeParse(detail).success;
    assert.equal(changed({ setting: "installation_name", from: "A", to: "B", viaAdministration: true }), true);
    assert.equal(changed({ setting: "installation_name", from: "A", to: "N".repeat(81), viaAdministration: true }), false);
    assert.equal(changed({ setting: "installation_name", from: "A", to: "", viaAdministration: true }), false);
    // The address by set-up's loose rule: a stored http: address can be logged; a path cannot.
    assert.equal(changed({ setting: "public_address", from: "http://survey.acme.test", to: "https://survey.acme.test", viaAdministration: true }), true);
    assert.equal(changed({ setting: "public_address", from: "https://survey.acme.test", to: "https://survey.acme.test/path", viaAdministration: true }), false);
    assert.equal(changed({ setting: "session_idle_minutes", from: 1440, to: 15, viaAdministration: true }), true);
    assert.equal(changed({ setting: "session_idle_minutes", from: 1440, to: 14, viaAdministration: true }), false);
    assert.equal(changed({ setting: "session_idle_minutes", from: 1440, to: 90.5, viaAdministration: true }), false);
    assert.equal(changed({ setting: "invitation_days", from: 7, to: 30, viaAdministration: true }), true);
    assert.equal(changed({ setting: "invitation_days", from: 7, to: 31, viaAdministration: true }), false);
    assert.equal(changed({ setting: "standard_users_create", from: false, to: true, viaAdministration: true }), true);
    assert.equal(changed({ setting: "standard_users_create", from: 0, to: 1, viaAdministration: true }), false);
    assert.equal(changed({ setting: "require_two_step", from: false, to: true, viaAdministration: true }), true);
    assert.equal(changed({ setting: "require_two_step", from: 0, to: 1, viaAdministration: true }), false);
    // Story 1.17 (spec 1, D-15): the email service by its choices, the sender as an email address or none.
    assert.equal(changed({ setting: "email_service", from: "off", to: "postmark", viaAdministration: true }), true);
    // Story 1.18 (D-14): an unknown service is an earlier value only.
    assert.equal(changed({ setting: "email_service", from: "unknown", to: "smtp", viaAdministration: true }), true);
    assert.equal(changed({ setting: "email_service", from: "off", to: "unknown", viaAdministration: true }), false);
    assert.equal(changed({ setting: "email_service", from: "later-service", to: "off", viaAdministration: true }), false);
    assert.equal(changed({ setting: "email_smtp_server", from: null, to: { host: "mail.acme.test", port: 465 }, viaAdministration: true }), true);
    assert.equal(changed({ setting: "email_smtp_server", from: null, to: { host: "-mail.acme.test", port: 465 }, viaAdministration: true }), false);
    assert.equal(changed({ setting: "email_smtp_encryption", from: "tls", to: "none", viaAdministration: true }), false);
    assert.equal(changed({ setting: "email_smtp_user", from: null, to: "a\nb", viaAdministration: true }), false);
    // Story 1.19 (build 2): agent access as a flag, the longest token lifetime from 1 to 365 whole days.
    assert.equal(changed({ setting: "agent_access", from: false, to: true, viaAdministration: true }), true);
    assert.equal(changed({ setting: "agent_access", from: 0, to: 1, viaAdministration: true }), false);
    assert.equal(changed({ setting: "agent_access_max_days", from: 365, to: 1, viaAdministration: true }), true);
    assert.equal(changed({ setting: "agent_access_max_days", from: 365, to: 366, viaAdministration: true }), false);
    assert.equal(changed({ setting: "email_smtp_password", from: "a", to: "b", viaAdministration: true }), false);
    assert.equal(changed({ setting: "email_sender", from: null, to: "survey@acme.test", viaAdministration: true }), true);
    assert.equal(changed({ setting: "email_sender", from: null, to: "typed text", viaAdministration: true }), false);
    assert.equal(changed({ setting: "email_service_key", from: "a", to: "b", viaAdministration: true }), false);
    // A value typed as another setting's, an unknown setting, a secret's name and an extra field.
    assert.equal(changed({ setting: "invitation_days", from: "Acme", to: "Acme Surveys", viaAdministration: true }), false);
    assert.equal(changed({ setting: "google_maps_key", from: "a", to: "b", viaAdministration: true }), false);
    assert.equal(changed({ setting: "installation_name", from: "A", to: "B", note: "typed text", viaAdministration: true }), false);
    assert.equal(changed({ setting: "installation_name", from: "A", to: "B", viaAdministration: false }), false);
    // Every settings entry carries the Administrative change mark: one without the flag is refused.
    assert.equal(changed({ setting: "installation_name", from: "A", to: "B" }), false);

    const secret = (detail) => ACTIVITY_DETAILS.setting_secret_changed.safeParse(detail).success;
    for (const change of ["saved", "replaced", "removed"]) assert.equal(secret({ setting: "google_maps_key", change, viaAdministration: true }), true, change);
    for (const change of ["saved", "replaced", "removed"]) assert.equal(secret({ setting: "email_service_key", change, viaAdministration: true }), true, change);
    assert.equal(secret({ setting: "email_service_key", change: "saved", last4: "Ab3~", viaAdministration: true }), false);
    assert.equal(secret({ setting: "google_maps_key", change: "shown", viaAdministration: true }), false);
    assert.equal(secret({ setting: "google_maps_key", change: "saved" }), false);
    assert.equal(secret({ setting: "installation_name", change: "saved", viaAdministration: true }), false);
    assert.equal(secret({ setting: "google_maps_key", change: "saved", last4: "Ab3~", viaAdministration: true }), false);
    assert.equal(secret({ setting: "google_maps_key", change: "saved", key: "k".repeat(39), viaAdministration: true }), false);
  });

  it("give the access token kinds a name, what wording.md says and nothing of the token (story 1.19, D-18)", () => {
    const created = (changes) => ACTIVITY_DETAILS.token_created.safeParse({ name: "Claude", tokenKind: "read", projects: "all", expiresAt: EXPIRES, ...changes }).success;
    // 80 characters of any kind as a token's name, and 200 projects with names of 120, fit.
    assert.equal(created({ name: "\u{1F600}".repeat(80), projects: Array(200).fill("\u{1F600}".repeat(120)) }), true);
    for (const changes of [{ projects: [] }, { projects: Array(201).fill("P") }, { projects: "none" }, { tokenKind: "write" }, { token: "x" }, { hash: "x" }]) assert.equal(created(changes), false, Object.keys(changes)[0]);
    const revoked = (detail) => ACTIVITY_DETAILS.token_revoked.safeParse(detail).success;
    assert.equal(revoked({ name: "Claude", reason: "owner" }), true);
    for (const detail of [{ name: "Claude" }, { name: "Claude", reason: "expired" }, { name: "Claude", reason: "owner", viaAdministration: false }]) assert.equal(revoked(detail), false, JSON.stringify(detail));
    const expired = (detail) => ACTIVITY_DETAILS.token_expired.safeParse(detail).success;
    assert.equal(expired({ name: "Claude", expiresAt: EXPIRES }), true);
    for (const detail of [{ name: "Claude" }, { name: "Claude", expiresAt: EXPIRES, maximumLowered: false }]) assert.equal(expired(detail), false, JSON.stringify(detail));
    const shortened = (detail) => ACTIVITY_DETAILS.token_shortened.safeParse(detail).success;
    assert.equal(shortened({ name: "Claude", from: EXPIRES, to: EXPIRES }), true);
    for (const detail of [{ name: "Claude", from: EXPIRES }, { name: "Claude", from: EXPIRES, to: "soon" }, { name: "Claude", from: EXPIRES, to: EXPIRES, hash: "x" }]) assert.equal(shortened(detail), false, JSON.stringify(detail));
  });

  it("give the access token kinds the token's id, bounded as via's, and none in an entry written before (story 1.19)", () => {
    const details = {
      token_created: { name: "Claude", tokenKind: "read", projects: "all", expiresAt: EXPIRES },
      token_revoked: { name: "Claude", reason: "owner" },
      token_expired: { name: "Claude", expiresAt: EXPIRES },
      token_shortened: { name: "Claude", from: EXPIRES, to: EXPIRES },
    };
    for (const [kind, detail] of Object.entries(details)) {
      const taken = (changes) => ACTIVITY_DETAILS[kind].safeParse({ ...detail, ...changes }).success;
      assert.deepEqual([{}, { tokenId: "t".repeat(100) }, { tokenId: "t".repeat(101) }, { tokenId: null }].map(taken), [true, true, false, false], kind);
    }
  });

  it("make an actor's via null or a token's id and name, bounded, and nothing else (story 1.19, D-19)", () => {
    const taken = (via) => activityActor.safeParse({ ...NO_ONE, kind: "account", via }).success;
    const via = { tokenId: "token-1", tokenName: "Claude" };
    for (const accepted of [null, via, { tokenId: "t".repeat(100), tokenName: "n".repeat(200) }]) assert.equal(taken(accepted), true);
    // The stored text itself is no longer an answer.
    for (const refused of ["Claude", JSON.stringify(via), {}, { tokenId: "token-1" }, { ...via, kind: "read" }, { ...via, tokenId: "t".repeat(101) }, { ...via, tokenName: "n".repeat(201) }]) {
      assert.equal(taken(refused), false, JSON.stringify(refused).slice(0, 60));
    }
  });

  it("make the reply refuse a known kind with a detail that does not match it, and an unknown entry with a detail", () => {
    assert.equal(activityEntry.safeParse(entry("signed_in", { method: "password", extra: 1 })).success, false);
    assert.equal(activityEntry.safeParse(entry("unknown", {})).success, false);
    assert.equal(activityEntry.safeParse(entry("not_a_kind", null)).success, false);
    assert.equal(activityReadReply.safeParse({ entries: [entry("signed_out", {})], next: "1765289002000.7" }).success, true);
    assert.equal(activityReadReply.safeParse({ entries: [], next: "abc" }).success, false);
  });
});

describe("the read's query string (D-8)", () => {
  const ok = (input) => activityReadInput.safeParse(input);
  const field = (input) => ok(input).error?.issues[0]?.path.join(".");

  it("takes the person, group, range, cursor and limit, 100 when none is given", () => {
    assert.deepEqual(ok({}).data, { limit: 100 });
    assert.deepEqual(ok({ person: "account-ana", group: "failed_sign_ins", from: AT, to: LATER, before: "1765289002000.7", limit: "500" }).data, {
      person: "account-ana",
      group: "failed_sign_ins",
      from: AT,
      to: LATER,
      before: "1765289002000.7",
      limit: 500,
    });
    assert.equal(ok({ limit: "1" }).data?.limit, 1);
  });

  it("takes agents as the text true or not at all, naming it otherwise (story 1.19, D-19)", () => {
    assert.deepEqual(ok({ agents: "true", group: "projects" }).data, { agents: true, group: "projects", limit: 100 });
    for (const agents of ["false", "1", "", "TRUE"]) assert.equal(field({ agents }), "agents", JSON.stringify(agents));
  });

  it("refuses from equal to or after to, naming to", () => {
    assert.equal(field({ from: AT, to: AT }), "to");
    assert.equal(field({ from: LATER, to: AT }), "to");
  });

  it("refuses a limit of 0 or 501, an unknown group, a malformed cursor or time, and an unknown key", () => {
    assert.equal(field({ limit: "501" }), "limit");
    assert.equal(field({ limit: "0" }), "limit");
    assert.equal(field({ limit: "ten" }), "limit");
    assert.equal(field({ group: "everything" }), "group");
    assert.equal(field({ before: "abc" }), "before");
    assert.equal(field({ before: "1.2.3" }), "before");
    assert.equal(field({ from: "yesterday" }), "from");
    // A cursor of the right form whose time is beyond a safe integer, and a time before 1970.
    assert.equal(field({ before: "9999999999999999.1" }), "before");
    assert.equal(field({ from: "1969-12-31T23:59:59.000Z" }), "from");
    assert.equal(field({ to: "1969-12-31T23:59:59.000Z" }), "to");
    assert.equal(ok({ from: "1970-01-01T00:00:00.000Z" }).success, true);
    assert.equal(ok({ kind: "signed_in" }).success, false);
  });
});
