import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { activityReadReply, describeEntry, type ActivityEntry, type ActivityReadReply } from "../shared/activity";
import type { ActivityAppend, ActivityFailure, ActivityFilters, ActivityLog, ActivityReadCursor } from "../server/installation/activityLog";
import type { Installation } from "../server/installation/Installation";
import { OperationRefusal } from "../server/objects/ObjectBase";

// The activity log's store (story 1.14, spec 1; D-1, D-4, D-8, D-14, D-16): `append`, `recordFailure`
// and `read` in the installation object, through `runInDurableObject`, each call inside a step of its
// own (`transactionSync`), as a caller's step makes it. Owns criterion 12's "Failure grouping" (the
// closed entry unchanged); supports criteria 1, 10, 11 and 14. Every name, email and address is made
// up for the test. The tables are read directly only where a row no route can write is needed (an
// unknown kind) or to show that nothing was written.

const T0 = Date.UTC(2026, 11, 9, 9, 0, 0);
const SECOND = 1000;
const MINUTE = 60 * SECOND;

const ANA = { id: "account-ana", name: "Ana Admin", email: "ana@acme.test" };
const BEN = { id: "account-ben", name: "Ben Builder", email: "ben@acme.test" };
const CARA = { id: "account-cara", name: "Cara Clerk", email: "cara@acme.test" };

function stubFor(name: string): DurableObjectStub<Installation> {
  return env.INSTALLATION.get(env.INSTALLATION.idFromName(`activity-log:${name}`)) as DurableObjectStub<Installation>;
}

/** Runs `work` on the object's log in one step of its own. */
function inStep<T>(name: string, work: (log: ActivityLog, sql: SqlStorage) => T): Promise<T> {
  return runInDurableObject(stubFor(name), (instance: Installation, state) => state.storage.transactionSync(() => work(instance.activityLog, state.storage.sql)));
}

function read(name: string, filters: ActivityFilters = {}, cursor: ActivityReadCursor | null = null, limit = 100): Promise<ActivityReadReply> {
  return inStep(name, (log) => log.read(filters, cursor, limit));
}

/** The cursor a reply's `next` names. */
function cursorOf(next: string | null): ActivityReadCursor {
  const [at, id] = (next ?? "").split(".").map(Number);
  return { at: at!, id: id! };
}

/** A person's own name change, by `actor` (D-6: no subject). */
function ownRename(actor = ANA, to = "Ana Renamed"): ActivityAppend {
  return { kind: "name_changed", actor: { kind: "account", ...actor, via: null }, detail: { from: actor.name, to } };
}

/** An administrator's change of `subject`'s role, by `actor`. */
function roleChange(actor: typeof ANA, subject: typeof ANA): ActivityAppend {
  return {
    kind: "role_changed",
    actor: { kind: "account", ...actor, via: null },
    subject,
    detail: { from: "standard", to: "administrator", sentLinksCancelled: false, resetLinkCancelled: false, viaAdministration: true },
  };
}

function failure(networkAddress: string, reason: ActivityFailure<"signin">["reason"], account: typeof ANA | null = null): ActivityFailure<"signin"> {
  return { event: "signin", networkAddress, reason, account };
}

const iso = (at: number) => new Date(at).toISOString();
const idsOf = (reply: ActivityReadReply) => reply.entries.map((entry) => entry.id);

