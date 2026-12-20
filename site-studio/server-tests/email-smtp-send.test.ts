import { env as testEnv } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
// First, as the Worker loads it: the stores import each other, and one of them loaded first would find the gate's
// input not made yet.
import "../server/index";
import { ROUTES } from "../shared/routes";
import { settingsEmailTestReply, settingsReadReply, type EmailGroup, type SettingsEmailTestReply } from "../shared/settings";
import { invitationEmailReply } from "../shared/invitation";
import { invitationMessage, resetMessage, resetNoticeMessage, testMessage } from "../server/email/messages";
import { mimeMessage } from "../server/email/mime";
import { cleanedWords, hiddenPassword, REAL_OUTSIDE, type EmailMessage, type Outside } from "../server/email/sender";
import type { Env } from "../server/env";
import { EMAIL_SENDS_TABLE, EMAIL_SETTINGS_TABLE, EMAIL_SMTP_TABLE, EMAIL_WAITING_TABLE } from "../server/installation/emailStore";
import { PASSWORD_RESETS_TABLE } from "../server/installation/resetLinkStore";
import { SETTINGS_TABLE } from "../server/installation/setupStore";
import {
  asAdmin,
  asked,
  captureConsole,
  dueIn,
  entriesOf,
  finished,
  forgot,
  HOUR,
  inObject,
  issued,
  logged,
  madeEmail,
  MINUTE,
  neverLogged,
  next,
  ok,
  personOf,
  readLink,
  rows,
  SECOND,
  SENDER,
  setClock,
  useLink,
  waiting,
  type Person,
  type World,
} from "./forgot-helpers";
import { rawObjectCall } from "./helpers";
import { gateAdministrator, get, post, readSession, refusalOf } from "./signin-helpers";
import { behaviour, listen, receivedBy, release, sessionsOf, setRules, until, type Received, type Rules } from "./smtp-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Sending by SMTP (story 1.18, spec 3; D-9, D-10, D-11, D-25): every message of story 1.17 through the saved
// mail server, with its failures named, stored and, where safe, tried again. Owns criteria 9 and 18. Each row
// of the spec's matrix has a test whose name starts with the row's scenario, through the real routes and the
// real job.
//
// - Every connection goes to the throwaway mail server on this machine (smtp-stand-in.mjs), to a listener of
//   the test's own, over the runtime's own sockets.
// - Time is the object's email clock, set two hours ahead and moved by the test (forgot-helpers.ts). The
//   conversation's limits are the real ones unless a test shortens one.
// - User names, passwords, keys and recipients are made at run time and never printed: a check that could meet
//   one compares booleans. The console is captured, and no line may hold one.

captureConsole();

const FORMS = ["tls", "starttls"] as const;
type Form = (typeof FORMS)[number];
const LIMIT = { timeout: 180_000 };
const SIGN_IN_REFUSED = { outcome: "refused", status: 535, signIn: true };
const LOST_SECURING = { outcome: "connection_lost", step: "secure" };

const base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const fromBase64 = (text: string) => new TextDecoder().decode(Uint8Array.from(atob(text), (character) => character.charCodeAt(0)));

/** An installation that sends by a listener of its own, its settings at version 2. */
interface SmtpWorld extends World {
  form: Form;
  port: number;
  user: string;
  password: string;
}

/** What a save sends for the world's mail server, without the password. */
const detailsOf = ({ form, port, user }: SmtpWorld) => ({ service: "smtp", sender: SENDER, host: "localhost", port, encryption: form, user });
const save = (world: World, body: Record<string, unknown>) => asAdmin(world, ROUTES.settingsEmail.path, body);

/** Keeps a password, its user name and the forms they are sent in out of every console line. */
function guarded(user: string, password: string): void {
  neverLogged.push(user, password, base64(user), base64(password), base64(`\0${user}\0${password}`));
}

async function smtpWorld(name: string, form: Form = "tls", state: "working" | "saved" = "working"): Promise<SmtpWorld> {
  const admin = await gateAdministrator(`smtp-send:${name}:${form}`, undefined, { email: madeEmail("ann"), name: "Ann Admin" });
  const user = `mailer-${crypto.randomUUID()}`;
  const password = `pass ${crypto.randomUUID()}`;
  guarded(user, password);
  const world: SmtpWorld = { admin, installed: { ...admin.installed }, time: { now: Date.now() + 2 * HOUR }, form, port: await listen(form), user, password };
  await setClock(world);
  await save(world, { version: 1, ...detailsOf(world), password });
  if (state === "working") await tested(world);
  return world;
}

type Tested = { code: string } | (SettingsEmailTestReply & { code: null; text: string });

/** The test message through its route. */
async function test(world: World, version = 2, env: Env = world.installed.env): Promise<Tested> {
  const response = await post(env, ROUTES.settingsEmailTest.path, { accountId: world.admin.accountId, version }, { cookies: world.admin.cookies });
  if (response.status !== 200) return { code: (await refusalOf(response, [])).code };
  const text = await response.text();
  const reply = JSON.parse(text) as SettingsEmailTestReply;
  expect(settingsEmailTestReply.safeParse(reply).success, "the reply is the declared one").toBe(true);
  return { ...reply, code: null, text };
}

async function testOk(world: World, version = 2): Promise<SettingsEmailTestReply & { text: string }> {
  const reply = await test(world, version);
  if (reply.code !== null) throw new Error(`The test message was refused: ${reply.code}.`);
  return reply;
}

/** Sends the test message and expects that it makes email work. */
async function tested(world: World, version = 2): Promise<void> {
  const reply = await testOk(world, version);
  expect([reply.outcome, reply.email?.working]).toEqual(["accepted", true]);
}

const facts = ({ outcome, status, step }: SettingsEmailTestReply) => ({ outcome, status, step });

async function group(world: World): Promise<EmailGroup> {
  const response = await get(world.installed.env, ROUTES.settings.path, { cookies: world.admin.cookies });
  expect(response.status).toBe(200);
  const reply = settingsReadReply.safeParse(await response.json());
  expect(reply.success, "the read is the declared one").toBe(true);
  return reply.data!.email;
}
const failureOf = async (world: World) => (await group(world)).lastFailure?.failure ?? null;
const resetOffered = async (world: World) => ((await (await readSession(world.installed.env)).json()) as { passwordResetByEmail: boolean }).passwordResetByEmail;

const sends = async (world: World) => (await rows(world, `SELECT kind FROM ${EMAIL_SENDS_TABLE} ORDER BY id`)).map(({ kind }) => kind);
const resetsCounted = async (world: World) => (await sends(world)).filter((kind) => kind === "reset").length;
const links = (world: World) => rows(world, `SELECT link_id FROM ${PASSWORD_RESETS_TABLE} WHERE source = 'email'`);
const confirmations = async (world: World) => (await entriesOf(world, "reset_link_emailed")).map((entry) => (entry.detail as { confirmed: boolean }).confirmed);
const nothingWaits = (world: World) => rows(world, `DELETE FROM ${EMAIL_WAITING_TABLE}`);

/** An invitation made through its route. */
async function invited(world: World) {
  const email = madeEmail("robin");
  const response = await post(world.installed.env, ROUTES.invite.path, { accountId: world.admin.accountId, email, name: "Robin New", role: "standard" }, { cookies: world.admin.cookies });
  await ok(response.clone(), "the invitation");
  const { link, expiresAt } = (await response.json()) as { link: string; expiresAt: string };
  const secret = link.slice(link.indexOf("#") + 1);
  neverLogged.push(secret);
  return { email, link, secret, expiresAt };
}

