import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { USERS_READ_LIMIT } from "../shared/accounts";
import { REFUSALS } from "../shared/refusal";
import { LINK_ID_LENGTH, RESET_LINK_SECRET_LENGTH, RESET_LINK_TTL_MS, isWellFormedResetLinkSecret } from "../shared/resetLink";
import { ROUTES } from "../shared/routes";
import { sha256Hex } from "../server/auth/session";
import type { Installation } from "../server/installation/Installation";
import { PASSWORD_RESETS_TABLE, RESET_LINK_PRUNE_BATCH, prepareResetLink } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { MARKER_FLOORS_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import { TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import { ORIGIN, gateAccountOn, gateAdministrator, get, post, readSession, refusalOf, type GateBrowser, type Installed, type Wrap } from "./signin-helpers";

// Password reset links in the store and through the routes (story 1.11, spec 1; D-1, D-2, D-3, D-11,
// D-12, D-19, D-21, D-22, D-24, D-25, D-28). Owns criteria 4 (a new link cancels the earlier one), 17
// (deactivation cancels the account's links; reactivation revives none) and 20 (24 hours); supports 1
// and 2 (the secret: 43 characters, hash only, never in a row or the log) and 21 (the restore
// statement in the store's header). The read and the use are spec 2's. Every value is made up for
// the test; no secret is written anywhere but the issuing reply.

const ISSUE_PATH = ROUTES.accountResetLink.path;
const CANCEL_PATH = ROUTES.accountResetLinkCancel.path;
const DAY = 24 * 60 * 60 * 1000;

type Answer = { status: number; code?: string; field?: string; body?: unknown };

async function answer(response: Response): Promise<Answer> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  const refusal = await refusalOf(response, []);
  return refusal.field === undefined ? { status: response.status, code: refusal.code } : { status: response.status, code: refusal.code, field: refusal.field };
}

function issue(who: GateBrowser, userId: string, options: { accountId?: string; cookies?: Record<string, string>; origin?: string | null; header?: string | null } = {}) {
  return post(who.installed.env, ISSUE_PATH, { accountId: options.accountId ?? who.accountId, userId }, { cookies: options.cookies ?? who.cookies, origin: options.origin, header: options.header });
}

interface Issued {
  link: string;
  expiresAt: string;
  linkId: string;
  replaced: boolean;
}

async function issued(who: GateBrowser, userId: string): Promise<Issued & { secret: string }> {
  const response = await issue(who, userId);
  expect(response.status, await response.clone().text()).toBe(200);
  const body = (await response.json()) as Issued;
  return { ...body, secret: body.link.slice(body.link.indexOf("#") + 1) };
}

function rows(installed: Installed, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

function resetRows(installed: Installed) {
  return rows(installed, `SELECT * FROM ${PASSWORD_RESETS_TABLE} ORDER BY issued_at, link_id`);
}

/** Every row of every table, as text: for "nothing written" and for "no secret in any row". */
function everything(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const tables = state.storage.sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray();
    return JSON.stringify(tables.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}"`).toArray()]));
  });
}

/** The tables a refused issue or cancel must leave as they were: the links and the accounts. */
async function linkState(installed: Installed): Promise<string> {
  return JSON.stringify([await resetRows(installed), await rows(installed, `SELECT * FROM ${USERS_TABLE} ORDER BY id`), await rows(installed, `SELECT * FROM invitations ORDER BY email`)]);
}

/** What a reset link must leave alone (criterion 3): the account's row, its sessions, two-step and marker floor. */
async function accountState(installed: Installed, accountId: string): Promise<string> {
  return JSON.stringify([
    await rows(installed, `SELECT * FROM ${USERS_TABLE} WHERE id = ?`, accountId),
    await rows(installed, `SELECT * FROM ${SESSIONS_TABLE} WHERE user_id = ? ORDER BY token_hash`, accountId),
    await rows(installed, `SELECT * FROM ${TWO_STEP_TABLE} WHERE account_id = ?`, accountId),
    await rows(installed, `SELECT * FROM ${MARKER_FLOORS_TABLE} WHERE account_id = ?`, accountId),
  ]);
}

function usersRead(who: GateBrowser) {
  return get(who.installed.env, ROUTES.accounts.path, { cookies: who.cookies });
}

function detail(who: GateBrowser, userId: string) {
  return get(who.installed.env, `${ROUTES.accountDetail.path}?userId=${encodeURIComponent(userId)}`, { cookies: who.cookies });
}

async function liveLinks(who: GateBrowser): Promise<{ resetLinks: Record<string, unknown>[]; resetLinksTruncated: boolean }> {
  const read = await answer(await usersRead(who));
  expect(read.status, JSON.stringify(read)).toBe(200);
  return read.body as { resetLinks: Record<string, unknown>[]; resetLinksTruncated: boolean };
}

