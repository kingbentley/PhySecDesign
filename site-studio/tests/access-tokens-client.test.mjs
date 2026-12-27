// My account's access tokens client (story 1.19, build 10; D-2, D-16, D-20; wording.md) and the rules its list shares
// with a user's detail (accessTokenRules.js, build 12): a token's state, the days typed, the Create panel's checks, and each reply mapped to what the page shows, "no answer" among them. Every
// token and password here is made at run time, and is compared with `===` or `includes`, never by a matcher that
// would print it.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { register } from "node:module";
import { describe, it } from "node:test";

// The shared files import each other without an extension, as in activity-describe.test.mjs.
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const client = await import("../src/account/accessTokensClient.js");
const rules = await import("../src/account/accessTokenRules.js");
const { ACCESS_TOKEN_REVOKED_REASONS } = await import("../shared/accessTokens.ts");
const { describeEntry } = await import("../shared/activity.ts");
const { REFUSALS, tokenExpiryMessage } = await import("../shared/refusal.ts");

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-12-21T12:00:00.000Z");
const at = (ms) => new Date(NOW + ms).toISOString();
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const entry = (over = {}) => ({
  id: "token-1", name: "Claude on my laptop", kind: "read", reach: "all", projects: [], createdAt: at(-DAY), expiresAt: at(89 * DAY),
  expiryLowered: false, lastUsedAt: null, state: "active", reason: null, ...over,
});
const list = (over = {}) => ({
  accountId: "account-1", enabled: true, maxDays: 365, defaultDays: 90, apiAddress: "https://survey.example.com/api/v1/", mcpAddress: null,
  projects: [{ id: uuid(1), name: "Harbour" }, { id: uuid(2), name: "Quay" }], tokens: [entry()], ...over,
});
const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code]?.message ?? "Unknown.", ...extra } });
const madeToken = () => `ssat_${randomBytes(32).toString("base64url")}`;
const values = (over = {}) => ({ name: "Claude", kind: "read", reach: "all", chosen: [], days: "90", password: randomBytes(12).toString("hex"), ...over });
const headers = async () => ({ "content-type": "application/json", "x-site-survey-design": "1" });

describe("a token's state (row: expiring in 8 and 6 days; expired; revoked)", () => {
  it("is Expires soon at exactly 7 days left and less, Active a moment above it", () => {
    assert.equal(rules.tokenState(entry({ expiresAt: at(8 * DAY) }), NOW), "active");
    assert.equal(rules.tokenState(entry({ expiresAt: at(7 * DAY + 1) }), NOW), "active");
    assert.equal(rules.tokenState(entry({ expiresAt: at(7 * DAY) }), NOW), "expiresSoon");
    assert.equal(rules.tokenState(entry({ expiresAt: at(6 * DAY) }), NOW), "expiresSoon");
    assert.equal(rules.tokenState(entry({ expiresAt: at(1) }), NOW), "expiresSoon");
  });

  it("is Expired from its expiry on, also where the list was read as active before", () => {
    assert.equal(rules.tokenState(entry({ expiresAt: at(0) }), NOW), "expired");
    assert.equal(rules.tokenState(entry({ expiresAt: at(9 * DAY), state: "expired" }), NOW), "expired");
  });

  it("is Revoked whatever its expiry", () => {
    assert.equal(rules.tokenState(entry({ expiresAt: at(-DAY), state: "revoked", reason: "owner" }), NOW), "revoked");
  });

  it("counts as active only what is active now", () => {
    const tokens = [entry(), entry({ expiresAt: at(DAY) }), entry({ expiresAt: at(-1) }), entry({ state: "revoked" }), entry({ state: "expired" })];
    assert.equal(client.activeCount(tokens, NOW), 2);
  });
});