/** "Email it": the reply, or the refusal's code. */
async function emailIt(world: World, secret: string): Promise<Record<string, unknown>> {
  const response = await post(world.installed.env, ROUTES.invitationEmail.path, { accountId: world.admin.accountId, secret }, { cookies: world.admin.cookies });
  if (response.status !== 200) return { code: (await refusalOf(response, [])).code };
  const reply = (await response.json()) as Record<string, unknown>;
  expect(invitationEmailReply.safeParse(reply).success, "the reply is the declared one").toBe(true);
  return reply;
}

/** Gives the object another way to connect, or other time limits, until `restored`. */
const withOutside = (world: World, parts: { connect?: Outside["connect"]; timer?: Outside["clock"]["timer"] }) =>
  inObject(world, ({ email }) => {
    const { connect = email.outside.connect, timer = email.outside.clock.timer } = parts;
    email.outside = { ...email.outside, connect, clock: { ...email.outside.clock, timer } };
  });
const restored = (world: World) => withOutside(world, { connect: REAL_OUTSIDE.connect, timer: REAL_OUTSIDE.clock.timer });
/** Every connection goes to these ports of this machine in turn, the last one kept, whatever port is saved. Answers how many were made. */
async function through(world: World, ...ports: number[]): Promise<() => number> {
  let made = 0;
  await withOutside(world, {
    connect: (_address, options) => REAL_OUTSIDE.connect({ hostname: "localhost", port: ports[Math.min(made++, ports.length - 1)]! }, options),
  });
  return () => made;
}
/** One of the conversation's limits cut short. */
const shortened = (world: World, limit: number, to: number) => withOutside(world, { timer: (ms, run) => REAL_OUTSIDE.clock.timer(ms === limit ? to : ms, run) });

/** Waits until `count` connections of a listener are at `step`. */
const waitingAt = (port: number, step: string, count = 1) =>
  until(`the server waits at ${step}`, async () => (await sessionsOf(port)).filter((session) => session.waiting === step).length === count);

/** The text of a received message's body, decoded. */
function textOf(received: Received | undefined): string {
  if (!received) throw new Error("No message was received.");
  const mail = fromBase64(received.data);
  return fromBase64(mail.slice(mail.indexOf("\r\n\r\n") + 4).replaceAll("\r\n", "")).replaceAll("\r\n", "\n");
}

/** The link of `kind` in a received message, kept out of every failure and log. */
function linkIn(received: Received | undefined, kind: "reset" | "invite"): { address: string; secret: string } {
  const found = new RegExp(`^(\\S*)/${kind}#(\\S+)$`, "m").exec(textOf(received));
  if (!found) throw new Error("The message holds no link.");
  neverLogged.push(found[2]!);
  return { address: found[1]!, secret: found[2]! };
}
const secretsTo = async (person: { email: string }) => (await receivedBy(person.email)).map((one) => linkIn(one, "reset").secret);

/** Expects that `received` is `message` byte for byte, encrypted, signed in with the saved details, and from the sender. */
function expectWhole(world: SmtpWorld, received: Received | undefined, message: EmailMessage, what: string): void {
  expect([received?.encrypted, received?.from], what).toEqual([true, `MAIL FROM:<${SENDER}>`]);
  expect(received!.signIn?.user === world.user && received!.signIn.password === world.password, `${what}: signed in with the saved details`).toBe(true);
  const text = fromBase64(received!.data);
  const date = Date.parse(/^Date: (.+)\r$/m.exec(text)![1]!);
  const random = /^Message-ID: <([^@]+)@/m.exec(text)![1]!;
  expect(text === mimeMessage(message, { date, random }), `${what}: the message is whole`).toBe(true);
}

/** The installation's name and public address, as stored. */
async function stored(world: World) {
  const [row] = await rows(world, `SELECT installation_name, public_address FROM ${SETTINGS_TABLE} WHERE id = 1`);
  return { installation: String(row!.installation_name), address: String(row!.public_address) };
}

/** Stops the object as another release's call does, and starts it again on the test's clock. */
async function stopped(world: World): Promise<void> {
  await expect(rawObjectCall(world.installed.stub, "setupState", "0.0.0-another-release")).rejects.toThrow();
  world.installed.stub = testEnv.INSTALLATION.get(world.installed.stub.id);
  await setClock(world);
}

interface Case {
  what: string;
  /** Makes the next send end so. */
  make: (world: SmtpWorld) => Promise<unknown>;
  outcome: string;
  step?: string;
  status?: number;
  later: boolean;
}

const onRules = (rules: Rules) => (world: SmtpWorld) => setRules(world.port, rules);
const never = new Promise<never>(() => {});

/** Every way a send ends with nothing sent; the one that stops email comes last. */
const nothingSent = (form: Form): Case[] => [
  { what: "nothing listening", make: (world) => through(world, 1), outcome: "not_reached", later: true },
  { what: "an untrusted certificate", make: async (world) => through(world, await listen(form, {}, "untrusted")), outcome: "secure_failed", later: false },
  ...(form === "starttls"
    ? [
        { what: "no STARTTLS", make: onRules({ ehlo: { reply: "250 mail.test\r\n" } }), outcome: "no_secure", later: false },
        { what: "454 to STARTTLS", make: onRules({ starttls: { reply: "454 later\r\n" } }), outcome: "no_secure", later: true },
        { what: "421 to STARTTLS", make: onRules({ starttls: { reply: "421 closing\r\n" } }), outcome: "no_secure", later: true },
        { what: "554 to STARTTLS", make: onRules({ starttls: { reply: "554 no\r\n" } }), outcome: "no_secure", later: false },
      ]
    : []),
  { what: "no sign-in offered", make: onRules({ ehloSecure: { reply: "250 mail.test\r\n" } }), outcome: "sign_in_not_offered", later: false },
  { what: "no SMTP", make: onRules({ mail: { reply: "hello\r\n" } }), outcome: "not_smtp", later: false },
  { what: "dropped while securing", make: onRules({ secured: { close: true } }), outcome: "connection_lost", step: "secure", later: true },
  { what: "cut off before the message", make: onRules({ mail: { close: true } }), outcome: "connection_lost", later: true },
  {
    what: "silent at the sign-in",
    make: async (world) => (await shortened(world, 30_000, 1_500), await setRules(world.port, { auth: { hang: true } })),
    outcome: "timed_out",
    step: "reply",
    later: false,
  },
  { what: "cut off at the sign-in", make: onRules({ auth: { reset: true } }), outcome: "connection_lost", later: false },
  {
    what: "silent while connecting",
    make: async (world) => {
      await shortened(world, 10_000, 100);
      await withOutside(world, { connect: () => ({ opened: never, closed: never, close: () => never }) as unknown as Socket });
    },
    outcome: "timed_out",
    step: "connect",
    later: true,
  },
  {
    what: "silent during encryption",
    make: async (world) => (await shortened(world, 10_000, 1_500), await setRules(world.port, { secure: { hang: true } })),
    outcome: "timed_out",
    step: "secure",
    later: true,
  },
  {
    what: "silent before the message",
    make: async (world) => (await shortened(world, 30_000, 1_500), await setRules(world.port, { data: { hang: true } })),
    outcome: "timed_out",
    step: "reply",
    later: true,
  },
  {
    what: "too slow in all",
    make: async (world) => (await shortened(world, 50_000, 2_500), await setRules(world.port, { mail: { hang: true } })),
    outcome: "timed_out",
    step: "whole",
    later: true,
  },
  { what: "421 at the greeting", make: onRules({ greeting: { reply: "421 busy\r\n" } }), outcome: "refused", step: "greeting", status: 421, later: true },
  { what: "451 at the recipient", make: onRules({ rcpt: { reply: "451 later\r\n" } }), outcome: "refused", step: "recipient", status: 451, later: true },
  { what: "454 at the sign-in", make: onRules({ auth: { reply: "454 later\r\n" } }), outcome: "refused", step: "sign_in", status: 454, later: true },
  { what: "503 at the sender", make: onRules({ mail: { reply: "503 no\r\n" } }), outcome: "refused", step: "sender", status: 503, later: false },
  { what: "552 after the message", make: onRules({ message: { reply: "552 full\r\n" } }), outcome: "refused", step: "message", status: 552, later: false },
  { what: "535 at the sign-in", make: onRules({ auth: { reply: "535 no\r\n" } }), outcome: "refused", step: "sign_in", status: 535, later: false },
];

