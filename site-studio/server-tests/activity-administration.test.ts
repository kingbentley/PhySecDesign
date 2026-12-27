import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { ROUTES } from "../shared/routes";
import { sha256Hex } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { PASSWORD_RESETS_TABLE } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  get,
  post,
  projectCreatedBy,
  refusalOf,
  signedIn,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";

// Administrators' changes in the activity log (story 1.14, spec 3b; D-2, D-6, D-7). Owns criteria 3
// (two-step reset, required and no longer required), 4 (invitation issued and cancelled, reset link
// issued and cancelled) and 5 (email, role and membership changes, deactivation and reactivation,
// project creation); supports 1 (entries for the page), 2 (an administrator's sign out everywhere)
// and 9 (the `viaAdministration` flag on every row). Takes deferred rows I1, I2, I3 and the
// administration parts of I10 and I12. Every matrix row runs through the routes, so the actor comes
// from the gate and never from the request body. Every name and email is made up; the only password
// is the gate helpers' made-up one, and no secret, link or link id is written to the log.

const ROBIN = { email: "robin@acme.test", name: "Robin Field" };
const PAT = { email: "pat@acme.test", name: "Pat Person" };

/** The log as the read answers it, newest first. */
function entriesOf(stub: Installed["stub"]): Promise<ActivityEntry[]> {
  return runInDurableObject(stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

function ofKind(entries: ActivityEntry[], kind: ActivityEntry["kind"]): ActivityEntry[] {
  return entries.filter((entry) => entry.kind === kind);
}

/** The entries written after `before` (the log as read earlier), oldest first. */
async function since(stub: Installed["stub"], before: ActivityEntry[]): Promise<ActivityEntry[]> {
  const known = new Set(before.map((entry) => entry.id));
  return (await entriesOf(stub)).filter((entry) => !known.has(entry.id)).reverse();
}

const plainTime = (value: string) => `<${value}>`;

/** The values among `values` that any stored column of either log table contains: none is the answer wanted. */
function storedValuesFound(stub: Installed["stub"], values: string[]): Promise<string[]> {
  return runInDurableObject(stub, (_instance, state) => {
    const sql = state.storage.sql;
    const stored = JSON.stringify([sql.exec("SELECT * FROM activity_log").toArray(), sql.exec("SELECT * FROM activity_failure_accounts").toArray()]);
    return values.filter((value) => stored.includes(value));
  });
}

/** The actor an entry names for `who`: the session's account with its name at the time, `via` null. */
function actorOf(who: GateBrowser, name = who.name) {
  return { kind: "account", id: who.accountId, name, email: who.email, via: null };
}

function subjectOf(who: { accountId: string; name: string; email: string }) {
  return { id: who.accountId, name: who.name, email: who.email };
}

function versionOf(who: GateBrowser): Promise<number> {
  return runInDurableObject(who.installed.stub, (_instance, state) =>
    state.storage.sql.exec<{ version: number }>(`SELECT version FROM ${USERS_TABLE} WHERE id = ?`, who.accountId).one().version,
  );
}

function send(admin: GateBrowser, path: string, body: Record<string, unknown>): Promise<Response> {
  return post(admin.installed.env, path, { accountId: admin.accountId, ...body }, { cookies: admin.cookies });
}

async function ok(response: Response): Promise<unknown> {
  expect(response.status, await response.clone().text()).toBe(200);
  return response.json();
}

/** Every entry an administrator's change writes: the gate's actor, the administrative mark, one entry. */
function expectAdministrative(entry: ActivityEntry, admin: GateBrowser, adminName = admin.name): void {
  expect(entry.actor).toEqual(actorOf(admin, adminName));
  expect(entry.detail).toMatchObject({ viaAdministration: true });
  expect(marksOf(entry)).toEqual(["administrative"]);
  expect(entry.count).toBe(1);
  expect(entry.accounts).toEqual([]);
}

/** Issues an invitation through the route; answers the secret and the expiry. */
async function invite(
  admin: GateBrowser,
  email: string,
  options: { role?: "administrator" | "standard"; projects?: { projectId: string; role: "editor" | "viewer" }[] } = {},
): Promise<{ secret: string; expiresAt: string }> {
  const body = { email, name: "Ivy Invited", role: options.role ?? "standard", ...(options.projects ? { projects: options.projects } : {}) };
  const reply = (await ok(await send(admin, ROUTES.invite.path, body))) as { link: string; expiresAt: string };
  return { secret: reply.link.slice(reply.link.indexOf("#") + 1), expiresAt: reply.expiresAt };
}

/** Issues a reset link through the route; answers the secret, link id and expiry. */
async function issueLink(admin: GateBrowser, userId: string): Promise<{ secret: string; linkId: string; expiresAt: string }> {
  const reply = (await ok(await send(admin, ROUTES.accountResetLink.path, { userId }))) as { link: string; linkId: string; expiresAt: string };
  return { secret: reply.link.slice(reply.link.indexOf("#") + 1), linkId: reply.linkId, expiresAt: reply.expiresAt };
}

/** The Users read's invitations, as the page reads them. */
async function liveInvitations(admin: GateBrowser): Promise<{ linkId: string; email: string }[]> {
  const response = await get(admin.installed.env, ROUTES.accounts.path, { cookies: admin.cookies });
  return ((await ok(response)) as { invitations: { linkId: string; email: string }[] }).invitations;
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

describe("two-step control (D-2; I2; criterion 3)", { timeout: 120_000 }, () => {
  it("Two-step reset (I2): an administrator's reset of another's two-step verification writes one two_step_reset entry naming them, marked", async () => {
    const dana = await gateAdministrator("activity-admin:two-step-reset");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    await turnedOnByRoutes(dana.installed.env, robin.cookies, GATE_PASSWORD);
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountTwoStepReset.path, { userId: robin.accountId }));

    const written = await since(dana.installed.stub, before);
    expect(written).toHaveLength(1);
    const entry = written[0]!;
    expect(entry).toMatchObject({ kind: "two_step_reset", subject: subjectOf(robin), project: null, networkAddress: null });
    expectAdministrative(entry, dana);
    expect(describeEntry(entry, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Two-step verification reset",
      detail: "Account: Robin Field (robin@acme.test). Set-up is offered at their next sign-in.",
    });
  });

  it("Required (I2): requiring writes two_step_required; removing it writes two_step_not_required; each names the account", async () => {
    const dana = await gateAdministrator("activity-admin:two-step-required");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    await turnedOnByRoutes(dana.installed.env, robin.cookies, GATE_PASSWORD);
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountTwoStepRequire.path, { userId: robin.accountId, required: true, version: await versionOf(robin) }));
    await ok(await send(dana, ROUTES.accountTwoStepRequire.path, { userId: robin.accountId, required: false, version: await versionOf(robin) }));

    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["two_step_required", "two_step_not_required"]);
    for (const entry of written) {
      expect(entry.subject).toEqual(subjectOf(robin));
      expectAdministrative(entry, dana);
    }
    expect(describeEntry(written[0]!, plainTime)).toEqual({ who: "Dana Admin", what: "Two-step verification required", detail: "Account: Robin Field (robin@acme.test)." });
    expect(describeEntry(written[1]!, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Two-step verification no longer required",
      detail: "Account: Robin Field (robin@acme.test).",
    });

    // The requirement already held is no change: refused user_changed as today, writing no entry.
    const after = await entriesOf(dana.installed.stub);
    const held = await send(dana, ROUTES.accountTwoStepRequire.path, { userId: robin.accountId, required: false, version: await versionOf(robin) });
    expect((await refusalOf(held, [])).code).toBe("user_changed");
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
  });

  it("Required refused: two_step_self_required on one's own account writes no entry; nor does a reset of an account with two-step off", async () => {
    const dana = await gateAdministrator("activity-admin:two-step-refused");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const before = await entriesOf(dana.installed.stub);
    const self = await send(dana, ROUTES.accountTwoStepRequire.path, { userId: dana.accountId, required: true, version: await versionOf(dana) });
    expect((await refusalOf(self, [])).code).toBe("two_step_self_required");
    const off = await send(dana, ROUTES.accountTwoStepReset.path, { userId: robin.accountId });
    expect((await refusalOf(off, [])).code).toBe("two_step_off");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
  });
});