describe("append and read (D-1, D-8; supports criterion 1)", { timeout: 60_000 }, () => {
  it("Append and read: three entries appended at t1 < t2 < t3, out of order, are read t3, t2, t1 with every field", async () => {
    const name = "append-read";
    const at = [T0 + SECOND, T0 + 2 * SECOND, T0 + 3 * SECOND] as const;
    const ids = await inStep(name, (log) => ({
      second: log.append(roleChange(ANA, BEN), at[1]),
      third: log.append(
        {
          kind: "signed_in",
          actor: { kind: "account", ...BEN, via: null },
          networkAddress: "192.0.2.7",
          detail: { method: "password_and_code" },
        },
        at[2],
      ),
      first: log.append(
        {
          kind: "member_added",
          actor: { kind: "account", ...ANA, via: null },
          subject: CARA,
          project: { id: "8f0c2a1e-0000-4000-8000-000000000001", name: "Harbour depot" },
          detail: { role: "viewer", viaAdministration: true },
        },
        at[0],
      ),
    }));
    const reply = await read(name);
    expect(activityReadReply.safeParse(reply).success).toBe(true);
    expect(reply.next).toBeNull();
    expect(reply.entries).toEqual([
      {
        id: ids.third,
        at: iso(at[2]),
        lastAt: iso(at[2]),
        kind: "signed_in",
        actor: { kind: "account", id: BEN.id, name: BEN.name, email: BEN.email, via: null },
        subject: null,
        project: null,
        networkAddress: "192.0.2.7",
        count: 1,
        detail: { method: "password_and_code" },
        accounts: [],
      },
      {
        id: ids.second,
        at: iso(at[1]),
        lastAt: iso(at[1]),
        kind: "role_changed",
        actor: { kind: "account", id: ANA.id, name: ANA.name, email: ANA.email, via: null },
        subject: BEN,
        project: null,
        networkAddress: null,
        count: 1,
        detail: { from: "standard", to: "administrator", sentLinksCancelled: false, resetLinkCancelled: false, viaAdministration: true },
        accounts: [],
      },
      {
        id: ids.first,
        at: iso(at[0]),
        lastAt: iso(at[0]),
        kind: "member_added",
        actor: { kind: "account", id: ANA.id, name: ANA.name, email: ANA.email, via: null },
        subject: CARA,
        project: { id: "8f0c2a1e-0000-4000-8000-000000000001", name: "Harbour depot" },
        networkAddress: null,
        count: 1,
        detail: { role: "viewer", viaAdministration: true },
        accounts: [],
      },
    ]);
  });

  it("Same time: of two entries at the same time, the later id comes first", async () => {
    const name = "same-time";
    const [first, second] = await inStep(name, (log) => [log.append(ownRename(ANA, "One"), T0), log.append(ownRename(ANA, "Two"), T0)]);
    expect(second!).toBeGreaterThan(first!);
    expect(idsOf(await read(name))).toEqual([second, first]);
  });

  it("answers an empty log with no entries and no cursor", async () => {
    expect(await read("empty")).toEqual({ entries: [], next: null });
  });
});

describe("paging by cursor (D-8; supports criterion 10)", { timeout: 120_000 }, () => {
  /** `count` entries, three to a second, so pages cut through entries of the same time; answers their ids newest first. */
  async function seed(name: string, count: number, start = T0): Promise<number[]> {
    const ids = await inStep(name, (log) => Array.from({ length: count }, (_, index) => log.append(ownRename(ANA, `Name ${index}`), start + Math.floor(index / 3) * SECOND)));
    return ids.reverse();
  }

  it("Cursor: 250 entries read 100, 100, then 50, each strictly older, with no repeat and no gap; next is null last", async () => {
    const name = "cursor-250";
    const all = await seed(name, 250);
    const first = await read(name, {}, null, 100);
    const second = await read(name, {}, cursorOf(first.next), 100);
    const third = await read(name, {}, cursorOf(second.next), 100);
    expect([first.entries.length, second.entries.length, third.entries.length]).toEqual([100, 100, 50]);
    expect(first.next).not.toBeNull();
    expect(second.next).not.toBeNull();
    expect(third.next).toBeNull();
    expect([...idsOf(first), ...idsOf(second), ...idsOf(third)]).toEqual(all);
    // The cursor is the last answered entry's time and id: the next page starts strictly after it.
    const last = first.entries[99]!;
    expect(first.next).toBe(`${Date.parse(last.at)}.${last.id}`);
  });

  it("Exact page: 200 entries read 100 and 100, and the second answer's next is null", async () => {
    const name = "exact-200";
    await seed(name, 200);
    const first = await read(name, {}, null, 100);
    const second = await read(name, {}, cursorOf(first.next), 100);
    expect([first.entries.length, second.entries.length]).toEqual([100, 100]);
    expect(first.next).not.toBeNull();
    expect(second.next).toBeNull();
  });

  it("New entry between pages: an entry appended after the first page leaves the second page unchanged", async () => {
    const name = "between-pages";
    await seed(name, 150);
    const first = await read(name, {}, null, 100);
    const before = await read(name, {}, cursorOf(first.next), 100);
    await inStep(name, (log) => log.append(ownRename(BEN, "Newest"), T0 + 10 * MINUTE));
    const after = await read(name, {}, cursorOf(first.next), 100);
    expect(after).toEqual(before);
    expect(after.entries.length).toBe(50);
    expect((await read(name, {}, null, 1)).entries[0]?.actor.id).toBe(BEN.id);
  });
});

