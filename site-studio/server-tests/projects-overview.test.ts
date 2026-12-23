import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { allProjectsReply, PROJECTS_READ_LIMIT, projectsReply } from "../shared/projects";
import { ROUTES } from "../shared/routes";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  gateAccountOn,
  gateAdministrator,
  get,
  insertMembership,
  insertProjectRow,
  post,
  projectCreatedBy,
  refusalOf,
  signOut,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";
import { bearer, send, setAgentAccess, tokenOf, type Seed } from "./token-helpers";

// The administrator's read of every project (story 1.12, spec 1; D-2, D-9, D-13): `allProjects`
// through the router, answering each project's identifier, name, creation time and member count,
// sorted as story 1.7's list (name by the collator, then creation time, then identifier), cut to
// PROJECTS_READ_LIMIT after the sort, with `projectsTruncated`. Supports criteria 2, 3 and 5. Since
// story 2.1 each project carries its active work scope and last activity, here and in the projects
// list, which is cut the same way. Every value is made up for the test.

const ALL_PATH = ROUTES.allProjects.path;
const T0 = Date.UTC(2026, 11, 6, 9, 0, 0);
const SECOND = 1000;

interface Read {
  projects: { id: string; name: string; createdAt: string; memberCount: number; scope: { name: string; state: string }; lastActivityAt: string }[];
  projectsTruncated: boolean;
}

/** The status and refusal code of a reply, or its status and body when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; body?: unknown }> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

function readAll(who: GateBrowser, cookies = who.cookies) {
  return get(who.installed.env, ALL_PATH, { cookies });
}

async function allOf(who: GateBrowser): Promise<Read> {
  const read = await answer(await readAll(who));
  expect(read.status, JSON.stringify(read)).toBe(200);
  expect(allProjectsReply.safeParse(read.body).success).toBe(true);
  return read.body as Read;
}

/** Writes project rows directly, each with the given id, name and creation time (no route makes 2,001). */
function insertProjects(installed: Installed, rows: { id: string; name: string; createdAt: number }[]) {
  return runInDurableObject(installed.stub, (_instance, state) => {
    for (const row of rows) insertProjectRow(state.storage.sql, row);
  });
}

/** A row in the users table that never signs in: its password columns hold no hash of anything. */
function seedPerson(installed: Installed, row: { id: string; email: string; name: string; active?: 0 | 1 }) {
  return runInDurableObject(installed.stub, (_instance, state) =>
    void state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, 'standard', ?, 'none', 1, 1, 1, 32, 'none', 'none', ?)`,
      row.id,
      row.email,
      row.name,
      row.active ?? 1,
      new Date().toISOString(),
    ),
  );
}

/** The first work scope each inserted row holds. */
const INITIAL = { name: "Initial design", state: "in_progress" };

/** A lower-case UUID ending in the given number, so tests choose the identifier order. */
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("every project (supporting criterion 2; D-2)", { timeout: 300_000 }, () => {
  it("answers every project with exactly its id, name, ISO creation time and member count, sorted by name with the collator, then creation time, then id", async () => {
    const admin = await gateAdministrator("all-projects:sorted");
    // "A" and "a" are equal by the collator and were made at the same time, so the id decides; "B"
    // and "b" are equal by name, so the creation time decides.
    await insertProjects(admin.installed, [
      { id: uuid(4), name: "b", createdAt: T0 },
      { id: uuid(2), name: "A", createdAt: T0 + SECOND },
      { id: uuid(1), name: "a", createdAt: T0 + SECOND },
      { id: uuid(3), name: "B", createdAt: T0 - SECOND },
    ]);
    const read = await allOf(admin);
    expect(Object.keys(read).sort()).toEqual(["projects", "projectsTruncated"]);
    for (const project of read.projects) expect(Object.keys(project).sort()).toEqual(["createdAt", "id", "lastActivityAt", "memberCount", "name", "scope"]);
    expect(read).toEqual({
      projects: [
        { id: uuid(1), name: "a", createdAt: new Date(T0 + SECOND).toISOString(), memberCount: 0, scope: INITIAL, lastActivityAt: new Date(T0 + SECOND).toISOString() },
        { id: uuid(2), name: "A", createdAt: new Date(T0 + SECOND).toISOString(), memberCount: 0, scope: INITIAL, lastActivityAt: new Date(T0 + SECOND).toISOString() },
        { id: uuid(3), name: "B", createdAt: new Date(T0 - SECOND).toISOString(), memberCount: 0, scope: INITIAL, lastActivityAt: new Date(T0 - SECOND).toISOString() },
        { id: uuid(4), name: "b", createdAt: new Date(T0).toISOString(), memberCount: 0, scope: INITIAL, lastActivityAt: new Date(T0).toISOString() },
      ],
      projectsTruncated: false,
    });
  });

  it("answers no project as an empty list, not truncated", async () => {
    const admin = await gateAdministrator("all-projects:none");
    expect(await allOf(admin)).toEqual({ projects: [], projectsTruncated: false });
  });

  it("writes nothing and records no use (a GET)", async () => {
    const admin = await gateAdministrator("all-projects:writes-nothing");
    await insertProjects(admin.installed, [{ id: uuid(1), name: "Harbour", createdAt: T0 }]);
    const snapshot = () =>
      runInDurableObject(admin.installed.stub, (_instance, state) =>
        JSON.stringify(
          state.storage.sql
            .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' ORDER BY name`)
            .toArray()
            .map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}" ORDER BY 1`).toArray()]),
        ),
      );
    const before = await snapshot();
    expect((await allOf(admin)).projects).toHaveLength(1);
    expect(await snapshot()).toBe(before);
  });
});

