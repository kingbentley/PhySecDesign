import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { REFUSALS, refusalBody } from "../shared/refusal";
import { normalisePassword } from "../shared/setup";
import { hashPassword, type PasswordHash } from "../server/auth/password";
import { sessionCookieName, sessionTokenHash } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { SESSION_DETAILS_TABLE, SESSION_ROTATIONS_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import {
  gateAccountOn,
  gateAdministrator,
  get,
  installationFor,
  jarFrom,
  post,
  readSession,
  refusalOf,
  seedAccount,
  setCookiesOf,
  signedIn,
  signOut,
  TWO_STEP_PATH,
  TWO_STEP_START_PATH,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// Story 1.6, spec 4a (D-1, collision C1 route side): which requests record use of the session.
// The router records use for a `countsAsUse: true` route after the origin and input checks and
// before the handler, retried once after a bare reset, logging a failure without values and still
// running the handler; `POST /api/v1/session/use` records once and answers from that record; GET
// routes and the routes declared `countsAsUse: false` never record. Every "records no use" row
// first ages `last_used_at` through `runInDurableObject` (ruling 7), so no test waits for the real
// clock. Every value is made up for the test.

const USE_PATH = "/api/v1/session/use";
const ACCOUNT_PATH = "/api/v1/account";
const INVITE_PATH = "/api/v1/invitations";
const PASSWORD = "correct horse battery staple";
const WRONG = "not the right password at all";
const EMAIL = "dana@acme.test";
const ADDRESS = "198.51.100.23";
const USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0";
/** How far back `last_used_at` is moved before a request, so a write would show. */
const AGED_BY_MS = 5_000;

let hash: PasswordHash;

beforeAll(async () => {
  hash = await hashPassword(normalisePassword(PASSWORD));
});

afterEach(() => {
  vi.restoreAllMocks();
});

interface Browser {
  installed: Installed;
  cookies: Record<string, string>;
  identifier: string;
  tokenHash: string;
  accountId: string;
}

async function signedInBrowser(name: string, wrap?: Wrap): Promise<Browser> {
  const installed = installationFor(`session-use:${name}`, wrap);
  const accountId = await seedAccount(installed.stub, { email: EMAIL, hash });
  const cookies = await signedIn(installed.env, EMAIL, PASSWORD);
  const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
  const tokenHash = await sessionTokenHash(cookies[sessionCookieName(identifier)]!);
  return { installed, cookies, identifier, tokenHash, accountId };
}

/** The session's `last_used_at`, or undefined when it has no row. */
function lastUsed(browser: Browser, tokenHash = browser.tokenHash): Promise<number | undefined> {
  return runInDurableObject(browser.installed.stub, (_instance: Installation, state) =>
    state.storage.sql.exec<{ last_used_at: number }>(`SELECT last_used_at FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, tokenHash).toArray()[0]?.last_used_at,
  );
}

/** Moves every session's last use back by AGED_BY_MS. */
function ageAll(browser: Browser): Promise<void> {
  return runInDurableObject(browser.installed.stub, (_instance: Installation, state) => {
    state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - ?`, AGED_BY_MS);
  });
}

/** Moves every session's last use back by AGED_BY_MS and answers this session's aged value. */
async function aged(browser: Browser): Promise<number> {
  await ageAll(browser);
  const value = await lastUsed(browser);
  expect(value).toBeTypeOf("number");
  return value!;
}

function use(browser: Browser, options: Parameters<typeof post>[3] = {}) {
  return post(browser.installed.env, USE_PATH, {}, { cookies: browser.cookies, ...options });
}

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails `operation` as a bare reset would after the object answered, the first `times` calls. */
function resetFirst(operation: string, times: number): Wrap {
  let left = times;
  return async (name, _init, send) => {
    const response = await send();
    if (name !== operation || left === 0) return response;
    left -= 1;
    await response.arrayBuffer();
    throw bareReset();
  };
}

/** Answers every call to `operation` with the `updating` refusal, as an object mid-update does. */
function updating(operation: string): Wrap {
  return async (name, _init, send) => {
    if (name !== operation) return send();
    return new Response(JSON.stringify(refusalBody("updating")), { status: REFUSALS.updating.status, headers: { "content-type": "application/json" } });
  };
}

/** Fails every call to `operation` with an error before it reaches the object. */
function failing(operation: string): Wrap {
  return async (name, _init, send) => {
    if (name === operation) throw new Error(`${operation} could not be reached in this test.`);
    return send();
  };
}

/** Collects `console.error` lines while `work` runs, without printing them. */
async function errorLines<T>(work: () => Promise<T>): Promise<{ value: T; lines: string[] }> {
  const lines: string[] = [];
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  });
  try {
    return { value: await work(), lines };
  } finally {
    vi.restoreAllMocks();
  }
}

