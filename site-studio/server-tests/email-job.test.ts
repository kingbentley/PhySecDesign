import { env as testEnv } from "cloudflare:workers";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import type { EmailService } from "../shared/email";
import { ROUTES } from "../shared/routes";
import { settingsReadReply } from "../shared/settings";
import { sha256Hex, toBase64Url } from "../server/auth/session";
import { resetMessage, resetNoticeMessage } from "../server/email/messages";
import { EMAIL_LIMIT_NOTES_TABLE, EMAIL_SENDS_TABLE, EMAIL_WAITING_TABLE } from "../server/installation/emailStore";
import type { Installation } from "../server/installation/Installation";
import { PASSWORD_RESETS_TABLE } from "../server/installation/resetLinkStore";
import { SETTINGS_SECRETS_TABLE } from "../server/installation/settingsStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import type { Env } from "../server/env";
import { messageArrived, messagesTo, releaseHeld, standInAnswers, testMessageAccepted, type ReceivedMessage } from "./email-helpers";
import { rawObjectCall } from "./helpers";
import { gateAdministrator, get, post, randomCode, refusalOf, seedAccount, type GateBrowser, type Installed } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// The job that sends reset messages (story 1.17, spec 4; D-4, D-6, D-7, D-12, D-13, D-15, D-26). Owns
// criteria 5, 7, 8, 11a, 14, 19a and 24. Each row of the spec's matrix has a test whose name starts with
// the row's scenario. No route writes a waiting row yet, so a test writes it through the store.
//
// - Time is the test's own: the object's clock is set two hours ahead and moved by the test, so the alarm
//   the job sets lies hours away and never runs beside a run the test drives (`next`). An administrator's
//   link, made on the real clock, is still live then. The tests of the real alarm say so.
// - Every real request goes to the stand-in on this machine (email-stand-in.mjs).
// - Keys, secrets and links are made at run time and never printed: a check that could meet one compares
//   booleans and names its place. The console is captured, and no line may hold one or a typed email.

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const SENDER = "survey@acme.test";
const ADDRESS = "192.0.2.17";

/** Service keys, link secrets and typed emails met by the test under way. */
let neverLogged: string[] = [];

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let lines: string[] = [];
let saved: ((...args: unknown[]) => void)[] = [];
beforeEach(() => {
  lines = [];
  neverLogged = [];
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

/** What Activity adds when an emailed link cancelled an administrator's unused one (wording.md). */
const EARLIER_CANCELLED = "The earlier unused reset link was cancelled.";

/** The log lines of one event, parsed. */
const logged = (event: string) => lines.filter((line) => line.includes(`"event":"${event}"`)).map((line) => JSON.parse(line) as Record<string, unknown>);
const ROW_FAILED = { event: "email_row_failed", object: "installation" };
const JOB_FAILED = { event: "email_job_failed", object: "installation" };

/** An installation with email working at version 2, and the clock its object reads. */
interface World {
  admin: GateBrowser;
  installed: Installed;
  time: { now: number };
}

interface Person {
  accountId: string;
  email: string;
  name: string;
}

const inObject = <T>(world: World, run: (instance: Installation, state: DurableObjectState) => T | Promise<T>): Promise<T> => runInDurableObject(world.installed.stub, run);

/** Gives the object, as it runs now, the test's clock. */
function setClock(world: World): Promise<void> {
  return inObject(world, ({ email }) => {
    email.outside = { ...email.outside, clock: { ...email.outside.clock, now: () => world.time.now } };
  });
}

function madeKey(): string {
  const key = toBase64Url(crypto.getRandomValues(new Uint8Array(30)));
  neverLogged.push(key);
  return key;
}

async function ok(response: Response, what: string): Promise<void> {
  const code = response.status === 200 ? null : (await refusalOf(response, [])).code;
  expect([response.status, code], what).toEqual([200, null]);
}

const asAdmin = async (world: World, path: string, body: Record<string, unknown>) =>
  ok(await post(world.installed.env, path, { accountId: world.admin.accountId, ...body }, { cookies: world.admin.cookies }), path);

const save = (world: World, body: Record<string, unknown>) => asAdmin(world, ROUTES.settingsEmail.path, body);
/** Sends the test message, which makes the group's `version` working; expects the service to accept it. */
const tested = async (world: World, version: number) =>
  testMessageAccepted(await post(world.installed.env, ROUTES.settingsEmailTest.path, { accountId: world.admin.accountId, version }, { cookies: world.admin.cookies }));

async function worldOf(name: string, service: EmailService = "resend"): Promise<World> {
  const admin = await gateAdministrator(`email-job:${name}`, undefined, { email: `ann-${crypto.randomUUID()}@acme.test`, name: "Ann Admin" });
  const world: World = { admin, installed: { ...admin.installed }, time: { now: Date.now() + 2 * HOUR } };
  await setClock(world);
  await save(world, { version: 1, service, sender: SENDER, key: madeKey() });
  await tested(world, 2);
  return world;
}

/** Another account, of an email no other test uses, with a password nobody knows. */
async function personOf(world: World, name = "Tess Standard", email = `${name.split(" ")[0]!.toLowerCase()}-${crypto.randomUUID()}@acme.test`): Promise<Person> {
  const hash = { algorithm: "scrypt", n: 16384, r: 8, p: 1, keyLength: 32, salt: randomCode(), hash: randomCode() } as Parameters<typeof seedAccount>[1]["hash"];
  const accountId = await seedAccount(world.installed.stub, { email, hash, name });
  await rows(world, `UPDATE ${USERS_TABLE} SET role = 'standard' WHERE id = ?`, accountId);
  return { accountId, email, name };
}

type Row = Record<string, SqlStorageValue>;
const rows = (world: World, query: string, ...bindings: SqlStorageValue[]): Promise<Row[]> =>
  inObject(world, (_instance, state) => state.storage.sql.exec<Row>(query, ...bindings).toArray());
const waiting = (world: World) => rows(world, `SELECT * FROM ${EMAIL_WAITING_TABLE} ORDER BY id`);
const sends = (world: World) => rows(world, `SELECT kind, account_id FROM ${EMAIL_SENDS_TABLE} WHERE kind <> 'test' ORDER BY id`);
const links = (world: World) => rows(world, `SELECT link_id, account_id, used_at, cancelled_at FROM ${PASSWORD_RESETS_TABLE} WHERE source = 'email' ORDER BY rowid`);

/** Writes a reset row made `after` from now on the test's clock, without a wake-up. */
function written(world: World, email: string, after = 0, address = ADDRESS): Promise<void> {
  neverLogged.push(email);
  return inObject(world, (instance) => instance.email.addWaiting({ kind: "reset", email, address }, world.time.now + after));
}

const wake = (world: World) => inObject(world, (instance) => instance.emailJob.wake());

/** A reset asked for now, as build 5's request will: the row and the wake-up. */
async function ask(world: World, email: string, address = ADDRESS): Promise<void> {
  await written(world, email, 0, address);
  await wake(world);
}

/** A notice of a reset Ann issued for the account, as build 6 will write it. */
async function notice(world: World, accountId: string): Promise<void> {
  const { accountId: issuerId, name: issuerName } = world.admin;
  await inObject(world, (instance) => instance.email.addWaiting({ kind: "reset_notice", accountId, issuerId, issuerName }, world.time.now));
  await wake(world);
}

/** When the job is to run next, from now on the test's clock, or null. */
async function dueIn(world: World): Promise<number | null> {
  const entry = await inObject(world, (instance) => instance["schedule"].entries().find(({ kind }) => kind === "email"));
  return entry ? entry.dueAt - world.time.now : null;
}

/** Runs the object's due work as its alarm would, now. */
const run = (world: World) => inObject(world, (instance) => instance["runDueWork"](world.time.now));

/** Moves the clock to the job's next time and runs it. */
async function next(world: World): Promise<void> {
  const wait = await dueIn(world);
  if (wait === null) throw new Error("The job is not scheduled.");
  world.time.now += Math.max(0, wait);
  await run(world);
}

/** Expects that nothing waits and nothing is scheduled. */
async function finished(world: World, what = "finished"): Promise<void> {
  expect([(await waiting(world)).length, await dueIn(world), await inObject(world, (_instance, state) => state.storage.getAlarm())], what).toEqual([0, null, null]);
}

/** The link a received message holds. The secret is kept out of every failure and log. */
function linkIn(message: Pick<ReceivedMessage, "body"> | undefined): { address: string; secret: string } {
  const found = /^(\S*)\/reset#(\S+)$/m.exec(String(message?.body.text ?? message?.body.TextBody ?? ""));
  if (!found) throw new Error("The message holds no reset link.");
  neverLogged.push(found[2]!);
  return { address: found[1]!, secret: found[2]! };
}

/** Whether a received message is an owner's notice, which an administrator's issue makes from spec 6 (D-8) and which holds no link. */
const isNotice = (message: ReceivedMessage) => String(message.body.subject ?? message.body.Subject ?? "").startsWith("A password reset was issued");

/** The secrets of every reset message a mailbox received, oldest first: every message but an owner's notice. */
const secretsTo = async (person: { email: string }) => (await messagesTo(person.email)).filter((message) => !isNotice(message)).map((message) => linkIn(message).secret);

/** A reply as "works" or its refusal code; never its body. */
const answerOf = async (response: Response) => (response.status === 200 ? "works" : (await refusalOf(response, [])).code);
const readLink = async (world: World, secret: string) => answerOf(await post(world.installed.env, ROUTES.resetLinkRead.path, { secret }));
const useLink = async (world: World, secret: string) => answerOf(await post(world.installed.env, ROUTES.resetLinkUse.path, { secret, password: `pw-${randomCode()}` }));

/** Issues an administrator's link through the route; answers its secret. */
async function issued(world: World, person: Person): Promise<string> {
  const response = await post(world.installed.env, ROUTES.accountResetLink.path, { accountId: world.admin.accountId, userId: person.accountId }, { cookies: world.admin.cookies });
  await ok(response.clone(), "the administrator's issue");
  const { link } = (await response.json()) as { link: string };
  const secret = link.slice(link.indexOf("#") + 1);
  neverLogged.push(secret);
  return secret;
}

const versionOf = async (world: World, person: Person) => Number((await rows(world, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, person.accountId))[0]!.version);
const deactivated = async (world: World, person: Person) => asAdmin(world, ROUTES.accountDeactivate.path, { userId: person.accountId, version: await versionOf(world, person) });
const emailChanged = async (world: World, person: Person, email: string) =>
  asAdmin(world, ROUTES.accountEmail.path, { userId: person.accountId, email, version: await versionOf(world, person) });

const entriesOf = (world: World, kind: ActivityEntry["kind"]): Promise<ActivityEntry[]> =>
  inObject(world, (instance) => instance.activityLog.read({}, null, 500).entries.filter((entry) => entry.kind === kind).reverse());
const confirmations = async (world: World) => (await entriesOf(world, "reset_link_emailed")).map((entry) => (entry.detail as { confirmed: boolean }).confirmed);
const lastFailure = (world: World) => inObject(world, (instance) => instance.email.group().lastFailure);

/** Stops the object as another release's call does, with whatever it was doing, and starts it again on the test's clock. */
async function stopped(world: World, running: Promise<unknown>): Promise<void> {
  // The run ends with the object: its promise is refused, or never settles when it waited for nothing outside.
  running.catch(() => {});
  await expect(rawObjectCall(world.installed.stub, "setupState", "0.0.0-another-release")).rejects.toThrow();
  world.installed.stub = testEnv.INSTALLATION.get(world.installed.stub.id);
  await setClock(world);
}

/** Replaces one method of the object's parts for its next call alone. */
function once<T extends object, K extends keyof T>(part: T, name: K, replacement: (original: T[K]) => T[K]): void {
  const original = (part[name] as (...args: unknown[]) => unknown).bind(part) as T[K];
  part[name] = ((...args: unknown[]) => {
    part[name] = original;
    return (replacement(original) as (...given: unknown[]) => unknown)(...args);
  }) as T[K];
}

/**
 * Waits for what the object's code sets. A promise of the test's is not settled from inside the object, nor
 * the other way round: what waits for it would go on as the wrong one of the two.
 */
const until = (met: () => boolean) => expect.poll(met, { timeout: 10_000, interval: 10 }).toBe(true);
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 10));
async function forever(): Promise<never> {
  for (;;) await pause();
}

