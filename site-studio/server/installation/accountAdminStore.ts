import { USERS_READ_LIMIT, type AccountDetailReply, type AccountEntry, type AccountsReply, type InstallationRole, type UsersReadEntry } from "../../shared/accounts";
import type { Actor } from "../../shared/actor";
import type { MembershipRole } from "../../shared/projects";
import { OperationRefusal } from "../objects/ObjectBase";
import { PROJECT_MEMBERS_TABLE } from "./membershipStore";
import { NAME_ORDER, PROJECTS_TABLE, sortProjects } from "./projectStore";
import { INVITATIONS_TABLE, type InvitationStore } from "./invitationStore";
import type { PreparedResetLink, ResetLinkIssued, ResetLinkStore } from "./resetLinkStore";
import { USERS_TABLE } from "./setupStore";
import { liveSessionBindings, liveSessionCondition, SESSIONS_TABLE, type SignInStore } from "./signInStore";
import type { KeyStatus } from "./keyGuard";
import { keyRefusal, TWO_STEP_TABLE, type TwoStepStore } from "./twoStepStore";
import type { SettingsStore } from "./settingsStore";
import { TWO_STEP_RULE_ACCOUNT_SQL, twoStepRequiredSql } from "./twoStepRule";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import type { ActivityAppend, ActivityLog } from "./activityLog";
import type { AgentAccessStore } from "./agentAccessStore";
import { ACCESS_TOKENS_TABLE, activeTokenCondition, type AccessTokenAnswered, type TokenStore } from "./tokenStore";