/** The failure Settings shows for a case. */
const failureFor = ({ outcome, step, status }: Case) =>
  outcome === "refused" ? { outcome, status, ...(step === "sign_in" ? { signIn: true } : {}) } : step === undefined ? { outcome } : { outcome, step };

const usual = async (world: SmtpWorld) => {
  await restored(world);
  await setRules(world.port, {});
};

describe("Each kind (criterion 18)", LIMIT, () => {
  it.each(FORMS)("%s: Each kind arrives whole, from the sender, to the stored address, counted once; the links work", async (form) => {
    const world = await smtpWorld("kinds", form);
    const { installation, address } = await stored(world);
    const parties = { installation, sender: SENDER };

    // The job's clock is two hours ahead, so a message it counts drops those counted on the real one before it.
    expect(await sends(world)).toEqual(["test"]);
    const toAnn = await receivedBy(world.admin.email);
    expect(toAnn).toHaveLength(1);
    expectWhole(world, toAnn[0], testMessage({ ...parties, recipient: world.admin.email, administrator: "Ann Admin" }), "the test");

    const tess = await personOf(world);
    await asked(world, tess.email.toUpperCase());
    await next(world);
    const [reset, ...more] = await receivedBy(tess.email);
    expect(more).toHaveLength(0);
    const { address: linked, secret } = linkIn(reset, "reset");
    expect(linked).toBe(address);
    expectWhole(world, reset, resetMessage({ ...parties, recipient: tess.email, name: tess.name, link: `${address}/reset#${secret}` }), "the reset");
    expect([await confirmations(world), await useLink(world, secret)]).toEqual([[true], "works"]);
    await finished(world);

    expect(await sends(world)).toEqual(["reset"]);

    const robin = await invited(world);
    expect(await emailIt(world, robin.secret)).toEqual({ outcome: "accepted", status: 250, recipient: robin.email });
    expect(await sends(world)).toEqual(["reset", "invitation"]);
    const [invitation] = await receivedBy(robin.email);
    expect(linkIn(invitation, "invite").secret === robin.secret, "the invitation's own link").toBe(true);
    expectWhole(
      world,
      invitation,
      invitationMessage({ ...parties, recipient: robin.email, name: "Robin New", inviter: "Ann Admin", link: robin.link, expiresAt: Date.parse(robin.expiresAt) }),
      "the invitation",
    );

    await issued(world, tess);
    await next(world);
    expect(await sends(world)).toEqual(["reset", "reset_notice"]);
    expectWhole(world, (await receivedBy(tess.email))[1], resetNoticeMessage({ ...parties, recipient: tess.email, name: tess.name, administrator: "Ann Admin" }), "the notice");
    await finished(world);
    expect(await entriesOf(world, "reset_notice_not_sent")).toEqual([]);

    expect([await failureOf(world), logged("email_not_accepted")]).toEqual([null, []]);
  });
});

describe("Working", LIMIT, () => {
  it("Working: a test accepted by SMTP makes email work; a change of any detail ends it", async () => {
    const world = await smtpWorld("working", "tls", "saved");
    expect([(await group(world)).working, await resetOffered(world)]).toEqual([false, false]);
    const reply = await testOk(world);
    expect([facts(reply), reply.words, reply.recipient === world.admin.email]).toEqual([{ outcome: "accepted", status: 250, step: null }, null, true]);
    expect([reply.email, (await group(world)).working, await resetOffered(world)]).toEqual([await group(world), true, true]);

    const other = await listen("starttls");
    let version = 2;
    let body: Record<string, unknown> = detailsOf(world);
    for (const [what, change] of [
      ["the sender", { sender: "plans@acme.test" }],
      ["the host", { host: "127.0.0.1", password: world.password }],
      ["the port and the encryption", { port: other, encryption: "starttls", password: world.password }],
      ["the user name", { user: `other-${crypto.randomUUID()}`, password: world.password }],
      ["the password", { password: `pass ${crypto.randomUUID()}` }],
    ] as const) {
      const { password: _before, ...kept } = body;
      body = { ...kept, ...change };
      guarded(String(body.user), String(body.password ?? world.password));
      await save(world, { version, ...body });
      version += 1;
      expect([(await group(world)).working, await resetOffered(world)], what).toEqual([false, false]);
      await tested(world, version);
    }
    // The form of encryption alone, which leaves a listener of the other form: not working, and the test says why.
    const { password: _last, ...kept } = body;
    await save(world, { version, ...kept, encryption: "tls" });
    expect((await group(world)).working).toBe(false);
    expect(facts(await testOk(world, version + 1))).toEqual({ outcome: "secure_failed", status: null, step: null });
  });
});

describe("Refused at each step, with its reply (criterion 9)", LIMIT, () => {
  it.each(FORMS)("%s: the test shows the number, the step and the words; the invitation only the number; Settings the reason; one log line each", async (form) => {
    const world = await smtpWorld("refused", form);
    const robin = await invited(world);
    let lines = 0;
    for (const [at, status, step] of [
      ["greeting", 554, "greeting"],
      ["ehloSecure", 502, "hello"],
      ["mail", 550, "sender"],
      ["rcpt", 550, "recipient"],
      ["data", 554, "data"],
      ["message", 552, "message"],
      ["auth", 535, "sign_in"],
    ] as const) {
      await setRules(world.port, { [at]: { reply: `${status}-5.1.1 First words\r\n${status} and second\r\n` } });
      const failure = { outcome: "refused", status, ...(step === "sign_in" ? { signIn: true } : {}) };
      const line = { event: "email_not_accepted", object: "installation", service: "smtp", outcome: "refused", step, status };

      expect(await emailIt(world, robin.secret), at).toEqual({ outcome: "refused", status, recipient: robin.email });
      expect(await failureOf(world), at).toEqual(failure);
      const reply = await testOk(world);
      expect(facts(reply), at).toEqual({ outcome: "refused", status, step });
      // What came before encryption someone on the way could have written (D-9).
      expect(reply.words, at).toBe(form === "starttls" && at === "greeting" ? null : "5.1.1 First words and second");
      expect(reply.email?.lastFailure?.failure, at).toEqual(failure);
      expect(logged("email_not_accepted").slice(lines), at).toEqual([line, line]);
      lines += 2;
    }
    // Nothing the server said is in any table.
    expect(await tables(world)).not.toContain("First words");
  });
});