describe("member counts (supporting criteria 2 and 3; D-2, D-9, D-13)", { timeout: 300_000 }, () => {
  it("counts every membership row with a role, a deactivated member and an administrator member included, and not a removed member's row", async () => {
    const admin = await gateAdministrator("all-projects:counts");
    const { installed } = admin;
    await insertProjects(installed, [
      { id: uuid(1), name: "Counted", createdAt: T0 },
      { id: uuid(2), name: "Empty", createdAt: T0 },
      { id: uuid(3), name: "Only removed", createdAt: T0 },
    ]);
    await seedPerson(installed, { id: "ed", email: "ed@acme.test", name: "Ed Editor" });
    await seedPerson(installed, { id: "vi", email: "vi@acme.test", name: "Vi Viewer" });
    await seedPerson(installed, { id: "rem", email: "rem@acme.test", name: "Rem Removed" });
    await seedPerson(installed, { id: "dee", email: "dee@acme.test", name: "Dee Deactivated", active: 0 });
    await insertMembership(installed, { projectId: uuid(1), accountId: "ed", role: "editor" });
    await insertMembership(installed, { projectId: uuid(1), accountId: "vi", role: "viewer" });
    await insertMembership(installed, { projectId: uuid(1), accountId: "rem", role: null, version: 2 });
    await insertMembership(installed, { projectId: uuid(1), accountId: "dee", role: "editor" });
    await insertMembership(installed, { projectId: uuid(1), accountId: admin.accountId, role: "viewer" });
    await insertMembership(installed, { projectId: uuid(3), accountId: "rem", role: null, version: 2 });

    const read = await allOf(admin);
    expect(read.projects.map((project) => [project.name, project.memberCount])).toEqual([
      ["Counted", 4],
      ["Empty", 0],
      ["Only removed", 0],
    ]);
  });
});

