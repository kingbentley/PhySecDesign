import { z } from "zod";
import type { Actor } from "../../shared/actor";
import type { RouteId } from "../../shared/routes";
import { ACTIVITY_SEED_MAX, ACTIVITY_SEED_ON, ACTIVITY_SEED_START_MAX } from "../../shared/activitySeed";
import { TEST_ROUTES, TEST_ROUTES_ON, type TestRouteId } from "../../shared/testRoutes";
import type { Env } from "../env";
import { TOKEN_HASH_PATTERN } from "../auth/session";
import { ObjectBase } from "../objects/ObjectBase";
import { operationCaller, operationRequestHash, TokenOperations } from "../objects/tokenOperations";
import { emailField, personNameField, type SetupState } from "../../shared/setup";
import { signInEmailField } from "../../shared/signin";
import {
  addressField,
  createFirstAdministratorInput,
  parseOperationInput,
  setupAttemptInput,
  SetupStore,
  USERS_TABLE,
  type FirstAdministratorCreated,
  type SetupAttemptCounted,
} from "./setupStore";
import {
  accountIdField,
  completeSignInInput,
  discardPendingInput,
  endSessionInput,
  cookiesInput,
  recordUseInput,
  secondStepOperationInput,
  signInAttemptInput,
  SignInStore,
  type AccountSessionsListed,
  type OtherSessionsEnded,
  type SessionEnded,
  type SessionInfo,
  type SignInAttemptCounted,
  type SignInCompleted,
  type SignInCompletion,
} from "./signInStore";
import {
  acceptInvitationInput,
  createInvitationInput,
  invitationInfoInput,
  invitationSecretHash,
  InvitationStore,
  type InvitationAccepted,
  type InvitationCreated,
  type InvitationInfo,
} from "./invitationStore";
import {
  accountProfileInput,
  AccountStore,
  changeNameInput,
  changePasswordInput,
  type AccountProfile,
  type NameChanged,
  type PasswordChanged,
} from "./accountStore";
import { deploymentKeyField, deploymentKeyStateInput, keyAttempt, KeyGuard, type DeploymentKeyState, type KeyStatus } from "./keyGuard";
import { AccountAdminStore } from "./accountAdminStore";
import {
  prepareResetLink,
  resetLinkInfoInput,
  ResetLinkStore,
  useResetLinkInput,
  type PreparedResetLink,
  type ResetLinkInfo,
  type ResetLinkIssued,
} from "./resetLinkStore";
import { linkIdField } from "../../shared/resetLink";
import {
  adminRecoveryAttemptInput,
  adminRecoveryInfoInput,
  AdminRecoveryStore,
  adminRecoveryUseInput,
  type AdminRecoveryAttemptCounted,
  type AdminRecoveryInfo,
} from "./adminRecoveryStore";
import { accountVersionField, installationRole, type AccountDetailReply, type AccountEntry, type AccountsReply } from "../../shared/accounts";
import { Gate, gateField, type Admitted, type GateInput } from "./gate";
import { MembershipStore } from "./membershipStore";
import { ProjectStore, type ProjectsListed } from "./projectStore";
import type { ProjectAdmission } from "../project-room/admission";
import {
  memberRole,
  membershipVersionField,
  projectIdField,
  projectNameField,
  workScopeNameField,
  type AllProjectsReply,
  type ProjectCreated,
  type ProjectMember,
  type ProjectMembersReply,
} from "../../shared/projects";
import { OperationRefusal } from "../objects/ObjectBase";
import { ACTIVITY_GROUP_IDS, activityCursorField, ACTIVITY_READ_MAX, parseActivityCursor, type ActivityReadReply } from "../../shared/activity";
import { ActivityLog } from "./activityLog";
import { SettingsStore, type MapKeyRead, type StoredSettings } from "./settingsStore";
import { EmailStore, type EmailDetails, type EmailDetailsRead } from "./emailStore";
import { EMAIL_JOB_KIND, EmailJob } from "./emailJob";
import { AgentAccessStore } from "./agentAccessStore";
import { ACCESS_TOKENS_JOB_KIND, TokenJob } from "./tokenJob";
import { PENDING_SIGN_INS_JOB_KIND, PendingSignInJob } from "./pendingSignInJob";
import { accessTokensInput, createAccessTokenInput, revokeAccessTokenInput, TokenStore, type AccessTokenAnswered } from "./tokenStore";
import { TokenRates } from "./tokenRates";
import { invitationMessage, testMessage } from "../email/messages";
import { cleanedWords, factsOf, hiddenKey, hiddenPassword, type EmailMessage } from "../email/sender";
import { isWellFormedInvitationSecret, type InvitationEmailReply } from "../../shared/invitation";
import {
  emailSenderField,
  emailServiceKeyField,
  HTTP_EMAIL_SERVICES,
  smtpEncryptionField,
  smtpHostField,
  smtpPasswordField,
  smtpPasswordIsUser,
  smtpPortField,
  smtpUserField,
} from "../../shared/email";
import { accessTokenIdField, accessTokenMaxDaysField, operationIdField, type AccessTokensReply } from "../../shared/accessTokens";
import {
  agentAccessEnabledField,
  invitationDaysField,
  mapsKeyField,
  publicAddressValue,
  requireTwoStepField,
  secretAssociatedData,
  sessionIdleMinutesField,
  settingsVersionField,
  standardUsersCreateField,
  type SettingsAgentAccessReply,
  type SettingsEmailReply,
  type SettingsEmailTestReply,
  type SettingsInstallationReply,
  type SettingsMapsReply,
  type SettingsSignInReply,
  sentInstallationNameField,
} from "../../shared/settings";
import {
  accountCheckInput,
  confirmTwoStepInput,
  renewRecoveryCodesInput,
  startTwoStepInput,
  turnOffTwoStepInput,
  twoStepStateInput,
  TwoStepStore,
  type AccountCheckCounted,
  type RecoveryCodesMade,
  type TokenExpiryRefused,
  type TwoStepConfirmed,
  type TwoStepStarted,
  type TwoStepState,
  type TwoStepTurnedOff,
} from "./twoStepStore";

// The installation object: one per installation, always named "installation" (AD-2). It holds
// users, sessions, invitations, the project catalogue, settings, tokens, the activity log and the
// job table as the stories add them. From story 1.2 it holds users, the installation's name and
// public address, and the set-up code's fingerprint and wrong-code counts; from story 1.3 its
// identifier, sessions, sign-in failure counts and tickets (signInStore.ts); from story 1.4 its
// invitations (invitationStore.ts); from story 1.5 the deployment key's fingerprint (keyGuard.ts)
// and two-step verification: secrets, set-ups, recovery codes and account checks (twoStepStore.ts);
// from story 1.6 the person's own name and password change (accountStore.ts), with marker floors;
// from story 1.7 the project catalogue (projectStore.ts); from story 1.8 project membership
// (membershipStore.ts) and the access gate's object half (gate.ts); from story 1.9 account
// administration (accountAdminStore.ts) and each account's version; from story 1.10 each account's
// last sign-in, the Users read, the detail read, and the administrator's rename, email change and
// sign out everywhere; from story 1.11 password reset links (resetLinkStore.ts) and cancelling one
// invitation or reset link by its link id, and an administrator's two-step reset and requirement;
// from story 1.13 the administrator recovery code's current, replaced and used fingerprints
// (adminRecoveryStore.ts), counted in set-up's tables; from story 1.14 the activity log
// (activityLog.ts), its one writer and reader, given to every store that records an entry; from
// story 1.15 the settings an administrator changes and the saved secrets (settingsStore.ts), their
// one writer and reader; from story 1.17 the Email group and the messages waiting to be sent
// (emailStore.ts), and the object's first alarm work, the job that sends them (emailJob.ts); from story
// 1.19 the agent-access setting (agentAccessStore.ts), people's access tokens, as hashes (tokenStore.ts), the
// alarm work that records their expiries and deletes them 30 days after their end (tokenJob.ts), and the results of
// the changes agents made here (../objects/tokenOperations.ts), which only the test build's change route makes: a project's are kept in its own store.
// The same alarm records each two-step sign-in whose second step never came, at its expiry (SCRUM-345, pendingSignInJob.ts).

/**
 * The routes `admit` serves (story 1.8, D-2): the gate's test routes (D-6) but the draft change, which has an
 * operation of its own (`TEST_CHANGE_ROUTES`). A project-room route is not served here: it is decided in
 * `projectRecord`, whose answer the entry passes to the room in the same request (story 2.1).
 */
export const ADMIT_ROUTES = ["testProjectRead", "testPersonOnly"] as const satisfies readonly TestRouteId[];

/**
 * The production routes `admit` also serves (story 1.8, spec 5): the use ping, which is decided by
 * the gate (person only) and then records its use through the ungated `recordUse` (D-7).
 */
export const ADMIT_PRODUCTION_ROUTES = ["sessionUse"] as const satisfies readonly RouteId[];

/** The one route `testChange` serves, and the table it writes its changes to: both in the test build alone (story 1.19, build 8). */
export const TEST_CHANGE_ROUTES = ["testProjectChange"] as const satisfies readonly TestRouteId[];
export const TEST_CHANGES_TABLE = "test_changes";

/** `admit`'s input: the gate input the router built, passed unchanged by the handler. */
export const admitInput = z.object({ gate: gateField }).strict();

/**
 * `admitToken`'s input (story 1.19, D-6): the SHA-256 of the presented access token, null when it is not shaped as
 * one, never the token; the gated route's id; and the request's address key, under which a token not accepted is
 * counted (build 7, D-10).
 */
export const admitTokenInput = z
  .object({ token: z.string().regex(TOKEN_HASH_PATTERN).nullable(), route: z.string().min(1).max(100), address: addressField })
  .strict();

/**
 * The membership functions' operations and the one route each accepts (story 1.8, D-2, D-10). The
 * project is the gate input's (the route's `projectId`), the page binding the gate input's
 * `accountId`; the operation input adds only the member, the role and the base version.
 */
export const MEMBERSHIP_ROUTES = {
  projectMembers: ["projectMembers"],
  addProjectMember: ["projectMemberAdd"],
  changeProjectMemberRole: ["projectMemberRole"],
  removeProjectMember: ["projectMemberRemove"],
} as const satisfies Record<string, readonly RouteId[]>;

export const projectMembersOperationInput = z.object({ gate: gateField }).strict();
export const addProjectMemberInput = z.object({ gate: gateField, memberId: accountIdField, role: memberRole }).strict();
export const changeProjectMemberRoleInput = z
  .object({ gate: gateField, memberId: accountIdField, role: memberRole, version: membershipVersionField })
  .strict();
export const removeProjectMemberInput = z.object({ gate: gateField, memberId: accountIdField, version: membershipVersionField }).strict();

/**
 * The project operations and the route each accepts (story 1.8, D-2, spec 4). The record's project
 * is the gate input's (the route's `id`) and the create's page binding the gate input's `accountId`;
 * the create's operation input adds only the name.
 */
export const PROJECT_ROUTES = {
  listProjects: ["projects"],
  createProject: ["projectCreate"],
  projectRecord: ["project", "projectChange", "projectNews"],
  // Story 1.12, spec 1 (D-2): every project with its member count, for Administration.
  listAllProjects: ["allProjects"],
} as const satisfies Record<string, readonly RouteId[]>;

/**
 * Account administration's operations and the one route each accepts (story 1.9, D-4). The routes
 * name no project; the role change's page binding is the gate input's `accountId`, and its operation
 * input adds only the person, the role and the base version.
 */
export const ACCOUNT_ADMIN_ROUTES = {
  listAccounts: ["accounts"],
  accountDetail: ["accountDetail"],
  changeAccountRole: ["accountRole"],
  deactivateAccount: ["accountDeactivate"],
  reactivateAccount: ["accountReactivate"],
  renameAccount: ["accountRename"],
  changeAccountEmail: ["accountEmail"],
  signAccountOut: ["accountSignOut"],
  // Story 1.11, spec 1 (D-2, D-10): issuing a reset link and cancelling one.
  issueResetLink: ["accountResetLink"],
  cancelResetLink: ["accountResetLinkCancel"],
  // Story 1.11, spec 3 (D-13, D-15): resetting an account's two-step verification and requiring it.
  resetAccountTwoStep: ["accountTwoStepReset"],
  requireAccountTwoStep: ["accountTwoStepRequire"],
  // Story 1.19, build 4b: ending a person's access token.
  revokeAccountToken: ["accountTokenRevoke"],
} as const satisfies Record<string, readonly RouteId[]>;