/** Every table, as text. Never printed but through `toContain` of a fixed text. */
const tables = (world: World): Promise<string> =>
  inObject(world, (_instance, state) => {
    const names = state.storage.sql.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\'`).toArray();
    return JSON.stringify(names.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}"`).toArray()]));
  });

describe("Counting, and each outcome by name (D-9)", LIMIT, () => {
  it.each(FORMS)("%s: Counting: each outcome is answered, stored and logged by its name, and is one of the hour's 100", async (form) => {
    const world = await smtpWorld("outcomes", form);
    const robin = await invited(world);
    const unconfirmed: Case = { what: "cut off after the message", make: onRules({ message: { reset: true } }), outcome: "unconfirmed", later: false };
    let count = 1;
    for (const one of [unconfirmed, ...nothingSent(form)]) {
      const { what, make, outcome, step = null, status = null } = one;
      await make(world);
      expect(await emailIt(world, robin.secret), what).toEqual({ outcome, status, recipient: robin.email });
      const reply = await testOk(world);
      expect([facts(reply), reply.recipient === world.admin.email], what).toEqual([{ outcome, status, step }, true]);
      expect([await failureOf(world), reply.email?.lastFailure?.failure], what).toEqual([failureFor(one), failureFor(one)]);
      expect(logged("email_not_accepted").at(-1), what).toEqual({ event: "email_not_accepted", object: "installation", service: "smtp", outcome, step, status });
      count += 2;
      expect((await sends(world)).length, what).toBe(count);
      await usual(world);
    }
    expect(logged("email_not_accepted")).toHaveLength(count - 1);
  });
});

describe("The reply echoes secrets (D-9)", LIMIT, () => {
  it.each(FORMS)("%s: [password] in their place, in the test's reply alone; nothing of them or of the reply in any table or log", async (form) => {
    const world = await smtpWorld("echo", form);
    const { user, password } = world;
    const plain = base64(`\0${user}\0${password}`);
    const run = password.slice(10, 18);
    for (const [what, reply, expected] of [
      ["the password", `535 no ${password} here\r\n`, "no [password] here"],
      ["its base64", `535 no ${base64(password)} here\r\n`, "no [password] here"],
      ["the sign-in as sent", `535 no ${plain} here\r\n`, "no [password] here"],
      ["the user name as sent", `535 no ${base64(user)} here\r\n`, "no [password] here"],
      ["8 of its characters", `535 no ${run} here\r\n`, "no [password] here"],
      ["7 of its characters", `535 no ${run.slice(0, 7)} here\r\n`, `no ${run.slice(0, 7)} here`],
      ["wrapped over two lines", `535-no ${password.slice(0, 20)}\r\n535 ${password.slice(20)} here\r\n`, "no [password] here"],
      ["wrapped in pieces of 4, each line with its code", `535-5.7.8 no ${password.slice(0, 4)}\r\n${password.slice(4).match(/.{1,4}/gu)!.map((part) => `535-5.7.8 ${part}\r\n`).join("")}535 5.7.8 here\r\n`, "5.7.8 no [password] 5.7.8 here"],
      ["across the 200th character", `535 ${"a".repeat(185)} ${password}\r\n`, `${"a".repeat(185)} [password]`],
    ] as const) {
      await setRules(world.port, { auth: { reply } });
      const answer = await testOk(world);
      expect(answer.words === expected, `${what}: the words are the cleaned ones`).toBe(true);
      const parts = [password, base64(password), plain].flatMap((secret) => Array.from({ length: secret.length - 7 }, (_, at) => secret.slice(at, at + 8)));
      expect(parts.some((part) => answer.text.includes(part)), `${what}: the reply holds 8 of their characters`).toBe(false);
      const everything = await tables(world);
      expect([password, base64(password), plain, base64(user)].some((secret) => everything.includes(secret)), `${what}: a table holds one`).toBe(false);
      expect(everything.includes(" here"), `${what}: a table holds the reply`).toBe(false);
    }
  });

  /** Cleans `words` for a mail server's secrets. */
  const clean = (words: string, password: string, user = "mailer") => cleanedWords(words, hiddenPassword({ user, password }));

  it("the search ignores white space and repeated codes, in the words and in the secrets", () => {
    const secret = "Ab3$ef 7h!jKl";
    for (const [what, words, password, expected] of [
      ["spaces inside", "no Ab3$ef7h!jKl", secret, "no [password]"],
      ["wrapped at each character", `no ${[...secret].join("\n")} end`, secret, "no [password] end"],
      ["wide spaces between", `no ${[..."Ab3$ef7h"].join("\u3000\u00a0")}`, secret, "no [password]"],
      ["a code at each line's start", `5.7.8 no Ab3$\n5.7.8 ef 7\n5.7.8 h!jKl`, secret, "5.7.8 no [password]"],
      ["a password that holds such a code, where the line breaks", "no x1\n5.7.8 y2", "x1 5.7.8 y2", "no [password]"],
      ["the same, each line with a code of the server's", "2.0.0 no x1\n2.0.0 5.7.8 y2", "x1 5.7.8 y2", "2.0.0 no [password]"],
      ["fewer than 8 characters without its spaces", "no a b\nc d", "a  b  c  d", "no [password]"],
      ["a part of one so short", "no abc", "a  b  c  d", "no abc"],
      ["twice", `${secret} and ${secret}`, secret, "[password] and [password]"],
      ["a control character between", `no Ab3$e\u0000f7h!jKl`, secret, "no [password]"],
      ["characters of two units", "no 😀1😀2😀3😀4 x", "😀1😀2😀3😀4", "no [password] x"],
      ["none", "5.7.8 Nothing\nof it", secret, "5.7.8 Nothing of it"],
      ["nothing said", "\n \n", secret, null],
    ] as const) {
      expect(clean(words, password), what).toBe(expected);
    }
    expect([...clean("\u{1F4E7}".repeat(300), secret)!]).toHaveLength(200);
    // Another emoji shares half of its units with one of the password's: no character is cut in two.
    expect(clean("\u{1F601}".repeat(8), "\u{1F600}".repeat(8))).toBe("\u{1F601}".repeat(8));
  });
});

