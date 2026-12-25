import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { OPERATION_ID_AHEAD_MS, OPERATION_ID_KEPT_MS, operationIdAge, operationIdField, operationIdTime } from "../shared/accessTokens";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { TEST_ROUTES } from "../shared/testRoutes";
import { newAccessToken } from "../server/auth/accessToken";
import { INSTALLATION_NAME } from "../server/env";
import type { GateInput } from "../server/installation/gate";
import { TEST_CHANGES_TABLE, type Installation } from "../server/installation/Installation";
import { ACCESS_TOKENS_JOB_KIND } from "../server/installation/tokenJob";
import { ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { callObject } from "../server/objects/call";
import { OperationRefusal } from "../server/objects/ObjectBase";
import { ACCESS_TOKEN_OPERATIONS_TABLE, operationRequestHash, TokenOperations } from "../server/objects/tokenOperations";
import { gateAccountOn, gateAdministrator, insertMembership, post, projectCreatedBy, type GateBrowser, type Installed, type Wrap } from "./signin-helpers";
import { bearer, codeOf, DAY, logged, operationIdAt, query, send, setAgentAccess, tokenOf, type Token } from "./token-helpers";

// Operation identifiers (story 1.19, build 8; D-7 steps 10, 11 and 14, D-13, D-14): the shared rule for their form and
// age, the class that keeps a change's result beside it, and the test route's operation, which uses both as story 2.1
// will. Each row of the build's matrix by its name, and the order of refusals pair by pair where this build adds a step.
// Owns criteria 15 to 18.
//
// Tokens are made here and written straight to their table (token-helpers.ts). No assertion prints a token or a hash.
// A change's reply holds the actor alone, which a test may compare.

const CHANGE = TEST_ROUTES!.testProjectChange;
const SECOND = 1000;

interface World {
  installed: Installed;
  admin: GateBrowser;
  /** Editor of P, Viewer of Q, no member of R. */
  sam: GateBrowser;
  p: string;
  q: string;
  r: string;
}

async function worldOf(name: string, wrap?: Wrap): Promise<World> {
  const admin = await gateAdministrator(`token-operations:${name}`, wrap);
  const { installed } = admin;
  const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
  const p = await projectCreatedBy(admin, "Head office");
  const q = await projectCreatedBy(admin, "Warehouse");
  const r = await projectCreatedBy(admin, "Yard");
  await insertMembership(installed, { projectId: p, accountId: sam.accountId, role: "editor" });
  await insertMembership(installed, { projectId: q, accountId: sam.accountId, role: "viewer" });
  await setAgentAccess(installed, true);
  return { installed, admin, sam, p, q, r };
}

/** A token's change of `projectId`, with `operationId` unless it is null, and anything else in `extra`. */
const changed = (world: World, made: Pick<Token, "token">, projectId: string, operationId: string | null, extra: Record<string, unknown> = {}) =>
  send(world.installed, CHANGE.path, { authorization: bearer(made), body: { projectId, ...(operationId === null ? {} : { operationId }), ...extra } });

/** A reply as its status and text: a change's reply holds the actor alone. */
const replyOf = async (response: Response | Promise<Response>) => {
  const reply = await response;
  return `${reply.status} ${await reply.text()}`;
};

/** How many changes the test route has made: rows of its table, which only the test build has. */
const changes = async (installed: Installed) => (await query<{ n: number }>(installed, `SELECT COUNT(*) AS n FROM ${TEST_CHANGES_TABLE}`))[0]!.n;

interface StoredRow {
  caller: string;
  operation_id: string;
  request_hash: string;
  result: string;
  until: number;
}
const storedRows = (installed: Installed) => query<StoredRow & Record<string, SqlStorageValue>>(installed, `SELECT * FROM ${ACCESS_TOKEN_OPERATIONS_TABLE}`);

/** Sets the deciding clock of the test route's operation, or gives it back the real one. */
const stepClock = (installed: Installed, at: number | null) =>
  runInDurableObject(installed.stub, (instance: Installation) => void (instance.testChangeClock = { now: () => at ?? Date.now() }));

/** Runs the tokens' alarm work at `at`, which also deletes old results. */
const jobAt = (installed: Installed, at: number) =>
  runInDurableObject(installed.stub, async (instance: Installation) => {
    instance.tokenJob.clock = { now: () => at };
    await instance.tokenJob.run();
    instance.tokenJob.clock = { now: () => Date.now() };
  });

/** Asks the test route's operation itself, without the router and its first decision. */
const askStep = ({ env }: Installed, gate: GateInput, input: Record<string, unknown>) =>
  callObject(env.INSTALLATION, env.INSTALLATION.idFromName(INSTALLATION_NAME), "testChange", { gate, input });
const tokenGate = (made: Token, project: string): GateInput => ({ route: CHANGE.id, cookies: {}, project, account: null, token: made.hash });
/** What a refusal of the operation itself looks like. */
const refusedWith = (code: string) => ({ ok: false, body: { error: { code } } });

/** A whole second, so that an identifier's time is exactly it. */
const wholeSecond = (at = Date.now()) => Math.floor(at / SECOND) * SECOND;

/** The code `work` is refused with, or "ok". */
function codeIn(work: () => unknown): string {
  try {
    work();
    return "ok";
  } catch (error) {
    return String((error as { code?: unknown }).code);
  }
}

describe("The shared rule (shared/accessTokens.ts)", () => {
  const field = (value: unknown) => operationIdField.safeParse(value).success;
  const random = "4fQ9c1xT";

  it("30 February, no Z, 7 and 65 characters: refused by the form; a real time with 8 to 64 letters, digits, - or _: accepted", () => {
    expect(field(`2026-12-19T14:05:00Z.${random}`), "the example of D-13").toBe(true);
    expect(field(`2026-12-19T14:05:00Z.${"a".repeat(64)}`), "64").toBe(true);
    expect(field(`2028-02-29T23:59:59Z.Az09-_xx`), "a leap day, every kind of character").toBe(true);
    expect(field(undefined), "missing: the form leaves it to the router").toBe(true);
    for (const [what, value] of [
      ["30 February", `2026-02-30T14:05:00Z.${random}`],
      ["29 February of a common year", `2026-02-29T14:05:00Z.${random}`],
      ["month 13", `2026-13-01T14:05:00Z.${random}`],
      ["hour 24", `2026-12-19T24:00:00Z.${random}`],
      ["minute 60", `2026-12-19T14:60:00Z.${random}`],
      ["second 60", `2026-12-19T14:05:60Z.${random}`],
      ["no Z", `2026-12-19T14:05:00.${random}`],
      ["an offset", `2026-12-19T14:05:00+00:00.${random}`],
      ["milliseconds", `2026-12-19T14:05:00.000Z.${random}`],
      ["7 characters", `2026-12-19T14:05:00Z.${random.slice(1)}`],
      ["65 characters", `2026-12-19T14:05:00Z.${"a".repeat(65)}`],
      ["another character", `2026-12-19T14:05:00Z.4fQ9c1x.`],
      ["no dot", `2026-12-19T14:05:00Z${random}`],
      ["a space", ` 2026-12-19T14:05:00Z.${random}`],
      ["a number", 20261219],
      ["null", null],
    ] as const) {
      expect(field(value), what).toBe(false);
    }
  });

  it("A token in an operation identifier: refused wherever ssat_ stands after the dot, and in that case alone", () => {
    const at = (after: string) => field(`2026-12-19T14:05:00Z.${after}`);
    // Made here; a boolean is all an assertion is given.
    expect(at(newAccessToken()), "a whole token").toBe(false);
    expect(at(`my-${newAccessToken()}`), "a token after other characters").toBe(false);
    expect([at("ssat_abc"), at("abcssat_"), at("ab-ssat_-cd")], "the prefix at the start, the end, inside").toEqual([false, false, false]);
    expect([at("SSAT_abc"), at("ssat-abcd"), at("ssatabcd"), at("s-sat_abc")], "not the prefix").toEqual([true, true, true, true]);
  });

  it("Its time is the identifier's second", () => {
    expect(operationIdTime(`2026-12-19T14:05:00Z.${random}`)).toBe(Date.UTC(2026, 11, 19, 14, 5, 0));
    expect(operationIdTime(`2026-02-30T14:05:00Z.${random}`), "not a real time").toBeNull();
  });

  it("5 minutes ahead, and a second more; 24 hours old, and a second more: accepted; operation_from_future; accepted; operation_expired", () => {
    const now = Date.UTC(2026, 11, 19, 12, 0, 0);
    const at = (time: number) => operationIdAge(operationIdAt(time), now);
    expect([OPERATION_ID_AHEAD_MS, OPERATION_ID_KEPT_MS]).toEqual([5 * 60 * SECOND, DAY]);
    expect(at(now + OPERATION_ID_AHEAD_MS)).toBe("ok");
    expect(at(now + OPERATION_ID_AHEAD_MS + SECOND)).toBe("operation_from_future");
    expect(operationIdAge(operationIdAt(now + OPERATION_ID_AHEAD_MS), now - 1), "a millisecond more").toBe("operation_from_future");
    expect(at(now - DAY)).toBe("ok");
    expect(at(now - DAY - SECOND)).toBe("operation_expired");
    expect(operationIdAge(operationIdAt(now - DAY), now + 1), "a millisecond more").toBe("operation_expired");
    expect(at(now)).toBe("ok");
  });
});

describe("TokenOperations, on the class itself", { timeout: 60_000 }, () => {
  /** Runs `work` on a class of its own over the installation's storage, in one step. */
  const onClass = <T>(installed: Installed, work: (operations: TokenOperations, storage: DurableObjectStorage) => T) =>
    runInDurableObject(installed.stub, (_instance, state) => {
      const operations = new TokenOperations(state.storage);
      return work(operations, state.storage);
    });

  it("The same pair and hash answers the stored result and does not call work; another hash, another route included, is operation_reused; another token is a new operation", async () => {
    const { installed } = await worldOf("class");
    const now = wholeSecond();
    const identifier = operationIdAt(now);
    const [first, otherRoute] = [await operationRequestHash(CHANGE.id, { projectId: "x" }), await operationRequestHash("testProjectRead", { projectId: "x" })];
    const answers = await onClass(installed, (operations, storage) => {
      let calls = 0;
      const work = () => ({ made: (calls += 1) });
      const run = (token: string, hash: string) => {
        try {
          return storage.transactionSync(() => operations.run(token, identifier, hash, now, work));
        } catch (error) {
          return (error as OperationRefusal).code;
        }
      };
      return [run("token-a", first), run("token-a", first), run("token-a", otherRoute), run("token-b", first), calls];
    });
    expect(answers).toEqual([{ made: 1 }, { made: 1 }, "operation_reused", { made: 2 }, 2]);
  });

  it("The first answer and a repeat are the same, both the stored form, also where JSON changes a value", async () => {
    const { installed } = await worldOf("class-answer");
    const now = wholeSecond();
    const identifier = operationIdAt(now);
    const hash = await operationRequestHash(CHANGE.id, { projectId: "x" });
    const [first, again] = await onClass(installed, (operations, storage) => {
      const run = () => storage.transactionSync(() => operations.run("token-a", identifier, hash, now, () => ({ at: new Date(0), left: undefined })));
      return [run(), run()];
    });
    expect(again).toStrictEqual(first);
  });

  it("A refusal inside work rolls everything back and stores nothing; the same again then does the work", async () => {
    const { installed } = await worldOf("class-refused");
    const now = wholeSecond();
    const identifier = operationIdAt(now);
    const hash = await operationRequestHash(CHANGE.id, { projectId: "x" });
    const seen = await onClass(installed, (operations, storage) => {
      storage.sql.exec("CREATE TABLE planted_change (n INTEGER)");
      const refused = codeIn(() =>
        storage.transactionSync(() =>
          operations.run("token-a", identifier, hash, now, () => {
            storage.sql.exec("INSERT INTO planted_change VALUES (1)");
            throw new OperationRefusal("access_changed");
          }),
        ),
      );
      const after = [storage.sql.exec("SELECT * FROM planted_change").toArray().length, storage.sql.exec(`SELECT * FROM ${ACCESS_TOKEN_OPERATIONS_TABLE}`).toArray().length];
      const again = storage.transactionSync(() => operations.run("token-a", identifier, hash, now, () => "made"));
      return { refused, after, again };
    });
    expect(seen).toEqual({ refused: "access_changed", after: [0, 0], again: "made" });
  });

  it("A row is kept until 24 hours after its identifier's time, and deleted only when the deciding time is later: by the next run, or by prune", async () => {
    const { installed } = await worldOf("class-kept");
    const time = wholeSecond();
    const [old, kept, fresh] = [operationIdAt(time), operationIdAt(time + SECOND), operationIdAt(time + 2 * SECOND)];
    const hash = await operationRequestHash(CHANGE.id, {});
    const left = await onClass(installed, (operations, storage) => {
      const ids = () => storage.sql.exec<{ operation_id: string }>(`SELECT operation_id FROM ${ACCESS_TOKEN_OPERATIONS_TABLE} ORDER BY until`).toArray().map((row) => row.operation_id);
      for (const id of [old, kept]) storage.transactionSync(() => operations.run("token-a", id, hash, time, () => id));
      const until = storage.sql.exec<{ until: number }>(`SELECT until FROM ${ACCESS_TOKEN_OPERATIONS_TABLE} WHERE operation_id = ?`, old).one().until;
      operations.prune(time + DAY);
      const atTheTime = ids();
      storage.transactionSync(() => operations.run("token-b", fresh, hash, time + DAY + 1, () => fresh));
      const byRun = ids();
      operations.prune(time + DAY + SECOND + 1);
      return { until, atTheTime, byRun, byPrune: ids() };
    });
    expect(left.until).toBe(time + DAY);
    expect(left.atTheTime.length, "nothing at the time itself").toBe(2);
    expect(left.byRun.includes(old), "the next run deletes one past its time").toBe(false);
    expect(left.byRun.includes(kept)).toBe(true);
    expect(left.byPrune.includes(kept)).toBe(false);
  });

  it("Keys in another order: the same hash; the identifier is left out; the route, a value and the order of a list count", async () => {
    const id = operationIdAt();
    const base = await operationRequestHash(CHANGE.id, { projectId: "x", actor: { accountId: "a", name: "A" }, list: [1, { b: 2, a: 1 }] });
    const same = async (input: object, route: string = CHANGE.id) => (await operationRequestHash(route, input)) === base;
    expect(/^[0-9a-f]{64}$/.test(base), "SHA-256 in hex").toBe(true);
    expect(await same({ list: [1, { a: 1, b: 2 }], actor: { name: "A", accountId: "a" }, projectId: "x" }), "keys in another order").toBe(true);
    expect(await same({ projectId: "x", operationId: id, actor: { accountId: "a", name: "A" }, list: [1, { b: 2, a: 1 }] }), "with the identifier").toBe(true);
    expect(await same({ projectId: "x", actor: { accountId: "a", name: "A" }, list: [1, { b: 2, a: 1 }] }, "testProjectRead"), "another route").toBe(false);
    expect(await same({ projectId: "y", actor: { accountId: "a", name: "A" }, list: [1, { b: 2, a: 1 }] }), "another value").toBe(false);
    expect(await same({ projectId: "x", actor: { accountId: "a", name: "A" }, list: [{ b: 2, a: 1 }, 1] }), "another order of a list").toBe(false);
  });
});

describe("The matrix", { timeout: 120_000 }, () => {
  it("The same request twice; ten times at once: one change, equal replies", async () => {
    const world = await worldOf("twice");
    const made = await tokenOf(world.sam);
    const once = operationIdAt();
    const first = await replyOf(changed(world, made, world.p, once));
    expect(first.startsWith("200 ")).toBe(true);
    expect(await replyOf(changed(world, made, world.p, once))).toBe(first);
    expect(await changes(world.installed)).toBe(1);
    const atOnce = operationIdAt();
    const replies = await Promise.all(Array.from({ length: 10 }, () => replyOf(changed(world, made, world.p, atOnce))));
    expect(new Set(replies).size).toBe(1);
    expect(replies[0]).toBe(first);
    expect(await changes(world.installed)).toBe(2);
    expect((await storedRows(world.installed)).length).toBe(2);
  });

  it("The first reply lost, the object restarted, then again: one change", async () => {
    let lost = false;
    const loseFirst: Wrap = async (name, _init, sent) => {
      const response = await sent();
      if (name !== "testChange" || lost) return response;
      lost = true;
      await response.arrayBuffer();
      throw Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
    };
    const world = await worldOf("lost", loseFirst);
    const made = await tokenOf(world.sam);
    const identifier = operationIdAt();
    expect(await codeOf(changed(world, made, world.p, identifier))).toBe("may_have_been_saved");
    expect(await changes(world.installed)).toBe(1);
    await evictDurableObject(world.installed.stub);
    expect(await codeOf(changed(world, made, world.p, identifier))).toBe("ok");
    expect(await changes(world.installed)).toBe(1);
    expect(world.installed.calls.get("testChange")).toBe(2);
  });

  it("The same identifier with another body: operation_reused; with another token of the same owner: a new operation", async () => {
    const world = await worldOf("reused");
    const [made, other] = [await tokenOf(world.sam), await tokenOf(world.sam, { name: "Other agent" })];
    const identifier = operationIdAt();
    expect(await codeOf(changed(world, made, world.p, identifier))).toBe("ok");
    expect(await codeOf(changed(world, made, world.p, identifier, { actor: { accountId: "someone", name: "Someone" } })), "another body").toBe("operation_reused");
    expect(await changes(world.installed)).toBe(1);
    expect(await codeOf(changed(world, other, world.p, identifier)), "another token").toBe("ok");
    expect(await changes(world.installed)).toBe(2);
  });

  it("A session or a token without the field: invalid_input naming operationId; a session's change is made once, its result kept for the account (story 2.1)", async () => {
    const world = await worldOf("session");
    const { installed, sam, p } = world;
    const calls = () => installed.calls.get("testChange") ?? 0;
    const identifier = operationIdAt();
    const bySession = (body: Record<string, unknown>) => post(installed.env, CHANGE.path, body, { cookies: sam.cookies });
    for (const [what, reply] of [
      ["a session without it", await bySession({ accountId: sam.accountId, projectId: p })],
      ["a token without it", await changed(world, await tokenOf(sam), p, null)],
    ] as const) {
      const { error } = (await reply.json()) as { error?: { code: string; field?: string } };
      expect([reply.status, error?.code, error?.field], what).toEqual([400, "invalid_input", "operationId"]);
    }
    expect(calls(), "the operation was not asked").toBe(0);
    const body = { accountId: sam.accountId, projectId: p, operationId: identifier };
    const first = await replyOf(bySession(body));
    expect(first.startsWith("200 ")).toBe(true);
    expect(await replyOf(bySession(body))).toBe(first);
    expect((await storedRows(installed)).map((row) => row.caller)).toEqual([`account:${sam.accountId}`]);
    // The same identifier of the account's token is another caller's.
    expect(await codeOf(changed(world, await tokenOf(sam), p, identifier))).toBe("ok");
    expect(await changes(installed)).toBe(2);
  });

  it("The page's account (story 2.1): a session without it, and a token with it: invalid_input naming accountId; another account's: account_changed", async () => {
    const world = await worldOf("page-account");
    const { installed, admin, sam, p } = world;
    const bySession = (body: Record<string, unknown>) => post(installed.env, CHANGE.path, { projectId: p, operationId: operationIdAt(), ...body }, { cookies: sam.cookies });
    for (const [what, reply] of [
      ["a session without it", await bySession({})],
      ["a token with its owner's", await changed(world, await tokenOf(sam), p, operationIdAt(), { accountId: sam.accountId })],
    ] as const) {
      const { error } = (await reply.json()) as { error?: { code: string; field?: string } };
      expect([reply.status, error?.code, error?.field], what).toEqual([400, "invalid_input", "accountId"]);
    }
    expect(await codeOf(bySession({ accountId: admin.accountId }))).toBe("account_changed");
    expect(await changes(installed)).toBe(0);
  });

  it("A token in an operation identifier: invalid_input naming operationId, nothing changed and nothing stored", async () => {
    const world = await worldOf("token-in-identifier");
    const made = await tokenOf(world.sam);
    const time = operationIdAt().split(".")[0]!;
    for (const [what, identifier] of [
      ["its own token", `${time}.${made.token}`],
      ["the prefix alone, at the end", `${time}.abcdssat_`],
    ] as const) {
      const reply = await changed(world, made, world.p, identifier);
      const text = await reply.text();
      const { error } = JSON.parse(text) as { error?: { code: string; field?: string } };
      expect([reply.status, error?.code, error?.field], what).toEqual([400, "invalid_input", "operationId"]);
      expect(text.includes(identifier) || text.includes("ssat_"), "the reply holds nothing of it").toBe(false);
    }
    expect([world.installed.calls.get("testChange") ?? 0, await changes(world.installed), (await storedRows(world.installed)).length]).toEqual([0, 0, 0]);
  });

  it("A session whose call is cut off by a restart: not repeated by the server", async () => {
    const cut: Wrap = async (name, _init, sent) => {
      const response = await sent();
      if (name !== "testChange") return response;
      await response.arrayBuffer();
      throw Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
    };
    const { installed, sam, p } = await worldOf("cut", cut);
    expect(await codeOf(post(installed.env, CHANGE.path, { accountId: sam.accountId, projectId: p, operationId: operationIdAt() }, { cookies: sam.cookies }))).toBe("may_have_been_saved");
    expect([installed.calls.get("testChange"), await changes(installed)]).toEqual([1, 1]);
  });

  it("Keys in another order, the same values: the stored result", async () => {
    const world = await worldOf("order-of-keys");
    const made = await tokenOf(world.sam);
    const operationId = operationIdAt();
    const authorization = bearer(made);
    const sent = (body: Record<string, unknown>) => codeOf(send(world.installed, CHANGE.path, { authorization, body }));
    expect(await sent({ projectId: world.p, operationId, actor: { accountId: "a", name: "A" } })).toBe("ok");
    expect(await sent({ actor: { name: "A", accountId: "a" }, operationId, projectId: world.p })).toBe("ok");
    expect(await changes(world.installed)).toBe(1);
  });

  it("5 minutes ahead, and a second more; 24 hours old, and a second more, at the step's clock: accepted; operation_from_future; accepted; operation_expired", async () => {
    const world = await worldOf("bounds");
    const made = await tokenOf(world.sam);
    const now = wholeSecond();
    await stepClock(world.installed, now);
    const at = (time: number) => codeOf(changed(world, made, world.p, operationIdAt(time)));
    expect(await at(now + OPERATION_ID_AHEAD_MS)).toBe("ok");
    expect(await at(now + OPERATION_ID_AHEAD_MS + SECOND)).toBe("operation_from_future");
    expect(await at(now - DAY)).toBe("ok");
    expect(await at(now - DAY - SECOND)).toBe("operation_expired");
    expect(await changes(world.installed)).toBe(2);
  });

  it("No age check in the Worker: an identifier two days ahead of the real clock is accepted at a step clock two days ahead", async () => {
    const world = await worldOf("worker");
    const ahead = wholeSecond() + 2 * DAY;
    await stepClock(world.installed, ahead);
    expect(await codeOf(changed(world, await tokenOf(world.sam), world.p, operationIdAt(ahead)))).toBe("ok");
  });

  it("A retry at exactly 24 h; one millisecond later: the stored result; operation_expired, and the row may go", async () => {
    const world = await worldOf("retry");
    const made = await tokenOf(world.sam);
    const time = wholeSecond();
    const identifier = operationIdAt(time);
    await stepClock(world.installed, time);
    const first = await replyOf(changed(world, made, world.p, identifier));
    await stepClock(world.installed, time + DAY);
    expect(await replyOf(changed(world, made, world.p, identifier))).toBe(first);
    await jobAt(world.installed, time + DAY);
    expect((await storedRows(world.installed)).length, "kept at the time itself").toBe(1);
    await stepClock(world.installed, time + DAY + 1);
    expect(await codeOf(changed(world, made, world.p, identifier))).toBe("operation_expired");
    expect(await changes(world.installed)).toBe(1);
    await jobAt(world.installed, time + DAY + 1);
    expect((await storedRows(world.installed)).length, "gone after it").toBe(0);
  });

  it("Admitted just before 24 h, the step just after: operation_expired, no second change", async () => {
    const world = await worldOf("just-after");
    const made = await tokenOf(world.sam);
    // The identifier's time is 24 hours less 2 seconds before the real clock, at which admitToken admits the request.
    const time = wholeSecond() - DAY + 2 * SECOND;
    const identifier = operationIdAt(time);
    await stepClock(world.installed, time);
    expect(await codeOf(changed(world, made, world.p, identifier))).toBe("ok");
    await stepClock(world.installed, time + DAY + 1);
    expect(await codeOf(changed(world, made, world.p, identifier))).toBe("operation_expired");
    expect(await changes(world.installed)).toBe(1);
  });

  it("An identifier dated 4 minutes ahead: its row kept until 24 hours after that time", async () => {
    const world = await worldOf("ahead");
    const made = await tokenOf(world.sam);
    const now = wholeSecond();
    const time = now + 4 * 60 * SECOND;
    await stepClock(world.installed, now);
    expect(await codeOf(changed(world, made, world.p, operationIdAt(time)))).toBe("ok");
    const [row] = await storedRows(world.installed);
    expect([row?.caller, row?.until]).toEqual([made.id, time + DAY]);
    await jobAt(world.installed, time + DAY);
    expect((await storedRows(world.installed)).length).toBe(1);
    await jobAt(world.installed, time + DAY + 1);
    expect((await storedRows(world.installed)).length).toBe(0);
  });

  it("Refused work, then the same again when allowed: a Viewer made Editor between: the change is made", async () => {
    const world = await worldOf("viewer");
    const made = await tokenOf(world.sam);
    const identifier = operationIdAt();
    expect(await codeOf(changed(world, made, world.q, identifier))).toBe("access_changed");
    expect([await changes(world.installed), (await storedRows(world.installed)).length]).toEqual([0, 0]);
    await insertMembership(world.installed, { projectId: world.q, accountId: world.sam.accountId, role: "editor", version: 2 });
    expect(await codeOf(changed(world, made, world.q, identifier))).toBe("ok");
    expect(await changes(world.installed)).toBe(1);
  });

  it("Revoked, or removed from the project, then a repeat: refused, and the stored result is not shown; also by the step's own decision", async () => {
    const world = await worldOf("ended");
    const { installed, sam, p } = world;
    const [revoked, removed] = [await tokenOf(sam), await tokenOf(sam, { name: "Removed agent" })];
    const [first, second] = [operationIdAt(), operationIdAt()];
    expect(await codeOf(changed(world, revoked, p, first))).toBe("ok");
    expect(await codeOf(changed(world, removed, p, second))).toBe("ok");
    const step = (made: Token, identifier: string) => askStep(installed, tokenGate(made, p), { projectId: p, operationId: identifier });
    expect((await post(installed.env, ROUTES.accessTokenRevoke.path, { accountId: sam.accountId, tokenId: revoked.id }, { cookies: sam.cookies })).status).toBe(200);
    const refusedRevoked = await changed(world, revoked, p, first);
    expect([refusedRevoked.status, (await refusedRevoked.text()).includes("actor")]).toEqual([401, false]);
    expect(await step(revoked, first), "the step's own decision").toMatchObject(refusedWith("token_not_accepted"));
    await insertMembership(installed, { projectId: p, accountId: sam.accountId, role: null, version: 2 });
    const refusedRemoved = await changed(world, removed, p, second);
    expect([refusedRemoved.status, (await refusedRemoved.text()).includes("actor")]).toEqual([404, false]);
    expect(await step(removed, second), "the step's own decision").toMatchObject(refusedWith("project_not_found"));
    expect(await changes(installed)).toBe(2);
  });

  it("30 February, no Z, 7 and 65 characters, missing: invalid_input naming operationId, with no entered value in the reply", async () => {
    const world = await worldOf("form");
    const made = await tokenOf(world.sam);
    const random = "4fQ9c1xT";
    for (const [what, value] of [
      ["30 February", `2026-02-30T14:05:00Z.${random}`],
      ["no Z", `2026-12-19T14:05:00.${random}`],
      ["7 characters", `2026-12-19T14:05:00Z.${random.slice(1)}`],
      ["65 characters", `2026-12-19T14:05:00Z.${"b".repeat(65)}`],
      ["missing", null],
    ] as const) {
      const reply = await changed(world, made, world.p, value);
      const text = await reply.text();
      const { error } = JSON.parse(text) as { error?: { code: string; field?: string } };
      expect([reply.status, error?.code, error?.field], what).toEqual([400, "invalid_input", "operationId"]);
      expect(value !== null && text.includes(value.slice(-8)), `${what}: the value in the reply`).toBe(false);
    }
    expect(await changes(world.installed)).toBe(0);
  });

  it("The operation refuses, as a wiring fault, a request without an identifier, a session's without the page's account and a token's with one", async () => {
    const world = await worldOf("wiring");
    const { installed, sam, p } = world;
    const sessionGate: GateInput = { route: CHANGE.id, cookies: sam.cookies, project: p, account: sam.accountId };
    expect(await askStep(installed, tokenGate(await tokenOf(sam), p), { projectId: p })).toMatchObject(refusedWith("internal_error"));
    expect(await askStep(installed, sessionGate, { projectId: p })).toMatchObject(refusedWith("internal_error"));
    const whole = { projectId: p, operationId: operationIdAt() };
    expect(await askStep(installed, { ...sessionGate, account: null }, whole)).toMatchObject(refusedWith("internal_error"));
    expect(await askStep(installed, { ...tokenGate(await tokenOf(sam), p), account: sam.accountId }, whole)).toMatchObject(refusedWith("internal_error"));
    expect(await changes(installed)).toBe(0);
  });
});

describe("The order of refusals (D-7), where this build adds a step", { timeout: 120_000 }, () => {
  it("9 before 10: a read-only token's change without the field is token_read_only", async () => {
    const world = await worldOf("order-9-10");
    expect(await codeOf(changed(world, await tokenOf(world.sam, { kind: "read" }), world.p, null))).toBe("token_read_only");
  });

  it("10 before 11 and 12: the input, the field included, before the age and an unreachable project", async () => {
    const world = await worldOf("order-10-11");
    const made = await tokenOf(world.sam);
    const old = operationIdAt(Date.now() - 2 * DAY);
    const fieldOf = async (reply: Promise<Response>) => ((await (await reply).json()) as { error: { code: string; field?: string } }).error;
    expect(await fieldOf(changed(world, made, "not-a-project", old))).toMatchObject({ code: "invalid_input", field: "projectId" });
    expect(await fieldOf(changed(world, made, world.p, old, { wrong: true }))).toMatchObject({ code: "invalid_input" });
    expect(await fieldOf(changed(world, made, world.r, `${old}.`)), "an old one of another form").toMatchObject({ code: "invalid_input", field: "operationId" });
    expect(await fieldOf(changed(world, made, world.r, null)), "none, and an unreachable project").toMatchObject({ code: "invalid_input", field: "operationId" });
    expect(await codeOf(changed(world, made, world.p, old)), "the age alone").toBe("operation_expired");
  });

  it("11 before 12: the age before an unreachable or unknown project", async () => {
    const world = await worldOf("order-11-12");
    const made = await tokenOf(world.sam);
    const [old, ahead] = [operationIdAt(Date.now() - 2 * DAY), operationIdAt(Date.now() + 2 * DAY)];
    for (const project of [world.r, crypto.randomUUID()]) {
      expect(await codeOf(changed(world, made, project, old))).toBe("operation_expired");
      expect(await codeOf(changed(world, made, project, ahead))).toBe("operation_from_future");
      expect(await codeOf(changed(world, made, project, operationIdAt())), "the project alone").toBe("project_not_found");
    }
  });

  it("13 before 14: access_changed before operation_reused", async () => {
    const world = await worldOf("order-13-14");
    const made = await tokenOf(world.sam);
    const identifier = operationIdAt();
    expect(await codeOf(changed(world, made, world.p, identifier))).toBe("ok");
    await insertMembership(world.installed, { projectId: world.p, accountId: world.sam.accountId, role: "viewer", version: 2 });
    const other = { actor: { accountId: "someone", name: "Someone" } };
    expect(await codeOf(changed(world, made, world.p, identifier, other))).toBe("access_changed");
    await insertMembership(world.installed, { projectId: world.p, accountId: world.sam.accountId, role: "editor", version: 3 });
    expect(await codeOf(changed(world, made, world.p, identifier, other)), "14 alone").toBe("operation_reused");
  });

  it("11 before the step's second decision, whatever that would refuse: a token revoked since the first, with an identifier too old, gets the age's refusal", async () => {
    const { installed, sam, p } = await worldOf("order-step");
    const made = await tokenOf(sam);
    await query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET hash = NULL, ended_at = 1, ended_reason = 'owner' WHERE id = ?`, made.id);
    const asked = (operationId: string) => askStep(installed, tokenGate(made, p), { projectId: p, operationId });
    expect(await asked(operationIdAt(Date.now() - 2 * DAY))).toMatchObject(refusedWith("operation_expired"));
    expect(await asked(operationIdAt()), "the token alone").toMatchObject(refusedWith("token_not_accepted"));
  });

  // 5 and 12 before a stored result, a revoked or removed token's repeat: the matrix's row "Revoked, or removed".
});

describe("The tokens' job", { timeout: 60_000 }, () => {
  it("Is not set for a stored result; deletes old ones in a step of its own, whose failure costs neither a token's end nor the row", async () => {
    const world = await worldOf("job");
    const { installed, sam, p } = world;
    const made = await tokenOf(sam);
    const now = wholeSecond();
    expect(await codeOf(changed(world, made, p, operationIdAt(now)))).toBe("ok");
    const due = () => runInDurableObject(installed.stub, (instance: Installation) => instance["schedule"].entries().find(({ kind }) => kind === ACCESS_TOKENS_JOB_KIND)?.dueAt ?? null);
    expect(await due(), "a change sets no run").toBeNull();

    const expired = await tokenOf(sam, { expiresAt: now - 1 });
    const later = now + DAY + 1;
    await runInDurableObject(installed.stub, (instance: Installation) => void (instance.tokenOperations.prune = () => { throw new Error("prune refused for the test"); }));
    const lines: string[] = [];
    await logged(lines, () => jobAt(installed, later));
    await runInDurableObject(installed.stub, (instance: Installation) => void delete (instance.tokenOperations as { prune?: unknown }).prune);
    expect(lines.length, "one line").toBe(1);
    expect(await query(installed, `SELECT ended_reason FROM ${ACCESS_TOKENS_TABLE} WHERE id = ?`, expired.id)).toEqual([{ ended_reason: "expired" }]);
    expect([(await storedRows(installed)).length, await due()], "kept, and another run in a minute").toEqual([1, later + 60 * SECOND]);
    await jobAt(installed, later + 60 * SECOND);
    expect((await storedRows(installed)).length).toBe(0);
  });
});

describe("The refusals", () => {
  it("are wording.md's", () => {
    expect(REFUSALS).toMatchObject({
      operation_from_future: {
        status: 400,
        message: "Operation identifier from the future: the time in operationId is more than 5 minutes ahead of this server's clock. Nothing was changed.",
      },
      operation_expired: {
        status: 400,
        message: "Operation identifier expired: the time in operationId is more than 24 hours old. This request changed nothing, but an earlier one with the same operationId may have been applied.",
      },
      operation_reused: { status: 409, message: "Operation identifier reused: this operationId was already used for a different request. Nothing was changed." },
    });
  });
});

describe("The step itself", { timeout: 60_000 }, () => {
  it("A result that cannot be stored: the change is undone with it, and the same request then makes the change", async () => {
    const world = await worldOf("one-step");
    const { installed, p } = world;
    const made = await tokenOf(world.sam);
    const identifier = operationIdAt();
    await query(installed, `CREATE TRIGGER planted BEFORE INSERT ON ${ACCESS_TOKEN_OPERATIONS_TABLE} BEGIN SELECT RAISE(ABORT, 'refused for the test'); END`);
    await logged([], async () => expect(await codeOf(changed(world, made, p, identifier))).toBe("may_have_been_saved"));
    expect([await changes(installed), (await storedRows(installed)).length]).toEqual([0, 0]);
    await query(installed, "DROP TRIGGER planted");
    expect(await codeOf(changed(world, made, p, identifier))).toBe("ok");
    expect([await changes(installed), (await storedRows(installed)).length]).toEqual([1, 1]);
  });

  it("Judges the age, decides and runs with one reading of the deciding clock, after one await", async () => {
    const raw = import.meta.glob<string>(["../server/installation/Installation.ts"], { query: "?raw", import: "default", eager: true });
    const source = raw["../server/installation/Installation.ts"]!.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    const step = source.slice(source.indexOf(`this.ops.set("testChange"`));
    const body = step.slice(0, step.indexOf("this.ops.set(", 1));
    expect(body.match(/\bawait\b/g)?.length, "one await").toBe(1);
    expect(body.match(/testChangeClock\.now\(\)/g)?.length, "one reading of the clock").toBe(1);
    expect(body.includes("Date.now("), "no other clock").toBe(false);
    const afterAwait = body.slice(body.indexOf("await"));
    const at = ["checkAge(", "this.gate.decide(", "perations.run("].map((name) => afterAwait.indexOf(name));
    expect(at.every((place, index) => place > (at[index - 1] ?? 0)), "the age, then the gate, then run").toBe(true);
  });
});
