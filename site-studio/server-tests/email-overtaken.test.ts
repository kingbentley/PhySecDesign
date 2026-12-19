import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { normaliseSetupCode } from "../shared/setup";
import { sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { USERS_TABLE } from "../server/installation/setupStore";
import { messagesTo, standInAnswers, type ReceivedMessage } from "./email-helpers";
import {
  asAdmin,
  asked,
  captureConsole,
  drained,
  finished,
  inObject,
  issued,
  linkIn,
  madeEmail,
  madePassword,
  MINUTE,
  neverLogged,
  next,
  ok,
  personOf,
  readLink,
  rows,
  secretsTo,
  SECOND,
  useLink,
  versionOf,
  waiting,
  worldOf,
  type Person,
  type World,
} from "./forgot-helpers";
import { gateAccountOn, GATE_PASSWORD, post, refusalOf } from "./signin-helpers";

// A waiting request overtaken by something newer (story 1.17, spec 5; D-26, criterion 11b): whatever
// cancels an account's reset links also drops its reset rows that are waiting and not started. One test
// for each event, through its own route, and the events that must leave a row alone. The rows are written
// by the "Forgot password" route; the job is run by the test on the object's clock, two hours ahead.

captureConsole();

const ADDRESS = "192.0.2.120";
/** The reset rows waiting for `email`. */
const rowsFor = async (world: World, email: string) => (await waiting(world)).filter((row) => row.kind === "reset" && row.email === email).length;
const ask = (world: World, email: string) => asked(world, email, { address: ADDRESS });
/** Runs the object's due work now, as its alarm would, whether or not the job is scheduled. */
const runNow = (world: World) => inObject(world, (instance) => instance["runDueWork"](world.time.now));

/** Whether a received message is an owner's notice, which an administrator's issue makes from spec 6 (D-8) and which holds no link. */
const isNotice = (message: ReceivedMessage) => String(message.body.subject ?? message.body.Subject ?? "").startsWith("A password reset was issued");
/** The reset messages and the owners' notices a mailbox received. */
const received = async (email: string) => {
  const messages = await messagesTo(email);
  return { resets: messages.filter((message) => !isNotice(message)), notices: messages.filter(isNotice) };
};

const deactivated = async (world: World, person: Person) => asAdmin(world, ROUTES.accountDeactivate.path, { userId: person.accountId, version: await versionOf(world, person) });
const reactivated = async (world: World, person: Person) => asAdmin(world, ROUTES.accountReactivate.path, { userId: person.accountId, version: await versionOf(world, person) });
const roleSet = async (world: World, person: Person, role: "administrator" | "standard") =>
  asAdmin(world, ROUTES.accountRole.path, { userId: person.accountId, role, version: await versionOf(world, person) });

/** Expects that nothing is left and no message went to `emails`, after running the job until it ends. */
async function nothingSent(world: World, emails: string[], what: string): Promise<void> {
  await drained(world);
  await finished(world, what);
  for (const email of emails) expect((await messagesTo(email)).length, `${what}: messages`).toBe(0);
}

describe("overtaken: each event that cancels the account's links drops its waiting requests (11b)", { timeout: 120_000 }, () => {
  it("Overtaken: an administrator's issue drops a waiting row and one between tries; the administrator's link works after 30 seconds and 2 minutes", async () => {
    const world = await worldOf("overtaken-issue");
    const tess = await personOf(world);
    await standInAnswers(tess.email, { status: 429 });
    await ask(world, tess.email);
    await next(world);
    const [between] = await waiting(world);
    expect([between?.attempts, between?.started_at], "one row between tries").toEqual([1, null]);
    await ask(world, tess.email);
    expect(await rowsFor(world, tess.email)).toBe(2);
    const byAnn = await issued(world, tess);
    expect(await rowsFor(world, tess.email)).toBe(0);
    // The issue's owner's notice (spec 6, D-8) is accepted, and so would be a reset message tried again.
    await standInAnswers(tess.email, {});
    for (const wait of [30 * SECOND, 2 * MINUTE]) {
      world.time.now += wait;
      await runNow(world);
      expect(await readLink(world, byAnn), `after ${wait / SECOND} seconds`).toBe("works");
    }
    const { resets, notices } = await received(tess.email);
    expect([resets.length, notices.length], "only the first try, and the notice").toEqual([1, 1]);
    await finished(world);
    expect(await useLink(world, byAnn)).toBe("works");
  });

  it("Overtaken: an email change drops the rows typed with the old email and with the new one; nothing is sent to either", async () => {
    const world = await worldOf("overtaken-email");
    const tess = await personOf(world);
    const moved = madeEmail("moved");
    await ask(world, tess.email);
    await ask(world, moved);
    await asAdmin(world, ROUTES.accountEmail.path, { userId: tess.accountId, email: moved, version: await versionOf(world, tess) });
    expect([await rowsFor(world, tess.email), await rowsFor(world, moved)]).toEqual([0, 0]);
    await nothingSent(world, [tess.email, moved], "email change");
  });

  it("Overtaken: a deactivation drops the row, and a reactivation brings none back", async () => {
    const world = await worldOf("overtaken-deactivation");
    const tess = await personOf(world);
    await ask(world, tess.email);
    await deactivated(world, tess);
    expect(await rowsFor(world, tess.email)).toBe(0);
    await reactivated(world, tess);
    expect(await rowsFor(world, tess.email)).toBe(0);
    await nothingSent(world, [tess.email], "deactivation");
  });

  it("Overtaken: a promotion drops the row", async () => {
    const world = await worldOf("overtaken-promotion");
    const tess = await personOf(world);
    await ask(world, tess.email);
    await roleSet(world, tess, "administrator");
    expect(await rowsFor(world, tess.email)).toBe(0);
    await nothingSent(world, [tess.email], "promotion");
  });

  it("Overtaken: the person's own password change drops the row; no message", async () => {
    const world = await worldOf("overtaken-own-password");
    const tess = await gateAccountOn(world.installed, { email: madeEmail("tess"), name: "Tess Standard" });
    await ask(world, tess.email);
    const changed = await post(world.installed.env, ROUTES.accountPassword.path, { accountId: tess.accountId, currentPassword: GATE_PASSWORD, newPassword: madePassword() }, { cookies: tess.cookies });
    await ok(changed, "the password change");
    expect(await rowsFor(world, tess.email)).toBe(0);
    await nothingSent(world, [tess.email], "own password change");
  });

  it("Overtaken: the use of an administrator's link, and of an emailed one, drops the row; no message after the new password", async () => {
    const world = await worldOf("overtaken-use");
    const tess = await personOf(world);
    const byAnn = await issued(world, tess);
    await ask(world, tess.email);
    expect(await useLink(world, byAnn)).toBe("works");
    expect(await rowsFor(world, tess.email)).toBe(0);
    // No reset message; the issue's owner's notice (spec 6, D-8) is the one message.
    await drained(world);
    await finished(world, "administrator's link used");
    const { resets, notices } = await received(tess.email);
    expect([resets.length, notices.length], "administrator's link used: messages").toEqual([0, 1]);

    const otto = await personOf(world, "Otto Other");
    await ask(world, otto.email);
    await drained(world);
    const [emailed] = await secretsTo(otto.email);
    await ask(world, otto.email);
    expect(await rowsFor(world, otto.email)).toBe(1);
    expect(await useLink(world, emailed!)).toBe("works");
    expect(await rowsFor(world, otto.email)).toBe(0);
    await drained(world);
    await finished(world, "emailed link used");
    expect((await messagesTo(otto.email)).length, "no message after the new password").toBe(1);
  });

  it("Overtaken: story 1.13's recovery drops the row waiting for that administrator", async () => {
    const world = await worldOf("overtaken-recovery");
    const ann = world.admin;
    // The test message that made email work went to Ann; only a reset message would hold a link.
    const before = (await messagesTo(ann.email)).length;
    await ask(world, ann.email);
    const symbols = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code = [...crypto.getRandomValues(new Uint8Array(24))].map((byte) => symbols[byte & 31]).join("");
    const codeHash = await sha256Hex(normaliseSetupCode(code));
    neverLogged.push(code, codeHash);
    const recovery = { ...world.installed.env, ADMIN_RECOVERY: JSON.stringify({ v: 1, email: ann.email, codeHash, expiresAt: Date.now() + 55 * MINUTE }) } as Env;
    await ok(await post(recovery, ROUTES.adminRecoveryUse.path, { code, password: madePassword() }, { address: "192.0.2.121" }), "the recovery");
    expect(await rowsFor(world, ann.email)).toBe(0);
    await drained(world);
    await finished(world, "recovery");
    expect((await messagesTo(ann.email)).length, "no reset message").toBe(before);
  });
});

describe("not overtaken", { timeout: 120_000 }, () => {
  it("Not overtaken: another account's row, an owner's notice, a role change that is not a promotion, a rename, a change refused or rolled back each leave the row, and each is sent", async () => {
    const world = await worldOf("not-overtaken");
    const tess = await personOf(world);
    const otto = await personOf(world, "Otto Other");
    const amy = await personOf(world, "Amy Admin");
    await rows(world, `UPDATE ${USERS_TABLE} SET role = 'administrator' WHERE id = ?`, amy.accountId);
    const pia = await personOf(world, "Pia Person");
    for (const person of [tess, otto, amy]) await ask(world, person.email);
    const { accountId: issuerId, name: issuerName } = world.admin;
    await inObject(world, (instance) => instance.email.addWaiting({ kind: "reset_notice", accountId: pia.accountId, issuerId, issuerName }, world.time.now));

    // Pia's own links are cancelled by an issue: another account's row and Pia's notice stay.
    await issued(world, pia);
    // Amy's role change is a demotion.
    await roleSet(world, amy, "standard");
    // Tess is renamed; then an email change refused (the email is Otto's) and a rename on a stale version.
    await asAdmin(world, ROUTES.accountRename.path, { userId: tess.accountId, name: "Tess Renamed", version: await versionOf(world, tess) });
    const taken = await post(world.installed.env, ROUTES.accountEmail.path, { accountId: world.admin.accountId, userId: tess.accountId, email: otto.email, version: await versionOf(world, tess) }, { cookies: world.admin.cookies });
    expect([taken.status, (await refusalOf(taken, [otto.email])).code]).toEqual([409, "account_email_taken"]);
    const stale = await post(world.installed.env, ROUTES.accountEmail.path, { accountId: world.admin.accountId, userId: tess.accountId, email: madeEmail("stale"), version: 1 }, { cookies: world.admin.cookies });
    expect(stale.status, "a change on a stale version is refused").not.toBe(200);
    await stale.text();

    // Pia's notice written above, and the one the issue wrote for her (spec 6, D-8).
    expect((await waiting(world)).map((row) => [row.kind, row.kind === "reset" ? [tess.email, otto.email, amy.email].indexOf(String(row.email)) : row.account_id === pia.accountId])).toEqual([
      ["reset", 0],
      ["reset", 1],
      ["reset", 2],
      ["reset_notice", true],
      ["reset_notice", true],
    ]);
    await drained(world);
    await finished(world);
    for (const person of [tess, otto, amy]) expect((await messagesTo(person.email)).length, person.name).toBe(1);
    const { resets, notices } = await received(pia.email);
    expect([resets.length, notices.length], pia.name).toEqual([0, 2]);
  });

  it("Not overtaken: a started row is left to its run when the account's links are cancelled; a waiting row of the same account goes", async () => {
    const world = await worldOf("not-overtaken-started");
    const tess = await personOf(world);
    await ask(world, tess.email);
    // Marked started as the job's step 3 leaves a row whose message is being sent.
    const [first] = await waiting(world);
    const startedAt = world.time.now;
    const version = await inObject(world, (instance) => instance.email.group().version);
    await inObject(world, (instance) =>
      instance.email.startWaiting({ id: Number(first!.id), accountId: tess.accountId } as Parameters<typeof instance.email.startWaiting>[0], version, null, startedAt),
    );
    await ask(world, tess.email);
    expect(await rowsFor(world, tess.email)).toBe(2);
    await issued(world, tess);
    const left = await waiting(world);
    // The started reset row, and the owner's notice the issue wrote (spec 6, D-8).
    expect(left.map((row) => [row.kind, row.kind === "reset" ? row.id : null, row.started_at])).toEqual([
      ["reset", first!.id, startedAt],
      ["reset_notice", null, null],
    ]);
    // The next run ends the started row as not confirmed, as after a stop during its send; only the
    // issue's owner's notice (spec 6, D-8) is sent.
    await drained(world);
    await finished(world);
    const { resets, notices } = await received(tess.email);
    expect([resets.length, notices.length]).toEqual([0, 1]);
  });

  it("Not overtaken: a deactivation rolled back after its cancel ran leaves the waiting row and the account as they were, and the row is sent", async () => {
    const world = await worldOf("not-overtaken-rolled-back");
    const tess = await personOf(world);
    await ask(world, tess.email);
    const version = await versionOf(world, tess);
    // The step's activity entry, written after the cancel, fails once, so the whole step is rolled back.
    await inObject(world, (instance) => {
      const log = instance.activityLog;
      const original = log.append;
      log.append = (() => {
        log.append = original;
        throw new Error("made to fail");
      }) as typeof log.append;
    });
    const refused = await post(world.installed.env, ROUTES.accountDeactivate.path, { accountId: world.admin.accountId, userId: tess.accountId, version }, { cookies: world.admin.cookies });
    expect(refused.status, "the deactivation fails").not.toBe(200);
    await refused.text();
    const [account] = await rows(world, `SELECT active, version FROM ${USERS_TABLE} WHERE id = ?`, tess.accountId);
    expect([account!.active, account!.version], "the deactivation is undone").toEqual([1, version]);
    expect(await rowsFor(world, tess.email)).toBe(1);
    await drained(world);
    await finished(world);
    expect((await messagesTo(tess.email)).length).toBe(1);
  });

  it("Not overtaken: an administrator's cancel of one link by its id leaves the account's waiting row, and it is sent", async () => {
    const world = await worldOf("not-overtaken-cancel-one");
    const tess = await personOf(world);
    const response = await post(world.installed.env, ROUTES.accountResetLink.path, { accountId: world.admin.accountId, userId: tess.accountId }, { cookies: world.admin.cookies });
    const { link, linkId } = (await response.json()) as { link: string; linkId: string };
    neverLogged.push(link.slice(link.indexOf("#") + 1));
    await ask(world, tess.email);
    await asAdmin(world, ROUTES.accountResetLinkCancel.path, { linkId });
    expect(await rowsFor(world, tess.email)).toBe(1);
    await drained(world);
    await finished(world);
    // The reset message, and the issue's owner's notice (spec 6, D-8).
    const { resets, notices } = await received(tess.email);
    expect([resets.length, notices.length]).toEqual([1, 1]);
  });

  it("Pressed again after the administrator's issue: a message, and the administrator's link cancelled once it is accepted (D-7)", async () => {
    const world = await worldOf("pressed-again");
    const tess = await personOf(world);
    const byAnn = await issued(world, tess);
    await ask(world, tess.email);
    await drained(world);
    await finished(world);
    // The issue's owner's notice (spec 6, D-8) holds no link: the reset message is the other one.
    const { resets, notices } = await received(tess.email);
    expect([resets.length, notices.length]).toEqual([1, 1]);
    const [emailed] = resets.map((message) => linkIn(message).secret);
    expect([await readLink(world, byAnn), await readLink(world, emailed!)]).toEqual(["reset_link_cancelled", "works"]);
  });
});
