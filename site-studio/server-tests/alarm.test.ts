import { env } from "cloudflare:workers";
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AlarmSchedule } from "../server/objects/alarmSchedule";
import { ALARM_RETRY_MS, ObjectBase } from "../server/objects/ObjectBase";

describe("alarm schedule", () => {
  it("keeps several due times and always sets the one alarm to the earliest", async () => {
    const stub = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName("alarm-schedule"));
    const t0 = Date.now() + 60 * 60 * 1000;
    const steps = await runInDurableObject(stub, async (_instance, state) => {
      const schedule = new AlarmSchedule(state.storage);
      const seen: (number | null)[] = [];
      await schedule.schedule("backup", t0 + 10_000);
      seen.push(await state.storage.getAlarm());
      await schedule.schedule("cleanup", t0 + 5_000); // earlier: becomes the alarm
      seen.push(await state.storage.getAlarm());
      await schedule.schedule("report", t0 + 20_000); // later: alarm unchanged, nothing removed
      seen.push(await state.storage.getAlarm());
      const entries = schedule.entries();
      const due = schedule.due(t0 + 6_000).map((entry) => entry.kind); // cleanup is due
      schedule.complete("cleanup", t0 + 5_000);
      await schedule.rearm();
      seen.push(await state.storage.getAlarm());
      await schedule.cancel("backup");
      seen.push(await state.storage.getAlarm());
      await schedule.cancel("report");
      seen.push(await state.storage.getAlarm());
      return { seen, entries, due };
    });
    expect(steps.seen).toEqual([t0 + 10_000, t0 + 5_000, t0 + 5_000, t0 + 10_000, t0 + 20_000, null]);
    expect(steps.entries.map((entry) => entry.kind)).toEqual(["cleanup", "backup", "report"]);
    expect(steps.due).toEqual(["cleanup"]);
  });

  it("runs the due work when the alarm fires and re-arms for the rest", async () => {
    const stub = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName("alarm-fire"));
    const later = Date.now() + 60 * 60 * 1000;
    await runInDurableObject(stub, async (instance: ObjectBase, state) => {
      const handlers = instance["alarmHandlers"];
      handlers.set("now", () => {
        state.storage.sql.exec("CREATE TABLE IF NOT EXISTS fired (kind TEXT)");
        state.storage.sql.exec("INSERT INTO fired VALUES ('now')");
      });
      await instance["schedule"].schedule("later", later);
      await instance["schedule"].schedule("now", Date.now() - 1);
    });
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    const after = await runInDurableObject(stub, async (instance: ObjectBase, state) => ({
      fired: state.storage.sql.exec("SELECT kind FROM fired").toArray().map((row) => row.kind),
      remaining: instance["schedule"].entries().map((entry) => entry.kind),
      alarm: await state.storage.getAlarm(),
    }));
    expect(after).toEqual({ fired: ["now"], remaining: ["later"], alarm: later });
  });

  it("runs nothing, keeps the schedule and keeps a wake-up while the data format does not match", async () => {
    const stub = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName("alarm-format"));
    const dueAt = Date.now() + 60 * 60 * 1000;
    const outcome = await runInDurableObject(stub, async (instance: ObjectBase, state) => {
      let ran = false;
      instance["alarmHandlers"].set("work", () => {
        ran = true;
      });
      await instance["schedule"].schedule("work", dueAt);
      state.storage.sql.exec("UPDATE _meta SET format_version = format_version + 1 WHERE id = 1");
      await instance["runDueWork"](dueAt + 1);
      const result = {
        ran,
        remaining: instance["schedule"].entries().map((entry) => entry.kind),
        alarm: await state.storage.getAlarm(),
      };
      state.storage.sql.exec("UPDATE _meta SET format_version = format_version - 1 WHERE id = 1");
      await instance["schedule"].cancel("work");
      return result;
    });
    expect(outcome).toEqual({ ran: false, remaining: ["work"], alarm: dueAt + 1 + ALARM_RETRY_MS });
  });

  it("does not run work that an earlier handler moved later", async () => {
    const stub = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName("alarm-moved"));
    const dueAt = Date.now() + 60 * 60 * 1000;
    const outcome = await runInDurableObject(stub, async (instance: ObjectBase) => {
      const ran: string[] = [];
      instance["alarmHandlers"].set("a", async () => {
        ran.push("a");
        await instance["schedule"].schedule("b", dueAt + 10 * 60 * 1000);
      });
      instance["alarmHandlers"].set("b", () => {
        ran.push("b");
      });
      await instance["schedule"].schedule("a", dueAt);
      await instance["schedule"].schedule("b", dueAt + 1);
      await instance["runDueWork"](dueAt + 2);
      const remaining = instance["schedule"].entries();
      await instance["schedule"].cancel("b");
      return { ran, remaining };
    });
    expect(outcome).toEqual({ ran: ["a"], remaining: [{ kind: "b", dueAt: dueAt + 10 * 60 * 1000 }] });
  });

  it("keeps work that has no handler and looks again later", async () => {
    const stub = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName("alarm-no-handler"));
    const dueAt = Date.now() + 60 * 60 * 1000;
    const outcome = await runInDurableObject(stub, async (instance: ObjectBase, state) => {
      await instance["schedule"].schedule("orphan", dueAt);
      await instance["runDueWork"](dueAt + 1);
      const result = { remaining: instance["schedule"].entries(), alarm: await state.storage.getAlarm() };
      await instance["schedule"].cancel("orphan");
      return result;
    });
    const retryAt = dueAt + 1 + ALARM_RETRY_MS;
    expect(outcome).toEqual({ remaining: [{ kind: "orphan", dueAt: retryAt }], alarm: retryAt });
  });
});

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