function deactivate(admin: GateBrowser, userId: string, version: number) {
  return post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId, version }, { cookies: admin.cookies });
}

function reactivate(admin: GateBrowser, userId: string, version: number) {
  return post(admin.installed.env, ROUTES.accountReactivate.path, { accountId: admin.accountId, userId, version }, { cookies: admin.cookies });
}

function setRole(admin: GateBrowser, userId: string, role: "administrator" | "standard", version: number) {
  return post(admin.installed.env, ROUTES.accountRole.path, { accountId: admin.accountId, userId, role, version }, { cookies: admin.cookies });
}

function changeEmail(admin: GateBrowser, userId: string, email: string, version: number) {
  return post(admin.installed.env, ROUTES.accountEmail.path, { accountId: admin.accountId, userId, email, version }, { cookies: admin.cookies });
}

/** Administrator Ann and standard Tess, signed in. */
async function cast(name: string) {
  const ann = await gateAdministrator(`reset-links-${name}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
  const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
  return { ann, tess, installed: ann.installed };
}

describe("the declarations and wording (D-2, D-10; wording.md)", () => {
  it("declare the issue and the reset link's cancel as administratorOnly POSTs bound to the page's account, counted as use, with wording.md's summaries", () => {
    expect(ROUTES.accountResetLink).toMatchObject({
      id: "accountResetLink",
      method: "POST",
      path: "/api/v1/accounts/reset-link",
      class: "administratorOnly",
      bindsAccount: true,
      countsAsUse: true,
      summary:
        "Issues a single-use password reset link for another, active account, for a signed-in administrator and the account the page shows; " +
        "answers the link once with its expiry, 24 hours later, and whether an earlier link was replaced. Cancels any earlier unused reset link " +
        "of the account; the current password keeps working until the link is used.",
    });
    expect(ROUTES.accountResetLinkCancel).toMatchObject({
      id: "accountResetLinkCancel",
      method: "POST",
      path: "/api/v1/accounts/reset-link/cancel",
      class: "administratorOnly",
      bindsAccount: true,
      countsAsUse: true,
      summary: "Cancels an unused password reset link by its link identifier, for a signed-in administrator and the account the page shows.",
    });
  });

  it("add the refusals as wording.md gives them, and keep the shapes of shared/resetLink.ts", () => {
    const refusals = REFUSALS as Record<string, { status: number; message: string }>;
    expect(refusals.reset_link_cancelled).toEqual({ status: 410, message: "This reset link was cancelled and is no longer valid. Ask an administrator for a new one." });
    expect(refusals.link_gone).toEqual({ status: 409, message: "This link was already used, cancelled or replaced, or it expired. Nothing was changed." });
    expect(refusals.account_is_yours).toEqual({
      status: 403,
      message: "This is your account: change your password or two-step verification in My account. Nothing was changed.",
    });
    expect(RESET_LINK_TTL_MS).toBe(DAY);
    expect(RESET_LINK_SECRET_LENGTH).toBe(43);
    expect(LINK_ID_LENGTH).toBe(22);
    expect(isWellFormedResetLinkSecret("A".repeat(43))).toBe(true);
    for (const malformed of ["A".repeat(42), "A".repeat(44), `${"A".repeat(42)}=`, `${"A".repeat(42)}+`]) expect(isWellFormedResetLinkSecret(malformed), malformed).toBe(false);
  });
});

describe("issuing (D-1, D-2, D-24; criteria 2, 3, 20)", { timeout: 300_000 }, () => {
  it("Issue: answers the link once on the public address with a 43-character secret, a 24-hour expiry and a link id; the row keeps only the secret's SHA-256; no secret in any row or the log; the account is untouched", async () => {
    const { ann, tess, installed } = await cast("issue");
    const before = await accountState(installed, tess.accountId);
    const lines: string[] = [];
    const methods = ["log", "info", "warn", "error", "debug"] as const;
    const saved = methods.map((method) => console[method]);
    for (const method of methods) {
      console[method] = (...args: unknown[]) => {
        lines.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg) ?? String(arg))).join(" "));
      };
    }
    let response: Response;
    let start = 0;
    let end = 0;
    try {
      start = Date.now();
      response = await issue(ann, tess.accountId);
      end = Date.now();
    } finally {
      methods.forEach((method, index) => (console[method] = saved[index]!));
    }
    expect(response.status, await response.clone().text()).toBe(200);
    const body = (await response.json()) as Issued;
    expect(Object.keys(body).sort()).toEqual(["expiresAt", "link", "linkId", "replaced"]);
    expect(body.replaced).toBe(false);
    expect(body.link).toMatch(new RegExp(`^${ORIGIN.replace(/\./g, "\\.")}/reset#[A-Za-z0-9_-]{43}$`));
    const secret = body.link.slice(body.link.indexOf("#") + 1);
    expect(atob(secret.replace(/-/g, "+").replace(/_/g, "/") + "=").length).toBe(32);
    expect(body.linkId).toMatch(/^[A-Za-z0-9_-]{22}$/);

    const [row, ...more] = await resetRows(installed);
    expect(more).toEqual([]);
    expect(row).toEqual({
      link_id: body.linkId,
      secret_hash: await sha256Hex(secret),
      account_id: tess.accountId,
      source: "issued",
      issuer_id: ann.accountId,
      issuer_name: "Ann Admin",
      issuer_via: null,
      issued_at: expect.any(Number),
      expires_at: expect.any(Number),
      used_at: null,
      cancelled_at: null,
    });
    const issuedAt = Number(row!.issued_at);
    expect(issuedAt).toBeGreaterThanOrEqual(start);
    expect(issuedAt).toBeLessThanOrEqual(end);
    expect(Number(row!.expires_at)).toBe(issuedAt + RESET_LINK_TTL_MS);
    expect(Date.parse(body.expiresAt)).toBe(issuedAt + RESET_LINK_TTL_MS);
    expect(body.linkId).not.toContain(secret.slice(0, 8));

    // Standing rule 14: the secret in no stored row and no log line; the hash in no log line either.
    const stored = await everything(installed);
    expect(stored).not.toContain(secret);
    for (const line of lines) {
      expect(line).not.toContain(secret);
      expect(line).not.toContain(await sha256Hex(secret));
    }
    // Criterion 3's building block: password, sessions, two-step and marker floor unchanged; Tess's session still works.
    expect(await accountState(installed, tess.accountId)).toBe(before);
    expect(await (await readSession(installed.env, { cookies: tess.cookies })).json()).toMatchObject({ signedIn: true, accountId: tess.accountId });
  });

  it("Issue again and Replaced flag (criterion 4): the earlier live link is cancelled in the step, one live row remains, and the reply says replaced", async () => {
    const { ann, tess, installed } = await cast("again");
    const first = await issued(ann, tess.accountId);
    expect(first.replaced).toBe(false);
    const before = Date.now();
    const second = await issued(ann, tess.accountId);
    const after = Date.now();
    expect(second.replaced).toBe(true);
    expect(second.secret).not.toBe(first.secret);
    expect(second.linkId).not.toBe(first.linkId);
    const stored = await resetRows(installed);
    expect(stored.map((row) => [row.link_id, row.cancelled_at === null])).toEqual([
      [first.linkId, false],
      [second.linkId, true],
    ]);
    expect(Number(stored[0]!.cancelled_at)).toBeGreaterThanOrEqual(before);
    expect(Number(stored[0]!.cancelled_at)).toBeLessThanOrEqual(after);
    expect((await liveLinks(ann)).resetLinks.map((link) => link.linkId)).toEqual([second.linkId]);
    // Another account's link is untouched by Tess's.
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const ottos = await issued(ann, otto.accountId);
    expect(ottos.replaced).toBe(false);
    expect((await resetRows(installed)).filter((row) => row.cancelled_at === null).map((row) => row.link_id).sort()).toEqual([second.linkId, ottos.linkId].sort());
  });

  it("refuses a deactivated account account_deactivated, the administrator's own account account_is_yours (D-28) and an unknown one account_not_found, writing nothing", async () => {
    const { ann, tess, installed } = await cast("refused");
    expect((await deactivate(ann, tess.accountId, 1)).status).toBe(200);
    const before = await linkState(installed);
    expect(await answer(await issue(ann, tess.accountId))).toEqual({ status: 409, code: "account_deactivated" });
    expect(await answer(await issue(ann, ann.accountId))).toEqual({ status: 403, code: "account_is_yours" });
    expect(await answer(await issue(ann, crypto.randomUUID()))).toEqual({ status: 404, code: "account_not_found" });
    expect(await linkState(installed)).toBe(before);
    // Reactivated, Tess can be issued a link again.
    expect((await reactivate(ann, tess.accountId, 2)).status).toBe(200);
    expect((await issued(ann, tess.accountId)).replaced).toBe(false);
  });

  it("Refusals: a standard user administrator_only, signed out not_signed_in, another page's account account_changed, no header or another origin origin_refused, a malformed id invalid_input; each writes nothing", async () => {
    const { ann, tess, installed } = await cast("gate");
    const live = await issued(ann, tess.accountId);
    const before = await linkState(installed);
    const cases: [string, () => Promise<Response>, Answer][] = [
      ["standard user", () => issue(tess, ann.accountId), { status: 403, code: "administrator_only" }],
      ["signed out", () => issue(ann, tess.accountId, { cookies: {} }), { status: 401, code: "not_signed_in" }],
      ["another page's account", () => issue(ann, tess.accountId, { accountId: tess.accountId }), { status: 409, code: "account_changed" }],
      ["no header", () => issue(ann, tess.accountId, { header: null }), { status: 403, code: "origin_refused" }],
      ["another origin", () => issue(ann, tess.accountId, { origin: "https://elsewhere.acme.test" }), { status: 403, code: "origin_refused" }],
      ["malformed user id", () => post(installed.env, ISSUE_PATH, { accountId: ann.accountId, userId: "" }, { cookies: ann.cookies }), { status: 400, code: "invalid_input", field: "userId" }],
      ["cancel by a standard user", () => post(installed.env, CANCEL_PATH, { accountId: tess.accountId, linkId: live.linkId }, { cookies: tess.cookies }), { status: 403, code: "administrator_only" }],
      ["cancel signed out", () => post(installed.env, CANCEL_PATH, { accountId: ann.accountId, linkId: live.linkId }, {}), { status: 401, code: "not_signed_in" }],
      ["cancel for another page's account", () => post(installed.env, CANCEL_PATH, { accountId: tess.accountId, linkId: live.linkId }, { cookies: ann.cookies }), { status: 409, code: "account_changed" }],
      ["cancel without the header", () => post(installed.env, CANCEL_PATH, { accountId: ann.accountId, linkId: live.linkId }, { cookies: ann.cookies, header: null }), { status: 403, code: "origin_refused" }],
      ["cancel from another origin", () => post(installed.env, CANCEL_PATH, { accountId: ann.accountId, linkId: live.linkId }, { cookies: ann.cookies, origin: "https://elsewhere.acme.test" }), { status: 403, code: "origin_refused" }],
      ["cancel with a malformed link id", () => post(installed.env, CANCEL_PATH, { accountId: ann.accountId, linkId: "short" }, { cookies: ann.cookies }), { status: 400, code: "invalid_input", field: "linkId" }],
    ];
    for (const [what, send, expected] of cases) {
      expect(await answer(await send()), what).toEqual(expected);
      expect(await linkState(installed), what).toBe(before);
    }
  });
});

