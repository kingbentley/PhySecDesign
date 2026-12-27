import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import {
  ACCESS_TOKEN_DAYS_MAX,
  ACCESS_TOKEN_NAME_BOUND,
  ACCESS_TOKEN_PREFIX,
  ACCESS_TOKENS_ACTIVE_MAX,
  accessTokenCreateReply,
  accessTokenNameField,
  accessTokenRevokeReply,
  accessTokensReply,
  type AccessTokenEntry,
  type AccessTokensReply,
} from "../shared/accessTokens";
import { ACTIVITY_NAME_MAX, describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { REFUSALS, tokenExpiryMessage, type RefusalCode } from "../shared/refusal";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { accessTokenHash, accessTokenHashesEqual, isAccessTokenShaped, newAccessToken } from "../server/auth/accessToken";
import { hashPassword } from "../server/auth/password";
import { fromBase64Url, randomHex, sha256Hex, toBase64Url } from "../server/auth/session";
import { handleRequest } from "../server/index";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import { ACCOUNT_ROUTES, TOKEN_ROUTES, type Installation } from "../server/installation/Installation";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { EMAIL_FAILURES_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import { ACCESS_TOKEN_PROJECTS_TABLE, ACCESS_TOKENS_TABLE, createAccessTokenInput } from "../server/installation/tokenStore";
import { ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE, TWO_STEP_PRUNE_BATCH } from "../server/installation/twoStepStore";
import { EMAIL_FREE_FAILURES } from "../shared/signin";
import { callObject, type ObjectCallResult } from "../server/objects/call";
import {
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  gateInputFor,
  get,
  insertMembership,
  ORIGIN,
  post,
  projectCreatedBy,
  signedIn,
  signOut,
  type GateBrowser,
  type Installed,
  type RequestOptions,
  type Wrap,
  insertProjectRow,
} from "./signin-helpers";

// Access tokens in the store (story 1.19, build 3; D-2, D-5, D-15, D-16, D-18): what a token is, the
// person's list, making one after the counted password check, and ending one. Owns criteria 4, 37, 42, 43
// and 46. No request is accepted with a token yet.
//
// Every token is made by the code under test and kept in memory only. A token, a hash or a password is
// compared through a boolean (`includes`, `===`), never with a matcher that would print it.

const PATH = "/api/v1/account/access-tokens";
const REVOKE_PATH = "/api/v1/account/access-tokens/revoke";
const DAY = 24 * 60 * 60 * 1000;
const WRONG_PASSWORD = "not the password of this account";

type Values = Record<string, unknown>;

interface Answer {
  status: number;
  code: string | null;
  field: string | null;
  message: string | null;
}

interface Made extends Answer {
  token: string;
  entry: AccessTokenEntry;
}

const VALUES = { name: "Claude on my laptop", kind: "read", projects: "all", expiresInDays: 90, currentPassword: GATE_PASSWORD };

/** A reply's status, code, field and message, and its body, which no assertion may print. */
async function answerOf(response: Response): Promise<{ answer: Answer; body: Record<string, unknown> }> {
  const body = (await response.json()) as Record<string, unknown>;
  const error = body.error as { code: string; field?: string; message: string } | undefined;
  return { answer: { status: response.status, code: error?.code ?? null, field: error?.field ?? null, message: error?.message ?? null }, body };
}

async function create(who: GateBrowser, values: Values = {}, options: RequestOptions = {}): Promise<Made> {
  const response = await post(who.installed.env, PATH, { accountId: who.accountId, ...VALUES, ...values }, { cookies: who.cookies, ...options });
  const { answer, body } = await answerOf(response);
  if (answer.status === 200) expect(accessTokenCreateReply.safeParse(body).success, "the reply is the declared one").toBe(true);
  return { ...answer, token: (body.token as string | undefined) ?? "", entry: body.entry as AccessTokenEntry };
}

const outcome = (answer: { status: number; code: string | null }) => [answer.status, answer.code];
const OK = [200, null];
const refusedAs = (code: RefusalCode) => [REFUSALS[code]?.status, code];

async function createOk(who: GateBrowser, values: Values = {}): Promise<Made> {
  const made = await create(who, values);
  expect(outcome(made)).toEqual(OK);
  return made;
}

async function revoke(who: GateBrowser, tokenId: string, options: RequestOptions = {}): Promise<Answer & { entry: AccessTokenEntry }> {
  const response = await post(who.installed.env, REVOKE_PATH, { accountId: who.accountId, tokenId }, { cookies: who.cookies, ...options });
  const { answer, body } = await answerOf(response);
  if (answer.status === 200) expect(accessTokenRevokeReply.safeParse(body).success, "the reply is the declared one").toBe(true);
  return { ...answer, entry: body.entry as AccessTokenEntry };
}

async function list(who: GateBrowser): Promise<AccessTokensReply> {
  const response = await get(who.installed.env, PATH, { cookies: who.cookies });
  expect(response.status).toBe(200);
  const body = (await response.json()) as AccessTokensReply;
  expect(accessTokensReply.safeParse(body).success, "the read is the declared one").toBe(true);
  expect(body.accountId, "the list says whose it is").toBe(who.accountId);
  return body;
}

function query<T extends Record<string, SqlStorageValue>>(installed: Installed, statement: string, ...bindings: SqlStorageValue[]): Promise<T[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<T>(statement, ...bindings).toArray());
}

const countOf = async (installed: Installed, table: string) => (await query<{ n: number }>(installed, `SELECT COUNT(*) AS n FROM ${table}`))[0]!.n;

/** Agent access as an administrator would save it, written straight to its table. */
function setAgentAccess(installed: Installed, enabled: boolean, maxDays = 365): Promise<unknown> {
  return query(
    installed,
    `INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (1, 2, ?, ?)
     ON CONFLICT (id) DO UPDATE SET enabled = excluded.enabled, max_days = excluded.max_days`,
    enabled ? 1 : 0,
    maxDays,
  );
}

type TokenRow = {
  id: string;
  hash: string | null;
  account_id: string;
  name: string;
  kind: string;
  reach: string;
  created_at: number;
  expires_at: number;
  last_used_at: number | null;
  shortened_at: number | null;
  ended_at: number | null;
  ended_reason: string | null;
};

/** The table's rows, oldest first, each with whether it holds a hash in the hash's place, so that no assertion prints one. */
async function rows(installed: Installed): Promise<(Omit<TokenRow, "hash"> & { hasHash: boolean })[]> {
  const stored = await query<TokenRow>(installed, `SELECT * FROM ${ACCESS_TOKENS_TABLE} ORDER BY created_at, rowid`);
  return stored.map(({ hash, ...row }) => ({ ...row, hasHash: hash !== null }));
}

interface Seed {
  name?: string;
  createdAt?: number;
  expiresAt?: number;
  endedAt?: number;
  reason?: string;
}

/** A token written straight to the table, with a made-up hash unless it has ended. Answers its id. */
async function seedToken(who: GateBrowser, values: Seed = {}): Promise<string> {
  const id = crypto.randomUUID();
  const ended = values.endedAt !== undefined;
  await query(
    who.installed,
    `INSERT INTO ${ACCESS_TOKENS_TABLE} (id, hash, account_id, name, kind, reach, created_at, expires_at, ended_at, ended_reason)
     VALUES (?, ?, ?, ?, 'read', 'all', ?, ?, ?, ?)`,
    id,
    ended ? null : randomHex(32),
    who.accountId,
    values.name ?? "Seeded",
    values.createdAt ?? Date.now() - DAY,
    values.expiresAt ?? Date.now() + 30 * DAY,
    values.endedAt ?? null,
    ended ? (values.reason ?? "owner") : null,
  );
  return id;
}

async function seedTokens(who: GateBrowser, count: number): Promise<void> {
  for (let index = 0; index < count; index += 1) await seedToken(who);
}

/** The log's entries about tokens, and any it could not read, oldest first. */
function entries(installed: Installed): Promise<ActivityEntry[]> {
  return runInDurableObject(installed.stub, (instance: Installation) =>
    instance.activityLog
      .read({}, null, 500)
      .entries.filter((entry) => entry.kind.startsWith("token_") || entry.kind === "unknown")
      .reverse(),
  );
}

const words = (entry: ActivityEntry) => describeEntry(entry, (iso) => `<${iso}>`);

/** The raised failure counts of the emails. */
async function counts(installed: Installed): Promise<number[]> {
  const found = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.counts());
  return found.byEmail.map((row) => row.failures);
}

/** Runs `work`, which must leave no new token, chosen project or entry. */
async function makesNothing(installed: Installed, work: () => Promise<void>): Promise<void> {
  const state = async () => [await countOf(installed, ACCESS_TOKENS_TABLE), await countOf(installed, ACCESS_TOKEN_PROJECTS_TABLE), (await entries(installed)).length];
  const before = await state();
  await work();
  expect(await state(), "tokens, chosen projects, entries").toEqual(before);
}

/** Runs `work` while the log refuses every entry. */
async function withAppendThrowing(installed: Installed, work: () => Promise<void>): Promise<void> {
  await runInDurableObject(installed.stub, (instance: Installation) => {
    instance.activityLog.append = () => {
      throw new Error("append refused for the test");
    };
  });
  try {
    await work();
  } finally {
    await runInDurableObject(installed.stub, (instance: Installation) => void delete (instance.activityLog as { append?: unknown }).append);
  }
}

/** Work a test sets, run once just before the new token is sent to the object; and every operation's input as text. */
interface Between {
  work: (() => Promise<unknown>) | null;
  inputs: string[];
}

