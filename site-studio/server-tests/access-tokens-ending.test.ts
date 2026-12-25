import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AccessTokenEntry, AccessTokenRevokedReason } from "../shared/accessTokens";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { ADMIN_RECOVERY_CODE_LENGTH } from "../shared/adminRecovery";
import { ROUTES } from "../shared/routes";
import type { SettingsAgentAccessReply } from "../shared/settings";
import { normaliseSetupCode } from "../shared/setup";
import { randomHex, sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import type { Installation } from "../server/installation/Installation";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { prepareResetLink } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { ACCESS_TOKENS_JOB_KIND } from "../server/installation/tokenJob";
import { ACCESS_TOKEN_PROJECTS_TABLE, ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { callObject, type ObjectCallResult } from "../server/objects/call";
import {
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  gateInputFor,
  insertMembership,
  jarFrom,
  post,
  projectCreatedBy,
  randomCode,
  signedIn,
  signIn,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";
import { bearer, send } from "./token-helpers";

// What ends an access token (story 1.19, build 4; D-3, D-17, D-18, D-22): its owner or an administrator, a
// deactivation, a reset link, an administrator recovery code, a lower longest lifetime and its own expiry; what
// does not; a removal from a project; and the job that records expiries and deletes ended tokens after 30
// days. Owns criteria 22, 29, 30, 38 and 51; supports 40.
//
// - Tokens are written straight to the table, so that their times can be chosen; each with a made-up hash, which
//   no assertion prints: a row is read with whether it holds one.
// - The job's clock is the test's own (`World.time`), two hours ahead, so that an alarm it sets never runs by itself
//   beside a run the test drives. The test of the real alarm says so.
// - The console is captured: the job's log lines name an event and nothing else.

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const LISTED = 30 * DAY;
const ROW_FAILED = JSON.stringify({ event: "access_token_row_failed", object: "installation" });
const JOB_FAILED = JSON.stringify({ event: "access_token_job_failed", object: "installation" });
const DUE_FAILED = JSON.stringify({ event: "access_token_due_failed", object: "installation" });

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let lines: string[] = [];
let saved: ((...args: unknown[]) => void)[] = [];
beforeEach(() => {
  lines = [];
  saved = CONSOLE_METHODS.map((method) => console[method]);
  for (const method of CONSOLE_METHODS) console[method] = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
});
afterEach(() => {
  CONSOLE_METHODS.forEach((method, index) => (console[method] = saved[index]!));
});
/** Every console line written while `work` ran, whole. */
async function linesOf(work: () => Promise<void>): Promise<string[]> {
  const before = lines.length;
  await work();
  return lines.slice(before);
}

/** An administrator, a standard user with agent access on, and the time the job reads. */
interface World {
  admin: GateBrowser;
  sam: GateBrowser;
  installed: Installed;
  time: { now: number };
}

const inObject = <T>({ installed }: Pick<World, "installed">, run: (instance: Installation, state: DurableObjectState) => T | Promise<T>): Promise<T> =>
  runInDurableObject(installed.stub, run);

/** Gives the job, in the object as it runs now, the test's clock. */
const setClock = (world: World) => inObject(world, ({ tokenJob }) => void (tokenJob.clock = { now: () => world.time.now }));

const query = <T extends Record<string, SqlStorageValue>>(world: Pick<World, "installed">, statement: string, ...bindings: SqlStorageValue[]): Promise<T[]> =>
  inObject(world, (_instance, state) => state.storage.sql.exec<T>(statement, ...bindings).toArray());

async function worldOf(name: string): Promise<World> {
  const admin = await gateAdministrator(`tokens-ending:${name}`);
  const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
  const world = { admin, sam, installed: admin.installed, time: { now: Date.now() + 2 * HOUR } };
  await query(world, `INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (1, 1, 1, 365)`);
  await setClock(world);
  return world;
}

interface Seed {
  createdAt?: number;
  expiresAt?: number;
  endedAt?: number;
  projects?: string[];
}

/** Writes a token straight to the table, with no due time set. Answers its id. */
async function seed(who: GateBrowser, name: string, values: Seed = {}): Promise<string> {
  const id = crypto.randomUUID();
  const createdAt = values.createdAt ?? Date.now() - HOUR;
  await inObject(who, (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${ACCESS_TOKENS_TABLE} (id, hash, account_id, name, kind, reach, created_at, expires_at, ended_at, ended_reason)
       VALUES (?, ?, ?, ?, 'read', ?, ?, ?, ?, ?)`,
      id,
      values.endedAt === undefined ? randomHex(32) : null,
      who.accountId,
      name,
      values.projects ? "chosen" : "all",
      createdAt,
      values.expiresAt ?? createdAt + 90 * DAY,
      values.endedAt ?? null,
      values.endedAt === undefined ? null : "owner",
    );
    for (const project of values.projects ?? []) state.storage.sql.exec(`INSERT INTO ${ACCESS_TOKEN_PROJECTS_TABLE} (token_id, project_id) VALUES (?, ?)`, id, project);
  });
  return id;
}

type Row = { name: string; has_hash: number; created_at: number; expires_at: number; shortened_at: number | null; ended_at: number | null; ended_reason: string | null };

/** The tokens by name, with whether each still holds a hash. */
async function tokens(world: Pick<World, "installed">): Promise<Record<string, Row>> {
  const found = await query<Row>(
    world,
    `SELECT name, hash IS NOT NULL AS has_hash, created_at, expires_at, shortened_at, ended_at, ended_reason FROM ${ACCESS_TOKENS_TABLE} ORDER BY created_at, rowid`,
  );
  return Object.fromEntries(found.map((row) => [row.name, row]));
}
/** The id of the only token named `name`. */
const idOf = async (world: Pick<World, "installed">, name: string) => {
  const [found, ...more] = await query<{ id: string }>(world, `SELECT id FROM ${ACCESS_TOKENS_TABLE} WHERE name = ?`, name);
  expect(more, name).toEqual([]);
  return found!.id;
};
const chosenCount = async (world: World) => (await query(world, `SELECT 1 AS one FROM ${ACCESS_TOKEN_PROJECTS_TABLE}`)).length;

/** Every entry of the log, oldest first. */
const log = (world: Pick<World, "installed">): Promise<ActivityEntry[]> => inObject(world, (instance) => instance.activityLog.read({}, null, 500).entries.slice().reverse());
const tokenEntries = async (world: Pick<World, "installed">) => (await log(world)).filter((entry) => entry.kind.startsWith("token_"));
const nameIn = (entry: ActivityEntry) => (entry.detail as { name?: string } | null)?.name;
const idIn = (entry: ActivityEntry) => (entry.detail as { tokenId?: string } | null)?.tokenId;
const namesOf = (entries: ActivityEntry[]) => entries.map((entry) => [entry.kind, nameIn(entry)]);
const words = (entry: ActivityEntry) => describeEntry(entry, (iso) => `<${iso}>`);
const iso = (at: number) => new Date(at).toISOString();
/** The entries written by `work`, oldest first. */
async function written(world: World, work: () => Promise<unknown>): Promise<ActivityEntry[]> {
  const before = (await log(world)).length;
  await work();
  return (await log(world)).slice(before);
}

const listAt = (world: World, who: GateBrowser, at: number): Promise<AccessTokenEntry[]> => inObject(world, (instance) => instance.tokens.read(who.accountId, at).tokens);

/** A reply as "ok" or its refusal's code; never its body. */
async function codeOf(response: Response): Promise<string> {
  if (response.status === 200) return "ok";
  return ((await response.json()) as { error: { code: string } }).error.code;
}
const sent = async (who: GateBrowser, path: string, body: Record<string, unknown> = {}) =>
  codeOf(await post(who.installed.env, path, { accountId: who.accountId, ...body }, { cookies: who.cookies }));

const deactivate = (world: World, version = 1, who = world.sam) => sent(world.admin, ROUTES.accountDeactivate.path, { userId: who.accountId, version });
const revoke = (who: GateBrowser, tokenId: string) => sent(who, ROUTES.accessTokenRevoke.path, { tokenId });

function operation<T>({ installed }: World, name: string, input: unknown): Promise<ObjectCallResult<T>> {
  const namespace = installed.env.INSTALLATION;
  return callObject<T>(namespace, namespace.idFromName("installation"), name, input);
}
const createGate = (who: GateBrowser) => gateInputFor("accessTokenCreate", who.cookies, { account: who.accountId });
/** A counted password check for a new token, as the Worker asks for it. Answers its ticket. */
async function ticketFor(world: World, who: GateBrowser): Promise<string> {
  const checked = await operation<{ ticket: string }>(world, "accountCheck", { gate: createGate(who), address: "unknown", purpose: "create_access_token", expiresInDays: 90 });
  if (!checked.ok) throw new Error("The check was refused.");
  return checked.value.ticket;
}
/** The writing step of a new token, as the Worker completes a right password. */
const complete = (world: World, who: GateBrowser, ticket: string, expiresInDays = 90) =>
  operation(world, "createAccessToken", { gate: createGate(who), ticket, outcome: "success", hash: randomHex(32), name: "Late", kind: "read", projects: "all", expiresInDays });

async function saveDays(world: World, maxDays: number, enabled = true): Promise<SettingsAgentAccessReply> {
  const { version } = await inObject(world, (instance) => instance.agentAccess.group());
  const response = await post(
    world.installed.env,
    ROUTES.settingsAgentAccess.path,
    { accountId: world.admin.accountId, version, enabled, maxDays },
    { cookies: world.admin.cookies },
  );
  expect(response.status).toBe(200);
  return (await response.json()) as SettingsAgentAccessReply;
}

/** A live reset link of the account: issued by the administrator, or as one sent by email. Answers its secret. */
async function resetLink(world: World, who: GateBrowser, kind: "issued" | "emailed"): Promise<string> {
  if (kind === "emailed") {
    return inObject(world, async (instance) => {
      const link = await prepareResetLink();
      instance.resetLinks.issueByEmail(who.accountId, Date.now(), link);
      return link.secret;
    });
  }
  const response = await post(world.installed.env, ROUTES.accountResetLink.path, { accountId: world.admin.accountId, userId: who.accountId }, { cookies: world.admin.cookies });
  expect(response.status).toBe(200);
  const { link } = (await response.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}
const useLink = async (world: World, secret: string) => codeOf(await post(world.installed.env, ROUTES.resetLinkUse.path, { secret, password: `pw-${randomCode()}` }));

const SYMBOLS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const recoveryCode = () => [...crypto.getRandomValues(new Uint8Array(ADMIN_RECOVERY_CODE_LENGTH))].map((byte) => SYMBOLS[byte & 31]).join("");
/** A use of the administrator recovery code `issued` for `email`, entering it, or `entered`. */
async function recover(world: World, email: string, issued: string, entered = issued): Promise<string> {
  const codeHash = await sha256Hex(normaliseSetupCode(issued));
  const secret = { v: 1, email, codeHash, expiresAt: world.time.now - 2 * HOUR + 55 * MINUTE };
  const env = { ...world.installed.env, ADMIN_RECOVERY: JSON.stringify(secret) } as Env;
  return codeOf(await post(env, ROUTES.adminRecoveryUse.path, { code: entered, password: `pw-${randomCode()}` }));
}

const setDue = (world: World) => inObject(world, (instance) => instance.tokenJob.setDue());
/** When the job runs next, or null. */
const due = (world: World): Promise<number | null> =>
  inObject(world, (instance) => instance["schedule"].entries().find(({ kind }) => kind === ACCESS_TOKENS_JOB_KIND)?.dueAt ?? null);
const alarm = (world: World) => inObject(world, (_instance, state) => state.storage.getAlarm());
/** Runs the object's due work as its alarm would at `at`, the job's clock showing `clock`. */
async function fire(world: World, at: number, clock = at): Promise<void> {
  world.time.now = clock;
  await inObject(world, (instance) => instance["runDueWork"](at));
}
/** Runs the job alone at `at`, whatever the schedule says. */
async function runAt(world: World, at: number): Promise<void> {
  world.time.now = at;
  await inObject(world, (instance) => instance.tokenJob.run());
}

/** Runs `work` while the log's append number `failing` (from 1), and every later one, throws. */
async function withAppendThrowing(world: World, failing: number, work: () => Promise<void>): Promise<void> {
  let calls = 0;
  await inObject(world, (instance) => {
    const append = instance.activityLog.append.bind(instance.activityLog);
    instance.activityLog.append = (...entry) => {
      calls += 1;
      if (calls >= failing) throw new Error("append refused for the test");
      return append(...entry);
    };
  });
  try {
    await work();
  } finally {
    await inObject(world, (instance) => void delete (instance.activityLog as { append?: unknown }).append);
  }
  expect(calls, "the append that throws was reached").toBe(failing);
}

const NOBODY = { id: null, name: null, email: null, via: null };
const INSTALLATION = { kind: "installation", ...NOBODY };
const actorOf = (who: GateBrowser) => ({ kind: "account" as const, id: who.accountId, name: who.name, email: who.email, via: null });
const subjectOf = (who: GateBrowser) => ({ id: who.accountId, name: who.name, email: who.email });
/** Ends one token as an administrator's revoke does (its route: access-tokens-administration.test.ts). */
const endByAdministrator = (world: World, tokenId: string, at = Date.now()) =>
  inObject(world, (instance, state) => state.storage.transactionSync(() => instance.tokens.end({ tokenId }, "administrator", actorOf(world.admin), at)));

describe("a deactivation (criterion 29)", { timeout: 120_000 }, () => {
  it("Three live and one ended: three entries after its own, oldest token first, by the administrator and marked; a reactivation brings none back", async () => {
    const world = await worldOf("deactivate");
    const { admin, sam } = world;
    const now = Date.now();
    await seed(sam, "Second", { createdAt: now - 2 * HOUR });
    await seed(sam, "Ended", { createdAt: now - 3 * DAY, endedAt: now - DAY });
    await seed(sam, "First", { createdAt: now - 2 * DAY });
    await seed(sam, "Third");
    await seed(admin, "Dana's");
    const ended = (await tokens(world)).Ended;
    const entries = await written(world, async () => expect(await deactivate(world)).toBe("ok"));
    expect(namesOf(entries)).toEqual([["account_deactivated", undefined], ["token_revoked", "First"], ["token_revoked", "Second"], ["token_revoked", "Third"]]);
    for (const entry of entries.slice(1)) {
      expect(entry).toMatchObject({ actor: actorOf(admin), subject: subjectOf(sam), at: entries[0]!.at });
      expect(entry.detail).toEqual({ tokenId: await idOf(world, nameIn(entry)!), name: nameIn(entry), reason: "deactivated", viaAdministration: true });
      expect(marksOf(entry)).toEqual(["administrative"]);
    }
    expect(words(entries[1]!)).toEqual({ who: "Dana Admin", what: "Access token revoked", detail: 'Account: Sam Standard (sam@acme.test). "First". The account was deactivated.' });
    const after = await tokens(world);
    for (const name of ["First", "Second", "Third"]) expect(after[name]).toMatchObject({ has_hash: 0, ended_reason: "deactivated", ended_at: Date.parse(entries[0]!.at) });
    expect(after.Ended).toEqual(ended);
    expect(after["Dana's"]).toMatchObject({ has_hash: 1, ended_at: null });

    expect(await sent(admin, ROUTES.accountReactivate.path, { userId: sam.accountId, version: 2 })).toBe("ok");
    expect(await tokens(world)).toEqual(after);
    expect((await listAt(world, sam, Date.now())).map((token) => token.state)).toEqual(Array(4).fill("revoked"));
  });

  it("Of the last administrator, refused: nothing ended", async () => {
    const world = await worldOf("last-administrator");
    await seed(world.admin, "Dana's");
    const before = await tokens(world);
    const entries = await written(world, async () => expect(await deactivate(world, 1, world.admin)).toBe("last_administrator"));
    expect(entries).toEqual([]);
    expect(await tokens(world)).toEqual(before);
  });

  it("An entry of a token that cannot be written: the whole deactivation is undone", async () => {
    const world = await worldOf("deactivate-rollback");
    await seed(world.sam, "First");
    await seed(world.sam, "Second");
    const before = await tokens(world);
    await withAppendThrowing(world, 3, async () => expect(await deactivate(world)).toBe("may_have_been_saved"));
    expect(await tokens(world)).toEqual(before);
    expect(await query(world, `SELECT active FROM ${USERS_TABLE} WHERE id = ?`, world.sam.accountId)).toEqual([{ active: 1 }]);
  });

  it("An inactive account gets no live token (deferred row 903 (d)): not by a check made before, with its old session, or with a new one after a reactivation", async () => {
    const world = await worldOf("inactive");
    const { admin, sam, installed } = world;
    const ticket = await ticketFor(world, sam);
    const completed = async (who: GateBrowser) => {
      const result = await complete(world, who, ticket);
      return result.ok ? "ok" : result.body.error.code;
    };
    expect(await deactivate(world)).toBe("ok");
    const values = { name: "Late", kind: "read", projects: "all", expiresInDays: 90, currentPassword: GATE_PASSWORD };
    expect(await sent(sam, ROUTES.accessTokenCreate.path, values)).toBe("access_changed");
    expect(await completed(sam)).toBe("access_changed");
    expect(await sent(admin, ROUTES.accountReactivate.path, { userId: sam.accountId, version: 2 })).toBe("ok");
    expect(await completed(sam)).toBe("not_signed_in");
    expect(await completed({ ...sam, cookies: await signedIn(installed.env, sam.email, GATE_PASSWORD) })).toBe("account_password_wrong");
    expect(await tokens(world)).toEqual({});
  });
});

describe("a removal from a project (criterion 30)", { timeout: 120_000 }, () => {
  it('Takes it out of the person\'s chosen lists, ended ones too, for good; "all" tokens and other people\'s are unchanged; no entry but member_removed', async () => {
    const world = await worldOf("removal");
    const { admin, sam } = world;
    const depot = await projectCreatedBy(admin, "Harbour depot");
    const annex = await projectCreatedBy(admin, "Annex");
    const uma = await gateAccountOn(world.installed, { email: "uma@acme.test", name: "Uma Other" });
    for (const projectId of [depot, annex]) for (const { accountId } of [sam, uma]) await insertMembership(world.installed, { projectId, accountId, role: "viewer" });
    await seed(sam, "Two", { projects: [depot, annex] });
    await seed(sam, "One", { projects: [depot] });
    await seed(sam, "Ended", { projects: [depot], endedAt: Date.now() });
    await seed(sam, "All");
    await seed(uma, "Uma's", { projects: [depot] });
    const before = await tokens(world);
    const removal = { projectId: depot, memberId: sam.accountId, version: 1 };
    const entries = await written(world, async () => expect(await sent(admin, ROUTES.projectMemberRemove.path, removal)).toBe("ok"));
    expect(entries.map((entry) => entry.kind)).toEqual(["member_removed"]);
    expect(await sent(admin, ROUTES.projectMemberAdd.path, { projectId: depot, memberId: sam.accountId, role: "editor" })).toBe("ok");

    const shown = async (who: GateBrowser) =>
      Object.fromEntries((await listAt(world, who, Date.now())).map((token) => [token.name, [token.reach, token.state, token.projects.map(({ name }) => name)]]));
    expect(await shown(sam)).toEqual({
      Two: ["chosen", "active", ["Annex"]],
      One: ["chosen", "active", []],
      Ended: ["chosen", "revoked", []],
      All: ["all", "active", []],
    });
    expect(await shown(uma)).toEqual({ "Uma's": ["chosen", "active", ["Harbour depot"]] });
    expect(await tokens(world)).toEqual(before);
  });

  it("A chosen list that cannot be changed: the removal is undone, with its entry", async () => {
    const world = await worldOf("removal-rollback");
    const { admin, sam } = world;
    const depot = await projectCreatedBy(admin, "Harbour depot");
    await insertMembership(world.installed, { projectId: depot, accountId: sam.accountId, role: "viewer" });
    await seed(sam, "One", { projects: [depot] });
    await query(world, `CREATE TRIGGER no_drop BEFORE DELETE ON ${ACCESS_TOKEN_PROJECTS_TABLE} BEGIN SELECT RAISE(ABORT, 'refused for the test'); END`);
    const state = async () => [await query(world, `SELECT * FROM ${PROJECT_MEMBERS_TABLE}`), await listAt(world, sam, Date.now()), await log(world)];
    const before = await state();
    expect(await sent(admin, ROUTES.projectMemberRemove.path, { projectId: depot, memberId: sam.accountId, version: 1 })).toBe("may_have_been_saved");
    expect(await state()).toEqual(before);
  });
});

describe("a reset link and an administrator recovery code (D-3)", { timeout: 120_000 }, () => {
  for (const kind of ["issued", "emailed"] as const) {
    it(`An ${kind} reset link used: both live tokens ended by its holder, after its own entry, not marked; a refused use ends none`, async () => {
      const world = await worldOf(`reset-${kind}`);
      const { admin, sam } = world;
      await seed(sam, "First", { createdAt: Date.now() - 2 * HOUR });
      await seed(sam, "Second");
      await seed(admin, "Dana's");
      const secret = await resetLink(world, sam, kind);
      const entries = await written(world, async () => expect(await useLink(world, secret)).toBe("ok"));
      expect(namesOf(entries)).toEqual([["password_reset", undefined], ["token_revoked", "First"], ["token_revoked", "Second"]]);
      for (const entry of entries.slice(1)) {
        expect(entry).toMatchObject({ actor: { kind: "link_holder", ...NOBODY }, subject: subjectOf(sam) });
        expect(entry.detail).toEqual({ tokenId: await idOf(world, nameIn(entry)!), name: nameIn(entry), reason: "reset_link" });
        expect(marksOf(entry)).toEqual([]);
      }
      expect(words(entries[1]!)).toEqual({ who: "Holder of a reset link", what: "Access token revoked", detail: 'Account: Sam Standard (sam@acme.test). "First". A password reset link was used.' });
      await seed(sam, "Later");
      expect(await useLink(world, secret)).toBe("reset_link_unusable");
      const after = await tokens(world);
      for (const name of ["First", "Second"]) expect(after[name]).toMatchObject({ has_hash: 0, ended_reason: "reset_link" });
      for (const name of ["Later", "Dana's"]) expect(after[name]).toMatchObject({ has_hash: 1, ended_at: null });
    });
  }

  it("A recovery code used: both live tokens ended by its holder, after its own entry, not marked; a wrong code ends none", async () => {
    const world = await worldOf("recovery");
    const { admin, sam } = world;
    await seed(admin, "First", { createdAt: Date.now() - 2 * HOUR });
    await seed(admin, "Second");
    await seed(sam, "Sam's");
    const before = await tokens(world);
    const code = recoveryCode();
    expect(await recover(world, admin.email, code, recoveryCode())).toBe("admin_recovery_code_wrong");
    expect(await tokens(world)).toEqual(before);
    const entries = await written(world, async () => expect(await recover(world, admin.email, code)).toBe("ok"));
    expect(namesOf(entries)).toEqual([["admin_recovery_used", undefined], ["token_revoked", "First"], ["token_revoked", "Second"]]);
    for (const entry of entries.slice(1)) {
      expect(entry).toMatchObject({ actor: { kind: "code_holder", ...NOBODY }, subject: subjectOf(admin) });
      expect(entry.detail).toEqual({ tokenId: await idOf(world, nameIn(entry)!), name: nameIn(entry), reason: "recovery_code" });
      expect(marksOf(entry)).toEqual([]);
    }
    const after = await tokens(world);
    for (const name of ["First", "Second"]) expect(after[name]).toMatchObject({ has_hash: 0, ended_reason: "recovery_code" });
    expect(after["Sam's"]).toEqual(before["Sam's"]);
  });

  /** Runs `use` while the token's entry, the second it appends, cannot be written: all undone; then it works. */
  async function undoneThenUsed(world: World, who: GateBrowser, use: () => Promise<string>): Promise<void> {
    await seed(who, "A");
    const password = async () => (await query<{ hash: string }>(world, `SELECT password_hash AS hash FROM ${USERS_TABLE} WHERE id = ?`, who.accountId))[0]!.hash;
    const before = { hash: await password(), tokens: await tokens(world), log: await log(world) };
    await withAppendThrowing(world, 2, async () => expect(await use()).toBe("may_have_been_saved"));
    expect((await password()) === before.hash, "the password is unchanged").toBe(true);
    expect(await tokens(world)).toEqual(before.tokens);
    expect(await log(world)).toEqual(before.log);
    expect(await use(), "used again").toBe("ok");
    expect((await password()) === before.hash, "the password is changed").toBe(false);
    expect((await tokens(world)).A!.has_hash).toBe(0);
  }

  it("A token's entry that cannot be written: the reset link's use is undone, and the link can be used again", async () => {
    const world = await worldOf("reset-rollback");
    const secret = await resetLink(world, world.sam, "issued");
    await undoneThenUsed(world, world.sam, () => useLink(world, secret));
  });

  it("A token's entry that cannot be written: the recovery code's use is undone, and the code can be used again", async () => {
    const world = await worldOf("recovery-rollback");
    const { email } = world.admin;
    const code = recoveryCode();
    // A wrong code first, so that the code's issue is already in the log.
    expect(await recover(world, email, code, recoveryCode())).toBe("admin_recovery_code_wrong");
    await undoneThenUsed(world, world.admin, () => recover(world, email, code));
  });
});

describe("what ends no token (D-3)", { timeout: 120_000 }, () => {
  it("The person's own password change, sign-out everywhere else and two-step changes, and an administrator's role, email, sign-out and two-step changes", async () => {
    const world = await worldOf("unchanged");
    const { admin, installed } = world;
    let sam = world.sam;
    await seed(sam, "Kept");
    const before = await tokens(world);
    const kept = async (what: string) => {
      expect(await tokens(world), what).toEqual(before);
      expect(await tokenEntries(world), what).toEqual([]);
    };
    const newPassword = `pw-${randomCode()}`;
    const own = async (path: string, body: Record<string, unknown>) => {
      const response = await post(installed.env, path, body, { cookies: sam.cookies });
      expect(await codeOf(response.clone()), path).toBe("ok");
      sam = { ...sam, cookies: jarFrom(response, sam.cookies) };
      await kept(path);
    };
    const { accountId } = sam;
    await own(ROUTES.accountPassword.path, { accountId, currentPassword: GATE_PASSWORD, newPassword });
    await own(ROUTES.signOutOthers.path, { accountId });
    sam = { ...sam, cookies: (await turnedOnByRoutes(installed.env, sam.cookies, newPassword)).cookies };
    await kept("two-step on");
    await own(ROUTES.twoStepTurnOff.path, { accountId, password: newPassword });
    await turnedOnByRoutes(installed.env, sam.cookies, newPassword);
    const changes: [string, Record<string, unknown>][] = [
      [ROUTES.accountRole.path, { role: "administrator", version: 1 }],
      [ROUTES.accountRole.path, { role: "standard", version: 2 }],
      [ROUTES.accountEmail.path, { email: "sam.new@acme.test", version: 3 }],
      [ROUTES.accountSignOut.path, {}],
      [ROUTES.accountTwoStepReset.path, {}],
      [ROUTES.accountTwoStepRequire.path, { required: true, version: 4 }],
      [ROUTES.accountTwoStepRequire.path, { required: false, version: 5 }],
    ];
    for (const [path, body] of changes) {
      expect(await sent(admin, path, { userId: accountId, ...body }), path).toBe("ok");
      await kept(path);
    }
  });
});

describe("a lower longest lifetime (criterion 38)", { timeout: 120_000 }, () => {
  it("365 to 30 days: longer ones shortened or ended, counted from creation, oldest first after the setting's entry; shorter ones unchanged; both counted", async () => {
    const world = await worldOf("lower");
    const { admin, sam } = world;
    const now = Date.now();
    const made = { "1 hour": now - HOUR, "40 hours": now - 40 * HOUR, "400 hours": now - 400 * HOUR, "40 days": now - 40 * DAY };
    for (const [name, createdAt] of Object.entries(made)) await seed(sam, name, { createdAt, expiresAt: createdAt + 365 * DAY });
    await seed(admin, "Short", { createdAt: now - 5 * DAY, expiresAt: now + 25 * DAY - HOUR });
    const before = await tokens(world);
    let reply!: SettingsAgentAccessReply;
    const entries = await written(world, async () => (reply = await saveDays(world, 30)));
    expect([reply.shortened, reply.expired]).toEqual([3, 1]);
    expect(namesOf(entries)).toEqual([
      ["setting_changed", undefined],
      ["token_expired", "40 days"],
      ["token_shortened", "400 hours"],
      ["token_shortened", "40 hours"],
      ["token_shortened", "1 hour"],
    ]);
    const at = Date.parse(entries[0]!.at);
    for (const entry of entries.slice(1)) {
      expect(entry).toMatchObject({ actor: actorOf(admin), subject: subjectOf(sam) });
      expect(marksOf(entry)).toEqual(["administrative"]);
    }
    expect(entries[1]!.detail).toEqual({ tokenId: await idOf(world, "40 days"), name: "40 days", expiresAt: iso(at), maximumLowered: true, viaAdministration: true });
    const from = iso(made["1 hour"] + 365 * DAY);
    const to = iso(made["1 hour"] + 30 * DAY);
    expect(entries[4]!.detail).toEqual({ tokenId: await idOf(world, "1 hour"), name: "1 hour", from, to, viaAdministration: true });
    expect(words(entries[4]!)).toEqual({
      who: "Dana Admin",
      what: "Access token expires sooner",
      detail: `Account: Sam Standard (sam@acme.test). "1 hour". From <${from}> to <${to}>. The longest lifetime was lowered.`,
    });
    const after = await tokens(world);
    expect(after["40 days"]).toEqual({ ...before["40 days"], has_hash: 0, expires_at: at, shortened_at: at, ended_at: at, ended_reason: "expired" });
    for (const name of ["1 hour", "40 hours", "400 hours"] as const) expect(after[name]).toEqual({ ...before[name], expires_at: made[name] + 30 * DAY, shortened_at: at });
    expect(after.Short).toEqual(before.Short);
  });

  it("A new expiry exactly now ends the token, a millisecond later shortens it; one that ends exactly at the new expiry is unchanged", async () => {
    const world = await worldOf("lower-bound");
    const { admin, sam } = world;
    const at = Date.now();
    await seed(sam, "Now", { createdAt: at - 30 * DAY });
    await seed(sam, "Later", { createdAt: at - 30 * DAY + 1 });
    await seed(sam, "Equal", { createdAt: at - DAY, expiresAt: at + 29 * DAY });
    const actor = { accountId: admin.accountId, name: admin.name, via: null };
    const counts = await inObject(world, (instance, state) => state.storage.transactionSync(() => instance.tokens.lowerMaximum(30, actor, at)));
    expect(counts).toEqual({ shortened: 1, expired: 1 });
    const after = await tokens(world);
    expect([after.Now!.ended_at, after.Later!.ended_at, after.Later!.expires_at, after.Equal!.shortened_at]).toEqual([at, null, at + 1, null]);
  });

  it("A token made 100 days ago: expired now, with its reason; still listed 29 days later; gone 31 days later, and its row with it", async () => {
    const world = await worldOf("lower-old");
    await seed(world.sam, "Old", { createdAt: Date.now() - 100 * DAY, expiresAt: Date.now() + 265 * DAY });
    const reply = await saveDays(world, 30);
    expect([reply.shortened, reply.expired]).toEqual([0, 1]);
    const at = (await tokens(world)).Old!.ended_at!;
    const [listed, ...more] = await listAt(world, world.sam, at + 29 * DAY);
    expect(more).toEqual([]);
    expect(listed).toMatchObject({ name: "Old", state: "expired", reason: null, expiryLowered: true, expiresAt: iso(at) });
    expect(await listAt(world, world.sam, at + 31 * DAY)).toEqual([]);
    await runAt(world, at + 29 * DAY);
    expect(Object.keys(await tokens(world))).toEqual(["Old"]);
    await runAt(world, at + 31 * DAY);
    expect(await tokens(world)).toEqual({});
  });

  it("A shortened token says so before and after it expires; its own expiry is recorded by the installation without that reason", async () => {
    const world = await worldOf("lower-then-expires");
    await seed(world.sam, "Shortened", { expiresAt: Date.now() + 300 * DAY });
    await saveDays(world, 30);
    const { expires_at } = (await tokens(world)).Shortened!;
    const shown = async (at: number) => (await listAt(world, world.sam, at)).map((token) => [token.state, token.expiryLowered]);
    expect(await shown(expires_at - 1)).toEqual([["active", true]]);
    await runAt(world, expires_at);
    expect(await shown(expires_at)).toEqual([["expired", true]]);
    const last = (await tokenEntries(world)).at(-1)!;
    expect(last).toMatchObject({ kind: "token_expired", actor: INSTALLATION });
    expect(last.detail).toEqual({ tokenId: await idOf(world, "Shortened"), name: "Shortened", expiresAt: iso(expires_at) });
  });

  it("Turned off by the same save, and with agent access off already: shortened all the same", async () => {
    const world = await worldOf("lower-off");
    await seed(world.sam, "A", { expiresAt: Date.now() + 300 * DAY });
    expect((await saveDays(world, 200, false)).shortened).toBe(1);
    expect((await saveDays(world, 100, false)).shortened).toBe(1);
    expect((await tokenEntries(world)).map((entry) => entry.kind)).toEqual(["token_shortened", "token_shortened"]);
  });

  it("A higher maximum, the same one and turning agent access off and on change no token", async () => {
    const world = await worldOf("raise");
    await saveDays(world, 30);
    // Longer than the maximum, as none can be: only a lower maximum applies it, so this one shows what does not.
    await seed(world.sam, "A", { expiresAt: Date.now() + 400 * DAY });
    const before = await tokens(world);
    for (const [days, enabled] of [[30, false], [30, true], [365, true], [365, true]] as const) {
      const reply = await saveDays(world, days, enabled);
      expect([reply.shortened, reply.expired]).toEqual([0, 0]);
    }
    expect(await tokens(world)).toEqual(before);
    expect(await tokenEntries(world)).toEqual([]);
  });

  it("An entry of a token that cannot be written: the save is undone", async () => {
    const world = await worldOf("lower-rollback");
    await seed(world.sam, "A", { expiresAt: Date.now() + 300 * DAY });
    const before = await tokens(world);
    const body = { version: 1, enabled: true, maxDays: 30 };
    await withAppendThrowing(world, 2, async () => expect(await sent(world.admin, ROUTES.settingsAgentAccess.path, body)).toBe("may_have_been_saved"));
    expect(await tokens(world)).toEqual(before);
    expect((await inObject(world, (instance) => instance.agentAccess.group())).maxDays).toBe(365);
  });
});

describe("the one function that ends tokens (D-22)", { timeout: 120_000 }, () => {
  it("By an administrator, one token: revoked with that reason and marked; an ended one and an unknown one write nothing", async () => {
    const world = await worldOf("administrator");
    const { admin, sam } = world;
    const id = await seed(sam, "One");
    await seed(sam, "Other");
    const at = Date.now();
    for (const tokenId of [id, id, crypto.randomUUID()]) await endByAdministrator(world, tokenId, at);
    const entries = await tokenEntries(world);
    expect(namesOf(entries)).toEqual([["token_revoked", "One"]]);
    expect(entries[0]).toMatchObject({ actor: actorOf(admin), subject: subjectOf(sam) });
    expect(entries[0]!.detail).toEqual({ tokenId: id, name: "One", reason: "administrator", viaAdministration: true });
    const after = await tokens(world);
    expect(after.One).toMatchObject({ has_hash: 0, ended_at: at, ended_reason: "administrator" });
    expect(after.Other).toMatchObject({ has_hash: 1, ended_at: null });
  });

  const events: [string, (world: World, id: string) => Promise<unknown>][] = [
    ["its owner's revoke", ({ sam }, id) => revoke(sam, id)],
    ["an administrator's revoke", (world, id) => endByAdministrator(world, id)],
    ["a deactivation", (world) => deactivate(world)],
    ["a used reset link", async (world) => useLink(world, await resetLink(world, world.sam, "emailed"))],
    ["a lower maximum", (world) => saveDays(world, 30)],
  ];
  for (const [what, event] of events) {
    it(`A token past its own expiry, not recorded, found by ${what}: one token_expired by the installation, not marked, its end its expiry`, async () => {
      const world = await worldOf(`found-${what}`);
      const expiresAt = Date.now() - HOUR;
      const id = await seed(world.sam, "Past", { createdAt: expiresAt - 60 * DAY, expiresAt });
      const reply = await event(world, id);
      const entries = await tokenEntries(world);
      expect(namesOf(entries)).toEqual([["token_expired", "Past"]]);
      expect(entries[0]).toMatchObject({ actor: INSTALLATION, subject: subjectOf(world.sam) });
      expect(entries[0]!.detail).toEqual({ tokenId: id, name: "Past", expiresAt: iso(expiresAt) });
      expect(marksOf(entries[0]!)).toEqual([]);
      expect((await tokens(world)).Past).toMatchObject({ has_hash: 0, expires_at: expiresAt, shortened_at: null, ended_at: expiresAt, ended_reason: "expired" });
      if (what === "a lower maximum") expect(reply).toMatchObject({ shortened: 0, expired: 0 });
    });
  }

  it("Tokens of one name are told apart by the id in each entry: expired by itself, revoked, expired by a lower maximum and shortened", async () => {
    const world = await worldOf("one-name");
    const { sam } = world;
    const now = Date.now();
    const year = (createdAt: number) => ({ createdAt, expiresAt: createdAt + 365 * DAY });
    const revoked = await seed(sam, "Twin");
    const kept = await seed(sam, "Twin", { expiresAt: now + 20 * DAY });
    const past = await seed(sam, "Twin", { createdAt: now - 60 * DAY, expiresAt: now - HOUR });
    const [ended, shortened] = [await seed(sam, "Twin", year(now - 40 * DAY)), await seed(sam, "Twin", year(now - 2 * DAY))];
    // First, since a route would set the job's due time, already past.
    await inObject(world, (instance, state) => state.storage.transactionSync(() => instance.tokens.expire(past, Date.now())));
    expect(await revoke(sam, revoked)).toBe("ok");
    expect(await saveDays(world, 30)).toMatchObject({ shortened: 1, expired: 1 });
    const entries = await tokenEntries(world);
    expect(entries.map((entry) => [entry.kind, entry.actor.kind, nameIn(entry), idIn(entry)])).toEqual([
      ["token_expired", "installation", "Twin", past],
      ["token_revoked", "account", "Twin", revoked],
      ["token_expired", "account", "Twin", ended],
      ["token_shortened", "account", "Twin", shortened],
    ]);
    expect(entries.some((entry) => idIn(entry) === kept)).toBe(false);
  });

  it("The log takes neither the installation nor a network address as the actor of token_shortened", async () => {
    const world = await worldOf("log-actor");
    const tried = await inObject(world, (instance) => {
      const append = (actor: Parameters<Installation["activityLog"]["append"]>[0]["actor"], networkAddress: string | null) => {
        try {
          const detail = { name: "A", from: iso(2), to: iso(1), viaAdministration: true };
          instance.activityLog.append({ kind: "token_shortened", actor, subject: subjectOf(world.sam), networkAddress, detail }, Date.now());
          return "written";
        } catch {
          return "refused";
        }
      };
      return [append(actorOf(world.admin), null), append({ kind: "installation" }, null), append({ kind: "network" }, "192.0.2.17")];
    });
    expect(tried).toEqual(["written", "refused", "refused"]);
  });
});

describe("the job (criteria 22 and 51)", { timeout: 120_000 }, () => {
  it("Before, at and after an expiry, two at the same time, the object restarted between: one entry for each token, once", async () => {
    const world = await worldOf("expiry");
    const at = world.time.now + DAY;
    await seed(world.sam, "First", { createdAt: at - 3 * DAY, expiresAt: at });
    await seed(world.sam, "Second", { createdAt: at - 2 * DAY, expiresAt: at });
    await seed(world.admin, "Later", { expiresAt: at + DAY });
    await setDue(world);
    expect([await due(world), await alarm(world)]).toEqual([at, at]);
    await runAt(world, at - 1);
    expect(await tokenEntries(world), "before").toEqual([]);

    await evictDurableObject(world.installed.stub);
    await setClock(world);
    await setDue(world);
    expect(await due(world)).toBe(at);
    await fire(world, at);
    const entries = await tokenEntries(world);
    expect(namesOf(entries)).toEqual([["token_expired", "First"], ["token_expired", "Second"]]);
    for (const entry of entries) {
      expect(entry).toMatchObject({ actor: INSTALLATION, at: iso(at), subject: subjectOf(world.sam), detail: { expiresAt: iso(at) } });
      expect(marksOf(entry)).toEqual([]);
    }
    const stored = await tokens(world);
    for (const name of ["First", "Second"]) expect(stored[name]).toMatchObject({ has_hash: 0, ended_at: at, ended_reason: "expired" });
    expect(stored.Later).toMatchObject({ has_hash: 1, ended_at: null });
    expect(await due(world)).toBe(at + DAY);

    await evictDurableObject(world.installed.stub);
    await setClock(world);
    await runAt(world, at + 1);
    expect(await tokenEntries(world), "run again").toEqual(entries);
    expect(await tokens(world)).toEqual(stored);
  });

  it("The clock set back during a run: the time that fired is not set again, so the expiry is still recorded, an hour late at its own time", async () => {
    const world = await worldOf("clock-back");
    const at = world.time.now + DAY;
    await seed(world.sam, "A", { expiresAt: at });
    await setDue(world);
    await fire(world, at, at - HOUR);
    expect(await tokenEntries(world)).toEqual([]);
    expect([await due(world), await alarm(world)]).toEqual([at + 1, at + 1]);
    await fire(world, at + HOUR);
    const [entry, ...more] = await tokenEntries(world);
    expect(more).toEqual([]);
    expect(entry).toMatchObject({ at: iso(at + HOUR), detail: { name: "A", expiresAt: iso(at) } });
    expect((await tokens(world)).A!.ended_at).toBe(at);
  });

  it("The email job due at the same time: both run, and neither removes the other's next time", async () => {
    const world = await worldOf("with-email");
    const at = world.time.now + DAY;
    await seed(world.sam, "A", { expiresAt: at });
    await setDue(world);
    let emailRuns = 0;
    await inObject(world, async (instance) => {
      const schedule = instance["schedule"];
      instance.emailJob.run = async () => {
        emailRuns += 1;
        await schedule.schedule("email", at + HOUR);
      };
      await schedule.schedule("email", at);
    });
    await fire(world, at);
    expect(emailRuns).toBe(1);
    expect(await tokenEntries(world)).toHaveLength(1);
    expect(await inObject(world, (instance) => instance["schedule"].entries())).toEqual([
      { kind: "email", dueAt: at + HOUR },
      { kind: ACCESS_TOKENS_JOB_KIND, dueAt: at + LISTED },
    ]);
    expect(await alarm(world)).toBe(at + HOUR);
  });

  it("30 days after the end less a second the token is there; at 30 days it is gone with its projects, others stay, and after the last one nothing is scheduled", async () => {
    const world = await worldOf("thirty-days");
    const { sam } = world;
    const endedAt = world.time.now;
    await seed(sam, "Ended", { createdAt: endedAt - DAY, endedAt, projects: [crypto.randomUUID(), crypto.randomUUID()] });
    await seed(sam, "Next", { createdAt: endedAt - DAY, endedAt: endedAt + HOUR, projects: [crypto.randomUUID()] });
    await setDue(world);
    expect(await due(world)).toBe(endedAt + LISTED);
    await runAt(world, endedAt + LISTED - SECOND);
    expect([Object.keys(await tokens(world)), await chosenCount(world)]).toEqual([["Ended", "Next"], 3]);
    expect([(await listAt(world, sam, endedAt + LISTED - SECOND)).length, (await listAt(world, sam, endedAt + LISTED)).length], "the list agrees").toEqual([2, 1]);
    await fire(world, endedAt + LISTED + SECOND);
    expect([Object.keys(await tokens(world)), await chosenCount(world), await due(world)]).toEqual([["Next"], 1, endedAt + HOUR + LISTED]);
    await fire(world, endedAt + HOUR + LISTED);
    expect([await tokens(world), await chosenCount(world), await due(world), await alarm(world)]).toEqual([{}, 0, null, null]);
    expect(await tokenEntries(world), "a deletion is not logged").toEqual([]);
  });

  it("An alarm later than both: the expiry is recorded and the row deleted in one run", async () => {
    const world = await worldOf("very-late");
    const at = world.time.now + DAY;
    await seed(world.sam, "A", { expiresAt: at });
    await setDue(world);
    await fire(world, at + 31 * DAY);
    expect(namesOf(await tokenEntries(world))).toEqual([["token_expired", "A"]]);
    expect([await tokens(world), await due(world)]).toEqual([{}, null]);
  });

  it("A row that fails costs itself alone and one log line naming the event; it comes again in a minute, and no other operation brings that forward", async () => {
    const world = await worldOf("row-fault");
    const { sam } = world;
    const at = world.time.now + DAY;
    const broken = await seed(sam, "Broken", { createdAt: at - 3 * DAY, expiresAt: at });
    await seed(sam, "Fine", { createdAt: at - 2 * DAY, expiresAt: at });
    const other = await seed(sam, "Other", { expiresAt: at + DAY });
    await query(world, `UPDATE ${ACCESS_TOKENS_TABLE} SET account_id = 'nobody' WHERE id = ?`, broken);
    await setDue(world);
    expect(await linesOf(() => fire(world, at))).toEqual([ROW_FAILED]);
    let stored = await tokens(world);
    expect([stored.Broken!.has_hash, stored.Broken!.ended_at, stored.Fine!.ended_at]).toEqual([1, null, at]);
    expect(await due(world)).toBe(at + MINUTE);

    world.time.now = at + SECOND;
    expect(await revoke(sam, other)).toBe("ok");
    expect(await due(world), "kept by another operation").toBe(at + MINUTE);
    await query(world, `UPDATE ${ACCESS_TOKENS_TABLE} SET account_id = ? WHERE id = ?`, sam.accountId, broken);
    expect(await linesOf(() => fire(world, at + MINUTE))).toEqual([]);
    stored = await tokens(world);
    expect(stored.Broken).toMatchObject({ has_hash: 0, ended_at: at });
  });

  it("A row that cannot be deleted: rolled back with its projects, one log line, again in a minute", async () => {
    const world = await worldOf("delete-fault");
    const endedAt = world.time.now;
    await seed(world.sam, "A", { createdAt: endedAt - DAY, endedAt, projects: [crypto.randomUUID()] });
    await query(world, `CREATE TRIGGER no_delete BEFORE DELETE ON ${ACCESS_TOKENS_TABLE} BEGIN SELECT RAISE(ABORT, 'refused for the test'); END`);
    await setDue(world);
    expect(await linesOf(() => fire(world, endedAt + LISTED))).toEqual([ROW_FAILED]);
    expect([Object.keys(await tokens(world)), await chosenCount(world)]).toEqual([["A"], 1]);
    expect(await due(world)).toBe(endedAt + LISTED + MINUTE);
  });

  it("A fault of the run itself: nothing escapes, one log line naming the event, again in a minute", async () => {
    const world = await worldOf("run-fault");
    const at = world.time.now + DAY;
    await seed(world.sam, "A", { expiresAt: at });
    await setDue(world);
    await inObject(world, (instance) => {
      instance.tokens.pastExpiry = () => {
        throw new Error("refused for the test");
      };
    });
    expect(await linesOf(() => fire(world, at))).toEqual([JOB_FAILED]);
    expect(await due(world)).toBe(at + MINUTE);
  });

  it("The object's own alarm, on the real clock, records an expiry and is set for the deletion", async () => {
    const world = await worldOf("real-alarm");
    await inObject(world, ({ tokenJob }) => void (tokenJob.clock = { now: () => Date.now() }));
    const at = Date.now() + 5 * SECOND;
    await seed(world.sam, "A", { expiresAt: at });
    await setDue(world);
    const set = await alarm(world);
    expect([set, Date.now() < at], "set for the expiry, still ahead").toEqual([at, true]);
    await expect.poll(async () => namesOf(await tokenEntries(world)), { timeout: 20_000 }).toEqual([["token_expired", "A"]]);
    expect((await tokens(world)).A!.ended_at).toBe(at);
    await expect.poll(() => alarm(world), { timeout: 10_000 }).toBe(at + LISTED);
  });
});

describe("the due time", { timeout: 120_000 }, () => {
  it("Is set after a token is made, and after its owner ends it: the expiry, then 30 days after the end", async () => {
    const world = await worldOf("due-own");
    const { sam } = world;
    const values = { name: "Made", kind: "read", projects: "all", expiresInDays: 3, currentPassword: GATE_PASSWORD };
    expect(await sent(sam, ROUTES.accessTokenCreate.path, values)).toBe("ok");
    const [row] = await query<{ id: string; expires_at: number }>(world, `SELECT id, expires_at FROM ${ACCESS_TOKENS_TABLE}`);
    expect([await due(world), await alarm(world)]).toEqual([row!.expires_at, row!.expires_at]);
    expect(await revoke(sam, row!.id)).toBe("ok");
    expect(await due(world)).toBe((await tokens(world)).Made!.ended_at! + LISTED);
  });

  const endings: [AccessTokenRevokedReason, (world: World) => Promise<unknown>][] = [
    ["deactivated", (world) => deactivate(world)],
    ["reset_link", async (world) => useLink(world, await resetLink(world, world.sam, "emailed"))],
    ["recovery_code", (world) => recover(world, world.admin.email, recoveryCode())],
  ];
  for (const [reason, event] of endings) {
    it(`Is set after the tokens are ended with the reason ${reason}`, async () => {
      const world = await worldOf(`due-${reason}`);
      await seed(reason === "recovery_code" ? world.admin : world.sam, "A");
      expect(await event(world)).toBe("ok");
      const { A } = await tokens(world);
      expect([A!.ended_reason, await due(world)]).toEqual([reason, A!.ended_at! + LISTED]);
    });
  }

  it("Is set after a lower maximum: the new expiry", async () => {
    const world = await worldOf("due-lower");
    const createdAt = Date.now() - HOUR;
    await seed(world.sam, "A", { createdAt, expiresAt: createdAt + 300 * DAY });
    await saveDays(world, 7);
    expect(await due(world)).toBe(createdAt + 7 * DAY);
  });

  it("Is not set by a refused operation, nor by a new token refused for its days", async () => {
    const world = await worldOf("due-refused");
    const { admin, sam } = world;
    await seed(sam, "A");
    expect(await revoke(sam, crypto.randomUUID())).toBe("access_token_not_found");
    expect(await deactivate(world, 9)).toBe("user_changed");
    expect(await useLink(world, (await prepareResetLink()).secret)).toBe("reset_link_unusable");
    expect(await recover(world, admin.email, recoveryCode(), recoveryCode())).toBe("admin_recovery_code_wrong");
    expect(await sent(admin, ROUTES.settingsAgentAccess.path, { version: 9, enabled: true, maxDays: 30 })).toBe("settings_changed");
    expect(await complete(world, sam, await ticketFor(world, sam), 366)).toEqual({ ok: true, value: { refused: "token_expiry", maxDays: 365 } });
    expect(await due(world)).toBeNull();
  });
});

// Pull request 39, round 1: the account change is stored before the due time is set, so a fault there may not turn
// the reply into an error. Each way of failing, and the due time it leaves in the table while the alarm is not set.
describe("a due time that cannot be set after the change was made", { timeout: 120_000 }, () => {
  const refuse = () => {
    throw new Error("refused for the test");
  };
  const faults: [string, "none" | "new", (instance: Installation, state: DurableObjectState) => () => void][] = [
    [
      "at once, reading when the job is next needed",
      "none",
      (instance) => {
        instance.tokens.nextDue = refuse;
        return () => void delete (instance.tokens as { nextDue?: unknown }).nextDue;
      },
    ],
    [
      "at once, reading the alarm schedule",
      "none",
      (instance) => {
        const schedule = instance["schedule"];
        schedule.entries = refuse;
        return () => void delete (schedule as { entries?: unknown }).entries;
      },
    ],
    [
      "later, storing the due time",
      "none",
      (_instance, { storage }) => {
        storage.sql.exec("CREATE TRIGGER no_due BEFORE INSERT ON _alarm_schedule BEGIN SELECT RAISE(ABORT, 'refused for the test'); END");
        return () => void storage.sql.exec("DROP TRIGGER no_due");
      },
    ],
    ...(["getAlarm", "setAlarm"] as const).map((method): (typeof faults)[number] => [
      `later, in the alarm's ${method}`,
      "new",
      (instance) => {
        const schedule = instance["schedule"] as unknown as { storage: DurableObjectStorage };
        const { storage } = schedule;
        const refused = { sql: storage.sql, getAlarm: () => storage.getAlarm(), setAlarm: (at: number) => storage.setAlarm(at), [method]: () => Promise.reject(new Error("refused for the test")) };
        schedule.storage = refused as unknown as DurableObjectStorage;
        return () => void (schedule.storage = storage);
      },
    ]),
  ];

  /** Runs `work` while the due time cannot be set. Answers its result and the console lines written meanwhile. */
  async function whileRefused<T>(world: World, fault: (typeof faults)[number][2], work: () => Promise<T>): Promise<{ done: T; written: string[] }> {
    let restore = () => {};
    await inObject(world, (instance, state) => void (restore = fault(instance, state)));
    const before = lines.length;
    try {
      const done = await work();
      return { done, written: lines.slice(before) };
    } finally {
      await inObject(world, () => restore());
    }
  }
  const make = (who: GateBrowser, name: string, expiresInDays: number) =>
    post(
      who.installed.env,
      ROUTES.accessTokenCreate.path,
      { accountId: who.accountId, name, kind: "read", projects: "all", expiresInDays, currentPassword: GATE_PASSWORD },
      { cookies: who.cookies },
    );
  /** The due time stored and the alarm, after the fault and after the next token operation, whose own token ends later than `at`. */
  async function expectSetByTheNext(world: World, left: "none" | "new", at: number): Promise<void> {
    expect([await due(world), await alarm(world)], "after the fault").toEqual([left === "new" ? at : null, null]);
    expect(await codeOf(await make(world.admin, "Next", 200))).toBe("ok");
    expect([await due(world), await alarm(world)], "after the next operation").toEqual([at, at]);
  }

  for (const [what, left, fault] of faults) {
    it(`A new token, failing ${what}: the reply holds the token, which works; one log line naming the event; set by the next operation`, async () => {
      const world = await worldOf(`due-fault-create-${what}`);
      const { sam, installed } = world;
      const { done: response, written: logged } = await whileRefused(world, fault, () => make(sam, "Made", 3));
      expect(Object.keys(await tokens(world)), "stored").toEqual(["Made"]);
      expect(await codeOf(response.clone())).toBe("ok");
      const { token } = (await response.json()) as { token: string };
      expect(await codeOf(await send(installed, ROUTES.projects.path, { authorization: bearer({ token }) }))).toBe("ok");
      expect(logged).toEqual([DUE_FAILED]);
      await expectSetByTheNext(world, left, (await tokens(world)).Made!.expires_at);
    });

    it(`A used reset link, failing ${what}: answered as used, the new password signs in; one log line naming the event; set by the next operation`, async () => {
      const world = await worldOf(`due-fault-link-${what}`);
      const { sam, installed } = world;
      await seed(sam, "A");
      const [secret, password] = [await resetLink(world, sam, "emailed"), `pw-${randomCode()}`];
      const { done: code, written: logged } = await whileRefused(world, fault, async () => codeOf(await post(installed.env, ROUTES.resetLinkUse.path, { secret, password })));
      const { A } = await tokens(world);
      expect(A!.ended_reason, "stored").toBe("reset_link");
      expect(await codeOf(await signIn(installed.env, sam.email, password))).toBe("ok");
      expect(code).toBe("ok");
      expect(logged).toEqual([DUE_FAILED]);
      await expectSetByTheNext(world, left, A!.ended_at! + LISTED);
    });
  }

  it("An operation that itself fails or is refused still answers so, and is not logged as this", async () => {
    const world = await worldOf("due-fault-operation");
    const id = await seed(world.sam, "A");
    const { done: codes, written: logged } = await whileRefused(world, faults[0]![2], async () => {
      const refused = await revoke(world.sam, crypto.randomUUID());
      let failed = "";
      await withAppendThrowing(world, 1, async () => void (failed = await revoke(world.sam, id)));
      return [refused, failed];
    });
    expect(codes).toEqual(["access_token_not_found", "may_have_been_saved"]);
    expect(logged).not.toContain(DUE_FAILED);
    expect((await tokens(world)).A!.ended_at).toBeNull();
  });
});
