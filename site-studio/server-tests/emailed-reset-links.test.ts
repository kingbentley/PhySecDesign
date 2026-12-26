import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { accountDetailReply, accountsReply } from "../shared/accounts";
import { describeEntry, type ActivityEntry } from "../shared/activity";
import { ADMIN_RECOVERY_CODE_LENGTH } from "../shared/adminRecovery";
import { EMAILED_RESET_LINK_TTL_MS, resetLinkReadReply } from "../shared/resetLink";
import { APP_HEADER, APP_HEADER_VALUE, ROUTES } from "../shared/routes";
import { normalisePassword, normaliseSetupCode } from "../shared/setup";
import { markerCookieName } from "../server/auth/marker";
import { hashPassword, HASH_QUEUE_MAX_WAITING, hashQueue } from "../server/auth/password";
import { sha256Hex } from "../server/auth/session";
import { resetMessage } from "../server/email/messages";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import type { Installation } from "../server/installation/Installation";
import { PASSWORD_RESETS_TABLE, RESET_LINK_PRUNE_BATCH, prepareResetLink } from "../server/installation/resetLinkStore";
import { INSTALLATION_SETTINGS_TABLE } from "../server/installation/settingsStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import {
  GATE_PASSWORD,
  ORIGIN,
  SECOND_STEP_PATH,
  gateAccountOn,
  gateAdministrator,
  get,
  jarFrom,
  post,
  randomCode,
  readSession,
  refusalOf,
  signedIn,
  signIn,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// Emailed reset links (story 1.17, spec 3; D-7, D-9, D-19). Owns criteria 9, 11, 17, 18 and 19. Each
// row of the spec's matrix has a test whose name starts with the row's scenario. Nothing in the product
// makes such a link yet, so a test calls the store for the issue, the acceptance and the withdrawal, and
// the real routes for everything else. Every password, secret and code is made at run time; a check that
// could meet one compares to a boolean, so a failure names it by its place only.

const HOUR = 60 * 60 * 1000;
const READ_PATH = ROUTES.resetLinkRead.path;
const USE_PATH = ROUTES.resetLinkUse.path;

/** An emailed or an issued link as a test holds it. */
interface Link {
  secret: string;
  secretHash: string;
  linkId: string;
}

type Answer = { status: number; code?: string };
const UNUSABLE: Answer = { status: 410, code: "reset_link_unusable" };
const CANCELLED: Answer = { status: 410, code: "reset_link_cancelled" };
const OK: Answer = { status: 200 };

const newPassword = () => `pw-${randomCode()}`;

/** A reply's status and refusal code; never its body, which a failed comparison would print. */
async function outcome(response: Response): Promise<Answer> {
  if (response.status === 200) return OK;
  return { status: response.status, code: (await refusalOf(response, [])).code };
}

const readLink = (target: Env, link: Link) => post(target, READ_PATH, { secret: link.secret });
const useLink = (target: Env, link: Link, password = newPassword()) => post(target, USE_PATH, { secret: link.secret, password });

/** What the read answers, by status and code. */
const readOf = async (installed: Installed, link: Link) => outcome(await readLink(installed.env, link));
/** What a use with a fresh password answers, by status and code. */
const useOf = async (installed: Installed, link: Link) => outcome(await useLink(installed.env, link));

/** Uses a link, failing unless it answers `{}` and sets no cookie; answers the new password. */
async function used(installed: Installed, link: Link): Promise<string> {
  const password = newPassword();
  const response = await useLink(installed.env, link, password);
  expect(response.headers.getSetCookie().length, "cookies set by the use").toBe(0);
  expect(await outcome(response.clone())).toEqual(OK);
  expect(await response.json()).toEqual({});
  return password;
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

/** Every row of every table, as text. Compared as a boolean: it holds hashes. */
function everything(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const tables = state.storage.sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray();
    return JSON.stringify(tables.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}" ORDER BY 1`).toArray()]));
  });
}

async function unchanged(installed: Installed, before: string, what: string): Promise<void> {
  expect((await everything(installed)) === before, `nothing written: ${what}`).toBe(true);
}

/** Runs one of the store's link steps as its caller will: inside one `transactionSync`. */
function step<T>(installed: Installed, run: (instance: Installation) => T): Promise<T> {
  return runInDurableObject(installed.stub, (instance: Installation, state) => state.storage.transactionSync(() => run(instance)));
}

/** Makes an emailed link for the account at `at`, as the job will. */
async function emailed(installed: Installed, accountId: string, at = Date.now()): Promise<Link> {
  const link = await prepareResetLink();
  const answered = await step(installed, (instance) => instance.resetLinks.issueByEmail(accountId, at, link));
  expect(answered === undefined, "the issue answers nothing").toBe(true);
  return link;
}

const accept = (installed: Installed, linkId: string, at = Date.now()) => step(installed, (instance) => instance.resetLinks.acceptedByEmail(linkId, at));
const withdraw = (installed: Installed, linkId: string) => step(installed, (instance) => instance.resetLinks.withdraw(linkId));

/** Issues an administrator's link through the route. */
async function issued(admin: GateBrowser, userId: string): Promise<Link & { replaced: boolean }> {
  const response = await post(admin.installed.env, ROUTES.accountResetLink.path, { accountId: admin.accountId, userId }, { cookies: admin.cookies });
  expect(await outcome(response.clone())).toEqual(OK);
  const body = (await response.json()) as { link: string; linkId: string; replaced: boolean };
  const secret = body.link.slice(body.link.indexOf("#") + 1);
  return { secret, secretHash: await sha256Hex(secret), linkId: body.linkId, replaced: body.replaced };
}