function beforeTheWrite(): { hook: Between; wrap: Wrap } {
  const hook: Between = { work: null, inputs: [] };
  return {
    hook,
    wrap: async (operation, init, send) => {
      hook.inputs.push(String(init?.body ?? ""));
      const { work } = hook;
      if (operation === "createAccessToken" && work !== null) {
        hook.work = null;
        await work();
      }
      return send();
    },
  };
}

/** Sends every call through, but the first call to `operation` loses its reply to a reset of the object. */
function resetOnce(operation: string): Wrap {
  let done = false;
  return async (name, _init, send) => {
    const response = await send();
    if (name !== operation || done) return response;
    done = true;
    await response.arrayBuffer();
    throw Object.assign(new Error("The object was reset for the test."), { durableObjectReset: true });
  };
}

/** Runs `work` with every line of every console method kept in `lines` instead of printed. */
async function logged<T>(lines: string[], work: () => Promise<T>): Promise<T> {
  const target = console as unknown as Record<string, unknown>;
  const names = new Set<string>();
  for (let from: object = target; from !== Object.prototype && from !== null; from = Object.getPrototypeOf(from) as object) {
    for (const name of Object.getOwnPropertyNames(from)) if (name !== "constructor" && typeof target[name] === "function") names.add(name);
  }
  const saved = [...names].map((name) => [name, target[name]] as const);
  const textOf = (arg: unknown) => (typeof arg === "string" ? arg : arg instanceof Error ? `${arg.stack} ${arg.message}` : (JSON.stringify(arg) ?? String(arg)));
  for (const [method] of saved) target[method] = (...args: unknown[]) => void lines.push(args.map(textOf).join(" "));
  try {
    return await work();
  } finally {
    for (const [method, value] of saved) target[method] = value;
  }
}

/** The code `work` is refused with inside the object, or "ok". */
async function codeIn(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
    return "ok";
  } catch (error) {
    return String((error as { code?: unknown }).code);
  }
}

/** An administrator and a standard user, with agent access on. */
async function people(name: string, wrap?: Wrap): Promise<{ admin: GateBrowser; sam: GateBrowser; installed: Installed }> {
  const admin = await gateAdministrator(`access-tokens:${name}`, wrap);
  const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
  await setAgentAccess(admin.installed, true);
  return { admin, sam, installed: admin.installed };
}

function operation<T>(installed: Installed, name: string, input: unknown): Promise<ObjectCallResult<T>> {
  const namespace = installed.env.INSTALLATION;
  return callObject<T>(namespace, namespace.idFromName("installation"), name, input);
}

const codeOf = (result: ObjectCallResult<unknown>) => (result.ok ? "ok" : result.body.error.code);
const createGate = (who: GateBrowser) => gateInputFor("accessTokenCreate", who.cookies, { account: who.accountId });
const passwordGate = (who: GateBrowser) => gateInputFor("accountPassword", who.cookies, { account: who.accountId });

/** A counted password check through the object, as the Worker asks for it. Answers its ticket. */
async function ticketFor(who: GateBrowser, expiresInDays = 90): Promise<string> {
  const checked = await operation<{ ticket: string }>(who.installed, "accountCheck", { gate: createGate(who), address: "unknown", purpose: "create_access_token", expiresInDays });
  if (!checked.ok) throw new Error(`The check was refused: ${codeOf(checked)}.`);
  return checked.value.ticket;
}

/** The writing step through the object, as the Worker completes a right password. */
const complete = (who: GateBrowser, ticket: string, changes: Values = {}) =>
  operation(who.installed, "createAccessToken", {
    gate: createGate(who),
    ticket,
    outcome: "success",
    hash: randomHex(32),
    name: "Through the object",
    kind: "read",
    projects: "all",
    expiresInDays: 90,
    ...changes,
  });

describe("what a token is (CG-06)", () => {
  it("ssat_ and 32 random bytes as base64url: 48 characters, another each time", () => {
    const tokens = Array.from({ length: 200 }, () => newAccessToken());
    expect(tokens.every((token) => token.startsWith("ssat_") && token.length === 48)).toBe(true);
    expect(tokens.every((token) => fromBase64Url(token.slice(5)).byteLength === 32)).toBe(true);
    expect(new Set(tokens).size).toBe(200);
    expect(tokens.every((token) => isAccessTokenShaped(token))).toBe(true);
  });

  it("The shape: another prefix, length or character is not a token's", () => {
    const rest = "a".repeat(43);
    expect(isAccessTokenShaped(`ssat_${rest}`)).toBe(true);
    const others = ["", "ssat_", rest, `ssat_${rest}a`, `ssat_${rest.slice(1)}`, `SSAT_${rest}`, `ssat-${rest}`, ` ssat_${rest}`, `ssat_${rest}\n`, `ssat_${rest.slice(1)}+`, `ssat_${rest.slice(1)}=`];
    for (const value of others) expect(isAccessTokenShaped(value), JSON.stringify(value)).toBe(false);
  });

  it("The hash is the SHA-256 of the whole text, prefix included", async () => {
    const token = `ssat_${"b".repeat(43)}`;
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
    const expected = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    expect((await accessTokenHash(token)) === expected).toBe(true);
    expect((await accessTokenHash(token.slice(5))) === expected).toBe(false);
  });

  it("Two hashes are equal only when every character is", () => {
    const hash = randomHex(32);
    const last = hash.endsWith("0") ? "1" : "0";
    expect(accessTokenHashesEqual(hash, `${hash}`)).toBe(true);
    for (const other of [hash.slice(0, -1) + last, hash.slice(0, -1), `${hash}0`, ""]) expect(accessTokenHashesEqual(hash, other)).toBe(false);
  });
});

