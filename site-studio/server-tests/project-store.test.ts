import { env } from "cloudflare:workers";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { toBase64 } from "../server/auth/password";
import { newSessionToken, sessionCookieName, sessionTokenHash } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { createProjectInput, PROJECTS_TABLE } from "../server/installation/projectStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import type { ObjectBase } from "../server/objects/ObjectBase";
import { PROJECT_ID_PATTERN, PROJECT_NAME_MAX, projectNameField } from "../shared/projects";
import { checkInput, projectCreateInput } from "../shared/routes";
import { SESSION_MAX_AGE_MS } from "../shared/signin";
import { tableExists } from "./helpers";

// The installation object's project catalogue (story 1.7, spec 1): the I/O matrix's store rows for
// creating, listing and reading projects, the shared name rule, the stop-gap access checks, the
// page binding, the recorded creator, two installations and the restore statement (CAP-2 server,
// CAP-5). Each operation is given its own time; no test waits for the real clock.

const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;
const T0 = Date.UTC(2026, 10, 30, 12, 0, 0);

function idFor(name: string) {
  return env.INSTALLATION.idFromName(`project-store:${name}`);
}

function stubFor(name: string) {
  return env.INSTALLATION.get(idFor(name));
}

function randomBase64(bytes: number) {
  return toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function seedUser(name: string, email: string, options: { userName?: string; role?: "administrator" | "standard" } = {}): Promise<string> {
  const id = crypto.randomUUID();
  await runInDurableObject(stubFor(name), (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, ?, 1, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      email,
      options.userName ?? "Dana Admin",
      options.role ?? "administrator",
      randomBase64(16),
      randomBase64(32),
      new Date(T0).toISOString(),
    );
    state.storage.sql.exec(
      `INSERT OR IGNORE INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, 'Acme Security', 'https://survey.acme.test', ?)`,
      new Date(T0).toISOString(),
    );
  });
  return id;
}

/** Stores a session for the account straight in the sessions table and answers the browser's cookies. */
async function sessionFor(name: string, userId: string, signedInAt = T0): Promise<Record<string, string>> {
  const token = newSessionToken();
  const tokenHash = await sessionTokenHash(token);
  const identifier = await runInDurableObject(stubFor(name), (instance: Installation, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
      tokenHash,
      userId,
      signedInAt,
      signedInAt,
      signedInAt + SESSION_MAX_AGE_MS,
    );
    return instance.signIn.identifier();
  });
  return { [sessionCookieName(await identifier)]: token };
}

async function withAdministrator(name: string, userName = "Dana Admin") {
  const adminId = await seedUser(name, "dana@acme.test", { userName });
  return { adminId, cookies: await sessionFor(name, adminId) };
}

async function withStandard(name: string) {
  const userId = await seedUser(name, "sam@acme.test", { userName: "Sam Standard", role: "standard" });
  return { userId, cookies: await sessionFor(name, userId) };
}

type Outcome<T> = { ok: true; value: T } | { ok: false; code: string; field?: string };

async function refusedOr<T>(run: () => Promise<T> | T): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    const refusal = error as { code?: string; field?: string };
    if (!refusal.code) throw error;
    return refusal.field === undefined ? { ok: false, code: refusal.code } : { ok: false, code: refusal.code, field: refusal.field };
  }
}

function createAt(name: string, raw: { cookies: Record<string, string>; accountId: string; name: string }, now: number, decidingClock?: () => number) {
  const input = createProjectInput.parse(raw);
  return runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.projects.createProject(input, now, decidingClock)));
}

async function created(name: string, raw: Parameters<typeof createAt>[1], now: number) {
  const outcome = await createAt(name, raw, now);
  if (!outcome.ok) throw new Error(`create refused: ${outcome.code}`);
  return outcome.value;
}

function listAt(name: string, cookies: Record<string, string>, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.projects.listProjects({ cookies }, now)));
}

function recordAt(name: string, cookies: Record<string, string>, id: string, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.projects.projectRecord({ cookies, id }, now)));
}

function rowsOf(name: string): Promise<Record<string, unknown>[]> {
  return runInDurableObject(stubFor(name), (_instance, state) =>
    state.storage.sql.exec(`SELECT * FROM ${PROJECTS_TABLE} ORDER BY created_at, id`).toArray() as Record<string, unknown>[],
  );
}