/** What an email change or sign out everywhere answers the Worker (`withEndedSession`, SCRUM-307). */
export type AccountEntryEnding = AccountEntry & { endedSession?: string };

export const listAccountsInput = z.object({ gate: gateField }).strict();
/** The detail read (story 1.10, D-2): the person. */
export const accountDetailOperationInput = z.object({ gate: gateField, userId: accountIdField }).strict();
export const changeAccountRoleInput = z.object({ gate: gateField, userId: accountIdField, role: installationRole, version: accountVersionField }).strict();
/** A deactivation or reactivation (story 1.9, D-4): the person and the base version. */
export const accountStateOperationInput = z.object({ gate: gateField, userId: accountIdField, version: accountVersionField }).strict();
/** The administrator's rename (story 1.10, D-10): the person, the new name and the base version. */
export const renameAccountInput = z.object({ gate: gateField, userId: accountIdField, name: personNameField, version: accountVersionField }).strict();
/** The administrator's email change (story 1.10, D-11): the person, the new email (normalised) and the base version. */
export const changeAccountEmailInput = z.object({ gate: gateField, userId: accountIdField, email: emailField, version: accountVersionField }).strict();
/** The administrator's sign out everywhere (story 1.10, D-16): the person; no version. */
export const signAccountOutInput = z.object({ gate: gateField, userId: accountIdField }).strict();
/** Issuing a reset link (story 1.11, D-2): the person; no version (D-3). The issuer is the gate's actor. */
export const issueResetLinkInput = z.object({ gate: gateField, userId: accountIdField }).strict();
/** Cancelling a reset link or an invitation (story 1.11, D-10): its link id. */
export const cancelLinkInput = z.object({ gate: gateField, linkId: linkIdField }).strict();
/**
 * Resetting an account's two-step verification (story 1.11, D-13): the person; no version (D-3). And the Worker's
 * key, whose state decides whether a required account could set it up again (SCRUM-321).
 */
export const resetAccountTwoStepInput = z.object({ gate: gateField, userId: accountIdField, deploymentKey: deploymentKeyField }).strict();
/**
 * Requiring two-step verification or removing the requirement (story 1.11, D-15): the person, the
 * value and the base version, and the Worker's key (story 1.5, D-22), whose state decides whether a
 * requirement can be set up.
 */
export const requireAccountTwoStepInput = z
  .object({ gate: gateField, userId: accountIdField, required: z.boolean(), version: accountVersionField, deploymentKey: deploymentKeyField })
  .strict();
/** Ending a person's access token (story 1.19, build 4b): the person and the token's id; no version. */
export const revokeAccountTokenInput = z.object({ gate: gateField, userId: accountIdField, tokenId: accessTokenIdField }).strict();

export const listProjectsInput = z.object({ gate: gateField }).strict();
export const createProjectInput = z.object({ gate: gateField, name: projectNameField, scopeName: workScopeNameField }).strict();
/** An admitted request to one project (story 2.1): the gate input, and a change's operation identifier, whose age is judged first. */
export const projectRecordInput = z.object({ gate: gateField, operationId: operationIdField }).strict();
/** What the entry notes after a project's store saved a change (story 2.1): the project and the time. */
export const recordProjectActivityInput = z.object({ projectId: projectIdField, at: z.number().int().min(0).max(8_640_000_000_000_000) }).strict();
/** The administrator's read of every project (story 1.12, D-2): the gate input only. */
export const listAllProjectsInput = z.object({ gate: gateField }).strict();

/**
 * The account and session operations the gate decides and the routes each accepts (story 1.8, D-2,
 * spec 5). The profile serves My account's read and the password change's first read; the account
 * check serves the password change, the three two-step routes that check a password and, from story
 * 1.19, making an access token, each purpose only on its own route (`ACCOUNT_CHECK_ROUTE_OF_PURPOSE`). The page binding of the name change,
 * the password change, sign-out-others and the two-step changes (SCRUM-298) is the gate input's `accountId` (D-9).
 */
export const ACCOUNT_ROUTES = {
  accountProfile: ["account", "accountPassword"],
  accountSessions: ["account"],
  changeName: ["accountName"],
  changePassword: ["accountPassword"],
  endOtherSessions: ["signOutOthers"],
  accountCheck: ["accountPassword", "twoStepStart", "twoStepTurnOff", "twoStepRecoveryCodes", "accessTokenCreate"],
} as const satisfies Record<string, readonly RouteId[]>;

/**
 * The person's access tokens' operations and the one route each accepts (story 1.19, build 3; D-2, D-5): the list,
 * the completion of a new token's password check (`accountCheck`, above), and ending one. Person only.
 */
export const TOKEN_ROUTES = {
  accessTokens: ["accessTokens"],
  createAccessToken: ["accessTokenCreate"],
  revokeAccessToken: ["accessTokenRevoke"],
} as const satisfies Record<string, readonly RouteId[]>;

/**
 * Two-step verification's operations the gate decides and the route each accepts (story 1.8, D-2,
 * spec 6): the state read and the four completions. Their password checks go through `accountCheck`
 * (`ACCOUNT_ROUTES`).
 */
export const TWO_STEP_ROUTES = {
  twoStepState: ["twoStepState"],
  startTwoStep: ["twoStepStart"],
  confirmTwoStep: ["twoStepConfirm"],
  turnOffTwoStep: ["twoStepTurnOff"],
  renewRecoveryCodes: ["twoStepRecoveryCodes"],
} as const satisfies Record<string, readonly RouteId[]>;

/** The account's session list (story 1.6, D-4): the gate input only (story 1.8, spec 5). */
export const accountSessionsInput = z.object({ gate: gateField }).strict();
/** "Sign out everywhere else" (story 1.6, D-7): the gate input, which carries the page's account. */
export const endOtherSessionsInput = z.object({ gate: gateField }).strict();

/** The invitation operation the gate decides and the route it accepts (story 1.8, D-2, spec 4). */
export const INVITATION_ROUTES = {
  createInvitation: ["invite"],
  // Story 1.11, spec 1 (D-10): cancelling one invitation by its link id.
  cancelInvitation: ["invitationCancel"],
} as const satisfies Record<string, readonly RouteId[]>;

/**
 * Emailing a live invitation's own link (story 1.17, spec 6; D-10) and the one route it accepts: kept apart
 * from the invitation's own operations, since it sends a message and writes no invitation.
 */
export const INVITATION_EMAIL_ROUTES = {
  emailInvitation: ["invitationEmail"],
} as const satisfies Record<string, readonly RouteId[]>;

/**
 * "Email it"'s operation input (story 1.17, spec 6; D-10, D-12): the gate input (which carries the page's
 * account), the live invitation's secret as the panel holds it, which the Worker has checked is shaped as
 * the server issues them, and the Worker's key (story 1.5, D-22). Never a recipient, a name or any text.
 */
export const emailInvitationInput = z
  .object({ gate: gateField, secret: z.string().refine(isWellFormedInvitationSecret), deploymentKey: deploymentKeyField })
  .strict();

/**
 * The activity log's read and the one route it accepts (story 1.14, D-8): administrator only, naming
 * no project; it writes nothing. No route writes the log (D-14).
 */
export const ACTIVITY_ROUTES = {
  activityRead: ["activity"],
} as const satisfies Record<string, readonly RouteId[]>;

/**
 * The read's operation input (D-8): the gate input, the filters (the person's account id, the group,
 * `true` for agents' entries alone (story 1.19, D-19), the first time's range in milliseconds, `from`
 * inclusive and `to` exclusive), the cursor and the number of entries. The route has checked the query
 * string; the times arrive as milliseconds.
 */
export const activityReadOperationInput = z
  .object({
    gate: gateField,
    person: accountIdField.optional(),
    group: z.enum(ACTIVITY_GROUP_IDS).optional(),
    agents: z.literal(true).optional(),
    from: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
    to: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
    before: activityCursorField.optional(),
    limit: z.number().int().min(1).max(ACTIVITY_READ_MAX),
  })
  .strict();

/**
 * The settings operations and the route each accepts (story 1.15, D-2): administrator only, naming no
 * project. The read writes nothing; the Installation save is spec 2's, the Sign-in save spec 3's, the
 * Maps save is spec 5's. Story 1.17 (spec 1) adds the Email save, story 1.19 agent access.
 */
export const SETTINGS_ROUTES = {
  settingsRead: ["settings"],
  // Version 6 story 2.7: the one route by which the saved Google Maps key leaves the server. Person only.
  mapsGoogleKey: ["mapsGoogleKey"],
  settingsInstallation: ["settingsInstallation"],
  settingsSignIn: ["settingsSignIn"],
  settingsMaps: ["settingsMaps"],
  settingsEmail: ["settingsEmail"],
  // Story 1.17, spec 2: the test message.
  settingsEmailTest: ["settingsEmailTest"],
  // Story 1.19, build 2.
  settingsAgentAccess: ["settingsAgentAccess"],
} as const satisfies Record<string, readonly RouteId[]>;

/** The settings read's operation input (D-2): the gate input only. */
export const settingsReadInput = z.object({ gate: gateField }).strict();

/**
 * The Installation save's operation input (spec 2; D-2, D-3, D-4): the gate input (which carries the
 * page's account), the version the page read, the name as sent and the public address as the route
 * normalised it (an origin by the loose rule). The strict rules are the save's, for a changed value.
 */
export const settingsInstallationOperationInput = z
  .object({ gate: gateField, version: settingsVersionField, installationName: sentInstallationNameField, publicAddress: publicAddressValue })
  .strict();

/**
 * The Email save's operation input (story 1.17, spec 1; D-1, D-12, D-13): the gate input (which carries
 * the page's account), the version the page read, and off alone, or a service with its sender and, when
 * one was sent, its key with the Worker's key (story 1.5, D-22), or an SMTP server's details with its
 * password, likewise (story 1.18, spec 2), which is not its user name.
 */
export const settingsEmailOperationInput = z.discriminatedUnion("service", [
  z.object({ gate: gateField, version: settingsVersionField, service: z.literal("off") }).strict(),
  z
    .object({
      gate: gateField,
      version: settingsVersionField,
      service: z.enum(HTTP_EMAIL_SERVICES),
      sender: emailSenderField,
      key: emailServiceKeyField.optional(),
      deploymentKey: deploymentKeyField,
    })
    .strict(),
  z
    .object({
      gate: gateField,
      version: settingsVersionField,
      service: z.literal("smtp"),
      sender: emailSenderField,
      host: smtpHostField,
      port: smtpPortField,
      encryption: smtpEncryptionField,
      user: smtpUserField,
      password: smtpPasswordField.optional(),
      deploymentKey: deploymentKeyField,
    })
    .strict()
    .refine(({ user, password }) => password === undefined || !smtpPasswordIsUser(password, user), { path: ["password"] }),
]);

/**
 * The test message's operation input (story 1.17, spec 2): the gate input (which carries the page's
 * account), the version the page read and the Worker's key (story 1.5, D-22). No recipient.
 */
export const settingsEmailTestOperationInput = z.object({ gate: gateField, version: settingsVersionField, deploymentKey: deploymentKeyField }).strict();

/**
 * The agent-access save's operation input (story 1.19, build 2): the gate input (which carries the page's
 * account), the version the page read, whether agents may connect and the longest lifetime of a token.
 */
export const settingsAgentAccessOperationInput = z
  .object({ gate: gateField, version: settingsVersionField, enabled: agentAccessEnabledField, maxDays: accessTokenMaxDaysField })
  .strict();

/**
 * "Forgot password"'s operation input (story 1.17, spec 5; D-5, D-12): the email as the route normalised it,
 * the request's network address key and the Worker's key (story 1.5, D-22), absent when it has none.
 */
