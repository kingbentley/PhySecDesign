// Administration's Settings client (story 1.15, spec 6; D-2, D-12 to D-14; wording.md): the settings
// read's reply and each group save's reply mapped to what the page shows, the read itself (a GET
// without the app's header, under one deadline) and the saves (a POST with the app's header, never
// sent again). The shared reply schemas (spec 1's, tested there) are replaced here by stand-ins, as
// shared/settings.ts cannot be loaded under `node --test`. No real key appears here: the one key
// sent is made up at run time.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  EMAIL_SEND_TIMEOUT_MS,
  EMAIL_TEST_URL,
  GROUP_FIELDS,
  GROUP_REPLY_KEYS,
  SAVE_URLS,
  SETTINGS_MESSAGES,
  SETTINGS_URL,
  agentAccessChangeSentence,
  agentAccessCountSentences,
  emailChangeSentence,
  emailFailureLine,
  emailHostNotes,
  emailStateLine,
  emailTestLine,
  emailTestOutcome,
  readOutcome,
  readSettings,
  saveOutcome,
  savedPasswordText,
  sendEmailTest,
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

// Story 1.17, spec 7 (D-11, D-14, D-16; story 1.17's wording.md, "Settings, Email group"): the Email group's
// save, the test message and the group's wording. No real key, address or service appears here: the one
// key sent is made up at run time, and every address is under example.
const EMAIL_ON = {
  version: 4, service: "resend", sender: "survey@harbourside.example",
  key: { last4: "a1b2", savedAt: "2026-12-17T10:00:00.000Z", savedByName: "Robin Example" },
  working: false, lastAcceptedAt: null, lastFailure: null,
};
const EMAIL_SAVED = {
  email: EMAIL_ON,
  changes: [
    { setting: "email_service", from: "off", to: "resend" },
    { setting: "email_sender", from: null, to: "survey@harbourside.example" },
    { setting: "email_service_key", change: "saved" },
  ],
};
const EMAIL_SCHEMA = saveSchema("email");
const TEST_SCHEMA = schema((value) => isObject(value) && typeof value.outcome === "string" && "email" in value);
const emailRules = async () => ({ settingsEmailReply: EMAIL_SCHEMA, settingsEmailTestReply: TEST_SCHEMA });
const KEY_LINE = "this installation's deployment key is missing or does not match, so the service key cannot be protected or read. Ask the person who deployed it.";

