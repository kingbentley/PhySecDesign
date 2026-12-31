import { env } from "cloudflare:workers";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { toBase64 } from "../server/auth/password";
import { newSessionToken, sessionCookieName, sessionTokenHash } from "../server/auth/session";
import { INSTALLATION_NAME } from "../server/env";
import { ACCOUNT_ROUTES, INVITATION_ROUTES, PROJECT_ROUTES, type Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { callObject } from "../server/objects/call";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { CREATE_LIMIT_QUERY, PROJECTS_CREATED_PER_HOUR, PROJECTS_TABLE, type ProjectsListed } from "../server/installation/projectStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import type { ObjectBase } from "../server/objects/ObjectBase";
import { PROJECT_ID_PATTERN, PROJECT_NAME_MAX, projectNameField, projectsReply, type MembershipRole } from "../shared/projects";
import { checkInput, projectCreateInput, ROUTES } from "../shared/routes";
import { SESSION_MAX_AGE_MS } from "../shared/signin";
import { tableExists } from "./helpers";
import { gateAdministrator, gateInputFor, insertProjectRow, projectCreatedBy } from "./signin-helpers";

// The installation object's project catalogue (story 1.7, spec 1): the I/O matrix's store rows for
// creating, listing and reading projects, the shared name rule, the gate's refusals and page binding
// (story 1.8, spec 4: the stop-gaps are gone and each operation is decided by the gate), a member's
// list and record (story 1.8's D-11), the creator recorded from the gate's actor, two installations
// and the restore statement (CAP-2 server, CAP-5). Each operation is given its own time and a gate
// input built as the router builds it (`gateInputFor`); no test waits for the real clock.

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

async function withStandard(name: string, email = "sam@acme.test", userName = "Sam Standard") {
  const userId = await seedUser(name, email, { userName, role: "standard" });
  return { userId, cookies: await sessionFor(name, userId) };
}

/** Writes one membership row with the membership store's own functions, as an administrator. */
function addMember(name: string, adminId: string, projectId: string, memberId: string, role: MembershipRole) {
  return runInDurableObject(stubFor(name), (instance: Installation) =>
    instance.memberships.addMember({ accountId: adminId, name: "Dana Admin", via: null }, projectId, memberId, role, T0),
  );
}

/** Removes a member with the membership store's own function, leaving the row with no role. */
function removeMember(name: string, adminId: string, projectId: string, memberId: string, version: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) =>
    instance.memberships.removeMember({ accountId: adminId, name: "Dana Admin", via: null }, projectId, memberId, version, T0),
  );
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

function createAt(name: string, raw: { cookies: Record<string, string>; accountId: string; name: string; scopeName?: string }, now: number, decidingClock?: () => number) {
  const gate = gateInputFor("projectCreate", raw.cookies, { account: raw.accountId });
  const input = { name: projectNameField.parse(raw.name), scopeName: raw.scopeName ?? "Initial design" };
  return runInDurableObject(stubFor(name), (instance: Installation) =>
    refusedOr(() => instance.projects.createProject(gate, PROJECT_ROUTES.createProject, input, now, decidingClock)),
  );
}

async function created(name: string, raw: Parameters<typeof createAt>[1], now: number) {
  const outcome = await createAt(name, raw, now);
  if (!outcome.ok) throw new Error(`create refused: ${outcome.code}`);
  return outcome.value;
}

/**
 * The list as the store answers it, with each project's role left out: the role string is pinned by
 * the route's reply in story 1.8's spec 7, not here (spec 4). The scope and the last activity (story
 * 2.1) are left out too: projects-overview.test.ts pins them.
 */
async function listAt(name: string, cookies: Record<string, string>, now: number) {
  const gate = gateInputFor("projects", cookies);
  const outcome = await runInDurableObject(stubFor(name), (instance: Installation) =>
    refusedOr<ProjectsListed>(() => instance.projects.listProjects(gate, PROJECT_ROUTES.listProjects, now)),
  );
  if (!outcome.ok) return outcome;
  return { ok: true as const, value: { canCreate: outcome.value.canCreate, projects: outcome.value.projects.map(({ id, name: projectName, createdAt }) => ({ id, name: projectName, createdAt })) } };
}

