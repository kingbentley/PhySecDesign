import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { AccessTokenEntry } from "../shared/accessTokens";
import type { AccountDetailReply, AccountsReply } from "../shared/accounts";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { ROUTES } from "../shared/routes";
import { randomHex } from "../server/auth/session";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import type { Installation } from "../server/installation/Installation";
import { ACCESS_TOKENS_JOB_KIND } from "../server/installation/tokenJob";
import { ACCESS_TOKEN_PROJECTS_TABLE, ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import { gateAccountOn, gateAdministrator, get, insertMembership, post, projectCreatedBy, type GateBrowser, type Wrap } from "./signin-helpers";

// Access tokens for administrators (story 1.19, build 4b; D-3, D-18): ending a person's token, and what the Users
// read and the detail say of tokens. Supports criteria 21 and 36. The Users read at its cap is in
// account-users-read.test.ts.
//
// Tokens are written straight to the table, so that their times can be chosen; each with a made-up hash, which no
// assertion prints: a row is read with whether it holds one, and a reply is searched with `includes`.

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const REVOKE_PATH = "/api/v1/accounts/tokens/revoke";

interface World {
  admin: GateBrowser;
  sam: GateBrowser;
}

const inObject = <T>({ admin }: Pick<World, "admin">, run: (instance: Installation, state: DurableObjectState) => T | Promise<T>): Promise<T> =>
  runInDurableObject(admin.installed.stub, run);

/** An administrator and a standard user, agent access on unless `enabled` says otherwise. */
async function worldOf(name: string, { enabled = true, wrap }: { enabled?: boolean; wrap?: Wrap } = {}): Promise<World> {
  const admin = await gateAdministrator(`tokens-admin:${name}`, wrap);
  const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
  await inObject({ admin }, (_instance, state) => void state.storage.sql.exec(`INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (1, 1, ?, 365)`, enabled ? 1 : 0));
  return { admin, sam };
}

interface Seed {
  createdAt?: number;
  expiresAt?: number;
  endedAt?: number;
  reason?: string;
  projects?: string[];
  hash?: string;
}

/** Writes a token straight to the table, with no due time set. Answers its id. */
async function seed(who: GateBrowser, name: string, values: Seed = {}): Promise<string> {
  const id = crypto.randomUUID();
  const createdAt = values.createdAt ?? Date.now() - HOUR;
  await runInDurableObject(who.installed.stub, (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${ACCESS_TOKENS_TABLE} (id, hash, account_id, name, kind, reach, created_at, expires_at, ended_at, ended_reason)
       VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)`,
      id,
      values.endedAt === undefined ? (values.hash ?? randomHex(32)) : null,
      who.accountId,
      name,
      values.projects ? "chosen" : "all",
      createdAt,
      values.expiresAt ?? createdAt + 90 * DAY,
      values.endedAt ?? null,
      values.endedAt === undefined ? null : (values.reason ?? "owner"),
    );
    for (const project of values.projects ?? []) state.storage.sql.exec(`INSERT INTO ${ACCESS_TOKEN_PROJECTS_TABLE} (token_id, project_id) VALUES (?, ?)`, id, project);
  });
  return id;
}

type Row = { id: string; has_hash: number; expires_at: number; ended_at: number | null; ended_reason: string | null };
/** Every token's row by its id, with whether it still holds a hash. */
async function rows(world: World): Promise<Record<string, Row>> {
  const found = await inObject(world, (_instance, state) =>
    state.storage.sql.exec<Row>(`SELECT id, hash IS NOT NULL AS has_hash, expires_at, ended_at, ended_reason FROM ${ACCESS_TOKENS_TABLE}`).toArray(),
  );
  return Object.fromEntries(found.map((row) => [row.id, row]));
}

/** Every entry of the log, oldest first. */
const log = (world: World): Promise<ActivityEntry[]> => inObject(world, (instance) => instance.activityLog.read({}, null, 500).entries.slice().reverse());
/** The entries written by `work`, oldest first. */
async function written(world: World, work: () => Promise<unknown>): Promise<ActivityEntry[]> {
  const before = (await log(world)).length;
  await work();
  return (await log(world)).slice(before);
}

/** A refusal's code, or the token's entry. Never prints another body. */
async function outcome(response: Response): Promise<string | AccessTokenEntry> {
  const body = (await response.json()) as { error?: { code: string }; entry?: AccessTokenEntry };
  return response.status === 200 ? body.entry! : body.error!.code;
}
const revokeBy = (who: GateBrowser, userId: string, tokenId: string, options: { accountId?: string; origin?: string; cookies?: Record<string, string> } = {}) =>
  post(
    who.installed.env,
    REVOKE_PATH,
    { accountId: options.accountId ?? who.accountId, userId, tokenId },
    { cookies: options.cookies ?? who.cookies, ...(options.origin ? { origin: options.origin } : {}) },
  ).then(outcome);

async function usersRead({ admin }: World): Promise<AccountsReply> {
  const response = await get(admin.installed.env, ROUTES.accounts.path, { cookies: admin.cookies });
  expect(response.status).toBe(200);
  return (await response.json()) as AccountsReply;
}
const activeOf = async (world: World, who: GateBrowser) => (await usersRead(world)).accounts.find((entry) => entry.id === who.accountId)!.activeTokens;
async function detailOf({ admin }: World, who: GateBrowser): Promise<AccountDetailReply> {
  const response = await get(admin.installed.env, `${ROUTES.accountDetail.path}?userId=${who.accountId}`, { cookies: admin.cookies });
  expect(response.status).toBe(200);
  return (await response.json()) as AccountDetailReply;
}
const deactivate = async ({ admin }: World, who: GateBrowser) => {
  const response = await post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: who.accountId, version: 1 }, { cookies: admin.cookies });
  expect(response.status).toBe(200);
};

const actorOf = (who: GateBrowser) => ({ kind: "account", id: who.accountId, name: who.name, email: who.email, via: null });
const subjectOf = (who: GateBrowser) => ({ id: who.accountId, name: who.name, email: who.email });

describe("an administrator ends a person's token", { timeout: 120_000 }, () => {
  it("Is declared as administrator only, bound to the page's account, counted as use, with wording.md's summary", () => {
    expect(ROUTES.accountTokenRevoke).toMatchObject({
      id: "accountTokenRevoke",
      method: "POST",
      path: REVOKE_PATH,
      class: "administratorOnly",
      bindsAccount: true,
      countsAsUse: true,
      summary: "Revokes an access token of the named account.",
    });
  });

  it("A user's and the administrator's own: ended now, the hash gone, one entry each, marked as administrative; the others stay", async () => {
    const world = await worldOf("revoke");
    const { admin, sam } = world;
    const other = await seed(sam, "Other");
    for (const [who, name] of [[sam, "Sam's"], [admin, "Dana's"]] as const) {
      const tokenId = await seed(who, name);
      let answered: string | AccessTokenEntry = "";
      const entries = await written(world, async () => (answered = await revokeBy(admin, who.accountId, tokenId)));
      expect(answered, name).toMatchObject({ id: tokenId, name, kind: "draft", reach: "all", state: "revoked", reason: "administrator" });
      expect(entries.map((entry) => entry.kind)).toEqual(["token_revoked"]);
      expect(entries[0]).toMatchObject({ actor: actorOf(admin), subject: subjectOf(who) });
      expect(entries[0]!.detail).toEqual({ tokenId, name, reason: "administrator", viaAdministration: true });
      expect(marksOf(entries[0]!)).toEqual(["administrative"]);
      expect(describeEntry(entries[0]!, (iso) => iso).detail).toBe(`Account: ${who.name} (${who.email}). "${name}". Revoked by an administrator.`);
      expect((await rows(world))[tokenId]).toMatchObject({ has_hash: 0, ended_reason: "administrator", ended_at: Date.parse(entries[0]!.at) });
    }
    expect((await rows(world))[other]).toMatchObject({ has_hash: 1, ended_at: null });
  });

  it("One recorded as ended: success, nothing written, its end and reason as they were; a deactivated person's and the owner's own", async () => {
    const world = await worldOf("ended");
    const { admin, sam } = world;
    const byDeactivation = await seed(sam, "Deactivated");
    const byOwner = await seed(sam, "Owner", { endedAt: Date.now() - DAY });
    const expired = await seed(sam, "Expired", { createdAt: Date.now() - 3 * DAY, expiresAt: Date.now() - DAY, endedAt: Date.now() - DAY, reason: "expired" });
    await deactivate(world, sam);
    const before = await rows(world);
    const entries = await written(world, async () => {
      expect(await revokeBy(admin, sam.accountId, byDeactivation)).toMatchObject({ state: "revoked", reason: "deactivated" });
      expect(await revokeBy(admin, sam.accountId, byOwner)).toMatchObject({ state: "revoked", reason: "owner" });
      expect(await revokeBy(admin, sam.accountId, expired)).toMatchObject({ state: "expired", reason: null });
    });
    expect(entries).toEqual([]);
    expect(await rows(world)).toEqual(before);
  });

  it("One that ended too long ago for any list: answered as it is, nothing written", async () => {
    const world = await worldOf("unlisted");
    const { admin, sam } = world;
    const tokenId = await seed(sam, "Unlisted", { createdAt: Date.now() - 90 * DAY, endedAt: Date.now() - 31 * DAY });
    const before = await rows(world);
    // The store directly, since the route would set the job's due time, already past, and the alarm delete the row.
    const entries = await written(world, async () => {
      const { entry } = await inObject(world, (instance, state) =>
        state.storage.transactionSync(() => instance.accountAdmin.revokeToken(sam.accountId, tokenId, { accountId: admin.accountId, name: admin.name, via: null }, Date.now())),
      );
      expect(entry).toMatchObject({ id: tokenId, state: "revoked", reason: "owner" });
    });
    expect(entries).toEqual([]);
    expect(await rows(world)).toEqual(before);
  });

  it("One limited to chosen projects: the reply names those its owner is a member of, not the administrator's", async () => {
    const world = await worldOf("chosen");
    const { admin, sam } = world;
    const depot = await projectCreatedBy(admin, "Harbour depot");
    const annex = await projectCreatedBy(admin, "Annex");
    for (const projectId of [depot, annex]) await insertMembership(admin.installed, { projectId, accountId: admin.accountId, role: "editor" });
    await insertMembership(admin.installed, { projectId: depot, accountId: sam.accountId, role: "viewer" });
    const tokenId = await seed(sam, "Sam's", { projects: [depot, annex] });
    expect(await revokeBy(admin, sam.accountId, tokenId)).toMatchObject({ state: "revoked", reach: "chosen", projects: [{ id: depot, name: "Harbour depot" }] });
  });

  it("One past its own expiry, not recorded: success, recorded as expired at its expiry, by this installation, not marked", async () => {
    const world = await worldOf("past-expiry");
    const { admin, sam } = world;
    const expiresAt = Date.now() - HOUR;
    const tokenId = await seed(sam, "Late", { createdAt: expiresAt - DAY, expiresAt });
    const entries = await written(world, async () => expect(await revokeBy(admin, sam.accountId, tokenId)).toMatchObject({ state: "expired", reason: null }));
    expect(entries.map((entry) => [entry.kind, entry.actor.kind, marksOf(entry)])).toEqual([["token_expired", "installation", []]]);
    expect((await rows(world))[tokenId]).toMatchObject({ has_hash: 0, ended_at: expiresAt, ended_reason: "expired" });
  });

  it("Another person's than the one named and an unknown one: the same access_token_not_found; an unknown account: account_not_found first; nothing written", async () => {
    const world = await worldOf("not-found");
    const { admin, sam } = world;
    const sams = await seed(sam, "Sam's");
    const danas = await seed(admin, "Dana's");
    const before = await rows(world);
    const entries = await written(world, async () => {
      expect(await revokeBy(admin, admin.accountId, sams)).toBe("access_token_not_found");
      expect(await revokeBy(admin, sam.accountId, danas)).toBe("access_token_not_found");
      expect(await revokeBy(admin, sam.accountId, crypto.randomUUID())).toBe("access_token_not_found");
      expect(await revokeBy(admin, crypto.randomUUID(), sams)).toBe("account_not_found");
      expect(await revokeBy(admin, crypto.randomUUID(), crypto.randomUUID())).toBe("account_not_found");
    });
    expect(entries).toEqual([]);
    expect(await rows(world)).toEqual(before);
  });

  it("A standard user, for their own token too, no session, another account's page, another origin, no token id: refused, nothing ended", async () => {
    const world = await worldOf("refused");
    const { admin, sam } = world;
    const sams = await seed(sam, "Sam's");
    const danas = await seed(admin, "Dana's");
    const before = await rows(world);
    expect(await revokeBy(sam, sam.accountId, sams)).toBe("administrator_only");
    expect(await revokeBy(sam, admin.accountId, danas)).toBe("administrator_only");
    expect(await revokeBy(admin, sam.accountId, sams, { cookies: {} })).toBe("not_signed_in");
    expect(await revokeBy(admin, sam.accountId, sams, { accountId: sam.accountId })).toBe("account_changed");
    expect(await revokeBy(admin, sam.accountId, sams, { origin: "https://evil.example.test" })).toBe("origin_refused");
    expect(await revokeBy(admin, sam.accountId, "")).toBe("invalid_input");
    expect(await rows(world)).toEqual(before);
  });

  it("With agent access off: ended all the same", async () => {
    const world = await worldOf("off", { enabled: false });
    const tokenId = await seed(world.sam, "Sam's");
    expect(await revokeBy(world.admin, world.sam.accountId, tokenId)).toMatchObject({ state: "revoked", reason: "administrator" });
    expect((await rows(world))[tokenId]).toMatchObject({ has_hash: 0, ended_reason: "administrator" });
  });

  it("An entry that cannot be written: may_have_been_saved, and the token stays as it was", async () => {
    const world = await worldOf("rollback");
    const tokenId = await seed(world.sam, "Sam's");
    const before = await rows(world);
    await inObject(world, (instance) => {
      instance.activityLog.append = () => {
        throw new Error("append refused for the test");
      };
    });
    expect(await revokeBy(world.admin, world.sam.accountId, tokenId)).toBe("may_have_been_saved");
    await inObject(world, (instance) => void delete (instance.activityLog as { append?: unknown }).append);
    expect(await rows(world)).toEqual(before);
    expect(await revokeBy(world.admin, world.sam.accountId, tokenId)).toMatchObject({ state: "revoked" });
  });

  it("Sets when the job next runs: 30 days after the end; a refusal sets nothing", async () => {
    const world = await worldOf("due");
    const tokenId = await seed(world.sam, "Sam's");
    const due = () => inObject(world, (instance) => instance["schedule"].entries().find(({ kind }) => kind === ACCESS_TOKENS_JOB_KIND)?.dueAt ?? null);
    expect(await revokeBy(world.admin, world.sam.accountId, crypto.randomUUID())).toBe("access_token_not_found");
    expect(await due()).toBeNull();
    await revokeBy(world.admin, world.sam.accountId, tokenId);
    expect(await due()).toBe((await rows(world))[tokenId]!.ended_at! + 30 * DAY);
  });

  it("Is not sent again after a reset of the object: one call, may_have_been_saved", async () => {
    const world = await worldOf("reset", {
      wrap: async (name, _init, send) => {
        const response = await send();
        if (name !== "revokeAccountToken") return response;
        await response.arrayBuffer();
        throw Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
      },
    });
    const tokenId = await seed(world.sam, "Sam's");
    expect(await revokeBy(world.admin, world.sam.accountId, tokenId)).toBe("may_have_been_saved");
    expect(world.admin.installed.calls.get("revokeAccountToken")).toBe(1);
  });
});

describe("what the reads say of tokens", { timeout: 120_000 }, () => {
  /** Sam with two active tokens, one past its expiry but not recorded, one revoked, and one ended too long ago to be listed. */
  async function seeded(world: World) {
    const now = Date.now();
    const depot = await projectCreatedBy(world.admin, "Harbour depot");
    const left = await projectCreatedBy(world.admin, "Left");
    await insertMembership(world.admin.installed, { projectId: depot, accountId: world.sam.accountId, role: "viewer" });
    const hashes = [randomHex(32), randomHex(32), randomHex(32)] as const;
    await seed(world.sam, "Unlisted", { createdAt: now - 90 * DAY, endedAt: now - 31 * DAY });
    await seed(world.sam, "Revoked", { createdAt: now - 4 * DAY, endedAt: now - DAY, reason: "administrator" });
    await seed(world.sam, "Expired", { createdAt: now - 3 * DAY, expiresAt: now - HOUR, hash: hashes[0] });
    await seed(world.sam, "First", { createdAt: now - 2 * DAY, hash: hashes[1] });
    await seed(world.sam, "Second", { projects: [depot, left], hash: hashes[2] });
    await seed(world.admin, "Dana's");
    return { depot, hashes };
  }
  const shown = (tokens: AccessTokenEntry[]) => tokens.map(({ name, state, reason }) => [name, state, reason]);
  const FOUR = [["Second", "active", null], ["First", "active", null], ["Expired", "expired", null], ["Revoked", "revoked", "administrator"]];

  for (const enabled of [true, false]) {
    it(`Agent access ${enabled ? "on" : "off"}: two active of four in both reads, the four with their states as the person's own list has them, and that it is ${enabled ? "on" : "off"}`, async () => {
      const world = await worldOf(`reads-${enabled}`, { enabled });
      const { admin, sam } = world;
      const { depot, hashes } = await seeded(world);
      expect(await activeOf(world, sam)).toBe(2);
      expect(await activeOf(world, admin)).toBe(1);
      const detail = await detailOf(world, sam);
      expect(detail.activeTokens).toBe(2);
      expect(detail.agentAccessEnabled).toBe(enabled);
      expect(shown(detail.accessTokens)).toEqual(FOUR);
      expect(detail.accessTokens[0]!.projects).toEqual([{ id: depot, name: "Harbour depot" }]);
      const own = (await (await get(sam.installed.env, ROUTES.accessTokens.path, { cookies: sam.cookies })).json()) as { tokens: AccessTokenEntry[] };
      expect(detail.accessTokens).toEqual(own.tokens);
      const text = JSON.stringify([await usersRead(world), detail]);
      for (const hash of hashes) expect(text.includes(hash)).toBe(false);
    });
  }

  it("An account with no token: 0 and an empty list; a deactivated one: 0, its tokens listed as revoked", async () => {
    const world = await worldOf("none");
    const { sam } = world;
    expect(await activeOf(world, sam)).toBe(0);
    expect(await detailOf(world, sam)).toMatchObject({ activeTokens: 0, accessTokens: [] });
    await seed(sam, "Sam's");
    expect(await activeOf(world, sam)).toBe(1);
    await deactivate(world, sam);
    expect(await activeOf(world, sam)).toBe(0);
    const detail = await detailOf(world, sam);
    expect([detail.activeTokens, shown(detail.accessTokens)]).toEqual([0, [["Sam's", "revoked", "deactivated"]]]);
  });

  it("Both count at the deciding time: active a millisecond before the expiry, not at it", async () => {
    const world = await worldOf("deciding-time");
    const { sam } = world;
    const expiresAt = Date.now() + DAY;
    await seed(sam, "Sam's", { expiresAt });
    const at = (now: number) =>
      inObject(world, ({ accountAdmin }) => {
        const detail = accountAdmin.detail(sam.accountId, now);
        return [accountAdmin.accounts(now).accounts.find((entry) => entry.id === sam.accountId)!.activeTokens, detail.activeTokens, detail.accessTokens[0]!.state];
      });
    expect(await at(expiresAt - 1)).toEqual([1, 1, "active"]);
    expect(await at(expiresAt)).toEqual([0, 0, "expired"]);
  });

  it("The two-step requirement and reset, which answer the detail entry, have the tokens and the setting too", async () => {
    const world = await worldOf("two-step");
    const { admin, sam } = world;
    await seeded(world);
    // Two-step verification on for Sam, as far as the reset asks: a row whose secret nothing decrypts.
    await inObject(world, (_instance, state) =>
      void state.storage.sql.exec(`INSERT INTO ${TWO_STEP_TABLE} (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, 'v1.made-up', 0, 0)`, sam.accountId),
    );
    const changes = [
      [ROUTES.accountTwoStepRequire.path, { required: true, version: 1 }],
      [ROUTES.accountTwoStepReset.path, {}],
    ] as const;
    for (const [path, body] of changes) {
      const response = await post(admin.installed.env, path, { accountId: admin.accountId, userId: sam.accountId, ...body }, { cookies: admin.cookies });
      expect(response.status, path).toBe(200);
      const detail = (await response.json()) as AccountDetailReply;
      expect([detail.activeTokens, detail.agentAccessEnabled, shown(detail.accessTokens)], path).toEqual([2, true, FOUR]);
    }
  });
});