/** A link's stored state: live (by its marks alone), used, cancelled or gone. */
async function stateOf(installed: Installed, link: Pick<Link, "linkId">): Promise<string> {
  const [row] = await rows(installed, `SELECT used_at, cancelled_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, link.linkId);
  if (!row) return "gone";
  return row.cancelled_at !== null ? "cancelled" : row.used_at !== null ? "used" : "live";
}

/** Where a row sits in the table's order. Only a test looks at it. */
async function placeOf(installed: Installed, link: Link): Promise<number> {
  const [row] = await rows(installed, `SELECT rowid AS place FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, link.linkId);
  return Number(row!.place);
}

async function noticeOf(installed: Installed, userId: string) {
  const [row] = await rows(installed, `SELECT reset_notice_by, reset_notice_at, two_step_offer FROM ${USERS_TABLE} WHERE id = ?`, userId);
  return row!;
}

async function versionOf(installed: Installed, userId: string): Promise<number> {
  const [row] = await rows(installed, `SELECT version FROM ${USERS_TABLE} WHERE id = ?`, userId);
  return Number(row!.version);
}

async function entriesOf(installed: Installed, kind: ActivityEntry["kind"]): Promise<ActivityEntry[]> {
  const entries = await runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
  return entries.filter((entry) => entry.kind === kind);
}

/** Five failed attempts for the email with no marker and no known address, so its wait applies (story 1.3). */
async function emailWait(installed: Installed, email: string): Promise<void> {
  await runInDurableObject(installed.stub, async (instance: Installation) => {
    for (let n = 0; n < 5; n += 1) await instance.signIn.attempt({ email, address: "unknown", cookies: {} }, Date.now());
  });
}

/** Administrator Ann and standard Tess, signed in, on an installation of the test's own. */
async function cast(name: string, wrap?: Wrap) {
  const ann = await gateAdministrator(`emailed-${name}`, wrap, { name: "Ann Admin", email: "ann@acme.test" });
  const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
  return { ann, tess, installed: ann.installed };
}

/** An administrator's change to another account through its route. */
async function changed(admin: GateBrowser, path: string, body: Record<string, unknown>): Promise<void> {
  const response = await post(admin.installed.env, path, { accountId: admin.accountId, ...body }, { cookies: admin.cookies });
  expect(await outcome(response), path).toEqual(OK);
}

/** Recovers the administrator with `email` through the recovery route, with a code made here (story 1.13). */
async function recovered(installed: Installed, email: string): Promise<string> {
  const symbols = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = [...crypto.getRandomValues(new Uint8Array(ADMIN_RECOVERY_CODE_LENGTH))].map((byte) => symbols[byte & 31]).join("");
  const text = JSON.stringify({ v: 1, email, codeHash: await sha256Hex(normaliseSetupCode(code)), expiresAt: Date.now() + 55 * 60_000 });
  const password = newPassword();
  const response = await post({ ...installed.env, ADMIN_RECOVERY: text } as Env, ROUTES.adminRecoveryUse.path, { code, password });
  expect(await outcome(response)).toEqual(OK);
  return password;
}

/**
 * Runs `work` with the store's uses of a link held at their one wait, the email key, until two are there:
 * both have then found the link unused, and neither has begun its step. Answers what `work` does and how
 * many uses waited; a use that waits alone goes on after 20 seconds, so the count says why.
 */
async function usesOverlapped<T>(installed: Installed, work: () => Promise<T>): Promise<{ answer: T; waited: number }> {
  let waited = 0;
  const restore = await runInDurableObject(installed.stub, (instance: Installation) => {
    const store = instance.signIn;
    const original = store.emailKey.bind(store);
    let open!: () => void;
    const both = new Promise<void>((resolve) => (open = resolve));
    const alone = setTimeout(open, 20_000);
    store.emailKey = async (email) => {
      const key = await original(email);
      waited += 1;
      if (waited === 2) open();
      await both;
      return key;
    };
    return () => {
      clearTimeout(alone);
      store.emailKey = original;
    };
  });
  try {
    return { answer: await work(), waited };
  } finally {
    await runInDurableObject(installed.stub, restore);
  }
}

function fillHashQueue() {
  let release!: () => void;
  const running = new Promise<void>((resolve) => (release = resolve));
  const tasks = [hashQueue.run(() => running)];
  for (let index = 0; index < HASH_QUEUE_MAX_WAITING; index += 1) tasks.push(hashQueue.run(async () => undefined));
  return async () => {
    release();
    await Promise.all(tasks);
  };
}