describe("filters (D-8; supports criterion 10)", { timeout: 120_000 }, () => {
  it("Person: entries by A, about A, a failure naming A in its account rows, and one by and about A are found once each, newest first; others are not", async () => {
    const name = "person";
    const ids = await inStep(name, (log) => {
      const byA = log.append(ownRename(ANA), T0 + 1 * SECOND);
      const aboutA = log.append(roleChange(BEN, ANA), T0 + 2 * SECOND);
      log.recordFailure(failure("192.0.2.7", "wrong_password", BEN), T0 + 3 * SECOND);
      log.recordFailure(failure("192.0.2.7", "wrong_password", ANA), T0 + 4 * SECOND);
      const failureId = log.read({}, null, 1).entries[0]!.id;
      const neither = log.append(roleChange(BEN, CARA), T0 + 5 * SECOND);
      const byAndAboutA = log.append(roleChange(ANA, ANA), T0 + 6 * SECOND);
      return { byA, aboutA, failureId, neither, byAndAboutA };
    });
    const forA = await read(name, { person: ANA.id });
    expect(idsOf(forA)).toEqual([ids.byAndAboutA, ids.failureId, ids.aboutA, ids.byA]);
    expect(forA.next).toBeNull();
    expect(idsOf(await read(name, { person: CARA.id }))).toEqual([ids.neither]);
    expect(idsOf(await read(name, { person: "account-nobody" }))).toEqual([]);
    // Paged: the same entries, two at a time, each once.
    const first = await read(name, { person: ANA.id }, null, 2);
    const second = await read(name, { person: ANA.id }, cursorOf(first.next), 2);
    expect([...idsOf(first), ...idsOf(second)]).toEqual(idsOf(forA));
    expect(second.next).toBeNull();
    // With the other filters: a failure entry found through its account rows is in its group and time.
    expect(idsOf(await read(name, { person: ANA.id, group: "failed_sign_ins" }))).toEqual([ids.failureId]);
    expect(idsOf(await read(name, { person: ANA.id, from: T0 + 2 * SECOND, to: T0 + 6 * SECOND }))).toEqual([ids.failureId, ids.aboutA]);
  });

  it("Group, dates: each filter and their combination narrow exactly on the first time; from is inclusive, to exclusive", async () => {
    const name = "group-dates";
    const ids = await inStep(name, (log) => ({
      renameEarly: log.append(ownRename(ANA, "Early"), T0),
      role: log.append(roleChange(ANA, BEN), T0 + MINUTE),
      signIn: log.append({ kind: "signed_in", actor: { kind: "account", ...BEN, via: null }, networkAddress: "unknown", detail: { method: "password" } }, T0 + 2 * MINUTE),
      renameLate: log.append(ownRename(BEN, "Late"), T0 + 3 * MINUTE),
    }));
    expect(idsOf(await read(name, { group: "accounts" }))).toEqual([ids.renameLate, ids.role, ids.renameEarly]);
    expect(idsOf(await read(name, { group: "sign_ins" }))).toEqual([ids.signIn]);
    expect(idsOf(await read(name, { group: "projects" }))).toEqual([]);
    expect(idsOf(await read(name, { from: T0 + MINUTE }))).toEqual([ids.renameLate, ids.signIn, ids.role]);
    expect(idsOf(await read(name, { to: T0 + 2 * MINUTE }))).toEqual([ids.role, ids.renameEarly]);
    expect(idsOf(await read(name, { from: T0 + MINUTE, to: T0 + 3 * MINUTE }))).toEqual([ids.signIn, ids.role]);
    expect(idsOf(await read(name, { group: "accounts", from: T0 + MINUTE, to: T0 + 3 * MINUTE + 1 }))).toEqual([ids.renameLate, ids.role]);
    expect(idsOf(await read(name, { group: "accounts", from: T0 + 1, to: T0 + MINUTE }))).toEqual([]);
  });
});

