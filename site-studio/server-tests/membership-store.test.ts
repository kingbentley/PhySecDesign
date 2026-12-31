import { env, runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { callObject } from "../server/objects/call";
import { INSTALLATION_NAME } from "../server/env";
import { MEMBERSHIP_ROUTES, type Installation } from "../server/installation/Installation";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { gateAccountOn, gateAdministrator, gateInputFor, post, projectCreatedBy, type GateBrowser, type Installed } from "./signin-helpers";

// The membership operations in the installation object on their own (story 1.8, spec 3; D-1, D-2,
// D-10, D-12): the route each accepts, the decision and the work in one synchronous step, and
// criterion 18 (members live only in the installation object, whose operations include none on the
// restore path). The behaviour through the routes is `membership-routes.test.ts`'s. Every value is
// made up for the test.

function memberRows(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY 1, 2`).toArray()));
}

let admin: GateBrowser;
let person: GateBrowser;
let p: string;

beforeAll(async () => {
  admin = await gateAdministrator("membership-store");
  person = await gateAccountOn(admin.installed, { email: "pat@acme.test", name: "Pat Person" });
  p = await projectCreatedBy(admin);
}, 120_000);

describe("the membership operations (story 1.8, D-2, D-10)", { timeout: 120_000 }, () => {
  it("each accepts only its own route, and refuses another route's gate input or none internal_error, writing nothing", async () => {
    expect(MEMBERSHIP_ROUTES).toEqual({
      projectMembers: ["projectMembers"],
      addProjectMember: ["projectMemberAdd"],
      changeProjectMemberRole: ["projectMemberRole"],
      removeProjectMember: ["projectMemberRemove"],
    });
    const id = admin.installed.env.INSTALLATION.idFromName(INSTALLATION_NAME);
    const call = (operation: string, input: unknown) => callObject(admin.installed.env.INSTALLATION, id, operation, input);
    const gateFor = (route: string) =>
      gateInputFor(route, admin.cookies, { project: p, account: ROUTES[route as keyof typeof ROUTES]?.bindsAccount ? admin.accountId : null });
    const extras: Record<keyof typeof MEMBERSHIP_ROUTES, Record<string, unknown>> = {
      projectMembers: {},
      addProjectMember: { memberId: person.accountId, role: "viewer" },
      changeProjectMemberRole: { memberId: person.accountId, role: "editor", version: 1 },
      removeProjectMember: { memberId: person.accountId, version: 1 },
    };
    const before = await memberRows(admin.installed);
    // Each other gated route with a project, and the gate's own test route.
    const others = [...Object.values(MEMBERSHIP_ROUTES).flat(), "project", "testProjectRead"];
    for (const [operation, accepted] of Object.entries(MEMBERSHIP_ROUTES)) {
      const extra = extras[operation as keyof typeof MEMBERSHIP_ROUTES];
      for (const route of others.filter((candidate) => !(accepted as readonly string[]).includes(candidate))) {
        const refused = await call(operation, { gate: gateFor(route), ...extra });
        expect(refused, `${operation} with ${route}`).toMatchObject({ ok: false, status: 500, body: { error: { code: "internal_error" } } });
      }
      expect(await call(operation, { ...extra }), `${operation} without a gate input`).toMatchObject({ ok: false, body: { error: { code: "internal_error" } } });
    }
    expect(await memberRows(admin.installed)).toBe(before);
    // Its own route admits it.
    expect(await call("addProjectMember", { gate: gateFor("projectMemberAdd"), ...extras.addProjectMember })).toMatchObject({ ok: true, value: { version: 1 } });
  });

  it("works for the gate's actor: the adder is the session's account and its name, whatever account the input names as the member", async () => {
    const id = admin.installed.env.INSTALLATION.idFromName(INSTALLATION_NAME);
    const project = await projectCreatedBy(admin, "Actor");
    const added = await callObject(admin.installed.env.INSTALLATION, id, "addProjectMember", {
      gate: gateInputFor("projectMemberAdd", admin.cookies, { project, account: admin.accountId }),
      memberId: person.accountId,
      role: "editor",
    });
    expect(added).toMatchObject({ ok: true, value: { accountId: person.accountId, role: "editor", version: 1 } });
    const row = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec(`SELECT added_by, added_by_name, added_via FROM ${PROJECT_MEMBERS_TABLE} WHERE project_id = ?`, project).toArray(),
    );
    expect(row).toEqual([{ added_by: admin.accountId, added_by_name: "Dana Admin", added_via: null }]);
  });
});

describe("a deactivated account's membership (story 1.9, spec 3; D-7, deferred row A4)", { timeout: 300_000 }, () => {
  it("refuses adding an inactive account account_deactivated, after account_not_found and before member_exists, writing nothing; a role change and a removal of an inactive member succeed", async () => {
    const { installed } = admin;
    const id = installed.env.INSTALLATION.idFromName(INSTALLATION_NAME);
    const call = (operation: string, input: Record<string, unknown>) => callObject(installed.env.INSTALLATION, id, operation, input);
    const q = await projectCreatedBy(admin, "Deactivated members");
    // The members read binds no account; the three changes bind the page's.
    const gate = (route: string) => gateInputFor(route, admin.cookies, { project: q, account: route === "projectMembers" ? null : admin.accountId });
    const deactivate = async (userId: string) => {
      const response = await post(installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId, version: 1 }, { cookies: admin.cookies });
      expect(response.status, await response.clone().text()).toBe(200);
    };
    // Mel is a Viewer of Q, then deactivated; Dee was never a member, and is deactivated.
    const mel = await gateAccountOn(installed, { email: "mel@acme.test", name: "Mel Member" });
    const dee = await gateAccountOn(installed, { email: "dee@acme.test", name: "Dee Deactivated" });
    expect(await call("addProjectMember", { gate: gate("projectMemberAdd"), memberId: mel.accountId, role: "viewer" })).toMatchObject({ ok: true, value: { version: 1 } });
    await deactivate(mel.accountId);
    await deactivate(dee.accountId);

    const before = await memberRows(installed);
    const add = (memberId: string) => call("addProjectMember", { gate: gate("projectMemberAdd"), memberId, role: "editor" });
    expect(await add(crypto.randomUUID())).toMatchObject({ ok: false, status: 404, body: { error: { code: "account_not_found" } } });
    expect(await add(dee.accountId)).toMatchObject({ ok: false, status: 409, body: { error: { code: "account_deactivated" } } });
    // Mel's row has a role, so the add would be member_exists for an active account: the inactive check comes first.
    expect(await add(mel.accountId)).toMatchObject({ ok: false, status: 409, body: { error: { code: "account_deactivated" } } });
    expect(await memberRows(installed)).toBe(before);

    // The read lists Mel, inactive, with her row as it was.
    expect(await call("projectMembers", { gate: gate("projectMembers") })).toMatchObject({
      ok: true,
      value: { members: [{ accountId: mel.accountId, name: "Mel Member", role: "viewer", version: 1, active: false }] },
    });
    // A role change and a removal work whatever the account's state.
    expect(await call("changeProjectMemberRole", { gate: gate("projectMemberRole"), memberId: mel.accountId, role: "editor", version: 1 })).toMatchObject({
      ok: true,
      value: { accountId: mel.accountId, role: "editor", version: 2 },
    });
    expect(await call("removeProjectMember", { gate: gate("projectMemberRemove"), memberId: mel.accountId, version: 2 })).toMatchObject({ ok: true });
    // A removed row of an inactive account is not added again either.
    const removed = await memberRows(installed);
    expect(await add(mel.accountId)).toMatchObject({ ok: false, status: 409, body: { error: { code: "account_deactivated" } } });
    expect(await memberRows(installed)).toBe(removed);
  });
});

describe("restore (story 1.8, criterion 18; D-12, standing rule 9)", { timeout: 120_000 }, () => {
  it("members live only in the installation object, whose operations include none on the restore path, and only the three changes write them", async () => {
    const operations = await runInDurableObject(admin.installed.stub, (instance: Installation) => [...instance.ops.keys()]);
    for (const operation of Object.keys(MEMBERSHIP_ROUTES)) expect(operations, operation).toContain(operation);
    expect(operations.some((operation) => /restore|revision/i.test(operation))).toBe(false);
    // Project rooms, where revisions will live, hold no membership table, and their one operation reads
    // (story 2.1). This looks at a room of a made-up name: it shows what the room class has, not any
    // particular project's room (as setup-store.test.ts does).
    const room = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(`membership-store:${p}`));
    const roomState = await runInDurableObject(room as unknown as DurableObjectStub<Installation>, (instance: Installation, state) => ({
      operations: [...instance.ops.keys()],
      members: state.storage.sql.exec(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`, PROJECT_MEMBERS_TABLE).toArray().length,
    }));
    expect(roomState).toEqual({ operations: ["readProject", "readNews", "changeItems"], members: 0 });
    // Which operations write the table is pinned by the operation sweeps (signin-store, invitation-store
    // and two-step-store): addProjectMember, changeProjectMemberRole and removeProjectMember only.
  });
});

