import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ACTIVITY_SEED_MAX, ACTIVITY_SEED_ON, ACTIVITY_SEED_ROUTE } from "../shared/activitySeed";
import { activityReadReply, describeEntry } from "../shared/activity";
import { REFUSALS } from "../shared/refusal";
import { isOriginChecked, ROUTE_LIST } from "../shared/routes";
import { SERVED_ROUTE_LIST } from "../shared/testRoutes";
import type { Installation } from "../server/installation/Installation";
import { gateAccountOn, gateAdministrator, get, post, refusalOf, type GateBrowser, type Installed, type RequestOptions } from "./signin-helpers";
import { bearer, codeOf, everything, send, setAgentAccess, tokenOf } from "./token-helpers";

// Story 1.14, spec 6 (D-17): the acceptance build's seed route, `activitySeed`, through the router.
// This file runs only under the second Vitest project of server-tests/vitest.config.mjs, the one that
// defines `__SITE_STUDIO_ACTIVITY_SEED__` true (as `SITE_STUDIO_ACTIVITY_SEED=1` does for a build);
// every other server test runs with it false and sees the production routes only. Matrix rows: Seed
// (an administrator's 1,000 entries in one step) and Seed refused (a standard user, a count of 1,001,
// no app header, another account's `accountId`: nothing written). Every name and email is made up.

const PATH = "/api/v1/acceptance/activity-seed";

/** The log's row count, read directly (no route can). */
function logRows(installed: Installed): Promise<number> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM activity_log").one().n);
}

type SeededRow = {
  at: number;
  kind: string;
  actor_kind: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  actor_via: string | null;
  subject_id: string | null;
  subject_name: string | null;
  subject_email: string | null;
  project_id: string | null;
  network_address: string | null;
  count: number;
  detail: string;
};

/** The `name_changed` rows whose detail starts from an "Acceptance seed" name, oldest first. */
function seededRows(installed: Installed): Promise<SeededRow[]> {
  return runInDurableObject(installed.stub, (_instance, state) =>
    state.storage.sql
      .exec<SeededRow>(
        `SELECT at, kind, actor_kind, actor_id, actor_name, actor_email, actor_via, subject_id, subject_name, subject_email,
                project_id, network_address, count, detail
           FROM activity_log WHERE kind = 'name_changed' AND detail LIKE '%Acceptance seed %' ORDER BY id`,
      )
      .toArray(),
  );
}

function seed(who: GateBrowser, body: unknown, options: RequestOptions = {}): Promise<Response> {
  return post(who.installed.env, PATH, body, { cookies: who.cookies, ...options });
}

async function refusal(response: Response): Promise<{ status: number; code: string; field?: string }> {
  const error = await refusalOf(response, []);
  return { status: response.status, code: error.code, ...(error.field === undefined ? {} : { field: error.field }) };
}

describe("the seed route's declaration (D-17)", () => {
  it("is on in this project only, served beside the production routes and never among them", () => {
    expect(ACTIVITY_SEED_ON).toBe(true);
    expect(ACTIVITY_SEED_ROUTE).not.toBeNull();
    const route = ACTIVITY_SEED_ROUTE!;
    expect(route).toMatchObject({ id: "activitySeed", method: "POST", path: PATH, class: "administratorOnly", bindsAccount: true, countsAsUse: false });
    expect(isOriginChecked(route)).toBe(true);
    expect(SERVED_ROUTE_LIST).toContain(route);
    expect(ROUTE_LIST.filter((candidate) => candidate.path.startsWith("/api/v1/acceptance/"))).toEqual([]);
    expect(ROUTE_LIST.map((candidate) => candidate.id)).not.toContain("activitySeed");
    expect(ACTIVITY_SEED_MAX).toBe(1000);
  });

  it("keeps every served route's id, and method with path, unique with the seed among them", () => {
    expect(new Set(SERVED_ROUTE_LIST.map((route) => route.id)).size).toBe(SERVED_ROUTE_LIST.length);
    expect(new Set(SERVED_ROUTE_LIST.map((route) => `${route.method} ${route.path}`)).size).toBe(SERVED_ROUTE_LIST.length);
  });

  it("has its operation registered in the installation object", async () => {
    const admin = await gateAdministrator("activity-seed:ops");
    const operations = await runInDurableObject(admin.installed.stub, (instance: Installation) => [...instance.ops.keys()]);
    expect(operations).toContain("activitySeed");
  });
});