describe("failures grouped by network address and minute (D-4; criterion 12's closed entry, supports criterion 14)", { timeout: 120_000 }, () => {
  it("Failure grouping: failures at t, t+30 s and t+59.9 s are one entry of count 3; one at t+60 s starts a second; the first is unchanged after", async () => {
    const name = "grouping";
    const t = T0;
    await inStep(name, (log) => {
      log.recordFailure(failure("192.0.2.7", "wrong_password", ANA), t);
      log.recordFailure(failure("192.0.2.7", "unknown_address"), t + 30 * SECOND);
      log.recordFailure(failure("192.0.2.7", "wrong_password", ANA), t + 59_900);
    });
    const open = (await read(name)).entries;
    expect(open.length).toBe(1);
    const first = open[0]!;
    expect(first).toMatchObject({
      kind: "signin_failed",
      at: iso(t),
      lastAt: iso(t + 59_900),
      count: 3,
      networkAddress: "192.0.2.7",
      actor: { kind: "network", id: null, name: null, email: null, via: null },
      subject: null,
      detail: { reasons: { wrong_password: 2, unknown_address: 1 }, otherAccounts: 0 },
      accounts: [{ ...ANA, count: 2 }],
    });
    // A minute after the first time: a new entry, and the first is closed.
    await inStep(name, (log) => {
      log.recordFailure(failure("192.0.2.7", "wrong_password", ANA), t + 60 * SECOND);
      log.recordFailure(failure("192.0.2.7", "deactivated", BEN), t + 90 * SECOND);
    });
    const after = (await read(name)).entries;
    expect(after.length).toBe(2);
    expect(after[1]).toEqual(first);
    expect(after[0]).toMatchObject({
      at: iso(t + 60 * SECOND),
      lastAt: iso(t + 90 * SECOND),
      count: 2,
      detail: { reasons: { wrong_password: 1, deactivated: 1 }, otherAccounts: 0 },
      accounts: [
        { ...ANA, count: 1 },
        { ...BEN, count: 1 },
      ],
    });
    // Another network address, or another event, from the same minute is an entry of its own.
    await inStep(name, (log) => {
      log.recordFailure(failure("unknown", "wrong_password", ANA), t + 61 * SECOND);
      log.recordFailure({ event: "admin_recovery", networkAddress: "192.0.2.7", reason: "wrong_code", account: null }, t + 62 * SECOND);
    });
    const four = (await read(name)).entries;
    expect(four.map((entry) => [entry.kind, entry.networkAddress, entry.count])).toEqual([
      ["admin_recovery_failed", "192.0.2.7", 1],
      ["signin_failed", "unknown", 1],
      ["signin_failed", "192.0.2.7", 2],
      ["signin_failed", "192.0.2.7", 3],
    ]);
    expect(four[0]!.detail).toEqual({ reasons: { wrong_code: 1 } });
    expect(describeEntry(four[1]!, (value) => value).who).toBe("Network address not known");
  });

  it("Backward clock: a raise whose time is before the entry's last time keeps the last time", async () => {
    const name = "backward";
    await inStep(name, (log) => {
      log.recordFailure(failure("192.0.2.7", "wrong_password"), T0);
      log.recordFailure(failure("192.0.2.7", "wrong_password"), T0 + 30 * SECOND);
      log.recordFailure(failure("192.0.2.7", "wrong_password"), T0 + 10 * SECOND);
      log.recordFailure(failure("192.0.2.7", "wrong_password"), T0 - 5 * SECOND);
    });
    // The step back to T0 + 10 s is within the entry's minute: it is raised and keeps its last time.
    // The failure at T0 - 5 s is before the entry's first time: it is not grouped into that
    // future-dated entry, but starts its own (pull request 26, review round 1), so a read to T0 finds it.
    const { entries } = await read(name);
    expect(entries.map((entry) => [entry.at, entry.lastAt, entry.count])).toEqual([
      [iso(T0), iso(T0 + 30 * SECOND), 3],
      [iso(T0 - 5 * SECOND), iso(T0 - 5 * SECOND), 1],
    ]);
    expect((await read(name, { to: T0 })).entries.map((entry) => entry.at)).toEqual([iso(T0 - 5 * SECOND)]);
  });

  it("Backward clock, then on (pull request 26, review round 1): after a failure dated before the open entry, a later one in the open entry's minute raises that entry, not the earlier one", async () => {
    const name = "backward-then-on";
    await inStep(name, (log) => {
      log.recordFailure(failure("192.0.2.7", "wrong_password"), T0);
      log.recordFailure(failure("192.0.2.7", "wrong_password"), T0 - 5 * SECOND);
      log.recordFailure(failure("192.0.2.7", "wrong_password"), T0 + 40 * SECOND);
    });
    const { entries } = await read(name);
    expect(entries.map((entry) => [entry.at, entry.lastAt, entry.count])).toEqual([
      [iso(T0), iso(T0 + 40 * SECOND), 2],
      [iso(T0 - 5 * SECOND), iso(T0 - 5 * SECOND), 1],
    ]);
  });

  it("Accounts tried: 25 accounts and 3 unknown emails failing from one network address in a minute are one entry naming 20 accounts, counting 5 other accounts and 3 unknown addresses", async () => {
    const name = "accounts-tried";
    const people = Array.from({ length: 25 }, (_, index) => ({ id: `account-${index}`, name: `Person ${index}`, email: `person${index}@acme.test` }));
    await inStep(name, (log) => {
      people.forEach((person, index) => log.recordFailure(failure("192.0.2.7", "wrong_password", person), T0 + index * SECOND));
      for (let index = 0; index < 3; index += 1) log.recordFailure(failure("192.0.2.7", "unknown_address"), T0 + (25 + index) * SECOND);
      // A named account tried again is raised in its row.
      log.recordFailure(failure("192.0.2.7", "wrong_password", people[0]!), T0 + 29 * SECOND);
    });
    const { entries } = await read(name);
    expect(entries.length).toBe(1);
    const [entry] = entries as [ActivityEntry];
    expect(entry.count).toBe(29);
    expect(entry.accounts.length).toBe(20);
    expect(entry.accounts.map((tried) => tried.id)).toEqual(people.slice(0, 20).map((person) => person.id));
    expect(entry.accounts[0]!.count).toBe(2);
    expect(entry.detail).toEqual({ reasons: { wrong_password: 26, unknown_address: 3 }, otherAccounts: 5 });
    // The person filter finds the entry through a named account, and not through one only counted.
    expect((await read(name, { person: "account-19" })).entries.length).toBe(1);
    expect((await read(name, { person: "account-20" })).entries.length).toBe(0);
    expect(describeEntry(entry, (value) => value).detail).toContain("; and 5 more failures on other accounts.");
  });

  it("Cap: after 100 failure entries started in a minute, the 101st and 102nd network addresses raise one overflow entry, Who \"Many network addresses\"", async () => {
    const name = "cap";
    await inStep(name, (log) => {
      for (let index = 0; index < 100; index += 1) log.recordFailure(failure(`198.51.100.${index}`, "wrong_password"), T0 + index * 100);
      log.recordFailure(failure("203.0.113.1", "unknown_address"), T0 + 20 * SECOND);
      log.recordFailure(failure("203.0.113.2", "wrong_password", ANA), T0 + 21 * SECOND);
      // An address already holding an open entry is still raised there, not in the overflow.
      log.recordFailure(failure("198.51.100.0", "wrong_password"), T0 + 22 * SECOND);
    });
    const { entries, next } = await read(name, {}, null, 500);
    expect(next).toBeNull();
    expect(entries.length).toBe(101);
    const overflow = entries.filter((entry) => entry.networkAddress === null);
    expect(overflow.length).toBe(1);
    expect(overflow[0]).toMatchObject({
      kind: "signin_failed",
      count: 2,
      at: iso(T0 + 20 * SECOND),
      lastAt: iso(T0 + 21 * SECOND),
      detail: { reasons: { unknown_address: 1, wrong_password: 1 }, otherAccounts: 0 },
      accounts: [{ ...ANA, count: 1 }],
    });
    expect(describeEntry(overflow[0]!, (value) => value).who).toBe("Many network addresses");
    expect(entries.find((entry) => entry.networkAddress === "198.51.100.0")?.count).toBe(2);
    // A minute after the 100 started, a new network address starts an entry of its own again.
    await inStep(name, (log) => log.recordFailure(failure("203.0.113.3", "wrong_password"), T0 + 70 * SECOND));
    expect((await read(name, {}, null, 1)).entries[0]?.networkAddress).toBe("203.0.113.3");
  });
});

