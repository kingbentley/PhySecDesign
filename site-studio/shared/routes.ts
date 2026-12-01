import { z } from "zod";
import { acceptInput, INVITATION_ROLES, invitationSecretField, inviteInput } from "./invitation";
import { projectCreateReply, projectIdField, projectNameField, projectReply, projectsReply } from "./projects";
import { passwordField, personNameField, SETUP_STATES, setupInput } from "./setup";
import { signInInput, signInPasswordField } from "./signin";
import { RECOVERY_CODE_COUNT, secondStepInput, twoStepConfirmInput, twoStepPasswordInput, twoStepRecoveryCodesInput } from "./twoStep";

// Route declarations (AD-22). Every server address other than the app's own pages and files is
// declared here with its method, path, input schema and reply schema. Only three address spaces
// are allowed: /api/v1/, the MCP endpoint at /mcp and discovery addresses under /.well-known/.
// Route classes (public, read, draft change, ...) are added by story 1.8.

export const API_PREFIX = "/api/v1/";
export const MCP_PATH = "/mcp";
export const WELL_KNOWN_PREFIX = "/.well-known/";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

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
   * Refuses the request unless it comes from the app's own origin and carries the app's header
   * (standing rule 13): requests made before a session exists that create one or an account.
   */
  appOriginOnly?: boolean;
  /**
   * The route reads the session cookie (story 1.3, V-12): the router passes it the request's session
   * and marker cookies, and no other route gets them. A route so flagged that is not a GET must also
   * be `appOriginOnly` (standing rule 13); `server-tests/signin-declarations.test.ts` sweeps for it.
   */
  readsSessionCookie?: boolean;
  /**
   * Whether a request to the route is a counted use of the session (story 1.6, D-1): the router
   * records use for `true` after the origin and input checks, before the handler. Required, with
   * no default, on every non-GET route that reads the session cookie, and absent on a GET (GETs
   * never record use, so the session read stays read-only) and on a route that does not read the
   * cookie; `server-tests/signin-declarations.test.ts` sweeps for both.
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
 * Where a declaration must and must not state `countsAsUse` (story 1.6, D-1), checked by the type
 * checker as well as by the declarations sweep: required on a non-GET route that reads the session
 * cookie, absent everywhere else.
 */
type UseFlag<Method, ReadsCookie> = Method extends "GET"
  ? { countsAsUse?: never }
  : ReadsCookie extends true
    ? { countsAsUse: boolean }
    : { countsAsUse?: never };

