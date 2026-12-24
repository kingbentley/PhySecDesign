import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { TEST_ROUTES } from "../shared/testRoutes";
import { callObject } from "../server/objects/call";
import { INSTALLATION_NAME } from "../server/env";
import { ADMIT_PRODUCTION_ROUTES, ADMIT_ROUTES, TEST_CHANGE_ROUTES, type Installation } from "../server/installation/Installation";
import type { Admitted, GateInput } from "../server/installation/gate";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { IDLE_LIMIT_MS, SESSION_MAX_AGE_MS } from "../shared/signin";
import {
  gateAccountOn,
  gateAdministrator,
  gateInputFor,
  insertMembership,
  projectCreatedBy,
  signOut,
  signedIn,
  GATE_PASSWORD,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// The access gate's object half on its own (story 1.8, spec 2; D-2, D-3, D-7, D-8, D-9): `identify`
// and `decide` called inside the installation object, and the `admit` operation. D-3's table for each
// gated class, using production and test route ids (no production operation calls the gate yet), the
// order of the refusals, the operation's accepted routes and the presence checks. Every value is made
// up for the test.

type Decision = { ok: true; admitted: Admitted } | { ok: false; code: string };

/** `identify` then `decide`, inside the object, at `at` (now by default). */
function decided(installed: Installed, gate: GateInput | null, accepts: readonly string[], at?: number): Promise<Decision> {
  return runInDurableObject(installed.stub, async (instance: Installation) => {
    const caller = await instance.gate.identify(gate);
    try {
      return { ok: true as const, admitted: instance.gate.decide(caller, at ?? Date.now(), accepts) };
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      if (typeof code === "string") return { ok: false as const, code };
      throw error;
    }
  });
}

/** The refusal code of a decision, or "admitted". */
async function outcome(installed: Installed, gate: GateInput | null, accepts: readonly string[] = [gate?.route ?? "none"]): Promise<string> {
  const decision = await decided(installed, gate, accepts);
  return decision.ok ? "admitted" : decision.code;
}

interface Cast {
  admin: GateBrowser;
  editor: GateBrowser;
  viewer: GateBrowser;
  /** An Editor of project Q, not a member of P. */
  outsider: GateBrowser;
  /** A Viewer of P whose row was removed (null role). */
  removed: GateBrowser;
  p: string;
  q: string;
}

let cast: Cast;

beforeAll(async () => {
  const admin = await gateAdministrator("object-half");
  const { installed } = admin;
  const editor = await gateAccountOn(installed, { email: "eddie@acme.test", name: "Eddie Editor" });
  const viewer = await gateAccountOn(installed, { email: "vera@acme.test", name: "Vera Viewer" });
  const outsider = await gateAccountOn(installed, { email: "olga@acme.test", name: "Olga Outsider" });
  const removed = await gateAccountOn(installed, { email: "rory@acme.test", name: "Rory Removed" });
  const p = await projectCreatedBy(admin, "Head office");
  const q = await projectCreatedBy(admin, "Warehouse");
  await insertMembership(installed, { projectId: p, accountId: editor.accountId, role: "editor" });
  await insertMembership(installed, { projectId: p, accountId: viewer.accountId, role: "viewer" });
  await insertMembership(installed, { projectId: q, accountId: outsider.accountId, role: "editor" });
  await insertMembership(installed, { projectId: p, accountId: removed.accountId, role: null, version: 2 });
  cast = { admin, editor, viewer, outsider, removed, p, q };
}, 120_000);

describe("the gate's object half: D-3's table (story 1.8, criterion 1)", { timeout: 60_000 }, () => {
  it("a read of a project: an administrator and each member admitted with the effective membership; a non-member or removed member project_not_found", async () => {
    const { admin, editor, viewer, outsider, removed, p } = cast;
    const read = (who: GateBrowser) => decided(admin.installed, gateInputFor("testProjectRead", who.cookies, { project: p }), ADMIT_ROUTES);
    const adminRead = await read(admin);
    expect(adminRead).toMatchObject({ ok: true, admitted: { role: "administrator", membership: "editor", membershipRow: null, seesAllProjects: true } });
    expect(await read(editor)).toMatchObject({ ok: true, admitted: { role: "standard", membership: "editor", membershipRow: "editor", seesAllProjects: false } });
    expect(await read(viewer)).toMatchObject({ ok: true, admitted: { role: "standard", membership: "viewer", membershipRow: "viewer", seesAllProjects: false } });
    expect(await read(outsider)).toEqual({ ok: false, code: "project_not_found" });
    expect(await read(removed)).toEqual({ ok: false, code: "project_not_found" });
  });

  it("an administrator who is also a Viewer member reads as an Editor, with the stored row's role kept apart", async () => {
    const { admin, p } = cast;
    const second = await gateAccountOn(admin.installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    await insertMembership(admin.installed, { projectId: p, accountId: second.accountId, role: "viewer" });
    const decision = await decided(admin.installed, gateInputFor("testProjectRead", second.cookies, { project: p }), ADMIT_ROUTES);
    expect(decision).toMatchObject({ ok: true, admitted: { membership: "editor", membershipRow: "viewer", seesAllProjects: true } });
    expect(await outcome(admin.installed, gateInputFor("testProjectChange", second.cookies, { project: p, account: second.accountId }))).toBe("admitted");
  });

  it("a read without a project (the list's class): any live account, scoped by seesAllProjects", async () => {
    const { admin, editor, outsider } = cast;
    for (const who of [admin, editor, outsider]) {
      const decision = await decided(admin.installed, gateInputFor("projects", who.cookies), ["projects"]);
      expect(decision, who.name).toMatchObject({ ok: true, admitted: { membership: null, membershipRow: null, seesAllProjects: who === admin } });
    }
  });

  it("a draft change: an administrator and an Editor admitted; a Viewer, a non-member and a removed member access_changed", async () => {
    const { admin, editor, viewer, outsider, removed, p } = cast;
    const change = (who: GateBrowser) => outcome(admin.installed, gateInputFor("testProjectChange", who.cookies, { project: p, account: who.accountId }));
    expect(await change(admin)).toBe("admitted");
    expect(await change(editor)).toBe("admitted");
    expect(await change(viewer)).toBe("access_changed");
    expect(await change(outsider)).toBe("access_changed");
    expect(await change(removed)).toBe("access_changed");
  });

  it("person only: without a project any live account; with one, as a draft change; with the page binding", async () => {
    const { admin, editor, viewer, outsider, p } = cast;
    for (const who of [admin, editor, viewer, outsider]) {
      expect(await outcome(admin.installed, gateInputFor("account", who.cookies)), who.name).toBe("admitted");
      expect(await outcome(admin.installed, gateInputFor("accountName", who.cookies, { account: who.accountId })), who.name).toBe("admitted");
    }
    const personOnly = (who: GateBrowser) => outcome(admin.installed, gateInputFor("testPersonOnly", who.cookies, { project: p, account: who.accountId }));
    expect(await personOnly(admin)).toBe("admitted");
    expect(await personOnly(editor)).toBe("admitted");
    expect(await personOnly(viewer)).toBe("access_changed");
    expect(await personOnly(outsider)).toBe("access_changed");
  });

  it("administrator only: an administrator admitted; a standard account administrator_only, an Editor of a project included", async () => {
    const { admin, editor, viewer, outsider } = cast;
    expect(await outcome(admin.installed, gateInputFor("invite", admin.cookies, { account: admin.accountId }))).toBe("admitted");
    expect(await outcome(admin.installed, gateInputFor("projectCreate", admin.cookies, { account: admin.accountId }))).toBe("admitted");
    for (const who of [editor, viewer, outsider]) {
      expect(await outcome(admin.installed, gateInputFor("invite", who.cookies, { account: who.accountId })), who.name).toBe("administrator_only");
      expect(await outcome(admin.installed, gateInputFor("projectCreate", who.cookies, { account: who.accountId })), who.name).toBe("administrator_only");
    }
  });

  it("an unknown project: project_not_found for an administrator on every class that names one", async () => {
    const { admin } = cast;
    const unknown = crypto.randomUUID();
    expect(await outcome(admin.installed, gateInputFor("testProjectRead", admin.cookies, { project: unknown }))).toBe("project_not_found");
    expect(await outcome(admin.installed, gateInputFor("testProjectChange", admin.cookies, { project: unknown, account: admin.accountId }))).toBe("project_not_found");
    expect(await outcome(admin.installed, gateInputFor("testPersonOnly", admin.cookies, { project: unknown, account: admin.accountId }))).toBe("project_not_found");
  });

  it("answers the actor as the session's account, its name read at the deciding step, and via null (D-8, criterion 8)", async () => {
    const { admin, editor, p } = cast;
    const before = await decided(admin.installed, gateInputFor("testProjectChange", editor.cookies, { project: p, account: editor.accountId }), TEST_CHANGE_ROUTES);
    expect(before).toMatchObject({ ok: true, admitted: { actor: { accountId: editor.accountId, name: "Eddie Editor", via: null } } });
    await runInDurableObject(admin.installed.stub, (_i, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET name = 'Eddie Renamed' WHERE id = ?`, editor.accountId));
    try {
      const after = await decided(admin.installed, gateInputFor("testProjectChange", editor.cookies, { project: p, account: editor.accountId }), TEST_CHANGE_ROUTES);
      expect(after).toMatchObject({ ok: true, admitted: { actor: { accountId: editor.accountId, name: "Eddie Renamed", via: null } } });
      if (after.ok) expect(Object.keys(after.admitted.actor)).toEqual(["accountId", "name", "via"]);
    } finally {
      await runInDurableObject(admin.installed.stub, (_i, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET name = 'Eddie Editor' WHERE id = ?`, editor.accountId));
    }
  });

  it("answers the presented session's hash, the installation's identifier and the session's reference (story 2.1)", async () => {
    const { admin, p } = cast;
    const decision = await decided(admin.installed, gateInputFor("testProjectRead", admin.cookies, { project: p }), ADMIT_ROUTES);
    const identifier = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.signIn.identifier());
    expect(decision).toMatchObject({ ok: true, admitted: { session: { identifier, tokenHash: expect.stringMatching(/^[0-9a-f]{64}$/) }, sessionRef: expect.stringMatching(/^[0-9a-f]{32}$/) } });
  });
});