describe("deactivation, demotion and an email change cancel reset links (D-21, D-22; criterion 17; deferred rows R2, R11)", { timeout: 300_000 }, () => {
  it("Deactivate: the account's live link is cancelled in the deactivating step and leaves the list; reactivation leaves it cancelled", async () => {
    const { ann, tess, installed } = await cast("deactivate");
    const link = await issued(ann, tess.accountId);
    const before = Date.now();
    expect((await deactivate(ann, tess.accountId, 1)).status).toBe(200);
    const after = Date.now();
    const [row] = await resetRows(installed);
    expect(Number(row!.cancelled_at)).toBeGreaterThanOrEqual(before);
    expect(Number(row!.cancelled_at)).toBeLessThanOrEqual(after);
    expect((await liveLinks(ann)).resetLinks).toEqual([]);
    expect((await reactivate(ann, tess.accountId, 2)).status).toBe(200);
    expect(await resetRows(installed)).toEqual([row]);
    expect((await liveLinks(ann)).resetLinks).toEqual([]);
    expect(await answer(await detail(ann, tess.accountId))).toMatchObject({ status: 200, body: { resetLink: null } });
    expect(await answer(await post(installed.env, CANCEL_PATH, { accountId: ann.accountId, linkId: link.linkId }, { cookies: ann.cookies }))).toEqual({ status: 409, code: "link_gone" });
  });

  it("Issuer demoted or deactivated: the live reset links an administrator issued for other accounts are cancelled in the demoting or deactivating step; another administrator's are not; a promotion revives none", async () => {
    for (const ending of ["demoted", "deactivated"] as const) {
      const { ann, tess, installed } = await cast(`issuer-${ending}`);
      const eve = await gateAccountOn(installed, { email: "eve@acme.test", name: "Eve Admin", role: "administrator" });
      const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
      const evesTess = await issued(eve, tess.accountId);
      const annsOtto = await issued(ann, otto.accountId);
      const ended = ending === "demoted" ? await setRole(ann, eve.accountId, "standard", 1) : await deactivate(ann, eve.accountId, 1);
      expect(ended.status, ending).toBe(200);
      const stored = await resetRows(installed);
      expect(stored.map((row) => [row.link_id, row.cancelled_at === null]).sort(), ending).toEqual([
        [evesTess.linkId, false],
        [annsOtto.linkId, true],
      ].sort());
      expect((await liveLinks(ann)).resetLinks.map((link) => link.linkId), ending).toEqual([annsOtto.linkId]);
      // Promoted or reactivated again, Eve's link stays cancelled.
      const back = ending === "demoted" ? await setRole(ann, eve.accountId, "administrator", 2) : await reactivate(ann, eve.accountId, 2);
      expect(back.status, ending).toBe(200);
      expect(await resetRows(installed), ending).toEqual(stored);
    }
  });

  it("a refused demotion or deactivation (the last administrator) cancels nothing", async () => {
    const { ann, tess, installed } = await cast("issuer-refused");
    const link = await issued(ann, tess.accountId);
    expect(await answer(await setRole(ann, ann.accountId, "standard", 1))).toEqual({ status: 409, code: "last_administrator" });
    expect(await answer(await deactivate(ann, ann.accountId, 1))).toEqual({ status: 409, code: "last_administrator" });
    expect((await resetRows(installed)).map((row) => [row.link_id, row.cancelled_at])).toEqual([[link.linkId, null]]);
  });

  it("Promotion: promoting an account to administrator cancels its own live reset link in the promoting step, which then answers reset_link_cancelled; another account's link and a same-role change cancel nothing (D-22 extended: the orchestrator's ruling of 2026-12-06 on the whole-story review's finding 12)", async () => {
    const { ann, tess, installed } = await cast("promotion");
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const tessLink = await issued(ann, tess.accountId);
    const ottoLink = await issued(ann, otto.accountId);
    // The same role writes nothing and cancels nothing.
    expect(await answer(await setRole(ann, tess.accountId, "standard", 1))).toMatchObject({ status: 200 });
    expect((await resetRows(installed)).every((row) => row.cancelled_at === null)).toBe(true);
    const before = Date.now();
    expect(await answer(await setRole(ann, tess.accountId, "administrator", 1))).toMatchObject({ status: 200, body: { role: "administrator" } });
    const after = Date.now();
    const stored = new Map((await resetRows(installed)).map((row) => [row.link_id, row.cancelled_at]));
    expect(Number(stored.get(tessLink.linkId))).toBeGreaterThanOrEqual(before);
    expect(Number(stored.get(tessLink.linkId))).toBeLessThanOrEqual(after);
    expect(stored.get(ottoLink.linkId)).toBeNull();
    expect((await liveLinks(ann)).resetLinks.map((link) => link.linkId)).toEqual([ottoLink.linkId]);
    expect(await answer(await detail(ann, tess.accountId))).toMatchObject({ status: 200, body: { resetLink: null } });
    const read = await post(installed.env, ROUTES.resetLinkRead.path, { secret: tessLink.secret });
    expect(await answer(read)).toEqual({ status: 410, code: "reset_link_cancelled" });
  });

  it("Email change: the account's live link is cancelled in the step, for an active and for a deactivated account; the same email cancels nothing", async () => {
    const { ann, tess, installed } = await cast("email");
    const first = await issued(ann, tess.accountId);
    // The email it already has writes nothing (story 1.10's D-11), so the link stays live.
    expect(await answer(await changeEmail(ann, tess.accountId, "tess@acme.test", 1))).toMatchObject({ status: 200, body: { version: 1 } });
    expect((await resetRows(installed)).map((row) => row.cancelled_at)).toEqual([null]);
    expect(await answer(await changeEmail(ann, tess.accountId, "tess.new@acme.test", 1))).toMatchObject({ status: 200, body: { version: 2 } });
    expect((await resetRows(installed)).map((row) => [row.link_id, row.cancelled_at === null])).toEqual([[first.linkId, false]]);

    // A deactivated account: its link is left live by a direct write (deactivation would cancel it).
    const second = await issued(ann, tess.accountId);
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, tess.accountId));
    expect(await answer(await changeEmail(ann, tess.accountId, "tess.third@acme.test", 2))).toMatchObject({ status: 200, body: { active: false, version: 3 } });
    const row = (await resetRows(installed)).find((candidate) => candidate.link_id === second.linkId);
    expect(row!.cancelled_at).not.toBeNull();
  });
});

