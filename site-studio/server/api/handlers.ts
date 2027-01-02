import type { z } from "zod";
import { RELEASE } from "../../shared/release";
import { refusalBody, tokenExpiryMessage, type RefusalBody, type RefusalCode, REFUSALS } from "../../shared/refusal";
import { ROUTES } from "../../shared/routes";
import { isWellFormedInvitationSecret, passwordRules, type InvitationEmailReply } from "../../shared/invitation";
import { isWellFormedResetLinkSecret } from "../../shared/resetLink";
import { type AdminRecoverySecret, isWellFormedAdminRecoveryCode, parseAdminRecoverySecret } from "../../shared/adminRecovery";
import { normaliseSetupCode, passwordEqualsEmail, type SetupState } from "../../shared/setup";
import type { AccessTokenEntry, AccessTokensReply } from "../../shared/accessTokens";
import { accessTokenHash, newAccessToken } from "../auth/accessToken";
import { isTooEasyToGuess } from "../auth/commonPassword";
import { markerCookieLine } from "../auth/marker";
import {
  hashPassword,
  HashQueueBusy,
  hashQueue,
  standInPasswordHash,
  verifyPassword,
  type CurrentPasswordHash,
} from "../auth/password";
import {
  clearPendingCookieLine,
  clearSessionCookieLine,
  COOKIE_PREFIX,
  pendingCookieLine,
  pendingCookieName,
  sessionCookieLine,
  sha256Hex,
} from "../auth/session";
import { deviceLabel } from "../auth/device";
import { adminRecoveryCodeMatches, setupCodeFingerprint, setupCodesMatch } from "../auth/setupCode";
import { hostKind, INSTALLATION_NAME, type Env } from "../env";
import type { AccountEntryEnding, InstallationStatus } from "../installation/Installation";
import type { Admitted, GateInput } from "../installation/gate";
import type { AccountProfile, NameChanged, PasswordChanged } from "../installation/accountStore";
import type { DeploymentKeyState } from "../installation/keyGuard";
import type {
  AccountCheckCounted,
  AccountCheckPurpose,
  FreshRecoveryCodesMade,
  TokenExpiryRefused,
  TwoStepConfirmed,
  TwoStepStarted,
  TwoStepState,
  TwoStepTurnedOff,
} from "../installation/twoStepStore";
import {
  invitationSecretHash,
  type InvitationAccepted,
  type InvitationCreated,
  type InvitationInfo,
} from "../installation/invitationStore";
import type { FirstAdministratorCreated, SetupAttemptCounted } from "../installation/setupStore";
import type { ProjectsListed } from "../installation/projectStore";
import type { ProjectAdmission } from "../project-room/admission";
import type { ItemsChanged, NewsRead, ProjectOpened } from "../project-room/ProjectRoom";
import type { AllProjectsReply, ProjectCreated, ProjectMember, ProjectMembersReply } from "../../shared/projects";
import type { AccountDetailReply, AccountEntry, AccountsReply, UsersReadEntry, UsersReadInvitation, UsersReadResetLink } from "../../shared/accounts";
import type { ResetLinkInfo, ResetLinkIssued } from "../installation/resetLinkStore";
import type { AdminRecoveryAttemptCounted, AdminRecoveryInfo } from "../installation/adminRecoveryStore";
import type { ActivityReadReply } from "../../shared/activity";
import type { SettingsAgentAccessReply, SettingsEmailReply, SettingsEmailTestReply, SettingsInstallationReply, MapsGoogleKeyReply,
  SettingsMapsReply, SettingsSignInReply } from "../../shared/settings";
import type { StoredSettings } from "../installation/settingsStore";
import type { AccessTokenAnswered } from "../installation/tokenStore";
import type {
  AccountSessionsListed,
  OtherSessionsEnded,
  SessionEnded,
  SessionInfo,
  SignInAttemptCounted,
  SignInCompleted,
  SignInCompletion,
} from "../installation/signInStore";
import { callObject, type ObjectCallResult } from "../objects/call";
import { operationRequestHash } from "../objects/tokenOperations";
import { canonicalAddress, clientAddress, clientAddressKey, sessionPlace, type AddressEnv } from "./clientAddress";

// One handler per declared route. The mapped type makes a declared route without a handler, or a
// handler without a declaration, a type error.

/**
 * A handler's answer: a value or a refusal, with any cookies it sets or clears as whole
 * `Set-Cookie` lines, which the router appends one by one (story 1.3, A-9).
 */
export type HandlerResult<T> = ({ ok: true; value: T } | { ok: false; status: number; body: RefusalBody; cause?: string }) & {
  cookies?: readonly string[];
};

/** What a handler knows about the request beyond its checked input. */
export interface RequestContext {
  request: Request;
  url: URL;
  /**
   * The request's cookies whose names have the session prefix, by name; empty unless the route gets
   * the session cookie (`getsSessionCookie` in shared/routes.ts), and for a request with an access token
   * (story 1.19). The installation object uses the ones named with its identifier.
   */
  cookies: Record<string, string>;
  /**
   * The access gate's input (story 1.8, D-2) for a gated route, built by the router; null for any
   * other route. A handler passes it unchanged to its object call and never builds one.
   */
  gate: GateInput | null;
}

type Routes = typeof ROUTES;
export type RouteHandlers = {
  [K in keyof Routes]: (
    input: z.infer<Routes[K]["input"]>,
    env: Env,
    context: RequestContext,
  ) => Promise<HandlerResult<z.infer<Routes[K]["reply"]>>>;
};

function refused(code: RefusalCode): { ok: false; status: number; body: RefusalBody } {
  return { ok: false, status: REFUSALS[code].status, body: refusalBody(code) };
}

/**
 * The refusal of a new password that is too easy to guess (story 12.2; `isTooEasyToGuess`), naming the request's
 * field of the new password.
 */
function passwordTooCommon(field: string): { ok: false; status: number; body: RefusalBody } {
  return { ok: false, status: REFUSALS.password_too_common.status, body: refusalBody("password_too_common", { field }) };
}

/**
 * A hash that did not run: the queue was full (`HashQueueBusy`), or the client went away while it
 * waited and its request signal aborted (`enable_request_signal`). Both answer the busy refusal,
 * the same for every email; after a disconnect nobody reads it, but no internal error is raised
 * or logged for it.
 */
function busyOrGone(): { ok: false; status: number; body: RefusalBody } {
  return refused("signin_busy");
}

export function installation(env: Env) {
  return { namespace: env.INSTALLATION, id: env.INSTALLATION.idFromName(INSTALLATION_NAME) };
}

/**
 * The room of the project an admitted request is about (story 2.1). The only place a room is found, and only
 * from the gate's own answer, never from a request's input: a refused request has none, so it reaches no
 * room, makes none and fills none.
 */
function projectRoom(env: Env, admission: ProjectAdmission) {
  return { namespace: env.PROJECT_ROOM, id: env.PROJECT_ROOM.idFromName(admission.project.id) };
}

/**
 * Notes in the installation when a project was last changed, for the lists (story 2.1). The change is saved by now,
 * so a failure here is logged, with the project's random identifier alone, and changes no reply: the next change or
 * opening writes the time. The later time is kept, so the call may be repeated.
 */
async function noteActivity(env: Env, projectId: string, at: number): Promise<void> {
  const { namespace, id } = installation(env);
  try {
    const noted = await callObject(namespace, id, "recordProjectActivity", { projectId, at });
    if (noted.ok) return;
  } catch {
    // Logged below, without the error's own text.
  }
  console.error(JSON.stringify({ event: "project_activity_not_recorded", project: projectId }));
}

type Refusal = { ok: false; status: number; body: RefusalBody; cause?: string };

function invalidField(field: string): Refusal {
  return { ok: false, status: REFUSALS.invalid_input.status, body: refusalBody("invalid_input", { field }) };
}

/** A code that matched, with the secret it matched and the attempt's ticket (story 1.13, D-11). */
interface AdminRecoveryMatched {
  ok: true;
  secret: AdminRecoverySecret;
  ticket: string;
  info: AdminRecoveryInfo;
}

/**
 * The checks the administrator recovery read and use share (story 1.13; D-5, D-8, D-11, D-19). The
 * router has already checked the origin, the app's header and the input's schema, which holds no
 * password rule (the use's password is only present, at most 1,024 UTF-16 units, NFKC; the use
 * also refuses a full hash queue as busy first, uncounted). Then, in this order:
 * 1. the ADMIN_RECOVERY secret parsed (absent, empty, not JSON or another `v` is
 *    `admin_recovery_not_issued`, the object not asked);
 * 2. the entered code normalised and of the command's shape (else `invalid_input`, field `code`,
 *    uncounted; the shape is public, D-5);
 * 3. the code compared here, in constant time, with the secret's hash, giving `matched`;
 * 4. for the use and a matched code only, the password's rules with the secret's email and, for a
 *    password that passes them, whether it is too easy to guess (story 12.2), giving
 *    `passwordRefused`; nothing is answered from it here. When the object then refuses the password, one
 *    too easy to guess is answered `password_too_common` instead of the object's `invalid_input`, so the
 *    object and what it takes are the same for both;
 * 5. the object's attempt with the secret's hash, email and expiry, `matched` and `passwordRefused`
 *    (never retried after a bare reset; its refusals pass through). It refuses a code that is not
 *    live (used, expired, replaced, clock) first, uncounted, whatever the password; then, for a live
 *    matched code with `passwordRefused`, `invalid_input` naming `password`, uncounted and writing
 *    nothing, so a weak password costs no attempt and leaves the code usable (D-5); otherwise it
 *    counts, and a matched attempt is never refused by a wait or the cap (D-19);
 * 6. an unmatched code is `admin_recovery_code_wrong`;
 * 7. only a matched code reaches the info (read-only, so retried once after a bare reset; its
 *    refusals pass through).
 * Nothing that depends on the secret's email, and no password rule, runs before the compare, and the
 * password plays no part for a wrong code: a wrong code answers the same counted refusal for every
 * password the schema accepts (the schema's own refusal, of an empty or over-long password, is the
 * same for every installation; PR 25 review round 1). A spent code, which still matches the secret's
 * hash, gets its liveness refusal before the password's refusal can answer, so its holder learns
 * nothing about the email either (PR 25 review round 2): the account is told apart only by a correct,
 * live code (D-8). Once the code has matched, every password makes the same one attempt call, so a
 * spent code's answer does not depend on the password; the cost, accepted, is that a weak password
 * with a live code, answered before round 2 with no object call, now makes that one call, which is
 * never retried, so a stop there answers "updating" instead of the password's refusal.
 * The attempt answers a ticket before it knows whether the code matched, so
 * nothing after it may run for an unmatched code: the info and the use are reached only through this
 * function's matched answer. The code, its hash, the password and the secret are never logged or
 * answered.
 */