describe("the cap (supporting criterion 2; D-2)", { timeout: 600_000 }, () => {
  it("answers the first 2,000 projects by sortProjects, cut after the sort, and says more exist", async () => {
    expect(PROJECTS_READ_LIMIT).toBe(2000);
    const admin = await gateAdministrator("all-projects:cap");
    const number = (n: number) => String(n).padStart(4, "0");
    // 2,001 projects, written in the reverse of their order, so a cut in storage order keeps the
    // wrong ones. "Ébène" sorts first by the collator, but last by SQLite's NOCASE, so a cut made in
    // SQL by name would drop it.
    const rows = [
      { id: uuid(9999), name: "Ébène", createdAt: T0 },
      ...Array.from({ length: PROJECTS_READ_LIMIT }, (_, index) => ({ id: uuid(index + 1), name: `Project ${number(index + 1)}`, createdAt: T0 })),
    ];
    await insertProjects(admin.installed, [...rows].reverse());

    const read = await allOf(admin);
    expect(read.projectsTruncated).toBe(true);
    expect(read.projects).toHaveLength(PROJECTS_READ_LIMIT);
    expect(read.projects[0]).toMatchObject({ id: uuid(9999), name: "Ébène" });
    expect(read.projects.at(-1)).toMatchObject({ name: "Project 1999" });
    expect(read.projects.find((project) => project.name === "Project 2000")).toBeUndefined();
    expect(read.projects.map((project) => project.name)).toEqual(rows.slice(0, PROJECTS_READ_LIMIT).map((row) => row.name));

    // With exactly 2,000, nothing is cut.
    await runInDurableObject(admin.installed.stub, (_instance, state) => void state.storage.sql.exec(`DELETE FROM ${PROJECTS_TABLE} WHERE id = ?`, uuid(9999)));
    const full = await allOf(admin);
    expect(full.projects).toHaveLength(PROJECTS_READ_LIMIT);
    expect(full.projectsTruncated).toBe(false);
  });
});