/** The record's project alone; what else it answers for the project's room is in project-room.test.ts (story 2.1). */
async function recordAt(name: string, cookies: Record<string, string>, id: string, now: number) {
  const gate = gateInputFor("project", cookies, { project: id });
  const outcome = await runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.projects.projectRecord(gate, PROJECT_ROUTES.projectRecord, now)));
  return outcome.ok ? { ok: true as const, value: outcome.value.project } : outcome;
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
      {
        id: outcome.value.id,
        name: "Head office",
        created_by: adminId,
        created_by_name: "Dana Admin",
        created_via: null,
        created_at: T0 + 5 * SECOND,
        // The first work scope, in progress and active, started by the creator (story 2.1: E01-REQ-02, 03, 07).
        scope_id: expect.stringMatching(PROJECT_ID_PATTERN),
        scope_name: "Initial design",
        scope_state: "in_progress",
        scope_started_by: adminId,
        scope_started_by_name: "Dana Admin",
        scope_started_at: T0 + 5 * SECOND,
        last_activity_at: T0 + 5 * SECOND,
      },
    ]);
  });

  it("gives each project's first scope an identifier of its own, not the project's (story 2.1)", async () => {
    const name = "scope-ids";
    const { adminId, cookies } = await withAdministrator(name);
    await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    await created(name, { cookies, accountId: adminId, name: "Head office" }, T0);
    const rows = await rowsOf(name);
    expect(new Set(rows.flatMap((row) => [row.id, row.scope_id])).size).toBe(4);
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
    await runInDurableObject(stubFor(name), (instance: Installation) =>
      instance.account.changeName({ gate: gateInputFor("accountName", cookies, { account: adminId }), name: "Dana Renamed" }, ACCOUNT_ROUTES.changeName, T0 + SECOND),
    );
    const [row] = await rowsOf(name);
    expect(row).toMatchObject({ id: project.id, name: "Head office", created_by: adminId, created_by_name: "Dana Admin", created_at: T0, scope_started_by: adminId, scope_started_by_name: "Dana Admin" });
  });
});