type Handler = () => void | Promise<void>;

const roomNamed = (name: string) => env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(name));
type Room = ReturnType<typeof roomNamed>;

const inRoom = <T>(room: Room, work: (instance: ObjectBase, state: DurableObjectState) => T | Promise<T>): Promise<T> => runInDurableObject(room, work);

/** Gives the object its handlers, which a restart takes away, and schedules what `due` names. */
const prepare = (room: Room, handlers: Record<string, Handler>, due: Record<string, number> = {}) =>
  inRoom(room, async (instance) => {
    for (const [kind, handler] of Object.entries(handlers)) instance["alarmHandlers"].set(kind, handler);
    for (const [kind, at] of Object.entries(due)) await instance["schedule"].schedule(kind, at);
  });

/** Runs the work due at `now` and answers the due times and the alarm it leaves. */
const runAt = (room: Room, now: number) =>
  inRoom(room, async (instance, state) => {
    await instance["runDueWork"](now);
    return { due: dueTimes(state), alarm: await state.storage.getAlarm() };
  });

const dueTimes = (state: DurableObjectState): Record<string, number> =>
  Object.fromEntries(state.storage.sql.exec<{ kind: string; due_at: number }>("SELECT kind, due_at FROM _alarm_schedule").toArray().map((row) => [row.kind, row.due_at]));

const failuresOf = (room: Room) =>
  inRoom(room, (_instance, state) =>
    Object.fromEntries(state.storage.sql.exec<{ kind: string; failures: number }>("SELECT kind, failures FROM _alarm_failures").toArray().map((row) => [row.kind, row.failures])),
  );

const fail: Handler = () => {
  throw new Error("refused for the test");
};
const failLater: Handler = async () => {
  await Promise.resolve();
  throw new Error("refused for the test");
};

/** Every line written to the console from now on, by any method. */
function consoleLines(): string[] {
  const lines: string[] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, method).mockImplementation((...parts) => void lines.push(parts.map(String).join(" ")));
  return lines;
}