const broken = () => {
  throw new Error("made to fail");
};

/** A send held at the stand-in: `running` is the run, `end` lets the answer go and waits for the run. */
async function held(world: World, person: { email: string }, status = 200) {
  await standInAnswers(person.email, { hold: true, status });
  const running = next(world);
  await messageArrived(person.email);
  return { running, end: async () => (await releaseHeld(person.email), await running) };
}

/** Every table but the log of requests the stand-in keeps, as text. Compared as a boolean: it holds hashes. */
const everything = (world: World): Promise<string> =>
  inObject(world, (_instance, state) => {
    const tables = state.storage.sql.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\'`).toArray();
    return JSON.stringify(tables.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}"`).toArray()]));
  });

describe("who gets a message (criteria 5, 7, 8, 14)", { timeout: 120_000 }, () => {
  it("A message to an active account: one, to the stored email, in the wording's text; one count, one entry, and nothing left waiting or scheduled", async () => {
    const world = await worldOf("active");
    const tess = await personOf(world);
    await ask(world, tess.email);
    expect(await dueIn(world)).toBe(2 * SECOND);
    await next(world);
    const startedAt = world.time.now;
    const received = await messagesTo(tess.email);
    expect(received).toHaveLength(1);
    const { address, secret } = linkIn(received[0]);
    const { from, to, subject, text } = resetMessage({ installation: "Acme Security", sender: SENDER, recipient: tess.email, name: tess.name, link: `${address}/reset#${secret}` });
    expect(JSON.stringify(received[0]!.body) === JSON.stringify({ from, to: [to], subject, text }), "the message is the wording's").toBe(true);
    expect(await sends(world)).toEqual([{ kind: "reset", account_id: tess.accountId }]);
    const entries = await entriesOf(world, "reset_link_emailed");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      actor: { kind: "network", id: null, name: null, email: null, via: null },
      subject: { id: tess.accountId, name: tess.name, email: tess.email },
      networkAddress: ADDRESS,
      detail: { expiresAt: new Date(startedAt + HOUR).toISOString(), confirmed: true },
    });
    expect(marksOf(entries[0]!)).toEqual([]);
    expect(describeEntry(entries[0]!, () => "‹time›")).toEqual({ who: ADDRESS, what: "Reset link emailed", detail: `Account: ${tess.name} (${tess.email}). Asked for on the sign-in page. Expires ‹time›.` });
    await finished(world);
    expect(await useLink(world, secret)).toBe("works");
  });

  it("Unknown, deactivated, invited only: each row is deleted, nothing is sent, counted or logged, and no failure is recorded", async () => {
    const world = await worldOf("nobody");
    const gone = await personOf(world, "Gil Gone");
    await deactivated(world, gone);
    const invited = `ivy-${crypto.randomUUID()}@acme.test`;
    await asAdmin(world, ROUTES.invite.path, { email: invited, name: "Ivy Invited", role: "standard", projects: [] });
    const unknown = `nobody-${crypto.randomUUID()}@elsewhere.test`;
    for (const email of [unknown, gone.email, invited]) await written(world, email);
    await wake(world);
    await next(world);
    await finished(world);
    for (const email of [unknown, gone.email, invited]) expect(await messagesTo(email)).toEqual([]);
    expect([await sends(world), await links(world), await entriesOf(world, "reset_link_emailed"), await lastFailure(world)]).toEqual([[], [], [], null]);
  });

  it("Public address: the link starts with the stored address, whatever host the requests around it name", async () => {
    const world = await worldOf("address");
    const tess = await personOf(world);
    await rows(world, `UPDATE ${SETTINGS_TABLE} SET public_address = 'https://stored.acme.test/' WHERE id = 1`);
    await inObject(world, (instance) => instance.fetch(new Request("https://forged.example/setupState", { method: "POST", headers: { host: "forged.example", "x-forwarded-host": "forged.example" } })));
    await ask(world, tess.email);
    await next(world);
    const [message] = await messagesTo(tess.email);
    expect(linkIn(message).address).toBe("https://stored.acme.test");
    expect(JSON.stringify(message!.body).includes("forged")).toBe(false);
  });

  it("Secret: 43 characters, only its hash in password_resets, and in no table during the send or after it", async () => {
    const world = await worldOf("secret");
    const tess = await personOf(world);
    await ask(world, tess.email);
    const before = await everything(world);
    const { end } = await held(world, tess);
    const [secret] = await secretsTo(tess);
    const during = await everything(world);
    const hash = await sha256Hex(secret!);
    await end();
    const after = await everything(world);
    expect(/^[A-Za-z0-9_-]{43}$/.test(secret!), "43 base64url characters").toBe(true);
    for (const [when, text] of Object.entries({ before, during, after })) expect(text.includes(secret!), `the secret is stored ${when} the send`).toBe(false);
    for (const [when, text] of Object.entries({ during, after })) {
      const tables = (JSON.parse(text) as [string, unknown][]).filter(([, held]) => JSON.stringify(held).includes(hash)).map(([name]) => name);
      expect(tables, `${when} the send`).toEqual([PASSWORD_RESETS_TABLE]);
    }
  });

  it("Two rows for one account: one message, and its link works", async () => {
    const world = await worldOf("two-rows");
    const tess = await personOf(world);
    await written(world, tess.email);
    await ask(world, tess.email, "192.0.2.18");
    await next(world);
    await finished(world);
    const secrets = await secretsTo(tess);
    expect([secrets.length, (await sends(world)).length, (await entriesOf(world, "reset_link_emailed")).map((entry) => entry.networkAddress)]).toEqual([1, 1, [ADDRESS]]);
    expect(await useLink(world, secrets[0]!)).toBe("works");
  });
});

