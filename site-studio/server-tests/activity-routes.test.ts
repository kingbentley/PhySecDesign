import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { activityReadReply, type ActivityReadReply } from "../shared/activity";
import { REFUSALS } from "../shared/refusal";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { SERVED_ROUTE_LIST } from "../shared/testRoutes";
import type { ActivityAppend } from "../server/installation/activityLog";
import type { Installation } from "../server/installation/Installation";
import { gateAccountOn, gateAdministrator, get, post, refusalOf, type GateBrowser, type Installed, type Wrap } from "./signin-helpers";

// The activity log's read route (story 1.14, spec 1; D-8, D-14, D-16): `activity` through the router,
// for an administrator only, with its filters and cursor, `invalid_input` for a malformed filter
// before anything is read, the retry after a bare reset, an entry five years old, and the route sweep:
// no production route but this GET reads or writes the log. Owns criterion 12's route sweep and
// criterion 13; supports criteria 10 and 16. Entries are written through `activityLog.ts`'s `append`
// in the object (D-16). From spec 2 each account's sign-in through the route writes a `signed_in`
// entry; those set-up entries are read first and left out of the comparisons. Every name and email
// is made up for the test.

const PATH = ROUTES.activity.path;
const SECOND = 1000;

/** The status and refusal of a reply, or its status and body when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; field?: string; body?: ActivityReadReply }> {
  if (response.status === 200) return { status: 200, body: (await response.json()) as ActivityReadReply };
  const error = await refusalOf(response, []);
  return { status: response.status, code: error.code, field: error.field };
}

function readAs(who: GateBrowser, query: Record<string, string> = {}, cookies = who.cookies) {
  const text = new URLSearchParams(query).toString();
  return get(who.installed.env, text ? `${PATH}?${text}` : PATH, { cookies });
}

async function readOk(who: GateBrowser, query: Record<string, string> = {}): Promise<ActivityReadReply> {
  const reply = await answer(await readAs(who, query));
  expect(reply.status, JSON.stringify(reply)).toBe(200);
  expect(activityReadReply.safeParse(reply.body).success).toBe(true);
  return reply.body!;
}

/** Appends entries in the object, in one step, as a caller's step would. */
function appendAll(installed: Installed, entries: [ActivityAppend, number][]): Promise<number[]> {
  return runInDurableObject(installed.stub, (instance: Installation, state) =>
    state.storage.transactionSync(() => entries.map(([entry, at]) => instance.activityLog.append(entry, at))),
  );
}

function rename(who: { accountId: string; name: string; email: string }, to: string): ActivityAppend {
  return { kind: "name_changed", actor: { kind: "account", id: who.accountId, name: who.name, email: who.email, via: null }, detail: { from: who.name, to } };
}

/**
 * The ids of the entries already in the log: the test accounts' own sign-ins through the route
 * (story 1.14, spec 2), left out of the comparisons of the entries a test appends.
 */
function setUpIds(installed: Installed): Promise<Set<number>> {
  return runInDurableObject(installed.stub, (instance: Installation) => new Set(instance.activityLog.read({}, null, 500).entries.map((entry) => entry.id)));
}

/** The ids of a reply's entries, newest first, without the set-up entries. */
function idsWithout(reply: ActivityReadReply, setUp: Set<number>): number[] {
  return reply.entries.map((entry) => entry.id).filter((id) => !setUp.has(id));
}

/** The log's row count, read directly (no route can). */
function logRows(installed: Installed): Promise<number> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM activity_log").one().n);
}

/** Five calendar years before `at`. */
function fiveYearsBefore(at: number): number {
  const date = new Date(at);
  date.setUTCFullYear(date.getUTCFullYear() - 5);
  return date.getTime();
}