describe("a background job that fails", () => {
  // Due times lie an hour or more ahead, so the runtime never fires these alarms itself: each run is given its time.
  const soon = () => Date.now() + HOUR;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stops no other that is due, whether it throws before or after an await (E01-REQ-14)", async () => {
    const room = roomNamed("fail-others");
    const at = soon();
    const ran: string[] = [];
    await prepare(
      room,
      {
        a: () => { ran.push("a"); return fail(); },
        b: () => { ran.push("b"); return failLater(); },
        c: () => void ran.push("c"),
      },
      { a: at, b: at, c: at, later: at + 30_000 },
    );
    const now = at + 5;
    expect(await runAt(room, now)).toEqual({ due: { a: now + MINUTE, b: now + MINUTE, later: at + 30_000 }, alarm: at + 30_000 });
    expect(ran).toEqual(["a", "b", "c"]);
  });

  it("waits 1, 2, 4, 8, 16, 32, 60 and 60 minutes from each failure (E01-REQ-15)", async () => {
    const room = roomNamed("fail-waits");
    let now = soon();
    await prepare(room, { fragile: failLater }, { fragile: now });
    const waits: number[] = [];
    for (let failure = 1; failure <= 8; failure += 1) {
      now += 7; // An alarm is never quite on time; the wait counts from the failure, not from the due time.
      const after = await runAt(room, now);
      const next = after.due.fragile!;
      expect(after.alarm).toBe(next);
      waits.push((next - now) / MINUTE);
      now = next;
    }
    expect(waits).toEqual([1, 2, 4, 8, 16, 32, 60, 60]);
  });

  it("waits from the end of a run that took long, not from its start (E01-REQ-15)", async () => {
    const room = roomNamed("fail-slow");
    const now = soon();
    const ended = now + 50_000;
    await prepare(room, {
      slow: async () => {
        await Promise.resolve();
        vi.spyOn(Date, "now").mockReturnValue(ended);
        throw new Error("refused for the test");
      },
    }, { slow: now });
    const after = await runAt(room, now);
    vi.restoreAllMocks();
    expect(after).toEqual({ due: { slow: ended + MINUTE }, alarm: ended + MINUTE });
  });

  it("runs at a new time its owner sets after the failure, and keeps its number of failures (E01-REQ-15)", async () => {
    const room = roomNamed("fail-owner-after");
    const at = soon();
    let ran = 0;
    await prepare(room, { fragile: () => { ran += 1; return fail(); } }, { fragile: at });
    await runAt(room, at);
    const own = at + 10_000;
    await prepare(room, {}, { fragile: own });
    expect(await runAt(room, own - 1)).toEqual({ due: { fragile: own }, alarm: own });
    expect(ran).toBe(1);
    expect((await runAt(room, own)).due).toEqual({ fragile: own + 2 * MINUTE });
    expect(ran).toBe(2);
  });

  it("keeps a later time its owner sets during the run; one that is not later gives the wait; a cancelled job stays cancelled (E01-REQ-15)", async () => {
    const at = soon();
    const now = at + 3;
    for (const [what, move, expected] of [
      ["1 ms later than now", (instance: ObjectBase) => instance["schedule"].schedule("fragile", now + 1), now + 1],
      ["two hours later", (instance: ObjectBase) => instance["schedule"].schedule("fragile", now + 2 * HOUR), now + 2 * HOUR],
      ["now", (instance: ObjectBase) => instance["schedule"].schedule("fragile", now), now + MINUTE],
      ["the time that fired", (instance: ObjectBase) => instance["schedule"].schedule("fragile", at), now + MINUTE],
      ["long past", (instance: ObjectBase) => instance["schedule"].schedule("fragile", 1), now + MINUTE],
      ["cancelled", (instance: ObjectBase) => instance["schedule"].cancel("fragile"), undefined],
    ] as const) {
      const room = roomNamed(`fail-owner-during ${what}`);
      await inRoom(room, (instance) => {
        instance["alarmHandlers"].set("fragile", async () => {
          await move(instance);
          throw new Error("refused for the test");
        });
        return instance["schedule"].schedule("fragile", at);
      });
      expect(await runAt(room, now), what).toEqual({ due: expected === undefined ? {} : { fragile: expected }, alarm: expected ?? null });
      expect(await failuresOf(room), what).toEqual({ fragile: 1 });
    }
  });

  it("counts from one again after a success, also one that set its own next time (E01-REQ-16)", async () => {
    for (const own of [false, true]) {
      const room = roomNamed(`fail-then-succeed ${own}`);
      let now = soon();
      let works = false;
      await inRoom(room, (instance) => {
        instance["alarmHandlers"].set("fragile", async () => {
          if (!works) throw new Error("refused for the test");
          if (own) await instance["schedule"].schedule("fragile", now + 5 * MINUTE);
        });
        return instance["schedule"].schedule("fragile", now);
      });
      now = (await runAt(room, now)).due.fragile!;
      const second = (await runAt(room, now)).due.fragile!;
      expect(second - now).toBe(2 * MINUTE);
      now = second;
      works = true;
      expect((await runAt(room, now)).due).toEqual(own ? { fragile: now + 5 * MINUTE } : {});
      works = false;
      now += 5 * MINUTE;
      if (!own) await prepare(room, {}, { fragile: now });
      expect((await runAt(room, now)).due, own ? "after its own next time" : "scheduled again").toEqual({ fragile: now + MINUTE });
    }
  });

  it("keeps its wait and its number of failures over a restart (E01-REQ-17)", async () => {
    const room = roomNamed("fail-restart");
    let now = soon();
    await prepare(room, { fragile: fail }, { fragile: now });
    for (let failure = 1; failure <= 3; failure += 1) now = (await runAt(room, now)).due.fragile!;
    await evictDurableObject(room);
    expect(await inRoom(room, async (_instance, state) => [dueTimes(state), await state.storage.getAlarm()])).toEqual([{ fragile: now }, now]);
    await prepare(room, { fragile: fail });
    expect((await runAt(room, now)).due).toEqual({ fragile: now + 8 * MINUTE });
  });

  it("writes one log line for each failure, with the kind and the number of failures and nothing of the error (E01-REQ-19, INV-3)", async () => {
    const room = roomNamed("fail-log");
    let now = soon();
    const boom = () => new Error("Ann Example <ann@example.test> https://example.test/reset#secret");
    await prepare(room, { fragile: () => { throw boom(); }, other: () => Promise.reject(boom()) }, { fragile: now, other: now });
    const lines = consoleLines();
    now = (await runAt(room, now)).due.fragile!;
    await runAt(room, now);
    vi.restoreAllMocks();
    const startId = await inRoom(room, (instance) => instance.startId);
    const line = (kind: string, failures: number) => ({ event: "alarm_work_failed", object: "project-room", startId, kind, failures });
    expect(lines.map((text) => JSON.parse(text) as unknown)).toEqual([line("fragile", 1), line("other", 1), line("fragile", 2), line("other", 2)]);
  });

  it("is not run, counted or moved while the data format does not match", async () => {
    const room = roomNamed("fail-format");
    const now = soon();
    await prepare(room, { fragile: fail }, { fragile: now });
    const next = (await runAt(room, now)).due.fragile!;
    await inRoom(room, (_instance, state) => void state.storage.sql.exec("UPDATE _meta SET format_version = format_version + 1"));
    expect(await runAt(room, next)).toEqual({ due: { fragile: next }, alarm: next + ALARM_RETRY_MS });
    expect(await failuresOf(room)).toEqual({ fragile: 1 });
    // Also a store that starts so keeps its work, with a wake-up for it.
    await inRoom(room, (_instance, state) => state.storage.deleteAlarm());
    await evictDurableObject(room);
    expect(await inRoom(room, async (_instance, state) => [dueTimes(state), await state.storage.getAlarm()])).toEqual([{ fragile: next }, next]);
    expect(await failuresOf(room)).toEqual({ fragile: 1 });
  });

  it("stops neither the others nor the alarm when its own failure cannot be stored, and still pauses", async () => {
    const refusing = (event: string, table: string) => `CREATE TRIGGER refuse_${event}_${table} BEFORE ${event} ON ${table} BEGIN SELECT RAISE(ABORT, 'refused for the test'); END`;
    for (const [what, statements, due] of [
      ["the number of failures", [refusing("INSERT", "_alarm_failures")], "moved"],
      ["the due time", [refusing("UPDATE", "_alarm_schedule")], "kept"],
      ["either", [refusing("INSERT", "_alarm_failures"), refusing("UPDATE", "_alarm_schedule")], "kept"],
    ] as const) {
      const room = roomNamed(`fail-record ${what}`);
      const now = soon();
      const ran: string[] = [];
      await prepare(room, { fragile: fail, z: () => void ran.push("z") }, { fragile: now, orphan: now, z: now });
      await inRoom(room, (_instance, state) => void statements.forEach((statement) => state.storage.sql.exec(statement)));
      const kept = due === "kept" ? now : now + MINUTE;
      expect(await runAt(room, now), what).toEqual({ due: { fragile: kept, orphan: kept }, alarm: now + MINUTE });
      expect(ran, what).toEqual(["z"]);
    }
  });

  it("a job that worked is not run again, nor another stopped, when its number of failures cannot be cleared", async () => {
    const room = roomNamed("fail-clear");
    let now = soon();
    let works = false;
    const ran: string[] = [];
    await prepare(room, { fragile: () => (works ? void ran.push("fragile") : fail()), z: () => void ran.push("z") }, { fragile: now });
    now = (await runAt(room, now)).due.fragile!;
    await inRoom(room, (_instance, state) => void state.storage.sql.exec("CREATE TRIGGER refuse_clear BEFORE DELETE ON _alarm_failures BEGIN SELECT RAISE(ABORT, 'refused for the test'); END"));
    await prepare(room, {}, { z: now });
    works = true;
    const startId = await inRoom(room, (instance) => instance.startId);
    const lines = consoleLines();
    expect(await runAt(room, now)).toEqual({ due: {}, alarm: null });
    expect(ran).toEqual(["fragile", "z"]);
    expect(lines.map((text) => JSON.parse(text) as unknown)).toEqual([{ event: "alarm_failures_kept", object: "project-room", startId, kind: "fragile" }]);
  });
});