describe("story 1.17: the Email group's save", () => {
  test("its route, its fields as the save names them, and its key in the read's and the save's reply", () => {
    assert.equal(SAVE_URLS.email, "/api/v1/settings/email");
    assert.deepEqual(GROUP_FIELDS.email, ["service", "host", "encryption", "port", "user", "password", "sender", "key"]);
    assert.equal(GROUP_REPLY_KEYS.email, "email");
  });

  test("saved, with the group as stored and its changes; stale; no answer", () => {
    assert.deepEqual(saveOutcome("email", 200, EMAIL_SAVED, EMAIL_SCHEMA), { kind: "saved", group: EMAIL_ON, changes: EMAIL_SAVED.changes });
    assert.deepEqual(saveOutcome("email", 409, refusal("settings_changed"), EMAIL_SCHEMA), { kind: "stale" });
    assert.deepEqual(saveOutcome("email", 200, { changes: [] }, EMAIL_SCHEMA), { kind: "noAnswer" });
    assert.deepEqual(saveOutcome("email", 500, refusal("internal_error"), EMAIL_SCHEMA), { kind: "noAnswer" });
  });

  test("invalid_input on one of the group's fields names that field; on another field it is refused", () => {
    for (const field of ["service", "host", "encryption", "port", "user", "password", "sender", "key"]) {
      assert.deepEqual(saveOutcome("email", 400, refusal("invalid_input", { field }), EMAIL_SCHEMA), { kind: "invalid", field }, field);
    }
    assert.deepEqual(
      saveOutcome("email", 400, refusal("invalid_input", { field: "googleMapsKey" }), EMAIL_SCHEMA),
      { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}` },
    );
    // No other group takes the Email group's fields.
    for (const group of GROUPS) {
      for (const field of GROUP_FIELDS.email) {
        assert.equal(GROUP_FIELDS[group].includes(field), false, `${group} ${field}`);
        assert.deepEqual(
          saveOutcome(group, 400, refusal("invalid_input", { field }), SCHEMAS[group]),
          { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}` }, `${group} ${field}`,
        );
      }
    }
  });

  test("signed out, administrator only and account changed, as for the other groups; updating is 'Not saved: ' and its message", () => {
    assert.deepEqual(saveOutcome("email", 401, refusal("not_signed_in"), EMAIL_SCHEMA), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(saveOutcome("email", 403, refusal("access_changed"), EMAIL_SCHEMA), { kind: "signedOut", message: REFUSALS.access_changed.message });
    assert.deepEqual(saveOutcome("email", 403, refusal("administrator_only"), EMAIL_SCHEMA), { kind: "adminOnly", message: `Not saved: ${REFUSALS.administrator_only.message}` });
    assert.deepEqual(saveOutcome("email", 409, refusal("account_changed"), EMAIL_SCHEMA), { kind: "accountChanged", message: `Not saved: ${REFUSALS.account_changed.message}` });
    assert.deepEqual(saveOutcome("email", 503, refusal("updating"), EMAIL_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS.updating.message}` });
    assert.deepEqual(saveOutcome("email", 409, { error: { code: "not_a_known_code", message: "x" } }, EMAIL_SCHEMA), { kind: "noAnswer" });
    assert.deepEqual(saveOutcome("email", 500, null, EMAIL_SCHEMA), { kind: "noAnswer" });
  });

  test("either deployment key refusal reads the Email group's own line after 'Not saved: ', never two-step verification's", () => {
    for (const code of ["deployment_key_missing", "deployment_key_mismatch"]) {
      assert.deepEqual(saveOutcome("email", 503, refusal(code), EMAIL_SCHEMA), { kind: "refused", message: `Not saved: ${KEY_LINE}` }, code);
    }
    // The other groups keep the refusal's own message.
    assert.deepEqual(saveOutcome("maps", 503, refusal("deployment_key_missing"), SCHEMAS.maps), { kind: "refused", message: `Not saved: ${REFUSALS.deployment_key_missing.message}` });
  });

  test("email_needs_https is 'Not saved: ' and its own text", () => {
    assert.deepEqual(saveOutcome("email", 409, refusal("email_needs_https"), EMAIL_SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS.email_needs_https.message}` });
    assert.equal(REFUSALS.email_needs_https.message, "Email needs a public address that starts with https://. Change the public address first. Nothing was changed.");
  });

  test("sent once, to its own route, with the app's header; a made-up key is in the body only", async () => {
    const key = `fake${randomBytes(18).toString("hex")}`;
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, EMAIL_SAVED); };
    const input = { accountId: "account-1", version: 3, service: "resend", sender: "survey@harbourside.example", key };
    const outcome = await sendSettingsSave("email", input, { fetcher, loadRules: emailRules, loadHeaders });
    assert.deepEqual(outcome, { kind: "saved", group: EMAIL_ON, changes: EMAIL_SAVED.changes });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/api/v1/settings/email");
    assert.equal(calls[0].init.headers["x-site-survey-design"], "1");
    assert.equal(JSON.parse(calls[0].init.body).key === key, true);
  });
});

