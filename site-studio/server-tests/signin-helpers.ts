import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { expect } from "vitest";
import { APP_HEADER, APP_HEADER_VALUE, ROUTES, type RouteId } from "../shared/routes";
import { base32Decode, TOTP_STEP_SECONDS, TOTP_WINDOW } from "../shared/twoStep";
import { stepAt, totpAt } from "../server/auth/totp";
import { HASH_QUEUE_MAX_WAITING, hashPassword, hashQueue } from "../server/auth/password";
import { normalisePassword } from "../shared/setup";
import type { MembershipRole } from "../shared/projects";
import { servedRoute } from "../shared/testRoutes";
import type { GateInput } from "../server/installation/gate";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import type { Installation } from "../server/installation/Installation";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import type { PasswordHash } from "../server/auth/password";
import { distinctCodes } from "./totp-codes";

// Shared by the story 1.3 route suites (spec 2): an installation object of the test's own, request
// builders for the three sign-in routes, cookie parsing and the refusal check. No real code,
// password or address is used; every value is made up for the test.

export const ORIGIN = "https://survey.acme.test";
export const SESSION_PATH = "/api/v1/session";
export const SIGN_IN_PATH = "/api/v1/session/sign-in";
export const SIGN_OUT_PATH = "/api/v1/session/sign-out";
export const SETUP_PATH = "/api/v1/setup";

export type Wrap = (operation: string, init: RequestInit | undefined, send: (init?: RequestInit) => Promise<Response>) => Promise<Response>;

export interface Installed {
  env: Env;
  stub: DurableObjectStub<Installation>;
  /** Calls to each object operation, by name. */
  calls: Map<string, number>;
  /** Calls to each operation of a project's room (story 2.1), by name. */
  roomCalls: Map<string, number>;
  setupCode: string;
}