function declareRoute<Input extends z.ZodType, Reply extends z.ZodType, Method extends HttpMethod, ReadsCookie extends boolean | undefined = undefined>(
  route: RouteDeclaration<Input, Reply> & { method: Method; readsSessionCookie?: ReadsCookie } & UseFlag<Method, ReadsCookie>,
): RouteDeclaration<Input, Reply> {
  if (!isServerPath(route.path)) throw new Error(`Route ${route.id} is outside the allowed address spaces.`);
  return route;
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
 * name, `null` while set-up is open. Never the token.
 */
export const sessionReply = z.discriminatedUnion("signedIn", [
  z.object({ signedIn: z.literal(false), installationName: z.string().nullable() }).strict(),
  z
    .object({
      signedIn: z.literal(true),
      name: z.string(),
      accountId: z.string(),
      role: z.enum(INVITATION_ROLES),
      installationName: z.string().nullable(),
    })
    .strict(),
]);

export type SessionReply = z.infer<typeof sessionReply>;

/**
 * What a sign-in confirms (story 1.5, D-12): the account's name, or, for an account with two-step
 * verification on, that a second step is needed. The token, the marker and the pending token
 * travel only as cookies.
 */
export const signInReply = z.union([z.object({ name: z.string() }).strict(), z.object({ secondStep: z.literal(true) }).strict()]);

/** What a completed second step confirms: the account's name. The token and marker travel only as cookies. */
export const secondStepReply = z.object({ name: z.string() }).strict();

/** The signed-in account's two-step state (story 1.5, D-12). Never the secret or a code. */
export const twoStepStateReply = z
  .object({
    enabled: z.boolean(),
    recoveryCodesRemaining: z.number().int().min(0).max(RECOVERY_CODE_COUNT),
    availability: z.enum(["available", "no_key", "key_mismatch"]),
    email: z.string(),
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

/** What the invitation page shows (D-10): who invited, to which installation, the email, name and role. */
export const invitationReadReply = z
  .object({
    inviterName: z.string(),
    installationName: z.string(),
    email: z.string(),
    name: z.string(),
    role: z.enum(INVITATION_ROLES),
  })
  .strict();

/** What an accepted invitation confirms: the new account's name. The token and marker travel only as cookies. */
export const acceptInviteReply = z.object({ name: z.string() }).strict();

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
 * The account the page shows (story 1.6, D-8): the random identifier the session read answers. The
 * installation object refuses `account_changed` when the session's account is another.
 */
export const accountIdField = z.string().min(1).max(100);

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
 * the page (`account_changed` otherwise), and the name, 1 to 120 characters after trimming (CA-21).
 */
export const projectCreateInput = z.object({ accountId: accountIdField, name: projectNameField }).strict();

/** A project's record read (D-2): its identifier, in the query string (paths take no parameters). */
export const projectReadInput = z.object({ id: projectIdField }).strict();

export const ROUTES = {
  status: declareRoute({
    id: "status",
    method: "GET",
    path: "/api/v1/status",
    input: z.object({}).strict(),
    reply: statusReply,
    summary: "The running release and the installation's data format and creation time.",
  }),
  setupState: declareRoute({
    id: "setupState",
    method: "GET",
    path: "/api/v1/setup/state",
    input: z.object({}).strict(),
    reply: setupStateReply,
    summary: "Whether set-up is open (no user exists yet) or closed. Public and read-only.",
  }),
  setup: declareRoute({
    id: "setup",
    method: "POST",
    path: "/api/v1/setup",
    input: setupInput,
    reply: setupReply,
    summary: "Creates the first administrator and names the installation, given the set-up code.",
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
      "clears this installation's session cookie when it names no live session.",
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
      "two-step verification on, answers that a second step is needed and sets only the pending sign-in cookie.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: false,
  }),
  // The second sign-in step (story 1.5). Route class (story 1.8): person only.
  secondStep: declareRoute({
    id: "secondStep",
    method: "POST",
    path: "/api/v1/session/second-step",
    input: secondStepInput,
    reply: secondStepReply,
    summary:
      "Completes a pending sign-in with a code from the authenticator app or a recovery code, setting a new session cookie " +
      "and the browser marker and clearing the pending sign-in cookie.",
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
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: false,
  }),
  // A counted use of the session (story 1.6, D-1, D-8): the page's ping. Declared not counted, so the
  // router does not record it; its handler records once and answers from that record.
  // Route class (story 1.8): person only.
  sessionUse: declareRoute({
    id: "sessionUse",
    method: "POST",
    path: "/api/v1/session/use",
    input: z.object({}).strict(),
    reply: sessionUseReply,
    summary: "Records a use of the presented session, which keeps it from ending as idle; answers signed in only when it was live.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: false,
  }),
  // Invitations (story 1.4). The secret travels only in a JSON body, never a path or query (D-1).
  invite: declareRoute({
    id: "invite",
    method: "POST",
    path: "/api/v1/invitations",
    input: inviteInput,
    reply: inviteReply,
    summary:
      "Invites a person by email, name and role, for a signed-in administrator; answers the link once, with its expiry. " +
      "Replaces any earlier invitation for the email.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  invitationRead: declareRoute({
    id: "invitationRead",
    method: "POST",
    path: "/api/v1/invitations/read",
    input: invitationReadInput,
    reply: invitationReadReply,
    summary: "Reads a live invitation by its secret: the inviter's name, the installation's name, the email, name and role.",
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
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: false,
  }),
  // My account (story 1.6, D-8): the account's name and email and its live sessions. A GET, so it
  // records no use. Route class (story 1.8): person only.
  account: declareRoute({
    id: "account",
    method: "GET",
    path: "/api/v1/account",
    input: z.object({}).strict(),
    reply: accountReply,
    summary:
      "The signed-in account's identifier, name and email, and each of its live sessions with its device, last use, " +
      "address and place, the current one first. Never a session's hash or token.",
    readsSessionCookie: true,
  }),
  // My account's changes (story 1.6, D-5, D-7, D-8): each takes the account the page shows.
  // Route class (story 1.8): person only.
  accountName: declareRoute({
    id: "accountName",
    method: "POST",
    path: "/api/v1/account/name",
    input: accountNameInput,
    reply: accountNameReply,
    summary: "Changes the signed-in account's name, for the account the page shows; answers the name as stored.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  // Route class (story 1.8): person only.
  accountPassword: declareRoute({
    id: "accountPassword",
    method: "POST",
    path: "/api/v1/account/password",
    input: accountPasswordInput,
    reply: sessionsEndedReply,
    summary:
      "Changes the signed-in account's password after the current one, counted as a sign-in attempt; ends every other " +
      "session of the account and gives this one a new session cookie and a fresh browser marker.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  // Route class (story 1.8): person only.
  signOutOthers: declareRoute({
    id: "signOutOthers",
    method: "POST",
    path: "/api/v1/account/sessions/sign-out-others",
    input: signOutOthersInput,
    reply: sessionsEndedReply,
    summary: "Ends every other session of the signed-in account and gives this one a new session cookie; answers how many ended.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  // Two-step verification for the signed-in account (story 1.5).
  // Route class (story 1.8): person only.
  twoStepState: declareRoute({
    id: "twoStepState",
    method: "GET",
    path: "/api/v1/account/two-step",
    input: z.object({}).strict(),
    reply: twoStepStateReply,
    summary:
      "The signed-in account's two-step verification: whether it is on, the recovery codes left, whether it is available " +
      "on this installation, and the account's email.",
    readsSessionCookie: true,
  }),
  // Route class (story 1.8): person only.
  twoStepStart: declareRoute({
    id: "twoStepStart",
    method: "POST",
    path: "/api/v1/account/two-step/start",
    input: twoStepPasswordInput,
    reply: twoStepStartReply,
    summary:
      "Starts turning on two-step verification after the password: answers a new authenticator secret once, with its " +
      "set-up identifier and authenticator address. Replaces any earlier set-up.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  // Route class (story 1.8): person only.
  twoStepConfirm: declareRoute({
    id: "twoStepConfirm",
    method: "POST",
    path: "/api/v1/account/two-step/confirm",
    input: twoStepConfirmInput,
    reply: recoveryCodesReply,
    summary: "Turns two-step verification on with the set-up's identifier and a current code; answers 10 recovery codes once.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  // Route class (story 1.8): person only.
  twoStepTurnOff: declareRoute({
    id: "twoStepTurnOff",
    method: "POST",
    path: "/api/v1/account/two-step/turn-off",
    input: twoStepPasswordInput,
    reply: twoStepTurnOffReply,
    summary: "Turns two-step verification off after the password, deleting the secret and every recovery code.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  // Route class (story 1.8): person only.
  twoStepRecoveryCodes: declareRoute({
    id: "twoStepRecoveryCodes",
    method: "POST",
    path: "/api/v1/account/two-step/recovery-codes",
    input: twoStepRecoveryCodesInput,
    reply: freshRecoveryCodesReply,
    summary: "Replaces the recovery codes after the password and a current code; answers the 10 new codes once, with the account's email.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  // Projects (story 1.7, D-2). The access checks are the installation object's, a stop-gap until
  // story 1.8's gate (D-3). The list: a GET, so it records no use. Route class (story 1.8): read.
  projects: declareRoute({
    id: "projects",
    method: "GET",
    path: "/api/v1/projects",
    input: z.object({}).strict(),
    reply: projectsReply,
    summary:
      "The projects of this installation the signed-in account may open, sorted by name, each with its identifier, name " +
      "and creation time, and whether the account may create one.",
    readsSessionCookie: true,
  }),
  // Creating a project: a deliberate action, so it counts as use (story 1.6's D-1). A write: never
  // retried after a bare reset. Route class (story 1.8): person only.
  projectCreate: declareRoute({
    id: "projectCreate",
    method: "POST",
    path: "/api/v1/projects",
    input: projectCreateInput,
    reply: projectCreateReply,
    summary:
      "Creates a project with the given name, for a signed-in administrator and the account the page shows; answers its " +
      "identifier and name as stored. Two projects may share a name.",
    appOriginOnly: true,
    readsSessionCookie: true,
    countsAsUse: true,
  }),
  // A project's record, by its identifier in the query string: a GET, so it records no use.
  // Route class (story 1.8): read.
  project: declareRoute({
    id: "project",
    method: "GET",
    path: "/api/v1/project",
    input: projectReadInput,
    reply: projectReply,
    summary: "A project's identifier and name, for a signed-in account that may open it.",
    readsSessionCookie: true,
  }),
  // The deployment key's state (story 1.5, D-18 as ruled). Route class (story 1.8): public.
  deploymentKeyState: declareRoute({
    id: "deploymentKeyState",
    method: "GET",
    path: "/api/v1/deployment-key/state",
    input: z.object({}).strict(),
    reply: deploymentKeyStateReply,
    summary:
      "Whether this installation stores a deployment-key fingerprint and whether the Worker's key is absent, present or " +
      "matches it. Public and read-only; never the fingerprint or anything derived from the key.",
  }),
} as const;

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
