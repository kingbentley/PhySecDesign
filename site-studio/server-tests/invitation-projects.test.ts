import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES, ROUTE_LIST } from "../shared/routes";
import { INVITATION_PROJECTS_TABLE, INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  gateAccountOn,
  gateAdministrator,
  get,
  jarFrom,
  post,
  projectCreatedBy,
  refusalOf,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";

// Inviting with projects (story 1.10, spec 3; D-6, D-7, D-9, D-21). `invite` is bound to the page's
// account and takes optional projects, each with Editor or Viewer, stored in `invitation_projects`
// and turned into memberships in the accepting step, attributed to the inviter by the name stored
// when the invitation was sent (D-7, Kevin's). A deactivated account's email has its own refusal.
// Owns criteria 4 and 9; supports 8; deferred rows B3, B5, B6. Every value is made up for the test;
// the invitee's password is made at run time and never written down.

const INVITATION_PROJECTS = INVITATION_PROJECTS_TABLE;
const INVITE_PATH = ROUTES.invite.path;
const ACCEPT_PATH = ROUTES.acceptInvite.path;
const INVITEE = "robin.new@acme.test";

type Pick = { projectId: string; role: string };
type InviteOptions = { accountId?: string | null; email?: string; role?: string; projects?: Pick[] | undefined; cookies?: Record<string, string> };

function invite(who: GateBrowser, options: InviteOptions = {}) {
  const body: Record<string, unknown> = { email: options.email ?? INVITEE, name: "Robin New", role: options.role ?? "standard" };
  if (options.accountId !== null) body.accountId = options.accountId ?? who.accountId;
  if (options.projects !== undefined) body.projects = options.projects;
  return post(who.installed.env, INVITE_PATH, body, { cookies: options.cookies ?? who.cookies });
}

/** Invites and answers the link's secret, failing the test unless the reply is 200. */
async function invited(who: GateBrowser, options: InviteOptions = {}): Promise<string> {
  const response = await invite(who, options);
  expect(response.status, await response.clone().text()).toBe(200);
  const { link } = (await response.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}

/** A password made at run time: never written into a file or a log. */
function madePassword(): string {
  return `${crypto.randomUUID()} ${crypto.randomUUID()}`;
}

function accept(installed: Installed, secret: string) {
  return post(installed.env, ACCEPT_PATH, { secret, name: "Robin New", password: madePassword() });
}

/** Accepts and answers the new account's id, failing the test unless the reply is 200. */
async function accepted(installed: Installed, secret: string): Promise<string> {
  return (await acceptedWithCookies(installed, secret)).accountId;
}

async function acceptedWithCookies(installed: Installed, secret: string): Promise<{ accountId: string; cookies: Record<string, string> }> {
  const response = await accept(installed, secret);
  expect(response.status, await response.clone().text()).toBe(200);
  const cookies = jarFrom(response);
  await response.arrayBuffer();
  const [row] = await rows(installed, `SELECT id FROM ${USERS_TABLE} WHERE email = ?`, INVITEE);
  return { accountId: String(row!.id), cookies };
}

/** The status and refusal code (and field) of a reply, or its status when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; field?: string }> {
  if (response.status === 200) {
    await response.arrayBuffer();
    return { status: 200 };
  }
  const error = await refusalOf(response, []);
  return error.field === undefined ? { status: response.status, code: error.code } : { status: response.status, code: error.code, field: error.field };
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

async function versionOf(installed: Installed, accountId: string): Promise<number> {
  return Number((await rows(installed, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, accountId))[0]!.version);
}

/** The new account's memberships, by project. */
async function membershipsOf(installed: Installed, accountId: string) {
  return rows(
    installed,
    `SELECT project_id, role, version, added_by, added_by_name, added_via, added_at FROM ${PROJECT_MEMBERS_TABLE} WHERE account_id = ? ORDER BY project_id`,
    accountId,
  );
}

async function projectRows(installed: Installed) {
  return rows(installed, `SELECT invitation_hash, project_id, role FROM ${INVITATION_PROJECTS} ORDER BY invitation_hash, project_id`);
}

/** Everything a refused invite could touch, as text, to show it wrote nothing. */
async function snapshot(installed: Installed): Promise<string> {
  const out: Record<string, unknown> = {};
  for (const table of [USERS_TABLE, INVITATIONS_TABLE, INVITATION_PROJECTS, PROJECT_MEMBERS_TABLE]) {
    out[table] = await rows(installed, `SELECT * FROM ${table} ORDER BY 1, 2`);
  }
  return JSON.stringify(out);
}

/** An administrator and two projects, P1 and P2, on an installation of the test's own. */
async function scene(name: string) {
  const admin = await gateAdministrator(`invitation-projects-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const p1 = await projectCreatedBy(admin, "Head office");
  const p2 = await projectCreatedBy(admin, "Warehouse");
  return { admin, installed: admin.installed, p1, p2 };
}

const sorted = <T extends { project_id: unknown }>(picks: T[]): T[] => [...picks].sort((a, b) => String(a.project_id).localeCompare(String(b.project_id)));

describe("invite's declaration and the new refusal (D-6, D-9; wording.md)", () => {
  it("binds invite to the page's account, with wording.md's summary", () => {
    const route = ROUTE_LIST.find((candidate) => candidate.id === "invite");
    expect(route).toMatchObject({
      method: "POST",
      path: "/api/v1/invitations",
      class: "administratorOnly",
      bindsAccount: true,
      countsAsUse: true,
      summary:
        "Invites a person by email, name and role, with optional projects and a role in each that apply when the invitation is accepted, " +
        "for a signed-in administrator and the account the page shows; answers the link once, with its expiry. Replaces any earlier invitation for the email.",
    });
  });

  it("adds invitation_account_deactivated as wording.md gives it", () => {
    const refusals = REFUSALS as Record<string, { status: number; message: string }>;
    expect(refusals.invitation_account_deactivated).toEqual({
      status: 409,
      message: "That email belongs to a deactivated account. Reactivate it in Users instead.",
    });
  });
});

describe("inviting with projects, accepted (criterion 4; D-6, D-7)", { timeout: 600_000 }, () => {
  it("With projects: P1 Editor and P2 Viewer become two memberships, version 1, attributed to the inviter by the stored name; the project rows go", async () => {
    const { admin, installed, p1, p2 } = await scene("with");
    const secret = await invited(admin, { projects: [{ projectId: p1, role: "editor" }, { projectId: p2, role: "viewer" }] });
    expect(sorted((await projectRows(installed)) as { project_id: string; role: string }[]).map(({ project_id, role }) => ({ project_id, role }))).toEqual(
      sorted([{ project_id: p1, role: "editor" }, { project_id: p2, role: "viewer" }]),
    );
    const before = Date.now();
    const { accountId: robin, cookies } = await acceptedWithCookies(installed, secret);
    const after = Date.now();
    const memberships = await membershipsOf(installed, robin);
    expect(memberships.map(({ added_at: _at, ...row }) => row)).toEqual(
      sorted([
        { project_id: p1, role: "editor", version: 1, added_by: admin.accountId, added_by_name: "Ann Admin", added_via: null },
        { project_id: p2, role: "viewer", version: 1, added_by: admin.accountId, added_by_name: "Ann Admin", added_via: null },
      ]),
    );
    for (const row of memberships) {
      expect(Number(row.added_at)).toBeGreaterThanOrEqual(before);
      expect(Number(row.added_at)).toBeLessThanOrEqual(after);
    }
    expect(await projectRows(installed)).toEqual([]);
    // The new standard account's projects list shows both, with their roles (the list reads the rows).
    const list = await get(installed.env, ROUTES.projects.path, { cookies });
    expect(list.status, await list.clone().text()).toBe(200);
    const { projects } = (await list.json()) as { projects: { id: string; role: string }[] };
    expect(sorted(projects.map(({ id, role }) => ({ project_id: id, role })))).toEqual(sorted([{ project_id: p1, role: "editor" }, { project_id: p2, role: "viewer" }]));
  });

  it("Inviter renamed: the membership keeps the name stored when the invitation was sent", async () => {
    const { admin, installed, p1 } = await scene("renamed");
    const secret = await invited(admin, { projects: [{ projectId: p1, role: "viewer" }] });
    const renamed = await post(installed.env, ROUTES.accountName.path, { accountId: admin.accountId, name: "Ann Renamed" }, { cookies: admin.cookies });
    expect(renamed.status, await renamed.clone().text()).toBe(200);
    const robin = await accepted(installed, secret);
    expect((await membershipsOf(installed, robin)).map((row) => [row.added_by, row.added_by_name])).toEqual([[admin.accountId, "Ann Admin"]]);
  });

  it("Without projects: none, or an empty list, adds no membership and accepts as story 1.4", async () => {
    for (const [label, projects] of [["none", undefined], ["empty", []]] as const) {
      const { admin, installed } = await scene(`without-${label}`);
      const secret = await invited(admin, { projects: projects as Pick[] | undefined });
      expect(await projectRows(installed), label).toEqual([]);
      const robin = await accepted(installed, secret);
      expect(await membershipsOf(installed, robin), label).toEqual([]);
    }
  });

  it("records the inviter's stored way of acting (inviter_via) as the membership's added_via", async () => {
    const { admin, installed, p1 } = await scene("via");
    const secret = await invited(admin, { projects: [{ projectId: p1, role: "editor" }] });
    // No token exists before story 1.19, so the stored value is written directly.
    const via = JSON.stringify({ kind: "agent", tokenId: "made-up-token-id" });
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET inviter_via = ? WHERE email = ?`, via, INVITEE));
    const robin = await accepted(installed, secret);
    expect((await membershipsOf(installed, robin)).map((row) => [row.added_by, row.added_by_name, row.added_via])).toEqual([[admin.accountId, "Ann Admin", via]]);
  });

  it("Administrator role: an invited administrator's membership is written too", async () => {
    const { admin, installed, p1 } = await scene("administrator");
    const secret = await invited(admin, { role: "administrator", projects: [{ projectId: p1, role: "editor" }] });
    const robin = await accepted(installed, secret);
    expect((await membershipsOf(installed, robin)).map((row) => [row.project_id, row.role])).toEqual([[p1, "editor"]]);
    expect((await rows(installed, `SELECT role FROM ${USERS_TABLE} WHERE id = ?`, robin))[0]!.role).toBe("administrator");
  });

  it("Replaced: inviting the same email again with P3 only deletes the earlier invitation's project rows; accepting gives P3 only", async () => {
    const { admin, installed, p1, p2 } = await scene("replaced");
    const p3 = await projectCreatedBy(admin, "Annex");
    const first = await invited(admin, { projects: [{ projectId: p1, role: "editor" }, { projectId: p2, role: "viewer" }] });
    const second = await invited(admin, { projects: [{ projectId: p3, role: "viewer" }] });
    expect((await projectRows(installed)).map((row) => [row.project_id, row.role])).toEqual([[p3, "viewer"]]);
    expect(await answer(await accept(installed, first))).toEqual({ status: 410, code: "invitation_unusable" });
    const robin = await accepted(installed, second);
    expect((await membershipsOf(installed, robin)).map((row) => [row.project_id, row.role])).toEqual([[p3, "viewer"]]);
  });

  it("Project gone at accept: a project removed before accepting adds no membership for it; acceptance succeeds", async () => {
    const { admin, installed, p1, p2 } = await scene("gone");
    const secret = await invited(admin, { projects: [{ projectId: p1, role: "editor" }, { projectId: p2, role: "viewer" }] });
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`DELETE FROM ${PROJECTS_TABLE} WHERE id = ?`, p2));
    const robin = await accepted(installed, secret);
    expect((await membershipsOf(installed, robin)).map((row) => [row.project_id, row.role])).toEqual([[p1, "editor"]]);
    expect(await projectRows(installed)).toEqual([]);
  });

  it("Cancelled: the sender demoted, the link refused invitation_cancelled (story 1.11, D-8), no membership; the cancelled invitation keeps its project rows", async () => {
    const { admin, installed, p1 } = await scene("cancelled");
    const other = await gateAccountOn(installed, { email: "olga@acme.test", name: "Olga Admin", role: "administrator" });
    const secret = await invited(admin, { projects: [{ projectId: p1, role: "editor" }] });
    const version = await versionOf(installed, admin.accountId);
    const demoted = await post(
      installed.env,
      ROUTES.accountRole.path,
      { accountId: other.accountId, userId: admin.accountId, role: "standard", version },
      { cookies: other.cookies },
    );
    expect(demoted.status, await demoted.clone().text()).toBe(200);
    const members = await rows(installed, `SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY 1, 2`);
    expect(await answer(await accept(installed, secret))).toEqual({ status: 410, code: "invitation_cancelled" });
    expect(await rows(installed, `SELECT 1 FROM ${USERS_TABLE} WHERE email = ?`, INVITEE)).toEqual([]);
    expect(await rows(installed, `SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY 1, 2`)).toEqual(members);
    expect((await projectRows(installed)).map((row) => [row.project_id, row.role])).toEqual([[p1, "editor"]]);
  });
});

