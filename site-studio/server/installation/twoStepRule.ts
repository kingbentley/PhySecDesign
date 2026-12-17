// The two-step rule (story 1.16, D-1): the one definition of "required to use two-step verification"
// and "owing set-up", written once as SQL fragments over a users alias, so every place that decides
// or reports it answers the same.
//
// - Required: the account's own flag (`users.two_step_required = 1`, story 1.11's per-account
//   requirement) or the installation's setting (`installation_settings.require_two_step = 1` on the
//   one row `id = 1`, this story's "require two-step verification for everyone"). The two are stored
//   apart, so turning the setting off restores exactly what administrators set per account (D-1).
// - Owing set-up: required and no `two_step` row for the account.
//
// The places that use them (D-1; the story's brownfield.md, section 1): the access gate's session
// read (`gate.ts` `sessionAccount`, owed, in the same statement as the session), the session read
// and `takeNotices` (`signInStore.ts`), the state read, the `turn_off` check and the turn-off
// (`twoStepStore.ts` `isRequired`), the Users read and the detail (`accountAdminStore.ts`, with the
// live invitations' effective value in `invitationStore.ts`), the set-up offer's `CASE` in a reset
// link's use and an administrator recovery (`resetLinkStore.ts`, `adminRecoveryStore.ts`), and
// completing owed set-up (`twoStepStore.ts` `confirmTwoStep`, D-19). The fragments are exported so
// story 1.19's token path can use them (D-7); no token path exists yet. No TypeScript decides access
// from the flags: the settings save compares the stored setting (`settingsStore.ts`) and the Users
// replies carry the account's own flag (`accountAdminStore.ts`), and none of that decides access.
// `tests/access-checks.test.mjs` sweeps `server/` and `shared/` for a hand-written copy of the rule.
// The setting is never cached: each statement reads it (D-4).
//
// This module imports no store: the tables are named here as strings (the pattern gate.ts used for
// `GATE_TWO_STEP_TABLE`, which is now this module's `TWO_STEP_RULE_TWO_STEP_TABLE`), so the gate and
// the two-step store can both import it without a cycle.
// two-step-everyone.test.ts pins each name equal to its store's constant.

/** `INSTALLATION_SETTINGS_TABLE` in settingsStore.ts. */
export const TWO_STEP_RULE_INSTALLATION_SETTINGS_TABLE = "installation_settings";
/** `TWO_STEP_TABLE` in twoStepStore.ts (a row means two-step verification is on). */
export const TWO_STEP_RULE_TWO_STEP_TABLE = "two_step";
/** `USERS_TABLE` in setupStore.ts. */
export const TWO_STEP_RULE_USERS_TABLE = "users";

const ALIAS = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** The alias as given, refusing anything but a plain SQL name, so no other text reaches a statement. */
function alias(u: string): string {
  if (!ALIAS.test(u)) throw new Error("twoStepRule: the users alias must be a plain SQL name.");
  return u;
}

/** Whether the installation's setting requires two-step verification for everyone: false with no saved row. */
function settingSql(): string {
  return `EXISTS (SELECT 1 FROM ${TWO_STEP_RULE_INSTALLATION_SETTINGS_TABLE} two_step_rule_s WHERE two_step_rule_s.id = 1 AND two_step_rule_s.require_two_step = 1)`;
}

/**
 * A boolean SQL expression: whether the account a live invitation will make is required to use
 * two-step verification (story 1.16, D-3, D-13). It has no users row, so no flag: the rule is the
 * installation's setting alone, as `twoStepRequiredSql` reads it.
 */
export function twoStepRequiredForInvitationSql(): string {
  return `(${settingSql()})`;
}

/**
 * A boolean SQL expression over the users row aliased `u` (a table name or alias in the statement):
 * the account is required to use two-step verification, by its own flag or by the installation's
 * setting (D-1).
 */
export function twoStepRequiredSql(u: string): string {
  const users = alias(u);
  return `(${users}.two_step_required = 1 OR ${settingSql()})`;
}

/**
 * A boolean SQL expression over the users row aliased `u`: the account owes two-step set-up, that is
 * it is required (`twoStepRequiredSql`) and has no `two_step` row (D-1). The gate confines such an
 * account's sessions to `SETUP_ONLY_ROUTES`.
 */
export function twoStepOwedSql(u: string): string {
  const users = alias(u);
  return `(${twoStepRequiredSql(users)} AND NOT EXISTS (SELECT 1 FROM ${TWO_STEP_RULE_TWO_STEP_TABLE} two_step_rule_t WHERE two_step_rule_t.account_id = ${users}.id))`;
}

/**
 * One account's `required` and `owed` (each 0 or 1), for a store that asks about one account by id
 * in its own step: `SELECT … FROM users WHERE id = ?`, no row for an unknown account.
 */
export const TWO_STEP_RULE_ACCOUNT_SQL = `SELECT ${twoStepRequiredSql("two_step_rule_u")} AS required, ${twoStepOwedSql("two_step_rule_u")} AS owed
  FROM ${TWO_STEP_RULE_USERS_TABLE} two_step_rule_u WHERE two_step_rule_u.id = ?`;