describe("creating a project (criterion 2, CAP-2)", () => {
  it("stores a random lower-case id, the trimmed name, the creator's id and name at the time, no via and the deciding time, and answers the id and name", async () => {
    const name = "create";
    const { adminId, cookies } = await withAdministrator(name);
    // The deciding clock is read once, after the cookie's hash, and the row is dated with it.
    const outcome = await createAt(name, { cookies, accountId: adminId, name: "  Head office  " }, T0, () => T0 + 5 * SECOND);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.value.name).toBe("Head office");
    expect(outcome.value.id).toMatch(PROJECT_ID_PATTERN);
    expect(await rowsOf(name)).toEqual([
      { id: outcome.value.id, name: "Head office", created_by: adminId, created_by_name: "Dana Admin", created_via: null, created_at: T0 + 5 * SECOND },
    ]);
  });

  it("lets two projects share a name: two rows, two ids, both listed (CA-21)", async () => {
    const name = "duplicates";
    const { adminId, cookies } = await withAdministrator(name);
    const first = await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    const second = await created(name, { cookies, accountId: adminId, name: "Head office" }, T0 + SECOND);
    expect(first.id).not.toBe(second.id);
    expect((await rowsOf(name)).map((row) => row.name)).toEqual(["Head office", "Head office"]);
    const listed = await listAt(name, cookies, T0 + 2 * SECOND);
    expect(listed).toEqual({
      ok: true,
      value: {
        canCreate: true,
        projects: [
          { id: first.id, name: "Head office", createdAt: new Date(T0).toISOString() },
          { id: second.id, name: "Head office", createdAt: new Date(T0 + SECOND).toISOString() },
        ],
      },
    });
  });

  it("keeps the creator's name at the time when the creator is renamed later (supporting 2)", async () => {
    const name = "creator-renamed";
    const { adminId, cookies } = await withAdministrator(name);
    const project = await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    await runInDurableObject(stubFor(name), (instance: Installation) => instance.account.changeName({ cookies, accountId: adminId, name: "Dana Renamed" }, T0 + SECOND));
    const [row] = await rowsOf(name);
    expect(row).toMatchObject({ id: project.id, name: "Head office", created_by: adminId, created_by_name: "Dana Admin", created_at: T0 });
  });
});

describe("the name rule (criterion 11, D-13)", () => {
  const fieldOf = (value: string) => checkInput(projectCreateInput, { accountId: "a", name: value });

  it("refuses an empty name, one of spaces only and one of 121 characters, naming name", () => {
    for (const value of ["", "   ", "x".repeat(PROJECT_NAME_MAX + 1), " " + "\u00E9".repeat(PROJECT_NAME_MAX + 1) + " "]) {
      expect(fieldOf(value), JSON.stringify(value.length)).toEqual({ ok: false, field: "name" });
    }
  });

  it("accepts 1 and 120 characters after trimming, counted in code points, and stores them trimmed", () => {
    expect(fieldOf("  A  ")).toEqual({ ok: true, value: { accountId: "a", name: "A" } });
    const longest = "x".repeat(PROJECT_NAME_MAX);
    expect(fieldOf(`\t${longest} `)).toEqual({ ok: true, value: { accountId: "a", name: longest } });
    // An emoji is one character, as story 1.2's rule counts.
    const emoji = "\uD83D\uDCF7".repeat(PROJECT_NAME_MAX);
    expect(fieldOf(emoji)).toEqual({ ok: true, value: { accountId: "a", name: emoji } });
    // NFC, as every name: "e" and a combining accent is stored as one character.
    expect(projectNameField.parse("Cafe\u0301")).toBe("Caf\u00E9");
  });

  it("refuses a control character inside the name (a line break, a tab) and a name with no visible character (only U+200B, bidirectional controls)", () => {
    for (const value of ["Head\noffice", "Head\r\noffice", "Head\toffice", "Head\u0000office", "\u200B", "\u200B \u200B", "\u202E\u2066", "\uFEFF"]) {
      expect(fieldOf(value), JSON.stringify(value)).toEqual({ ok: false, field: "name" });
    }
    // A line break at either end is trimmed away, as for every name.
    expect(fieldOf("\nHead office\n")).toEqual({ ok: true, value: { accountId: "a", name: "Head office" } });
    // A lone surrogate (stored as U+FFFD otherwise), combining marks with no letter and U+2800
    // BRAILLE PATTERN BLANK show nothing of their own, so they are refused too.
    for (const value of ["\uD800", "A\uDC00", "Head \uDBFFoffice", "\u0301", "\u0301\u0308\u20DD", "\u2800", "\u2800 \u2800", "\u0301\u2800"]) {
      expect(fieldOf(value), JSON.stringify(value)).toEqual({ ok: false, field: "name" });
    }
    // A combining mark after a visible letter stays fine, and a whole surrogate pair is one character.
    expect(fieldOf("Cafe\u0301")).toEqual({ ok: true, value: { accountId: "a", name: "Caf\u00E9" } });
    expect(fieldOf("Z\u0301\u0327")).toEqual({ ok: true, value: { accountId: "a", name: "Z\u0301\u0327".normalize("NFC") } });
    expect(fieldOf("\u2800Head office").ok).toBe(true);
    // A format character beside visible ones is kept.
    expect(fieldOf("Head\u200Boffice").ok).toBe(true);
  });
});