describe("the Users read and the detail (D-11, D-19)", { timeout: 300_000 }, () => {
  it("Read fields: each invitation carries its link id; the reset links list the live link of each active account by expiry with its account, issuer and expiry, never a hash; the detail answers the account's link or null", async () => {
    const { ann, tess, installed } = await cast("read");
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    for (const email of ["ivy@acme.test", "ian@acme.test"]) {
      const invited = await post(installed.env, ROUTES.invite.path, { accountId: ann.accountId, email, name: "Invited Person", role: "standard" }, { cookies: ann.cookies });
      expect(invited.status, await invited.clone().text()).toBe(200);
    }
    const tessLink = await issued(ann, tess.accountId);
    const read = await answer(await usersRead(ann));
    expect(read.status).toBe(200);
    const body = read.body as { invitations: { linkId: string; email: string }[]; resetLinks: unknown[]; resetLinksTruncated: boolean };
    const invitationLinks = await rows(installed, `SELECT email, link_id FROM invitations ORDER BY email`);
    expect(body.invitations.map((invitation) => [invitation.email, invitation.linkId])).toEqual(invitationLinks.map((row) => [row.email, row.link_id]));
    for (const invitation of body.invitations) expect(invitation.linkId).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(body.resetLinks).toEqual([{ linkId: tessLink.linkId, userId: tess.accountId, name: "Tess Standard", email: "tess@acme.test", issuedBy: "Ann Admin", expiresAt: tessLink.expiresAt }]);
    expect(body.resetLinksTruncated).toBe(false);
    const text = JSON.stringify(read.body);
    const [row] = await resetRows(installed);
    expect(text).not.toContain(String(row!.secret_hash));
    expect(text).not.toContain(tessLink.secret);

    // In the store too, before the handler copies the fields: liveLinks and liveLinkOf answer exactly
    // their fields, never the hash.
    const fromStore = await runInDurableObject(installed.stub, (instance: Installation) => ({
      links: instance.resetLinks.liveLinks(Date.now(), 10),
      own: instance.resetLinks.liveLinkOf(tess.accountId, Date.now()),
    }));
    expect(fromStore.links.map((link) => Object.keys(link).sort())).toEqual([["email", "expiresAt", "issuedBy", "linkId", "name", "userId"]]);
    expect(Object.keys(fromStore.own!).sort()).toEqual(["expiresAt", "issuedBy", "linkId"]);
    expect(JSON.stringify(fromStore)).not.toContain(String(row!.secret_hash));

    expect(await answer(await detail(ann, tess.accountId))).toMatchObject({ status: 200, body: { id: tess.accountId, resetLink: { linkId: tessLink.linkId, expiresAt: tessLink.expiresAt, issuedBy: "Ann Admin" } } });
    expect(await answer(await detail(ann, otto.accountId))).toMatchObject({ status: 200, body: { id: otto.accountId, resetLink: null } });
    const tessDetail = (await answer(await detail(ann, tess.accountId))).body as Record<string, unknown>;
    expect(Object.keys(tessDetail.resetLink as object).sort()).toEqual(["expiresAt", "issuedBy", "linkId"]);

    // Sorted by expiry: Otto's link, issued later, comes after Tess's. A link left live on a deactivated
    // account by a direct write is not listed (the same live condition as the use).
    const ottoLink = await issued(ann, otto.accountId);
    expect((await liveLinks(ann)).resetLinks.map((link) => link.linkId)).toEqual([tessLink.linkId, ottoLink.linkId]);
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, tess.accountId));
    expect((await liveLinks(ann)).resetLinks.map((link) => link.linkId)).toEqual([ottoLink.linkId]);
    expect(await answer(await detail(ann, tess.accountId))).toMatchObject({ status: 200, body: { resetLink: null } });
  });

  it("keeps the first 2,000 live reset links by expiry and says when more exist; expired, used and cancelled ones take no place", async () => {
    const { ann, tess, installed } = await cast("cap");
    const later = Date.now() + DAY;
    const insert = (entries: { expiresAt: number; usedAt?: number; cancelledAt?: number }[]) =>
      runInDurableObject(installed.stub, (_instance, state) => {
        for (const entry of entries) {
          const hash = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
          state.storage.sql.exec(
            `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, issuer_id, issuer_name, issuer_via, issued_at, expires_at, used_at, cancelled_at)
               VALUES (?, ?, ?, ?, 'Ann Admin', NULL, ?, ?, ?, ?)`,
            hash.slice(0, 22),
            hash,
            tess.accountId,
            ann.accountId,
            Date.now(),
            entry.expiresAt,
            entry.usedAt ?? null,
            entry.cancelledAt ?? null,
          );
        }
      });
    // Expiring before every live one: an expired, a used and a cancelled link.
    await insert([{ expiresAt: Date.now() - 1 }, { expiresAt: later - 3, usedAt: Date.now() }, { expiresAt: later - 2, cancelledAt: Date.now() }]);
    await insert(Array.from({ length: USERS_READ_LIMIT }, (_, index) => ({ expiresAt: later + index })));
    const full = await liveLinks(ann);
    expect(full.resetLinks).toHaveLength(USERS_READ_LIMIT);
    expect(full.resetLinksTruncated).toBe(false);
    expect(Date.parse(String(full.resetLinks[0]!.expiresAt))).toBe(later);
    await insert([{ expiresAt: later + USERS_READ_LIMIT }]);
    const cut = await liveLinks(ann);
    expect(cut.resetLinks).toHaveLength(USERS_READ_LIMIT);
    expect(cut.resetLinksTruncated).toBe(true);
    expect(Date.parse(String(cut.resetLinks[USERS_READ_LIMIT - 1]!.expiresAt))).toBe(later + USERS_READ_LIMIT - 1);
  });
});