describe("the shared rules (D-16)", () => {
  it("The bound of a name in a reply is the log's, so that neither refuses a stored name; ten are the most active", () => {
    expect(ACCESS_TOKEN_NAME_BOUND).toBe(ACTIVITY_NAME_MAX);
    expect(ACCESS_TOKENS_ACTIVE_MAX).toBe(10);
  });

  it("A name: 1 to 80 characters after trimming, something visible, no control and no direction-changing character", () => {
    const ok = (name: string) => accessTokenNameField.safeParse(name).success;
    for (const name of ["a", "a".repeat(80), `  ${"a".repeat(80)}  `, "\u{1F600}".repeat(80), "Claude d'\u00c9lodie", "\u05d0\u05d1\u05d2"]) expect(ok(name), name).toBe(true);
    for (const name of ["", "   ", "a".repeat(81), "\u{1F600}".repeat(81), "a\nb", "a\tb", "\u200b\u200b", "\u2800", "a\ud800"]) expect(ok(name), JSON.stringify(name)).toBe(false);
    for (const code of [0x61c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069]) {
      expect(ok(`a${String.fromCodePoint(code)}b`), code.toString(16)).toBe(false);
    }
    expect(accessTokenNameField.parse("  Cafe\u0301 ")).toBe("Caf\u00e9");
  });

  it("A name with a double quote or a hidden character is refused, wherever it stands; ordinary names pass", () => {
    const ok = (name: string) => accessTokenNameField.safeParse(name).success;
    const refused = [0x22, 0x201c, 0x201d, 0xad, 0x600, 0x61c, 0x180e, 0x200b, 0x200c, 0x200d, 0x200e, 0x202e, 0x2060, 0x2064, 0x2066, 0x206f, 0xfff9, 0xe0001, 0xe0061];
    for (const code of refused) {
      const character = String.fromCodePoint(code);
      for (const name of [`${character}ab`, `a${character}b`, `ab${character}`]) expect(ok(name), `${code.toString(16)} at ${name.indexOf(character)}`).toBe(false);
    }
    // U+FEFF is white space to `trim`, so at either end it is taken off before the rule is asked, and not stored.
    expect(ok("a\ufeffb")).toBe(false);
    for (const name of ["\ufeffab", "ab\ufeff"]) expect(accessTokenNameField.parse(name) === "ab").toBe(true);
    // Build 3's question 1: a name that ends its own quotation and goes on as the entry's sentences do.
    expect(ok('Claude". Revoked by an administrator. "x')).toBe(false);
    // The family emoji is joined with U+200D: refused with it, which is accepted.
    expect(ok("\u{1F468}\u200d\u{1F469}\u200d\u{1F467}")).toBe(false);
    for (const name of ["Dana's laptop", "Claude-on-site", "Claude (laptop) [2]", "Zo\u00eb \u00c5ngstr\u00f6m", "Robot \u{1F916}", "Heart \u2764\ufe0f", "\u2018Claude\u2019"]) expect(ok(name), name).toBe(true);
  });

  it("A mark that looks like a double quote, and a blank character that is not a format character, is refused wherever it stands; emoji, accents, other scripts and single quotes pass", () => {
    const ok = (name: string) => accessTokenNameField.safeParse(name).success;
    const at = (code: number) => {
      const character = String.fromCodePoint(code);
      return [`${character}ab`, `a${character}b`, `ab${character}`].map(ok);
    };
    const quotes = [0x201e, 0x201f, 0x2033, 0x2036, 0x02ba, 0x02dd, 0x02ee, 0x05f4, 0x3003, 0x301d, 0x301e, 0x301f, 0xff02];
    const drawnAlike = [0x02f5, 0x02f6, 0x2034, 0x2037, 0x2057, 0x275d, 0x275e, 0x2760, 0x2e42, 0x1f676, 0x1f677, 0x1f678];
    // Every one but U+FE0F, here by examples: Hangul fillers, the grapheme joiner, variation selectors, and U+2800.
    const blanks = [0x034f, 0x115f, 0x1160, 0x17b4, 0x17b5, 0x180b, 0x180f, 0x2065, 0x3164, 0xfe00, 0xfe0e, 0xffa0, 0xe0100, 0xe01ef, 0xe0fff, 0x2800];
    for (const code of [...quotes, ...drawnAlike, ...blanks]) expect(at(code), code.toString(16)).toEqual([false, false, false]);
    // White space is taken off at either end, and refused inside unless it is the space itself.
    for (const code of [0x00a0, 0x1680, 0x2000, 0x2003, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000]) {
      const character = String.fromCodePoint(code);
      expect(ok(`a${character}b`), code.toString(16)).toBe(false);
      for (const name of [`${character}ab`, `ab${character}`]) expect(accessTokenNameField.parse(name) === "ab", code.toString(16)).toBe(true);
    }
    const passing = [
      "Claude on my laptop",
      "Heart \u2764\ufe0f",
      "\u2764\ufe0f Heart",
      "Two \u2764\ufe0f hearts",
      "Dana's",
      "Dana\u2019s",
      "\u201aDana\u2018",
      "Zo\u00eb",
      "x\u030b y\u030e",
      "\u00abClaude\u00bb",
      "\u041a\u043b\u043e\u0434",
      "\u30af\u30ed\u30fc\u30c9",
      "\u05e7\u05dc\u05d5\u05d3",
      "\u0643\u0644\u0648\u062f",
      "\ud55c\uad6d\uc5b4",
      "\u0915\u094d\u0932\u0949\u0921",
    ];
    for (const name of passing) expect(ok(name), name).toBe(true);
  });

  // The ruling on build 4b's first question, which closes the rule.
  it("U+FE0F passes only directly after an emoji or a keycap's character, once", () => {
    const ok = (name: string) => accessTokenNameField.safeParse(name).success;
    const passing = ["\u2764\ufe0f", "a\u2764\ufe0fb", "\u{1F916}\ufe0f", "\u{1F44D}\u{1F3FD}\ufe0f", "\u00a9\ufe0f", ...[..."0123456789#*"].map((key) => `Key ${key}\ufe0f\u20e3`)];
    for (const name of passing) expect(ok(name), JSON.stringify(name)).toBe(true);
    const refused = ["Claude\ufe0f", "\ufe0fClaude", "a\ufe0fb", "a \ufe0fb", "-\ufe0f", "\u0661\ufe0f", "\u2764\ufe0f\ufe0f", "1\ufe0f\ufe0f\u20e3", "\u2764 \ufe0f"];
    for (const name of refused) expect(ok(name), JSON.stringify(name)).toBe(false);
  });

  it("A combining mark directly after a space is refused; one on a letter or another mark passes", () => {
    const ok = (name: string) => accessTokenNameField.safeParse(name).success;
    // U+030B on a space is drawn as a double quote. Also a spacing and an enclosing mark.
    for (const mark of ["\u030b", "\u0301", "\u0903", "\u20dd"]) for (const name of [`a ${mark}b`, `a  ${mark}`]) expect(ok(name), JSON.stringify(name)).toBe(false);
    for (const name of ["x\u030b b", "x\u030b\u0301", "a\u20dd b", "\u0915\u094d \u0932"]) expect(ok(name), JSON.stringify(name)).toBe(true);
  });

  it("Three more blank characters are refused, wherever they stand: U+1D159, U+13441, U+13442; their neighbours pass", () => {
    const at = (code: number) => {
      const character = String.fromCodePoint(code);
      return [`${character}ab`, `a${character}b`, `ab${character}`].map((name) => accessTokenNameField.safeParse(name).success);
    };
    for (const code of [0x1d159, 0x13441, 0x13442]) expect(at(code), code.toString(16)).toEqual([false, false, false]);
    for (const code of [0x1d158, 0x1d15a, 0x13443]) expect(at(code), code.toString(16)).toEqual([true, true, true]);
  });

  // Build 9's question 1: a token pasted into the name would be stored, and shown to administrators.
  it("A name that holds a token's prefix is refused, wherever it stands; other names like it pass", () => {
    const ok = (name: string) => accessTokenNameField.safeParse(name).success;
    for (const name of [ACCESS_TOKEN_PREFIX, `${ACCESS_TOKEN_PREFIX}abc`, `my ${ACCESS_TOKEN_PREFIX}abc`, `Claude${ACCESS_TOKEN_PREFIX}`, `  ${ACCESS_TOKEN_PREFIX}abc  `]) expect(ok(name), name).toBe(false);
    for (const name of ["ssat", "ssat abc", "ss at_", "SSAT_abc", "Ssat_"]) expect(ok(name), name).toBe(true);
  });

  it("The reply that lists a person's tokens says whose they are: without the account it is not the declared one", () => {
    const reply = { enabled: false, maxDays: 365, defaultDays: 90, apiAddress: `${ORIGIN}/api/v1/`, mcpAddress: null, projects: [], tokens: [] };
    expect(accessTokensReply.safeParse({ accountId: "account-1", ...reply }).success).toBe(true);
    expect(accessTokensReply.safeParse(reply).success).toBe(false);
  });

  it("Two or more spaces in a row are made one, after the trimming and before the count; not refused", () => {
    const parsed = (name: string) => accessTokenNameField.safeParse(name).data;
    expect(parsed("  Claude   on  my laptop ")).toBe("Claude on my laptop");
    expect(parsed(`${"a".repeat(40)}${" ".repeat(30)}${"b".repeat(39)}`)).toBe(`${"a".repeat(40)} ${"b".repeat(39)}`);
    expect(parsed(`${"a".repeat(40)}  ${"b".repeat(40)}`)).toBeUndefined();
    expect(parsed("a b c")).toBe("a b c");
  });

  it("The refusals are wording.md's; the expiry's message states the maximum, the table's own the highest there is", () => {
    expect(tokenExpiryMessage(30)).toBe("Enter a whole number of days from 1 to 30. No token was created.");
    expect(REFUSALS.token_expiry).toEqual({ status: 400, message: tokenExpiryMessage(ACCESS_TOKEN_DAYS_MAX) });
    expect(REFUSALS.agent_access_off).toEqual({ status: 403, message: "Agent access is off on this installation. An administrator can turn it on in Settings." });
    expect(REFUSALS.token_limit).toEqual({ status: 409, message: "You have 10 active tokens, the most allowed. Revoke one first. No token was created." });
    expect(REFUSALS.access_token_not_found).toEqual({ status: 404, message: "There is no such access token." });
  });
});

describe("the routes", () => {
  it("Are person only; the two changes bind the page's account and count as use; summaries as wording.md", () => {
    const shown = ROUTE_LIST.filter((route) => route.path.startsWith(PATH)).map((route) => [
      route.id,
      route.method,
      route.path,
      route.class,
      route.bindsAccount ?? null,
      route.countsAsUse ?? null,
      route.summary,
    ]);
    expect(shown).toEqual([
      [
        "accessTokens",
        "GET",
        PATH,
        "personOnly",
        null,
        null,
        "The signed-in account's access tokens, whether agent access is on, the longest lifetime, the addresses to give to an agent and the projects a token may be limited to. Never a token.",
      ],
      ["accessTokenCreate", "POST", PATH, "personOnly", true, true, "Creates an access token for the signed-in account; the only reply that holds it."],
      ["accessTokenRevoke", "POST", REVOKE_PATH, "personOnly", true, true, "Revokes one of the signed-in account's access tokens."],
    ]);
  });
});