export const askPasswordResetInput = z.object({ email: signInEmailField, address: addressField, deploymentKey: deploymentKeyField }).strict();

/**
 * The Sign-in save's operation input (spec 3; D-2, D-5, D-6, D-7): the gate input (which carries the
 * page's account), the version the page read, the session period in whole minutes, the invitation life
 * in whole days and whether standard users may create projects, each within the route's bounds; and,
 * from story 1.16 (spec 2; D-2, D-5), whether two-step verification is required for everyone (absent
 * means unchanged) and the Worker's key (story 1.5, D-22), sent only when it is true.
 */
export const settingsSignInOperationInput = z
  .object({
    gate: gateField,
    version: settingsVersionField,
    sessionIdleMinutes: sessionIdleMinutesField,
    invitationDays: invitationDaysField,
    standardUsersCreate: standardUsersCreateField,
    requireTwoStep: requireTwoStepField.optional(),
    deploymentKey: deploymentKeyField,
  })
  .strict();

/** The key's reading for a browser (version 6 story 2.7): the gate input and the Worker's key (story 1.5, D-22). */
export const mapsGoogleKeyOperationInput = z.object({ gate: gateField, deploymentKey: deploymentKeyField }).strict();

/**
 * The Maps save's operation input (spec 5; D-2, D-9): the gate input (which carries the page's
 * account), the version the page read, the Google Maps key as the route trimmed and checked it, or
 * null to remove the saved key, and the Worker's key (story 1.5, D-22), sent only with a key.
 */
export const settingsMapsOperationInput = z
  .object({ gate: gateField, version: settingsVersionField, googleMapsKey: mapsKeyField.nullable(), deploymentKey: deploymentKeyField })
  .strict();

export interface InstallationStatus {
  dataFormat: number;
  createdAt: string;
}

export class Installation extends ObjectBase<Env> {
  protected readonly objectKind = "installation";
  readonly setup: SetupStore;
  readonly signIn: SignInStore;
  readonly invitations: InvitationStore;
  /**
   * The deployment-key guard (story 1.5): the key arrives in an operation's input (D-22), but for the email
   * job, which reads it from `env` (story 1.17, D-4).
   */
  readonly keyGuard: KeyGuard;
  /** Two-step verification's storage and account actions (story 1.5). */
  readonly twoStep: TwoStepStore;
  /** The person's own profile, name and password change (story 1.6, spec 3). */
  readonly account: AccountStore;
  /** The project catalogue (story 1.7, spec 1). */
  readonly projects: ProjectStore;
  /** Project membership (story 1.8, D-1): the table and the read the gate uses. */
  readonly memberships: MembershipStore;
  /** The access gate's object half (story 1.8, D-2). */
  readonly gate: Gate;
  /** Account administration (story 1.9, D-4): the accounts read, the role change, deactivation and reactivation. */
  readonly accountAdmin: AccountAdminStore;
  /** Password reset links (story 1.11, D-1). */
  readonly resetLinks: ResetLinkStore;
  /** The administrator recovery code (story 1.13, spec 2): fingerprints only, never a code. */
  readonly adminRecovery: AdminRecoveryStore;
  /** The activity log (story 1.14, D-1): its one writer and reader. */
  readonly activityLog: ActivityLog;
  /** The installation's settings and saved secrets (story 1.15, D-1, D-2): their one writer and reader. */
  readonly settings: SettingsStore;
  /** The Email group (story 1.17, D-19): its one writer and reader. */
  readonly email: EmailStore;
  /** The agent-access setting (story 1.19, D-15): its one writer and reader. */
  readonly agentAccess: AgentAccessStore;
  /** People's access tokens (story 1.19, D-15): hashes only, never a token. */
  readonly tokens: TokenStore;
  /** The job that records the expiries of access tokens and deletes ended ones (story 1.19, build 4; D-18). */
  readonly tokenJob: TokenJob;
  /** Records each second step that never came, at its expiry (SCRUM-345). */
  readonly pendingSignInJob: PendingSignInJob;
  /** The job that sends waiting messages (story 1.17, spec 4; D-4). */
  readonly emailJob: EmailJob;
  /**
   * The results of the changes made here with access tokens, each kept at least until 24 hours after its
   * identifier's time and deleted later (story 1.19, build 8; D-14).
   */
  readonly tokenOperations: TokenOperations;
  /**
   * The deciding clock of `testChange`, which a test replaces (story 1.19, build 8). The field is in every build;
   * only `testChange`, which the test build alone has, reads it.
   */
  testChangeClock: { now(): number } = { now: () => Date.now() };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // The activity log first (story 1.14, D-1): it reads no other table, and every store that records
    // an entry receives it.
    this.activityLog = new ActivityLog(ctx.storage);
    this.keyGuard = new KeyGuard(ctx.storage);
    this.setup = new SetupStore(ctx.storage, this.activityLog);
    // The settings (story 1.15, D-2) right after the set-up store, whose `settings` row they read, and
    // before the sign-in store: they read only their own tables and `settings`.
    this.settings = new SettingsStore(ctx.storage, this.activityLog);
    // The Email group (story 1.17, spec 1) after the settings, which hold its key and the public address,
    // and the key guard, which decrypts that key for a send (spec 2).
    this.email = new EmailStore(ctx.storage, this.settings, this.keyGuard, env.EMAIL_STAND_IN);
    // Agent access (story 1.19, build 2) after the settings, which hold the public address and write its entries.
    // A lower longest lifetime shortens tokens through the token store, built after this one (build 4).
    this.agentAccess = new AgentAccessStore(ctx.storage, this.settings, (maxDays, actor, at) => this.tokens.lowerMaximum(maxDays, actor, at));
    // After the set-up store, whose `users` and `settings` tables the sign-in store reads.
    // The sign-in store reads the session period through the settings (story 1.15, spec 3; D-5).
    // Story 1.17 (spec 5, D-11): the signed-out session read says whether email is working.
    this.signIn = new SignInStore(ctx.storage, this.activityLog, this.settings, this.email);
    // Password reset links (story 1.11, D-1), after the sign-in store; they read `users` and
    // `settings` only when an operation runs. After the Email group too, whose waiting requests a
    // cancel drops (story 1.17, D-26). A use ends the account's access tokens through the token store,
    // built after this one (story 1.19, D-3).
    this.resetLinks = new ResetLinkStore(ctx.storage, this.signIn, this.activityLog, this.email, (which, reason, actor, at) => {
      this.tokens.end(which, reason, actor, at);
    });
    // The email job (story 1.17, spec 4) after the reset links it makes. An alarm has no request to bring
    // the deployment key, so the job, and nothing else in the object, reads it from `env` (D-4).
    this.emailJob = new EmailJob(ctx.storage, this.schedule, this.email, this.resetLinks, this.settings, this.activityLog, () => this.env.DEPLOYMENT_KEY);
    this.alarmHandlers.set(EMAIL_JOB_KIND, () => this.emailJob.run());
    // Project membership, beside the projects table (story 1.8, D-1), and the access gate after the
    // sign-in store, whose session cookie hash it uses (D-2). The gate reads `users`, `sessions`,
    // `projects` and `project_members` only when an operation decides, after every table exists.
    // A removal takes the project out of the member's access tokens, whose store is built after this one
    // (story 1.19, CG-28).
    this.memberships = new MembershipStore(ctx.storage, this.activityLog, (accountId, projectId) => {
      this.tokens.dropProject(accountId, projectId);
    });
    // The gate reads the session period through the settings, in its deciding step (story 1.15, D-5).
    // Agent access and the access tokens, whose store is built after it, for a token's requests (story 1.19, build 5).
    // The limits' counts live in this object's memory alone, so a restart starts them again (build 7, CA-43).
    this.gate = new Gate(ctx.storage, this.signIn, this.memberships, this.settings, this.agentAccess, () => this.tokens, new TokenRates());
    // After both: invitations read users, settings and sessions, and start sessions (story 1.4); the
    // gate decides who may invite (story 1.8); accepting adds the invited projects' memberships
    // (story 1.10, D-6).
    // The invitation life is read through the settings when an invitation is issued (story 1.15, D-6).
    this.invitations = new InvitationStore(ctx.storage, this.signIn, this.gate, this.memberships, this.activityLog, this.settings);
    // After the sign-in store, whose sessions and counting it uses, and the key guard.
    // The gate decides its account checks (story 1.8, spec 5).
    // A new access token's check asks the token store's rules, built after this one, when it is decided (story 1.19, D-2).
    this.twoStep = new TwoStepStore(ctx.storage, this.signIn, this.keyGuard, this.gate, this.activityLog, (accountId, expiresInDays, now) =>
      this.tokens.newTokenRefusal(accountId, expiresInDays, now),
    );
    // The second sign-in step reads and changes the two-step rows through this (story 1.5, spec 3).
    this.signIn.attachTwoStep(this.twoStep);
    // The session list and sign-out-others decide through the gate, built after this store (story 1.8, spec 5).
    this.signIn.attachGate(this.gate);
    // After both: the password change completes the two-step store's counted check (story 1.6); the
    // gate decides each account operation (story 1.8, spec 5).
    // The password change cancels the account's reset links (story 1.11, D-22).
    this.account = new AccountStore(ctx.storage, this.signIn, this.twoStep, this.gate, this.resetLinks, this.activityLog);
    // Access tokens (story 1.19, build 3) after the two-step store, whose counted check making one completes, and
    // agent access. They read `users`, `projects` and `project_members` only when an operation runs.
    this.tokens = new TokenStore(ctx.storage, this.gate, this.signIn, this.twoStep, this.agentAccess, this.activityLog);
    this.tokenOperations = new TokenOperations(ctx.storage);
    // The tokens' alarm work (build 4; D-18), which also deletes the results of `tokenOperations` past their day.
    this.tokenJob = new TokenJob(ctx.storage, this.schedule, this.tokens, this.tokenOperations);
    this.alarmHandlers.set(ACCESS_TOKENS_JOB_KIND, () => this.tokenJob.run());
    this.pendingSignInJob = new PendingSignInJob(this.schedule, this.signIn);
    this.alarmHandlers.set(PENDING_SIGN_INS_JOB_KIND, () => this.pendingSignInJob.run());
    // After the gate, which decides who may list, create and read (story 1.8, D-2). A standard
    // creator's Editor row is written through the membership store, and the list's `canCreate` reads
    // the setting through the settings (story 1.15, spec 4; D-7, D-8).
    this.projects = new ProjectStore(ctx.storage, this.gate, this.activityLog, this.memberships, this.settings);
    // After the set-up store, whose `users` table it reads and writes, and after the sign-in and
    // invitation stores, whose sessions a deactivation ends and whose invitations it cancels (story 1.9),
    // and the reset link store, whose links it issues and cancels (story 1.11).
    // The two-step store, whose rows a two-step reset deletes (story 1.11, D-13). The token store, whose
    // tokens a deactivation ends (story 1.19, CG-27) and the detail lists, with the agent-access setting (build 4b).
    this.accountAdmin = new AccountAdminStore(ctx.storage, this.signIn, this.invitations, this.resetLinks, this.twoStep, this.activityLog, this.settings, this.tokens, this.agentAccess);
    // The administrator recovery code (story 1.13, spec 2), after every store whose rows a use changes:
    // set-up's counting tables and users, sessions and markers, two-step rows, reset links and access tokens.
    this.adminRecovery = new AdminRecoveryStore(ctx.storage, this.setup, this.signIn, this.twoStep, this.resetLinks, this.activityLog, this.tokens);

    this.ops.set("status", {
      run: (): InstallationStatus => {
        const meta = this.readMeta();
        return { dataFormat: meta.formatVersion, createdAt: meta.createdAt };
      },
    });

    // Whether set-up is open: the only fact the public set-up state route reveals (CA-52).
    this.ops.set("setupState", {
      run: (): { state: SetupState } => ({ state: this.setup.isOpen() ? "open" : "closed" }),
    });