describe("refused invites write nothing (criteria 4, 8, 9; deferred rows B3, B5)", { timeout: 600_000 }, () => {
  it("Repeated / too many: P1 twice, or 201 projects, is invalid_input naming projects", async () => {
    const { admin, installed, p1 } = await scene("repeated");
    const before = await snapshot(installed);
    expect(await answer(await invite(admin, { projects: [{ projectId: p1, role: "editor" }, { projectId: p1, role: "viewer" }] }))).toEqual({
      status: 400,
      code: "invalid_input",
      field: "projects",
    });
    const many = Array.from({ length: 201 }, () => ({ projectId: crypto.randomUUID(), role: "viewer" }));
    expect(await answer(await invite(admin, { projects: many }))).toEqual({ status: 400, code: "invalid_input", field: "projects" });
    expect(await snapshot(installed)).toBe(before);
  });

  it("allows 200 projects, the limit, when each exists", async () => {
    const { admin, installed } = await scene("limit");
    const ids: string[] = [];
    await runInDurableObject(installed.stub, (_instance, state) => {
      for (let n = 0; n < 200; n += 1) {
        const id = crypto.randomUUID();
        ids.push(id);
        state.storage.sql.exec(
          `INSERT INTO ${PROJECTS_TABLE} (id, name, created_by, created_by_name, created_via, created_at) VALUES (?, ?, ?, 'Ann Admin', NULL, ?)`,
          id,
          `Site ${n}`,
          admin.accountId,
          Date.now(),
        );
      }
    });
    await invited(admin, { projects: ids.map((projectId) => ({ projectId, role: "viewer" })) });
    expect((await projectRows(installed)).length).toBe(200);
  });

  it("refuses a role other than Editor or Viewer, and a malformed project id, invalid_input", async () => {
    const { admin, installed, p1 } = await scene("malformed");
    const before = await snapshot(installed);
    for (const projects of [[{ projectId: p1, role: "administrator" }], [{ projectId: "not-an-id", role: "editor" }], [{ projectId: p1 }]]) {
      const reply = await answer(await invite(admin, { projects: projects as Pick[] }));
      expect(reply, JSON.stringify(projects)).toMatchObject({ status: 400, code: "invalid_input" });
    }
    expect(await snapshot(installed)).toBe(before);
  });

  it("Unknown project: an id no project has is project_not_found naming projects", async () => {
    const { admin, installed, p1 } = await scene("unknown");
    const before = await snapshot(installed);
    expect(await answer(await invite(admin, { projects: [{ projectId: p1, role: "editor" }, { projectId: crypto.randomUUID(), role: "viewer" }] }))).toEqual({
      status: 404,
      code: "project_not_found",
      field: "projects",
    });
    expect(await snapshot(installed)).toBe(before);
  });

  it("Deactivated email: a deactivated account's email is invitation_account_deactivated naming email; an active one's stays invitation_email_taken", async () => {
    const { admin, installed, p1 } = await scene("deactivated");
    const dave = await gateAccountOn(installed, { email: "dave@acme.test", name: "Dave Gone" });
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Here" });
    const version = await versionOf(installed, dave.accountId);
    const gone = await post(installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: dave.accountId, version }, { cookies: admin.cookies });
    expect(gone.status, await gone.clone().text()).toBe(200);
    const before = await snapshot(installed);
    for (const projects of [undefined, [{ projectId: p1, role: "editor" }]]) {
      expect(await answer(await invite(admin, { email: "  DAVE@acme.test ", projects }))).toEqual({ status: 409, code: "invitation_account_deactivated", field: "email" });
      expect(await answer(await invite(admin, { email: tess.email, projects }))).toEqual({ status: 409, code: "invitation_email_taken", field: "email" });
    }
    // The email is checked before the projects: an unknown project with a taken email names the email.
    expect(await answer(await invite(admin, { email: dave.email, projects: [{ projectId: crypto.randomUUID(), role: "editor" }] }))).toEqual({
      status: 409,
      code: "invitation_account_deactivated",
      field: "email",
    });
    expect(await snapshot(installed)).toBe(before);
  });

  it("Binding: another page's accountId is account_changed; none is invalid_input naming accountId", async () => {
    const { admin, installed, p1 } = await scene("binding");
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Here" });
    const before = await snapshot(installed);
    const projects = [{ projectId: p1, role: "editor" }];
    expect(await answer(await invite(admin, { accountId: tess.accountId, projects }))).toEqual({ status: 409, code: "account_changed" });
    expect(await answer(await invite(admin, { accountId: null, projects }))).toEqual({ status: 400, code: "invalid_input", field: "accountId" });
    expect(await snapshot(installed)).toBe(before);
  });

  it("Standard user: inviting with projects is administrator_only", async () => {
    const { installed, p1 } = await scene("standard");
    const tess = await gateAccountOn(installed, { email: "tess@acme.test", name: "Tess Here" });
    const before = await snapshot(installed);
    expect(await answer(await invite(tess, { projects: [{ projectId: p1, role: "editor" }] }))).toEqual({ status: 403, code: "administrator_only" });
    expect(await snapshot(installed)).toBe(before);
  });
});

