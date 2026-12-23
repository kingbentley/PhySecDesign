import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { TEST_ROUTES } from "../shared/testRoutes";
import { newAccessToken } from "../server/auth/accessToken";
import { handleRequest } from "../server/index";
import type { Installation } from "../server/installation/Installation";
import { USERS_TABLE } from "../server/installation/setupStore";
import { ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { ADDRESSES_KEPT, TokenRates } from "../server/installation/tokenRates";
import { gateAccountOn, gateAdministrator, insertMembership, ORIGIN, post, projectCreatedBy, type GateBrowser, type Installed } from "./signin-helpers";
import { bearer, codeOf, everything, logged, query, setAgentAccess, tokenOf, type Token } from "./token-helpers";

// The limits (story 1.19, build 7; D-7 steps 5 and 6, D-10; CG-04, CG-13, CG-14, CA-43): 300 requests a minute for a
// token, 600 for a person's tokens together, and 20 tokens not accepted a minute from one address, each over a
// sliding minute kept in the installation object's memory. Each row of the build's matrix by its name, then the order
// of refusals pair by pair where this build adds a step, then the counting class alone. Owns criteria 44, 45, 47, 48.
//
// Many requests go through the gate's first decision directly, at a time the test gives, as `admitToken` counts
// them; the decisive ones go through the router. Addresses are made-up documentation ones. No assertion prints a
// token, a hash or a reply that may hold one.

const CHANGE = TEST_ROUTES!.testProjectChange;
const LIST = ROUTES.projects.path;
const MINUTE = 60_000;
const [HERE, THERE] = ["192.0.2.10", "198.51.100.20"];

interface Sent {
  authorization?: string;
  cookies?: Record<string, string>;
  body?: unknown;
}

/** A request as an agent sends it from `address`, which Cloudflare gives in its header; none for an unknown address. */
function from(address: string | null, installed: Installed, path: string, { authorization, cookies, body }: Sent = {}): Promise<Response> {
  const headers = new Headers();
  if (address !== null) headers.set("cf-connecting-ip", address);
  if (authorization !== undefined) headers.set("authorization", authorization);
  if (cookies) headers.set("cookie", Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; "));
  if (body !== undefined) headers.set("content-type", "application/json");
  const init = body === undefined ? { headers } : { method: "POST", headers, body: JSON.stringify(body) };
  return handleRequest(new Request(ORIGIN + path, init), installed.env);
}

/** The refusal's code, or "ok"; for `too_many_requests` its wait as well, once its header and body are seen to agree. */
async function answerOf(reply: Response | Promise<Response>): Promise<string> {
  const response = await reply;
  const code = await codeOf(response.clone());
  if (code !== "too_many_requests") return code;
  const wait = ((await response.json()) as { error: { retryAfterSeconds?: number } }).error.retryAfterSeconds ?? 0;
  expect([response.headers.get("retry-after"), response.headers.has("www-authenticate")], "Retry-After as the body says, no challenge").toEqual([String(wait), false]);
  expect(Number.isInteger(wait) && wait >= 1 && wait <= 60, "a whole wait of 1 to 60 seconds").toBe(true);
  return `${code} ${wait}`;
}

/** The answers as counts, by answer. */
const tally = (answers: readonly string[]) => answers.reduce<Record<string, number>>((counts, answer) => ({ ...counts, [answer]: (counts[answer] ?? 0) + 1 }), {});
/** An answer without its wait. */
const codeAlone = (answer: string) => answer.split(" ")[0];

/** What the first decision answers at `at`: "ok", or the refusal's code with its wait where it has one. */
function decisionOf(work: () => unknown): string {
  try {
    work();
    return "ok";
  } catch (error) {
    const { code, retryAfterSeconds } = error as { code?: unknown; retryAfterSeconds?: unknown };
    return retryAfterSeconds === undefined ? String(code) : `${String(code)} ${String(retryAfterSeconds)}`;
  }
}

/** `count` first decisions on one token (or a malformed one, `null`) from `address` at `at`, as `admitToken` counts them. */
const admitted = (installed: Installed, hash: string | null, count: number, at = Date.now(), { address = HERE, route = "projects" } = {}) =>
  runInDurableObject(installed.stub, (instance: Installation) => Array.from({ length: count }, () => decisionOf(() => instance.gate.admitToken(route, hash, address, at))));
const admits = async (installed: Installed, hash: string | null, at = Date.now(), where: { address?: string; route?: string } = {}) =>
  (await admitted(installed, hash, 1, at, where))[0]!;

const requireTwoStep = (who: GateBrowser, required: boolean) => query(who.installed, `UPDATE ${USERS_TABLE} SET two_step_required = ? WHERE id = ?`, required ? 1 : 0, who.accountId);

interface World {
  installed: Installed;
  admin: GateBrowser;
  /** Editor of P. */
  sam: GateBrowser;
  /** Another person, Editor of P. */
  kim: GateBrowser;
  p: string;
}

async function worldOf(name: string): Promise<World> {
  const admin = await gateAdministrator(`token-rates:${name}`);
  const { installed } = admin;
  const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
  const kim = await gateAccountOn(installed, { email: "kim@acme.test", name: "Kim Other" });
  const p = await projectCreatedBy(admin, "Head office");
  for (const who of [sam, kim]) await insertMembership(installed, { projectId: p, accountId: who.accountId, role: "editor" });
  await setAgentAccess(installed, true);
  return { installed, admin, sam, kim, p };
}

/** Tokens not accepted, of every kind: unknown, malformed, expired, revoked, and one whose owner is not active. */
async function notAcceptedOf({ installed, sam }: World): Promise<string[]> {
  const expired = await tokenOf(sam, { expiresAt: Date.now() - 1 });
  const revoked = await tokenOf(sam);
  await query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET hash = NULL, ended_at = 1, ended_reason = 'owner' WHERE id = ?`, revoked.id);
  const lee = await gateAccountOn(installed, { email: "lee@acme.test", name: "Lee Left" });
  const inactive = await tokenOf(lee);
  await query(installed, `UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, lee.accountId);
  return [bearer({ token: newAccessToken() }), "Bearer something", bearer(expired), bearer(revoked), bearer(inactive)];
}

describe("The matrix", { timeout: 180_000 }, () => {
  it("300 in a minute, then one: 200s, then 429 with Retry-After; after that wait it works; nothing written or logged for the limit", async () => {
    const { installed, sam } = await worldOf("300");
    const made = await tokenOf(sam);
    const answers: string[] = [];
    for (let sent = 0; sent < 300; sent += 1) answers.push(await answerOf(from(HERE, installed, LIST, { authorization: bearer(made) })));
    expect(tally(answers)).toEqual({ ok: 300 });
    const before = await everything(installed);
    const lines: string[] = [];
    const refused = await logged(lines, async () => answerOf(from(HERE, installed, LIST, { authorization: bearer(made) })));
    expect(codeAlone(refused)).toBe("too_many_requests");
    expect([(await everything(installed)) === before, lines.length], "nothing written, nothing logged").toEqual([true, 0]);
    const wait = Number(refused.split(" ")[1]);
    expect(await admits(installed, made.hash, Date.now() + wait * 1000), "after the wait").toBe("ok");
  });

  it("300 at one time: refused until the minute is over, with waits from 60 down to 1, and a refused request is not added", async () => {
    const { installed, sam } = await worldOf("exact");
    const { hash } = await tokenOf(sam);
    const t = Date.now();
    expect(tally(await admitted(installed, hash, 300, t))).toEqual({ ok: 300 });
    expect(tally(await admitted(installed, hash, 300, t + 1000)), "300 more refused a second later").toEqual({ "too_many_requests 59": 300 });
    const at = async (offset: number) => admits(installed, hash, t + offset);
    expect([await at(1), await at(500), await at(58_999), await at(59_000), await at(59_999)]).toEqual(
      ["too_many_requests 60", "too_many_requests 60", "too_many_requests 2", "too_many_requests 1", "too_many_requests 1"],
    );
    expect(await at(MINUTE), "the 300 have left; the refused ones were never there").toBe("ok");
  });

  it("150 in the last second of one minute and 151 in the first of the next: the last is refused", async () => {
    const { installed, sam } = await worldOf("sliding");
    const { hash } = await tokenOf(sam);
    const t = Date.now();
    expect(tally(await admitted(installed, hash, 150, t + 59_500))).toEqual({ ok: 150 });
    expect(tally(await admitted(installed, hash, 151, t + 60_500))).toEqual({ ok: 150, "too_many_requests 59": 1 });
  });

  it("600 over three tokens, then one on each: 429 for each; another person's token works", async () => {
    const { installed, sam, kim } = await worldOf("person");
    const tokens = [await tokenOf(sam), await tokenOf(sam, { kind: "read" }), await tokenOf(sam, { name: "Third" })];
    for (const { hash } of tokens) expect(tally(await admitted(installed, hash, 200))).toEqual({ ok: 200 });
    for (const made of tokens) expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization: bearer(made) })))).toBe("too_many_requests");
    expect(await answerOf(from(HERE, installed, LIST, { authorization: bearer(await tokenOf(kim)) }))).toBe("ok");
  });

  it("Revoke a busy token and go on with another: its requests still count for the person", async () => {
    const { installed, sam } = await worldOf("revoked");
    const [busy, next, last] = [await tokenOf(sam), await tokenOf(sam, { name: "Next" }), await tokenOf(sam, { name: "Last" })];
    expect(tally(await admitted(installed, busy.hash, 300))).toEqual({ ok: 300 });
    expect((await post(installed.env, ROUTES.accessTokenRevoke.path, { accountId: sam.accountId, tokenId: busy.id }, { cookies: sam.cookies })).status).toBe(200);
    expect(await answerOf(from(HERE, installed, LIST, { authorization: bearer(busy) }))).toBe("token_not_accepted");
    expect(tally(await admitted(installed, next.hash, 299))).toEqual({ ok: 299 });
    expect(await answerOf(from(HERE, installed, LIST, { authorization: bearer(next) })), "the person's 600th").toBe("ok");
    expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization: bearer(last) }))), "the 601st, on a token with none").toBe("too_many_requests");
  });

  it("Requests answered needs_a_person, two_step_setup_required and invalid_input, 300, then a good one: 429", async () => {
    const { installed, sam } = await worldOf("refused-later");
    const made = await tokenOf(sam);
    const authorization = bearer(made);
    const answers: string[] = [];
    for (let sent = 0; sent < 100; sent += 1) answers.push(await answerOf(from(HERE, installed, ROUTES.settings.path, { authorization })));
    for (let sent = 0; sent < 100; sent += 1) answers.push(await answerOf(from(HERE, installed, CHANGE.path, { authorization, body: { wrong: true } })));
    await requireTwoStep(sam, true);
    for (let sent = 0; sent < 100; sent += 1) answers.push(await answerOf(from(HERE, installed, LIST, { authorization })));
    await requireTwoStep(sam, false);
    expect(tally(answers)).toEqual({ needs_a_person: 100, invalid_input: 100, two_step_setup_required: 100 });
    expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization })))).toBe("too_many_requests");
  });

  it("20 not accepted from one address, of every kind; the 21st; a valid token from there; one not accepted from elsewhere: 401; 429; works; 401", async () => {
    const world = await worldOf("address");
    const { installed, sam } = world;
    const refused = await notAcceptedOf(world);
    const answers: string[] = [];
    for (let sent = 0; sent < 20; sent += 1) answers.push(await answerOf(from(HERE, installed, LIST, { authorization: refused[sent % refused.length] })));
    expect(tally(answers)).toEqual({ token_not_accepted: 20 });
    const lines: string[] = [];
    const before = await everything(installed);
    await logged(lines, async () => {
      for (const authorization of refused) expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization }))), "the 21st and after").toBe("too_many_requests");
    });
    expect([(await everything(installed)) === before, lines.length], "nothing written, nothing logged").toEqual([true, 0]);
    expect(await answerOf(from(HERE, installed, LIST, { authorization: bearer(await tokenOf(sam)) })), "a valid token from there").toBe("ok");
    expect(await answerOf(from(THERE, installed, LIST, { authorization: refused[0] })), "from elsewhere").toBe("token_not_accepted");
    expect(await answerOf(from("2001:db8:1:2::7", installed, LIST, { authorization: refused[0] })), "from an IPv6 address").toBe("token_not_accepted");
  });

  it("Two addresses of one IPv6 /64, and an IPv4 address and its IPv4-mapped form: one count each", async () => {
    const { installed } = await worldOf("address-forms");
    const unknown = bearer({ token: newAccessToken() });
    const pairs = [["2001:db8:5:6::1", "2001:db8:5:6:ffff::2"], ["192.0.2.44", "::ffff:192.0.2.44"]];
    for (const pair of pairs) {
      const answers: string[] = [];
      for (let sent = 0; sent < 20; sent += 1) answers.push(await answerOf(from(pair[sent % 2]!, installed, LIST, { authorization: unknown })));
      expect(tally(answers), pair.join(" and ")).toEqual({ token_not_accepted: 20 });
      for (const address of pair) expect(codeAlone(await answerOf(from(address, installed, LIST, { authorization: unknown }))), address).toBe("too_many_requests");
    }
  });

  it("The address not known: one shared count; valid tokens work", async () => {
    const { installed, sam } = await worldOf("unknown-address");
    const unknown = bearer({ token: newAccessToken() });
    const answers: string[] = [];
    for (let sent = 0; sent < 20; sent += 1) answers.push(await answerOf(from(null, installed, LIST, { authorization: unknown })));
    expect(tally(answers)).toEqual({ token_not_accepted: 20 });
    expect(codeAlone(await answerOf(from(null, installed, LIST, { authorization: unknown })))).toBe("too_many_requests");
    expect(codeAlone(await answerOf(from("not an address", installed, LIST, { authorization: unknown }))), "an unreadable one shares it").toBe("too_many_requests");
    expect(await answerOf(from(null, installed, LIST, { authorization: bearer(await tokenOf(sam)) }))).toBe("ok");
    expect(await answerOf(from(HERE, installed, LIST, { authorization: unknown })), "a known address has its own").toBe("token_not_accepted");
  });

  it("Self-hosted, the connection's own address counts, whatever the headers say, and behind a listed proxy the forwarded one: one count each", async () => {
    const { installed } = await worldOf("self-hosted-address");
    const env = { ...installed.env, TRUSTED_PROXIES: "203.0.113.9" };
    const authorization = bearer({ token: newAccessToken() });
    // `cf.clientIp` as workerd gives it; the headers are what the sender, or the proxy, wrote.
    const arriving = (clientIp: string, headers: Record<string, string>) => {
      const request = new Request(ORIGIN + LIST, { headers: { authorization, ...headers } });
      Object.defineProperty(request, "cf", { value: { clientIp } });
      return answerOf(handleRequest(request, env));
    };
    const forged = (n: number) => ({ "cf-connecting-ip": `198.51.100.${n}`, "x-forwarded-for": `198.51.100.${n + 100}` });
    const answers: string[] = [];
    for (let sent = 0; sent < 20; sent += 1) answers.push(await arriving(`${HERE}:${4000 + sent}`, forged(sent)));
    expect(tally(answers), "20 from one connection's address, each with other headers").toEqual({ token_not_accepted: 20 });
    expect(codeAlone(await arriving(`${HERE}:5000`, forged(50))), "the 21st").toBe("too_many_requests");
    expect(codeAlone(await arriving("203.0.113.9:4000", { "cf-connecting-ip": "198.51.100.51", "x-forwarded-for": `198.51.100.52, ${HERE}` })), "the same client through the listed proxy").toBe("too_many_requests");
    const other = { "cf-connecting-ip": HERE, "x-forwarded-for": HERE };
    expect(await arriving(`${THERE}:4000`, other), "another address that names the first in its headers").toBe("token_not_accepted");
    expect(await arriving("203.0.113.9:4000", { ...other, "x-forwarded-for": `${HERE}, ${THERE}` }), "and through the proxy").toBe("token_not_accepted");
  });

  it("10,001 addresses, one refused each: the oldest is forgotten; memory stays bounded", () => {
    const rates = new TokenRates();
    const t = 1_000_000;
    // Distinct /64s of the documentation range, as address keys.
    const address = (index: number) => `2001:db8:${index.toString(16)}:0::/64`;
    for (let count = 0; count < 20; count += 1) expect(rates.notAccepted("first", t)).toBeNull();
    expect(rates.notAccepted("first", t), "the 21st").toBe(60);
    for (let index = 0; index < ADDRESSES_KEPT; index += 1) expect(rates.notAccepted(address(index), t + 1)).toBeNull();
    expect(rates.sizes().addresses).toBe(ADDRESSES_KEPT);
    expect(rates.notAccepted("first", t + 2), "forgotten, so counted anew").toBeNull();
    expect(rates.sizes().addresses).toBe(ADDRESSES_KEPT);
    // Seen longest ago: an address read again is kept over one seen once after it.
    for (let count = 0; count < 19; count += 1) rates.notAccepted(address(1), t + 3);
    expect(rates.notAccepted(address(1), t + 3), "the second address now has 20").toBe(60);
    rates.notAccepted("newer", t + 4);
    expect(rates.notAccepted(address(1), t + 5), "kept: it was seen again since").toBe(60);
    expect(rates.notAccepted(address(2), t + 5), "the oldest went").toBeNull();
    expect(rates.sizes().addresses).toBe(ADDRESSES_KEPT);
  });

  it("Agent access off, 25 not accepted: 403 each; none counted", async () => {
    const { installed } = await worldOf("off");
    const unknown = bearer({ token: newAccessToken() });
    await setAgentAccess(installed, false);
    const answers: string[] = [];
    for (let sent = 0; sent < 25; sent += 1) answers.push(await answerOf(from(HERE, installed, LIST, { authorization: sent % 2 ? unknown : "Bearer something" })));
    expect(tally(answers)).toEqual({ agent_access_off: 25 });
    await setAgentAccess(installed, true);
    answers.length = 0;
    for (let sent = 0; sent < 20; sent += 1) answers.push(await answerOf(from(HERE, installed, LIST, { authorization: unknown })));
    expect(tally(answers)).toEqual({ token_not_accepted: 20 });
    expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization: unknown })))).toBe("too_many_requests");
  });

  it("The object restarts: the counts start again; nothing was stored", async () => {
    const { installed, sam } = await worldOf("restart");
    const made = await tokenOf(sam);
    expect(tally(await admitted(installed, made.hash, 300))).toEqual({ ok: 300 });
    expect(tally(await admitted(installed, null, 20))).toEqual({ token_not_accepted: 20 });
    expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization: bearer(made) })))).toBe("too_many_requests");
    expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization: "Bearer something" })))).toBe("too_many_requests");
    await evictDurableObject(installed.stub);
    expect(await answerOf(from(HERE, installed, LIST, { authorization: bearer(made) }))).toBe("ok");
    expect(await answerOf(from(HERE, installed, LIST, { authorization: "Bearer something" }))).toBe("token_not_accepted");
  });

  it("The clock steps back: times ahead of it are dropped, so no request is held for longer than a minute", async () => {
    const { installed, sam } = await worldOf("clock");
    const [made, other] = [await tokenOf(sam), await tokenOf(sam, { name: "Other" })];
    const t = Date.now() + 10 * MINUTE;
    expect(tally(await admitted(installed, made.hash, 300, t))).toEqual({ ok: 300 });
    expect(tally(await admitted(installed, null, 20, t))).toEqual({ token_not_accepted: 20 });
    expect(await admits(installed, made.hash, t), "at the same time").toBe("too_many_requests 60");
    expect(await admits(installed, made.hash, t - 1), "a millisecond earlier: the 300 are ahead of the clock").toBe("ok");
    expect(await admits(installed, null, t - 1), "the address's 20 too").toBe("token_not_accepted");
    // The person's sum too: were Sam's 300 ahead of the clock still in it, another token of Sam's would stop at 299.
    expect(tally(await admitted(installed, other.hash, 300, t - 1))).toEqual({ ok: 300 });
    expect(await answerOf(from(HERE, installed, LIST, { authorization: bearer(made) })), "the real clock, well before").toBe("ok");
  });

  it("A session beside all this, any number: never counted", async () => {
    const { installed, sam } = await worldOf("session");
    const [busy, next] = [await tokenOf(sam), await tokenOf(sam, { name: "Next" })];
    expect(tally(await admitted(installed, busy.hash, 300))).toEqual({ ok: 300 });
    expect(tally(await admitted(installed, null, 20))).toEqual({ token_not_accepted: 20 });
    expect(tally(await admitted(installed, next.hash, 299))).toEqual({ ok: 299 });
    const answers: string[] = [];
    for (let sent = 0; sent < 40; sent += 1) answers.push(await answerOf(from(HERE, installed, LIST, { cookies: sam.cookies })));
    expect(tally(answers), "the person's session, from the address held up").toEqual({ ok: 40 });
    expect(await answerOf(from(HERE, installed, LIST, { authorization: bearer(next) })), "the token's 300th: no session was counted").toBe("ok");
    expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization: bearer(next) })))).toBe("too_many_requests");
    expect(await answerOf(from(HERE, installed, LIST, { cookies: sam.cookies }))).toBe("ok");
  });
});

