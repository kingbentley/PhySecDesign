import { z } from "zod";
import {
  accountDetailInput,
  accountDetailReply,
  accountEmailInput,
  accountIdField,
  accountEntry,
  accountRenameInput,
  accountRoleInput,
  accountSignOutInput,
  accountsReply,
  accountStateInput,
  accountTokenRevokeInput,
  accountTwoStepRequireInput,
  accountTwoStepResetInput,
} from "./accounts";
import {
  accessTokenCreateInput,
  accessTokenCreateReply,
  accessTokenRevokeInput,
  accessTokenRevokeReply,
  accessTokensReply,
  OPERATION_ID_FIELD,
  operationIdField,
} from "./accessTokens";
import { activityReadInput, activityReadReply } from "./activity";
import { adminRecoveryReadInput, adminRecoveryReadReply, adminRecoveryUseInput, adminRecoveryUseReply } from "./adminRecovery";
import { acceptInput, INVITATION_ROLES, invitationCancelInput, invitationEmailInput, invitationEmailReply, invitationSecretField, inviteInput } from "./invitation";
import {
  accountResetLinkInput,
  accountResetLinkReply,
  linkCancelReply,
  resetLinkCancelInput,
  resetLinkReadInput,
  resetLinkReadReply,
  resetLinkUseInput,
  resetLinkUseReply,
} from "./resetLink";
import { changedItems, itemChanges, projectNewsReply } from "./projectItems";
import {
  allProjectsReply,
  projectCreateReply,
  projectIdField,
  projectMemberAddInput,
  projectMemberRemoveInput,
  projectMemberRemoveReply,
  projectMemberReply,
  projectMemberRoleInput,
  projectMembersInput,
  projectMembersReply,
  projectNameField,
  projectReply,
  projectsReply,
  workScopeNameField,
} from "./projects";
import { passwordField, personNameField, SETUP_STATES, setupInput } from "./setup";
import {
  settingsAgentAccessInput,
  settingsAgentAccessReply,
  settingsInstallationInput,
  settingsInstallationReply,
  settingsEmailInput,
  settingsEmailReply,
  settingsEmailTestInput,
  settingsEmailTestReply,
  settingsMapsInput,
  mapsGoogleKeyReply,
  settingsMapsReply,
  settingsReadReply,
  settingsSignInInput,
  settingsSignInReply,
} from "./settings";
import { signInEmailField, signInInput, signInPasswordField, signInRunField } from "./signin";
import { RECOVERY_CODE_COUNT, secondStepInput, twoStepConfirmInput, twoStepPasswordInput, twoStepRecoveryCodesInput } from "./twoStep";

// Route declarations (AD-22). Every server address other than the app's own pages and files is
// declared here with its method, path, input schema, reply schema and class. Only three address
// spaces are allowed: /api/v1/, the MCP endpoint at /mcp and discovery addresses under /.well-known/.
// Every declaration names one of the seven route classes (story 1.8, D-3), and `declareRoute`
// refuses, when the module loads, a declaration without one (D-5). Only this file and
// `shared/testRoutes.ts` call `declareRoute` (`server-tests/route-classes.test.ts` sweeps for it).

