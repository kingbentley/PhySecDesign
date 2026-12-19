import { env as testEnv } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import type { HttpEmailService } from "../shared/email";
import { REFUSALS, type RefusalCode } from "../shared/refusal";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { settingsEmailTestReply, type EmailGroup, type SettingsEmailTestReply } from "../shared/settings";
import { toBase64Url } from "../server/auth/session";
import { invitationMessage, resetMessage, resetNoticeMessage, testMessage } from "../server/email/messages";
import { cleanedWords, hiddenKey, REAL_OUTSIDE, REPLY_BYTES_MAX, send, SEND_LIMIT_MS, type EmailMessage, type Outside, type SendResult } from "../server/email/sender";
import { emailStandIn, type Env } from "../server/env";
import { EMAIL_LIMIT_NOTES_TABLE, EMAIL_SENDS_TABLE, EMAIL_SETTINGS_TABLE, EMAILS_PER_HOUR } from "../server/installation/emailStore";
import type { Installation } from "../server/installation/Installation";
import { DEPLOYMENT_KEY_TABLE } from "../server/installation/keyGuard";
import { INSTALLATION_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE } from "../server/installation/settingsStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { elsewhere, messageArrived, messagesTo, releaseHeld, standInAddress, standInAnswers } from "./email-helpers";
import { rawObjectCall } from "./helpers";
import { gateAccountOn, gateAdministrator, get, post, type GateBrowser, type Installed, type RequestOptions } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Sending a message and the test message (story 1.17, spec 2; D-1 to D-3, D-6, D-11, D-12, D-17, D-18).
// Owns criteria 3, 20 and 23. Every real request goes to the stand-in on this machine
// (email-stand-in.mjs); the services' own addresses are seen only through a `fetch` the test replaces.
//
// Every key is made at run time, kept in memory only and never printed: a check that involves one
// compares booleans. The console is captured while each test runs, and no line may hold a key made.

const PATH = ROUTES.settingsEmailTest.path;
const SENDER = "survey@acme.test";
const HOUR = 3_600_000;
const ADDRESSES: Record<HttpEmailService, string> = { resend: "https://api.resend.com/emails", postmark: "https://api.postmarkapp.com/email" };
const SERVICES = ["resend", "postmark"] as const;

const keys: string[] = [];

/** A made-up service key of 39 characters, random but for one `~`. */
function madeKey(): string {
  const random = (bytes: number) => toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
  const key = `${random(27)}~${random(2).slice(0, 2)}`;
  keys.push(key);
  return key;
}

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const;
let lines: string[] = [];
let saved: ((...args: unknown[]) => void)[] = [];
beforeEach(() => {
  lines = [];
  saved = CONSOLE_METHODS.map((method) => console[method]);
  for (const method of CONSOLE_METHODS) {
    console[method] = (...args: unknown[]) => {
      lines.push(args.map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));
    };
  }
});
afterEach(() => {
  CONSOLE_METHODS.forEach((method, index) => (console[method] = saved[index]!));
  expect(holdsKeyPart(lines.join("\n")), "a console line holds 8 or more characters of a service key").toBe(false);
});

/** Whether a text holds any 8 characters in a row of a key made here. */
function holdsKeyPart(text: string): boolean {
  return keys.some((key) => Array.from({ length: key.length - 7 }, (_, at) => key.slice(at, at + 8)).some((part) => text.includes(part)));
}

/** The log lines of one event, parsed. */
const logged = (event: string) => lines.filter((line) => line.includes(`"event":"${event}"`)).map((line) => JSON.parse(line) as Record<string, unknown>);

type Answer = { status: number; code?: string; field?: string; body?: SettingsEmailTestReply; text: string };

async function test(who: GateBrowser, version = 2, options: { env?: Env } & RequestOptions = {}): Promise<Answer> {
  const { env, ...request } = options;
  const response = await post(env ?? who.installed.env, PATH, { accountId: who.accountId, version }, { cookies: who.cookies, ...request });
  const text = await response.text();
  if (response.status === 200) {
    const body = JSON.parse(text) as SettingsEmailTestReply;
    expect(settingsEmailTestReply.safeParse(body).success, "the reply is the declared one").toBe(true);
    return { status: 200, body, text };
  }
  const { error } = JSON.parse(text) as { error: { code: string; field?: string } };
  return { status: response.status, code: error.code, ...(error.field === undefined ? {} : { field: error.field }), text };
}

async function testOk(who: GateBrowser, version = 2): Promise<SettingsEmailTestReply> {
  const reply = await test(who, version);
  expect([reply.status, reply.code ?? null]).toEqual([200, null]);
  return reply.body!;
}

const refusal = (reply: Answer) => ({ status: reply.status, code: reply.code });
const refusedAs = (code: RefusalCode) => ({ status: REFUSALS[code].status, code });

async function save(who: GateBrowser, body: Record<string, unknown>): Promise<void> {
  const response = await post(who.installed.env, ROUTES.settingsEmail.path, { accountId: who.accountId, ...body }, { cookies: who.cookies });
  await response.arrayBuffer();
  expect(response.status, "the Email save").toBe(200);
}

async function group(who: GateBrowser): Promise<EmailGroup> {
  const response = await get(who.installed.env, ROUTES.settings.path, { cookies: who.cookies });
  expect(response.status).toBe(200);
  return ((await response.json()) as { email: EmailGroup }).email;
}

/** An administrator whose email no other test uses, so the stand-in keeps their messages apart. */
function administrator(name: string, personName?: string): Promise<GateBrowser> {
  return gateAdministrator(`email-send:${name}`, undefined, { email: `${name}-${crypto.randomUUID()}@acme.test`, name: personName });
}

