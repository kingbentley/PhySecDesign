import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, expect } from "vitest";
import type { ActivityEntry } from "../shared/activity";
import { ROUTES } from "../shared/routes";
import { toBase64Url } from "../server/auth/session";
import { EMAIL_WAITING_TABLE } from "../server/installation/emailStore";
import type { Installation } from "../server/installation/Installation";
import { USERS_TABLE } from "../server/installation/setupStore";
import { messagesTo, testMessageAccepted, type ReceivedMessage } from "./email-helpers";
import { gateAdministrator, post, randomCode, refusalOf, seedAccount, type GateBrowser, type Installed, type RequestOptions, type Wrap } from "./signin-helpers";

// What the tests of the "Forgot password" request and of the requests it overtakes share (story 1.17,
// spec 5): an installation with email working, people, the request through its route, the job run by
// the test, and the console capture. Time is the object's own clock set two hours ahead and moved by the
// test, so the alarm the request sets lies hours away and never runs beside a run the test drives, as in
// email-job.test.ts. Emails, keys and secrets are made at run time; a check that could meet one compares
// booleans or names its place, and no console line may hold one.

export const SECOND = 1_000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const SENDER = "survey@acme.test";

/** Keys, link secrets and typed emails met by the test under way: no console line may hold one. */
export const neverLogged: string[] = [];

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let lines: string[] = [];
let saved: ((...args: unknown[]) => void)[] = [];

/** Captures the console for each test, and fails a test whose lines hold a value of `neverLogged`. */
export function captureConsole(): void {
  beforeEach(() => {
    lines = [];
    neverLogged.length = 0;
    saved = CONSOLE_METHODS.map((method) => console[method]);
    for (const method of CONSOLE_METHODS) {
      console[method] = (...args: unknown[]) => {
        lines.push(args.map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));
      };
    }
  });
  afterEach(() => {
    CONSOLE_METHODS.forEach((method, index) => (console[method] = saved[index]!));
    const text = lines.join("\n");
    expect(neverLogged.some((value) => text.includes(value)), "a console line holds a key, a link's secret or a typed email").toBe(false);
  });
}

/** The log lines of one event, parsed. */
export const logged = (event: string) => lines.filter((line) => line.includes(`"event":"${event}"`)).map((line) => JSON.parse(line) as Record<string, unknown>);

/** An installation with email working, and the clock its object reads. */
export interface World {
  admin: GateBrowser;
  installed: Installed;
  time: { now: number };
}

export interface Person {
  accountId: string;
  email: string;
  name: string;
}

export const inObject = <T>(world: World, run: (instance: Installation, state: DurableObjectState) => T | Promise<T>): Promise<T> =>
  runInDurableObject(world.installed.stub, run);

/** Gives the object, as it runs now, the test's clock. */
export function setClock(world: World): Promise<void> {
  return inObject(world, ({ email }) => {
    email.outside = { ...email.outside, clock: { ...email.outside.clock, now: () => world.time.now } };
  });
}

export function madeKey(): string {
  const key = toBase64Url(crypto.getRandomValues(new Uint8Array(30)));
  neverLogged.push(key);
  return key;
}

/** An email no other test uses, kept out of every console line. */
export function madeEmail(name: string, domain = "acme.test"): string {
  const email = `${name}-${crypto.randomUUID()}@${domain}`;
  neverLogged.push(email);
  return email;
}

export async function ok(response: Response, what: string): Promise<void> {
  const code = response.status === 200 ? null : (await refusalOf(response, [])).code;
  expect([response.status, code], what).toEqual([200, null]);
}

export const asAdmin = async (world: World, path: string, body: Record<string, unknown>) =>
  ok(await post(world.installed.env, path, { accountId: world.admin.accountId, ...body }, { cookies: world.admin.cookies }), path);

/** Sends the test message, which makes the group's `version` working; expects the service to accept it. */
export const tested = async (world: World, version: number) =>
  testMessageAccepted(await post(world.installed.env, ROUTES.settingsEmailTest.path, { accountId: world.admin.accountId, version }, { cookies: world.admin.cookies }));

/**
 * An installation of the test's own; with `working` (the default) email is saved and a test message
 * accepted, so the group's version 2 is working. `saved` saves it without the test message. `wrap` stands
 * around each call to the object.
 */
export async function worldOf(name: string, state: "working" | "saved" | "off" = "working", wrap?: Wrap): Promise<World> {
  const admin = await gateAdministrator(name, wrap, { email: madeEmail("ann"), name: "Ann Admin" });
  const world: World = { admin, installed: { ...admin.installed }, time: { now: Date.now() + 2 * HOUR } };
  await setClock(world);
  if (state !== "off") await asAdmin(world, ROUTES.settingsEmail.path, { version: 1, service: "resend", sender: SENDER, key: madeKey() });
  if (state === "working") await tested(world, 2);
  return world;
}

