import { env as testEnv } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { REFUSALS, type RefusalCode } from "../shared/refusal";
import { APP_HEADER, APP_HEADER_VALUE, ROUTE_LIST, ROUTES, type RouteDeclaration } from "../shared/routes";
import { toBase64Url } from "../server/auth/session";
import { invitationMessage, resetNoticeMessage } from "../server/email/messages";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import { EMAIL_LIMIT_NOTES_TABLE, EMAIL_SENDS_TABLE, EMAIL_SETTINGS_TABLE, EMAIL_WAITING_TABLE } from "../server/installation/emailStore";
import type { Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { INSTALLATION_SETTINGS_TABLE } from "../server/installation/settingsStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { messageArrived, messagesTo, releaseHeld, standInAnswers, type ReceivedMessage } from "./email-helpers";
import {
  asAdmin,
  asked,
  captureConsole,
  drained,
  dueIn,
  entriesOf,
  finished,
  inObject,
  issued,
  madeEmail,
  madePassword,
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
  tested,
  versionOf,
  waiting,
  worldOf,
  type Person,
  type World,
} from "./forgot-helpers";
import { rawObjectCall } from "./helpers";
import { gateAccountOn, ORIGIN, post, signIn, type RequestOptions } from "./signin-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// Emailing an invitation, and the owner's notice (story 1.17, spec 6; D-8, D-10, D-13, D-15). Owns
// criteria 10 and 14a, with parts of 7 and 20. Each row of the spec's matrix has a test whose name starts
// with the row's scenario.
//
// - Time is the object's email clock, set two hours ahead and moved by the test (forgot-helpers.ts), so
//   the alarm an issue sets lies hours away and never runs beside a run the test drives. An
//   administrator's own sends (the test message, an invitation) count at the real time.
// - Every request goes to the stand-in on this machine (email-stand-in.mjs).
// - Secrets, links, keys and typed emails are made at run time and never printed: a check that could meet
//   one compares booleans and names its place. The console is captured, and no line may hold one.

captureConsole();

const EMAIL_IT_PATH = "/api/v1/invitations/email";
const NOTICE_DETAIL = "The email telling the account's owner that an administrator issued a reset link was not sent or not confirmed.";

/** The route as declared, read by its id, so this file loads before the route exists. */
const declared = (): RouteDeclaration | undefined => (ROUTES as unknown as Record<string, RouteDeclaration>).invitationEmail;

interface Invited {
  email: string;
  name: string;
  link: string;
  secret: string;
  expiresAt: string;
}

/** Invites a person through the route, as Ann; answers the link and its secret, both kept out of every log. */
async function invited(world: World, email = madeEmail("robin"), name = "Robin New"): Promise<Invited> {
  const response = await post(world.installed.env, ROUTES.invite.path, { accountId: world.admin.accountId, email, name, role: "standard" }, { cookies: world.admin.cookies });
  await ok(response.clone(), "the invitation");
  const { link, expiresAt } = (await response.json()) as { link: string; expiresAt: string };
  const secret = link.slice(link.indexOf("#") + 1);
  neverLogged.push(secret, link);
  return { email, name, link, secret, expiresAt };
}

interface Answer {
  status: number;
  code: string | null;
  body: Record<string, unknown> | null;
  /** Whether the reply's text holds the secret sent: it never may. */
  holdsSecret: boolean;
  text: string;
}

/** "Email it" through the route, as Ann unless said. */
async function emailIt(world: World, secret: string, options: RequestOptions & { env?: Env; accountId?: string } = {}): Promise<Answer> {
  const { env, accountId, ...request } = options;
  const response = await post(env ?? world.installed.env, EMAIL_IT_PATH, { accountId: accountId ?? world.admin.accountId, secret }, { cookies: world.admin.cookies, ...request });
  const text = await response.text();
  const parsed = JSON.parse(text) as Record<string, unknown> & { error?: { code: string } };
  return {
    status: response.status,
    code: response.status === 200 ? null : (parsed.error?.code ?? "none"),
    body: response.status === 200 ? parsed : null,
    holdsSecret: secret.length > 0 && text.includes(secret),
    text,
  };
}

const refusedAs = (code: RefusalCode) => ({ status: REFUSALS[code].status, code, body: null, holdsSecret: false });
const refusalOf = ({ status, code, body, holdsSecret }: Answer) => ({ status, code, body, holdsSecret });

/** The reply of an accepted send to `email`. */
const accepted = (email: string) => ({ status: 200, code: null, body: { outcome: "accepted", status: 200, recipient: email }, holdsSecret: false });

const sendsOf = (world: World) => rows(world, `SELECT kind, account_id FROM ${EMAIL_SENDS_TABLE} ORDER BY id`);

/** Everything a refused send must leave as it was: the counts, the group, the notes, what waits, and Activity. Compared as a boolean. */
const snapshot = (world: World) =>
  inObject(world, (instance, state) =>
    JSON.stringify([
      ...[EMAIL_SENDS_TABLE, EMAIL_SETTINGS_TABLE, EMAIL_LIMIT_NOTES_TABLE, EMAIL_WAITING_TABLE].map((table) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray()),
      instance.activityLog.read({}, null, 500).entries,
    ]),
  );

/** The installation's stored name and public address. */
async function stored(world: World): Promise<{ installation: string; address: string }> {
  const [row] = await rows(world, `SELECT installation_name, public_address FROM ${SETTINGS_TABLE} WHERE id = 1`);
  return { installation: String(row!.installation_name), address: String(row!.public_address) };
}

/** The text a received message holds, whichever service took it. */
const textOf = (message: ReceivedMessage | undefined) => String(message?.body.text ?? message?.body.TextBody ?? "");

/** The invitation link a received message holds, kept out of every failure and log. */
function invitationLinkIn(message: ReceivedMessage | undefined): string {
  const found = /^(\S*\/invite#\S+)$/m.exec(textOf(message));
  if (!found) throw new Error("The message holds no invitation link.");
  neverLogged.push(found[1]!);
  return found[1]!;
}

const invitationReads = async (world: World, secret: string) => {
  const response = await post(world.installed.env, ROUTES.invitationRead.path, { secret });
  return response.status === 200 ? "works" : ((await response.json()) as { error: { code: string } }).error.code;
};

/** Fills the hour's 100 at the email clock's time, which every later claim of a test still counts. */
const filled = (world: World) => inObject(world, (instance) => void Array.from({ length: 100 }, () => instance.email.claim("test", null, world.time.now)));

const noticesNotSent = (world: World) => entriesOf(world, "reset_notice_not_sent");

/** Stops the object as another release's call does, and starts it again on the test's clock. */
async function stopped(world: World, running?: Promise<unknown>): Promise<void> {
  running?.catch(() => {});
  await expect(rawObjectCall(world.installed.stub, "setupState", "0.0.0-another-release")).rejects.toThrow();
  world.installed.stub = testEnv.INSTALLATION.get(world.installed.stub.id);
  await setClock(world);
}

/** Waits for what the object's code sets. */
const until = (met: () => boolean) => expect.poll(met, { timeout: 10_000, interval: 10 }).toBe(true);
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 10));