describe("links (D-7, D-26; criterion 11a)", { timeout: 120_000 }, () => {
  it("An administrator issues during the send: the service accepts afterwards, and the administrator's link works", async () => {
    const world = await worldOf("issue-during");
    const tess = await personOf(world);
    await ask(world, tess.email);
    const { end } = await held(world, tess);
    const byAnn = await issued(world, tess);
    await end();
    // Ann's issue wrote the owner's notice (spec 6, D-8): it goes by the next run.
    await standInAnswers(tess.email, {});
    await next(world);
    expect((await messagesTo(tess.email)).filter(isNotice)).toHaveLength(1);
    expect(await readLink(world, (await secretsTo(tess))[0]!)).toBe("reset_link_cancelled");
    expect(await useLink(world, byAnn)).toBe("works");
    expect(await confirmations(world)).toEqual([true]);
    await finished(world);
  });

  for (const [what, status, expected] of [["accepts", 200, "reset_link_cancelled"], ["refuses", 403, "works"], ["does not confirm", 502, "works"]] as const) {
    it(`Earlier administrator's link, the service ${what}: ${expected}`, async () => {
      const world = await worldOf(`earlier-${status}`);
      const tess = await personOf(world);
      const byAnn = await issued(world, tess);
      // Ann's issue wrote the owner's notice (spec 6, D-8): sent first, so the run below is the reset message's.
      await next(world);
      await standInAnswers(tess.email, { status });
      await ask(world, tess.email);
      await next(world);
      expect((await messagesTo(tess.email)).filter((message) => !isNotice(message))).toHaveLength(1);
      // Activity says that Ann's link stopped working, only when it did (D-33).
      const said = (await entriesOf(world, "reset_link_emailed")).map((entry) => describeEntry(entry, (iso) => iso).detail.includes(EARLIER_CANCELLED));
      expect(said).toEqual({ accepts: [true], refuses: [], "does not confirm": [false] }[what]);
      expect(await useLink(world, byAnn)).toBe(expected);
    });
  }

  it("No administrator's unused link cancelled: the entry says nothing of one, after an earlier emailed link or a used, cancelled or expired one of an administrator's", async () => {
    const world = await worldOf("no-earlier");
    const ended: [string, string][] = [
      ["used", "used_at = 1"],
      ["cancelled", "cancelled_at = 1"],
      ["expired", "expires_at = 1"],
    ];
    for (const [what, set] of [["an emailed link", null], ...ended] as const) {
      const person = await personOf(world, "Pat Person");
      if (set === null) {
        await ask(world, person.email);
      } else {
        await issued(world, person);
        await rows(world, `UPDATE ${PASSWORD_RESETS_TABLE} SET ${set} WHERE account_id = ?`, person.accountId);
      }
      await next(world);
      await ask(world, person.email);
      await next(world);
      await finished(world, what);
      const entries = (await entriesOf(world, "reset_link_emailed")).filter((entry) => entry.subject?.id === person.accountId);
      expect(entries.map((entry) => entry.detail), what).toEqual(Array.from({ length: set === null ? 2 : 1 }, () => ({ expiresAt: expect.any(String), confirmed: true })));
    }
  });

  for (const status of [429, 503]) {
    it(`Link cancelled during the send: an administrator issues, the service answers ${status}; not tried again, and the administrator's link works after 30 seconds and 2 minutes`, async () => {
      const world = await worldOf(`cancelled-${status}`);
      const tess = await personOf(world);
      await ask(world, tess.email);
      const { end } = await held(world, tess, status);
      const byAnn = await issued(world, tess);
      await end();
      // Ann's issue wrote the owner's notice (spec 6, D-8): it goes by the next run, accepted, and is the only
      // other message; the service accepting from here on would send any reset message tried again.
      await standInAnswers(tess.email, {});
      await next(world);
      await finished(world);
      for (const wait of [30 * SECOND, 2 * MINUTE]) {
        world.time.now += wait;
        await wake(world);
        await next(world);
        expect(await readLink(world, byAnn)).toBe("works");
      }
      expect([(await messagesTo(tess.email)).filter((message) => !isNotice(message)).length, (await messagesTo(tess.email)).filter(isNotice).length]).toEqual([1, 1]);
      expect(await useLink(world, byAnn)).toBe("works");
    });
  }

  it("Link cancelled during the send by a deactivation, then 429: not tried again, and no message follows", async () => {
    const world = await worldOf("deactivated-429");
    const tess = await personOf(world);
    await ask(world, tess.email);
    const { end } = await held(world, tess, 429);
    await deactivated(world, tess);
    await end();
    await finished(world);
    world.time.now += 2 * MINUTE;
    await wake(world);
    await next(world);
    expect([(await messagesTo(tess.email)).length, await links(world)]).toEqual([1, []]);
  });

  it("Email change or deactivation before the send: nothing sent, to the old address or the new", async () => {
    const world = await worldOf("changed-before");
    const tess = await personOf(world);
    const gil = await personOf(world, "Gil Gone");
    for (const { email } of [tess, gil]) await ask(world, email);
    const moved = `moved-${crypto.randomUUID()}@acme.test`;
    await emailChanged(world, tess, moved);
    await deactivated(world, gil);
    await next(world);
    await finished(world);
    for (const email of [tess.email, gil.email, moved]) expect(await messagesTo(email)).toEqual([]);
  });

  it("Email change or deactivation during the send: the sent link is refused", async () => {
    for (const [what, change] of [["email change", (world: World, person: Person) => emailChanged(world, person, `moved-${crypto.randomUUID()}@acme.test`)], ["deactivation", deactivated]] as const) {
      const world = await worldOf(`changed-during-${what.replace(" ", "-")}`);
      const tess = await personOf(world);
      await ask(world, tess.email);
      const { end } = await held(world, tess);
      await change(world, tess);
      await end();
      const [secret] = await secretsTo(tess);
      expect([await readLink(world, secret!), await useLink(world, secret!)], what).toEqual(["reset_link_cancelled", "reset_link_cancelled"]);
      await finished(world, what);
    }
  });
});