describe("making a token", { timeout: 120_000 }, () => {
  it("Each kind and reach: the token once with its entry, the row with the hash only, one Activity entry, and the counts cleared", async () => {
    const { admin, sam, installed } = await people("kinds");
    const depot = await projectCreatedBy(admin, "Harbour depot");
    const annex = await projectCreatedBy(admin, "Annex");
    await projectCreatedBy(admin, "Not theirs");
    for (const projectId of [depot, annex]) await insertMembership(installed, { projectId, accountId: sam.accountId, role: "viewer" });
    const cases = [
      ["read", "all"],
      ["read", [depot, annex]],
      ["draft", "all"],
      ["draft", [depot, annex]],
    ] as const;

    for (const [index, [kind, projects]] of cases.entries()) {
      const all = projects === "all";
      const name = `Token ${index}`;
      const days = index + 1;
      const before = Date.now();
      const made = await createOk(sam, { name, kind, projects, expiresInDays: days });
      expect(isAccessTokenShaped(made.token)).toBe(true);

      const row = (await rows(installed)).at(-1)!;
      expect(row).toEqual({
        id: made.entry.id,
        hasHash: true,
        account_id: sam.accountId,
        name,
        kind,
        reach: all ? "all" : "chosen",
        created_at: row.created_at,
        expires_at: row.created_at + days * DAY,
        last_used_at: null,
        shortened_at: null,
        ended_at: null,
        ended_reason: null,
      });
      expect(row.created_at).toBeGreaterThanOrEqual(before);
      const [stored] = await query<{ hash: string }>(installed, `SELECT hash FROM ${ACCESS_TOKENS_TABLE} WHERE id = ?`, made.entry.id);
      expect(stored!.hash === (await accessTokenHash(made.token)), "the hash of the whole token").toBe(true);

      expect(made.entry).toEqual({
        id: row.id,
        name,
        kind,
        reach: all ? "all" : "chosen",
        projects: all ? [] : [{ id: annex, name: "Annex" }, { id: depot, name: "Harbour depot" }],
        createdAt: new Date(row.created_at).toISOString(),
        expiresAt: new Date(row.expires_at).toISOString(),
        expiryLowered: false,
        lastUsedAt: null,
        state: "active",
        reason: null,
      });
      expect((await list(sam)).tokens[0]).toEqual(made.entry);

      const written = await entries(installed);
      expect(written).toHaveLength(index + 1);
      const entry = written.at(-1)!;
      expect(entry).toMatchObject({
        kind: "token_created",
        at: made.entry.createdAt,
        actor: { kind: "account", id: sam.accountId, name: sam.name, email: sam.email, via: null },
        subject: null,
        project: null,
        networkAddress: null,
        detail: { tokenId: made.entry.id, name, tokenKind: kind, projects: all ? "all" : ["Annex", "Harbour depot"], expiresAt: made.entry.expiresAt },
      });
      expect(words(entry)).toEqual({
        who: "Sam Standard",
        what: "Access token created",
        detail: `"${name}", ${kind === "read" ? "Read only" : "Read and draft"}. Projects: ${all ? "all of their projects" : "Annex, Harbour depot"}. Expires <${made.entry.expiresAt}>.`,
      });
      expect(marksOf(entry)).toEqual([]);
    }
    expect(await countOf(installed, ACCESS_TOKEN_PROJECTS_TABLE)).toBe(4);
    expect(await counts(installed)).toEqual([]);
    expect(await countOf(installed, ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE)).toBe(0);
  });

  it("Two at once with nine active: one is made, the other refused token_limit", async () => {
    const { sam, installed } = await people("at-once");
    await seedTokens(sam, 9);
    const made = await Promise.all([create(sam, { name: "One" }), create(sam, { name: "Two" })]);
    expect(made.map(outcome).sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([OK, refusedAs("token_limit")]);
    expect(await countOf(installed, ACCESS_TOKENS_TABLE)).toBe(10);
    expect(await entries(installed)).toHaveLength(1);
  });

  it("Ten are counted for each person; ended and expired ones do not count", async () => {
    const { admin, sam } = await people("ten");
    await seedTokens(admin, 10);
    await seedTokens(sam, 9);
    await seedToken(sam, { endedAt: Date.now() - 1000 });
    await seedToken(sam, { expiresAt: Date.now() - 1000 });
    await createOk(sam);
    expect(outcome(await create(sam))).toEqual(refusedAs("token_limit"));
    expect(outcome(await create(admin))).toEqual(refusedAs("token_limit"));
  });

  it("A wrong password: account_password_wrong, counted, no token; the right one then clears the count", async () => {
    const { sam, installed } = await people("wrong-password");
    await makesNothing(installed, async () => {
      for (const expected of [1, 2]) {
        expect(outcome(await create(sam, { currentPassword: WRONG_PASSWORD }))).toEqual(refusedAs("account_password_wrong"));
        expect(await counts(installed)).toEqual([expected]);
      }
    });
    expect(await countOf(installed, ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE)).toBe(0);
    await createOk(sam);
    expect(await counts(installed)).toEqual([]);
  });

  it("With a browser's marker and a network address: a wrong password raises all three counts; the right one clears the email's, the marker's and its own address failure", async () => {
    const { sam, installed } = await people("all-counts");
    const raised = () =>
      runInDurableObject(installed.stub, (instance: Installation) => {
        const { byEmail, byMarker, byAddress } = instance.signIn.counts();
        return { email: byEmail.map((row) => row.failures), marker: byMarker.map((row) => row.failures), address: byAddress.length };
      });
    const address = "192.0.2.80";
    expect(await raised()).toEqual({ email: [], marker: [], address: 0 });
    expect(outcome(await create(sam, { currentPassword: WRONG_PASSWORD }, { address }))).toEqual(refusedAs("account_password_wrong"));
    expect(await raised()).toEqual({ email: [1], marker: [1], address: 1 });
    expect(outcome(await create(sam, {}, { address }))).toEqual(OK);
    // An address keeps its earlier failures after a success, as at sign-in: only this attempt's own is taken back.
    expect(await raised()).toEqual({ email: [], marker: [], address: 1 });
  });

  it("After enough wrong passwords the right one is refused signin_wait, makes nothing and is not counted", async () => {
    const { sam, installed } = await people("wait");
    await makesNothing(installed, async () => {
      for (let failure = 0; failure < EMAIL_FREE_FAILURES; failure += 1) {
        expect(outcome(await create(sam, { currentPassword: WRONG_PASSWORD }))).toEqual(refusedAs("account_password_wrong"));
      }
      expect(await counts(installed)).toEqual([EMAIL_FREE_FAILURES]);
      expect(outcome(await create(sam))).toEqual(refusedAs("signin_wait"));
    });
    expect(await counts(installed)).toEqual([EMAIL_FREE_FAILURES]);
  });

  it("Off, ten active, wrong days, each with a wrong password too: its own refusal, in that order, the password not counted", async () => {
    const { sam, installed } = await people("order");
    await seedTokens(sam, 10);
    const wrong = { currentPassword: WRONG_PASSWORD, expiresInDays: 0 };
    await makesNothing(installed, async () => {
      await setAgentAccess(installed, false);
      expect(outcome(await create(sam, wrong)), "off").toEqual(refusedAs("agent_access_off"));
      await setAgentAccess(installed, true);
      expect(outcome(await create(sam, wrong)), "ten active").toEqual(refusedAs("token_limit"));
    });
    await query(installed, `DELETE FROM ${ACCESS_TOKENS_TABLE}`);
    await makesNothing(installed, async () => {
      expect(outcome(await create(sam, wrong)), "the days").toEqual(refusedAs("token_expiry"));
    });
    expect(await counts(installed)).toEqual([]);
    expect(await countOf(installed, ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE)).toBe(0);
    expect(installed.calls.get("createAccessToken") ?? 0, "the writing step was not asked").toBe(0);
  });

  it("Never saved, agent access is off: no token", async () => {
    const admin = await gateAdministrator("access-tokens:never-saved");
    expect(outcome(await create(admin))).toEqual(refusedAs("agent_access_off"));
  });

  it("Changed between the check and the write: each is refused by the writing step, no token, the ticket consumed, the count left raised", async () => {
    const { hook, wrap } = beforeTheWrite();
    const { admin, sam, installed } = await people("between", wrap);
    const depot = await projectCreatedBy(admin, "Harbour depot");
    await insertMembership(installed, { projectId: depot, accountId: sam.accountId, role: "editor" });
    const refusedAfter = async (what: string, code: RefusalCode, work: () => Promise<unknown>, values: Values = {}): Promise<Made> => {
      await query(installed, `DELETE FROM ${EMAIL_FAILURES_TABLE}`);
      let made!: Made;
      await makesNothing(installed, async () => {
        hook.work = work;
        made = await create(sam, values);
      });
      expect(outcome(made), what).toEqual(refusedAs(code));
      expect(hook.work, "the work ran").toBeNull();
      expect(await counts(installed), what).toEqual([1]);
      expect(await countOf(installed, ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE), what).toBe(0);
      return made;
    };

    await refusedAfter("turned off", "agent_access_off", () => setAgentAccess(installed, false));
    await setAgentAccess(installed, true);
    const lowered = await refusedAfter("a lower maximum", "token_expiry", () => setAgentAccess(installed, true, 30));
    expect(lowered.message).toBe(tokenExpiryMessage(30));
    await setAgentAccess(installed, true);
    await refusedAfter("removed from the project", "project_not_found", () => query(installed, `UPDATE ${PROJECT_MEMBERS_TABLE} SET role = NULL`), { projects: [depot] });
    await refusedAfter("another email", "not_signed_in", () => query(installed, `UPDATE ${USERS_TABLE} SET email = 'sam.new@acme.test' WHERE id = ?`, sam.accountId));
    const other = await hashPassword("another password of the test's own");
    await refusedAfter("another password hash", "account_password_wrong", () =>
      query(installed, `UPDATE ${USERS_TABLE} SET password_salt = ?, password_hash = ? WHERE id = ?`, other.salt, other.hash, sam.accountId),
    );
  });

  it("Ten active by the time of the write: token_limit", async () => {
    const { hook, wrap } = beforeTheWrite();
    const { sam, installed } = await people("ten-between", wrap);
    hook.work = () => seedTokens(sam, 10);
    expect(outcome(await create(sam))).toEqual(refusedAs("token_limit"));
    expect(await countOf(installed, ACCESS_TOKENS_TABLE)).toBe(10);
  });

  it("The ticket keeps a digest of the stored hash, neither its salt nor its value", async () => {
    const { hook, wrap } = beforeTheWrite();
    const { sam, installed } = await people("ticket-digest", wrap);
    let kept: unknown;
    let expected = "";
    hook.work = async () => {
      const [user] = await query(installed, `SELECT password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`, sam.accountId);
      expected = await sha256Hex(`${user!.password_salt}.${user!.password_hash}`);
      const [ticket] = await query(installed, `SELECT hash_identity FROM ${ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE}`);
      kept = ticket!.hash_identity;
    };
    await createOk(sam);
    expect(kept).toBe(expected);
  });

  it("The password changed in another browser, or the account signed out, between the check and the write: refused, no token", async () => {
    const { hook, wrap } = beforeTheWrite();
    const { sam, installed } = await people("changed-elsewhere", wrap);
    const elsewhere = await signedIn(installed.env, sam.email, GATE_PASSWORD);
    const newPassword = "a new password of the test's own";
    let changed = 0;
    await makesNothing(installed, async () => {
      hook.work = async () => {
        const values = { accountId: sam.accountId, currentPassword: GATE_PASSWORD, newPassword };
        changed = (await post(installed.env, ROUTES.accountPassword.path, values, { cookies: elsewhere })).status;
      };
      expect(outcome(await create(sam)), "the change ended this session").toEqual(refusedAs("not_signed_in"));
    });
    expect(changed).toBe(200);
    const again = { ...sam, cookies: await signedIn(installed.env, sam.email, newPassword) };
    await makesNothing(installed, async () => {
      hook.work = () => signOut(installed.env, { cookies: again.cookies });
      expect(outcome(await create(again, { currentPassword: newPassword })), "signed out").toEqual(refusedAs("not_signed_in"));
    });
  });

  it("The days: 0, 1.5, -1, the maximum plus 1 and a huge number are refused with the maximum stated; 1 and the maximum are accepted", async () => {
    const { sam, installed } = await people("days");
    await setAgentAccess(installed, true, 30);
    await makesNothing(installed, async () => {
      for (const expiresInDays of [0, 1.5, -1, 31, 1e300]) {
        const refused = await create(sam, { expiresInDays });
        expect([...outcome(refused), refused.message], String(expiresInDays)).toEqual([...refusedAs("token_expiry"), "Enter a whole number of days from 1 to 30. No token was created."]);
      }
      for (const expiresInDays of ["30", null, undefined, true]) {
        const refused = await create(sam, { expiresInDays });
        expect([...outcome(refused), refused.field], String(expiresInDays)).toEqual([...refusedAs("invalid_input"), "expiresInDays"]);
      }
    });
    for (const expiresInDays of [1, 30]) {
      const { entry } = await createOk(sam, { expiresInDays });
      expect(Date.parse(entry.expiresAt) - Date.parse(entry.createdAt)).toBe(expiresInDays * DAY);
    }
    await setAgentAccess(installed, true, 365);
    expect((await create(sam, { expiresInDays: 366 })).message).toBe("Enter a whole number of days from 1 to 365. No token was created.");
    await createOk(sam, { expiresInDays: 365 });
  });

  it("The projects: one the person is not a member of, one they were removed from and one that does not exist are the same refusal", async () => {
    const { admin, sam, installed } = await people("projects");
    const mine = await projectCreatedBy(admin, "Mine");
    const notMine = await projectCreatedBy(admin, "Not mine");
    const left = await projectCreatedBy(admin, "Left");
    await insertMembership(installed, { projectId: mine, accountId: sam.accountId, role: "viewer" });
    await insertMembership(installed, { projectId: left, accountId: sam.accountId, role: null });
    const answers: unknown[] = [];
    await makesNothing(installed, async () => {
      for (const other of [notMine, left, crypto.randomUUID()]) {
        const { status, code, field, message } = await create(sam, { projects: [mine, other] });
        answers.push([status, code, field, message]);
      }
    });
    expect(answers).toEqual(Array(3).fill([...refusedAs("project_not_found"), null, REFUSALS.project_not_found.message]));
    expect((await createOk(sam, { projects: [mine] })).entry.projects).toEqual([{ id: mine, name: "Mine" }]);
  });

  it("The same project twice, none, 201, or not an id: invalid_input naming projects, the password not counted", async () => {
    const { sam, installed } = await people("projects-input");
    const ids = Array.from({ length: 201 }, () => crypto.randomUUID());
    await makesNothing(installed, async () => {
      for (const projects of [[ids[0], ids[0]], [], ids, ["all"], "none", null, undefined]) {
        const refused = await create(sam, { projects });
        expect([...outcome(refused), refused.field?.split(".")[0]]).toEqual([...refusedAs("invalid_input"), "projects"]);
      }
    });
    expect(await counts(installed)).toEqual([]);
  });

  it("200 projects with the longest names of the widest characters: made, logged and listed", async () => {
    const { sam, installed } = await people("projects-most");
    const ids = Array.from({ length: 201 }, () => crypto.randomUUID());
    await runInDurableObject(installed.stub, (_instance, state) => {
      for (const id of ids) {
        insertProjectRow(state.storage.sql, { id, name: "\u{1F3D7}".repeat(120), createdAt: 1 });
        state.storage.sql.exec(
          `INSERT INTO ${PROJECT_MEMBERS_TABLE} (project_id, account_id, role, version, added_by, added_by_name, added_at) VALUES (?, ?, 'viewer', 1, 'x', 'x', 1)`,
          id,
          sam.accountId,
        );
      }
    });
    expect((await createOk(sam, { projects: ids.slice(0, 200) })).entry.projects).toHaveLength(200);
    const read = await list(sam);
    expect([read.projects.length, read.tokens[0]!.projects.length]).toEqual([201, 200]);
    const [entry] = await entries(installed);
    expect(entry!.kind).toBe("token_created");
    expect((entry!.detail as { projects: string[] }).projects).toHaveLength(200);
  });

  it("An administrator who is no member of a project: not offered it and refused project_not_found; as a member, accepted", async () => {
    const { admin, installed } = await people("administrator");
    const depot = await projectCreatedBy(admin, "Harbour depot");
    expect((await list(admin)).projects).toEqual([]);
    expect(outcome(await create(admin, { projects: [depot] }))).toEqual(refusedAs("project_not_found"));
    await insertMembership(installed, { projectId: depot, accountId: admin.accountId, role: "viewer" });
    expect((await list(admin)).projects).toEqual([{ id: depot, name: "Harbour depot" }]);
    await createOk(admin, { projects: [depot] });
  });

  it("The name: 0 and 81 characters, a line break, nothing visible, a direction override and a token's prefix are refused; 80, 80 emoji and a shared name are made and logged", async () => {
    const { sam, installed } = await people("names");
    await makesNothing(installed, async () => {
      for (const name of ["", "   ", "a".repeat(81), "a\nb", "\u200b\u200b\u200b", "a\u202eb", `my ${ACCESS_TOKEN_PREFIX}abc`, undefined]) {
        const refused = await create(sam, { name });
        expect([...outcome(refused), refused.field], JSON.stringify(name)).toEqual([...refusedAs("invalid_input"), "name"]);
      }
    });
    const emoji = "\u{1F600}".repeat(80);
    const names = ["a".repeat(80), emoji, emoji];
    for (const name of names) expect((await createOk(sam, { name })).entry.name).toBe(name);
    expect((await createOk(sam, { name: "  Claude  " })).entry.name).toBe("Claude");
    expect((await entries(installed)).map((entry) => (entry.detail as { name: string } | null)?.name)).toEqual([...names, "Claude"]);
    const second = (await list(sam)).tokens[1]!;
    expect((await revoke(sam, second.id)).entry.name).toBe(emoji);
    expect((await entries(installed)).at(-1)!.kind).toBe("token_revoked");
    // Build 5: spaces in a row made one in the reply, the list and the log.
    expect((await createOk(sam, { name: "Claude   at  work" })).entry.name).toBe("Claude at work");
    expect((await list(sam)).tokens[0]!.name).toBe("Claude at work");
    expect(((await entries(installed)).at(-1)!.detail as { name: string }).name).toBe("Claude at work");
  });

  it("Another kind, no password, an unknown key: invalid_input", async () => {
    const { sam, installed } = await people("input");
    await makesNothing(installed, async () => {
      expect((await create(sam, { kind: "write" })).field).toBe("kind");
      expect((await create(sam, { currentPassword: "" })).field).toBe("currentPassword");
      expect(outcome(await create(sam, { other: "x" }))).toEqual(refusedAs("invalid_input"));
    });
  });

  it("Signed out, another account's page, another origin: refused, nothing made or counted", async () => {
    const { admin, sam, installed } = await people("access");
    await makesNothing(installed, async () => {
      expect(outcome(await create(sam, {}, { cookies: {} }))).toEqual(refusedAs("not_signed_in"));
      expect(outcome(await create({ ...sam, accountId: admin.accountId }))).toEqual(refusedAs("account_changed"));
      expect(outcome(await create(sam, {}, { origin: "https://elsewhere.example.test" }))).toEqual(refusedAs("origin_refused"));
    });
    expect(await counts(installed)).toEqual([]);
  });

  it("Making and revoking count as use of the session; the list does not", async () => {
    const { sam, installed } = await people("use");
    const earlier = Date.now() - 10 * 60_000;
    const lastUsed = async () => (await query<{ at: number }>(installed, `SELECT last_used_at AS at FROM ${SESSIONS_TABLE} WHERE user_id = ?`, sam.accountId))[0]!.at;
    const back = () => query(installed, `UPDATE ${SESSIONS_TABLE} SET last_used_at = ? WHERE user_id = ?`, earlier, sam.accountId);
    await back();
    await list(sam);
    expect(await lastUsed(), "the list").toBe(earlier);
    const { entry } = await createOk(sam);
    expect(await lastUsed(), "making").toBeGreaterThan(earlier);
    await back();
    expect(outcome(await revoke(sam, entry.id))).toEqual(OK);
    expect(await lastUsed(), "revoking").toBeGreaterThan(earlier);
  });

  it("An entry that cannot be written: may_have_been_saved, no token and no chosen project, the count left raised", async () => {
    const { admin, sam, installed } = await people("rollback");
    const depot = await projectCreatedBy(admin, "Harbour depot");
    await insertMembership(installed, { projectId: depot, accountId: sam.accountId, role: "viewer" });
    await makesNothing(installed, () =>
      withAppendThrowing(installed, async () => {
        expect(outcome(await create(sam, { projects: [depot] }))).toEqual(refusedAs("may_have_been_saved"));
        expect(installed.calls.get("createAccessToken"), "the writing step was reached, once").toBe(1);
      }),
    );
    expect(await counts(installed)).toEqual([1]);
  });

  it("A hash that is already stored: may_have_been_saved, no token, chosen project or entry, the count left raised", async () => {
    // Sent by the route with the stored hash in the place of the new token's, so that the Worker's answer is seen.
    let storedHash: string | null = null;
    const { admin, sam, installed } = await people("same-hash", async (name, init, send) => {
      const input = JSON.parse(String(init?.body ?? "null")) as Values | null;
      return name === "createAccessToken" && storedHash !== null ? send({ ...init, body: JSON.stringify({ ...input, hash: storedHash }) }) : send();
    });
    const depot = await projectCreatedBy(admin, "Harbour depot");
    await insertMembership(installed, { projectId: depot, accountId: sam.accountId, role: "viewer" });
    const { token } = await createOk(admin);
    await makesNothing(installed, async () => {
      storedHash = await accessTokenHash(token);
      expect(outcome(await logged([], () => create(sam, { projects: [depot] })))).toEqual(refusedAs("may_have_been_saved"));
    });
    expect(await counts(installed)).toEqual([1]);
  });

  it("No console line holds a token, its random part, its hash or a password: a token made, a wrong password, a revoke and a failed write", async () => {
    const { hook, wrap } = beforeTheWrite();
    const { sam, installed } = await people("console", wrap);
    hook.inputs.length = 0;
    const lines: string[] = [];
    // The token of the failed write is in no reply, so every 32 random bytes made meanwhile are kept.
    const random: string[] = [];
    const spy = vi.spyOn(crypto, "getRandomValues");
    const made = await logged(lines, async () => {
      const first = await createOk(sam);
      const wrong = await create(sam, { currentPassword: WRONG_PASSWORD });
      const revoked = await revoke(sam, first.entry.id);
      let failed!: Made;
      await withAppendThrowing(installed, async () => {
        failed = await create(sam);
      });
      return { token: first.token, outcomes: [wrong, revoked, failed].map(outcome) };
    }).finally(() => {
      for (const { value } of spy.mock.results) if (value instanceof Uint8Array && value.byteLength === 32) random.push(toBase64Url(value));
      spy.mockRestore();
    });
    expect(made.outcomes).toEqual([refusedAs("account_password_wrong"), OK, refusedAs("may_have_been_saved")]);
    const hashes = hook.inputs.flatMap((input) => (JSON.parse(input) as { hash?: string } | null)?.hash ?? []);
    expect(hashes.length, "both hashes sent").toBe(2);
    expect(random.includes(made.token.slice(5)), "the random parts were kept").toBe(true);
    expect((await Promise.all(random.map((part) => accessTokenHash(`ssat_${part}`)))).includes(hashes[1]!), "the failed write's too").toBe(true);
    expect(lines.length, "the failed write is logged").toBeGreaterThan(0);
    const secrets = [...random, ...hashes, GATE_PASSWORD, WRONG_PASSWORD];
    expect(lines.filter((line) => secrets.some((secret) => line.includes(secret))).length).toBe(0);
  });

  it("The object never receives the token or the password; a wrong password sends no hash", async () => {
    const { hook, wrap } = beforeTheWrite();
    const { sam } = await people("not-sent", wrap);
    hook.inputs.length = 0;
    const { token } = await createOk(sam);
    const hash = await accessTokenHash(token);
    expect(hook.inputs.some((input) => input.includes(hash)), "the hash is sent").toBe(true);
    expect(hook.inputs.some((input) => input.includes(token.slice(5)) || input.includes(GATE_PASSWORD))).toBe(false);
    hook.inputs.length = 0;
    expect(outcome(await create(sam, { currentPassword: WRONG_PASSWORD }))).toEqual(refusedAs("account_password_wrong"));
    const completions = hook.inputs.filter((input) => input.includes('"outcome"')).map((input) => Object.keys(JSON.parse(input) as object).sort());
    expect(completions).toEqual([["gate", "outcome", "ticket"]]);
  });
});

describe("the counted check and its ticket", { timeout: 120_000 }, () => {
  it("The days belong to this purpose alone: required with it, refused with any other, and the purpose only on its own route", async () => {
    const { sam, installed } = await people("check-input");
    const check = async (input: Values) => codeOf(await operation(installed, "accountCheck", { address: "unknown", ...input }));
    expect(await check({ gate: createGate(sam), purpose: "create_access_token" })).toBe("invalid_input");
    expect(await check({ gate: passwordGate(sam), purpose: "change_password", expiresInDays: 90 })).toBe("invalid_input");
    expect(await check({ gate: passwordGate(sam), purpose: "create_access_token", expiresInDays: 90 })).toBe("internal_error");
    expect(await check({ gate: createGate(sam), purpose: "change_password" })).toBe("internal_error");
    // Past the schema, the missing days are a wiring fault, not an expiry the person could correct.
    const pastSchema = await runInDurableObject(installed.stub, (instance: Installation) =>
      codeIn(() => instance.twoStep.accountCheck({ gate: createGate(sam), address: "unknown", purpose: "create_access_token" }, ACCOUNT_ROUTES.accountCheck, Date.now())),
    );
    expect(pastSchema).toBe("internal_error");
    expect(await counts(installed)).toEqual([]);
  });

  it("Both operations answer wrong days as a value with the maximum", async () => {
    const { sam, installed } = await people("expiry-value");
    await setAgentAccess(installed, true, 30);
    const value = { ok: true, value: { refused: "token_expiry", maxDays: 30 } };
    expect(await operation(installed, "accountCheck", { gate: createGate(sam), address: "unknown", purpose: "create_access_token", expiresInDays: 31 })).toEqual(value);
    expect(await complete(sam, await ticketFor(sam, 30), { expiresInDays: 31 })).toEqual(value);
  });

  it("A ticket is used once, for its own account and session, and only of this purpose", async () => {
    const { admin, sam, installed } = await people("ticket");
    const used = await ticketFor(sam);
    expect(codeOf(await complete(sam, used))).toBe("ok");
    await makesNothing(installed, async () => {
      expect(codeOf(await complete(sam, used)), "used").toBe("account_password_wrong");
      expect(codeOf(await complete(sam, await ticketFor(admin))), "another account's").toBe("account_password_wrong");
      const elsewhere = { ...sam, cookies: await signedIn(installed.env, sam.email, GATE_PASSWORD) };
      expect(codeOf(await complete(sam, await ticketFor(elsewhere))), "another session's").toBe("not_signed_in");
      const checked = await operation<{ ticket: string }>(installed, "accountCheck", { gate: passwordGate(sam), address: "unknown", purpose: "change_password" });
      expect(codeOf(await complete(sam, checked.ok ? checked.value.ticket : "")), "a password change's").toBe("account_password_wrong");
      const old = await ticketFor(sam);
      await query(installed, `UPDATE ${ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE} SET expires_at = ?`, Date.now() - 1);
      expect(codeOf(await complete(sam, old)), "expired").toBe("account_password_wrong");
      const failed = { gate: createGate(sam), ticket: await ticketFor(sam), outcome: "failure" };
      expect(codeOf(await operation(installed, "createAccessToken", failed)), "a failure").toBe("account_password_wrong");
      const unused = await ticketFor(sam);
      for (const hash of [undefined, "", "A".repeat(64)]) expect(codeOf(await complete(sam, unused, { hash })), "no hash").toBe("invalid_input");
    });
  });

  it("The deciding clock decides: at the ticket's expiry it is refused, a millisecond earlier the token is made, at that time", async () => {
    const { sam, installed } = await people("deciding-clock");
    const decidedAt = async (beforeExpiry: number) => {
      const ticket = await ticketFor(sam);
      const [row] = await query<{ at: number }>(installed, `SELECT expires_at AS at FROM ${ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE}`);
      const at = row!.at - beforeExpiry;
      const values = { name: "By the clock", kind: "read", projects: "all", expiresInDays: 1 };
      const input = createAccessTokenInput.parse({ gate: createGate(sam), ticket, outcome: "success", hash: randomHex(32), ...values });
      const code = await runInDurableObject(installed.stub, (instance: Installation) =>
        codeIn(() => instance.tokens.create(input, TOKEN_ROUTES.createAccessToken, row!.at - 60_000, () => at)),
      );
      return { code, at };
    };
    expect((await decidedAt(0)).code).toBe("account_password_wrong");
    expect(await rows(installed)).toEqual([]);
    const { code, at } = await decidedAt(1);
    expect(code).toBe("ok");
    expect((await rows(installed)).map((row) => [row.created_at, row.expires_at])).toEqual([[at, at + DAY]]);
  });

  it("Tickets go with the account's other checks, and expired ones are pruned", async () => {
    const { admin, sam, installed } = await people("ticket-removal");
    await ticketFor(sam);
    await ticketFor(admin);
    await runInDurableObject(installed.stub, (instance: Installation) => instance.twoStep.deleteAccountChecks(sam.accountId));
    const left = await query<{ account_id: string }>(installed, `SELECT account_id FROM ${ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE}`);
    expect(left.map((row) => row.account_id)).toEqual([admin.accountId]);
    await runInDurableObject(installed.stub, (_instance, state) => {
      for (let index = 0; index < TWO_STEP_PRUNE_BATCH + 4; index += 1) {
        state.storage.sql.exec(
          `INSERT INTO ${ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, hash_identity, email, expires_at) VALUES (?, 'gone', 'h', 'k', 'i', 'e', 1)`,
          `expired-${index}`,
        );
      }
    });
    await ticketFor(sam);
    expect(await countOf(installed, ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE), "the administrator's, four expired ones and the new one").toBe(6);
  });
});

describe("the list", { timeout: 120_000 }, () => {
  it("A new installation: off, the maximum, the default days, the addresses, no project and no token; the default follows a lower maximum", async () => {
    const admin = await gateAdministrator("access-tokens:list-new");
    expect(await list(admin)).toEqual({ accountId: admin.accountId, enabled: false, maxDays: 365, defaultDays: 90, apiAddress: `${ORIGIN}/api/v1/`, mcpAddress: null, projects: [], tokens: [] });
    await setAgentAccess(admin.installed, true, 30);
    expect(await list(admin)).toMatchObject({ enabled: true, maxDays: 30, defaultDays: 30 });
    await setAgentAccess(admin.installed, true, 91);
    expect(await list(admin)).toMatchObject({ maxDays: 91, defaultDays: 90 });
  });

  it("With agent access turned off: the tokens, and off", async () => {
    const { sam, installed } = await people("list-off");
    const { entry } = await createOk(sam);
    await setAgentAccess(installed, false);
    expect(await list(sam)).toMatchObject({ enabled: false, tokens: [entry] });
  });

  it("The person's own alone, newest first, also when made at the same time", async () => {
    const { admin, sam } = await people("list-own");
    const now = Date.now();
    await seedToken(sam, { name: "Second", createdAt: now - 2 * DAY });
    await seedToken(sam, { name: "Third", createdAt: now - DAY });
    await seedToken(sam, { name: "Fourth", createdAt: now - DAY });
    await seedToken(sam, { name: "First", createdAt: now - 3 * DAY });
    await seedToken(admin, { name: "Dana's" });
    expect((await list(sam)).tokens.map((token) => token.name)).toEqual(["Fourth", "Third", "Second", "First"]);
    expect((await list(admin)).tokens.map((token) => token.name)).toEqual(["Dana's"]);
  });

  it("Ended and expired ones for 30 days, with their state and reason; last use and a lowered expiry are told", async () => {
    const { sam, installed } = await people("list-ended");
    const now = Date.now();
    const limit = now - 30 * DAY;
    const createdAt = now - 100 * DAY;
    await seedToken(sam, { createdAt, name: "revoked", endedAt: limit + 60_000 });
    await seedToken(sam, { createdAt, name: "revoked long ago", endedAt: limit });
    await seedToken(sam, { createdAt, name: "by an administrator", endedAt: now - DAY, reason: "administrator" });
    await seedToken(sam, { createdAt, name: "recorded expired", expiresAt: now - DAY, endedAt: now - DAY, reason: "expired" });
    await seedToken(sam, { createdAt, name: "expired", expiresAt: limit + 60_000 });
    await seedToken(sam, { createdAt, name: "expired long ago", expiresAt: limit });
    await seedToken(sam, { createdAt, name: "active" });
    await query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET last_used_at = ?, shortened_at = ? WHERE name = 'active'`, now - 5000, now - 9000);
    const { tokens } = await list(sam);
    expect(Object.fromEntries(tokens.map((token) => [token.name, [token.state, token.reason]]))).toEqual({
      active: ["active", null],
      "by an administrator": ["revoked", "administrator"],
      expired: ["expired", null],
      "recorded expired": ["expired", null],
      revoked: ["revoked", "owner"],
    });
    const active = tokens.find((token) => token.name === "active")!;
    expect([active.lastUsedAt, active.expiryLowered]).toEqual([new Date(now - 5000).toISOString(), true]);
  });

  it("Expired at the very time of its expiry, active a millisecond before", async () => {
    const { sam, installed } = await people("list-bound");
    const at = Date.now() + DAY;
    await seedToken(sam, { expiresAt: at });
    const states = await runInDurableObject(installed.stub, (instance: Installation) => [at - 1, at].map((now) => instance.tokens.read(sam.accountId, now).tokens[0]!.state));
    expect(states).toEqual(["active", "expired"]);
  });

  it("A chosen project the person has left is not shown; a token with none left stays chosen, never all", async () => {
    const { admin, sam, installed } = await people("list-left");
    const depot = await projectCreatedBy(admin, "Harbour depot");
    const annex = await projectCreatedBy(admin, "annex");
    for (const projectId of [depot, annex]) await insertMembership(installed, { projectId, accountId: sam.accountId, role: "viewer" });
    await createOk(sam, { projects: [depot, annex] });
    const shown = async () => {
      const read = await list(sam);
      const token = read.tokens[0]!;
      return [read.projects.map((project) => project.name), token.reach, token.projects.map((project) => project.name)];
    };
    expect(await shown()).toEqual([["annex", "Harbour depot"], "chosen", ["annex", "Harbour depot"]]);
    await insertMembership(installed, { projectId: annex, accountId: sam.accountId, role: null });
    expect(await shown()).toEqual([["Harbour depot"], "chosen", ["Harbour depot"]]);
    await insertMembership(installed, { projectId: depot, accountId: sam.accountId, role: null });
    expect(await shown()).toEqual([[], "chosen", []]);
  });

  it("A request with a token that was made here: the projects are answered, this list needs a person; after Revoke, not accepted (build 5)", async () => {
    const { sam, installed } = await people("used");
    const { token, entry } = await createOk(sam);
    const asked = async (path: string) => {
      const response = await handleRequest(new Request(ORIGIN + path, { headers: { authorization: `Bearer ${token}` } }), installed.env);
      return outcome((await answerOf(response)).answer);
    };
    expect(await asked(ROUTES.projects.path)).toEqual(OK);
    expect(await asked(PATH)).toEqual(refusedAs("needs_a_person"));
    expect((await list(sam)).tokens[0]!.lastUsedAt).not.toBeNull();
    expect(outcome(await revoke(sam, entry.id))).toEqual(OK);
    expect(await asked(ROUTES.projects.path)).toEqual(refusedAs("token_not_accepted"));
  });
});

describe("revoking a token", { timeout: 120_000 }, () => {
  it("One's own: ended now by its owner, the hash gone, one entry; again: success, nothing written", async () => {
    const { sam, installed } = await people("revoke");
    const { entry } = await createOk(sam);
    const before = Date.now();
    const revoked = await revoke(sam, entry.id);
    expect(outcome(revoked)).toEqual(OK);
    expect(revoked.entry).toEqual({ ...entry, state: "revoked", reason: "owner" });
    const stored = await rows(installed);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ hasHash: false, ended_reason: "owner" });
    expect(stored[0]!.ended_at).toBeGreaterThanOrEqual(before);

    const written = await entries(installed);
    expect(written.map((item) => item.kind)).toEqual(["token_created", "token_revoked"]);
    const last = written[1]!;
    expect(last).toMatchObject({
      actor: { kind: "account", id: sam.accountId, name: sam.name, email: sam.email, via: null },
      subject: { id: sam.accountId, name: sam.name, email: sam.email },
    });
    expect(last.detail).toEqual({ tokenId: entry.id, name: entry.name, reason: "owner" });
    expect(words(last)).toEqual({ who: "Sam Standard", what: "Access token revoked", detail: `Account: Sam Standard (sam@acme.test). "${entry.name}".` });
    expect(marksOf(last)).toEqual([]);

    const again = await revoke(sam, entry.id);
    expect(outcome(again)).toEqual(OK);
    expect(again.entry).toEqual(revoked.entry);
    expect(await rows(installed)).toEqual(stored);
    expect(await entries(installed)).toHaveLength(2);
  });

  it("Another person's, also for an administrator, and an unknown one: the same access_token_not_found, nothing written", async () => {
    const { admin, sam, installed } = await people("revoke-other");
    const { entry } = await createOk(sam);
    const before = await rows(installed);
    const answers: unknown[] = [];
    for (const id of [entry.id, crypto.randomUUID(), "x"]) {
      const { status, code, field, message } = await revoke(admin, id);
      answers.push([status, code, field, message]);
    }
    expect(answers).toEqual(Array(3).fill([...refusedAs("access_token_not_found"), null, "There is no such access token."]));
    expect(await rows(installed)).toEqual(before);
    expect(await entries(installed)).toHaveLength(1);
  });

  it("With agent access off: ended all the same, and its place among the ten is free again", async () => {
    const { sam, installed } = await people("revoke-off");
    await seedTokens(sam, 9);
    const { entry } = await createOk(sam);
    await setAgentAccess(installed, false);
    expect(outcome(await revoke(sam, entry.id))).toEqual(OK);
    await setAgentAccess(installed, true);
    await createOk(sam);
  });

  it("One past its expiry, not recorded: recorded as expired at its expiry, by this installation, the hash gone; with the clock set back it stays ended", async () => {
    const { sam, installed } = await people("revoke-expired");
    const { entry } = await createOk(sam);
    const expiresAt = Date.now() - 5000;
    const iso = new Date(expiresAt).toISOString();
    await query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET expires_at = ?`, expiresAt);
    const revoked = await revoke(sam, entry.id);
    expect(outcome(revoked)).toEqual(OK);
    expect(revoked.entry).toEqual({ ...entry, expiresAt: iso, state: "expired", reason: null });
    const stored = await rows(installed);
    expect(stored[0]).toMatchObject({ hasHash: false, ended_at: expiresAt, ended_reason: "expired" });

    const last = (await entries(installed)).at(-1)!;
    expect(last).toMatchObject({
      kind: "token_expired",
      actor: { kind: "installation", id: null, name: null, email: null, via: null },
      subject: { id: sam.accountId, name: sam.name, email: sam.email },
    });
    expect(last.detail).toEqual({ tokenId: entry.id, name: entry.name, expiresAt: iso });
    expect(Date.parse(last.at), "the time it was written").toBeGreaterThan(expiresAt);
    expect(words(last)).toEqual({
      who: "This installation",
      what: "Access token expired",
      detail: `Account: Sam Standard (sam@acme.test). "${entry.name}". It expired on <${iso}>.`,
    });
    expect(marksOf(last)).toEqual([]);

    // Decided a day before its expiry, as with the clock set back.
    const earlier = await runInDurableObject(installed.stub, (instance: Installation) => {
      const at = expiresAt - DAY;
      const actor = { accountId: sam.accountId, name: sam.name, via: null };
      return [instance.tokens.read(sam.accountId, at).tokens[0]!.state, instance.tokens.revoke(entry.id, actor, at).entry.state];
    });
    expect(earlier).toEqual(["expired", "expired"]);
    expect(await rows(installed)).toEqual(stored);
    expect(await entries(installed)).toHaveLength(2);
  });

  it("Signed out, another account's page, another origin, no id: refused, nothing ended", async () => {
    const { admin, sam, installed } = await people("revoke-access");
    const { entry } = await createOk(sam);
    expect(outcome(await revoke(sam, entry.id, { cookies: {} }))).toEqual(refusedAs("not_signed_in"));
    expect(outcome(await revoke({ ...sam, accountId: admin.accountId }, entry.id))).toEqual(refusedAs("account_changed"));
    expect(outcome(await revoke(sam, entry.id, { origin: "https://elsewhere.example.test" }))).toEqual(refusedAs("origin_refused"));
    expect((await revoke(sam, "")).field).toBe("tokenId");
    expect((await rows(installed))[0]!.ended_at).toBeNull();
  });

  it("An entry that cannot be written: may_have_been_saved, and the token stays as it was", async () => {
    const { sam, installed } = await people("revoke-rollback");
    const { entry } = await createOk(sam);
    const before = await rows(installed);
    await withAppendThrowing(installed, async () => {
      expect(outcome(await revoke(sam, entry.id))).toEqual(refusedAs("may_have_been_saved"));
    });
    expect(await rows(installed)).toEqual(before);
  });
});