describe("invitations and reset links (D-2; I1, I2, I10; criterion 4)", { timeout: 120_000 }, () => {
  it("Invitation issued (I1): with two projects, the email, role, both projects with their roles and the expiry; again to the same email, the replacement sentence", async () => {
    const dana = await gateAdministrator("activity-admin:invite");
    const plant = await projectCreatedBy(dana, "Plant P");
    const quay = await projectCreatedBy(dana, "Quay Q");
    const before = await entriesOf(dana.installed.stub);
    const first = await invite(dana, "ivy@acme.test", {
      projects: [
        { projectId: quay, role: "viewer" },
        { projectId: plant, role: "editor" },
      ],
    });
    const second = await invite(dana, "ivy@acme.test", { role: "administrator" });

    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["invitation_issued", "invitation_issued"]);
    const [issued, again] = written as [ActivityEntry, ActivityEntry];
    expect(issued).toMatchObject({
      subject: null,
      project: null,
      networkAddress: null,
      detail: {
        email: "ivy@acme.test",
        role: "standard",
        projects: [
          { name: "Quay Q", role: "viewer" },
          { name: "Plant P", role: "editor" },
        ],
        expiresAt: first.expiresAt,
        replaced: false,
        viaAdministration: true,
      },
    });
    expectAdministrative(issued, dana);
    expect(describeEntry(issued, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Invitation issued",
      detail: `To ivy@acme.test as Standard user. Projects: Quay Q (Viewer), Plant P (Editor). Expires <${first.expiresAt}>.`,
    });
    expect(again).toMatchObject({ detail: { email: "ivy@acme.test", role: "administrator", projects: [], expiresAt: second.expiresAt, replaced: true } });
    expectAdministrative(again, dana);
    expect(describeEntry(again, plainTime).detail).toBe(
      `To ivy@acme.test as Administrator. Projects: none. Expires <${second.expiresAt}>. It replaces the earlier invitation to this email.`,
    );
    // Neither secret, its hash nor a link id reaches any stored column of the log.
    const linkIds = await runInDurableObject(dana.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ link_id: string }>(`SELECT link_id FROM ${INVITATIONS_TABLE}`).toArray().map((row) => row.link_id),
    );
    expect(await storedValuesFound(dana.installed.stub, [first.secret, second.secret, await sha256Hex(first.secret), await sha256Hex(second.secret), ...linkIds])).toEqual([]);
  });

  it("Invitation issued after a cancelled earlier invitation (whole-story review #1): no replacement sentence, and the cancelled row is still deleted", async () => {
    const dana = await gateAdministrator("activity-admin:invite-after-cancel");
    await invite(dana, "ivy@acme.test");
    const [listed] = await liveInvitations(dana);
    await ok(await send(dana, ROUTES.invitationCancel.path, { linkId: listed!.linkId }));
    const before = await entriesOf(dana.installed.stub);
    const again = await invite(dana, "ivy@acme.test");
    const [issued] = await since(dana.installed.stub, before);
    expect(issued).toMatchObject({ kind: "invitation_issued", detail: { email: "ivy@acme.test", replaced: false } });
    expect(describeEntry(issued!, plainTime).detail).toBe(`To ivy@acme.test as Standard user. Projects: none. Expires <${again.expiresAt}>.`);
    const rows = await runInDurableObject(dana.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ link_id: string }>(`SELECT link_id FROM ${INVITATIONS_TABLE} WHERE email = ?`, "ivy@acme.test").toArray(),
    );
    expect(rows.map((row) => row.link_id)).not.toContain(listed!.linkId);
    expect(rows).toHaveLength(1);
  });

  it("Invitation issued after an expired earlier invitation (whole-story review #1): no replacement sentence, and the expired row is still deleted", async () => {
    const dana = await gateAdministrator("activity-admin:invite-after-expiry");
    await invite(dana, "ivy@acme.test");
    await runInDurableObject(dana.installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET expires_at = ? WHERE email = ?`, Date.now() - 60_000, "ivy@acme.test"));
    const before = await entriesOf(dana.installed.stub);
    const again = await invite(dana, "ivy@acme.test");
    const [issued] = await since(dana.installed.stub, before);
    expect(issued).toMatchObject({ kind: "invitation_issued", detail: { email: "ivy@acme.test", replaced: false } });
    expect(describeEntry(issued!, plainTime).detail).toBe(`To ivy@acme.test as Standard user. Projects: none. Expires <${again.expiresAt}>.`);
    const rows = await runInDurableObject(dana.installed.stub, (_instance, state) =>
      state.storage.sql.exec<{ expires_at: number }>(`SELECT expires_at FROM ${INVITATIONS_TABLE} WHERE email = ?`, "ivy@acme.test").toArray(),
    );
    expect(rows).toEqual([{ expires_at: Date.parse(again.expiresAt) }]);
  });

  it("Invitation refused: an email an account holds writes no entry", async () => {
    const dana = await gateAdministrator("activity-admin:invite-refused");
    await gateAccountOn(dana.installed, ROBIN);
    const before = await entriesOf(dana.installed.stub);
    const refused = await send(dana, ROUTES.invite.path, { email: ROBIN.email, name: "Robin Again", role: "standard" });
    expect((await refusalOf(refused, [])).code).toBe("invitation_email_taken");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
  });

  it("Invitation cancelled (I2): cancelling by its link id writes invitation_cancelled with its email; a second cancel (link_gone) writes none", async () => {
    const dana = await gateAdministrator("activity-admin:invite-cancel");
    await invite(dana, "ivy@acme.test");
    const [listed] = await liveInvitations(dana);
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.invitationCancel.path, { linkId: listed!.linkId }));
    const written = await since(dana.installed.stub, before);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ kind: "invitation_cancelled", subject: null, detail: { email: "ivy@acme.test" } });
    expectAdministrative(written[0]!, dana);
    expect(describeEntry(written[0]!, plainTime)).toEqual({ who: "Dana Admin", what: "Invitation cancelled", detail: "To ivy@acme.test." });

    const after = await entriesOf(dana.installed.stub);
    expect((await refusalOf(await send(dana, ROUTES.invitationCancel.path, { linkId: listed!.linkId }), [])).code).toBe("link_gone");
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
    expect(await storedValuesFound(dana.installed.stub, [listed!.linkId])).toEqual([]);
  });

  it("Reset link issued, cancelled (I2): reset_link_issued with the expiry, then reset_link_cancelled, each naming the account; the link and its id are nowhere in the log", async () => {
    const dana = await gateAdministrator("activity-admin:reset-link");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const before = await entriesOf(dana.installed.stub);
    const link = await issueLink(dana, robin.accountId);
    await ok(await send(dana, ROUTES.accountResetLinkCancel.path, { linkId: link.linkId }));

    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["reset_link_issued", "reset_link_cancelled"]);
    const [issued, cancelled] = written as [ActivityEntry, ActivityEntry];
    expect(issued).toMatchObject({ subject: subjectOf(robin), detail: { expiresAt: link.expiresAt } });
    expectAdministrative(issued, dana);
    expect(describeEntry(issued, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Reset link issued",
      detail: `Account: Robin Field (robin@acme.test). Expires <${link.expiresAt}>.`,
    });
    expect(cancelled).toMatchObject({ subject: subjectOf(robin) });
    expectAdministrative(cancelled, dana);
    expect(describeEntry(cancelled, plainTime)).toEqual({ who: "Dana Admin", what: "Reset link cancelled", detail: "Account: Robin Field (robin@acme.test)." });
    expect(await storedValuesFound(dana.installed.stub, [link.secret, await sha256Hex(link.secret), link.linkId])).toEqual([]);

    // A refused issue (one's own account) and a refused cancel (already cancelled) write none.
    const after = await entriesOf(dana.installed.stub);
    expect((await refusalOf(await send(dana, ROUTES.accountResetLink.path, { userId: dana.accountId }), [])).code).toBe("account_is_yours");
    expect((await refusalOf(await send(dana, ROUTES.accountResetLinkCancel.path, { linkId: link.linkId }), [])).code).toBe("link_gone");
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
  });
});

describe("accounts and roles (D-2, D-6; I1, I12; criteria 5 and 2)", { timeout: 120_000 }, () => {
  it("Rename (I1): renaming another and oneself through Administration each write a marked name_changed naming the account; the same name writes none", async () => {
    const dana = await gateAdministrator("activity-admin:rename");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountRename.path, { userId: robin.accountId, name: "Robin Meadow", version: await versionOf(robin) }));
    await ok(await send(dana, ROUTES.accountRename.path, { userId: dana.accountId, name: "Dana Smith", version: await versionOf(dana) }));
    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["name_changed", "name_changed"]);
    const [other, own] = written as [ActivityEntry, ActivityEntry];
    expect(other).toMatchObject({ subject: subjectOf(robin), detail: { from: "Robin Field", to: "Robin Meadow" } });
    expectAdministrative(other, dana);
    expect(describeEntry(other, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Name changed",
      detail: "Account: Robin Field (robin@acme.test). From Robin Field to Robin Meadow.",
    });
    // The administrator's own account, through Administration, is named as its subject too.
    expect(own).toMatchObject({ subject: subjectOf(dana), detail: { from: "Dana Admin", to: "Dana Smith" } });
    expectAdministrative(own, dana);
    expect(describeEntry(own, plainTime).detail).toBe("Account: Dana Admin (dana@acme.test). From Dana Admin to Dana Smith.");

    // The same name is no change.
    const after = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountRename.path, { userId: robin.accountId, name: "Robin Meadow", version: await versionOf(robin) }));
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
  });

  it("Email (I1): an active account's change writes both emails with Every session ended. and the cancelled link; a deactivated account's, neither; the same email writes none", async () => {
    const dana = await gateAdministrator("activity-admin:email");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const pat = await gateAccountOn(dana.installed, PAT);
    await issueLink(dana, robin.accountId);
    await ok(await send(dana, ROUTES.accountDeactivate.path, { userId: pat.accountId, version: await versionOf(pat) }));
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountEmail.path, { userId: robin.accountId, email: "robin.field@acme.test", version: await versionOf(robin) }));
    await ok(await send(dana, ROUTES.accountEmail.path, { userId: pat.accountId, email: "pat.person@acme.test", version: await versionOf(pat) }));

    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["email_changed", "email_changed"]);
    const [active, deactivated] = written as [ActivityEntry, ActivityEntry];
    expect(active).toMatchObject({
      subject: subjectOf(robin),
      detail: { from: ROBIN.email, to: "robin.field@acme.test", sessionsEnded: true, resetLinkCancelled: true },
    });
    expectAdministrative(active, dana);
    expect(describeEntry(active, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Email changed",
      detail: "Account: Robin Field. From robin@acme.test to robin.field@acme.test. Every session ended. Their unused reset link was cancelled.",
    });
    expect(deactivated).toMatchObject({ subject: subjectOf(pat), detail: { sessionsEnded: false, resetLinkCancelled: false } });
    expectAdministrative(deactivated, dana);
    expect(describeEntry(deactivated, plainTime).detail).toBe("Account: Pat Person. From pat@acme.test to pat.person@acme.test.");

    const after = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountEmail.path, { userId: robin.accountId, email: "robin.field@acme.test", version: await versionOf(robin) }));
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
  });

  it("Email taken: refused account_email_taken, writing no entry", async () => {
    const dana = await gateAdministrator("activity-admin:email-taken");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    await gateAccountOn(dana.installed, PAT);
    const before = await entriesOf(dana.installed.stub);
    const refused = await send(dana, ROUTES.accountEmail.path, { userId: robin.accountId, email: PAT.email, version: await versionOf(robin) });
    expect((await refusalOf(refused, [])).code).toBe("account_email_taken");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
  });

  it("Email, own account (D-6): an administrator changing their own email through Administration is logged with the old email as both actor and subject", async () => {
    const dana = await gateAdministrator("activity-admin:email-own");
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountEmail.path, { userId: dana.accountId, email: "dana.admin@acme.test", version: await versionOf(dana) }));
    const written = await since(dana.installed.stub, before);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ kind: "email_changed", subject: subjectOf(dana), detail: { from: "dana@acme.test", to: "dana.admin@acme.test" } });
    expectAdministrative(written[0]!, dana);
    expect(written[0]!.actor.email).toBe("dana@acme.test");
  });

  it("Sent links alone: an administrator who issued a reset link and sent no invitation, demoted or deactivated, gives sentLinksCancelled", async () => {
    for (const change of ["demote", "deactivate"] as const) {
      const dana = await gateAdministrator(`activity-admin:sent-links-${change}`);
      const robin = await gateAccountOn(dana.installed, ROBIN);
      const pat = await gateAccountOn(dana.installed, { ...PAT, role: "administrator" });
      await issueLink(pat, robin.accountId);
      const before = await entriesOf(dana.installed.stub);
      if (change === "demote") await ok(await send(dana, ROUTES.accountRole.path, { userId: pat.accountId, role: "standard", version: await versionOf(pat) }));
      else await ok(await send(dana, ROUTES.accountDeactivate.path, { userId: pat.accountId, version: await versionOf(pat) }));
      const [entry] = await since(dana.installed.stub, before);
      expect(entry, change).toMatchObject({ kind: change === "demote" ? "role_changed" : "account_deactivated", subject: subjectOf(pat), detail: { sentLinksCancelled: true } });
    }
  });

  it("Sent links expired: a demoted administrator whose only invitation has expired gives sentLinksCancelled false", async () => {
    const dana = await gateAdministrator("activity-admin:sent-expired");
    const pat = await gateAccountOn(dana.installed, { ...PAT, role: "administrator" });
    await invite(pat, "ivy@acme.test");
    await runInDurableObject(dana.installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET expires_at = ?`, Date.now() - 60_000));
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountRole.path, { userId: pat.accountId, role: "standard", version: await versionOf(pat) }));
    const [entry] = await since(dana.installed.stub, before);
    expect(entry).toMatchObject({ kind: "role_changed", detail: { sentLinksCancelled: false, resetLinkCancelled: false } });
    expect(describeEntry(entry!, plainTime).detail).toBe("Account: Pat Person (pat@acme.test). From Administrator to Standard user.");
  });

  it("Role: a promotion with a live reset link names its cancellation; a demotion of one who sent an invitation names theirs; a plain change names none; the same role writes none", async () => {
    const dana = await gateAdministrator("activity-admin:role");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const pat = await gateAccountOn(dana.installed, { ...PAT, role: "administrator" });
    await issueLink(dana, robin.accountId);
    await invite(pat, "ivy@acme.test");
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountRole.path, { userId: robin.accountId, role: "administrator", version: await versionOf(robin) }));
    await ok(await send(dana, ROUTES.accountRole.path, { userId: pat.accountId, role: "standard", version: await versionOf(pat) }));
    await ok(await send(dana, ROUTES.accountRole.path, { userId: pat.accountId, role: "administrator", version: await versionOf(pat) }));

    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["role_changed", "role_changed", "role_changed"]);
    const [promoted, demoted, plain] = written as [ActivityEntry, ActivityEntry, ActivityEntry];
    expect(promoted).toMatchObject({
      subject: subjectOf(robin),
      detail: { from: "standard", to: "administrator", sentLinksCancelled: false, resetLinkCancelled: true },
    });
    expectAdministrative(promoted, dana);
    expect(describeEntry(promoted, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Installation role changed",
      detail: "Account: Robin Field (robin@acme.test). From Standard user to Administrator. Their unused reset link was cancelled.",
    });
    expect(demoted).toMatchObject({ subject: subjectOf(pat), detail: { from: "administrator", to: "standard", sentLinksCancelled: true, resetLinkCancelled: false } });
    expect(describeEntry(demoted, plainTime).detail).toBe(
      "Account: Pat Person (pat@acme.test). From Administrator to Standard user. Invitations and reset links they sent were cancelled.",
    );
    // Promoted again with nothing live to cancel: the bare change.
    expect(plain).toMatchObject({ detail: { from: "standard", to: "administrator", sentLinksCancelled: false, resetLinkCancelled: false } });
    expect(describeEntry(plain, plainTime).detail).toBe("Account: Pat Person (pat@acme.test). From Standard user to Administrator.");

    // The same role is no change: answered as stored, version kept, no entry.
    const after = await entriesOf(dana.installed.stub);
    const version = await versionOf(robin);
    const same = (await ok(await send(dana, ROUTES.accountRole.path, { userId: robin.accountId, role: "administrator", version }))) as { version: number };
    expect(same.version).toBe(version);
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
  });

  it("Last administrator: demoting the only active administrator is refused, writing no entry", async () => {
    const dana = await gateAdministrator("activity-admin:last-administrator");
    const before = await entriesOf(dana.installed.stub);
    const refused = await send(dana, ROUTES.accountRole.path, { userId: dana.accountId, role: "standard", version: await versionOf(dana) });
    expect((await refusalOf(refused, [])).code).toBe("last_administrator");
    const deactivate = await send(dana, ROUTES.accountDeactivate.path, { userId: dana.accountId, version: await versionOf(dana) });
    expect((await refusalOf(deactivate, [])).code).toBe("last_administrator");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
  });

  it("Deactivate, reactivate (I12): account_deactivated names what happened; account_reactivated names the account; the state already held writes none", async () => {
    const dana = await gateAdministrator("activity-admin:deactivate");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const pat = await gateAccountOn(dana.installed, { ...PAT, role: "administrator" });
    await issueLink(dana, robin.accountId);
    await invite(pat, "ivy@acme.test");
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountDeactivate.path, { userId: robin.accountId, version: await versionOf(robin) }));
    await ok(await send(dana, ROUTES.accountDeactivate.path, { userId: pat.accountId, version: await versionOf(pat) }));
    await ok(await send(dana, ROUTES.accountReactivate.path, { userId: robin.accountId, version: await versionOf(robin) }));

    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["account_deactivated", "account_deactivated", "account_reactivated"]);
    const [first, second, reactivated] = written as [ActivityEntry, ActivityEntry, ActivityEntry];
    expect(first).toMatchObject({ subject: subjectOf(robin), detail: { sessionsEnded: true, resetLinkCancelled: true, sentLinksCancelled: false } });
    expectAdministrative(first, dana);
    expect(describeEntry(first, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Account deactivated",
      detail: "Account: Robin Field (robin@acme.test). Every session ended. Their unused reset link was cancelled.",
    });
    expect(second).toMatchObject({ subject: subjectOf(pat), detail: { sessionsEnded: true, resetLinkCancelled: false, sentLinksCancelled: true } });
    expect(describeEntry(second, plainTime).detail).toBe("Account: Pat Person (pat@acme.test). Every session ended. Invitations and reset links they sent were cancelled.");
    expect(reactivated).toMatchObject({ subject: subjectOf(robin) });
    expectAdministrative(reactivated, dana);
    expect(describeEntry(reactivated, plainTime)).toEqual({ who: "Dana Admin", what: "Account reactivated", detail: "Account: Robin Field (robin@acme.test)." });

    // An account already active, or already inactive, at the current version: no change, no entry.
    const after = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountReactivate.path, { userId: robin.accountId, version: await versionOf(robin) }));
    await ok(await send(dana, ROUTES.accountDeactivate.path, { userId: pat.accountId, version: await versionOf(pat) }));
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
  });

  it("Deactivate with nothing live: no session, link or invitation: the bare entry", async () => {
    const dana = await gateAdministrator("activity-admin:deactivate-bare");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    // Robin's only session ended by an administrator's sign out everywhere first.
    await ok(await send(dana, ROUTES.accountSignOut.path, { userId: robin.accountId }));
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountDeactivate.path, { userId: robin.accountId, version: await versionOf(robin) }));
    const [entry] = await since(dana.installed.stub, before);
    expect(entry).toMatchObject({ kind: "account_deactivated", detail: { sessionsEnded: false, resetLinkCancelled: false, sentLinksCancelled: false } });
    expect(describeEntry(entry!, plainTime).detail).toBe("Account: Robin Field (robin@acme.test).");
  });

  it("Version: a stale version is refused user_changed by role, deactivate, reactivate, rename, email and requirement, writing no entry", async () => {
    const dana = await gateAdministrator("activity-admin:version");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const stale = (await versionOf(robin)) + 1;
    const before = await entriesOf(dana.installed.stub);
    const attempts: [string, Record<string, unknown>][] = [
      [ROUTES.accountRole.path, { userId: robin.accountId, role: "administrator", version: stale }],
      [ROUTES.accountDeactivate.path, { userId: robin.accountId, version: stale }],
      [ROUTES.accountReactivate.path, { userId: robin.accountId, version: stale }],
      [ROUTES.accountRename.path, { userId: robin.accountId, name: "Robin Meadow", version: stale }],
      [ROUTES.accountEmail.path, { userId: robin.accountId, email: "robin.field@acme.test", version: stale }],
      [ROUTES.accountTwoStepRequire.path, { userId: robin.accountId, required: false, version: stale }],
    ];
    for (const [path, body] of attempts) {
      expect((await refusalOf(await send(dana, path, body), [])).code, path).toBe("user_changed");
    }
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
  });

  it("Signed out everywhere (I1; supports criterion 2): an account with sessions, Every session ended.; a deactivated account, No session was live.", async () => {
    const dana = await gateAdministrator("activity-admin:sign-out");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    await signedIn(dana.installed.env, ROBIN.email, GATE_PASSWORD);
    const pat = await gateAccountOn(dana.installed, PAT);
    await ok(await send(dana, ROUTES.accountDeactivate.path, { userId: pat.accountId, version: await versionOf(pat) }));
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountSignOut.path, { userId: robin.accountId }));
    await ok(await send(dana, ROUTES.accountSignOut.path, { userId: pat.accountId }));
    // Again for Robin, now with no session live: logged as a request made.
    await ok(await send(dana, ROUTES.accountSignOut.path, { userId: robin.accountId }));

    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["signed_out_everywhere", "signed_out_everywhere", "signed_out_everywhere"]);
    const [ended, deactivated, none] = written as [ActivityEntry, ActivityEntry, ActivityEntry];
    expect(ended).toMatchObject({ subject: subjectOf(robin), detail: { sessionsEnded: true } });
    expectAdministrative(ended, dana);
    expect(describeEntry(ended, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Signed out everywhere",
      detail: "Account: Robin Field (robin@acme.test). Every session ended.",
    });
    expect(deactivated).toMatchObject({ subject: subjectOf(pat), detail: { sessionsEnded: false } });
    expect(describeEntry(deactivated, plainTime).detail).toBe("Account: Pat Person (pat@acme.test). No session was live.");
    expect(describeEntry(none, plainTime).detail).toBe("Account: Robin Field (robin@acme.test). No session was live.");

    // An unknown account is refused, writing none.
    const after = await entriesOf(dana.installed.stub);
    expect((await refusalOf(await send(dana, ROUTES.accountSignOut.path, { userId: "no-such-account" }), [])).code).toBe("account_not_found");
    expect(await entriesOf(dana.installed.stub)).toEqual(after);
  });

  it("Signed out everywhere, own account (D-6, D-7): the administrator signing their own account out through Administration is named as its subject, marked", async () => {
    const dana = await gateAdministrator("activity-admin:sign-out-own");
    const before = await entriesOf(dana.installed.stub);
    await ok(await send(dana, ROUTES.accountSignOut.path, { userId: dana.accountId }));
    const written = await since(dana.installed.stub, before);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ kind: "signed_out_everywhere", subject: subjectOf(dana), detail: { sessionsEnded: true, viaAdministration: true } });
    expectAdministrative(written[0]!, dana);
    expect(describeEntry(written[0]!, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Signed out everywhere",
      detail: "Account: Dana Admin (dana@acme.test). Every session ended.",
    });
  });
});

