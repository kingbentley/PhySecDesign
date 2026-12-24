import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { sha256Hex } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { INVITATION_PROJECTS_TABLE, INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { PASSWORD_RESETS_TABLE } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { gateAccountOn, gateAdministrator, get, post, projectCreatedBy, refusalOf, type GateBrowser, type Installed, type Wrap } from "./signin-helpers";

// Cancelling one link by its public link id, and the cancelled refusals (story 1.11, spec 1; D-8, D-9,
// D-10, D-21). Supports criteria 13 and 16 (each kind cancelled; a cancelled link says so) and 18 (an
// invitation from a sender since deactivated answers invitation_cancelled); deferred rows R1 (the
// email-change refusal's new text), R4 and R10. A cancel takes the link id the Users read answered,
// never an email or a secret, so an invitation that replaced the one the page showed is never
// cancelled unseen. Every value is made up for the test.

const INVITATION_CANCEL_PATH = ROUTES.invitationCancel.path;
const RESET_CANCEL_PATH = ROUTES.accountResetLinkCancel.path;
const INVITEE_PASSWORD = "another made-up passphrase";

type Answer = { status: number; code?: string; field?: string; body?: unknown };

async function answer(response: Response): Promise<Answer> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  const refusal = await refusalOf(response, []);
  return refusal.field === undefined ? { status: response.status, code: refusal.code } : { status: response.status, code: refusal.code, field: refusal.field };
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

/** The links and their project rows, as stored: for "nothing written". */
async function links(installed: Installed): Promise<string> {
  return JSON.stringify([
    await rows(installed, `SELECT * FROM ${INVITATIONS_TABLE} ORDER BY email`),
    await rows(installed, `SELECT * FROM ${INVITATION_PROJECTS_TABLE} ORDER BY invitation_hash, project_id`),
    await rows(installed, `SELECT * FROM ${PASSWORD_RESETS_TABLE} ORDER BY link_id`),
  ]);
}

function cancelInvitation(who: GateBrowser, linkId: string, options: { accountId?: string; cookies?: Record<string, string>; origin?: string | null; header?: string | null } = {}) {
  return post(
    who.installed.env,
    INVITATION_CANCEL_PATH,
    { accountId: options.accountId ?? who.accountId, linkId },
    { cookies: options.cookies ?? who.cookies, origin: options.origin, header: options.header },
  );
}

function cancelResetLink(who: GateBrowser, linkId: string) {
  return post(who.installed.env, RESET_CANCEL_PATH, { accountId: who.accountId, linkId }, { cookies: who.cookies });
}

/** Invites through the route as `who`; answers the link's secret. */
async function invite(who: GateBrowser, email: string, options: { projects?: { projectId: string; role: "editor" | "viewer" }[] } = {}): Promise<string> {
  const body = { accountId: who.accountId, email, name: "Ivy Invited", role: "standard", ...(options.projects ? { projects: options.projects } : {}) };
  const invited = await post(who.installed.env, ROUTES.invite.path, body, { cookies: who.cookies });
  expect(invited.status, await invited.clone().text()).toBe(200);
  const { link } = (await invited.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}

/** The Users read's invitations and reset links, as the page reads them. */
async function usersRead(who: GateBrowser): Promise<{ invitations: { linkId: string; email: string }[]; resetLinks: { linkId: string; userId: string }[] }> {
  const read = await answer(await get(who.installed.env, ROUTES.accounts.path, { cookies: who.cookies }));
  expect(read.status, JSON.stringify(read)).toBe(200);
  return read.body as { invitations: { linkId: string; email: string }[]; resetLinks: { linkId: string; userId: string }[] };
}

async function invitationLinkId(who: GateBrowser, email: string): Promise<string> {
  const found = (await usersRead(who)).invitations.find((invitation) => invitation.email === email);
  expect(found, email).toBeDefined();
  return found!.linkId;
}

/** The read's and the accept's refusal code for an invitation link. */
async function linkAnswers(installed: Installed, secret: string): Promise<[string | undefined, string | undefined]> {
  const read = await post(installed.env, ROUTES.invitationRead.path, { secret });
  const readCode = read.status === 200 ? (await read.arrayBuffer(), undefined) : (await refusalOf(read, [secret])).code;
  const accepted = await post(installed.env, ROUTES.acceptInvite.path, { secret, name: "Ivy Invited", password: INVITEE_PASSWORD });
  const acceptCode = accepted.status === 200 ? (await accepted.arrayBuffer(), undefined) : (await refusalOf(accepted, [secret, INVITEE_PASSWORD])).code;
  return [readCode, acceptCode];
}

async function issueResetLink(who: GateBrowser, userId: string): Promise<{ linkId: string }> {
  const response = await post(who.installed.env, ROUTES.accountResetLink.path, { accountId: who.accountId, userId }, { cookies: who.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  return (await response.json()) as { linkId: string };
}

async function cast(name: string) {
  const ann = await gateAdministrator(`link-cancel-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
  return { ann, tess, installed: ann.installed };
}

describe("the declaration and wording (D-8, D-10; wording.md)", () => {
  it("declares invitationCancel as an administratorOnly POST bound to the page's account, counted as use, with wording.md's summary; invitation_cancelled as worded", () => {
    expect(ROUTES.invitationCancel).toMatchObject({
      id: "invitationCancel",
      method: "POST",
      path: "/api/v1/invitations/cancel",
      class: "administratorOnly",
      bindsAccount: true,
      countsAsUse: true,
      summary: "Cancels an unused invitation by its link identifier, for a signed-in administrator and the account the page shows.",
    });
    expect((REFUSALS as Record<string, unknown>).invitation_cancelled).toEqual({
      status: 410,
      message: "This invitation was cancelled and is no longer valid. Ask an administrator for a new one.",
    });
    // invitation_unusable keeps used, replaced, expired and unknown links.
    expect(REFUSALS.invitation_unusable.status).toBe(410);
  });
});

describe("cancelling an invitation (D-8, D-10; criteria 13, 16)", { timeout: 300_000 }, () => {
  it("Cancel invitation: a live invitation is marked cancelled in the step, its row and project rows kept; it leaves the read; its read and accept answer invitation_cancelled and no account is made", async () => {
    const { ann, installed } = await cast("invitation");
    const p = await projectCreatedBy(ann, "Head office");
    const secret = await invite(ann, "ivy@acme.test", { projects: [{ projectId: p, role: "editor" }] });
    const other = await invite(ann, "otto@acme.test");
    const linkId = await invitationLinkId(ann, "ivy@acme.test");
    expect((await post(installed.env, ROUTES.invitationRead.path, { secret })).status).toBe(200);

    const before = Date.now();
    const response = await answer(await cancelInvitation(ann, linkId));
    const after = Date.now();
    expect(response.status).toBe(200);
    const { cancelledAt } = response.body as { cancelledAt: string };
    expect(Object.keys(response.body as object)).toEqual(["cancelledAt"]);
    expect(Date.parse(cancelledAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(cancelledAt)).toBeLessThanOrEqual(after);

    const [row] = await rows(installed, `SELECT link_id, inviter_name, cancelled_at FROM ${INVITATIONS_TABLE} WHERE email = 'ivy@acme.test'`);
    expect(row).toEqual({ link_id: linkId, inviter_name: "Ann Admin", cancelled_at: Date.parse(cancelledAt) });
    expect((await rows(installed, `SELECT project_id, role FROM ${INVITATION_PROJECTS_TABLE}`)).map((projectRow) => [projectRow.project_id, projectRow.role])).toEqual([[p, "editor"]]);
    expect((await usersRead(ann)).invitations.map((invitation) => invitation.email)).toEqual(["otto@acme.test"]);
    expect(await linkAnswers(installed, secret)).toEqual(["invitation_cancelled", "invitation_cancelled"]);
    expect(await rows(installed, `SELECT 1 FROM ${USERS_TABLE} WHERE email = 'ivy@acme.test'`)).toEqual([]);
    // The other invitation still works.
    const otherRead = await post(installed.env, ROUTES.invitationRead.path, { secret: other });
    expect(otherRead.status).toBe(200);
  });

  it("Cancel gone: an accepted, already cancelled, expired or unknown invitation is link_gone (a replaced one: the next test), writing nothing", async () => {
    const { ann, installed } = await cast("invitation-gone");
    // Accepted: the row is deleted with its use.
    const acceptedSecret = await invite(ann, "acc@acme.test");
    const acceptedId = await invitationLinkId(ann, "acc@acme.test");
    const accepted = await post(installed.env, ROUTES.acceptInvite.path, { secret: acceptedSecret, name: "Acc Accepted", password: INVITEE_PASSWORD });
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    // Cancelled once already.
    await invite(ann, "can@acme.test");
    const cancelledId = await invitationLinkId(ann, "can@acme.test");
    expect((await cancelInvitation(ann, cancelledId)).status).toBe(200);
    // Expired: its expiry moved into the past.
    await invite(ann, "exp@acme.test");
    const expiredId = await invitationLinkId(ann, "exp@acme.test");
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET expires_at = ? WHERE email = 'exp@acme.test'`, Date.now() - 1));

    const before = await links(installed);
    for (const [what, linkId] of [
      ["accepted", acceptedId],
      ["cancelled", cancelledId],
      ["expired", expiredId],
      ["unknown", "B".repeat(22)],
    ] as const) {
      expect(await answer(await cancelInvitation(ann, linkId)), what).toEqual({ status: 409, code: "link_gone" });
      expect(await links(installed), what).toBe(before);
    }
  });

  it("Replaced invitation: inviting again for the email, then cancelling the old link id, is link_gone and leaves the new invitation live (D-10: by link id, never by email)", async () => {
    const { ann, installed } = await cast("replaced");
    const firstSecret = await invite(ann, "ivy@acme.test");
    const oldId = await invitationLinkId(ann, "ivy@acme.test");
    const newSecret = await invite(ann, "ivy@acme.test");
    const newId = await invitationLinkId(ann, "ivy@acme.test");
    expect(newId).not.toBe(oldId);
    const before = await links(installed);
    expect(await answer(await cancelInvitation(ann, oldId))).toEqual({ status: 409, code: "link_gone" });
    expect(await links(installed)).toBe(before);
    expect((await rows(installed, `SELECT link_id, cancelled_at FROM ${INVITATIONS_TABLE}`))).toEqual([{ link_id: newId, cancelled_at: null }]);
    expect((await post(installed.env, ROUTES.invitationRead.path, { secret: newSecret })).status).toBe(200);
    // The replaced link itself is unusable (deleted), not cancelled.
    expect((await linkAnswers(installed, firstSecret))[0]).toBe("invitation_unusable");
  });

  it("Refusals: a standard user, signed out, another page's account, no header, another origin and a malformed link id are refused, writing nothing", async () => {
    const { ann, tess, installed } = await cast("invitation-gate");
    await invite(ann, "ivy@acme.test");
    const linkId = await invitationLinkId(ann, "ivy@acme.test");
    const before = await links(installed);
    const cases: [string, () => Promise<Response>, Answer][] = [
      ["standard user", () => cancelInvitation(tess, linkId), { status: 403, code: "administrator_only" }],
      ["signed out", () => cancelInvitation(ann, linkId, { cookies: {} }), { status: 401, code: "not_signed_in" }],
      ["another page's account", () => cancelInvitation(ann, linkId, { accountId: tess.accountId }), { status: 409, code: "account_changed" }],
      ["no header", () => cancelInvitation(ann, linkId, { header: null }), { status: 403, code: "origin_refused" }],
      ["another origin", () => cancelInvitation(ann, linkId, { origin: "https://elsewhere.acme.test" }), { status: 403, code: "origin_refused" }],
      ["malformed link id", () => cancelInvitation(ann, `${linkId}=`), { status: 400, code: "invalid_input", field: "linkId" }],
      ["an email for a link id", () => cancelInvitation(ann, "ivy@acme.test"), { status: 400, code: "invalid_input", field: "linkId" }],
    ];
    for (const [what, send, expected] of cases) {
      expect(await answer(await send()), what).toEqual(expected);
      expect(await links(installed), what).toBe(before);
    }
  });
});