describe("a reset of the object during a call", { timeout: 60_000 }, () => {
  it("Making a token is not sent again: one call, may_have_been_saved", async () => {
    const { sam, installed } = await people("reset-create", resetOnce("createAccessToken"));
    expect(outcome(await logged([], () => create(sam)))).toEqual(refusedAs("may_have_been_saved"));
    expect(installed.calls.get("createAccessToken")).toBe(1);
  });

  it("Revoking is not sent again: one call, may_have_been_saved", async () => {
    const { sam, installed } = await people("reset-revoke", resetOnce("revokeAccessToken"));
    const id = await seedToken(sam);
    expect(outcome(await logged([], () => revoke(sam, id)))).toEqual(refusedAs("may_have_been_saved"));
    expect(installed.calls.get("revokeAccessToken")).toBe(1);
  });

  it("The list is read again: two calls, 200", async () => {
    const { sam, installed } = await people("reset-list", resetOnce("accessTokens"));
    expect((await list(sam)).enabled).toBe(true);
    expect(installed.calls.get("accessTokens")).toBe(2);
  });
});

describe("the log", { timeout: 60_000 }, () => {
  it("Takes the installation as the actor of an expiry alone", async () => {
    const { sam, installed } = await people("log-actor");
    const tried = await runInDurableObject(installed.stub, (instance: Installation) => {
      const subject = { id: sam.accountId, name: sam.name, email: sam.email };
      const actor = { kind: "installation" as const };
      const append = (entry: Parameters<Installation["activityLog"]["append"]>[0]) => {
        try {
          instance.activityLog.append(entry, Date.now());
          return "written";
        } catch {
          return "refused";
        }
      };
      return [
        append({ kind: "token_expired", actor, subject, detail: { name: "A", expiresAt: "2026-12-19T10:00:00.000Z" } }),
        append({ kind: "token_revoked", actor, subject, detail: { name: "A", reason: "owner" } }),
        append({ kind: "signed_out", actor, detail: {} }),
      ];
    });
    expect(tried).toEqual(["written", "refused", "refused"]);
  });

  it("An entry written before the token's id was stored reads back as its kind, for each of the four", async () => {
    const { sam, installed } = await people("log-without-id");
    const time = "2026-12-19T10:00:00.000Z";
    const before = [
      { kind: "token_created", detail: { name: "A", tokenKind: "read", projects: "all", expiresAt: time } },
      { kind: "token_revoked", detail: { name: "A", reason: "owner" } },
      { kind: "token_expired", detail: { name: "A", expiresAt: time } },
      { kind: "token_shortened", detail: { name: "A", from: time, to: time, viaAdministration: true } },
    ] as const;
    await runInDurableObject(installed.stub, (instance: Installation) => {
      const actor = { kind: "account" as const, id: sam.accountId, name: sam.name, email: sam.email, via: null };
      for (const { kind, detail } of before) instance.activityLog.append({ kind, actor, detail }, Date.now());
    });
    expect((await entries(installed)).map(({ kind, detail }) => ({ kind, detail }))).toEqual(before);
  });

  it("The read finds a person's token entries by the group and the person; two tokens of one name are told apart by the id in the reply's detail", async () => {
    const { admin, sam, installed } = await people("log-filter");
    const { entry } = await createOk(sam);
    const twin = (await createOk(sam)).entry;
    expect(twin.name).toBe(entry.name);
    await revoke(sam, entry.id);
    const response = await get(installed.env, `${ROUTES.activity.path}?group=access_tokens&person=${sam.accountId}`, { cookies: admin.cookies });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { entries: ActivityEntry[] }).entries.map((item) => [item.kind, (item.detail as { tokenId?: string }).tokenId])).toEqual([
      ["token_revoked", entry.id],
      ["token_created", twin.id],
      ["token_created", entry.id],
    ]);
  });
});