describe("the activity route (D-8)", { timeout: 120_000 }, () => {
  it("answers an administrator the entries newest first, with the reply's shape, and writes nothing", async () => {
    const admin = await gateAdministrator("activity:read");
    const setUp = await setUpIds(admin.installed);
    const now = Date.now();
    const ids = await appendAll(admin.installed, [
      [rename(admin, "First"), now - 3 * SECOND],
      [rename(admin, "Second"), now - 2 * SECOND],
      [rename(admin, "Third"), now - SECOND],
    ]);
    const before = await logRows(admin.installed);
    const reply = await readOk(admin);
    expect(idsWithout(reply, setUp)).toEqual([...ids].reverse());
    expect(reply.entries.find((entry) => entry.id === ids[2])).toMatchObject({ kind: "name_changed", detail: { from: admin.name, to: "Third" }, actor: { id: admin.accountId, name: admin.name } });
    expect(reply.next).toBeNull();
    expect(await logRows(admin.installed)).toBe(before);
    expect(admin.installed.calls.get("activityRead")).toBe(1);
  });

  it("filters by person, group and time, and pages by limit and cursor, through the query string", async () => {
    const admin = await gateAdministrator("activity:filters");
    const other = await gateAccountOn(admin.installed, { email: "ben@acme.test", name: "Ben Builder" });
    const setUp = await setUpIds(admin.installed);
    // An hour before the real clock, so the set-up sign-ins (on the real clock) are newer than every page.
    const base = Date.now() - 60 * 60 * SECOND;
    const [early, mid, late] = await appendAll(admin.installed, [
      [rename(admin, "Early"), base],
      [rename(other, "Mid"), base + 60 * SECOND],
      [{ kind: "signed_in", actor: { kind: "account", id: other.accountId, name: other.name, email: other.email, via: null }, networkAddress: "192.0.2.7", detail: { method: "password" } }, base + 120 * SECOND],
    ]);
    const ids = (reply: ActivityReadReply) => idsWithout(reply, setUp);
    expect(ids(await readOk(admin, { person: other.accountId }))).toEqual([late, mid]);
    expect(ids(await readOk(admin, { group: "accounts" }))).toEqual([mid, early]);
    expect(ids(await readOk(admin, { from: new Date(base + 60 * SECOND).toISOString(), to: new Date(base + 120 * SECOND).toISOString() }))).toEqual([mid]);
    expect(ids(await readOk(admin, { person: other.accountId, group: "sign_ins" }))).toEqual([late]);
    const first = await readOk(admin, { limit: "2", to: new Date(base + 121 * SECOND).toISOString() });
    expect(ids(first)).toEqual([late, mid]);
    expect(first.next).not.toBeNull();
    const second = await readOk(admin, { limit: "2", to: new Date(base + 121 * SECOND).toISOString(), before: first.next! });
    expect(ids(second)).toEqual([early]);
    expect(second.next).toBeNull();
  });

  it("Old entry (criterion 16): an entry five years old is listed with no filter, and with from five years and a day back", async () => {
    const admin = await gateAdministrator("activity:old");
    const setUp = await setUpIds(admin.installed);
    const now = Date.now();
    const old = fiveYearsBefore(now);
    const [oldId] = await appendAll(admin.installed, [[rename(admin, "Long ago"), old]]);
    expect(idsWithout(await readOk(admin), setUp)).toEqual([oldId]);
    const from = new Date(old - 24 * 60 * 60 * SECOND).toISOString();
    const reply = await readOk(admin, { from });
    expect(reply.entries.filter((entry) => !setUp.has(entry.id)).map((entry) => [entry.id, entry.at])).toEqual([[oldId, new Date(old).toISOString()]]);
  });

  it("Bad filter: from equal to or after to, a limit of 501, an unknown group and a malformed cursor are refused invalid_input before anything is read", async () => {
    const admin = await gateAdministrator("activity:bad-filter");
    const at = "2026-12-09T09:00:00.000Z";
    const cases: [Record<string, string>, string][] = [
      [{ from: at, to: at }, "to"],
      [{ from: "2026-12-10T09:00:00.000Z", to: at }, "to"],
      [{ limit: "501" }, "limit"],
      [{ limit: "0" }, "limit"],
      [{ group: "everything" }, "group"],
      [{ before: "abc" }, "before"],
      [{ from: "last week" }, "from"],
      [{ before: "9999999999999999.1" }, "before"],
      [{ from: "1969-12-31T23:59:59.000Z" }, "from"],
    ];
    for (const [query, field] of cases) {
      admin.installed.calls.clear();
      const reply = await answer(await readAs(admin, query));
      expect(reply, JSON.stringify(query)).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field });
      expect(admin.installed.calls.get("activityRead"), JSON.stringify(query)).toBeUndefined();
    }
    // An unknown key is entered text and is never named.
    const unknown = await answer(await readAs(admin, { kind: "signed_in" }));
    expect(unknown).toEqual({ status: REFUSALS.invalid_input.status, code: "invalid_input", field: undefined });
  });
});