// Account administration in the installation object (story 1.9, D-3, D-4, D-5, D-6). It reads and
// writes the `users` table (setupStore.ts) and keeps no table of its own.
//
// - Each function is called by its operation in the installation object inside one
//   `transactionSync`, right after the access gate's `decide` admitted the request in the same step
//   (administrator only, the page binding on a change). The access rules are the gate's; the refusals
//   here are the account's own, and each writes nothing.
// - `accounts` is the Users read (story 1.10, D-2, D-4): the accounts, deactivated included, each
//   with whether two-step verification is on (a `two_step` row), its last sign-in (D-3) and how many
//   projects it is a member of with a role; the live invitations (`InvitationStore.liveInvitations`);
//   how many active administrators there are; and per list whether more than USERS_READ_LIMIT
//   exist. The accounts are chosen in SQL, `ORDER BY name COLLATE NOCASE, email LIMIT` the limit
//   plus one, in a subquery, so the cap cuts accounts, never membership rows; the project counts and
//   the administrators' count are taken outside the limit, the latter over every account. The page
//   kept is then sorted by name with story 1.7's collator, then by email. A row beyond the limit
//   only sets its list's flag.
// - `detail` answers one account (story 1.10, D-2), beyond the cap too: the same entry with each
//   project it is a member of with a role and that role, sorted as the project list is (story 1.7's
//   D-2); `account_not_found` for an unknown account.
// - `changeRole` sets an account's installation role, given the version the page read (standing
//   rule 1). In this order: `account_not_found` for an unknown account; `user_changed` when the
//   version differs (a request for the role the account already has included); `last_administrator`
//   when the change would demote the only active administrator (FR-68, D-5). The role the account
//   already has, at the current version, succeeds and writes nothing. A role change of an inactive
//   account is allowed and raises the version; while inactive the account does not count. An
//   administrator may change their own role (D-6). A demotion (an administrator given the standard
//   role, active or not) cancels the invitations the account sent that have not been accepted, in
//   the same step, as a deactivation does (`InvitationStore.cancelSentBy`, D-8 as extended by
//   Kevin, 2026-12-03); a promotion revives none, and a refused change or the role already held cancels none.
// - `deactivate` and `reactivate` set the account's active state, given the version the page read,
//   with the same order of refusals (`last_administrator` only for a deactivation). Deactivating ends
//   everything the account had in flight and keeps its live cookies' hashes
//   (`SignInStore.endSessionsForDeactivation`, D-1), and cancels the invitations it sent that have
//   not been accepted (`InvitationStore.cancelSentBy`, D-8). Reactivating deletes the kept hashes
//   (`SignInStore.clearDeactivated`), creates no session and revives no invitation; a reactivated
//   administrator counts again. The state the account already has, at the current version, succeeds
//   and writes nothing. An administrator may deactivate themself while another is active (D-6).
// - Story 1.10 (D-10, D-11, D-12, D-16) adds three changes, each allowed on oneself and on a
//   deactivated account, each answering the bare entry:
//   - `rename` sets an account's name, given the version the page read: `account_not_found`, then
//     `user_changed`, then the write raising the version; the name the account already has, at the
//     current version, writes nothing and keeps the version.
//   - `changeEmail` sets an account's email (normalised by the route), given the version the page
//     read: `account_not_found`; `user_changed`; the email the account already has succeeds and
//     writes nothing; `account_email_taken` when another account holds it, active or deactivated;
//     `account_email_invited` when a live invitation (not expired at the deciding time, not
//     cancelled) is waiting for it; both name the field `email`. Then the email is written with the
//     version raised (D-12) and the new and the old address's failure counts cleared (both keys made
//     before the step; `user_changed` when the stored email is not the one the old key was made for);
//     the network address's and marker's counts stay. For an active account `SignInStore.endAllSessions` ends everything it had in flight,
//     keeping no hash. A deactivated account's kept hashes stay, so its old cookies still answer
//     `access_changed`. Two-step, recovery codes, the password, memberships, the invitations the
//     account sent and markers are unchanged (D-14). Story 1.10's D-13 left the change's activity entry
//     to story 1.14, which writes `email_changed` (below).
//   - `signOut` ends everything an active account has in flight (`endAllSessions`), taking no version
//     and leaving it; `account_not_found` for an unknown account; a deactivated account succeeds,
//     ending nothing.
// - Story 1.11 (D-2, D-11, D-19, D-21, D-22, D-28): password reset links (`ResetLinkStore`).
//   - `issueResetLink` issues one for another, active account, taking no version (D-3):
//     `account_not_found`, then `account_is_yours` for the administrator's own account (D-28), then
//     `account_deactivated`; then any live link of the account is cancelled and the new one answered
//     once. Password, sessions, two-step and markers are unchanged.
//   - The Users read adds the live reset links of active accounts, by expiry, capped as the other
//     lists, and each invitation's link id; the detail adds the account's own live reset link.
//   - A deactivation cancels the account's live reset links after its sessions end, and, where it
//     cancels the invitations the account sent, the reset links it issued; a demotion cancels the
//     reset links it issued with its invitations. An email change cancels the account's live reset
//     links in its step, active or deactivated. Reactivation and promotion revive none.
// - Story 1.11, spec 3 (D-3, D-13, D-14, D-15, D-19, D-28): two-step verification. Each answers the
//   detail entry (`detail`), and is allowed on a deactivated account.
//   - `resetTwoStep` takes no version (D-3): `account_not_found`, then `account_is_yours` for the
//     administrator's own account (D-28), then `two_step_off` when the account has no `two_step` row,
//     then, for an account required by its flag or the setting, the key's own refusal unless set-up is
//     available (SCRUM-321): the reset would confine it to a set-up that cannot succeed, and take the
//     recovery codes that still sign it in. The way on is to remove the requirement, or turn the setting
//     off, which need no key, and then to reset. Administrator recovery (story 1.13) is not refused;
//     then `TwoStepStore.resetForAccount` deletes its authenticator, set-ups, recovery codes, account
//     checks and pending second steps, and the set-up offer is set (D-14). Sessions, the password,
//     markers and the requirement are kept: a required account's kept sessions are confined by the
//     gate from their next request (D-16).
//   - `setTwoStepRequired` sets or clears `two_step_required`, given the version the page read:
//     `account_not_found`; `user_changed` for another version or for the value already held; for a
//     requirement on an account without two-step verification, the key's own refusal
//     (`deployment_key_missing` / `deployment_key_mismatch`) unless set-up is available (the key's
//     state read before the step), then `two_step_self_required` on the administrator's own account;
//     then the write raising the version. Removing it is never refused for the key.
//   - The Users read and the detail add `twoStepRequired`.
// - Story 1.16 (D-1, D-3, D-10, D-13): each entry of the Users read and the detail adds
//   `twoStepRequiredEffective`, required by the account's flag or the installation's setting (the rule's
//   fragment of twoStepRule.ts); each live invitation adds it (the setting's value, from the same
//   module); both replies add `requireTwoStepForEveryone`, the setting as the settings store reads it.
//   `twoStepRequired` keeps its meaning, the account's own flag, which `setTwoStepRequired` still
//   writes alone. `resetTwoStep` still sets the offer unconditionally: `takeNotices` answers it only for
//   an account not required, one rule at the reader (review R1-8).
// - The last-administrator rule is SQL (D-5, D-12): whether the target is an active administrator
//   the change would demote, and how many other active administrators there are, both read in the
//   deciding step, so of two requests that would together leave none the second reads the first
//   one's write. An account row exists only once its invitation was accepted, so an unaccepted
//   invitation never counts (CA-23). No role is compared in TypeScript.
// - Accounts live only in the installation object, which no revision restore touches (standing
//   rule 9, D-11): the two-step requirement and the set-up offer are installation records, which a
//   revision restore leaves unchanged (story 1.11, D-25).
//
// - Story 1.14 (spec 3b; D-2, D-6, D-7): every change here appends its activity entry in its step,
//   after the checks and writes, at the operation's deciding time: the gate's actor (its name as the
//   gate read it, its email from its row), the account acted on always named (the administrator's own
//   included) as it was before the change, and the detail flag `viaAdministration`. The detail states
//   only what the step did, from counts read in it: sessions live before they ended, reset links and
//   sent invitations cancelled. A refusal throws before the entry; a no-op (the same role, name, email
//   or active state) returns before any write and writes no entry. `changeRole` checks the same role
//   explicitly, before any write.
// - Story 1.19 (build 4; D-3, CG-27): a deactivation also ends every access token of the account, in its step and
//   after its own entry, the administrator acting. A reactivation brings none back.
// - Story 1.19 (build 4b; D-18): `revokeToken` ends one access token of an account, the administrator's own included,
//   taking no version: `account_not_found`, then the token store's `access_token_not_found`. No other change here
//   ends one. The Users read and the detail count each account's active tokens at the deciding time, outside the
//   limit as the project counts are; the detail also lists them and says whether agent access is on. Unlike the
//   changes of story 1.14 (above), the entry is the token store's.
//
// No refusal carries a value; nothing here logs.

type AccountRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  active: number;
  version: number;
};

const ENTRY_COLUMNS = "id, name, email, role, active, version";

function entryOf(row: AccountRow): AccountEntry {
  return { id: row.id, name: row.name, email: row.email, role: row.role as InstallationRole, active: row.active === 1, version: row.version };
}

/** The account acted on as an entry names it (D-6): its id, and its name and email before the change. */
function subjectOf(row: AccountRow): { id: string; name: string; email: string } {
  return { id: row.id, name: row.name, email: row.email };
}

type UsersReadRow = AccountRow & {
  last_signed_in_at: number | null;
  two_step_required: number;
  two_step_required_effective: number;
  two_step: number;
  project_count: number;
  active_tokens: number;
};

/**
 * The Users read's columns for the accounts aliased `u` (story 1.10, D-2): the bare entry's, the last
 * sign-in, whether a `two_step` row exists and the memberships with a role, counted per account.
 * Story 1.12 (D-17): only memberships of projects that still exist are counted, as the detail's join does.
 * Story 1.16 (D-1, D-3): whether the account is required in effect, by its flag or the installation's
 * setting, from the rule's fragment.
 * Story 1.19 (build 4b): the account's active access tokens. Its one binding is the deciding time, and comes before
 * any of the statement's own.
 */
const USERS_READ_COLUMNS = `u.id AS id, u.name AS name, u.email AS email, u.role AS role, u.active AS active, u.version AS version,
       u.last_signed_in_at AS last_signed_in_at, u.two_step_required AS two_step_required,
       ${twoStepRequiredSql("u")} AS two_step_required_effective,
       EXISTS (SELECT 1 FROM ${TWO_STEP_TABLE} t WHERE t.account_id = u.id) AS two_step,
       (SELECT COUNT(*) FROM ${PROJECT_MEMBERS_TABLE} m WHERE m.account_id = u.id AND m.role IS NOT NULL
          AND EXISTS (SELECT 1 FROM ${PROJECTS_TABLE} p WHERE p.id = m.project_id)) AS project_count,
       (SELECT COUNT(*) FROM ${ACCESS_TOKENS_TABLE} a WHERE a.account_id = u.id AND ${activeTokenCondition("a")}) AS active_tokens`;

function usersReadEntryOf(row: UsersReadRow): UsersReadEntry {
  return {
    ...entryOf(row),
    twoStep: row.two_step === 1,
    twoStepRequired: row.two_step_required === 1,
    twoStepRequiredEffective: row.two_step_required_effective === 1,
    lastSignedInAt: row.last_signed_in_at === null ? null : new Date(row.last_signed_in_at).toISOString(),
    projectCount: row.project_count,
    activeTokens: row.active_tokens,
  };
}

