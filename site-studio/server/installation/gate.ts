import { z } from "zod";
import type { Actor } from "../../shared/actor";
import type { MembershipRole } from "../../shared/projects";
import { projectIdField } from "../../shared/projects";
import { isGatedClass, type GatedClass, type RouteId } from "../../shared/routes";
import { servedRoute } from "../../shared/testRoutes";
import { accessTokenHashesEqual } from "../auth/accessToken";
import { TOKEN_HASH_PATTERN } from "../auth/session";
import { OperationRefusal } from "../objects/ObjectBase";
import type { AgentAccessStore } from "./agentAccessStore";
import type { MembershipStore } from "./membershipStore";
import { PROJECTS_TABLE } from "./projectStore";
import type { SettingsStore } from "./settingsStore";
import type { TokenRates } from "./tokenRates";
import { USERS_TABLE } from "./setupStore";
import type { PresentedToken, TokenStore } from "./tokenStore";
import { TWO_STEP_RULE_TWO_STEP_TABLE, twoStepOwedSql } from "./twoStepRule";
import {
  accountIdField,
  cookiesField,
  liveSessionBindings,
  liveSessionCondition,
  SESSIONS_DEACTIVATED_TABLE,
  SESSIONS_TABLE,
  type AccountRole,
  type SignInStore,
} from "./signInStore";

// The access gate's object half (story 1.8, D-2, D-3, D-7, D-8, D-9). The Worker half
// (server/api/gate.ts, called by the router) refuses a route without a class and the reviewer-link
// and update-secret classes, tells a session's request from an access token's (story 1.19), applies the
// origin rule to a session's and puts the gate input in the handler's
// context; a handler passes it unchanged to its object call. Here, inside the calling operation:
//
// - `identify(gate)` is the gate's only await: the session cookie's hash.
// - `decide(caller, decideAt, accepts)` is synchronous. The calling operation reads the deciding
//   clock once, after its last await, and calls it in the same synchronous step as its own read or
//   write (inside the same `transactionSync` when it writes; `admit` writes nothing), so nothing
//   another request does can come between the decision and the work it guards. A request to one project's
//   own records is the exception (story 2.1; AD-12, step 4): the decision is made here with the project's
//   row (`projectRecord`), and the project's room works by it in a second call of the same request,
//   without asking again. A member removed between the two calls is refused from their next request
//   (FR-68). For a session it refuses, in
//   this order (a token's is below):
//   1. `internal_error` when the gate input is missing, names a route the operation does not accept
//      (`accepts`, fixed where the operation is registered), a route that is not gated, or a
//      project or account whose presence disagrees with the route's declaration (never fail open);
//   2. without a live session of an active account (both limits): `access_changed` for a session
//      ended by deactivation, that is a presented hash kept in `sessions_deactivated` with its
//      `until` after the deciding time whose account is still inactive, or a live session of an
//      inactive account (unreachable, since deactivation deletes the sessions; kept as a guard);
//      `not_signed_in` otherwise, so after reactivation, or once the kept time is over, an old
//      cookie is simply signed out (story 1.9, D-1, D-2). On every gated class, reads included.
//   2a. `two_step_setup_required` (story 1.11, D-16) when the session's account owes two-step set-up
//      (story 1.16, D-1: `twoStepOwedSql` of twoStepRule.ts, the one rule: required by the account's
//      own flag `users.two_step_required` or by the installation's setting
//      `installation_settings.require_two_step`, and no `two_step` row), unless the route is one of
//      `SETUP_ONLY_ROUTES`: the two-step state read, the start (which also carries the turn-on account
//      check), the confirm and the use ping. It is read with the session in the same one SQL read, so
//      a session open when the requirement or the setting is turned on is confined from its next
//      request (D-4), and never cached. Only the route is looked at, never the body. Public routes
//      (sign-in, the session read, sign-out) are outside the gate and unchanged.
//   3. `account_changed` when the route declares the page binding and the page shows another account;
//   3a. for `projectCreate` alone (story 1.15, D-7), `administrator_only` for a standard account while
//      the installation does not allow standard users to create projects (`mayCreateProject`, the
//      setting read through the settings store in this step), so a setting turned off refuses the
//      next create and the projects list's `canCreate` answers the same rule;
//   4. for an administrator-only route, `administrator_only` for a standard account, before the
//      project is looked at (no existence signal), then `project_not_found` for an unknown project;
//   5. for the other classes, `project_not_found` for an unknown project, then the class rule of
//      D-3's table: a read of a project by a non-member is `project_not_found`; a change (a draft
//      change, or a person-only route naming a project) by a Viewer or a non-member is `access_changed`.
// - It answers who acted and with what access (`Admitted`): the actor is the session's account and
//   its name read in the same step, never a body field (D-8).
//
// A request with an access token (story 1.19, D-6, D-7, D-9) is decided here twice, and nothing is remembered in
// between:
//
// - `admitToken(route, hash, address, at)`, the router's first call, before the request's body is read: every
//   refusal that needs no project, and the limits (build 7). It is the one place a request is counted, once. It also
//   records the token's last use, for a request it admits.
// - `decide`, in the work's own step as for a session, when the gate input holds a token's hash in place of
//   cookies: the same refusals again but the limits, then the project. It counts nothing.
//
// Both refuse, in this order: `agent_access_off`, before the token is looked up; `token_not_accepted` for a
// malformed, unknown, expired or ended token and for one whose owner is not active, all alike (`foundToken`). In
// `admitToken` alone come next the limits of `TokenRates` (D-10), as `too_many_requests` with the wait: a token not
// accepted is counted for its address, and from the 21st within a minute is refused so in place of
// `token_not_accepted`; a valid token never looks at its address, and is refused over 300 requests a minute for the
// token or 600 for its owner's tokens together, else counted. Then both again (`tokenAllowed`):
// `two_step_setup_required` when the owner owes set-up, by the same rule as a session (`twoStepOwedSql`), with no
// exception for set-up's routes; `needs_a_person` for a route that is neither a read nor a draft change;
// `token_read_only` for a read-only token on a draft change. `decide` then refuses `project_not_found`, reading
// and changing alike, unless the project exists, is one of the token's and has a stored membership with a role for
// the owner; and `access_changed` for a Viewer on a draft change. An administrator's token is decided by the
// stored membership alone, like anyone's (CG-10). Unlike a session's, a refused change does not show an agent that
// a project it was not given exists.
//
// No membership, role, session or token is held between requests (D-1): every decision reads them.