describe("POST /api/v1/session/use (story 1.6, D-1, D-8)", { timeout: 60_000 }, () => {
  it("records use of a live session and answers signed in", async () => {
    const browser = await signedInBrowser("use-live");
    const before = await aged(browser);
    const sent = Date.now();
    const response = await use(browser);
    const answered = Date.now();
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ signedIn: true });
    expect(response.headers.getSetCookie()).toEqual([]);
    const after = (await lastUsed(browser))!;
    expect(after).toBeGreaterThan(before);
    expect(after).toBeGreaterThanOrEqual(sent);
    expect(after).toBeLessThanOrEqual(answered);
    // Declared countsAsUse: false, so the router does not record it a second time.
    expect(browser.installed.calls.get("recordUse")).toBe(1);
  });

  it("is refused without the app's origin or header, and records nothing (standing rule 13)", async () => {
    const browser = await signedInBrowser("use-origin");
    const before = await aged(browser);
    for (const options of [{ origin: null }, { header: null }, { origin: "https://elsewhere.test" }, { header: "0" }] as const) {
      const response = await use(browser, options);
      expect(response.status).toBe(403);
      expect((await refusalOf(response, [])).code).toBe("origin_refused");
    }
    expect(await lastUsed(browser)).toBe(before);
    expect(browser.installed.calls.get("recordUse")).toBeUndefined();
  });

  it("answers not_signed_in without a session, with a dead session and with another installation's cookie", async () => {
    const browser = await signedInBrowser("use-none");
    const dead = { [sessionCookieName(browser.identifier)]: "A".repeat(43) };
    const foreign = { [sessionCookieName("b".repeat(32))]: browser.cookies[sessionCookieName(browser.identifier)]! };
    for (const cookies of [{}, dead, foreign]) {
      const response = await use(browser, { cookies });
      expect(response.status).toBe(401);
      expect((await refusalOf(response, [])).code).toBe("not_signed_in");
    }
  });

  it("is not signed out when the use is not recorded: updating, or reset twice, when it may have been (review round 1; story 12.1)", async () => {
    for (const [wrap, status, code] of [
      [updating("recordUse"), 503, "updating"],
      [resetFirst("recordUse", 2), 500, "may_have_been_saved"],
    ] as const) {
      const browser = await signedInBrowser(`use-updating-${crypto.randomUUID()}`, wrap);
      const { value: response } = await errorLines(() => use(browser));
      expect(response.status).toBe(status);
      expect((await refusalOf(response, [])).code).toBe(code);
    }
  });

  it("is decided by the gate first: a live session is admitted, then its use recorded once; without a live session nothing is recorded (story 1.8, spec 5; D-7)", async () => {
    const browser = await signedInBrowser("use-gate");
    await aged(browser);
    const response = await use(browser);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ signedIn: true });
    expect(browser.installed.calls.get("admit")).toBe(1);
    expect(browser.installed.calls.get("recordUse")).toBe(1);
    // An ended session: the gate refuses not_signed_in, and recordUse is never called.
    browser.installed.calls.clear();
    const before = await aged(browser);
    await runInDurableObject(browser.installed.stub, (_instance: Installation, state) => {
      state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET expires_at = ? WHERE token_hash = ?`, Date.now() - 1, browser.tokenHash);
    });
    const ended = await use(browser);
    expect(ended.status).toBe(401);
    expect((await refusalOf(ended, [])).code).toBe("not_signed_in");
    expect(browser.installed.calls.get("admit")).toBe(1);
    expect(browser.installed.calls.get("recordUse")).toBeUndefined();
    expect(await lastUsed(browser)).toBe(before);
  });

  it("answers not_signed_in when the session ends between the gate's decision and the record, recording nothing (review of spec 5; deferred-intake row 21)", async () => {
    let browser: Browser | null = null;
    // Ends the session just before the record reaches the object, as a sign-out elsewhere committed in between would.
    const endBeforeRecord: Wrap = async (name, _init, send) => {
      if (name === "recordUse" && browser) {
        const ended = browser;
        await runInDurableObject(ended.installed.stub, (_instance: Installation, state) => {
          state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET expires_at = ? WHERE token_hash = ?`, Date.now() - 1, ended.tokenHash);
        });
      }
      return send();
    };
    browser = await signedInBrowser("use-ends-between", endBeforeRecord);
    const before = await aged(browser);
    const response = await use(browser);
    expect(response.status).toBe(401);
    expect((await refusalOf(response, [])).code).toBe("not_signed_in");
    expect(browser.installed.calls.get("admit")).toBe(1);
    expect(browser.installed.calls.get("recordUse")).toBe(1);
    expect(await lastUsed(browser)).toBe(before);
  });

  it("after a bare reset of the gate's decision is retried once, then recorded once (review of spec 5; deferred-intake rows 1 and 11)", async () => {
    const browser = await signedInBrowser("use-admit-retry", resetFirst("admit", 1));
    const before = await aged(browser);
    const response = await use(browser);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ signedIn: true });
    expect(browser.installed.calls.get("admit")).toBe(2);
    expect(browser.installed.calls.get("recordUse")).toBe(1);
    expect((await lastUsed(browser))!).toBeGreaterThan(before);
  });

  it("passes on the gate's refusal: reset twice, or updating, it answers 503 updating and records nothing (review of spec 5)", async () => {
    for (const wrap of [resetFirst("admit", 2), updating("admit")]) {
      const browser = await signedInBrowser(`use-admit-updating-${crypto.randomUUID()}`, wrap);
      const before = await aged(browser);
      const response = await use(browser);
      expect(response.status).toBe(503);
      expect((await refusalOf(response, [])).code).toBe("updating");
      expect(browser.installed.calls.get("recordUse")).toBeUndefined();
      expect(await lastUsed(browser)).toBe(before);
    }
  });

  it("after a bare reset is retried once and answers from the retried record", async () => {
    const browser = await signedInBrowser("use-retry", resetFirst("recordUse", 1));
    const before = await aged(browser);
    const response = await use(browser);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ signedIn: true });
    expect(browser.installed.calls.get("recordUse")).toBe(2);
    expect((await lastUsed(browser))!).toBeGreaterThan(before);
  });
});

