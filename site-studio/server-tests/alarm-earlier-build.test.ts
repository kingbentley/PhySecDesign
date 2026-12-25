import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import type { ObjectBase } from "../server/objects/ObjectBase";
import { messagesTo } from "./email-helpers";
import { tableExists } from "./helpers";
import { asked, captureConsole, HOUR, inObject, MINUTE, personOf, rows, SECOND, setClock, worldOf, type World } from "./forgot-helpers";
import { get, randomCode } from "./signin-helpers";

// Background jobs across a change of build (story 12.1; E01-REQ-20). The build before keeps the schedule in the
// one table `_alarm_schedule` and knows nothing of `_alarm_failures`. Its statements are written out here, not
// imported, so that a change of the schedule's table fails these tests.

captureConsole();

const OLD_TABLE = "CREATE TABLE _alarm_schedule (kind TEXT PRIMARY KEY, due_at INTEGER NOT NULL)";

const schedule = (world: World) => rows(world, "SELECT kind, due_at FROM _alarm_schedule ORDER BY due_at, kind");
const alarm = (world: World) => inObject(world, (_instance, state) => state.storage.getAlarm());
const runAt = async (world: World, at: number) => {
  world.time.now = at;
  await inObject(world, (instance) => instance["runDueWork"](at));
};

// A restart waits up to ten seconds for the timer of the test message's send to end.
describe("an installation made by the build before", { timeout: 60_000 }, () => {
  it("opens under this build with the jobs it had, and both run at their times", async () => {
    const world = await worldOf("alarm-earlier-build");
    const tess = await personOf(world);
    const start = world.time.now;
    await inObject(world, ({ tokenJob }) => void (tokenJob.clock = { now: () => world.time.now }));
    const expiry = start + 10 * MINUTE;
    await rows(
      world,
      `INSERT INTO ${ACCESS_TOKENS_TABLE} (id, hash, account_id, name, kind, reach, created_at, expires_at) VALUES (?, ?, ?, 'Agent', 'read', 'all', ?, ?)`,
      crypto.randomUUID(),
      randomCode(),
      tess.accountId,
      start - HOUR,
      expiry,
    );
    await inObject(world, ({ tokenJob }) => tokenJob.setDue());
    await asked(world, tess.email);

    // What that build leaves: the same storage without the table this build adds, and the store not running.
    const jobs = [{ kind: "email", due_at: start + 2 * SECOND }, { kind: "access_tokens", due_at: expiry }];
    await rows(world, "DROP TABLE _alarm_failures");
    expect(await rows(world, "SELECT sql FROM sqlite_master WHERE name = '_alarm_schedule'")).toEqual([{ sql: OLD_TABLE }]);
    expect(await schedule(world)).toEqual(jobs);
    await evictDurableObject(world.installed.stub);

    const opened = await get(world.installed.env, ROUTES.session.path, { cookies: world.admin.cookies });
    expect([opened.status, ((await opened.json()) as { signedIn: boolean }).signedIn]).toEqual([200, true]);
    expect([await schedule(world), await alarm(world)]).toEqual([jobs, start + 2 * SECOND]);

    await setClock(world);
    await inObject(world, ({ tokenJob }) => void (tokenJob.clock = { now: () => world.time.now }));
    await runAt(world, start + 2 * SECOND);
    expect((await messagesTo(tess.email)).length).toBe(1);
    expect([await schedule(world), await alarm(world)]).toEqual([[jobs[1]], expiry]);
    await runAt(world, expiry);
    expect(await rows(world, `SELECT ended_reason FROM ${ACCESS_TOKENS_TABLE}`)).toEqual([{ ended_reason: "expired" }]);
    // An ended token is deleted 30 days later, by the job's own next run.
    const deleted = expiry + 30 * 24 * HOUR;
    expect([await schedule(world), await alarm(world)]).toEqual([[{ kind: "access_tokens", due_at: deleted }], deleted]);
  });

  it("can still read and write the schedule once this build has recorded a failure in it", async () => {
    const world = await worldOf("alarm-back", "off");
    const at = world.time.now;
    await inObject(world, async (instance: ObjectBase) => {
      instance["alarmHandlers"].set("fragile", () => {
        throw new Error("refused for the test");
      });
      await instance["schedule"].schedule("fragile", at);
      await instance["runDueWork"](at);
    });
    const waits = at + MINUTE;
    await runInDurableObject(world.installed.stub, (_instance, { storage: { sql } }) => {
      expect(tableExists(sql, "_alarm_failures")).toBe(true);
      sql.exec("CREATE TABLE IF NOT EXISTS _alarm_schedule (kind TEXT PRIMARY KEY, due_at INTEGER NOT NULL)");
      const entries = () => sql.exec("SELECT kind, due_at FROM _alarm_schedule ORDER BY due_at, kind").toArray();
      expect(entries()).toEqual([{ kind: "fragile", due_at: waits }]);
      expect(sql.exec("SELECT MIN(due_at) AS due FROM _alarm_schedule").one()).toEqual({ due: waits });
      const set = (kind: string, due: number) =>
        sql.exec("INSERT INTO _alarm_schedule (kind, due_at) VALUES (?, ?)\n       ON CONFLICT(kind) DO UPDATE SET due_at = excluded.due_at", kind, due);
      set("fragile", waits + 1);
      set("other", waits);
      expect(sql.exec("SELECT kind, due_at FROM _alarm_schedule WHERE due_at <= ? ORDER BY due_at, kind", waits).toArray()).toEqual([{ kind: "other", due_at: waits }]);
      expect(sql.exec("SELECT 1 FROM _alarm_schedule WHERE kind = ? AND due_at = ? AND due_at <= ?", "other", waits, waits).toArray()).toHaveLength(1);
      sql.exec("UPDATE _alarm_schedule SET due_at = ? WHERE kind = ?", waits + 2, "other");
      expect(entries()).toEqual([{ kind: "fragile", due_at: waits + 1 }, { kind: "other", due_at: waits + 2 }]);
      sql.exec("DELETE FROM _alarm_schedule WHERE kind = ? AND due_at = ?", "other", waits + 2);
      sql.exec("DELETE FROM _alarm_schedule WHERE kind = ?", "fragile");
      expect(entries()).toEqual([]);
    });
    await inObject(world, (_instance, state) => state.storage.deleteAlarm());
  });
});