describe("storage (D-15)", { timeout: 120_000 }, () => {
  it("A hash is there exactly until the end and is unique", async () => {
    const { sam, installed } = await people("storage");
    const id = await seedToken(sam);
    await seedToken(sam);
    const tried = await runInDurableObject(installed.stub, (_instance, state) => {
      const sql = state.storage.sql;
      const refused = (statement: string, ...bindings: SqlStorageValue[]) => {
        try {
          sql.exec(statement, ...bindings);
          return false;
        } catch {
          return true;
        }
      };
      return {
        endedWithHash: refused(`UPDATE ${ACCESS_TOKENS_TABLE} SET ended_at = 1, ended_reason = 'owner' WHERE id = ?`, id),
        activeWithoutHash: refused(`UPDATE ${ACCESS_TOKENS_TABLE} SET hash = NULL WHERE id = ?`, id),
        sameHash: refused(`UPDATE ${ACCESS_TOKENS_TABLE} SET hash = 'the same'`),
      };
    });
    expect(tried).toEqual({ endedWithHash: true, activeWithoutHash: true, sameHash: true });
  });

  it("The list and the count of active tokens find a person's tokens through the owner's index, with no sort of their own", async () => {
    const { sam, installed } = await people("index");
    const plans = await runInDurableObject(installed.stub, (instance: Installation, state) => {
      const sql = state.storage.sql;
      const run = sql.exec.bind(sql);
      const ran: [string, SqlStorageValue[]][] = [];
      sql.exec = ((statement: string, ...bindings: SqlStorageValue[]) => {
        ran.push([statement, bindings]);
        return run(statement, ...bindings);
      }) as typeof sql.exec;
      try {
        instance.tokens.read(sam.accountId, Date.now());
        instance.tokens.newTokenRefusal(sam.accountId, 1, Date.now());
      } finally {
        delete (sql as { exec?: unknown }).exec;
      }
      return ran
        .filter(([statement]) => statement.includes(`FROM ${ACCESS_TOKENS_TABLE}`))
        .map(([statement, bindings]) => run<{ detail: string }>(`EXPLAIN QUERY PLAN ${statement}`, ...bindings).toArray().map((row) => row.detail));
    });
    const throughIndex = [expect.stringMatching(/^SEARCH access_tokens USING INDEX access_tokens_account \(account_id=\?/)];
    expect(plans).toEqual([throughIndex, throughIndex]);
  });

  it("An installation from before this build gets the tables when its object starts; tokens stay over a restart", async () => {
    const { sam, installed } = await people("earlier");
    await runInDurableObject(installed.stub, (_instance, state) => {
      for (const table of [ACCESS_TOKENS_TABLE, ACCESS_TOKEN_PROJECTS_TABLE, ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE]) state.storage.sql.exec(`DROP TABLE ${table}`);
    });
    await evictDurableObject(installed.stub);
    const { entry } = await createOk(sam);
    await evictDurableObject(installed.stub);
    expect((await list(sam)).tokens).toEqual([entry]);
  });

  it("No column of any table, and no read, holds a token or a part of one after making, listing and ending some", async () => {
    const { admin, sam, installed } = await people("sweep");
    const depot = await projectCreatedBy(admin, "Harbour depot");
    await insertMembership(installed, { projectId: depot, accountId: sam.accountId, role: "editor" });
    const made = [await createOk(sam), await createOk(sam, { kind: "draft", projects: [depot] }), await createOk(admin), await createOk(sam)];
    await revoke(sam, made[0]!.entry.id);
    await query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET expires_at = 1000 WHERE id = ?`, made[1]!.entry.id);
    await revoke(sam, made[1]!.entry.id);
    const reads = JSON.stringify([await list(sam), await list(admin), await entries(installed)]);
    const stored = await runInDurableObject(installed.stub, (_instance, state) => {
      const sql = state.storage.sql;
      const tables = sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").toArray().map((row) => row.name);
      return tables
        .filter((name) => !name.startsWith("sqlite_") && !name.startsWith("_cf_"))
        .map((name) => [name, JSON.stringify(sql.exec(`SELECT * FROM ${name}`).toArray())] as const);
    });
    expect(stored.map(([name]) => name)).toEqual(expect.arrayContaining([ACCESS_TOKENS_TABLE, ACCESS_TOKEN_PROJECTS_TABLE, "activity_log"]));
    const holding: string[][] = [];
    for (const { token } of made) {
      const secret = token.slice("ssat_".length);
      expect(secret.length).toBe(43);
      const parts = [secret, secret.slice(0, 8), secret.slice(-8)];
      expect(stored.filter(([, text]) => parts.some((part) => text.includes(part))).map(([name]) => name)).toEqual([]);
      const hash = await accessTokenHash(token);
      expect([...parts, hash].some((value) => reads.includes(value))).toBe(false);
      holding.push(stored.filter(([, text]) => text.includes(hash)).map(([name]) => name));
    }
    // The two that ended have no hash left; each live one's is in its own table alone, so the search finds what is there.
    expect(holding).toEqual([[], [], [ACCESS_TOKENS_TABLE], [ACCESS_TOKENS_TABLE]]);
  });
});
