import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { activityReadReply, describeEntry, type ActivityReadReply } from "../shared/activity";
import type { Actor } from "../shared/actor";
import { ROUTES } from "../shared/routes";
import { ActivityLog, type ActivityAppend } from "../server/installation/activityLog";
import { activityReadOperationInput, type Installation } from "../server/installation/Installation";
import { readActivity } from "../src/admin/activityClient.js";
import { exportActivity } from "../src/admin/activityExport.js";
import { gateAccountOn, gateAdministrator, get, refusalOf, type GateBrowser, type Installed } from "./signin-helpers";

// Activity shows agents (story 1.19, build 9; D-19): the read answers the token's id and name for an entry made with
// a token, and `agents=true` keeps those entries alone, with every other filter, the cursor and the export. Each row
// of the build's matrix that the server decides, by its name. Owns criterion 23 with activity-agents.spec.mjs.
//
// No route an agent can use writes an entry yet, so the entries are stored through `ActivityLog.append`, as a store's
// step will. A text no version writes is put in its column directly. No token is made here: a token's id and name are
// no secret.

const SECOND = 1000;
const AGENT = { tokenId: "token-1", tokenName: "Claude on my laptop" };

type Via = Actor["via"];
type Person = Pick<GateBrowser, "accountId" | "name" | "email">;
const personOf = (who: Person) => ({ id: who.accountId, name: who.name, email: who.email });
const actorOf = (who: Person, via: Via) => ({ kind: "account" as const, ...personOf(who), via });

const renamed = (who: Person, via: Via, to = "Someone"): ActivityAppend => ({ kind: "name_changed", actor: actorOf(who, via), detail: { from: who.name, to } });
const roleChanged = (who: Person, via: Via, about: Person): ActivityAppend => ({
  kind: "role_changed",
  actor: actorOf(who, via),
  subject: personOf(about),
  detail: { from: "standard", to: "administrator", sentLinksCancelled: false, resetLinkCancelled: false, viaAdministration: true },
});

/** Appends `entries` a second apart from `base` on, in one step, and answers their ids. */
const stored = (installed: Installed, base: number, entries: readonly ActivityAppend[]) =>
  runInDurableObject(installed.stub, (instance: Installation, state) =>
    state.storage.transactionSync(() => entries.map((entry, index) => instance.activityLog.append(entry, base + index * SECOND))),
  );

/** Before the accounts' own sign-ins, which are at the real time. */
const anHourAgo = () => Date.now() - 60 * 60 * SECOND;

const asked = (admin: GateBrowser, query: Record<string, string>) =>
  get(admin.installed.env, `${ROUTES.activity.path}?${new URLSearchParams(query)}`, { cookies: admin.cookies });

async function readOk(admin: GateBrowser, query: Record<string, string> = {}): Promise<ActivityReadReply> {
  const response = await asked(admin, query);
  expect(response.status).toBe(200);
  return activityReadReply.parse(await response.json());
}
const idsOf = (reply: ActivityReadReply) => reply.entries.map(({ id }) => id);

/** The rows of the page's own export, read through the route, without the header. */
async function exported(admin: GateBrowser, filters: Record<string, unknown>): Promise<string[]> {
  const fetcher = (url: RequestInfo | URL) => get(admin.installed.env, String(url), { cookies: admin.cookies });
  const reader = (applied: Record<string, unknown>, before: string | null, options: { limit: number; signal?: AbortSignal }) => readActivity(applied, before, { ...options, fetcher });
  const result = await exportActivity(filters, reader, () => {});
  if (result.kind !== "done") throw new Error("The export did not finish.");
  return result.file.split("\r\n").slice(1, -1);
}