describe("who may read (criterion 13)", { timeout: 120_000 }, () => {
  it("Standard user: a standard account's read is refused administrator_only, and reads nothing", async () => {
    const admin = await gateAdministrator("activity:standard");
    await appendAll(admin.installed, [[rename(admin, "Secret-free"), Date.now()]]);
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const reply = await answer(await readAs(standard));
    expect(reply).toMatchObject({ status: REFUSALS.administrator_only.status, code: "administrator_only" });
    expect(reply.body).toBeUndefined();
  });

  it("Signed out: a read without a session is refused not_signed_in", async () => {
    const admin = await gateAdministrator("activity:signed-out");
    const reply = await answer(await readAs(admin, {}, {}));
    expect(reply).toMatchObject({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
  });

  it("refuses every other method on the address: no route writes the log", async () => {
    const admin = await gateAdministrator("activity:post");
    const response = await post(admin.installed.env, PATH, {}, { cookies: admin.cookies });
    expect(response.status).toBe(REFUSALS.method_not_allowed.status);
    expect((await refusalOf(response, [])).code).toBe("method_not_allowed");
    expect(response.headers.get("allow")).toBe("GET, HEAD");
  });
});

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails the first call to `operation` as a bare reset would, after the object answered. */
function resetOnce(operation: string): Wrap {
  let done = false;
  return async (name, _init, send) => {
    const response = await send();
    if (name !== operation || done) return response;
    done = true;
    await response.arrayBuffer();
    throw bareReset();
  };
}

describe("a bare reset (D-8: a read)", { timeout: 120_000 }, () => {
  it("Retry: the read is retried once and answers", async () => {
    const admin = await gateAdministrator("activity:reset", resetOnce("activityRead"));
    const setUp = await setUpIds(admin.installed);
    const [id] = await appendAll(admin.installed, [[rename(admin, "Kept"), Date.now()]]);
    expect(idsWithout(await readOk(admin), setUp)).toEqual([id]);
    expect(admin.installed.calls.get("activityRead")).toBe(2);
  });
});

describe("the route sweep (D-14, criterion 12)", () => {
  it("Route sweep: the only production route under /api/v1/activity is the administrator-only GET read, declared as wording.md says", () => {
    const under = ROUTE_LIST.filter((route) => route.path === "/api/v1/activity" || route.path.startsWith("/api/v1/activity/"));
    expect(under.map((route) => [route.id, route.method, route.path, route.class])).toEqual([["activity", "GET", "/api/v1/activity", "administratorOnly"]]);
    expect(ROUTE_LIST.filter((route) => /activity/i.test(route.id) || /activity/i.test(route.path)).map((route) => route.id)).toEqual(["activity"]);
    // The routes served in this build, the test routes included, add none.
    expect(SERVED_ROUTE_LIST.filter((route) => /activity/i.test(route.id) || /activity/i.test(route.path)).map((route) => route.id)).toEqual(["activity"]);
    expect(Object.hasOwn(ROUTES.activity, "countsAsUse")).toBe(false);
    expect(Object.hasOwn(ROUTES.activity, "bindsAccount")).toBe(false);
    expect(ROUTES.activity.summary).toBe(
      "The installation's activity log, for a signed-in administrator: entries newest first, filtered by person, kind, agent actions and time, " +
        "at most 500 an answer with a cursor for the next. Changes nothing.",
    );
  });
});