describe("the stored row and its life (D-19; criterion 19)", { timeout: 300_000 }, () => {
  it("One hour: an emailed link works 1 ms before its hour and is refused at the hour, in the read and in the use's step; through the routes too", async () => {
    const { tess, installed } = await cast("hour");
    const T = Date.now();
    const link = await emailed(installed, tess.accountId, T);
    const passwordHash = await hashPassword(normalisePassword(newPassword()));
    const at = (run: (instance: Installation) => unknown) =>
      runInDurableObject(installed.stub, async (instance: Installation) => {
        try {
          await run(instance);
          return "works";
        } catch (error) {
          return (error as { code?: string }).code ?? "thrown";
        }
      });
    const input = { secretHash: link.secretHash, passwordHash };
    expect(await at((instance) => instance.resetLinks.info(link.secretHash, T + HOUR - 1))).toBe("works");
    expect(await at((instance) => instance.resetLinks.info(link.secretHash, T + HOUR))).toBe("reset_link_unusable");
    expect(await at((instance) => instance.resetLinks.use(input, T + HOUR))).toBe("reset_link_unusable");
    // Live at the request's time, its hour over by the step's own clock.
    expect(await at((instance) => instance.resetLinks.use(input, T, () => T + HOUR))).toBe("reset_link_unusable");
    expect(await at((instance) => instance.resetLinks.use(input, T + HOUR - 1))).toBe("works");

    const old = await emailed(installed, tess.accountId, Date.now() - HOUR);
    expect(await readOf(installed, old)).toEqual(UNUSABLE);
    expect(await useOf(installed, old)).toEqual(UNUSABLE);
    const young = await emailed(installed, tess.accountId, Date.now() - HOUR + 5 * 60_000);
    expect(await readOf(installed, young)).toEqual(OK);
    await used(installed, young);
  });

  it("One hour, as the message says: the hours in the reset message's words are the stored link's life", async () => {
    const { tess, installed } = await cast("hour-words");
    const { text } = resetMessage({ installation: "Acme Security", sender: "survey@acme.test", recipient: tess.email, name: tess.name, link: `${ORIGIN}/reset` });
    const said = /It works once, for (\d+) hours?\./.exec(text);
    expect(said, "the message says for how long").not.toBeNull();
    const link = await emailed(installed, tess.accountId);
    const [row] = await rows(installed, `SELECT issued_at, expires_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, link.linkId);
    expect(Number(row!.expires_at) - Number(row!.issued_at)).toBe(Number(said![1]) * HOUR);
    expect(EMAILED_RESET_LINK_TTL_MS).toBe(HOUR);
  });

  it("stores an emailed link with no issuer and its secret's hash alone, and the table takes no other mix of source and issuer", async () => {
    const { ann, tess, installed } = await cast("row");
    const link = await emailed(installed, tess.accountId);
    const [row] = await rows(installed, `SELECT * FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, link.linkId);
    expect(row!.secret_hash === link.secretHash, "the hash is the secret's").toBe(true);
    expect({ ...row, link_id: "", secret_hash: "" }).toEqual({
      link_id: "",
      secret_hash: "",
      account_id: tess.accountId,
      source: "email",
      issuer_id: null,
      issuer_name: null,
      issuer_via: null,
      issued_at: expect.any(Number),
      expires_at: expect.any(Number),
      used_at: null,
      cancelled_at: null,
    });
    expect((await everything(installed)).includes(link.secret), "the secret in a stored row").toBe(false);

    const insert = (source: string | null, id: string | null, name: string | null, via: string | null) =>
      runInDurableObject(installed.stub, (_instance, state) => {
        try {
          state.storage.sql.exec(
            `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, source, issuer_id, issuer_name, issuer_via, issued_at, expires_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 1, 2)`,
            crypto.randomUUID(),
            crypto.randomUUID(),
            tess.accountId,
            source,
            id,
            name,
            via,
          );
          return "stored";
        } catch {
          return "refused";
        }
      });
    expect(await insert("issued", ann.accountId, "Ann Admin", null)).toBe("stored");
    expect(await insert("email", null, null, null)).toBe("stored");
    for (const [source, id, name, via] of [
      ["issued", null, "Ann Admin", null],
      ["issued", ann.accountId, null, null],
      ["issued", null, null, null],
      ["email", ann.accountId, null, null],
      ["email", null, "Ann Admin", null],
      ["email", null, null, "via"],
      ["other", null, null, null],
      ["other", ann.accountId, "Ann Admin", null],
      [null, null, null, null],
    ] as const) {
      expect(await insert(source, id, name, via), `${source}, id ${id !== null}, name ${name !== null}, via ${via !== null}`).toBe("refused");
    }
  });

  it("prunes expired rows as it issues, at most a batch, and no row that is not expired", async () => {
    const { ann, tess, installed } = await cast("prune");
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const live = await issued(ann, otto.accountId);
    const cancelled = await emailed(installed, otto.accountId);
    await issued(ann, otto.accountId);
    await runInDurableObject(installed.stub, (_instance, state) => {
      for (let n = 0; n < RESET_LINK_PRUNE_BATCH + 3; n += 1) {
        state.storage.sql.exec(
          `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, source, issued_at, expires_at) VALUES (?, ?, ?, 'email', 1, ?)`,
          `expired-${n}`,
          crypto.randomUUID(),
          tess.accountId,
          2 + n,
        );
      }
    });
    await emailed(installed, tess.accountId);
    const expired = () => rows(installed, `SELECT link_id FROM ${PASSWORD_RESETS_TABLE} WHERE link_id LIKE 'expired-%'`);
    expect(await expired()).toHaveLength(3);
    await emailed(installed, tess.accountId);
    expect(await expired()).toHaveLength(0);
    expect([await stateOf(installed, live), await stateOf(installed, cancelled)]).toEqual(["cancelled", "cancelled"]);
  });
});