const broken = () => {
  throw new Error("made to fail");
};

/** Replaces one method of the object's parts for its next call alone. */
function once<T extends object, K extends keyof T>(part: T, name: K, replacement: (original: T[K]) => T[K]): void {
  const original = (part[name] as (...args: unknown[]) => unknown).bind(part) as T[K];
  part[name] = ((...args: unknown[]) => {
    part[name] = original;
    return (replacement(original) as (...given: unknown[]) => unknown)(...args);
  }) as T[K];
}

/** One `reset_notice_not_sent` entry about `person`, by Ann, in wording.md's words, marked as hers through Administration. */
function expectNoticeEntry(world: World, entries: ActivityEntry[], person: Person, what: string): void {
  expect(entries, what).toHaveLength(1);
  const [entry] = entries;
  expect(entry, what).toMatchObject({
    actor: { kind: "account", id: world.admin.accountId, name: "Ann Admin", email: world.admin.email, via: null },
    subject: { id: person.accountId, name: person.name },
    networkAddress: null,
    detail: { viaAdministration: true },
  });
  expect(describeEntry(entry!, (iso) => iso), what).toEqual({ who: "Ann Admin", what: "Reset notice not sent", detail: `Account: ${person.name} (${person.email}). ${NOTICE_DETAIL}` });
  expect(marksOf(entry!), what).toEqual(["administrative"]);
}

describe("the route", () => {
  it("is the administrator-only POST beside the invitation's, binding the page and counting as use, with its summary word for word", () => {
    const route = declared();
    expect(route, "the route is declared").toBeDefined();
    expect([route!.id, route!.method, route!.path, route!.class, route!.bindsAccount, route!.countsAsUse]).toEqual([
      "invitationEmail",
      "POST",
      EMAIL_IT_PATH,
      "administratorOnly",
      true,
      true,
    ]);
    expect(ROUTE_LIST.filter((candidate) => candidate.path === EMAIL_IT_PATH)).toHaveLength(1);
    expect(route!.summary).toBe("Sends a live invitation's link, given its secret, to the invited email; answers whether the service accepted it.");
  });
});