/**
 * The gate input (D-2), built by the router from the route's declaration and passed unchanged by the
 * handler: the route's id, the request's session-prefixed cookies, and the values of the declared
 * project field and page binding, each null when the route declares none. For a request with an access
 * token (story 1.19, D-6) also the token's hash, never the token, and then no cookies; absent for a session.
 */
export const gateInput = z
  .object({
    route: z.string().min(1).max(100),
    cookies: cookiesField,
    project: projectIdField.nullable(),
    account: accountIdField.nullable(),
    token: z.string().regex(TOKEN_HASH_PATTERN).optional(),
  })
  .strict();

export type GateInput = z.output<typeof gateInput>;

/** A gate input made optional, for an operation's input: a missing one is refused `internal_error`. */
export const gateField = gateInput.nullable().optional();

/** Who presented the request, as `identify` found it: the gate input and the session cookie's hash, null for a token's request. */
export interface Caller {
  gate: GateInput | null;
  identifier: string;
  tokenHash: string | null;
}

/** The session a request presented. */
export interface PresentedSession {
  tokenHash: string;
  identifier: string;
}

/**
 * What the gate answers for an admitted request (D-2), a session's or a token's (story 1.19). `sessionRef` is the
 * random reference stored with the session, by which a project's change log names it (story 2.1).
 */