describe("story 1.17: the test message", () => {
  const TESTED = { outcome: "accepted", status: 200, step: null, words: null, recipient: "dana@harbourside.example", email: { ...EMAIL_ON, version: 4, working: true, lastAcceptedAt: "2026-12-17T10:05:00.000Z" } };

  test("its route and its deadline, 65 seconds, longer than a mail server's 50 (story 1.18, D-10)", () => {
    assert.equal(EMAIL_TEST_URL, "/api/v1/settings/email/test");
    assert.equal(EMAIL_SEND_TIMEOUT_MS, 65_000);
  });

  test("with no timeoutMs the test waits 65 seconds: unsettled just before, no answer after", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const never = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
    let settled = false;
    const result = sendEmailTest({ accountId: "account-1", version: 4 }, { fetcher: never, loadRules: emailRules, loadHeaders }).then((outcome) => { settled = true; return outcome; });
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(64_999);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, false);
    t.mock.timers.tick(1);
    assert.deepEqual(await result, { kind: "noAnswer" });
  });

  test("a reply of the declared shape is the outcome, as the server answered it; any other 2xx is no answer", () => {
    assert.deepEqual(emailTestOutcome(200, TESTED, TEST_SCHEMA), { kind: "tested", ...TESTED });
    const stopped = { outcome: "unconfirmed", status: null, step: null, words: null, recipient: null, email: null };
    assert.deepEqual(emailTestOutcome(200, stopped, TEST_SCHEMA), { kind: "tested", ...stopped });
    assert.deepEqual(emailTestOutcome(200, { outcome: 1 }, TEST_SCHEMA), { kind: "noAnswer" });
  });

  test("refusals: stale; email off and the limit 'Not sent: ' and their text; the key's own line, the group to be read again", () => {
    assert.deepEqual(emailTestOutcome(409, refusal("settings_changed"), TEST_SCHEMA), { kind: "stale" });
    assert.deepEqual(emailTestOutcome(409, refusal("email_off"), TEST_SCHEMA), { kind: "refused", message: `Not sent: ${REFUSALS.email_off.message}` });
    assert.deepEqual(emailTestOutcome(429, refusal("email_limit"), TEST_SCHEMA), { kind: "refused", message: `Not sent: ${REFUSALS.email_limit.message}` });
    for (const code of ["deployment_key_missing", "deployment_key_mismatch"]) {
      assert.deepEqual(emailTestOutcome(503, refusal(code), TEST_SCHEMA), { kind: "keyRefused", message: `Not sent: ${KEY_LINE}` }, code);
    }
  });

  test("internal_error, an unknown code or a 5xx without one is no answer (build 2's note); signed out, administrator only, account changed", () => {
    assert.deepEqual(emailTestOutcome(500, refusal("internal_error"), TEST_SCHEMA), { kind: "noAnswer" });
    assert.deepEqual(emailTestOutcome(409, { error: { code: "not_a_known_code" } }, TEST_SCHEMA), { kind: "noAnswer" });
    assert.deepEqual(emailTestOutcome(502, null, TEST_SCHEMA), { kind: "noAnswer" });
    assert.deepEqual(emailTestOutcome(401, refusal("not_signed_in"), TEST_SCHEMA), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(emailTestOutcome(403, refusal("administrator_only"), TEST_SCHEMA), { kind: "adminOnly", message: `Not sent: ${REFUSALS.administrator_only.message}` });
    assert.deepEqual(emailTestOutcome(409, refusal("account_changed"), TEST_SCHEMA), { kind: "accountChanged", message: `Not sent: ${REFUSALS.account_changed.message}` });
  });

  test("sent once with the page's account and the group's version, and nothing else; no answer when there is none", async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, TESTED); };
    const outcome = await sendEmailTest({ accountId: "account-1", version: 4 }, { fetcher, loadRules: emailRules, loadHeaders });
    assert.deepEqual(outcome, { kind: "tested", ...TESTED });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, EMAIL_TEST_URL);
    assert.equal(calls[0].init.method, "POST");
    assert.equal(calls[0].init.headers["x-site-survey-design"], "1");
    assert.deepEqual(JSON.parse(calls[0].init.body), { accountId: "account-1", version: 4 });
    assert.deepEqual(await sendEmailTest({ accountId: "account-1", version: 4 }, { fetcher: async () => { throw new TypeError("network"); }, loadRules: emailRules, loadHeaders }), { kind: "noAnswer" });
    let signal;
    const stalled = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    assert.deepEqual(await sendEmailTest({ accountId: "account-1", version: 4 }, { fetcher: stalled, loadRules: emailRules, loadHeaders, timeoutMs: 20 }), { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });

  test("the outcome's line: accepted with the address, refused with its status and the words only when there are some, not confirmed", () => {
    assert.equal(emailTestLine({ outcome: "accepted", status: 200, words: null, recipient: "dana@harbourside.example" }), "The service accepted a test message to dana@harbourside.example. Check that it arrived.");
    assert.equal(emailTestLine({ outcome: "refused", status: 403, words: "The <b>domain</b> is not verified", recipient: "x@harbourside.example" }), "Not sent: the service refused the message (403). The service said: The <b>domain</b> is not verified");
    assert.equal(emailTestLine({ outcome: "refused", status: 422, words: null, recipient: "x@harbourside.example" }), "Not sent: the service refused the message (422).");
    assert.equal(emailTestLine({ outcome: "unconfirmed", status: null, words: null, recipient: null }), "Not known whether the message was sent: the service did not confirm it.");
  });
});