describe("the projects list and this read together (story 2.1: E01-REQ-05 to 08)", { timeout: 600_000 }, () => {
  const listOf = async (who: GateBrowser) => {
    const response = await get(who.installed.env, ROUTES.projects.path, { cookies: who.cookies });
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(projectsReply.safeParse(body).success).toBe(true);
    return body as { projects: { id: string; name: string; createdAt: string; scope: unknown; lastActivityAt: string }[]; projectsTruncated: boolean };
  };

  it("both answer each project's own scope name, state and last activity, which is its creation time while nothing was saved", async () => {
    const admin = await gateAdministrator("lists:scopes");
    const first = await projectCreatedBy(admin, "Harbour");
    const second = await projectCreatedBy(admin, "Quay", "Cable renewal");
    const member = await gateAccountOn(admin.installed, { email: "vi@acme.test", name: "Vi Viewer" });
    await insertMembership(admin.installed, { projectId: second, accountId: member.accountId, role: "viewer" });

    const shown = (rows: { id: string; createdAt: string; scope: unknown; lastActivityAt: string }[]) => rows.map(({ id, scope, lastActivityAt }) => ({ id, scope, lastActivityAt }));
    const all = await allOf(admin);
    const list = await listOf(admin);
    expect(all.projects.map(({ id, scope }) => ({ id, scope }))).toEqual([
      { id: first, scope: { name: "Initial design", state: "in_progress" } },
      { id: second, scope: { name: "Cable renewal", state: "in_progress" } },
    ]);
    for (const project of all.projects) expect(project.lastActivityAt).toBe(project.createdAt);
    expect(shown(list.projects)).toEqual(shown(all.projects));
    expect(shown((await listOf(member)).projects)).toEqual(shown(all.projects).slice(1));
  });

  it("both answer the last activity the installation holds, not the creation time, once it is later", async () => {
    const admin = await gateAdministrator("lists:activity");
    await insertProjects(admin.installed, [{ id: uuid(1), name: "Harbour", createdAt: T0 }]);
    await runInDurableObject(admin.installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${PROJECTS_TABLE} SET last_activity_at = ?`, T0 + SECOND));
    for (const { projects } of [await allOf(admin), await listOf(admin)]) {
      expect(projects[0]).toMatchObject({ createdAt: new Date(T0).toISOString(), lastActivityAt: new Date(T0 + SECOND).toISOString() });
    }
  });

  it("the list answers the first 2,000 by name of those the caller may open, an administrator or a member, and says more exist; exactly 2,000 are not cut", async () => {
    const admin = await gateAdministrator("lists:cap");
    const member = await gateAccountOn(admin.installed, { email: "ed@acme.test", name: "Ed Editor" });
    // "Ébène" sorts first by the collator, and is written last. "AA not the member's" is the administrator's alone.
    const named = Array.from({ length: PROJECTS_READ_LIMIT }, (_, index) => ({ id: uuid(index + 1), name: `Project ${String(index + 1).padStart(4, "0")}`, createdAt: T0 }));
    const first = { id: uuid(9999), name: "Ébène", createdAt: T0 };
    await insertProjects(admin.installed, [...[...named].reverse(), first]);
    await runInDurableObject(admin.installed.stub, (_instance, state) =>
      void state.storage.sql.exec(
        `INSERT INTO ${PROJECT_MEMBERS_TABLE} (project_id, account_id, role, version, added_by, added_by_name, added_at)
         SELECT id, ?, 'editor', 1, 'x', 'x', 1 FROM ${PROJECTS_TABLE}`,
        member.accountId,
      ),
    );
    await insertProjects(admin.installed, [{ id: uuid(9998), name: "AA not the member's", createdAt: T0 }]);
    const byName = [first, ...named].map((project) => project.name);

    const members = await listOf(member);
    expect(members.projectsTruncated).toBe(true);
    expect(members.projects.map((project) => project.name)).toEqual(byName.slice(0, 2000));
    const administrators = await listOf(admin);
    expect(administrators.projectsTruncated).toBe(true);
    expect(administrators.projects.map((project) => project.name)).toEqual(["AA not the member's", ...byName].slice(0, 2000));

    await runInDurableObject(admin.installed.stub, (_instance, state) => void state.storage.sql.exec(`DELETE FROM ${PROJECTS_TABLE} WHERE id = ?`, first.id));
    // The member now has exactly 2,000; the administrator still has 2,001.
    const full = await listOf(member);
    expect(full.projects).toHaveLength(2000);
    expect(full.projectsTruncated).toBe(false);
    expect((await listOf(admin)).projectsTruncated).toBe(true);
  });

  it("an access token's list is cut after the token's own projects are chosen: one late-sorting project is answered whole, every project of its owner is cut at 2,000", async () => {
    const admin = await gateAdministrator("lists:tokens");
    const member = await gateAccountOn(admin.installed, { email: "ed@acme.test", name: "Ed Editor" });
    const named = Array.from({ length: PROJECTS_READ_LIMIT + 1 }, (_, index) => ({ id: uuid(index + 1), name: `Project ${String(index + 1).padStart(4, "0")}`, createdAt: T0 }));
    await insertProjects(admin.installed, named);
    await runInDurableObject(admin.installed.stub, (_instance, state) =>
      void state.storage.sql.exec(
        `INSERT INTO ${PROJECT_MEMBERS_TABLE} (project_id, account_id, role, version, added_by, added_by_name, added_at)
         SELECT id, ?, 'editor', 1, 'x', 'x', 1 FROM ${PROJECTS_TABLE}`,
        member.accountId,
      ),
    );
    await setAgentAccess(admin.installed, true);
    const listWith = async (seed: Seed) => {
      const response = await send(admin.installed, ROUTES.projects.path, { authorization: bearer(await tokenOf(member, seed)) });
      expect(response.status).toBe(200);
      const body = projectsReply.parse(await response.json());
      return { names: body.projects.map((project) => project.name), projectsTruncated: body.projectsTruncated };
    };
    const last = named[PROJECTS_READ_LIMIT]!;
    expect(await listWith({ projects: [last.id] })).toEqual({ names: [last.name], projectsTruncated: false });
    expect(await listWith({})).toEqual({ names: named.slice(0, 2000).map((project) => project.name), projectsTruncated: true });
  });
});

describe("who may read (supporting criterion 5; D-2)", { timeout: 300_000 }, () => {
  it("refuses a standard user, an Editor of a project included, administrator_only, answering nothing of the projects", async () => {
    const admin = await gateAdministrator("all-projects:standard");
    await insertProjects(admin.installed, [{ id: uuid(1), name: "Secret harbour", createdAt: T0 }]);
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const eddie = await gateAccountOn(admin.installed, { email: "eddie@acme.test", name: "Eddie Editor" });
    await insertMembership(admin.installed, { projectId: uuid(1), accountId: eddie.accountId, role: "editor" });
    for (const who of [sam, eddie]) {
      const response = await readAll(who);
      expect(response.status, who.name).toBe(403);
      expect((await refusalOf(response, ["Secret harbour", uuid(1)])).code, who.name).toBe("administrator_only");
    }
  });

  it("refuses no session not_signed_in, a signed-out cookie not_signed_in and a deactivated account's cookie access_changed", async () => {
    const admin = await gateAdministrator("all-projects:signed-out");
    expect(await answer(await readAll(admin, {}))).toEqual({ status: 401, code: "not_signed_in" });
    const ada = await gateAccountOn(admin.installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    const out = await signOut(admin.installed.env, { cookies: ada.cookies });
    expect(out.status).toBe(200);
    expect(await answer(await readAll(ada))).toEqual({ status: 401, code: "not_signed_in" });

    const dee = await gateAccountOn(admin.installed, { email: "dee@acme.test", name: "Dee Admin", role: "administrator" });
    expect((await allOf(dee)).projects).toEqual([]);
    const deactivated = await post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: dee.accountId, version: 1 }, { cookies: admin.cookies });
    expect(deactivated.status, await deactivated.clone().text()).toBe(200);
    expect(await answer(await readAll(dee))).toEqual({ status: 403, code: "access_changed" });
  });

  it("refuses an administrator required to set up two-step verification and without it two_step_setup_required", async () => {
    const admin = await gateAdministrator("all-projects:confined");
    const tia = await gateAccountOn(admin.installed, { email: "tia@acme.test", name: "Tia Admin", role: "administrator" });
    await runInDurableObject(admin.installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET two_step_required = 1 WHERE id = ?`, tia.accountId));
    expect(await answer(await readAll(tia))).toEqual({ status: 403, code: "two_step_setup_required" });
    expect((await allOf(admin)).projectsTruncated).toBe(false);
  });
});