describe("the gate's object half: no live session (deferred-intake row 21)", { timeout: 60_000 }, () => {
  it("refuses not_signed_in on every gated class without a session cookie, with an ended session and with an idle one", async () => {
    const { admin, p } = cast;
    const gates = (cookies: Record<string, string>, accountId: string) => [
      gateInputFor("testProjectRead", cookies, { project: p }),
      gateInputFor("projects", cookies),
      gateInputFor("testProjectChange", cookies, { project: p, account: accountId }),
      gateInputFor("testPersonOnly", cookies, { project: p, account: accountId }),
      gateInputFor("account", cookies),
      gateInputFor("invite", cookies, { account: accountId }),
      gateInputFor("projectCreate", cookies, { account: accountId }),
    ];
    for (const gate of gates({}, admin.accountId)) expect(await outcome(admin.installed, gate), `${gate.route}, no cookie`).toBe("not_signed_in");

    const ended = await signedIn(admin.installed.env, admin.email, GATE_PASSWORD);
    expect((await signOut(admin.installed.env, { cookies: ended })).status).toBe(200);
    for (const gate of gates(ended, admin.accountId)) expect(await outcome(admin.installed, gate), `${gate.route}, ended`).toBe("not_signed_in");

    // Idle past the limit: decided a day after the session's last use.
    const idleAt = Date.now() + IDLE_LIMIT_MS + 1_000;
    const idle = await decided(admin.installed, gateInputFor("testProjectRead", admin.cookies, { project: p }), ADMIT_ROUTES, idleAt);
    expect(idle).toEqual({ ok: false, code: "not_signed_in" });
  });

  it("refuses not_signed_in 30 days after sign-in, however recent the last use", async () => {
    const { admin, p } = cast;
    const session = await signedIn(admin.installed.env, admin.email, GATE_PASSWORD);
    const gate = gateInputFor("testProjectRead", session, { project: p });
    const caller = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.gate.identify(gate));
    const expiresAt = await runInDurableObject(admin.installed.stub, (_i, state) => {
      const row = state.storage.sql.exec<{ signed_in_at: number }>(`SELECT signed_in_at FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, caller.tokenHash).one();
      const at = row.signed_in_at + SESSION_MAX_AGE_MS;
      // Used a moment before the limit, so only the 30-day limit can refuse it.
      state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = ? WHERE token_hash = ?`, at - 1_000, caller.tokenHash);
      return at;
    });
    expect(await decided(admin.installed, gate, ADMIT_ROUTES, expiresAt - 1)).toMatchObject({ ok: true });
    expect(await decided(admin.installed, gate, ADMIT_ROUTES, expiresAt)).toEqual({ ok: false, code: "not_signed_in" });
  });

  it("tells an inactive account apart from no session: a live session of an inactive account is refused access_changed (story 1.9, D-2: a guard, since deactivation deletes the sessions)", async () => {
    const { admin, editor, p } = cast;
    await runInDurableObject(admin.installed.stub, (_i, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, editor.accountId));
    try {
      expect(await outcome(admin.installed, gateInputFor("testProjectRead", editor.cookies, { project: p }), ADMIT_ROUTES)).toBe("access_changed");
      for (const gate of [gateInputFor("projects", editor.cookies), gateInputFor("account", editor.cookies), gateInputFor("invite", editor.cookies, { account: editor.accountId })]) {
        expect(await outcome(admin.installed, gate), gate.route).toBe("access_changed");
      }
      // The gate's own read finds the session; `liveSessionAccount` (active accounts only) does not.
      const seen = await runInDurableObject(admin.installed.stub, async (instance: Installation, state) => {
        const caller = await instance.gate.identify(gateInputFor("testProjectRead", editor.cookies, { project: p }));
        const row = state.storage.sql
          .exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, caller.tokenHash)
          .one().n;
        return { stored: row, live: instance.signIn.liveSessionAccount(caller.tokenHash, Date.now()) };
      });
      expect(seen).toEqual({ stored: 1, live: null });
    } finally {
      await runInDurableObject(admin.installed.stub, (_i, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 1 WHERE id = ?`, editor.accountId));
    }
  });
});

describe("the gate's object half: the order of the refusals (D-3, D-7)", { timeout: 60_000 }, () => {
  it("decides the session before the page binding, and the page binding before the project and the role", async () => {
    const { admin, viewer, p } = cast;
    const unknown = crypto.randomUUID();
    // No session, another account and an unknown project: not signed in first.
    expect(await outcome(admin.installed, gateInputFor("testPersonOnly", {}, { project: unknown, account: "another-account" }))).toBe("not_signed_in");
    // A Viewer naming another account on an unknown project: the binding before the project.
    expect(await outcome(admin.installed, gateInputFor("testPersonOnly", viewer.cookies, { project: unknown, account: admin.accountId }))).toBe("account_changed");
    // A Viewer naming another account on P: the binding before the role.
    expect(await outcome(admin.installed, gateInputFor("testPersonOnly", viewer.cookies, { project: p, account: admin.accountId }))).toBe("account_changed");
    // A standard account naming another account on an administrator-only route: the binding before the role.
    expect(await outcome(admin.installed, gateInputFor("projectCreate", viewer.cookies, { account: admin.accountId }))).toBe("account_changed");
  });

  it("decides the project's existence before the membership: a non-member's change of an unknown project is project_not_found", async () => {
    const { admin, outsider } = cast;
    expect(await outcome(admin.installed, gateInputFor("testProjectChange", outsider.cookies, { project: crypto.randomUUID(), account: outsider.accountId }))).toBe("project_not_found");
  });

  it("decides a role change and a removal on the very next decision, holding nothing between requests (D-1)", async () => {
    const { admin, p } = cast;
    const member = await gateAccountOn(admin.installed, { email: "max@acme.test", name: "Max Member" });
    const change = () => outcome(admin.installed, gateInputFor("testProjectChange", member.cookies, { project: p, account: member.accountId }));
    const read = () => outcome(admin.installed, gateInputFor("testProjectRead", member.cookies, { project: p }));
    await insertMembership(admin.installed, { projectId: p, accountId: member.accountId, role: "editor" });
    expect(await change()).toBe("admitted");
    await insertMembership(admin.installed, { projectId: p, accountId: member.accountId, role: "viewer", version: 2 });
    expect(await change()).toBe("access_changed");
    expect(await read()).toBe("admitted");
    await insertMembership(admin.installed, { projectId: p, accountId: member.accountId, role: null, version: 3 });
    expect(await read()).toBe("project_not_found");
  });
});

describe("the gate's object half: what the operation accepts, and the presence checks (D-2)", { timeout: 60_000 }, () => {
  it("refuses internal_error for a route the operation does not accept, before the session", async () => {
    const { admin, p } = cast;
    // A weaker route's gate input given to an operation that serves a stronger one.
    expect(await outcome(admin.installed, gateInputFor("testProjectRead", admin.cookies, { project: p }), ["testProjectChange"])).toBe("internal_error");
    expect(await outcome(admin.installed, gateInputFor("testProjectRead", {}, { project: p }), ["testProjectChange"])).toBe("internal_error");
    expect(await outcome(admin.installed, gateInputFor("projects", admin.cookies), ADMIT_ROUTES)).toBe("internal_error");
  });

  it("refuses internal_error without a gate input, or for a route that is not gated or not served", async () => {
    const { admin } = cast;
    expect(await outcome(admin.installed, null, ADMIT_ROUTES)).toBe("internal_error");
    for (const route of ["session", "signIn", "testReviewerLink", "testUpdateSecret", "testUnclassified"]) {
      expect(await outcome(admin.installed, gateInputFor(route, admin.cookies), [route]), route).toBe("internal_error");
    }
    const unknown: GateInput = { route: "noSuchRoute", cookies: admin.cookies, project: null, account: null };
    expect(await outcome(admin.installed, unknown, ["noSuchRoute"])).toBe("internal_error");
  });

  it("refuses internal_error when the project or the page binding is present where the route declares none, or missing where it does", async () => {
    const { admin, p } = cast;
    const cases: [string, GateInput][] = [
      ["read with its project missing", gateInputFor("testProjectRead", admin.cookies)],
      ["change with its project missing", gateInputFor("testProjectChange", admin.cookies, { account: admin.accountId })],
      ["person only with its project missing", gateInputFor("testPersonOnly", admin.cookies, { account: admin.accountId })],
      ["person only with its binding missing", gateInputFor("testPersonOnly", admin.cookies, { project: p })],
      ["the list with a project", gateInputFor("projects", admin.cookies, { project: p })],
      ["a change with its binding missing (story 2.1)", gateInputFor("testProjectChange", admin.cookies, { project: p })],
      ["account with a binding", gateInputFor("account", admin.cookies, { account: admin.accountId })],
    ];
    for (const [what, gate] of cases) expect(await outcome(admin.installed, gate), what).toBe("internal_error");
  });
});

describe("the admit operation (story 1.8, D-2; deferred-intake rows 1, 6 and 11)", { timeout: 60_000 }, () => {
  /** Every table the gate reads or could write, as text. */
  const tables = (installed: Installed) =>
    runInDurableObject(installed.stub, (_i, state) =>
      JSON.stringify([PROJECT_MEMBERS_TABLE, PROJECTS_TABLE, SESSIONS_TABLE, USERS_TABLE].map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1, 2`).toArray())),
    );

  it("accepts exactly the gate's test routes but the draft change, which has an operation of its own (story 1.19, build 8)", () => {
    expect([...ADMIT_ROUTES]).toEqual(["testProjectRead", "testPersonOnly"]);
    expect([...TEST_CHANGE_ROUTES]).toEqual(["testProjectChange"]);
    for (const route of [...ADMIT_ROUTES, ...TEST_CHANGE_ROUTES]) expect(TEST_ROUTES![route].class).not.toBe("public");
  });

  it("also accepts the use ping, a person-only production route, and no other production route (story 1.8, spec 5)", async () => {
    expect([...ADMIT_PRODUCTION_ROUTES]).toEqual(["sessionUse"]);
    expect(ROUTES.sessionUse.class).toBe("personOnly");
    const { admin, viewer } = cast;
    const id = admin.installed.env.INSTALLATION.idFromName(INSTALLATION_NAME);
    const before = await tables(admin.installed);
    const ping = await callObject<Admitted>(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("sessionUse", viewer.cookies) });
    expect(ping).toMatchObject({ ok: true, value: { actor: { accountId: viewer.accountId, via: null }, membership: null, seesAllProjects: false } });
    const signedOut = await callObject(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("sessionUse", {}) });
    expect(signedOut).toMatchObject({ ok: false, status: 401, body: { error: { code: "not_signed_in" } } });
    // Another person-only production route, the account read, is not the ping's.
    const other = await callObject(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("account", viewer.cookies) });
    expect(other).toMatchObject({ ok: false, status: 500, body: { error: { code: "internal_error" } } });
    expect(await tables(admin.installed)).toBe(before);
  });

  it("answers the decision, and refuses as the gate refuses, writing nothing", async () => {
    const { admin, viewer, p } = cast;
    const id = admin.installed.env.INSTALLATION.idFromName(INSTALLATION_NAME);
    const before = await tables(admin.installed);
    const admitted = await callObject<Admitted>(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("testProjectRead", viewer.cookies, { project: p }) });
    expect(admitted).toMatchObject({ ok: true, value: { membership: "viewer", membershipRow: "viewer", actor: { accountId: viewer.accountId, via: null } } });
    const asAdministrator = await callObject<Admitted>(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("testProjectRead", admin.cookies, { project: p }) });
    expect(asAdministrator).toMatchObject({ ok: true, value: { membership: "editor", membershipRow: null, seesAllProjects: true } });
    const refused = await callObject(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("testPersonOnly", viewer.cookies, { project: p, account: viewer.accountId }) });
    expect(refused).toMatchObject({ ok: false, status: 403, body: { error: { code: "access_changed" } } });
    const change = await callObject(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("testProjectChange", admin.cookies, { project: p, account: admin.accountId }) });
    expect(change, "the draft change is not admit's").toMatchObject({ ok: false, status: 500, body: { error: { code: "internal_error" } } });
    const missing = await callObject(admin.installed.env.INSTALLATION, id, "admit", {});
    expect(missing).toMatchObject({ ok: false, status: 500, body: { error: { code: "internal_error" } } });
    const production = await callObject(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("project", admin.cookies, { project: p }) });
    expect(production).toMatchObject({ ok: false, body: { error: { code: "internal_error" } } });
    expect(await tables(admin.installed)).toBe(before);
  });

  it("is retried once after a bare reset, and writes nothing (rows 1 and 11)", async () => {
    let done = false;
    const resetOnce: Wrap = async (name, _init, send) => {
      const response = await send();
      if (name !== "admit" || done) return response;
      done = true;
      await response.arrayBuffer();
      throw Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
    };
    const admin = await gateAdministrator("admit-reset", resetOnce);
    const p = await projectCreatedBy(admin);
    const before = await tables(admin.installed);
    const id = admin.installed.env.INSTALLATION.idFromName(INSTALLATION_NAME);
    const admitted = await callObject<Admitted>(admin.installed.env.INSTALLATION, id, "admit", { gate: gateInputFor("testProjectRead", admin.cookies, { project: p }) }, { idempotent: true });
    expect(admitted).toMatchObject({ ok: true, value: { membership: "editor" } });
    expect(admin.installed.calls.get("admit")).toBe(2);
    expect(await tables(admin.installed)).toBe(before);
  });

  it("creates the membership table beside the projects table, with D-1's columns and the account index (row 6)", async () => {
    const { admin } = cast;
    const schema = await runInDurableObject(admin.installed.stub, (_i, state) => ({
      columns: state.storage.sql.exec<{ name: string; pk: number; notnull: number }>(`PRAGMA table_info(${PROJECT_MEMBERS_TABLE})`).toArray(),
      indexes: state.storage.sql.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ?`, PROJECT_MEMBERS_TABLE).toArray().map((row) => row.name),
      projects: state.storage.sql.exec(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`, PROJECTS_TABLE).toArray().length,
    }));
    expect(schema.columns.map((column) => column.name)).toEqual(["project_id", "account_id", "role", "version", "added_by", "added_by_name", "added_via", "added_at"]);
    expect(schema.columns.filter((column) => column.pk > 0).map((column) => column.name)).toEqual(["project_id", "account_id"]);
    expect(schema.columns.find((column) => column.name === "role")!.notnull).toBe(0);
    expect(schema.indexes).toContain(`${PROJECT_MEMBERS_TABLE}_account`);
    expect(schema.projects).toBe(1);
    await expect(
      runInDurableObject(admin.installed.stub, (_i, state) =>
        state.storage.sql.exec(
          `INSERT INTO ${PROJECT_MEMBERS_TABLE} (project_id, account_id, role, version, added_by, added_by_name, added_at) VALUES ('p', 'a', 'owner', 1, 'x', 'X', 0)`,
        ),
      ),
    ).rejects.toThrow(/CHECK/);
  });
});

