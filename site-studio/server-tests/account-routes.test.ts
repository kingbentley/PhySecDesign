import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { REFUSALS, refusalBody } from "../shared/refusal";
import { normalisePassword } from "../shared/setup";
import { hashPassword, type PasswordHash } from "../server/auth/password";
import { sessionCookieName, sessionTokenHash } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { SESSION_DETAILS_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import {
  get,
  installationFor,
  jarFrom,
  post,
  refusalOf,
  SECOND_STEP_PATH,
  seedAccount,
  signedIn,
  signIn,
  turnedOnByRoutes,
  type Installed,
  type RequestOptions,
  type Wrap,
} from "./signin-helpers";

// Story 1.6, spec 4a (D-4, D-8): `GET /api/v1/account` and the session details every
// session-making route and every counted use passes (device label, canonical address, place from
// `request.cf`). The address is the one `clientAddress` finds: here, as on Cloudflare, that of the
// `CF-Connecting-IP` header a test sends; self-hosted it comes from the connection (story 1.19, D-11;
// client-address.test.ts). Each test has its own installation object. Every value is made up for the
// test; the addresses are documentation addresses.

const ACCOUNT_PATH = "/api/v1/account";
const USE_PATH = "/api/v1/session/use";
const INVITE_PATH = "/api/v1/invitations";
const ACCEPT_PATH = "/api/v1/invitations/accept";
const PASSWORD = "correct horse battery staple";
const EMAIL = "dana@acme.test";
const NAME = "Dana Admin";
const INVITEE = "robin.new@acme.test";
const INVITEE_NAME = "Robin New";
const NEW_PASSWORD = "a brand new long password";

const FIREFOX_LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0";
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const EDGE_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";

let hash: PasswordHash;

beforeAll(async () => {
  hash = await hashPassword(normalisePassword(PASSWORD));
});

interface AccountReply {
  accountId: string;
  name: string;
  email: string;
  sessions: { current: boolean; device: string | null; lastUsedAt: string; address: string | null; city: string | null; country: string | null }[];
}

async function seeded(name: string, wrap?: Wrap): Promise<{ installed: Installed; accountId: string; identifier: string }> {
  const installed = installationFor(`account-routes:${name}`, wrap);
  const accountId = await seedAccount(installed.stub, { email: EMAIL, hash, name: NAME });
  const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
  return { installed, accountId, identifier };
}

async function readAccount(installed: Installed, cookies: Record<string, string>): Promise<{ reply: AccountReply; text: string }> {
  const response = await get(installed.env, ACCOUNT_PATH, { cookies });
  const text = await response.text();
  expect(response.status, text).toBe(200);
  expect(response.headers.getSetCookie()).toEqual([]);
  return { reply: JSON.parse(text) as AccountReply, text };
}

function currentOf(reply: AccountReply) {
  const current = reply.sessions.filter((session) => session.current);
  expect(current).toHaveLength(1);
  return current[0]!;
}

describe("GET /api/v1/account (story 1.6, D-8)", { timeout: 60_000 }, () => {
  it("answers not_signed_in without a live session, and is a plain GET with no origin rule", async () => {
    const { installed, identifier } = await seeded("none");
    for (const cookies of [{}, { [sessionCookieName(identifier)]: "A".repeat(43) }]) {
      const response = await get(installed.env, ACCOUNT_PATH, { cookies });
      expect(response.status).toBe(401);
      expect((await refusalOf(response, [])).code).toBe("not_signed_in");
    }
  });

  it("answers the account and its two sessions, the current first, with nothing else: no hash, token or raw User-Agent", async () => {
    const { installed, accountId, identifier } = await seeded("two");
    const first = await signedIn(installed.env, EMAIL, PASSWORD, { userAgent: FIREFOX_LINUX, address: "192.0.2.10" });
    const second = await signedIn(installed.env, EMAIL, PASSWORD, { userAgent: SAFARI_IPHONE, address: "192.0.2.20" });
    // Every last use moved back, then the first browser's used now: its last use is strictly later
    // than the second's, so it would sort first without the current mark (review round 1).
    await runInDurableObject(installed.stub, (_instance: Installation, state) => {
      state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - 5000`);
    });
    const response = await post(installed.env, USE_PATH, {}, { cookies: first, userAgent: FIREFOX_LINUX, address: "192.0.2.10" });
    expect(response.status).toBe(200);

    const { reply, text } = await readAccount(installed, second);
    expect(Object.keys(reply).sort()).toEqual(["accountId", "email", "name", "sessions"]);
    expect(reply).toMatchObject({ accountId, name: NAME, email: EMAIL });
    expect(reply.sessions).toHaveLength(2);
    for (const session of reply.sessions) expect(Object.keys(session).sort()).toEqual(["address", "city", "country", "current", "device", "lastUsedAt"]);
    expect(reply.sessions[0]).toMatchObject({ current: true, device: "Safari on iPhone", address: "192.0.2.20" });
    expect(reply.sessions[1]).toMatchObject({ current: false, device: "Firefox on Linux", address: "192.0.2.10" });
    for (const session of reply.sessions) expect(new Date(session.lastUsedAt).toISOString()).toBe(session.lastUsedAt);

    const tokens = [first[sessionCookieName(identifier)]!, second[sessionCookieName(identifier)]!];
    const hashes = await Promise.all(tokens.map((token) => sessionTokenHash(token)));
    for (const value of [...tokens, ...hashes, ...Object.values(first), ...Object.values(second), FIREFOX_LINUX, SAFARI_IPHONE, "Mozilla"]) {
      expect(text).not.toContain(value);
    }
  });

  it("after a bare reset each of its two reads is retried once", async () => {
    const reset = new Set<string>();
    const wrap: Wrap = async (name, _init, send) => {
      const response = await send();
      if ((name === "accountProfile" || name === "accountSessions") && !reset.has(name)) {
        reset.add(name);
        await response.arrayBuffer();
        throw Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
      }
      return response;
    };
    const { installed } = await seeded("retry", wrap);
    const cookies = await signedIn(installed.env, EMAIL, PASSWORD);
    // Only the first call of each read is reset.
    const { reply } = await readAccount(installed, cookies);
    expect(reply.email).toBe(EMAIL);
    expect(installed.calls.get("accountProfile")).toBe(2);
    expect(installed.calls.get("accountSessions")).toBe(2);
  });
});

describe("GET /api/v1/account when the object is updating (review round 1)", { timeout: 60_000 }, () => {
  it("answers 503 updating, not signed out, when either read is refused updating", async () => {
    for (const operation of ["accountProfile", "accountSessions"]) {
      const wrap: Wrap = async (name, _init, send) => {
        if (name !== operation) return send();
        return new Response(JSON.stringify(refusalBody("updating")), { status: REFUSALS.updating.status, headers: { "content-type": "application/json" } });
      };
      const { installed } = await seeded(`updating-${operation}`, wrap);
      const cookies = await signedIn(installed.env, EMAIL, PASSWORD);
      const response = await get(installed.env, ACCOUNT_PATH, { cookies });
      expect(response.status, operation).toBe(503);
      expect((await refusalOf(response, [])).code).toBe("updating");
    }
  });
});

describe("the session details every session-making route passes (story 1.6, D-4)", { timeout: 180_000 }, () => {
  it("details on every route: a password sign-in, a second step and an accepted invitation each list the exact label, canonical address and place", async () => {
    const { installed, accountId, identifier } = await seeded("every-route");

    // A password sign-in.
    const password = await signedIn(installed.env, EMAIL, PASSWORD, {
      userAgent: FIREFOX_LINUX,
      address: "2001:DB8:0:0:0:0:0:1",
      cf: { city: "Leeds", country: "GB" },
    });
    expect(currentOf((await readAccount(installed, password)).reply)).toMatchObject({
      device: "Firefox on Linux",
      address: "2001:db8::1",
      city: "Leeds",
      country: "GB",
    });

    // A second step: two-step verification on, then a sign-in that needs the second step.
    const on = await turnedOnByRoutes(installed.env, password, PASSWORD);
    const step: RequestOptions = { userAgent: SAFARI_IPHONE, address: "192.0.2.30", cf: { city: "Lyon", country: "FR" } };
    const pending = await signIn(installed.env, EMAIL, PASSWORD, step);
    expect(await pending.clone().json()).toEqual({ secondStep: true });
    const stepped = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { ...step, cookies: jarFrom(pending) });
    expect(stepped.status, await stepped.clone().text()).toBe(200);
    const secondStepCookies = jarFrom(stepped, jarFrom(pending));
    expect(currentOf((await readAccount(installed, secondStepCookies)).reply)).toMatchObject({
      device: "Safari on iPhone",
      address: "192.0.2.30",
      city: "Lyon",
      country: "FR",
    });

    // An accepted invitation, from a third browser.
    const invited = await post(installed.env, INVITE_PATH, { accountId, email: INVITEE, name: INVITEE_NAME, role: "standard" }, { cookies: password });
    expect(invited.status, await invited.clone().text()).toBe(200);
    const { link } = (await invited.json()) as { link: string };
    const accepted = await post(
      installed.env,
      ACCEPT_PATH,
      { secret: link.slice(link.indexOf("#") + 1), name: INVITEE_NAME, password: NEW_PASSWORD },
      { userAgent: EDGE_WINDOWS, address: "192.0.2.40", cf: { city: "Osaka", country: "JP" } },
    );
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    const invitee = jarFrom(accepted);
    expect(invitee[sessionCookieName(identifier)]).toBeDefined();
    const { reply } = await readAccount(installed, invitee);
    expect(reply.email).toBe(INVITEE);
    expect(reply.sessions).toEqual([
      expect.objectContaining({ current: true, device: "Edge on Windows", address: "192.0.2.40", city: "Osaka", country: "JP" }),
    ]);
  });

  it("details on use: a counted request from another address and place updates both on that session, and keeps its device", async () => {
    const { installed, accountId } = await seeded("on-use");
    const cookies = await signedIn(installed.env, EMAIL, PASSWORD, { userAgent: FIREFOX_LINUX, address: "192.0.2.50", cf: { city: "Leeds", country: "GB" } });
    const used = await post(installed.env, USE_PATH, {}, { cookies, userAgent: SAFARI_IPHONE, address: "198.51.100.60", cf: { city: "Porto", country: "PT" } });
    expect(used.status).toBe(200);
    expect(currentOf((await readAccount(installed, cookies)).reply)).toMatchObject({
      device: "Firefox on Linux",
      address: "198.51.100.60",
      city: "Porto",
      country: "PT",
    });

    // A counted route other than the use route: an invitation.
    const invited = await post(installed.env, INVITE_PATH, { accountId, email: INVITEE, name: INVITEE_NAME, role: "standard" }, {
      cookies,
      address: "2001:db8:0:0:1:0:0:1",
      cf: { country: "DE" },
    });
    expect(invited.status).toBe(200);
    expect(currentOf((await readAccount(installed, cookies)).reply)).toMatchObject({
      device: "Firefox on Linux",
      address: "2001:db8::1:0:0:1",
      city: null,
      country: "DE",
    });
  });

  it("the place: request.cf with a valid city and country shows both; none shows nothing; an unknown country (XX) shows nothing", async () => {
    const { installed } = await seeded("place");
    const cases: { cf: Record<string, unknown> | undefined; city: string | null; country: string | null }[] = [
      { cf: { city: "Leeds", country: "GB" }, city: "Leeds", country: "GB" },
      { cf: undefined, city: null, country: null },
      { cf: { city: "Nowhere", country: "XX" }, city: null, country: null },
    ];
    for (const { cf, city, country } of cases) {
      const cookies = await signedIn(installed.env, EMAIL, PASSWORD, { userAgent: FIREFOX_LINUX, address: "192.0.2.70", ...(cf ? { cf } : {}) });
      expect(currentOf((await readAccount(installed, cookies)).reply), JSON.stringify(cf)).toMatchObject({ city, country });
    }
  });

  it("a sign-in without a User-Agent or an address lists no device and no address", async () => {
    const { installed } = await seeded("unknown");
    const cookies = await signedIn(installed.env, EMAIL, PASSWORD);
    expect(currentOf((await readAccount(installed, cookies)).reply)).toMatchObject({ device: null, address: null, city: null, country: null });
  });

  it("stores only the label: no session or details row holds the raw User-Agent after a sign-in and a use (review round 1)", async () => {
    const { installed } = await seeded("raw-header");
    const cookies = await signedIn(installed.env, EMAIL, PASSWORD, { userAgent: FIREFOX_LINUX, address: "192.0.2.80" });
    expect((await post(installed.env, USE_PATH, {}, { cookies, userAgent: SAFARI_IPHONE })).status).toBe(200);
    const stored = await runInDurableObject(installed.stub, (_instance: Installation, state) =>
      JSON.stringify([SESSIONS_TABLE, SESSION_DETAILS_TABLE].map((table) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray())),
    );
    expect(stored).toContain("Firefox on Linux");
    for (const raw of [FIREFOX_LINUX, SAFARI_IPHONE, "Mozilla", "Gecko"]) expect(stored).not.toContain(raw);
  });
});