describe("projects and members (D-2, D-6; I3; criterion 5)", { timeout: 120_000 }, () => {
  it("Project (I3): creating writes project_created with the project's id and name, marked as the creator is an administrator (story 1.15, D-11)", async () => {
    const dana = await gateAdministrator("activity-admin:project");
    const before = await entriesOf(dana.installed.stub);
    const id = await projectCreatedBy(dana, "Plant P");
    const written = await since(dana.installed.stub, before);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ kind: "project_created", subject: null, project: { id, name: "Plant P" } });
    expectAdministrative(written[0]!, dana);
    expect(describeEntry(written[0]!, plainTime)).toEqual({ who: "Dana Admin", what: "Project created", detail: "Project: Plant P." });
    // Story 1.15 (spec 4; D-7, I17): the route is person only, so the mark follows the creator's role,
    // not the route's class; a standard creator's entry is covered by project-creation-setting.test.ts.
    expect(ROUTES.projectCreate.class).toBe("personOnly");
  });

  it("Members (I3): added as Viewer, changed to Editor, removed: three entries with the project's name at the time and the roles; the same role writes none", async () => {
    const dana = await gateAdministrator("activity-admin:members");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const projectId = await projectCreatedBy(dana, "Plant P");
    const before = await entriesOf(dana.installed.stub);
    const added = (await ok(await send(dana, ROUTES.projectMemberAdd.path, { projectId, memberId: robin.accountId, role: "viewer" }))) as { member: { version: number } };
    const changed = (await ok(
      await send(dana, ROUTES.projectMemberRole.path, { projectId, memberId: robin.accountId, role: "editor", version: added.member.version }),
    )) as { member: { version: number } };
    // The same role again: no change, no entry.
    const same = (await ok(
      await send(dana, ROUTES.projectMemberRole.path, { projectId, memberId: robin.accountId, role: "editor", version: changed.member.version }),
    )) as { member: { version: number } };
    expect(same.member.version).toBe(changed.member.version);
    // The project is renamed in storage before the removal: the entry names it as it is then.
    await runInDurableObject(dana.installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${PROJECTS_TABLE} SET name = 'Plant P2' WHERE id = ?`, projectId));
    await ok(await send(dana, ROUTES.projectMemberRemove.path, { projectId, memberId: robin.accountId, version: changed.member.version }));

    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["member_added", "member_role_changed", "member_removed"]);
    const [add, change, remove] = written as [ActivityEntry, ActivityEntry, ActivityEntry];
    for (const entry of written) {
      expect(entry.subject).toEqual(subjectOf(robin));
      expectAdministrative(entry, dana);
    }
    expect(add).toMatchObject({ project: { id: projectId, name: "Plant P" }, detail: { role: "viewer" } });
    expect(describeEntry(add, plainTime)).toEqual({ who: "Dana Admin", what: "Member added", detail: "Project: Plant P. Account: Robin Field (robin@acme.test), as Viewer." });
    expect(change).toMatchObject({ project: { id: projectId, name: "Plant P" }, detail: { from: "viewer", to: "editor" } });
    expect(describeEntry(change, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Project role changed",
      detail: "Project: Plant P. Account: Robin Field (robin@acme.test). From Viewer to Editor.",
    });
    expect(remove).toMatchObject({ project: { id: projectId, name: "Plant P2" }, detail: { role: "editor" } });
    expect(describeEntry(remove, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Member removed",
      detail: "Project: Plant P2. Account: Robin Field (robin@acme.test), who was Editor.",
    });
  });

  it("Member conflict: a stale version is refused membership_changed by a role change and a removal, and a second add member_exists, writing no entry", async () => {
    const dana = await gateAdministrator("activity-admin:members-conflict");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const projectId = await projectCreatedBy(dana, "Plant P");
    const added = (await ok(await send(dana, ROUTES.projectMemberAdd.path, { projectId, memberId: robin.accountId, role: "viewer" }))) as { member: { version: number } };
    const before = await entriesOf(dana.installed.stub);
    const stale = added.member.version + 1;
    expect((await refusalOf(await send(dana, ROUTES.projectMemberRole.path, { projectId, memberId: robin.accountId, role: "editor", version: stale }), [])).code).toBe(
      "membership_changed",
    );
    expect((await refusalOf(await send(dana, ROUTES.projectMemberRemove.path, { projectId, memberId: robin.accountId, version: stale }), [])).code).toBe(
      "membership_changed",
    );
    expect((await refusalOf(await send(dana, ROUTES.projectMemberAdd.path, { projectId, memberId: robin.accountId, role: "editor" }), [])).code).toBe("member_exists");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);
    expect(
      await runInDurableObject(dana.installed.stub, (_instance, state) =>
        state.storage.sql.exec<{ role: string }>(`SELECT role FROM ${PROJECT_MEMBERS_TABLE} WHERE account_id = ?`, robin.accountId).one().role,
      ),
    ).toBe("viewer");
  });
});

describe("the actor and the step (D-1, D-6)", { timeout: 120_000 }, () => {
  it("Actor: each entry names the gate's actor, a second administrator's own changes name them, and a body naming another account is refused account_changed, writing none", async () => {
    const dana = await gateAdministrator("activity-admin:actor");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const pat = await gateAccountOn(dana.installed, { ...PAT, role: "administrator" });
    const before = await entriesOf(dana.installed.stub);
    // Pat's session with Dana's account in the body: the page binding refuses before any change.
    const crossed = await post(dana.installed.env, ROUTES.accountRename.path, { accountId: dana.accountId, userId: robin.accountId, name: "Not Robin", version: await versionOf(robin) }, { cookies: pat.cookies });
    expect((await refusalOf(crossed, [])).code).toBe("account_changed");
    expect(await entriesOf(dana.installed.stub)).toEqual(before);

    const projectId = await projectCreatedBy(pat, "Quay Q");
    await ok(await send(pat, ROUTES.projectMemberAdd.path, { projectId, memberId: robin.accountId, role: "viewer" }));
    await ok(await send(pat, ROUTES.accountRename.path, { userId: robin.accountId, name: "Robin Meadow", version: await versionOf(robin) }));
    await ok(await send(pat, ROUTES.accountSignOut.path, { userId: robin.accountId }));
    await invite(pat, "ivy@acme.test");
    const written = await since(dana.installed.stub, before);
    expect(written.map((entry) => entry.kind)).toEqual(["project_created", "member_added", "name_changed", "signed_out_everywhere", "invitation_issued"]);
    for (const entry of written) expectAdministrative(entry, pat);
  });

  it("Rollback (D-1): a role change, a deactivation, an invitation and a member's addition whose append throws answer may_have_been_saved and change nothing", async () => {
    const dana = await gateAdministrator("activity-admin:rollback");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const projectId = await projectCreatedBy(dana, "Plant P");
    const stub = dana.installed.stub;
    const before = await entriesOf(stub);
    const version = await versionOf(robin);
    const internal = async (response: Response) => {
      expect(response.status).toBe(500);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe("may_have_been_saved");
    };
    await internal(await withAppendThrowing(stub, () => send(dana, ROUTES.accountRole.path, { userId: robin.accountId, role: "administrator", version })));
    await internal(await withAppendThrowing(stub, () => send(dana, ROUTES.accountDeactivate.path, { userId: robin.accountId, version })));
    await internal(await withAppendThrowing(stub, () => send(dana, ROUTES.invite.path, { email: "ivy@acme.test", name: "Ivy Invited", role: "standard" })));
    await internal(await withAppendThrowing(stub, () => send(dana, ROUTES.projectMemberAdd.path, { projectId, memberId: robin.accountId, role: "viewer" })));
    const robinRow = await runInDurableObject(stub, (_instance, state) =>
      state.storage.sql.exec<{ role: string; active: number; version: number }>(`SELECT role, active, version FROM ${USERS_TABLE} WHERE id = ?`, robin.accountId).one(),
    );
    expect(robinRow).toEqual({ role: "standard", active: 1, version });
    const counts = await runInDurableObject(stub, (_instance, state) => ({
      invitations: state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${INVITATIONS_TABLE}`).one().n,
      members: state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${PROJECT_MEMBERS_TABLE}`).one().n,
      links: state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${PASSWORD_RESETS_TABLE}`).one().n,
    }));
    expect(counts).toEqual({ invitations: 0, members: 0, links: 0 });
    expect(await entriesOf(stub)).toEqual(before);
    // Robin's session survived the rolled-back deactivation.
    expect((await get(dana.installed.env, ROUTES.account.path, { cookies: robin.cookies })).status).toBe(200);
  });

  it("Rollback (D-1): a reset link's cancellation and a project's creation whose append throws answer may_have_been_saved and change nothing", async () => {
    const dana = await gateAdministrator("activity-admin:rollback-link-project");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const link = await issueLink(dana, robin.accountId);
    const stub = dana.installed.stub;
    const before = await entriesOf(stub);
    const internal = async (response: Response) => {
      expect(response.status).toBe(500);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe("may_have_been_saved");
    };
    await internal(await withAppendThrowing(stub, () => send(dana, ROUTES.accountResetLinkCancel.path, { linkId: link.linkId })));
    await internal(await withAppendThrowing(stub, () => send(dana, ROUTES.projectCreate.path, { name: "Plant P", scopeName: "Initial design" })));
    const state = await runInDurableObject(stub, (_instance, s) => ({
      cancelled: s.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${PASSWORD_RESETS_TABLE} WHERE cancelled_at IS NOT NULL`).one().n,
      projects: s.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${PROJECTS_TABLE}`).one().n,
    }));
    expect(state).toEqual({ cancelled: 0, projects: 0 });
    expect(await entriesOf(stub)).toEqual(before);
    // The link is still live: cancelling it now succeeds.
    await ok(await send(dana, ROUTES.accountResetLinkCancel.path, { linkId: link.linkId }));
  });

  it("Rollback (D-1): an email change and a sign out everywhere whose append throws answer may_have_been_saved; the email is unchanged and the session still works", async () => {
    const dana = await gateAdministrator("activity-admin:rollback-email-sign-out");
    const robin = await gateAccountOn(dana.installed, ROBIN);
    const stub = dana.installed.stub;
    const before = await entriesOf(stub);
    const internal = async (response: Response) => {
      expect(response.status).toBe(500);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe("may_have_been_saved");
    };
    const version = await versionOf(robin);
    await internal(await withAppendThrowing(stub, () => send(dana, ROUTES.accountEmail.path, { userId: robin.accountId, email: "robin.field@acme.test", version })));
    await internal(await withAppendThrowing(stub, () => send(dana, ROUTES.accountSignOut.path, { userId: robin.accountId })));
    const row = await runInDurableObject(stub, (_instance, state) =>
      state.storage.sql.exec<{ email: string; version: number }>(`SELECT email, version FROM ${USERS_TABLE} WHERE id = ?`, robin.accountId).one(),
    );
    expect(row).toEqual({ email: ROBIN.email, version });
    expect(await entriesOf(stub)).toEqual(before);
    expect((await get(dana.installed.env, ROUTES.account.path, { cookies: robin.cookies })).status).toBe(200);
  });
});
