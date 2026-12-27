import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { TEST_ROUTES } from "../shared/testRoutes";
import { requestContext } from "../server/api/router";
import { sessionCookieName } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import {
  gateAccountOn,
  gateAdministrator,
  get,
  insertMembership,
  ORIGIN,
  post,
  projectCreatedBy,
  refusalOf,
  signedIn,
  signOut,
  GATE_PASSWORD,
  type GateBrowser,
  operationIdAt,
} from "./signin-helpers";

// The access gate through the router (story 1.8, spec 2; D-2, D-3, D-6, D-7, D-8, D-9): the six test
// routes, which exist only in the test build. The gate's matrix for each caller on the read, change
// and person-only routes (criteria 5, 13, 16), the actor from the session (criteria 8, 17), the page
// binding (deferred-intake rows 52, 62, 71), the unclassified route (criterion 10), the reviewer-link
// and update-secret classes (row 29) and the gate input built by the router. Every value is made up.

const routes = TEST_ROUTES!;
const READ_PATH = routes.testProjectRead.path;
const CHANGE_PATH = routes.testProjectChange.path;
const PERSON_PATH = routes.testPersonOnly.path;

interface Cast {
  admin: GateBrowser;
  /** An administrator who is a Viewer member of P. */
  adminViewer: GateBrowser;
  editor: GateBrowser;
  viewer: GateBrowser;
  /** An Editor of Q, not a member of P. */
  outsider: GateBrowser;
  p: string;
  q: string;
}

let cast: Cast;