describe("the limits (D-6, D-15; criterion 19a)", { timeout: 120_000 }, () => {
  it("Fourth in an hour: 3 messages and one entry naming the account, however many more are asked for; allowed again as the first is an hour old", async () => {
    const world = await worldOf("fourth");
    const tess = await personOf(world);
    const first = world.time.now + 2 * SECOND;
    for (let count = 0; count < 5; count += 1) {
      await ask(world, tess.email);
      await next(world);
    }
    expect(await messagesTo(tess.email)).toHaveLength(3);
    const entries = await entriesOf(world, "email_limit_reached");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ actor: { kind: "network" }, networkAddress: ADDRESS, subject: { id: tess.accountId, name: tess.name, email: tess.email }, detail: { limit: "account" } });
    expect(describeEntry(entries[0]!, (iso) => iso)).toEqual({ who: ADDRESS, what: "Message limit reached", detail: `Account: ${tess.name} (${tess.email}). 3 reset messages an hour to this account.` });
    // Another account has its own count and its own note (D-15).
    const otto = await personOf(world, "Otto Other");
    await rows(world, `INSERT INTO ${EMAIL_SENDS_TABLE} (at, kind, account_id) VALUES (?, 'reset', ?), (?, 'reset', ?), (?, 'reset', ?)`, ...[0, 1, 2].flatMap(() => [world.time.now, otto.accountId]));
    await ask(world, otto.email);
    await next(world);
    expect((await entriesOf(world, "email_limit_reached")).map((entry) => entry.subject?.id)).toEqual([tess.accountId, otto.accountId]);
    expect((await rows(world, `SELECT limit_key FROM ${EMAIL_LIMIT_NOTES_TABLE} ORDER BY noted_at`)).map((row) => row.limit_key)).toEqual([`account:${tess.accountId}`, `account:${otto.accountId}`]);

    // The first message 1 ms short of an hour old: still refused. At the hour: sent.
    for (const [age, messages] of [[HOUR - 1, 3], [HOUR, 4]] as const) {
      world.time.now = first + age - 2 * SECOND;
      await ask(world, tess.email);
      await next(world);
      expect(await messagesTo(tess.email), String(age)).toHaveLength(messages);
    }
    await finished(world);
  });

  it("Hundred in the hour: a due row is dropped, nothing is sent, and one entry says so; a notice's names its issuer", async () => {
    const world = await worldOf("hundred");
    const tess = await personOf(world);
    const fill = () => inObject(world, (instance) => void Array.from({ length: 100 }, () => instance.email.claim("test", null, world.time.now)));
    await fill();
    for (let count = 0; count < 2; count += 1) {
      await ask(world, tess.email);
      await next(world);
    }
    const entries = await entriesOf(world, "email_limit_reached");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ actor: { kind: "network" }, networkAddress: ADDRESS, subject: null, detail: { limit: "installation" } });
    expect(describeEntry(entries[0]!, (iso) => iso)).toEqual({ who: ADDRESS, what: "Message limit reached", detail: "100 messages an hour from this installation." });
    expect((await rows(world, `SELECT limit_key FROM ${EMAIL_LIMIT_NOTES_TABLE}`)).map((row) => row.limit_key)).toEqual(["installation"]);
    await finished(world);

    world.time.now += HOUR + MINUTE;
    await fill();
    await notice(world, tess.accountId);
    await next(world);
    const [, second] = await entriesOf(world, "email_limit_reached");
    expect(second).toMatchObject({ actor: { kind: "account", id: world.admin.accountId, name: "Ann Admin", email: world.admin.email }, networkAddress: null, detail: { limit: "installation", viaAdministration: true } });
    expect([await messagesTo(tess.email), await links(world), await lastFailure(world)]).toEqual([[], [], null]);
    await finished(world);
  });
});

describe("what the service answers (D-3, D-4)", { timeout: 120_000 }, () => {
  for (const status of [429, 503]) {
    it(`429 or 503 (${status}) twice, then 200: three tries at their times, each a new secret; one live link; one claim`, async () => {
      const world = await worldOf(`busy-${status}`);
      const tess = await personOf(world);
      await standInAnswers(tess.email, { status });
      await ask(world, tess.email);
      for (const [tries, wait] of [[1, 30 * SECOND], [2, 2 * MINUTE]] as const) {
        await next(world);
        expect(await dueIn(world), `after try ${tries}`).toBe(wait);
        expect(await waiting(world), `after try ${tries}`).toEqual([expect.objectContaining({ attempts: tries, claimed: 1, started_at: null, link_id: null, account_id: tess.accountId })]);
        expect([await messagesTo(tess.email), await links(world)].map((list) => list.length), `after try ${tries}`).toEqual([tries, 0]);
        expect((await lastFailure(world))!.failure).toEqual({ outcome: "refused", status });
      }
      expect(await entriesOf(world, "reset_link_emailed")).toEqual([]);
      await standInAnswers(tess.email, {});
      await next(world);
      const secrets = await secretsTo(tess);
      expect([secrets.length, new Set(secrets).size, (await sends(world)).length]).toEqual([3, 3, 1]);
      expect([await readLink(world, secrets[0]!), await readLink(world, secrets[1]!), await useLink(world, secrets[2]!)]).toEqual(["reset_link_unusable", "reset_link_unusable", "works"]);
      expect([await confirmations(world), await lastFailure(world)]).toEqual([[true], null]);
      await finished(world);
    });
  }

  it("429 three times: dropped at the third, its link withdrawn", async () => {
    const world = await worldOf("busy-thrice");
    const tess = await personOf(world);
    await standInAnswers(tess.email, { status: 429 });
    await ask(world, tess.email);
    for (let tries = 0; tries < 3; tries += 1) await next(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, await links(world), await entriesOf(world, "reset_link_emailed")]).toEqual([3, [], []]);
  });

  it("400; 502: the first is dropped with its link withdrawn; the second is not repeated, its link works and its entry says not confirmed", async () => {
    const world = await worldOf("refused");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    await standInAnswers(tess.email, { status: 400 });
    await standInAnswers(otto.email, { status: 502 });
    for (const { email } of [tess, otto]) await ask(world, email);
    await next(world);
    await finished(world);
    const [refused] = await secretsTo(tess);
    const [unconfirmed] = await secretsTo(otto);
    expect([await readLink(world, refused!), await useLink(world, unconfirmed!)]).toEqual(["reset_link_unusable", "works"]);
    const entries = await entriesOf(world, "reset_link_emailed");
    expect(entries.map((entry) => entry.subject?.id)).toEqual([otto.accountId]);
    expect(describeEntry(entries[0]!, () => "‹time›").detail).toBe(`Account: ${otto.name} (${otto.email}). Asked for on the sign-in page. Expires ‹time›. The email service did not confirm the message.`);
    expect([(await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length]).toEqual([1, 1]);
  });

  it("a send that throws is unconfirmed: not repeated, its link kept, and one log line says so", async () => {
    const world = await worldOf("throws");
    const tess = await personOf(world);
    await ask(world, tess.email);
    // The stand-in never receives it, so its link's secret is noted here, before the throw, for the console check.
    let noted = false;
    await inObject(world, (instance) =>
      once(instance.email, "deliver", () => (_details, message) => {
        noted = linkIn({ body: { text: message.text } }).secret.length > 0;
        return broken();
      }),
    );
    await next(world);
    await finished(world);
    expect(noted, "the link's secret is among the values never logged").toBe(true);
    expect([(await links(world)).length, await confirmations(world), (await lastFailure(world))?.failure]).toEqual([1, [false], { outcome: "unconfirmed" }]);
    expect(logged("email_row_failed")).toEqual([ROW_FAILED]);
  });

  it("the last failure follows the order the service answered in, at each answer's time; an ended send is recorded while a slow one runs", async () => {
    const world = await worldOf("order");
    const slow = await personOf(world, "Sly Slow");
    const fast = await personOf(world, "Fay Fast");
    for (const [slowStatus, fastStatus] of [[403, 200], [200, 403]] as const) {
      await standInAnswers(fast.email, { status: fastStatus });
      for (const { email } of [slow, fast]) await ask(world, email);
      const { end } = await held(world, slow, slowStatus);
      await expect.poll(async () => (await waiting(world)).length, { timeout: 10_000 }).toBe(1);
      world.time.now += 5 * SECOND;
      await end();
      const failure = await lastFailure(world);
      if (slowStatus === 403) expect(failure).toEqual({ at: new Date(world.time.now).toISOString(), failure: { outcome: "refused", status: 403 } });
      else expect(failure).toBeNull();
      await finished(world);
    }
  });
});