describe("story 1.17: the Email group's wording (wording.md, Settings, Email group)", () => {
  const when = (iso) => `when ${iso}`;

  test("the state: off, not in use yet, working with the time a message was last accepted", () => {
    assert.equal(emailStateLine({ service: "off", working: false, lastAcceptedAt: null }, when), "Email is off.");
    assert.equal(emailStateLine({ service: "resend", working: false, lastAcceptedAt: null }, when), "Email is not in use yet. Send a test message to start using it.");
    assert.equal(emailStateLine({ service: "postmark", working: true, lastAcceptedAt: "T1" }, when), "Email is working. The service last accepted a message on when T1.");
  });

  test("the last failure, with its reason; none without one", () => {
    assert.equal(emailFailureLine(null, when), null);
    assert.equal(emailFailureLine({ at: "T2", failure: { outcome: "refused", status: 401 } }, when), "The last message failed on when T2: the service refused it (401).");
    assert.equal(emailFailureLine({ at: "T2", failure: { outcome: "unconfirmed" } }, when), "The last message failed on when T2: the service did not confirm it.");
    assert.equal(emailFailureLine({ at: "T2", failure: { outcome: "not_prepared" } }, when), "The last message failed on when T2: the service key could not be read.");
  });

  test("the group's labels, hints, field lines, notice and buttons, word for word", () => {
    const T = SETTINGS_MESSAGES.email;
    assert.equal(SETTINGS_MESSAGES.groups.email, "Email");
    assert.equal(T.lead, "Without email, administrators copy invitation and reset links and pass them on. With email, Site Survey Design can send them.");
    assert.equal(T.serviceLabel, "Email service");
    assert.equal(T.senderLabel, "Sender address");
    assert.equal(T.senderHint, "The address messages come from. Your email service must have approved it.");
    assert.equal(T.senderBounds, "Enter the email address messages come from.");
    assert.equal(T.keyLabel, "Service key");
    assert.equal(T.keyHint, "Paste the service's API key. It is stored encrypted and never shown again in full.");
    assert.equal(T.keyKeepHint, "Leave this empty to keep the saved key.");
    assert.equal(T.keyBounds, "Enter a key of 20 to 200 characters with no spaces.");
    assert.equal(T.keyNeeded, "Enter the key for this service.");
    assert.equal(T.deploymentKey, KEY_LINE);
    assert.equal(T.notice, "Your email service can read the messages it carries, reset links included. Choose one your organisation trusts.");
    assert.equal(T.test, "Send a test message");
    assert.equal(T.testing, "Sending…");
    assert.equal(T.testHeld, "Save your changes before sending a test message.");
    assert.equal(T.testStale, "Not sent: these settings were changed by someone else since you opened them.");
    assert.equal(T.testNoAnswer, "Not known whether the message was sent: there was no answer. Check the mailbox before trying again.");
    // Turning email off asks first (D-34).
    assert.equal(T.offHeading, "Turn off email?");
    assert.equal(T.offText, 'The service key and the sender address will be deleted, and "Forgot password" will tell people to ask an administrator. You can set up email again later.');
    assert.equal(T.offConfirm, "Turn off email");
    assert.equal(T.offKeep, SETTINGS_MESSAGES.maps.removeKeep);
  });

  test("the change sentences: the service and the sender in their words, the key saved, replaced or removed", () => {
    // shared/email.ts' EMAIL_SERVICE_NAMES, which the page passes (its text is read here, as it cannot be loaded under `node --test`).
    const source = readFileSync(new URL("../shared/email.ts", import.meta.url), "utf8");
    for (const name of ['off: "Off"', 'resend: "Resend"', 'postmark: "Postmark"']) assert.ok(source.slice(source.indexOf("EMAIL_SERVICE_NAMES:")).split("};")[0].includes(name), name);
    const names = { off: "Off", resend: "Resend", postmark: "Postmark" };
    assert.equal(emailChangeSentence({ setting: "email_service", from: "off", to: "resend" }, names), "Email service changed from Off to Resend.");
    assert.equal(emailChangeSentence({ setting: "email_service", from: "resend", to: "postmark" }, names), "Email service changed from Resend to Postmark.");
    assert.equal(emailChangeSentence({ setting: "email_sender", from: null, to: "survey@harbourside.example" }, names), "Sender address changed from None to survey@harbourside.example.");
    assert.equal(emailChangeSentence({ setting: "email_sender", from: "survey@harbourside.example", to: null }, names), "Sender address changed from survey@harbourside.example to None.");
    for (const change of ["saved", "replaced", "removed"]) assert.equal(emailChangeSentence({ setting: "email_service_key", change }, names), `Service key ${change}.`);
    assert.equal(emailChangeSentence({ setting: "installation_name", from: "a", to: "b" }, names), null);
  });
});