describe("The matrix", { timeout: 120_000 }, () => {
  it("Entries by a person and by a token; filter on, off: only the token's; all", async () => {
    const admin = await gateAdministrator("activity-agents:on-off");
    const [person, agent] = await stored(admin.installed, anHourAgo(), [renamed(admin, null), renamed(admin, AGENT)]);
    const all = await readOk(admin);
    // The administrator's own sign-in is the newest entry.
    expect(idsOf(all).slice(-2)).toEqual([agent, person]);
    expect(all.entries.length).toBe(3);
    expect(all.entries.map(({ actor }) => actor.via)).toEqual([null, AGENT, null]);
    const only = await readOk(admin, { agents: "true" });
    expect(only).toEqual({ entries: [all.entries[1]], next: null });
  });

  it("The filter with a person, a kind, dates, a second page, an export: both hold", async () => {
    const admin = await gateAdministrator("activity-agents:combined");
    const { installed } = admin;
    const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
    const base = anHourAgo();
    const [aboutSam, , bySam, , other] = await stored(installed, base, [
      roleChanged(admin, AGENT, sam),
      roleChanged(admin, null, sam),
      renamed(sam, AGENT),
      renamed(sam, null),
      renamed(admin, AGENT),
    ]);
    // A failed sign-in that names Sam: the person filter's third scan, and never an agent's entry.
    await runInDurableObject(installed.stub, (instance: Installation, state) =>
      state.storage.transactionSync(() => instance.activityLog.recordFailure({ event: "signin", networkAddress: "192.0.2.7", reason: "wrong_password", account: personOf(sam) }, base)),
    );
    const at = (index: number) => new Date(base + index * SECOND).toISOString();
    const agents = "true";
    expect(idsOf(await readOk(admin, { agents }))).toEqual([other, bySam, aboutSam]);
    expect((await readOk(admin, { person: sam.accountId })).entries.length, "by Sam, about Sam, the failure and Sam's sign-in").toBe(6);
    expect(idsOf(await readOk(admin, { agents, person: sam.accountId })), "a person").toEqual([bySam, aboutSam]);
    expect(idsOf(await readOk(admin, { agents, group: "sign_ins" })), "a kind no agent's entry has").toEqual([]);
    await stored(installed, base + 10 * SECOND, [{ kind: "two_step_on", actor: actorOf(sam, AGENT), detail: {} }]);
    expect(idsOf(await readOk(admin, { agents, group: "accounts" })), "a kind").toEqual([other, bySam, aboutSam]);
    expect(idsOf(await readOk(admin, { agents, from: at(1), to: at(4) })), "dates").toEqual([bySam]);

    const query = { agents, person: sam.accountId, group: "accounts", limit: "1" };
    const first = await readOk(admin, query);
    expect([idsOf(first), first.next !== null]).toEqual([[bySam], true]);
    const second = await readOk(admin, { ...query, before: first.next! });
    expect([idsOf(second), second.next], "a second page").toEqual([[aboutSam], null]);

    const rows = await exported(admin, { agents: true, person: sam.accountId, group: "accounts" });
    expect(rows.map((row) => row.split(",").slice(2, 5)), "an export").toEqual([
      ["Sam Standard via agent Claude on my laptop", "Claude on my laptop", "Name changed"],
      [`${admin.name} via agent Claude on my laptop`, "Claude on my laptop", "Installation role changed"],
    ]);
  });

  it("A token's name with =, a quote, a comma, right-to-left text: safe in the file; as typed on the page", async () => {
    const admin = await gateAdministrator("activity-agents:names");
    const names = ["=SUM(A1:A2)", 'a "b", c', "\u05E9\u05DC\u05D5\u05DD"];
    await stored(admin.installed, anHourAgo(), names.map((tokenName) => renamed(admin, { tokenId: "token-1", tokenName })));
    const { entries } = await readOk(admin, { agents: "true" });
    expect(entries.map((entry) => describeEntry(entry, String).who)).toEqual(names.map((name) => `${admin.name} via agent ${name}`).reverse());
    const cells = (await exported(admin, { agents: true })).map((row) => row.slice(row.indexOf(admin.name), row.indexOf(",Name changed")));
    expect(cells).toEqual([
      `${admin.name} via agent ${names[2]},${names[2]}`,
      `${admin.name} via agent a ""b"", c","a ""b"", c"`,
      `${admin.name} via agent =SUM(A1:A2),'=SUM(A1:A2)`,
    ]);
  });

  it("A stored via this version cannot read: shown without it, still an agent's entry, with the rest of the page, and not changed", async () => {
    const admin = await gateAdministrator("activity-agents:unreadable");
    const { installed } = admin;
    const texts = [
      "Claude",
      "{",
      "null",
      "[]",
      '{"tokenId":"token-1"}',
      '{"tokenId":"token-1","tokenName":7}',
      '{"tokenId":"token-1","tokenName":"Claude","kind":"read"}',
      JSON.stringify({ tokenId: "token-1", tokenName: "n".repeat(201) }),
      JSON.stringify({ tokenId: "t".repeat(101), tokenName: "Claude" }),
    ];
    const ids = await stored(installed, anHourAgo(), [...texts.map(() => renamed(admin, AGENT)), renamed(admin, AGENT)]);
    const inColumn = () =>
      runInDurableObject(installed.stub, (_instance, { storage }) => ids.map((id) => storage.sql.exec<{ actor_via: string }>("SELECT actor_via FROM activity_log WHERE id = ?", id).one().actor_via));
    await runInDurableObject(installed.stub, (_instance, { storage }) => {
      for (const [index, text] of texts.entries()) storage.sql.exec("UPDATE activity_log SET actor_via = ? WHERE id = ?", text, ids[index]!);
    });
    const { entries } = await readOk(admin, { agents: "true" });
    expect(entries.map(({ id }) => id)).toEqual([...ids].reverse());
    expect(entries.map(({ actor }) => actor.via)).toEqual([AGENT, ...texts.map(() => null)]);
    for (const entry of entries.slice(1)) expect([entry.kind, describeEntry(entry, String).who]).toEqual(["name_changed", admin.name]);
    expect(await inColumn()).toEqual([...texts, JSON.stringify(AGENT)]);
  });
});