describe("the router's use recording (story 1.6, D-1)", { timeout: 120_000 }, () => {
  it("a counted route records use: a two-step start, even when it is refused for a wrong password", async () => {
    const browser = await signedInBrowser("counted-start");
    const before = await aged(browser);
    const sent = Date.now();
    const response = await post(browser.installed.env, TWO_STEP_START_PATH, { accountId: browser.accountId, password: WRONG }, { cookies: browser.cookies });
    expect(response.status).toBe(403);
    const after = (await lastUsed(browser))!;
    expect(after).toBeGreaterThan(before);
    expect(after).toBeGreaterThanOrEqual(sent);
    expect(browser.installed.calls.get("recordUse")).toBe(1);
  });

  it("a counted request the gate refuses still records its use: a standard user's invite is recorded, then refused administrator_only (story 1.8, D-7; deferred-intake row 25)", async () => {
    const admin = await gateAdministrator("counted-refused-by-gate");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const identifier = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.signIn.identifier());
    const tokenHash = await sessionTokenHash(standard.cookies[sessionCookieName(identifier)]!);
    const browser: Browser = { installed: admin.installed, cookies: standard.cookies, identifier, tokenHash, accountId: standard.accountId };
    const before = await aged(browser);
    admin.installed.calls.clear();
    const response = await post(admin.installed.env, INVITE_PATH, { accountId: standard.accountId, email: "robin@acme.test", name: "Robin", role: "standard" }, { cookies: standard.cookies });
    expect(response.status).toBe(403);
    expect((await refusalOf(response, [])).code).toBe("administrator_only");
    expect(admin.installed.calls.get("recordUse")).toBe(1);
    expect((await lastUsed(browser))!).toBeGreaterThan(before);
    // Nothing was invited.
    expect(await runInDurableObject(admin.installed.stub, (_instance: Installation, state) => state.storage.sql.exec("SELECT 1 FROM invitations").toArray())).toHaveLength(0);
  });

  it("a counted route records nothing when the origin check or the input check refuses it", async () => {
    const browser = await signedInBrowser("counted-refused");
    const before = await aged(browser);
    const origin = await post(browser.installed.env, INVITE_PATH, { accountId: "page-account", email: "robin@acme.test", name: "Robin", role: "standard" }, {
      cookies: browser.cookies,
      origin: null,
    });
    expect((await refusalOf(origin, [])).code).toBe("origin_refused");
    const input = await post(browser.installed.env, INVITE_PATH, { accountId: "page-account", email: "robin@acme.test" }, { cookies: browser.cookies });
    expect((await refusalOf(input, [])).code).toBe("invalid_input");
    expect(await lastUsed(browser)).toBe(before);
    expect(browser.installed.calls.get("recordUse")).toBeUndefined();
  });

  it("a GET route records no use: the session read, the account read and the two-step read", async () => {
    const browser = await signedInBrowser("get-no-use");
    const before = await aged(browser);
    for (const path of ["/api/v1/session", ACCOUNT_PATH, TWO_STEP_PATH]) {
      const response = await get(browser.installed.env, path, { cookies: browser.cookies });
      expect(response.status, `${path}: ${await response.clone().text()}`).toBe(200);
    }
    expect(await lastUsed(browser)).toBe(before);
    expect(browser.installed.calls.get("recordUse")).toBeUndefined();
  });

  it("the routes declared countsAsUse: false record no use: sign-in and sign-out", async () => {
    const browser = await signedInBrowser("declared-false");
    const before = await aged(browser);
    // A second sign-in from another browser, and a sign-out of that browser, leave this session as it was.
    const other = await signedIn(browser.installed.env, EMAIL, PASSWORD);
    const out = await signOut(browser.installed.env, { cookies: other });
    expect(out.status).toBe(200);
    expect(await lastUsed(browser)).toBe(before);
    expect(browser.installed.calls.get("recordUse")).toBeUndefined();
  });

  it("a use that cannot be recorded is logged once without values, and the handler still answers", async () => {
    const browser = await signedInBrowser("use-fails", failing("recordUse"));
    const before = await aged(browser);
    const { value: response, lines } = await errorLines(() =>
      post(browser.installed.env, TWO_STEP_START_PATH, { accountId: browser.accountId, password: WRONG }, { cookies: browser.cookies, address: ADDRESS, userAgent: USER_AGENT }),
    );
    // The handler ran: the wrong password was checked and refused.
    expect(response.status).toBe(403);
    expect((await refusalOf(response, [WRONG])).code).toBe("two_step_password_wrong");
    const useLines = lines.filter((line) => line.includes("record_use_failed"));
    expect(useLines).toHaveLength(1);
    expect(lines).toHaveLength(1);
    const cookieValues = Object.values(browser.cookies);
    for (const line of lines) {
      for (const secret of [...cookieValues, ADDRESS, USER_AGENT, "Firefox", WRONG]) expect(line).not.toContain(secret);
    }
    expect(JSON.parse(useLines[0]!)).toEqual({ event: "record_use_failed", route: "twoStepStart", code: "may_have_been_saved" });
    expect(browser.installed.calls.get("recordUse")).toBe(1);
    expect(await lastUsed(browser)).toBe(before);
  });

  it("a counted request without a session, or with a dead one, records nothing and logs nothing (review round 1)", async () => {
    const browser = await signedInBrowser("counted-signed-out");
    for (const cookies of [{}, { [sessionCookieName(browser.identifier)]: "A".repeat(43) }]) {
      browser.installed.calls.clear();
      const { value: response, lines } = await errorLines(() => post(browser.installed.env, TWO_STEP_START_PATH, { accountId: browser.accountId, password: WRONG }, { cookies }));
      expect((await refusalOf(response, [WRONG])).code).toBe("not_signed_in");
      expect(browser.installed.calls.get("recordUse")).toBe(1);
      expect(lines).toEqual([]);
    }
  });

  it("a use refused as updating is logged once with the refusal's code only, and the handler still answers (review round 1)", async () => {
    const browser = await signedInBrowser("use-updating-logged", updating("recordUse"));
    const { value: response, lines } = await errorLines(() =>
      post(browser.installed.env, TWO_STEP_START_PATH, { accountId: browser.accountId, password: WRONG }, { cookies: browser.cookies, address: ADDRESS, userAgent: USER_AGENT }),
    );
    expect((await refusalOf(response, [WRONG])).code).toBe("two_step_password_wrong");
    expect(lines.map((line) => JSON.parse(line))).toEqual([{ event: "record_use_failed", route: "twoStepStart", code: "updating" }]);
  });

  it("a use after a bare reset is retried exactly once", async () => {
    const browser = await signedInBrowser("use-reset", resetFirst("recordUse", 1));
    const before = await aged(browser);
    const response = await post(browser.installed.env, TWO_STEP_START_PATH, { accountId: browser.accountId, password: WRONG }, { cookies: browser.cookies });
    expect(response.status).toBe(403);
    expect(browser.installed.calls.get("recordUse")).toBe(2);
    expect((await lastUsed(browser))!).toBeGreaterThan(before);
  });

  it("a use reset twice is retried once, then logged once, and the handler still answers", async () => {
    const browser = await signedInBrowser("use-reset-twice", resetFirst("recordUse", 2));
    await aged(browser);
    const { value: response, lines } = await errorLines(() =>
      post(browser.installed.env, TWO_STEP_START_PATH, { accountId: browser.accountId, password: WRONG }, { cookies: browser.cookies }),
    );
    expect(response.status).toBe(403);
    expect((await refusalOf(response, [WRONG])).code).toBe("two_step_password_wrong");
    expect(browser.installed.calls.get("recordUse")).toBe(2);
    expect(lines.filter((line) => line.includes("record_use_failed"))).toHaveLength(1);
    expect(lines).toHaveLength(1);
  });
});