describe("expiry and pruning (D-24; criterion 20)", { timeout: 300_000 }, () => {
  it("Expiry: a link past its 24 hours is absent from the read and the detail, and the next issue deletes at most 20 expired rows, oldest first", async () => {
    const { ann, tess, installed } = await cast("expiry");
    const otto = await gateAccountOn(installed, { email: "otto@acme.test", name: "Otto Other" });
    const old = await issued(ann, tess.accountId);
    // The clock past 24 hours, as the link sees it: its expiry moved into the past.
    await runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET expires_at = ?`, Date.now() - 1));
    expect((await liveLinks(ann)).resetLinks).toEqual([]);
    expect(await answer(await detail(ann, tess.accountId))).toMatchObject({ status: 200, body: { resetLink: null } });
    // 24 more expired rows, older than the first.
    await runInDurableObject(installed.stub, (_instance, state) => {
      for (let index = 0; index < 24; index += 1) {
        state.storage.sql.exec(
          `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, issuer_id, issuer_name, issued_at, expires_at)
             VALUES (?, ?, ?, ?, 'Ann Admin', ?, ?)`,
          index.toString(16).padStart(22, "0"),
          index.toString(16).padStart(64, "0"),
          otto.accountId,
          ann.accountId,
          Date.now() - 3 * DAY,
          Date.now() - 2 * DAY + index,
        );
      }
    });
    expect(await resetRows(installed)).toHaveLength(25);
    // An expired link is not live: the new issue replaces nothing.
    const fresh = await issued(ann, tess.accountId);
    expect(fresh.replaced).toBe(false);
    const left = await resetRows(installed);
    expect(left).toHaveLength(25 - RESET_LINK_PRUNE_BATCH + 1);
    // The 20 oldest went; the four youngest of the batch, the original and the new one stay.
    expect(left.map((row) => row.link_id).sort()).toEqual([old.linkId, fresh.linkId, ...[20, 21, 22, 23].map((index) => index.toString(16).padStart(22, "0"))].sort());
    // A refused issue prunes nothing.
    expect(await answer(await issue(ann, ann.accountId))).toEqual({ status: 403, code: "account_is_yours" });
    expect(await resetRows(installed)).toEqual(left);
  });

  it("Expiry boundary, in the store: at exactly issue + 24 hours a link is not live (cancel refused link_gone, not listed); 1 ms before it is", async () => {
    const { ann, tess, installed } = await cast("boundary");
    const T = Date.UTC(2026, 11, 4, 9, 0, 0);
    const issuer = { accountId: ann.accountId, name: "Ann Admin", via: null };
    const outcome = (run: (instance: Installation, state: DurableObjectState) => unknown) =>
      runInDurableObject(installed.stub, (instance: Installation, state) => {
        try {
          return { ok: true, value: state.storage.transactionSync(() => run(instance, state)) };
        } catch (error) {
          return { ok: false, code: (error as { code?: string }).code };
        }
      });
    const issueAt = async (at: number) => {
      const link = await prepareResetLink();
      return outcome((instance) => instance.resetLinks.issue(tess.accountId, issuer, at, link)) as Promise<{ ok: true; value: { linkId: string; expiresAt: string } }>;
    };
    const first = await issueAt(T);
    expect(first.value.expiresAt).toBe(new Date(T + RESET_LINK_TTL_MS).toISOString());
    const listed = (at: number) => outcome((instance) => instance.resetLinks.liveLinks(at, 10).map((link) => link.linkId));
    expect(await listed(T + RESET_LINK_TTL_MS - 1)).toEqual({ ok: true, value: [first.value.linkId] });
    expect(await listed(T + RESET_LINK_TTL_MS)).toEqual({ ok: true, value: [] });
    expect(await outcome((instance) => instance.resetLinks.liveLinkOf(tess.accountId, T + RESET_LINK_TTL_MS))).toEqual({ ok: true, value: null });
    expect(await outcome((instance) => instance.resetLinks.cancel(first.value.linkId, issuer, T + RESET_LINK_TTL_MS))).toEqual({ ok: false, code: "link_gone" });
    expect((await resetRows(installed))[0]!.cancelled_at).toBeNull();
    expect(await outcome((instance) => instance.resetLinks.cancel(first.value.linkId, issuer, T + RESET_LINK_TTL_MS - 1))).toEqual({
      ok: true,
      value: { cancelledAt: new Date(T + RESET_LINK_TTL_MS - 1).toISOString() },
    });
    // The second link, issued at T after the first was cancelled, finds no live link to replace; the
    // third, at T + 24 hours, finds the second expired (replaced false) and prunes both earlier rows.
    const second = await issueAt(T);
    expect((second.value as unknown as { replaced: boolean }).replaced).toBe(false);
    const third = await issueAt(T + RESET_LINK_TTL_MS);
    expect((third.value as unknown as { replaced: boolean }).replaced).toBe(false);
    expect((await resetRows(installed)).map((row) => [row.link_id, row.cancelled_at])).toEqual([[third.value.linkId, null]]);
  });
});

describe("the store's statements (D-25; criterion 21)", () => {
  it("names standing rule 14, the restore statement and spec 2's read and use in the store's header", () => {
    const sources = import.meta.glob<string>("../server/installation/resetLinkStore.ts", { query: "?raw", import: "default", eager: true });
    const source = sources["../server/installation/resetLinkStore.ts"]!;
    // The header's comment lines, joined into one text.
    const header = source
      .split(/\r?\n/)
      .filter((line) => line.startsWith("//"))
      .map((line) => line.replace(/^\/\/\s?/, "").trim())
      .join(" ");
    expect(header).toContain("Standing rule 14, exactly as for invitations");
    expect(header).toContain("Restore (standing rule 9, D-25): reset links are installation records; a revision restore leaves them unchanged.");
    expect(header).toContain("Spec 2 adds the read and the use.");
  });

  it("creates password_resets with the hash unique and indexes on expiry, account and issuer", async () => {
    const { installed } = await cast("schema");
    const columns = await rows(installed, `PRAGMA table_info(${PASSWORD_RESETS_TABLE})`);
    expect(columns.map((column) => column.name)).toEqual([
      "link_id",
      "secret_hash",
      "account_id",
      "source",
      "issuer_id",
      "issuer_name",
      "issuer_via",
      "issued_at",
      "expires_at",
      "used_at",
      "cancelled_at",
    ]);
    const indexes = await rows(installed, `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND name NOT LIKE 'sqlite_autoindex%' ORDER BY name`, PASSWORD_RESETS_TABLE);
    expect(indexes.map((index) => index.name)).toEqual(["password_resets_account_id", "password_resets_expires_at", "password_resets_issuer_id"]);
    const unique = await rows(installed, `PRAGMA index_list(${PASSWORD_RESETS_TABLE})`);
    const uniqueColumns = [];
    for (const index of unique.filter((candidate) => candidate.unique === 1)) {
      uniqueColumns.push(...(await rows(installed, `PRAGMA index_info("${String(index.name)}")`)).map((column) => column.name));
    }
    expect(uniqueColumns.sort()).toEqual(["link_id", "secret_hash"]);
  });
});

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails the first call to `operation` as a bare reset would, after the object answered (a committed write). */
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

async function quietly<T>(work: () => Promise<T>): Promise<T> {
  const log = console.error;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = log;
  }
}

describe("a bare reset (Constraints: never retried)", { timeout: 300_000 }, () => {
  it("on issueResetLink is not retried: one call, the reply says it may have been saved, and one link was issued", async () => {
    const ann = await gateAdministrator("reset-links-bare-issue", resetOnce("issueResetLink"), { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const response = await quietly(() => issue(ann, tess.accountId));
    expect(response.status).toBe(500);
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(ann.installed.calls.get("issueResetLink")).toBe(1);
    expect((await resetRows(ann.installed)).map((row) => row.cancelled_at)).toEqual([null]);
  });

  it("on cancelResetLink is not retried: one call, the reply says it may have been saved, and the link was cancelled once", async () => {
    const ann = await gateAdministrator("reset-links-bare-cancel", resetOnce("cancelResetLink"), { name: "Ann Admin", email: "ann@acme.test" });
    const tess = await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" });
    const link = await issued(ann, tess.accountId);
    const response = await quietly(() => post(ann.installed.env, CANCEL_PATH, { accountId: ann.accountId, linkId: link.linkId }, { cookies: ann.cookies }));
    expect(response.status).toBe(500);
    expect((await refusalOf(response, [])).code).toBe("may_have_been_saved");
    expect(ann.installed.calls.get("cancelResetLink")).toBe(1);
    expect((await resetRows(ann.installed))[0]!.cancelled_at).not.toBeNull();
  });
});