// Story 1.18, spec 6 (D-7, D-8, D-9, D-14, D-15, D-19, D-25; story 1.18's wording.md): the mail server's lines.
// No user name or password appears here but one made up at run time.
describe("story 1.18: a mail server's lines", () => {
  const when = (iso) => `when ${iso}`;
  const PASSWORD_LINE = "this installation's deployment key is missing or does not match, so the password cannot be protected or read. Ask the person who deployed it.";
  const HOSTS = ["selfhost", "cloudflare", null];

  test("the test message: each outcome's line, word for word, on every host but where wording.md tells them apart", () => {
    const said = (result, hostKind) => emailTestLine({ status: null, step: null, words: null, recipient: "dana@harbourside.example", ...result }, { service: "smtp", hostKind });
    for (const [result, text] of [
      [{ outcome: "accepted", status: 250 }, "The mail server accepted a test message to dana@harbourside.example. Check that it arrived."],
      [{ outcome: "refused", status: 550, step: "recipient", words: "no such <b>person</b>" }, "Not sent: the mail server refused the message (550). The server said: no such <b>person</b>"],
      [{ outcome: "refused", status: 554, step: "greeting" }, "Not sent: the mail server refused the message (554)."],
      [{ outcome: "refused", status: 535, step: "sign_in", words: "no" }, "Not sent: the mail server refused the user name or password (535). The server said: no"],
      [{ outcome: "refused", status: 535, step: "sign_in" }, "Not sent: the mail server refused the user name or password (535)."],
      // Only number 535, and only at the sign-in, is about the user name or password; another number there has its
      // own line (the product owner, 2026-12-19).
      [{ outcome: "refused", status: 534, step: "sign_in" }, "Not sent: the mail server refused the sign-in (534)."],
      [{ outcome: "refused", status: 454, step: "sign_in", words: "try later" }, "Not sent: the mail server refused the sign-in (454). The server said: try later"],
      [{ outcome: "refused", status: 535, step: "sender" }, "Not sent: the mail server refused the message (535)."],
      [{ outcome: "sign_in_not_offered" }, "Not sent: the mail server does not accept a user name and password."],
      [{ outcome: "no_secure" }, "Not sent: the mail server does not offer a secure connection."],
      [{ outcome: "not_smtp" }, "Not sent: the server did not answer as a mail server."],
      [{ outcome: "connection_lost" }, "Not sent: the mail server closed the connection before it took the message."],
      [{ outcome: "connection_lost", step: "secure" }, "Not sent: the mail server's connection closed while the secure connection was being set up. Check that the server's name matches its certificate."],
      [{ outcome: "timed_out", step: "connect" }, "Not sent: the mail server could not be reached within 10 seconds."],
      [{ outcome: "timed_out", step: "secure" }, "Not sent: the secure connection to the mail server was not ready within 10 seconds."],
      [{ outcome: "timed_out", step: "reply" }, "Not sent: the mail server did not reply within 30 seconds."],
      [{ outcome: "timed_out", step: "whole" }, "Not sent: the mail server took longer than 50 seconds."],
      [{ outcome: "unconfirmed" }, "Not known whether the message was sent: the mail server did not confirm it."],
    ]) for (const hostKind of HOSTS) assert.equal(said(result, hostKind), text);

    const notReached = "Not sent: the mail server could not be reached. Check its name and port.";
    assert.equal(said({ outcome: "not_reached" }, "selfhost"), `${notReached} If it is on a private network, it needs a deployment setting.`);
    for (const hostKind of ["cloudflare", null]) assert.equal(said({ outcome: "not_reached" }, hostKind), notReached);
    const secureFailed = "Not sent: the secure connection to the mail server failed.";
    for (const hostKind of ["selfhost", null]) assert.equal(said({ outcome: "secure_failed" }, hostKind), `${secureFailed} Look for the reason in the server log.`);
    assert.equal(said({ outcome: "secure_failed" }, "cloudflare"), secureFailed);
  });

  test("the last failure: each reason, word for word", () => {
    const said = (failure) => emailFailureLine({ at: "T2", failure }, when, "smtp");
    for (const [failure, reason] of [
      [{ outcome: "refused", status: 550 }, "the mail server refused it (550)."],
      [{ outcome: "refused", status: 535, signIn: true }, "the mail server refused the user name or password (535)."],
      [{ outcome: "refused", status: 535 }, "the mail server refused it (535)."],
      [{ outcome: "refused", status: 454, signIn: true }, "the mail server refused the sign-in (454)."],
      [{ outcome: "refused", status: 534, signIn: true }, "the mail server refused the sign-in (534)."],
      [{ outcome: "sign_in_not_offered" }, "the mail server does not accept a user name and password."],
      [{ outcome: "not_reached" }, "the mail server could not be reached."],
      [{ outcome: "secure_failed" }, "the secure connection to the mail server failed."],
      [{ outcome: "no_secure" }, "the mail server does not offer a secure connection."],
      [{ outcome: "not_smtp" }, "the server did not answer as a mail server."],
      [{ outcome: "connection_lost" }, "the mail server closed the connection before it took the message."],
      [{ outcome: "connection_lost", step: "secure" }, "the mail server's connection closed while the secure connection was being set up. Check that the server's name matches its certificate."],
      ...["connect", "secure", "reply", "whole"].map((step) => [{ outcome: "timed_out", step }, "the mail server did not reply in time."]),
      [{ outcome: "unconfirmed" }, "the mail server did not confirm it."],
      [{ outcome: "not_prepared" }, "the password could not be read."],
    ]) assert.equal(said(failure), `The last message failed on when T2: ${reason}`);
    assert.equal(emailFailureLine(null, when, "smtp"), null);
    // An unknown service has its state line alone (D-14).
    assert.equal(emailFailureLine({ at: "T2", failure: { outcome: "unconfirmed" } }, when, "unknown"), null);
  });

  test("the state: working, stopped by a refused sign-in, not in use, and a service this version does not know", () => {
    const NOT_IN_USE = "Email is not in use yet. Send a test message to start using it.";
    const refused = (failure) => ({ at: "T2", failure: { outcome: "refused", ...failure } });
    const said = (state) => emailStateLine({ service: "smtp", working: false, lastAcceptedAt: null, lastFailure: null, ...state }, when);
    assert.equal(said({ working: true, lastAcceptedAt: "T1" }), "Email is working. The mail server last accepted a message on when T1.");
    for (const status of [500, 535]) assert.equal(said({ lastFailure: refused({ status, signIn: true }) }), "Email has stopped: the mail server refused the sign-in. Send a test message to start using it again.");
    assert.equal(said({}), NOT_IN_USE);
    assert.equal(said({ lastFailure: refused({ status: 454, signIn: true }) }), NOT_IN_USE);
    assert.equal(said({ lastFailure: refused({ status: 535 }) }), NOT_IN_USE);
    assert.equal(said({ service: "resend", lastFailure: refused({ status: 535, signIn: true }) }), NOT_IN_USE);
    assert.equal(said({ working: true, lastAcceptedAt: "T1", lastFailure: refused({ status: 535, signIn: true }) }), "Email is working. The mail server last accepted a message on when T1.");
    assert.equal(said({ service: "unknown", lastFailure: refused({ status: 535, signIn: true }) }), "Email is off. It was set up with a service this version does not know. Choose a service, or save Off to remove it.");
  });

  test("the note for each host, and both when it is not known (D-15)", () => {
    const self = "A mail server on a private network, or with a certificate from your organisation's own authority, needs a deployment setting. It cannot be turned on here. Ask the person who runs this server.";
    const cloudflare = "This installation runs on Cloudflare, so it cannot reach a mail server on a private network or use port 25.";
    assert.deepEqual(HOSTS.map(emailHostNotes), [[self], [cloudflare], [self, cloudflare]]);
  });

  test("the fields' labels, hints and lines, the notice and the question before Off", () => {
    const T = SETTINGS_MESSAGES.email.smtp;
    assert.equal(T.hostLabel, "Mail server");
    assert.equal(T.hostHint, "The server's name as its certificate gives it, such as mail.example.com.");
    assert.equal(T.hostBounds, "Enter the mail server's name or address, with no port or path.");
    assert.equal(T.encryptionLabel, "Encryption");
    assert.deepEqual(T.encryptionChoices, { tls: "From the start (usually port 465)", starttls: "STARTTLS (usually port 587)" });
    assert.equal(T.portLabel, "Port");
    assert.equal(T.portBounds, "Enter a port from 1 to 65535.");
    assert.equal(T.userLabel, "User name");
    assert.equal(T.userBounds, "Enter the user name for the mail server, of at most 256 characters.");
    assert.equal(T.passwordLabel, "Password");
    assert.equal(T.passwordHint, "It is stored encrypted and never shown again.");
    assert.equal(T.passwordKeepHint, "Leave this empty to keep the saved password.");
    assert.equal(T.passwordBounds, "Enter a password of 8 to 256 characters.");
    assert.equal(T.passwordIsUser, "The password cannot be the same as the user name.");
    assert.equal(T.passwordNeeded, "Enter the password for this server and user name.");
    assert.equal(savedPasswordText("Robin Example", "18 December 2026, 10:00"), "A password is saved, saved by Robin Example on 18 December 2026, 10:00.");
    assert.equal(T.senderHint, "The address messages come from. Your mail server must allow this user to send from it.");
    assert.equal(T.notice, "Whoever runs this mail server can read the messages it carries, reset links included. Use one your organisation trusts.");
    assert.equal(T.offText, "The mail server's details, the password and the sender address will be deleted, and \"Forgot password\" will tell people to ask an administrator. You can set up email again later.");
  });

  test("the change sentences, each value in the words the page passes", () => {
    const names = { off: "Off", smtp: "SMTP server", unknown: "Unknown service" };
    const words = (setting, value) => `[${setting} ${JSON.stringify(value)}]`;
    const said = (change) => emailChangeSentence(change, names, words);
    assert.equal(said({ setting: "email_service", from: "unknown", to: "smtp" }), "Email service changed from Unknown service to SMTP server.");
    assert.equal(said({ setting: "email_smtp_server", from: null, to: { port: 465 } }), 'Mail server changed from [email_smtp_server null] to [email_smtp_server {"port":465}].');
    assert.equal(said({ setting: "email_smtp_encryption", from: "tls", to: "starttls" }), 'Encryption changed from [email_smtp_encryption "tls"] to [email_smtp_encryption "starttls"].');
    assert.equal(said({ setting: "email_smtp_user", from: "a", to: null }), 'User name changed from [email_smtp_user "a"] to [email_smtp_user null].');
    for (const change of ["saved", "replaced", "removed"]) assert.equal(said({ setting: "email_smtp_password", change }), `Password ${change}.`);
  });

  test("either deployment key refusal speaks of the password for the service saved to, and for the saved service at a test", async () => {
    for (const code of ["deployment_key_missing", "deployment_key_mismatch"]) {
      const fetcher = async () => reply(503, refusal(code));
      const save = (service) => sendSettingsSave("email", { accountId: "account-1", version: 1, service }, { fetcher, loadRules: emailRules, loadHeaders });
      assert.deepEqual(await save("smtp"), { kind: "refused", message: `Not saved: ${PASSWORD_LINE}` }, code);
      assert.deepEqual(await save("resend"), { kind: "refused", message: `Not saved: ${KEY_LINE}` }, code);
      const sent = (service) => sendEmailTest({ accountId: "account-1", version: 1 }, { service, fetcher, loadRules: emailRules, loadHeaders });
      assert.deepEqual(await sent("smtp"), { kind: "keyRefused", message: `Not sent: ${PASSWORD_LINE}` }, code);
      assert.deepEqual(await sent("postmark"), { kind: "keyRefused", message: `Not sent: ${KEY_LINE}` }, code);
    }
  });

  test("a made-up password is sent in the body once and answered nowhere", async () => {
    const password = `fake${randomBytes(18).toString("hex")}`;
    const calls = [];
    const fetcher = async (url, init) => { calls.push(init); return reply(400, refusal("invalid_input", { field: "password" })); };
    const outcome = await sendSettingsSave("email", { accountId: "account-1", version: 1, service: "smtp", password }, { fetcher, loadRules: emailRules, loadHeaders });
    assert.deepEqual(outcome, { kind: "invalid", field: "password" });
    assert.equal(calls.length === 1 && JSON.parse(calls[0].body).password === password, true);
  });
});