beforeAll(async () => {
  const admin = await gateAdministrator("routes");
  const { installed } = admin;
  const adminViewer = await gateAccountOn(installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
  const editor = await gateAccountOn(installed, { email: "eddie@acme.test", name: "Eddie Editor" });
  const viewer = await gateAccountOn(installed, { email: "vera@acme.test", name: "Vera Viewer" });
  const outsider = await gateAccountOn(installed, { email: "olga@acme.test", name: "Olga Outsider" });
  const p = await projectCreatedBy(admin, "Head office");
  const q = await projectCreatedBy(admin, "Warehouse");
  await insertMembership(installed, { projectId: p, accountId: adminViewer.accountId, role: "viewer" });
  await insertMembership(installed, { projectId: p, accountId: editor.accountId, role: "editor" });
  await insertMembership(installed, { projectId: p, accountId: viewer.accountId, role: "viewer" });
  await insertMembership(installed, { projectId: q, accountId: outsider.accountId, role: "editor" });
  cast = { admin, adminViewer, editor, viewer, outsider, p, q };
}, 120_000);

afterEach(() => {
  vi.restoreAllMocks();
});

function read(who: GateBrowser, projectId: string, cookies = who.cookies) {
  return get(who.installed.env, `${READ_PATH}?projectId=${encodeURIComponent(projectId)}`, { cookies });
}

function change(who: GateBrowser, projectId: string, extra: Record<string, unknown> = {}, cookies = who.cookies) {
  return post(who.installed.env, CHANGE_PATH, { accountId: who.accountId, projectId, operationId: operationIdAt(), ...extra }, { cookies });
}

function personOnly(who: GateBrowser, projectId: string, accountId = who.accountId, cookies = who.cookies) {
  return post(who.installed.env, PERSON_PATH, { accountId, projectId }, { cookies });
}

/** The status and refusal code of a reply, or its status and body when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; body?: Record<string, unknown> }> {
  if (response.status === 200) return { status: 200, body: (await response.json()) as Record<string, unknown> };
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

/** The actors of the changes the change route has made, in order, from its table (the test build alone has it). */
function recordedActors(who: GateBrowser) {
  return runInDurableObject(who.installed.stub, (instance: Installation) => instance.testActors.map((actor) => ({ ...actor })));
}

describe("the gate's matrix on the test routes (story 1.8, criteria 5, 13 and 16)", { timeout: 120_000 }, () => {
  it("an administrator who is not a member: read as Editor with no row, change and person only admitted", async () => {
    const { admin, p } = cast;
    expect(await answer(await read(admin, p))).toEqual({
      status: 200,
      body: { actor: { accountId: admin.accountId, name: "Dana Admin", via: null }, role: "administrator", membership: "editor" },
    });
    expect((await answer(await change(admin, p))).status).toBe(200);
    expect((await answer(await personOnly(admin, p))).status).toBe(200);
  });

  it("an administrator who is a Viewer member: still an Editor everywhere (the stored row stays viewer: gate.test.ts)", async () => {
    const { adminViewer, p } = cast;
    expect(await answer(await read(adminViewer, p))).toMatchObject({ status: 200, body: { role: "administrator", membership: "editor" } });
    expect((await answer(await change(adminViewer, p))).status).toBe(200);
    expect((await answer(await personOnly(adminViewer, p))).status).toBe(200);
  });

  it("an Editor of P: read as Editor, change and person only admitted", async () => {
    const { editor, p } = cast;
    expect(await answer(await read(editor, p))).toMatchObject({ status: 200, body: { role: "standard", membership: "editor" } });
    expect(await answer(await change(editor, p))).toEqual({ status: 200, body: { actor: { accountId: editor.accountId, name: "Eddie Editor", via: null } } });
    expect(await answer(await personOnly(editor, p))).toEqual({ status: 200, body: { actor: { accountId: editor.accountId, name: "Eddie Editor", via: null } } });
  });

  it("a Viewer of P: read as Viewer; a change and a person-only change refused access_changed 403", async () => {
    const { viewer, p } = cast;
    expect(await answer(await read(viewer, p))).toMatchObject({ status: 200, body: { role: "standard", membership: "viewer" } });
    expect(await answer(await change(viewer, p))).toEqual({ status: 403, code: "access_changed" });
    expect(await answer(await personOnly(viewer, p))).toEqual({ status: 403, code: "access_changed" });
  });

  it("a non-member (an Editor of Q): a read project_not_found 404; a change and a person-only change access_changed", async () => {
    const { outsider, p, q } = cast;
    expect(await answer(await read(outsider, p))).toEqual({ status: 404, code: "project_not_found" });
    expect(await answer(await change(outsider, p))).toEqual({ status: 403, code: "access_changed" });
    expect(await answer(await personOnly(outsider, p))).toEqual({ status: 403, code: "access_changed" });
    // Their own project answers.
    expect((await answer(await change(outsider, q))).status).toBe(200);
  });

  it("an absent or ended session: not_signed_in 401 on each (deferred-intake row 21)", async () => {
    const { admin, p } = cast;
    const ended = await signedIn(admin.installed.env, admin.email, GATE_PASSWORD);
    expect((await signOut(admin.installed.env, { cookies: ended })).status).toBe(200);
    for (const [what, cookies] of [
      ["absent", {}],
      ["ended", ended],
    ] as const) {
      expect(await answer(await read(admin, p, cookies)), what).toEqual({ status: 401, code: "not_signed_in" });
      expect(await answer(await change(admin, p, {}, cookies)), what).toEqual({ status: 401, code: "not_signed_in" });
      expect(await answer(await personOnly(admin, p, admin.accountId, cookies)), what).toEqual({ status: 401, code: "not_signed_in" });
    }
  });

  it("a deactivated caller (story 1.9, criterion 9; D-2): an Editor of P and an administrator, refused access_changed 403 on the read, the change and person only, and on the accounts read", async () => {
    const { admin, p } = cast;
    const dot = await gateAccountOn(admin.installed, { email: "dot@acme.test", name: "Dot Deactivated", role: "administrator" });
    await insertMembership(admin.installed, { projectId: p, accountId: dot.accountId, role: "editor" });
    expect((await answer(await change(dot, p))).status).toBe(200);
    const deactivated = await post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: dot.accountId, version: 1 }, { cookies: admin.cookies });
    expect(deactivated.status).toBe(200);
    const refused = { status: 403, code: "access_changed" };
    expect(await answer(await read(dot, p)), "read").toEqual(refused);
    expect(await answer(await change(dot, p)), "change").toEqual(refused);
    expect(await answer(await personOnly(dot, p)), "person only").toEqual(refused);
    expect(await answer(await get(admin.installed.env, ROUTES.accounts.path, { cookies: dot.cookies })), "accounts").toEqual(refused);
    // Nothing was recorded for the refused change.
    expect((await recordedActors(dot)).filter((actor) => actor.accountId === dot.accountId)).toHaveLength(1);
  });

  it("an administrator naming an unknown project: project_not_found on each", async () => {
    const { admin } = cast;
    const unknown = crypto.randomUUID();
    expect(await answer(await read(admin, unknown))).toEqual({ status: 404, code: "project_not_found" });
    expect(await answer(await change(admin, unknown))).toEqual({ status: 404, code: "project_not_found" });
    expect(await answer(await personOnly(admin, unknown))).toEqual({ status: 404, code: "project_not_found" });
  });

  it("answers access_changed and not_signed_in with different codes, statuses and wording (criterion 16)", async () => {
    const { viewer, p } = cast;
    const refusedChange = await refusalOf(await change(viewer, p), []);
    const signedOut = await refusalOf(await change(viewer, p, {}, {}), []);
    expect(refusedChange).toEqual({ code: "access_changed", message: "Your access does not allow this, or it has changed. Nothing was changed." });
    expect(signedOut).toEqual({ code: "not_signed_in", message: "Sign in to do this." });
    expect(REFUSALS.access_changed.status).toBe(403);
    expect(REFUSALS.not_signed_in.status).toBe(401);
  });

  it("decides a role change and a removal on the very next request", async () => {
    const { admin, p } = cast;
    const member = await gateAccountOn(admin.installed, { email: "max@acme.test", name: "Max Member" });
    await insertMembership(admin.installed, { projectId: p, accountId: member.accountId, role: "editor" });
    expect((await change(member, p)).status).toBe(200);
    await insertMembership(admin.installed, { projectId: p, accountId: member.accountId, role: "viewer", version: 2 });
    expect(await answer(await change(member, p))).toEqual({ status: 403, code: "access_changed" });
    await insertMembership(admin.installed, { projectId: p, accountId: member.accountId, role: null, version: 3 });
    expect(await answer(await read(member, p))).toEqual({ status: 404, code: "project_not_found" });
    expect(await answer(await change(member, p))).toEqual({ status: 403, code: "access_changed" });
  });
});