describe("the name rule (criterion 11, D-13)", () => {
  const fieldOf = (value: string) => {
    const checked = checkInput(projectCreateInput, { accountId: "a", name: value, scopeName: "Initial design" });
    if (!checked.ok) return checked;
    const { scopeName: _scopeName, ...rest } = checked.value;
    return { ok: true, value: rest };
  };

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

describe("the gate's refusals and the page binding (criterion 9; story 1.8's D-3, D-9; supporting 2)", () => {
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

describe("the limit on creating projects", () => {
  const HOUR = 3600 * SECOND;

  /** Writes `count` projects of `createdBy`, a second apart from `from`, straight into the table. */
  function seedProjects(name: string, createdBy: string, count: number, from = T0) {
    return runInDurableObject(stubFor(name), (_instance, state) => {
      for (let index = 0; index < count; index += 1) {
        insertProjectRow(state.storage.sql, { id: crypto.randomUUID(), name: `Seeded ${index}`, createdAt: from + index * SECOND, createdBy });
      }
    });
  }

  /** A create's outcome with its wait, which `createAt` leaves out. */
  function attempt(name: string, who: { cookies: Record<string, string>; accountId: string }, now: number) {
    const gate = gateInputFor("projectCreate", who.cookies, { account: who.accountId });
    return runInDurableObject(stubFor(name), async (instance: Installation) => {
      try {
        await instance.projects.createProject(gate, PROJECT_ROUTES.createProject, { name: "One more", scopeName: "Initial design" }, now);
        return "created";
      } catch (error) {
        const { code, retryAfterSeconds } = error as { code?: string; retryAfterSeconds?: number };
        if (!code) throw error;
        return retryAfterSeconds === undefined ? code : `${code} ${retryAfterSeconds}`;
      }
    });
  }

  const written = (name: string) =>
    runInDurableObject(stubFor(name), (_instance, state) =>
      [PROJECTS_TABLE, PROJECT_MEMBERS_TABLE, "activity_log"].map((table) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`).one().n),
    );

  it("lets an administrator make the 200th of an hour and refuses the 201st with the wait, writing nothing, until the oldest leaves the hour", async () => {
    const name = "create-limit";
    const { adminId, cookies } = await withAdministrator(name);
    const admin = { cookies, accountId: adminId };
    expect(PROJECTS_CREATED_PER_HOUR).toBe(200);
    await seedProjects(name, adminId, 199);
    expect(await attempt(name, admin, T0 + 200 * SECOND)).toBe("created");
    const before = await written(name);
    expect(before[0]).toBe(200);
    // 3,299.999 seconds are left, answered as whole ones.
    expect(await attempt(name, admin, T0 + 300 * SECOND + 1)).toBe("project_create_wait 3300");
    expect(await attempt(name, admin, T0 + HOUR - 1)).toBe("project_create_wait 1");
    expect(await written(name)).toEqual(before);
    expect(await attempt(name, admin, T0 + HOUR)).toBe("created");
    // The next oldest, made a second later, is what the next create waits for.
    expect(await attempt(name, admin, T0 + HOUR)).toBe("project_create_wait 1");
  });

  it("counts each account's own projects, and a standard account allowed to create is limited too, with no member row", async () => {
    const name = "create-limit-accounts";
    const { adminId, cookies } = await withAdministrator(name);
    const standard = await withStandard(name);
    await runInDurableObject(stubFor(name), (instance: Installation) => {
      const { signIn } = instance.settings.read();
      instance.settings.saveSignIn({ ...signIn, standardUsersCreate: true }, { accountId: adminId, name: "Dana Admin", via: null }, "ready", T0);
    });
    await seedProjects(name, standard.userId, 200);
    const before = await written(name);
    expect(await attempt(name, { cookies: standard.cookies, accountId: standard.userId }, T0 + 200 * SECOND)).toBe("project_create_wait 3400");
    expect(await written(name)).toEqual(before);
    expect(await attempt(name, { cookies, accountId: adminId }, T0 + 200 * SECOND)).toBe("created");
  });

  it("does not count a project dated ahead of the clock", async () => {
    const name = "create-limit-ahead";
    const { adminId, cookies } = await withAdministrator(name);
    await seedProjects(name, adminId, 199);
    await seedProjects(name, adminId, 1, T0 + 2 * HOUR);
    expect(await attempt(name, { cookies, accountId: adminId }, T0 + 200 * SECOND)).toBe("created");
  });

  it("is judged after the gate's refusals", async () => {
    const name = "create-limit-gate";
    const { adminId, cookies } = await withAdministrator(name);
    const standard = await withStandard(name);
    await seedProjects(name, adminId, 200);
    await seedProjects(name, standard.userId, 200);
    const now = T0 + 300 * SECOND;
    expect(await attempt(name, { cookies: standard.cookies, accountId: standard.userId }, now)).toBe("administrator_only");
    expect(await attempt(name, { cookies, accountId: standard.userId }, now)).toBe("account_changed");
    expect(await attempt(name, { cookies: {}, accountId: adminId }, now)).toBe("not_signed_in");
  });

  it("finds the hour's projects with the index on creator and time", async () => {
    const name = "create-limit-plan";
    await withAdministrator(name);
    const plan = await runInDurableObject(stubFor(name), (_instance, state) =>
      state.storage.sql.exec<{ detail: string }>(`EXPLAIN QUERY PLAN ${CREATE_LIMIT_QUERY}`, "a", 0, 1).toArray().map((row) => row.detail).join("; "),
    );
    expect(plan).toContain(`USING COVERING INDEX ${PROJECTS_TABLE}_creator (created_by=? AND created_at>? AND created_at<?)`);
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

  it("gives a standard account with no membership no project and no create, and refuses its read of a known project project_not_found", async () => {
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

describe("a standard member's list and record (story 1.8: criterion 15, supporting 4; D-11)", () => {
  it("lists only the projects whose membership has a role, sorted, with no create: Viewer of P and Editor of Q, not R after a removal, not S", async () => {
    const name = "member-list";
    const { adminId, cookies } = await withAdministrator(name);
    const make = (projectName: string, at: number) => created(name, { cookies, accountId: adminId, name: projectName }, at);
    const s = await make("Site S", T0);
    const q = await make("quay Q", T0 + SECOND);
    const r = await make("Room R", T0 + 2 * SECOND);
    const p = await make("Plant P", T0 + 3 * SECOND);
    const member = await withStandard(name);
    await addMember(name, adminId, p.id, member.userId, "viewer");
    await addMember(name, adminId, q.id, member.userId, "editor");
    await addMember(name, adminId, r.id, member.userId, "viewer");
    await removeMember(name, adminId, r.id, member.userId, 1);
    // Another member's row gives this member nothing.
    const other = await withStandard(name, "kim@acme.test", "Kim Other");
    await addMember(name, adminId, s.id, other.userId, "editor");
    expect(await listAt(name, member.cookies, T0 + 4 * SECOND)).toEqual({
      ok: true,
      value: {
        canCreate: false,
        projects: [
          { id: p.id, name: "Plant P", createdAt: new Date(T0 + 3 * SECOND).toISOString() },
          { id: q.id, name: "quay Q", createdAt: new Date(T0 + SECOND).toISOString() },
        ],
      },
    });
    // An administrator's list holds every project, whatever the memberships.
    const listed = await listAt(name, cookies, T0 + 4 * SECOND);
    if (!listed.ok) throw new Error(listed.code);
    expect(listed.value.canCreate).toBe(true);
    expect(listed.value.projects.map((project) => project.id)).toEqual([p.id, q.id, r.id, s.id]);
  });

  it("reads a member's project, Viewer or Editor, and refuses project_not_found a project the account is no member of or was removed from", async () => {
    const name = "member-record";
    const { adminId, cookies } = await withAdministrator(name);
    const p = await created(name, { cookies, accountId: adminId, name: "Plant P" }, T0);
    const q = await created(name, { cookies, accountId: adminId, name: "Quay Q" }, T0);
    const r = await created(name, { cookies, accountId: adminId, name: "Room R" }, T0);
    const s = await created(name, { cookies, accountId: adminId, name: "Site S" }, T0);
    const member = await withStandard(name);
    await addMember(name, adminId, p.id, member.userId, "viewer");
    await addMember(name, adminId, q.id, member.userId, "editor");
    await addMember(name, adminId, r.id, member.userId, "editor");
    await removeMember(name, adminId, r.id, member.userId, 1);
    expect(await recordAt(name, member.cookies, p.id, T0)).toEqual({ ok: true, value: { id: p.id, name: "Plant P" } });
    expect(await recordAt(name, member.cookies, q.id, T0)).toEqual({ ok: true, value: { id: q.id, name: "Quay Q" } });
    expect(await recordAt(name, member.cookies, r.id, T0)).toEqual({ ok: false, code: "project_not_found" });
    expect(await recordAt(name, member.cookies, s.id, T0)).toEqual({ ok: false, code: "project_not_found" });
    expect(await recordAt(name, member.cookies, crypto.randomUUID(), T0)).toEqual({ ok: false, code: "project_not_found" });
  });

  it("a member's list and record write nothing, the membership table included", async () => {
    const name = "member-reads-write-nothing";
    const { adminId, cookies } = await withAdministrator(name);
    const p = await created(name, { cookies, accountId: adminId, name: "Plant P" }, T0);
    const member = await withStandard(name);
    await addMember(name, adminId, p.id, member.userId, "viewer");
    const snapshot = () =>
      runInDurableObject(stubFor(name), (_instance, state) =>
        JSON.stringify([PROJECTS_TABLE, PROJECT_MEMBERS_TABLE, SESSIONS_TABLE].map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray())),
      );
    const before = await snapshot();
    expect((await listAt(name, member.cookies, T0 + SECOND)).ok).toBe(true);
    expect((await recordAt(name, member.cookies, p.id, T0 + SECOND)).ok).toBe(true);
    expect(await snapshot()).toBe(before);
  });
});

describe("the routes each operation accepts (story 1.8, D-2; spec 4)", { timeout: 120_000 }, () => {
  it("listProjects, createProject, projectRecord, listAllProjects, createInvitation and cancelInvitation each accept only their own route (projectRecord the read's and the change's), and refuse another route's gate input, none, or the old cookies input, writing nothing", async () => {
    // Story 1.12, spec 1 (D-2) adds the read of every project.
    expect(PROJECT_ROUTES).toEqual({ listProjects: ["projects"], createProject: ["projectCreate"], projectRecord: ["project", "projectChange", "projectNews"], listAllProjects: ["allProjects"] });
    // Story 1.11 (D-10) adds cancelling one invitation, swept here with the invite.
    expect(INVITATION_ROUTES).toEqual({ createInvitation: ["invite"], cancelInvitation: ["invitationCancel"] });
    const admin = await gateAdministrator("project-store-accepts");
    const p = await projectCreatedBy(admin);
    const id = admin.installed.env.INSTALLATION.idFromName(INSTALLATION_NAME);
    const call = (operation: string, input: unknown) => callObject(admin.installed.env.INSTALLATION, id, operation, input);
    const gateFor = (route: string) => {
      const declared = ROUTES[route as keyof typeof ROUTES] as { projectField?: string; bindsAccount?: true } | undefined;
      const project = declared ? (declared.projectField ? p : null) : p;
      const account = declared?.bindsAccount ? admin.accountId : null;
      return gateInputFor(route, admin.cookies, { project, account });
    };
    // Story 1.11 (D-10): a live invitation for cancelInvitation, made before the snapshot.
    const made = await call("createInvitation", { email: "to.cancel@acme.test", name: "To Cancel", role: "standard", gate: gateFor("invite") });
    expect(made.ok).toBe(true);
    const liveLinkId = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ link_id: string }>(`SELECT link_id FROM ${INVITATIONS_TABLE} WHERE email = 'to.cancel@acme.test'`).one().link_id,
    );
    const extras: Record<string, Record<string, unknown>> = {
      listProjects: {},
      createProject: { name: "Not made", scopeName: "Initial design" },
      projectRecord: {},
      listAllProjects: {},
      createInvitation: { email: "not.invited@acme.test", name: "Not Invited", role: "standard" },
      cancelInvitation: { linkId: liveLinkId },
    };
    const accepted: Record<string, readonly string[]> = { ...PROJECT_ROUTES, ...INVITATION_ROUTES };
    // Every gated production route these four serve or sit beside, a membership route, and the gate's own test routes.
    const others = ["projects", "project", "projectChange", "projectCreate", "allProjects", "invite", "invitationCancel", "accountResetLinkCancel", "projectMembers", "projectMemberAdd", "testProjectRead", "testProjectChange"];
    const rows = () =>
      runInDurableObject(admin.installed.stub, (_instance, state) =>
        JSON.stringify([PROJECTS_TABLE, INVITATIONS_TABLE].map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray())),
      );
    const before = await rows();
    for (const [operation, extra] of Object.entries(extras)) {
      for (const route of others.filter((candidate) => !accepted[operation]!.includes(candidate))) {
        expect(await call(operation, { gate: gateFor(route), ...extra }), `${operation} with ${route}`).toMatchObject({
          ok: false,
          status: 500,
          body: { error: { code: "internal_error" } },
        });
      }
      expect(await call(operation, { ...extra }), `${operation} without a gate input`).toMatchObject({ ok: false, body: { error: { code: "internal_error" } } });
      expect((await call(operation, { cookies: admin.cookies, ...extra })).ok, `${operation} with the old cookies input`).toBe(false);
    }
    expect(await rows()).toBe(before);
    // Each one's own route admits it.
    for (const [operation, extra] of Object.entries(extras)) {
      expect((await call(operation, { gate: gateFor(accepted[operation]![0]!), ...extra })).ok, operation).toBe(true);
    }
  });
});

describe("the list reply's role (story 1.8, D-11; spec 7)", () => {
  it("requires each item's role, editor or viewer, and refuses an item with none or another value", () => {
    const item = { id: "11111111-1111-4111-8111-111111111111", name: "Harbour", createdAt: "2026-11-30T09:00:00.000Z", scope: { name: "Initial design", state: "in_progress" }, lastActivityAt: "2026-11-30T09:00:00.000Z" };
    for (const role of ["editor", "viewer"]) expect(projectsReply.safeParse({ canCreate: false, projects: [{ ...item, role }], projectsTruncated: false }).success).toBe(true);
    for (const projects of [[item], [{ ...item, role: "owner" }], [{ ...item, role: "Editor" }], [{ ...item, role: null }]]) {
      expect(projectsReply.safeParse({ canCreate: false, projects, projectsTruncated: false }).success).toBe(false);
    }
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
    expect(operations).toEqual(expect.arrayContaining(["createProject", "listProjects", "projectRecord", "listAllProjects"]));
    expect(operations.some((operation) => /restore|revision/i.test(operation))).toBe(false);
    // Survives the object's restart unchanged.
    await evictDurableObject(stubFor(name));
    expect(await rowsOf(name)).toEqual(before);

    // Revisions belong to project rooms, which hold no projects table; neither of their operations restores (story 2.1).
    const room = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(name));
    const roomState = await runInDurableObject(room as unknown as DurableObjectStub<Installation>, (instance: ObjectBase, state) => ({
      operations: [...instance.ops.keys()],
      hasProjects: tableExists(state.storage.sql, PROJECTS_TABLE),
    }));
    expect(roomState).toEqual({ operations: ["readProject", "readNews", "changeItems"], hasProjects: false });
  });
});
