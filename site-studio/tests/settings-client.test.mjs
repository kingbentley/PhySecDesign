// Administration's Settings client (story 1.15, spec 6; D-2, D-12 to D-14; wording.md): the settings
// read's reply and each group save's reply mapped to what the page shows, the read itself (a GET
// without the app's header, under one deadline) and the saves (a POST with the app's header, never
// sent again). The shared reply schemas (spec 1's, tested there) are replaced here by stand-ins, as
// shared/settings.ts cannot be loaded under `node --test`. No real key appears here: the one key
// sent is made up at run time.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  GROUP_FIELDS,
  SAVE_URLS,
  SETTINGS_MESSAGES,
  SETTINGS_URL,
  readOutcome,
  readSettings,
  saveOutcome,
  sendSettingsSave,
} from "../src/admin/settingsClient.js";

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code].message, ...extra } });

/** A stand-in for a zod schema: accepts what `accepts` says, answering the value unchanged. */
const schema = (accepts) => ({ safeParse: (value) => (accepts(value) ? { success: true, data: value } : { success: false }) });
const isObject = (value) => value !== null && typeof value === "object";
const READ = schema((value) => isObject(value) && isObject(value.installation) && isObject(value.signIn) && isObject(value.maps) && isObject(value.email));
const saveSchema = (key) => schema((value) => isObject(value) && isObject(value[key]) && Array.isArray(value.changes));
const SCHEMAS = { installation: saveSchema("installation"), signIn: saveSchema("signIn"), maps: saveSchema("maps") };
const loadRules = async () => ({
  settingsReadReply: READ,
  settingsInstallationReply: SCHEMAS.installation,
  settingsSignInReply: SCHEMAS.signIn,
  settingsMapsReply: SCHEMAS.maps,
});
const loadHeaders = async () => ({ "content-type": "application/json", accept: "application/json", "x-site-survey-design": "1" });

const INSTALLATION = { version: 2, installationName: "Harbour Estate", publicAddress: "https://survey.example.com" };
const SIGN_IN = { version: 1, sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false };
const MAPS = { version: 1, googleMapsKey: null };
// Story 1.17 (spec 1, D-11): the read's fourth group, off.
const EMAIL = { version: 1, service: "off", sender: null, key: null, working: false, lastAcceptedAt: null, lastFailure: null };
const READ_BODY = { installation: INSTALLATION, signIn: SIGN_IN, maps: MAPS, email: EMAIL };
const SAVED = {
  installation: { installation: INSTALLATION, changes: [{ setting: "installation_name", from: "Old", to: "Harbour Estate" }] },
  signIn: { signIn: SIGN_IN, changes: [] },
  maps: { maps: MAPS, changes: [{ setting: "google_maps_key", change: "removed" }] },
};
const GROUPS = ["installation", "signIn", "maps"];
const OWN_FIELD = { installation: "publicAddress", signIn: "sessionIdleMinutes", maps: "googleMapsKey" };
const OTHER_FIELD = { installation: "sessionIdleMinutes", signIn: "googleMapsKey", maps: "installationName" };

const reply = (status, body) => ({ status, text: async () => JSON.stringify(body), headers: { get: () => null } });