// Story 1.19, build 11 (D-17, D-20; story 1.19's wording.md, "Settings, Agent access"): the Agent access group's
// save and wording. No token appears here.
describe("story 1.19: the Agent access group's save", () => {
  const AGENT_ACCESS = { version: 3, enabled: true, maxDays: 30, apiAddress: "https://survey.example.com/api/v1/", mcpAddress: null };
  const CHANGES = [{ setting: "agent_access", from: false, to: true }, { setting: "agent_access_max_days", from: 365, to: 30 }];
  const SAVED_BODY = { agentAccess: AGENT_ACCESS, changes: CHANGES, shortened: 2, expired: 1 };
  const SCHEMA = saveSchema("agentAccess");
  const rules = async () => ({ settingsAgentAccessReply: SCHEMA });

  test("its route, its fields as the save names them, and its key in the read's and the save's reply", () => {
    assert.equal(SAVE_URLS.agentAccess, "/api/v1/settings/agent-access");
    assert.deepEqual(GROUP_FIELDS.agentAccess, ["enabled", "maxDays"]);
    assert.equal(GROUP_REPLY_KEYS.agentAccess, "agentAccess");
  });

  test("saved, with the group as stored, its changes and the two counts, which no other group's outcome has", () => {
    assert.deepEqual(saveOutcome("agentAccess", 200, SAVED_BODY, SCHEMA), { kind: "saved", group: AGENT_ACCESS, changes: CHANGES, shortened: 2, expired: 1 });
    assert.deepEqual(Object.keys(saveOutcome("signIn", 200, { ...SAVED.signIn, shortened: 2, expired: 1 }, SCHEMAS.signIn)).sort(), ["changes", "group", "kind"]);
  });

  test("stale, no answer, signed out, administrator only and account changed, as for the other groups", () => {
    assert.deepEqual(saveOutcome("agentAccess", 409, refusal("settings_changed"), SCHEMA), { kind: "stale" });
    assert.deepEqual(saveOutcome("agentAccess", 200, { changes: [] }, SCHEMA), { kind: "noAnswer" });
    assert.deepEqual(saveOutcome("agentAccess", 500, refusal("internal_error"), SCHEMA), { kind: "noAnswer" });
    assert.deepEqual(saveOutcome("agentAccess", 401, refusal("not_signed_in"), SCHEMA), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(saveOutcome("agentAccess", 403, refusal("administrator_only"), SCHEMA), { kind: "adminOnly", message: `Not saved: ${REFUSALS.administrator_only.message}` });
    assert.deepEqual(saveOutcome("agentAccess", 409, refusal("account_changed"), SCHEMA), { kind: "accountChanged", message: `Not saved: ${REFUSALS.account_changed.message}` });
  });

  test("invalid_input on one of its fields names that field; on another group's it is refused, and no other group takes its fields", () => {
    for (const field of ["enabled", "maxDays"]) {
      assert.deepEqual(saveOutcome("agentAccess", 400, refusal("invalid_input", { field }), SCHEMA), { kind: "invalid", field }, field);
      for (const group of [...GROUPS, "email"]) assert.equal(GROUP_FIELDS[group].includes(field), false, `${group} ${field}`);
    }
    assert.deepEqual(
      saveOutcome("agentAccess", 400, refusal("invalid_input", { field: "invitationDays" }), SCHEMA),
      { kind: "refused", message: `Not saved: ${REFUSALS.invalid_input.message}` },
    );
  });

  test("agent_access_needs_https is 'Not saved: ' and its own text", () => {
    assert.deepEqual(saveOutcome("agentAccess", 409, refusal("agent_access_needs_https"), SCHEMA), { kind: "refused", message: `Not saved: ${REFUSALS.agent_access_needs_https.message}` });
    assert.equal(REFUSALS.agent_access_needs_https.message, "Agent access needs a public address that starts with https://. Change the public address first. Nothing was changed.");
  });

  test("sent once, to its own route, with the app's header, checked against its own reply schema", async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, SAVED_BODY); };
    const input = { accountId: "account-1", version: 2, enabled: true, maxDays: 30 };
    const outcome = await sendSettingsSave("agentAccess", input, { fetcher, loadRules: rules, loadHeaders });
    assert.deepEqual(outcome, { kind: "saved", group: AGENT_ACCESS, changes: CHANGES, shortened: 2, expired: 1 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/api/v1/settings/agent-access");
    assert.equal(calls[0].init.headers["x-site-survey-design"], "1");
    assert.deepEqual(JSON.parse(calls[0].init.body), input);
  });
});

