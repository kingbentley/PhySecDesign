import {
  DEFAULT_INVITATION_DAYS,
  DEFAULT_REQUIRE_TWO_STEP,
  DEFAULT_SESSION_IDLE_MINUTES,
  DEFAULT_STANDARD_USERS_CREATE,
  isStrictPublicAddress,
  secretAssociatedData,
  SECRET_LAST_CHARACTERS,
  SECRET_SETTING_NAMES,
  type InstallationGroup,
  type KeySettingName,
  type MapsGoogleKeyReply,
  type MapsGroup,
  type SavedPasswordState,
  type SavedSecretState,
  type SecretChange,
  type SecretSettingChange,
  type SecretSettingName,
  type SettingChange,
  type SettingsInstallationReply,
  type SettingsMapsReply,
  type SettingsReadReply,
  type SettingsSignInReply,
  type SignInGroup,
} from "../../shared/settings";
import { installationNameField } from "../../shared/setup";
import type { Actor } from "../../shared/actor";
import { OperationRefusal } from "../objects/ObjectBase";
import type { ActivityLog } from "./activityLog";
import { keyAttempt, type KeyGuard, type KeyStatus } from "./keyGuard";
import { SETTINGS_TABLE, USERS_TABLE } from "./setupStore";
import { TWO_STEP_RULE_TWO_STEP_TABLE } from "./twoStepRule";
import { keyRefusal } from "./twoStepStore";

// The installation's settings (story 1.15; D-1, D-2, D-10, D-16): the one writer of the Installation,
// Sign-in and Maps groups an administrator changes in Administration's Settings and of every saved
// secret (the Email group's own values are `EmailStore`'s, story 1.17, emailStore.ts), and the reader of their values (`idleMinutes`,
// `invitationDays`, `standardUsersCreate`, `requireTwoStep`) for the code that is not SQL of the
// two-step rule: the access rule reads `require_two_step` itself, in SQL, through `twoStepRule.ts`.
//
// - Tables (D-1), created if absent under data format 1 beside set-up's `settings`, whose columns do
//   not change (so no installation is re-created, standing rule 8):
//   - `installation_settings`: one row (`id = 1`) with the three groups' versions and the session
//     period, the invitation life and whether standard users may create projects. No row means every
//     default (`shared/settings.ts`: today's constants, 1,440 minutes and 7 days, and creation off)
//     and versions 1; the first save writes the row (specs 2, 3).
//   - `settings_secrets`: one row per saved secret (`shared/settings.ts`' secret names): its
//     ciphertext (`KeyGuard`'s `v1.…`), its last 4 characters (an empty text for the mail server's
//     password, of which none are kept: story 1.18, D-7), when and by whom it was saved. A
//     removed secret's row is deleted (spec 5).
//   - The installation's name and public address stay in `settings` (story 1.2), changed by the
//     Installation save (spec 2) with `UPDATE … WHERE id = 1`.
// - It reads only its own tables, set-up's (`settings`, and `users` for an entry's actor) and, for
//   story 1.16's turn-on refusal, whether the actor has a `two_step` row, and writes the activity
//   log through `ActivityLog`, so it is built right after the set-up store and before the sign-in
//   store, which with the gate, the invitation, project and account administration stores and the
//   installation object's Sign-in save reads values through it (D-2, spec 3).
// - `read` answers those three groups for the settings read (D-2, D-10), whose operation adds the Email
//   group from `EmailStore` and agent access from `AgentAccessStore`: each group's values and version, and the map key
//   only as null or its last 4 characters, when and by whom it was saved by name; never the key or
//   its ciphertext. It writes nothing.
// - The three groups' saves (D-2), each called in its operation's `gatedWithoutProject` step after the gate admitted
//   the caller, check in this order: the version the page read (`settings_changed`, nothing written),
//   then the group's rules beyond the route's schema (the Installation group: D-4's strict address
//   rule, for a changed address only), then whether anything changed (no change answers
//   `changes: []`, raises no version and writes no entry). Otherwise they write the values, raise the
//   group's version (writing the `installation_settings` row with the other groups' defaults if absent)
//   and append one `setting_changed` entry per changed value at the deciding time, the gate's actor
//   acting, marked `viaAdministration` (D-11). Spec 2 adds the Installation save, spec 3 the Sign-in save
//   and spec 5 the Maps save and removal: the key is encrypted through `KeyGuard` before the gate
//   decides (the operation's `prepare`), a key refusal is raised only after the version check, and
//   the guard's `commit()` runs before the row is written; each writes one `setting_secret_changed`
//   entry (saved, replaced or removed), never the key, its ciphertext or its last 4 characters.
// - Story 1.16 (D-2): `installation_settings` gains `require_two_step` (0 or 1, default 0), the
//   Sign-in group's "require two-step verification for everyone", under `sign_in_version`. `CREATE
//   TABLE IF NOT EXISTS` adds no column, so every local and test installation made before is
//   re-created (standing rule 8); one that is not fails (closed) every gated request, the session
//   read, every sign-in completion (`takeNotices`), every reset link's use and every administrator
//   recovery, since each reads the column. The Sign-in save changes it (spec 2; D-5, D-11): turning it
//   on is refused, after the version check, when set-up is impossible on the installation or the saving
//   administrator's own two-step is off; turning it off never is. The access rule reads the column in
//   SQL through `twoStepRule.ts` (D-1); `requireTwoStep` reports it.
// - `idleMinutes`, `invitationDays`, `standardUsersCreate` and `requireTwoStep` are synchronous, for a caller inside its
//   own step, and answer the default when no row is saved. No value is cached between requests: each
//   call reads the row.
// - Restore (criterion 18; D-16, standing rule 9): settings are installation records. No operation of
//   the installation object is on a revision restore path (revisions belong to project rooms), so a
//   revision restore leaves every setting and saved secret unchanged. No revision restore exists yet;
//   story 4.2 tests this when it builds one (limit 12).
// - Story 1.17 (spec 1): the Email group is `EmailStore`'s (emailStore.ts), with its own table; the
//   settings read's operation joins it to `read`'s groups. Its key is a row of `settings_secrets`, so
//   this store writes it (`saveSecret`, `removeSecret`), as it does the map key, and appends the
//   group's entries (`recordChanges`). Story 1.18: the mail server's password is another such row, and
//   this store deletes the group's secrets that this version cannot name (`dropUnnamedEmailSecrets`).
// - Version 6 story 2.7: the map key is read back for a signed-in person's browser (`readMapKey`,
//   `mapKeyAnswer`). It is the one saved secret that a reply holds.

