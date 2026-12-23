import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { gateAccountOn, gateAdministrator, get, jarFrom, post, refusalOf, type GateBrowser, type Installed } from "./signin-helpers";

// A demotion cancels the invitations the demoted account sent (Kevin, 2026-12-03, on story 1.9's whole-story
// review, finding 1; extends D-8, which cancels them on deactivation). In the demoting step, every
// unused invitation the account sent, administrator and standard alike, is marked cancelled exactly as
// a deactivation marks it: the row, its role and its sender's name kept, `cancelled_at` the deciding
// time, its link refused `invitation_cancelled` (story 1.11, D-8), and a later promotion revives nothing. A promotion,
// the role the account already has, a stale version (`user_changed`) and the last administrator's
// demotion (`last_administrator`) cancel nothing; another administrator's invitations, and an
// invitation already accepted (its account), are untouched. Every value is made up for the test.

type Role = "administrator" | "standard";

/** The password every invitee here chooses: a made-up value, as in the deactivation tests. */
const INVITEE_PASSWORD = "another made-up passphrase";

function setRole(admin: GateBrowser, userId: string, role: Role, version: number) {
  return post(admin.installed.env, ROUTES.accountRole.path, { accountId: admin.accountId, userId, role, version }, { cookies: admin.cookies });
}

function rename(who: GateBrowser, name: string) {
  return post(who.installed.env, ROUTES.accountName.path, { accountId: who.accountId, name }, { cookies: who.cookies });
}

