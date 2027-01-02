import type { ProjectItem } from "./projects";
import type { EnteredText } from "./enteredText";
import type { SavedItem, SavedKindName } from "./savedItems";

// Every refusal the server sends: a reason code, its HTTP status and its wording (AD-22).
// A refusal never repeats a value the caller entered; at most it names the field. A change made from an old version
// is answered the item as it is now (AD-22), which is a saved value, not the caller's.

/** `token_expiry`'s message (story 1.19, its wording.md), with the installation's longest lifetime, which the handler gives it. */
export function tokenExpiryMessage(maxDays: number): string {
  return `Enter a whole number of days from 1 to ${maxDays}. No token was created.`;
}

/** `item_limit`'s message for a floor that holds the most of one kind (story 2.2): `called` is the kind in the plural. */
export function floorLimitMessage(max: number, called: string): string {
  return `A floor holds at most ${max} ${called}. Nothing was changed.`;
}

export const REFUSALS = {
  invalid_input: { status: 400, message: "The request is not valid." },
  not_found: { status: 404, message: "There is nothing at this address." },
  method_not_allowed: { status: 405, message: "This address does not accept that method." },
  not_available: {
    status: 404,
    message: "Review links are not available on this server yet. They work only in the local development server.",
  },
  updating: { status: 503, message: "Site Survey Design is updating, try again shortly." },
  data_newer_than_build: {
    status: 503,
    message:
      "This data was written by a newer release of Site Survey Design than the one running here. Install that release or a newer one to use it.",
  },
  update_not_completed: {
    status: 503,
    message: "An update was not completed: this data is from an earlier release and has not been converted yet.",
  },
  // A change whose object stopped, or gave no answer, after it may have begun (story 12.1; AD-20). 500 and no wait, not
  // the 503 of `updating`: a program that sends a 503 again by itself could make the change twice.
  may_have_been_saved: {
    status: 500,
    message: "The server stopped before it could answer, so this may have been saved. Check before you try again.",
  },
  internal_error: { status: 500, message: "Something went wrong on the server. Try again." },
  // A new password that is too easy to guess (story 12.2): a common one, one character repeated or a simple
  // run. It names the field of the new password and, like every refusal, nothing of what was entered.
  password_too_common: { status: 400, message: "This password is too easy to guess. Choose another." },
  // Set-up (story 1.2).
  setup_closed: { status: 409, message: "Set-up is already complete: this installation has an administrator." },
  setup_code_wrong: { status: 403, message: "That set-up code is not correct." },
  setup_wait: {
    status: 429,
    message:
      "Too many wrong set-up codes. Wait before trying again, or deploy or start Site Survey Design again to get a new set-up code, which starts the count again.",
  },
  setup_code_not_configured: {
    status: 503,
    message: "Set-up is not available yet: no set-up code has been issued for this installation.",
  },
  origin_refused: { status: 403, message: "This request must come from Site Survey Design's own page." },
  // D-7: a Worker copy still running with a replaced code's secret (the minutes after a deploy).
  setup_code_replaced: { status: 409, message: "A new set-up code was issued. Try again in a minute." },
  // D-8: a server request that reached Cloudflare over plain HTTP is refused, never redirected.
  https_required: { status: 403, message: "This address must be reached over HTTPS: use https:// instead of http://." },
  // Sign-in (story 1.3). One message for a wrong email, a wrong password, an inactive account and
  // every ticket fault (CAP-2, D-5 amended). The wait and the busy refusal are the same for every
  // email; the page composes the wait's duration itself (A-19, D-8).
  signin_failed: { status: 401, message: "That email and password do not match." },
  signin_wait: { status: 429, message: "Too many attempts. Wait before trying again." },
  signin_busy: { status: 503, message: "Site Survey Design is busy. Try again shortly." },
  // Invitations (story 1.4, D-3, D-6, D-11). One refusal for a link that is used, replaced,
  // expired, unknown or malformed; a cancelled one has its own (story 1.11, D-8).
  invitation_email_taken: { status: 409, message: "That email already has an account." },
  // Inviting the email of a deactivated account (story 1.10, D-9; CA-10; wording.md): names the field
  // `email` and writes nothing. An active account's email keeps `invitation_email_taken`.
  invitation_account_deactivated: { status: 409, message: "That email belongs to a deactivated account. Reactivate it in Users instead." },
  // SCRUM-291: the most invitations there can be are waiting; creating one more writes nothing.
  invitations_full: {
    status: 409,
    message: "2,000 invitations are waiting to be accepted, the most there can be. Cancel some in Users, or wait until they are accepted or expire.",
  },
  invitation_unusable: {
    status: 410,
    message:
      "This invitation link no longer works. It may have been used, replaced by a newer invitation, or expired. Ask an administrator for a new one.",
  },
  // A cancelled invitation (story 1.11, D-8, D-9; wording.md): a row with `cancelled_at`, whether
  // cancelled from Users or by its sender's deactivation or demotion, on the read and the accept. It
  // comes after an unknown or malformed link and before an expired one, so a cancelled link explains
  // itself until its row is pruned. `invitation_unusable` keeps used, replaced, expired and unknown.
  invitation_cancelled: {
    status: 410,
    message: "This invitation was cancelled and is no longer valid. Ask an administrator for a new one.",
  },
  // Password reset links (story 1.11, D-8, D-22; wording.md), on the read and the use. First, a reset
  // link that is used, expired, unknown or malformed (spec 2). A malformed secret (1 to 256
  // characters, not 43 base64url ones) is answered without asking the installation object; an empty
  // or longer one is `invalid_input` (field `secret`) at the input check, as an invitation's is.
  reset_link_unusable: {
    status: 410,
    message: "This reset link no longer works. It may have been used, or it expired. Ask an administrator for a new one.",
  },
  // A reset link cancelled by a newer link, from Users, by the account's deactivation, email change
  // or promotion (D-22 extended, 2026-12-06), or by its issuer's deactivation or demotion, or one
  // whose account is deactivated. It comes before used and expired, so a cancelled link explains
  // itself until its row is pruned (D-8).
  reset_link_cancelled: {
    status: 410,
    message: "This reset link was cancelled and is no longer valid. Ask an administrator for a new one.",
  },
  // Cancelling a link, either kind, that is no longer live (story 1.11, D-10; wording.md): used,
  // cancelled, replaced, expired or unknown. Writes nothing.
  link_gone: { status: 409, message: "This link was already used, cancelled or replaced, or it expired. Nothing was changed." },
  // Issuing a reset link or resetting two-step verification on one's own account (story 1.11, D-28;
  // wording.md): My account instead. Writes nothing.
  account_is_yours: {
    status: 403,
    message: "This is your account: change your password or two-step verification in My account. Nothing was changed.",
  },
  // The administrator recovery code (story 1.13, D-4, D-5, D-6, D-7, D-8, D-19; wording.md), on its
  // read and use, in the order checked. The installation-level reasons (not issued, clock, replaced,
  // wait) disclose only whether a live code exists; only after a correct code is the account told
  // apart. None repeats an entered value. The wait carries its seconds as `Retry-After`; the page
  // composes the wait's duration itself, as for `setup_wait`.
  admin_recovery_not_issued: {
    status: 409,
    message:
      "No administrator recovery code is live for this installation: none was issued, or the last one was used or has expired. Run the recovery command for a new one; if you have just run it, wait a minute and try again.",
  },
  // One sentence for both causes D-3's check cannot tell apart: a code first seen after its expiry
  // (a late first use, or a slow clock) and one expiring too far ahead (a fast clock) (whole-story
  // review #2, Kevin's ruling of 2026-12-09).
  admin_recovery_clock: {
    status: 409,
    message: "This administrator recovery code has expired, or was made on a computer whose clock is wrong. Run the recovery command again for a new one; if this happens again, check that computer's clock.",
  },
  admin_recovery_replaced: { status: 409, message: "This installation is still taking up a new administrator recovery code. Try again in a minute." },
  admin_recovery_wait: {
    status: 429,
    message: "Too many attempts with an administrator recovery code. Wait before trying again, or run the recovery command again for a new code.",
  },
  admin_recovery_code_wrong: {
    status: 403,
    message: "That administrator recovery code is not correct. Check it and try again. If you have just run the recovery command, wait a minute and use only the newest code.",
  },
  admin_recovery_used: { status: 410, message: "This administrator recovery code has already been used. Run the recovery command again for a new one." },
  admin_recovery_expired: { status: 410, message: "This administrator recovery code has expired. Run the recovery command again for a new one." },
  admin_recovery_account_unusable: {
    status: 409,
    message:
      "This administrator recovery code names an account that is not an active administrator of this installation. Run the recovery command again with an administrator's email address.",
  },
  // `not_signed_in` and `administrator_only` are decided by the access gate (story 1.8).
  not_signed_in: { status: 401, message: "Sign in to do this." },
  administrator_only: { status: 403, message: "Only an administrator can do this." },
  // The access gate (story 1.8, D-7): a live signed-in account refused a change on an existing
  // project because of its membership or role, or a session ended by deactivation (story 1.9, D-2).
  // Distinct from `not_signed_in` in code and status, and project-neutral so stories 1.9 and 1.10
  // reuse it (wording.md).
  access_changed: { status: 403, message: "Your access does not allow this, or it has changed. Nothing was changed." },
  // Two-step verification (story 1.5, D-13, D-21). A wrong or reused code is one message, a wrong
  // or used recovery code another, and a missing, expired or foreign pending sign-in a third.
  second_step_code_wrong: {
    status: 401,
    message: "That code does not match or was already used. Wait for the next code in your authenticator app and try again.",
  },
  second_step_recovery_code_wrong: { status: 401, message: "That recovery code does not match, or it has already been used." },
  second_step_expired: { status: 401, message: "This sign-in has expired. Sign in again with your email and password." },
  two_step_password_wrong: { status: 403, message: "That password is not correct." },
  two_step_code_wrong: {
    status: 403,
    message: "That code does not match. Check that the app shows this installation and try the newest code.",
  },
  two_step_setup_expired: { status: 409, message: "This set-up has expired or was replaced. Start again." },
  two_step_already_on: { status: 409, message: "Two-step verification is already on for this account." },
  two_step_off: { status: 409, message: "Two-step verification is off for this account." },
  // Story 1.11, spec 3 (D-15, D-16, D-18; wording.md). Decided by the access gate (gate.ts): any gated
  // request but set-up's from an account an administrator requires to use two-step verification and
  // that has not set it up.
  two_step_setup_required: {
    status: 403,
    message: "Set up two-step verification to continue. An administrator requires it for your account.",
  },
  // Turning two-step verification off while an administrator requires it, refused before the password
  // is counted (criterion 19). Writes nothing.
  two_step_required: {
    status: 409,
    message: "An administrator requires two-step verification for your account, so it cannot be turned off. Nothing was changed.",
  },
  // An administrator requiring two-step verification for their own account while theirs is off.
  // Writes nothing.
  two_step_self_required: {
    status: 409,
    message: "Turn on two-step verification for your own account in My account first. Nothing was changed.",
  },
  // My account (story 1.6, D-8): an account-changing request whose page shows another account than
  // the presented session's, refused by the access gate's page binding in the operation's deciding
  // step (story 1.8, D-9; the project create uses it too). Worded so it does not tell the
  // person to reload: the page reloads by itself for another account (wording.md).
  account_changed: {
    status: 409,
    message: "This page was showing a different account from the one now signed in. Nothing was changed.",
  },
  // Projects (story 1.7, D-3): an unknown identifier, another installation's project, or a read of a
  // project by a standard account that is not its member (story 1.8's gate, D-3), all one refusal.
  project_not_found: { status: 404, message: "This project is not on this installation, or you do not have access to it." },
  // A limit on creating projects: an account that has made as many as it may in an hour. Writes nothing; carries its
  // wait as `Retry-After`.
  project_create_wait: { status: 429, message: "You have created many projects in a short time. Wait before creating another. Nothing was created." },
  // Project membership (story 1.8, D-10; wording.md): an add of a person who is already a member, an
  // add of an account the installation does not have, and a role change or removal whose base version
  // differs or whose membership is gone. Each writes nothing.
  member_exists: { status: 409, message: "This person is already a member of this project. Nothing was changed." },
  account_not_found: { status: 404, message: "There is no such account on this installation." },
  membership_changed: {
    status: 409,
    message: "This person's access to the project was changed or removed by someone else. Nothing was changed. Read the members again.",
  },
  // An add of a deactivated account to a project (story 1.9, D-7; wording.md). Writes nothing.
  account_deactivated: { status: 409, message: "This account is deactivated. Reactivate it first. Nothing was changed." },
  // Account administration (story 1.9, D-3, D-5; wording.md): a role change, deactivation or
  // reactivation whose version differs from the account's (a request for the state it already has
  // included), and a demotion or deactivation that would leave no active administrator. Each writes
  // nothing.
  user_changed: {
    status: 409,
    message: "This person's account was changed since this page read it. Nothing was changed. Read it again.",
  },
  // Settings (story 1.15, D-12; wording.md): a save carrying a group version other than the stored
  // one, checked first, so a stale save is refused even when it would change nothing. Writes nothing.
  settings_changed: {
    status: 409,
    message: "These settings were changed by someone else since you opened them. Reload to see them. Nothing was changed.",
  },
  // Email (story 1.17, D-14; wording.md): turning email on while the public address is `http:` on
  // anything but a loopback host. Writes nothing; turning it off is never refused for this.
  email_needs_https: {
    status: 409,
    message: "Email needs a public address that starts with https://. Change the public address first. Nothing was changed.",
  },
  // Email (story 1.17, spec 2; wording.md): a message asked for while email is off or not working (D-11), and one over the
  // installation's 100 an hour (D-6). Neither is sent or counted.
  email_off: { status: 409, message: "Email is not working on this installation. An administrator can set it up in Settings." },
  email_limit: { status: 429, message: "This installation has sent as many messages as it may in an hour. Try again later." },
  // "Forgot password" (story 1.17, spec 5; D-11, D-12; UX S-26): email is not working, or the saved
  // service key cannot be read with the Worker's deployment key. The same for every email: checked before the email is looked at.
  password_reset_email_off: { status: 409, message: "Ask an administrator for a reset link." },
  last_administrator: {
    status: 409,
    message: "This is the only active administrator. Make another person an administrator first. Nothing was changed.",
  },
  // The administrator's email change (story 1.10, D-11; wording.md): an email another account holds,
  // active or deactivated, and an email a live invitation is waiting for. Each names the field
  // `email` and writes nothing. Story 1.11 (D-21) rewords the second now that Users can cancel the
  // invitation.
  account_email_taken: { status: 409, message: "Another account already uses that email. Nothing was changed." },
  account_email_invited: { status: 409, message: "An invitation is waiting for that email. Cancel it in Users first. Nothing was changed." },
  // A password change whose current password was wrong, or whose ticket is missing, used, expired,
  // of another purpose or of another account (story 1.6, D-5); the counts are left raised.
  account_password_wrong: { status: 403, message: "That password is not correct." },
  // Personal access tokens (story 1.19; its wording.md). Build 3: making one while agent access is off, with
  // ten active, or for days the installation does not allow, in that order and before the password is counted;
  // and revoking one the account does not have. The text of `token_expiry` here is for the highest maximum.
  agent_access_off: { status: 403, message: "Agent access is off on this installation. An administrator can turn it on in Settings." },
  token_limit: { status: 409, message: "You have 10 active tokens, the most allowed. Revoke one first. No token was created." },
  token_expiry: { status: 400, message: tokenExpiryMessage(365) },
  access_token_not_found: { status: 404, message: "There is no such access token." },
  // Turning agent access on (build 5): the public address is `http:` on anything but a loopback host. Writes
  // nothing; turning it off, and the lifetime while it is on, are never refused for this.
  agent_access_needs_https: {
    status: 409,
    message: "Agent access needs a public address that starts with https://. Change the public address first. Nothing was changed.",
  },
  // A request with an access token (build 5; D-7 gives their order). In its query string, on any server address;
  // beside a session cookie; unknown, malformed, expired, revoked or of an account that is not active, all one
  // refusal; on a route for people; and a read-only one on a change. `agent_access_off` above is asked first of
  // what a token may do, and `two_step_setup_required`, `project_not_found` and `access_changed` apply to it too.
  token_in_address: {
    status: 400,
    message: "An access token was sent in the address. Send it in the Authorization header only, and revoke this one: addresses may be kept in logs.",
  },
  session_and_token: { status: 400, message: "This request carries both a signed-in session and an access token. Send only one of them." },
  token_not_accepted: { status: 401, message: "This access token is not accepted." },
  needs_a_person: { status: 403, message: "This needs a person. Someone with the right access can do it in Site Survey Design." },
  token_read_only: { status: 403, message: "This access token can only read. Nothing was changed." },
  // The limits (build 7; D-7 steps 5 and 6, D-10): more than 300 requests a minute with one token, 600 with one person's
  // tokens together, or a 21st token not accepted within a minute from one address. Carries its wait as `Retry-After`.
  too_many_requests: { status: 429, message: "Too many requests with access tokens. Wait before trying again." },
  // Operation identifiers (build 8; D-7 steps 11 and 14, D-13, D-14): the time in a token's `operationId` more than 5
  // minutes ahead of the deciding clock, or more than 24 hours behind it; and one already used by this token, in the
  // object that makes the change, for a different request. Each writes nothing.
  operation_from_future: {
    status: 400,
    message: "Operation identifier from the future: the time in operationId is more than 5 minutes ahead of this server's clock. Nothing was changed.",
  },
  operation_expired: {
    status: 400,
    message: "Operation identifier expired: the time in operationId is more than 24 hours old. This request changed nothing, but an earlier one with the same operationId may have been applied.",
  },
  operation_reused: {
    status: 409,
    message: "Operation identifier reused: this operationId was already used for a different request. Nothing was changed.",
  },
  // Changes to a project's saved items (story 2.1; AD-5). Each but `item_limit` and `item_floor_full` names the field, and nothing of the
  // operation is applied: made from a version that is no longer the item's current one (with the items as they are now, in
  // `current`); a name another building of the project, or another floor of the building, has; an item the project
  // does not have; an identifier it already uses, or that a deleted item had; and more buildings or floors than a
  // project holds, or more of another kind than a floor does, which has its message from `floorLimitMessage`.
  item_changed: { status: 409, message: "This was changed after the version you named. Nothing was changed." },
  item_name_taken: { status: 409, message: "Another one beside it already uses this name. Nothing was changed." },
  item_not_found: { status: 404, message: "This project has no such item. Nothing was changed." },
  item_exists: { status: 409, message: "This project already uses that identifier. Nothing was changed." },
  item_limit: { status: 409, message: "A project holds at most 100 buildings and 250 floors. Nothing was changed." },
  // Version 6 story 2.6 (E06-REQ-32, 33, 35): a floor or a building that is to be deleted and holds something, with what
  // it holds in `standing`; and a deletion that would leave the project without a floor or without a building.
  item_not_empty: { status: 409, message: "This still holds items. Nothing was deleted." },
  item_last: { status: 409, message: "A project keeps at least one floor and one building. Nothing was deleted." },
  // Version 6 story 2.6 (E06-REQ-05): the operation made a floor's items larger than one floor may take.
  item_floor_full: { status: 409, message: "This floor\u2019s items take more room than one floor can hold (10 MB). Nothing was changed." },
  // The deployment key (story 1.5, D-14, D-15): no key and nothing encrypted, or a key that does
  // not match the fingerprint stored with the first encrypted value (or none once one is stored).
  deployment_key_missing: {
    status: 503,
    message: "Two-step verification is not available on this installation yet: it has no deployment key. Ask an administrator.",
  },
  deployment_key_mismatch: {
    status: 503,
    message:
      "Two-step verification cannot be checked on this installation: its deployment key does not match the one its secrets were saved with. Ask an administrator to deploy it again with the original key.",
  },
} as const satisfies Record<string, { status: number; message: string }>;