describe("why a token was revoked", () => {
  for (const reason of ACCESS_TOKEN_REVOKED_REASONS) {
    it(`${reason}: Activity's own words, and nothing for the owner's own doing`, () => {
      const { detail } = describeEntry({
        kind: "token_revoked", at: at(0), lastAt: at(0), count: 1, address: null, actor: { kind: "account", id: "a", name: "Ana", email: "ana@acme.test", via: null },
        subject: { id: "a", name: "Ana", email: "ana@acme.test" }, detail: { name: "T", reason },
      }, String);
      const start = 'Account: Ana (ana@acme.test). "T".';
      assert.ok(detail.startsWith(start));
      const words = detail.slice(start.length).trim();
      assert.equal(rules.revokedReasonLine(reason), words === "" ? null : words);
      assert.equal(words === "", reason === "owner");
    });
  }
});

describe("the days typed (row: the maximum at 30)", () => {
  it("takes a whole number from 1 to the maximum, white space around it aside", () => {
    assert.deepEqual(["1", " 30 ", "030"].map((text) => client.parseDays(text, 30)), [1, 30, 30]);
    assert.deepEqual(["", " ", "0", "31", "1.5", "-1", "+5", "1e1", "0x5", "ten", "1 0", "٣"].map((text) => client.parseDays(text, 30)), Array(12).fill(null));
  });

  it("the hint names the maximum and the date typed, and its first sentence alone while the days are not valid", () => {
    assert.equal(client.daysHint("30", 30, NOW, "UTC"), "At most 30 days. It would expire on 20 January 2027, 12:00.");
    assert.equal(client.daysHint("1", 30, NOW, "UTC"), "At most 30 days. It would expire on 22 December 2026, 12:00.");
    for (const typed of ["31", "", "x"]) assert.equal(client.daysHint(typed, 30, NOW, "UTC"), "At most 30 days.");
    assert.equal(client.daysMessage(30), "Enter a whole number of days from 1 to 30.");
  });

  it("a longest lifetime of 1 day reads At most 1 day.", () => {
    assert.equal(client.daysHint("2", 1, NOW, "UTC"), "At most 1 day.");
    assert.equal(client.daysHint("1", 1, NOW, "UTC"), "At most 1 day. It would expire on 22 December 2026, 12:00.");
  });
});

describe("the Create panel's checks", () => {
  const offered = list().projects;
  it("every field at fault is named with its own line", () => {
    const { errors } = client.checkTokenFields(values({ name: 'a "quoted" name', reach: "chosen", days: "366", password: "" }), offered, 365);
    assert.deepEqual(errors, {
      name: "Enter a name of 1 to 80 characters, without double quotes, hidden characters or an access token.",
      projects: "Choose at least one project.",
      days: "Enter a whole number of days from 1 to 365.",
      password: "Enter your current password.",
    });
  });

  it("a name that holds a token's prefix is refused, wherever it stands", () => {
    for (const name of [`${madeToken().slice(0, 40)}`, "Claude ssat_", "a ssat_ b"]) {
      assert.ok(client.checkTokenFields(values({ name }), offered, 365).errors.name?.endsWith("hidden characters or an access token."), "the name's line");
    }
    assert.deepEqual(client.checkTokenFields(values({ name: "SSAT_ or ssat" }), offered, 365).errors, {});
  });

  it("sends the four fields and the password as typed", () => {
    const typed = values({ kind: "draft", days: " 30 " });
    const { errors, input } = client.checkTokenFields(typed, offered, 365);
    assert.deepEqual(errors, {});
    assert.ok(input.currentPassword === typed.password);
    assert.deepEqual({ ...input, currentPassword: null }, { name: "Claude", kind: "draft", projects: "all", expiresInDays: 30, currentPassword: null });
  });

  it("chosen projects are those still offered, in the list's order; a choice no longer offered does not count", () => {
    assert.deepEqual(client.checkTokenFields(values({ reach: "chosen", chosen: [uuid(2), uuid(9), uuid(1)] }), offered, 365).input.projects, [uuid(1), uuid(2)]);
    assert.equal(client.checkTokenFields(values({ reach: "chosen", chosen: [uuid(9)] }), offered, 365).errors.projects, "Choose at least one project.");
  });

  it("200 projects are taken and 201 are not", () => {
    const many = Array.from({ length: 201 }, (_, index) => ({ id: uuid(index), name: `P${index}` }));
    const ids = many.map((project) => project.id);
    assert.equal(client.checkTokenFields(values({ reach: "chosen", chosen: ids.slice(0, 200) }), many, 365).errors.projects, undefined);
    assert.equal(client.checkTokenFields(values({ reach: "chosen", chosen: ids }), many, 365).errors.projects, "Choose at most 200 projects.");
  });
});