describe("a replaced session's cookie through the routes (story 1.6, collision C1)", { timeout: 60_000 }, () => {
  /** Signs in again presenting the first cookie, which replaces it: answers both cookie jars. */
  async function replaced(name: string) {
    const browser = await signedInBrowser(name);
    const response = await post(browser.installed.env, "/api/v1/session/sign-in", { email: EMAIL, password: PASSWORD }, { cookies: browser.cookies });
    expect(response.status, await response.clone().text()).toBe(200);
    const fresh = jarFrom(response, browser.cookies);
    const freshHash = await sessionTokenHash(fresh[sessionCookieName(browser.identifier)]!);
    expect(freshHash).not.toBe(browser.tokenHash);
    expect(await lastUsed(browser)).toBeUndefined();
    return { browser, fresh, freshHash };
  }

  it("the session read on the old cookie within 60 seconds answers signed out without clearing it; after 60 seconds it clears it again", async () => {
    const { browser } = await replaced("tombstone-read");
    const within = await readSession(browser.installed.env, { cookies: browser.cookies });
    expect(within.status).toBe(200);
    expect(await within.json()).toMatchObject({ signedIn: false });
    expect(setCookiesOf(within).filter((cookie) => cookie.name === sessionCookieName(browser.identifier))).toEqual([]);

    // The tombstone's 60 seconds pass: moved back through the object, not waited for.
    await runInDurableObject(browser.installed.stub, (_instance: Installation, state) => {
      state.storage.sql.exec(`UPDATE ${SESSION_ROTATIONS_TABLE} SET until = ?`, Date.now() - 1);
    });
    const after = await readSession(browser.installed.env, { cookies: browser.cookies });
    expect(await after.json()).toMatchObject({ signedIn: false });
    const cleared = setCookiesOf(after).filter((cookie) => cookie.name === sessionCookieName(browser.identifier));
    expect(cleared).toHaveLength(1);
    expect(cleared[0]!.attributes["max-age"]).toBe("0");
  });

  it("the old cookie within 60 seconds is not signed in on the use route and the account read, and records no use", async () => {
    const { browser, freshHash } = await replaced("tombstone-elsewhere");
    await ageAll(browser);
    const freshBefore = await lastUsed(browser, freshHash);
    for (const response of [await use(browser), await get(browser.installed.env, ACCOUNT_PATH, { cookies: browser.cookies })]) {
      expect(response.status).toBe(401);
      expect((await refusalOf(response, [])).code).toBe("not_signed_in");
      expect(setCookiesOf(response)).toEqual([]);
    }
    expect(await lastUsed(browser, freshHash)).toBe(freshBefore);
    expect(await lastUsed(browser)).toBeUndefined();
    const oldDetails = await runInDurableObject(browser.installed.stub, (_instance: Installation, state) =>
      state.storage.sql.exec(`SELECT * FROM ${SESSION_DETAILS_TABLE} WHERE token_hash = ?`, browser.tokenHash).toArray(),
    );
    expect(oldDetails).toEqual([]);
  });
});