describe("the project rows' life (D-6, D-21) and the Users read's count (spec 1's note 2)", { timeout: 600_000 }, () => {
  it("the live-invitations list counts each invitation's projects", async () => {
    const { admin, installed, p1, p2 } = await scene("count");
    await invited(admin, { projects: [{ projectId: p1, role: "editor" }, { projectId: p2, role: "viewer" }] });
    await invited(admin, { email: "sam.new@acme.test" });
    const response = await get(installed.env, ROUTES.accounts.path, { cookies: admin.cookies });
    expect(response.status, await response.clone().text()).toBe(200);
    const { invitations } = (await response.json()) as { invitations: { email: string; projectCount: number }[] };
    expect(invitations.map(({ email, projectCount }) => [email, projectCount])).toEqual([
      [INVITEE, 2],
      ["sam.new@acme.test", 0],
    ]);
  });

  it("the count leaves out a project removed since the invite, as acceptance does", async () => {
    const { admin, installed, p1, p2 } = await scene("count-gone");
    await invited(admin, { projects: [{ projectId: p1, role: "editor" }, { projectId: p2, role: "viewer" }] });
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`DELETE FROM ${PROJECTS_TABLE} WHERE id = ?`, p2));
    const response = await get(installed.env, ROUTES.accounts.path, { cookies: admin.cookies });
    expect(response.status, await response.clone().text()).toBe(200);
    const { invitations } = (await response.json()) as { invitations: { email: string; projectCount: number }[] };
    expect(invitations.map(({ email, projectCount }) => [email, projectCount])).toEqual([[INVITEE, 1]]);
  });

  it("pruning an expired invitation deletes its project rows with it", async () => {
    const { admin, installed, p1 } = await scene("prune");
    await invited(admin, { projects: [{ projectId: p1, role: "editor" }] });
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET expires_at = ? WHERE email = ?`, Date.now() - 1, INVITEE));
    await invited(admin, { email: "sam.new@acme.test", projects: [{ projectId: p1, role: "viewer" }] });
    expect(await rows(installed, `SELECT email FROM ${INVITATIONS_TABLE}`)).toEqual([{ email: "sam.new@acme.test" }]);
    expect((await projectRows(installed)).map((row) => [row.project_id, row.role])).toEqual([[p1, "viewer"]]);
  });
});