/** Sends an invitation as `who`; answers the link's secret. */
async function invite(who: GateBrowser, email: string, name: string, role: Role): Promise<string> {
  const invited = await post(who.installed.env, ROUTES.invite.path, { accountId: who.accountId, email, name, role }, { cookies: who.cookies });
  expect(invited.status, await invited.clone().text()).toBe(200);
  const { link } = (await invited.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

/** Every invitation row, as stored, by email. */
function invitations(installed: Installed) {
  return rows(installed, `SELECT email, role, inviter_id, inviter_name, cancelled_at FROM ${INVITATIONS_TABLE} ORDER BY email`);
}

/** The link's read and accept both refused invitation_cancelled (story 1.11, D-8), as a deactivated sender's cancelled link is; no account made. */
async function refused(installed: Installed, secret: string, name: string) {
  const read = await post(installed.env, ROUTES.invitationRead.path, { secret });
  expect((await refusalOf(read, [secret])).code).toBe("invitation_cancelled");
  const accepted = await post(installed.env, ROUTES.acceptInvite.path, { secret, name, password: INVITEE_PASSWORD });
  expect((await refusalOf(accepted, [secret, INVITEE_PASSWORD])).code).toBe("invitation_cancelled");
}

/** The link's read answers: the invitation is live. */
async function live(installed: Installed, secret: string) {
  const read = await post(installed.env, ROUTES.invitationRead.path, { secret });
  expect(read.status, await read.clone().text()).toBe(200);
}

function accountCount(installed: Installed, email: string): Promise<number> {
  return rows(installed, `SELECT COUNT(*) AS n FROM ${USERS_TABLE} WHERE email = ?`, email).then((found) => Number(found[0]!.n));
}

interface Scene {
  ann: GateBrowser;
  eve: GateBrowser;
  /** Eve's unused administrator invitation (Ivy) and standard one (Sam). */
  ivy: string;
  sam: string;
  /** Ann's own unused invitation (Otto). */
  otto: string;
  /** The account made by accepting Eve's administrator invitation to Acc, before the demotion, and its cookies. */
  acc: { id: string; cookies: Record<string, string> };
}

/** Administrators Ann and Eve. Eve sent two unused invitations and one already accepted; Ann sent one. */
async function scene(name: string): Promise<Scene> {
  const ann = await gateAdministrator(`account-demotion-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const { installed } = ann;
  const eve = await gateAccountOn(installed, { email: "eve@acme.test", name: "Eve Editor", role: "administrator" });
  const ivy = await invite(eve, "ivy@acme.test", "Ivy Invited", "administrator");
  const sam = await invite(eve, "sam@acme.test", "Sam Invited", "standard");
  const otto = await invite(ann, "otto@acme.test", "Otto Other", "standard");
  const accSecret = await invite(eve, "acc@acme.test", "Acc Accepted", "administrator");
  const accepted = await post(installed.env, ROUTES.acceptInvite.path, { secret: accSecret, name: "Acc Accepted", password: INVITEE_PASSWORD });
  expect(accepted.status, await accepted.clone().text()).toBe(200);
  const accId = String((await rows(installed, `SELECT id FROM ${USERS_TABLE} WHERE email = 'acc@acme.test'`))[0]!.id);
  return { ann, eve, ivy, sam, otto, acc: { id: accId, cookies: jarFrom(accepted) } };
}

describe("a demotion cancels the invitations the account sent (Kevin, 2026-12-03, on story 1.9's whole-story review, finding 1; extends D-8)", { timeout: 600_000 }, () => {
  it("cancels the demoted administrator's unused administrator and standard invitations in the demoting step, keeping each row; their links answer invitation_cancelled; another administrator's invitation and an accepted one's account are untouched", async () => {
    const { ann, eve, ivy, sam, otto, acc } = await scene("cancels");
    const { installed } = ann;
    const before = Date.now();
    const demoted = await setRole(ann, eve.accountId, "standard", 1);
    const after = Date.now();
    expect(demoted.status, await demoted.clone().text()).toBe(200);
    expect(await demoted.json()).toEqual({ id: eve.accountId, name: "Eve Editor", email: "eve@acme.test", role: "standard", active: true, version: 2 });

    // Both of Eve's unused invitations are kept with their role and sender's name, cancelled in that step;
    // Ann's is not. The accepted invitation left no row (story 1.4's D-3).
    const stored = await invitations(installed);
    expect(stored.map((row) => [row.email, row.role, row.inviter_id, row.inviter_name])).toEqual([
      ["ivy@acme.test", "administrator", eve.accountId, "Eve Editor"],
      ["otto@acme.test", "standard", ann.accountId, "Ann Admin"],
      ["sam@acme.test", "standard", eve.accountId, "Eve Editor"],
    ]);
    const [ivyRow, ottoRow, samRow] = stored;
    expect(Number(ivyRow!.cancelled_at)).toBeGreaterThanOrEqual(before);
    expect(Number(ivyRow!.cancelled_at)).toBeLessThanOrEqual(after);
    expect(samRow!.cancelled_at).toBe(ivyRow!.cancelled_at);
    expect(ottoRow!.cancelled_at).toBeNull();

    await refused(installed, ivy, "Ivy Invited");
    await refused(installed, sam, "Sam Invited");
    expect(await accountCount(installed, "ivy@acme.test")).toBe(0);
    expect(await accountCount(installed, "sam@acme.test")).toBe(0);
    await live(installed, otto);

    // The account made from Eve's accepted invitation stays an active administrator, its session working.
    expect(await rows(installed, `SELECT role, active FROM ${USERS_TABLE} WHERE id = ?`, acc.id)).toEqual([{ role: "administrator", active: 1 }]);
    expect((await get(installed.env, ROUTES.accounts.path, { cookies: acc.cookies })).status).toBe(200);
  });

  it("a promotion back revives nothing: the cancelled invitations keep their time and their links stay refused", async () => {
    const { ann, eve, ivy, sam } = await scene("promoted-back");
    const { installed } = ann;
    expect((await setRole(ann, eve.accountId, "standard", 1)).status).toBe(200);
    const cancelled = await invitations(installed);
    const promoted = await setRole(ann, eve.accountId, "administrator", 2);
    expect(promoted.status, await promoted.clone().text()).toBe(200);
    expect(await promoted.json()).toMatchObject({ role: "administrator", version: 3 });
    expect(await invitations(installed)).toEqual(cancelled);
    await refused(installed, ivy, "Ivy Invited");
    await refused(installed, sam, "Sam Invited");
  });

  it("an administrator demoting themself while another is active (D-6) cancels the invitations they sent", async () => {
    const { ann, eve, ivy, sam, otto } = await scene("self");
    const { installed } = ann;
    const demoted = await setRole(eve, eve.accountId, "standard", 1);
    expect(demoted.status, await demoted.clone().text()).toBe(200);
    expect(await demoted.json()).toMatchObject({ role: "standard", version: 2 });
    const stored = await invitations(installed);
    expect(stored.map((row) => [row.email, row.cancelled_at === null])).toEqual([
      ["ivy@acme.test", false],
      ["otto@acme.test", true],
      ["sam@acme.test", false],
    ]);
    await refused(installed, ivy, "Ivy Invited");
    await refused(installed, sam, "Sam Invited");
    await live(installed, otto);
  });

  it("demoting a deactivated administrator keeps the time the deactivation cancelled their invitations at", async () => {
    const { ann, eve } = await scene("inactive");
    const { installed } = ann;
    const deactivated = await post(installed.env, ROUTES.accountDeactivate.path, { accountId: ann.accountId, userId: eve.accountId, version: 1 }, { cookies: ann.cookies });
    expect(deactivated.status, await deactivated.clone().text()).toBe(200);
    const cancelled = await invitations(installed);
    expect(cancelled.filter((row) => row.inviter_id === eve.accountId).every((row) => row.cancelled_at !== null)).toBe(true);
    const demoted = await setRole(ann, eve.accountId, "standard", 2);
    expect(demoted.status, await demoted.clone().text()).toBe(200);
    expect(await demoted.json()).toMatchObject({ role: "standard", active: false, version: 3 });
    expect(await invitations(installed)).toEqual(cancelled);
  });

  it("the role the account already has, at the current version, and a stale version, the same role or a demotion, refused user_changed, cancel nothing", async () => {
    const { ann, eve, ivy, sam } = await scene("unchanged");
    const { installed } = ann;
    const untouched = await invitations(installed);
    expect(untouched.every((row) => row.cancelled_at === null)).toBe(true);

    // The administrator role Eve already has, at the current version: success, nothing written.
    const same = await setRole(ann, eve.accountId, "administrator", 1);
    expect(same.status, await same.clone().text()).toBe(200);
    expect(await same.json()).toMatchObject({ role: "administrator", version: 1 });
    expect(await invitations(installed)).toEqual(untouched);

    // Eve renames herself (version 2), so a page from version 1 is stale.
    expect((await rename(eve, "Eve Renamed")).status).toBe(200);
    for (const role of ["administrator", "standard"] as const) {
      const response = await setRole(ann, eve.accountId, role, 1);
      expect(response.status, role).toBe(409);
      expect((await refusalOf(response, [])).code, role).toBe("user_changed");
      expect(await invitations(installed), role).toEqual(untouched);
    }
    await live(installed, ivy);
    await live(installed, sam);
  });

  it("a promotion cancels nothing, even of an account holding a live invitation from when it was an administrator", async () => {
    const { ann, eve, ivy } = await scene("promotion");
    const { installed } = ann;
    // Eve made standard by a direct write that left her invitations live, as an account demoted before this change would be.
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET role = 'standard' WHERE id = ?`, eve.accountId));
    const untouched = await invitations(installed);
    const promoted = await setRole(ann, eve.accountId, "administrator", 1);
    expect(promoted.status, await promoted.clone().text()).toBe(200);
    expect(await promoted.json()).toMatchObject({ role: "administrator", version: 2 });
    expect(await invitations(installed)).toEqual(untouched);
    await live(installed, ivy);
  });

  it("the last administrator's demotion, refused last_administrator, cancels nothing", async () => {
    const solo = await gateAdministrator("account-demotion-last", undefined, { name: "Solo Admin", email: "solo@acme.test" });
    const { installed } = solo;
    const ivy = await invite(solo, "ivy@acme.test", "Ivy Invited", "administrator");
    const sam = await invite(solo, "sam@acme.test", "Sam Invited", "standard");
    const untouched = await invitations(installed);
    const response = await setRole(solo, solo.accountId, "standard", 1);
    expect(response.status).toBe(409);
    expect((await refusalOf(response, [])).code).toBe("last_administrator");
    expect(await invitations(installed)).toEqual(untouched);
    await live(installed, ivy);
    await live(installed, sam);
  });
});

describe("the role and deactivation summaries (story 1.9 wording.md, reworded for SCRUM-312; story 1.19, build 14)", () => {
  it("say the invitations cancelled are the ones the account sent that have not been accepted, and that a deactivation revokes the access tokens for good", () => {
    expect(ROUTES.accountRole.summary).toBe(
      "Changes an account's installation role, given the version the page read, for a signed-in administrator and the " +
        "account the page shows; a demotion cancels the invitations the account sent that have not been accepted; refuses " +
        "to demote the last active administrator.",
    );
    expect(ROUTES.accountDeactivate.summary).toBe(
      "Deactivates an account, given the version the page read, for a signed-in administrator and the account the page " +
        "shows: it cannot sign in, every session it had ends, its access tokens are revoked for good, and the invitations it " +
        "sent that have not been accepted are cancelled; refuses the last active administrator.",
    );
  });
});