export type RefusalCode = keyof typeof REFUSALS;

export interface RefusalBody {
  error: {
    code: RefusalCode;
    message: string;
    field?: string;
    /** Whole seconds to wait before trying again, for refusals that impose a wait. Never an entered value. */
    retryAfterSeconds?: number;
    /** `item_changed` alone: each item named with an old version, as it is now. */
    current?: CurrentItem[];
    /** `item_not_empty` alone: what stands in the way of the deletion. */
    standing?: Standing;
    /**
     * The account that a session's refusal is for, so that a page can tell whose answer it has: `access_changed` after a
     * deactivation, and `project_not_found` on a project's reading and check. No other refusal names one.
     */
    accountId?: string;
  };
}

/**
 * What keeps a floor or a building from being deleted (version 6 story 2.6): how many there are of each kind, and the
 * first of them. A floor holds items, an obstruction counted as the wall or the solid obstruction that it is (`type`);
 * a building holds floors. A device has its `label` too, by which it is known on the map.
 */
export interface Standing {
  counts: { item: SavedKindName | "floor"; type?: string; count: number }[];
  first: { item: SavedKindName | "floor"; type?: string; id: string; name: EnteredText; label?: string }[];
}

/** A saved item as a refused change is answered it. */
export type CurrentItem = (ProjectItem & { item: "building" | "floor" }) | SavedItem;