async function adminRecoveryMatched(code: string, password: string | null, env: Env, context: RequestContext): Promise<Refusal | AdminRecoveryMatched> {
  const secret = parseAdminRecoverySecret(env.ADMIN_RECOVERY);
  if (!secret) return refused("admin_recovery_not_issued");
  const normalised = normaliseSetupCode(code);
  if (!isWellFormedAdminRecoveryCode(normalised)) return invalidField("code");

  const matched = await adminRecoveryCodeMatches(normalised, secret.codeHash);
  // Answered by the object, and only for a live code: a spent code is refused first (D-8, round 2).
  const breaksRules = matched && typeof password === "string" && !passwordRules(password, secret.email).every((rule) => rule.met);
  const tooCommon = matched && typeof password === "string" && !breaksRules && isTooEasyToGuess(password);
  const passwordRefused = breaksRules || tooCommon;
  const { namespace, id } = installation(env);
  const presented = { fingerprint: secret.codeHash, email: secret.email, expiresAt: secret.expiresAt };
  const attempt = await callObject<AdminRecoveryAttemptCounted>(namespace, id, "adminRecoveryAttempt", {
    address: clientAddressKey(context.request, env),
    ...presented,
    matched,
    // Sent only when true, so the read, a good password and a wrong code send the input an object
    // still running the previous code accepts during a rollout (R11, AD-20).
    ...(passwordRefused ? { passwordRefused } : {}),
  });
  const refusedPassword = () => (tooCommon ? passwordTooCommon("password") : invalidField("password"));
  if (!attempt.ok) {
    // The object's refusal of the password, given only for a live code; its refusals of the code pass through.
    const { code: refusal, field } = attempt.body.error;
    return passwordRefused && refusal === "invalid_input" && field === "password" ? refusedPassword() : attempt;
  }
  // Backstop: an object that answered a ticket for a refused password (older code, a bug) never
  // lets that password reach the hash; the liveness refusal has already answered first.
  if (passwordRefused) return refusedPassword();
  if (!matched) return refused("admin_recovery_code_wrong");

  const info = await callObject<AdminRecoveryInfo>(namespace, id, "adminRecoveryInfo", presented);
  if (!info.ok) return info;
  return { ok: true, secret, ticket: attempt.value.ticket, info: info.value };
}

/**
 * The Worker's deployment key for an operation's input (story 1.5, D-22): `{ deploymentKey }` only
 * when `DEPLOYMENT_KEY` is a non-empty string, otherwise nothing, so an unset or `null` key is never
 * passed on. The key is never logged.
 */
export function deploymentKeyInput(env: Env): { deploymentKey?: string } {
  const key = env.DEPLOYMENT_KEY;
  return typeof key === "string" && key.length > 0 ? { deploymentKey: key } : {};
}

/**
 * The address and place of a request, as a session records them (story 1.6, D-4): the canonical form
 * of the address `clientAddress` finds, and the city and country from `request.cf` by the place rule
 * (CA-17), each null when absent or not valid. Self-hosted, workerd's `request.cf` holds the
 * connection's address and no city or country, so no place.
 */
export function requestPlace(request: Request, env: AddressEnv): { address: string | null; city: string | null; country: string | null } {
  const cf = (request as { cf?: unknown }).cf;
  const fields = typeof cf === "object" && cf !== null ? (cf as { city?: unknown; country?: unknown }) : {};
  return { address: canonicalAddress(clientAddress(request, env)), ...sessionPlace(fields.city, fields.country) };
}

/**
 * The client of a request that makes a session (story 1.6, D-3, D-4): the device label made from
 * the `User-Agent` (the raw header is never passed on), and the request's address and place.
 */
export function sessionClient(request: Request, env: AddressEnv): { device: string | null; address: string | null; city: string | null; country: string | null } {
  return { device: deviceLabel(request.headers.get("user-agent")), ...requestPlace(request, env) };
}

/** A member as a membership change answers it (story 1.8, D-10), copied field by field. */
function memberReply(member: ProjectMember): ProjectMember {
  return { accountId: member.accountId, name: member.name, email: member.email, role: member.role, version: member.version };
}

/** One account as the account administration routes answer it (story 1.9, D-4), field by field. */
function accountEntryReply(account: AccountEntry): AccountEntry {
  return { id: account.id, name: account.name, email: account.email, role: account.role, active: account.active, version: account.version };
}

/** Clears the request's session cookie when an own email change or sign out everywhere ended it (SCRUM-307). */
function endedSessionLines({ endedSession }: AccountEntryEnding): string[] {
  return endedSession === undefined ? [] : [clearSessionCookieLine(endedSession)];
}

/** The Users read's entry (story 1.10, D-2; story 1.11's `twoStepRequired`, D-19), copied field by field. */
function usersReadEntryReply(account: UsersReadEntry): UsersReadEntry {
  return {
    ...accountEntryReply(account),
    twoStep: account.twoStep,
    twoStepRequired: account.twoStepRequired,
    // Story 1.16 (D-3): required in effect, by the account's flag or the installation's setting.
    twoStepRequiredEffective: account.twoStepRequiredEffective,
    lastSignedInAt: account.lastSignedInAt,
    projectCount: account.projectCount,
    activeTokens: account.activeTokens,
  };
}

/** The detail entry (story 1.10, D-2; story 1.11, D-19), copied field by field: never a link's secret or hash, or a token's hash. */
function accountDetailValue(read: AccountDetailReply): AccountDetailReply {
  return {
    ...usersReadEntryReply(read),
    projects: read.projects.map((project) => ({ id: project.id, name: project.name, role: project.role })),
    // Story 1.11 (D-19): the account's unused reset link, its link id and expiry only; story 1.17
    // (D-28): and who issued it, null for an emailed link.
    resetLink:
      read.resetLink === null ? null : { linkId: read.resetLink.linkId, expiresAt: read.resetLink.expiresAt, issuedBy: read.resetLink.issuedBy },
    // Story 1.16 (D-3, D-10): whether two-step verification is required for everyone.
    requireTwoStepForEveryone: read.requireTwoStepForEveryone,
    // Story 1.19 (build 4b): the person's access tokens, and whether agent access is on.
    accessTokens: read.accessTokens.map(accessTokenEntryReply),
    agentAccessEnabled: read.agentAccessEnabled,
  };
}

/** A live invitation as the Users read answers it (story 1.10, D-2), copied field by field: never its secret or hash. */
function usersReadInvitationReply(invitation: UsersReadInvitation): UsersReadInvitation {
  return {
    // Story 1.11 (D-10): the public link id, never derived from the secret.
    linkId: invitation.linkId,
    email: invitation.email,
    name: invitation.name,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
    invitedBy: invitation.invitedBy,
    projectCount: invitation.projectCount,
    // Story 1.16 (D-3, D-13): the installation's setting, for the account the invitation will make.
    twoStepRequiredEffective: invitation.twoStepRequiredEffective,
  };
}

/**
 * A completed sign-in's page reply (story 1.11, D-6, D-14): the account's name and identifier
 * (SCRUM-321), and the notice and the offer only when the completing step answered them.
 */
function signedInValue(done: SignInCompleted): { name: string; accountId: string; passwordReset?: { by: string; at: string }; offerTwoStep?: true } {
  return {
    name: done.account.name,
    accountId: done.account.id,
    ...(done.passwordReset === undefined ? {} : { passwordReset: { by: done.passwordReset.by, at: done.passwordReset.at } }),
    ...(done.offerTwoStep === true ? { offerTwoStep: true as const } : {}),
  };
}

/** An unused reset link as the Users read answers it (story 1.11, D-11), copied field by field: never its secret or hash. */
function usersReadResetLinkReply(link: UsersReadResetLink): UsersReadResetLink {
  return { linkId: link.linkId, userId: link.userId, name: link.name, email: link.email, issuedBy: link.issuedBy, expiresAt: link.expiresAt };
}

/** What `recordUse` answers: the installation's identifier and whether the session was live. */
type UseRecorded = { identifier: string; live: boolean };

/**
 * One `recordUse` call with the request's cookies, address and place (story 1.6, D-1). It only
 * moves a time forward, so it is retried once after a bare reset (SPEC.md, Constraints).
 */
function recordUse(env: Env, context: RequestContext): Promise<ObjectCallResult<UseRecorded>> {
  const { namespace, id } = installation(env);
  return callObject<UseRecorded>(namespace, id, "recordUse", { cookies: context.cookies, client: requestPlace(context.request, env) });
}

/**
 * Records one counted use of the presented session (story 1.6, D-1): the router calls it for a
 * route declared `countsAsUse: true`, after the origin and input checks and before the handler.
 * It only moves a time forward, so it is retried once after a bare reset. A failure, thrown or
 * refused, is logged once with the route's identifier only, never a cookie, address or
 * `User-Agent`, and does not stop the request. A dead or absent session is not a failure.
 */
export async function recordRouteUse(env: Env, context: RequestContext, routeId: string): Promise<void> {
  let recorded: ObjectCallResult<UseRecorded> | null;
  try {
    recorded = await recordUse(env, context);
  } catch {
    recorded = null;
  }
  // The refusal's code is one of the fixed refusal codes, never a request value, so an operator
  // can tell an update in progress from a mismatch between the Worker and the object (review round 1).
  if (recorded === null) console.error(JSON.stringify({ event: "record_use_failed", route: routeId }));
  else if (!recorded.ok) console.error(JSON.stringify({ event: "record_use_failed", route: routeId, code: recorded.body.error.code }));
}

/** The prefix of every pending sign-in cookie's name, whatever the installation (D-2). */
const PENDING_COOKIE_PREFIX = `${COOKIE_PREFIX}p-`;

/**
 * The line clearing this installation's pending sign-in cookie, when the request presented it
 * (story 1.5, D-3, finding 23). A cookie named with another installation's identifier is never
 * cleared (story 1.3, criterion 17). `identifier` is the one a call already answered; without it,
 * and only when the request presented some pending cookie, the identifier is read with the
 * read-only session read (retried once). If that read is refused, no line is added.
 */
async function pendingClearLines(env: Env, context: RequestContext, identifier?: string): Promise<string[]> {
  if (!Object.keys(context.cookies).some((name) => name.startsWith(PENDING_COOKIE_PREFIX))) return [];
  let own = identifier;
  if (own === undefined) {
    const { namespace, id } = installation(env);
    const info = await callObject<SessionInfo>(namespace, id, "sessionInfo", { cookies: {} });
    if (!info.ok) return [];
    own = info.value.identifier;
  }
  return context.cookies[pendingCookieName(own)] !== undefined ? [clearPendingCookieLine(own)] : [];
}

/**
 * For a sign-in refused as busy before it is counted: discards the pending sign-in the request
 * presents, as every new sign-in attempt does (D-3; CodeRabbit review of pull request 13), and
 * answers the line clearing this installation's pending cookie. Only when the request presented some
 * pending cookie; the discard's answer gives the identifier, so no session read is needed. A write,
 * never retried after a bare reset. If it is refused or its call fails, the busy reply stands and the
 * cookie is still cleared through the read-only session read, as every sign-in refusal clears it
 * (spec 4, finding 23); the row then expires.
 */