describe("cancelling a reset link (D-10; criterion 13)", { timeout: 300_000 }, () => {
  it("Cancel reset: a live link is marked cancelled in the step and leaves the read and the detail; another account's link is untouched", async () => {
    const { ann, tess, installed } = await cast("reset");
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const tessLink = await issueResetLink(ann, tess.accountId);
    const ottoLink = await issueResetLink(ann, otto.accountId);
    const before = Date.now();
    const response = await answer(await cancelResetLink(ann, tessLink.linkId));
    const after = Date.now();
    expect(response.status).toBe(200);
    const { cancelledAt } = response.body as { cancelledAt: string };
    expect(Date.parse(cancelledAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(cancelledAt)).toBeLessThanOrEqual(after);
    expect(await rows(installed, `SELECT link_id, cancelled_at FROM ${PASSWORD_RESETS_TABLE} ORDER BY issued_at, link_id`)).toEqual([
      { link_id: tessLink.linkId, cancelled_at: Date.parse(cancelledAt) },
      { link_id: ottoLink.linkId, cancelled_at: null },
    ]);
    expect((await usersRead(ann)).resetLinks.map((link) => link.linkId)).toEqual([ottoLink.linkId]);
    const detail = await answer(await get(installed.env, `${ROUTES.accountDetail.path}?userId=${tess.accountId}`, { cookies: ann.cookies }));
    expect(detail).toMatchObject({ status: 200, body: { resetLink: null } });
  });

  it("Cancel gone: a used, cancelled, replaced, expired or unknown reset link is link_gone, writing nothing", async () => {
    const { ann, tess, installed } = await cast("reset-gone");
    const replaced = await issueResetLink(ann, tess.accountId);
    const current = await issueResetLink(ann, tess.accountId);
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const used = await issueResetLink(ann, otto.accountId);
    // Used: spec 2's use writes used_at; set here by a direct write.
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET used_at = ? WHERE link_id = ?`, Date.now(), used.linkId));
    const una = await gateAccountOn(installed, { email: "una@acme.test", name: "Una Unused" });
    const expired = await issueResetLink(ann, una.accountId);
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET expires_at = ? WHERE link_id = ?`, Date.now() - 1, expired.linkId));
    const vic = await gateAccountOn(installed, { email: "vic@acme.test", name: "Vic Cancelled" });
    const cancelled = await issueResetLink(ann, vic.accountId);
    expect((await cancelResetLink(ann, cancelled.linkId)).status).toBe(200);

    const before = await links(installed);
    for (const [what, linkId] of [
      ["used", used.linkId],
      ["cancelled", cancelled.linkId],
      ["replaced", replaced.linkId],
      ["expired", expired.linkId],
      ["unknown", "C".repeat(22)],
    ] as const) {
      expect(await answer(await cancelResetLink(ann, linkId)), what).toEqual({ status: 409, code: "link_gone" });
      expect(await links(installed), what).toBe(before);
    }
    // The live one cancels.
    expect((await cancelResetLink(ann, current.linkId)).status).toBe(200);
  });

  it("each cancel route cancels only its own kind: an invitation's link id on the reset route, and a reset link's on the invitation route, are link_gone", async () => {
    const { ann, tess, installed } = await cast("kinds");
    await invite(ann, "ivy@acme.test");
    const invitationId = await invitationLinkId(ann, "ivy@acme.test");
    const reset = await issueResetLink(ann, tess.accountId);
    const before = await links(installed);
    expect(await answer(await cancelResetLink(ann, invitationId))).toEqual({ status: 409, code: "link_gone" });
    expect(await answer(await cancelInvitation(ann, reset.linkId))).toEqual({ status: 409, code: "link_gone" });
    expect(await links(installed)).toBe(before);
  });
});