export function randomCode(): string {
  return [...crypto.getRandomValues(new Uint8Array(18))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** An environment whose installation object belongs to this test alone, with its own set-up code. */
export function installationFor(name: string, wrap?: Wrap): Installed {
  const calls = new Map<string, number>();
  const scoped = (objectName: string) => env.INSTALLATION.idFromName(`signin-routes:${name}:${objectName}`);
  const namespace = {
    idFromName: scoped,
    get: (id: DurableObjectId) => {
      const real = env.INSTALLATION.get(id);
      return {
        fetch: (input: string, init?: RequestInit) => {
          const operation = new URL(input).pathname.slice(1);
          calls.set(operation, (calls.get(operation) ?? 0) + 1);
          const send = (changed?: RequestInit) => real.fetch(input, changed ?? init);
          return wrap ? wrap(operation, init, send) : send();
        },
      };
    },
  };
  const roomCalls = new Map<string, number>();
  const rooms = {
    idFromName: (roomName: string) => env.PROJECT_ROOM.idFromName(roomName),
    get: (id: DurableObjectId) => ({
      fetch: (input: string, init?: RequestInit) => {
        const operation = new URL(input).pathname.slice(1);
        roomCalls.set(operation, (roomCalls.get(operation) ?? 0) + 1);
        return env.PROJECT_ROOM.get(id).fetch(input, init);
      },
    }),
  };
  const setupCode = randomCode();
  const scopedEnv = { ...env, INSTALLATION: namespace, PROJECT_ROOM: rooms, SETUP_CODE: setupCode } as unknown as Env;
  return { env: scopedEnv, stub: env.INSTALLATION.get(scoped("installation")), calls, roomCalls, setupCode };
}

export interface RequestOptions {
  /** `null` sends none. Defaults to the app's origin. */
  origin?: string | null;
  /** `null` sends none. Defaults to the app's header value. */
  header?: string | null;
  /** `CF-Connecting-IP`; none by default (the unknown address). */
  address?: string;
  /** Cookies to send, by name. */
  cookies?: Record<string, string>;
  /** Marks the request as arriving over TLS on Cloudflare, so the reply goes through the HSTS copy. */
  https?: boolean;
  /** `User-Agent`; none by default (story 1.6, D-4). */
  userAgent?: string;
  /** The request's `cf` object, as Cloudflare would set it (story 1.6, D-4); none by default. */
  cf?: Record<string, unknown>;
}

function headersFor(options: RequestOptions, json: boolean): Record<string, string> {
  const headers: Record<string, string> = json ? { "content-type": "application/json" } : {};
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  const header = options.header === undefined ? APP_HEADER_VALUE : options.header;
  if (origin !== null) headers.origin = origin;
  if (header !== null) headers[APP_HEADER] = header;
  if (options.address) headers["cf-connecting-ip"] = options.address;
  if (options.userAgent !== undefined) headers["user-agent"] = options.userAgent;
  if (options.cookies && Object.keys(options.cookies).length > 0) {
    headers.cookie = Object.entries(options.cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }
  return headers;
}

function build(url: string, init: RequestInit, https?: boolean, cf?: Record<string, unknown>): Request {
  if (!https && cf === undefined) return new Request(url, init);
  // `https` wins over a `tlsVersion` in `cf`, so a test cannot turn it off by accident.
  return new Request(url, { ...init, cf: { ...cf, ...(https ? { tlsVersion: "TLSv1.3" } : {}) } } as RequestInit);
}

export function post(target: Env, path: string, body: unknown, options: RequestOptions = {}): Promise<Response> {
  const init = { method: "POST", headers: headersFor(options, true), body: JSON.stringify(body) };
  return handleRequest(build(ORIGIN + path, init, options.https, options.cf), target);
}

export function get(target: Env, path: string, options: RequestOptions = {}): Promise<Response> {
  // A plain GET from the page: no Origin, no app header.
  const headers = headersFor({ origin: null, header: null, ...options }, false);
  return handleRequest(build(ORIGIN + path, { headers }, options.https, options.cf), target);
}

export function signIn(target: Env, email: string, password: string, options: RequestOptions = {}): Promise<Response> {
  return post(target, SIGN_IN_PATH, { email, password }, options);
}

export function signOut(target: Env, options: RequestOptions = {}): Promise<Response> {
  return post(target, SIGN_OUT_PATH, {}, options);
}

export function readSession(target: Env, options: RequestOptions = {}): Promise<Response> {
  return get(target, SESSION_PATH, options);
}

export interface ParsedCookie {
  name: string;
  value: string;
  /** Attribute names in lower case; flags map to `true`. */
  attributes: Record<string, string | true>;
  line: string;
}

export function parseSetCookie(line: string): ParsedCookie {
  const [pair, ...rest] = line.split(";");
  const equals = pair!.indexOf("=");
  const attributes: Record<string, string | true> = {};
  for (const part of rest) {
    const text = part.trim();
    if (!text) continue;
    const at = text.indexOf("=");
    if (at === -1) attributes[text.toLowerCase()] = true;
    else attributes[text.slice(0, at).trim().toLowerCase()] = text.slice(at + 1).trim();
  }
  return { name: pair!.slice(0, equals).trim(), value: pair!.slice(equals + 1).trim(), attributes, line };
}

export function setCookiesOf(response: Response): ParsedCookie[] {
  return response.headers.getSetCookie().map(parseSetCookie);
}

/** The cookies a browser would keep from a reply: set ones by name, cleared ones removed. */
export function jarFrom(response: Response, jar: Record<string, string> = {}): Record<string, string> {
  const next = { ...jar };
  for (const cookie of setCookiesOf(response)) {
    if (cookie.attributes["max-age"] === "0") delete next[cookie.name];
    else next[cookie.name] = cookie.value;
  }
  return next;
}

/** Signs in and answers the browser's cookies, failing the test unless the reply is 200. */
export async function signedIn(target: Env, email: string, password: string, options: RequestOptions = {}): Promise<Record<string, string>> {
  const response = await signIn(target, email, password, options);
  expect(response.status, await response.clone().text()).toBe(200);
  return jarFrom(response, options.cookies);
}

/** Completes set-up through its route, so the administrator's password is hashed as in production. */
export async function completeSetup(
  installed: Installed,
  account: { email: string; password: string; name?: string; installationName?: string },
): Promise<void> {
  const response = await post(installed.env, SETUP_PATH, {
    code: installed.setupCode,
    installationName: account.installationName ?? "Acme Security",
    name: account.name ?? "Dana Admin",
    email: account.email,
    password: account.password,
  });
  expect(response.status, await response.clone().text()).toBe(200);
}

/**
 * Adds an account straight to the users table with a given hash, and names the installation, so a
 * suite pays for one scrypt hash however many accounts it needs.
 */
export async function seedAccount(
  stub: DurableObjectStub<Installation>,
  account: { email: string; hash: PasswordHash; name?: string; active?: 0 | 1 },
): Promise<string> {
  const id = crypto.randomUUID();
  await runInDurableObject(stub, (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, 'administrator', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      account.email,
      account.name ?? "Dana Admin",
      account.active ?? 1,
      account.hash.algorithm,
      account.hash.n,
      account.hash.r,
      account.hash.p,
      account.hash.keyLength,
      account.hash.salt,
      account.hash.hash,
      new Date().toISOString(),
    );
    state.storage.sql.exec(
      `INSERT OR IGNORE INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, 'Acme Security', ?, ?)`,
      ORIGIN,
      new Date().toISOString(),
    );
  });
  return id;
}

/** The refusal's error, after checking that neither its text nor its headers carry an entered value. */
export async function refusalOf(response: Response, entered: string[]) {
  const text = await response.text();
  const headers = [...response.headers.entries()].flat().join(" ");
  for (const value of entered) {
    expect(text).not.toContain(value);
    expect(headers).not.toContain(value);
  }
  const body = JSON.parse(text) as { error: { code: string; message: string; field?: string; retryAfterSeconds?: number } };
  expect(Object.keys(body)).toEqual(["error"]);
  return body.error;
}

/** Everything a reply shows a client: status, headers and body text. */
export async function wholeReply(response: Response): Promise<{ status: number; headers: [string, string][]; body: string }> {
  return { status: response.status, headers: [...response.headers.entries()].sort(), body: await response.text() };
}

// Two-step verification through the routes (story 1.5, spec 4). Codes are computed at run time from
// the secret the start reply answered; nothing is written to a file.

export const SECOND_STEP_PATH = ROUTES.secondStep.path;
export const TWO_STEP_PATH = ROUTES.twoStepState.path;
export const TWO_STEP_START_PATH = ROUTES.twoStepStart.path;
export const TWO_STEP_CONFIRM_PATH = ROUTES.twoStepConfirm.path;
export const TWO_STEP_TURN_OFF_PATH = ROUTES.twoStepTurnOff.path;
export const TWO_STEP_RECOVERY_CODES_PATH = ROUTES.twoStepRecoveryCodes.path;
export const KEY_STATE_PATH = ROUTES.deploymentKeyState.path;

/** Waits, when the clock is within two seconds of a 30-second step's end, until the next step begins. */
export async function awayFromStepEnd(): Promise<void> {
  const into = Date.now() % (TOTP_STEP_SECONDS * 1000);
  const left = TOTP_STEP_SECONDS * 1000 - into;
  if (left < 2000) await new Promise((resolve) => setTimeout(resolve, left + 50));
}

/**
 * Codes for one account, each of a step later than the last one used (D-6): the later of the next
 * unused step and the current one. When the next unused step is still ahead of the window, waits
 * (at most one step) until the window reaches it. Each code is therefore of the current step or the
 * next one when made, so the server's window still holds it if the request crosses a step boundary
 * before the code is checked.
 */
export function codeSource(secret: Uint8Array, lastStep: number) {
  let last = lastStep;
  return {
    async next(): Promise<string> {
      const step = Math.max(last + 1, stepAt(Date.now()));
      while (step > stepAt(Date.now()) + TOTP_WINDOW) {
        const left = TOTP_STEP_SECONDS * 1000 - (Date.now() % (TOTP_STEP_SECONDS * 1000));
        await new Promise((resolve) => setTimeout(resolve, left + 50));
      }
      last = step;
      return totpAt(secret, step);
    },
  };
}

/** The account the cookies are signed in as, from the session read: the two-step changes name it (SCRUM-298). */
export async function accountIdOf(target: Env, cookies: Record<string, string>): Promise<string> {
  const reply = (await (await readSession(target, { cookies })).json()) as { accountId: string };
  return reply.accountId;
}

export interface StartedByRoutes {
  setupId: string;
  /** The start reply's secret as text (base32), as the page shows it. */
  secretText: string;
  secret: Uint8Array;
  reply: Record<string, unknown>;
}

/** Starts a set-up through the start route with the password, failing the test unless it answers 200. */
export async function startedByRoutes(target: Env, cookies: Record<string, string>, password: string): Promise<StartedByRoutes> {
  const response = await post(target, TWO_STEP_START_PATH, { accountId: await accountIdOf(target, cookies), password }, { cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  const reply = (await response.json()) as { setupId: string; secret: string };
  return { setupId: reply.setupId, secretText: reply.secret, secret: base32Decode(reply.secret)!, reply };
}

export interface TurnedOnByRoutes extends StartedByRoutes {
  /** The ten recovery codes the confirm reply answered, formatted. */
  recoveryCodes: string[];
  /** The code the confirm sent. */
  confirmCode: string;
  /** The browser's cookies after the confirm: a fresh marker (story 1.16, D-21), and a new session cookie when set-up was owed (D-19). */
  cookies: Record<string, string>;
  /** Codes for the account from the step after the one the confirm used. */
  codes: ReturnType<typeof codeSource>;
}

/**
 * Turns two-step verification on through the start and confirm routes. The confirm uses the code of
 * the current step, which the window still holds if the request crosses one step boundary before
 * the server checks it. The first later code (the next step's) is usable at once; each further one
 * waits in `codes.next()` until the window reaches its step. The previous step's code is covered by
 * the fixed-clock store tests.
 */
export async function turnedOnByRoutes(target: Env, cookies: Record<string, string>, password: string): Promise<TurnedOnByRoutes> {
  // The server takes the latest step whose code matches, so a secret whose current code is also a
  // later step's would move the last accepted step past `step`; start again until the codes of this
  // step and the three after it differ (a one-in-a-hundred-thousand case).
  let started = await startedByRoutes(target, cookies, password);
  let step = stepAt(Date.now());
  for (let attempt = 0; !(await distinctCodes(started.secret, [step, step + 1, step + 2, step + 3])); attempt += 1) {
    if (attempt >= 5) throw new Error("No secret with distinct codes after six set-ups.");
    started = await startedByRoutes(target, cookies, password);
    step = stepAt(Date.now());
  }
  const confirmCode = await totpAt(started.secret, step);
  const response = await post(target, TWO_STEP_CONFIRM_PATH, { accountId: await accountIdOf(target, cookies), setupId: started.setupId, code: confirmCode }, { cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  const { recoveryCodes } = (await response.json()) as { recoveryCodes: string[] };
  return { ...started, recoveryCodes, confirmCode, cookies: jarFrom(response, cookies), codes: codeSource(started.secret, step) };
}

/** Holds the isolate's hash queue's running slot (nothing waiting) until released. */
export function holdHashSlot() {
  let release!: () => void;
  const running = hashQueue.run(() => new Promise<void>((resolve) => (release = resolve)));
  expect(hashQueue.stats().active).toBe(1);
  return async () => {
    release();
    await running;
  };
}

/**
 * Fills the hash queue behind the hash running now (story 1.6, spec 4b, C2): the request whose hash
 * runs is let through, and its next hash finds holdHashSlot's hold plus 20 waiting. Called as the
 * running hash's task starts (scrypt may hold the isolate while it runs). The first waiter
 * is handed the slot when the running hash ends and adds one more waiter before it holds, so 20 wait
 * again; it runs a microtask ahead of the request's own continuation, which asks for its next hash
 * only after its `verifyPassword` returns (a microtask order: an `await` added to `verifyPassword`'s
 * return path or to the queue would break it, and the test would then answer 200). It answers the
 * queue's state when it was called, for the caller to assert outside the queue's task (an assertion
 * inside the task would surface as a 500), and the release.
 */
export function fillBehindRunningHash(): { startedWith: ReturnType<typeof hashQueue.stats>; release: () => Promise<void> } {
  const startedWith = hashQueue.stats();
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const tasks: Promise<unknown>[] = [];
  tasks.push(
    hashQueue.run(() => {
      tasks.push(hashQueue.run(async () => undefined));
      return held;
    }),
  );
  while (hashQueue.stats().waiting < HASH_QUEUE_MAX_WAITING) tasks.push(hashQueue.run(async () => undefined));
  return {
    startedWith,
    release: async () => {
      release();
      // The refill is pushed only once the hold starts, so the list is read as it grows.
      for (let index = 0; index < tasks.length; index += 1) await tasks[index];
    },
  };
}

export async function until(condition: () => boolean, what: string) {
  const deadline = Date.now() + 10_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/**
 * A POST from the app, with the browser's cookies, that is aborted while it waits in the hash
 * queue, as a client disconnecting does; answers its reply.
 */
export async function abortedWhileQueued(target: Env, path: string, body: unknown, cookies: Record<string, string> = {}): Promise<Response> {
  const release = holdHashSlot();
  const controller = new AbortController();
  try {
    const waitingBefore = hashQueue.stats().waiting;
    const headers: Record<string, string> = { "content-type": "application/json", origin: ORIGIN, [APP_HEADER]: APP_HEADER_VALUE };
    const cookie = Object.entries(cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    if (cookie) headers.cookie = cookie;
    const pending = handleRequest(new Request(ORIGIN + path, { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal }), target);
    await until(() => hashQueue.stats().waiting === waitingBefore + 1, "the request to wait in the hash queue");
    controller.abort();
    expect(hashQueue.stats().waiting).toBe(waitingBefore);
    return await pending;
  } finally {
    await release();
  }
}

// The access gate (story 1.8, spec 2), for specs 2 to 6: the gate input a route's router would build,
// signed-in administrators and standard accounts on an installation of the test's own, a project
// made through the create route, and a membership row inserted directly (spec 3 adds the routes).
// One made-up password, hashed once per test file.

export const GATE_PASSWORD = "correct horse battery staple";
let gateHash: Promise<PasswordHash> | null = null;

function gatePasswordHash(): Promise<PasswordHash> {
  gateHash ??= hashPassword(normalisePassword(GATE_PASSWORD));
  return gateHash;
}

/**
 * The gate input the router builds for a route (D-2): its id, the session-prefixed cookies, and the
 * project and page-binding values, null unless given. Throws for an id no route has.
 */
export function gateInputFor(
  routeId: string,
  cookies: Record<string, string>,
  values: { project?: string | null; account?: string | null } = {},
): GateInput {
  if (!servedRoute(routeId)) throw new Error(`No route ${routeId}.`);
  return { route: routeId, cookies, project: values.project ?? null, account: values.account ?? null };
}

/** The account of each session a store test made, by its token. */
const sessionAccounts = new Map<string, string>();

export function noteSessionAccount(token: string, accountId: string): void {
  sessionAccounts.set(token, accountId);
}

/**
 * `gateInputFor` for a route bound to the page's account (SCRUM-298), naming the account of the noted session these
 * cookies hold. With no such session any account serves: the gate refuses the session first.
 */
export function boundGateInput(route: string, cookies: Record<string, string>): GateInput {
  const account = Object.values(cookies).map((token) => sessionAccounts.get(token)).find((id) => id !== undefined);
  return gateInputFor(route, cookies, { account: account ?? "page-account" });
}

/** A signed-in account on a test installation, with its browser's cookies. */
export interface GateBrowser {
  installed: Installed;
  accountId: string;
  name: string;
  email: string;
  cookies: Record<string, string>;
}

/** An installation of the test's own with an administrator signed in through the sign-in route. */
export async function gateAdministrator(name: string, wrap?: Wrap, account: { email?: string; name?: string } = {}): Promise<GateBrowser> {
  const installed = installationFor(`gate:${name}`, wrap);
  return gateAccountOn(installed, { email: account.email ?? "dana@acme.test", name: account.name ?? "Dana Admin", role: "administrator" });
}

/** Another account on the same installation, signed in through the sign-in route: standard unless said. */
export async function gateAccountOn(
  installed: Installed,
  account: { email: string; name: string; role?: "administrator" | "standard" },
): Promise<GateBrowser> {
  const accountId = await seedAccount(installed.stub, { email: account.email, hash: await gatePasswordHash(), name: account.name });
  if ((account.role ?? "standard") === "standard") {
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET role = 'standard' WHERE id = ?`, accountId));
  }
  const cookies = await signedIn(installed.env, account.email, GATE_PASSWORD);
  return { installed, accountId, name: account.name, email: account.email, cookies };
}

/**
 * The production routes that reach a project's own store (story 2.1). invitation-routes.test.ts calls every
 * route with an admitted request and pins that these alone do; project-room.test.ts shows each refused, with
 * no store made. A new such route is added here with its input, as a token sends it: a session's change also
 * names the page's account.
 */
export const PROJECT_STORE_ROUTES: Partial<Record<RouteId, (projectId: string) => Record<string, unknown>>> = {
  project: (projectId) => ({ id: projectId }),
  projectNews: (projectId) => ({ id: projectId, since: "0" }),
  projectChange: (projectId) => ({
    projectId,
    operationId: operationIdAt(),
    changes: [{ action: "add", item: "building", id: crypto.randomUUID(), name: "Annexe", floor: { id: crypto.randomUUID(), name: "Ground floor" } }],
  }),
};

const IDENTIFIER_CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/**
 * A new operation identifier (story 1.19, build 8; D-13) whose time is the second of `at`, now unless given: the UTC
 * time, a dot and 12 random characters made here.
 */
export function operationIdAt(at = Date.now()): string {
  const random = [...crypto.getRandomValues(new Uint8Array(12))].map((byte) => IDENTIFIER_CHARACTERS[byte & 63]).join("");
  return `${new Date(Math.floor(at / 1000) * 1000).toISOString().slice(0, 19)}Z.${random}`;
}

/** Creates a project through the create route as an administrator; answers its id. */
export async function projectCreatedBy(administrator: GateBrowser, name = "Head office", scopeName = "Initial design"): Promise<string> {
  const response = await post(administrator.installed.env, ROUTES.projectCreate.path, { accountId: administrator.accountId, name, scopeName }, { cookies: administrator.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as { project: { id: string } }).project.id;
}

/** Writes one project row directly, in progress in "Initial design", its scope and last activity at its creation (story 2.1), as a create leaves it. */
export function insertProjectRow(sql: SqlStorage, row: { id: string; name: string; createdAt: number; createdBy?: string; createdByName?: string; scopeName?: string }): void {
  const createdBy = row.createdBy ?? "test-administrator";
  const createdByName = row.createdByName ?? "Test Administrator";
  sql.exec(
    `INSERT INTO ${PROJECTS_TABLE} (id, name, created_by, created_by_name, created_via, created_at,
       scope_id, scope_name, scope_state, scope_started_by, scope_started_by_name, scope_started_at, last_activity_at)
     VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'in_progress', ?, ?, ?, ?)`,
    row.id,
    row.name,
    createdBy,
    createdByName,
    row.createdAt,
    crypto.randomUUID(),
    row.scopeName ?? "Initial design",
    createdBy,
    createdByName,
    row.createdAt,
    row.createdAt,
  );
}

/**
 * Inserts or replaces one membership row directly (spec 3 adds the routes that write them): the role,
 * or null for a removed member, with the given version (1 by default) and the adder.
 */
export async function insertMembership(
  installed: Installed,
  row: { projectId: string; accountId: string; role: MembershipRole | null; version?: number; addedBy?: string; addedByName?: string },
): Promise<void> {
  await runInDurableObject(installed.stub, (_instance, state) => {
    state.storage.sql.exec(
      `INSERT OR REPLACE INTO ${PROJECT_MEMBERS_TABLE} (project_id, account_id, role, version, added_by, added_by_name, added_via, added_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
      row.projectId,
      row.accountId,
      row.role,
      row.version ?? 1,
      row.addedBy ?? "test-administrator",
      row.addedByName ?? "Test Administrator",
      Date.now(),
    );
  });
}
