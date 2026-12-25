import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mimeMessage } from "../server/email/mime";
import { REAL_OUTSIDE, type EmailMessage, type Outside } from "../server/email/sender";
import type { SmtpEncryption } from "../shared/email";
import { sendBySmtp, socketAddress, type SmtpDetails, type SmtpResult } from "../server/email/smtp";
import { behaviour, control, listen, receivedBy, release, sessionsOf, until, type Rule, type Rules } from "./smtp-helpers";

// One SMTP conversation (story 1.18, build 1b; D-4 to D-6, D-9 to D-12). Owns criteria 7, 8 and 11. Every
// conversation is with the throwaway mail server on this machine (smtp-stand-in.mjs), over the runtime's
// own sockets.
//
// User names, passwords and recipients are made at run time and never printed: a check that involves one
// compares booleans. After each test: nothing made here was sent before encryption, no promise was left
// rejected, every timer was cleared, and every socket was closed once, which the server saw.

// Above the 10 seconds `until` waits, so that its own message is the one seen.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 30_000 });

const FORMS = ["tls", "starttls"] as const;
const FROM = "survey@acme.test";
const ACCEPTED: SmtpResult = { outcome: "accepted", status: 250 };
const UNCONFIRMED: SmtpResult = { outcome: "unconfirmed", later: false };
const NOT_SMTP: SmtpResult = { outcome: "not_smtp", later: false };
const SECURE_FAILED: SmtpResult = { outcome: "secure_failed", later: false };
/** Lost once encryption was up and before one whole reply over it: no sign-in was sent. */
const LOST_SECURING = { outcome: "connection_lost", step: "secure", later: true };

// The throwaway server's control is in smtp-helpers.ts.

let ports: number[] = [];

/** A listener of this test's own, with what it does at each step. */
async function listener(form: SmtpEncryption, rules: Rules = {}, certificate = "good"): Promise<number> {
  const port = await listen(form, rules, certificate);
  ports.push(port);
  return port;
}

const COMMANDS = ["EHLO", "STARTTLS", "AUTH", "MAIL", "RCPT", "DATA", "QUIT"];
/** The commands among the lines the server read: their first words alone, so nothing made here is shown. */
const commandsIn = (text: string) => text.split("\r\n").map((line) => line.split(" ")[0]!).filter((word) => COMMANDS.includes(word));

/** The commands of a listener's one connection after encryption, once it is closed. */
async function commandsAtEnd(port: number): Promise<string[]> {
  await until("the connection is closed", async () => (await sessionsOf(port))[0]!.closed);
  return commandsIn((await sessionsOf(port))[0]!.secure);
}

// What is sent, and from what.

const base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

/** Everything made in this test that must not be seen before encryption. */
let secrets: string[] = [];

/** Details for a port, with a user name and a password made up now. */
function detailsFor(encryption: SmtpEncryption, port: number, over: Partial<SmtpDetails> = {}): SmtpDetails {
  const details = { host: "localhost", port, encryption, user: `user-${crypto.randomUUID()}`, password: `pass ${crypto.randomUUID()}`, ...over };
  secrets.push(details.user, details.password, base64(details.user), base64(details.password), base64(`\0${details.user}\0${details.password}`));
  return details;
}

function messageTo(recipient = `r-${crypto.randomUUID()}@client.test`, over: Partial<EmailMessage> = {}): EmailMessage {
  secrets.push(recipient, FROM);
  return { from: `"Acme" <${FROM}>`, fromName: "Acme", fromAddress: FROM, to: recipient, subject: "Reset your password", text: "Hello.\n.\n..two dots\nhttps://survey.test/reset#é", ...over };
}

let timers = new Set<object>();
let opened: { closes: number }[] = [];
let connects: { address: SocketAddress; options: SocketOptions }[] = [];

/** The real socket, its use counted: `closes` counts for the whole connection, before and after encryption. */
function watched(socket: Socket, count: { closes: number }): Socket {
  return {
    get readable() { return socket.readable; },
    get writable() { return socket.writable; },
    get opened() { return socket.opened; },
    get closed() { return socket.closed; },
    get upgraded() { return socket.upgraded; },
    get secureTransport() { return socket.secureTransport; },
    close: () => ((count.closes += 1), socket.close()),
    startTls(...given: unknown[]) {
      expect(given, "startTls is given no option").toEqual([]);
      return watched(socket.startTls(), count);
    },
  };
}

/** The real outside, with its sockets and timers counted. */
function outside(timer: Outside["clock"]["timer"] = REAL_OUTSIDE.clock.timer): Outside {
  return {
    ...REAL_OUTSIDE,
    standIn: null,
    connect(address, options) {
      connects.push({ address, options });
      const count = { closes: 0 };
      opened.push(count);
      return watched(REAL_OUTSIDE.connect(address, options), count);
    },
    clock: {
      ...REAL_OUTSIDE.clock,
      timer(ms, run) {
        const one = {};
        timers.add(one);
        const cancel = timer(ms, () => (timers.delete(one), run()));
        return () => (timers.delete(one), cancel());
      },
    },
  };
}