describe("the read's reply", () => {
  test("a reply of the declared shape is the settings; any other 2xx is a failure", () => {
    assert.deepEqual(readOutcome(200, READ_BODY, READ), { kind: "settings", settings: READ_BODY });
    assert.deepEqual(readOutcome(200, { installation: INSTALLATION }, READ), { kind: "failed" });
  });

  test("refusals: signed out, administrator only, account changed; a 5xx, an unknown code or another refusal is a failure", () => {
    assert.deepEqual(readOutcome(401, refusal("not_signed_in"), READ), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(readOutcome(403, refusal("access_changed"), READ), { kind: "signedOut", message: REFUSALS.access_changed.message });
    assert.deepEqual(readOutcome(403, refusal("administrator_only"), READ), { kind: "adminOnly" });
    assert.deepEqual(readOutcome(409, refusal("account_changed"), READ), { kind: "accountChanged" });
    assert.deepEqual(readOutcome(500, refusal("internal_error"), READ), { kind: "failed" });
    assert.deepEqual(readOutcome(503, refusal("updating"), READ), { kind: "failed" });
    assert.deepEqual(readOutcome(409, { error: { code: "not_a_known_code", message: "x" } }, READ), { kind: "failed" });
    assert.deepEqual(readOutcome(400, refusal("invalid_input"), READ), { kind: "failed" });
    assert.deepEqual(readOutcome(400, null, READ), { kind: "failed" });
  });
});

describe("a save's reply, for each group", () => {
  for (const group of GROUPS) {
    test(`${group}: saved, with the group as stored and its changes`, () => {
      const body = SAVED[group];
      assert.deepEqual(saveOutcome(group, 200, body, SCHEMAS[group]), { kind: "saved", group: body[group], changes: body.changes });
    });

    test(`${group}: a 2xx that is not the declared reply, or an unknown code, is no answer`, () => {
      assert.deepEqual(saveOutcome(group, 200, { changes: [] }, SCHEMAS[group]), { kind: "noAnswer" });
      assert.deepEqual(saveOutcome(group, 409, { error: { code: "not_a_known_code", message: "x" } }, SCHEMAS[group]), { kind: "noAnswer" });
      assert.deepEqual(saveOutcome(group, 500, null, SCHEMAS[group]), { kind: "noAnswer" });
      // R2 (Kevin, 2026-12-11): internal_error may follow a committed save, so it is no answer, not "Not saved".
      assert.deepEqual(saveOutcome(group, 500, refusal("internal_error"), SCHEMAS[group]), { kind: "noAnswer" });
    });

    test(`${group}: settings_changed is stale; invalid_input on one of its fields names the field, on another field is refused`, () => {
      assert.deepEqual(saveOutcome(group, 409, refusal("settings_changed"), SCHEMAS[group]), { kind: "stale" });
      assert.deepEqual(saveOutcome(group, 400, refusal("invalid_input", { field: OWN_FIELD[group] }), SCHEMAS[group]), { kind: "invalid", field: OWN_FIELD[group] });
      assert.deepEqual(
        saveOutcome(group, 400, refusal("invalid_input", { field: OTHER_FIELD[group] }), SCHEMAS[group]),
        { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}` },
      );
      assert.deepEqual(saveOutcome(group, 400, refusal("invalid_input"), SCHEMAS[group]), { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}` });
    });

    test(`${group}: signed out, administrator only and account changed`, () => {
      assert.deepEqual(saveOutcome(group, 401, refusal("not_signed_in"), SCHEMAS[group]), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
      assert.deepEqual(saveOutcome(group, 403, refusal("access_changed"), SCHEMAS[group]), { kind: "signedOut", message: REFUSALS.access_changed.message });
      assert.deepEqual(saveOutcome(group, 403, refusal("administrator_only"), SCHEMAS[group]), { kind: "adminOnly", message: `Not saved: ${REFUSALS.administrator_only.message}` });
      assert.deepEqual(saveOutcome(group, 409, refusal("account_changed"), SCHEMAS[group]), { kind: "accountChanged", message: `Not saved: ${REFUSALS.account_changed.message}` });
    });

    test(`${group}: any other known refusal, a 5xx included, is "Not saved: " and its message`, () => {
      for (const code of ["deployment_key_missing", "deployment_key_mismatch", "updating"]) {
        assert.deepEqual(saveOutcome(group, REFUSALS[code].status, refusal(code), SCHEMAS[group]), { kind: "refused", message: `Not saved: ${REFUSALS[code].message}` }, code);
      }
      // A known code with no message of its own takes the code's.
      assert.deepEqual(
        saveOutcome(group, 503, { error: { code: "deployment_key_mismatch" } }, SCHEMAS[group]),
        { kind: "refused", message: `Not saved: ${REFUSALS.deployment_key_mismatch.message}` },
      );
    });
  }
});

describe("story 1.16: the setting 'Require two-step verification' in the Sign-in group (R2-8)", () => {
  test("an invalid_input naming requireTwoStep is the Sign-in group's own field, and no other group's", () => {
    assert.ok(GROUP_FIELDS.signIn.includes("requireTwoStep"));
    assert.deepEqual(saveOutcome("signIn", 400, refusal("invalid_input", { field: "requireTwoStep" }), SCHEMAS.signIn), { kind: "invalid", field: "requireTwoStep" });
    for (const group of ["installation", "maps"]) {
      assert.equal(GROUP_FIELDS[group].includes("requireTwoStep"), false);
      assert.deepEqual(
        saveOutcome(group, 400, refusal("invalid_input", { field: "requireTwoStep" }), SCHEMAS[group]),
        { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}` },
      );
    }
  });

  test("the turn-on refusals are 'Not saved: ' and the refusal's own message, nothing re-sent", () => {
    for (const code of ["two_step_self_required", "deployment_key_missing", "deployment_key_mismatch"]) {
      assert.deepEqual(
        saveOutcome("signIn", REFUSALS[code].status, refusal(code), SCHEMAS.signIn),
        { kind: "refused", message: `Not saved: ${REFUSALS[code].message}` }, code,
      );
    }
    assert.equal(
      REFUSALS.two_step_self_required.message,
      "Turn on two-step verification for your own account in My account first. Nothing was changed.",
    );
  });

  test("the label and hint are wording.md's", () => {
    assert.equal(SETTINGS_MESSAGES.signIn.requireTwoStepLabel, "Require two-step verification");
    assert.equal(
      SETTINGS_MESSAGES.signIn.requireTwoStepHint,
      "Everyone without two-step verification must set it up at their next request before doing anything else. Turn on your own in My account first.",
    );
  });
});

describe("the read", () => {
  test("a GET of the settings without the app's header, its reply mapped", async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, READ_BODY); };
    assert.deepEqual(await readSettings({ fetcher, loadRules }), { kind: "settings", settings: READ_BODY });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, SETTINGS_URL);
    assert.equal(calls[0].init.method, undefined);
    assert.equal(calls[0].init.body, undefined);
    assert.equal("x-site-survey-design" in calls[0].init.headers, false);
  });

  test("refusals are mapped as readOutcome maps them", async () => {
    assert.deepEqual(await readSettings({ fetcher: async () => reply(403, refusal("administrator_only")), loadRules }), { kind: "adminOnly" });
    assert.deepEqual(await readSettings({ fetcher: async () => reply(409, refusal("account_changed")), loadRules }), { kind: "accountChanged" });
    assert.deepEqual(await readSettings({ fetcher: async () => reply(401, refusal("not_signed_in")), loadRules }), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(await readSettings({ fetcher: async () => reply(500, refusal("internal_error")), loadRules }), { kind: "failed" });
    assert.deepEqual(await readSettings({ fetcher: async () => reply(409, { error: { code: "not_a_known_code" } }), loadRules }), { kind: "failed" });
  });

  test("a failure to send, a body cut off, or rules that cannot be loaded is no answer", async () => {
    assert.deepEqual(await readSettings({ fetcher: async () => { throw new TypeError("network"); }, loadRules }), { kind: "noAnswer" });
    const cut = { status: 200, text: async () => { throw new TypeError("reset"); } };
    assert.deepEqual(await readSettings({ fetcher: async () => cut, loadRules }), { kind: "noAnswer" });
    assert.deepEqual(await readSettings({ fetcher: async () => reply(200, READ_BODY), loadRules: async () => { throw new Error("chunk"); } }), { kind: "noAnswer" });
  });

  test("past the deadline the request is abandoned and the read is no answer", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    assert.deepEqual(await readSettings({ fetcher, loadRules, timeoutMs: 20 }), { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });
});

describe("a save", () => {
  test("each group posts its input as JSON with the app's header to its own route, once", async () => {
    for (const group of GROUPS) {
      const calls = [];
      const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, SAVED[group]); };
      const input = { accountId: "account-1", version: 3 };
      const outcome = await sendSettingsSave(group, input, { fetcher, loadRules, loadHeaders });
      assert.deepEqual(outcome, { kind: "saved", group: SAVED[group][group], changes: SAVED[group].changes }, group);
      assert.equal(calls.length, 1, group);
      assert.equal(calls[0].url, SAVE_URLS[group]);
      assert.equal(calls[0].init.method, "POST");
      assert.equal(calls[0].init.headers["x-site-survey-design"], "1");
      assert.deepEqual(JSON.parse(calls[0].init.body), input);
    }
  });

  test("a made-up key is sent in the body and answered only as the reply says", async () => {
    const key = `fake${randomBytes(18).toString("hex")}`;
    let body = null;
    const fetcher = async (url, init) => { body = init.body; return reply(200, SAVED.maps); };
    await sendSettingsSave("maps", { accountId: "account-1", version: 1, googleMapsKey: key }, { fetcher, loadRules, loadHeaders });
    assert.equal(JSON.parse(body).googleMapsKey === key, true);
  });

  test("refusals are mapped as saveOutcome maps them", async () => {
    const send = (status, answer) => sendSettingsSave("maps", { accountId: "account-1", version: 1, googleMapsKey: null }, { fetcher: async () => reply(status, answer), loadRules, loadHeaders });
    assert.deepEqual(await send(409, refusal("settings_changed")), { kind: "stale" });
    assert.deepEqual(await send(503, refusal("deployment_key_mismatch")), { kind: "refused", message: `Not saved: ${REFUSALS.deployment_key_mismatch.message}` });
    assert.deepEqual(await send(401, refusal("not_signed_in")), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(await send(500, refusal("internal_error")), { kind: "noAnswer" });
  });

  test("a failure to send, a body cut off, rules or headers that cannot be loaded, or the deadline is no answer", async () => {
    const input = { accountId: "account-1", version: 1, sessionIdleMinutes: 60, invitationDays: 7, standardUsersCreate: false };
    const noAnswer = { kind: "noAnswer" };
    assert.deepEqual(await sendSettingsSave("signIn", input, { fetcher: async () => { throw new TypeError("network"); }, loadRules, loadHeaders }), noAnswer);
    const cut = { status: 200, text: async () => { throw new TypeError("reset"); }, headers: { get: () => null } };
    assert.deepEqual(await sendSettingsSave("signIn", input, { fetcher: async () => cut, loadRules, loadHeaders }), noAnswer);
    assert.deepEqual(await sendSettingsSave("signIn", input, { fetcher: async () => reply(200, SAVED.signIn), loadRules: async () => { throw new Error("chunk"); }, loadHeaders }), noAnswer);
    let sent = 0;
    assert.deepEqual(await sendSettingsSave("signIn", input, { fetcher: async () => { sent += 1; return reply(200, SAVED.signIn); }, loadRules, loadHeaders: async () => { throw new Error("chunk"); } }), noAnswer);
    assert.equal(sent, 0);
    let signal;
    const stalled = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    assert.deepEqual(await sendSettingsSave("signIn", input, { fetcher: stalled, loadRules, loadHeaders, timeoutMs: 20 }), noAnswer);
    assert.equal(signal.aborted, true);
  });
});

describe("the wording", () => {
  test("the lines the outcomes show are wording.md's", () => {
    assert.equal(SETTINGS_MESSAGES.stale, "Not saved: these settings were changed by someone else since you opened them.");
    assert.equal(SETTINGS_MESSAGES.noAnswer, "Not known whether this was saved: there was no answer. Reload to check before saving again.");
    assert.equal(SETTINGS_MESSAGES.loadFailed, "Settings could not be loaded. Check the connection and try again.");
    assert.equal(SETTINGS_MESSAGES.settingsItem, "Settings");
  });
});