describe("Later and never (criterion 18)", LIMIT, () => {
  /** The link each try of a reset made, by its id. */
  async function linksMade(world: World): Promise<string[]> {
    const made: string[] = [];
    await inObject(world, ({ resetLinks }) => {
      const issue = resetLinks.issueByEmail.bind(resetLinks);
      resetLinks.issueByEmail = (accountId, now, link) => (made.push(link.linkId), issue(accountId, now, link));
    });
    return made;
  }

  it.each(FORMS)("%s: Later: 421, 451, nothing listening, silent before the message, with STARTTLS also a 4xx to it: three tries, each with a new secret, counted once", async (form) => {
    const world = await smtpWorld("later", form);
    const made = await linksMade(world);
    const cases: [string, (world: SmtpWorld) => Promise<unknown>][] = [
      ["421", onRules({ greeting: { reply: "421 busy\r\n" } })],
      ["451 after the message", onRules({ message: { reply: "451 later\r\n" } })],
      ["nothing listening", (one) => through(one, 1)],
      ["silent", async (one) => (await shortened(one, 30_000, 1_500), await setRules(one.port, { data: { hang: true } }))],
    ];
    if (form === "starttls") cases.push(["454 to STARTTLS", onRules({ starttls: { reply: "454 later\r\n" } })], ["421 to STARTTLS", onRules({ starttls: { reply: "421 closing\r\n" } })]);
    for (const [what, make] of cases) {
      const person = await personOf(world);
      const counted = await resetsCounted(world);
      made.length = 0;
      await make(world);
      await asked(world, person.email);
      for (const [tries, wait] of [[1, 30 * SECOND], [2, 2 * MINUTE]] as const) {
        await next(world);
        expect([await dueIn(world), made.length, (await links(world)).length], `${what}, try ${tries}`).toEqual([wait, tries, 0]);
        expect(await waiting(world), `${what}, try ${tries}`).toEqual([expect.objectContaining({ attempts: tries, claimed: 1, started_at: null, link_id: null })]);
      }
      await next(world);
      await finished(world, what);
      expect([made.length, new Set(made).size, (await links(world)).length, (await resetsCounted(world)) - counted], what).toEqual([3, 3, 0, 1]);
      if (what === "451 after the message") {
        const secrets = await secretsTo(person);
        expect([secrets.length, new Set(secrets).size]).toEqual([3, 3]);
        for (const secret of secrets) expect(await readLink(world, secret)).toBe("reset_link_unusable");
      }
      await usual(world);
    }
    expect([await entriesOf(world, "reset_link_emailed"), (await group(world)).working]).toEqual([[], true]);

    // Twice later, then accepted: the third link alone works.
    const tess = await personOf(world);
    await behaviour(tess.email, { message: { reply: "451 later\r\n" } });
    await asked(world, tess.email);
    await next(world);
    await next(world);
    await behaviour(tess.email, {});
    await next(world);
    const secrets = await secretsTo(tess);
    expect([secrets.length, await readLink(world, secrets[0]!), await readLink(world, secrets[1]!), await useLink(world, secrets[2]!)]).toEqual([3, "reset_link_unusable", "reset_link_unusable", "works"]);
    expect([await confirmations(world), await failureOf(world)]).toEqual([[true], null]);
  });

  it.each(FORMS)("%s: dropped while securing: the test's reply, the log and Settings name the step, and a failure stored without it still reads; a waiting reset is tried again and then arrives", async (form) => {
    const world = await smtpWorld("securing", form);
    const tess = await personOf(world);
    await asked(world, tess.email);
    await setRules(world.port, { secured: { close: true } });
    const line = { event: "email_not_accepted", object: "installation", service: "smtp", outcome: "connection_lost", step: "secure", status: null };

    const reply = await testOk(world);
    expect([facts(reply), reply.words]).toEqual([{ outcome: "connection_lost", status: null, step: "secure" }, null]);
    expect([reply.email?.lastFailure?.failure, await failureOf(world)]).toEqual([LOST_SECURING, LOST_SECURING]);
    expect(logged("email_not_accepted")).toEqual([line]);
    // As stored before the step was kept (spec 6).
    await rows(world, `UPDATE ${EMAIL_SETTINGS_TABLE} SET last_failure = '{"outcome":"connection_lost"}'`);
    expect(await failureOf(world)).toEqual({ outcome: "connection_lost" });

    await next(world);
    expect([await dueIn(world), await links(world), (await group(world)).working]).toEqual([30 * SECOND, [], true]);
    expect(await waiting(world)).toEqual([expect.objectContaining({ attempts: 1, started_at: null })]);
    expect(logged("email_not_accepted")).toEqual([line, line]);
    expect((await sessionsOf(world.port)).filter((session) => session.secure.includes("AUTH")).length, "connections with a sign-in: the set-up's test alone").toBe(1);

    await setRules(world.port, {});
    await next(world);
    expect([(await receivedBy(tess.email)).length, await confirmations(world), await failureOf(world)]).toEqual([1, [true], null]);
    await finished(world);
  });

  it("starttls: 454, then 421 to STARTTLS: nothing but EHLO and STARTTLS is sent and email stays working; then the message arrives and its link works", async () => {
    const world = await smtpWorld("starttls-later", "starttls");
    const made = await linksMade(world);
    const tess = await personOf(world);
    const before = (await sessionsOf(world.port)).length;
    await asked(world, tess.email);
    for (const [tries, reply, wait] of [[1, "454 later", 30 * SECOND], [2, "421 closing", 2 * MINUTE]] as const) {
      await setRules(world.port, { starttls: { reply: `${reply}\r\n` } });
      await next(world);
      expect([await dueIn(world), made.length, await links(world)], reply).toEqual([wait, tries, []]);
      expect([(await group(world)).working, await failureOf(world)], reply).toEqual([true, { outcome: "no_secure" }]);
      const refused = (await sessionsOf(world.port)).slice(before);
      expect(refused.length, reply).toBe(tries);
      expect(refused.every(({ plain, secure }) => plain === "EHLO client.invalid\r\nSTARTTLS\r\n" && secure === ""), `${reply}: nothing else was sent`).toBe(true);
    }
    expect(await receivedBy(tess.email)).toHaveLength(0);

    await setRules(world.port, {});
    await next(world);
    const secrets = await secretsTo(tess);
    expect([secrets.length, new Set(made).size, await useLink(world, secrets[0]!)]).toEqual([1, 3, "works"]);
    expect([await confirmations(world), await failureOf(world)]).toEqual([[true], null]);
    await finished(world);
  });

  it.each(FORMS)("%s: Never: 503, 550, a bad certificate, with STARTTLS also a 5xx to it: one try", async (form) => {
    const world = await smtpWorld("never", form);
    const made = await linksMade(world);
    for (const [what, make] of [
      ["503", onRules({ mail: { reply: "503 no\r\n" } })],
      ["550", onRules({ rcpt: { reply: "550 no\r\n" } })],
      ["another name's certificate", async (one: SmtpWorld) => through(one, await listen(form, {}, "other"))],
      ...(form === "starttls" ? ([["554 to STARTTLS", onRules({ starttls: { reply: "554 no\r\n" } })]] as const) : []),
    ] as const) {
      const person = await personOf(world);
      made.length = 0;
      await make(world);
      await asked(world, person.email);
      await next(world);
      await finished(world, what);
      expect([made.length, await links(world)], what).toEqual([1, []]);
      await usual(world);
    }
    expect(await entriesOf(world, "reset_link_emailed")).toEqual([]);
  });

  it("An owner's notice: tried again after a 451 and dropped after the third, or at once after a 550 or no connection by a bad certificate, with one entry each", async () => {
    const world = await smtpWorld("notice");
    const tess = await personOf(world);
    const ended = async () => (await entriesOf(world, "reset_notice_not_sent")).length;
    await behaviour(tess.email, { rcpt: { reply: "451 later\r\n" } });
    await issued(world, tess);
    for (let tries = 1; tries <= 3; tries += 1) {
      expect(await ended(), `before try ${tries}`).toBe(0);
      await next(world);
    }
    await finished(world);
    expect(await ended()).toBe(1);
    await behaviour(tess.email, { rcpt: { reply: "550 no\r\n" } });
    await issued(world, tess);
    await next(world);
    await finished(world);
    expect(await ended()).toBe(2);
    await through(world, await listen("tls", {}, "untrusted"));
    await issued(world, tess);
    await next(world);
    await finished(world);
    expect(await ended()).toBe(3);
  });
});