describe("the membership operations in the source (D-2: one await, then one synchronous step)", () => {
  const raw = import.meta.glob<string>(["../server/installation/Installation.ts"], { query: "?raw", import: "default", eager: true });
  const source = raw["../server/installation/Installation.ts"]!.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

  it("each operation decides through `gated` with its own routes, and `gated` decides and works inside one transactionSync with no await after identifying", () => {
    for (const operation of Object.keys(MEMBERSHIP_ROUTES)) {
      const start = source.indexOf(`this.ops.set("${operation}"`);
      expect(start, operation).toBeGreaterThan(0);
      const body = source.slice(start, source.indexOf("this.ops.set(", start + 1));
      expect(body, operation).toContain(`this.gated(input.gate, MEMBERSHIP_ROUTES.${operation},`);
      expect(body, operation).not.toMatch(/\bawait\b|\.then\(/);
    }
    const gated = source.slice(source.indexOf("private async gated<"));
    const afterIdentify = gated.slice(gated.indexOf("this.gate.identify("));
    expect(afterIdentify.slice(afterIdentify.indexOf(";") + 1)).not.toMatch(/\bawait\b|\.then\(/);
    const step = afterIdentify.slice(afterIdentify.indexOf("transactionSync("));
    expect(step.indexOf("this.gate.decide(")).toBeGreaterThan(0);
    expect(step.indexOf("this.gate.decide(")).toBeLessThan(step.indexOf("work("));
  });
});
