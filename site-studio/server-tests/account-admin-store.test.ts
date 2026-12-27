import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { callObject } from "../server/objects/call";
import { OperationRefusal } from "../server/objects/ObjectBase";
import { INSTALLATION_NAME } from "../server/env";
import { ACCOUNT_ADMIN_ROUTES, type Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { gateAccountOn, gateAdministrator, gateInputFor, type GateBrowser, type Installed } from "./signin-helpers";

// The account administration operations in the installation object on their own (story 1.9, spec 1;
// D-3, D-4, D-5, D-12): the route each accepts, the decision and the work in one synchronous step,
// `users.version` created with the table (deferred row B4), and the last-administrator rule counted
// in SQL in that step, CA-23 included (supporting criteria 11, 12 and 13 for the demotion). The
// behaviour through the routes is `account-admin-routes.test.ts`'s. Every value is made up for the test.

function userRows(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${USERS_TABLE} ORDER BY id`).toArray()));
}

function stateOf(installed: Installed, id: string) {
  return runInDurableObject(
    installed.stub,
    (_instance, state) => state.storage.sql.exec<{ role: string; active: number; version: number }>(`SELECT role, active, version FROM ${USERS_TABLE} WHERE id = ?`, id).toArray()[0] ?? null,
  );
}

function setInactive(installed: Installed, id: string) {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, id));
}

function activeAdministrators(installed: Installed): Promise<number> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${USERS_TABLE} WHERE role = 'administrator' AND active = 1`).one().n);
}

function call(who: GateBrowser, operation: string, input: unknown) {
  const id = who.installed.env.INSTALLATION.idFromName(INSTALLATION_NAME);
  return callObject(who.installed.env.INSTALLATION, id, operation, input);
}

/** `changeAccountRole`'s input for `who`'s session and page, acting on `userId`. */
function roleInput(who: GateBrowser, userId: string, role: "administrator" | "standard", version: number) {
  return { gate: gateInputFor("accountRole", who.cookies, { account: who.accountId }), userId, role, version };
}

/** `deactivateAccount`'s or `reactivateAccount`'s input for `who`'s session and page, acting on `userId`. */
function stateInput(route: "accountDeactivate" | "accountReactivate", who: GateBrowser, userId: string, version: number) {
  return { gate: gateInputFor(route, who.cookies, { account: who.accountId }), userId, version };
}