describe("Seed (D-17)", { timeout: 120_000 }, () => {
  it("appends 1,000 name_changed entries of the signed-in administrator, numbered from start, in one step", async () => {
    const admin = await gateAdministrator("activity-seed:seed", undefined, { email: "seed.admin@acme.test", name: "Seed Admin" });
    const before = await logRows(admin.installed);
    const callsBefore = admin.installed.calls.get("activitySeed") ?? 0;
    const response = await seed(admin, { accountId: admin.accountId, count: 1000, start: 2001 });
    expect(response.status, await response.clone().text()).toBe(200);
    const body = await response.json();
    expect(ACTIVITY_SEED_ROUTE!.reply.safeParse(body).success).toBe(true);
    expect(body).toEqual({ appended: 1000 });
    // One object call, which wrote exactly 1,000 entries.
    expect((admin.installed.calls.get("activitySeed") ?? 0) - callsBefore).toBe(1);
    expect(await logRows(admin.installed)).toBe(before + 1000);
    const rows = await seededRows(admin.installed);
    expect(rows).toHaveLength(1000);
    // One step: every entry has the step's one deciding time.
    expect(new Set(rows.map((row) => row.at)).size).toBe(1);
    rows.forEach((row, index) => {
      expect(row).toMatchObject({
        kind: "name_changed",
        actor_kind: "account",
        actor_id: admin.accountId,
        actor_name: "Seed Admin",
        actor_email: "seed.admin@acme.test",
        actor_via: null,
        subject_id: admin.accountId,
        subject_name: "Seed Admin",
        subject_email: "seed.admin@acme.test",
        project_id: null,
        network_address: null,
        count: 1,
      });
      expect(JSON.parse(row.detail)).toEqual({ from: `Acceptance seed ${2001 + index}`, to: "Seed Admin", viaAdministration: true });
    });
  });

  it("reads through the activity route as an ordinary administrative name change", async () => {
    const admin = await gateAdministrator("activity-seed:reads", undefined, { email: "seed.reader@acme.test", name: "Seed Reader" });
    expect((await seed(admin, { accountId: admin.accountId, count: 3, start: 7 })).status).toBe(200);
    const response = await get(admin.installed.env, "/api/v1/activity?limit=3", { cookies: admin.cookies });
    expect(response.status).toBe(200);
    const reply = activityReadReply.parse(await response.json());
    expect(reply.entries.map((entry) => entry.kind)).toEqual(["name_changed", "name_changed", "name_changed"]);
    const [newest] = reply.entries;
    const described = describeEntry(newest!, (iso) => iso);
    expect(described.who).toContain("Seed Reader");
    expect(described.what).toBe("Name changed");
    expect(described.detail).toContain("Acceptance seed 9");
    expect(described.detail).toContain("Seed Reader");
  });

  it("appends one entry for a count of 1, and the administrator's real name is unchanged", async () => {
    const admin = await gateAdministrator("activity-seed:one");
    const response = await seed(admin, { accountId: admin.accountId, count: 1, start: 1 });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ appended: 1 });
    const rows = await seededRows(admin.installed);
    expect(rows.map((row) => JSON.parse(row.detail).from)).toEqual(["Acceptance seed 1"]);
    const name = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ name: string }>("SELECT name FROM users WHERE id = ?", admin.accountId).one().name,
    );
    expect(name).toBe(admin.name);
  });
});