describe("story 1.19: the Agent access group's wording (wording.md, Settings, Agent access)", () => {
  test("the group's labels, choices, hints, field line, addresses and Copy, word for word", () => {
    const T = SETTINGS_MESSAGES.agentAccess;
    assert.equal(SETTINGS_MESSAGES.groups.agentAccess, "Agent access");
    assert.equal(T.enabledLabel, "Let people create access tokens for AI agents");
    assert.equal(T.on, "On");
    assert.equal(T.off, "Off");
    assert.equal(T.enabledHint, "Agents act for the person who made the token and can never do more than that person. On a private network, only agents running inside it can connect.");
    assert.equal(T.maxDaysLabel, "Longest lifetime of a token, in days");
    assert.equal(T.maxDaysHint, "From 1 to 365.");
    assert.equal(T.maxDaysBounds, "Enter a whole number of days from 1 to 365.");
    assert.equal(T.apiAddress, "API address");
    assert.equal(T.mcpAddress, "MCP endpoint address");
    assert.equal(T.copyAddress, "Copy address");
    assert.equal(T.copied, "Copied.");
    assert.equal(T.copyFailed, "Could not copy. Select the address and copy it yourself.");
  });

  test("the two questions, their texts and their buttons, word for word", () => {
    const T = SETTINGS_MESSAGES.agentAccess;
    assert.equal(T.offHeading, "Turn off agent access?");
    assert.equal(T.offText, "Every token stops working at once. Tokens are kept: turning it on again brings back those that have not expired or been revoked.");
    assert.equal(T.offConfirm, "Turn off agent access");
    assert.equal(T.offKeep, "Keep it on");
    assert.equal(T.lowerHeading("30 days"), "Shorten the longest lifetime to 30 days?");
    assert.equal(T.lowerText, "Tokens that would last longer are shortened, counted from the day they were made. Those already older stop working now. Raising it again does not bring back the time.");
    assert.equal(T.lowerConfirm, "Shorten it");
    assert.equal(T.lowerKeep("365 days"), "Keep 365 days");
  });

  test("the change sentences, each value in the words the page passes; none for another setting", () => {
    const words = (setting, value) => `[${setting} ${value}]`;
    assert.equal(agentAccessChangeSentence({ setting: "agent_access", from: false, to: true }, words), "Agent access changed from [agent_access false] to [agent_access true].");
    assert.equal(
      agentAccessChangeSentence({ setting: "agent_access_max_days", from: 365, to: 1 }, words),
      "Longest lifetime changed from [agent_access_max_days 365] to [agent_access_max_days 1].",
    );
    assert.equal(agentAccessChangeSentence({ setting: "invitation_days", from: 7, to: 1 }, words), null);
  });

  test("the counts: expire sooner first, then expired, each only above zero, singular for one", () => {
    assert.deepEqual(agentAccessCountSentences({ shortened: 0, expired: 0 }), []);
    assert.deepEqual(agentAccessCountSentences({ shortened: 1, expired: 0 }), ["1 token now expires sooner."]);
    assert.deepEqual(agentAccessCountSentences({ shortened: 0, expired: 1 }), ["1 token expired."]);
    assert.deepEqual(agentAccessCountSentences({ shortened: 2, expired: 3 }), ["2 tokens now expire sooner.", "3 tokens expired."]);
    // A save of another group has no counts.
    assert.deepEqual(agentAccessCountSentences({}), []);
  });
});