async function discardPendingLines(env: Env, context: RequestContext): Promise<string[]> {
  if (!Object.keys(context.cookies).some((name) => name.startsWith(PENDING_COOKIE_PREFIX))) return [];
  const { namespace, id } = installation(env);
  let discarded: ObjectCallResult<{ identifier: string }>;
  try {
    discarded = await callObject<{ identifier: string }>(namespace, id, "discardPending", { cookies: context.cookies });
  } catch (error) {
    // Only the error's own text, which names the operation and never a cookie value.
    console.error(`discardPending failed: ${error instanceof Error ? error.message : "unknown error"}`);
    return pendingClearLines(env, context);
  }
  if (!discarded.ok) return pendingClearLines(env, context);
  return pendingClearLines(env, context, discarded.value.identifier);
}

/**
 * For a sign-in or second-step request refused as invalid (SCRUM-297): the line clearing this installation's pending
 * cookie when it names nothing the second step would take; a usable one is kept. No call without a pending cookie,
 * and no line when the call fails.
 */
export async function unusablePendingLines(env: Env, context: RequestContext): Promise<string[]> {
  if (!Object.keys(context.cookies).some((name) => name.startsWith(PENDING_COOKIE_PREFIX))) return [];
  const { namespace, id } = installation(env);
  try {
    const found = await callObject<{ identifier: string; kept?: true }>(namespace, id, "discardPending", { cookies: context.cookies, onlyUnusable: true });
    return found.ok && !found.value.kept ? pendingClearLines(env, context, found.value.identifier) : [];
  } catch (error) {
    // Only the error's own text, which names the operation and never a cookie value.
    console.error(`discardPending failed: ${error instanceof Error ? error.message : "unknown error"}`);
    return [];
  }
}

/** The refusal of days a new access token may not have, stating the maximum the object answered (story 1.19, D-2). */
function tokenExpiryRefused({ maxDays }: TokenExpiryRefused): Refusal {
  return { ok: false, status: REFUSALS.token_expiry.status, body: refusalBody("token_expiry", { message: tokenExpiryMessage(maxDays) }) };
}

/** A token as the list shows it, copied field by field: never its hash. */
function accessTokenEntryReply(entry: AccessTokenEntry): AccessTokenEntry {
  const { id, name, kind, reach, projects, createdAt, expiresAt, expiryLowered, lastUsedAt, state, reason } = entry;
  return { id, name, kind, reach, projects, createdAt, expiresAt, expiryLowered, lastUsedAt, state, reason };
}

/**
 * The counted password check of a two-step account action (story 1.5, D-5): a full hash queue is
 * refused as busy before anything is counted; the installation object refuses before counting when
 * the action cannot apply, or counts it and answers the stored hash and a ticket; the password is
 * checked here through the queue. The key is passed only for turning on and fresh codes, an
 * explicit list as the store's (finding 14; story 1.6, D-5: a password change needs none). The
 * router's gate input is passed unchanged for every caller (story 1.8, D-2, spec 5): the object's
 * gate decides the check for the calling route, and the route's page binding (D-9) is in that gate
 * input. A new access token's check also takes its days, whose rules the object asks before
 * counting (story 1.19, D-2). Never retried after a bare reset.
 */
async function checkAccountPassword(
  env: Env,
  context: RequestContext,
  password: string,
  purpose: AccountCheckPurpose,
  expiresInDays?: number,
): Promise<{ ok: true; ticket: string; outcome: "success" | "failure" } | Refusal> {
  if (!hashQueue.hasRoom()) return refused("signin_busy");
  const { namespace, id } = installation(env);
  const check = await callObject<AccountCheckCounted | TokenExpiryRefused>(namespace, id, "accountCheck", {
    gate: context.gate,
    address: clientAddressKey(context.request, env),
    purpose,
    ...(expiresInDays === undefined ? {} : { expiresInDays }),
    ...(purpose === "turn_on" || purpose === "fresh_codes" ? deploymentKeyInput(env) : {}),
  });
  if (!check.ok) return check;
  if ("refused" in check.value) return tokenExpiryRefused(check.value);
  let correct: boolean;
  try {
    // The schema has already normalised the password to NFKC (story 1.2's D-9).
    correct = await verifyPassword(password, check.value.passwordHash, context.request.signal);
  } catch (error) {
    // The count stays raised and the ticket expires unused, as at sign-in (E-17).
    if (error instanceof HashQueueBusy || context.request.signal.aborted) return busyOrGone();
    throw error;
  }
  return { ok: true, ticket: check.value.ticket, outcome: correct ? "success" : "failure" };
}