describe("the declaration (D-2)", () => {
  it("declares allProjects as a GET administrator-only read of /api/v1/projects/all with no project field, page binding or use flag, and wording.md's summary", () => {
    const route = ROUTES.allProjects;
    expect({ id: route.id, method: route.method, path: route.path, class: route.class }).toEqual({
      id: "allProjects",
      method: "GET",
      path: "/api/v1/projects/all",
      class: "administratorOnly",
    });
    for (const flag of ["bindsAccount", "projectField", "countsAsUse", "appOriginOnly", "readsSessionCookie"]) expect(Object.hasOwn(route, flag), flag).toBe(false);
    expect(route.input.safeParse({}).success).toBe(true);
    expect(route.input.safeParse({ projectId: uuid(1) }).success).toBe(false);
    expect(route.summary).toBe(
      "Every project of this installation, for a signed-in administrator: each project's identifier, name, creation time, " +
        "number of members, active work scope and last activity, sorted by name, then creation time; at most 2,000, saying " +
        "when more exist.",
    );
    expect(route.summary).toContain(PROJECTS_READ_LIMIT.toLocaleString("en"));
  });

  it("refuses a reply with an extra field, a negative or fractional count, or no truncation flag", () => {
    const item = { id: uuid(1), name: "Harbour", createdAt: new Date(T0).toISOString(), memberCount: 1, scope: INITIAL, lastActivityAt: new Date(T0).toISOString() };
    expect(allProjectsReply.safeParse({ projects: [item], projectsTruncated: false }).success).toBe(true);
    for (const projects of [[{ ...item, role: "editor" }], [{ ...item, memberCount: -1 }], [{ ...item, memberCount: 1.5 }], [{ ...item, memberCount: undefined }]]) {
      expect(allProjectsReply.safeParse({ projects, projectsTruncated: false }).success).toBe(false);
    }
    expect(allProjectsReply.safeParse({ projects: [item] }).success).toBe(false);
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

describe("a bare reset (D-2: a read)", { timeout: 120_000 }, () => {
  it("on listAllProjects is retried once and the read answers", async () => {
    const admin = await gateAdministrator("all-projects:reset", resetOnce("listAllProjects"));
    await insertProjects(admin.installed, [{ id: uuid(1), name: "Harbour", createdAt: T0 }]);
    expect((await allOf(admin)).projects.map((project) => project.name)).toEqual(["Harbour"]);
    expect(admin.installed.calls.get("listAllProjects")).toBe(2);
  });
});