describe("reading and using an emailed link (D-9; criteria 9, 17, 18)", { timeout: 600_000 }, () => {
  it("Read: answers a null issuer with the installation, email and name, and nothing of the link", async () => {
    const { tess, installed } = await cast("read");
    const link = await emailed(installed, tess.accountId);
    const before = await everything(installed);
    const response = await readLink(installed.env, link);
    const text = await response.text();
    for (const [place, value] of Object.entries(link)) expect(text.includes(value), `${place} in the read's reply`).toBe(false);
    expect(response.status).toBe(200);
    const body = resetLinkReadReply.parse(JSON.parse(text));
    expect(body).toEqual({ issuerName: null, installationName: "Acme Security", email: tess.email, name: tess.name });
    await unchanged(installed, before, "the read");
  });

  it("Once: of two uses that both found the link unused one succeeds and one is refused, with one entry; a later read and use are refused", { timeout: 60_000 }, async () => {
    const { tess, installed } = await cast("once");
    const link = await emailed(installed, tess.accountId);
    const passwords = [newPassword(), newPassword()];
    const { answer: answers, waited } = await usesOverlapped(installed, () =>
      Promise.all(passwords.map(async (password) => outcome(await useLink(installed.env, link, password)))),
    );
    expect([installed.calls.get("useResetLink"), waited], "two uses, overlapped").toEqual([2, 2]);
    expect([...answers].sort((a, b) => a.status - b.status)).toEqual([OK, UNUSABLE]);
    expect(await entriesOf(installed, "password_reset")).toHaveLength(1);
    const winner = answers.findIndex((answer) => answer.status === 200);
    expect((await signIn(installed.env, tess.email, passwords[winner]!)).status).toBe(200);
    expect((await signIn(installed.env, tess.email, passwords[1 - winner]!)).status).toBe(401);
    expect(await readOf(installed, link)).toEqual(UNUSABLE);
    expect(await useOf(installed, link)).toEqual(UNUSABLE);
  });

  it("Origin and header: the use and the read from another origin, or without the app's header, are refused before the body is read, and the link still works", async () => {
    const { tess, installed } = await cast("origin");
    const link = await emailed(installed, tess.accountId);
    const before = await everything(installed);
    installed.calls.clear();
    const good = { "content-type": "application/json", origin: ORIGIN, [APP_HEADER]: APP_HEADER_VALUE };
    const { [APP_HEADER]: _header, ...noHeader } = good;
    const { origin: _origin, ...noOrigin } = good;
    for (const path of [USE_PATH, READ_PATH]) {
      for (const [what, headers] of Object.entries({ "another origin": { ...good, origin: "https://elsewhere.example" }, "no origin": noOrigin, "no header": noHeader })) {
        const request = new Request(ORIGIN + path, { method: "POST", headers, body: JSON.stringify({ secret: link.secret, password: newPassword() }) });
        expect(await outcome(await handleRequest(request, installed.env)), what).toEqual({ status: 403, code: "origin_refused" });
        expect(request.bodyUsed, `the body read: ${what}`).toBe(false);
      }
    }
    expect(installed.calls.size).toBe(0);
    await unchanged(installed, before, "refused requests");
    await used(installed, link);
  });

  it("Use: with two-step on, the new password works, both sessions end, the wait is gone, the old marker skips no new wait, the sign-in still asks for a code and no cookie is set", async () => {
    const { ann, tess, installed } = await cast("use");
    const second = await signedIn(installed.env, tess.email, GATE_PASSWORD);
    const on = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
    const name = markerCookieName(identifier);
    const oldMarker = { [name]: on.cookies[name]! };
    const sessions = () => rows(installed, `SELECT 1 FROM ${SESSIONS_TABLE} WHERE user_id = ?`, tess.accountId);
    expect(await sessions()).toHaveLength(2);
    const twoStep = () => rows(installed, `SELECT * FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, tess.accountId);
    const twoStepBefore = JSON.stringify(await twoStep());
    // A wait on the email, which the marker skips.
    await emailWait(installed, tess.email);
    expect(await outcome(await signIn(installed.env, tess.email, GATE_PASSWORD))).toEqual({ status: 429, code: "signin_wait" });
    expect(await outcome(await signIn(installed.env, tess.email, GATE_PASSWORD, { cookies: oldMarker }))).toEqual(OK);
    expect(await outcome(await signIn(installed.env, tess.email, GATE_PASSWORD)), "the wait still applies").toEqual({ status: 429, code: "signin_wait" });

    const link = await emailed(installed, tess.accountId);
    const password = await used(installed, link);

    expect(await sessions()).toHaveLength(0);
    for (const cookies of [on.cookies, second]) {
      expect(await outcome(await get(installed.env, ROUTES.account.path, { cookies }))).toEqual({ status: 401, code: "not_signed_in" });
      expect(await (await readSession(installed.env, { cookies })).json()).toMatchObject({ signedIn: false });
    }
    expect((await get(installed.env, ROUTES.account.path, { cookies: ann.cookies })).status, "another account's session").toBe(200);
    expect(JSON.stringify(await twoStep()) === twoStepBefore, "two-step verification unchanged").toBe(true);

    expect(await outcome(await signIn(installed.env, tess.email, GATE_PASSWORD))).toEqual({ status: 401, code: "signin_failed" });
    // No wait: the new password passes at once, and a code is still asked for.
    const first = await signIn(installed.env, tess.email, password);
    expect(await outcome(first.clone())).toEqual(OK);
    expect(await first.json()).toEqual({ secondStep: true });
    const done = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies: jarFrom(first) });
    expect(await outcome(done.clone())).toEqual(OK);
    expect(await done.json()).toEqual({ name: tess.name, accountId: expect.any(String) });
    // A new wait: the marker from before the use no longer skips it.
    await emailWait(installed, tess.email);
    expect(await outcome(await signIn(installed.env, tess.email, password, { cookies: oldMarker }))).toEqual({ status: 429, code: "signin_wait" });
  });

  it("Use, the entry: one password_reset with the detail { emailed: true }, naming no issuer, and no secret, hash or link id in any activity row", async () => {
    const { tess, installed } = await cast("entry");
    const link = await emailed(installed, tess.accountId);
    const password = newPassword();
    const response = await post(installed.env, USE_PATH, { secret: link.secret, password }, { address: "192.0.2.7" });
    expect(await outcome(response)).toEqual(OK);
    const entries = await entriesOf(installed, "password_reset");
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ actor: { kind: "link_holder" }, subject: { id: tess.accountId, name: tess.name, email: tess.email }, networkAddress: "192.0.2.7", detail: { emailed: true } });
    expect(entries[0]!.detail).toEqual({ emailed: true });
    expect(describeEntry(entries[0]!, (iso) => iso)).toEqual({
      who: "Holder of a reset link",
      what: "Password reset with a reset link",
      detail: "Account: Tess Standard (tess@acme.test). Used an emailed reset link. Every session ended. From 192.0.2.7.",
    });
    const log = await runInDurableObject(installed.stub, (_instance, state) => {
      const tables = state.storage.sql.exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'activity%'`).toArray();
      return JSON.stringify(tables.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}"`).toArray()]));
    });
    expect(log.includes("password_reset"), "the search reads the log's rows").toBe(true);
    for (const [place, value] of Object.entries({ ...link, password })) expect(log.includes(value), `${place} in an activity row`).toBe(false);
  });

  it("Set-up owed: with two-step required for everyone and none set up, the next sign-in leads only to set-up, with no notice and no offer", async () => {
    const { tess, installed } = await cast("owed");
    await rows(installed, `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, session_idle_minutes, invitation_days, standard_users_create, require_two_step) VALUES (1, 1440, 7, 0, 1)`);
    const password = await used(installed, await emailed(installed, tess.accountId));
    expect(await noticeOf(installed, tess.accountId)).toEqual({ reset_notice_by: null, reset_notice_at: null, two_step_offer: 0 });
    const response = await signIn(installed.env, tess.email, password);
    expect(await outcome(response.clone())).toEqual(OK);
    expect(await response.json()).toEqual({ name: tess.name, accountId: expect.any(String) });
    const cookies = jarFrom(response);
    expect(await (await readSession(installed.env, { cookies })).json()).toMatchObject({ signedIn: true, twoStepSetupRequired: true });
    expect(await outcome(await get(installed.env, ROUTES.projects.path, { cookies }))).toEqual({ status: 403, code: "two_step_setup_required" });
  });

  it("Earlier unread notice: kept by an emailed use and shown once at the next sign-in, with the administrator's name and the first use's date", async () => {
    const { ann, tess, installed } = await cast("notice");
    await used(installed, await issued(ann, tess.accountId));
    const first = await noticeOf(installed, tess.accountId);
    expect(first.reset_notice_by).toBe("Ann Admin");
    // Moved back a day, so the first use's date cannot be the second's.
    const firstAt = Number(first.reset_notice_at) - 24 * HOUR;
    await rows(installed, `UPDATE ${USERS_TABLE} SET reset_notice_at = ? WHERE id = ?`, firstAt, tess.accountId);

    const password = await used(installed, await emailed(installed, tess.accountId));
    expect(await noticeOf(installed, tess.accountId)).toEqual({ reset_notice_by: "Ann Admin", reset_notice_at: firstAt, two_step_offer: 1 });
    const shown = await signIn(installed.env, tess.email, password);
    expect(await shown.json()).toEqual({ name: tess.name, accountId: expect.any(String), passwordReset: { by: "Ann Admin", at: new Date(firstAt).toISOString() }, offerTwoStep: true });
    expect(await (await signIn(installed.env, tess.email, password)).json()).toEqual({ name: tess.name, accountId: expect.any(String) });
  });

  it("Earlier unread notice, two-step on: shown only after the code, once", async () => {
    const { ann, tess, installed } = await cast("notice-code");
    const on = await turnedOnByRoutes(installed.env, tess.cookies, GATE_PASSWORD);
    await used(installed, await issued(ann, tess.accountId));
    const firstAt = Number((await noticeOf(installed, tess.accountId)).reset_notice_at) - 24 * HOUR;
    await rows(installed, `UPDATE ${USERS_TABLE} SET reset_notice_at = ? WHERE id = ?`, firstAt, tess.accountId);
    const password = await used(installed, await emailed(installed, tess.accountId));

    const complete = async () => {
      const pending = await signIn(installed.env, tess.email, password);
      expect(await pending.clone().json()).toEqual({ secondStep: true });
      const done = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies: jarFrom(pending) });
      expect(await outcome(done.clone())).toEqual(OK);
      return done.json();
    };
    expect(await complete()).toEqual({ name: tess.name, accountId: expect.any(String), passwordReset: { by: "Ann Admin", at: new Date(firstAt).toISOString() } });
    expect(await complete()).toEqual({ name: tess.name, accountId: expect.any(String) });
  });

  it("No earlier notice: after an emailed use the next sign-in shows none, and offers set-up as after any use", async () => {
    const { tess, installed } = await cast("no-notice");
    const password = await used(installed, await emailed(installed, tess.accountId));
    expect(await noticeOf(installed, tess.accountId)).toEqual({ reset_notice_by: null, reset_notice_at: null, two_step_offer: 1 });
    expect(await (await signIn(installed.env, tess.email, password)).json()).toEqual({ name: tess.name, accountId: expect.any(String), offerTwoStep: true });
  });

  it("Recovery after an emailed reset: an administrator's unread notice, kept by the emailed use, is cleared by the recovery", async () => {
    const { ann, installed } = await cast("recovery");
    const bea = await gateAccountOn(installed, { email: "bea@acme.test", name: "Bea Admin", role: "administrator" });
    await used(installed, await issued(ann, bea.accountId));
    await used(installed, await emailed(installed, bea.accountId));
    expect(await noticeOf(installed, bea.accountId)).toMatchObject({ reset_notice_by: "Ann Admin" });
    const password = await recovered(installed, bea.email);
    expect(await noticeOf(installed, bea.accountId)).toMatchObject({ reset_notice_by: null, reset_notice_at: null });
    expect(await (await signIn(installed.env, bea.email, password)).json()).toEqual({ name: bea.name, accountId: expect.any(String), offerTwoStep: true });
  });

  it("Busy hash queue: the use is refused signin_busy, uncounted and without asking the object, and the link still works", async () => {
    const { tess, installed } = await cast("busy");
    const link = await emailed(installed, tess.accountId);
    const before = await everything(installed);
    installed.calls.clear();
    const release = fillHashQueue();
    let response: Response;
    try {
      expect(hashQueue.hasRoom()).toBe(false);
      response = await useLink(installed.env, link);
    } finally {
      await release();
    }
    expect(await outcome(response)).toEqual({ status: 503, code: "signin_busy" });
    expect(installed.calls.size).toBe(0);
    await unchanged(installed, before, "the busy use");
    await used(installed, link);
  });
});