/** A clock that moves only when told. */
function handClock() {
  let time = 0;
  const waiting = new Set<{ at: number; ms: number; run: () => void }>();
  return {
    timer(ms: number, run: () => void) {
      const one = { at: time + ms, ms, run };
      waiting.add(one);
      return () => void waiting.delete(one);
    },
    pending: () => [...waiting].map(({ ms }) => ms).sort((a, b) => a - b),
    advance(ms: number) {
      time += ms;
      for (const one of [...waiting].sort((a, b) => a.at - b.at)) {
        if (one.at <= time && waiting.delete(one)) one.run();
      }
    },
  };
}

const send = (details: SmtpDetails, message = messageTo()) => sendBySmtp(details, message, outside());

/** Sends to a listener of its own that behaves as told. */
async function sendTo(form: SmtpEncryption, rules: Rules, message?: EmailMessage) {
  const port = await listener(form, rules);
  const result = await send(detailsFor(form, port), message);
  return { result, port, session: (await sessionsOf(port))[0]! };
}

const unhandled: string[] = [];
const note = (event: PromiseRejectionEvent) => void unhandled.push(String(event.reason));
beforeAll(() => addEventListener("unhandledrejection", note));
afterAll(() => removeEventListener("unhandledrejection", note));
beforeEach(() => {
  secrets = [];
  ports = [env.SMTP_STAND_IN.tls, env.SMTP_STAND_IN.starttls];
  timers = new Set();
  opened = [];
  connects = [];
  unhandled.length = 0;
});
afterEach(async () => {
  for (const port of ports) {
    const plain = (await sessionsOf(port)).map((session) => session.plain).join("\r\n");
    expect(secrets.some((secret) => plain.includes(secret)), "something was sent before encryption").toBe(false);
    expect(commandsIn(plain).filter((command) => command !== "EHLO" && command !== "STARTTLS"), "commands sent before encryption").toEqual([]);
  }
  // The runtime does not let go of a connection whose encryption is still being set up, however it is closed
  // (brownfield.md, section 6): the server's side of those ends with the run.
  await until("every connection is closed at the server", async () =>
    (await Promise.all(ports.map(sessionsOf))).flat().every((session) => session.closed || session.waiting === "secure"));
  expect(opened.map(({ closes }) => closes), "each connection is closed once").toEqual(opened.map(() => 1));
  expect(timers.size, "every timer is cleared").toBe(0);
  for (const { options } of connects) expect(options).toEqual({ secureTransport: "starttls", allowHalfOpen: false });
  await new Promise((next) => setTimeout(next, 20));
  expect(unhandled).toEqual([]);
});

/** Expects that the server took one message for `message.to`, signed in with `details`, byte for byte what mime.ts writes. */
async function arrivedWhole(details: SmtpDetails, message: EmailMessage, mechanism: string): Promise<void> {
  const received = await receivedBy(message.to);
  expect(received.length).toBe(1);
  const { encrypted, signIn, data } = received[0]!;
  expect(encrypted).toBe(true);
  expect(signIn?.mechanism).toBe(mechanism);
  expect(signIn?.user === details.user && signIn.password === details.password, "signed in with the details given").toBe(true);
  const text = new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
  const date = Date.parse(/^Date: (.+)\r$/m.exec(text)![1]!);
  const random = /^Message-ID: <([^@]+)@/m.exec(text)![1]!;
  expect(Math.abs(date - Date.now())).toBeLessThan(60_000);
  expect(text === mimeMessage(message, { date, random }), "the message is the one mime.ts writes").toBe(true);
}