describe("the stop-gap access checks and the page binding (criterion 9, D-3, D-14)", () => {
  it("refuses a standard account's create administrator_only, writing nothing", async () => {
    const name = "standard-create";
    await withAdministrator(name);
    const { userId, cookies } = await withStandard(name);
    expect(await createAt(name, { cookies, accountId: userId, name: "Head office" }, T0)).toEqual({ ok: false, code: "administrator_only" });
    expect(await rowsOf(name)).toEqual([]);
  });

  it("refuses create, list and read not_signed_in with no session, an unknown one or an ended one, writing nothing", async () => {
    const name = "signed-out";
    const { adminId, cookies } = await withAdministrator(name);
    const project = await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    const identifier = await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.identifier());
    const unknown = { [sessionCookieName(identifier)]: newSessionToken() };
    const ended = T0 + SESSION_MAX_AGE_MS;
    for (const [presented, at] of [
      [{}, T0],
      [unknown, T0],
      [cookies, ended],
    ] as const) {
      expect(await createAt(name, { cookies: presented, accountId: adminId, name: "Another" }, at)).toEqual({ ok: false, code: "not_signed_in" });
      expect(await listAt(name, presented, at)).toEqual({ ok: false, code: "not_signed_in" });
      expect(await recordAt(name, presented, project.id, at)).toEqual({ ok: false, code: "not_signed_in" });
    }
    expect((await rowsOf(name)).map((row) => row.id)).toEqual([project.id]);
  });

  it("refuses a create whose page shows another account account_changed, before the role check, writing nothing", async () => {
    const name = "account-changed";
    const { adminId, cookies } = await withAdministrator(name);
    const standard = await withStandard(name);
    expect(await createAt(name, { cookies, accountId: standard.userId, name: "Head office" }, T0)).toEqual({ ok: false, code: "account_changed" });
    expect(await createAt(name, { cookies, accountId: "another-account", name: "Head office" }, T0)).toEqual({ ok: false, code: "account_changed" });
    // A standard account's page showing another account is account_changed, not administrator_only.
    expect(await createAt(name, { cookies: standard.cookies, accountId: adminId, name: "Head office" }, T0)).toEqual({ ok: false, code: "account_changed" });
    expect(await rowsOf(name)).toEqual([]);
  });
});