/** The same, with email on at version 2. */
async function withEmailOn(name: string, service: HttpEmailService = "resend", personName?: string): Promise<{ admin: GateBrowser; key: string }> {
  const admin = await administrator(name, personName);
  const key = madeKey();
  await save(admin, { version: 1, service, sender: SENDER, key });
  return { admin, key };
}

function exec(installed: Installed, statement: string, ...bindings: SqlStorageValue[]): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(statement, ...bindings));
}

type SendRow = { id: number; at: number; kind: string; account_id: string | null };
const sends = (installed: Installed) =>
  runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<SendRow>(`SELECT * FROM ${EMAIL_SENDS_TABLE} ORDER BY id`).toArray());

/** Replaces part of what the object sends with: its `fetch`, its clock or its stand-in's address. */
function replace(installed: Installed, parts: { fetch?: Outside["fetch"]; clock?: Partial<Outside["clock"]>; standIn?: string | null }): Promise<void> {
  return runInDurableObject(installed.stub, (instance: Installation) => {
    const { email } = instance;
    if (parts.fetch) email.outside = { ...email.outside, fetch: parts.fetch };
    if (parts.clock) email.outside = { ...email.outside, clock: { ...email.outside.clock, ...parts.clock } };
    if ("standIn" in parts) email.standIn = parts.standIn;
  });
}

const limitEntries = async (installed: Installed): Promise<ActivityEntry[]> => {
  const entries = await runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
  return entries.filter((entry) => entry.kind === "email_limit_reached");
};

const MESSAGE: EmailMessage = { from: '"Acme" <survey@acme.test>', fromName: "Acme", fromAddress: "survey@acme.test", to: "dana@acme.test", subject: "S", text: "T" };
const { clock, connect } = REAL_OUTSIDE;
type Seen = { url: string; init: RequestInit };

/** Sends with a `fetch` that answers `reply` and keeps what it was asked. */
async function sendSeen(service: HttpEmailService, key: string, reply: () => Response | Promise<Response>, standIn: string | null = null): Promise<{ result: SendResult; seen: Seen[] }> {
  const seen: Seen[] = [];
  const fetch: Outside["fetch"] = async (url, init) => {
    seen.push({ url, init });
    return reply();
  };
  return { result: await send(service, key, MESSAGE, { fetch, connect, clock, standIn }), seen };
}

describe("the route", () => {
  it("is the administrator-only POST beside the group's save, with the same flags, and its summary word for word", () => {
    const route = ROUTES.settingsEmailTest;
    expect([route.id, route.method, route.path, route.class, route.bindsAccount, route.countsAsUse]).toEqual([
      "settingsEmailTest",
      "POST",
      "/api/v1/settings/email/test",
      "administratorOnly",
      true,
      true,
    ]);
    expect(ROUTE_LIST.filter((candidate) => candidate.path === PATH)).toHaveLength(1);
    expect(route.summary).toBe("Sends a test message to the signed-in administrator's own email with the saved details; answers whether the service accepted it.");
  });

  it("The two new refusals, word for word", () => {
    expect(REFUSALS.email_off).toEqual({ status: 409, message: "Email is not working on this installation. An administrator can set it up in Settings." });
    expect(REFUSALS.email_limit).toEqual({ status: 429, message: "This installation has sent as many messages as it may in an hour. Try again later." });
  });
});