describe("Accepted", () => {
  it.each(FORMS)("%s: a signed-in message arrives whole, by PLAIN, from the Worker's context", async (form) => {
    const details = detailsFor(form, env.SMTP_STAND_IN[form]);
    const message = messageTo();
    expect(await send(details, message)).toEqual(ACCEPTED);
    await arrivedWhole(details, message, "PLAIN");
  });

  it.each(FORMS)("%s: the same from the installation object", async (form) => {
    const details = detailsFor(form, env.SMTP_STAND_IN[form], { host: "127.0.0.1" });
    const message = messageTo();
    const stub = env.INSTALLATION.get(env.INSTALLATION.newUniqueId());
    expect(await runInDurableObject(stub, () => send(details, message))).toEqual(ACCEPTED);
    await arrivedWhole(details, message, "PLAIN");
  });

  it.each(FORMS)("%s: by LOGIN where only that is offered, in the right order, and the goodbye is said", async (form) => {
    const port = await listener(form, { ehloSecure: { reply: "250-mail.test\r\n250 auth xoauth2 login\r\n" } });
    const details = detailsFor(form, port, { user: `üser-${crypto.randomUUID()}`, password: `pässwörd ${crypto.randomUUID()}` });
    const message = messageTo();
    expect(await send(details, message)).toEqual(ACCEPTED);
    await arrivedWhole(details, message, "LOGIN");
    await until("the connection is closed", async () => (await sessionsOf(port))[0]!.closed);
    const { plain, secure } = (await sessionsOf(port))[0]!;
    if (form === "starttls") expect(plain).toBe("EHLO client.invalid\r\nSTARTTLS\r\n");
    expect(commandsIn(secure)).toEqual(["EHLO", "AUTH", "MAIL", "RCPT", "DATA", "QUIT"]);
    expect(secure.startsWith("EHLO client.invalid\r\n")).toBe(true);
  });

  it("joins the mechanisms of more than one AUTH line", async () => {
    for (const lines of ["250-AUTH PLAIN\r\n250 AUTH GSSAPI\r\n", "250-AUTH GSSAPI\r\n250 AUTH PLAIN\r\n"]) {
      expect((await sendTo("tls", { ehloSecure: { reply: `250-mail.test\r\n${lines}` } })).result).toEqual(ACCEPTED);
    }
  });

  it("sends user name and password as UTF-8 by PLAIN too, and takes 251 for the recipient", async () => {
    const message = messageTo();
    await behaviour(message.to, { rcpt: { reply: "251 will forward\r\n" } });
    const details = detailsFor("tls", env.SMTP_STAND_IN.tls, { user: `üser-${crypto.randomUUID()}`, password: `пароль ${crypto.randomUUID()}` });
    expect(await send(details, message)).toEqual(ACCEPTED);
    await arrivedWhole(details, message, "PLAIN");
  });

  it("sends the sign-in by PLAIN on a line of its own once the command would pass SMTP's 512 bytes (RFC 4954, section 4)", async () => {
    // The zero bytes and the user name with the password: 372 bytes make a command of 509, 373 one of 513.
    for (const [bytes, commands] of [[372, 1], [373, 2], [1_100, 2]] as const) {
      const port = await listener("tls");
      const user = "u".repeat(100);
      const password = `p${crypto.randomUUID()}${"é".repeat(60)}`.padEnd(200, "x");
      const details = detailsFor("tls", port, { user: user.padEnd(bytes - 2 - new TextEncoder().encode(password).length, "u"), password });
      const message = messageTo();
      expect(await send(details, message)).toEqual(ACCEPTED);
      await arrivedWhole(details, message, "PLAIN");
      await until("the connection is closed", async () => (await sessionsOf(port))[0]!.closed);
      const lines = (await sessionsOf(port))[0]!.secure.split("\r\n");
      const at = lines.findIndex((line) => line.startsWith("AUTH PLAIN"));
      const response = base64(`\0${details.user}\0${details.password}`);
      expect(commands === 1 ? lines[at] === `AUTH PLAIN ${response}` : lines[at] === "AUTH PLAIN" && lines[at + 1] === response, `${bytes} bytes`).toBe(true);
      if (commands === 1) expect(lines[at]!.length + 2).toBeLessThanOrEqual(512);
    }
  });

  it("a refusal of either line of a long PLAIN sign-in is one at the sign-in", async () => {
    for (const rules of [{ auth: { reply: "504 no\r\n" } }, { password: { reply: "504 no\r\n" } }] as Rules[]) {
      const port = await listener("tls", rules);
      const details = detailsFor("tls", port, { password: `${crypto.randomUUID()}${"😀".repeat(100)}` });
      expect(await send(details, messageTo())).toMatchObject({ outcome: "refused", status: 504, step: "sign_in", later: false });
      expect(await commandsAtEnd(port)).toEqual(["EHLO", "AUTH", "QUIT"]);
    }
  });

  it("a long PLAIN sign-in cut off at either line, or accepted before its answer was sent: nothing is tried again", async () => {
    const rows: [Rules, SmtpResult][] = [
      [{ auth: { close: true } }, { outcome: "connection_lost", later: false }],
      [{ password: { close: true } }, { outcome: "connection_lost", later: false }],
      [{ auth: { reply: "235 signed in\r\n" } }, NOT_SMTP],
    ];
    for (const [rules, result] of rows) {
      const details = detailsFor("tls", await listener("tls", rules), { password: `${crypto.randomUUID()}${"😀".repeat(100)}` });
      expect(await send(details, messageTo())).toStrictEqual(result);
    }
  });

  it("says SMTPUTF8 for an address with other than ASCII characters, only where it is offered last", async () => {
    const fromOf = async (message: EmailMessage) => (await receivedBy(message.to))[0]!.from;
    const offered = messageTo(`ü-${crypto.randomUUID()}@client.test`);
    expect(await send(detailsFor("tls", env.SMTP_STAND_IN.tls), offered)).toEqual(ACCEPTED);
    expect(await fromOf(offered)).toBe(`MAIL FROM:<${FROM}> SMTPUTF8`);
    const not = messageTo(`ü-${crypto.randomUUID()}@client.test`);
    await sendTo("starttls", { ehlo: { reply: "250-mail.test\r\n250-SMTPUTF8\r\n250 STARTTLS\r\n" }, ehloSecure: { reply: "250-mail.test\r\n250 AUTH PLAIN\r\n" } }, not);
    expect(await fromOf(not)).toBe(`MAIL FROM:<${FROM}>`);
    const sender = messageTo(undefined, { fromAddress: "ü@acme.test" });
    await send(detailsFor("tls", env.SMTP_STAND_IN.tls), sender);
    expect(await fromOf(sender)).toBe("MAIL FROM:<ü@acme.test> SMTPUTF8");
    const ascii = messageTo();
    await send(detailsFor("tls", env.SMTP_STAND_IN.tls), ascii);
    expect(await fromOf(ascii)).toBe(`MAIL FROM:<${FROM}>`);
  });
});