export const INSTALLATION_SETTINGS_TABLE = "installation_settings";
export const SETTINGS_SECRETS_TABLE = "settings_secrets";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${INSTALLATION_SETTINGS_TABLE} (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     installation_version INTEGER NOT NULL DEFAULT 1,
     sign_in_version INTEGER NOT NULL DEFAULT 1,
     maps_version INTEGER NOT NULL DEFAULT 1,
     session_idle_minutes INTEGER NOT NULL,
     invitation_days INTEGER NOT NULL,
     standard_users_create INTEGER NOT NULL CHECK (standard_users_create IN (0, 1)),
     require_two_step INTEGER NOT NULL DEFAULT 0 CHECK (require_two_step IN (0, 1))
   )`,
  `CREATE TABLE IF NOT EXISTS ${SETTINGS_SECRETS_TABLE} (
     name TEXT PRIMARY KEY,
     ciphertext TEXT NOT NULL,
     last4 TEXT NOT NULL,
     saved_at INTEGER NOT NULL,
     saved_by TEXT NOT NULL,
     saved_by_name TEXT NOT NULL
   )`,
];

type InstallationSettingsRow = {
  installation_version: number;
  sign_in_version: number;
  maps_version: number;
  session_idle_minutes: number;
  invitation_days: number;
  standard_users_create: number;
  require_two_step: number;
};

/** The values and versions with no saved row (D-1). */
const DEFAULT_ROW: InstallationSettingsRow = {
  installation_version: 1,
  sign_in_version: 1,
  maps_version: 1,
  session_idle_minutes: DEFAULT_SESSION_IDLE_MINUTES,
  invitation_days: DEFAULT_INVITATION_DAYS,
  standard_users_create: Number(DEFAULT_STANDARD_USERS_CREATE),
  require_two_step: Number(DEFAULT_REQUIRE_TWO_STEP),
};

/** The settings read as the installation object answers it: all but the host's kind, which the Worker adds (story 1.18, D-15). */
export type StoredSettings = Omit<SettingsReadReply, "host">;

/**
 * The saved Google Maps key as read before the deciding step (version 6 story 2.7): the stored ciphertext it was
 * read from and what that gave, or null with none saved. It holds the key in clear, for one request.
 */
export type MapKeyRead = { ciphertext: string; answer: Extract<MapsGoogleKeyReply, { state: "ready" | "unreadable" }>; damaged: boolean } | null;

export class SettingsStore {
  /** Whether this start of the object has logged a saved map key that does not decrypt under the right key. */
  private mapKeyLogged = false;

  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly activityLog: ActivityLog,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /** The saved row, or the defaults when none is saved. */
  private row(): InstallationSettingsRow {
    const saved = this.sql
      .exec<InstallationSettingsRow>(
        `SELECT installation_version, sign_in_version, maps_version, session_idle_minutes, invitation_days, standard_users_create, require_two_step
         FROM ${INSTALLATION_SETTINGS_TABLE} WHERE id = 1`,
      )
      .toArray()[0];
    return saved ?? DEFAULT_ROW;
  }

  /**
   * A saved secret's state (D-10): when and by whom it was saved, and a key's last 4 characters; never its
   * ciphertext, nor any character of a password (story 1.18, D-7).
   */
  secretState(name: KeySettingName): SavedSecretState | null;
  secretState(name: "email_smtp_password"): SavedPasswordState | null;
  secretState(name: SecretSettingName): SavedSecretState | SavedPasswordState | null;
  secretState(name: SecretSettingName): SavedSecretState | SavedPasswordState | null {
    const saved = this.sql
      .exec<{ last4: string; saved_at: number; saved_by_name: string }>(
        `SELECT last4, saved_at, saved_by_name FROM ${SETTINGS_SECRETS_TABLE} WHERE name = ?`,
        name,
      )
      .toArray()[0];
    if (!saved) return null;
    const state = { savedAt: new Date(saved.saved_at).toISOString(), savedByName: saved.saved_by_name };
    return name === "email_smtp_password" ? state : { last4: saved.last4, ...state };
  }

  /**
   * The settings read's groups this store holds (D-2; all but Email and agent access): set-up's name and address, every
   * value or its default, the three versions and the map key's state. Writes nothing. An installation with no `settings` row has not
   * been set up, so no administrator can have been admitted: `internal_error`.
   */
  read(): Omit<StoredSettings, "email" | "agentAccess"> {
    const installation = this.installationGroup();
    const row = this.row();
    return {
      installation,
      signIn: this.signInGroup(row),
      maps: this.mapsGroup(),
    };
  }

  /** The Sign-in group as stored (D-5, D-6, D-7): the saved row's values and version, or the defaults. */
  private signInGroup(row: InstallationSettingsRow = this.row()): SignInGroup {
    return {
      version: row.sign_in_version,
      sessionIdleMinutes: row.session_idle_minutes,
      invitationDays: row.invitation_days,
      standardUsersCreate: row.standard_users_create === 1,
      requireTwoStep: row.require_two_step === 1,
    };
  }

  /** The Installation group as stored (D-3): set-up's `settings` row and the group's version. */
  private installationGroup(): InstallationGroup {
    const installation = this.sql
      .exec<{ installation_name: string; public_address: string }>(`SELECT installation_name, public_address FROM ${SETTINGS_TABLE} WHERE id = 1`)
      .toArray()[0];
    if (!installation) throw new OperationRefusal("internal_error");
    return { version: this.row().installation_version, installationName: installation.installation_name, publicAddress: installation.public_address };
  }

  /** The installation's public address as stored, for the Email save's rule (story 1.17, D-14). */
  publicAddress(): string {
    return this.installationGroup().publicAddress;
  }

  /**
   * Saves the Installation group (spec 2; D-2, D-3, D-4, D-11, D-12): `input.installationName` is
   * set-up's field's output (trimmed, NFC), `input.publicAddress` the normalised origin by the loose
   * rule. Refuses, writing nothing, `settings_changed` for a version other than the stored one, then
   * `invalid_input` on `publicAddress` for a changed address the strict rule refuses. Compares the
   * parsed values with the stored ones: no change answers the group and `changes: []`, raising no
   * version and writing no entry. Otherwise updates the `settings` row, raises `installation_version`
   * and appends one `setting_changed` entry per changed value at `decideAt`, name first. Answers the
   * group as stored and the changes. Synchronous: call it in the operation's deciding step, after the
   * gate admitted `actor`.
   */
  saveInstallation(
    input: { version: number; installationName: string; publicAddress: string },
    actor: Actor,
    decideAt: number,
  ): SettingsInstallationReply {
    const current = this.installationGroup();
    if (input.version !== current.version) throw new OperationRefusal("settings_changed");
    const nameChanged = input.installationName !== current.installationName;
    // Set-up's rule for a changed name only (SCRUM-287): the stored one is always sent back.
    if (nameChanged && !installationNameField.safeParse(input.installationName).success) throw new OperationRefusal("invalid_input", "installationName");
    const addressChanged = input.publicAddress !== current.publicAddress;
    if (addressChanged && !isStrictPublicAddress(input.publicAddress)) throw new OperationRefusal("invalid_input", "publicAddress");
    const changes: SettingChange[] = [];
    if (nameChanged) {
      changes.push({ setting: "installation_name", from: current.installationName, to: input.installationName });
    }
    if (addressChanged) changes.push({ setting: "public_address", from: current.publicAddress, to: input.publicAddress });
    if (changes.length === 0) return { installation: current, changes };
    this.sql.exec(`UPDATE ${SETTINGS_TABLE} SET installation_name = ?, public_address = ? WHERE id = 1`, input.installationName, input.publicAddress);
    this.raiseVersion("installation_version");
    this.recordChanges(changes, actor, decideAt);
    return { installation: this.installationGroup(), changes };
  }

  /**
   * Saves the Sign-in group (spec 3; D-2, D-5, D-6, D-7, D-11, D-12): the session period in whole
   * minutes, the invitation life in whole days and whether standard users may create projects, each
   * within the route's bounds; and whether two-step verification is required for everyone (story 1.16,
   * spec 2; absent means unchanged). Refuses, writing nothing for any value, `settings_changed` for a
   * version other than the stored one; then, only when the save turns the requirement on (story 1.16,
   * D-5), the deployment key's refusal for `keyStatus` (its state, read before the step) unless set-up
   * is possible, then `two_step_self_required` while `actor`'s own two-step is off. Turning it off, or
   * keeping it on, is never refused for these. Compares the values with the stored ones: no change
   * answers the group and `changes: []`, raising no version and writing no entry. Otherwise writes the
   * values (the row with the other groups' defaults if none is saved), raises `sign_in_version` and
   * appends one `setting_changed` entry per changed value at `decideAt`, in field order (the page's:
   * period, invitation life, two-step, project creation; story 1.16's D-20). Answers the group as stored and the changes. Writes no session row: the operation
   * ends the sessions a lengthened period must not revive through the sign-in store, in the same step
   * (D-5). Synchronous: call it in the operation's deciding step, after the gate admitted `actor`.
   */
  saveSignIn(
    input: { version: number; sessionIdleMinutes: number; invitationDays: number; standardUsersCreate: boolean; requireTwoStep?: boolean },
    actor: Actor,
    keyStatus: KeyStatus,
    decideAt: number,
  ): SettingsSignInReply {
    const current = this.signInGroup();
    if (input.version !== current.version) throw new OperationRefusal("settings_changed");
    const requireTwoStep = input.requireTwoStep ?? current.requireTwoStep;
    if (requireTwoStep && !current.requireTwoStep) {
      // Nobody is confined to a set-up the installation cannot do, nor the saver to their own.
      const refusal = keyRefusal(keyStatus);
      if (refusal) throw refusal;
      if (!this.hasTwoStep(actor.accountId)) throw new OperationRefusal("two_step_self_required");
    }
    const changes: SettingChange[] = [];
    if (input.sessionIdleMinutes !== current.sessionIdleMinutes) {
      changes.push({ setting: "session_idle_minutes", from: current.sessionIdleMinutes, to: input.sessionIdleMinutes });
    }
    if (input.invitationDays !== current.invitationDays) {
      changes.push({ setting: "invitation_days", from: current.invitationDays, to: input.invitationDays });
    }
    if (requireTwoStep !== current.requireTwoStep) {
      changes.push({ setting: "require_two_step", from: current.requireTwoStep, to: requireTwoStep });
    }
    if (input.standardUsersCreate !== current.standardUsersCreate) {
      changes.push({ setting: "standard_users_create", from: current.standardUsersCreate, to: input.standardUsersCreate });
    }
    if (changes.length === 0) return { signIn: current, changes };
    this.raiseVersion("sign_in_version");
    this.sql.exec(
      `UPDATE ${INSTALLATION_SETTINGS_TABLE} SET session_idle_minutes = ?, invitation_days = ?, standard_users_create = ?, require_two_step = ? WHERE id = 1`,
      input.sessionIdleMinutes,
      input.invitationDays,
      input.standardUsersCreate ? 1 : 0,
      requireTwoStep ? 1 : 0,
    );
    this.recordChanges(changes, actor, decideAt);
    return { signIn: this.signInGroup(), changes };
  }

  /** Whether the account's own two-step verification is on: it has a `two_step` row. */
  private hasTwoStep(accountId: string): boolean {
    return this.sql.exec(`SELECT 1 FROM ${TWO_STEP_RULE_TWO_STEP_TABLE} WHERE account_id = ?`, accountId).toArray().length > 0;
  }

  /** The stored ciphertext of the Google Maps key, or null with none saved. */
  private mapKeyCiphertext(): string | null {
    return (
      this.sql.exec<{ ciphertext: string }>(`SELECT ciphertext FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'google_maps_key'`).toArray()[0]
        ?.ciphertext ?? null
    );
  }

  /**
   * The saved Google Maps key, decrypted for a browser (version 6 story 2.7, E07-REQ-01, 06), before the gate has
   * decided: it writes nothing to the store. No deployment key, or another one, is `unreadable`, of which `keyGuard`
   * logs its one line; so is a value the right key does not decrypt.
   */
  async readMapKey(keyGuard: KeyGuard, deploymentKey: string | null | undefined): Promise<MapKeyRead> {
    const ciphertext = this.mapKeyCiphertext();
    if (ciphertext === null) return null;
    const attempt = await keyAttempt(() => keyGuard.decrypt(deploymentKey, ciphertext, secretAssociatedData("google_maps_key")));
    if ("refusal" in attempt) return { ciphertext, answer: { state: "unreadable" }, damaged: false };
    if (!attempt.value) return { ciphertext, answer: { state: "unreadable" }, damaged: true };
    return { ciphertext, answer: { state: "ready", key: new TextDecoder().decode(attempt.value) }, damaged: false };
  }

  /**
   * The answer for an admitted person (E07-REQ-05): `none` with no key saved now, what was read when it was read from
   * the value saved now, and null when that has changed, for the caller to read and decide again. Synchronous: in the
   * deciding step. A damaged value gets one log line for each start, naming no value.
   */
  mapKeyAnswer(read: MapKeyRead): MapsGoogleKeyReply | null {
    const current = this.mapKeyCiphertext();
    if (current === null) return { state: "none" };
    if (read?.ciphertext !== current) return null;
    if (read.damaged && !this.mapKeyLogged) {
      this.mapKeyLogged = true;
      console.log(JSON.stringify({ event: "map_key_unreadable", object: "installation" }));
    }
    return read.answer;
  }

  /** The Maps group as stored (D-9, D-10): its version and the key's state, never the key or its ciphertext. */
  private mapsGroup(): MapsGroup {
    return { version: this.row().maps_version, googleMapsKey: this.secretState("google_maps_key") };
  }

  /**
   * Saves or replaces the Google Maps key (spec 5; D-2, D-9, D-10, D-11, D-12). `key` is the trimmed
   * key the route checked; `encrypted` is the operation's step over the encryption made before the
   * gate decided: it raises a key refusal captured then (`deployment_key_missing` or
   * `deployment_key_mismatch`), else calls the guard's `commit()` (storing the deployment key's
   * fingerprint if none is stored) and answers the ciphertext. Refuses, writing nothing,
   * `settings_changed` for a version other than the stored one, before any key refusal. Then writes
   * the `settings_secrets` row (the ciphertext, the key's last 4 characters, when and by whom), raises
   * `maps_version` and appends one `setting_secret_changed` entry (`saved`, or `replaced` when a key
   * was saved, the same key included) at `decideAt`. Answers the group as stored and the change; the
   * key and its ciphertext are never answered or logged. Synchronous: call it in the operation's
   * deciding step, after the gate admitted `actor`.
   */
  saveMapKey(input: { version: number; key: string }, encrypted: () => string, actor: Actor, decideAt: number): SettingsMapsReply {
    const current = this.mapsGroup();
    if (input.version !== current.version) throw new OperationRefusal("settings_changed");
    const ciphertext = encrypted();
    this.raiseVersion("maps_version");
    const change = this.saveSecret("google_maps_key", input.key, ciphertext, actor, decideAt);
    return { maps: this.mapsGroup(), changes: [change] };
  }

  /**
   * Writes a secret's row, saved or replaced: its ciphertext, the last 4 characters of `secret` when it is a
   * key, when and by whom; and appends its one entry. Answers the change. The caller has checked its group's version and
   * raises it. Synchronous, in the caller's deciding step.
   */
  saveSecret(name: SecretSettingName, secret: string, ciphertext: string, actor: Actor, at: number): SecretSettingChange {
    const change: SecretChange = this.secretState(name) === null ? "saved" : "replaced";
    this.sql.exec(
      `INSERT INTO ${SETTINGS_SECRETS_TABLE} (name, ciphertext, last4, saved_at, saved_by, saved_by_name)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (name) DO UPDATE SET ciphertext = excluded.ciphertext, last4 = excluded.last4, saved_at = excluded.saved_at,
         saved_by = excluded.saved_by, saved_by_name = excluded.saved_by_name`,
      name,
      ciphertext,
      name === "email_smtp_password" ? "" : secret.slice(-SECRET_LAST_CHARACTERS),
      at,
      actor.accountId,
      actor.name,
    );
    this.recordSecretChange(name, change, actor, at);
    return { setting: name, change };
  }

  /** Deletes a saved secret's row and appends its one entry; answers the change. As `saveSecret`, in the caller's step. */
  removeSecret(name: SecretSettingName, actor: Actor, at: number): SecretSettingChange {
    this.sql.exec(`DELETE FROM ${SETTINGS_SECRETS_TABLE} WHERE name = ?`, name);
    this.recordSecretChange(name, "removed", actor, at);
    return { setting: name, change: "removed" };
  }

  /**
   * Deletes the Email group's secrets (`email_…`) that this version cannot name, left by a later one (story
   * 1.18, D-14): with no entry and no change, since neither may hold an unknown name. Synchronous, in the
   * Email save's step.
   */
  dropUnnamedEmailSecrets(): void {
    this.sql.exec(
      `DELETE FROM ${SETTINGS_SECRETS_TABLE} WHERE substr(name, 1, 6) = 'email_' AND name NOT IN (SELECT value FROM json_each(?))`,
      JSON.stringify(SECRET_SETTING_NAMES),
    );
  }

  /**
   * Removes the Google Maps key (spec 5; D-2, D-9, D-11, D-12): needs no deployment key. Refuses,
   * writing nothing, `settings_changed` for a version other than the stored one. With no key saved it
   * is a no-op: `changes: []`, no version raise, no entry. Otherwise deletes the row, raises
   * `maps_version` and appends one `setting_secret_changed` entry (`removed`) at `decideAt`. The
   * deployment key's fingerprint stays stored (limit 9). Synchronous: call it in the operation's
   * deciding step, after the gate admitted `actor`.
   */
  removeMapKey(input: { version: number }, actor: Actor, decideAt: number): SettingsMapsReply {
    const current = this.mapsGroup();
    if (input.version !== current.version) throw new OperationRefusal("settings_changed");
    if (current.googleMapsKey === null) return { maps: current, changes: [] };
    this.raiseVersion("maps_version");
    const change = this.removeSecret("google_maps_key", actor, decideAt);
    return { maps: this.mapsGroup(), changes: [change] };
  }

  /**
   * Raises one group's version by 1 (D-12), writing the row with every default and that version at 2
   * when none is saved, so the other groups keep their defaults and versions.
   */
  private raiseVersion(column: "installation_version" | "sign_in_version" | "maps_version"): void {
    const first = { ...DEFAULT_ROW, [column]: DEFAULT_ROW[column] + 1 };
    this.sql.exec(
      `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, installation_version, sign_in_version, maps_version, session_idle_minutes, invitation_days, standard_users_create, require_two_step)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET ${column} = ${column} + 1`,
      first.installation_version,
      first.sign_in_version,
      first.maps_version,
      first.session_idle_minutes,
      first.invitation_days,
      first.standard_users_create,
      first.require_two_step,
    );
  }

  /**
   * One `setting_changed` entry per change (D-11), in the save's step at the deciding time, the gate's
   * actor acting with their email as stored, marked `viaAdministration` (Administrative change). The
   * values are those this step stores, never other request text. `EmailStore` calls it too, in the Email
   * save's step, for the service and the sender (story 1.17, D-15), and `AgentAccessStore` in its own (story 1.19).
   */
  recordChanges(changes: readonly SettingChange[], actor: Actor, at: number): void {
    const acting = this.actingAccount(actor);
    for (const change of changes) {
      this.activityLog.append({ kind: "setting_changed", actor: acting, detail: { ...change, viaAdministration: true } }, at);
    }
  }

  /**
   * One `setting_secret_changed` entry (D-11), in the save's step at the deciding time, the gate's
   * actor acting, marked `viaAdministration`: the secret's name and saved, replaced or removed only,
   * never the key, its ciphertext or its last 4 characters.
   */
  private recordSecretChange(setting: SecretSettingName, change: SecretChange, actor: Actor, at: number): void {
    this.activityLog.append({ kind: "setting_secret_changed", actor: this.actingAccount(actor), detail: { setting, change, viaAdministration: true } }, at);
  }

  /** The gate's actor as an entry names it, with their email as stored. */
  private actingAccount(actor: Actor) {
    const acting = this.sql.exec<{ email: string }>(`SELECT email FROM ${USERS_TABLE} WHERE id = ?`, actor.accountId).toArray()[0];
    // The gate admitted the actor in this step, and accounts are never deleted.
    if (!acting) throw new OperationRefusal("internal_error");
    return { kind: "account" as const, id: actor.accountId, name: actor.name, email: acting.email, via: actor.via };
  }

  /** The session period in whole minutes, read in the caller's step (D-5): 1,440 with no saved row. */
  idleMinutes(): number {
    return this.row().session_idle_minutes;
  }

  /** The invitation life in whole days, read when an invitation is issued (D-6): 7 with no saved row. */
  invitationDays(): number {
    return this.row().invitation_days;
  }

  /** Whether standard users may create projects (D-7): false with no saved row. */
  standardUsersCreate(): boolean {
    return this.row().standard_users_create === 1;
  }

  /**
   * Whether two-step verification is required for everyone (story 1.16, D-2): false with no saved
   * row. For a reply that reports the setting (the Users read and the detail, D-3); the access rule
   * itself is decided in SQL by `twoStepRule.ts`, never from this value (D-1).
   */
  requireTwoStep(): boolean {
    return this.row().require_two_step === 1;
  }
}