describe("Test message outcomes (criterion 3)", { timeout: 120_000 }, () => {
  for (const service of SERVICES) {
    it(`Accepted, ${service}: one request with the right header, body and text; working`, async () => {
      const { admin, key } = await withEmailOn(`accepted-${service}`, service);
      const before = Date.now();
      const reply = await testOk(admin);
      expect([reply.outcome, reply.status, reply.words, reply.recipient]).toEqual(["accepted", 200, null, admin.email]);
      expect([reply.email!.version, reply.email!.working, reply.email!.lastFailure]).toEqual([2, true, null]);
      expect(Date.parse(reply.email!.lastAcceptedAt!)).toBeGreaterThanOrEqual(before);
      expect(await group(admin)).toEqual(reply.email);

      const received = await messagesTo(admin.email);
      expect(received).toHaveLength(1);
      const { method, path, headers, body } = received[0]!;
      const { subject, text, from } = {
        subject: "Test message from Acme Security",
        text:
          "This is a test message from Site Survey Design. If you can read it, email works for Acme Security.\n" +
          "Dana Admin sent it from Settings.\n\nSent by Site Survey Design for Acme Security.",
        from: `"Acme Security" <${SENDER}>`,
      };
      expect([method, path]).toEqual(["POST", service === "resend" ? "/emails" : "/email"]);
      expect(body).toEqual(
        service === "resend"
          ? { from, to: [admin.email], subject, text }
          : { From: from, To: admin.email, Subject: subject, TextBody: text, TrackLinks: "None" },
      );
      const name = service === "resend" ? "authorization" : "x-postmark-server-token";
      expect(headers[name] === (service === "resend" ? `Bearer ${key}` : key), "the key is in its one header").toBe(true);
      expect(holdsKeyPart(JSON.stringify([path, body, { ...headers, [name]: "" }])), "the key is anywhere else in the request").toBe(false);
      expect([headers["user-agent"], headers["content-type"], headers.cookie, headers.origin]).toEqual(["Site-Survey-Design", "application/json", undefined, undefined]);

      expect(await sends(admin.installed)).toEqual([expect.objectContaining({ kind: "test", account_id: admin.accountId })]);
      expect(logged("email_not_accepted")).toEqual([]);
    });
  }

  it("Status: 400, 401, 403, 422, 429 and 503 are refused, 500, 502 and 504 unconfirmed; the claim stays, the last failure and one log line say so", async () => {
    const { admin } = await withEmailOn("status");
    const cases = [...[400, 401, 403, 422, 429, 503].map((status) => [status, "refused"] as const), ...[500, 502, 504].map((status) => [status, "unconfirmed"] as const)];
    for (const [index, [status, outcome]] of cases.entries()) {
      await standInAnswers(admin.email, { status, body: JSON.stringify({ message: "The domain is not verified." }) });
      const reply = await testOk(admin);
      expect([reply.outcome, reply.status, reply.words], String(status)).toEqual([outcome, status, outcome === "refused" ? "The domain is not verified." : null]);
      expect(reply.email!.lastFailure!.failure, String(status)).toEqual(outcome === "refused" ? { outcome, status } : { outcome });
      expect(reply.email!.working, String(status)).toBe(false);
      expect(await sends(admin.installed), String(status)).toHaveLength(index + 1);
      expect(logged("email_not_accepted").slice(index), String(status)).toEqual([{ event: "email_not_accepted", object: "installation", service: "resend", outcome, status }]);
    }
    expect(await messagesTo(admin.email)).toHaveLength(cases.length);
  });

  it("Any other 2xx, 204 without a body included, is unconfirmed for both services: no words, the claim kept, email not working", async () => {
    for (const service of SERVICES) {
      const { admin } = await withEmailOn(`other-2xx-${service}`, service);
      for (const [index, status] of [201, 202, 204, 299].entries()) {
        const what = `${service}, ${status}`;
        await standInAnswers(admin.email, { status, body: status === 204 ? "" : JSON.stringify({ message: "Queued.", Message: "Queued.", ErrorCode: 0 }) });
        const reply = await testOk(admin);
        expect([reply.outcome, reply.status, reply.words], what).toEqual(["unconfirmed", status, null]);
        expect(reply.email!.lastFailure!.failure, what).toEqual({ outcome: "unconfirmed" });
        expect([reply.email!.working, reply.email!.lastAcceptedAt], what).toEqual([false, null]);
        expect(await sends(admin.installed), what).toHaveLength(index + 1);
        expect(logged("email_not_accepted").at(-1), what).toEqual({ event: "email_not_accepted", object: "installation", service, outcome: "unconfirmed", status });
      }
      expect(await messagesTo(admin.email), service).toHaveLength(4);
    }
  });

  it("Postmark's 200 with an ErrorCode other than 0 is refused with its words; with 0, or none, accepted", async () => {
    const { admin } = await withEmailOn("postmark-code", "postmark");
    await standInAnswers(admin.email, { body: JSON.stringify({ ErrorCode: 406, Message: "Inactive recipient." }) });
    const refused = await testOk(admin);
    expect([refused.outcome, refused.status, refused.words]).toEqual(["refused", 200, "Inactive recipient."]);
    for (const body of [{ ErrorCode: 0, Message: "OK" }, {}]) {
      await standInAnswers(admin.email, { body: JSON.stringify(body) });
      expect((await testOk(admin)).outcome).toBe("accepted");
    }
    // The code is Postmark's alone.
    const { result } = await sendSeen("resend", madeKey(), () => new Response(JSON.stringify({ ErrorCode: 406 })));
    expect(result.outcome).toBe("accepted");
  });

  it("A later success clears the last failure; a later failure leaves email working", async () => {
    const { admin } = await withEmailOn("later");
    await standInAnswers(admin.email, { status: 403 });
    expect((await testOk(admin)).email!.lastFailure).not.toBeNull();
    await standInAnswers(admin.email, {});
    const accepted = (await testOk(admin)).email!;
    expect([accepted.working, accepted.lastFailure]).toEqual([true, null]);
    await standInAnswers(admin.email, { status: 403 });
    const failed = (await testOk(admin)).email!;
    expect([failed.working, failed.lastAcceptedAt, failed.lastFailure?.failure]).toEqual([true, accepted.lastAcceptedAt, { outcome: "refused", status: 403 }]);
  });

  it("recordOutcome: an unreadable key is stored as not prepared, and nothing is stored for another version", async () => {
    const { admin } = await withEmailOn("record");
    const record = (version: number, result: SendResult | { outcome: "not_prepared" }) =>
      runInDurableObject(admin.installed.stub, (instance: Installation) => instance.email.recordOutcome(version, "test", result, 1_000, null));
    await record(1, { outcome: "accepted", status: 200, later: false });
    await record(3, { outcome: "not_prepared" });
    expect([(await group(admin)).working, (await group(admin)).lastFailure]).toEqual([false, null]);
    await record(2, { outcome: "not_prepared" });
    expect((await group(admin)).lastFailure).toEqual({ at: new Date(1_000).toISOString(), failure: { outcome: "not_prepared" } });
  });

  it("Group changed during the send: the result marks neither the new details working nor their failure", async () => {
    for (const status of [200, 403]) {
      const { admin } = await withEmailOn(`changed-${status}`);
      await standInAnswers(admin.email, { hold: true, status });
      const waiting = testOk(admin);
      await messageArrived(admin.email);
      await save(admin, { version: 2, service: "resend", sender: "plans@acme.test" });
      await releaseHeld(admin.email);
      const reply = await waiting;
      expect(reply.outcome).toBe(status === 200 ? "accepted" : "refused");
      expect([reply.email!.version, reply.email!.working, reply.email!.lastAcceptedAt, reply.email!.lastFailure]).toEqual([3, false, null, null]);
      expect(await group(admin)).toEqual(reply.email);
    }
  });
});