describe("the list's read", () => {
  it("answers the declared reply, and fails for any other", () => {
    assert.deepEqual(client.tokensOutcome(200, list(), "account-1"), { kind: "tokens", data: list() });
    const { accountId: _accountId, ...nobodys } = list();
    for (const body of [null, {}, { ...list(), maxDays: 0 }, { ...list(), tokens: [{}] }, nobodys]) assert.deepEqual(client.tokensOutcome(200, body, "account-1"), { kind: "failed" });
    assert.deepEqual(client.tokensOutcome(500, refusal("internal_error"), "account-1"), { kind: "failed" });
  });

  it("another account's list is told apart, and nothing of it is passed on", () => {
    assert.deepEqual(client.tokensOutcome(200, list({ accountId: "account-2" }), "account-1"), { kind: "otherAccount" });
  });

  it("a lost session is told apart", () => {
    for (const code of ["not_signed_in", "access_changed"]) {
      assert.deepEqual(client.tokensOutcome(401, refusal(code), "account-1"), { kind: "signedOut", message: REFUSALS[code].message });
    }
  });

  it("is one GET, and fails when there is no answer in time", async () => {
    const calls = [];
    const outcome = await client.readAccessTokens("account-1", async (url, init) => { calls.push([url, init.method ?? "GET"]); return Response.json(list()); });
    assert.equal(outcome.kind, "tokens");
    assert.deepEqual(calls, [["/api/v1/account/access-tokens", "GET"]]);
    assert.deepEqual(await client.readAccessTokens("account-1", () => new Promise(() => {}), { timeoutMs: 5 }), { kind: "failed" });
    assert.deepEqual(await client.readAccessTokens("account-1", async () => { throw new TypeError("network"); }), { kind: "failed" });
  });

  it("a changed entry takes its row's place at once, and a new one comes first", () => {
    const revoked = entry({ state: "revoked", reason: "owner" });
    const other = entry({ id: "token-2" });
    assert.deepEqual(client.withEntry(list({ tokens: [other, entry()] }), revoked).tokens, [other, revoked]);
    assert.deepEqual(client.withEntry(list(), other).tokens, [other, entry()]);
  });
});