describe("The read's agents filter", { timeout: 60_000 }, () => {
  it("is the text true: anything else is invalid_input naming agents, before anything is read; the operation takes true or nothing", async () => {
    const admin = await gateAdministrator("activity-agents:bad");
    for (const agents of ["false", "1", "", "TRUE"]) {
      const response = await asked(admin, { agents });
      expect(response.status, JSON.stringify(agents)).toBe(400);
      expect(await refusalOf(response, []), JSON.stringify(agents)).toMatchObject({ code: "invalid_input", field: "agents" });
    }
    expect(admin.installed.calls.get("activityRead")).toBeUndefined();
    const gate = { route: "activity", cookies: {}, project: null, account: null };
    const taken = (agents?: unknown) => activityReadOperationInput.safeParse({ gate, limit: 1, ...(agents === undefined ? {} : { agents }) }).success;
    expect([taken(), taken(true), taken(false), taken("true")]).toEqual([true, true, false, false]);
  });
});

describe("The index on agents' entries", { timeout: 60_000 }, () => {
  it("is made for a log that was made without it, and used by the filter alone and with a cursor", async () => {
    const admin = await gateAdministrator("activity-agents:index");
    await stored(admin.installed, anHourAgo(), [renamed(admin, null), renamed(admin, AGENT)]);
    const seen = await runInDurableObject(admin.installed.stub, (_instance, { storage }) => {
      const indexes = () =>
        storage.sql
          .exec<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'activity_log' AND sql LIKE '%WHERE actor_via IS NOT NULL'")
          .toArray().length;
      const before = indexes();
      storage.sql.exec("DROP INDEX activity_log_agents");
      const without = indexes();
      const reads: [string, SqlStorageValue[]][] = [];
      const watched = {
        sql: {
          exec: (statement: string, ...bindings: SqlStorageValue[]) => {
            if (statement.trimStart().startsWith("SELECT id, at")) reads.push([statement, bindings]);
            return storage.sql.exec(statement, ...bindings);
          },
        },
      } as unknown as DurableObjectStorage;
      const log = new ActivityLog(watched);
      const found = [log.read({ agents: true }, null, 10), log.read({ agents: true }, { at: Date.now(), id: 1 }, 10)].map(({ entries }) => entries.length);
      const plans = reads.map(([statement, bindings]) =>
        storage.sql.exec<{ detail: string }>(`EXPLAIN QUERY PLAN ${statement}`, ...bindings).toArray().map(({ detail }) => detail).join("; "),
      );
      return { before, without, after: indexes(), found, plans };
    });
    expect({ ...seen, plans: seen.plans.length }).toEqual({ before: 1, without: 0, after: 1, found: [1, 1], plans: 2 });
    for (const plan of seen.plans) {
      expect(plan).toContain("activity_log_agents");
      expect(plan, "in its order, with no sort").not.toContain("TEMP B-TREE");
    }
  });
});