describe("The order of refusals (D-7), where this build adds a step", { timeout: 180_000 }, () => {
  it("4 before 5's count: with agent access off an address at 20 and a token at 300 are agent_access_off; on again, 429", async () => {
    const { installed, sam } = await worldOf("order-4-5");
    const made = await tokenOf(sam);
    expect(tally(await admitted(installed, made.hash, 300))).toEqual({ ok: 300 });
    expect(tally(await admitted(installed, null, 20))).toEqual({ token_not_accepted: 20 });
    await setAgentAccess(installed, false);
    for (const authorization of [bearer(made), "Bearer something"]) expect(await answerOf(from(HERE, installed, LIST, { authorization }))).toBe("agent_access_off");
    await setAgentAccess(installed, true);
    for (const authorization of [bearer(made), "Bearer something"]) expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization })))).toBe("too_many_requests");
  });

  it("5's count before anything about the route: not accepted on a person-only route and with a wrong input count, and the 21st there is 429", async () => {
    const { installed } = await worldOf("order-5-route");
    const authorization = "Bearer something";
    const answers: string[] = [];
    for (let sent = 0; sent < 10; sent += 1) answers.push(await answerOf(from(HERE, installed, ROUTES.settings.path, { authorization })));
    for (let sent = 0; sent < 10; sent += 1) answers.push(await answerOf(from(HERE, installed, CHANGE.path, { authorization, body: { wrong: true } })));
    expect(tally(answers)).toEqual({ token_not_accepted: 20 });
    expect(codeAlone(await answerOf(from(HERE, installed, ROUTES.settings.path, { authorization })))).toBe("too_many_requests");
    expect(codeAlone(await answerOf(from(HERE, installed, CHANGE.path, { authorization, body: { wrong: true } })))).toBe("too_many_requests");
  });

  it("6 before 7, 8 and 9: a token at 300, and a person at 600, are 429 where two-step set-up is owed, a person is needed or the token only reads", async () => {
    const { installed, sam, p } = await worldOf("order-6");
    const readOnly = await tokenOf(sam, { kind: "read" });
    const fresh = await tokenOf(sam, { kind: "read", name: "Fresh" });
    const third = await tokenOf(sam, { name: "Third" });
    expect(tally(await admitted(installed, readOnly.hash, 300))).toEqual({ ok: 300 });
    const asked = async (made: Token) => [
      await answerOf(from(HERE, installed, CHANGE.path, { authorization: bearer(made), body: { projectId: p } })),
      await answerOf(from(HERE, installed, ROUTES.settings.path, { authorization: bearer(made) })),
    ];
    expect((await asked(readOnly)).map(codeAlone), "the token's limit, 9 and 8").toEqual(["too_many_requests", "too_many_requests"]);
    expect(await asked(fresh), "a fresh token of the same person: 9 and 8").toEqual(["token_read_only", "needs_a_person"]);
    expect(tally(await admitted(installed, third.hash, 298))).toEqual({ ok: 298 });
    expect((await asked(fresh)).map(codeAlone), "the person's limit, 9 and 8").toEqual(["too_many_requests", "too_many_requests"]);
    await requireTwoStep(sam, true);
    expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization: bearer(readOnly) }))), "7").toBe("too_many_requests");
    expect(codeAlone(await answerOf(from(HERE, installed, LIST, { authorization: bearer(fresh) }))), "7").toBe("too_many_requests");
  });

  it("A request refused for a limit is no use: no last use is written, even when one is due", async () => {
    const { installed, sam } = await worldOf("no-use");
    const { id, hash } = await tokenOf(sam);
    const lastUse = async () => (await query<{ at: number | null }>(installed, `SELECT last_used_at AS at FROM ${ACCESS_TOKENS_TABLE} WHERE id = ?`, id))[0]!.at;
    const t = Date.now();
    expect(tally(await admitted(installed, hash, 300, t))).toEqual({ ok: 300 });
    // Made due by hand: an admitted request would write it now.
    await query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET last_used_at = ? WHERE id = ?`, t - 2 * MINUTE, id);
    expect(await admits(installed, hash, t + 1)).toBe("too_many_requests 60");
    expect(await lastUse()).toBe(t - 2 * MINUTE);
    expect(await admits(installed, hash, t + MINUTE)).toBe("ok");
    expect(await lastUse(), "the control: an admitted one writes it").toBe(t + MINUTE);
  });

  it("Counted once, in admitToken: the work's own decision neither counts nor refuses for a limit", async () => {
    const { installed, sam, p } = await worldOf("once");
    const made = await tokenOf(sam);
    expect(tally(await admitted(installed, made.hash, 298))).toEqual({ ok: 298 });
    const read = () => answerOf(from(HERE, installed, `${TEST_ROUTES!.testProjectRead.path}?projectId=${p}`, { authorization: bearer(made) }));
    expect([await read(), await read()], "the 299th and the 300th, each counted once").toEqual(["ok", "ok"]);
    expect(codeAlone(await read())).toBe("too_many_requests");
    const second = await runInDurableObject(installed.stub, async (instance: Installation) => {
      const gate = { route: "projects", cookies: {}, project: null, account: null, token: made.hash };
      const caller = await instance.gate.identify(gate);
      return decisionOf(() => instance.gate.decide(caller, Date.now(), ["projects"]));
    });
    expect(second, "the second decision of a token at its limit").toBe("ok");
  });
});

describe("The counts alone (TokenRates)", () => {
  const T = 1_000_000;

  it("retryAfterSeconds: whole seconds, rounded up, at least 1, until the count falls below the limit that refused", () => {
    const rates = new TokenRates();
    for (let count = 0; count < 300; count += 1) expect(rates.admit("a", "sam", T)).toBeNull();
    expect([T + 1, T + 500, T + 58_999, T + 59_000, T + 59_999].map((at) => rates.admit("a", "sam", at))).toEqual([60, 60, 2, 1, 1]);
    expect(rates.admit("a", "sam", T + MINUTE)).toBeNull();
  });

  it("A person's sum is over their tokens, ended ones of the last minute included; the token's limit is asked first", () => {
    const rates = new TokenRates();
    for (let count = 0; count < 300; count += 1) rates.admit("a", "sam", T);
    for (let count = 0; count < 300; count += 1) expect(rates.admit("b", "sam", T + 20_000)).toBeNull();
    expect(rates.admit("b", "sam", T + 30_000), "b's own limit: until its oldest leaves").toBe(50);
    expect(rates.admit("c", "sam", T + 30_000), "the person's: until a's leave").toBe(30);
    expect(rates.admit("d", "kim", T + 30_000), "another person").toBeNull();
    expect(rates.admit("c", "sam", T + MINUTE), "a's have left").toBeNull();
  });

  it("A list left empty is removed, with its token's person; times ahead of the clock are dropped", () => {
    const rates = new TokenRates();
    rates.admit("a", "sam", T);
    rates.notAccepted(HERE, T);
    expect(rates.sizes()).toEqual({ tokens: 1, people: 1, addresses: 1 });
    rates.admit("b", "kim", T + 2 * MINUTE);
    expect(rates.sizes(), "a minute on: Sam's and the address's are gone").toEqual({ tokens: 1, people: 1, addresses: 0 });
    for (let count = 0; count < 299; count += 1) rates.admit("b", "kim", T + 2 * MINUTE);
    expect(rates.admit("b", "kim", T + 2 * MINUTE)).toBe(60);
    expect(rates.admit("b", "kim", T + MINUTE), "the clock stepped back: the 300 are dropped").toBeNull();
    expect(rates.admit("b", "kim", T + 2 * MINUTE), "and counted no more when it comes back").toBeNull();
  });
});

describe("The refusal", () => {
  it("is wording.md's", () => {
    expect(REFUSALS.too_many_requests).toEqual({ status: 429, message: "Too many requests with access tokens. Wait before trying again." });
  });
});