describe("what Create answers (rows: a wrong password; 10 active; turned off meanwhile; no answer)", () => {
  it("the token and its entry", () => {
    const token = madeToken();
    const made = client.createOutcome(200, { token, entry: entry() });
    assert.equal(made.kind, "created");
    assert.ok(made.token === token, "the token is the reply's");
    assert.deepEqual(made.entry, entry());
  });

  it("a wrong password stands by its field", () => {
    assert.deepEqual(client.createOutcome(403, refusal("account_password_wrong")), { kind: "field", field: "password", message: "That password is not correct." });
  });

  it("days refused stand by the days, with the reply's own sentence, and the list is read again", () => {
    const message = tokenExpiryMessage(30);
    assert.deepEqual(client.createOutcome(400, refusal("token_expiry", { message })), { kind: "field", field: "days", message, readAgain: true });
  });

  it("a refused field is named, for the page to word", () => {
    for (const [sent, field] of [["name", "name"], ["projects", "projects"], ["projects[3]", "projects"], ["projects.3", "projects"], ["expiresInDays", "days"], ["currentPassword", "password"]]) {
      assert.deepEqual(client.createOutcome(400, refusal("invalid_input", { field: sent })), { kind: "field", field }, sent);
    }
  });

  it("the limit, agent access off and a lost project keep their sentence, and the list is read again", () => {
    for (const code of ["token_limit", "agent_access_off", "project_not_found"]) {
      assert.deepEqual(client.createOutcome(REFUSALS[code].status, refusal(code)), { kind: "refused", message: REFUSALS[code].message, readAgain: true }, code);
    }
  });

  it("another account, a lost session, a wait and a busy server are as in My account's other forms", () => {
    assert.equal(client.createOutcome(409, refusal("account_changed")).kind, "accountChanged");
    assert.equal(client.createOutcome(401, refusal("not_signed_in")).kind, "signedOut");
    assert.deepEqual(client.createOutcome(429, refusal("signin_wait", { retryAfterSeconds: 60 })), { kind: "refused", message: "Too many attempts. Wait 1 minute before trying again." });
    assert.equal(client.createOutcome(503, refusal("signin_busy")).kind, "refused");
    assert.equal(client.createOutcome(503, refusal("updating")).kind, "refused");
  });

  it("nothing known of the outcome is no answer: an unreadable or undeclared reply, internal_error, an unknown 5xx", () => {
    const line = "Not known whether the token was created: there was no answer. Look in the list. If it is there, revoke it and create another.";
    const replies = [[200, null], [200, { token: "x", entry: entry() }], [200, { token: madeToken() }], [204, null], [500, refusal("internal_error")], [502, null], [503, refusal("a_later_code")], [403, null]];
    for (const [index, [status, body]] of replies.entries()) {
      const { kind, message } = client.createOutcome(status, body);
      assert.deepEqual({ kind, message }, { kind: "noAnswer", message: line }, `reply ${index}`);
    }
  });

  it("is one POST with the account, sent once, and no answer in time or a body cut off is no answer", async () => {
    const typed = { accountId: "account-1", ...client.checkTokenFields(values(), [], 365).input };
    const sent = [];
    const token = madeToken();
    const made = await client.createAccessToken(typed, async (url, init) => { sent.push([url, init.method, init.body]); return Response.json({ token, entry: entry() }); }, { loadHeaders: headers });
    assert.equal(made.kind, "created");
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].slice(0, 2), ["/api/v1/account/access-tokens", "POST"]);
    assert.ok(sent[0][2] === JSON.stringify(typed), "the body is the input");
    let calls = 0;
    const late = await client.createAccessToken(typed, () => { calls += 1; return new Promise(() => {}); }, { timeoutMs: 20, loadHeaders: headers });
    assert.equal(late.kind, "noAnswer");
    assert.equal(calls, 1);
    const cut = await client.createAccessToken(typed, async () => ({ status: 403, headers: new Headers(), text: async () => { throw new TypeError("reset"); } }), { loadHeaders: headers });
    assert.equal(cut.kind, "noAnswer");
  });
});

describe("what Revoke answers (row: Revoke; twice in two tabs; no answer)", () => {
  it("the entry as it is now, the same for one already revoked", () => {
    const revoked = entry({ state: "revoked", reason: "owner" });
    assert.deepEqual(client.revokeOutcome(200, { entry: revoked }), { kind: "revoked", entry: revoked });
  });

  it("one there is not has its sentence, and the list is read again", () => {
    assert.deepEqual(client.revokeOutcome(404, refusal("access_token_not_found")), { kind: "refused", message: "There is no such access token.", readAgain: true });
  });

  it("no answer by the same rule as Create", async () => {
    const line = "Not known whether the token was revoked: there was no answer. The list was read again.";
    for (const [status, body] of [[200, {}], [500, refusal("internal_error")], [502, null]]) assert.deepEqual(client.revokeOutcome(status, body), { kind: "noAnswer", message: line });
    assert.equal(client.revokeOutcome(401, refusal("not_signed_in")).kind, "signedOut");
    const input = { accountId: "account-1", tokenId: "token-1" };
    const sent = [];
    await client.revokeAccessToken(input, async (url, init) => { sent.push([url, init.method, JSON.parse(init.body)]); return Response.json({ entry: entry() }); }, { loadHeaders: headers });
    assert.deepEqual(sent, [["/api/v1/account/access-tokens/revoke", "POST", input]]);
    assert.deepEqual(await client.revokeAccessToken(input, () => new Promise(() => {}), { timeoutMs: 20, loadHeaders: headers }), { kind: "noAnswer", message: line });
  });
});