describe("the actor (story 1.8, D-8; criteria 8 and 17)", { timeout: 60_000 }, () => {
  it("records and answers the session's account when the body names another actor, with the stored name and via null", async () => {
    const { editor, admin, p } = cast;
    const before = (await recordedActors(editor)).length;
    const response = await change(editor, p, { actor: { accountId: admin.accountId, name: "Someone else" } });
    const expected = { accountId: editor.accountId, name: "Eddie Editor", via: null };
    expect(await answer(response)).toEqual({ status: 200, body: { actor: expected } });
    const recorded = await recordedActors(editor);
    expect(recorded.slice(before)).toEqual([expected]);
  });

  it("names the actor by its name at the time: after a rename through My account, the next change shows the new name", async () => {
    const { p } = cast;
    const renamer = await gateAccountOn(cast.admin.installed, { email: "rene@acme.test", name: "Rene Before" });
    await insertMembership(renamer.installed, { projectId: p, accountId: renamer.accountId, role: "editor" });
    expect(await answer(await change(renamer, p))).toMatchObject({ body: { actor: { name: "Rene Before" } } });
    const renamed = await post(renamer.installed.env, ROUTES.accountName.path, { accountId: renamer.accountId, name: "Rene After" }, { cookies: renamer.cookies });
    expect(renamed.status, await renamed.clone().text()).toBe(200);
    const before = (await recordedActors(renamer)).length;
    expect(await answer(await change(renamer, p))).toEqual({ status: 200, body: { actor: { accountId: renamer.accountId, name: "Rene After", via: null } } });
    expect((await recordedActors(renamer)).slice(before)).toEqual([{ accountId: renamer.accountId, name: "Rene After", via: null }]);
  });

  it("records nothing for a refused change", async () => {
    const { viewer, p } = cast;
    const before = (await recordedActors(viewer)).length;
    expect((await change(viewer, p, { actor: { accountId: viewer.accountId, name: "Vera" } })).status).toBe(403);
    expect((await recordedActors(viewer)).length).toBe(before);
  });
});

describe("the page binding, decided by the gate (D-9; deferred-intake rows 52, 62 and 71)", { timeout: 60_000 }, () => {
  it("refuses account_changed when the page shows another account, before the project and the role", async () => {
    const { editor, viewer, admin, p } = cast;
    expect(await answer(await personOnly(editor, p, admin.accountId))).toEqual({ status: 409, code: "account_changed" });
    expect(await answer(await personOnly(viewer, p, admin.accountId))).toEqual({ status: 409, code: "account_changed" });
    expect(await answer(await personOnly(viewer, crypto.randomUUID(), admin.accountId))).toEqual({ status: 409, code: "account_changed" });
    // An absent session is not signed in before the binding.
    expect(await answer(await personOnly(viewer, p, admin.accountId, {}))).toEqual({ status: 401, code: "not_signed_in" });
  });
});