describe("links cancelling each other (D-7; criterion 11)", { timeout: 600_000 }, () => {
  it("Cancels on acceptance: an administrator's link and an earlier emailed one work until the new one's message is accepted, then both are refused and the new one works", async () => {
    const { ann, tess, installed } = await cast("accept");
    const byAnn = await issued(ann, tess.accountId);
    const earlier = await emailed(installed, tess.accountId);
    const link = await emailed(installed, tess.accountId);
    for (const each of [byAnn, earlier, link]) expect(await readOf(installed, each)).toEqual(OK);
    const at = Date.now();
    expect(await accept(installed, link.linkId, at), "the acceptance says that it cancelled an administrator's link").toBe(true);
    for (const each of [byAnn, earlier]) {
      const [row] = await rows(installed, `SELECT cancelled_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, each.linkId);
      expect(row!.cancelled_at).toBe(at);
      expect(await readOf(installed, each)).toEqual(CANCELLED);
      expect(await useOf(installed, each)).toEqual(CANCELLED);
    }
    await used(installed, link);
  });

  it("Cancels on acceptance, not before: an earlier link can still be used while the emailed one's message is unanswered, and its use cancels the emailed one", async () => {
    const { ann, tess, installed } = await cast("before-accept");
    const byAnn = await issued(ann, tess.accountId);
    const link = await emailed(installed, tess.accountId);
    await used(installed, byAnn);
    expect(await readOf(installed, link)).toEqual(CANCELLED);
    await accept(installed, link.linkId);
    expect([await stateOf(installed, byAnn), await stateOf(installed, link)]).toEqual(["used", "cancelled"]);
  });

  for (const [clock, offset] of [
    ["B's issued_at after A's", 5],
    ["one issued_at", 0],
    ["B's issued_at earlier than A's", -60_000],
  ] as const) {
    for (const order of ["A first", "B first"] as const) {
      it(`Two emailed links accepted in either order (${order}; ${clock}): B works and A is refused`, async () => {
        const { tess, installed } = await cast(`two-${offset}-${order === "A first" ? "a" : "b"}`);
        const at = Date.now() - 10 * 60_000;
        const a = await emailed(installed, tess.accountId, at);
        const b = await emailed(installed, tess.accountId, at + offset);
        const stored = await rows(installed, `SELECT issued_at FROM ${PASSWORD_RESETS_TABLE} ORDER BY rowid`);
        expect(stored.map((row) => row.issued_at)).toEqual([at, at + offset]);
        for (const link of order === "A first" ? [a, b] : [b, a]) await accept(installed, link.linkId);
        expect(await readOf(installed, a)).toEqual(CANCELLED);
        expect(await useOf(installed, a)).toEqual(CANCELLED);
        await used(installed, b);
      });
    }
  }

  for (const freed of ["a withdrawal", "a prune"] as const) {
    for (const order of ["A first", "B first"] as const) {
      it(`Two emailed links accepted in either order (${order}), A in a place ${freed} freed: B works, A and the earlier link are refused`, async () => {
        const { ann, tess, installed } = await cast(`reused-${freed === "a prune" ? "prune" : "withdraw"}-${order === "A first" ? "a" : "b"}`);
        const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
        const byAnn = await issued(ann, tess.accountId);
        const ottos = await issued(ann, otto.accountId);
        // The last row of the table: withdrawn, or expired and pruned by another account's use.
        const gone = await emailed(installed, tess.accountId, freed === "a prune" ? Date.now() - 2 * HOUR : Date.now());
        const place = await placeOf(installed, gone);
        if (freed === "a prune") await used(installed, ottos);
        else await withdraw(installed, gone.linkId);
        expect(await stateOf(installed, gone)).toBe("gone");
        const a = await emailed(installed, tess.accountId);
        expect(await placeOf(installed, a), "A took the freed place").toBe(place);
        const b = await emailed(installed, tess.accountId);
        // The gone link's late acceptance reaches neither the row in its old place nor any other.
        await accept(installed, gone.linkId);
        expect([await stateOf(installed, byAnn), await stateOf(installed, a), await stateOf(installed, b)]).toEqual(["live", "live", "live"]);
        for (const link of order === "A first" ? [a, b] : [b, a]) await accept(installed, link.linkId);
        for (const link of [byAnn, a]) expect(await readOf(installed, link)).toEqual(CANCELLED);
        await used(installed, b);
      });
    }
  }

  it("An administrator issues between the insert and the acceptance: the emailed link is cancelled, its acceptance does nothing and the administrator's link still works", async () => {
    const { ann, tess, installed } = await cast("between");
    const link = await emailed(installed, tess.accountId);
    const byAnn = await issued(ann, tess.accountId);
    const before = await everything(installed);
    await accept(installed, link.linkId);
    await unchanged(installed, before, "the acceptance");
    expect(await useOf(installed, link)).toEqual(CANCELLED);
    await used(installed, byAnn);
  });

  it("Withdrawn: the link is unknown to the read and the use, and the earlier link works", async () => {
    const { ann, tess, installed } = await cast("withdrawn");
    const byAnn = await issued(ann, tess.accountId);
    const link = await emailed(installed, tess.accountId);
    expect((await withdraw(installed, link.linkId)) === undefined, "the withdrawal answers nothing").toBe(true);
    expect(await stateOf(installed, link)).toBe("gone");
    expect(await readOf(installed, link)).toEqual(UNUSABLE);
    expect(await useOf(installed, link)).toEqual(UNUSABLE);
    await used(installed, byAnn);
  });

  it("the acceptance and the withdrawal act on emailed links alone: given an administrator's link id, or one no link has, they change nothing", async () => {
    const { ann, tess, installed } = await cast("email-only");
    await emailed(installed, tess.accountId);
    const byAnn = await issued(ann, tess.accountId);
    const later = await emailed(installed, tess.accountId);
    const before = await everything(installed);
    for (const linkId of [byAnn.linkId, "u".repeat(22)]) {
      await accept(installed, linkId);
      await withdraw(installed, linkId);
    }
    await unchanged(installed, before, "an administrator's link id and an unknown one");
    expect([await stateOf(installed, byAnn), await stateOf(installed, later)]).toEqual(["live", "live"]);
  });

  it("an acceptance cancels no other account's link and no newer one, and does nothing for a link cancelled, used, expired or withdrawn", async () => {
    const { ann, tess, installed } = await cast("no-further");
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const ottos = await issued(ann, otto.accountId);
    const ottosEmailed = await emailed(installed, otto.accountId);
    const earlier = await emailed(installed, tess.accountId);
    const link = await emailed(installed, tess.accountId);
    const newer = await emailed(installed, tess.accountId);
    await accept(installed, link.linkId);
    const states = async () => Promise.all([ottos, ottosEmailed, earlier, link, newer].map((each) => stateOf(installed, each)));
    expect(await states()).toEqual(["live", "live", "cancelled", "live", "live"]);

    // Each ended link has a live one inserted before it, which its acceptance must leave alone.
    const end: Record<string, (link: Link) => Promise<unknown>> = {
      cancelled: (each) => rows(installed, `UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = ? WHERE link_id = ?`, Date.now(), each.linkId),
      used: (each) => rows(installed, `UPDATE ${PASSWORD_RESETS_TABLE} SET used_at = ? WHERE link_id = ?`, Date.now(), each.linkId),
      expired: (each) => rows(installed, `UPDATE ${PASSWORD_RESETS_TABLE} SET expires_at = ? WHERE link_id = ?`, Date.now(), each.linkId),
      withdrawn: (each) => withdraw(installed, each.linkId),
    };
    for (const [how, ended] of Object.entries(end)) {
      const last = await emailed(installed, tess.accountId);
      await ended(last);
      const before = await everything(installed);
      await accept(installed, last.linkId);
      await unchanged(installed, before, `the acceptance of a link ${how}`);
      expect(await stateOf(installed, newer), how).toBe("live");
    }
  });

  it("an acceptance leaves the account's earlier links that are used, expired or already cancelled as they were", async () => {
    const { tess, installed } = await cast("ended-before");
    const usedLink = await emailed(installed, tess.accountId);
    const expired = await emailed(installed, tess.accountId);
    const cancelled = await emailed(installed, tess.accountId);
    const link = await emailed(installed, tess.accountId);
    // Set after the last issue, which prunes expired rows.
    const earlier = Date.now() - 60_000;
    for (const [column, each] of [["used_at", usedLink], ["expires_at", expired], ["cancelled_at", cancelled]] as const) {
      await rows(installed, `UPDATE ${PASSWORD_RESETS_TABLE} SET ${column} = ? WHERE link_id = ?`, earlier, each.linkId);
    }
    const before = await everything(installed);
    await accept(installed, link.linkId);
    const [row] = await rows(installed, `SELECT cancelled_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, cancelled.linkId);
    expect(row!.cancelled_at).toBe(earlier);
    expect(await readOf(installed, usedLink)).toEqual(UNUSABLE);
    expect(await readOf(installed, expired)).toEqual(UNUSABLE);
    expect(await readOf(installed, cancelled)).toEqual(CANCELLED);
    await unchanged(installed, before, "the acceptance");
    expect(await readOf(installed, link)).toEqual(OK);
  });

  it("An administrator issues after: the emailed link is cancelled, the reply says one was replaced and the new link works", async () => {
    const { ann, tess, installed } = await cast("issued-after");
    const link = await emailed(installed, tess.accountId);
    await accept(installed, link.linkId);
    const byAnn = await issued(ann, tess.accountId);
    expect(byAnn.replaced).toBe(true);
    expect(await readOf(installed, link)).toEqual(CANCELLED);
    expect(await useOf(installed, link)).toEqual(CANCELLED);
    await used(installed, byAnn);
  });

  const endings: [string, (ann: GateBrowser, bea: GateBrowser) => Promise<unknown>][] = [
    ["email change", async (ann, bea) => changed(ann, ROUTES.accountEmail.path, { userId: bea.accountId, email: "bea.new@acme.test", version: await versionOf(ann.installed, bea.accountId) })],
    ["deactivation", async (ann, bea) => changed(ann, ROUTES.accountDeactivate.path, { userId: bea.accountId, version: await versionOf(ann.installed, bea.accountId) })],
    ["promotion", async (ann, bea) => changed(ann, ROUTES.accountRole.path, { userId: bea.accountId, role: "administrator", version: await versionOf(ann.installed, bea.accountId) })],
    ["own password change", (_ann, bea) => changed(bea, ROUTES.accountPassword.path, { currentPassword: GATE_PASSWORD, newPassword: newPassword() })],
    ["recovery", (ann, bea) => recovered(ann.installed, bea.email)],
  ];
  endings.forEach(([name, end], index) => {
    it(`Email change, deactivation, promotion, own password change, recovery (${name}): a live emailed link is cancelled in that step`, async () => {
      const { ann, tess, installed } = await cast(`ending-${index}`);
      const recovery = index === endings.length - 1;
      const bea = await gateAccountOn(installed, { email: "bea@acme.test", name: "Bea Example", role: recovery ? "administrator" : "standard" });
      const link = await emailed(installed, bea.accountId);
      const other = await emailed(installed, tess.accountId);
      expect(await readOf(installed, link)).toEqual(OK);
      const start = Date.now();
      await end(ann, bea);
      const [row] = await rows(installed, `SELECT cancelled_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, link.linkId);
      expect(Number(row!.cancelled_at)).toBeGreaterThanOrEqual(start);
      expect(Number(row!.cancelled_at)).toBeLessThanOrEqual(Date.now());
      expect(await readOf(installed, link)).toEqual(CANCELLED);
      expect(await useOf(installed, link)).toEqual(CANCELLED);
      expect(await readOf(installed, other), "another account's link").toEqual(OK);
    });
  });

  it("Another administrator demoted: an emailed link has no issuer, so it works after one is demoted and another deactivated", async () => {
    const { ann, tess, installed } = await cast("demoted");
    const eve = await gateAccountOn(installed, { email: "eve@acme.test", name: "Eve Admin", role: "administrator" });
    const gil = await gateAccountOn(installed, { email: "gil@acme.test", name: "Gil Admin", role: "administrator" });
    const link = await emailed(installed, tess.accountId);
    await changed(ann, ROUTES.accountRole.path, { userId: eve.accountId, role: "standard", version: await versionOf(installed, eve.accountId) });
    await changed(ann, ROUTES.accountDeactivate.path, { userId: gil.accountId, version: await versionOf(installed, gil.accountId) });
    expect(await readOf(installed, link)).toEqual(OK);
    await used(installed, link);
  });
});

describe("the administrator's lists (D-19)", { timeout: 300_000 }, () => {
  it("Lists: an emailed link is listed with issuedBy null and in the person's detail, with no secret or hash, and Cancel works", async () => {
    const { ann, tess, installed } = await cast("lists");
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const link = await emailed(installed, tess.accountId);
    const ottos = await issued(ann, otto.accountId);
    const usersRead = async () => {
      const response = await get(installed.env, ROUTES.accounts.path, { cookies: ann.cookies });
      expect(response.status).toBe(200);
      return response.text();
    };
    const detailRead = async () => {
      const response = await get(installed.env, `${ROUTES.accountDetail.path}?userId=${encodeURIComponent(tess.accountId)}`, { cookies: ann.cookies });
      expect(response.status).toBe(200);
      return response.text();
    };
    const [users, detail] = [await usersRead(), await detailRead()];
    for (const [place, text] of Object.entries({ users, detail })) {
      expect(text.includes(link.secret), `the secret in the ${place} read`).toBe(false);
      expect(text.includes(link.secretHash), `the hash in the ${place} read`).toBe(false);
    }
    const listed = accountsReply.parse(JSON.parse(users)).resetLinks;
    // By expiry: the emailed link's hour ends before the administrator's day.
    expect(listed.map((entry) => [entry.userId, entry.issuedBy])).toEqual([
      [tess.accountId, null],
      [otto.accountId, "Ann Admin"],
    ]);
    expect(listed[0]).toEqual({ linkId: link.linkId, userId: tess.accountId, name: tess.name, email: tess.email, issuedBy: null, expiresAt: expect.any(String) });
    expect(accountDetailReply.parse(JSON.parse(detail)).resetLink).toEqual({ linkId: link.linkId, expiresAt: listed[0]!.expiresAt, issuedBy: null });

    await changed(ann, ROUTES.accountResetLinkCancel.path, { linkId: link.linkId });
    expect(accountsReply.parse(JSON.parse(await usersRead())).resetLinks.map((entry) => entry.linkId)).toEqual([ottos.linkId]);
    expect(accountDetailReply.parse(JSON.parse(await detailRead())).resetLink).toBeNull();
    expect(await readOf(installed, link)).toEqual(CANCELLED);
    expect(await useOf(installed, link)).toEqual(CANCELLED);
  });

  it("Lists, two live links of one account: both are listed, the detail shows the one that lasts longest, and after its Cancel the other", async () => {
    const { ann, tess, installed } = await cast("lists-two");
    const byAnn = await issued(ann, tess.accountId);
    const link = await emailed(installed, tess.accountId);
    const shown = () => step(installed, (instance) => instance.resetLinks.liveLinkOf(tess.accountId, Date.now())?.linkId ?? null);
    const listed = () => step(installed, (instance) => instance.resetLinks.liveLinks(Date.now(), 10).map((entry) => entry.linkId));
    expect(await listed()).toEqual([link.linkId, byAnn.linkId]);
    expect(await shown()).toBe(byAnn.linkId);
    await changed(ann, ROUTES.accountResetLinkCancel.path, { linkId: byAnn.linkId });
    expect(await listed()).toEqual([link.linkId]);
    expect(await shown()).toBe(link.linkId);
  });

  it("Lists, two emailed links that expire together: the detail shows the newer, whichever link id sorts first", async () => {
    const { tess, installed } = await cast("lists-tie");
    const at = Date.now();
    for (const [older, newer] of [["a", "b"], ["b", "a"], ["c", "d"], ["d", "c"]] as const) {
      const ids = [older.repeat(22), newer.repeat(22)];
      for (const linkId of ids) {
        const { secretHash } = await prepareResetLink();
        await step(installed, (instance) => instance.resetLinks.issueByEmail(tess.accountId, at, { linkId, secretHash }));
      }
      expect(await step(installed, (instance) => instance.resetLinks.liveLinkOf(tess.accountId, at)?.linkId), `${older} then ${newer}`).toBe(ids[1]);
      for (const linkId of ids) await withdraw(installed, linkId);
    }
  });
});