describe("the account administration operations (story 1.9, D-4)", { timeout: 120_000 }, () => {
  it("each accepts only its own route, and refuses another route's gate input or none internal_error, writing nothing", async () => {
    expect(ACCOUNT_ADMIN_ROUTES).toEqual({
      listAccounts: ["accounts"],
      // Story 1.10, spec 1 (D-2).
      accountDetail: ["accountDetail"],
      changeAccountRole: ["accountRole"],
      deactivateAccount: ["accountDeactivate"],
      reactivateAccount: ["accountReactivate"],
      // Story 1.10, spec 2 (D-10, D-11, D-16).
      renameAccount: ["accountRename"],
      changeAccountEmail: ["accountEmail"],
      signAccountOut: ["accountSignOut"],
      // Story 1.11, spec 1 (D-2, D-10).
      issueResetLink: ["accountResetLink"],
      cancelResetLink: ["accountResetLinkCancel"],
      // Story 1.11, spec 3 (D-13, D-15).
      resetAccountTwoStep: ["accountTwoStepReset"],
      requireAccountTwoStep: ["accountTwoStepRequire"],
      // Story 1.19, build 4b.
      revokeAccountToken: ["accountTokenRevoke"],
    });
    const admin = await gateAdministrator("account-admin-store-routes");
    const person = await gateAccountOn(admin.installed, { email: "pat@acme.test", name: "Pat Person" });
    const gateFor = (route: string) => gateInputFor(route, admin.cookies, { account: ROUTES[route as keyof typeof ROUTES]?.bindsAccount ? admin.accountId : null });
    const extras: Record<keyof typeof ACCOUNT_ADMIN_ROUTES, Record<string, unknown>> = {
      listAccounts: {},
      accountDetail: { userId: person.accountId },
      changeAccountRole: { userId: person.accountId, role: "administrator", version: 1 },
      deactivateAccount: { userId: person.accountId, version: 1 },
      reactivateAccount: { userId: person.accountId, version: 1 },
      renameAccount: { userId: person.accountId, name: "Pat Renamed", version: 1 },
      changeAccountEmail: { userId: person.accountId, email: "pat.new@acme.test", version: 1 },
      signAccountOut: { userId: person.accountId },
      issueResetLink: { userId: person.accountId },
      cancelResetLink: { linkId: "A".repeat(22) },
      resetAccountTwoStep: { userId: person.accountId },
      requireAccountTwoStep: { userId: person.accountId, required: true, version: 1 },
      revokeAccountToken: { userId: person.accountId, tokenId: crypto.randomUUID() },
    };
    const before = await userRows(admin.installed);
    // Each other's route, project-less gated routes of other operations, a route that declares a
    // project (the helper's gate refuses its project-less gate input), and the gate's own test route.
    const others = [...Object.values(ACCOUNT_ADMIN_ROUTES).flat(), "projects", "accountName", "invite", "project", "projectMemberRole", "testPersonOnly"];
    for (const [operation, accepted] of Object.entries(ACCOUNT_ADMIN_ROUTES)) {
      const extra = extras[operation as keyof typeof ACCOUNT_ADMIN_ROUTES];
      for (const route of others.filter((candidate) => !(accepted as readonly string[]).includes(candidate))) {
        expect(await call(admin, operation, { gate: gateFor(route), ...extra }), `${operation} with ${route}`).toMatchObject({
          ok: false,
          status: 500,
          body: { error: { code: "internal_error" } },
        });
      }
      expect(await call(admin, operation, { ...extra }), `${operation} without a gate input`).toMatchObject({ ok: false, body: { error: { code: "internal_error" } } });
    }
    expect(await userRows(admin.installed)).toBe(before);
    // Its own route admits it.
    expect(await call(admin, "changeAccountRole", { gate: gateFor("accountRole"), ...extras.changeAccountRole })).toMatchObject({
      ok: true,
      value: { id: person.accountId, role: "administrator", version: 2 },
    });
    expect(await call(admin, "listAccounts", { gate: gateFor("accounts") })).toMatchObject({ ok: true });
    expect(await call(admin, "accountDetail", { gate: gateFor("accountDetail"), ...extras.accountDetail })).toMatchObject({ ok: true, value: { id: person.accountId } });
    // Story 1.10, spec 2: the three changes, each through its own route, at the version the role change left.
    expect(await call(admin, "renameAccount", { gate: gateFor("accountRename"), ...extras.renameAccount, version: 2 })).toMatchObject({
      ok: true,
      value: { id: person.accountId, name: "Pat Renamed", version: 3 },
    });
    expect(await call(admin, "changeAccountEmail", { gate: gateFor("accountEmail"), ...extras.changeAccountEmail, version: 3 })).toMatchObject({
      ok: true,
      value: { id: person.accountId, email: "pat.new@acme.test", version: 4 },
    });
    expect(await call(admin, "signAccountOut", { gate: gateFor("accountSignOut"), ...extras.signAccountOut })).toMatchObject({
      ok: true,
      value: { id: person.accountId, version: 4 },
    });
  });

  it("users.version is created with the users table, NOT NULL with 1 for a new account (deferred row B4)", async () => {
    const admin = await gateAdministrator("account-admin-store-column");
    const columns = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ name: string; type: string; notnull: number; dflt_value: string | null }>(`PRAGMA table_info(${USERS_TABLE})`).toArray(),
    );
    expect(columns.find((column) => column.name === "version")).toMatchObject({ type: "INTEGER", notnull: 1, dflt_value: "1" });
    expect(await stateOf(admin.installed, admin.accountId)).toMatchObject({ version: 1 });
  });
});