describe("the cap's overflow entries (D-4)", { timeout: 120_000 }, () => {
  /** 100 failure entries started 100 ms apart from T0, then the signin overflow entry at T0 + 20 s. */
  function fillToCap(log: ActivityLog): void {
    for (let index = 0; index < 100; index += 1) log.recordFailure(failure(`198.51.100.${index}`, "wrong_password"), T0 + index * 100);
    log.recordFailure(failure("203.0.113.1", "wrong_password"), T0 + 20 * SECOND);
  }

  it("does not count the overflow entry towards the cap: with 99 started entries left in the window beside it, a new network address starts its own entry", async () => {
    const name = "cap-excludes-overflow";
    await inStep(name, (log) => {
      fillToCap(log);
      // The first of the 100 (at T0) has left the window; the other 99 and the overflow entry remain.
      log.recordFailure(failure("203.0.113.9", "unknown_address"), T0 + 60_050);
    });
    const { entries } = await read(name, {}, null, 500);
    expect(entries.length).toBe(102);
    expect(entries[0]).toMatchObject({ networkAddress: "203.0.113.9", count: 1, at: iso(T0 + 60_050), detail: { reasons: { unknown_address: 1 } } });
    const overflow = entries.filter((entry) => entry.networkAddress === null);
    expect(overflow.map((entry) => entry.count)).toEqual([1]);
  });

  it("does not raise an overflow entry dated after the failure (pull request 26, review round 1): a failure past the cap at an earlier time starts its own overflow entry; a later one raises the newest at or before it", async () => {
    const name = "cap-overflow-backward";
    await inStep(name, (log) => {
      fillToCap(log);
      log.recordFailure(failure("203.0.113.5", "wrong_password"), T0 + 15 * SECOND);
      log.recordFailure(failure("203.0.113.6", "wrong_password"), T0 + 25 * SECOND);
    });
    const { entries } = await read(name, {}, null, 500);
    const overflow = entries.filter((entry) => entry.networkAddress === null);
    expect(overflow.map((entry) => [entry.at, entry.lastAt, entry.count])).toEqual([
      [iso(T0 + 20 * SECOND), iso(T0 + 25 * SECOND), 2],
      [iso(T0 + 15 * SECOND), iso(T0 + 15 * SECOND), 1],
    ]);
  });

  it("does not count entries dated after the failure towards its cap (pull request 26, review round 2): after 100 addresses at T, one of them failing again at T - 5 s starts its own entry with its network address", async () => {
    const name = "cap-backward";
    await inStep(name, (log) => {
      for (let index = 0; index < 100; index += 1) log.recordFailure(failure(`198.51.100.${index}`, "wrong_password"), T0);
      log.recordFailure(failure("198.51.100.7", "unknown_address"), T0 - 5 * SECOND);
    });
    const { entries } = await read(name, {}, null, 500);
    expect(entries.length).toBe(101);
    expect(entries.filter((entry) => entry.networkAddress === null)).toEqual([]);
    expect(entries.at(-1)).toMatchObject({ at: iso(T0 - 5 * SECOND), networkAddress: "198.51.100.7", count: 1, detail: { reasons: { unknown_address: 1 } } });
    // The address's entry at T0 is unchanged.
    const atT0 = entries.filter((entry) => entry.networkAddress === "198.51.100.7" && entry.at === iso(T0));
    expect(atT0.map((entry) => [entry.count, entry.detail])).toEqual([[1, { reasons: { wrong_password: 1 }, otherAccounts: 0 }]]);
  });

  it("gives an administrator recovery failure past the cap its own overflow entry, apart from the sign-in one", async () => {
    const name = "cap-admin-recovery";
    await inStep(name, (log) => {
      fillToCap(log);
      log.recordFailure({ event: "admin_recovery", networkAddress: "203.0.113.2", reason: "wrong_code", account: null }, T0 + 21 * SECOND);
      log.recordFailure({ event: "admin_recovery", networkAddress: "203.0.113.3", reason: "wait", account: null }, T0 + 22 * SECOND);
      log.recordFailure(failure("203.0.113.4", "deactivated", BEN), T0 + 23 * SECOND);
    });
    const { entries } = await read(name, {}, null, 500);
    expect(entries.length).toBe(102);
    const overflow = entries.filter((entry) => entry.networkAddress === null);
    expect(overflow.map((entry) => [entry.kind, entry.count, entry.detail])).toEqual([
      ["admin_recovery_failed", 2, { reasons: { wrong_code: 1, wait: 1 } }],
      ["signin_failed", 2, { reasons: { wrong_password: 1, deactivated: 1 }, otherAccounts: 0 }],
    ]);
    expect(overflow[0]!.accounts).toEqual([]);
    expect(overflow[1]!.accounts).toEqual([{ ...BEN, count: 1 }]);
    for (const entry of overflow) expect(describeEntry(entry, (value) => value).who).toBe("Many network addresses");
    expect(entries.filter((entry) => entry.kind === "admin_recovery_failed").length).toBe(1);
  });
});