describe("a store that starts", () => {
  const alarmOf = (room: Room) => inRoom(room, (_instance, state) => state.storage.getAlarm());

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sets a missing alarm for the earliest job recorded (E01-REQ-18)", async () => {
    const room = roomNamed("start-missing");
    const at = Date.now() + HOUR;
    await prepare(room, {}, { late: at + MINUTE, early: at });
    await inRoom(room, (_instance, state) => state.storage.deleteAlarm());
    expect(await alarmOf(room)).toBeNull();
    await evictDurableObject(room);
    expect(await alarmOf(room)).toBe(at);
  });

  it("leaves an alarm that is set as it was, and sets none with no job recorded (E01-REQ-18)", async () => {
    const room = roomNamed("start-set");
    const at = Date.now() + HOUR;
    await prepare(room, {}, { work: at });
    await inRoom(room, (_instance, state) => state.storage.setAlarm(at + MINUTE));
    await evictDurableObject(room);
    expect(await alarmOf(room)).toBe(at + MINUTE);

    const idle = roomNamed("start-idle");
    expect(await alarmOf(idle)).toBeNull();
    await evictDurableObject(idle);
    expect(await alarmOf(idle)).toBeNull();
  });

  it("still starts when the alarm cannot be set (E01-REQ-18)", async () => {
    const room = roomNamed("start-refused");
    await prepare(room, {}, { work: Date.now() + HOUR });
    await inRoom(room, (_instance, state) => state.storage.deleteAlarm());
    await evictDurableObject(room);
    vi.spyOn(AlarmSchedule.prototype, "armIfMissing").mockRejectedValue(new Error("refused for the test"));
    const lines = consoleLines();
    const startId = await inRoom(room, (instance) => instance.startId);
    expect(lines.map((text) => JSON.parse(text) as unknown)).toEqual([{ event: "alarm_not_set", object: "project-room", startId }]);
  });

  it("runs each due job once when its own alarm starts it (E01-REQ-18)", async () => {
    const room = roomNamed("start-by-alarm");
    const ran: string[] = [];
    const starts: string[] = [];
    /** The starts made by this test's own calls. On a slow machine the alarm may fire on one, before the eviction. */
    const called = new Set<string>();
    let early = 0;
    // The runtime itself fires this alarm on a store that is not running: the handlers are given as it arrives.
    const run = ObjectBase.prototype.alarm;
    vi.spyOn(ObjectBase.prototype, "alarm").mockImplementation(async function (this: ObjectBase) {
      if (called.has(this.startId)) {
        // Too early to show anything: nothing is run or left, and the test sets it up again.
        for (const kind of ["one", "two"]) await this["schedule"].cancel(kind);
        early += 1;
        return;
      }
      starts.push(this.startId);
      for (const kind of ["one", "two"]) {
        this["alarmHandlers"].set(kind, async () => {
          await new Promise((resolve) => setTimeout(resolve, 50));
          ran.push(kind);
        });
      }
      await run.call(this);
    });
    for (let lead = 1_000; ran.length === 0; lead *= 2) {
      const earlyBefore = early;
      called.add(await inRoom(room, (instance) => instance.startId));
      const at = Date.now() + lead;
      await prepare(room, {}, { one: at, two: at });
      await evictDurableObject(room);
      await expect.poll(() => ran.length >= 2 || early > earlyBefore, { timeout: lead + 20_000 }).toBe(true);
    }
    // Time for a second run, were one set.
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    expect(ran).toEqual(["one", "two"]);
    expect(starts).toHaveLength(1);
    expect(await inRoom(room, async (_instance, state) => [dueTimes(state), await state.storage.getAlarm()])).toEqual([{}, null]);
  }, 60_000);
});