export type Admitted = AdmittedRequest &
  (
    | { session: PresentedSession; sessionRef: string; projects?: undefined }
    /** A token's: no session, and the projects it may reach, which a list is cut to. */
    | { session: null; sessionRef: null; projects: "all" | readonly string[] }
  );

interface AdmittedRequest {
  /**
   * The session's account, its name read in the deciding step, and `via: null` for a person (D-8); for a
   * token its owner, likewise, and `via` the token's id and name.
   */
  actor: Actor;
  /** The account's installation role. */
  role: AccountRole;
  /**
   * The effective role in the named project: "editor" for an administrator, the row's role for a
   * member, null otherwise (and null when the route names no project). For a token the row's role, an
   * administrator's too.
   */
  membership: MembershipRole | null;
  /** The stored row's role in the named project, null without a row or once removed. */
  membershipRow: MembershipRole | null;
  /** True for an administrator's session, never for a token: a store scopes by this, never by testing the role itself. */
  seesAllProjects: boolean;
}

/**
 * The two-step table's name, `TWO_STEP_TABLE` in twoStepStore.ts (a row means two-step verification is
 * on). Not imported from twoStepStore.ts: that file imports this one when it loads, so an import back
 * would read its schemas' `gateField` before it exists. From story 1.16 (D-1) it is the name
 * twoStepRule.ts gives as a string (`TWO_STEP_RULE_TWO_STEP_TABLE`), through which the gate reads the
 * table; kept exported for two-step-admin.test.ts, which pins it equal to `TWO_STEP_TABLE`.
 */
export const GATE_TWO_STEP_TABLE = TWO_STEP_RULE_TWO_STEP_TABLE;

/**
 * The routes a session of an account required to use two-step verification and without it may still
 * call (story 1.11, D-16): two-step set-up's own (the state read, the start with its turn-on check,
 * the confirm) and the use ping, which keeps such a session alive on purpose. Every other gated route
 * is refused `two_step_setup_required`, and every one to such an account's access tokens
 * (story 1.19, D-4). Widening this list is an Ask First item of the story.
 */
export const SETUP_ONLY_ROUTES = ["twoStepState", "twoStepStart", "twoStepConfirm", "sessionUse"] as const satisfies readonly RouteId[];

/** The session's account as the gate reads it, active or not. */
interface SessionAccount {
  id: string;
  name: string;
  role: AccountRole;
  active: boolean;
  /** Owes two-step set-up (story 1.11, D-16; story 1.16, D-1: by its flag or the setting, without a `two_step` row). */
  setupRequired: boolean;
  /** The session's reference (story 2.1). */
  sessionRef: string;
}

/** A token's owner as the gate reads them. */
type TokenOwner = Omit<SessionAccount, "id" | "sessionRef">;

/** A live token and its active owner, as both decisions find them. */
interface FoundToken {
  token: PresentedToken;
  owner: TokenOwner;
}

/**
 * Whether an account of `role` may create a project (story 1.15, D-7): an administrator always; a
 * standard account only while `standardUsersCreate` (the installation's setting) is on. The gate's
 * rule for `projectCreate` and the projects list's `canCreate` both answer it, so the button and the
 * refusal never disagree.
 */
export function mayCreateProject(role: AccountRole, standardUsersCreate: boolean): boolean {
  return role === "administrator" || standardUsersCreate;
}

/** A refusal to a session that names its account: whoever holds that cookie is that account, so it tells nothing new. */
function namedRefusal(code: "access_changed" | "project_not_found", accountId: string): OperationRefusal {
  const refusal = new OperationRefusal(code);
  refusal.accountId = accountId;
  return refusal;
}

/**
 * The routes whose `project_not_found` names the session's account: a project's reading and its check, so that the page
 * knows whose answer it is (version 6 story 2.4, E04-REQ-08). No token's refusal names anyone.
 */
const PROJECT_READS: readonly string[] = ["project", "projectNews"] satisfies readonly RouteId[];

