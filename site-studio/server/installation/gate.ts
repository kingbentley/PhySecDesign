import { z } from "zod";
import type { Actor } from "../../shared/actor";
import type { MembershipRole } from "../../shared/projects";
import { projectIdField } from "../../shared/projects";
import { isGatedClass, type GatedClass, type RouteId } from "../../shared/routes";
import { servedRoute } from "../../shared/testRoutes";
import { OperationRefusal } from "../objects/ObjectBase";
import type { MembershipStore } from "./membershipStore";
import { PROJECTS_TABLE } from "./projectStore";
import type { SettingsStore } from "./settingsStore";
import { USERS_TABLE } from "./setupStore";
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
// and update-secret classes, applies the origin rule and puts the gate input in the handler's
// context; a handler passes it unchanged to its object call. Here, inside the calling operation:
//
// - `identify(gate)` is the gate's only await: the session cookie's hash.
// - `decide(caller, decideAt, accepts)` is synchronous. The calling operation reads the deciding
//   clock once, after its last await, and calls it in the same synchronous step as its own read or
//   write (inside the same `transactionSync` when it writes; `admit` writes nothing), so nothing
//   another request does can come between the decision and the work it guards. It refuses, in this order:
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
// No membership, role or session is held between requests (D-1): every decision reads them.

/**
 * The gate input (D-2), built by the router from the route's declaration and passed unchanged by the
 * handler: the route's id, the request's session-prefixed cookies, and the values of the declared
 * project field and page binding, each null when the route declares none.
 */
export const gateInput = z
  .object({
    route: z.string().min(1).max(100),
    cookies: cookiesField,
    project: projectIdField.nullable(),
    account: accountIdField.nullable(),
  })
  .strict();

export type GateInput = z.output<typeof gateInput>;

/** A gate input made optional, for an operation's input: a missing one is refused `internal_error`. */
export const gateField = gateInput.nullable().optional();

/** Who presented the request, as `identify` found it: the gate input and the session cookie's hash. */
export interface Caller {
  gate: GateInput | null;
  identifier: string;
  tokenHash: string | null;
}

/** What the gate answers for an admitted request (D-2). */
export interface Admitted {
  /** The session's account, its name read in the deciding step, and `via: null` for a person (D-8). */
  actor: Actor;
  /** The account's installation role. */
  role: AccountRole;
  /**
   * The effective role in the named project: "editor" for an administrator, the row's role for a
   * member, null otherwise (and null when the route names no project).
   */
  membership: MembershipRole | null;
  /** The stored row's role in the named project, null without a row or once removed. */
  membershipRow: MembershipRole | null;
  /** True for an administrator: a store scopes by this, never by testing the role itself. */
  seesAllProjects: boolean;
  /** The presented session. */
  session: { tokenHash: string; identifier: string };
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
 * is refused `two_step_setup_required`. Widening this list is an Ask First item of the story.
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
  ) {}

  /** The gate's only await: the presented session cookie's hash (as `presentedSession` makes it). */
  async identify(gate: GateInput | null | undefined): Promise<Caller> {
    const presented = await this.signIn.presentedSession(gate?.cookies ?? {});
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
    if (namesProject !== (gate.project !== null) || bindsAccount !== (gate.account !== null)) throw new OperationRefusal("internal_error");

    const account = this.sessionAccount(caller.tokenHash, decideAt);
    if (account === null || caller.tokenHash === null) {
      throw new OperationRefusal(this.endedByDeactivation(caller.tokenHash, decideAt) ? "access_changed" : "not_signed_in");
    }
    if (!account.active) throw new OperationRefusal("access_changed");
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
      if (!this.projectExists(gate.project)) throw new OperationRefusal("project_not_found");
      membershipRow = this.memberships.membershipRow(gate.project, account.id)?.role ?? null;
      membership = isAdministrator ? "editor" : membershipRow;
      if (routeClass === "read" && membership === null) throw new OperationRefusal("project_not_found");
      if ((routeClass === "draftChange" || routeClass === "personOnly") && membership !== "editor") throw new OperationRefusal("access_changed");
    }

    return {
      actor: { accountId: account.id, name: account.name, via: null },
      role: account.role,
      membership,
      membershipRow,
      seesAllProjects: isAdministrator,
      session: { tokenHash: caller.tokenHash, identifier: caller.identifier },
    };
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
      .exec<{ id: string; name: string; role: string; active: number; setup_required: number }>(
        `SELECT u.id AS id, u.name AS name, u.role AS role, u.active AS active, ${twoStepOwedSql("u")} AS setup_required
           FROM ${SESSIONS_TABLE} s
           JOIN ${USERS_TABLE} u ON u.id = s.user_id WHERE s.token_hash = ? AND ${liveSessionCondition("s")}`,
        tokenHash,
        ...liveSessionBindings(decideAt, this.signIn.idleLimitMs()),
      )
      .toArray()[0];
    if (!found) return null;
    return { id: found.id, name: found.name, role: found.role as AccountRole, active: found.active === 1, setupRequired: found.setup_required === 1 };
  }

  /**
   * Whether the presented hash names a session a deactivation ended (story 1.9, D-1, D-2): kept in
   * `sessions_deactivated` with its `until` after the deciding time, and its account still inactive.
   * Reactivation deletes the account's kept rows, so this answers false after it.
   */
  private endedByDeactivation(tokenHash: string | null, decideAt: number): boolean {
    if (tokenHash === null) return false;
    return (
      this.storage.sql
        .exec(
          `SELECT 1 FROM ${SESSIONS_DEACTIVATED_TABLE} k JOIN ${USERS_TABLE} u ON u.id = k.user_id
             WHERE k.token_hash = ? AND k.until > ? AND u.active = 0`,
          tokenHash,
          decideAt,
        )
        .toArray().length > 0
    );
  }

  private projectExists(projectId: string): boolean {
    return this.storage.sql.exec(`SELECT 1 FROM ${PROJECTS_TABLE} WHERE id = ?`, projectId).toArray().length > 0;
  }
}