describe("Address, redirect, time and size (criterion 23)", { timeout: 120_000 }, () => {
  it("Address: each service's fixed host and path exactly, never redirected, with one time limit", async () => {
    for (const service of SERVICES) {
      const key = madeKey();
      const limits: number[] = [];
      const seen: Seen[] = [];
      const result = await send(service, key, MESSAGE, {
        fetch: async (url, init) => {
          seen.push({ url, init });
          return new Response("{}");
        },
        connect,
        clock: { ...clock, after: (ms) => (limits.push(ms), AbortSignal.timeout(ms)) },
        standIn: null,
      });
      expect(result.outcome).toBe("accepted");
      expect(seen.map(({ url, init }) => [url, init.method, init.redirect, init.signal instanceof AbortSignal])).toEqual([[ADDRESSES[service], "POST", "manual", true]]);
      expect(limits).toEqual([SEND_LIMIT_MS]);
      expect(SEND_LIMIT_MS).toBe(10_000);
      // With the stand-in only the scheme and the host differ, the request the same.
      const { seen: toStandIn } = await sendSeen(service, key, () => new Response("{}"), "http://127.0.0.1:9");
      expect(toStandIn[0]!.url).toBe(`http://127.0.0.1:9${new URL(ADDRESSES[service]).pathname}`);
      const same = JSON.stringify([toStandIn[0]!.init.headers, toStandIn[0]!.init.body]) === JSON.stringify([seen[0]!.init.headers, seen[0]!.init.body]);
      expect(same, "the headers and the body are the same").toBe(true);
    }
  });

  it("EMAIL_STAND_IN: http:// on 127.0.0.1 or [::1] with a port, and nothing else", () => {
    for (const good of ["http://127.0.0.1:8788", "http://[::1]:1", "http://127.0.0.1:65535", standInAddress()]) expect(emailStandIn(good), good).toBe(good);
    for (const bad of [
      ...["http://192.0.2.1:8788", "http://127.0.0.2:8788", "https://127.0.0.1:8788", "http://127.0.0.1", "http://[::1]", "http://localhost:8788"],
      ...["http://127.0.0.1:0", "http://127.0.0.1:65536", "http://127.0.0.1:8788/", "http://127.0.0.1:8788/x", "http://127.0.0.1:8788@mail.example"],
      ...["http://x@127.0.0.1:8788", " http://127.0.0.1:8788", "http://127.0.0.1:8788\n", "http://127.0.0.1.example:8788", "127.0.0.1:8788"],
    ]) {
      expect(emailStandIn(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it("EMAIL_STAND_IN not usable, or absent: the fixed address is used, and a refused value is logged once, without it", async () => {
    for (const [what, standIn] of [["name", "http://mail-stand-in.example:8788"], ["https", "https://127.0.0.1:8788"], ["absent", undefined], ["null", null], ["empty", ""]] as const) {
      const { admin } = await withEmailOn(`stand-in-${what}`);
      const urls: string[] = [];
      await replace(admin.installed, {
        standIn,
        fetch: async (url) => {
          urls.push(url);
          return new Response("{}");
        },
      });
      lines = [];
      for (let count = 0; count < 2; count += 1) expect((await testOk(admin)).outcome, what).toBe("accepted");
      expect(urls, what).toEqual([ADDRESSES.resend, ADDRESSES.resend]);
      expect(logged("email_stand_in_ignored"), what).toEqual(standIn ? [{ event: "email_stand_in_ignored", object: "installation" }] : []);
      if (standIn) expect(lines.some((line) => line.includes(standIn.slice(8))), what).toBe(false);
      expect(await messagesTo(admin.email), what).toEqual([]);
    }
  });

  it("Redirect: a 302 to another stand-in is refused, and that one receives nothing", async () => {
    const { admin } = await withEmailOn("redirect");
    const path = `/${crypto.randomUUID()}`;
    for (const status of [302, 307]) {
      await standInAnswers(admin.email, { status, headers: { location: (await elsewhere()).address + path } });
      const reply = await testOk(admin);
      expect([reply.outcome, reply.status]).toEqual(["refused", status]);
    }
    expect((await elsewhere()).received).not.toContain(path);
    expect(await messagesTo(admin.email)).toHaveLength(2);
  });

  it("Slow and hung: no reply, or a 200 whose body never ends, is unconfirmed at 10 seconds, and other requests are answered meanwhile", { timeout: 60_000 }, async () => {
    await Promise.all(
      (["reply", "body"] as const).map(async (hang) => {
        const { admin } = await withEmailOn(`hung-${hang}`);
        await standInAnswers(admin.email, { hang, body: '{"id":' });
        const started = Date.now();
        let done = false;
        const waiting = testOk(admin).finally(() => (done = true));
        await messageArrived(admin.email);
        expect((await group(admin)).version).toBe(2);
        expect(done, `${hang}: another request was answered during the send`).toBe(false);
        const reply = await waiting;
        const took = Date.now() - started;
        expect(took, hang).toBeGreaterThanOrEqual(9_900);
        expect(took, hang).toBeLessThan(15_000);
        expect([reply.outcome, reply.status, reply.words], hang).toEqual(["unconfirmed", hang === "reply" ? null : 200, null]);
        expect(reply.email!.lastFailure!.failure, hang).toEqual({ outcome: "unconfirmed" });
        expect(await messagesTo(admin.email), hang).toHaveLength(1);
      }),
    );
  });

  it("A refusal whose body never ends is still refused by its status; a fetch that throws is unconfirmed and nothing escapes", async () => {
    const { admin } = await withEmailOn("hung-refusal");
    await replace(admin.installed, { clock: { after: () => AbortSignal.timeout(400) } });
    await standInAnswers(admin.email, { hang: "body", status: 401, body: "no" });
    expect([(await testOk(admin)).outcome, (await sends(admin.installed)).length]).toEqual(["refused", 1]);
    const key = madeKey();
    await replace(admin.installed, {
      fetch: async () => {
        throw new Error(`connection refused for ${key}`);
      },
    });
    const reply = await testOk(admin);
    expect([reply.outcome, reply.status, reply.words]).toEqual(["unconfirmed", null, null]);
  });

  it("Huge or binary reply: the outcome by status, and at most 8 KB read", async () => {
    const { admin } = await withEmailOn("huge", "postmark");
    const binary = btoa(String.fromCharCode(...Array.from({ length: 256 }, (_, byte) => byte)));
    for (const [what, answer] of [
      ["1 MB", { body: "x".repeat(1_048_576) }],
      ["not UTF-8", { base64: binary }],
      ["not JSON", { body: "<html>" }],
      ["empty", { body: "" }],
    ] as const) {
      for (const [status, outcome] of [[200, "accepted"], [403, "refused"], [502, "unconfirmed"]] as const) {
        await standInAnswers(admin.email, { ...answer, status });
        const reply = await testOk(admin);
        expect([reply.outcome, reply.status], `${what}, ${status}`).toEqual([outcome, status]);
        expect((reply.words ?? "").length, `${what}, ${status}`).toBeLessThanOrEqual(200);
        expect(reply.words ?? "", `${what}, ${status}`).not.toMatch(/\p{Cc}/u);
      }
    }
    // A body that would give as much as it is asked for, counted: never more than 8 KB in all.
    expect(REPLY_BYTES_MAX).toBe(8192);
    for (const status of [200, 403]) {
      let given = 0;
      const endless = () =>
        new ReadableStream({
          type: "bytes",
          pull(controller) {
            const view = (controller as ReadableByteStreamController).byobRequest!.view as Uint8Array;
            const size = Math.min(view.byteLength, 3000);
            new Uint8Array(view.buffer, view.byteOffset, size).fill(120);
            given += size;
            (controller as ReadableByteStreamController).byobRequest!.respond(size);
          },
        });
      const { result } = await sendSeen("resend", madeKey(), () => new Response(endless(), { status }));
      expect(result.outcome).toBe(status === 200 ? "accepted" : "refused");
      expect(given, String(status)).toBe(8192);
    }
  });
});

describe("Key echoed back (D-3)", { timeout: 120_000 }, () => {
  it("[key] in its place, at most 200 characters, no control character; nothing of it in the log", async () => {
    const { admin, key } = await withEmailOn("echo");
    const tail = key.slice(-8);
    for (const [what, body, expected] of [
      ["the whole key, in JSON", JSON.stringify({ message: `API key ${key} is\r\nnot\u0000 valid` }), "API key [key] is  not  valid"],
      ["8 of its characters, in plain text", `key …${tail}. Try again`, "key …[key]. Try again"],
      ["twice, and overlapping itself", `${key.slice(3, 20)}${key.slice(9, 30)} and ${key}`, "[key] and [key]"],
      ["7 of its characters", `starts ${key.slice(0, 7)}`, `starts ${key.slice(0, 7)}`],
      ["across the 200th character", `${"a".repeat(190)} ${key}`, `${"a".repeat(190)} [key]`],
      ["past the 200th character", "b".repeat(500), "b".repeat(200)],
    ] as const) {
      await standInAnswers(admin.email, { status: 401, body });
      const reply = await test(admin);
      expect(reply.status, what).toBe(200);
      expect(reply.body!.words === expected, `${what}: the words are the cleaned ones`).toBe(true);
      expect(holdsKeyPart(reply.text), `${what}: the reply holds 8 of the key's characters`).toBe(false);
    }
    expect(logged("email_not_accepted")).toHaveLength(6);
    expect(lines.join("\n")).not.toContain("Try again");
  });

  it("cleanedWords: none for empty or blank words, and a whole character at the cut", () => {
    const key = madeKey();
    const clean = (words: string) => cleanedWords(words, hiddenKey(key));
    expect([clean(""), clean(" \n\u0000 ")]).toEqual([null, null]);
    expect([...clean("\u{1F4E7}".repeat(300))!]).toHaveLength(200);
    // White space is no part of the search for a key, which holds none (story 1.18 ignores it for SMTP alone).
    const spaced = `${key.slice(0, 7)} ${key.slice(7, 14)}`;
    expect(clean(spaced) === spaced, "a key with a space inside is shown as it came").toBe(true);
  });
});

describe("Hundred and first (criterion 20)", { timeout: 120_000 }, () => {
  it("Not sent, with one entry; a second refusal in the hour writes none; allowed again when the oldest is an hour old", async () => {
    const { admin } = await withEmailOn("limit");
    expect(EMAILS_PER_HOUR).toBe(100);
    const fill = (count: number, at: number) =>
      runInDurableObject(admin.installed.stub, (_instance, state) => {
        for (let index = 0; index < count; index += 1) state.storage.sql.exec(`INSERT INTO ${EMAIL_SENDS_TABLE} (at, kind, account_id) VALUES (?, 'test', NULL)`, at);
      });
    const oldest = Date.now() - HOUR + 600_000;
    await fill(1, oldest);
    await fill(98, Date.now() - 60_000);
    expect((await testOk(admin)).outcome, "the hundredth").toBe("accepted");
    const before = await group(admin);
    for (const what of ["the hundred and first", "again"]) {
      expect(refusal(await test(admin)), what).toEqual(refusedAs("email_limit"));
      expect(await sends(admin.installed), what).toHaveLength(100);
      const entries = await limitEntries(admin.installed);
      expect(entries, what).toHaveLength(1);
      expect(entries[0]!.actor).toEqual({ kind: "account", id: admin.accountId, name: admin.name, email: admin.email, via: null });
      expect(describeEntry(entries[0]!, (iso) => iso)).toEqual({ who: admin.name, what: "Message limit reached", detail: "100 messages an hour from this installation." });
      expect(marksOf(entries[0]!)).toEqual(["administrative"]);
    }
    expect(await messagesTo(admin.email)).toHaveLength(1);
    // A limit sets nothing in the group: Activity shows it.
    expect(await group(admin)).toEqual(before);

    // The oldest is an hour old: allowed again, and its row is gone.
    await exec(admin.installed, `UPDATE ${EMAIL_SENDS_TABLE} SET at = ? WHERE at = ?`, Date.now() - HOUR, oldest);
    expect((await testOk(admin)).outcome).toBe("accepted");
    expect(await sends(admin.installed)).toHaveLength(100);
    // Reached again once the entry is an hour old: a second entry.
    await exec(admin.installed, `UPDATE ${EMAIL_LIMIT_NOTES_TABLE} SET noted_at = ?`, Date.now() - HOUR);
    expect(refusal(await test(admin))).toEqual(refusedAs("email_limit"));
    expect(await limitEntries(admin.installed)).toHaveLength(2);
  });

  it("claim: 1 ms short of the hour still counts; at the hour the row is pruned", async () => {
    const admin = await administrator("claim");
    const at = Date.UTC(2026, 11, 17, 9);
    const claims = await runInDurableObject(admin.installed.stub, (instance: Installation) => {
      const all = Array.from({ length: 100 }, (_, index) => instance.email.claim("test", null, at + index));
      return [all.every(Boolean), instance.email.claim("test", null, at + HOUR - 1), instance.email.claim("test", null, at + HOUR), instance.email.claim("test", null, at + HOUR)];
    });
    expect(claims).toEqual([true, false, true, false]);
    expect(await sends(admin.installed)).toHaveLength(100);
  });

  it("Two tests at once for the last place: one is sent", async () => {
    const { admin } = await withEmailOn("last-place");
    await runInDurableObject(admin.installed.stub, (instance: Installation) => {
      for (let index = 0; index < 99; index += 1) instance.email.claim("test", null, Date.now());
    });
    const replies = await Promise.all([test(admin), test(admin)]);
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 429]);
    expect(await messagesTo(admin.email)).toHaveLength(1);
  });
});

describe("Another release calls during the send", { timeout: 120_000 }, () => {
  it("The object stops itself: one message, one claim, and the reply is unconfirmed", async () => {
    const { admin } = await withEmailOn("stopped");
    await standInAnswers(admin.email, { hold: true });
    const waiting = testOk(admin);
    await messageArrived(admin.email);
    await expect(rawObjectCall(admin.installed.stub, "setupState", "0.0.0-another-release")).rejects.toThrow();
    const reply = await waiting;
    expect(reply).toEqual({ outcome: "unconfirmed", status: null, step: null, words: null, recipient: null, email: null });
    await releaseHeld(admin.email);
    expect(admin.installed.calls.get("settingsEmailTest")).toBe(1);
    expect(await messagesTo(admin.email)).toHaveLength(1);
    expect((await group(admin)).working).toBe(false);
    // A stopped object breaks its stub, so the rows are read through a fresh one.
    expect(await sends({ ...admin.installed, stub: testEnv.INSTALLATION.get(admin.installed.stub.id) })).toHaveLength(1);
  });
});

describe("Names (D-17)", { timeout: 120_000 }, () => {
  // A line break, quotes, angle brackets, a comma, a backslash, right-to-left marks and U+2028.
  const ODD = 'Acme, "Inc" <x@evil.test>\r\nBcc: y@evil.test\u2028\u202e\\Z';

  it("An installation and a person named with line breaks, quotes, <, a comma, right-to-left marks and U+2028: one subject line, one valid sender, only the message's own lines", async () => {
    const { admin } = await withEmailOn("names", "postmark", ODD);
    await exec(admin.installed, `UPDATE ${SETTINGS_TABLE} SET installation_name = ? WHERE id = 1`, ODD);
    expect((await testOk(admin)).outcome).toBe("accepted");
    const body = (await messagesTo(admin.email))[0]!.body as { From: string; Subject: string; TextBody: string };
    const shown = 'Acme, "Inc" <x@evil.test>  Bcc: y@evil.test  \\Z';
    expect(body.Subject).toBe(`Test message from ${shown}`);
    expect(body.From).toBe(`"Acme, Inc x@evil.test  Bcc: y@evil.test  Z" <${SENDER}>`);
    expect(body.TextBody.split("\n")).toEqual([
      `This is a test message from Site Survey Design. If you can read it, email works for ${shown}.`,
      `${shown} sent it from Settings.`,
      "",
      `Sent by Site Survey Design for ${shown}.`,
    ]);
    expect(JSON.stringify(body)).not.toMatch(/\\r|\u2028|\u202e/);
  });

  it("An address with a comma, quotes or angle brackets stays one mailbox, the sender's and the recipient's", () => {
    const made = (address: string) => {
      const message = testMessage({ installation: "Acme", sender: address, administrator: "Dana", recipient: address });
      expect(message.from).toBe(`"Acme" <${message.to}>`);
      return message.to;
    };
    expect(made("survey+x@acme.test")).toBe("survey+x@acme.test");
    expect(made("a,b@acme.test")).toBe('"a,b"@acme.test');
    expect(made('"a,b"@acme.test')).toBe('"a,b"@acme.test');
    expect(made('a"b\\<c>@acme.test')).toBe('"a\\"b\\\\<c>"@acme.test');
    // A domain cannot be quoted: the service is given one address it will refuse, never two.
    expect(made("dana@acme.test,evil.test>")).toBe("dana@acme.test%2Cevil.test%3E");
    // Those encodeURIComponent leaves as they are too: "x@b.test(c)" may be read as a comment after "x@b.test".
    expect(made("dana@acme.test(c)!'*~")).toBe("dana@acme.test%28c%29%21%27%2A%7E");
  });

  it("The other messages of wording.md, with their link and time", () => {
    const common = { installation: "Acme\nSecurity", sender: SENDER, recipient: "robin@acme.test", name: "Robin\u2029New" };
    const link = "https://survey.acme.test/reset#made-up";
    const from = `"Acme Security" <${SENDER}>`;
    const parts = { fromName: "Acme Security", fromAddress: SENDER };
    const end = "\n\nSent by Site Survey Design for Acme Security.";
    expect(resetMessage({ ...common, link })).toEqual({
      from,
      ...parts,
      to: "robin@acme.test",
      subject: "Reset your password for Acme Security",
      text:
        "Hello Robin New,\n\nSomeone asked to reset the password of your account on Acme Security. To set a new password, open this link:\n\n" +
        `${link}\n\nIt works once, for 1 hour. If you did not ask for this, ignore this message: your password has not changed.${end}`,
    });
    expect(invitationMessage({ ...common, link, inviter: "Dana\tAdmin", expiresAt: Date.UTC(2026, 11, 7, 9, 5) })).toEqual({
      from,
      ...parts,
      to: "robin@acme.test",
      subject: "Dana Admin invited you to Acme Security",
      text:
        "Hello Robin New,\n\nDana Admin invited you to Acme Security on Site Survey Design. To set your password and sign in, open this link:\n\n" +
        `${link}\n\nIt works once, until 7 December 2026, 09:05 UTC. If you did not expect this, ignore this message.${end}`,
    });
    expect(resetNoticeMessage({ ...common, administrator: "Dana Admin" })).toEqual({
      from,
      ...parts,
      to: "robin@acme.test",
      subject: "A password reset was issued for your account on Acme Security",
      text:
        "Hello Robin New,\n\nDana Admin issued a link to reset the password of your account on Acme Security. Your current password works until that link is used.\n\n" +
        `If you did not ask for this, speak to an administrator you know.${end}`,
    });
  });
});

describe("Refused before anything is counted or sent", { timeout: 120_000 }, () => {
  /** Everything a refused test must leave as it was. */
  const snapshot = (installed: Installed) =>
    runInDurableObject(installed.stub, (instance: Installation, state) =>
      JSON.stringify([
        ...[EMAIL_SETTINGS_TABLE, EMAIL_SENDS_TABLE, EMAIL_LIMIT_NOTES_TABLE, SETTINGS_SECRETS_TABLE, DEPLOYMENT_KEY_TABLE].map((table) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray()),
        instance.activityLog.read({}, null, 500).entries,
      ]),
    );

  it("Off; stale, before off and the key; the version is asked for", async () => {
    const off = await administrator("off");
    const before = await snapshot(off.installed);
    expect(refusal(await test(off, 1))).toEqual(refusedAs("email_off"));
    expect(refusal(await test(off, 2))).toEqual(refusedAs("settings_changed"));
    const missing = await post(off.installed.env, PATH, { accountId: off.accountId }, { cookies: off.cookies });
    expect(((await missing.json()) as { error: unknown }).error).toMatchObject({ code: "invalid_input", field: "version" });
    expect((await snapshot(off.installed)) === before, "off: nothing written").toBe(true);
    const { admin } = await withEmailOn("stale");
    const stored = await snapshot(admin.installed);
    for (const version of [1, 3]) {
      expect(refusal(await test(admin, version))).toEqual(refusedAs("settings_changed"));
      expect(refusal(await test(admin, version, { env: { ...admin.installed.env, DEPLOYMENT_KEY: newDeploymentKey() } as Env }))).toEqual(refusedAs("settings_changed"));
    }
    expect((await snapshot(admin.installed)) === stored, "stale: nothing written").toBe(true);
    expect(await messagesTo(admin.email)).toEqual([]);
  });

  it("The saved key's row missing: settings_changed for an old version, email_off for the current one, nothing counted or written", async () => {
    const { admin } = await withEmailOn("key-row-missing");
    await exec(admin.installed, `DELETE FROM ${SETTINGS_SECRETS_TABLE}`);
    const before = await snapshot(admin.installed);
    expect([refusal(await test(admin, 1)), refusal(await test(admin, 2))]).toEqual([refusedAs("settings_changed"), refusedAs("email_off")]);
    expect((await snapshot(admin.installed)) === before, "nothing written").toBe(true);
    expect(await sends(admin.installed)).toEqual([]);
  });

  it("Not signed in, standard, another account's page, owing set-up, wrong origin: the gate's refusals, the recipient never taken from the input", async () => {
    const { admin } = await withEmailOn("gate");
    const standard = await gateAccountOn(admin.installed, { email: `sam-${crypto.randomUUID()}@acme.test`, name: "Sam Standard" });
    const before = await snapshot(admin.installed);
    expect(refusal(await test(admin, 2, { cookies: {} }))).toEqual(refusedAs("not_signed_in"));
    expect(refusal(await test(standard))).toEqual(refusedAs("administrator_only"));
    expect(refusal(await test({ ...admin, accountId: standard.accountId }))).toEqual(refusedAs("account_changed"));
    expect(refusal(await test(admin, 2, { origin: "https://elsewhere.example" }))).toEqual(refusedAs("origin_refused"));
    expect(refusal(await test(admin, 2, { header: null }))).toEqual(refusedAs("origin_refused"));
    const named = await post(admin.installed.env, PATH, { accountId: admin.accountId, version: 2, recipient: standard.email }, { cookies: admin.cookies });
    expect(((await named.json()) as { error: { code: string } }).error.code).toBe("invalid_input");
    await exec(
      admin.installed,
      `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, session_idle_minutes, invitation_days, standard_users_create, require_two_step) VALUES (1, 1440, 7, 0, 1)`,
    );
    expect(refusal(await test(admin))).toEqual(refusedAs("two_step_setup_required"));
    expect((await snapshot(admin.installed)) === before, "nothing written").toBe(true);
    for (const email of [admin.email, standard.email]) expect(await messagesTo(email)).toEqual([]);
  });

  it("Deployment key missing or different, or a saved key that no longer decrypts: deployment_key_*, the last failure set to not prepared and nothing else written; refused callers and a stale page write nothing", async () => {
    const { admin } = await withEmailOn("no-key");
    const standard = await gateAccountOn(admin.installed, { email: `sam-${crypto.randomUUID()}@acme.test`, name: "Sam Standard" });
    expect((await testOk(admin)).email!.working).toBe(true);
    const without = { ...admin.installed.env, DEPLOYMENT_KEY: undefined } as unknown as Env;
    const other = { ...admin.installed.env, DEPLOYMENT_KEY: newDeploymentKey() } as Env;
    const clearFailure = () => exec(admin.installed, `UPDATE ${EMAIL_SETTINGS_TABLE} SET last_failure_at = NULL, last_failure = NULL WHERE id = 1`);
    const before = await snapshot(admin.installed);
    expect(refusal(await test(admin, 2, { env: without, cookies: {} }))).toEqual(refusedAs("not_signed_in"));
    expect(refusal(await test(standard, 2, { env: without }))).toEqual(refusedAs("administrator_only"));
    expect(refusal(await test(admin, 1, { env: without }))).toEqual(refusedAs("settings_changed"));
    expect((await snapshot(admin.installed)) === before, "refused before the key: nothing written").toBe(true);

    /** The refusal, the failure recorded with email still working, then, that failure cleared, everything as before. */
    const notPrepared = async (what: string, env: Env, code: RefusalCode) => {
      const stored = await snapshot(admin.installed);
      const started = Date.now();
      expect(refusal(await test(admin, 2, { env })), what).toEqual(refusedAs(code));
      const { working, lastFailure } = await group(admin);
      expect([working, lastFailure?.failure], what).toEqual([true, { outcome: "not_prepared" }]);
      expect(Date.parse(lastFailure!.at), what).toBeGreaterThanOrEqual(started);
      await clearFailure();
      expect((await snapshot(admin.installed)) === stored, `${what}: nothing else written`).toBe(true);
    };
    await notPrepared("no deployment key", without, "deployment_key_mismatch");
    await notPrepared("another deployment key", other, "deployment_key_mismatch");
    // The ciphertext names its service (D-27): rows mixed up in storage never give one service the other's key.
    await exec(admin.installed, `UPDATE ${EMAIL_SETTINGS_TABLE} SET service = 'postmark' WHERE id = 1`);
    await notPrepared("a key that does not decrypt", admin.installed.env, "deployment_key_mismatch");
    await exec(admin.installed, `DELETE FROM ${DEPLOYMENT_KEY_TABLE}`);
    await notPrepared("no deployment key and no fingerprint", without, "deployment_key_missing");
    expect(await sends(admin.installed), "only the first, accepted test is counted").toHaveLength(1);
    expect(await messagesTo(admin.email)).toHaveLength(1);
  });

  it("Group changed while the key is decrypted: the details read before are never used with the new version", async () => {
    const { admin } = await withEmailOn("changed-early");
    const read = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.email.readDetails(admin.installed.env.DEPLOYMENT_KEY));
    await save(admin, { version: 2, service: "postmark", sender: SENDER, key: madeKey() });
    const codes = await runInDurableObject(admin.installed.stub, (instance: Installation) =>
      [2, 3].map((version) => {
        try {
          return Object.keys(instance.email.detailsAt(version, read));
        } catch (error) {
          return (error as { code?: string }).code;
        }
      }),
    );
    expect(codes).toEqual(["settings_changed", "settings_changed"]);
  });
  it("The recipient is the administrator's email as stored at the send", async () => {
    const { admin } = await withEmailOn("stored-email");
    const moved = `moved-${crypto.randomUUID()}@acme.test`;
    await exec(admin.installed, `UPDATE ${USERS_TABLE} SET email = ? WHERE id = ?`, moved, admin.accountId);
    expect((await testOk(admin)).recipient).toBe(moved);
    expect([(await messagesTo(moved)).length, (await messagesTo(admin.email)).length]).toEqual([1, 0]);
  });
});