export class Gate {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly signIn: SignInStore,
    private readonly memberships: MembershipStore,
    /**
     * The installation's settings (story 1.15, D-2): whether standard users may create projects (D-7).
     * The session period its session read uses (D-5) comes through `signIn.idleLimitMs()`.
     */
    private readonly settings: SettingsStore,
    /** Whether agents may connect (story 1.19, D-15). */
    private readonly agentAccess: AgentAccessStore,
    /** The access tokens' table, called late, since its store needs this gate and is built after it. */
    private readonly tokens: () => Pick<TokenStore, "presented" | "chosenProjects" | "recordUse">,
    /** The counts of the limits (story 1.19, build 7), in the object's memory: asked by `admitToken` alone. */
    private readonly rates: TokenRates,
  ) {}

  /**
   * The gate's only await: the presented session cookie's hash (as `presentedSession` makes it). With a token no
   * cookie is looked at.
   */
  async identify(gate: GateInput | null | undefined): Promise<Caller> {
    const presented = await this.signIn.presentedSession(gate?.token === undefined ? (gate?.cookies ?? {}) : {});
    return { gate: gate ?? null, identifier: presented.identifier, tokenHash: presented.tokenHash };
  }

  /**
   * Decides the request (D-3, in the order at the top of this file) at `decideAt`, for an operation
   * that serves the routes in `accepts`. Synchronous: call it in the operation's deciding step. Throws
   * an `OperationRefusal` or answers `Admitted`.
   */
  decide(caller: Caller, decideAt: number, accepts: readonly string[]): Admitted {
    const gate = caller.gate;
    if (gate === null || !accepts.includes(gate.route)) throw new OperationRefusal("internal_error");
    const route = servedRoute(gate.route);
    if (!route || !isGatedClass(route.class)) throw new OperationRefusal("internal_error");
    const routeClass: GatedClass = route.class;
    const namesProject = typeof route.projectField === "string";
    const bindsAccount = route.bindsAccount === true;
    // A token's draft change names no account (story 2.1), so nothing of a request can seem to say who acts.
    const namesAccount = bindsAccount && !(routeClass === "draftChange" && gate.token !== undefined);
    if (namesProject !== (gate.project !== null) || namesAccount !== (gate.account !== null)) throw new OperationRefusal("internal_error");
    if (gate.token !== undefined) {
      // One request is a session's or a token's, never both.
      if (Object.keys(gate.cookies).length > 0) throw new OperationRefusal("internal_error");
      return this.decideToken(gate.token, gate.project, routeClass, decideAt);
    }

    const account = this.sessionAccount(caller.tokenHash, decideAt);
    if (account === null || caller.tokenHash === null) {
      const deactivated = this.endedByDeactivation(caller.tokenHash, decideAt);
      throw deactivated === null ? new OperationRefusal("not_signed_in") : namedRefusal("access_changed", deactivated);
    }
    if (!account.active) throw namedRefusal("access_changed", account.id);
    // Story 1.11 (D-16): a session confined to two-step set-up, from the same read as the session.
    if (account.setupRequired && !(SETUP_ONLY_ROUTES as readonly string[]).includes(gate.route)) throw new OperationRefusal("two_step_setup_required");
    if (bindsAccount && gate.account !== account.id) throw new OperationRefusal("account_changed");
    // Story 1.15 (D-7): the one route-specific rule, after the page binding, read in this step.
    if (gate.route === "projectCreate" && !mayCreateProject(account.role, this.settings.standardUsersCreate())) {
      throw new OperationRefusal("administrator_only");
    }

    const isAdministrator = account.role === "administrator";
    if (routeClass === "administratorOnly" && !isAdministrator) throw new OperationRefusal("administrator_only");

    let membership: MembershipRole | null = null;
    let membershipRow: MembershipRole | null = null;
    if (gate.project !== null) {
      const notFound = () => (PROJECT_READS.includes(gate.route) ? namedRefusal("project_not_found", account.id) : new OperationRefusal("project_not_found"));
      if (!this.projectExists(gate.project)) throw notFound();
      membershipRow = this.memberships.membershipRow(gate.project, account.id)?.role ?? null;
      membership = isAdministrator ? "editor" : membershipRow;
      if (routeClass === "read" && membership === null) throw notFound();
      if ((routeClass === "draftChange" || routeClass === "personOnly") && membership !== "editor") throw new OperationRefusal("access_changed");
    }

    return {
      actor: { accountId: account.id, name: account.name, via: null },
      role: account.role,
      membership,
      membershipRow,
      seesAllProjects: isAdministrator,
      session: { tokenHash: caller.tokenHash, identifier: caller.identifier },
      sessionRef: account.sessionRef,
    };
  }

  /**
   * The presented session of an admitted request, for an operation that works on it. Those are on person-only
   * routes, which no token is admitted to, so a request without one is a wiring fault: `internal_error`.
   */
  sessionOf(admitted: Admitted): PresentedSession {
    if (admitted.session === null) throw new OperationRefusal("internal_error");
    return admitted.session;
  }

  /**
   * The first decision on a request with an access token (story 1.19, D-6), for a gated route and before its input is
   * known: every refusal that needs no project, and the limits, in the order at the top of this file. `hash` is null
   * for a malformed token; `address` is the request's address key (`clientAddressKey`). A request that gets past the
   * limits is counted once, at `at`, whatever is answered after: here two-step set-up owed, a person needed or a
   * read-only token; later its input, its project or the owner's role. One refused before the limits or by them is not
   * counted for its token. The token's last use is written only when the request is admitted here. Synchronous.
   */
  admitToken(routeId: string, hash: string | null, address: string, at: number): void {
    const route = servedRoute(routeId);
    if (!route || !isGatedClass(route.class)) throw new OperationRefusal("internal_error");
    const found = this.foundToken(hash, at);
    if (found === null) {
      const wait = this.rates.notAccepted(address, at);
      throw wait === null ? new OperationRefusal("token_not_accepted") : new OperationRefusal("too_many_requests", undefined, wait);
    }
    const wait = this.rates.admit(found.token.id, found.token.accountId, at);
    if (wait !== null) throw new OperationRefusal("too_many_requests", undefined, wait);
    this.tokenAllowed(found, route.class);
    this.tokens().recordUse(found.token.id, at);
  }

  /** `decide` for a token (D-9): what `admitToken` decided, again but for the limits, then the project. */
  private decideToken(hash: string, projectId: string | null, routeClass: GatedClass, decideAt: number): Admitted {
    const found = this.foundToken(hash, decideAt);
    if (found === null) throw new OperationRefusal("token_not_accepted");
    const { token, owner } = this.tokenAllowed(found, routeClass);
    const projects = token.reach === "all" ? "all" : this.tokens().chosenProjects(token.id);
    let membership: MembershipRole | null = null;
    if (projectId !== null) {
      const reached = this.projectExists(projectId) && (projects === "all" || projects.includes(projectId));
      membership = reached ? (this.memberships.membershipRow(projectId, token.accountId)?.role ?? null) : null;
      if (membership === null) throw new OperationRefusal("project_not_found");
      if (routeClass === "draftChange" && membership !== "editor") throw new OperationRefusal("access_changed");
    }
    return {
      actor: { accountId: token.accountId, name: owner.name, via: { tokenId: token.id, tokenName: token.name } },
      role: owner.role,
      membership,
      membershipRow: membership,
      seesAllProjects: false,
      session: null,
      sessionRef: null,
      projects,
    };
  }

  /**
   * The first part both decisions on a token share, up to `token_not_accepted` (the order at the top of this file):
   * refuses `agent_access_off`, and answers the live token with its active owner, or null for a token not accepted,
   * which each decision refuses in its own way. The presented and the stored hash are compared in constant time,
   * though the row was found by it.
   */
  private foundToken(hash: string | null, at: number): FoundToken | null {
    if (!this.agentAccess.enabled()) throw new OperationRefusal("agent_access_off");
    const token = hash === null ? null : this.tokens().presented(hash, at);
    const owner = token === null ? null : this.tokenOwner(token.accountId);
    if (hash === null || token === null || !accessTokenHashesEqual(token.hash, hash) || owner === null || !owner.active) return null;
    return { token, owner };
  }

  /** The part both decisions share after the limits (the order at the top of this file). Answers what it was given. */
  private tokenAllowed(found: FoundToken, routeClass: GatedClass): FoundToken {
    if (found.owner.setupRequired) throw new OperationRefusal("two_step_setup_required");
    if (routeClass !== "read" && routeClass !== "draftChange") throw new OperationRefusal("needs_a_person");
    if (routeClass === "draftChange" && found.token.kind !== "draft") throw new OperationRefusal("token_read_only");
    return found;
  }

  /** A token's owner, active or not, by the same two-step rule as `sessionAccount`. */
  private tokenOwner(accountId: string): TokenOwner | null {
    const found = this.storage.sql
      .exec<{ name: string; role: string; active: number; setup_required: number }>(
        `SELECT u.name AS name, u.role AS role, u.active AS active, ${twoStepOwedSql("u")} AS setup_required FROM ${USERS_TABLE} u WHERE u.id = ?`,
        accountId,
      )
      .toArray()[0];
    if (!found) return null;
    return { name: found.name, role: found.role as AccountRole, active: found.active === 1, setupRequired: found.setup_required === 1 };
  }

  /**
   * The gate's own session read, under the same live-session condition as `liveSessionAccount`
   * (both limits), but without the active filter, so an inactive account is told apart from no
   * session (story 1.9, D-2). Its name is read here, in the deciding step (D-8), and, in the same
   * query, whether the account owes two-step set-up (story 1.11, D-16; story 1.16, D-1, D-4: the
   * rule's fragment, which reads the account's flag, the installation's setting and the `two_step`
   * row). The session period is the stored one, read here in the deciding step (story
   * 1.15, D-5), so the gate, the session read and the session list count the same sessions live.
   */
  private sessionAccount(tokenHash: string | null, decideAt: number): SessionAccount | null {
    if (tokenHash === null) return null;
    const found = this.storage.sql
      .exec<{ id: string; name: string; role: string; active: number; setup_required: number; ref: string }>(
        `SELECT s.ref AS ref, u.id AS id, u.name AS name, u.role AS role, u.active AS active, ${twoStepOwedSql("u")} AS setup_required
           FROM ${SESSIONS_TABLE} s
           JOIN ${USERS_TABLE} u ON u.id = s.user_id WHERE s.token_hash = ? AND ${liveSessionCondition("s")}`,
        tokenHash,
        ...liveSessionBindings(decideAt, this.signIn.idleLimitMs()),
      )
      .toArray()[0];
    if (!found) return null;
    return { id: found.id, name: found.name, role: found.role as AccountRole, active: found.active === 1, setupRequired: found.setup_required === 1, sessionRef: found.ref };
  }

  /**
   * The account of the session that the presented hash names, if a deactivation ended it (story 1.9, D-1, D-2): kept in
   * `sessions_deactivated` with its `until` after the deciding time, and its account still inactive.
   * Reactivation deletes the account's kept rows, so this answers null after it.
   */
  private endedByDeactivation(tokenHash: string | null, decideAt: number): string | null {
    if (tokenHash === null) return null;
    const [kept] = this.storage.sql
      .exec<{ id: string }>(
        `SELECT u.id AS id FROM ${SESSIONS_DEACTIVATED_TABLE} k JOIN ${USERS_TABLE} u ON u.id = k.user_id
           WHERE k.token_hash = ? AND k.until > ? AND u.active = 0`,
        tokenHash,
        decideAt,
      )
      .toArray();
    return kept?.id ?? null;
  }

  private projectExists(projectId: string): boolean {
    return this.storage.sql.exec(`SELECT 1 FROM ${PROJECTS_TABLE} WHERE id = ?`, projectId).toArray().length > 0;
  }
}