describe("the gate in the source (D-2: one await, then one synchronous step)", () => {
  const raw = import.meta.glob<string>(["../server/installation/gate.ts", "../server/installation/Installation.ts"], { query: "?raw", import: "default", eager: true });
  /** The sources without their comments, which name awaits in prose. */
  const sources = Object.fromEntries(Object.entries(raw).map(([path, text]) => [path, text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")]));

  it("decide is synchronous, and identify's hash is the gate's only await", () => {
    const gate = sources["../server/installation/gate.ts"]!;
    const decide = gate.slice(gate.indexOf("  decide("), gate.indexOf("  private sessionAccount("));
    expect(decide.length).toBeGreaterThan(0);
    expect(decide).not.toMatch(/\bawait\b|\basync\b|\.then\(/);
    expect(gate.match(/\bawait\b/g)).toHaveLength(1);
  });

  it("admit reads the deciding clock and decides with no await after identifying the caller", () => {
    const installation = sources["../server/installation/Installation.ts"]!;
    const admit = installation.slice(installation.indexOf(`this.ops.set("admit"`), installation.indexOf(`this.ops.set("createInvitation"`));
    const afterIdentify = admit.slice(admit.indexOf("this.gate.identify("));
    expect(afterIdentify).toContain("this.gate.decide(");
    expect(afterIdentify.slice(afterIdentify.indexOf(";") + 1)).not.toMatch(/\bawait\b|\.then\(/);
  });

  it("declares the six test routes, and the record route's project field the gate reads", () => {
    expect(Object.keys(TEST_ROUTES!).sort()).toEqual(["testPersonOnly", "testProjectChange", "testProjectRead", "testReviewerLink", "testUnclassified", "testUpdateSecret"]);
    expect(ROUTES.project.projectField).toBe("id");
  });
});