describe("An IPv6 number as the host", () => {
  it("is given to the socket in brackets, once; any other host as it is", () => {
    expect(socketAddress("::1", 465)).toEqual({ hostname: "[::1]", port: 465 });
    expect(socketAddress("[::1]", 465)).toEqual({ hostname: "[::1]", port: 465 });
    expect(socketAddress("127.0.0.1", 465)).toEqual({ hostname: "127.0.0.1", port: 465 });
    expect(socketAddress("mail.test", 465)).toEqual({ hostname: "mail.test", port: 465 });
  });

  it("is given in that form by sendBySmtp", async () => {
    // Any host with a colon is taken for an IPv6 number. This one ends in .test, as the sweep over the tests'
    // hosts wants, and nothing is connected to.
    const given: SocketAddress[] = [];
    const connect: Outside["connect"] = (address) => {
      given.push(address);
      throw new Error("Not connected.");
    };
    await sendBySmtp(detailsFor("tls", 465, { host: "::1.test" }), messageTo(), { ...outside(), connect });
    expect(given).toEqual([{ hostname: "[::1.test]", port: 465 }]);
  });

  it("in that form the runtime connects, but cannot check a certificate against the number, so nothing would be sent", async (context) => {
    const port = await control<number | null>("listener", { form: "tls", address: "::1" });
    if (port === null) return context.skip("this machine has no ::1");
    const socket = REAL_OUTSIDE.connect(socketAddress("::1", port), { secureTransport: "starttls", allowHalfOpen: false });
    socket.closed.catch(() => {});
    await socket.opened;
    const secure = socket.startTls();
    secure.closed.catch(() => {});
    // The certificate names ::1. The runtime takes "[::1]" for the name to check and finds it no name; the
    // day this answers "secure", an IPv6 number works as a host.
    expect(await secure.opened.then(() => "secure", () => "failed")).toBe("failed");
    secure.close().catch(() => {});
  });
});

describe("No encryption, no sign-in (criterion 7)", () => {
  it("No STARTTLS offered, also where it is only the server's name", async () => {
    for (const reply of ["250-mail.test\r\n250 AUTH PLAIN LOGIN\r\n", "250 STARTTLS\r\n"]) {
      const { result, session } = await sendTo("starttls", { ehlo: { reply } });
      expect(result).toEqual({ outcome: "no_secure", later: false });
      expect(session.plain).toBe("EHLO client.invalid\r\n");
    }
  });

  it.each([
    ["454 not now", true],
    ["421 closing", true],
    ["500 what", false],
  ])("STARTTLS refused: %s (later: %s)", async (reply, later) => {
    const { result, session } = await sendTo("starttls", { starttls: { reply: `${reply}\r\n` } });
    expect(result).toEqual({ outcome: "no_secure", later });
    expect([session.plain, session.secure]).toEqual(["EHLO client.invalid\r\nSTARTTLS\r\n", ""]);
  });

  it.each(["250 ok", "354 go"])("STARTTLS answered with another number: %s", async (reply) => {
    const { result, session } = await sendTo("starttls", { starttls: { reply: `${reply}\r\n` } });
    expect(result).toEqual(NOT_SMTP);
    expect(session.plain).toBe("EHLO client.invalid\r\nSTARTTLS\r\n");
  });

  it("Bytes before encryption", async () => {
    for (const reply of ["220 go\r\n250 AUTH PLAIN\r\n", "220 go\r\n2"]) {
      const { result, session } = await sendTo("starttls", { starttls: { reply } });
      expect(result).toEqual(SECURE_FAILED);
      expect(session.secure).toBe("");
    }
  });

  it("Offers differ: what was offered before encryption is forgotten", async () => {
    const { result, port } = await sendTo("starttls", {
      ehlo: { reply: "250-mail.test\r\n250-STARTTLS\r\n250 AUTH PLAIN LOGIN\r\n" },
      ehloSecure: { reply: "250-mail.test\r\n250 AUTH GSSAPI XOAUTH2\r\n" },
    });
    expect(result).toEqual({ outcome: "sign_in_not_offered", later: false });
    expect(await commandsAtEnd(port)).toEqual(["EHLO", "QUIT"]);
  });
});