describe("the person filter's three scans, each beyond a page (D-8)", { timeout: 120_000 }, () => {
  it("pages to the end with every matching entry once, newest first, when the actor, subject and account-row matches each exceed limit + 1", async () => {
    const name = "person-deep";
    const limit = 3;
    const expected = await inStep(name, (log) => {
      const matching: number[] = [];
      let at = T0;
      for (let round = 0; round < 6; round += 1) {
        matching.push(log.append(ownRename(ANA, `By ${round}`), (at += SECOND)));
        matching.push(log.append(roleChange(BEN, ANA), (at += SECOND)));
        log.recordFailure(failure(`198.51.100.${round}`, "wrong_password", ANA), (at += SECOND));
        matching.push(log.read({}, null, 1).entries[0]!.id);
        // Neither by, about nor naming A.
        log.append(roleChange(BEN, CARA), (at += SECOND));
        log.recordFailure(failure(`192.0.2.${round}`, "wrong_password", CARA), (at += SECOND));
        if (round % 2 === 0) matching.push(log.append(roleChange(ANA, ANA), (at += SECOND)));
      }
      return matching.reverse();
    });
    expect(expected.length).toBe(21);
    const seen: number[] = [];
    let cursor: ActivityReadCursor | null = null;
    for (let page = 0; page < 20; page += 1) {
      const reply: ActivityReadReply = await read(name, { person: ANA.id }, cursor, limit);
      expect(reply.entries.length).toBeLessThanOrEqual(limit);
      seen.push(...idsOf(reply));
      if (reply.next === null) break;
      expect(reply.entries.length).toBe(limit);
      cursor = cursorOf(reply.next);
    }
    expect(seen).toEqual(expected);
  });
});