describe("the router's class check (story 1.8, D-2, D-7; criterion 10, deferred-intake row 29)", { timeout: 60_000 }, () => {
  it("refuses the unclassified test route internal_error, logs one line naming it, and does not run its handler", async () => {
    const { admin } = cast;
    const logged: string[] = [];
    vi.spyOn(console, "error").mockImplementation((line: unknown) => void logged.push(String(line)));
    const calls = admin.installed.calls.get("admit") ?? 0;
    const response = await post(admin.installed.env, routes.testUnclassified.path, {}, { cookies: admin.cookies });
    expect(await answer(response)).toEqual({ status: 500, code: "internal_error" });
    expect(logged).toEqual([JSON.stringify({ event: "route_without_class", route: "testUnclassified" })]);
    expect(admin.installed.calls.get("admit") ?? 0).toBe(calls);
    expect(Object.hasOwn(routes.testUnclassified, "class")).toBe(false);
  });

  it("refuses it before the origin rule and the input: from another site, with a malformed body", async () => {
    const { admin } = cast;
    const logged: string[] = [];
    vi.spyOn(console, "error").mockImplementation((line: unknown) => void logged.push(String(line)));
    const calls = admin.installed.calls.get("admit") ?? 0;
    const response = await post(admin.installed.env, routes.testUnclassified.path, { unexpected: true }, { origin: "https://elsewhere.acme.test" });
    expect(await answer(response)).toEqual({ status: 500, code: "internal_error" });
    expect(logged).toEqual([JSON.stringify({ event: "route_without_class", route: "testUnclassified" })]);
    expect(admin.installed.calls.get("admit") ?? 0).toBe(calls);
  });

  it("refuses the reviewer-link route not_available and the update-secret route not_found, for an administrator, without running either handler", async () => {
    const { admin } = cast;
    const calls = admin.installed.calls.get("admit") ?? 0;
    const reviewer = await get(admin.installed.env, routes.testReviewerLink.path, { cookies: admin.cookies });
    expect(await answer(reviewer)).toEqual({ status: 404, code: "not_available" });
    const secret = await post(admin.installed.env, routes.testUpdateSecret.path, {}, { cookies: admin.cookies });
    expect(await answer(secret)).toEqual({ status: 404, code: "not_found" });
    expect(admin.installed.calls.get("admit") ?? 0).toBe(calls);
  });

  it("refuses a change POST from another origin origin_refused, before its input is read", async () => {
    const { editor, p } = cast;
    const calls = editor.installed.calls.get("testChange") ?? 0;
    const response = await post(editor.installed.env, CHANGE_PATH, { projectId: p }, { cookies: editor.cookies, origin: "https://elsewhere.acme.test" });
    expect(await answer(response)).toEqual({ status: 403, code: "origin_refused" });
    const noHeader = await post(editor.installed.env, CHANGE_PATH, { projectId: p }, { cookies: editor.cookies, header: null });
    expect(await answer(noHeader)).toEqual({ status: 403, code: "origin_refused" });
    expect(editor.installed.calls.get("testChange") ?? 0).toBe(calls);
  });

  it("refuses a malformed project id invalid_input, naming the field, before the gate", async () => {
    const { editor } = cast;
    const calls = editor.installed.calls.get("testChange") ?? 0;
    const response = await change(editor, "not-a-project-id");
    expect(response.status).toBe(400);
    expect(await refusalOf(response, ["not-a-project-id"])).toMatchObject({ code: "invalid_input", field: "projectId" });
    expect(editor.installed.calls.get("testChange") ?? 0).toBe(calls);
  });
});

describe("the gate input, built by the router (D-2)", () => {
  const sessionCookie = sessionCookieName("a".repeat(32));
  const request = new Request(`${ORIGIN}/`, { headers: { cookie: `${sessionCookie}=session-value; other=2` } });
  const url = new URL(request.url);

  it("passes a gated route only the session-prefixed cookies", () => {
    expect(requestContext(request, url, routes.testProjectRead, {}).cookies).toEqual({ [sessionCookie]: "session-value" });
  });

  it("names the route the router found, the session-prefixed cookies, and the declared project and binding values", () => {
    const projectId = crypto.randomUUID();
    const context = requestContext(request, url, routes.testPersonOnly, { accountId: "page-account", projectId, actor: "ignored" });
    expect(context.gate).toEqual({ route: "testPersonOnly", cookies: context.cookies, project: projectId, account: "page-account" });
    expect(requestContext(request, url, routes.testProjectRead, { projectId, accountId: "not-declared" }).gate).toEqual({
      route: "testProjectRead",
      cookies: context.cookies,
      project: projectId,
      account: null,
    });
    expect(requestContext(request, url, ROUTES.projects, {}).gate).toMatchObject({ route: "projects", project: null, account: null });
  });

  it("gives a public route, a reviewer-link and an update-secret route no gate input", () => {
    for (const route of [ROUTES.session, ROUTES.signIn, routes.testReviewerLink, routes.testUpdateSecret, routes.testUnclassified]) {
      expect(requestContext(request, url, route, {}).gate, route.id).toBeNull();
    }
  });
});