describe("which rows a run takes", { timeout: 120_000 }, () => {
  it("Two hundred rows with no account, one real, one notice: the notice and the real one go in the first run", async () => {
    const world = await worldOf("two-hundred");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    for (let count = 0; count < 200; count += 1) await written(world, `nobody-${crypto.randomUUID()}@elsewhere.test`);
    await ask(world, tess.email);
    await notice(world, otto.accountId);
    await next(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length]).toEqual([1, 1]);
    expect(await sends(world)).toEqual([{ kind: "reset_notice", account_id: otto.accountId }, { kind: "reset", account_id: tess.accountId }]);
  });

  it("A notice and a reset for one account: the notice, then the reset message in the next run, a second later", async () => {
    const world = await worldOf("notice-and-reset");
    const tess = await personOf(world);
    await ask(world, tess.email);
    await notice(world, tess.accountId);
    await next(world);
    expect(await dueIn(world)).toBe(SECOND);
    const expected = resetNoticeMessage({ installation: "Acme Security", sender: SENDER, recipient: tess.email, name: tess.name, administrator: "Ann Admin" });
    expect((await messagesTo(tess.email)).map((message) => message.body.text)).toEqual([expected.text]);
    expect(await entriesOf(world, "reset_link_emailed")).toEqual([]);
    await next(world);
    const received = await messagesTo(tess.email);
    expect(received).toHaveLength(2);
    expect(await readLink(world, linkIn(received[1]).secret)).toBe("works");
    await finished(world);
  });

  it("A row trying again, and a newer one: both due, 3 already claimed, one of them by the older row; the older is sent, with no limit entry", async () => {
    const world = await worldOf("older-claimed");
    const tess = await personOf(world);
    for (let count = 0; count < 2; count += 1) await inObject(world, (instance) => instance.email.claim("reset", tess.accountId, world.time.now));
    await standInAnswers(tess.email, { status: 503 });
    await ask(world, tess.email, "192.0.2.1");
    await next(world);
    expect(await sends(world)).toHaveLength(3);
    await standInAnswers(tess.email, {});
    // Written before the next try and due with it.
    await written(world, tess.email, 0, "192.0.2.2");
    world.time.now += 30 * SECOND;
    await run(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, (await sends(world)).length, await entriesOf(world, "email_limit_reached")]).toEqual([2, 3, []]);
    expect((await entriesOf(world, "reset_link_emailed")).map((entry) => entry.networkAddress)).toEqual(["192.0.2.1"]);
  });

  it("A newer request answered first: the older waits 30 seconds, the newer is accepted; one message more, and its link still works after 30 seconds", async () => {
    const world = await worldOf("newer-first");
    const tess = await personOf(world);
    await standInAnswers(tess.email, { status: 429 });
    await ask(world, tess.email);
    await next(world);
    await standInAnswers(tess.email, {});
    await ask(world, tess.email);
    expect(await dueIn(world)).toBe(2 * SECOND);
    await next(world);
    await finished(world);
    world.time.now += 30 * SECOND;
    await wake(world);
    await next(world);
    const secrets = await secretsTo(tess);
    expect(secrets).toHaveLength(2);
    expect(await useLink(world, secrets[1]!)).toBe("works");
  });

  it("An accepted message answers a request for the same email written before it was sent but not yet due: one message", async () => {
    const world = await worldOf("answered-not-due");
    const tess = await personOf(world);
    await written(world, tess.email);
    await written(world, tess.email, 1_500);
    await wake(world);
    await next(world);
    while ((await dueIn(world)) !== null) await next(world);
    await finished(world);
    expect(await messagesTo(tess.email)).toHaveLength(1);
  });

  it("a row of a kind this build does not know, with an account's id, is never sent, gets no link and sets no due time", async () => {
    const world = await worldOf("unknown-kind");
    const tess = await personOf(world);
    await rows(world, `INSERT INTO ${EMAIL_WAITING_TABLE} (kind, account_id, made_at, due_at) VALUES ('later_kind', ?, ?, ?)`, tess.accountId, world.time.now, world.time.now);
    await wake(world);
    await next(world);
    expect([await messagesTo(tess.email), await links(world), await sends(world), await dueIn(world)]).toEqual([[], [], [], null]);
    expect((await waiting(world)).map((row) => row.kind)).toEqual(["later_kind"]);
  });

  it("Six due rows: five accounts, then the sixth in the next run, with no other request", async () => {
    const world = await worldOf("six");
    const people = await Promise.all(Array.from({ length: 6 }, (_, index) => personOf(world, `Person${index} Six`)));
    for (const { email } of people) await written(world, email);
    await wake(world);
    await next(world);
    const received = () => Promise.all(people.map(async ({ email }) => (await messagesTo(email)).length));
    expect(await received()).toEqual([1, 1, 1, 1, 1, 0]);
    expect(await dueIn(world)).toBe(SECOND);
    await next(world);
    expect(await received()).toEqual([1, 1, 1, 1, 1, 1]);
    await finished(world);
  });

  it("A request made during the send is not answered by it, even after the clock was set back", async () => {
    const world = await worldOf("during-send");
    const tess = await personOf(world);
    await ask(world, tess.email);
    const { end } = await held(world, tess);
    world.time.now -= 10 * MINUTE;
    await written(world, tess.email);
    await standInAnswers(tess.email, {});
    await end();
    expect(await waiting(world)).toHaveLength(1);
    await next(world);
    expect(await messagesTo(tess.email)).toHaveLength(2);
    await finished(world);
  });

  it("A row trying again whose email now belongs to another account, or to none, is deleted; that account's own request is sent", async () => {
    const world = await worldOf("email-moved");
    const tess = await personOf(world);
    await standInAnswers(tess.email, { status: 429 });
    await ask(world, tess.email);
    await next(world);
    await rows(world, `UPDATE ${USERS_TABLE} SET email = ? WHERE id = ?`, `moved-${crypto.randomUUID()}@acme.test`, tess.accountId);
    const otto = await personOf(world, "Otto Other", tess.email);
    await standInAnswers(tess.email, {});
    await written(world, otto.email);
    world.time.now += 30 * SECOND;
    await run(world);
    await finished(world);
    expect((await sends(world)).map((row) => row.account_id)).toEqual([tess.accountId, otto.accountId]);
    expect((await entriesOf(world, "reset_link_emailed")).map((entry) => entry.subject?.id)).toEqual([otto.accountId]);
  });

  it("A due notice whose account is not active is deleted, and nothing is sent or counted", async () => {
    const world = await worldOf("notice-inactive");
    const tess = await personOf(world);
    await notice(world, tess.accountId);
    await rows(world, `UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, tess.accountId);
    await next(world);
    await finished(world);
    expect([await messagesTo(tess.email), await sends(world)]).toEqual([[], []]);
  });

  it("No due row: nothing is decrypted and no failure is recorded; the job waits for the row", async () => {
    const world = await worldOf("no-due");
    const tess = await personOf(world);
    await written(world, tess.email, 5 * MINUTE);
    await wake(world);
    await inObject(world, (instance) => void (instance.email.readDetails = broken));
    await next(world);
    expect([await dueIn(world), await lastFailure(world), logged("email_job_failed")]).toEqual([5 * MINUTE, null, []]);
  });

  it("Fifteen minutes: a row is dropped at that age, and not a millisecond before", async () => {
    for (const [age, messages] of [[15 * MINUTE - 1, 1], [15 * MINUTE, 0]] as const) {
      const world = await worldOf(`age-${messages}`);
      const tess = await personOf(world);
      await ask(world, tess.email);
      world.time.now += age;
      await run(world);
      await finished(world);
      expect(await messagesTo(tess.email), String(age)).toHaveLength(messages);
    }
  });
});

describe("the wake-up", { timeout: 120_000 }, () => {
  it("wake: now + 2 seconds, unless one is set still in the future and earlier; a past one and a later one are replaced", async () => {
    const world = await worldOf("wake");
    for (const [what, set, expected] of [
      ["none", null, 2 * SECOND],
      ["past", -1, 2 * SECOND],
      ["now", 0, 2 * SECOND],
      ["later", 2 * MINUTE, 2 * SECOND],
      ["earlier", SECOND, SECOND],
    ] as const) {
      await inObject(world, (instance) => (set === null ? instance["schedule"].cancel("email") : instance["schedule"].schedule("email", world.time.now + set)));
      await wake(world);
      expect(await dueIn(world), what).toBe(expected);
      expect(await inObject(world, (_instance, state) => state.storage.getAlarm()), `${what}: the alarm`).toBe(world.time.now + expected);
    }
    // The write is made before the first await, with the row's.
    expect(
      await inObject(world, async (instance) => {
        await instance["schedule"].cancel("email");
        const armed = instance.emailJob.wake();
        const set = instance["schedule"].entries().length;
        await armed;
        return set;
      }),
    ).toBe(1);
  });

  it("A new row while another waits 2 minutes for its next try: the new one is sent after 2 seconds, the other at its time", async () => {
    const world = await worldOf("wake-later");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    await standInAnswers(tess.email, { status: 503 });
    await ask(world, tess.email);
    await next(world);
    await next(world);
    expect(await dueIn(world)).toBe(2 * MINUTE);
    await ask(world, otto.email);
    expect(await dueIn(world)).toBe(2 * SECOND);
    await next(world);
    expect(await messagesTo(otto.email)).toHaveLength(1);
    expect(await dueIn(world)).toBe(2 * MINUTE - 2 * SECOND);
  });

  /** Asks for `email` from inside the object, as a request answered there at that moment would. */
  const askedInside = (instance: Installation, world: World, email: string) => {
    neverLogged.push(email);
    instance.email.addWaiting({ kind: "reset", email, address: ADDRESS }, world.time.now);
    return instance.emailJob.wake();
  };

  for (const [what, left, clockBack] of [
    ["no row left", false, false],
    ["a row left", true, false],
    ["no row left, the clock set back so that the wake-up equals the time that fired", false, true],
    ["a row left, the clock set back so", true, true],
  ] as const) {
    it(`Row written after the last step and before the kind is removed (${what}): the row is sent`, async () => {
      const world = await worldOf(`late-${left}-${clockBack}`);
      const tess = await personOf(world);
      const otto = await personOf(world, "Otto Other");
      await ask(world, tess.email);
      if (left) await written(world, otto.email, 10 * MINUTE);
      const late = await personOf(world, "Lara Late");
      const fired = world.time.now + 2 * SECOND;
      await inObject(world, (instance) => {
        const schedule = instance["schedule"];
        once(schedule, left ? "schedule" : "cancel", (original) => (async (...args: [string, number]) => {
          await (original as (...given: [string, number]) => Promise<void>)(...args);
          if (clockBack) world.time.now = fired - 2 * SECOND;
          await askedInside(instance, world, late.email);
        }) as never);
      });
      await next(world);
      const wait = await dueIn(world);
      expect(wait === 2 * SECOND || (clockBack && wait === 2 * SECOND + 1), "the wake-up is kept").toBe(true);
      await next(world);
      expect(await messagesTo(late.email)).toHaveLength(1);
    });
  }

  it("wake at each moment of a run: while the key is decrypted, during the sends and after the last answer, each new row is sent", async () => {
    const world = await worldOf("wake-moments");
    const tess = await personOf(world);
    const [early, middle, last] = [await personOf(world, "Ella Early"), await personOf(world, "Mia Middle"), await personOf(world, "Lea Last")];
    await ask(world, tess.email);
    await inObject(world, (instance) => {
      once(instance.email, "readDetails", (original) => async (key) => {
        await askedInside(instance, world, early.email);
        return original(key);
      });
      once(instance.email, "recordOutcome", (original) => (...args) => {
        original(...args);
        void askedInside(instance, world, last.email);
      });
    });
    const { end } = await held(world, tess);
    await ask(world, middle.email);
    await end();
    expect(await dueIn(world)).toBe(2 * SECOND);
    await next(world);
    for (const { email } of [tess, early, middle, last]) expect(await messagesTo(email)).toHaveLength(1);
    await finished(world);
  });

  it("The object's own alarm, on the real clock: six accounts asked for once are all sent to, five and then one, and the alarm is gone", { timeout: 60_000 }, async () => {
    const world = await worldOf("real-alarm");
    const people = await Promise.all(Array.from({ length: 6 }, (_, index) => personOf(world, `Person${index} Real`)));
    await inObject(world, ({ email }) => {
      email.outside = { ...email.outside, clock: { ...email.outside.clock, now: () => Date.now() } };
    });
    const asked = Date.now();
    world.time.now = asked;
    for (const { email } of people) await written(world, email);
    await wake(world);
    for (const { email } of people) {
      await messageArrived(email);
      expect(Date.now() - asked).toBeGreaterThanOrEqual(2 * SECOND);
    }
    await expect.poll(async () => [(await waiting(world)).length, await dueIn(world)], { timeout: 10_000 }).toEqual([0, null]);
    await expect.poll(() => inObject(world, (_instance, state) => state.storage.getAlarm()), { timeout: 10_000 }).toBeNull();
    for (const { email } of people) expect(await messagesTo(email)).toHaveLength(1);
    expect(await confirmations(world)).toEqual([true, true, true, true, true, true]);
    expect(await useLink(world, (await secretsTo(people[5]!))[0]!)).toBe("works");
  });
});

describe("the object stops (criterion 24)", { timeout: 120_000 }, () => {
  it("Restart before a send: the row is sent by the next run", async () => {
    const world = await worldOf("restart-before");
    const tess = await personOf(world);
    await ask(world, tess.email);
    await evictDurableObject(world.installed.stub);
    await setClock(world);
    await next(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, await confirmations(world)]).toEqual([1, [true]]);
  });

  it("Restart during a send: not repeated, its link works, and its entry says not confirmed, with the hour from its start", async () => {
    const world = await worldOf("restart-during");
    const tess = await personOf(world);
    await ask(world, tess.email);
    const { running } = await held(world, tess);
    const startedAt = world.time.now;
    await stopped(world, running);
    expect(await waiting(world)).toEqual([expect.objectContaining({ started_at: startedAt, account_id: tess.accountId, version: 2, link_id: expect.any(String) })]);
    world.time.now += 5 * SECOND;
    await run(world);
    await releaseHeld(tess.email);
    await finished(world);
    const secrets = await secretsTo(tess);
    expect(secrets).toHaveLength(1);
    const [entry, ...more] = await entriesOf(world, "reset_link_emailed");
    expect(more).toEqual([]);
    expect(entry).toMatchObject({ networkAddress: ADDRESS, subject: { id: tess.accountId }, detail: { expiresAt: new Date(startedAt + HOUR).toISOString(), confirmed: false } });
    expect((await lastFailure(world))!.failure).toEqual({ outcome: "unconfirmed" });
    expect(await useLink(world, secrets[0]!)).toBe("works");
  });

  it("stopped after step 1, with nothing started: the row waits as it was and is sent once by the next run", async () => {
    const world = await worldOf("stop-1");
    const tess = await personOf(world);
    await ask(world, tess.email);
    let reading = false;
    await inObject(world, (instance) => {
      instance.email.readDetails = () => ((reading = true), forever());
    });
    const running = next(world);
    await until(() => reading);
    await stopped(world, running);
    expect(await waiting(world)).toEqual([expect.objectContaining({ started_at: null, attempts: 0, claimed: 0 })]);
    await run(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, (await sends(world)).length, await confirmations(world)]).toEqual([1, 1, [true]]);
  });

  it("stopped after step 3, before the request left: counted as not confirmed and never sent", async () => {
    const world = await worldOf("stop-3");
    const tess = await personOf(world);
    await ask(world, tess.email);
    let sending = false;
    await inObject(world, (instance) => {
      instance.email.deliver = () => ((sending = true), forever());
    });
    const running = next(world);
    await until(() => sending);
    await stopped(world, running);
    await run(world);
    await finished(world);
    expect([await messagesTo(tess.email), (await sends(world)).length, await confirmations(world)]).toEqual([[], 1, [false]]);
  });

  it("stopped after one of two sends was recorded: that one stays accepted, the other is not confirmed, neither is repeated", async () => {
    const world = await worldOf("stop-5");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    for (const { email } of [tess, otto]) await ask(world, email);
    const { running } = await held(world, tess);
    await expect.poll(async () => (await waiting(world)).length, { timeout: 10_000 }).toBe(1);
    await stopped(world, running);
    await run(world);
    await finished(world);
    expect((await entriesOf(world, "reset_link_emailed")).map((entry) => [entry.subject?.id, (entry.detail as { confirmed: boolean }).confirmed])).toEqual([
      [otto.accountId, true],
      [tess.accountId, false],
    ]);
    expect([(await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length]).toEqual([1, 1]);
  });

  it("stopped after step 5, before step 6: the next run finds the rows that are left and sends nothing twice", async () => {
    const world = await worldOf("stop-6");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    await ask(world, tess.email);
    await written(world, otto.email, 10 * SECOND);
    let last = false;
    await inObject(world, (instance) => {
      instance.emailJob["next"] = () => ((last = true), forever());
    });
    const running = next(world);
    await until(() => last);
    await stopped(world, running);
    expect(await waiting(world)).toHaveLength(1);
    await run(world);
    expect(await dueIn(world)).toBe(10 * SECOND);
    await next(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length, await confirmations(world)]).toEqual([1, 1, [true, true]]);
  });

  it("Group changed during a send, then a restart: the row was started, so its link works and its entry says not confirmed; the new group gets no failure", async () => {
    const world = await worldOf("changed-restart");
    const tess = await personOf(world);
    await ask(world, tess.email);
    const { running } = await held(world, tess);
    await save(world, { version: 2, service: "resend", sender: "plans@acme.test" });
    expect(await waiting(world)).toHaveLength(1);
    await stopped(world, running);
    await run(world);
    await finished(world);
    const secrets = await secretsTo(tess);
    expect([secrets.length, await confirmations(world), await lastFailure(world)]).toEqual([1, [false], null]);
    expect(await useLink(world, secrets[0]!)).toBe("works");
  });

  it("a started row that cannot be recorded is dropped alone: the other cut-off row is recorded, and later runs go on", async () => {
    const world = await worldOf("unrecordable");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    for (const { email } of [tess, otto]) await standInAnswers(email, { hold: true });
    for (const { email } of [tess, otto]) await ask(world, email);
    const running = next(world);
    for (const { email } of [tess, otto]) await messageArrived(email);
    await stopped(world, running);
    await rows(world, `UPDATE ${EMAIL_WAITING_TABLE} SET account_id = 'no-account' WHERE account_id = ?`, tess.accountId);
    await run(world);
    await finished(world);
    expect((await entriesOf(world, "reset_link_emailed")).map((entry) => entry.subject?.id)).toEqual([otto.accountId]);
    expect(logged("email_row_failed")).toEqual([ROW_FAILED]);
  });
});

describe("the group and the key (D-12, D-13; criterion 24)", { timeout: 120_000 }, () => {
  const damaged = (world: World) =>
    inObject(world, (_instance, state) => {
      const { ciphertext } = state.storage.sql.exec<{ ciphertext: string }>(`SELECT ciphertext FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'email_service_key'`).one();
      const at = ciphertext.lastIndexOf(".") + 5;
      const changed = ciphertext.slice(0, at) + (ciphertext[at] === "A" ? "B" : "A") + ciphertext.slice(at + 1);
      state.storage.sql.exec(`UPDATE ${SETTINGS_SECRETS_TABLE} SET ciphertext = ? WHERE name = 'email_service_key'`, changed);
    });
  const objectKey = (deploymentKey: string | undefined) => (world: World) => inObject(world, (instance) => void (instance["env"] = { ...instance["env"], DEPLOYMENT_KEY: deploymentKey } as Env));
  const gone = (world: World) => rows(world, `DELETE FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'email_service_key'`);

  for (const [what, breakKey] of [
    ["env missing", objectKey(undefined)],
    ["env different", (world: World) => objectKey(newDeploymentKey())(world)],
    ["a damaged ciphertext", damaged],
    ["no saved key", gone],
  ] as const) {
    it(`Service key unreadable (${what}): tried every 60 seconds with no attempt counted, dropped at 15 minutes; the last failure says so`, async () => {
      const world = await worldOf(`key-${what.replaceAll(" ", "-")}`);
      const tess = await personOf(world);
      await breakKey(world);
      await ask(world, tess.email);
      const made = world.time.now;
      for (let count = 0; count < 15; count += 1) {
        await next(world);
        expect(await dueIn(world), `run ${count + 1}`).toBe(MINUTE);
        expect(await lastFailure(world), `run ${count + 1}`).toEqual({ at: new Date(world.time.now).toISOString(), failure: { outcome: "not_prepared" } });
      }
      expect(await waiting(world)).toEqual([expect.objectContaining({ attempts: 0, claimed: 0, started_at: null, made_at: made })]);
      await next(world);
      await finished(world);
      expect([await messagesTo(tess.email), await sends(world), (await lastFailure(world))!.failure]).toEqual([[], [], { outcome: "not_prepared" }]);
    });
  }

  it("Service key unreadable, only a row with an unknown email due: the row goes in one run, nothing is decrypted, no failure is recorded", async () => {
    const world = await worldOf("key-unknown-only");
    await objectKey(undefined)(world);
    await inObject(world, (instance) => void (instance.email.readDetails = broken));
    await ask(world, `nobody-${crypto.randomUUID()}@elsewhere.test`);
    await next(world);
    await finished(world);
    expect([await lastFailure(world), logged("email_job_failed")]).toEqual([null, []]);
  });

  it("Service key readable again: the waiting row is sent by the next try", async () => {
    const world = await worldOf("key-back");
    const tess = await personOf(world);
    const right = await inObject(world, (instance) => instance["env"].DEPLOYMENT_KEY ?? undefined);
    await objectKey(undefined)(world);
    await ask(world, tess.email);
    await next(world);
    await objectKey(right)(world);
    await next(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, await lastFailure(world)]).toEqual([1, null]);
  });

  it("Group changed, or email off, while waiting: reset rows not started are gone in the save's step, and nothing is sent once email works again; a save that changes nothing drops none", async () => {
    for (const [what, body] of [
      ["sender", { version: 2, service: "resend", sender: "plans@acme.test" }],
      ["off", { version: 2, service: "off" }],
    ] as const) {
      const world = await worldOf(`group-${what}`);
      const tess = await personOf(world);
      const otto = await personOf(world, "Otto Other");
      await standInAnswers(otto.email, { status: 429 });
      await ask(world, otto.email);
      await next(world);
      await ask(world, tess.email);
      await notice(world, tess.accountId);
      await save(world, { version: 2, service: "resend", sender: SENDER });
      expect(await waiting(world), "a row trying again, a new one and a notice").toHaveLength(3);
      await save(world, body);
      expect((await waiting(world)).map((row) => row.kind), what).toEqual(["reset_notice"]);
      if (what === "off") await save(world, { version: 3, service: "resend", sender: SENDER, key: madeKey() });
      await tested(world, what === "off" ? 4 : 3);
      await next(world);
      await finished(world, what);
      // The notice alone, which stays and goes out as email works again (D-13).
      expect([(await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length, await links(world)], what).toEqual([1, 1, []]);
    }
  });

  it("Address changed while waiting: the new address is in the link", async () => {
    const world = await worldOf("address-changed");
    const tess = await personOf(world);
    await ask(world, tess.email);
    await asAdmin(world, ROUTES.settingsInstallation.path, { version: 1, installationName: "Acme Security", publicAddress: "https://moved.acme.test" });
    await next(world);
    expect(linkIn((await messagesTo(tess.email))[0]).address).toBe("https://moved.acme.test");
  });

  for (const [what, body] of [
    ["another service", () => ({ version: 2, service: "postmark", sender: SENDER, key: madeKey() })],
    ["off", () => ({ version: 2, service: "off" })],
  ] as const) {
    it(`Group changed while the key is decrypted (${what}): nothing claimed or sent with either set of details`, async () => {
      const world = await worldOf(`decrypting-${what.replace(" ", "-")}`);
      const tess = await personOf(world);
      await ask(world, tess.email);
      let [read, changed] = [false, false];
      await inObject(world, (instance) =>
        once(instance.email, "readDetails", (original) => async (key) => {
          const details = await original(key);
          read = true;
          while (!changed) await pause();
          return details;
        }),
      );
      const running = next(world);
      await until(() => read);
      await save(world, body());
      // A request and a notice written meanwhile, and due: the details read before are not for them either.
      await written(world, tess.email, -2 * SECOND);
      changed = true;
      await running;
      expect([await sends(world), await links(world), await messagesTo(tess.email), await lastFailure(world)]).toEqual([[], [], [], null]);
      expect(await dueIn(world)).toBe(SECOND);
      await next(world);
      await finished(world);
      expect(await messagesTo(tess.email)).toEqual([]);
    });
  }

  it("Group changed during a send, then 429: the reset row is not tried again; an owner's notice is, once email works again", async () => {
    const world = await worldOf("changed-429");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    for (const { email } of [tess, otto]) await standInAnswers(email, { hold: true, status: 429 });
    await ask(world, tess.email);
    await notice(world, otto.accountId);
    const running = next(world);
    for (const { email } of [tess, otto]) await messageArrived(email);
    await save(world, { version: 2, service: "resend", sender: "plans@acme.test" });
    for (const { email } of [tess, otto]) await releaseHeld(email);
    await running;
    expect((await waiting(world)).map((row) => [row.kind, row.attempts])).toEqual([["reset_notice", 1]]);
    expect([await links(world), await lastFailure(world)]).toEqual([[], null]);
    await tested(world, 3);
    await standInAnswers(otto.email, {});
    await next(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length, (await sends(world)).length]).toEqual([1, 2, 2]);
  });

  it("A notice waiting, email not working: one run a minute for 5 minutes, nothing sent, nothing decrypted, no false last failure", async () => {
    const world = await worldOf("notice-waits");
    const tess = await personOf(world);
    await notice(world, tess.accountId);
    await save(world, { version: 2, service: "resend", sender: "plans@acme.test" });
    await inObject(world, (instance) => void (instance.email.readDetails = broken));
    for (let count = 0; count < 5; count += 1) {
      await next(world);
      expect(await dueIn(world), `run ${count + 1}`).toBe(MINUTE);
    }
    expect([await messagesTo(tess.email), (await waiting(world)).map((row) => row.attempts), await lastFailure(world), logged("email_job_failed")]).toEqual([[], [0], null, []]);
  });
});

describe("unexpected errors", { timeout: 120_000 }, () => {
  it("One row of two throws, in step 3 or step 5: that row is dropped, the other is sent and recorded", async () => {
    for (const [what, status, breakRow, linksLeft, messages] of [
      // In step 3 its claim and link roll back with it; in step 5 its link goes only when nothing was sent.
      ["step 3", 200, (instance: Installation) => once(instance.resetLinks, "issueByEmail", (original) => (...args) => (original(...args), broken())), 1, 0],
      ["step 5, accepted", 200, (instance: Installation) => once(instance.resetLinks, "acceptedByEmail", () => broken), 2, 1],
      ["step 5, refused", 503, (instance: Installation) => once(instance.resetLinks, "isLive", () => broken), 1, 1],
    ] as const) {
      const world = await worldOf(`row-throws-${what.replace(/\W+/g, "-")}`);
      const tess = await personOf(world);
      const otto = await personOf(world, "Otto Other");
      await standInAnswers(tess.email, { status });
      for (const { email } of [tess, otto]) await ask(world, email);
      // Otto's answer comes after Tess's, so the fault is hers.
      if (what !== "step 3") await standInAnswers(otto.email, { hold: true });
      await inObject(world, breakRow);
      lines = [];
      const running = next(world);
      if (what !== "step 3") {
        await messageArrived(otto.email);
        await expect.poll(async () => (await waiting(world)).length, { timeout: 10_000 }).toBe(1);
        await releaseHeld(otto.email);
      }
      await running;
      await finished(world, what);
      expect(logged("email_row_failed"), what).toEqual([ROW_FAILED]);
      expect(logged("email_job_failed"), what).toEqual([]);
      expect((await entriesOf(world, "reset_link_emailed")).map((entry) => entry.subject?.id), what).toEqual([otto.accountId]);
      expect([(await links(world)).length, (await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length, (await sends(world)).length], what).toEqual([linksLeft, messages, 1, messages + 1]);
    }
  });

  it("An error outside any row's step, in step 1, 2 or 6: one log line, tried again after 60 seconds, and no row stalls or is sent twice", async () => {
    for (const [what, breakStep] of [
      ["step 1", (instance: Installation) => once(instance.email, "dropAged", () => broken)],
      ["step 2", (instance: Installation) => once(instance.email, "readDetails", () => async () => broken())],
      ["step 2, before its await", (instance: Installation) => once(instance.email, "readDetails", () => broken)],
      ["step 3", (instance: Installation) => once(instance.email, "dueWaiting", () => broken)],
      ["step 6", (instance: Installation) => once(instance.email, "nextWaitingDue", () => broken)],
      ["step 6's write", (instance: Installation) => once(instance["schedule"], "schedule", () => broken)],
    ] as const) {
      const world = await worldOf(`run-throws-${what.replace(/\W+/g, "-")}`);
      const tess = await personOf(world);
      const otto = await personOf(world, "Otto Other");
      await ask(world, tess.email);
      await written(world, otto.email, 10 * SECOND);
      await inObject(world, breakStep);
      lines = [];
      await next(world);
      expect(logged("email_job_failed"), what).toEqual([JOB_FAILED]);
      expect(await dueIn(world), what).toBe(MINUTE);
      await next(world);
      await finished(world, what);
      expect([(await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length], what).toEqual([1, 1]);
    }
  });

  it("A row that cannot even be dropped after its send: the other send is waited for and recorded, and the next run ends the row as not confirmed", async () => {
    const world = await worldOf("drop-throws");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    await standInAnswers(otto.email, { hold: true });
    for (const { email } of [tess, otto]) await ask(world, email);
    await inObject(world, (instance) => {
      once(instance.resetLinks, "acceptedByEmail", () => broken);
      once(instance.email, "dropWaiting", () => broken);
    });
    let done = false;
    const running = next(world).finally(() => (done = true));
    await messageArrived(otto.email);
    await expect.poll(() => logged("email_row_failed").length, { timeout: 10_000 }).toBe(1);
    expect(done, "the run waits for the other send").toBe(false);
    await releaseHeld(otto.email);
    await running;
    expect([await dueIn(world), logged("email_job_failed")]).toEqual([MINUTE, [JOB_FAILED]]);
    await next(world);
    await finished(world);
    expect((await entriesOf(world, "reset_link_emailed")).map((entry) => [entry.subject?.id, (entry.detail as { confirmed: boolean }).confirmed])).toEqual([
      [otto.accountId, true],
      [tess.accountId, false],
    ]);
    expect([(await messagesTo(tess.email)).length, (await messagesTo(otto.email)).length]).toEqual([1, 1]);
  });
});

describe("the rules around the job", { timeout: 120_000 }, () => {
  it("the deployment key is read from env in two places only: the Worker's handlers, and the function Installation gives the job (D-4)", () => {
    const sources = import.meta.glob<string>(["../server/**/*.ts"], { query: "?raw", import: "default", eager: true });
    const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const named = Object.entries(sources).flatMap(([file, text]) => [...code(text).matchAll(/.*\bDEPLOYMENT_KEY\b.*/g)].map((line) => `${file.replace("../server/", "")}: ${line[0].trim()}`));
    expect(named.sort()).toEqual([
      "api/handlers.ts: const key = env.DEPLOYMENT_KEY;",
      "env.ts: DEPLOYMENT_KEY?: string | null;",
      "installation/Installation.ts: this.emailJob = new EmailJob(ctx.storage, this.schedule, this.email, this.resetLinks, this.settings, this.activityLog, () => this.env.DEPLOYMENT_KEY);",
    ]);
    // Nor through `env` as a whole: the object's own `env` is named on that one line alone.
    const objectFiles = Object.entries(sources).filter(([file]) => /^\.\.\/server\/(installation|objects)\//.test(file));
    expect(objectFiles.length).toBeGreaterThan(10);
    const envLines = objectFiles.flatMap(([file, text]) => [...code(text).matchAll(/.*\bthis\.env\b.*/g)].map((line) => `${file.replace("../server/", "")}: ${line[0].trim()}`));
    expect(envLines).toEqual([named.find((line) => line.startsWith("installation/Installation.ts"))]);
  });

  it("the deployment key is read once in each run that needs it", async () => {
    const world = await worldOf("key-once");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    let read = 0;
    await inObject(world, (instance) => {
      const given = instance["env"];
      instance["env"] = { ...given, get DEPLOYMENT_KEY() {
        read += 1;
        return given.DEPLOYMENT_KEY;
      } } as Env;
    });
    for (const { email } of [tess, otto]) await ask(world, email);
    await next(world);
    expect(read).toBe(1);
    await finished(world);
  });

  it("a network address acts only in a reset message's entry and a limit's, and only when it is given", async () => {
    const world = await worldOf("network-actor");
    const network = { kind: "network" } as const;
    const detail = { expiresAt: new Date(0).toISOString(), confirmed: true };
    const answers = await inObject(world, (instance) =>
      (
        [
          { kind: "reset_link_emailed", actor: network, networkAddress: ADDRESS, detail },
          { kind: "reset_link_emailed", actor: network, networkAddress: "unknown", detail },
          { kind: "email_limit_reached", actor: network, networkAddress: ADDRESS, detail: { limit: "account" } },
          { kind: "reset_link_emailed", actor: network, detail },
          { kind: "reset_link_emailed", actor: network, networkAddress: null, detail },
          { kind: "signed_out", actor: network, networkAddress: ADDRESS, detail: {} },
          { kind: "reset_link_issued", actor: network, networkAddress: ADDRESS, detail: { expiresAt: detail.expiresAt } },
        ] as const
      ).map((entry) => {
        try {
          return typeof instance.activityLog.append(entry, 1_000);
        } catch (error) {
          return (error as Error).message;
        }
      }),
    );
    const refused = "The activity entry was refused: its actor is not allowed.";
    expect(answers).toEqual(["number", "number", "number", refused, refused, refused, refused]);
  });

  it("the settings read answers nothing of a waiting row, and a waiting row holds no link or secret", async () => {
    const world = await worldOf("columns");
    const tess = await personOf(world);
    await ask(world, tess.email);
    const columns = await rows(world, `SELECT name FROM pragma_table_info('${EMAIL_WAITING_TABLE}')`);
    expect(columns.map((column) => column.name)).toEqual([
      ...["id", "kind", "email", "account_id", "issuer_id", "issuer_name", "address", "made_at", "due_at"],
      ...["attempts", "claimed", "started_at", "link_id", "version"],
    ]);
    const response = await get(world.installed.env, ROUTES.settings.path, { cookies: world.admin.cookies });
    const text = await response.text();
    expect(response.status, "the settings read").toBe(200);
    expect(settingsReadReply.safeParse(JSON.parse(text)).success, "the settings read answers its declared reply").toBe(true);
    expect(text.includes(tess.email), "the settings read holds a typed email").toBe(false);
  });
});