describe("Seed refused (D-17)", { timeout: 120_000 }, () => {
  it("refuses an access token of either kind needs_a_person, an administrator's own, never running it and writing nothing (story 1.19, build 6)", async () => {
    const admin = await gateAdministrator("activity-seed:token");
    const { installed } = admin;
    await setAgentAccess(installed, true);
    for (const kind of ["read", "draft"] as const) {
      const authorization = bearer(await tokenOf(admin, { kind }));
      const before = await everything(installed);
      expect(await codeOf(send(installed, PATH, { authorization, body: { accountId: admin.accountId, count: 10, start: 1 } })), kind).toBe("needs_a_person");
      expect((await everything(installed)) === before, kind).toBe(true);
    }
    expect(installed.calls.get("activitySeed") ?? 0).toBe(0);
  });

  it("refuses a standard user administrator_only, writing nothing", async () => {
    const admin = await gateAdministrator("activity-seed:standard");
    const stan = await gateAccountOn(admin.installed, { email: "stan@acme.test", name: "Stan Standard" });
    const before = await logRows(admin.installed);
    expect(await refusal(await seed(stan, { accountId: stan.accountId, count: 10, start: 1 }))).toEqual({
      status: REFUSALS.administrator_only.status,
      code: "administrator_only",
    });
    expect(await logRows(admin.installed)).toBe(before);
  });

  it("refuses a count of 1,001, of 0, a fraction and a missing start invalid_input before the object is called, writing nothing", async () => {
    const admin = await gateAdministrator("activity-seed:count");
    const before = await logRows(admin.installed);
    for (const body of [
      { accountId: admin.accountId, count: 1001, start: 1 },
      { accountId: admin.accountId, count: 0, start: 1 },
      { accountId: admin.accountId, count: 1.5, start: 1 },
      { accountId: admin.accountId, count: 10 },
      { accountId: admin.accountId, count: 10, start: 0 },
      { accountId: admin.accountId, count: 10, start: 1, extra: true },
    ]) {
      const reply = await refusal(await seed(admin, body));
      expect(reply, JSON.stringify(body)).toMatchObject({ status: REFUSALS.invalid_input.status, code: "invalid_input" });
    }
    expect(await refusal(await seed(admin, { accountId: admin.accountId, count: 1001, start: 1 }))).toEqual({
      status: REFUSALS.invalid_input.status,
      code: "invalid_input",
      field: "count",
    });
    expect(admin.installed.calls.get("activitySeed") ?? 0).toBe(0);
    expect(await logRows(admin.installed)).toBe(before);
  });

  it("refuses a request without the app's header, or from another origin, origin_refused, writing nothing", async () => {
    const admin = await gateAdministrator("activity-seed:origin");
    const before = await logRows(admin.installed);
    for (const options of [{ header: null }, { origin: null }, { origin: "https://elsewhere.example" }] as RequestOptions[]) {
      expect(await refusal(await seed(admin, { accountId: admin.accountId, count: 10, start: 1 }, options)), JSON.stringify(options)).toEqual({
        status: REFUSALS.origin_refused.status,
        code: "origin_refused",
      });
    }
    expect(admin.installed.calls.get("activitySeed") ?? 0).toBe(0);
    expect(await logRows(admin.installed)).toBe(before);
  });

  it("refuses another account's accountId account_changed, writing nothing", async () => {
    const admin = await gateAdministrator("activity-seed:account");
    const other = await gateAccountOn(admin.installed, { email: "ola@acme.test", name: "Ola Other", role: "administrator" });
    const before = await logRows(admin.installed);
    expect(await refusal(await seed(admin, { accountId: other.accountId, count: 10, start: 1 }))).toEqual({
      status: REFUSALS.account_changed.status,
      code: "account_changed",
    });
    expect(await logRows(admin.installed)).toBe(before);
  });

  it("refuses a caller with no session not_signed_in, writing nothing", async () => {
    const admin = await gateAdministrator("activity-seed:signed-out");
    const before = await logRows(admin.installed);
    expect(await refusal(await seed(admin, { accountId: admin.accountId, count: 10, start: 1 }, { cookies: {} }))).toEqual({
      status: REFUSALS.not_signed_in.status,
      code: "not_signed_in",
    });
    expect(await logRows(admin.installed)).toBe(before);
  });
});
