import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { PROJECT_NAME_MAX, WORK_SCOPE_NAME_MAX } from "../shared/projects";
import { ROUTES } from "../shared/routes";
import { normalisePassword } from "../shared/setup";
import { hashPassword, type PasswordHash } from "../server/auth/password";
import { sessionCookieName, sessionTokenHash } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { get, insertMembership, insertProjectRow, installationFor, post, refusalOf, seedAccount, signedIn, signOut, type Installed, type Wrap } from "./signin-helpers";

// The project routes (story 1.7, spec 1; D-2, D-3, D-14): the list, the create and the record read
// through the router, with the origin rule, the input checks, use recording, the refusals in order,
// two installations and the retry rule after a bare reset. From story 1.8's spec 4 each is decided by
// the access gate, and a standard member lists and reads their projects (D-11). Each test has its own installation
// object. Every value is made up for the test; "records no use" rows age `last_used_at` first, so no
// test waits for the real clock.

const LIST_PATH = ROUTES.projects.path;
const CREATE_PATH = ROUTES.projectCreate.path;
const RECORD_PATH = ROUTES.project.path;

const ADMIN_EMAIL = "dana@acme.test";
const STANDARD_EMAIL = "sam@acme.test";
const PASSWORD = "correct horse battery staple";
/** How far back `last_used_at` is moved before a request, so a write would show. */
const AGED_BY_MS = 5_000;

let hash: PasswordHash;

beforeAll(async () => {
  hash = await hashPassword(normalisePassword(PASSWORD));
});

interface Browser {
  installed: Installed;
  accountId: string;
  cookies: Record<string, string>;
}

/** An installation with an administrator signed in through the sign-in route. */
async function administrator(name: string, wrap?: Wrap): Promise<Browser> {
  const installed = installationFor(`project-routes:${name}`, wrap);
  const accountId = await seedAccount(installed.stub, { email: ADMIN_EMAIL, hash });
  return { installed, accountId, cookies: await signedIn(installed.env, ADMIN_EMAIL, PASSWORD) };
}

/** A standard account on the same installation, signed in. */
async function standardOn(installed: Installed): Promise<Browser> {
  const accountId = await seedAccount(installed.stub, { email: STANDARD_EMAIL, hash, name: "Sam Standard" });
  await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET role = 'standard' WHERE id = ?`, accountId));
  return { installed, accountId, cookies: await signedIn(installed.env, STANDARD_EMAIL, PASSWORD) };
}

function create(browser: Browser, name: string, options: { scopeName?: unknown; accountId?: string; cookies?: Record<string, string>; origin?: string | null; header?: string | null } = {}) {
  return post(
    browser.installed.env,
    CREATE_PATH,
    { accountId: options.accountId ?? browser.accountId, name, scopeName: "scopeName" in options ? options.scopeName : "Initial design" },
    { cookies: options.cookies ?? browser.cookies, origin: options.origin, header: options.header },
  );
}

async function created(browser: Browser, name: string): Promise<{ id: string; name: string }> {
  const response = await create(browser, name);
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as { project: { id: string; name: string } }).project;
}

function list(browser: Browser, cookies = browser.cookies) {
  return get(browser.installed.env, LIST_PATH, { cookies });
}

function record(browser: Browser, id: string, cookies = browser.cookies) {
  return get(browser.installed.env, `${RECORD_PATH}?id=${encodeURIComponent(id)}`, { cookies });
}

function projectCount(installed: Installed): Promise<number> {
  return runInDurableObject(installed.stub, (_i, state) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${PROJECTS_TABLE}`).one().n);
}

async function tokenHashOf(browser: Browser): Promise<string> {
  const identifier = await runInDurableObject(browser.installed.stub, (instance: Installation) => instance.signIn.identifier());
  return sessionTokenHash(browser.cookies[sessionCookieName(identifier)]!);
}