/** Seconds a caller should wait before resending after an `updating` refusal. */
export const UPDATING_RETRY_AFTER_SECONDS = 5;

/** Seconds a caller should wait before resending after a `signin_busy` refusal (D-5 amended). */
export const SIGNIN_BUSY_RETRY_AFTER_SECONDS = 5;

const FIELD_NAME = /^[A-Za-z0-9_.\[\]-]{1,80}$/;

/** Builds a refusal body. A field is named only when it looks like a field name, never a value. */
export function refusalBody(
  code: RefusalCode,
  options: { field?: string; message?: string; retryAfterSeconds?: number; current?: CurrentItem[]; standing?: Standing; accountId?: string } = {},
): RefusalBody {
  const error: RefusalBody["error"] = { code, message: options.message ?? REFUSALS[code].message };
  if (options.field !== undefined && FIELD_NAME.test(options.field)) error.field = options.field;
  const wait = options.retryAfterSeconds;
  if (typeof wait === "number" && Number.isFinite(wait) && wait > 0) error.retryAfterSeconds = Math.ceil(wait);
  if (options.current !== undefined) error.current = options.current;
  if (options.standing !== undefined) error.standing = options.standing;
  if (options.accountId !== undefined) error.accountId = options.accountId;
  return { error };
}

export function isRefusalCode(value: unknown): value is RefusalCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(REFUSALS, value);
}