describe("emailing an invitation (D-10; criteria 7 and 20)", { timeout: 120_000 }, () => {
  it("Accepted: one message to its email, in wording.md's words, whose link is the invitation's own and opens its page; one count, no entry", async () => {
    const world = await worldOf("invitation-accepted");
    const robin = await invited(world);
    const entriesBefore = (await inObject(world, (instance) => instance.activityLog.read({}, null, 500).entries)).length;
    const startedAt = Date.now();
    const answer = await emailIt(world, robin.secret);
    expect(refusalOf(answer)).toEqual(accepted(robin.email));
    expect(Object.keys(answer.body!).sort()).toEqual(["outcome", "recipient", "status"]);

    const received = await messagesTo(robin.email);
    expect(received).toHaveLength(1);
    const { installation, address } = await stored(world);
    const expected = invitationMessage({
      installation,
      sender: SENDER,
      recipient: robin.email,
      name: robin.name,
      inviter: "Ann Admin",
      link: `${address.replace(/\/+$/, "")}/invite#${robin.secret}`,
      expiresAt: Date.parse(robin.expiresAt),
    });
    expect(received[0]!.body.to).toEqual([robin.email]);
    expect([received[0]!.body.from, received[0]!.body.subject]).toEqual([expected.from, expected.subject]);
    expect(textOf(received[0]) === expected.text, "the message is wording.md's, with the stored row's values").toBe(true);
    expect(invitationLinkIn(received[0]) === robin.link, "the message's link is the one the invite answered").toBe(true);
    expect(await invitationReads(world, robin.secret)).toBe("works");

    expect(await sendsOf(world)).toContainEqual({ kind: "invitation", account_id: null });
    expect(Date.parse((await inObject(world, (instance) => instance.email.group().lastAcceptedAt))!)).toBeGreaterThanOrEqual(startedAt);
    // An emailed invitation is not logged (D-15).
    expect((await inObject(world, (instance) => instance.activityLog.read({}, null, 500).entries)).length).toBe(entriesBefore);
    // Nothing waits and nothing is scheduled: the send was made while the administrator waited.
    expect([await waiting(world), await dueIn(world)]).toEqual([[], null]);
  });

  it("Any administrator holding the link may send it: the message still names the inviter, from the stored row", async () => {
    const world = await worldOf("invitation-other-admin");
    const robin = await invited(world);
    const other = await gateAccountOn(world.installed, { email: madeEmail("olga"), name: "Olga Other", role: "administrator" });
    const answer = await emailIt(world, robin.secret, { accountId: other.accountId, cookies: other.cookies });
    expect(refusalOf(answer)).toEqual(accepted(robin.email));
    const [message] = await messagesTo(robin.email);
    expect(message!.body.subject).toBe(`Ann Admin invited you to ${(await stored(world)).installation}`);
  });

  it("Again: pressed twice, two messages and two counts", async () => {
    const world = await worldOf("invitation-again");
    const robin = await invited(world);
    for (const what of ["first", "again"]) expect(refusalOf(await emailIt(world, robin.secret)), what).toEqual(accepted(robin.email));
    expect(await messagesTo(robin.email)).toHaveLength(2);
    expect((await sendsOf(world)).filter((row) => row.kind === "invitation")).toHaveLength(2);
  });

  it("Cancelled, used, replaced, expired, unknown: nothing counted or sent; the secret never repeated", async () => {
    const world = await worldOf("invitation-unusable");
    const cases: [string, () => Promise<string>, RefusalCode][] = [
      [
        "cancelled",
        async () => {
          const robin = await invited(world);
          await rows(world, `UPDATE ${INVITATIONS_TABLE} SET cancelled_at = ? WHERE email = ?`, Date.now(), robin.email);
          return robin.secret;
        },
        "invitation_cancelled",
      ],
      [
        "used",
        async () => {
          const robin = await invited(world);
          await ok(await post(world.installed.env, ROUTES.acceptInvite.path, { secret: robin.secret, name: robin.name, password: madePassword() }), "the acceptance");
          return robin.secret;
        },
        "invitation_unusable",
      ],
      [
        "replaced",
        async () => {
          const robin = await invited(world);
          await invited(world, robin.email, robin.name);
          return robin.secret;
        },
        "invitation_unusable",
      ],
      [
        "expired",
        async () => {
          const robin = await invited(world);
          await rows(world, `UPDATE ${INVITATIONS_TABLE} SET expires_at = ? WHERE email = ?`, Date.now() - 1, robin.email);
          return robin.secret;
        },
        "invitation_unusable",
      ],
      [
        "unknown",
        async () => {
          const secret = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
          neverLogged.push(secret);
          return secret;
        },
        "invitation_unusable",
      ],
    ];
    for (const [what, made, code] of cases) {
      const secret = await made();
      const before = await snapshot(world);
      expect(refusalOf(await emailIt(world, secret)), what).toEqual(refusedAs(code));
      expect((await snapshot(world)) === before, `${what}: nothing counted, noted or written`).toBe(true);
    }
    const emails = (await rows(world, `SELECT email FROM ${INVITATIONS_TABLE}`)).map((row) => String(row.email));
    for (const email of emails) expect(await messagesTo(email)).toEqual([]);
  });

  it("A malformed secret is refused without asking the object", async () => {
    const world = await worldOf("invitation-malformed");
    const before = world.installed.calls.get("emailInvitation") ?? 0;
    for (const secret of ["short", "x".repeat(44), `${"A".repeat(42)}=`]) {
      expect(refusalOf(await emailIt(world, secret)), secret.length.toString()).toEqual(refusedAs("invitation_unusable"));
    }
    expect(world.installed.calls.get("emailInvitation") ?? 0).toBe(before);
    const empty = await emailIt(world, "");
    expect([empty.status, empty.code]).toEqual([400, "invalid_input"]);
  });

  it("Over the limit (20): 100 in the hour, nothing sent and one entry; the invitation still works; a notice then is dropped with its entry", async () => {
    const world = await worldOf("invitation-limit");
    const robin = await invited(world);
    await filled(world);
    for (const what of ["the hundred and first", "again"]) {
      expect(refusalOf(await emailIt(world, robin.secret)), what).toEqual(refusedAs("email_limit"));
      const limits = await entriesOf(world, "email_limit_reached");
      expect(limits, what).toHaveLength(1);
      expect(limits[0], what).toMatchObject({
        actor: { kind: "account", id: world.admin.accountId, name: "Ann Admin", email: world.admin.email, via: null },
        detail: { limit: "installation", viaAdministration: true },
      });
    }
    expect([await messagesTo(robin.email), (await sendsOf(world)).filter((row) => row.kind === "invitation")]).toEqual([[], []]);
    expect(await invitationReads(world, robin.secret)).toBe("works");

    const tess = await personOf(world);
    const link = await issued(world, tess);
    await next(world);
    await finished(world);
    expect(await messagesTo(tess.email)).toEqual([]);
    expectNoticeEntry(world, await noticesNotSent(world), tess, "the notice over the limit");
    // The job's clock is two hours on from the press's, so its run names the limit again, by the issuer.
    const [, byTheJob, ...more] = await entriesOf(world, "email_limit_reached");
    expect([byTheJob?.actor.id, byTheJob?.detail, more]).toEqual([world.admin.accountId, { limit: "installation", viaAdministration: true }, []]);
    expect(await readLink(world, link)).toBe("works");
  });

  it("Every kind counts (20): one test, reset, notice and invitation, four counts; a notice counts in the 100 and not in an account's 3", async () => {
    const world = await worldOf("every-kind");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    await rows(world, `DELETE FROM ${EMAIL_SENDS_TABLE}`);
    // The job's two first, on its clock; then the administrator's two, at the real time.
    await asked(world, tess.email);
    await issued(world, otto);
    await drained(world);
    await tested(world, 2);
    const robin = await invited(world);
    expect(refusalOf(await emailIt(world, robin.secret))).toEqual(accepted(robin.email));
    expect((await sendsOf(world)).map((row) => row.kind).sort()).toEqual(["invitation", "reset", "reset_notice", "test"]);

    // Otto's notice is counted, and his 3 reset messages still go.
    for (let count = 0; count < 3; count += 1) {
      await asked(world, otto.email);
      await drained(world);
    }
    const ottos = (await sendsOf(world)).filter((row) => row.account_id === otto.accountId).map((row) => row.kind);
    expect(ottos).toEqual(["reset_notice", "reset", "reset", "reset"]);
    expect(await messagesTo(otto.email)).toHaveLength(4);
    expect(await entriesOf(world, "email_limit_reached")).toEqual([]);
  });

  it("The cap of 200 new requests does not hold a notice back", async () => {
    const world = await worldOf("notice-cap");
    const tess = await personOf(world);
    await inObject(world, (instance) => {
      for (let count = 0; count < 201; count += 1) instance.email.countRequest("unknown", world.time.now);
    });
    expect(await inObject(world, (instance) => instance.email.resetsFull(world.time.now))).toBe(true);
    await issued(world, tess);
    expect((await waiting(world)).filter((row) => row.kind === "reset_notice")).toHaveLength(1);
    await next(world);
    expect(await messagesTo(tess.email)).toHaveLength(1);
  });

  it("Forged host: a forged Host, X-Forwarded-Host and Forwarded, or a request on a forged host, change nothing in the link sent", async () => {
    const world = await worldOf("invitation-forged");
    await rows(world, `UPDATE ${SETTINGS_TABLE} SET public_address = 'https://stored.acme.test/' WHERE id = 1`);
    const robin = await invited(world);
    const cookie = Object.entries(world.admin.cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    const body = JSON.stringify({ accountId: world.admin.accountId, secret: robin.secret });
    const forgedHeaders = { "x-forwarded-host": "forged.example", forwarded: "host=forged.example;proto=https" };
    const onOrigin = new Request(ORIGIN + EMAIL_IT_PATH, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, [APP_HEADER]: APP_HEADER_VALUE, cookie, host: "forged.example", ...forgedHeaders },
      body,
    });
    const FORGED_ORIGIN = "https://forged.example";
    const onForgedHost = new Request(FORGED_ORIGIN + EMAIL_IT_PATH, {
      method: "POST",
      headers: { "content-type": "application/json", origin: FORGED_ORIGIN, [APP_HEADER]: APP_HEADER_VALUE, cookie, ...forgedHeaders },
      body,
    });
    expect(new URL(onForgedHost.url).host).toBe("forged.example");
    for (const request of [onOrigin, onForgedHost]) {
      const response = await handleRequest(request, world.installed.env);
      expect(response.status, request.url.slice(0, 22)).toBe(200);
      await response.arrayBuffer();
    }
    const received = await messagesTo(robin.email);
    expect(received).toHaveLength(2);
    for (const message of received) {
      expect(invitationLinkIn(message) === `https://stored.acme.test/invite#${robin.secret}`, "the link is on the stored address").toBe(true);
    }
  });

  it("Refused, unconfirmed: the outcome and the status, never the service's words; not repeated; words and link in no reply or log", async () => {
    const world = await worldOf("invitation-refused");
    for (const [status, outcome] of [
      [422, "refused"],
      [502, "unconfirmed"],
    ] as const) {
      const robin = await invited(world);
      const words = `Refused ${robin.link} ${crypto.randomUUID()}`;
      neverLogged.push(words);
      await standInAnswers(robin.email, { status, body: JSON.stringify({ message: words }) });
      const calls = world.installed.calls.get("emailInvitation") ?? 0;
      const answer = await emailIt(world, robin.secret);
      expect(refusalOf(answer), String(status)).toEqual({ status: 200, code: null, body: { outcome, status, recipient: robin.email }, holdsSecret: false });
      expect(answer.text.includes(words) || answer.text.includes("Refused"), `${status}: the service's words in the reply`).toBe(false);
      expect(world.installed.calls.get("emailInvitation"), String(status)).toBe(calls + 1);
      expect(await messagesTo(robin.email), String(status)).toHaveLength(1);
      const failure = (await inObject(world, (instance) => instance.email.group().lastFailure))!.failure;
      expect(failure, String(status)).toEqual(outcome === "refused" ? { outcome, status } : { outcome });
    }
  });

  it("Unconfirmed: no answer in the time allowed is not known, and not repeated", async () => {
    const world = await worldOf("invitation-hung");
    const robin = await invited(world);
    await standInAnswers(robin.email, { hold: true });
    await inObject(world, ({ email }) => {
      email.outside = { ...email.outside, clock: { ...email.outside.clock, after: () => AbortSignal.timeout(100) } };
    });
    const answer = await emailIt(world, robin.secret);
    await releaseHeld(robin.email);
    expect(refusalOf(answer)).toEqual({ status: 200, code: null, body: { outcome: "unconfirmed", status: null, recipient: robin.email }, holdsSecret: false });
    expect([world.installed.calls.get("emailInvitation"), (await messagesTo(robin.email)).length]).toEqual([1, 1]);
  });

  it("Another release's call during the send: the object stops; one message, one count, the reply is unconfirmed and holds nothing else", async () => {
    const world = await worldOf("invitation-stopped");
    const robin = await invited(world);
    await standInAnswers(robin.email, { hold: true });
    const sending = emailIt(world, robin.secret);
    await messageArrived(robin.email);
    await stopped(world);
    const answer = await sending;
    await releaseHeld(robin.email);
    expect(refusalOf(answer)).toEqual({ status: 200, code: null, body: { outcome: "unconfirmed", status: null, recipient: null }, holdsSecret: false });
    expect(world.installed.calls.get("emailInvitation")).toBe(1);
    expect(await messagesTo(robin.email)).toHaveLength(1);
    expect((await sendsOf(world)).filter((row) => row.kind === "invitation")).toHaveLength(1);
  });

  it("Off or not tested: nothing sent, email_off, before the invitation is read", async () => {
    for (const state of ["off", "saved"] as const) {
      const world = await worldOf(`invitation-${state}`, state);
      const robin = await invited(world);
      const unknown = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
      neverLogged.push(unknown);
      const before = await snapshot(world);
      for (const secret of [robin.secret, unknown]) expect(refusalOf(await emailIt(world, secret)), state).toEqual(refusedAs("email_off"));
      expect((await snapshot(world)) === before, `${state}: nothing written`).toBe(true);
      expect(await messagesTo(robin.email)).toEqual([]);
    }
  });

  it("The deployment key, after the invitation and before the limit: refused, nothing counted, the last failure not prepared", async () => {
    const world = await worldOf("invitation-key");
    const robin = await invited(world);
    const other = { ...world.installed.env, DEPLOYMENT_KEY: newDeploymentKey() } as Env;
    const unknown = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    neverLogged.push(unknown);
    expect(refusalOf(await emailIt(world, unknown, { env: other })), "the invitation first").toEqual(refusedAs("invitation_unusable"));
    await filled(world);
    const sends = (await sendsOf(world)).length;
    expect(refusalOf(await emailIt(world, robin.secret, { env: other })), "the key before the limit").toEqual(refusedAs("deployment_key_mismatch"));
    expect([(await sendsOf(world)).length, await entriesOf(world, "email_limit_reached"), await messagesTo(robin.email)]).toEqual([sends, [], []]);
    const { working, lastFailure } = await inObject(world, (instance) => instance.email.group());
    expect([working, lastFailure?.failure]).toEqual([true, { outcome: "not_prepared" }]);
  });

  it("Group saved and tested again during the send's await: email_off, nothing counted or sent, and the new group's marks untouched", async () => {
    const world = await worldOf("invitation-group-changed");
    const robin = await invited(world);
    let [read, changed] = [false, false];
    await inObject(world, (instance) =>
      once(instance.email, "readDetails", (original) => async (key) => {
        const details = await original(key);
        read = true;
        while (!changed) await pause();
        return details;
      }),
    );
    const sending = emailIt(world, robin.secret);
    await until(() => read);
    await asAdmin(world, ROUTES.settingsEmail.path, { version: 2, service: "resend", sender: "plans@acme.test" });
    await tested(world, 3);
    const group = await inObject(world, (instance) => instance.email.group());
    changed = true;
    expect(refusalOf(await sending)).toEqual(refusedAs("email_off"));
    expect((await sendsOf(world)).filter((row) => row.kind === "invitation")).toEqual([]);
    expect(await messagesTo(robin.email)).toEqual([]);
    const after = await inObject(world, (instance) => instance.email.group());
    expect([after.version, after.working, after.lastAcceptedAt, after.lastFailure]).toEqual([3, true, group.lastAcceptedAt, null]);
  });

  it("Standard user, another account's page, owing set-up, not signed in, wrong origin: the gate's refusals, the secret not repeated, nothing counted", async () => {
    const world = await worldOf("invitation-gate");
    const robin = await invited(world);
    const standard = await gateAccountOn(world.installed, { email: madeEmail("sam"), name: "Sam Standard" });
    const before = await snapshot(world);
    expect(refusalOf(await emailIt(world, robin.secret, { cookies: {} }))).toEqual(refusedAs("not_signed_in"));
    expect(refusalOf(await emailIt(world, robin.secret, { accountId: standard.accountId, cookies: standard.cookies }))).toEqual(refusedAs("administrator_only"));
    expect(refusalOf(await emailIt(world, robin.secret, { accountId: standard.accountId }))).toEqual(refusedAs("account_changed"));
    expect(refusalOf(await emailIt(world, robin.secret, { origin: "https://elsewhere.example" }))).toEqual(refusedAs("origin_refused"));
    expect(refusalOf(await emailIt(world, robin.secret, { header: null }))).toEqual(refusedAs("origin_refused"));
    // A recipient, a name or a text is never taken from the request.
    for (const extra of [{ recipient: standard.email }, { name: "Someone" }, { text: "Hello" }]) {
      const named = await post(world.installed.env, EMAIL_IT_PATH, { accountId: world.admin.accountId, secret: robin.secret, ...extra }, { cookies: world.admin.cookies });
      const text = await named.text();
      expect([named.status, (JSON.parse(text) as { error: { code: string } }).error.code, text.includes(robin.secret)], Object.keys(extra)[0]).toEqual([400, "invalid_input", false]);
    }
    await rows(
      world,
      `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, session_idle_minutes, invitation_days, standard_users_create, require_two_step) VALUES (1, 1440, 7, 0, 1)`,
    );
    expect(refusalOf(await emailIt(world, robin.secret))).toEqual(refusedAs("two_step_setup_required"));
    expect((await snapshot(world)) === before, "nothing written").toBe(true);
    for (const email of [robin.email, standard.email]) expect(await messagesTo(email)).toEqual([]);
  });
});