type Row = Record<string, SqlStorageValue>;
export const rows = (world: World, query: string, ...bindings: SqlStorageValue[]): Promise<Row[]> =>
  inObject(world, (_instance, state) => state.storage.sql.exec<Row>(query, ...bindings).toArray());
export const waiting = (world: World) => rows(world, `SELECT * FROM ${EMAIL_WAITING_TABLE} ORDER BY id`);

/** Another account, standard, with a password nobody knows, of an email no other test uses unless given. */
export async function personOf(world: World, name = "Tess Standard", email = madeEmail(name.split(" ")[0]!.toLowerCase())): Promise<Person> {
  const hash = { algorithm: "scrypt", n: 16384, r: 8, p: 1, keyLength: 32, salt: randomCode(), hash: randomCode() } as Parameters<typeof seedAccount>[1]["hash"];
  const accountId = await seedAccount(world.installed.stub, { email, hash, name });
  await rows(world, `UPDATE ${USERS_TABLE} SET role = 'standard' WHERE id = ?`, accountId);
  return { accountId, email, name };
}

/** "Forgot password" through its route, from `address` when given. */
export function forgot(world: World, email: unknown, options: RequestOptions = {}): Promise<Response> {
  if (typeof email === "string" && email.trim() !== "") neverLogged.push(email.trim());
  return post(world.installed.env, ROUTES.passwordForgot.path, { email }, options);
}

/** "Forgot password" through its route; expects the one reply, `{}`. */
export async function asked(world: World, email: string, options: RequestOptions = {}): Promise<void> {
  const response = await forgot(world, email, options);
  expect([response.status, await response.text()], "the request's reply").toEqual([200, "{}"]);
}

/** When the job is to run next, from now on the test's clock, or null. */
export async function dueIn(world: World): Promise<number | null> {
  const entry = await inObject(world, (instance) => instance["schedule"].entries().find(({ kind }) => kind === "email"));
  return entry ? entry.dueAt - world.time.now : null;
}

/** Moves the clock to the job's next time and runs the object's due work as its alarm would. */
export async function next(world: World): Promise<void> {
  const wait = await dueIn(world);
  if (wait === null) throw new Error("The job is not scheduled.");
  world.time.now += Math.max(0, wait);
  await inObject(world, (instance) => instance["runDueWork"](world.time.now));
}

/** Runs the job until nothing is scheduled. */
export async function drained(world: World): Promise<void> {
  for (let runs = 0; (await dueIn(world)) !== null; runs += 1) {
    if (runs > 50) throw new Error("The job did not finish.");
    await next(world);
  }
}

/** Expects that nothing waits and nothing is scheduled. */
export async function finished(world: World, what = "finished"): Promise<void> {
  expect([(await waiting(world)).length, await dueIn(world), await inObject(world, (_instance, state) => state.storage.getAlarm())], what).toEqual([0, null, null]);
}

/** The link a received message holds. The secret is kept out of every failure and log. */
export function linkIn(message: ReceivedMessage | undefined): { address: string; secret: string } {
  const found = /^(\S*)\/reset#(\S+)$/m.exec(String(message?.body.text ?? message?.body.TextBody ?? ""));
  if (!found) throw new Error("The message holds no reset link.");
  neverLogged.push(found[2]!);
  return { address: found[1]!, secret: found[2]! };
}

/** The secrets of every message a mailbox received, oldest first. */
export const secretsTo = async (email: string) => (await messagesTo(email)).map((message) => linkIn(message).secret);

/** A reply as "works" or its refusal code; never its body. */
export const answerOf = async (response: Response) => (response.status === 200 ? "works" : (await refusalOf(response, [])).code);
export const readLink = async (world: World, secret: string) => answerOf(await post(world.installed.env, ROUTES.resetLinkRead.path, { secret }));

/** A password nobody chose, made at run time. */
export function madePassword(): string {
  const password = `pw-${randomCode()}`;
  neverLogged.push(password);
  return password;
}

export const useLink = async (world: World, secret: string) => answerOf(await post(world.installed.env, ROUTES.resetLinkUse.path, { secret, password: madePassword() }));

/** Issues an administrator's link through the route; answers its secret. */
export async function issued(world: World, person: Person): Promise<string> {
  const response = await post(world.installed.env, ROUTES.accountResetLink.path, { accountId: world.admin.accountId, userId: person.accountId }, { cookies: world.admin.cookies });
  await ok(response.clone(), "the administrator's issue");
  const { link } = (await response.json()) as { link: string };
  const secret = link.slice(link.indexOf("#") + 1);
  neverLogged.push(secret);
  return secret;
}

export const versionOf = async (world: World, person: Person) => Number((await rows(world, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, person.accountId))[0]!.version);

export const entriesOf = (world: World, kind: ActivityEntry["kind"]): Promise<ActivityEntry[]> =>
  inObject(world, (instance) => instance.activityLog.read({}, null, 500).entries.filter((entry) => entry.kind === kind).reverse());