    // Raises the wrong-code counts for one set-up attempt, before the Worker checks its code. The
    // fingerprint is the configured code's (see server/auth/setupCode.ts), never the entered code's.
    // Answers a one-time ticket, valid 5 minutes, that the create below requires.
    this.ops.set("setupAttempt", {
      run: (raw): Promise<SetupAttemptCounted> => {
        const input = parseOperationInput(setupAttemptInput, raw);
        return this.setup.attempt(input.address, input.fingerprint, Date.now(), () => Date.now());
      },
    });

    // Creates the first administrator after the Worker accepted the code and hashed the password,
    // consuming the ticket from that request's counted attempt.
    // Synchronous from check to insert, so two requests at once leave one administrator.
    this.ops.set("createFirstAdministrator", {
      run: (raw): Promise<FirstAdministratorCreated> => {
        const input = parseOperationInput(createFirstAdministratorInput, raw);
        return this.setup.createFirstAdministrator(input, Date.now(), () => Date.now());
      },
    });

    // Sign-in (story 1.3). Counts one attempt before the Worker checks its password, or refuses it
    // with a wait; answers the stored hash or a stand-in signal, the identifier and a ticket.
    // Not idempotent: a retry after a bare reset could count twice (V-16).
    this.ops.set("signInAttempt", {
      run: (raw): Promise<SignInAttemptCounted> => {
        const input = parseOperationInput(signInAttemptInput, raw);
        // The request's time, and a fresh reading for the deciding step after the cryptography, so
        // counts are raised and the ticket dated at the time they are decided (story 1.6's D-15).
        return this.signIn.attempt(input, Date.now(), () => Date.now());
      },
    });

    // Completes an attempt with the ticket and the Worker's outcome only (D-5 amended). For an
    // account with two-step verification on it answers a pending token, not a session (story 1.5).
    this.ops.set("completeSignIn", {
      run: (raw): Promise<SignInCompletion> => {
        const input = parseOperationInput(completeSignInInput, raw);
        // A fresh reading for the deciding step, so a ticket that expires while the session is
        // prepared is expired there (D-15).
        // The request's network address key for the activity entry (story 1.14, D-5).
        const completion = this.signIn.complete(input.ticket, input.outcome, Date.now(), () => Date.now(), input.client ?? null, input.address, input.run);
        return this.wakingPendingJob(completion);
      },
    });

    // The second sign-in step (story 1.5, spec 3): a code or a recovery code for the presented
    // pending sign-in, counted as a password is; when right, a new session. The key arrives only in
    // the input (D-22). A write: never retried after a bare reset.
    this.ops.set("secondStep", {
      run: (raw): Promise<SignInCompleted> => {
        const input = parseOperationInput(secondStepOperationInput, raw);
        // The request's time for matching the code; a fresh reading for the deciding step, so a
        // token that expires while the cryptography runs is expired there, and counts are raised at
        // the time they are decided (CodeRabbit review of pull request 13).
        return this.signIn.secondStep(input, Date.now(), () => Date.now());
      },
    });

    // Discards the pending sign-in the browser presents, for a sign-in refused as busy before it is
    // counted (D-3), or one that names nothing usable, for a request refused as invalid (SCRUM-297). A write:
    // never retried after a bare reset.
    this.ops.set("discardPending", {
      run: (raw): Promise<{ identifier: string; kept?: true }> => {
        const input = parseOperationInput(discardPendingInput, raw);
        return this.signIn.discardPending(input.cookies, input.onlyUnusable);
      },
    });

    // The public session read: writes nothing (D-4 amended), so it may be retried. The deciding clock
    // is read after the cookie's hash (D-15; pull request 14, review round 1).
    this.ops.set("sessionInfo", {
      run: (raw): Promise<SessionInfo> => {
        const input = parseOperationInput(cookiesInput, raw);
        return this.signIn.sessionInfo(input.cookies, Date.now(), () => Date.now());
      },
    });

    // Records one counted use of the presented session (story 1.6, D-1): for a live session only,
    // the last use and the details row's address and place; answers whether it was live. It only
    // moves a time forward (MAX), so it may be retried once after a bare reset (SPEC.md,
    // Constraints). The deciding clock is read after the cookie's hash is made (D-15). Not gated
    // (story 1.8, D-7): the router's counted use records a request the gate then refuses.
    this.ops.set("recordUse", {
      run: (raw): Promise<{ identifier: string; live: boolean }> => {
        const input = parseOperationInput(recordUseInput, raw);
        return this.signIn.recordUse(input, Date.now(), () => Date.now());
      },
    });

    // My account's operations (story 1.6; story 1.8, spec 5). Each is decided by the gate for its
    // own routes (`ACCOUNT_ROUTES`) in one synchronous step with its read or write, with one reading
    // of the deciding clock after its last await (D-2, story 1.6's D-15).

    // The admitted account and its live sessions, current first (story 1.6, D-4). Writes nothing,
    // so it may be retried.
    this.ops.set("accountSessions", {
      run: (raw): Promise<AccountSessionsListed> => {
        const input = parseOperationInput(accountSessionsInput, raw);
        return this.signIn.accountSessions(input, ACCOUNT_ROUTES.accountSessions, Date.now(), () => Date.now());
      },
    });

    // "Sign out everywhere else" (story 1.6, D-7): ends the account's other sessions, pending
    // sign-ins and tickets, and rotates the current session's token; the gate refuses
    // `account_changed` for another page's account. A write: never retried after a bare reset (a
    // retry would find the old token rotated away).
    this.ops.set("endOtherSessions", {
      run: (raw): Promise<OtherSessionsEnded> => {
        const input = parseOperationInput(endOtherSessionsInput, raw);
        return this.signIn.endOtherSessions(input, ACCOUNT_ROUTES.endOtherSessions, Date.now(), () => Date.now());
      },
    });

    // My account (story 1.6, spec 3). The admitted account, name and email: writes nothing, so it
    // may be retried.
    this.ops.set("accountProfile", {
      run: (raw): Promise<AccountProfile> => {
        const input = parseOperationInput(accountProfileInput, raw);
        return this.account.accountProfile(input, ACCOUNT_ROUTES.accountProfile, Date.now(), () => Date.now());
      },
    });

    // Changes the admitted account's name; the gate refuses `account_changed` for another page's
    // account (D-9). A write: never retried after a bare reset.
    this.ops.set("changeName", {
      run: (raw): Promise<NameChanged> => {
        const input = parseOperationInput(changeNameInput, raw);
        return this.account.changeName(input, ACCOUNT_ROUTES.changeName, Date.now(), () => Date.now());
      },
    });

    // Completes a password change's counted check (D-5) with the Worker's outcome and new hash, never
    // a password: ends the account's other sessions, pending sign-ins and tickets, rotates the
    // current session and sets the marker floor (D-6). A write: never retried after a bare reset (a
    // retry would find its ticket consumed and its session rotated away).
    this.ops.set("changePassword", {
      run: (raw): Promise<PasswordChanged> => {
        const input = parseOperationInput(changePasswordInput, raw);
        return this.account.changePassword(input, ACCOUNT_ROUTES.changePassword, Date.now(), () => Date.now());
      },
    });

    // The person's access tokens (story 1.19, build 3), each decided by the gate for its own route in the step
    // of its read or write. The list writes nothing, so it may be retried.
    this.ops.set("accessTokens", {
      run: (raw): Promise<AccessTokensReply> => {
        const input = parseOperationInput(accessTokensInput, raw);
        return this.gatedWithoutProject(input.gate, TOKEN_ROUTES.accessTokens, (admitted, decideAt) => this.tokens.read(admitted.actor.accountId, decideAt));
      },
    });

    // Completes a new token's counted check (D-2) with the Worker's outcome and the token's hash, never the token.
    // A write: never retried after a bare reset (a retry would find its ticket consumed).
    this.ops.set("createAccessToken", {
      run: (raw): Promise<AccessTokenAnswered | TokenExpiryRefused> => {
        const input = parseOperationInput(createAccessTokenInput, raw);
        return this.settingTokenJob(this.tokens.create(input, TOKEN_ROUTES.createAccessToken, Date.now(), () => Date.now()), (made) => !("refused" in made));
      },
    });

    // Ends one of the person's own tokens. A write: never retried after a bare reset.
    this.ops.set("revokeAccessToken", {
      run: (raw): Promise<AccessTokenAnswered> => {
        const input = parseOperationInput(revokeAccessTokenInput, raw);
        const revoke = (admitted: Admitted, decideAt: number) => this.tokens.revoke(input.tokenId, admitted.actor, decideAt);
        return this.settingTokenJob(this.gatedWithoutProject(input.gate, TOKEN_ROUTES.revokeAccessToken, revoke));
      },
    });

    // Ends the presented session; ending one already gone succeeds, so it may be retried (D-13, E-6).
    // A tombstoned hash ends its successor too (Kevin's decision of 2026-11-28, finding 1); the
    // deciding clock is read after the cookie's hash (D-15).
    // With a `run` it instead leaves a second step (SCRUM-293), ending only what that run made. One operation has
    // both inputs because a new one would need declaring in server/objects/, and both are safe to repeat.
    this.ops.set("endSession", {
      run: (raw): Promise<SessionEnded | { sessionEnded: boolean }> => {
        const input = parseOperationInput(endSessionInput, raw);
        if ("run" in input) return this.signIn.leaveSignIn(input.run, Date.now(), () => Date.now());
        return this.signIn.endSession(input.cookies, Date.now(), () => Date.now());
      },
    });

    // Projects (story 1.7, spec 1; story 1.8, spec 4). Each is decided by the gate for its own route
    // (`PROJECT_ROUTES`) in one synchronous step with its read or write, with one reading of the
    // deciding clock after the cookie's hash (D-2, story 1.6's D-15), and works for the gate's actor.

    // The list, scoped by membership (D-11): writes nothing, so it may be retried.
    this.ops.set("listProjects", {
      run: (raw): Promise<ProjectsListed> => {
        const input = parseOperationInput(listProjectsInput, raw);
        return this.projects.listProjects(input.gate, PROJECT_ROUTES.listProjects, Date.now(), () => Date.now());
      },
    });

    // Creates a project: a write, never retried after a bare reset (a retry could make a duplicate,
    // which names allow).
    this.ops.set("createProject", {
      run: (raw): Promise<ProjectCreated> => {
        const input = parseOperationInput(createProjectInput, raw);
        return this.projects.createProject(input.gate, PROJECT_ROUTES.createProject, { name: input.name, scopeName: input.scopeName }, Date.now(), () => Date.now());
      },
    });

    // An admitted request to one project: the decision and what the project's room needs (story 2.1).
    // Writes nothing, so it may be retried.
    this.ops.set("projectRecord", {
      run: (raw): Promise<ProjectAdmission> => {
        const input = parseOperationInput(projectRecordInput, raw);
        const { operationId } = input;
        return this.projects.projectRecord(input.gate, PROJECT_ROUTES.projectRecord, Date.now(), () => Date.now(), (at) => {
          if (operationId !== undefined) this.tokenOperations.checkAge(operationId, at);
        });
      },
    });

    // A project's last activity after its store saved a change (story 2.1). No gate: the entry calls it after an
    // admitted request, with the store's own time. It keeps the later time, so it may be repeated.
    this.ops.set("recordProjectActivity", {
      run: (raw): Record<string, never> => {
        const { projectId, at } = parseOperationInput(recordProjectActivityInput, raw);
        this.projects.recordActivity(projectId, at);
        return {};
      },
    });

    // Every project with its member count (story 1.12, D-2): administrator only by its route's
    // class; writes nothing, so it may be retried.
    this.ops.set("listAllProjects", {
      run: (raw): Promise<AllProjectsReply> => {
        const input = parseOperationInput(listAllProjectsInput, raw);
        return this.projects.allProjects(input.gate, PROJECT_ROUTES.listAllProjects, Date.now(), () => Date.now());
      },
    });

    // Project membership (story 1.8, D-10). Each decides through the gate for its own route
    // (administrator only, the project after the role) and works for the gate's actor, in one
    // synchronous step and one `transactionSync` with one reading of the deciding clock, after the
    // cookie's hash (`gated`). The read writes nothing, so it may be retried once after a bare
    // reset; the three changes are writes, never retried (deferred intake rows 1 and 11).
    this.ops.set("projectMembers", {
      run: (raw): Promise<ProjectMembersReply> => {
        const input = parseOperationInput(projectMembersOperationInput, raw);
        return this.gated(input.gate, MEMBERSHIP_ROUTES.projectMembers, (_admitted, projectId) => this.memberships.members(projectId));
      },
    });