export const API_PREFIX = "/api/v1/";
export const MCP_PATH = "/mcp";
export const WELL_KNOWN_PREFIX = "/.well-known/";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * The seven route classes of AD-22 (story 1.8, D-3), declared here. What each requires is enforced
 * by the access gate (server/api/gate.ts and server/installation/gate.ts); the class also decides which
 * routes get the session cookies and the origin rule (D-4). `public` is not consulted by the gate
 * (the route's own function may read the cookie); `read`, `draftChange`, `personOnly` and
 * `administratorOnly` are decided from the live session's account, its role and the project
 * membership; `reviewerLink` and `updateSecret` are refused until their stories add their checks.
 * An access token (story 1.19) is accepted on `read` and `draftChange` alone, by its owner's stored
 * membership; the two others need a person, and a public route reads no token.
 */
export const ROUTE_CLASSES = ["public", "reviewerLink", "read", "draftChange", "personOnly", "administratorOnly", "updateSecret"] as const;

export type RouteClass = (typeof ROUTE_CLASSES)[number];

/** The classes the gate decides, from the session or an access token (D-3; story 1.19); each gets the session cookies (D-4). */
export const GATED_CLASSES = ["read", "draftChange", "personOnly", "administratorOnly"] as const;

export type GatedClass = (typeof GATED_CLASSES)[number];

/** The classes that may declare a page binding (D-4, D-9). */
export const BINDS_ACCOUNT_CLASSES: readonly RouteClass[] = ["draftChange", "personOnly", "administratorOnly"];

/** The input key a page binding names (D-9): story 1.6's `accountIdField`. */
export const PAGE_BINDING_FIELD = "accountId";

/**
 * The page binding of a draft change (story 2.1): the one schema of the field there. Optional, because a token's
 * change names no account; that a session's has it and a token's has not is the router's check.
 */
export const draftAccountField = accountIdField.optional();

export interface RouteDeclaration<Input extends z.ZodType = z.ZodType, Reply extends z.ZodType = z.ZodType> {
  /** Stable identifier, also the name a later MCP tool takes. */
  id: string;
  method: HttpMethod;
  /** Exact path; no path parameters yet. */
  path: string;
  /** Schema for the input: the query string for GET and DELETE, the JSON body otherwise. */
  input: Input;
  reply: Reply;
  summary: string;
  /**
   * The route's class (story 1.8, D-3): what the access gate requires of the caller. It also decides
   * the cookies and the origin rule (D-4).
   */
  class: RouteClass;
  /**
   * The input key naming the project the request is about (D-4): only on a gated class, required
   * on `draftChange`, and a key of the input schema. The router puts its value in the gate input, and
   * the gate decides on it.
   */
  projectField?: string;
  /**
   * The input carries the account the page shows (`accountId`, D-9), which the gate
   * binds to the session's account. Only on `draftChange`, where it is required (story 2.1),
   * `personOnly` and `administratorOnly`, and required on any route whose input has an `accountId`.
   */
  bindsAccount?: true;
  /**
   * Public routes only (D-4): refuses the request unless it comes from the app's own origin and
   * carries the app's header (standing rule 13). Every non-GET gated route is origin-checked by its
   * class instead; see `isOriginChecked`.
   */
  appOriginOnly?: boolean;
  /**
   * Public routes only (D-4): the route's own function reads the session cookie (story 1.3, V-12),
   * so the router passes it the request's session and marker cookies. Every gated route gets them by
   * its class instead; see `getsSessionCookie`. A public route so flagged that is not a GET must also
   * be `appOriginOnly` (standing rule 13); `server-tests/signin-declarations.test.ts` sweeps for it.
   */
  readsSessionCookie?: boolean;
  /**
   * Whether a request to the route is a counted use of the session (story 1.6, D-1): the router
   * records use for `true` after the origin and input checks, before the handler. Required, with
   * no default, on every non-GET route that gets the session cookie (every non-GET gated route, and
   * a public one flagged `readsSessionCookie`), and absent on a GET (GETs never record use, so the
   * session read stays read-only) and on a route that does not get the cookie;
   * `server-tests/signin-declarations.test.ts` sweeps for both.
   */
  countsAsUse?: boolean;
}

/** The header the app's own page adds to requests that must come from it (standing rule 13). */
export const APP_HEADER = "x-site-survey-design";
export const APP_HEADER_VALUE = "1";

/** True when a path lies in one of the address spaces the server answers itself. */
export function isServerPath(path: string): boolean {
  return path.startsWith(API_PREFIX) || path === MCP_PATH || path.startsWith(WELL_KNOWN_PREFIX);
}

/**
 * The addresses to give to an agent (story 1.19, D-20): the API's, and the MCP endpoint's once one of
 * `routes` is declared at `/mcp`, null until then. `publicAddress` is the stored one, never a request
 * header's; `routes` is the list the router answers from (`SERVED_ROUTE_LIST`).
 */
export function agentAddresses(publicAddress: string, routes: readonly { path: string }[]): { apiAddress: string; mcpAddress: string | null } {
  return {
    apiAddress: publicAddress + API_PREFIX,
    mcpAddress: routes.some((route) => route.path === MCP_PATH) ? publicAddress + MCP_PATH : null,
  };
}

/** True for one of the four gated classes (D-3). */
export function isGatedClass(routeClass: unknown): routeClass is GatedClass {
  return (GATED_CLASSES as readonly unknown[]).includes(routeClass);
}

/**
 * Whether the router passes the route the request's session cookies (D-4): every gated route, for
 * the gate, and a public route flagged `readsSessionCookie`. No other route gets them (V-12), and no
 * request with an access token (story 1.19).
 */
export function getsSessionCookie(route: Pick<RouteDeclaration, "class" | "readsSessionCookie">): boolean {
  return route.readsSessionCookie === true || isGatedClass(route.class);
}

/**
 * Whether the router refuses the request unless it comes from the app's own page (D-4, standing
 * rule 13): a public route flagged `appOriginOnly`, and every gated route that is not a GET, but for a
 * request with an access token, which no browser sends by itself (story 1.19).
 */
export function isOriginChecked(route: Pick<RouteDeclaration, "class" | "method" | "appOriginOnly">): boolean {
  return route.appOriginOnly === true || (isGatedClass(route.class) && route.method !== "GET");
}

/** The keys an input schema declares at its top level; none for a schema that is not an object. */
export function inputKeys(input: z.ZodType): string[] {
  return input instanceof z.ZodObject ? Object.keys(input.shape) : [];
}

/** The top-level keys of an input schema, for typing `projectField`. */
type InputKey<Input extends z.ZodType> = Extract<keyof z.input<Input>, string>;

/**
 * Nothing more, where a draft change's input has the operation identifier (story 1.19, build 8; D-13); else a field no
 * declaration can state, so that the type checker refuses it with these words.
 */
type CarriesOperationId<Input extends z.ZodType> = typeof OPERATION_ID_FIELD extends InputKey<Input>
  ? unknown
  : { "a draft change's input carries operationId, the shared operationIdField": never };

/** The same for the account the page shows (story 2.1). */
type CarriesPageAccount<Input extends z.ZodType> = typeof PAGE_BINDING_FIELD extends InputKey<Input>
  ? unknown
  : { "a draft change's input carries accountId, the shared draftAccountField": never };

/** The explicit flags, which only a public route states (D-4). */
type NoFlags = { appOriginOnly?: never; readsSessionCookie?: never };

/**
 * What each class allows beside it (D-4), checked by the type checker as well as by `declareRoute`
 * when the module loads: the explicit flags only on public routes; a project field only on a gated
 * class, required on `draftChange`; a page binding only on `personOnly` and `administratorOnly`, and
 * required on `draftChange` (story 2.1); the
 * operation identifier in the input of every `draftChange` (story 1.19, build 8).
 */
type ClassFields<Class extends RouteClass, Input extends z.ZodType> = Class extends "public"
  ? { projectField?: never; bindsAccount?: never }
  : Class extends "draftChange"
    ? NoFlags & CarriesOperationId<Input> & CarriesPageAccount<Input> & { projectField: InputKey<Input>; bindsAccount: true }
    : Class extends "read"
      ? NoFlags & { projectField?: InputKey<Input>; bindsAccount?: never }
      : Class extends "personOnly" | "administratorOnly"
        ? NoFlags & { projectField?: InputKey<Input>; bindsAccount?: true }
        : NoFlags & { projectField?: never; bindsAccount?: never };

/**
 * Where a declaration must and must not state `countsAsUse` (story 1.6, D-1), checked by the type
 * checker as well as by the declarations sweep: required on a non-GET route that gets the session
 * cookie (a gated class, or a public route flagged `readsSessionCookie`), absent everywhere else.
 */
type UseFlag<Method, Class, ReadsCookie> = Method extends "GET"
  ? { countsAsUse?: never }
  : Class extends GatedClass
    ? { countsAsUse: boolean }
    : ReadsCookie extends true
      ? { countsAsUse: boolean }
      : { countsAsUse?: never };

/**
 * Declares a route (AD-22). `class` is required by the type; the declaration is also checked when
 * the module loads, so the Worker cannot start with a path outside the allowed address spaces, a
 * missing or unknown class, an explicit flag on a route that is not public, a project field or
 * page binding that is misplaced, missing or not in the input (story 1.8, D-4, D-5), or a draft change
 * whose input does not carry the shared operation identifier (story 1.19, build 8; D-13) or that does not bind
 * the page's account by the shared field (story 2.1).
 */
export function declareRoute<
  Input extends z.ZodType,
  Reply extends z.ZodType,
  Method extends HttpMethod,
  Class extends RouteClass,
  ReadsCookie extends boolean | undefined = undefined,
>(
  route: RouteDeclaration<Input, Reply> & { method: Method; class: Class; readsSessionCookie?: ReadsCookie } & ClassFields<Class, Input> &
    UseFlag<Method, Class, ReadsCookie>,
): RouteDeclaration<Input, Reply> {
  checkDeclaration(route);
  return route;
}

/** `declareRoute`'s module-load checks (D-5), on a declaration whatever its static type. */
function checkDeclaration(route: RouteDeclaration): void {
  const where = `Route ${String(route.id)}`;
  if (!isServerPath(route.path)) throw new Error(`${where} is outside the allowed address spaces.`);
  if (!Object.hasOwn(route, "class")) throw new Error(`${where} declares no class.`);
  if (!(ROUTE_CLASSES as readonly unknown[]).includes(route.class)) throw new Error(`${where} declares an unknown class.`);
  if (route.class !== "public") {
    for (const flag of ["appOriginOnly", "readsSessionCookie"] as const) {
      if (Object.hasOwn(route, flag)) throw new Error(`${where} states ${flag}, which only a public route may.`);
    }
  }
  const keys = inputKeys(route.input);
  if (Object.hasOwn(route, "projectField")) {
    if (!isGatedClass(route.class)) throw new Error(`${where} names a project field on a ${route.class} route.`);
    if (typeof route.projectField !== "string" || !keys.includes(route.projectField)) {
      throw new Error(`${where} names a project field its input does not have.`);
    }
  } else if (route.class === "draftChange") {
    throw new Error(`${where} is a draft change without a project field.`);
  }
  if (Object.hasOwn(route, "bindsAccount")) {
    if (!BINDS_ACCOUNT_CLASSES.includes(route.class)) throw new Error(`${where} declares a page binding on a ${route.class} route.`);
    if (route.bindsAccount !== true) throw new Error(`${where} states bindsAccount other than true.`);
    if (!keys.includes(PAGE_BINDING_FIELD)) throw new Error(`${where} declares a page binding its input does not carry.`);
  } else if (keys.includes(PAGE_BINDING_FIELD)) {
    throw new Error(`${where} takes ${PAGE_BINDING_FIELD} without declaring the page binding.`);
  }
  if (route.class === "draftChange") {
    if (!keys.includes(OPERATION_ID_FIELD)) throw new Error(`${where} is a draft change without ${OPERATION_ID_FIELD} in its input.`);
    // The very schema, so that its form cannot differ between routes.
    if ((route.input as z.ZodObject).shape[OPERATION_ID_FIELD] !== operationIdField) {
      throw new Error(`${where} declares ${OPERATION_ID_FIELD} other than the shared field.`);
    }
    if (route.bindsAccount !== true) throw new Error(`${where} is a draft change without a page binding.`);
    if ((route.input as z.ZodObject).shape[PAGE_BINDING_FIELD] !== draftAccountField) {
      throw new Error(`${where} declares ${PAGE_BINDING_FIELD} other than the shared field.`);
    }
  }
}

export const statusReply = z
  .object({
    release: z.string(),
    installation: z
      .object({
        dataFormat: z.number().int().positive(),
        /** UTC time, ISO 8601, recorded when the installation object was first created. */
        createdAt: z.iso.datetime(),
      })
      .strict(),
  })
  .strict();

export type StatusReply = z.infer<typeof statusReply>;

/** Whether set-up is open, and nothing else (CA-52). */
export const setupStateReply = z.object({ state: z.enum(SETUP_STATES) }).strict();

/** What a completed set-up confirms: the installation's name and the administrator's email. */
export const setupReply = z.object({ installationName: z.string(), email: z.string() }).strict();

/**
 * The public session read (story 1.3, CAP-1, E-11): whether the caller is signed in, the account's
 * name, random identifier and installation role if so (story 1.4, D-5), and the installation's
 * name, `null` while set-up is open. Never the token. Story 1.11, spec 3 (D-16): a signed-in reply
 * also says whether the account must set up two-step verification before anything else (an
 * administrator requires it and it is off), when every gated route but set-up's refuses it. Story 1.17,
 * spec 5 (D-11): a signed-out reply also says whether a password reset can be sent by email, which is
 * whether email is working.
 */
export const sessionReply = z.discriminatedUnion("signedIn", [
  z.object({ signedIn: z.literal(false), installationName: z.string().nullable(), passwordResetByEmail: z.boolean() }).strict(),
  z
    .object({
      signedIn: z.literal(true),
      name: z.string(),
      accountId: z.string(),
      role: z.enum(INVITATION_ROLES),
      installationName: z.string().nullable(),
      twoStepSetupRequired: z.boolean(),
    })
    .strict(),
]);

export type SessionReply = z.infer<typeof sessionReply>;

/**
 * What a completed sign-in confirms, on either path (story 1.11, spec 2; D-6, D-14): the account's
 * name and identifier (SCRUM-321) and, once each, the notice that an administrator's reset link set the password (who issued
 * it, by their name at issue, and when it was used, UTC, ISO 8601) and the offer to set up two-step
 * verification. Each is omitted when there is none; the completing step clears both.
 */
const signedInReply = z
  .object({
    name: z.string(),
    accountId: z.string(),
    passwordReset: z.object({ by: z.string(), at: z.iso.datetime() }).strict().optional(),
    offerTwoStep: z.literal(true).optional(),
  })
  .strict();

/**
 * What a sign-in confirms (story 1.5, D-12): the account's name and identifier, or, for an account with two-step
 * verification on, that a second step is needed. The token, the marker and the pending token
 * travel only as cookies. Story 1.11 (D-6, D-14): a completed sign-in may add the notice and the
 * offer; a pending first step answers neither.
 */
export const signInReply = z.union([signedInReply, z.object({ secondStep: z.literal(true) }).strict()]);

/**
 * What a completed second step confirms: the account's name and identifier, with the notice and the offer as a
 * completed sign-in answers them (story 1.11, D-6, D-14). The token and marker travel only as cookies.
 */
export const secondStepReply = signedInReply;

/**
 * The signed-in account's two-step state (story 1.5, D-12). Never the secret or a code. Story 1.11,
 * spec 3 (D-18): whether an administrator requires two-step verification for the account.
 */
export const twoStepStateReply = z
  .object({
    enabled: z.boolean(),
    recoveryCodesRemaining: z.number().int().min(0).max(RECOVERY_CODE_COUNT),
    availability: z.enum(["available", "no_key", "key_mismatch"]),
    email: z.string(),
    required: z.boolean(),
  })
  .strict();

/** A started set-up (D-10, D-12): the only reply that holds the authenticator secret (CAP-9). */
export const twoStepStartReply = z
  .object({
    setupId: z.string(),
    secret: z.string(),
    otpauthUri: z.string(),
    installationName: z.string(),
    email: z.string(),
  })
  .strict();

/** A new set of recovery codes, answered once: the confirm's reply (CAP-9). */
export const recoveryCodesReply = z.object({ recoveryCodes: z.array(z.string()).length(RECOVERY_CODE_COUNT) }).strict();

/**
 * A fresh set of recovery codes, answered once (story 1.6, D-9): the codes and the email of the
 * account whose password and code were checked, which the page's file names.
 */
export const freshRecoveryCodesReply = recoveryCodesReply.extend({ email: z.string() }).strict();

/** What turning off confirms. */
export const twoStepTurnOffReply = z.object({ enabled: z.literal(false) }).strict();

/**
 * The public key-state read (story 1.5, D-18 as ruled): whether a fingerprint is stored and whether
 * the Worker's key is absent, present or matches it. Never the fingerprint or anything derived from the key.
 */
export const deploymentKeyStateReply = z
  .object({
    fingerprint: z.enum(["none", "stored"]),
    key: z.enum(["none", "present", "matches", "mismatch"]),
  })
  .strict();

/** What a sign-out confirms: the caller is no longer signed in (D-13). */
export const signOutReply = z.object({ signedIn: z.literal(false) }).strict();

/**
 * What an invitation answers the administrator, once (story 1.4, D-1, D-9): the link, built on the
 * installation's recorded public address as `<address>/invite#<secret>`, and its expiry, UTC,
 * ISO 8601. The only reply that holds the secret.
 */
export const inviteReply = z.object({ link: z.string(), expiresAt: z.iso.datetime() }).strict();

/** The invitation read's input: the secret, only ever in a JSON body (D-1). */
export const invitationReadInput = z.object({ secret: invitationSecretField }).strict();

/** What the invitation page shows (story 1.4's D-10; story 1.8's D-8): who invited, by their name when they sent it, to which installation, the email, name and role. */
export const invitationReadReply = z
  .object({
    inviterName: z.string(),
    installationName: z.string(),
    email: z.string(),
    name: z.string(),
    role: z.enum(INVITATION_ROLES),
  })
  .strict();

/**
 * What an accepted invitation confirms: the new account's name and identifier, which the page's offer of two-step
 * verification binds its requests to (SCRUM-298). The token and marker travel only as cookies.
 */
export const acceptInviteReply = z.object({ name: z.string(), accountId: z.string() }).strict();

/** What a recorded use confirms (story 1.6, D-1, D-8): the session was live and its use is recorded. */
export const sessionUseReply = z.object({ signedIn: z.literal(true) }).strict();

/**
 * One of the account's live sessions (story 1.6, D-4): whether it is this browser's, its device
 * label, its last counted use (UTC, ISO 8601), and the canonical address and place of that use,
 * each null when none is recorded. Never its hash, token or the raw `User-Agent`.
 */
export const accountSessionReply = z
  .object({
    current: z.boolean(),
    device: z.string().nullable(),
    lastUsedAt: z.iso.datetime(),
    address: z.string().nullable(),
    city: z.string().nullable(),
    country: z.string().nullable(),
  })
  .strict();

/** My account's read (story 1.6, D-8): the account's identifier, name and email, and its live sessions, the current first. */
export const accountReply = z
  .object({ accountId: z.string(), name: z.string(), email: z.string(), sessions: z.array(accountSessionReply) })
  .strict();

/**
 * The account the page shows (story 1.6, D-8): the random identifier the session read answers. It is
 * the route's page binding (story 1.8, D-9): the access gate refuses `account_changed` when the
 * session's account is another. Declared in `shared/accounts.ts` (story 1.9), which cannot import
 * this file, so both use the one field.
 */
export { accountIdField };

/** A name change (D-8): the page's account and the new name, 1 to 80 characters after trimming. */
export const accountNameInput = z.object({ accountId: accountIdField, name: personNameField }).strict();

/** What a name change confirms: the name as stored. */
export const accountNameReply = z.object({ name: z.string() }).strict();

/**
 * A password change (D-5): the page's account, the current password (as at sign-in) and the new one
 * (story 1.2's length rule here; that it is not the email is checked against the account's email).
 */
export const accountPasswordInput = z
  .object({ accountId: accountIdField, currentPassword: signInPasswordField, newPassword: passwordField })
  .strict();

/** "Sign out everywhere else" (D-7): the page's account. */
export const signOutOthersInput = z.object({ accountId: accountIdField }).strict();

/**
 * What a password change or "Sign out everywhere else" confirms (D-5, D-7): the other sessions that
 * were live and are now ended. The current session's new token travels only as a cookie.
 */
export const sessionsEndedReply = z.object({ sessionsEnded: z.number().int().min(0) }).strict();

/**
 * Creating a project (story 1.7, D-2, D-14): the account the page shows, which binds the request to
 * the page (`account_changed` otherwise), the name, 1 to 120 characters after trimming (CA-21), and the
 * name of its first work scope, 1 to 80 characters after trimming (story 2.1; CB-01).
 */
export const projectCreateInput = z.object({ accountId: accountIdField, name: projectNameField, scopeName: workScopeNameField }).strict();

/**
 * A project's record read (D-2): its identifier, in the query string (paths take no parameters), and the floor whose
 * content is wanted; without one, the first floor's (version 6 story 2.6).
 */
export const projectReadInput = z.object({ id: projectIdField, floor: projectIdField.optional() }).strict();

/** A check for changes (version 6 story 2.4): the project, and the change log's number to ask after, as digits. */
export const projectNewsInput = z.object({ id: projectIdField, since: z.string().regex(/^(0|[1-9][0-9]{0,14})$/) }).strict();

/** Changing a project's saved items (story 2.1; AD-5): one operation, from a page or an agent. */
export const projectChangeInput = z
  .object({ projectId: projectIdField, [PAGE_BINDING_FIELD]: draftAccountField, [OPERATION_ID_FIELD]: operationIdField, changes: itemChanges })
  .strict();

/** "Forgot password"'s input (story 1.17, spec 5): the email, by the sign-in's email field (trimmed, lower-cased, 1 to 254 code points). */
export const passwordForgotInput = z.object({ email: signInEmailField }).strict();

/** "Forgot password"'s one reply, the same for every email (D-5). */
export const passwordForgotReply = z.object({}).strict();

export const ROUTES = {
  status: declareRoute({
    id: "status",
    method: "GET",
    path: "/api/v1/status",
    input: z.object({}).strict(),
    reply: statusReply,
    summary: "The running release and the installation's data format and creation time.",
    class: "public",
  }),
  setupState: declareRoute({
    id: "setupState",
    method: "GET",
    path: "/api/v1/setup/state",
    input: z.object({}).strict(),
    reply: setupStateReply,
    summary: "Whether set-up is open (no user exists yet) or closed. Public and read-only.",
    class: "public",
  }),
  setup: declareRoute({
    id: "setup",
    method: "POST",
    path: "/api/v1/setup",
    input: setupInput,
    reply: setupReply,
    summary: "Creates the first administrator and names the installation, given the set-up code.",
    class: "public",
    appOriginOnly: true,
  }),
  // Sign-in and sign-out (story 1.3).
  session: declareRoute({
    id: "session",
    method: "GET",
    path: "/api/v1/session",
    input: z.object({}).strict(),
    reply: sessionReply,
    summary:
      "Whether the caller is signed in, the account's name if so, and the installation's name. Public and read-only; " +
      "clears this installation's session cookie when it names no live session. Also answers whether the signed-in account " +
      "must set up two-step verification before anything else. When signed out, also answers whether a password reset can be sent by email.",
    class: "public",
    readsSessionCookie: true,
  }),
  signIn: declareRoute({
    id: "signIn",
    method: "POST",
    path: "/api/v1/session/sign-in",
    input: signInInput,
    reply: signInReply,
    summary:
      "Signs in with an email and password, setting the session cookie and the browser marker; for an account with " +
      "two-step verification on, answers that a second step is needed and sets only the pending sign-in cookie. " +
      "A completed sign-in also answers, once, the password-reset notice and the two-step offer.",
    class: "public",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: false,
  }),
  // The second sign-in step (story 1.5): public, since no session exists before it (story 1.8, D-3).
  secondStep: declareRoute({
    id: "secondStep",
    method: "POST",
    path: "/api/v1/session/second-step",
    input: secondStepInput,
    reply: secondStepReply,
    summary:
      "Completes a pending sign-in with a code from the authenticator app or a recovery code, setting a new session cookie " +
      "and the browser marker and clearing the pending sign-in cookie. Also answers, once, the password-reset notice and the two-step offer.",
    class: "public",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: false,
  }),
  signOut: declareRoute({
    id: "signOut",
    method: "POST",
    path: "/api/v1/session/sign-out",
    input: z.object({}).strict(),
    reply: signOutReply,
    summary: "Ends the presented session, if any, and clears the session cookie. Always succeeds; keeps the marker.",
    class: "public",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: false,
  }),
  // Leaving a second step (SCRUM-293): public, and reads no cookie.
  leaveSignIn: declareRoute({
    id: "leaveSignIn",
    method: "POST",
    path: "/api/v1/session/leave-sign-in",
    input: z.object({ run: signInRunField }).strict(),
    reply: z.object({ sessionEnded: z.boolean() }).strict(),
    summary: "Ends only what the named sign-in run made: its pending second step and its session, if any. Sets and clears no cookie.",
    class: "public",
    appOriginOnly: true,
  }),
  // A counted use of the session (story 1.6, D-1, D-8): the page's ping. Declared not counted, so the
  // router does not record it; its handler records once and answers from that record.
  sessionUse: declareRoute({
    id: "sessionUse",
    method: "POST",
    path: "/api/v1/session/use",
    input: z.object({}).strict(),
    reply: sessionUseReply,
    summary: "Records a use of the presented session, which keeps it from ending as idle; answers signed in only when it was live.",
    class: "personOnly",
    countsAsUse: false,
  }),
  // Invitations (story 1.4). The secret travels only in a JSON body, never a path or query (D-1).
  // Story 1.10 (D-6): `invite` is bound to the page's account and may name projects.
  invite: declareRoute({
    id: "invite",
    method: "POST",
    path: "/api/v1/invitations",
    input: inviteInput,
    reply: inviteReply,
    summary:
      "Invites a person by email, name and role, with optional projects and a role in each that apply when the invitation is accepted, " +
      "for a signed-in administrator and the account the page shows; answers the link once, with its expiry. Replaces any earlier invitation for the email.",
    class: "administratorOnly",
    // The page binding (story 1.8's D-9, moved here by story 1.10's D-6).
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Story 1.17, spec 6 (D-3, D-6, D-10): "Email it". Administrator only, binding the page's account and
  // counting as use. The live invitation's secret comes back in the body, and the message goes to the
  // stored invitation's email while the administrator waits, so the call is never repeated, not even when
  // the object stops for another release.
  invitationEmail: declareRoute({
    id: "invitationEmail",
    method: "POST",
    path: "/api/v1/invitations/email",
    input: invitationEmailInput,
    reply: invitationEmailReply,
    summary: "Sends a live invitation's link, given its secret, to the invited email; answers whether the service accepted it.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  invitationRead: declareRoute({
    id: "invitationRead",
    method: "POST",
    path: "/api/v1/invitations/read",
    input: invitationReadInput,
    reply: invitationReadReply,
    summary: "Reads a live invitation by its secret: the inviter's name, the installation's name, the email, name and role.",
    class: "public",
    appOriginOnly: true,
  }),
  acceptInvite: declareRoute({
    id: "acceptInvite",
    method: "POST",
    path: "/api/v1/invitations/accept",
    input: acceptInput,
    reply: acceptInviteReply,
    summary:
      "Accepts an invitation with a name and password: creates the account, ends any presented session and signs the person in, " +
      "setting the session cookie and the browser marker.",
    class: "public",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: false,
  }),
  // Story 1.11, spec 2 (D-4, standing rule 13): reading and using a password reset link. Public and
  // app-origin-only, the secret only in the body; neither gets the session cookie, so neither records
  // a use or reads a session (orchestrator ruling of 2026-12-05 on the spec's `countsAsUse: false`).
  // The read is retried once after a bare reset; the use never is.
  resetLinkRead: declareRoute({
    id: "resetLinkRead",
    method: "POST",
    path: "/api/v1/reset-links/read",
    input: resetLinkReadInput,
    reply: resetLinkReadReply,
    summary: "Reads a password reset link by its secret, for the reset page: who issued it, if an administrator did, the installation's name, the account's email and name. Writes nothing.",
    class: "public",
    appOriginOnly: true,
  }),
  resetLinkUse: declareRoute({
    id: "resetLinkUse",
    method: "POST",
    path: "/api/v1/reset-links/use",
    input: resetLinkUseInput,
    reply: resetLinkUseReply,
    summary:
      "Sets a new password with a password reset link, once: ends every session of the account, revokes its access tokens, clears " +
      "its sign-in wait and leaves two-step verification as it was. Signs nobody in.",
    class: "public",
    appOriginOnly: true,
  }),
  // Story 1.17, spec 5 (D-5, D-6, D-11, D-12, standing rule 13): "Forgot password". Public and
  // app-origin-only, the email only in the body; it gets no session cookie, so it records no use. It asks
  // for a waiting message and answers the same for every email, never reading the accounts; it writes, so
  // it is never retried after a bare reset.
  passwordForgot: declareRoute({
    id: "passwordForgot",
    method: "POST",
    path: "/api/v1/password/forgot",
    input: passwordForgotInput,
    reply: passwordForgotReply,
    summary: "Asks for a password reset message to an email; answers the same for every email.",
    class: "public",
    appOriginOnly: true,
  }),
  // Story 1.13, spec 3 (D-10, D-11, standing rules 13 and 14): reading and using an administrator
  // recovery code. Public and app-origin-only POSTs, the code only in the body; neither gets the
  // session cookie, so neither records a use or reads a session. Each counts an attempt, so neither
  // is retried after a bare reset.
  adminRecoveryRead: declareRoute({
    id: "adminRecoveryRead",
    method: "POST",
    path: "/api/v1/admin-recovery/read",
    input: adminRecoveryReadInput,
    reply: adminRecoveryReadReply,
    summary:
      "Checks an administrator recovery code, counted as an attempt, and answers the account it names, the installation's name and the " +
      "code's expiry. Changes no account.",
    class: "public",
    appOriginOnly: true,
  }),
  adminRecoveryUse: declareRoute({
    id: "adminRecoveryUse",
    method: "POST",
    path: "/api/v1/admin-recovery/use",
    input: adminRecoveryUseInput,
    reply: adminRecoveryUseReply,
    summary:
      "Sets a new password with an administrator recovery code, once: resets the account's two-step verification, ends every session " +
      "of the account, revokes its access tokens and clears its sign-in wait. Signs nobody in.",
    class: "public",
    appOriginOnly: true,
  }),
  // My account (story 1.6, D-8): the account's name and email and its live sessions. A GET, so it
  // records no use.
  account: declareRoute({
    id: "account",
    method: "GET",
    path: "/api/v1/account",
    input: z.object({}).strict(),
    reply: accountReply,
    summary:
      "The signed-in account's identifier, name and email, and each of its live sessions with its device, last use, " +
      "address and place, the current one first. Never a session's hash or token.",
    class: "personOnly",
  }),
  // My account's changes (story 1.6, D-5, D-7, D-8): each takes the account the page shows, bound to
  // the session's account (story 1.8, D-9).
  accountName: declareRoute({
    id: "accountName",
    method: "POST",
    path: "/api/v1/account/name",
    input: accountNameInput,
    reply: accountNameReply,
    summary: "Changes the signed-in account's name, for the account the page shows; answers the name as stored.",
    class: "personOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  accountPassword: declareRoute({
    id: "accountPassword",
    method: "POST",
    path: "/api/v1/account/password",
    input: accountPasswordInput,
    reply: sessionsEndedReply,
    summary:
      "Changes the signed-in account's password after the current one, counted as a sign-in attempt; ends every other " +
      "session of the account and gives this one a new session cookie and a fresh browser marker.",
    class: "personOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  signOutOthers: declareRoute({
    id: "signOutOthers",
    method: "POST",
    path: "/api/v1/account/sessions/sign-out-others",
    input: signOutOthersInput,
    reply: sessionsEndedReply,
    summary: "Ends every other session of the signed-in account and gives this one a new session cookie; answers how many ended.",
    class: "personOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Personal access tokens (story 1.19, build 3; D-2, D-5, D-16): the person's list, a GET, so no use is
  // recorded; making one after the current password, counted as a sign-in attempt; and ending one. Both
  // changes are bound to the page's account. There is no rename (D-5).
  accessTokens: declareRoute({
    id: "accessTokens",
    method: "GET",
    path: "/api/v1/account/access-tokens",
    input: z.object({}).strict(),
    reply: accessTokensReply,
    summary:
      "The signed-in account's access tokens, whether agent access is on, the longest lifetime, the addresses to give to " +
      "an agent and the projects a token may be limited to. Never a token.",
    class: "personOnly",
  }),
  accessTokenCreate: declareRoute({
    id: "accessTokenCreate",
    method: "POST",
    path: "/api/v1/account/access-tokens",
    input: accessTokenCreateInput,
    reply: accessTokenCreateReply,
    summary: "Creates an access token for the signed-in account; the only reply that holds it.",
    class: "personOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  accessTokenRevoke: declareRoute({
    id: "accessTokenRevoke",
    method: "POST",
    path: "/api/v1/account/access-tokens/revoke",
    input: accessTokenRevokeInput,
    reply: accessTokenRevokeReply,
    summary: "Revokes one of the signed-in account's access tokens.",
    class: "personOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Two-step verification for the signed-in account (story 1.5).
  twoStepState: declareRoute({
    id: "twoStepState",
    method: "GET",
    path: "/api/v1/account/two-step",
    input: z.object({}).strict(),
    reply: twoStepStateReply,
    summary:
      "The signed-in account's two-step verification: whether it is on, the recovery codes left, whether it is available " +
      "on this installation, and the account's email; also whether an administrator requires two-step verification for the account.",
    class: "personOnly",
  }),
  twoStepStart: declareRoute({
    id: "twoStepStart",
    method: "POST",
    path: "/api/v1/account/two-step/start",
    input: twoStepPasswordInput,
    reply: twoStepStartReply,
    summary:
      "Starts turning on two-step verification after the password: answers a new authenticator secret once, with its " +
      "set-up identifier and authenticator address. Replaces any earlier set-up.",
    class: "personOnly",
    countsAsUse: true,
    bindsAccount: true,
  }),
  twoStepConfirm: declareRoute({
    id: "twoStepConfirm",
    method: "POST",
    path: "/api/v1/account/two-step/confirm",
    input: twoStepConfirmInput,
    reply: recoveryCodesReply,
    summary:
      "Turns two-step verification on with the set-up's identifier and a current code; answers 10 recovery codes once. " +
      "When two-step verification was required of the account, also ends its other sessions and gives this one a new cookie.",
    class: "personOnly",
    countsAsUse: true,
    bindsAccount: true,
  }),
  twoStepTurnOff: declareRoute({
    id: "twoStepTurnOff",
    method: "POST",
    path: "/api/v1/account/two-step/turn-off",
    input: twoStepPasswordInput,
    reply: twoStepTurnOffReply,
    summary: "Turns two-step verification off after the password, deleting the secret and every recovery code.",
    class: "personOnly",
    countsAsUse: true,
    bindsAccount: true,
  }),
  twoStepRecoveryCodes: declareRoute({
    id: "twoStepRecoveryCodes",
    method: "POST",
    path: "/api/v1/account/two-step/recovery-codes",
    input: twoStepRecoveryCodesInput,
    reply: freshRecoveryCodesReply,
    summary: "Replaces the recovery codes after the password and a current code; answers the 10 new codes once, with the account's email.",
    class: "personOnly",
    countsAsUse: true,
    bindsAccount: true,
  }),
  // Projects (story 1.7, D-2). Decided by the access gate (story 1.8, D-3); the list is scoped by
  // membership (D-11). The list: a GET, so it records no use.
  projects: declareRoute({
    id: "projects",
    method: "GET",
    path: "/api/v1/projects",
    input: z.object({}).strict(),
    reply: projectsReply,
    summary:
      "The projects of this installation the signed-in account may open, sorted by name, each with its identifier, name, " +
      "creation time, active work scope and last activity, and whether the account may create one; at most 2,000, saying " +
      "when more exist.",
    class: "read",
  }),
  // Creating a project: a deliberate action, so it counts as use (story 1.6's D-1). A write: never
  // retried after a bare reset. Person only since story 1.15 (spec 4; D-7, keeping story 1.8's D-3):
  // the gate admits an administrator, and a standard account only while the installation allows
  // standard users to create projects (`mayCreateProject`, read in its deciding step).
  projectCreate: declareRoute({
    id: "projectCreate",
    method: "POST",
    path: "/api/v1/projects",
    input: projectCreateInput,
    reply: projectCreateReply,
    summary:
      "Creates a project with the given name and its first work scope, for a signed-in person allowed to create one: an " +
      "administrator, or a standard user while the installation allows it, who becomes its Editor; answers its identifier, " +
      "name and work scope as stored. Two projects may share a name.",
    class: "personOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Opening a project (story 2.1), by its identifier in the query string: a GET, so it records no use. The
  // gate decides in the installation, and the contents come from the project's own store.
  project: declareRoute({
    id: "project",
    method: "GET",
    path: "/api/v1/project",
    input: projectReadInput,
    reply: projectReply,
    summary:
      "A project's identifier and name, the caller's role in it, the server's time, its work scope, its buildings, its floors with the " +
      "number of devices on each, the items that stand on no floor (projectItems) and the content of one floor (floor: floorId and " +
      "items), each item with its identifier, version and values, for an account that may open it. The floor is the one named by " +
      "floor, or else the first; floor is null when the project has no floor of that identifier. One answer holds no other floor: " +
      "read each by its identifier. All of one answer and its sequence are of one moment. Each text says what kind of source it " +
      "came from; who entered it (ref) is told to a signed-in Editor alone, and is null for a Viewer and for an access token.",
    class: "read",
    projectField: "id",
  }),
  // What was changed after a number of the project's change log (version 6 story 2.4; AD-6): a GET, so it records no use
  // and leaves the session's end where it was. Decided as the reading is; an open page asks every few seconds.
  projectNews: declareRoute({
    id: "projectNews",
    method: "GET",
    path: "/api/v1/project/news",
    input: projectNewsInput,
    reply: projectNewsReply,
    summary:
      "The changes made to a project after a number of its change log, for an account that may open it: the number now reached, the " +
      "caller's account and role, and the operations in order with who made each, when, each item added or changed and each deleted. " +
      "Who made it (by) is told to a signed-in Editor of the project, and to a signed-in Viewer of their own changes; otherwise, and " +
      "to an access token always, it is null. Only what is still so is sent: each item in the version the project holds now, and of " +
      "one deleted since its kind, identifier and deleted version, so no earlier or deleted value; an operation that nothing is left " +
      "of is left out. One answer looks at no more than 100 operations or about 1 MB of the log; isMore says that there are more to " +
      "ask for from the number answered, and an answer may be empty and say so. The parts belong together: an item of one may stand " +
      "on a floor or name a device of a later one. The project's reading answers the number it was made at.",
    class: "read",
    projectField: "id",
  }),
  // Changing the project's saved items (story 2.1; AD-5): the one route for a page and an agent, and for every
  // later kind of item. Decided as the read is, then applied in one step by the project's own store. A
  // deliberate action, so it counts as use. Its identifier makes it safe to send again.
  projectChange: declareRoute({
    id: "projectChange",
    method: "POST",
    path: "/api/v1/project/change",
    input: projectChangeInput,
    reply: changedItems,
    summary:
      "Adds, renames and deletes a project's buildings and floors; adds, changes and deletes its walls, obstructions, cable routes and " +
      "security zones; and adds and changes its devices, whose labels the server gives, its survey notes, each floor's analysis settings and " +
      "where each floor's drawing lies, without the drawing itself, and the project's capacity settings. One operation: all of its changes are saved, or none. A new item takes an identifier the caller makes, a new building comes with its first " +
      "floor, and a rename, change or deletion names the version it was based on; a change carries the changed values alone. Answers " +
      "each item added or changed as it is now, and each deleted. An old version is refused with the item as it is now. Who entered " +
      "a text (ref) is null but for a signed-in Editor; a text that a token sends just as stored keeps its source. " +
      "The same operationId with the same request answers the first result again. The items of one floor take at most 10 MB: an " +
      "operation that would make a floor's items larger than that is refused with item_floor_full. A floor is deleted only when it " +
      "holds no device, route, wall, obstruction, zone or note, and with it the place of its drawing and its analysis settings; a " +
      "building only when it has no floor; never the last floor or building (item_last). A deletion is judged by what the whole " +
      "operation leaves. item_not_empty says what stands in the way (standing: how many of each kind, and the first 20). A " +
      "deleted identifier is never used again.",
    class: "draftChange",
    projectField: "projectId",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Every project with its member count (story 1.12, D-2), for Administration's Projects table:
  // administrator only, naming no project. A GET, so it records no use and takes no page binding.
  allProjects: declareRoute({
    id: "allProjects",
    method: "GET",
    path: "/api/v1/projects/all",
    input: z.object({}).strict(),
    reply: allProjectsReply,
    summary:
      "Every project of this installation, for a signed-in administrator: each project's identifier, name, creation time, " +
      "number of members, active work scope and last activity, sorted by name, then creation time; at most 2,000, saying " +
      "when more exist.",
    class: "administratorOnly",
  }),
  // Project membership (story 1.8, D-10): administrator only, the project in `projectId`, checked by
  // the gate after the role, so a standard user learns nothing about the id (D-3). The read is a GET,
  // so it records no use and takes no page binding; each change binds the page's account (D-9),
  // counts as use, carries the version the page read where one exists (standing rule 1) and is never
  // retried after a bare reset.
  projectMembers: declareRoute({
    id: "projectMembers",
    method: "GET",
    path: "/api/v1/project/members",
    input: projectMembersInput,
    reply: projectMembersReply,
    summary:
      "A project's members, for a signed-in administrator: each member's account, current name and email, role, version, " +
      "when it was added and whether the account is active, sorted by name, then email.",
    class: "administratorOnly",
    projectField: "projectId",
  }),
  projectMemberAdd: declareRoute({
    id: "projectMemberAdd",
    method: "POST",
    path: "/api/v1/project/members",
    input: projectMemberAddInput,
    reply: projectMemberReply,
    summary:
      "Adds an existing account to a project as Editor or Viewer, for a signed-in administrator and the account the page " +
      "shows; answers the member with its version; refuses a deactivated account.",
    class: "administratorOnly",
    projectField: "projectId",
    bindsAccount: true,
    countsAsUse: true,
  }),
  projectMemberRole: declareRoute({
    id: "projectMemberRole",
    method: "POST",
    path: "/api/v1/project/members/role",
    input: projectMemberRoleInput,
    reply: projectMemberReply,
    summary:
      "Changes a member's role in a project, given the version the page read, for a signed-in administrator and the account " +
      "the page shows; answers the member with its version.",
    class: "administratorOnly",
    projectField: "projectId",
    bindsAccount: true,
    countsAsUse: true,
  }),
  projectMemberRemove: declareRoute({
    id: "projectMemberRemove",
    method: "POST",
    path: "/api/v1/project/members/remove",
    input: projectMemberRemoveInput,
    reply: projectMemberRemoveReply,
    summary:
      "Removes a member from a project, given the version the page read, for a signed-in administrator and the account the " +
      "page shows. An access token of that account that names the project loses it for good.",
    class: "administratorOnly",
    projectField: "projectId",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Account administration (story 1.9, D-4): administrator only, naming no project. The read is a
  // GET, so it records no use and takes no page binding; the role change binds the page's account
  // (story 1.8's D-9), counts as use, carries the account's version (D-3, standing rule 1) and is
  // never retried after a bare reset. The person acted on is `userId`. Story 1.10 (D-2, D-4) makes
  // the read the Users read, capped per list, and adds the detail read, a GET like it.
  accounts: declareRoute({
    id: "accounts",
    method: "GET",
    path: "/api/v1/accounts",
    input: z.object({}).strict(),
    reply: accountsReply,
    summary:
      "The installation's accounts, live invitations and unused password reset links, for a signed-in administrator: each " +
      "account's identifier, name, email, installation role, whether it is active, version, whether two-step verification " +
      "is on, its two-step requirement, its own and in effect, last sign-in, number of projects and number of active access tokens; each invitation's link identifier, email, name, role, expiry, inviter, " +
      "number of projects and whether two-step verification will be required; each reset link's link identifier, account, issuer, if an administrator issued it, and expiry; how many active administrators " +
      "there are; whether it is required for everyone; at most 2,000 of each list, saying when more exist.",
    class: "administratorOnly",
  }),
  accountDetail: declareRoute({
    id: "accountDetail",
    method: "GET",
    path: "/api/v1/accounts/detail",
    input: accountDetailInput,
    reply: accountDetailReply,
    summary:
      "One account, for a signed-in administrator: as in the accounts read, with each project it is a member of and its role there, " +
      "the two-step requirement, whether it is required for everyone, the account's unused password reset link, and its access " +
      "tokens (name, kind, projects, dates and state, never the token itself) with whether agent access is on.",
    class: "administratorOnly",
  }),
  accountRole: declareRoute({
    id: "accountRole",
    method: "POST",
    path: "/api/v1/accounts/role",
    input: accountRoleInput,
    reply: accountEntry,
    summary:
      "Changes an account's installation role, given the version the page read, for a signed-in administrator and the " +
      "account the page shows; a demotion cancels the invitations the account sent that have not been accepted; refuses " +
      "to demote the last active administrator.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  accountDeactivate: declareRoute({
    id: "accountDeactivate",
    method: "POST",
    path: "/api/v1/accounts/deactivate",
    input: accountStateInput,
    reply: accountEntry,
    summary:
      "Deactivates an account, given the version the page read, for a signed-in administrator and the account the page " +
      "shows: it cannot sign in, every session it had ends, its access tokens are revoked for good, and the invitations it " +
      "sent that have not been accepted are cancelled; refuses the last active administrator.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  accountReactivate: declareRoute({
    id: "accountReactivate",
    method: "POST",
    path: "/api/v1/accounts/reactivate",
    input: accountStateInput,
    reply: accountEntry,
    summary:
      "Reactivates a deactivated account, given the version the page read, for a signed-in administrator and the account " +
      "the page shows; its earlier sessions stay ended.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Story 1.10 (D-10, D-11, D-12, D-16): the administrator's rename and email change, each carrying
  // the version the page read, and sign out everywhere, carrying none. Each binds the page's account,
  // counts as use, is never retried after a bare reset and answers the bare entry.
  accountRename: declareRoute({
    id: "accountRename",
    method: "POST",
    path: "/api/v1/accounts/name",
    input: accountRenameInput,
    reply: accountEntry,
    summary: "Changes an account's name, given the version the page read, for a signed-in administrator and the account the page shows.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  accountEmail: declareRoute({
    id: "accountEmail",
    method: "POST",
    path: "/api/v1/accounts/email",
    input: accountEmailInput,
    reply: accountEntry,
    summary:
      "Changes an account's email, given the version the page read, for a signed-in administrator and the account the page " +
      "shows: every session it had ends; refuses an email another account holds or an invitation is waiting for.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  accountSignOut: declareRoute({
    id: "accountSignOut",
    method: "POST",
    path: "/api/v1/accounts/sign-out",
    input: accountSignOutInput,
    reply: accountEntry,
    summary: "Ends every session of an account, for a signed-in administrator and the account the page shows.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Story 1.11, spec 1 (D-2, D-3, D-10, D-28): issuing a password reset link and cancelling either kind
  // of link by its link identifier. Each is administrator only, binds the page's account, counts as
  // use, takes no version and is never retried after a bare reset. The reset link's secret is answered
  // once, in the issuing reply; a cancel takes only the public link identifier.
  accountResetLink: declareRoute({
    id: "accountResetLink",
    method: "POST",
    path: "/api/v1/accounts/reset-link",
    input: accountResetLinkInput,
    reply: accountResetLinkReply,
    summary:
      "Issues a single-use password reset link for another, active account, for a signed-in administrator and the account " +
      "the page shows; answers the link once with its expiry, 24 hours later, and whether an earlier link was replaced. " +
      "Cancels any earlier unused reset link of the account; the current password keeps working until the link is used.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  accountResetLinkCancel: declareRoute({
    id: "accountResetLinkCancel",
    method: "POST",
    path: "/api/v1/accounts/reset-link/cancel",
    input: resetLinkCancelInput,
    reply: linkCancelReply,
    summary: "Cancels an unused password reset link by its link identifier, for a signed-in administrator and the account the page shows.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  invitationCancel: declareRoute({
    id: "invitationCancel",
    method: "POST",
    path: "/api/v1/invitations/cancel",
    input: invitationCancelInput,
    reply: linkCancelReply,
    summary: "Cancels an unused invitation by its link identifier, for a signed-in administrator and the account the page shows.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Story 1.11, spec 3 (D-3, D-13, D-15, D-28): resetting an account's two-step verification and
  // requiring it or removing the requirement. Each is administrator only, binds the page's account,
  // counts as use, is never retried after a bare reset and answers the detail entry. Only the
  // requirement carries the version the page read, which it raises (D-3).
  accountTwoStepReset: declareRoute({
    id: "accountTwoStepReset",
    method: "POST",
    path: "/api/v1/accounts/two-step/reset",
    input: accountTwoStepResetInput,
    reply: accountDetailReply,
    summary:
      "Resets an account's two-step verification, for a signed-in administrator and the account the page shows: its authenticator " +
      "and recovery codes stop working.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  accountTwoStepRequire: declareRoute({
    id: "accountTwoStepRequire",
    method: "POST",
    path: "/api/v1/accounts/two-step/require",
    input: accountTwoStepRequireInput,
    reply: accountDetailReply,
    summary:
      "Requires two-step verification for an account, or removes the requirement, given the version the page read, for a signed-in " +
      "administrator and the account the page shows.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // Story 1.19, build 4b: ending a person's access token, an administrator's own included. Administrator only,
  // binds the page's account, counts as use, takes no version, is never retried after a bare reset and answers
  // the token's entry as it is now.
  accountTokenRevoke: declareRoute({
    id: "accountTokenRevoke",
    method: "POST",
    path: "/api/v1/accounts/tokens/revoke",
    input: accountTokenRevokeInput,
    reply: accessTokenRevokeReply,
    summary: "Revokes an access token of the named account.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // The activity log's read (story 1.14, D-8): administrator only, naming no project, a GET, so it
  // records no use and takes no page binding; it writes nothing and is retried once after a bare
  // reset. No route creates, changes or removes an entry (D-14).
  activity: declareRoute({
    id: "activity",
    method: "GET",
    path: "/api/v1/activity",
    input: activityReadInput,
    reply: activityReadReply,
    summary:
      "The installation's activity log, for a signed-in administrator: entries newest first, filtered by person, kind, " +
      "agent actions and time, at most 500 an answer with a cursor for the next. Changes nothing.",
    class: "administratorOnly",
  }),
  // The settings read (story 1.15, D-2, D-10): administrator only, naming no project, a GET, so it
  // records no use and takes no page binding; it writes nothing and is retried once after a bare
  // reset. A saved key is answered only as its last 4 characters, who saved it and when; a mail server's
  // password as who saved it and when, with none of its characters (story 1.18, D-7).
  settings: declareRoute({
    id: "settings",
    method: "GET",
    path: "/api/v1/settings",
    input: z.object({}).strict(),
    reply: settingsReadReply,
    summary:
      "The installation's settings, for a signed-in administrator: each group's values and version, the email service, sender, " +
      "for an SMTP server its host, port, encryption and user name, never the password, " +
      "whether email is working, and the last failure, and for each secret only whether one is saved, who saved it and when, " +
      "and of a key its last 4 characters, of a password none of its characters; and which kind of host the installation runs on. Changes nothing.",
    class: "administratorOnly",
  }),
  // The Installation group's save (story 1.15, spec 2; D-2, D-3, D-4, D-12): administrator only,
  // binding the page's account and counting as use; a write, never retried after a bare reset. The
  // address is normalised and checked by the loose rule here, so the stored address is never refused;
  // the strict rule applies in the save's step to a changed address only.
  settingsInstallation: declareRoute({
    id: "settingsInstallation",
    method: "POST",
    path: "/api/v1/settings/installation",
    input: settingsInstallationInput,
    reply: settingsInstallationReply,
    summary: "Saves the installation's name and public address, given the group's version; answers the group as stored and what changed.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // The Sign-in group's save (story 1.15, spec 3; D-2, D-5, D-6, D-7, D-12): administrator only,
  // binding the page's account and counting as use; a write, never retried after a bare reset. The
  // period is whole minutes from 15 to 43,200 and the invitation life whole days from 1 to 30. Story
  // 1.16 (spec 2; D-2, D-5) adds whether two-step verification is required for everyone (absent means
  // unchanged); turning it on is refused without a usable deployment key or the saver's own two-step.
  settingsSignIn: declareRoute({
    id: "settingsSignIn",
    method: "POST",
    path: "/api/v1/settings/sign-in",
    input: settingsSignInInput,
    reply: settingsSignInReply,
    summary:
      "Saves the session period, the invitation life, whether standard users may create projects and whether two-step " +
      "verification is required for everyone, given the group's version; answers the group as stored and what changed.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // The Maps group's save (story 1.15, spec 5; D-2, D-9, D-10, D-12): administrator only, binding the
  // page's account and counting as use; a write, never retried after a bare reset. The key is trimmed
  // and checked here; null removes the saved key. It is encrypted with the deployment key, and this
  // route never answers it: its reply holds only its last 4 characters and what changed.
  settingsMaps: declareRoute({
    id: "settingsMaps",
    method: "POST",
    path: "/api/v1/settings/maps",
    input: settingsMapsInput,
    reply: settingsMapsReply,
    summary:
      "Saves, replaces or removes the Google Maps key, given the group's version; stores it encrypted and answers only its " +
      "last 4 characters and what changed.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // The saved Google Maps key, for the browser that draws Google's map (version 6 story 2.7, E07-REQ-01 to 09):
  // person only, naming no project and taking no input, so that every signed-in person gets it and no access token
  // does. A GET, so it records no use and needs no origin check: the session's cookie is SameSite=Lax, and the reply
  // is `no-store` and grants no other origin.
  mapsGoogleKey: declareRoute({
    id: "mapsGoogleKey",
    method: "GET",
    path: "/api/v1/maps/google-key",
    input: z.object({}).strict(),
    reply: mapsGoogleKeyReply,
    summary: "The installation's saved Google Maps key, for a signed-in person's browser; or that none is saved, or that the saved one cannot be read.",
    class: "personOnly",
  }),
  // The Email group's save (story 1.17, spec 1; D-1, D-12, D-13, D-14): administrator only, binding the
  // page's account and counting as use; a write, never retried after a bare reset. Off, or a service
  // with its sender and a key (absent: the saved one is kept). The key is trimmed and checked here,
  // encrypted with the deployment key and never answered. A service's address is never entered. An SMTP
  // server's is (story 1.18, D-3), with its password, kept only for the same host, port and user name (D-8) and
  // never the user name itself. The reply holds a key's last 4 characters and none of a password's (D-7).
  settingsEmail: declareRoute({
    id: "settingsEmail",
    method: "POST",
    path: "/api/v1/settings/email",
    input: settingsEmailInput,
    reply: settingsEmailReply,
    summary:
      "Saves the email service, its sender address and key, or an SMTP server's host, port, encryption, user name and password, " +
      "or turns email off, given the group's version; a saved password is kept only for the same host, port and user name; " +
      "stores the key or password encrypted, and answers what changed and, of a saved key, its last 4 characters, " +
      "or of a saved password who saved it and when and none of its characters.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // The test message (story 1.17, spec 2; D-3, D-6, D-11): administrator only, binding the page's account
  // and counting as use. Sends one message through the saved service, so it is never repeated, not even
  // when the object stops for another release. The recipient is the administrator's stored email.
  settingsEmailTest: declareRoute({
    id: "settingsEmailTest",
    method: "POST",
    path: "/api/v1/settings/email/test",
    input: settingsEmailTestInput,
    reply: settingsEmailTestReply,
    summary:
      "Sends a test message to the signed-in administrator's own email with the saved details; answers whether the service " +
      "accepted it.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // The agent-access save (story 1.19, build 2; D-15, D-17): administrator only, binding the page's account
  // and counting as use; a write, never retried after a bare reset.
  settingsAgentAccess: declareRoute({
    id: "settingsAgentAccess",
    method: "POST",
    path: "/api/v1/settings/agent-access",
    input: settingsAgentAccessInput,
    reply: settingsAgentAccessReply,
    summary: "Turns agent access on or off and sets the longest lifetime of a token; a lower one shortens existing tokens, counted from creation.",
    class: "administratorOnly",
    bindsAccount: true,
    countsAsUse: true,
  }),
  // The deployment key's state (story 1.5, D-18 as ruled).
  deploymentKeyState: declareRoute({
    id: "deploymentKeyState",
    method: "GET",
    path: "/api/v1/deployment-key/state",
    input: z.object({}).strict(),
    reply: deploymentKeyStateReply,
    summary:
      "Whether this installation stores a deployment-key fingerprint and whether the Worker's key is absent, present or " +
      "matches it. Public and read-only; never the fingerprint or anything derived from the key.",
    class: "public",
  }),
} as const;

/** A production route's id (story 1.8, spec 6): the lists of routes each gated operation accepts are typed by it, so a misspelt id does not compile. */
export type RouteId = keyof typeof ROUTES;

export const ROUTE_LIST: readonly RouteDeclaration[] = Object.values(ROUTES);

/** Finds the declarations for a path, whatever their method. */
export function routesForPath(path: string): RouteDeclaration[] {
  return ROUTE_LIST.filter((route) => route.path === path);
}

export type InputCheck<T> = { ok: true; value: T } | { ok: false; field?: string };

/**
 * Checks input against a route's schema. A failure names the first declared field at fault and
 * never carries the value that was sent. An unknown key is itself entered text, so it is never
 * named: the reply names its parent field, or no field at the top level.
 */
export function checkInput<T>(schema: z.ZodType<T>, raw: unknown): InputCheck<T> {
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  const issue = result.error.issues[0];
  if (!issue) return { ok: false };
  const path = issue.path.map(String);
  return path.length > 0 ? { ok: false, field: path.join(".") } : { ok: false };
}