describe("The secure connection fails (criterion 8)", { timeout: 60_000 }, () => {
  it.each(FORMS.flatMap((form) => [[form, "Wrong name", "other"], [form, "Untrusted authority", "untrusted"]] as const))("%s: %s", async (form, _, certificate) => {
    for (const host of [{}, { host: "127.0.0.1" }]) {
      const port = await listener(form, {}, certificate);
      expect(await send(detailsFor(form, port, host))).toEqual(SECURE_FAILED);
      expect((await sessionsOf(port)).map((session) => session.secure)).toEqual([""]);
    }
  });

  it("Plain server on an encrypted port, and one that goes on unencrypted after STARTTLS", async () => {
    const port = await listener("starttls");
    expect(await send(detailsFor("tls", port))).toEqual(SECURE_FAILED);
    expect((await sendTo("starttls", { secure: { reply: "500 what\r\n" } })).result).toEqual(SECURE_FAILED);
  });

  it.each(FORMS.flatMap((form) => [[form, "reset"], [form, "close"]] as const))("%s: Closed during encryption (%s)", async (form, how) => {
    const { result, session } = await sendTo(form, { secure: { [how]: true } });
    expect(result).toEqual(SECURE_FAILED);
    expect(session.secure).toBe("");
  });
});

describe("Not reached", { timeout: 60_000 }, () => {
  it.each(FORMS)("%s: Nothing listening, Unknown name", async (form) => {
    const result = { outcome: "not_reached", later: true };
    expect(await send(detailsFor(form, 1))).toEqual(result);
    expect(await send(detailsFor(form, 465, { host: "no-such.invalid" }))).toEqual(result);
  });

  it("an address the runtime cannot read is not reached either", async () => {
    expect(await send(detailsFor("tls", 70_000))).toEqual({ outcome: "not_reached", later: true });
    // The runtime refused the address itself, so there was nothing to close.
    expect(opened.splice(0)).toEqual([{ closes: 0 }]);
  });
});

/** The steps of each form, as the throwaway server names them; LOGIN's two answers are added by TLS. */
const STEPS: Record<SmtpEncryption, string[]> = {
  tls: ["greeting", "ehloSecure", "auth", "mail", "rcpt", "data", "message"],
  starttls: ["greeting", "ehlo", "starttls", "ehloSecure", "auth", "mail", "rcpt", "data", "message"],
};
const EVERY_STEP: [SmtpEncryption, string][] = [...FORMS.flatMap((form) => STEPS[form].map((step): [SmtpEncryption, string] => [form, step])), ["tls", "user"], ["tls", "password"]];
const SIGN_IN_STEPS = ["auth", "user", "password"];
const LOGIN_ONLY: Rules = { ehloSecure: { reply: "250-mail.test\r\n250 AUTH LOGIN\r\n" } };
const rulesAt = (step: string, rule: Rule): Rules => ({ ...(step === "user" || step === "password" ? LOGIN_ONLY : {}), [step]: rule });

describe("Time limits (criterion 11)", { timeout: 60_000 }, () => {
  it.each(EVERY_STEP)("%s: Silent at each step: %s", async (form, step) => {
    const port = await listener(form, rulesAt(step, { hang: true }));
    const clock = handClock();
    const sending = sendBySmtp(detailsFor(form, port), messageTo(), outside(clock.timer));
    await until("the server is silent", async () => (await sessionsOf(port))[0]?.waiting === step && clock.pending()[0] === 30_000);
    expect(clock.pending()).toEqual([30_000, 50_000]);
    clock.advance(29_999);
    expect(await Promise.race([sending, new Promise((next) => setTimeout(() => next("waiting"), 20))])).toBe("waiting");
    clock.advance(1);
    expect(await sending).toEqual(step === "message" ? UNCONFIRMED : { outcome: "timed_out", step: "reply", later: !SIGN_IN_STEPS.includes(step) });
  });

  it("30 seconds are for a whole reply, not for each part of it", async () => {
    const port = await listener("tls", { mail: { reply: "250-one\r\n", more: "250-two\r\n" } });
    const clock = handClock();
    const sending = sendBySmtp(detailsFor("tls", port), messageTo(), outside(clock.timer));
    const at = (step: string) => until(`the server is at: ${step}`, async () => (await sessionsOf(port))[0]?.waiting === step);
    await at("mail");
    clock.advance(20_000);
    await release(port);
    await at("mail, more written");
    // Time for the second part to be read: only a limit that starts again with each part needs it.
    await new Promise((next) => setTimeout(next, 200));
    clock.advance(10_000);
    expect(await Promise.race([sending, new Promise((next) => setTimeout(() => next("waiting"), 1_000))])).toEqual({ outcome: "timed_out", step: "reply", later: true });
  });

  it.each(FORMS)("%s: Silent while encryption is set up", async (form) => {
    const port = await listener(form, { secure: { hang: true } });
    const clock = handClock();
    const sending = sendBySmtp(detailsFor(form, port), messageTo(), outside(clock.timer));
    await until("encryption is awaited", async () => (await sessionsOf(port))[0]?.waiting === "secure" && clock.pending()[0] === 10_000);
    clock.advance(10_000);
    expect(await sending).toEqual({ outcome: "timed_out", step: "secure", later: true });
  });

  it("Silent while connecting", async () => {
    const clock = handClock();
    const never = new Promise<never>(() => {});
    let closes = 0;
    const socket = { opened: never, closed: never, close: () => ((closes += 1), never) } as unknown as Socket;
    const sending = sendBySmtp(detailsFor("tls", 465), messageTo(), { ...outside(clock.timer), connect: () => socket });
    await until("the connection is awaited", () => clock.pending().length === 2);
    expect(clock.pending()).toEqual([10_000, 50_000]);
    clock.advance(10_000);
    expect(await sending).toEqual({ outcome: "timed_out", step: "connect", later: true });
    expect(closes).toBe(1);
  });

  it("with the real clock: 10 seconds for encryption", async () => {
    const started = Date.now();
    const { result } = await sendTo("tls", { secure: { hang: true } });
    expect(result).toEqual({ outcome: "timed_out", step: "secure", later: true });
    expect(Date.now() - started).toBeGreaterThanOrEqual(9_900);
    expect(Date.now() - started).toBeLessThan(20_000);
  });

  /** Lets `replies` replies go, each `ms` after its command, then moves the clock to 50 seconds. */
  async function slowly(form: SmtpEncryption, ms: number, replies: number) {
    const port = await listener(form, { "*": { hold: true } });
    const clock = handClock();
    const sending = sendBySmtp(detailsFor(form, port), messageTo(), outside(clock.timer));
    for (let at = 0; at <= replies; at += 1) {
      const step = STEPS[form][at]!;
      await until(`the reply at ${step} is held`, async () => (await sessionsOf(port))[0]?.waiting === step && clock.pending()[0] === 30_000);
      clock.advance(at < replies ? ms : 50_000 - ms * replies - 1);
      if (at < replies) await release(port);
    }
    expect(clock.pending()).toEqual([30_000, 50_000]);
    clock.advance(1);
    return sending;
  }

  it("Slow throughout: 50 seconds for the whole", async () => {
    // Two replies after 20 seconds each, then 10 of the third's 30: the sign-in's, or the one to STARTTLS.
    expect(await slowly("tls", 20_000, 2)).toEqual({ outcome: "timed_out", step: "whole", later: false });
    expect(await slowly("starttls", 20_000, 2)).toEqual({ outcome: "timed_out", step: "whole", later: true });
  });

  it("Slow throughout: after the closing dot it is not confirmed", async () => {
    expect(await slowly("tls", 8_000, 6)).toEqual(UNCONFIRMED);
  });
});