    this.ops.set("addProjectMember", {
      run: (raw): Promise<ProjectMember> => {
        const input = parseOperationInput(addProjectMemberInput, raw);
        return this.gated(input.gate, MEMBERSHIP_ROUTES.addProjectMember, (admitted, projectId, decideAt) =>
          this.memberships.addMember(admitted.actor, projectId, input.memberId, input.role, decideAt),
        );
      },
    });

    this.ops.set("changeProjectMemberRole", {
      run: (raw): Promise<ProjectMember> => {
        const input = parseOperationInput(changeProjectMemberRoleInput, raw);
        return this.gated(input.gate, MEMBERSHIP_ROUTES.changeProjectMemberRole, (admitted, projectId, decideAt) =>
          this.memberships.changeRole(admitted.actor, projectId, input.memberId, input.role, input.version, decideAt),
        );
      },
    });

    this.ops.set("removeProjectMember", {
      run: (raw): Promise<{ removed: true }> => {
        const input = parseOperationInput(removeProjectMemberInput, raw);
        return this.gated(input.gate, MEMBERSHIP_ROUTES.removeProjectMember, (admitted, projectId, decideAt) => {
          this.memberships.removeMember(admitted.actor, projectId, input.memberId, input.version, decideAt);
          return { removed: true as const };
        });
      },
    });