describe("refused entries (D-1; supports criterion 11)", { timeout: 60_000 }, () => {
  /** Appends a good entry, then `bad`, in one step; answers what the step threw. */
  async function refused(name: string, bad: ActivityAppend): Promise<unknown> {
    return runInDurableObject(stubFor(name), (instance: Installation, state) => {
      try {
        state.storage.transactionSync(() => {
          instance.activityLog.append(ownRename(), T0);
          instance.activityLog.append(bad, T0 + SECOND);
        });
      } catch (error) {
        return error;
      }
      return null;
    });
  }

  it("Detail refused: an extra detail field, a name of 201 characters, a detail of another kind or an unknown kind throws an Error, not a refusal, and nothing is written", async () => {
    const cases: [string, ActivityAppend][] = [
      ["extra field", { ...ownRename(), detail: { from: "A", to: "B", typed: "free text" } }],
      ["name of 201 characters in the detail", { ...ownRename(), detail: { from: "A".repeat(201), to: "B" } }],
      ["subject name of 201 characters", { ...roleChange(ANA, { ...BEN, name: "B".repeat(201) }) }],
      ["actor email beyond its bound", { ...ownRename({ ...ANA, email: `${"a".repeat(320)}@acme.test` }) }],
      ["another kind's detail", { ...ownRename(), kind: "signed_in" }],
      ["an unknown kind", { ...ownRename(), kind: "later_kind" as never }],
      ["an extra entry field", { ...ownRename(), note: "free text" } as never],
      ["a network actor", { ...ownRename(), actor: { kind: "network" } as never }],
    ];
    for (const [what, bad] of cases) {
      const name = `refused-${what}`;
      const error = await refused(name, bad);
      expect(error, what).toBeInstanceOf(Error);
      expect(error, what).not.toBeInstanceOf(OperationRefusal);
      expect(String((error as Error).message), what).not.toContain("free text");
      expect((await read(name)).entries, what).toEqual([]);
    }
    // A time beyond the latest a JavaScript date holds, which the read could not answer.
    const late = await runInDurableObject(stubFor("refused-late-time"), (instance: Installation, state) => {
      try {
        state.storage.transactionSync(() => instance.activityLog.append(ownRename(), 8_640_000_000_000_001));
      } catch (error) {
        return error;
      }
      return null;
    });
    expect(late).toBeInstanceOf(Error);
    expect(late).not.toBeInstanceOf(OperationRefusal);
    expect((await read("refused-late-time")).entries).toEqual([]);
  });

  it("accepts a name of 200 characters", async () => {
    const name = "name-200";
    await inStep(name, (log) => log.append({ ...ownRename(), detail: { from: "A".repeat(200), to: "B" } }, T0));
    expect((await read(name)).entries.length).toBe(1);
  });

  it("refuses a failure with a reason of another event, an overflow key as its network address, or an administrator recovery failure naming an account", async () => {
    const name = "failure-refused";
    const error = await runInDurableObject(stubFor(name), (instance: Installation, state) => {
      const errors: unknown[] = [];
      for (const bad of [
        { event: "admin_recovery", networkAddress: "192.0.2.7", reason: "wrong_password", account: null },
        { event: "signin", networkAddress: "many", reason: "wrong_password", account: null },
        { event: "signin", networkAddress: "", reason: "wrong_password", account: null },
        { event: "admin_recovery", networkAddress: "192.0.2.7", reason: "wrong_code", account: ANA },
      ]) {
        try {
          state.storage.transactionSync(() => instance.activityLog.recordFailure(bad as ActivityFailure, T0));
        } catch (caught) {
          errors.push(caught);
        }
      }
      return errors;
    });
    expect((error as unknown[]).length).toBe(4);
    for (const caught of error as unknown[]) expect(caught).not.toBeInstanceOf(OperationRefusal);
    expect((await read(name)).entries).toEqual([]);
  });
});