describe("Refused", () => {
  const cases = [
    ["greeting", 421, "greeting"],
    ["greeting", 554, "greeting"],
    ["ehloSecure", 502, "hello"],
    ["auth", 535, "sign_in"],
    ["auth", 454, "sign_in"],
    ["user", 535, "sign_in"],
    ["password", 535, "sign_in"],
    ["mail", 550, "sender"],
    ["rcpt", 550, "recipient"],
    ["data", 451, "data"],
    ["message", 552, "message"],
    ["message", 421, "message"],
  ] as const;

  it.each(FORMS.flatMap((form) => cases.map((one) => [form, ...one] as const)))("%s: at %s with %i", async (form, at, status, step) => {
    const { result } = await sendTo(form, rulesAt(at, { reply: `${status}-5.7.1 First\r\n${status} second é\r\n` }));
    const words = form === "starttls" && at === "greeting" ? null : "5.7.1 First\nsecond é";
    expect(result).toEqual({ outcome: "refused", status, step, words, later: status < 500 });
  });

  it("says goodbye after a refusal", async () => {
    const { port } = await sendTo("tls", { mail: { reply: "550 no\r\n" } });
    expect(await commandsAtEnd(port)).toEqual(["EHLO", "AUTH", "MAIL", "QUIT"]);
  });

  it("at the first EHLO by STARTTLS, without its words", async () => {
    const { result } = await sendTo("starttls", { ehlo: { reply: "550 go away\r\n" } });
    expect(result).toEqual({ outcome: "refused", status: 550, step: "hello", words: null, later: false });
  });

  it("for one recipient of the standing server", async () => {
    const message = messageTo();
    await behaviour(message.to, { rcpt: { reply: "550 no such person\r\n" } });
    expect(await send(detailsFor("starttls", env.SMTP_STAND_IN.starttls), message)).toEqual({ outcome: "refused", status: 550, step: "recipient", words: "no such person", later: false });
    expect((await receivedBy(message.to)).length).toBe(0);
  });
});

/** A reply of exactly `bytes` bytes, in lines. */
function replyOf(number: number, bytes: number): string {
  let reply = "";
  while (bytes - reply.length > 200) reply += `${number}-${"x".repeat(94)}\r\n`;
  return `${reply}${number} ${"y".repeat(bytes - reply.length - 6)}\r\n`;
}

