import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { ROUTES } from "../shared/routes";
import { toBase64 } from "../server/auth/password";
import { stepAt, totpAt } from "../server/auth/totp";
import { sha256Hex } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { callObject } from "../server/objects/call";
import { installation } from "../server/api/handlers";
import { PASSWORD_RESETS_TABLE, useResetLinkInput } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { RECOVERY_CODES_TABLE, TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import {
  GATE_PASSWORD,
  TWO_STEP_CONFIRM_PATH,
  TWO_STEP_RECOVERY_CODES_PATH,
  TWO_STEP_TURN_OFF_PATH,
  gateAccountOn,
  gateAdministrator,
  post,
  randomCode,
  refusalOf,
  signedIn,
  startedByRoutes,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";
import { wrongCodeLive } from "./totp-codes";

// A person's own changes and a reset link's use in the activity log (story 1.14, spec 3; D-2, D-5,
// D-6). Supports criteria 1 (entries for the page) and 3 (password change and reset, recovery codes
// renewed, two-step on and off; spec 3b owns it). Takes deferred rows I2 (a reset link used), I11
// (on, off, renewed) and I12 (password changes). Each matrix row runs through the routes, so the
// actor comes from the gate or the link row and the handler's network address reaches the entry,
// except two cases that call the store directly: an expired link (used a day later in the store's
// clock) and a use whose input has no network address (the store's `unknown` fallback).
// Every name, email and network address is made up; passwords are made at run time or are the
// gate helpers' made-up one, and none is written into a log.

const LINK_ADDRESS = "192.0.2.51";
const ROBIN = { email: "robin@acme.test", name: "Robin Field" };

/** A password no one chose, made at run time. */
function madePassword(): string {
  return `pw-${randomCode()}`;
}

/** The log as the read answers it, newest first. */
function entriesOf(stub: Installed["stub"]): Promise<ActivityEntry[]> {
  return runInDurableObject(stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

function ofKind(entries: ActivityEntry[], kind: ActivityEntry["kind"]): ActivityEntry[] {
  return entries.filter((entry) => entry.kind === kind);
}

const plainTime = (value: string) => `<${value}>`;

const SIX_DIGITS = /^\d{6}$/;

/**
 * Whether `text` holds `value`: as a substring, or a six-digit code only as a whole token (D-15), so a
 * code never matches inside an id by chance.
 */
function holds(text: string, value: string): boolean {
  if (!SIX_DIGITS.test(value)) return text.includes(value);
  return new RegExp(`(?<![A-Za-z0-9])${value}(?![A-Za-z0-9])`).test(text);
}

/**
 * The values among `values` that any stored column of either log table contains: none is the answer
 * wanted. A text cell is searched with `holds`; a number cell (ids, times, counts) matches only a
 * value it equals whole, so a six-digit code never matches inside a time by chance (pull request 26,
 * review round 1; D-15), yet a code stored as a number is still found.
 */
function storedValuesFound(stub: Installed["stub"], values: string[]): Promise<string[]> {
  return runInDurableObject(stub, (_instance, state) => {
    const sql = state.storage.sql;
    const cells = [...sql.exec("SELECT * FROM activity_log").toArray(), ...sql.exec("SELECT * FROM activity_failure_accounts").toArray()].flatMap((row) => Object.values(row));
    return values.filter((value) => cells.some((cell) => (typeof cell === "string" ? holds(cell, value) : typeof cell === "number" && String(cell) === value)));
  });
}

/** The stored password salt and hash of the account `accountId`. */
function storedHash(stub: Installed["stub"], accountId: string): Promise<string[]> {
  return runInDurableObject(stub, (_instance, state) => {
    const row = state.storage.sql.exec<{ password_salt: string; password_hash: string }>(`SELECT password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`, accountId).one();
    return [row.password_salt, row.password_hash];
  });
}

function countIn(stub: Installed["stub"], table: string, where = "1", ...bindings: unknown[]): Promise<number> {
  return runInDurableObject(stub, (_instance, state) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bindings).one().n);
}

/** The account's actor as an entry names it: id, name and email at the time, `via` null. */
function actorOf(who: GateBrowser, name = who.name) {
  return { kind: "account", id: who.accountId, name, email: who.email, via: null };
}

function changeName(who: GateBrowser, name: string, extra: Record<string, unknown> = {}) {
  return post(who.installed.env, ROUTES.accountName.path, { accountId: who.accountId, name, ...extra }, { cookies: who.cookies });
}

function changePassword(who: GateBrowser, currentPassword: string, newPassword: string) {
  return post(who.installed.env, ROUTES.accountPassword.path, { accountId: who.accountId, currentPassword, newPassword }, { cookies: who.cookies });
}

/** Issues a reset link for `userId` through the issue route; answers the secret and link id. */
async function issued(admin: GateBrowser, userId: string): Promise<{ secret: string; linkId: string }> {
  const response = await post(admin.installed.env, ROUTES.accountResetLink.path, { accountId: admin.accountId, userId }, { cookies: admin.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  const body = (await response.json()) as { link: string; linkId: string };
  return { secret: body.link.slice(body.link.indexOf("#") + 1), linkId: body.linkId };
}

function useLink(installed: Installed, secret: string, password: string, address?: string) {
  return post(installed.env, ROUTES.resetLinkUse.path, { secret, password }, address ? { address } : {});
}

/**
 * Runs `work` with `activityLog.append` made to throw inside the object, restoring it after, so a
 * route's step meets a failing append (D-1).
 */
async function withAppendThrowing<T>(stub: Installed["stub"], work: () => Promise<T>): Promise<T> {
  await runInDurableObject(stub, (instance: Installation) => {
    const original = instance.activityLog.append.bind(instance.activityLog);
    (instance as unknown as { restoreAppend: () => void }).restoreAppend = () => (instance.activityLog.append = original);
    instance.activityLog.append = () => {
      throw new Error("append refused for the test");
    };
  });
  try {
    return await work();
  } finally {
    await runInDurableObject(stub, (instance: Installation) => (instance as unknown as { restoreAppend: () => void }).restoreAppend());
  }
}

async function internalError(response: Response): Promise<void> {
  expect(response.status).toBe(500);
  expect(((await response.json()) as { error: { code: string } }).error.code).toBe("may_have_been_saved");
}

describe("The stored-value search (pull request 26, review round 1)", { timeout: 60_000 }, () => {
  it("finds a six-digit code written in a text column, and not one that only an entry's time or id contains", async () => {
    const dana = await gateAdministrator("activity-own:search");
    // A time whose digits hold one code, and a name holding another as a word.
    const at = 1_796_812_345_600;
    await runInDurableObject(dana.installed.stub, (instance: Installation, state) =>
      state.storage.transactionSync(() => {
        instance.activityLog.append({ kind: "name_changed", actor: actorOf(dana) as never, detail: { from: dana.name, to: "Dana 654321" } }, at);
      }),
    );
    expect(String(at)).toContain("123456");
    expect(await storedValuesFound(dana.installed.stub, ["123456", "654321"])).toEqual(["654321"]);
    // A longer value is still found as a substring, and a number cell's whole value as itself.
    expect(await storedValuesFound(dana.installed.stub, ["Dana 6543"])).toEqual(["Dana 6543"]);
    expect(await storedValuesFound(dana.installed.stub, [String(at)])).toEqual([String(at)]);
  });
});

describe("My account's name (D-2, D-6; supports criterion 1)", { timeout: 60_000 }, () => {
  it("Own name: a change writes one name_changed entry, unmarked, the account acting with no subject and no viaAdministration, old and new names; the same name again writes nothing", async () => {
    const dana = await gateAdministrator("activity-own:name");
    const before = await entriesOf(dana.installed.stub);
    const response = await changeName(dana, "Dana Smith");
    expect(response.status, await response.clone().text()).toBe(200);

    const after = await entriesOf(dana.installed.stub);
    expect(after).toHaveLength(before.length + 1);
    const entry = after[0]!;
    expect(entry).toMatchObject({
      kind: "name_changed",
      actor: actorOf(dana),
      subject: null,
      project: null,
      networkAddress: null,
      count: 1,
      detail: { from: "Dana Admin", to: "Dana Smith" },
      accounts: [],
    });
    expect(entry.detail).not.toHaveProperty("viaAdministration");
    expect(describeEntry(entry, plainTime)).toEqual({ who: "Dana Admin", what: "Name changed", detail: "From Dana Admin to Dana Smith." });
    expect(marksOf(entry)).toEqual([]);

    // The same name again is no change: no entry.
    expect((await changeName(dana, "Dana Smith")).status).toBe(200);
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
  });

  it("Actor: the entry's actor is the session's account; a body naming another account is refused, writing nothing", async () => {
    const dana = await gateAdministrator("activity-own:name-actor");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const before = await entriesOf(dana.installed.stub);
    // Robin's session with Dana's account in the body: the gate refuses before any change.
    const refused = await post(dana.installed.env, ROUTES.accountName.path, { accountId: dana.accountId, name: "Not Robin" }, { cookies: robin.cookies });
    expect((await refusalOf(refused, [])).code).toBe("account_changed");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
    expect((await changeName(robin, "Robin Meadow")).status).toBe(200);
    const [entry] = ofKind(await entriesOf(dana.installed.stub), "name_changed");
    expect(entry!.actor).toEqual(actorOf(robin));
  });

  it("Rollback (D-1): a name change whose append throws answers may_have_been_saved and leaves the name as it was", async () => {
    const dana = await gateAdministrator("activity-own:name-rollback");
    const before = await entriesOf(dana.installed.stub);
    await internalError(await withAppendThrowing(dana.installed.stub, () => changeName(dana, "Dana Smith")));
    expect(await countIn(dana.installed.stub, USERS_TABLE, "id = ? AND name = ?", dana.accountId, "Dana Admin")).toBe(1);
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
  });
});

describe("My account's password (D-2, D-6; I12; supports criterion 3)", { timeout: 60_000 }, () => {
  it("Password change: with another session live and a reset link live, one password_changed entry: Other sessions ended. The unused reset link was cancelled.", async () => {
    const dana = await gateAdministrator("activity-own:password-both");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    await signedIn(dana.installed.env, ROBIN.email, GATE_PASSWORD);
    const link = await issued(dana, robin.accountId);
    const newPassword = madePassword();
    const response = await changePassword(robin, GATE_PASSWORD, newPassword);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ sessionsEnded: 1 });

    const changed = ofKind(await entriesOf(dana.installed.stub), "password_changed");
    expect(changed).toHaveLength(1);
    const entry = changed[0]!;
    expect(entry).toMatchObject({
      actor: actorOf(robin),
      subject: null,
      project: null,
      networkAddress: null,
      detail: { sessionsEnded: true, resetLinkCancelled: true },
    });
    expect(describeEntry(entry, plainTime)).toEqual({
      who: "Robin Field",
      what: "Password changed",
      detail: "Other sessions ended. The unused reset link was cancelled.",
    });
    expect(marksOf(entry)).toEqual([]);
    // No password, stored hash, link secret or link id reaches any stored column of the log.
    expect(await storedValuesFound(dana.installed.stub, [GATE_PASSWORD, newPassword, link.secret, link.linkId, ...(await storedHash(dana.installed.stub, robin.accountId))])).toEqual([]);
  });

  it("Password change, alone: with no other session and no link, the detail reads No other session was live.", async () => {
    const dana = await gateAdministrator("activity-own:password-alone");
    const response = await changePassword(dana, GATE_PASSWORD, madePassword());
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ sessionsEnded: 0 });
    const [entry] = ofKind(await entriesOf(dana.installed.stub), "password_changed");
    expect(entry).toMatchObject({ actor: actorOf(dana), detail: { sessionsEnded: false, resetLinkCancelled: false } });
    expect(describeEntry(entry!, plainTime).detail).toBe("No other session was live.");
  });

  it("Password change, a link and no other session: No other session was live. The unused reset link was cancelled.; a cancelled link is not counted as cancelled again", async () => {
    const dana = await gateAdministrator("activity-own:password-link");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const link = await issued(dana, robin.accountId);
    const firstNew = madePassword();
    expect((await changePassword(robin, GATE_PASSWORD, firstNew)).status).toBe(200);
    const [entry] = ofKind(await entriesOf(dana.installed.stub), "password_changed");
    expect(entry).toMatchObject({ detail: { sessionsEnded: false, resetLinkCancelled: true } });
    expect(describeEntry(entry!, plainTime).detail).toBe("No other session was live. The unused reset link was cancelled.");
    // Cancelled by the administrator before the next change: the next entry names no cancelled link.
    const other = await issued(dana, robin.accountId);
    expect(other.linkId).not.toBe(link.linkId);
    const cancel = await post(dana.installed.env, ROUTES.accountResetLinkCancel.path, { accountId: dana.accountId, linkId: other.linkId }, { cookies: dana.cookies });
    expect(cancel.status, await cancel.clone().text()).toBe(200);
    // A second browser signs in with the new password and changes it; the first browser's rotated session is the other one live.
    const robinAgain = { ...robin, cookies: await signedIn(dana.installed.env, ROBIN.email, firstNew) };
    expect((await changePassword(robinAgain, firstNew, madePassword())).status).toBe(200);
    const [latest] = ofKind(await entriesOf(dana.installed.stub), "password_changed");
    expect(latest).toMatchObject({ detail: { sessionsEnded: true, resetLinkCancelled: false } });
    expect(describeEntry(latest!, plainTime).detail).toBe("Other sessions ended.");
  });

  it("Wrong current password: refused account_password_wrong, writing no entry", async () => {
    const dana = await gateAdministrator("activity-own:password-wrong");
    const before = await entriesOf(dana.installed.stub);
    const wrong = madePassword();
    const response = await changePassword(dana, wrong, madePassword());
    expect((await refusalOf(response, [wrong])).code).toBe("account_password_wrong");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
  });

  it("Rollback (D-1): a password change whose append throws answers may_have_been_saved; the password, the other session and the link stay", async () => {
    const dana = await gateAdministrator("activity-own:password-rollback");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const other = await signedIn(dana.installed.env, ROBIN.email, GATE_PASSWORD);
    const link = await issued(dana, robin.accountId);
    const hashBefore = await storedHash(dana.installed.stub, robin.accountId);
    const before = await entriesOf(dana.installed.stub);
    await internalError(await withAppendThrowing(dana.installed.stub, () => changePassword(robin, GATE_PASSWORD, madePassword())));
    expect(await storedHash(dana.installed.stub, robin.accountId)).toEqual(hashBefore);
    expect(await countIn(dana.installed.stub, PASSWORD_RESETS_TABLE, "link_id = ? AND cancelled_at IS NULL", link.linkId)).toBe(1);
    const session = await post(dana.installed.env, ROUTES.accountName.path, { accountId: robin.accountId, name: "Robin Field" }, { cookies: other });
    expect(session.status).toBe(200);
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
  });
});

describe("two-step verification and recovery codes (D-2, D-6; I11; supports criterion 3)", { timeout: 180_000 }, () => {
  it("Two-step on / off: confirming writes two_step_on, turning off writes two_step_off, each the account acting, unmarked, with an empty detail; a wrong confirming code and a wrong password write nothing", async () => {
    const dana = await gateAdministrator("activity-own:two-step");
    // A wrong confirming code is refused and writes nothing.
    const started = await startedByRoutes(dana.installed.env, dana.cookies, GATE_PASSWORD);
    let before = await entriesOf(dana.installed.stub);
    const wrongCode = await wrongCodeLive(started.secret);
    const refusedOn = await post(dana.installed.env, TWO_STEP_CONFIRM_PATH, { accountId: dana.accountId, setupId: started.setupId, code: wrongCode }, { cookies: dana.cookies });
    expect((await refusalOf(refusedOn, [wrongCode])).code).toBe("two_step_code_wrong");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);

    const on = await turnedOnByRoutes(dana.installed.env, dana.cookies, GATE_PASSWORD);
    const [turnedOn] = ofKind(await entriesOf(dana.installed.stub), "two_step_on");
    expect(turnedOn).toMatchObject({ actor: actorOf(dana), subject: null, project: null, networkAddress: null, detail: {} });
    expect(describeEntry(turnedOn!, plainTime)).toEqual({ who: "Dana Admin", what: "Two-step verification turned on", detail: "" });
    expect(marksOf(turnedOn!)).toEqual([]);

    // A wrong password at turning off is refused and writes nothing.
    before = await entriesOf(dana.installed.stub);
    const wrongPassword = madePassword();
    const refusedOff = await post(dana.installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: dana.accountId, password: wrongPassword }, { cookies: dana.cookies });
    expect((await refusalOf(refusedOff, [wrongPassword])).code).toBe("two_step_password_wrong");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);

    const off = await post(dana.installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: dana.accountId, password: GATE_PASSWORD }, { cookies: dana.cookies });
    expect(off.status, await off.clone().text()).toBe(200);
    const entries = await entriesOf(dana.installed.stub);
    expect(ofKind(entries, "two_step_on")).toHaveLength(1);
    const [turnedOff] = ofKind(entries, "two_step_off");
    expect(turnedOff).toMatchObject({ actor: actorOf(dana), subject: null, detail: {} });
    expect(describeEntry(turnedOff!, plainTime)).toEqual({ who: "Dana Admin", what: "Two-step verification turned off", detail: "" });
    expect(entries[0]!.kind).toBe("two_step_off");
    // Neither the secret, the confirming code nor a recovery code reaches any stored column of the log.
    expect(await storedValuesFound(dana.installed.stub, [on.secretText, on.confirmCode, ...on.recoveryCodes, GATE_PASSWORD])).toEqual([]);
  });

  it("Recovery codes: renewing writes one recovery_codes_renewed entry: The earlier recovery codes no longer work.; a wrong code writes none", async () => {
    const dana = await gateAdministrator("activity-own:renew");
    const on = await turnedOnByRoutes(dana.installed.env, dana.cookies, GATE_PASSWORD);
    const before = await entriesOf(dana.installed.stub);
    const wrong = await post(dana.installed.env, TWO_STEP_RECOVERY_CODES_PATH, { accountId: dana.accountId, password: GATE_PASSWORD, code: on.confirmCode }, { cookies: dana.cookies });
    expect((await refusalOf(wrong, [])).code).toBe("two_step_code_wrong");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);

    const response = await post(dana.installed.env, TWO_STEP_RECOVERY_CODES_PATH, { accountId: dana.accountId, password: GATE_PASSWORD, code: await on.codes.next() }, { cookies: dana.cookies });
    expect(response.status, await response.clone().text()).toBe(200);
    const { recoveryCodes } = (await response.json()) as { recoveryCodes: string[] };
    const renewed = ofKind(await entriesOf(dana.installed.stub), "recovery_codes_renewed");
    expect(renewed).toHaveLength(1);
    expect(renewed[0]).toMatchObject({ actor: actorOf(dana), subject: null, networkAddress: null, detail: {} });
    expect(describeEntry(renewed[0]!, plainTime)).toEqual({ who: "Dana Admin", what: "Recovery codes renewed", detail: "The earlier recovery codes no longer work." });
    expect(await storedValuesFound(dana.installed.stub, [...recoveryCodes, ...on.recoveryCodes])).toEqual([]);
  });

  it("Rollback (D-1): confirming, renewing and turning off with a throwing append each answer may_have_been_saved and change nothing", async () => {
    const dana = await gateAdministrator("activity-own:two-step-rollback");
    const stub = dana.installed.stub;
    // Turning on: the confirm step answers may_have_been_saved and no two-step row is left.
    const started = await startedByRoutes(dana.installed.env, dana.cookies, GATE_PASSWORD);
    const confirmCode = await totpAt(started.secret, stepAt(Date.now()));
    await internalError(
      await withAppendThrowing(stub, () => post(dana.installed.env, TWO_STEP_CONFIRM_PATH, { accountId: dana.accountId, setupId: started.setupId, code: confirmCode }, { cookies: dana.cookies })),
    );
    expect(await countIn(stub, TWO_STEP_TABLE)).toBe(0);
    expect(ofKind(await entriesOf(stub), "two_step_on")).toEqual([]);

    const on = await turnedOnByRoutes(dana.installed.env, dana.cookies, GATE_PASSWORD);
    const codesBefore = await runInDurableObject(stub, (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${RECOVERY_CODES_TABLE} ORDER BY 1`).toArray());
    const before = await entriesOf(stub);
    const code = await on.codes.next();
    await internalError(await withAppendThrowing(stub, () => post(dana.installed.env, TWO_STEP_RECOVERY_CODES_PATH, { accountId: dana.accountId, password: GATE_PASSWORD, code }, { cookies: dana.cookies })));
    expect(await runInDurableObject(stub, (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${RECOVERY_CODES_TABLE} ORDER BY 1`).toArray())).toEqual(codesBefore);
    await internalError(await withAppendThrowing(stub, () => post(dana.installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: dana.accountId, password: GATE_PASSWORD }, { cookies: dana.cookies })));
    expect(await countIn(stub, TWO_STEP_TABLE)).toBe(1);
    expect(await runInDurableObject(stub, (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${RECOVERY_CODES_TABLE} ORDER BY 1`).toArray())).toEqual(codesBefore);
    expect(await entriesOf(stub)).toEqual(before);
  });
});

describe("a reset link's use (D-2, D-5, D-6; I2; supports criterion 3)", { timeout: 60_000 }, () => {
  it("Reset link used (I2): one password_reset entry: the link's holder acting, the account as subject, the issuer's stored name and the network address", async () => {
    const dana = await gateAdministrator("activity-own:reset-used");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const link = await issued(dana, robin.accountId);
    // The issuer's later rename does not change the name the link stored.
    expect((await changeName(dana, "Dana Smith")).status).toBe(200);
    const newPassword = madePassword();
    const response = await useLink(dana.installed, link.secret, newPassword, LINK_ADDRESS);
    expect(response.status, await response.clone().text()).toBe(200);

    const reset = ofKind(await entriesOf(dana.installed.stub), "password_reset");
    expect(reset).toHaveLength(1);
    const entry = reset[0]!;
    expect(entry).toMatchObject({
      actor: { kind: "link_holder", id: null, name: null, email: null, via: null },
      subject: { id: robin.accountId, name: ROBIN.name, email: ROBIN.email },
      project: null,
      networkAddress: LINK_ADDRESS,
      count: 1,
      detail: { issuerName: "Dana Admin" },
    });
    expect(describeEntry(entry, plainTime)).toEqual({
      who: "Holder of a reset link",
      what: "Password reset with a reset link",
      detail: `Account: Robin Field (robin@acme.test). Link issued by Dana Admin. Every session ended. From ${LINK_ADDRESS}.`,
    });
    expect(marksOf(entry)).toEqual([]);
    expect(await storedValuesFound(dana.installed.stub, [link.secret, await sha256Hex(link.secret), link.linkId, newPassword, ...(await storedHash(dana.installed.stub, robin.accountId))])).toEqual([]);
  });

  it("Reset link used without a client address: the entry reads a network address not known", async () => {
    const dana = await gateAdministrator("activity-own:reset-unknown");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const link = await issued(dana, robin.accountId);
    expect((await useLink(dana.installed, link.secret, madePassword())).status).toBe(200);
    const [entry] = ofKind(await entriesOf(dana.installed.stub), "password_reset");
    expect(entry).toMatchObject({ networkAddress: "unknown" });
    expect(describeEntry(entry!, plainTime).detail).toBe("Account: Robin Field (robin@acme.test). Link issued by Dana Admin. Every session ended. From a network address not known.");
  });

  it("Reset link used with no address in the object's input (an older Worker): the store records the network address as unknown", async () => {
    const dana = await gateAdministrator("activity-own:reset-no-address");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const link = await issued(dana, robin.accountId);
    const { namespace, id } = installation(dana.installed.env);
    const used = await callObject<Record<string, never>>(namespace, id, "useResetLink", { secretHash: await sha256Hex(link.secret), passwordHash: newHash() });
    expect(used.ok).toBe(true);
    const [entry] = ofKind(await entriesOf(dana.installed.stub), "password_reset");
    expect(entry).toMatchObject({ actor: { kind: "link_holder" }, subject: { id: robin.accountId }, networkAddress: "unknown", detail: { issuerName: "Dana Admin" } });
  });

  it("Reset link refused: a used, a cancelled and an expired link each write no entry", async () => {
    const dana = await gateAdministrator("activity-own:reset-refused");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const stub = dana.installed.stub;

    // Used: the second use writes nothing.
    const used = await issued(dana, robin.accountId);
    expect((await useLink(dana.installed, used.secret, madePassword(), LINK_ADDRESS)).status).toBe(200);
    let before = await entriesOf(stub);
    expect((await refusalOf(await useLink(dana.installed, used.secret, madePassword(), LINK_ADDRESS), [used.secret])).code).toBe("reset_link_unusable");
    expect(await entriesOf(stub)).toEqual(before);

    // Cancelled by an administrator.
    const cancelled = await issued(dana, robin.accountId);
    const cancel = await post(dana.installed.env, ROUTES.accountResetLinkCancel.path, { accountId: dana.accountId, linkId: cancelled.linkId }, { cookies: dana.cookies });
    expect(cancel.status, await cancel.clone().text()).toBe(200);
    before = await entriesOf(stub);
    expect((await refusalOf(await useLink(dana.installed, cancelled.secret, madePassword()), [cancelled.secret])).code).toBe("reset_link_cancelled");
    expect(await entriesOf(stub)).toEqual(before);

    // Expired: used in the store a day and a minute after its issue.
    const expired = await issued(dana, robin.accountId);
    before = await entriesOf(stub);
    const input = useResetLinkInput.parse({ secretHash: await sha256Hex(expired.secret), passwordHash: newHash(), address: LINK_ADDRESS });
    const later = Date.now() + 24 * 60 * 60 * 1000 + 60_000;
    const refusal = await runInDurableObject(stub, (instance: Installation) => instance.resetLinks.use(input, later).then(() => null, (error: unknown) => error));
    expect((refusal as { code?: string }).code).toBe("reset_link_unusable");
    expect(await entriesOf(stub)).toEqual(before);
  });

  it("Rollback (D-1): a use whose append throws answers may_have_been_saved; the password is unchanged and the link still works", async () => {
    const dana = await gateAdministrator("activity-own:reset-rollback");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const link = await issued(dana, robin.accountId);
    const hashBefore = await storedHash(dana.installed.stub, robin.accountId);
    const before = await entriesOf(dana.installed.stub);
    await internalError(await withAppendThrowing(dana.installed.stub, () => useLink(dana.installed, link.secret, madePassword(), LINK_ADDRESS)));
    expect(await storedHash(dana.installed.stub, robin.accountId)).toEqual(hashBefore);
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
    expect((await useLink(dana.installed, link.secret, madePassword(), LINK_ADDRESS)).status).toBe(200);
    expect(ofKind(await entriesOf(dana.installed.stub), "password_reset")).toHaveLength(1);
  });
});

/** A hash as the Worker makes it, with random salt and value: nothing here is a password's. */
function newHash() {
  const random = (n: number) => toBase64(crypto.getRandomValues(new Uint8Array(n)));
  return { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: random(16), hash: random(32) };
}