describe("The sign-in refused later (D-25)", LIMIT, () => {
  it.each(FORMS)("%s: 535 to a \"Forgot password\": one attempt, email not working, its failure kept, until a test is accepted; 454 leaves it working", async (form) => {
    const world = await smtpWorld("stopped", form);
    const [tess, sam] = [await personOf(world), await personOf(world, "Sam Standard")];
    const robin = await invited(world);
    expect(await resetOffered(world)).toBe(true);
    await setRules(world.port, { auth: { hold: true, reply: "535 5.7.8 no\r\n" } });
    await asked(world, tess.email);
    const sessions = (await sessionsOf(world.port)).length;
    const running = next(world);
    await waitingAt(world.port, "auth");
    // Asked for during the send: dropped when email stops.
    await asked(world, sam.email);
    expect(await waiting(world)).toHaveLength(2);
    await release(world.port);
    await running;
    await setRules(world.port, { auth: { reply: "535 5.7.8 no\r\n" } });
    await finished(world);
    expect((await sessionsOf(world.port)).length - sessions, "attempts").toBe(1);
    const read = await group(world);
    expect([read.version, read.working, read.lastFailure]).toEqual([2, false, { at: new Date(world.time.now).toISOString(), failure: SIGN_IN_REFUSED }]);
    expect([await links(world), await entriesOf(world, "reset_link_emailed")]).toEqual([[], []]);

    // As with email never tested.
    expect(await resetOffered(world)).toBe(false);
    expect((await refusalOf(await forgot(world, tess.email), [])).code).toBe("password_reset_email_off");
    expect(await emailIt(world, robin.secret)).toEqual({ code: "email_off" });
    expect((await sessionsOf(world.port)).length - sessions, "no other attempt").toBe(1);

    const again = await testOk(world);
    expect([facts(again), again.email?.working, again.email?.lastFailure?.failure]).toEqual([{ outcome: "refused", status: 535, step: "sign_in" }, false, SIGN_IN_REFUSED]);
    await setRules(world.port, {});
    const restoredBy = await testOk(world);
    expect([restoredBy.outcome, restoredBy.email?.working, restoredBy.email?.lastFailure, await resetOffered(world)]).toEqual(["accepted", true, null, true]);

    await setRules(world.port, { auth: { reply: "454 4.7.0 later\r\n" } });
    await asked(world, tess.email);
    await next(world);
    expect([(await group(world)).working, await failureOf(world), await dueIn(world)]).toEqual([true, { outcome: "refused", status: 454, signIn: true }, 30 * SECOND]);
    await setRules(world.port, {});
    await next(world);
    expect([(await receivedBy(tess.email)).length, await confirmations(world)]).toEqual([1, [true]]);
    await finished(world);
  });

  it("A 5xx at another step, with the same number, leaves email working", async () => {
    const world = await smtpWorld("elsewhere");
    const tess = await personOf(world);
    await setRules(world.port, { mail: { reply: "535 no\r\n" } });
    await asked(world, tess.email);
    await next(world);
    expect([(await group(world)).working, await failureOf(world)]).toEqual([true, { outcome: "refused", status: 535 }]);
  });

  it("A test refused at the sign-in ends it too, whatever its 5xx", async () => {
    const world = await smtpWorld("by-test");
    await asked(world, (await personOf(world)).email);
    await setRules(world.port, { auth: { reply: "530 no\r\n" } });
    const reply = await testOk(world);
    expect([reply.email?.working, reply.email?.lastFailure?.failure, await waiting(world)]).toEqual([false, { outcome: "refused", status: 530, signIn: true }, []]);
  });
});

describe("What else the stop does (D-25)", LIMIT, () => {
  it("\"Email it\" refused at the sign-in stops email: nothing waits, a reset is not offered, and a second one is refused", async () => {
    const world = await smtpWorld("by-invitation");
    const robin = await invited(world);
    await asked(world, (await personOf(world)).email);
    expect(await waiting(world)).toHaveLength(1);
    await setRules(world.port, { auth: { reply: "535 no\r\n" } });
    expect(await emailIt(world, robin.secret)).toEqual({ outcome: "refused", status: 535, recipient: robin.email });
    expect([(await group(world)).working, await failureOf(world), await waiting(world), await resetOffered(world)]).toEqual([false, SIGN_IN_REFUSED, [], false]);
    expect(await emailIt(world, robin.secret)).toEqual({ code: "email_off" });
  });

  it("a test that fails otherwise once email has stopped replaces the refused sign-in, in its reply and in the read", async () => {
    const world = await smtpWorld("replaced");
    await setRules(world.port, { auth: { reply: "535 no\r\n" } });
    await asked(world, (await personOf(world)).email);
    await next(world);
    expect([(await group(world)).working, await failureOf(world)]).toEqual([false, SIGN_IN_REFUSED]);
    await setRules(world.port, { mail: { reply: "550 no\r\n" } });
    const failure = { outcome: "refused", status: 550 };
    expect([(await testOk(world)).email?.lastFailure?.failure, await failureOf(world)]).toEqual([failure, failure]);
  });

  it("an owner's notice waiting when a 535 stops email goes on waiting, and is delivered once a test is accepted", async () => {
    const world = await smtpWorld("notice-waits");
    const [tess, sam] = [await personOf(world), await personOf(world, "Sam Standard")];
    await setRules(world.port, { auth: { hold: true, reply: "535 no\r\n" } });
    await asked(world, tess.email);
    const running = next(world);
    await waitingAt(world.port, "auth");
    await issued(world, sam);
    await release(world.port);
    await running;
    const notice = [expect.objectContaining({ kind: "reset_notice", account_id: sam.accountId, started_at: null, attempts: 0 })];
    expect([(await group(world)).working, await waiting(world)]).toEqual([false, notice]);
    await next(world);
    expect([await waiting(world), await dueIn(world)], "a run while email is not working").toEqual([notice, MINUTE]);
    await setRules(world.port, {});
    await tested(world);
    await next(world);
    expect([(await receivedBy(sam.email)).length, await entriesOf(world, "reset_notice_not_sent")]).toEqual([1, []]);
    await finished(world);
  });

  it("an owner's notice in the run of the 535 that ends with a 451 is tried again, not dropped", async () => {
    const world = await smtpWorld("notice-later");
    const [tess, sam] = [await personOf(world), await personOf(world, "Sam Standard")];
    const busy = await listen("tls", { rcpt: { hold: true, reply: "451 later\r\n" } });
    const refusing = await listen("tls", { auth: { hold: true, reply: "535 no\r\n" } });
    // A run takes notices first.
    await through(world, busy, refusing, world.port);
    await issued(world, sam);
    await asked(world, tess.email);
    const running = next(world);
    await Promise.all([waitingAt(busy, "rcpt"), waitingAt(refusing, "auth")]);
    await release(refusing);
    await until("the 535 is recorded", async () => (await waiting(world)).length === 1);
    await release(busy);
    await running;
    expect([(await group(world)).working, await failureOf(world)]).toEqual([false, SIGN_IN_REFUSED]);
    expect(await waiting(world)).toEqual([expect.objectContaining({ kind: "reset_notice", account_id: sam.accountId, started_at: null, attempts: 1 })]);
    expect(await entriesOf(world, "reset_notice_not_sent")).toEqual([]);
    await tested(world);
    await next(world);
    expect((await receivedBy(sam.email)).length).toBe(1);
    await finished(world);
  });
});