    // Account administration (story 1.9, D-4, D-5). Each decides through the gate for its own route
    // (administrator only, no project) and works in one synchronous step and one `transactionSync`
    // with one reading of the deciding clock, after the cookie's hash (`gatedWithoutProject`), so the
    // last-administrator rule reads every earlier change. The read writes nothing, so it may be
    // retried once after a bare reset; the role change, deactivation and reactivation are writes,
    // never retried (deferred-intake rows B1 and B2). A deactivation ends the account's sessions and
    // cancels its invitations in the same step (D-1, D-8); a demotion cancels the invitations it sent too.
    // Story 1.10 (D-2, D-4): the read is the Users read, its live invitations those at the deciding
    // time; the detail read is a read too, so may be retried once.
    this.ops.set("listAccounts", {
      run: (raw): Promise<AccountsReply> => {
        const input = parseOperationInput(listAccountsInput, raw);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.listAccounts, (_admitted, decideAt) => this.accountAdmin.accounts(decideAt));
      },
    });

    this.ops.set("accountDetail", {
      run: (raw): Promise<AccountDetailReply> => {
        const input = parseOperationInput(accountDetailOperationInput, raw);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.accountDetail, (_admitted, decideAt) => this.accountAdmin.detail(input.userId, decideAt));
      },
    });

    this.ops.set("changeAccountRole", {
      run: (raw): Promise<AccountEntry> => {
        const input = parseOperationInput(changeAccountRoleInput, raw);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.changeAccountRole, (admitted, decideAt) =>
          this.accountAdmin.changeRole(input.userId, input.role, input.version, admitted.actor, decideAt),
        );
      },
    });

    this.ops.set("deactivateAccount", {
      run: (raw): Promise<AccountEntry> => {
        const input = parseOperationInput(accountStateOperationInput, raw);
        const deactivate = (admitted: Admitted, decideAt: number) => this.accountAdmin.deactivate(input.userId, input.version, admitted.actor, decideAt);
        return this.settingTokenJob(this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.deactivateAccount, deactivate));
      },
    });

    this.ops.set("reactivateAccount", {
      run: (raw): Promise<AccountEntry> => {
        const input = parseOperationInput(accountStateOperationInput, raw);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.reactivateAccount, (admitted, decideAt) =>
          this.accountAdmin.reactivate(input.userId, input.version, admitted.actor, decideAt),
        );
      },
    });

    // Story 1.10 (D-10, D-11, D-12, D-16): the administrator's rename, email change and sign out
    // everywhere, each a write, never retried after a bare reset. The email change makes the new
    // and the old address's failure keys in the gate's one await (the old one from the stored email,
    // which the step checks again), then decides, checks the version and writes in the one step; for an active account it ends everything the
    // account had in flight in that step, as sign out everywhere does.
    this.ops.set("renameAccount", {
      run: (raw): Promise<AccountEntry> => {
        const input = parseOperationInput(renameAccountInput, raw);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.renameAccount, (admitted, decideAt) =>
          this.accountAdmin.rename(input.userId, input.name, input.version, admitted.actor, decideAt),
        );
      },
    });

    this.ops.set("changeAccountEmail", {
      run: (raw): Promise<AccountEntryEnding> => {
        const input = parseOperationInput(changeAccountEmailInput, raw);
        const failureKeys = () => this.emailChangeKeys(input.userId, input.email);
        const change = (admitted: Admitted, decideAt: number, keys: Awaited<ReturnType<typeof failureKeys>>) => {
          const entry = this.accountAdmin.changeEmail(input.userId, input.email, keys.newKey, keys.old, input.version, admitted.actor, decideAt);
          return this.withEndedSession(admitted, decideAt, entry);
        };
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.changeAccountEmail, change, failureKeys);
      },
    });

    this.ops.set("signAccountOut", {
      run: (raw): Promise<AccountEntryEnding> => {
        const input = parseOperationInput(signAccountOutInput, raw);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.signAccountOut, (admitted, decideAt) =>
          this.withEndedSession(admitted, decideAt, this.accountAdmin.signOut(input.userId, admitted.actor, decideAt)),
        );
      },
    });

    // Story 1.11, spec 1 (D-2, D-10, D-22, D-28): issuing a password reset link and cancelling one,
    // each a write, never retried after a bare reset. Issuing makes the secret, its hash and the link
    // id in the gate's one await (cryptography that depends on nothing stored and writes nothing; a
    // refused request's link is dropped), then decides, checks the account and writes in the one step,
    // the issuer the gate's actor. The secret is answered once, to the Worker, which builds the link.
    // Story 1.17 (spec 6; D-8): while email is working the step also writes the owner's notice
    // (`ResetLinkStore.issue`), and the job is woken once the step has ended (`wakingAfter`); the reply is
    // unchanged.
    this.ops.set("issueResetLink", {
      run: (raw): Promise<ResetLinkIssued> => {
        const input = parseOperationInput(issueResetLinkInput, raw);
        let noticeWaiting = false;
        const issue = (admitted: Admitted, decideAt: number, link: PreparedResetLink) => {
          const issued = this.accountAdmin.issueResetLink(input.userId, admitted.actor, decideAt, link);
          // The step wrote the notice exactly when email is working in it.
          noticeWaiting = this.email.workingAt();
          return issued;
        };
        return this.wakingAfter(this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.issueResetLink, issue, prepareResetLink), () => noticeWaiting);
      },
    });

    this.ops.set("cancelResetLink", {
      run: (raw): Promise<{ cancelledAt: string }> => {
        const input = parseOperationInput(cancelLinkInput, raw);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.cancelResetLink, (admitted, decideAt) =>
          this.resetLinks.cancel(input.linkId, admitted.actor, decideAt),
        );
      },
    });

    this.ops.set("cancelInvitation", {
      run: (raw): Promise<{ cancelledAt: string }> => {
        const input = parseOperationInput(cancelLinkInput, raw);
        return this.gatedWithoutProject(input.gate, INVITATION_ROUTES.cancelInvitation, (admitted, decideAt) =>
          this.invitations.cancelOne(input.linkId, admitted.actor, decideAt),
        );
      },
    });

    // Story 1.11, spec 3 (D-3, D-13, D-15, D-28): an administrator's two-step reset and requirement,
    // each a write, never retried after a bare reset, answering the detail entry. Each reads the
    // deployment key's state in the gate's one await (it writes nothing), then decides, checks the
    // version (the requirement's) and writes in the one step.
    this.ops.set("resetAccountTwoStep", {
      run: (raw): Promise<AccountDetailReply> => {
        const input = parseOperationInput(resetAccountTwoStepInput, raw);
        const change = (admitted: Admitted, decideAt: number, status: KeyStatus) =>
          this.accountAdmin.resetTwoStep(input.userId, admitted.actor, status, decideAt);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.resetAccountTwoStep, change, () => this.keyGuard.keyStatus(input.deploymentKey));
      },
    });

    this.ops.set("requireAccountTwoStep", {
      run: (raw): Promise<AccountDetailReply> => {
        const input = parseOperationInput(requireAccountTwoStepInput, raw);
        // Only a requirement depends on the key; a removal is sent without one (handlers.ts) and the
        // store never reads the status for it. So a removal reads no status, logs no false fault and
        // leaves the once-only line for a real one (whole-story review, finding 4).
        const keyStatus = (): Promise<KeyStatus> => (input.required ? this.keyGuard.keyStatus(input.deploymentKey) : Promise.resolve("ready"));
        const change = (admitted: Admitted, decideAt: number, status: KeyStatus) =>
          this.accountAdmin.setTwoStepRequired(input.userId, admitted.actor, input.required, input.version, status, decideAt);
        return this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.requireAccountTwoStep, change, keyStatus);
      },
    });

    // Story 1.19, build 4b: an administrator ends a person's access token. A write: never retried after a bare reset.
    this.ops.set("revokeAccountToken", {
      run: (raw): Promise<AccessTokenAnswered> => {
        const input = parseOperationInput(revokeAccountTokenInput, raw);
        const revoke = (admitted: Admitted, decideAt: number) => this.accountAdmin.revokeToken(input.userId, input.tokenId, admitted.actor, decideAt);
        return this.settingTokenJob(this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.revokeAccountToken, revoke));
      },
    });

    // Story 1.14 (D-8): the activity log's read, decided by the gate for its route (administrator
    // only, no project) in one synchronous step with the read, with one reading of the deciding clock
    // after the cookie's hash (`gatedWithoutProject`). Writes nothing, so it may be retried once after
    // a bare reset.
    this.ops.set("activityRead", {
      run: (raw): Promise<ActivityReadReply> => {
        const input = parseOperationInput(activityReadOperationInput, raw);
        const cursor = input.before === undefined ? null : parseActivityCursor(input.before);
        if (input.before !== undefined && cursor === null) throw new OperationRefusal("invalid_input", "before");
        const filters = { person: input.person, group: input.group, agents: input.agents, from: input.from, to: input.to };
        return this.gatedWithoutProject(input.gate, ACTIVITY_ROUTES.activityRead, () => this.activityLog.read(filters, cursor, input.limit));
      },
    });

    // Story 1.15 (D-2, D-10): the settings read, decided by the gate for its route (administrator only,
    // no project) in one synchronous step with the read, after the cookie's hash
    // (`gatedWithoutProject`). Writes nothing, so it may be retried once after a bare reset.
    this.ops.set("settingsRead", {
      run: (raw): Promise<StoredSettings> => {
        const input = parseOperationInput(settingsReadInput, raw);
        return this.gatedWithoutProject(input.gate, SETTINGS_ROUTES.settingsRead, () => ({
          ...this.settings.read(),
          email: this.email.group(),
          agentAccess: this.agentAccess.group(),
        }));
      },
    });

    // Story 1.15, spec 2 (D-2, D-3, D-4, D-11, D-12): the Installation group's save, decided by the gate
    // for its route (administrator only, the page's account, no project) in one synchronous step with
    // the version check, the strict address rule, the write and its entries, after the cookie's hash
    // (`gatedWithoutProject`). A write: never retried after a bare reset.
    this.ops.set("settingsInstallation", {
      run: (raw): Promise<SettingsInstallationReply> => {
        const input = parseOperationInput(settingsInstallationOperationInput, raw);
        return this.gatedWithoutProject(input.gate, SETTINGS_ROUTES.settingsInstallation, (admitted, decideAt) =>
          this.settings.saveInstallation(
            { version: input.version, installationName: input.installationName, publicAddress: input.publicAddress },
            admitted.actor,
            decideAt,
          ),
        );
      },
    });

    // Story 1.15, spec 3 (D-2, D-5, D-6, D-7, D-11, D-12): the Sign-in group's save, decided by the gate
    // for its route (administrator only, the page's account, no project) in one synchronous step with
    // the version check, the write and its entries, after the cookie's hash (`gatedWithoutProject`).
    // When the period grows, the same step ends every session the old period already counted as ended
    // (last used at or before the deciding time less the old period), so none revives (D-5). The old
    // period is read in this step, after the gate's await. Story 1.16 (spec 2; D-2, D-5): when the
    // input requires two-step verification for everyone, the deployment key's state is read in the
    // gate's one await (it writes nothing), for the save's turn-on refusal, also when it is on already,
    // which only the step knows (the guard's once-only fault line may follow); otherwise no state is read,
    // so turning it off and a save without the field need no key and log no key fault, as
    // `requireAccountTwoStep` does. A write: never retried after a bare reset.
    this.ops.set("settingsSignIn", {
      run: (raw): Promise<SettingsSignInReply> => {
        const input = parseOperationInput(settingsSignInOperationInput, raw);
        const keyStatus = (): Promise<KeyStatus> => (input.requireTwoStep === true ? this.keyGuard.keyStatus(input.deploymentKey) : Promise.resolve("ready"));
        const save = (admitted: Admitted, decideAt: number, status: KeyStatus) => {
          const oldMinutes = this.settings.idleMinutes();
          const saved = this.settings.saveSignIn(
            {
              version: input.version,
              sessionIdleMinutes: input.sessionIdleMinutes,
              invitationDays: input.invitationDays,
              standardUsersCreate: input.standardUsersCreate,
              requireTwoStep: input.requireTwoStep,
            },
            admitted.actor,
            status,
            decideAt,
          );
          if (saved.signIn.sessionIdleMinutes > oldMinutes) this.signIn.endIdleSessions(decideAt - oldMinutes * 60_000);
          return saved;
        };
        return this.gatedWithoutProject(input.gate, SETTINGS_ROUTES.settingsSignIn, save, keyStatus);
      },
    });

    // Version 6 story 2.7 (E07-REQ-01 to 09): the saved Google Maps key for a signed-in person's browser. The key is
    // decrypted in the gate's one await, and the step answers it only if it is still the one saved (E07-REQ-05):
    // replaced meanwhile, it is decrypted and decided once more, and a second such change is `internal_error`.
    // Nothing is written to the store.
    this.ops.set("mapsGoogleKey", {
      run: async (raw) => {
        const input = parseOperationInput(mapsGoogleKeyOperationInput, raw);
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const answer = await this.gatedWithoutProject(
            input.gate,
            SETTINGS_ROUTES.mapsGoogleKey,
            (_admitted, _decideAt, read: MapKeyRead) => this.settings.mapKeyAnswer(read),
            () => this.settings.readMapKey(this.keyGuard, input.deploymentKey),
          );
          if (answer !== null) return answer;
        }
        throw new OperationRefusal("internal_error");
      },
    });

    // Story 1.15, spec 5 (D-2, D-9, D-10, D-11, D-12): the Maps group's save and removal, decided by
    // the gate for its route (administrator only, the page's account, no project). A save encrypts the
    // key with the deployment key in the gate's one await (`prepare`, the two-step store's
    // `keyAttempt` pattern): a key refusal is captured there, writing nothing, so a signed-out caller is
    // still `not_signed_in`, a standard account `administrator_only` and a stale save `settings_changed`
    // whatever the deployment key. The one synchronous step then checks the version, raises a captured
    // key refusal, calls the guard's `commit()` and only then writes the row and its entry. A removal
    // needs no deployment key and encrypts nothing. A write: never retried after a bare reset.
    this.ops.set("settingsMaps", {
      run: (raw): Promise<SettingsMapsReply> => {
        const input = parseOperationInput(settingsMapsOperationInput, raw);
        const key = input.googleMapsKey;
        if (key === null) {
          return this.gatedWithoutProject(input.gate, SETTINGS_ROUTES.settingsMaps, (admitted, decideAt) =>
            this.settings.removeMapKey({ version: input.version }, admitted.actor, decideAt),
          );
        }
        const encrypt = () =>
          keyAttempt(() => this.keyGuard.encrypt(input.deploymentKey, new TextEncoder().encode(key), secretAssociatedData("google_maps_key")));
        const save = (admitted: Admitted, decideAt: number, attempt: Awaited<ReturnType<typeof encrypt>>) =>
          this.settings.saveMapKey(
            { version: input.version, key },
            () => {
              if ("refusal" in attempt) throw attempt.refusal;
              attempt.value.commit();
              return attempt.value.value;
            },
            admitted.actor,
            decideAt,
          );
        return this.gatedWithoutProject(input.gate, SETTINGS_ROUTES.settingsMaps, save, encrypt);
      },
    });

    // Story 1.17, spec 1 (D-12 to D-15): the Email group's save, or turning email off, decided by the gate
    // for its route (administrator only, the page's account, no project). A key is encrypted in the
    // gate's one await and its refusal captured there, as the Maps save's, so it surfaces only after the
    // gate, the version, the address rule and a missing key. The ciphertext names the service sent with
    // the key, the one the step stores. A mail server's password is encrypted in the same way (story 1.18,
    // D-8), its ciphertext naming the host, port and user name sent with it. Without either nothing is
    // encrypted and no deployment key is needed. Sends nothing. A write: never retried after a bare reset.
    this.ops.set("settingsEmail", {
      run: (raw): Promise<SettingsEmailReply> => {
        const input = parseOperationInput(settingsEmailOperationInput, raw);
        const encrypted = (secret: string | undefined, associatedData: string, deploymentKey: string | null | undefined) =>
          secret === undefined ? null : keyAttempt(() => this.keyGuard.encrypt(deploymentKey, new TextEncoder().encode(secret), associatedData));
        const encrypt = async () => {
          if (input.service === "off") return null;
          if (input.service === "smtp") return encrypted(input.password, secretAssociatedData("email_smtp_password", input), input.deploymentKey);
          return encrypted(input.key, secretAssociatedData("email_service_key", input.service), input.deploymentKey);
        };
        const save = (admitted: Admitted, decideAt: number, attempt: Awaited<ReturnType<typeof encrypt>>) =>
          this.email.save(
            input,
            () => {
              // Asked for only when a key or a password was sent, which is when there is an attempt.
              if (!attempt) throw new OperationRefusal("internal_error");
              if ("refusal" in attempt) throw attempt.refusal;
              attempt.value.commit();
              return attempt.value.value;
            },
            admitted.actor,
            decideAt,
          );
        return this.gatedWithoutProject(input.gate, SETTINGS_ROUTES.settingsEmail, save, encrypt);
      },
    });

    // Story 1.19, build 2 (D-15, D-17): the agent-access save, decided by the gate for its route
    // (administrator only, the page's account, no project) in one synchronous step with the version check,
    // the write, its entries and, for a lower maximum, the tokens it shortens or ends (build 4). A write: never
    // retried after a bare reset.
    this.ops.set("settingsAgentAccess", {
      run: (raw): Promise<SettingsAgentAccessReply> => {
        const input = parseOperationInput(settingsAgentAccessOperationInput, raw);
        const save = (admitted: Admitted, decideAt: number) =>
          this.agentAccess.save({ version: input.version, enabled: input.enabled, maxDays: input.maxDays }, admitted.actor, decideAt);
        return this.settingTokenJob(this.gatedWithoutProject(input.gate, SETTINGS_ROUTES.settingsAgentAccess, save));
      },
    });

    // Story 1.17, spec 2 (D-3, D-6, D-11, D-12): the test message, decided by the gate for its route
    // (administrator only, the page's account, no project). The service's key, or the mail server's
    // password (story 1.18, spec 3), is decrypted in the gate's one await, its refusal captured there. The
    // one synchronous step then checks the version, that email is on and the key, reads the recipient (the
    // administrator's stored email) and the names, and counts the message. A key that cannot be read is
    // recorded as the last failure, and the limit by its entry: the step commits either, and the refusal is
    // thrown after it. The send is outside every step, so other requests run meanwhile, and what came of it
    // is recorded by the group's version. The service's words are cleaned here and answered by this
    // operation alone, with the step at which a mail server refused, which limit ran out, or that the
    // connection was lost while the secure connection was being set up (story 1.18, D-9). Never run twice: the
    // caller gives `stopped` (server/objects/call.ts).
    this.ops.set("settingsEmailTest", {
      run: async (raw): Promise<SettingsEmailTestReply> => {
        const input = parseOperationInput(settingsEmailTestOperationInput, raw);
        const begin = (admitted: Admitted, decideAt: number, read: EmailDetailsRead | null) => {
          const attempt = this.email.detailsAt(input.version, read);
          if ("refusal" in attempt) {
            this.email.recordOutcome(input.version, "test", { outcome: "not_prepared" }, decideAt, null);
            return attempt;
          }
          const details = attempt.value;
          const { name, email: recipient } = this.actingAccount(admitted);
          const limit = this.claimOrRefusal("test", admitted, decideAt);
          if (limit) return limit;
          const { installationName } = this.settings.read().installation;
          const message = testMessage({ installation: installationName, sender: details.sender, administrator: name, recipient });
          return { details, recipient, message, mark: this.email.workingMark() };
        };
        const begun = await this.gatedWithoutProject(input.gate, SETTINGS_ROUTES.settingsEmailTest, begin, () => this.email.readDetails(input.deploymentKey));
        if ("refusal" in begun) throw begun.refusal;
        const { details, recipient, message, mark } = begun;
        const result = await this.email.deliver(details, message);
        this.email.recordOutcome(details.version, "test", result, this.email.outside.clock.now(), mark);
        const said = result.outcome === "refused" ? result.words : null;
        const words = said === null ? null : cleanedWords(said, details.service === "smtp" ? hiddenPassword(details.smtp) : hiddenKey(details.key));
        return { ...factsOf(result), words, recipient, email: this.email.group() };
      },
    });

    // Story 1.17, spec 6 (D-3, D-6, D-10, D-11, D-12): "Email it", decided by the gate for its route
    // (administrator only, the page's account, no project). The secret's hash is made and the service's key
    // or the mail server's password decrypted in the gate's one await, the key's refusal captured there. The
    // one synchronous step then refuses in SPEC.md's order: email not working (`email_off`); the invitation,
    // by `liveInvitation`'s refusals; the key, recorded as the last failure (`not_prepared`), the step
    // committed and the refusal thrown after it; the hour's 100 (`email_limit`), with its entry at most once
    // an hour, committed the same way. Nothing is counted before the limit. Then the message, made from the
    // stored invitation and the stored public address, never from the request, is counted, sent outside
    // every step, and recorded by the group's version. The secret is held in this call's
    // memory and in the message alone: never stored, logged or answered. Never run twice: the caller gives
    // `stopped` (server/objects/call.ts). No activity entry (D-15).
    this.ops.set("emailInvitation", {
      run: async (raw): Promise<InvitationEmailReply> => {
        const input = parseOperationInput(emailInvitationInput, raw);
        const prepare = async () => {
          const [secretHash, read] = await Promise.all([invitationSecretHash(input.secret), this.email.readDetails(input.deploymentKey)]);
          return { secretHash, read };
        };
        type Begun = { refusal: OperationRefusal } | { details: EmailDetails; recipient: string; message: EmailMessage; mark: number | null };
        const begin = (admitted: Admitted, decideAt: number, { secretHash, read }: Awaited<ReturnType<typeof prepare>>): Begun => {
          if (!this.email.workingAt()) throw new OperationRefusal("email_off");
          const invitation = this.invitations.invitationToEmail(secretHash, decideAt);
          // Read at another version, the details are not the working ones: the group changed and was tested
          // again during the await. Nothing is counted, and the page may try again.
          const version = this.email.group().version;
          if (read === null || read.version !== version) throw new OperationRefusal("email_off");
          if ("refusal" in read.attempt) {
            this.email.recordOutcome(version, "invitation", { outcome: "not_prepared" }, decideAt, null);
            return read.attempt;
          }
          const details = read.attempt.value;
          const limit = this.claimOrRefusal("invitation", admitted, decideAt);
          if (limit) return limit;
          const { installationName, publicAddress } = this.settings.read().installation;
          const message = invitationMessage({
            installation: installationName,
            sender: details.sender,
            recipient: invitation.email,
            name: invitation.name,
            inviter: invitation.inviterName,
            // On the stored address (CA-57), never a request's.
            link: `${publicAddress.replace(/\/+$/, "")}/invite#${input.secret}`,
            expiresAt: invitation.expiresAt,
          });
          return { details, recipient: invitation.email, message, mark: this.email.workingMark() };
        };
        const begun = await this.gatedWithoutProject(input.gate, INVITATION_EMAIL_ROUTES.emailInvitation, begin, prepare);
        if ("refusal" in begun) throw begun.refusal;
        const { details, recipient, message, mark } = begun;
        const result = await this.email.deliver(details, message);
        this.email.recordOutcome(details.version, "invitation", result, this.email.outside.clock.now(), mark);
        // Never the service's words, which may repeat the recipient or the link (D-3), nor a mail server's step.
        const { outcome, status } = factsOf(result);
        return { outcome, status, recipient };
      },
    });

    // Story 1.14, spec 6 (D-17): the acceptance seed, registered only in an acceptance build (a build
    // made with SITE_STUDIO_ACTIVITY_SEED=1, or the seed's own server-test project); every other build
    // has no such operation, and the bundler drops this block. Decided by the gate for the seed route
    // alone (administrator only, the page bound to the session's account) in one synchronous step with
    // the appends, at one deciding time: `count` `name_changed` entries of the admitted administrator,
    // through Administration, from "Acceptance seed ‹n›" (n from `start`) to their name, so they read
    // and export as ordinary entries (wording.md). The account's name is not changed. A refusal writes
    // nothing. A write: never retried after a bare reset.
    if (ACTIVITY_SEED_ON) {
      const seedInput = z
        .object({
          gate: gateField,
          count: z.number().int().min(1).max(ACTIVITY_SEED_MAX),
          start: z.number().int().min(1).max(ACTIVITY_SEED_START_MAX),
        })
        .strict();
      this.ops.set("activitySeed", {
        run: (raw): Promise<{ appended: number }> => {
          const input = parseOperationInput(seedInput, raw);
          return this.gatedWithoutProject(input.gate, ["activitySeed"], (admitted, decideAt) => {
            const { accountId, name, via } = admitted.actor;
            const row = this.ctx.storage.sql.exec<{ email: string }>(`SELECT email FROM ${USERS_TABLE} WHERE id = ?`, accountId).toArray()[0];
            // The gate admitted the account in this step, and accounts are never deleted.
            if (!row) throw new OperationRefusal("internal_error");
            const person = { id: accountId, name, email: row.email };
            for (let n = input.start; n < input.start + input.count; n += 1) {
              this.activityLog.append(
                {
                  kind: "name_changed",
                  actor: { kind: "account", ...person, via },
                  subject: person,
                  detail: { from: `Acceptance seed ${n}`, to: name, viaAdministration: true },
                },
                decideAt,
              );
            }
            return { appended: input.count };
          });
        },
      });
    }

    // Story 1.11, spec 2 (D-4): reading and using a reset link, public operations with no gate. The
    // read writes nothing, so it may be retried. The use writes, and is never retried after a bare
    // reset: it reads the link, makes the email key in its one await and decides and writes in one
    // step with the real clock as its deciding clock (resetLinkStore.ts).
    this.ops.set("resetLinkInfo", {
      run: (raw): ResetLinkInfo => {
        const input = parseOperationInput(resetLinkInfoInput, raw);
        return this.resetLinks.info(input.secretHash, Date.now(), input.address);
      },
    });

    this.ops.set("useResetLink", {
      run: (raw): Promise<Record<string, never>> => {
        const input = parseOperationInput(useResetLinkInput, raw);
        return this.settingTokenJob(this.resetLinks.use(input, Date.now(), () => Date.now()));
      },
    });

    // Story 1.17, spec 5 (D-5, D-6, D-11, D-12, D-15): "Forgot password", a public operation with no
    // gate, never retried after a bare reset. The group's details are read and its key decrypted in its one
    // await (it stores nothing; KeyGuard may write its once-only fault line), so a saved key that no longer
    // decrypts counts as email not working too (D-12, D-31); then one step: email working with the details
    // read, else `password_reset_email_off` with nothing counted, a key that could not be read noted once as
    // the last failure, the step committed and the refusal thrown after it; the address's limit, a row of `email_requests` for each request admitted, and
    // over it at most one entry an hour; the cap of new requests (D-29), which stops only the waiting row;
    // the row, with the email as accounts store it, and the job's wake-up in the same turn. It reads no
    // account, so its answer, its time and its writes are the same for every email. The typed email is
    // never logged or answered.
    this.ops.set("askPasswordReset", {
      run: async (raw): Promise<Record<string, never>> => {
        const input = parseOperationInput(askPasswordResetInput, raw);
        const read = await this.email.readDetails(input.deploymentKey);
        // From here to the wake-up there is no await: the decision and the writes are one step.
        const at = this.email.outside.clock.now();
        const written = this.ctx.storage.transactionSync(() => {
          if (read === null || !this.email.workingAt(read.version)) throw new OperationRefusal("password_reset_email_off");
          if ("refusal" in read.attempt) {
            // Once, not at each request: anyone can send one.
            if (this.email.group().lastFailure?.failure.outcome !== "not_prepared") this.email.recordOutcome(read.version, "reset", { outcome: "not_prepared" }, at, null);
            return null;
          }
          if (!this.email.countRequest(input.address, at)) {
            const limit = this.email.noteAddressLimit(input.address, at);
            if (limit !== null) {
              this.activityLog.append({ kind: "email_limit_reached", actor: { kind: "network" }, networkAddress: input.address, subject: null, detail: { limit } }, at);
            }
            return false;
          }
          if (this.email.resetsFull(at)) return false;
          this.email.addWaiting({ kind: "reset", email: input.email, address: input.address }, at);
          return true;
        });
        if (written === null) throw new OperationRefusal("password_reset_email_off");
        // The row's wake-up is set in this turn; its promise only arms the alarm (emailJob.ts).
        if (written) await this.emailJob.wake();
        return {};
      },
    });

    // Story 1.13, spec 2 (D-3 to D-7, D-19): the administrator recovery code, public operations with
    // no gate. None receives a code: the Worker passes the ADMIN_RECOVERY secret's hash, email and
    // expiry. The attempt counts in set-up's tables before the Worker answers the code (never retried
    // after a bare reset); the info writes nothing, so it may be retried; the use writes, is never
    // retried, and decides in one step after its last await with the real clock as its deciding clock.
    this.ops.set("adminRecoveryAttempt", {
      run: (raw): Promise<AdminRecoveryAttemptCounted> => {
        const input = parseOperationInput(adminRecoveryAttemptInput, raw);
        return this.adminRecovery.attempt(input, Date.now(), () => Date.now());
      },
    });

    this.ops.set("adminRecoveryInfo", {
      run: (raw): AdminRecoveryInfo => {
        const input = parseOperationInput(adminRecoveryInfoInput, raw);
        return this.adminRecovery.info(input, Date.now());
      },
    });

    this.ops.set("adminRecoveryUse", {
      run: (raw): Promise<Record<string, never>> => {
        const input = parseOperationInput(adminRecoveryUseInput, raw);
        return this.settingTokenJob(this.adminRecovery.use(input, Date.now(), () => Date.now()));
      },
    });

    // Test build only (story 1.19, build 8; D-14): the change of `testProjectChange`, one row that holds its actor, so
    // that a test counts the changes and reads who made them (criterion 17). It is the shape of a draft change made
    // in this object (a project's is made in its room, story 2.1): one await, one reading of the deciding clock, then one step that judges the identifier's age, lets the
    // gate decide, and makes the change with its result kept beside it, or answers the result of the same request
    // before. Never retried after a bare reset.
    if (TEST_ROUTES_ON && TEST_ROUTES) {
      ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS ${TEST_CHANGES_TABLE} (id INTEGER PRIMARY KEY, actor TEXT NOT NULL)`);
      const route = TEST_ROUTES.testProjectChange;
      const testChangeInput = z.object({ gate: gateField, input: route.input }).strict();
      this.ops.set("testChange", {
        run: async (raw): Promise<{ actor: Actor }> => {
          const { gate, input } = parseOperationInput(testChangeInput, raw);
          const [caller, requestHash] = await Promise.all([this.gate.identify(gate), operationRequestHash(route.id, input)]);
          const now = this.testChangeClock.now();
          return ctx.storage.transactionSync(() => {
            const { operationId } = input;
            // The router has refused a request without an identifier.
            if (operationId === undefined) throw new OperationRefusal("internal_error");
            this.tokenOperations.checkAge(operationId, now);
            const { actor } = this.gate.decide(caller, now, TEST_CHANGE_ROUTES);
            const change = () => {
              ctx.storage.sql.exec(`INSERT INTO ${TEST_CHANGES_TABLE} (actor) VALUES (?)`, JSON.stringify(actor));
              return { actor };
            };
            return this.tokenOperations.run(operationCaller(actor), operationId, requestHash, now, change);
          });
        },
      });
    }

    // The access gate on its own (story 1.8, D-2): decides a request for one of `ADMIT_ROUTES` (the gate's
    // test routes but the draft change) or `ADMIT_PRODUCTION_ROUTES` (the use ping, spec 5) and answers `Admitted`.
    // Writes nothing, so it may be retried once after a bare reset (deferred intake rows 1 and 11). The deciding
    // clock is read once, after the cookie's hash (story 1.6's D-15), and the decision follows in the same
    // synchronous step.
    this.ops.set("admit", {
      run: async (raw): Promise<Admitted> => {
        const input = parseOperationInput(admitInput, raw);
        const caller = await this.gate.identify(input.gate);
        // From here to the return there is no await: the decision is one step.
        const decideAt = Date.now();
        return this.gate.decide(caller, decideAt, [...ADMIT_ROUTES, ...ADMIT_PRODUCTION_ROUTES]);
      },
    });

    // The first decision on a request with an access token (story 1.19, D-6), before its body is read: every
    // refusal that needs no project, and the limits, which count the request here once (build 7). The gate decides
    // again in the step of the work. It writes the token's last use and counts, so it is never retried after a bare
    // reset.
    this.ops.set("admitToken", {
      run: (raw): { admitted: true } => {
        const { token, route, address } = parseOperationInput(admitTokenInput, raw);
        this.gate.admitToken(route, token, address, Date.now());
        return { admitted: true };
      },
    });

    // Invitations (story 1.4). Creates one for the administrator the gate admits for the invite route
    // (story 1.8, D-2), deciding in the same step as the write (story 1.4's D-6), and records the
    // inviter's name at the time (D-8), with the projects it names (story 1.10, D-6), the route bound
    // to the page's account through the gate input; answers the secret once. A write: never retried after a bare
    // reset. The deciding clock is read after the hashing (story 1.6's D-15; pull request 14, review
    // round 1).
    this.ops.set("createInvitation", {
      run: (raw): Promise<InvitationCreated> => {
        const input = parseOperationInput(createInvitationInput, raw);
        return this.invitations.createInvitation(input, INVITATION_ROUTES.createInvitation, Date.now(), () => Date.now());
      },
    });

    // Reads a live invitation by its secret's hash: writes nothing, so it may be retried.
    this.ops.set("invitationInfo", {
      run: (raw): InvitationInfo => {
        const input = parseOperationInput(invitationInfoInput, raw);
        return this.invitations.invitationInfo(input.secretHash, Date.now(), input.address);
      },
    });

    // Accepts an invitation after the Worker hashed the password: creates the account, consumes the
    // invitation and starts its session in one synchronous step (D-4). A write: never retried.
    this.ops.set("acceptInvitation", {
      run: (raw): Promise<InvitationAccepted> => {
        const input = parseOperationInput(acceptInvitationInput, raw);
        return this.invitations.acceptInvitation(input, Date.now());
      },
    });

    // The public key-state read (story 1.5, D-18 as ruled): whether a fingerprint is stored and
    // whether the key the Worker passed matches it. Writes nothing, so it may be retried.
    this.ops.set("deploymentKeyState", {
      run: (raw): Promise<DeploymentKeyState> => {
        const input = parseOperationInput(deploymentKeyStateInput, raw ?? {});
        return this.keyGuard.state(input.deploymentKey);
      },
    });

    // Two-step verification (story 1.5, spec 2). Each is decided by the gate for its own routes
    // (`TWO_STEP_ROUTES`, `ACCOUNT_ROUTES.accountCheck`; story 1.8, D-2, specs 5 and 6) in its
    // deciding step; the key arrives only in the input (D-22). Every one but the state read
    // writes, and none is retried after a bare reset. Each is passed the real clock as its deciding
    // clock, read once after its cryptography, so a session that ends or a ticket or set-up that
    // expires while the cryptography runs is refused or expired at the deciding step (story 1.6's D-15).

    // The signed-in account's state (D-12): writes nothing, so it may be retried.
    this.ops.set("twoStepState", {
      run: (raw): Promise<TwoStepState> => {
        const input = parseOperationInput(twoStepStateInput, raw);
        return this.twoStep.twoStepState(input, TWO_STEP_ROUTES.twoStepState, Date.now(), () => Date.now());
      },
    });

    // Counts the password check of an account action as a sign-in attempt (D-5); answers the
    // stored hash and a ticket for the completion below. Decided by the gate for its routes (story
    // 1.8, spec 5).
    this.ops.set("accountCheck", {
      run: (raw): Promise<AccountCheckCounted | TokenExpiryRefused> => {
        const input = parseOperationInput(accountCheckInput, raw);
        return this.twoStep.accountCheck(input, ACCOUNT_ROUTES.accountCheck, Date.now(), () => Date.now());
      },
    });

    // Completes a `turn_on` check: a new set-up, the only reply holding the secret.
    this.ops.set("startTwoStep", {
      run: (raw): Promise<TwoStepStarted> => {
        const input = parseOperationInput(startTwoStepInput, raw);
        return this.twoStep.startTwoStep(input, TWO_STEP_ROUTES.startTwoStep, Date.now(), () => Date.now());
      },
    });

    // Confirms a set-up with a current code (not counted); answers the recovery codes once, the
    // session's new token when the account owed set-up (story 1.16, D-19), and a fresh marker, the
    // account's marker floor set (D-21). Never retried after a bare reset.
    this.ops.set("confirmTwoStep", {
      run: (raw): Promise<TwoStepConfirmed> => {
        const input = parseOperationInput(confirmTwoStepInput, raw);
        return this.twoStep.confirmTwoStep(input, TWO_STEP_ROUTES.confirmTwoStep, Date.now(), () => Date.now());
      },
    });

    // Completes a `turn_off` check: deletes the secret, any set-up, the recovery codes and the pending second steps.
    this.ops.set("turnOffTwoStep", {
      run: (raw): Promise<TwoStepTurnedOff> => {
        const input = parseOperationInput(turnOffTwoStepInput, raw);
        return this.twoStep.turnOffTwoStep(input, TWO_STEP_ROUTES.turnOffTwoStep, Date.now(), () => Date.now());
      },
    });

    // Completes a `fresh_codes` check with a current code; answers the new recovery codes once.
    this.ops.set("renewRecoveryCodes", {
      run: (raw): Promise<RecoveryCodesMade> => {
        const input = parseOperationInput(renewRecoveryCodesInput, raw);
        return this.twoStep.renewRecoveryCodes(input, TWO_STEP_ROUTES.renewRecoveryCodes, Date.now(), () => Date.now());
      },
    });
  }

  /**
   * Test build only (story 1.8, D-6): the actors of the changes `testChange` has made, in order, read from its
   * table, so a test reads back what was stored (criterion 17). Always empty in a production build, which has no
   * such table.
   */
  get testActors(): Actor[] {
    if (!TEST_ROUTES_ON) return [];
    const rows = this.ctx.storage.sql.exec<{ actor: string }>(`SELECT actor FROM ${TEST_CHANGES_TABLE} ORDER BY id`).toArray();
    return rows.map(({ actor }) => JSON.parse(actor) as Actor);
  }

  /**
   * The entry, with `endedSession` (the installation's identifier) when the change just made ended the
   * session that asked for it, so the Worker clears its cookie (SCRUM-307). The gate admitted it live in
   * this same step, so a session no longer live was ended here. Synchronous: in the deciding step. A
   * deactivation of oneself does not ask: its cookie is kept, so the next request answers `access_changed`.
   *
   * Other tabs: had one signed in meanwhile, its sign-in replaced this cookie's session, the gate refused
   * this request and nothing is cleared (nor by the session read, for the tombstone's 60 seconds, story
   * 1.6, C1). A sign-in can lose its cookie only when its reply reaches the browser between this request
   * being sent and this reply: one that completes after this decision, or one that did not present this
   * cookie (two sign-ins sent at once on the same older cookie). It loses the sign-in alone, and grants
   * nothing. Unlike sign-out, a sign-in to another account under way on this cookie is not cancelled.
   */
  private withEndedSession(admitted: Admitted, decideAt: number, entry: AccountEntry): AccountEntryEnding {
    const { session } = admitted;
    if (session === null || this.signIn.liveSessionAccount(session.tokenHash, decideAt) !== null) return entry;
    return { ...entry, endedSession: session.identifier };
  }

  /** The administrator the gate admitted, as an entry's actor, with their stored email. Synchronous: in the deciding step. */
  private actingAccount({ actor: { accountId, name, via } }: Admitted) {
    const account = this.ctx.storage.sql.exec<{ email: string }>(`SELECT email FROM ${USERS_TABLE} WHERE id = ?`, accountId).toArray()[0];
    // The gate admitted the account in this step, and accounts are never deleted.
    if (!account) throw new OperationRefusal("internal_error");
    return { kind: "account" as const, id: accountId, name, email: account.email, via };
  }

  /**
   * Counts a message an administrator sends while they wait, or, over the hour's 100, logs the limit at most
   * once an hour and answers the refusal, which the caller throws once the step has committed (story 1.17,
   * D-6, D-15). An invitation is counted for no account. Synchronous: in the deciding step.
   */
  private claimOrRefusal(kind: "test" | "invitation", admitted: Admitted, decideAt: number): { refusal: OperationRefusal } | null {
    if (this.email.claim(kind, kind === "test" ? admitted.actor.accountId : null, decideAt)) return null;
    if (this.email.noteLimit("installation", decideAt)) {
      this.activityLog.append({ kind: "email_limit_reached", actor: this.actingAccount(admitted), detail: { limit: "installation", viaAdministration: true } }, decideAt);
    }
    return { refusal: new OperationRefusal("email_limit") };
  }

  /**
   * A gated operation whose routes name no project (story 1.9, D-4), as `gated` is for one on a
   * project: identifies the caller (the only await), reads the deciding clock once, then in one
   * `transactionSync` decides for the routes in `accepts` and does `work` for the admitted request,
   * so nothing another request does comes between the decision and the read or write it guards. The
   * gate refuses `internal_error` for a route that declares a project. A refusal from the gate or
   * from `work` rolls back whatever `work` wrote.
   *
   * `prepare`, when given, runs in the same await as `identify`, and `work` receives its result, so
   * the operation still has one await before its one synchronous step. Story 1.10's email change
   * makes the two addresses' failure keys, reading the account's stored email for the old one; the step
   * checks that email again. The Maps save
   * (story 1.15, D-9) encrypts the key through `KeyGuard`, which also reads the stored deployment-key
   * fingerprint; a read gone stale by the step is caught by the guard's `commit()` there. The Email save
   * (story 1.17, D-12) does the same with its service's key, and the test message (spec 2) and "Email it" (spec 6) decrypt it. `prepare`
   * runs whatever the gate then decides, for a refused caller too, so it must write nothing and cost
   * little, except that these four, and the Maps key's reading (version 6 story 2.7), may write KeyGuard's
   * once-only fault line, which carries no key material (limit 9).
   */
  private async gatedWithoutProject<T, P = undefined>(
    gate: GateInput | null | undefined,
    accepts: readonly string[],
    work: (admitted: Admitted, decideAt: number, prepared: P) => T,
    prepare?: () => Promise<P>,
  ): Promise<T> {
    const [caller, prepared] = await Promise.all([this.gate.identify(gate), prepare ? prepare() : Promise.resolve(undefined as P)]);
    // From here to the return there is no await: the decision and the work are one step.
    const decideAt = Date.now();
    return this.ctx.storage.transactionSync(() => {
      const admitted = this.gate.decide(caller, decideAt, accepts);
      return work(admitted, decideAt, prepared);
    });
  }

  /**
   * The failure keys an email change clears, for the new address and for the one stored now, with the
   * email the old key was made for. An unknown account costs the same two keys, so the work does not
   * tell a caller whether it exists.
   */
  private async emailChangeKeys(userId: string, email: string) {
    const oldEmail = this.accountAdmin.storedEmail(userId);
    const [newKey, oldKey] = await Promise.all([this.signIn.emailKey(email), this.signIn.emailKey(oldEmail ?? email)]);
    return { newKey, old: { email: oldEmail, key: oldKey } };
  }

  /**
   * Story 1.17 (spec 6; D-8): answers `step`'s result once it has ended, first waking the email job when
   * `wrote` says the step wrote a waiting message. The step is untouched, so its operation still decides in
   * one synchronous step after one await; the wake-up's due time is written in the turn the step ended in,
   * and its promise only arms the alarm (emailJob.ts). A refused step wakes nothing.
   */
  private async wakingAfter<T>(step: Promise<T>, wrote: () => boolean): Promise<T> {
    const done = await step;
    if (wrote()) await this.emailJob.wake();
    return done;
  }

  /**
   * Story 1.19 (build 4): answers `step`'s result once it has ended, first setting when the access tokens' job
   * runs next, as `wakingAfter` wakes the email job: in the turn the step ended in. For each operation that may
   * change when a token ends; not when the step is refused, or `changed` says that its answer is a refusal. The step's
   * change is stored by then, so a due time that cannot be set is logged and the result answered all the same: an
   * error would tell the caller that nothing was done, and lose a new token's value (tokenJob.ts).
   */
  private async settingTokenJob<T>(step: Promise<T>, changed: (done: T) => boolean = () => true): Promise<T> {
    const done = await step;
    if (changed(done)) await this.tokenJob.setDueOrLog();
    return done;
  }

  /**
   * Answers `step`'s result once it has ended, first waking the pending sign-ins' job when it wrote a pending
   * sign-in (SCRUM-345), in the turn the step ended in, as `wakingAfter` wakes the email job.
   */
  private async wakingPendingJob(step: Promise<SignInCompletion>): Promise<SignInCompletion> {
    const done = await step;
    if (done.kind === "pending") await this.pendingSignInJob.wake();
    return done;
  }

  /**
   * A gated operation on a project (story 1.8, D-2): identifies the caller (the only await), reads
   * the deciding clock once, then in one `transactionSync` decides for the routes in `accepts` and
   * does `work` for the admitted request on the gate input's project, so nothing another request does
   * comes between the decision and the read or write it guards. A refusal from the gate or from
   * `work` rolls back whatever `work` wrote.
   */
  private async gated<T>(
    gate: GateInput | null | undefined,
    accepts: readonly string[],
    work: (admitted: Admitted, projectId: string, decideAt: number) => T,
  ): Promise<T> {
    const caller = await this.gate.identify(gate);
    // From here to the return there is no await: the decision and the work are one step.
    const decideAt = Date.now();
    return this.ctx.storage.transactionSync(() => {
      const admitted = this.gate.decide(caller, decideAt, accepts);
      // The gate refuses a gate input whose project disagrees with the route's declaration, and
      // every route these operations accept declares one; this guard only narrows the type.
      const projectId = caller.gate?.project;
      if (!projectId) throw new OperationRefusal("internal_error");
      return work(admitted, projectId, decideAt);
    });
  }
}