/** Moves every session's last use back by AGED_BY_MS and answers this browser's aged value. */
async function aged(browser: Browser): Promise<number> {
  const tokenHash = await tokenHashOf(browser);
  return runInDurableObject(browser.installed.stub, (_instance, state) => {
    state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - ?`, AGED_BY_MS);
    return state.storage.sql.exec<{ last_used_at: number }>(`SELECT last_used_at FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, tokenHash).one().last_used_at;
  });
}

async function lastUsed(browser: Browser): Promise<number> {
  const tokenHash = await tokenHashOf(browser);
  return runInDurableObject(browser.installed.stub, (_instance, state) =>
    state.storage.sql.exec<{ last_used_at: number }>(`SELECT last_used_at FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, tokenHash).one().last_used_at,
  );
}

async function refusal(response: Response, status: number, code: string, field?: string, entered: string[] = []) {
  expect(response.status).toBe(status);
  const error = await refusalOf(response, entered);
  expect(error.code).toBe(code);
  expect(error.field).toBe(field);
  return error;
}

describe("creating a project through the route (criteria 2, 11; CAP-2)", { timeout: 120_000 }, () => {
  it("creates for an administrator and answers the id and the trimmed name; a second project may share the name, and both are listed", async () => {
    const admin = await administrator("create");
    const first = await created(admin, "  Head office  ");
    expect(first.name).toBe("Head office");
    const second = await created(admin, "Head office");
    expect(second.id).not.toBe(first.id);
    const response = await list(admin);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { canCreate: boolean; projects: { id: string; name: string; createdAt: string; role: string }[] };
    expect(body.canCreate).toBe(true);
    expect(body.projects.map((project) => project.id).sort()).toEqual([first.id, second.id].sort());
    expect(body.projects.map((project) => project.name)).toEqual(["Head office", "Head office"]);
    for (const project of body.projects) expect(new Date(project.createdAt).toISOString()).toBe(project.createdAt);
    // An administrator's list answers every project with the role editor (story 1.8, D-11).
    for (const project of body.projects) expect(project.role).toBe("editor");
  });

  it("refuses a name of 0 characters after trimming or of 121 invalid_input naming name, and accepts 1 and 120, stored trimmed", async () => {
    const admin = await administrator("name-bounds");
    const tooLong = "x".repeat(PROJECT_NAME_MAX + 1);
    // A lone surrogate travels as a JSON escape and would be stored as U+FFFD: refused, not changed.
    for (const value of ["", "   ", tooLong, "Head\noffice", "\u200B", "\uD800", "A\uDC00", "\u0301", "\u2800"]) {
      await refusal(await create(admin, value), 400, "invalid_input", "name", value.trim() ? [value] : []);
    }
    expect(await projectCount(admin.installed)).toBe(0);
    expect((await created(admin, " A ")).name).toBe("A");
    const longest = "y".repeat(PROJECT_NAME_MAX);
    expect((await created(admin, ` ${longest} `)).name).toBe(longest);
    expect(await projectCount(admin.installed)).toBe(2);
  });

  it("answers the first work scope as stored, trimmed and in progress (E01-REQ-02)", async () => {
    const admin = await administrator("scope");
    const response = await create(admin, "Head office", { scopeName: "  Cable renewal  " });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ project: { id: expect.any(String), name: "Head office", scope: { name: "Cable renewal", state: "in_progress" } } });
  });

  it("refuses a scope name of 0 or 81 characters, of spaces only, with nothing visible, or none at all, naming scopeName and making no project; accepts 1 and 80 (E01-REQ-04)", async () => {
    const admin = await administrator("scope-bounds");
    // U+1F3D7 is outside the basic plane: one character, two UTF-16 units.
    const wide = "\u{1F3D7}";
    for (const value of ["", "   ", "x".repeat(81), wide.repeat(81), "Phase\none", "\u200B", "\uD800"]) {
      await refusal(await create(admin, "Head office", { scopeName: value }), 400, "invalid_input", "scopeName", value.trim() ? [value] : []);
    }
    for (const value of [undefined, null, 1]) await refusal(await create(admin, "Head office", { scopeName: value }), 400, "invalid_input", "scopeName");
    expect(await projectCount(admin.installed)).toBe(0);
    expect(WORK_SCOPE_NAME_MAX).toBe(80);
    for (const value of ["A", wide, "y".repeat(80), wide.repeat(80)]) {
      const response = await create(admin, "Head office", { scopeName: ` ${value} ` });
      expect(response.status).toBe(200);
      expect(((await response.json()) as { project: { scope: { name: string } } }).project.scope.name).toBe(value);
    }
    expect(await projectCount(admin.installed)).toBe(4);
  });

  // Story 1.15 (spec 4; D-7): the route is person only, and with the setting off (the default) the
  // gate's creation rule refuses a standard account with the same code.
  it("refuses a standard account administrator_only, writing nothing (criterion 9)", async () => {
    const admin = await administrator("standard");
    const standard = await standardOn(admin.installed);
    await refusal(await create(standard, "Head office"), REFUSALS.administrator_only.status, "administrator_only");
    expect(await projectCount(admin.installed)).toBe(0);
  });

  it("refuses with no session, and with an ended one, not_signed_in, writing nothing; the list and the record read too", async () => {
    const admin = await administrator("signed-out");
    const project = await created(admin, "Head office");
    const noSession = { ...admin, cookies: {} };
    await refusal(await create(noSession, "Another"), 401, "not_signed_in");
    await refusal(await list(noSession), 401, "not_signed_in");
    await refusal(await record(noSession, project.id), 401, "not_signed_in");
    // The session ended by signing out; the page still presents its old cookie.
    expect((await signOut(admin.installed.env, { cookies: admin.cookies })).status).toBe(200);
    await refusal(await create(admin, "Another"), 401, "not_signed_in");
    await refusal(await list(admin), 401, "not_signed_in");
    await refusal(await record(admin, project.id), 401, "not_signed_in");
    expect(await projectCount(admin.installed)).toBe(1);
  });

  it("refuses a create from a page showing another account account_changed, writing nothing (D-14)", async () => {
    const admin = await administrator("account-changed");
    const standard = await standardOn(admin.installed);
    await refusal(await create(admin, "Head office", { accountId: standard.accountId }), 409, "account_changed");
    // Before the role check: a standard account's page showing the administrator.
    await refusal(await create(standard, "Head office", { accountId: admin.accountId }), 409, "account_changed");
    expect(await projectCount(admin.installed)).toBe(0);
  });

  it("refuses a create from another origin or without the app's header origin_refused, before anything is read", async () => {
    const admin = await administrator("origin");
    admin.installed.calls.clear();
    await refusal(await create(admin, "Head office", { origin: "https://elsewhere.example" }), 403, "origin_refused");
    await refusal(await create(admin, "Head office", { header: null }), 403, "origin_refused");
    await refusal(await create(admin, "Head office", { origin: null }), 403, "origin_refused");
    expect([...admin.installed.calls.keys()]).toEqual([]);
    expect(await projectCount(admin.installed)).toBe(0);
  });

  it("checks the input before the session or the role: a bad name is invalid_input when signed out and for a standard account", async () => {
    const admin = await administrator("refusal-order");
    const standard = await standardOn(admin.installed);
    admin.installed.calls.clear();
    await refusal(await create({ ...admin, cookies: {} }, ""), 400, "invalid_input", "name");
    await refusal(await create(standard, "x".repeat(PROJECT_NAME_MAX + 1)), 400, "invalid_input", "name");
    await refusal(await create(admin, "Head office", { accountId: "" }), 400, "invalid_input", "accountId");
    expect(admin.installed.calls.get("createProject")).toBeUndefined();
  });
});

describe("the list and the record read (supporting 1, criteria 9, 10)", { timeout: 120_000 }, () => {
  it("gives an administrator every project, sorted, and a standard account none with no create", async () => {
    const admin = await administrator("list");
    for (const name of ["zeta", "Alpha", "middle"]) await created(admin, name);
    const response = await list(admin);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { canCreate: boolean; projects: { name: string }[] };
    expect(body.projects.map((project) => project.name)).toEqual(["Alpha", "middle", "zeta"]);
    const standard = await standardOn(admin.installed);
    const standardList = await list(standard);
    expect(standardList.status).toBe(200);
    expect(await standardList.json()).toEqual({ canCreate: false, projects: [], projectsTruncated: false });
  });

  it("reads a known project for an administrator, and refuses an unknown id and a standard account project_not_found and a malformed id invalid_input naming id", async () => {
    const admin = await administrator("record");
    const project = await created(admin, "Head office");
    const known = await record(admin, project.id);
    expect(known.status).toBe(200);
    expect(await known.json()).toMatchObject({ id: project.id, name: "Head office" });
    const notFound = await refusal(await record(admin, crypto.randomUUID()), 404, "project_not_found");
    expect(notFound.message).toBe("This project is not on this installation, or you do not have access to it.");
    const standard = await standardOn(admin.installed);
    await refusal(await record(standard, project.id), 404, "project_not_found");
    for (const malformed of ["", "not-a-uuid", project.id.toUpperCase(), `${project.id}x`]) {
      await refusal(await record(admin, malformed), 400, "invalid_input", "id");
    }
    // No id at all, and an unknown query field.
    await refusal(await get(admin.installed.env, RECORD_PATH, { cookies: admin.cookies }), 400, "invalid_input", "id");
    await refusal(await get(admin.installed.env, LIST_PATH + "?extra=1", { cookies: admin.cookies }), 400, "invalid_input");
  });

  it("keeps two installations apart: a project made on a is not in b's list, and b refuses its id project_not_found", async () => {
    const a = await administrator("two-a");
    const b = await administrator("two-b");
    const project = await created(a, "Head office");
    const bList = await list(b);
    expect(bList.status).toBe(200);
    expect(await bList.json()).toEqual({ canCreate: true, projects: [], projectsTruncated: false });
    await refusal(await record(b, project.id), 404, "project_not_found");
    expect(await projectCount(b.installed)).toBe(0);
    expect((await record(a, project.id)).status).toBe(200);
  });
});

describe("a standard member through the routes (story 1.8: criterion 15, supporting 4; D-11)", { timeout: 120_000 }, () => {
  it("lists a member's projects only, sorted, each with the member's role and no create, and reads each; a project the member is not in, or was removed from, is project_not_found", async () => {
    const admin = await administrator("member");
    const s = await created(admin, "Site S");
    const r = await created(admin, "Room R");
    const q = await created(admin, "Quay Q");
    const p = await created(admin, "Plant P");
    const member = await standardOn(admin.installed);
    await insertMembership(admin.installed, { projectId: p.id, accountId: member.accountId, role: "viewer" });
    await insertMembership(admin.installed, { projectId: q.id, accountId: member.accountId, role: "editor" });
    await insertMembership(admin.installed, { projectId: r.id, accountId: member.accountId, role: null, version: 2 });

    const response = await list(member);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { canCreate: boolean; projects: { id: string; name: string; createdAt: string; role: string }[] };
    expect(body.canCreate).toBe(false);
    expect(body.projects.map((project) => project.id)).toEqual([p.id, q.id]);
    // Each item carries the member's role, the strings the page shows as Editor and Viewer (spec 7).
    expect(body.projects.map((project) => project.role)).toEqual(["viewer", "editor"]);
    for (const project of body.projects) expect(Object.keys(project).sort()).toEqual(["createdAt", "id", "lastActivityAt", "name", "role", "scope"]);

    for (const project of [p, q]) {
      const read = await record(member, project.id);
      expect(read.status).toBe(200);
      expect(await read.json()).toMatchObject({ id: project.id, name: project.name });
    }
    for (const project of [r, s]) await refusal(await record(member, project.id), 404, "project_not_found");
    // The administrator still lists every project, each as an Editor (FR-68), whatever the memberships.
    const all = (await (await list(admin)).json()) as { projects: { id: string; role: string }[] };
    expect(all.projects.map((project) => project.id)).toEqual([p.id, q.id, r.id, s.id]);
    expect(all.projects.map((project) => project.role)).toEqual(["editor", "editor", "editor", "editor"]);
  });
});

describe("use (story 1.6's D-1, deferred-intake row 25)", { timeout: 120_000 }, () => {
  it("records a use for a create, and none for the list or the record read", async () => {
    const admin = await administrator("use");
    let before = await aged(admin);
    await created(admin, "Head office");
    expect(await lastUsed(admin)).toBeGreaterThan(before);

    before = await aged(admin);
    expect((await list(admin)).status).toBe(200);
    const listedId = ((await (await list(admin)).json()) as { projects: { id: string }[] }).projects[0]!.id;
    expect((await record(admin, listedId)).status).toBe(200);
    expect(await lastUsed(admin)).toBe(before);
  });

  it("records a use for a create the object refuses account_changed or administrator_only", async () => {
    const admin = await administrator("refused-use");
    const standard = await standardOn(admin.installed);
    let before = await aged(admin);
    await refusal(await create(admin, "Head office", { accountId: standard.accountId }), 409, "account_changed");
    expect(await lastUsed(admin)).toBeGreaterThan(before);
    before = await aged(standard);
    await refusal(await create(standard, "Head office"), 403, "administrator_only");
    expect(await lastUsed(standard)).toBeGreaterThan(before);
  });
});

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails the first call to `operation` as a bare reset would, after the object answered (a committed write). */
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

async function quietly<T>(work: () => Promise<T>): Promise<T> {
  const log = console.error;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = log;
  }
}

describe("a bare reset (deferred-intake rows 1 and 11)", { timeout: 120_000 }, () => {
  it("on createProject is not retried: one call, the reply says it may have been saved, and one project exists", async () => {
    const admin = await administrator("reset-create", resetOnce("createProject"));
    const response = await quietly(() => create(admin, "Head office"));
    expect(response.status).toBe(500);
    expect((await refusalOf(response, ["Head office"])).code).toBe("may_have_been_saved");
    expect(admin.installed.calls.get("createProject")).toBe(1);
    // The write had committed before the reset; it is not repeated.
    expect(await projectCount(admin.installed)).toBe(1);
  });

  it("on listProjects is retried once and the list answers", async () => {
    const admin = await administrator("reset-list", resetOnce("listProjects"));
    await created(admin, "Head office");
    const response = await list(admin);
    expect(response.status).toBe(200);
    expect(admin.installed.calls.get("listProjects")).toBe(2);
  });

  it("on projectRecord is retried once and the record answers", async () => {
    const admin = await administrator("reset-record", resetOnce("projectRecord"));
    const project = await created(admin, "Head office");
    const response = await record(admin, project.id);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: project.id, name: "Head office" });
    expect(admin.installed.calls.get("projectRecord")).toBe(2);
  });
});

describe("the limit on creating projects, through the route", () => {
  it("answers 429 project_create_wait with the wait in the body and in Retry-After", async () => {
    const admin = await administrator("create-limit");
    await runInDurableObject(admin.installed.stub, (_instance, state) => {
      for (let index = 0; index < 200; index += 1) {
        insertProjectRow(state.storage.sql, { id: crypto.randomUUID(), name: `Seeded ${index}`, createdAt: Date.now() - 60_000, createdBy: admin.accountId });
      }
    });
    const response = await create(admin, "One more");
    expect(response.status).toBe(429);
    const error = await refusalOf(response, ["One more"]);
    expect(error.code).toBe("project_create_wait");
    expect(error.message).toBe(REFUSALS.project_create_wait.message);
    expect(error.retryAfterSeconds).toBeGreaterThan(3400);
    expect(error.retryAfterSeconds).toBeLessThanOrEqual(3540);
    expect(response.headers.get("retry-after")).toBe(String(error.retryAfterSeconds));
    expect(await projectCount(admin.installed)).toBe(200);
  });
});