describe("Two results crossing (D-25)", LIMIT, () => {
  /** Two resets in one run, the first by a listener that will answer 535, the second by one that ends as `rules` say. */
  async function crossing(name: string, rules: Rules) {
    const world = await smtpWorld(name);
    const refusing = await listen("tls", { auth: { hold: true, reply: "535 no\r\n" } });
    const other = await listen("tls", rules);
    await through(world, refusing, other);
    for (const person of ["Tess One", "Sam Two"]) await asked(world, (await personOf(world, person)).email);
    const running = next(world);
    await waitingAt(refusing, "auth");
    return { world, refusing, other, running };
  }
  const recorded = (world: World, left: number) => until("one result is recorded", async () => (await waiting(world)).length === left);

  it.each(["the 535 first", "the acceptance first"])("a 535 and an acceptance in one run, %s: not working, the 535 still shown, the acceptance's time kept", async (order) => {
    const { world, refusing, other, running } = await crossing(`cross-${order}`, { message: { hold: true } });
    await waitingAt(other, "message");
    const before = (await group(world)).lastAcceptedAt!;
    const ports = order === "the 535 first" ? [refusing, other] : [other, refusing];
    await release(ports[0]!);
    await recorded(world, 1);
    await release(ports[1]!);
    await running;
    const { working, lastFailure, lastAcceptedAt } = await group(world);
    expect([working, lastFailure?.failure, Date.parse(lastAcceptedAt!) > Date.parse(before)]).toEqual([false, SIGN_IN_REFUSED, true]);
    expect(await confirmations(world), "the accepted link was sent").toEqual([true]);
    await finished(world);
  });

  it.each(["550", "451"])("another failure after the 535 in the same run (%s) does not replace it, and is not tried again", async (status) => {
    const { world, refusing, other, running } = await crossing(`cross-${status}`, { rcpt: { hold: true, reply: `${status} no\r\n` } });
    await waitingAt(other, "rcpt");
    await release(refusing);
    await recorded(world, 1);
    const shown = (await group(world)).lastFailure;
    world.time.now += SECOND;
    await release(other);
    await running;
    expect([(await group(world)).working, shown?.failure]).toEqual([false, SIGN_IN_REFUSED]);
    expect((await group(world)).lastFailure).toEqual(shown);
    expect(await links(world)).toEqual([]);
    await finished(world);
  });

  it("a late 535 from before a successful test: still working, and the waiting resets stay; also where the clock stood still", async () => {
    const world = await smtpWorld("late");
    const robin = await invited(world);
    const slow = await listen("tls", { auth: { hold: true, reply: "535 no\r\n" } });
    await through(world, slow, world.port);
    const sending = emailIt(world, robin.secret);
    await waitingAt(slow, "auth");
    await tested(world);
    await asked(world, (await personOf(world)).email);
    await release(slow);
    expect(await sending).toEqual({ outcome: "refused", status: 535, recipient: robin.email });
    expect([(await group(world)).working, await failureOf(world), (await waiting(world)).length]).toEqual([true, SIGN_IN_REFUSED, 1]);
  });

  it("a late 535 to the job's own reset, from before a successful test: still working, and a reset asked for meanwhile stays", async () => {
    const world = await smtpWorld("late-job");
    const slow = await listen("tls", { auth: { hold: true, reply: "535 no\r\n" } });
    await through(world, slow, world.port);
    await asked(world, (await personOf(world)).email);
    const running = next(world);
    await waitingAt(slow, "auth");
    await tested(world);
    await asked(world, (await personOf(world, "Sam Standard")).email);
    await release(slow);
    await running;
    expect([(await group(world)).working, await failureOf(world), (await waiting(world)).map(({ started_at }) => started_at)]).toEqual([true, SIGN_IN_REFUSED, [null]]);
  });

  it("each accepted test's mark is higher than the one before, where the clock stands still or is set back, so a late 535 never finds its own again", async () => {
    const world = await smtpWorld("marks");
    const robin = await invited(world);
    const slow = await listen("tls", { auth: { hold: true, reply: "535 no\r\n" } });
    await through(world, slow, world.port);
    const sending = emailIt(world, robin.secret);
    await waitingAt(slow, "auth");
    const mark = async () => Number((await rows(world, `SELECT verified_at FROM ${EMAIL_SETTINGS_TABLE}`))[0]!.verified_at);
    const start = world.time.now;
    const marks = [await mark()];
    for (const at of [start, start, start - HOUR, start + HOUR]) {
      world.time.now = at;
      await tested(world);
      marks.push(await mark());
    }
    expect(marks.map((one) => one - start)).toEqual([0, 1, 2, 3, HOUR]);
    await release(slow);
    await sending;
    expect((await group(world)).working).toBe(true);
  });

  it("a late 535 from before the first successful test: still working", async () => {
    const world = await smtpWorld("late-first", "tls", "saved");
    const slow = await listen("tls", { auth: { hold: true, reply: "535 no\r\n" } });
    await through(world, slow, world.port);
    const sending = testOk(world);
    await waitingAt(slow, "auth");
    await tested(world);
    await release(slow);
    expect([(await sending).outcome, (await group(world)).working, await failureOf(world)]).toEqual(["refused", true, SIGN_IN_REFUSED]);
  });
});

describe("Cut off after the message (criterion 18)", LIMIT, () => {
  it.each(FORMS)("%s: the connection reset after the closing dot: not confirmed, never repeated, the link still valid", async (form) => {
    const world = await smtpWorld("cut-off", form);
    const tess = await personOf(world);
    const earlier = await issued(world, tess);
    await nothingWaits(world);
    await behaviour(tess.email, { message: { reset: true } });
    await asked(world, tess.email);
    await next(world);
    await finished(world);
    const secrets = await secretsTo(tess);
    expect([secrets.length, await confirmations(world), await failureOf(world), (await group(world)).working]).toEqual([1, [false], { outcome: "unconfirmed" }, true]);
    expect([await readLink(world, earlier), await useLink(world, secrets[0]!)]).toEqual(["works", "works"]);
  });

  it.each(FORMS)("%s: no answer after the message: not confirmed, sent once, the link still valid", async (form) => {
    const world = await smtpWorld("silent-after", form);
    const tess = await personOf(world);
    await shortened(world, 30_000, 1_500);
    await behaviour(tess.email, { message: { hang: true } });
    await asked(world, tess.email);
    await next(world);
    await finished(world);
    const secrets = await secretsTo(tess);
    expect([secrets.length, await confirmations(world), await failureOf(world)]).toEqual([1, [false], { outcome: "unconfirmed" }]);
    expect(await useLink(world, secrets[0]!)).toBe("works");
  });

  it.each(FORMS)("%s: the object stopped during a send: the same", async (form) => {
    const world = await smtpWorld("stopped-during", form);
    const tess = await personOf(world);
    await behaviour(tess.email, { message: { hold: true } });
    await asked(world, tess.email);
    const running = next(world);
    running.catch(() => {});
    await waitingAt(world.port, "message");
    await stopped(world);
    world.time.now += 5 * SECOND;
    await inObject(world, (instance) => instance["runDueWork"](world.time.now));
    await finished(world);
    const secrets = await secretsTo(tess);
    expect([secrets.length, await confirmations(world), await failureOf(world)]).toEqual([1, [false], { outcome: "unconfirmed" }]);
    expect(await useLink(world, secrets[0]!)).toBe("works");
  });

  it("the object stopped during a test message: the reply knows the outcome alone", async () => {
    const world = await smtpWorld("stopped-test", "tls", "saved");
    await setRules(world.port, { message: { hold: true } });
    const sending = testOk(world);
    await waitingAt(world.port, "message");
    await stopped(world);
    const { outcome, status, step, words, recipient, email } = await sending;
    expect({ outcome, status, step, words, recipient, email }).toEqual({ outcome: "unconfirmed", status: null, step: null, words: null, recipient: null, email: null });
    expect([(await receivedBy(world.admin.email)).length, (await sends(world)).length]).toEqual([1, 1]);
  });
});