describe("the last-administrator rule in the store (story 1.9, D-5; CA-23)", { timeout: 300_000 }, () => {
  it("counts only active accounts with the administrator role: an inactive administrator and an unaccepted administrator invitation do not count", async () => {
    const admin = await gateAdministrator("account-admin-store-ca23");
    const dee = await gateAccountOn(admin.installed, { email: "dee@acme.test", name: "Dee Inactive", role: "administrator" });
    await setInactive(admin.installed, dee.accountId);
    const invited = await call(admin, "createInvitation", { email: "ivy@acme.test", name: "Ivy Invited", role: "administrator", gate: gateInputFor("invite", admin.cookies, { account: admin.accountId }) });
    expect(invited.ok).toBe(true);
    const invitations = () => runInDurableObject(admin.installed.stub, (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${INVITATIONS_TABLE}`).toArray()));
    const before = { users: await userRows(admin.installed), invitations: await invitations() };

    expect(await call(admin, "changeAccountRole", roleInput(admin, admin.accountId, "standard", 1))).toMatchObject({
      ok: false,
      status: 409,
      body: { error: { code: "last_administrator" } },
    });
    expect({ users: await userRows(admin.installed), invitations: await invitations() }).toEqual(before);

    // The inactive administrator's role may change; it raises the version and the account stays inactive.
    expect(await call(admin, "changeAccountRole", roleInput(admin, dee.accountId, "standard", 1))).toMatchObject({
      ok: true,
      value: { id: dee.accountId, role: "standard", active: false, version: 2 },
    });
    expect(await stateOf(admin.installed, dee.accountId)).toEqual({ role: "standard", active: 0, version: 2 });
    // Promoted back while inactive, it still does not count.
    expect(await call(admin, "changeAccountRole", roleInput(admin, dee.accountId, "administrator", 2))).toMatchObject({ ok: true, value: { version: 3 } });
    expect(await call(admin, "changeAccountRole", roleInput(admin, admin.accountId, "standard", 1))).toMatchObject({ ok: false, body: { error: { code: "last_administrator" } } });
    expect(await activeAdministrators(admin.installed)).toBe(1);
  });

  it("checks the account, then the version, then the rule: account_not_found, then user_changed (an inactive or last administrator included), then last_administrator", async () => {
    const admin = await gateAdministrator("account-admin-store-order");
    expect(await call(admin, "changeAccountRole", roleInput(admin, crypto.randomUUID(), "standard", 1))).toMatchObject({ ok: false, body: { error: { code: "account_not_found" } } });
    // The last administrator at a stale version: the version is checked first.
    expect(await call(admin, "changeAccountRole", roleInput(admin, admin.accountId, "standard", 2))).toMatchObject({ ok: false, body: { error: { code: "user_changed" } } });
    expect(await call(admin, "changeAccountRole", roleInput(admin, admin.accountId, "standard", 1))).toMatchObject({ ok: false, body: { error: { code: "last_administrator" } } });
  });

  // Story 1.9, spec 2 (review finding V1): deactivation refuses in the role change's order.
  it("checks a deactivation's account, then its version, then the rule: account_not_found, then user_changed for the last administrator at a stale version, then last_administrator", async () => {
    const admin = await gateAdministrator("account-admin-store-deactivate-order");
    const deactivate = (userId: string, version: number) => call(admin, "deactivateAccount", stateInput("accountDeactivate", admin, userId, version));
    const before = await userRows(admin.installed);
    expect(await deactivate(crypto.randomUUID(), 1)).toMatchObject({ ok: false, body: { error: { code: "account_not_found" } } });
    expect(await deactivate(admin.accountId, 2)).toMatchObject({ ok: false, body: { error: { code: "user_changed" } } });
    expect(await deactivate(admin.accountId, 1)).toMatchObject({ ok: false, body: { error: { code: "last_administrator" } } });
    expect(await userRows(admin.installed)).toBe(before);
  });

  it("decides two self-demotions held together at the gate's await one after the other: exactly one succeeds, the other is last_administrator", async () => {
    const admin = await gateAdministrator("account-admin-store-hold");
    const bea = await gateAccountOn(admin.installed, { email: "bea@acme.test", name: "Bea Boss", role: "administrator" });
    // Both operations are started in one turn of the object, so each runs up to the gate's only
    // await (`identify`) before either decides: a count read before that await would see the other
    // administrator in both, and both would succeed.
    const outcomes = await runInDurableObject(admin.installed.stub, async (instance: Installation) => {
      const run = (who: GateBrowser) => instance.ops.get("changeAccountRole")!.run(roleInput(who, who.accountId, "standard", 1));
      const settled = await Promise.allSettled([run(admin), run(bea)]);
      return settled.map((result) => (result.status === "fulfilled" ? "ok" : result.reason instanceof OperationRefusal ? result.reason.code : String(result.reason)));
    });
    expect([...outcomes].sort()).toEqual(["last_administrator", "ok"]);
    expect(await activeAdministrators(admin.installed)).toBe(1);
  });
  // Story 1.9, spec 2: the same hold for deactivation (D-5). A count read before the gate's await
  // would see the other administrator in both, and both deactivations would succeed.
  it("decides two self-deactivations held together at the gate's await one after the other: exactly one succeeds, the other is last_administrator", async () => {
    const admin = await gateAdministrator("account-admin-store-hold-deactivate");
    const bea = await gateAccountOn(admin.installed, { email: "bea@acme.test", name: "Bea Boss", role: "administrator" });
    const outcomes = await runInDurableObject(admin.installed.stub, async (instance: Installation) => {
      const run = (who: GateBrowser) => instance.ops.get("deactivateAccount")!.run(stateInput("accountDeactivate", who, who.accountId, 1));
      const settled = await Promise.allSettled([run(admin), run(bea)]);
      return settled.map((result) => (result.status === "fulfilled" ? "ok" : result.reason instanceof OperationRefusal ? result.reason.code : String(result.reason)));
    });
    expect([...outcomes].sort()).toEqual(["last_administrator", "ok"]);
    expect(await activeAdministrators(admin.installed)).toBe(1);
  });

  it("decides D-5's first deactivation pair held together the same way: one succeeds, the other is refused with that order's code (access_changed or last_administrator)", async () => {
    const admin = await gateAdministrator("account-admin-store-hold-pair");
    const bea = await gateAccountOn(admin.installed, { email: "bea@acme.test", name: "Bea Boss", role: "administrator" });
    const outcomes = await runInDurableObject(admin.installed.stub, async (instance: Installation) => {
      const run = (userId: string) => instance.ops.get("deactivateAccount")!.run(stateInput("accountDeactivate", admin, userId, 1));
      const settled = await Promise.allSettled([run(admin.accountId), run(bea.accountId)]);
      return settled.map((result) => (result.status === "fulfilled" ? "ok" : result.reason instanceof OperationRefusal ? result.reason.code : String(result.reason)));
    });
    expect([
      ["ok", "access_changed"],
      ["last_administrator", "ok"],
    ]).toContainEqual(outcomes);
    expect(await activeAdministrators(admin.installed)).toBe(1);
  });
});

describe("the account administration operations in the source (D-5: one await, then one synchronous step)", () => {
  const raw = import.meta.glob<string>(["../server/installation/Installation.ts", "../server/installation/accountAdminStore.ts"], { query: "?raw", import: "default", eager: true });
  // Line endings made one, so the test reads the same on a checkout with CRLF endings.
  const strip = (text: string) => text.replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  const source = strip(raw["../server/installation/Installation.ts"]!);
  const store = strip(raw["../server/installation/accountAdminStore.ts"]!);

  it("each operation decides through the project-less gated helper with its own routes, and the helper decides and works inside one transactionSync with no await after identifying", () => {
    for (const operation of Object.keys(ACCOUNT_ADMIN_ROUTES)) {
      const start = source.indexOf(`this.ops.set("${operation}"`);
      expect(start, operation).toBeGreaterThan(0);
      const body = source.slice(start, source.indexOf("this.ops.set(", start + 1));
      expect(body, operation).toContain(`this.gatedWithoutProject(input.gate, ACCOUNT_ADMIN_ROUTES.${operation},`);
      expect(body, operation).not.toMatch(/\bawait\b|\.then\(/);
    }
    const helper = source.slice(source.indexOf("private async gatedWithoutProject<"));
    const afterIdentify = helper.slice(helper.indexOf("this.gate.identify("));
    const helperEnd = afterIdentify.indexOf("\n  }\n");
    expect(afterIdentify.slice(afterIdentify.indexOf(";") + 1, helperEnd)).not.toMatch(/\bawait\b|\.then\(/);
    const step = afterIdentify.slice(afterIdentify.indexOf("transactionSync("));
    expect(step.indexOf("this.gate.decide(")).toBeGreaterThan(0);
    expect(step.indexOf("this.gate.decide(")).toBeLessThan(step.indexOf("work("));
  });

  it("the store has no await, and writes the rule in SQL: the role literal appears only inside its SQL text (D-12)", () => {
    expect(store).not.toMatch(/\bawait\b|\basync\b|\.then\(/);
    expect(store).toMatch(/role = 'administrator' AND active = 1/);
    expect(store).not.toMatch(/["`](?:administrator|standard)["`]/);
  });
});