describe("Odd replies", () => {
  it.each(FORMS)("%s: many lines, and one byte at a time, also inside a character, are read whole", async (form) => {
    const lines = Array.from({ length: 60 }, (_, at) => `250-X-${at} é€😀\r\n`).join("");
    const offers = form === "tls" ? "" : "250-STARTTLS\r\n";
    const ehlo = { reply: `250-mail.test\r\n${lines}${offers}250 AUTH PLAIN\r\n`, bytewise: true };
    expect((await sendTo(form, { ehlo, ehloSecure: ehlo, message: { reply: "250-é\r\n250 ok\r\n", bytewise: true } })).result).toEqual(ACCEPTED);
    const { result } = await sendTo(form, { mail: { reply: "550-é€\r\n550 😀\r\n", bytewise: true } });
    expect(result).toMatchObject({ outcome: "refused", words: "é€\n😀" });
  });

  it.each(FORMS)("%s: a number alone is a whole reply with an empty text, also as the last line of several and one byte at a time", async (form) => {
    const rules: Rules = { mail: { reply: "250\r\n" }, rcpt: { reply: "250-one\r\n250\r\n" }, data: { reply: "354\r\n" }, message: { reply: "250\r\n", bytewise: true } };
    expect((await sendTo(form, rules)).result).toEqual(ACCEPTED);
    const refused = (words: string) => ({ outcome: "refused", status: 550, step: "sender", words, later: false });
    expect((await sendTo(form, { mail: { reply: "550\r\n", bytewise: true } })).result).toEqual(refused(""));
    expect((await sendTo(form, { mail: { reply: "550-no\r\n550\r\n" } })).result).toEqual(refused("no\n"));
  });

  it("8 KB is read, one byte more is not", async () => {
    expect([replyOf(250, 8192).length, replyOf(250, 8193).length]).toEqual([8192, 8193]);
    expect((await sendTo("tls", { mail: { reply: replyOf(250, 8192) } })).result).toEqual(ACCEPTED);
    expect((await sendTo("tls", { mail: { reply: replyOf(250, 8193) } })).result).toEqual(NOT_SMTP);
  });

  it.each([
    ["9 KB in lines", { reply: replyOf(250, 9 * 1024) }],
    ["9 KB in one line without an end", { reply: `250 ${"x".repeat(9 * 1024)}` }],
    ["an HTTP reply", { reply: "HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n" }],
    ["binary", { base64: btoa("\x00\xff\xfe\x80\x01") }],
    ["a number under 200", { reply: "150 ok\r\n" }],
    ["a number over 599", { reply: "600 ok\r\n" }],
    ["another number from 200 to 399", { reply: "252 ok\r\n" }],
    ["lines with different numbers", { reply: "250-ok\r\n550 no\r\n" }],
    ["a number and a CR without its LF", { reply: "250\rok\r\n" }],
    ["a number and a CR without its LF, judged before a line ends", { reply: "250\ro" }],
    ["a number and LF alone", { reply: "250\n" }],
    ["lines with different numbers, the last one alone", { reply: "250-ok\r\n550\r\n" }],
    ["a line ended by LF alone", { reply: "250 ok\n" }],
    ["more than one reply", { reply: "250 ok\r\n250 ok\r\n" }],
    ["the start of another reply", { reply: "250 ok\r\n2" }],
  ] as [string, Rule][])("%s: not a mail server, and nothing more is sent", async (_, rule) => {
    const { result, session } = await sendTo("tls", { mail: rule });
    expect(result).toEqual(NOT_SMTP);
    expect(commandsIn(session.secure)).toEqual(["EHLO", "AUTH", "MAIL"]);
  });

  it.each(FORMS)("%s: an HTTP reply, or more than one reply, as the greeting", async (form) => {
    for (const reply of ["HTTP/1.1 400 Bad Request\r\n\r\n", "220 one\r\n220 two\r\n"]) {
      const { result, session } = await sendTo(form, { greeting: { reply } });
      expect(result).toEqual(NOT_SMTP);
      expect(form === "tls" ? session.secure : session.plain).toBe("");
    }
  });

  it("two replies at once to DATA: the message is not handed over", async () => {
    const { result, session } = await sendTo("tls", { data: { reply: "354 go\r\n250 ok\r\n" } });
    expect(result).toEqual(NOT_SMTP);
    expect(session.secure.endsWith("DATA\r\n")).toBe(true);
  });
});

/** The step of each form's first reply over the secured connection. */
const FIRST_SECURED: Record<SmtpEncryption, string> = { tls: "greeting", starttls: "ehloSecure" };