describe("Nothing sent (criterion 18)", LIMIT, () => {
  it.each(FORMS)("%s: Nothing sent: each such outcome withdraws the reset's link, and an administrator's earlier link is still valid", async (form) => {
    const world = await smtpWorld("nothing", form);
    for (const { what, make, later } of nothingSent(form)) {
      const person = await personOf(world);
      const earlier = await issued(world, person);
      await nothingWaits(world);
      await make(world);
      await asked(world, person.email);
      await next(world);
      expect([await links(world), await readLink(world, earlier)], what).toEqual([[], "works"]);
      expect((await waiting(world)).map(({ attempts }) => attempts), what).toEqual(later ? [1] : []);
      await nothingWaits(world);
      await usual(world);
    }
    expect(await entriesOf(world, "reset_link_emailed")).toEqual([]);
  });

  it("a result that cannot be recorded still withdraws the link when nothing was sent, and keeps it when something may have been", async () => {
    for (const [rules, kept] of [[{ mail: { close: true } }, 0], [{ message: { reset: true } }, 1]] as [Rules, number][]) {
      const world = await smtpWorld(`unrecorded-${kept}`);
      const tess = await personOf(world);
      await setRules(world.port, rules);
      await asked(world, tess.email);
      await inObject(world, ({ email }) => {
        email.recordOutcome = () => {
          throw new Error("made to fail");
        };
      });
      await next(world);
      expect((await links(world)).length).toBe(kept);
      await finished(world);
    }
  });
});

describe("Saved meanwhile", LIMIT, () => {
  it.each(["accepted", "refused at the sign-in"])("the details changed during a slow send, %s: the result marks nothing; the waiting resets are dropped", async (how) => {
    const world = await smtpWorld(`saved-${how}`);
    const [tess, sam] = [await personOf(world), await personOf(world, "Sam Standard")];
    const [step, rules]: [string, Rules] = how === "accepted" ? ["message", { message: { hold: true } }] : ["auth", { auth: { hold: true, reply: "535 no\r\n" } }];
    const slow = await listen("tls", rules);
    await through(world, slow, world.port);
    await asked(world, tess.email);
    const running = next(world);
    await waitingAt(slow, step);
    await asked(world, sam.email);
    await save(world, { version: 2, ...detailsOf(world), sender: "plans@acme.test" });
    expect((await waiting(world)).map((row) => row.started_at !== null), "only the one being sent is left").toEqual([true]);
    await tested(world, 3);
    const before = await group(world);
    await release(slow);
    await running;
    expect(await group(world)).toEqual(before);
    expect([before.version, before.working, before.lastFailure]).toEqual([3, true, null]);
    await finished(world);
  });
});

describe("Five at once, one slow (D-10)", LIMIT, () => {
  it.each(FORMS)("%s: five of six are sent together, the sixth after the slow one; other requests are answered meanwhile", async (form) => {
    const world = await smtpWorld("five", form);
    const people: Person[] = [];
    for (let at = 0; at < 6; at += 1) people.push(await personOf(world, `Tess ${at}`));
    for (const { email } of people) await asked(world, email);
    await behaviour(people[0]!.email, { message: { hold: true } });
    const taken = async () => (await Promise.all(people.map(({ email }) => receivedBy(email)))).map((list) => list.length);
    const sessions = (await sessionsOf(world.port)).length;
    let done = false;
    const running = next(world).finally(() => (done = true));
    await until("the other four are recorded", async () => (await waiting(world)).length === 2);
    // The first person's message may still be on its way to the stand-in when the four are recorded.
    await until("the first person's message has arrived", async () => (await receivedBy(people[0]!.email)).length === 1);
    expect([await taken(), (await sessionsOf(world.port)).length - sessions]).toEqual([[1, 1, 1, 1, 1, 0], 5]);
    expect([(await group(world)).working, done], "a request answered during the send").toEqual([true, false]);
    await release(world.port);
    await running;
    expect([await taken(), await dueIn(world)]).toEqual([[1, 1, 1, 1, 1, 0], SECOND]);
    await next(world);
    expect(await taken()).toEqual([1, 1, 1, 1, 1, 1]);
    await finished(world);
  });
});

describe("Password unreadable (1.17's D-12)", LIMIT, () => {
  it("another deployment key: the test, \"Forgot password\", \"Email it\" and the job are refused or wait, not_prepared is stored, nothing is sent or counted", async () => {
    const world = await smtpWorld("unreadable");
    const robin = await invited(world);
    const other = { ...world.installed.env, DEPLOYMENT_KEY: newDeploymentKey() } as Env;
    const sessions = (await sessionsOf(world.port)).length;
    expect(await test(world, 2, other)).toEqual({ code: "deployment_key_mismatch" });
    expect([await failureOf(world), (await group(world)).working]).toEqual([{ outcome: "not_prepared" }, true]);
    const answered = async (path: string, body: object) => (await refusalOf(await post(other, path, body, { cookies: world.admin.cookies }), [])).code;
    expect(await answered(ROUTES.invitationEmail.path, { accountId: world.admin.accountId, secret: robin.secret })).toBe("deployment_key_mismatch");
    const tess = await personOf(world);
    expect(await answered(ROUTES.passwordForgot.path, { email: tess.email })).toBe("password_reset_email_off");

    await asked(world, tess.email);
    const right = await inObject(world, (instance) => instance["env"]);
    await inObject(world, (instance) => void (instance["env"] = { ...right, DEPLOYMENT_KEY: newDeploymentKey() } as typeof right));
    await next(world);
    expect([await dueIn(world), await failureOf(world)]).toEqual([MINUTE, { outcome: "not_prepared" }]);
    expect(await waiting(world)).toEqual([expect.objectContaining({ attempts: 0, claimed: 0, started_at: null })]);
    expect([(await sessionsOf(world.port)).length - sessions, await sends(world)]).toEqual([0, ["test"]]);
    await inObject(world, (instance) => void (instance["env"] = right));
    await next(world);
    expect((await receivedBy(tess.email)).length).toBe(1);
  });

  it("the server's details missing or not readable: email_off for the right version, never settings_changed for ever", async () => {
    const world = await smtpWorld("no-row");
    await rows(world, `UPDATE ${EMAIL_SMTP_TABLE} SET encryption = 'quic'`);
    for (const what of ["not readable", "missing"]) {
      expect([await test(world, 1), await test(world, 2)], what).toEqual([{ code: "settings_changed" }, { code: "email_off" }]);
      await rows(world, `DELETE FROM ${EMAIL_SMTP_TABLE}`);
    }
    expect(await sends(world)).toEqual(["test"]);
  });

  it("details read while email was off, and turned on meanwhile: settings_changed, as any other change", async () => {
    const world = await smtpWorld("raced");
    const code = await inObject(world, ({ email }) => {
      try {
        email.detailsAt(2, null);
        return null;
      } catch (error) {
        return (error as { code?: string }).code;
      }
    });
    expect(code).toBe("settings_changed");
  });
});