describe("entries this version does not know (D-8)", { timeout: 60_000 }, () => {
  it("Unknown kind: a row of a later kind, or with a detail this version does not know, is answered as kind unknown; the rest of the page is intact", async () => {
    const name = "unknown-kind";
    const ids = await inStep(name, (log, sql) => {
      const before = log.append(ownRename(ANA, "Before"), T0);
      // Rows a later version would write: no route or function of this version can.
      const insert = (kind: string, detail: string, at: number, actorKind = "account") =>
        sql
          .exec<{ id: number }>(
            `INSERT INTO activity_log (at, last_at, kind, group_name, actor_kind, actor_id, actor_name, actor_email, count, detail)
             VALUES (?, ?, ?, 'accounts', ?, ?, ?, ?, 1, ?) RETURNING id`,
            at,
            at,
            kind,
            actorKind,
            BEN.id,
            BEN.name,
            BEN.email,
            detail,
          )
          .one().id;
      const laterKind = insert("token_created", JSON.stringify({ tokenName: "Agent" }), T0 + SECOND);
      const laterDetail = insert("name_changed", JSON.stringify({ from: "A", to: "B", added: true }), T0 + 2 * SECOND);
      const notJson = insert("name_changed", "{", T0 + 3 * SECOND);
      const laterActor = insert("name_changed", JSON.stringify({ from: "A", to: "B" }), T0 + 4 * SECOND, "agent");
      const after = log.append(ownRename(ANA, "After"), T0 + 5 * SECOND);
      return { before, laterKind, laterDetail, notJson, laterActor, after };
    });
    const reply = await read(name);
    expect(activityReadReply.safeParse(reply).success).toBe(true);
    expect(reply.entries.map((entry) => [entry.id, entry.kind])).toEqual([
      [ids.after, "name_changed"],
      [ids.laterActor, "unknown"],
      [ids.notJson, "unknown"],
      [ids.laterDetail, "unknown"],
      [ids.laterKind, "unknown"],
      [ids.before, "name_changed"],
    ]);
    for (const entry of reply.entries.filter((candidate) => candidate.kind === "unknown")) {
      expect(entry.detail).toBeNull();
      expect(describeEntry(entry, (value) => value)).toEqual({ who: BEN.name, what: "Unknown entry", detail: "Recorded by a later version of the software." });
    }
    expect(reply.entries[0]!.detail).toEqual({ from: ANA.name, to: "After" });
  });
});