describe("listing and reading (supporting 1, D-2, D-3)", () => {
  it("gives an administrator every project, sorted by name with letter case ignored and accents not, then by creation time, then by id", async () => {
    const name = "sort";
    const { adminId, cookies } = await withAdministrator(name);
    const make = (projectName: string, at: number) => created(name, { cookies, accountId: adminId, name: projectName }, at);
    const zeta = await make("zeta", T0);
    const ecole = await make("Ecole", T0 + SECOND);
    const alpha = await make("Alpha", T0 + 2 * SECOND);
    const accented = await make("\u00E9cole", T0 + 3 * SECOND);
    const upper = await make("ECOLE", T0 + 4 * SECOND);
    const lower = await make("ecole", T0 + 4 * SECOND);
    const listed = await listAt(name, cookies, T0 + 5 * SECOND);
    if (!listed.ok) throw new Error(listed.code);
    // "Ecole", "ECOLE" and "ecole" differ only in letter case, so they are ordered by creation time,
    // and the last two, made at one time, by id; "école" differs by an accent and follows them.
    const sameTime = [upper, lower].sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(listed.value.projects.map((project) => project.id)).toEqual([alpha.id, ecole.id, ...sameTime.map((p) => p.id), accented.id, zeta.id]);
    expect(listed.value.canCreate).toBe(true);
  });

  it("sorts \"Ecole\" before \"\u00E9cole\" whatever their creation order (an accent is not a tie)", async () => {
    const name = "sort-accent";
    const { adminId, cookies } = await withAdministrator(name);
    const accented = await created(name, { cookies, accountId: adminId, name: "\u00E9cole" }, T0);
    const plain = await created(name, { cookies, accountId: adminId, name: "Ecole" }, T0 + SECOND);
    const listed = await listAt(name, cookies, T0 + 2 * SECOND);
    if (!listed.ok) throw new Error(listed.code);
    expect(listed.value.projects.map((project) => project.id)).toEqual([plain.id, accented.id]);
  });

  it("gives a standard account no project and no create, and refuses its read of a known project project_not_found", async () => {
    const name = "standard-list";
    const { adminId, cookies } = await withAdministrator(name);
    const project = await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    const standard = await withStandard(name);
    expect(await listAt(name, standard.cookies, T0)).toEqual({ ok: true, value: { canCreate: false, projects: [] } });
    expect(await recordAt(name, standard.cookies, project.id, T0)).toEqual({ ok: false, code: "project_not_found" });
  });

  it("reads a known project's id and name for an administrator and refuses an unknown id project_not_found", async () => {
    const name = "record";
    const { adminId, cookies } = await withAdministrator(name);
    const project = await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    expect(await recordAt(name, cookies, project.id, T0)).toEqual({ ok: true, value: { id: project.id, name: "Head office" } });
    expect(await recordAt(name, cookies, crypto.randomUUID(), T0)).toEqual({ ok: false, code: "project_not_found" });
  });

  it("writes nothing when listing or reading", async () => {
    const name = "reads-write-nothing";
    const { adminId, cookies } = await withAdministrator(name);
    const project = await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    const snapshot = () =>
      runInDurableObject(stubFor(name), (_instance, state) =>
        JSON.stringify([PROJECTS_TABLE, SESSIONS_TABLE, USERS_TABLE].map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray())),
      );
    const before = await snapshot();
    await listAt(name, cookies, T0 + DAY / 2);
    await recordAt(name, cookies, project.id, T0 + DAY / 2);
    expect(await snapshot()).toBe(before);
  });
});

describe("two installations (supporting 10, criterion 10, CAP-5)", () => {
  it("share no project: one made on a is not in b's list, and b's read of its id is project_not_found", async () => {
    const a = await withAdministrator("two-a");
    const b = await withAdministrator("two-b");
    const project = await created("two-a", { cookies: a.cookies, accountId: a.adminId, name: "Head office" }, T0);
    expect(await listAt("two-b", b.cookies, T0)).toEqual({ ok: true, value: { canCreate: true, projects: [] } });
    expect(await recordAt("two-b", b.cookies, project.id, T0)).toEqual({ ok: false, code: "project_not_found" });
    expect(await rowsOf("two-b")).toEqual([]);
    expect((await listAt("two-a", a.cookies, T0)).ok).toBe(true);
  });
});

describe("restore (supporting 13, standing rule 9)", () => {
  it("projects live only in the installation object, whose operations include none on the restore path, so a project's name and creator stay unchanged", async () => {
    const name = "restore";
    const { adminId, cookies } = await withAdministrator(name);
    await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    const before = await rowsOf(name);
    const operations = await runInDurableObject(stubFor(name), (instance: Installation) => [...instance.ops.keys()]);
    expect(operations).toEqual(expect.arrayContaining(["createProject", "listProjects", "projectRecord"]));
    expect(operations.some((operation) => /restore|revision/i.test(operation))).toBe(false);
    // Survives the object's restart unchanged.
    await evictDurableObject(stubFor(name));
    expect(await rowsOf(name)).toEqual(before);

    // Revisions belong to project rooms, which hold no projects table and no operation.
    const room = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(name));
    const roomState = await runInDurableObject(room as unknown as DurableObjectStub<Installation>, (instance: ObjectBase, state) => ({
      operations: [...instance.ops.keys()],
      hasProjects: tableExists(state.storage.sql, PROJECTS_TABLE),
    }));
    expect(roomState).toEqual({ operations: [], hasProjects: false });
  });
});