export const HANDLERS: RouteHandlers = {
  async status(_input, env) {
    const { namespace, id } = installation(env);
    const result = await callObject<InstallationStatus>(namespace, id, "status");
    if (!result.ok) return result;
    return { ok: true, value: { release: RELEASE, installation: result.value } };
  },

  async setupState(_input, env) {
    const { namespace, id } = installation(env);
    const result = await callObject<{ state: SetupState }>(namespace, id, "setupState");
    if (!result.ok) return result;
    return { ok: true, value: { state: result.value.state } };
  },

  // The set-up request (story 1.2). The router has already checked the origin and the app's header
  // (standing rule 13) and the input. Order: the configured code must exist; a full hash queue is
  // refused as busy; then a code of nothing but spaces and dashes (SCRUM-287) and a password too easy
  // to guess (story 12.2) are refused, or a completed set-up told instead, with nothing counted by
  // either; the installation object raises the wrong-code counts (or refuses: closed, or a wait); the
  // entered code is compared with the configured one here, in constant time; only an accepted code costs
  // a password hash; then the object creates the administrator in one synchronous step.
  async setup(input, env, context) {
    const { namespace, id } = installation(env);
    const configured = env.SETUP_CODE ?? "";
    if (normaliseSetupCode(configured).length === 0) {
      // Without a code nobody can complete set-up; say "closed" rather than "not issued" once a user exists.
      const state = await callObject<{ state: SetupState }>(namespace, id, "setupState");
      if (!state.ok) return state;
      return refused(state.value.state === "closed" ? "setup_closed" : "setup_code_not_configured");
    }

    // A full hash queue is refused as busy before the attempt is counted, as at sign-in (D-5 amended).
    if (!hashQueue.hasRoom()) return refused("signin_busy");

    // A code of nothing but spaces and dashes is no guess, so it is refused before the attempt is counted
    // (SCRUM-287). A completed set-up is told instead; reading the state counts nothing.
    if (normaliseSetupCode(input.code).length === 0) {
      const state = await callObject<{ state: SetupState }>(namespace, id, "setupState");
      if (!state.ok) return state;
      return state.value.state === "closed" ? refused("setup_closed") : invalidField("code");
    }

    // A password too easy to guess is refused before the attempt is counted, so that it spends nothing of the
    // code (story 12.2). The refusal says nothing about the code: the list is public. A completed set-up is
    // told instead; reading the state counts nothing.
    if (isTooEasyToGuess(input.password)) {
      const state = await callObject<{ state: SetupState }>(namespace, id, "setupState");
      if (!state.ok) return state;
      return state.value.state === "closed" ? refused("setup_closed") : passwordTooCommon("password");
    }

    // The fingerprint of the CONFIGURED code, never of the entered one (server/auth/setupCode.ts).
    const fingerprint = await setupCodeFingerprint(configured);
    // The request's network address key: counted by the attempt, and recorded on set-up's activity
    // entry by the creation (story 1.14, spec 2b, D-5).
    const address = clientAddressKey(context.request, env);
    const attempt = await callObject<SetupAttemptCounted>(namespace, id, "setupAttempt", {
      address,
      fingerprint,
    });
    if (!attempt.ok) return attempt;

    // Both codes are normalised first: spaces and dashes removed, upper case (setupCodesMatch).
    if (!(await setupCodesMatch(input.code, configured))) return refused("setup_code_wrong");

    // The schema has already normalised the password to NFKC (D-9, shared/setup.ts). The hash goes
    // through the isolate's hash queue; a full queue is the busy refusal, as at sign-in (D-5
    // amended). The counted attempt stays counted, as for any failure after counting (E-17).
    let passwordHash: CurrentPasswordHash;
    try {
      passwordHash = await hashPassword(input.password, context.request.signal);
    } catch (error) {
      if (error instanceof HashQueueBusy || context.request.signal.aborted) return busyOrGone();
      throw error;
    }
    const created = await callObject<FirstAdministratorCreated>(namespace, id, "createFirstAdministrator", {
      fingerprint,
      ticket: attempt.value.ticket,
      installationName: input.installationName,
      // The address the set-up page was opened on (CA-57): the router accepted this request only
      // because its Origin equals this origin.
      publicAddress: context.url.origin,
      name: input.name,
      email: input.email,
      passwordHash,
      address,
    });
    if (!created.ok) return created;
    return { ok: true, value: { installationName: created.value.installationName, email: created.value.email } };
  },

  // The public session read (story 1.3, CAP-1, CAP-3). Read-only (D-4 amended), so the object call
  // is retried once after a bare reset (E-6). A dead cookie under this installation's own name is
  // "not signed in" and cleared (D-7 amended); a cookie named with another installation's
  // identifier is ignored and never cleared (criterion 17, CAP-10).
  async session(_input, env, context) {
    const { namespace, id } = installation(env);
    const result = await callObject<SessionInfo>(namespace, id, "sessionInfo", { cookies: context.cookies });
    if (!result.ok) return result;
    const info = result.value;
    if (info.signedIn) {
      // The account's random identifier and its role (story 1.4, D-5), never the token.
      return {
        ok: true,
        value: {
          signedIn: true,
          name: info.account.name,
          accountId: info.account.id,
          role: info.role,
          installationName: info.installationName,
          // Story 1.11 (D-16): whether the gate confines this session to two-step set-up.
          twoStepSetupRequired: info.twoStepSetupRequired,
        },
      };
    }
    return {
      ok: true,
      // Story 1.17 (D-11): whether a password reset can be sent by email; nothing else of email.
      value: { signedIn: false, installationName: info.installationName, passwordResetByEmail: info.passwordResetByEmail },
      cookies: info.clearSession ? [clearSessionCookieLine(info.identifier)] : [],
    };
  },

  // The sign-in request (story 1.3, CAP-2, CAP-6, CAP-7). The router has already checked the origin
  // and the app's header, then the input. Order: a full hash queue is refused as busy before
  // anything is counted (D-5 amended); the installation object counts the attempt, or refuses it
  // with a wait, and answers the stored hash or the stand-in signal with a ticket; the password is
  // checked here, through the queue, against the stored hash or the stand-in, so both take the same
  // steps (CAP-6); the object completes with the ticket and the outcome only, refusing a stand-in
  // ticket whatever the outcome. Neither call is retried after a bare reset (V-16). The completion is a
  // change whatever the password was: after a stop, a reply that differed would tell whether it was right.
  //
  // Story 1.5 (D-3, D-12, finding 23): for an account with two-step verification on, a correct
  // password answers `{ secondStep: true }` and sets only the pending sign-in cookie. Every other
  // reply, refusals included, clears this installation's pending cookie when the request presented it;
  // a busy refusal before counting also discards that pending sign-in, as the attempt would (D-3).
  async signIn(input, env, context) {
    if (!hashQueue.hasRoom()) return { ...refused("signin_busy"), cookies: await discardPendingLines(env, context) };
    const { namespace, id } = installation(env);
    // The request's network address key: counted by the attempt, and recorded on the sign-in's
    // activity entry by the completion (story 1.14, D-5).
    const address = clientAddressKey(context.request, env);
    const attempt = await callObject<SignInAttemptCounted>(namespace, id, "signInAttempt", {
      email: input.email,
      address,
      cookies: context.cookies,
    });
    if (!attempt.ok) return { ...attempt, cookies: await pendingClearLines(env, context) };
    const identifier = attempt.value.identifier;

    const stored = attempt.value.standIn || attempt.value.passwordHash === null ? standInPasswordHash() : attempt.value.passwordHash;
    let correct: boolean;
    try {
      // The schema has already normalised the password to NFKC (story 1.2's D-9).
      correct = await verifyPassword(input.password, stored, context.request.signal);
    } catch (error) {
      // A race filled the queue after counting, or the client went away while waiting: the count
      // stays raised and the ticket expires unused (D-5 amended, E-17).
      if (error instanceof HashQueueBusy || context.request.signal.aborted) {
        return { ...busyOrGone(), cookies: await pendingClearLines(env, context, identifier) };
      }
      throw error;
    }

    const completed = await callObject<SignInCompletion>(namespace, id, "completeSignIn", {
      ticket: attempt.value.ticket,
      outcome: correct ? "success" : "failure",
      // The new session's details (story 1.6, D-4), recorded only when a session is written.
      client: sessionClient(context.request, env),
      address,
      // SCRUM-293: kept only with a pending sign-in.
      ...(input.run === undefined ? {} : { run: input.run }),
    });
    if (!completed.ok) return { ...completed, cookies: await pendingClearLines(env, context, identifier) };
    const done = completed.value;
    if (done.kind === "pending") {
      // Only the pending cookie: no session, no marker (criterion 3).
      return { ok: true, value: { secondStep: true }, cookies: [pendingCookieLine(done.identifier, done.pendingToken)] };
    }
    return {
      ok: true,
      value: signedInValue(done),
      cookies: [
        sessionCookieLine(done.identifier, done.sessionToken),
        markerCookieLine(done.identifier, done.marker),
        ...(await pendingClearLines(env, context, done.identifier)),
      ],
    };
  },

  // The second sign-in step (story 1.5, CAP-3, CAP-4, CAP-6). The router has already checked the
  // origin and the app's header, then the input: a code that does not normalise for its method is
  // `invalid_input` and nothing is counted. The installation object checks the code for the pending
  // sign-in of the presented pending cookie, counted at the request's address (finding 4). A write:
  // never retried after a bare reset. Success sets a new session and the marker and clears the
  // pending cookie; `second_step_expired` and `signin_wait` clear it too, except for a run that does
  // not own the pending sign-in (another tab's cookie); a wrong code, a wrong recovery code and a key
  // mismatch keep it, so the person can try again.
  async secondStep(input, env, context) {
    const { namespace, id } = installation(env);
    const result = await callObject<SignInCompleted>(namespace, id, "secondStep", {
      cookies: context.cookies,
      address: clientAddressKey(context.request, env),
      method: input.method,
      code: input.code,
      ...(input.run === undefined ? {} : { run: input.run }),
      ...deploymentKeyInput(env),
      // The new session's details (story 1.6, D-4).
      client: sessionClient(context.request, env),
    });
    if (!result.ok) {
      const code = result.body.error.code;
      // Another tab's pending sign-in (SCRUM-293): its cookie stays, and the reply names no field.
      if (code === "second_step_expired" && result.body.error.field === "run") return refused(code);
      if (code === "second_step_expired" || code === "signin_wait") return { ...result, cookies: await pendingClearLines(env, context) };
      return result;
    }
    const done = result.value;
    return {
      ok: true,
      value: signedInValue(done),
      cookies: [
        sessionCookieLine(done.identifier, done.sessionToken),
        markerCookieLine(done.identifier, done.marker),
        clearPendingCookieLine(done.identifier),
      ],
    };
  },

  // A counted use (story 1.6, D-1, D-8): the page's ping. Declared `countsAsUse: false`, so the router
  // does not record it. The router has already checked the origin and the app's header. The
  // installation object's gate decides it first (person only; story 1.8, D-2, spec 5), from the gate
  // input passed unchanged: without a live session it is `not_signed_in` (`access_changed` for a
  // session ended by deactivation; story 1.9, D-2) and nothing is recorded.
  // Then the use is recorded once through the ungated `recordUse` (D-7), as the router records every
  // counted route. Both write nothing that a repeat changes, so each is retried once after a bare
  // reset. Answers signed in only when the record also found the session live: a session that ended
  // between the two calls is `not_signed_in`, as the record is the session's own reading (review of
  // spec 5; deferred-intake row 21).
  async sessionUse(_input, env, context) {
    const { namespace, id } = installation(env);
    const admitted = await callObject<Admitted>(namespace, id, "admit", { gate: context.gate });
    if (!admitted.ok) return admitted;
    const recorded = await recordUse(env, context);
    if (!recorded.ok) return recorded;
    return recorded.value.live ? { ok: true, value: { signedIn: true } } : refused("not_signed_in");
  },

  // The sign-out request (story 1.3, CAP-5, D-13). After the origin check it always succeeds and
  // clears this installation's session cookie, whether the session was live, already ended,
  // unknown or absent. Ending a session is safe to repeat, so the call is retried once after a bare
  // reset (E-6). The marker is kept: no marker cookie is sent (D-3).
  async signOut(_input, env, context) {
    const { namespace, id } = installation(env);
    const result = await callObject<SessionEnded>(namespace, id, "endSession", { cookies: context.cookies });
    if (!result.ok) return result;
    return { ok: true, value: { signedIn: false }, cookies: [clearSessionCookieLine(result.value.identifier)] };
  },

  // Leaving a second step (SCRUM-293): ends only what the page's run made. It reads no cookie and sets none, so
  // another sign-in's session and cookie stay.
  async leaveSignIn(input, env) {
    const { namespace, id } = installation(env);
    const result = await callObject<{ sessionEnded: boolean }>(namespace, id, "endSession", { run: input.run });
    if (!result.ok) return result;
    return { ok: true, value: { sessionEnded: result.value.sessionEnded } };
  },

  // The invite request (story 1.4, CAP-1, CAP-6, CAP-7). The router has already checked the origin
  // and the app's header, then the input. The installation object's gate decides whether the caller
  // may invite, from the gate input passed unchanged, in the same step as the write (story 1.4's D-6;
  // story 1.8, D-2), and the object answers the secret once with the recorded public address, on
  // which the link is built, never on a request header (CA-57, AD-12, D-1). A write: never retried
  // after a bare reset.
  async invite(input, env, context) {
    const { namespace, id } = installation(env);
    const created = await callObject<InvitationCreated>(namespace, id, "createInvitation", {
      email: input.email,
      name: input.name,
      role: input.role,
      // Story 1.10 (D-6): the projects it adds on acceptance. The page's account travels only in the
      // gate input: the operation's input omits `accountId`.
      ...(input.projects === undefined ? {} : { projects: input.projects }),
      gate: context.gate,
    });
    if (!created.ok) return created;
    const address = created.value.publicAddress.replace(/\/+$/, "");
    return { ok: true, value: { link: `${address}/invite#${created.value.secret}`, expiresAt: created.value.expiresAt } };
  },

  // "Email it" (story 1.17, spec 6; D-3, D-4, D-10, D-12): the router has already checked the origin, the
  // app's header and the input, and recorded the use. A secret not shaped as the server issues them is
  // unusable without asking the object (D-3 of story 1.4). The secret goes to the object, which hashes it,
  // finds the live invitation and puts its link in the message; the Worker's key goes only in the input
  // (story 1.5, D-22). The object counts and sends the message during the call, so the call is never
  // repeated: when the object stops meanwhile the message may have gone, and only that is answered. The
  // reply is the outcome, the status and the invited email, never the service's words, a mail server's step or
  // the link. Nothing here limits the wait, as for the test message.
  async invitationEmail(input, env, context) {
    if (!isWellFormedInvitationSecret(input.secret)) return refused("invitation_unusable");
    const { namespace, id } = installation(env);
    const sent = await callObject<InvitationEmailReply>(
      namespace,
      id,
      "emailInvitation",
      { gate: context.gate, secret: input.secret, ...deploymentKeyInput(env) },
      { stopped: { outcome: "unconfirmed", status: null, recipient: null } },
    );
    if (!sent.ok) return sent;
    const { outcome, status, recipient } = sent.value;
    return { ok: true, value: { outcome, status, recipient } };
  },

  // The invitation read (story 1.4, CAP-3, CAP-5). A secret not shaped as the server issues them is
  // unusable without asking the object (D-3); otherwise only its SHA-256 is passed on. Read-only, so
  // retried once after a bare reset. The object counts it by the request's network address, and refuses
  // too many as `signin_wait` (SCRUM-291).
  async invitationRead(input, env, context) {
    if (!isWellFormedInvitationSecret(input.secret)) return refused("invitation_unusable");
    const { namespace, id } = installation(env);
    const secretHash = await invitationSecretHash(input.secret);
    const info = await callObject<InvitationInfo>(namespace, id, "invitationInfo", { secretHash, address: clientAddressKey(context.request, env) });
    if (!info.ok) return info;
    const { inviterName, installationName, email, name, role } = info.value;
    return { ok: true, value: { inviterName, installationName, email, name, role } };
  },

  // Accepting an invitation (story 1.4, CAP-3, CAP-4, D-4). The router has already checked the
  // origin and the app's header, then the input (the password is NFKC-normalised by its schema).
  // Order: a full hash queue is refused as busy before anything else; the invitation is read
  // (counted and retried as `invitationRead`'s); the password must not equal its email, nor be too easy to
  // guess (story 12.2); the password is hashed
  // through the one queue; the object creates the account, consumes the invitation and starts the
  // session in one step, never retried after a bare reset. The reply sets the session cookie and the
  // marker, as a sign-in does.
  async acceptInvite(input, env, context) {
    if (!hashQueue.hasRoom()) return refused("signin_busy");
    if (!isWellFormedInvitationSecret(input.secret)) return refused("invitation_unusable");
    const { namespace, id } = installation(env);
    const secretHash = await invitationSecretHash(input.secret);
    const address = clientAddressKey(context.request, env);
    const info = await callObject<InvitationInfo>(namespace, id, "invitationInfo", { secretHash, address });
    if (!info.ok) return info;
    if (passwordEqualsEmail(input.password, info.value.email)) {
      return { ok: false, status: REFUSALS.invalid_input.status, body: refusalBody("invalid_input", { field: "password" }) };
    }
    if (isTooEasyToGuess(input.password)) return passwordTooCommon("password");

    let passwordHash: CurrentPasswordHash;
    try {
      passwordHash = await hashPassword(input.password, context.request.signal);
    } catch (error) {
      if (error instanceof HashQueueBusy || context.request.signal.aborted) return busyOrGone();
      throw error;
    }

    const accepted = await callObject<InvitationAccepted>(namespace, id, "acceptInvitation", {
      secretHash,
      name: input.name,
      passwordHash,
      cookies: context.cookies,
      // The new session's details (story 1.6, D-4).
      client: sessionClient(context.request, env),
      // The request's network address key for the acceptance's activity entry (story 1.14, spec 2b, D-5).
      address,
    });
    if (!accepted.ok) return accepted;
    const done = accepted.value;
    return {
      ok: true,
      value: { name: done.account.name, accountId: done.account.id },
      cookies: [sessionCookieLine(done.identifier, done.sessionToken), markerCookieLine(done.identifier, done.marker)],
    };
  },

  // The reset read (story 1.11, spec 2; D-4). A secret not shaped as the server issues them is
  // unusable without asking the object (D-8); otherwise only its SHA-256 is passed on. Read-only, so
  // retried once after a bare reset. Answers only the four fields the page shows. The object counts it by
  // the request's network address, and refuses too many as `signin_wait` (SCRUM-322).
  async resetLinkRead(input, env, context) {
    if (!isWellFormedResetLinkSecret(input.secret)) return refused("reset_link_unusable");
    const { namespace, id } = installation(env);
    const info = await callObject<ResetLinkInfo>(namespace, id, "resetLinkInfo", {
      secretHash: await sha256Hex(input.secret),
      address: clientAddressKey(context.request, env),
    });
    if (!info.ok) return info;
    const { issuerName, installationName, email, name } = info.value;
    return { ok: true, value: { issuerName, installationName, email, name } };
  },

  // Using a reset link (story 1.11, spec 2; D-4, D-5). The router has already checked the origin and
  // the app's header, then the input (the password's length, NFKC-normalised by its schema). Order: a
  // full hash queue is refused as busy before anything else (deferred row R7); a malformed secret is
  // unusable without asking the object; the link is read (counted and retried as `resetLinkRead`'s; its
  // refusals pass through); the password must meet story 1.2's rules for the account's email
  // (`invalid_input`, field `password`) and not be too easy to guess (`password_too_common`, story 12.2);
  // the password is hashed through the one queue; the object uses the link in one step, never retried
  // after a bare reset. It signs nobody in and sets no cookie.
  async resetLinkUse(input, env, context) {
    if (!hashQueue.hasRoom()) return refused("signin_busy");
    if (!isWellFormedResetLinkSecret(input.secret)) return refused("reset_link_unusable");
    const { namespace, id } = installation(env);
    const secretHash = await sha256Hex(input.secret);
    const address = clientAddressKey(context.request, env);
    const info = await callObject<ResetLinkInfo>(namespace, id, "resetLinkInfo", { secretHash, address });
    if (!info.ok) return info;
    if (!passwordRules(input.password, info.value.email).every((rule) => rule.met)) {
      return { ok: false, status: REFUSALS.invalid_input.status, body: refusalBody("invalid_input", { field: "password" }) };
    }
    if (isTooEasyToGuess(input.password)) return passwordTooCommon("password");

    let passwordHash: CurrentPasswordHash;
    try {
      passwordHash = await hashPassword(input.password, context.request.signal);
    } catch (error) {
      if (error instanceof HashQueueBusy || context.request.signal.aborted) return busyOrGone();
      throw error;
    }

    const usedLink = await callObject<Record<string, never>>(namespace, id, "useResetLink", {
      secretHash,
      passwordHash,
      // For the use's activity entry (story 1.14, spec 3, D-5).
      address,
    });
    if (!usedLink.ok) return usedLink;
    return { ok: true, value: {} };
  },

  // "Forgot password" (story 1.17, spec 5; D-5, D-6, D-11, D-12). The router has already checked the
  // origin and the app's header (standing rule 13), then the input: the email by the sign-in's field,
  // normalised as accounts store it. The object is passed the email, the request's network address key
  // and the Worker's key, and answers the same for every email; a write, never retried after a bare
  // reset. The reply is `{}`, never the email. Nothing here looks at the accounts or logs the email.
  async passwordForgot(input, env, context) {
    const { namespace, id } = installation(env);
    const asked = await callObject<Record<string, never>>(namespace, id, "askPasswordReset", {
      email: input.email,
      address: clientAddressKey(context.request, env),
      ...deploymentKeyInput(env),
    });
    if (!asked.ok) return asked;
    return { ok: true, value: {} };
  },

  // Reading an administrator recovery code (story 1.13, spec 3; D-9, D-11). The router has already
  // checked the origin and the app's header (standing rule 13), then the input (the code at most 256
  // characters). The shared checks count an attempt (adminRecoveryMatched); a matched code answers
  // the account it names, the installation's name and the code's expiry, and nothing else: never the
  // code, its hash or the account's id. Its ticket is left unused and expires in 5 minutes.
  async adminRecoveryRead(input, env, context) {
    const checked = await adminRecoveryMatched(input.code, null, env, context);
    if (!checked.ok) return checked;
    const { name, email, installationName, expiresAt } = checked.info;
    return { ok: true, value: { name, email, installationName, expiresAt } };
  },

  // Using an administrator recovery code (story 1.13, spec 3; D-6, D-8, D-11). The router has already
  // checked the origin and the app's header, then the input (the password present, at most 1,024
  // UTF-16 units and NFKC-normalised by its schema, with no strength rule). Order: a full hash queue
  // is refused as busy before anything else, uncounted (deferred row I4); the shared checks (the
  // secret, the code's shape, the compare, for a matched code the password's rules with the secret's
  // email, the attempt, which refuses a spent code before it answers the password's refusal and
  // counts nothing when it refuses, the info; see adminRecoveryMatched); the password hashed through the
  // one queue; the object uses the code in one step with the attempt's ticket, never retried after a
  // bare reset. It signs nobody in and sets no cookie. The server also refuses a password too easy to
  // guess (story 12.2): see adminRecoveryMatched.
  async adminRecoveryUse(input, env, context) {
    if (!hashQueue.hasRoom()) return refused("signin_busy");
    const checked = await adminRecoveryMatched(input.code, input.password, env, context);
    if (!checked.ok) return checked;

    let passwordHash: CurrentPasswordHash;
    try {
      passwordHash = await hashPassword(input.password, context.request.signal);
    } catch (error) {
      if (error instanceof HashQueueBusy || context.request.signal.aborted) return busyOrGone();
      throw error;
    }

    const { namespace, id } = installation(env);
    const { secret, ticket } = checked;
    const used = await callObject<Record<string, never>>(namespace, id, "adminRecoveryUse", {
      fingerprint: secret.codeHash,
      ticket,
      email: secret.email,
      expiresAt: secret.expiresAt,
      passwordHash,
      // The request's network address key for the use's activity entry (story 1.14, spec 2b, D-5).
      address: clientAddressKey(context.request, env),
    });
    if (!used.ok) return used;
    return { ok: true, value: {} };
  },

  // My account's read (story 1.6, D-4, D-8): the account's identifier, name and email, then its live
  // sessions, current first. Each read is decided by the object's gate from the gate input passed
  // unchanged (story 1.8, D-2, spec 5). Both write nothing, so each is retried once after a bare
  // reset; a GET, so no use is recorded. A session ended between the two reads is `not_signed_in`
  // from the second. One cookie names one account, so the two identifiers cannot differ; they are
  // compared (a consistency check of two reads, not an access check) so a reply never mixes two.
  // Nothing else is answered: no session hash, token or raw `User-Agent`.
  async account(_input, env, context) {
    const { namespace, id } = installation(env);
    const profile = await callObject<AccountProfile>(namespace, id, "accountProfile", { gate: context.gate });
    if (!profile.ok) return profile;
    const listed = await callObject<AccountSessionsListed>(namespace, id, "accountSessions", { gate: context.gate });
    if (!listed.ok) return listed;
    if (listed.value.accountId !== profile.value.accountId) return refused("not_signed_in");
    const { accountId, name, email } = profile.value;
    const sessions = listed.value.sessions.map(({ current, device, lastUsedAt, address, city, country }) => ({
      current,
      device,
      lastUsedAt,
      address,
      city,
      country,
    }));
    return { ok: true, value: { accountId, name, email, sessions } };
  },

  // A name change (story 1.6, D-8). The router has already checked the origin and the app's header,
  // then the input (the name trimmed, 1 to 80 characters), and recorded the use. The object's gate
  // refuses `account_changed` when the session's account is not the page's (the gate input's page
  // binding; story 1.8, D-9). An account change: never retried.
  async accountName(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<NameChanged>(namespace, id, "changeName", {
      gate: context.gate,
      name: input.name,
    });
    if (!changed.ok) return changed;
    return { ok: true, value: { name: changed.value.name } };
  },

  // A password change (story 1.6, D-5; C2 as ruled). The router has already checked the origin and
  // the app's header, then the input (the new password's length after NFKC), and recorded the use.
  // Order: a full hash queue is refused as busy before anything else; the account's email is read
  // (read-only, retried once), decided by the object's gate with the page binding, so a page showing
  // another account is `account_changed` before any field is checked (pull request 14, review round
  // 1: a password equal to another account's email never answers a field error; story 1.8, D-9: the
  // gate decides it, and again in each later step); a new password equal to the email is
  // `invalid_input` naming `newPassword`, and one too easy to guess is `password_too_common` (story 12.2),
  // both before anything is counted; the counted check
  // (`accountCheck`, purpose `change_password`, decided for this route); the current password
  // through the queue; a wrong one completes the ticket as
  // a failure with no second hash; a right one is followed by the new hash through the queue, then
  // the completion with the email read and the hash. A busy second hash completes the ticket as a
  // failure, so it is consumed with the count left raised, and answers busy. Never retried.
  async accountPassword(input, env, context) {
    if (!hashQueue.hasRoom()) return refused("signin_busy");
    const { namespace, id } = installation(env);
    const profile = await callObject<AccountProfile>(namespace, id, "accountProfile", { gate: context.gate });
    if (!profile.ok) return profile;
    const email = profile.value.email;
    if (passwordEqualsEmail(input.newPassword, email)) {
      return { ok: false, status: REFUSALS.invalid_input.status, body: refusalBody("invalid_input", { field: "newPassword" }) };
    }
    if (isTooEasyToGuess(input.newPassword)) return passwordTooCommon("newPassword");

    const checked = await checkAccountPassword(env, context, input.currentPassword, "change_password");
    if (!checked.ok) return checked;
    // The completion; the email passed is exactly the one read above, which the object re-checks.
    const complete = (outcome: "success" | "failure", newPasswordHash: CurrentPasswordHash) =>
      callObject<PasswordChanged>(namespace, id, "changePassword", {
        gate: context.gate,
        ticket: checked.ticket,
        outcome,
        email,
        newPasswordHash,
      }, { wrongPassword: outcome === "failure" });
    // A failure completion stores no hash; the stand-in (made from no password) fills the field.
    const failed = async (): Promise<Refusal> => {
      const result = await complete("failure", standInPasswordHash());
      return result.ok ? refused("account_password_wrong") : result;
    };
    if (checked.outcome === "failure") return failed();

    let newPasswordHash: CurrentPasswordHash;
    try {
      // The schema has already normalised the new password to NFKC (story 1.2's D-9).
      newPasswordHash = await hashPassword(input.newPassword, context.request.signal);
    } catch (error) {
      if (error instanceof HashQueueBusy || context.request.signal.aborted) {
        // The busy reply stands whatever the completion answers: a refusal here (say the session
        // rotated meanwhile) changed nothing, and the person is told only to try again.
        try {
          await failed();
        } catch (completion) {
          // Only the error's own text, which names the operation and never a value. The ticket
          // then expires unused, the count still raised (E-17).
          console.error(`changePassword failed: ${completion instanceof Error ? completion.message : "unknown error"}`);
        }
        return busyOrGone();
      }
      throw error;
    }
    const changed = await complete("success", newPasswordHash);
    if (!changed.ok) return changed;
    const done = changed.value;
    return {
      ok: true,
      value: { sessionsEnded: done.sessionsEnded },
      cookies: [sessionCookieLine(done.identifier, done.sessionToken), markerCookieLine(done.identifier, done.marker)],
    };
  },

  // "Sign out everywhere else" (story 1.6, D-7, D-8). The router has already checked the origin and
  // the app's header, then the input, and recorded the use. The object's gate decides it, the page
  // binding included (story 1.8, D-9); the object ends every other session of the account and gives
  // this one a new token, its old hash kept 60 seconds as a tombstone (C1). An account change: never
  // retried.
  async signOutOthers(_input, env, context) {
    const { namespace, id } = installation(env);
    const ended = await callObject<OtherSessionsEnded>(namespace, id, "endOtherSessions", { gate: context.gate });
    if (!ended.ok) return ended;
    const done = ended.value;
    return { ok: true, value: { sessionsEnded: done.sessionsEnded }, cookies: [sessionCookieLine(done.identifier, done.sessionToken)] };
  },

  // The person's access tokens (story 1.19, build 3; D-2, D-5, D-15, D-16). The list: read-only, so retried once
  // after a bare reset; a GET, so no use is recorded.
  async accessTokens(_input, env, context) {
    const { namespace, id } = installation(env);
    const read = await callObject<AccessTokensReply>(namespace, id, "accessTokens", { gate: context.gate });
    if (!read.ok) return read;
    const { accountId, enabled, maxDays, defaultDays, apiAddress, mcpAddress, projects, tokens } = read.value;
    return { ok: true, value: { accountId, enabled, maxDays, defaultDays, apiAddress, mcpAddress, projects, tokens: tokens.map(accessTokenEntryReply) } };
  },

  // Making a token. The router has already checked the origin, the app's header and the input, and recorded the
  // use. The counted check refuses what cannot be made before it counts; a wrong password completes the ticket as
  // a failure; a right one is followed by the token, made here, whose hash alone goes to the object, which decides
  // everything again. The token is in this reply and nowhere else. Never retried.
  async accessTokenCreate(input, env, context) {
    const checked = await checkAccountPassword(env, context, input.currentPassword, "create_access_token", input.expiresInDays);
    if (!checked.ok) return checked;
    const { namespace, id } = installation(env);
    const complete = (completion: Record<string, unknown>) =>
      callObject<AccessTokenAnswered | TokenExpiryRefused>(namespace, id, "createAccessToken", { gate: context.gate, ticket: checked.ticket, ...completion }, {
        wrongPassword: completion.outcome === "failure",
      });
    if (checked.outcome === "failure") {
      const failed = await complete({ outcome: "failure" });
      return failed.ok ? refused("account_password_wrong") : failed;
    }
    const token = newAccessToken();
    const { name, kind, projects, expiresInDays } = input;
    const made = await complete({ outcome: "success", hash: await accessTokenHash(token), name, kind, projects, expiresInDays });
    if (!made.ok) return made;
    if ("refused" in made.value) return tokenExpiryRefused(made.value);
    return { ok: true, value: { token, entry: accessTokenEntryReply(made.value.entry) } };
  },

  // Ending one of the person's own tokens, also while agent access is off. An account change: never retried.
  async accessTokenRevoke(input, env, context) {
    const { namespace, id } = installation(env);
    const ended = await callObject<AccessTokenAnswered>(namespace, id, "revokeAccessToken", { gate: context.gate, tokenId: input.tokenId });
    if (!ended.ok) return ended;
    return { ok: true, value: { entry: accessTokenEntryReply(ended.value.entry) } };
  },

  // Two-step verification for the signed-in account (story 1.5, CAP-1, CAP-2, CAP-7, D-12). Each
  // passes the router's gate input unchanged; the installation object's gate decides in the
  // operation's deciding step (story 1.8, D-2, spec 6) and refuses a request without a live session.
  // The Worker's key goes only in the input (D-22).

  // The state read: writes nothing, so retried once after a bare reset.
  async twoStepState(_input, env, context) {
    const { namespace, id } = installation(env);
    const result = await callObject<TwoStepState>(namespace, id, "twoStepState", { gate: context.gate, ...deploymentKeyInput(env) });
    if (!result.ok) return result;
    const { enabled, recoveryCodesRemaining, availability, email, required } = result.value;
    return { ok: true, value: { enabled, recoveryCodesRemaining, availability, email, required } };
  },

  // Turning on, first part: the password (D-5, D-10), then a new set-up. The only reply holding the
  // authenticator secret (CAP-9). Never retried.
  async twoStepStart(input, env, context) {
    const checked = await checkAccountPassword(env, context, input.password, "turn_on");
    if (!checked.ok) return checked;
    const { namespace, id } = installation(env);
    const started = await callObject<TwoStepStarted>(namespace, id, "startTwoStep", {
      gate: context.gate,
      ticket: checked.ticket,
      outcome: checked.outcome,
      ...deploymentKeyInput(env),
    }, { wrongPassword: checked.outcome === "failure" });
    if (!started.ok) return started;
    const { setupId, secret, otpauthUri, installationName, email } = started.value;
    return { ok: true, value: { setupId, secret, otpauthUri, installationName, email } };
  },

  // Turning on, second part: the set-up's identifier and a current code (not counted, D-5). Answers
  // the recovery codes once. When the account owed set-up, the object ended its other sessions and gave
  // this one a new token (story 1.16, D-19). Every confirm ends the account's earlier markers and gives
  // this browser a fresh one (D-21). Both go only into the cookies. Never retried.
  async twoStepConfirm(input, env, context) {
    const { namespace, id } = installation(env);
    const made = await callObject<TwoStepConfirmed>(namespace, id, "confirmTwoStep", {
      gate: context.gate,
      setupId: input.setupId,
      code: input.code,
      ...deploymentKeyInput(env),
    });
    if (!made.ok) return made;
    const { recoveryCodes, identifier, sessionToken, marker } = made.value;
    const cookies = [markerCookieLine(identifier, marker)];
    if (sessionToken !== null) cookies.unshift(sessionCookieLine(identifier, sessionToken));
    return { ok: true, value: { recoveryCodes }, cookies };
  },

  // Turning off: the password, then the secret and every recovery code deleted. Needs no key, so
  // none is passed (D-15). Never retried.
  async twoStepTurnOff(input, env, context) {
    const checked = await checkAccountPassword(env, context, input.password, "turn_off");
    if (!checked.ok) return checked;
    const { namespace, id } = installation(env);
    const done = await callObject<TwoStepTurnedOff>(namespace, id, "turnOffTwoStep", {
      gate: context.gate,
      ticket: checked.ticket,
      outcome: checked.outcome,
    }, { wrongPassword: checked.outcome === "failure" });
    if (!done.ok) return done;
    return { ok: true, value: { enabled: false } };
  },

  // Fresh recovery codes: the password and a current code (CA-13). Answers the new codes once, with
  // the email of the account the object checked (story 1.6, D-9). Never retried.
  async twoStepRecoveryCodes(input, env, context) {
    const checked = await checkAccountPassword(env, context, input.password, "fresh_codes");
    if (!checked.ok) return checked;
    const { namespace, id } = installation(env);
    const made = await callObject<FreshRecoveryCodesMade>(namespace, id, "renewRecoveryCodes", {
      gate: context.gate,
      ticket: checked.ticket,
      outcome: checked.outcome,
      code: input.code,
      ...deploymentKeyInput(env),
    }, { wrongPassword: checked.outcome === "failure" });
    if (!made.ok) return made;
    return { ok: true, value: { recoveryCodes: made.value.recoveryCodes, email: made.value.email } };
  },

  // Projects (story 1.7, D-2, D-3). Each passes the router's gate input unchanged; the installation
  // object's gate decides in the same step as its read or write (story 1.8, D-2).

  // The list: read-only, so retried once after a bare reset; a GET, so no use is recorded. The
  // object answers each project with the caller's role, which the reply carries (story 1.8, D-11).
  async projects(_input, env, context) {
    const { namespace, id } = installation(env);
    const listed = await callObject<ProjectsListed>(namespace, id, "listProjects", { gate: context.gate });
    if (!listed.ok) return listed;
    const { canCreate, projects, projectsTruncated } = listed.value;
    return {
      ok: true,
      value: {
        canCreate,
        projects: projects.map(({ id: projectId, name, createdAt, role, scope, lastActivityAt }) => ({
          id: projectId,
          name,
          createdAt,
          role,
          scope: { name: scope.name, state: scope.state },
          lastActivityAt,
        })),
        projectsTruncated,
      },
    };
  },

  // Creating a project (D-14). The router has already checked the origin and the app's header, then
  // the input (the name and the first work scope's name, trimmed and counted), and recorded the use, so a create the object
  // refuses still counts (story 1.6's D-1). A write: never retried after a bare reset, since a retry
  // could make a second project with the same name.
  async projectCreate(input, env, context) {
    const { namespace, id } = installation(env);
    // The page's account is in the gate input (the page binding, D-9); only the two names are passed.
    const created = await callObject<ProjectCreated>(namespace, id, "createProject", { gate: context.gate, name: input.name, scopeName: input.scopeName });
    if (!created.ok) return created;
    const { id: projectId, name, scope } = created.value;
    return { ok: true, value: { project: { id: projectId, name, scope: { name: scope.name, state: scope.state } } } };
  },

  // Opening a project (story 2.1): the installation's gate decides, then the project's own room answers what
  // it holds, passed the decision in the same request. The room's first filling happens once however often it
  // is asked, so both calls are retried once after a bare reset. A GET, so no use is recorded. When the room was
  // changed later than the installation says, the time that was not recorded then is recorded now, whoever opens it.
  async project(input, env, context) {
    const { namespace, id } = installation(env);
    // The project is the gate input's (the route's `id`).
    const admitted = await callObject<ProjectAdmission>(namespace, id, "projectRecord", { gate: context.gate });
    if (!admitted.ok) return admitted;
    const admission = admitted.value;
    const room = projectRoom(env, admission);
    const contents = await callObject<ProjectOpened>(room.namespace, room.id, "readProject", { admission, floor: input.floor });
    if (!contents.ok) return contents;
    const { scope, buildings, floors, projectItems, floor, sequence, lastChangeAt } = contents.value;
    if (lastChangeAt !== null && lastChangeAt > admission.lastActivityAt) await noteActivity(env, admission.project.id, lastChangeAt);
    const serverTime = new Date().toISOString();
    const { project, membership: role, actor } = admission;
    return { ok: true, value: { id: project.id, name: project.name, role, scope, buildings, floors, projectItems, floor, serverTime, accountId: actor.accountId, sequence } };
  },

  // A check for changes (version 6 story 2.4): decided as the reading is, then the room's operations after the number
  // asked. A GET, so no use is recorded and the session's end stays where it was (E04-REQ-07). Both calls read.
  async projectNews(input, env, context) {
    const { namespace, id } = installation(env);
    const admitted = await callObject<ProjectAdmission>(namespace, id, "projectRecord", { gate: context.gate });
    if (!admitted.ok) return admitted;
    const admission = admitted.value;
    const room = projectRoom(env, admission);
    const news = await callObject<NewsRead>(room.namespace, room.id, "readNews", { admission, since: Number(input.since) });
    if (!news.ok) return news;
    return { ok: true, value: { ...news.value, accountId: admission.actor.accountId, role: admission.membership, serverTime: new Date().toISOString() } };
  },

  // Changing a project's items, of any kind (stories 2.1 and 2.2; AD-5): the gate decides in the installation, then the project's own room
  // applies the operation, passed the decision in the same request. The actor is the decision's, never the input's.
  // Both calls may be sent again after a bare reset: the first writes nothing, and the room answers a repeated
  // identifier with its first result. The lists' last activity follows, and its failure changes nothing here.
  async projectChange(input, env, context) {
    const { namespace, id } = installation(env);
    const { operationId, changes } = input;
    const admitted = await callObject<ProjectAdmission>(namespace, id, "projectRecord", { gate: context.gate, operationId });
    if (!admitted.ok) return admitted;
    const admission = admitted.value;
    const requestHash = await operationRequestHash(ROUTES.projectChange.id, input);
    const room = projectRoom(env, admission);
    const changed = await callObject<ItemsChanged>(room.namespace, room.id, "changeItems", { admission, operationId, requestHash, changes });
    if (!changed.ok) return changed;
    // A result kept by the build before story 2.2 has no other items.
    const { at, buildings, floors, items = [], deleted = [] } = changed.value;
    await noteActivity(env, admission.project.id, at);
    return { ok: true, value: { buildings, floors, items, deleted } };
  },

  // Every project with its member count (story 1.12, D-2): read-only, so retried once after a bare
  // reset; a GET, so no use is recorded. The object's gate refuses a standard account.
  async allProjects(_input, env, context) {
    const { namespace, id } = installation(env);
    const listed = await callObject<AllProjectsReply>(namespace, id, "listAllProjects", { gate: context.gate });
    if (!listed.ok) return listed;
    return {
      ok: true,
      value: {
        projects: listed.value.projects.map(({ id: projectId, name, createdAt, memberCount, scope, lastActivityAt }) => ({
          id: projectId,
          name,
          createdAt,
          memberCount,
          scope: { name: scope.name, state: scope.state },
          lastActivityAt,
        })),
        projectsTruncated: listed.value.projectsTruncated,
      },
    };
  },

  // Project membership (story 1.8, D-10). Each passes the router's gate input unchanged (the project
  // and, for a change, the page's account are in it) and the member, role and base version. The
  // router has already checked the input and, for a change, the origin rule and recorded the use, so
  // a change the object refuses still counts (story 1.6's D-1).

  // The members read: read-only, so retried once after a bare reset; a GET, so no use is recorded.
  async projectMembers(_input, env, context) {
    const { namespace, id } = installation(env);
    const listed = await callObject<ProjectMembersReply>(namespace, id, "projectMembers", { gate: context.gate });
    if (!listed.ok) return listed;
    return {
      ok: true,
      value: { members: listed.value.members.map((member) => ({ ...memberReply(member), addedAt: member.addedAt, active: member.active })) },
    };
  },

  // Adding a member: a write, never retried after a bare reset (a retry could answer member_exists
  // for an add that was made; the administrator reads the members again, D-10).
  async projectMemberAdd(input, env, context) {
    const { namespace, id } = installation(env);
    const added = await callObject<ProjectMember>(namespace, id, "addProjectMember", { gate: context.gate, memberId: input.memberId, role: input.role });
    if (!added.ok) return added;
    return { ok: true, value: { member: memberReply(added.value) } };
  },

  // Changing a member's role: a write, never retried after a bare reset.
  async projectMemberRole(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<ProjectMember>(namespace, id, "changeProjectMemberRole", {
      gate: context.gate,
      memberId: input.memberId,
      role: input.role,
      version: input.version,
    });
    if (!changed.ok) return changed;
    return { ok: true, value: { member: memberReply(changed.value) } };
  },

  // Removing a member: a write, never retried after a bare reset.
  async projectMemberRemove(input, env, context) {
    const { namespace, id } = installation(env);
    const removed = await callObject<{ removed: true }>(namespace, id, "removeProjectMember", { gate: context.gate, memberId: input.memberId, version: input.version });
    if (!removed.ok) return removed;
    return { ok: true, value: { removed: true } };
  },

  // Account administration (story 1.9, D-4). Each passes the router's gate input unchanged (the
  // page's account, for the role change, is in it) and the person, role and base version. The router
  // has already checked the input and, for the role change, the origin rule and recorded the use, so
  // a change the object refuses still counts (story 1.6's D-1).

  // The accounts read, the Users read from story 1.10 (D-2, D-4): read-only, so retried once after a
  // bare reset; a GET, so no use is recorded.
  async accounts(_input, env, context) {
    const { namespace, id } = installation(env);
    const listed = await callObject<AccountsReply>(namespace, id, "listAccounts", { gate: context.gate });
    if (!listed.ok) return listed;
    return {
      ok: true,
      value: {
        accounts: listed.value.accounts.map(usersReadEntryReply),
        invitations: listed.value.invitations.map(usersReadInvitationReply),
        resetLinks: listed.value.resetLinks.map(usersReadResetLinkReply),
        activeAdministrators: listed.value.activeAdministrators,
        requireTwoStepForEveryone: listed.value.requireTwoStepForEveryone,
        accountsTruncated: listed.value.accountsTruncated,
        invitationsTruncated: listed.value.invitationsTruncated,
        resetLinksTruncated: listed.value.resetLinksTruncated,
      },
    };
  },

  // One account with its memberships (story 1.10, D-2): read-only, so retried once after a bare
  // reset; a GET, so no use is recorded.
  async accountDetail(input, env, context) {
    const { namespace, id } = installation(env);
    const read = await callObject<AccountDetailReply>(namespace, id, "accountDetail", { gate: context.gate, userId: input.userId });
    if (!read.ok) return read;
    return { ok: true, value: accountDetailValue(read.value) };
  },

  // Changing an account's installation role: a write, never retried after a bare reset (a retry
  // would be refused user_changed for a change that was made; the administrator reads again).
  async accountRole(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<AccountEntry>(namespace, id, "changeAccountRole", {
      gate: context.gate,
      userId: input.userId,
      role: input.role,
      version: input.version,
    });
    if (!changed.ok) return changed;
    return { ok: true, value: accountEntryReply(changed.value) };
  },

  // Deactivating an account (D-1, D-8): a write, never retried after a bare reset (a retry would be
  // refused user_changed, or access_changed for a self-deactivation, for a change that was made).
  async accountDeactivate(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<AccountEntry>(namespace, id, "deactivateAccount", { gate: context.gate, userId: input.userId, version: input.version });
    if (!changed.ok) return changed;
    return { ok: true, value: accountEntryReply(changed.value) };
  },

  // Reactivating an account: a write, never retried after a bare reset.
  async accountReactivate(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<AccountEntry>(namespace, id, "reactivateAccount", { gate: context.gate, userId: input.userId, version: input.version });
    if (!changed.ok) return changed;
    return { ok: true, value: accountEntryReply(changed.value) };
  },

  // The administrator's rename (story 1.10, D-10): a write, never retried after a bare reset (a
  // retry would be refused user_changed for a change that was made).
  async accountRename(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<AccountEntry>(namespace, id, "renameAccount", { gate: context.gate, userId: input.userId, name: input.name, version: input.version });
    if (!changed.ok) return changed;
    return { ok: true, value: accountEntryReply(changed.value) };
  },

  // The administrator's email change (story 1.10, D-11, D-12): a write, never retried after a bare
  // reset (a retry would be refused user_changed, or not_signed_in for one's own email).
  async accountEmail(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<AccountEntryEnding>(namespace, id, "changeAccountEmail", { gate: context.gate, userId: input.userId, email: input.email, version: input.version });
    if (!changed.ok) return changed;
    return { ok: true, value: accountEntryReply(changed.value), cookies: endedSessionLines(changed.value) };
  },

  // The administrator's sign out everywhere (story 1.10, D-16): a write, never retried after a bare
  // reset (a retry of one's own sign-out would be refused not_signed_in for a change that was made).
  async accountSignOut(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<AccountEntryEnding>(namespace, id, "signAccountOut", { gate: context.gate, userId: input.userId });
    if (!changed.ok) return changed;
    return { ok: true, value: accountEntryReply(changed.value), cookies: endedSessionLines(changed.value) };
  },

  // Issuing a password reset link (story 1.11, D-2): a write, never retried after a bare reset (a
  // retry would issue a second link and cancel the first, whose secret nobody received). The object
  // decides, checks the account and answers the secret once with the recorded public address, on
  // which the Worker builds the link, never on a request header (CA-57), as the invite does. The
  // secret is never logged.
  async accountResetLink(input, env, context) {
    const { namespace, id } = installation(env);
    const issued = await callObject<ResetLinkIssued>(namespace, id, "issueResetLink", { gate: context.gate, userId: input.userId });
    if (!issued.ok) return issued;
    const address = issued.value.publicAddress.replace(/\/+$/, "");
    return {
      ok: true,
      value: { link: `${address}/reset#${issued.value.secret}`, expiresAt: issued.value.expiresAt, linkId: issued.value.linkId, replaced: issued.value.replaced },
    };
  },

  // Cancelling a reset link or an invitation by its link id (story 1.11, D-10): writes, never retried
  // after a bare reset (a retry would be refused link_gone for a cancel that was made).
  async accountResetLinkCancel(input, env, context) {
    const { namespace, id } = installation(env);
    const cancelled = await callObject<{ cancelledAt: string }>(namespace, id, "cancelResetLink", { gate: context.gate, linkId: input.linkId });
    if (!cancelled.ok) return cancelled;
    return { ok: true, value: { cancelledAt: cancelled.value.cancelledAt } };
  },

  async invitationCancel(input, env, context) {
    const { namespace, id } = installation(env);
    const cancelled = await callObject<{ cancelledAt: string }>(namespace, id, "cancelInvitation", { gate: context.gate, linkId: input.linkId });
    if (!cancelled.ok) return cancelled;
    return { ok: true, value: { cancelledAt: cancelled.value.cancelledAt } };
  },

  // Resetting an account's two-step verification (story 1.11, D-13): a write, never retried after a
  // bare reset (a retry would be refused two_step_off for a reset that was made). The Worker's key goes only in
  // the input (story 1.5, D-22): a required account is reset only while set-up is available (SCRUM-321).
  // Answers the detail entry.
  async accountTwoStepReset(input, env, context) {
    const { namespace, id } = installation(env);
    const reset = await callObject<AccountDetailReply>(namespace, id, "resetAccountTwoStep", {
      gate: context.gate,
      userId: input.userId,
      ...deploymentKeyInput(env),
    });
    if (!reset.ok) return reset;
    return { ok: true, value: accountDetailValue(reset.value) };
  },

  // Requiring two-step verification or removing the requirement (story 1.11, D-15): a write, never
  // retried after a bare reset (a retry would be refused user_changed for a change that was made). The
  // Worker's key goes only in the input (story 1.5, D-22), and only for a requirement, whose refusal
  // depends on whether set-up is available; removing it never needs the key. Answers the detail entry.
  async accountTwoStepRequire(input, env, context) {
    const { namespace, id } = installation(env);
    const changed = await callObject<AccountDetailReply>(namespace, id, "requireAccountTwoStep", {
      gate: context.gate,
      userId: input.userId,
      required: input.required,
      version: input.version,
      ...(input.required ? deploymentKeyInput(env) : {}),
    });
    if (!changed.ok) return changed;
    return { ok: true, value: accountDetailValue(changed.value) };
  },

  // Ending a person's access token (story 1.19, build 4b), also while agent access is off: a write, never retried
  // after a bare reset.
  async accountTokenRevoke(input, env, context) {
    const { namespace, id } = installation(env);
    const ended = await callObject<AccessTokenAnswered>(namespace, id, "revokeAccountToken", { gate: context.gate, userId: input.userId, tokenId: input.tokenId });
    if (!ended.ok) return ended;
    return { ok: true, value: { entry: accessTokenEntryReply(ended.value.entry) } };
  },

  // The activity log's read (story 1.14, D-8): read-only, so retried once after a bare reset; a GET,
  // so no use is recorded. The route checked the query string; the times go to the object as
  // milliseconds, and the object answers the entries and the cursor as the reply declares them.
  async activity(input, env, context) {
    const { namespace, id } = installation(env);
    const read = await callObject<ActivityReadReply>(namespace, id, "activityRead", {
      gate: context.gate,
      person: input.person,
      group: input.group,
      agents: input.agents,
      from: input.from === undefined ? undefined : Date.parse(input.from),
      to: input.to === undefined ? undefined : Date.parse(input.to),
      before: input.before,
      limit: input.limit,
    });
    if (!read.ok) return read;
    return { ok: true, value: { entries: read.value.entries, next: read.value.next } };
  },

  // The settings read (story 1.15, D-2, D-10): read-only, so retried once after a bare reset; a GET,
  // so no use is recorded. The object answers each group and each secret's state only; the host's kind is
  // read here, from the Worker's `env` (story 1.18, D-15).
  async settings(_input, env, context) {
    const { namespace, id } = installation(env);
    const read = await callObject<StoredSettings>(namespace, id, "settingsRead", { gate: context.gate });
    if (!read.ok) return read;
    const { installation: installationGroup, signIn, maps, email, agentAccess } = read.value;
    return { ok: true, value: { installation: installationGroup, signIn, maps, email, agentAccess, host: hostKind(env) } };
  },

  // The Installation group's save (story 1.15, spec 2; D-2, D-3, D-4): the router has already checked
  // the origin and the app's header, then the input (the name trimmed, the address normalised to its
  // origin by the loose rule), and recorded the use. The object's gate refuses another account's page
  // (`account_changed`) and a standard account (`administrator_only`); the save's step checks the
  // version, then the strict rule for a changed address, then whether anything changed. The page's
  // account travels only in the gate input. A write: never retried after a bare reset.
  async settingsInstallation(input, env, context) {
    const { namespace, id } = installation(env);
    const saved = await callObject<SettingsInstallationReply>(namespace, id, "settingsInstallation", {
      gate: context.gate,
      version: input.version,
      installationName: input.installationName,
      publicAddress: input.publicAddress,
    });
    if (!saved.ok) return saved;
    return { ok: true, value: { installation: saved.value.installation, changes: saved.value.changes } };
  },

  // The Sign-in group's save (story 1.15, spec 3; D-2, D-5, D-6, D-7): the router has already checked
  // the origin and the app's header, then the input (whole minutes and days within their bounds), and
  // recorded the use. The object's gate refuses another account's page (`account_changed`) and a
  // standard account (`administrator_only`); the save's step checks the version, then whether anything
  // changed, and, when the period grows, ends the sessions already ended under the old one (D-5). The
  // page's account travels only in the gate input. Story 1.16 (spec 2; D-2, D-5): `requireTwoStep` is
  // sent as given (absent means unchanged), and the Worker's key (story 1.5, D-22) only when it is
  // true: only turning it on depends on the key, and the object alone knows whether it is on already.
  // A write: never retried after a bare reset.
  async settingsSignIn(input, env, context) {
    const { namespace, id } = installation(env);
    const saved = await callObject<SettingsSignInReply>(namespace, id, "settingsSignIn", {
      gate: context.gate,
      version: input.version,
      sessionIdleMinutes: input.sessionIdleMinutes,
      invitationDays: input.invitationDays,
      standardUsersCreate: input.standardUsersCreate,
      requireTwoStep: input.requireTwoStep,
      ...(input.requireTwoStep === true ? deploymentKeyInput(env) : {}),
    });
    if (!saved.ok) return saved;
    return { ok: true, value: { signIn: saved.value.signIn, changes: saved.value.changes } };
  },

  // The Maps group's save (story 1.15, spec 5; D-2, D-9, D-10): the router has already checked the
  // origin and the app's header, then the input (the key trimmed and within its bounds, or null to
  // remove it), and recorded the use. The Worker's key goes only in the input (story 1.5, D-22), and
  // only when a key is sent: removing never needs it. The object's gate refuses another account's page
  // (`account_changed`) and a standard account (`administrator_only`); the save's step checks the
  // version, then raises a key refusal captured while encrypting, then writes. The reply holds only
  // the key's last 4 characters, never the key or its ciphertext. A write: never retried after a bare reset.
  async settingsMaps(input, env, context) {
    const { namespace, id } = installation(env);
    const saved = await callObject<SettingsMapsReply>(namespace, id, "settingsMaps", {
      gate: context.gate,
      version: input.version,
      googleMapsKey: input.googleMapsKey,
      ...(input.googleMapsKey === null ? {} : deploymentKeyInput(env)),
    });
    if (!saved.ok) return saved;
    return { ok: true, value: { maps: saved.value.maps, changes: saved.value.changes } };
  },

  // The saved Google Maps key (version 6 story 2.7): the Worker's key goes only in the input (story 1.5, D-22), and
  // the object's gate decides who is answered. The reply is passed on whole, and nothing here logs it.
  async mapsGoogleKey(_input, env, context) {
    const { namespace, id } = installation(env);
    return callObject<MapsGoogleKeyReply>(namespace, id, "mapsGoogleKey", { gate: context.gate, ...deploymentKeyInput(env) });
  },

  // The Email group's save (story 1.17, spec 1; D-12, D-13, D-14): the router has already checked the
  // origin and the app's header, then the input (off alone, or a service, its sender and an optional
  // key, or an SMTP server's details and an optional password: story 1.18), and recorded the use. The
  // Worker's key goes only in the input (story 1.5, D-22), and only when a service key or a password is
  // sent: turning email off and keeping the saved one never need it. The object's gate and the save's step
  // decide the rest. The reply holds only a key's last 4 characters and nothing of a password. A write:
  // never retried after a bare reset.
  async settingsEmail(input, env, context) {
    const { namespace, id } = installation(env);
    const saved = await callObject<SettingsEmailReply>(namespace, id, "settingsEmail", {
      gate: context.gate,
      version: input.version,
      service: input.service,
      ...(input.service === "off" ? {} : { sender: input.sender }),
      ...(input.service === "smtp" ? { host: input.host, port: input.port, encryption: input.encryption, user: input.user } : {}),
      ...(input.key === undefined ? {} : { key: input.key, ...deploymentKeyInput(env) }),
      ...(input.password === undefined ? {} : { password: input.password, ...deploymentKeyInput(env) }),
    });
    if (!saved.ok) return saved;
    return { ok: true, value: { email: saved.value.email, changes: saved.value.changes } };
  },

  // The test message (story 1.17, spec 2; D-3, D-4, D-12): the router has already checked the origin, the
  // app's header and the input, and recorded the use. The Worker's key goes only in the input (story 1.5,
  // D-22). The object counts and sends the message during the call, so the call is never repeated: when
  // the object stops meanwhile the message may have gone, and only that is answered. Nothing here limits the
  // wait: a mail server may take 50 seconds (story 1.18, D-10).
  async settingsEmailTest(input, env, context) {
    const { namespace, id } = installation(env);
    const tested = await callObject<SettingsEmailTestReply>(
      namespace,
      id,
      "settingsEmailTest",
      { gate: context.gate, version: input.version, ...deploymentKeyInput(env) },
      { stopped: { outcome: "unconfirmed", status: null, step: null, words: null, recipient: null, email: null } },
    );
    if (!tested.ok) return tested;
    const { outcome, status, step, words, recipient, email } = tested.value;
    return { ok: true, value: { outcome, status, step, words, recipient, email } };
  },

  // The agent-access save (story 1.19, build 2; D-15, D-17): the router has already checked the origin, the
  // app's header and the input, and recorded the use. The object's gate and the save's step decide the rest.
  // A write: never retried after a bare reset.
  async settingsAgentAccess(input, env, context) {
    const { namespace, id } = installation(env);
    const saved = await callObject<SettingsAgentAccessReply>(namespace, id, "settingsAgentAccess", {
      gate: context.gate,
      version: input.version,
      enabled: input.enabled,
      maxDays: input.maxDays,
    });
    if (!saved.ok) return saved;
    const { agentAccess, changes, shortened, expired } = saved.value;
    return { ok: true, value: { agentAccess, changes, shortened, expired } };
  },

  // The public key-state read (D-18 as ruled): read-only, so retried once after a bare reset.
  async deploymentKeyState(_input, env) {
    const { namespace, id } = installation(env);
    const result = await callObject<DeploymentKeyState>(namespace, id, "deploymentKeyState", deploymentKeyInput(env));
    if (!result.ok) return result;
    return { ok: true, value: { fingerprint: result.value.fingerprint, key: result.value.key } };
  },
};