describe("the owner's notice (D-8; criterion 10)", { timeout: 120_000 }, () => {
  it("Notice (10): the owner's message names the administrator and holds no link; the issue's reply is unchanged and its link still works", async () => {
    const world = await worldOf("notice");
    const tess = await personOf(world);
    const response = await post(world.installed.env, ROUTES.accountResetLink.path, { accountId: world.admin.accountId, userId: tess.accountId }, { cookies: world.admin.cookies });
    await ok(response.clone(), "the issue");
    const reply = (await response.json()) as Record<string, unknown>;
    const link = String(reply.link);
    const secret = link.slice(link.indexOf("#") + 1);
    neverLogged.push(link, secret);
    expect(Object.keys(reply).sort()).toEqual(["expiresAt", "link", "linkId", "replaced"]);

    const [row, ...more] = await waiting(world);
    expect(more).toEqual([]);
    expect(row).toMatchObject({ kind: "reset_notice", account_id: tess.accountId, issuer_id: world.admin.accountId, issuer_name: "Ann Admin", email: null, address: null, made_at: world.time.now });
    expect(JSON.stringify(row).includes(secret), "the waiting row holds the link's secret").toBe(false);
    expect(await dueIn(world)).toBe(2 * SECOND);

    await next(world);
    await finished(world);
    const received = await messagesTo(tess.email);
    expect(received).toHaveLength(1);
    const expected = resetNoticeMessage({ installation: (await stored(world)).installation, sender: SENDER, recipient: tess.email, name: tess.name, administrator: "Ann Admin" });
    expect([received[0]!.body.from, received[0]!.body.to, received[0]!.body.subject, textOf(received[0])]).toEqual([expected.from, [tess.email], expected.subject, expected.text]);
    expect(textOf(received[0]).includes(secret) || /#|\/reset/.test(textOf(received[0])), "the notice holds a link").toBe(false);
    expect(await readLink(world, secret)).toBe("works");
    expect(await sendsOf(world)).toContainEqual({ kind: "reset_notice", account_id: tess.accountId });
    expect(await noticesNotSent(world)).toEqual([]);
  });

  it("Notice, account deactivated before the job: none sent, and one entry; email changed before the job: sent to the new email", async () => {
    const world = await worldOf("notice-account");
    const tess = await personOf(world);
    await issued(world, tess);
    await asAdmin(world, ROUTES.accountDeactivate.path, { userId: tess.accountId, version: await versionOf(world, tess) });
    await next(world);
    await finished(world);
    expect(await messagesTo(tess.email)).toEqual([]);
    expectNoticeEntry(world, await noticesNotSent(world), tess, "deactivated");

    const otto = await personOf(world, "Otto Other");
    await issued(world, otto);
    const moved = madeEmail("otto-moved");
    await asAdmin(world, ROUTES.accountEmail.path, { userId: otto.accountId, email: moved, version: await versionOf(world, otto) });
    await next(world);
    await finished(world);
    expect([(await messagesTo(otto.email)).length, (await messagesTo(moved)).length]).toEqual([0, 1]);
    expect(await noticesNotSent(world)).toHaveLength(1);
  });

  it("Notice, service down: 503 three times, dropped with the last failure and one entry; the issue unaffected", async () => {
    const world = await worldOf("notice-down");
    const tess = await personOf(world);
    await standInAnswers(tess.email, { status: 503 });
    const link = await issued(world, tess);
    for (const [tries, wait] of [
      [1, 30 * SECOND],
      [2, 2 * MINUTE],
    ] as const) {
      await next(world);
      expect([await dueIn(world), await noticesNotSent(world)], `after try ${tries}`).toEqual([wait, []]);
    }
    await next(world);
    await finished(world);
    expect((await messagesTo(tess.email)).length).toBe(3);
    expect((await inObject(world, (instance) => instance.email.group().lastFailure))!.failure).toEqual({ outcome: "refused", status: 503 });
    expectNoticeEntry(world, await noticesNotSent(world), tess, "503 three times");
    expect(await readLink(world, link)).toBe("works");
    expect((await sendsOf(world)).filter((row) => row.kind === "reset_notice")).toHaveLength(1);
  });

  it("Notice not sent: one entry naming the account on each path, refused, not confirmed, 15 minutes, cut off by a stop, an unexpected error in steps 1, 3 and 5", async () => {
    /** The job's own private steps, replaced for one call by a test. */
    const steps = (instance: Installation) => instance.emailJob as unknown as { endCutOff: () => void; record: () => void };
    /** A notice held at the stand-in, the object stopped during its send, and started again: its row is left started. */
    const cutOff = async (world: World, tess: Person) => {
      await standInAnswers(tess.email, { hold: true });
      await issued(world, tess);
      const running = next(world);
      await messageArrived(tess.email);
      await stopped(world, running);
    };
    // Each path, and how many messages reached the stand-in: none is ever sent again.
    const paths: [string, (world: World, tess: Person) => Promise<void>, number][] = [
      [
        "refused (400)",
        async (world, tess) => {
          await standInAnswers(tess.email, { status: 400 });
          await issued(world, tess);
          await next(world);
        },
        1,
      ],
      [
        "not confirmed (502)",
        async (world, tess) => {
          await standInAnswers(tess.email, { status: 502 });
          await issued(world, tess);
          await next(world);
        },
        1,
      ],
      [
        "15 minutes old",
        async (world, tess) => {
          await issued(world, tess);
          world.time.now += 15 * MINUTE;
          await inObject(world, (instance) => instance["runDueWork"](world.time.now));
        },
        0,
      ],
      [
        "cut off by a stop",
        async (world, tess) => {
          await cutOff(world, tess);
          await inObject(world, (instance) => instance["runDueWork"](world.time.now));
          await releaseHeld(tess.email);
        },
        1,
      ],
      [
        "an unexpected error in step 1, ending a cut-off notice",
        async (world, tess) => {
          await cutOff(world, tess);
          await inObject(world, (instance) => {
            once(steps(instance), "endCutOff", () => broken);
            return instance["runDueWork"](world.time.now);
          });
          await releaseHeld(tess.email);
        },
        1,
      ],
      [
        "an unexpected error in step 3",
        async (world, tess) => {
          await issued(world, tess);
          await inObject(world, (instance) => once(instance.email, "startWaiting", () => broken));
          await next(world);
        },
        0,
      ],
      ...([
        [400, "refused"],
        [502, "not confirmed"],
      ] as const).map(
        ([status, outcome]) =>
          [
            `an unexpected error in step 5, recording a notice ${outcome} (${status})`,
            async (world: World, tess: Person) => {
              await standInAnswers(tess.email, { status });
              await issued(world, tess);
              await inObject(world, (instance) => once(steps(instance), "record", () => broken));
              await next(world);
            },
            1,
          ] as [string, (world: World, tess: Person) => Promise<void>, number],
      ),
    ];
    for (const [what, path, messages] of paths) {
      const world = await worldOf(`notice-not-sent-${what.replace(/\W+/g, "-")}`);
      const tess = await personOf(world);
      await path(world, tess);
      await finished(world, what);
      expectNoticeEntry(world, await noticesNotSent(world), tess, what);
      expect((await messagesTo(tess.email)).length, what).toBe(messages);
    }
  });

  it("An accepted notice whose result cannot be stored writes no entry: it was sent, once", async () => {
    const world = await worldOf("notice-accepted-unstored");
    const tess = await personOf(world);
    await issued(world, tess);
    await inObject(world, (instance) => once(instance.emailJob as unknown as { record: () => void }, "record", () => broken));
    await next(world);
    await finished(world);
    expect([(await messagesTo(tess.email)).length, await noticesNotSent(world)]).toEqual([1, []]);
  });

  it("Notice, group saved while it waits: changed and tested again, sent; changed and left, or turned off, dropped at 15 minutes with its entry", async () => {
    for (const [what, save] of [
      ["changed and tested again", { version: 2, service: "resend", sender: "plans@acme.test" }],
      ["changed and left", { version: 2, service: "resend", sender: "plans@acme.test" }],
      ["turned off", { version: 2, service: "off" }],
    ] as const) {
      const again = what === "changed and tested again";
      const world = await worldOf(`notice-group-${what.replace(/\W+/g, "-")}`);
      const tess = await personOf(world);
      await issued(world, tess);
      await asAdmin(world, ROUTES.settingsEmail.path, save);
      expect((await waiting(world)).map((row) => row.kind), `${what}: the notice stays (D-13)`).toEqual(["reset_notice"]);
      if (again) await tested(world, 3);
      await drained(world);
      await finished(world, what);
      expect((await messagesTo(tess.email)).length, what).toBe(again ? 1 : 0);
      if (again) expect(await noticesNotSent(world)).toEqual([]);
      else expectNoticeEntry(world, await noticesNotSent(world), tess, what);
    }
  });

  it("The issuer's name stored at issue: a notice sent after the issuer is renamed names the old name, and so does a dropped notice's entry", async () => {
    const world = await worldOf("notice-renamed-issuer");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    await standInAnswers(otto.email, { status: 400 });
    await issued(world, tess);
    await issued(world, otto);
    await asAdmin(world, ROUTES.accountName.path, { name: "Ann Renamed" });
    expect(String((await rows(world, `SELECT name FROM ${USERS_TABLE} WHERE id = ?`, world.admin.accountId))[0]!.name)).toBe("Ann Renamed");
    await drained(world);
    await finished(world);
    // (a) The notice sent names the administrator as stored at the issue.
    const [message, ...more] = await messagesTo(tess.email);
    expect(more).toEqual([]);
    const expected = resetNoticeMessage({ installation: (await stored(world)).installation, sender: SENDER, recipient: tess.email, name: tess.name, administrator: "Ann Admin" });
    expect(textOf(message)).toBe(expected.text);
    // (b) The dropped notice's entry has that name as its actor's.
    expectNoticeEntry(world, await noticesNotSent(world), otto, "refused after the rename");
  });

  it("A notice without its issuer's name is never written, and one found so is never sent with an empty name", async () => {
    const world = await worldOf("notice-issuer");
    const tess = await personOf(world);
    const refused = await inObject(world, (instance) => {
      try {
        instance.email.addWaiting({ kind: "reset_notice", accountId: tess.accountId, issuerId: world.admin.accountId, issuerName: "" }, world.time.now);
        return false;
      } catch {
        return true;
      }
    });
    expect([refused, await waiting(world)]).toEqual([true, []]);
    await issued(world, tess);
    await rows(world, `UPDATE ${EMAIL_WAITING_TABLE} SET issuer_name = NULL`);
    await next(world);
    await finished(world);
    expect(await messagesTo(tess.email)).toEqual([]);
    // Its entry names the issuer as stored now.
    expectNoticeEntry(world, await noticesNotSent(world), tess, "no issuer's name");
  });
});

describe("Email off (14a)", { timeout: 120_000 }, () => {
  it("Email off, or saved and never tested: invite, accept, issue, use and sign in write no waiting row and send no request; the replies are as before", async () => {
    for (const state of ["off", "saved"] as const) {
      const world = await worldOf(`email-off-${state}`, state);
      let fetched = 0;
      await inObject(world, ({ email }) => {
        const outside = email.outside;
        email.outside = { ...outside, fetch: (url, init) => ((fetched += 1), outside.fetch(url, init)) };
      });
      const sendsBefore = (await sendsOf(world)).length;
      const robin = await invited(world);
      const password = madePassword();
      const accepted = await post(world.installed.env, ROUTES.acceptInvite.path, { secret: robin.secret, name: robin.name, password });
      expect([accepted.status, await accepted.json()], state).toEqual([200, { name: robin.name, accountId: expect.any(String) }]);
      const [account] = await rows(world, `SELECT id FROM ${USERS_TABLE} WHERE email = ?`, robin.email);
      const person = { accountId: String(account!.id), email: robin.email, name: robin.name };
      const response = await post(world.installed.env, ROUTES.accountResetLink.path, { accountId: world.admin.accountId, userId: person.accountId }, { cookies: world.admin.cookies });
      await ok(response.clone(), `${state}: the issue`);
      const reply = (await response.json()) as Record<string, unknown>;
      expect(Object.keys(reply).sort(), state).toEqual(["expiresAt", "link", "linkId", "replaced"]);
      const link = String(reply.link);
      const secret = link.slice(link.indexOf("#") + 1);
      neverLogged.push(link, secret);
      expect([await waiting(world), await dueIn(world)], `${state}: after the issue`).toEqual([[], null]);
      const newPassword = madePassword();
      const used = await post(world.installed.env, ROUTES.resetLinkUse.path, { secret, password: newPassword });
      expect([used.status, await used.json()], `${state}: the use`).toEqual([200, {}]);
      const signedIn = await signIn(world.installed.env, robin.email, newPassword);
      expect(signedIn.status, `${state}: the sign-in`).toBe(200);
      await signedIn.arrayBuffer();
      expect([await waiting(world), await dueIn(world), await inObject(world, (_instance, state) => state.storage.getAlarm())], state).toEqual([[], null, null]);
      expect([(await sendsOf(world)).length, fetched, await messagesTo(robin.email)], state).toEqual([sendsBefore, 0, []]);
    }
  });
});