describe("Cut off", { timeout: 60_000 }, () => {
  it.each(EVERY_STEP.flatMap(([form, step]) => [[form, step, "reset"], [form, step, "close"]] as const))("%s: at %s (%s)", async (form, step, how) => {
    const { result } = await sendTo(form, rulesAt(step, { [how]: true }));
    const lost = step === FIRST_SECURED[form] ? LOST_SECURING : { outcome: "connection_lost", later: !SIGN_IN_STEPS.includes(step) };
    // A reset as soon as the server accepts can arrive before the connection counts as open here, which is then not reached.
    if (form === "starttls" && step === "greeting" && how === "reset" && result.outcome === "not_reached") {
      expect(result).toStrictEqual({ outcome: "not_reached", later: true });
      return;
    }
    // Strict: any other lost connection has no `step` at all, not even an undefined one.
    expect(result).toStrictEqual(step === "message" ? UNCONFIRMED : lost);
  });

  it("in the middle of a reply", async () => {
    const { result } = await sendTo("tls", { mail: { reply: "250-ok\r\n25", close: true } });
    expect(result).toStrictEqual({ outcome: "connection_lost", later: true });
  });

  /** Expects that the one connection to `port` was lost before any sign-in, as the server saw it. */
  async function expectNoSignIn(port: number): Promise<void> {
    await until("the connection is closed", async () => (await sessionsOf(port))[0]!.closed);
    const sessions = await sessionsOf(port);
    expect(sessions.length).toBe(1);
    expect(sessions[0]!.plain.includes("AUTH") || sessions[0]!.secure.includes("AUTH"), "a sign-in was sent").toBe(false);
  }

  it.each(FORMS.flatMap((form) => [[form, "reset"], [form, "close"]] as const))("%s: straight after encryption is up (%s): lost while securing, and no sign-in was sent", async (form, how) => {
    const { result, port } = await sendTo(form, { secured: { [how]: true } });
    expect(result).toStrictEqual(LOST_SECURING);
    await expectNoSignIn(port);
  });

  it.each(FORMS)("%s: at the first reply over the secured connection, before it or in its middle: the same", async (form) => {
    const number = form === "tls" ? 220 : 250;
    for (const reply of [undefined, "2", `${number}-mail.test\r\n`, `${number}-mail.test\r\n${number} AUTH PLAIN\r`]) {
      const { result, port } = await sendTo(form, { [FIRST_SECURED[form]]: { ...(reply === undefined ? {} : { reply }), close: true } });
      expect(result, `after ${JSON.stringify(reply)}`).toStrictEqual(LOST_SECURING);
      await expectNoSignIn(port);
    }
  });

  it("after the first whole reply over the secured connection: no step", async () => {
    expect((await sendTo("tls", { greeting: { reply: "220 mail.test\r\n", close: true } })).result).toStrictEqual({ outcome: "connection_lost", later: true });
    expect((await sendTo("tls", { ehloSecure: { reply: "250-mail.test\r\n25", close: true } })).result).toStrictEqual({ outcome: "connection_lost", later: true });
    // By STARTTLS that reply is the one to EHLO, so the sign-in may have gone.
    const ehloSecure = { reply: "250-mail.test\r\n250 AUTH PLAIN\r\n", close: true };
    expect((await sendTo("starttls", { ehloSecure })).result).toStrictEqual({ outcome: "connection_lost", later: false });
  });
});

describe("After the closing dot", { timeout: 60_000 }, () => {
  it.each([
    ["garbage", { reply: "thanks\r\n" }],
    ["9 KB", { reply: replyOf(250, 9 * 1024) }],
    ["252", { reply: "252 perhaps\r\n" }],
    ["354", { reply: "354 again\r\n" }],
    ["lines with different numbers", { reply: "250-ok\r\n550 no\r\n" }],
    ["a reply cut short", { reply: "250-ok\r\n", close: true }],
  ] as [string, Rule][])("%s: not confirmed", async (_, rule) => {
    for (const form of FORMS) expect((await sendTo(form, { message: rule })).result).toEqual(UNCONFIRMED);
  });

  it("a whole reply counts, whatever follows it", async () => {
    expect((await sendTo("tls", { message: { reply: "250 ok\r\n421 bye\r\n" } })).result).toEqual(ACCEPTED);
  });

  /** A message too long for the buffers on the way, so that its write waits for the server to read. */
  const long = () => messageTo(undefined, { text: "x".repeat(12_000_000) });

  it("a reset during that write: not confirmed", async () => {
    const message = long();
    expect((await sendTo("tls", { body: { reset: true } }, message)).result).toEqual(UNCONFIRMED);
    expect((await receivedBy(message.to)).length).toBe(0);
  });

  it("a server that stops reading during that write: not confirmed, after 30 seconds", async () => {
    const port = await listener("tls", { body: { hang: true } });
    const clock = handClock();
    const sending = sendBySmtp(detailsFor("tls", port), long(), outside(clock.timer));
    await until("the server stopped reading", async () => (await sessionsOf(port))[0]?.waiting === "body");
    clock.advance(30_000);
    expect(await sending).toEqual(UNCONFIRMED);
    await release(port);
  });
});

describe("A line break or a NUL", () => {
  it.each(["\r", "\n", "\0"])("%j in an address or a detail is a fault, thrown before connecting, without the value", async (fault) => {
    const details = detailsFor("tls", env.SMTP_STAND_IN.tls);
    const message = messageTo();
    const given: [SmtpDetails, EmailMessage][] = [
      ...(["host", "user", "password"] as const).map((key): [SmtpDetails, EmailMessage] => [{ ...details, [key]: `${details[key]}${fault}x` }, message]),
      ...(["to", "fromAddress", "subject"] as const).map((key): [SmtpDetails, EmailMessage] => [details, { ...message, [key]: `${message[key]}${fault}x` }]),
    ];
    for (const [one, other] of given) {
      const error = await sendBySmtp(one, other, outside()).then(() => null, (reason: unknown) => reason);
      expect(error instanceof Error).toBe(true);
      expect(secrets.some((secret) => String(error).includes(secret))).toBe(false);
    }
    expect(connects.length).toBe(0);
  });
});
