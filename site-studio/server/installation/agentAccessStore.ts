import { ACCESS_TOKEN_DAYS_MAX, ACCESS_TOKEN_DAYS_MIN, DEFAULT_AGENT_ACCESS } from "../../shared/accessTokens";
import type { Actor } from "../../shared/actor";
import { agentAddresses } from "../../shared/routes";
import type { AgentAccessGroup, SettingChange, SettingsAgentAccessReply } from "../../shared/settings";
import { SERVED_ROUTE_LIST } from "../../shared/testRoutes";
import { OperationRefusal } from "../objects/ObjectBase";
import type { SettingsStore } from "./settingsStore";

// The agent-access setting (story 1.19, build 2; D-15, D-17, D-20): whether agents may connect and the
// longest lifetime of a token, in whole days. The one writer and reader of `agent_access`.
//
// - The table holds one row (`id = 1`). No row means version 1, off and 365 days, so a new installation,
//   and one from before this build, lets no agent in. Created if absent; no existing table changes.
// - Nothing is kept in memory: each call reads the row, so a change holds from the next request.
// - The addresses to give to an agent are made from the stored public address (`SettingsStore`) and the
//   routes served (`agentAddresses`), never from a request.
// - A save checks the version, then whether anything changed. It ends and shortens no token yet:
//   build 4 does, in the same step, and counts them in the reply.

export const AGENT_ACCESS_TABLE = "agent_access";

const SCHEMA = `CREATE TABLE IF NOT EXISTS ${AGENT_ACCESS_TABLE} (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     version INTEGER NOT NULL CHECK (version >= 1),
     enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
     max_days INTEGER NOT NULL CHECK (max_days BETWEEN ${ACCESS_TOKEN_DAYS_MIN} AND ${ACCESS_TOKEN_DAYS_MAX})
   )`;

export class AgentAccessStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly settings: SettingsStore,
  ) {
    storage.sql.exec(SCHEMA);
  }

  /** The group as stored, or as it is with no row, with the addresses as they are now. Writes nothing. */
  group(): AgentAccessGroup {
    const saved = this.storage.sql
      .exec<{ version: number; enabled: number; max_days: number }>(`SELECT version, enabled, max_days FROM ${AGENT_ACCESS_TABLE} WHERE id = 1`)
      .toArray()[0];
    const values = saved ? { version: saved.version, enabled: saved.enabled === 1, maxDays: saved.max_days } : { version: 1, ...DEFAULT_AGENT_ACCESS };
    return { ...values, ...agentAddresses(this.settings.publicAddress(), SERVED_ROUTE_LIST) };
  }

  /**
   * Saves the group. Refuses `settings_changed`, writing nothing, for a version other than the stored one.
   * With nothing changed it answers the group and `changes: []`, raising no version and writing no entry.
   * Otherwise writes the values, raises the version by one and appends one `setting_changed` entry for
   * each change at `decideAt`, the switch first. Synchronous: call it in the operation's deciding step,
   * after the gate admitted `actor`.
   */
  save(input: { version: number; enabled: boolean; maxDays: number }, actor: Actor, decideAt: number): SettingsAgentAccessReply {
    const current = this.group();
    if (input.version !== current.version) throw new OperationRefusal("settings_changed");
    const changes: SettingChange[] = [];
    if (input.enabled !== current.enabled) changes.push({ setting: "agent_access", from: current.enabled, to: input.enabled });
    if (input.maxDays !== current.maxDays) changes.push({ setting: "agent_access_max_days", from: current.maxDays, to: input.maxDays });
    if (changes.length > 0) {
      this.storage.sql.exec(
        `INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (1, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET version = excluded.version, enabled = excluded.enabled, max_days = excluded.max_days`,
        current.version + 1,
        input.enabled ? 1 : 0,
        input.maxDays,
      );
      this.settings.recordChanges(changes, actor, decideAt);
    }
    return { agentAccess: this.group(), changes, shortened: 0, expired: 0 };
  }
}
