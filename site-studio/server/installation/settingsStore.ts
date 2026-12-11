import {
  DEFAULT_INVITATION_DAYS,
  DEFAULT_SESSION_IDLE_MINUTES,
  DEFAULT_STANDARD_USERS_CREATE,
  type SavedSecretState,
  type SecretSettingName,
  type SettingsReadReply,
} from "../../shared/settings";
import { OperationRefusal } from "../objects/ObjectBase";
import { SETTINGS_TABLE } from "./setupStore";

// The installation's settings (story 1.15; D-1, D-2, D-10, D-16): the one writer of the settings an
// administrator changes in Administration's Settings, and the one reader every other store uses.
//
// - Tables (D-1), created if absent under data format 1 beside set-up's `settings`, whose columns do
//   not change (so no installation is re-created, standing rule 8):
//   - `installation_settings`: one row (`id = 1`) with the three groups' versions and the session
//     period, the invitation life and whether standard users may create projects. No row means every
//     default (`shared/settings.ts`: today's constants, 1,440 minutes and 7 days, and creation off)
//     and versions 1; the first save writes the row (specs 2, 3).
//   - `settings_secrets`: one row per saved secret (`shared/settings.ts`' secret names): its
//     ciphertext (`KeyGuard`'s `v1.…`), its last 4 characters, when and by whom it was saved. A
//     removed secret's row is deleted (spec 5).
//   - The installation's name and public address stay in `settings` (story 1.2), changed by the
//     Installation save (spec 2) with `UPDATE … WHERE id = 1`.
// - It reads only its own tables and `settings`, so it is built right after the set-up store and
//   before the sign-in store, which with the gate and the invitation and project stores reads values
//   through it (D-2, spec 3).
// - `read` answers the settings read (D-2, D-10): each group's values and version, and each secret
//   only as null or its last 4 characters, when and by whom it was saved by name; never the key or
//   its ciphertext. It writes nothing.
// - `idleMinutes`, `invitationDays` and `standardUsersCreate` are synchronous, for a caller inside its
//   own step, and answer the default when no row is saved. No value is cached between requests: each
//   call reads the row.
// - Restore (criterion 18; D-16, standing rule 9): settings are installation records. No operation of
//   the installation object is on a revision restore path (revisions belong to project rooms), so a
//   revision restore leaves every setting and saved secret unchanged. No revision restore exists yet;
//   story 4.2 tests this when it builds one (limit 12).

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
     standard_users_create INTEGER NOT NULL CHECK (standard_users_create IN (0, 1))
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
};

/** The values and versions with no saved row (D-1). */
const DEFAULT_ROW: InstallationSettingsRow = {
  installation_version: 1,
  sign_in_version: 1,
  maps_version: 1,
  session_idle_minutes: DEFAULT_SESSION_IDLE_MINUTES,
  invitation_days: DEFAULT_INVITATION_DAYS,
  standard_users_create: DEFAULT_STANDARD_USERS_CREATE ? 1 : 0,
};

export class SettingsStore {
  constructor(private readonly storage: DurableObjectStorage) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /** The saved row, or the defaults when none is saved. */
  private row(): InstallationSettingsRow {
    const saved = this.sql
      .exec<InstallationSettingsRow>(
        `SELECT installation_version, sign_in_version, maps_version, session_idle_minutes, invitation_days, standard_users_create
         FROM ${INSTALLATION_SETTINGS_TABLE} WHERE id = 1`,
      )
      .toArray()[0];
    return saved ?? DEFAULT_ROW;
  }

  /** A saved secret's state (D-10): its last 4 characters, when and by whom; never its ciphertext. */
  private secretState(name: SecretSettingName): SavedSecretState | null {
    const saved = this.sql
      .exec<{ last4: string; saved_at: number; saved_by_name: string }>(
        `SELECT last4, saved_at, saved_by_name FROM ${SETTINGS_SECRETS_TABLE} WHERE name = ?`,
        name,
      )
      .toArray()[0];
    return saved ? { last4: saved.last4, savedAt: new Date(saved.saved_at).toISOString(), savedByName: saved.saved_by_name } : null;
  }

  /**
   * The settings read (D-2): set-up's name and address, every value or its default, the three
   * versions and each secret's state. Writes nothing. An installation with no `settings` row has not
   * been set up, so no administrator can have been admitted: `internal_error`.
   */
  read(): SettingsReadReply {
    const installation = this.sql
      .exec<{ installation_name: string; public_address: string }>(`SELECT installation_name, public_address FROM ${SETTINGS_TABLE} WHERE id = 1`)
      .toArray()[0];
    if (!installation) throw new OperationRefusal("internal_error");
    const row = this.row();
    return {
      installation: { version: row.installation_version, installationName: installation.installation_name, publicAddress: installation.public_address },
      signIn: {
        version: row.sign_in_version,
        sessionIdleMinutes: row.session_idle_minutes,
        invitationDays: row.invitation_days,
        standardUsersCreate: row.standard_users_create === 1,
      },
      maps: { version: row.maps_version, googleMapsKey: this.secretState("google_maps_key") },
    };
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
}