describe("the cancelled refusal and its order (D-8, D-9; criterion 18; deferred row R4)", { timeout: 300_000 }, () => {
  it("Deactivated sender: story 1.9's cancelled invitation answers invitation_cancelled on the read and the accept, before and after the sender's reactivation", async () => {
    const { ann, installed } = await cast("sender");
    const sid = await gateAccountOn(installed, { email: "sid@acme.test", name: "Sid Sender", role: "administrator" });
    const secret = await invite(sid, "ivy@acme.test");
    expect((await post(installed.env, ROUTES.accountDeactivate.path, { accountId: ann.accountId, userId: sid.accountId, version: 1 }, { cookies: ann.cookies })).status).toBe(200);
    expect(await linkAnswers(installed, secret)).toEqual(["invitation_cancelled", "invitation_cancelled"]);
    expect((await post(installed.env, ROUTES.accountReactivate.path, { accountId: ann.accountId, userId: sid.accountId, version: 2 }, { cookies: ann.cookies })).status).toBe(200);
    expect(await linkAnswers(installed, secret)).toEqual(["invitation_cancelled", "invitation_cancelled"]);
  });

  it("Order: a cancelled invitation past its expiry, before pruning, still answers invitation_cancelled; an expired uncancelled one invitation_unusable; an unknown one invitation_unusable", async () => {
    const { ann, installed } = await cast("order");
    const cancelledSecret = await invite(ann, "ivy@acme.test");
    expect((await cancelInvitation(ann, await invitationLinkId(ann, "ivy@acme.test"))).status).toBe(200);
    const expiredSecret = await invite(ann, "exp@acme.test");
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET expires_at = ?`, Date.now() - 1));
    expect(await linkAnswers(installed, cancelledSecret)).toEqual(["invitation_cancelled", "invitation_cancelled"]);
    expect(await linkAnswers(installed, expiredSecret)).toEqual(["invitation_unusable", "invitation_unusable"]);
    expect(await linkAnswers(installed, "D".repeat(43))).toEqual(["invitation_unusable", "invitation_unusable"]);
  });

  it("the store's order at the expiry boundary: at exactly expires_at an invitation is expired (unusable; its cancel link_gone), 1 ms before it is live; a cancelled one is cancelled on both sides", async () => {
    const { ann, installed } = await cast("store-order");
    const secret = await invite(ann, "ivy@acme.test");
    const secretHash = await sha256Hex(secret);
    const [row] = await rows(installed, `SELECT link_id, expires_at FROM ${INVITATIONS_TABLE}`);
    const expiresAt = Number(row!.expires_at);
    const linkId = String(row!.link_id);
    const outcome = (run: (instance: Installation) => unknown) =>
      runInDurableObject(installed.stub, (instance: Installation, state) => {
        try {
          return { ok: true, value: state.storage.transactionSync(() => run(instance)) };
        } catch (error) {
          return { ok: false, code: (error as { code?: string }).code };
        }
      });
    expect(await outcome((instance) => instance.invitations.invitationInfo(secretHash, expiresAt - 1))).toMatchObject({ ok: true });
    expect(await outcome((instance) => instance.invitations.invitationInfo(secretHash, expiresAt))).toEqual({ ok: false, code: "invitation_unusable" });
    const actor = { accountId: ann.accountId, name: "Ann Admin", via: null };
    expect(await outcome((instance) => instance.invitations.cancelOne(linkId, actor, expiresAt))).toEqual({ ok: false, code: "link_gone" });
    expect(await outcome((instance) => instance.invitations.cancelOne(linkId, actor, expiresAt - 1))).toEqual({ ok: true, value: { cancelledAt: new Date(expiresAt - 1).toISOString() } });
    expect(await outcome((instance) => instance.invitations.invitationInfo(secretHash, expiresAt - 2))).toEqual({ ok: false, code: "invitation_cancelled" });
    expect(await outcome((instance) => instance.invitations.invitationInfo(secretHash, expiresAt + 1))).toEqual({ ok: false, code: "invitation_cancelled" });
  });
});

describe("the email change and a waiting invitation (D-21; deferred row R1)", { timeout: 300_000 }, () => {
  it("Email invited: a change to an invited address is refused account_email_invited with the new text, writing nothing; once the invitation is cancelled in Users, the change succeeds", async () => {
    const { ann, tess, installed } = await cast("email-invited");
    await invite(ann, "ivy@acme.test");
    const before = await links(installed);
    const users = JSON.stringify(await rows(installed, `SELECT * FROM ${USERS_TABLE} ORDER BY id`));
    const response = await post(installed.env, ROUTES.accountEmail.path, { accountId: ann.accountId, userId: tess.accountId, email: "ivy@acme.test", version: 1 }, { cookies: ann.cookies });
    expect(response.status).toBe(409);
    expect(await refusalOf(response, ["ivy@acme.test"])).toEqual({
      code: "account_email_invited",
      message: "An invitation is waiting for that email. Cancel it in Users first. Nothing was changed.",
      field: "email",
    });
    expect(await links(installed)).toBe(before);
    expect(JSON.stringify(await rows(installed, `SELECT * FROM ${USERS_TABLE} ORDER BY id`))).toBe(users);
    expect((await cancelInvitation(ann, await invitationLinkId(ann, "ivy@acme.test"))).status).toBe(200);
    const changed = await answer(
      await post(installed.env, ROUTES.accountEmail.path, { accountId: ann.accountId, userId: tess.accountId, email: "ivy@acme.test", version: 1 }, { cookies: ann.cookies }),
    );
    expect(changed).toMatchObject({ status: 200, body: { email: "ivy@acme.test", version: 2 } });
  });
});

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

function resetOnce(operation: string): Wrap {
  let done = false;
  return async (name, _init, send) => {
    const response = await send();
    if (name !== operation || done) return response;
    done = true;
    await response.arrayBuffer();
    throw bareReset();
  };
}

describe("a bare reset (Constraints: never retried)", { timeout: 300_000 }, () => {
  it("on cancelInvitation is not retried: one call, the reply says it may have been saved, and the invitation was cancelled once", async () => {
    const ann = await gateAdministrator("link-cancel-bare", resetOnce("cancelInvitation"), { name: "Ann Admin", email: "ann@acme.test" });
    await invite(ann, "ivy@acme.test");
    const linkId = await invitationLinkId(ann, "ivy@acme.test");
    const log = console.error;
    console.error = () => {};
    let response: Response;
    try {
      response = await cancelInvitation(ann, linkId);
    } finally {
      console.error = log;
    }
    expect(response.status).toBe(500);
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(ann.installed.calls.get("cancelInvitation")).toBe(1);
    expect((await rows(ann.installed, `SELECT cancelled_at FROM ${INVITATIONS_TABLE}`))[0]!.cancelled_at).not.toBeNull();
  });
});