export class AccountAdminStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly signIn: SignInStore,
    private readonly invitations: InvitationStore,
    private readonly resetLinks: ResetLinkStore,
    private readonly twoStep: TwoStepStore,
    private readonly activityLog: ActivityLog,
    /** The installation's settings (story 1.16, D-3): whether two-step verification is required for everyone, for the reads. */
    private readonly settings: SettingsStore,
    private readonly tokens: TokenStore,
    /** The agent-access setting (story 1.19, build 4b), for the detail. */
    private readonly agentAccess: AgentAccessStore,
  ) {}

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /**
   * The Users read at `now` (story 1.10, D-2, D-4): at most USERS_READ_LIMIT accounts, chosen by name
   * and email in SQL and then sorted by name with story 1.7's collator, then by email; at most
   * USERS_READ_LIMIT live invitations by email; at most USERS_READ_LIMIT live reset links of active
   * accounts by expiry (story 1.11, D-11); the active administrators among all accounts; and per list
   * whether more exist. Synchronous and read-only.
   */
  accounts(now: number): AccountsReply {
    const rows = this.sql
      .exec<UsersReadRow>(
        `SELECT ${USERS_READ_COLUMNS}
           FROM (SELECT ${ENTRY_COLUMNS}, last_signed_in_at, two_step_required FROM ${USERS_TABLE} ORDER BY name COLLATE NOCASE, email LIMIT ?) u
           ORDER BY u.name COLLATE NOCASE, u.email`,
        now,
        USERS_READ_LIMIT + 1,
      )
      .toArray();
    // The SQL order decides which accounts are kept (the outer ORDER BY makes the row beyond the
    // limit the last one, since SQLite does not promise to keep a subquery's order); that row only
    // sets the flag. NOCASE folds ASCII only, so near the cut it can differ from the collator's order.
    const accountsTruncated = rows.length > USERS_READ_LIMIT;
    const kept = rows.slice(0, USERS_READ_LIMIT);
    kept.sort((a, b) => NAME_ORDER.compare(a.name, b.name) || (a.email < b.email ? -1 : a.email > b.email ? 1 : 0));
    const invitations = this.invitations.liveInvitations(now, USERS_READ_LIMIT + 1);
    const resetLinks = this.resetLinks.liveLinks(now, USERS_READ_LIMIT + 1);
    const { administrators } = this.sql
      .exec<{ administrators: number }>(`SELECT COUNT(*) AS administrators FROM ${USERS_TABLE} WHERE role = 'administrator' AND active = 1`)
      .one();
    return {
      accounts: kept.map(usersReadEntryOf),
      invitations: invitations.slice(0, USERS_READ_LIMIT),
      resetLinks: resetLinks.slice(0, USERS_READ_LIMIT),
      activeAdministrators: administrators,
      requireTwoStepForEveryone: this.settings.requireTwoStep(),
      accountsTruncated,
      invitationsTruncated: invitations.length > USERS_READ_LIMIT,
      resetLinksTruncated: resetLinks.length > USERS_READ_LIMIT,
    };
  }

  /**
   * One account as the Users read gives it, with each project it is a member of with a role and that
   * role, sorted as the project list is (story 1.10, D-2), its live reset link at `now`, or null
   * (story 1.11, D-19), its access tokens as its own list has them at `now`, and whether agent access is on
   * (story 1.19). Refuses `account_not_found` for an unknown account. Synchronous and read-only.
   */
  detail(userId: string, now: number): AccountDetailReply {
    const row = this.sql.exec<UsersReadRow>(`SELECT ${USERS_READ_COLUMNS} FROM ${USERS_TABLE} u WHERE u.id = ?`, now, userId).toArray()[0];
    if (!row) throw new OperationRefusal("account_not_found");
    const projects = this.sql
      .exec<{ id: string; name: string; created_at: number; role: MembershipRole }>(
        `SELECT p.id AS id, p.name AS name, p.created_at AS created_at, m.role AS role
           FROM ${PROJECT_MEMBERS_TABLE} m JOIN ${PROJECTS_TABLE} p ON p.id = m.project_id
           WHERE m.account_id = ? AND m.role IS NOT NULL`,
        userId,
      )
      .toArray();
    return {
      ...usersReadEntryOf(row),
      projects: sortProjects(projects).map((project) => ({ id: project.id, name: project.name, role: project.role })),
      resetLink: this.resetLinks.liveLinkOf(userId, now),
      requireTwoStepForEveryone: this.settings.requireTwoStep(),
      accessTokens: this.tokens.listed(userId, now),
      agentAccessEnabled: this.agentAccess.group().enabled,
    };
  }

  /**
   * Sets `userId`'s installation role to `role`, given `baseVersion`, the version the page read;
   * answers the account as stored. Refuses, writing nothing, in the order at the top of this file.
   * A demotion cancels the invitations the account sent that have not been accepted, and the reset
   * links it issued that are live (story 1.11, D-22), at `now`. A promotion cancels the account's own
   * live reset links (D-22 extended, the orchestrator's ruling of 2026-12-06 on the whole-story
   * review's finding 12), so a link issued for a standard user cannot set an administrator's password.
   * Synchronous: call it in the operation's deciding step, after the gate admitted it.
   */
  changeRole(userId: string, role: InstallationRole, baseVersion: number, actor: Actor, now: number): AccountEntry {
    const current = this.checked(userId, baseVersion);
    // Story 1.14 (spec 3b; D-2): the role the account already has is no change: nothing is written,
    // so no entry. Checked here, before any write, rather than left to the UPDATE's condition.
    if (current.role === role) return entryOf(current);
    // D-5: the change demotes an active administrator when the target is one and the role asked for
    // is another; it is refused when no other active administrator exists. `demotesAny` is any
    // administrator, active or not, given another role (with two roles, the standard role): it
    // cancels the invitations they sent. `promotes` is an account given the administrator role it did
    // not hold: it cancels the account's own live reset links (D-22 extended, 2026-12-06).
    const { demotes, demotesAny, promotes, others } = this.sql
      .exec<{ demotes: number; demotesAny: number; promotes: number; others: number }>(
        `SELECT (role = 'administrator' AND active = 1 AND role != ?) AS demotes,
                (role = 'administrator' AND role != ?) AS demotesAny,
                (role != ? AND ? = 'administrator') AS promotes,
                (SELECT COUNT(*) FROM ${USERS_TABLE} WHERE role = 'administrator' AND active = 1 AND id != ?) AS others
           FROM ${USERS_TABLE} WHERE id = ?`,
        role,
        role,
        role,
        role,
        userId,
        userId,
      )
      .one();
    if (demotes === 1 && others === 0) throw new OperationRefusal("last_administrator");
    // Only a different role reaches here; it is written with the next version.
    this.sql.exec(`UPDATE ${USERS_TABLE} SET role = ?, version = version + 1 WHERE id = ? AND role != ?`, role, userId, role);
    // A demotion cancels every unused invitation the account sent, in this step, as a deactivation
    // does (D-8, extended by Kevin on 2026-12-03 after the whole-story review's finding 1): a demoted person
    // can no longer accept an administrator invitation they sent and so become one again.
    // Story 1.11 (D-22, Kevin's): the reset links the demoted administrator issued are cancelled with
    // them, so no link outlives its issuer's authority.
    let sentLinksCancelled = 0;
    if (demotesAny === 1) {
      sentLinksCancelled += this.invitations.cancelSentBy(userId, now);
      sentLinksCancelled += this.resetLinks.cancelIssuedBy(userId, now);
    }
    // A promotion cancels the account's own live reset links in this step (D-22 extended, the
    // orchestrator's ruling of 2026-12-06): each then answers reset_link_cancelled.
    const resetLinksCancelled = promotes === 1 ? this.resetLinks.cancelForAccount(userId, now) : 0;
    // Story 1.14 (spec 3b; D-2): the old role as read before the write, and what this step cancelled.
    this.record(
      {
        kind: "role_changed",
        subject: subjectOf(current),
        detail: { from: current.role, to: role, sentLinksCancelled: sentLinksCancelled > 0, resetLinkCancelled: resetLinksCancelled > 0 },
      },
      actor,
      now,
    );
    return this.stored(userId);
  }

  /**
   * Deactivates `userId` at `now`, given `baseVersion`, the version the page read; answers the account
   * as stored. Refuses, writing nothing, `account_not_found`, then `user_changed`, then
   * `last_administrator` when it is the only active administrator (D-5). Ends its sessions and
   * everything in flight, keeping the live cookies' hashes (D-1), cancels its live reset links and
   * the invitations it sent that have not been accepted (D-8) and the reset links it issued that are
   * live (story 1.11, D-22), and ends its access tokens (story 1.19, CG-27). An account already inactive, at the
   * current version, writes nothing. Synchronous: call it in the operation's deciding step, after the gate admitted it.
   */
  deactivate(userId: string, baseVersion: number, actor: Actor, now: number): AccountEntry {
    const current = this.checked(userId, baseVersion);
    if (current.active === 0) return entryOf(current);
    // D-5: deactivating an active administrator is refused when no other active administrator exists.
    const { administrator, others } = this.sql
      .exec<{ administrator: number; others: number }>(
        `SELECT (role = 'administrator' AND active = 1) AS administrator,
                (SELECT COUNT(*) FROM ${USERS_TABLE} WHERE role = 'administrator' AND active = 1 AND id != ?) AS others
           FROM ${USERS_TABLE} WHERE id = ?`,
        userId,
        userId,
      )
      .one();
    if (administrator === 1 && others === 0) throw new OperationRefusal("last_administrator");
    // Story 1.14 (spec 3b): the sessions live before they end, for the entry's detail.
    const sessionsLive = this.liveSessions(userId, now);
    this.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0, version = version + 1 WHERE id = ? AND active = 1`, userId);
    this.signIn.endSessionsForDeactivation(userId, now);
    // Story 1.11 (D-22, Kevin's): after the sessions end, the account's own live reset links; where its
    // sent invitations are cancelled, the reset links it issued.
    const resetLinksCancelled = this.resetLinks.cancelForAccount(userId, now);
    const sentLinksCancelled = this.invitations.cancelSentBy(userId, now) + this.resetLinks.cancelIssuedBy(userId, now);
    const acting = this.record(
      {
        kind: "account_deactivated",
        subject: subjectOf(current),
        detail: { sessionsEnded: sessionsLive > 0, resetLinkCancelled: resetLinksCancelled > 0, sentLinksCancelled: sentLinksCancelled > 0 },
      },
      actor,
      now,
    );
    this.tokens.end({ accountId: userId }, "deactivated", acting, now);
    return this.stored(userId);
  }

  /**
   * Reactivates `userId`, given `baseVersion`; answers the account as stored. Refuses, writing
   * nothing, `account_not_found`, then `user_changed`. Deletes the account's kept hashes, so its
   * old cookies answer `not_signed_in`; creates no session and revives no cancelled invitation (D-8).
   * An account already active, at the current version, writes nothing. Synchronous: call it in the
   * operation's deciding step, after the gate admitted it.
   */
  reactivate(userId: string, baseVersion: number, actor: Actor, now: number): AccountEntry {
    const current = this.checked(userId, baseVersion);
    if (current.active === 1) return entryOf(current);
    this.sql.exec(`UPDATE ${USERS_TABLE} SET active = 1, version = version + 1 WHERE id = ? AND active = 0`, userId);
    this.signIn.clearDeactivated(userId);
    this.record({ kind: "account_reactivated", subject: subjectOf(current), detail: {} }, actor, now);
    return this.stored(userId);
  }

  /**
   * Sets `userId`'s name to `name` (already trimmed by the route's field), given `baseVersion`, the
   * version the page read (story 1.10, D-10); answers the account as stored. Refuses, writing
   * nothing, `account_not_found`, then `user_changed`. The name it already has writes nothing and
   * keeps the version. Synchronous: call it in the operation's deciding step, after the gate admitted it.
   */
  rename(userId: string, name: string, baseVersion: number, actor: Actor, now: number): AccountEntry {
    const current = this.checked(userId, baseVersion);
    if (current.name === name) return entryOf(current);
    this.sql.exec(`UPDATE ${USERS_TABLE} SET name = ?, version = version + 1 WHERE id = ? AND name != ?`, name, userId, name);
    // Story 1.14 (spec 3b; D-2, D-6): the account named as it was, even the administrator's own.
    this.record({ kind: "name_changed", subject: subjectOf(current), detail: { from: current.name, to: name } }, actor, now);
    return this.stored(userId);
  }

  /** The stored email of `userId`, null for an unknown account: for making its failure key before the step. */
  storedEmail(userId: string): string | null {
    return this.row(userId)?.email ?? null;
  }

  /**
   * Sets `userId`'s email to `email` (already normalised by the route's field), given `baseVersion`
   * (story 1.10, D-11, D-12); answers the account as stored. `emailKey` is the new address's failure
   * key and `old` the old one's with the email it was made for, both made before the deciding step; `now` the deciding time, for whether an invitation is live.
   * Refuses, writing nothing, in the order at the top of this file. Synchronous: call it in the
   * operation's deciding step, after the gate admitted it.
   */
  changeEmail(userId: string, email: string, emailKey: string, old: { email: string | null; key: string }, baseVersion: number, actor: Actor, now: number): AccountEntry {
    const current = this.checked(userId, baseVersion);
    if (current.email !== old.email) throw new OperationRefusal("user_changed");
    if (current.email === email) return entryOf(current);
    const taken = this.sql.exec(`SELECT 1 FROM ${USERS_TABLE} WHERE email = ? AND id != ? LIMIT 1`, email, userId).toArray().length > 0;
    if (taken) throw new OperationRefusal("account_email_taken", "email");
    const invited =
      this.sql.exec(`SELECT 1 FROM ${INVITATIONS_TABLE} WHERE email = ? AND expires_at > ? AND cancelled_at IS NULL LIMIT 1`, email, now).toArray().length > 0;
    if (invited) throw new OperationRefusal("account_email_invited", "email");
    // Story 1.14 (spec 3b): an active account's sessions live before they end, for the entry's detail.
    const sessionsLive = current.active === 1 ? this.liveSessions(userId, now) : 0;
    this.sql.exec(`UPDATE ${USERS_TABLE} SET email = ?, version = version + 1 WHERE id = ?`, email, userId);
    this.signIn.clearEmailCount(emailKey);
    this.signIn.clearEmailCount(old.key);
    if (current.active === 1) this.signIn.endAllSessions(userId, now);
    // Story 1.11 (D-21, deferred row R2): the account's live reset links, active or deactivated. Story
    // 1.17 (D-26): with the requests waiting for the old email as well as the new one, stored above.
    const resetLinksCancelled = this.resetLinks.cancelForAccount(userId, now, current.email);
    this.record(
      {
        kind: "email_changed",
        subject: subjectOf(current),
        detail: { from: current.email, to: email, sessionsEnded: sessionsLive > 0, resetLinkCancelled: resetLinksCancelled > 0 },
      },
      actor,
      now,
    );
    return this.stored(userId);
  }

  /**
   * Ends everything `userId` has in flight (story 1.10, D-16), taking no version; answers the account
   * as stored, its version unchanged. Refuses `account_not_found` for an unknown account. A
   * deactivated account succeeds and nothing is ended (its kept hashes stay). Synchronous: call it
   * in the operation's deciding step, after the gate admitted it.
   */
  signOut(userId: string, actor: Actor, now: number): AccountEntry {
    const current = this.row(userId);
    if (!current) throw new OperationRefusal("account_not_found");
    // Story 1.14 (spec 3b; D-2): logged as a request made, even when no session was live (a
    // deactivated account's kept hashes are not live sessions).
    const sessionsLive = current.active === 1 ? this.liveSessions(userId, now) : 0;
    if (current.active === 1) this.signIn.endAllSessions(userId, now);
    this.record({ kind: "signed_out_everywhere", subject: subjectOf(current), detail: { sessionsEnded: sessionsLive > 0 } }, actor, now);
    return entryOf(current);
  }

  /**
   * Issues a password reset link for `userId` by `issuer`, the gate's actor, at `now` (story 1.11,
   * D-2), from `link`, made before the step; takes no version (D-3). Refuses, writing nothing,
   * `account_not_found`, then `account_is_yours` for the issuer's own account (D-28), then
   * `account_deactivated`; then cancels any live link of the account and answers the new one once
   * (`ResetLinkStore.issue`). Synchronous: call it in the operation's deciding step, after the gate
   * admitted it.
   */
  issueResetLink(userId: string, issuer: Actor, now: number, link: PreparedResetLink): ResetLinkIssued {
    const current = this.row(userId);
    if (!current) throw new OperationRefusal("account_not_found");
    if (current.id === issuer.accountId) throw new OperationRefusal("account_is_yours");
    if (current.active !== 1) throw new OperationRefusal("account_deactivated");
    const issued = this.resetLinks.issue(userId, issuer, now, link);
    // Story 1.14 (spec 3b; D-2): the expiry only; never the link, its secret or its id.
    this.record({ kind: "reset_link_issued", subject: subjectOf(current), detail: { expiresAt: issued.expiresAt } }, issuer, now);
    return issued;
  }

  /**
   * Resets `userId`'s two-step verification for `actor`, the gate's actor, at `now` (story 1.11, D-13,
   * D-14), taking no version (D-3); `keyStatus` is the deployment key's state, read before the step.
   * Answers the detail entry. Refuses, writing nothing, in the order at the top of this file.
   * Synchronous: call it in the operation's deciding step, after the gate admitted it.
   */
  resetTwoStep(userId: string, actor: Actor, keyStatus: KeyStatus, now: number): AccountDetailReply {
    const current = this.row(userId);
    if (!current) throw new OperationRefusal("account_not_found");
    if (current.id === actor.accountId) throw new OperationRefusal("account_is_yours");
    const on = this.sql.exec(`SELECT 1 FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, userId).toArray().length > 0;
    if (!on) throw new OperationRefusal("two_step_off");
    // Nobody is confined to a set-up the installation cannot do (as `setTwoStepRequired`): without the
    // requirement, which is removed without a key, the reset goes through.
    const refusal = this.sql.exec<{ required: number }>(TWO_STEP_RULE_ACCOUNT_SQL, userId).one().required === 1 ? keyRefusal(keyStatus) : null;
    if (refusal) throw refusal;
    this.twoStep.resetForAccount(userId, now);
    this.sql.exec(`UPDATE ${USERS_TABLE} SET two_step_offer = 1 WHERE id = ?`, userId);
    this.record({ kind: "two_step_reset", subject: subjectOf(current), detail: {} }, actor, now);
    return this.detail(userId, now);
  }

  /**
   * Requires two-step verification for `userId` or removes the requirement (`required`), given
   * `baseVersion`, for `actor`, the gate's actor (story 1.11, D-15); `keyStatus` is the deployment
   * key's state, read before the step. Answers the detail entry at `now`. Refuses, writing nothing,
   * in the order at the top of this file. Synchronous: call it in the operation's deciding step,
   * after the gate admitted it.
   */
  setTwoStepRequired(userId: string, actor: Actor, required: boolean, baseVersion: number, keyStatus: KeyStatus, now: number): AccountDetailReply {
    const current = this.checked(userId, baseVersion);
    const value = required ? 1 : 0;
    const held = this.sql.exec(`SELECT 1 FROM ${USERS_TABLE} WHERE id = ? AND two_step_required = ?`, userId, value).toArray().length > 0;
    // Story 1.9's rule for a state already held: the page read something else.
    if (held) throw new OperationRefusal("user_changed");
    if (required) {
      const on = this.sql.exec(`SELECT 1 FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, userId).toArray().length > 0;
      if (!on) {
        // Nobody is confined to a set-up the installation cannot do.
        const refusal = keyRefusal(keyStatus);
        if (refusal) throw refusal;
        if (current.id === actor.accountId) throw new OperationRefusal("two_step_self_required");
      }
    }
    this.sql.exec(`UPDATE ${USERS_TABLE} SET two_step_required = ?, version = version + 1 WHERE id = ?`, value, userId);
    this.record({ kind: required ? "two_step_required" : "two_step_not_required", subject: subjectOf(current), detail: {} }, actor, now);
    return this.detail(userId, now);
  }

  /**
   * Ends `userId`'s access token `tokenId` for `actor`, the gate's actor, at `now` (story 1.19, build 4b), taking no
   * version; answers its entry. Refuses, writing nothing, `account_not_found`, then `access_token_not_found` for a
   * token that is not that person's. One already ended succeeds, writing nothing. The token store ends it and
   * writes its entry. Synchronous: call it in the operation's deciding step, after the gate admitted it.
   */
  revokeToken(userId: string, tokenId: string, actor: Actor, now: number): AccessTokenAnswered {
    if (!this.row(userId)) throw new OperationRefusal("account_not_found");
    return this.tokens.revokeFor(userId, tokenId, actor, now);
  }

  /**
   * Appends an administrator's change (story 1.14, spec 3b; D-6, D-7) at `at`, in the caller's step,
   * after the change's checks and writes: `actor` is the gate's, with the name the gate read and its
   * row's email, and the detail is flagged `viaAdministration`. Answers the entry's actor, for a further entry
   * of the same step.
   */
  private record(entry: Omit<ActivityAppend, "actor" | "detail"> & { detail: Record<string, unknown> }, actor: Actor, at: number): ActivityAppend["actor"] {
    // On one's own account the row may already hold the new email: take it from the subject, read
    // before the change.
    const email = entry.subject && entry.subject.id === actor.accountId ? entry.subject.email : this.row(actor.accountId)?.email;
    // The gate admitted the actor in this step, and accounts are never deleted.
    if (email === undefined) throw new OperationRefusal("internal_error");
    const acting = { kind: "account" as const, id: actor.accountId, name: actor.name, email, via: actor.via };
    this.activityLog.append({ ...entry, actor: acting, detail: { ...entry.detail, viaAdministration: true } }, at);
    return acting;
  }

  /**
   * How many of the account's sessions are live at `now` (story 1.14, spec 3b): read before a step ends
   * them, under the stored session period read in the same step (story 1.15, D-5), so it counts what
   * the gate counts.
   */
  private liveSessions(userId: string, now: number): number {
    return this.sql
      .exec<{ n: number }>(
        `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} s WHERE s.user_id = ? AND ${liveSessionCondition("s")}`,
        userId,
        ...liveSessionBindings(now, this.signIn.idleLimitMs()),
      )
      .one().n;
  }

  /** The account, refused `account_not_found` when unknown and `user_changed` at another version. */
  private checked(userId: string, baseVersion: number): AccountRow {
    const current = this.row(userId);
    if (!current) throw new OperationRefusal("account_not_found");
    if (current.version !== baseVersion) throw new OperationRefusal("user_changed");
    return current;
  }

  /** The account as stored after a change in this step. */
  private stored(userId: string): AccountEntry {
    const stored = this.row(userId);
    // Accounts are never deleted, and this step holds no await, so the row read above is still there.
    if (!stored) throw new OperationRefusal("internal_error");
    return entryOf(stored);
  }

  private row(userId: string): AccountRow | null {
    return this.sql.exec<AccountRow>(`SELECT ${ENTRY_COLUMNS} FROM ${USERS_TABLE} WHERE id = ?`, userId).toArray()[0] ?? null;
  }
}
