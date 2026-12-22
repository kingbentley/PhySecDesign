// The settings' shared rules (story 1.15, spec 1; D-1, D-4, D-5, D-6, D-9, D-13): the setting names,
// the defaults (imported from the constants they replace, never copied), the bounds, the unit
// conversion and its display, the public address's normalisation and its loose and strict rules, the
// read's reply schema and the words for values. Every name, address and key is made up for the test.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { describe, it } from "node:test";

// shared/settings.ts imports its neighbours without an extension, as the bundler and workerd resolve
// them, so a relative import that is not found is resolved to the same path with `.ts` (the hook
// activity-describe.test.mjs uses).
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const settings = await import("../shared/settings.ts");
const { REFUSALS } = await import("../shared/refusal.ts");
const { IDLE_LIMIT_MS } = await import("../shared/signin.ts");
const { INVITATION_TTL_MS } = await import("../shared/invitation.ts");
const { ACCESS_TOKEN_DAYS_MAX, ACCESS_TOKEN_DAYS_MIN, accessTokenMaxDaysField } = await import("../shared/accessTokens.ts");
const { SETTINGS_MESSAGES, agentAccessChangeSentence } = await import("../src/admin/settingsClient.js");
const {
  DEFAULT_INVITATION_DAYS,
  DEFAULT_SESSION_IDLE_MINUTES,
  DEFAULT_STANDARD_USERS_CREATE,
  durationWords,
  invitationDaysField,
  invitationDaysWords,
  isLoopbackHost,
  isStrictPublicAddress,
  largestUnit,
  mapsKeyField,
  normalisePublicAddress,
  publicAddressInputField,
  publicAddressValue,
  SECRET_SETTING_LABELS,
  SECRET_SETTING_NAMES,
  secretAssociatedData,
  sessionIdleMinutesField,
  settingChangeReply,
  SETTING_LABELS,
  SETTING_NAMES,
  settingValueWords,
  settingsAgentAccessInput,
  settingsReadReply,
  settingsSignInInput,
  standardUsersCreateField,
  toMinutes,
} = settings;

const SOURCE = readFileSync(new URL("../shared/settings.ts", import.meta.url), "utf8");

describe("the setting names (D-1, D-9)", () => {
  it("are the thirteen values (story 1.16's D-11 adds require_two_step, story 1.17's D-15 the email service and sender, story 1.18 the mail server's, story 1.19 agent access and the longest token lifetime) and the three secrets", () => {
    assert.deepEqual([...SETTING_NAMES], ["installation_name", "public_address", "session_idle_minutes", "invitation_days", "standard_users_create", "require_two_step", "email_service", "email_sender", "email_smtp_server", "email_smtp_encryption", "email_smtp_user", "agent_access", "agent_access_max_days"]);
    assert.deepEqual([...SECRET_SETTING_NAMES], ["google_maps_key", "email_service_key", "email_smtp_password"]);
    assert.deepEqual(SECRET_SETTING_LABELS, { google_maps_key: "Google Maps key", email_service_key: "Email service key", email_smtp_password: "Mail server password" });
    assert.equal(secretAssociatedData("google_maps_key"), "settings:google_maps_key");
    assert.equal(secretAssociatedData("email_service_key", "resend"), "settings:email_service_key:resend");
    assert.equal(secretAssociatedData("email_service_key", "postmark"), "settings:email_service_key:postmark");
  });

  it("each have wording.md's label", () => {
    assert.deepEqual(SETTING_LABELS, {
      installation_name: "Installation name",
      public_address: "Public address",
      session_idle_minutes: "Session period",
      invitation_days: "Invitation life",
      standard_users_create: "Project creation by standard users",
      require_two_step: "Two-step verification for everyone",
      email_service: "Email service",
      email_sender: "Sender address",
      email_smtp_server: "Mail server",
      email_smtp_encryption: "Mail server encryption",
      email_smtp_user: "Mail server user name",
      agent_access: "Agent access",
      agent_access_max_days: "Longest token lifetime",
    });
  });
});

describe("the defaults (D-1)", () => {
  it("equal today's constants: 1,440 minutes, 7 days, creation off", () => {
    assert.equal(DEFAULT_SESSION_IDLE_MINUTES, IDLE_LIMIT_MS / 60_000);
    assert.equal(DEFAULT_INVITATION_DAYS, INVITATION_TTL_MS / 86_400_000);
    assert.equal(DEFAULT_SESSION_IDLE_MINUTES, 1440);
    assert.equal(DEFAULT_INVITATION_DAYS, 7);
    assert.equal(DEFAULT_STANDARD_USERS_CREATE, false);
  });

  it("are computed from the imported constants, not copied as numbers", () => {
    assert.match(SOURCE, /DEFAULT_SESSION_IDLE_MINUTES\s*=\s*IDLE_LIMIT_MS\s*\/\s*60_000/);
    assert.match(SOURCE, /DEFAULT_INVITATION_DAYS\s*=\s*INVITATION_TTL_MS\s*\/\s*86_400_000/);
    assert.match(SOURCE, /import \{[^}]*\bIDLE_LIMIT_MS\b[^}]*\} from "\.\/signin"/);
    assert.match(SOURCE, /import \{[^}]*\bINVITATION_TTL_MS\b[^}]*\} from "\.\/invitation"/);
  });
});

describe("units (D-5)", () => {
  it("converts a whole number of a unit to minutes", () => {
    assert.equal(toMinutes(1, "days"), 1440);
    assert.equal(toMinutes(8, "hours"), 480);
    assert.equal(toMinutes(15, "minutes"), 15);
    assert.equal(toMinutes(30, "days"), 43_200);
  });

  it("answers null for a number that is not a whole number above 0, or an unknown unit", () => {
    assert.equal(toMinutes(1.5, "hours"), null);
    assert.equal(toMinutes(0, "minutes"), null);
    assert.equal(toMinutes(-1, "minutes"), null);
    assert.equal(toMinutes(Number.NaN, "days"), null);
    assert.equal(toMinutes(1e400, "days"), null);
    assert.equal(toMinutes(Number.MAX_SAFE_INTEGER, "days"), null);
    assert.equal(toMinutes("2", "days"), null);
    assert.equal(toMinutes(2, "weeks"), null);
  });

  it("shows a stored period in the largest unit that divides it exactly", () => {
    assert.deepEqual(largestUnit(90), { n: 90, unit: "minutes" });
    assert.deepEqual(largestUnit(1440), { n: 1, unit: "days" });
    assert.deepEqual(largestUnit(43_200), { n: 30, unit: "days" });
    assert.deepEqual(largestUnit(480), { n: 8, unit: "hours" });
    assert.deepEqual(largestUnit(15), { n: 15, unit: "minutes" });
  });
});

describe("the words for values (wording.md ‹duration›)", () => {
  it("words a duration in its largest unit, singular for 1, en-GB grouping from 1,000", () => {
    assert.equal(durationWords(1440), "1 day");
    assert.equal(durationWords(43_200), "30 days");
    assert.equal(durationWords(480), "8 hours");
    assert.equal(durationWords(60), "1 hour");
    assert.equal(durationWords(90), "90 minutes");
    assert.equal(durationWords(1), "1 minute");
    assert.equal(durationWords(1439), "1,439 minutes");
  });

  it("words an invitation life in days, \"1 day\" for 1", () => {
    assert.equal(invitationDaysWords(1), "1 day");
    assert.equal(invitationDaysWords(7), "7 days");
  });

  it("words each setting's value", () => {
    assert.equal(settingValueWords("installation_name", "Acme Security"), "Acme Security");
    assert.equal(settingValueWords("public_address", "https://survey.example.test"), "https://survey.example.test");
    assert.equal(settingValueWords("session_idle_minutes", 480), "8 hours");
    assert.equal(settingValueWords("invitation_days", 1), "1 day");
    assert.equal(settingValueWords("standard_users_create", true), "Allowed");
    assert.equal(settingValueWords("standard_users_create", false), "Not allowed");
    assert.equal(settingValueWords("require_two_step", true), "Required");
    assert.equal(settingValueWords("require_two_step", false), "Not required");
    // Story 1.17 (its wording.md, Activity): off and no sender read "Off" and "None".
    assert.equal(settingValueWords("email_service", "off"), "Off");
    assert.equal(settingValueWords("email_service", "resend"), "Resend");
    assert.equal(settingValueWords("email_service", "postmark"), "Postmark");
    assert.equal(settingValueWords("email_sender", "survey@acme.test"), "survey@acme.test");
    assert.equal(settingValueWords("email_sender", null), "None");
    // Story 1.18 (its wording.md, Activity).
    assert.equal(settingValueWords("email_service", "smtp"), "SMTP server");
    assert.equal(settingValueWords("email_service", "unknown"), "Unknown service");
    assert.equal(settingValueWords("email_smtp_server", { host: "mail.example.test", port: 465 }), "mail.example.test, port 465");
    assert.equal(settingValueWords("email_smtp_encryption", "tls"), "From the start");
    assert.equal(settingValueWords("email_smtp_encryption", "starttls"), "STARTTLS");
    assert.equal(settingValueWords("email_smtp_user", "mailer"), "mailer");
    for (const setting of ["email_smtp_server", "email_smtp_encryption", "email_smtp_user"]) assert.equal(settingValueWords(setting, null), "None");
    // Story 1.19 (its wording.md, Change sentences).
    assert.equal(settingValueWords("agent_access", true), "On");
    assert.equal(settingValueWords("agent_access", false), "Off");
    assert.equal(settingValueWords("agent_access_max_days", 1), "1 day");
    assert.equal(settingValueWords("agent_access_max_days", 365), "365 days");
  });
});

describe("the bounds (D-5, D-6, D-9, D-13)", () => {
  const ok = (schema, value) => schema.safeParse(value).success;

  it("accept a session period from 15 to 43,200 whole minutes", () => {
    assert.equal(ok(sessionIdleMinutesField, 14), false);
    assert.equal(ok(sessionIdleMinutesField, 15), true);
    assert.equal(ok(sessionIdleMinutesField, 43_200), true);
    assert.equal(ok(sessionIdleMinutesField, 43_201), false);
    assert.equal(ok(sessionIdleMinutesField, 90.5), false);
    assert.equal(ok(sessionIdleMinutesField, "90"), false);
  });

  it("accept an invitation life from 1 to 30 whole days", () => {
    assert.equal(ok(invitationDaysField, 0), false);
    assert.equal(ok(invitationDaysField, 1), true);
    assert.equal(ok(invitationDaysField, 30), true);
    assert.equal(ok(invitationDaysField, 31), false);
    assert.equal(ok(invitationDaysField, 1.5), false);
  });

  it("accept project creation as true or false only", () => {
    assert.equal(ok(standardUsersCreateField, true), true);
    assert.equal(ok(standardUsersCreateField, false), true);
    assert.equal(ok(standardUsersCreateField, 1), false);
  });

  it("accept a key of 20 to 200 visible ASCII characters with no spaces, after trimming", () => {
    // Generated shapes, not keys.
    const key = (length) => "k".repeat(length);
    assert.equal(ok(mapsKeyField, key(19)), false);
    assert.equal(ok(mapsKeyField, key(20)), true);
    assert.equal(ok(mapsKeyField, key(200)), true);
    assert.equal(ok(mapsKeyField, key(201)), false);
    assert.equal(ok(mapsKeyField, `${key(10)} ${key(10)}`), false);
    assert.equal(ok(mapsKeyField, `${key(19)}é`), false);
    assert.equal(mapsKeyField.parse(`  ${key(20)}\n`), key(20));
  });
});

describe("the public address (D-4)", () => {
  it("is normalised to its origin: case, a default port, one trailing slash and an international name", () => {
    assert.equal(normalisePublicAddress(" HTTPS://Survey.Example.test:443/ "), "https://survey.example.test");
    assert.equal(normalisePublicAddress("http://localhost:80"), "http://localhost");
    assert.equal(normalisePublicAddress("https://bücher.example"), "https://xn--bcher-kva.example");
    assert.equal(normalisePublicAddress("https://survey.example.test:8443"), "https://survey.example.test:8443");
  });

  it("is not an origin with a path, query, fragment, user, another scheme or no host", () => {
    for (const text of [
      "https://a.test/path",
      "https://a.test//",
      "https://a.test/.",
      "https://a.test?",
      "https://a.test/?q=1",
      "https://a.test#top",
      "https://user@a.test",
      "https://user:pass@a.test",
      "https:a.test",
      "ftp://a.test",
      "a.test",
      "",
      "https://",
      `https://${"a".repeat(2040)}.test`,
    ]) {
      assert.equal(normalisePublicAddress(text), null, text);
    }
  });

  it("the route's loose rule takes any http: or https: origin after normalising", () => {
    assert.equal(publicAddressInputField.parse(" HTTPS://Survey.Example.test/ "), "https://survey.example.test");
    assert.equal(publicAddressInputField.parse("http://intranet.example.test"), "http://intranet.example.test");
    assert.equal(publicAddressInputField.safeParse("https://a.test/path").success, false);
    assert.equal(publicAddressValue.safeParse("http://intranet.example.test").success, true);
    assert.equal(publicAddressValue.safeParse("https://a.test/").success, false);
  });

  it("the strict rule takes https:, or http: on a loopback host only", () => {
    assert.equal(isStrictPublicAddress("https://survey.example.test"), true);
    assert.equal(isStrictPublicAddress("http://intranet.example.test"), false);
    for (const address of ["http://localhost", "http://localhost:8787", "http://app.localhost", "http://127.0.0.1:5173", "http://[::1]:8080"]) {
      assert.equal(isStrictPublicAddress(address), true, address);
    }
    assert.equal(isLoopbackHost("localhost.example.test"), false);
    assert.equal(isLoopbackHost("127.0.0.2"), false);
  });
});

describe("the read's reply schema (D-2, D-10)", () => {
  const reply = {
    installation: { version: 1, installationName: "Acme Security", publicAddress: "https://survey.example.test" },
    // Story 1.16 (spec 1, D-2): the Sign-in group answers requireTwoStep.
    signIn: { version: 1, sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false, requireTwoStep: false },
    maps: { version: 1, googleMapsKey: null },
    // Story 1.17 (spec 1, D-11): the read's fourth group.
    email: { version: 1, service: "off", sender: null, key: null, smtp: null, password: null, working: false, lastAcceptedAt: null, lastFailure: null },
    // Story 1.19 (build 2, D-20): agent access, with the addresses to give to an agent.
    agentAccess: { version: 1, enabled: false, maxDays: 365, apiAddress: "https://survey.example.test/api/v1/", mcpAddress: null },
    // Story 1.18 (D-15): the host's kind.
    host: "cloudflare",
  };

  it("takes each group's values and version, and a secret as null or its last 4 characters, who saved it and when", () => {
    assert.equal(settingsReadReply.safeParse(reply).success, true);
    const saved = { ...reply, maps: { version: 2, googleMapsKey: { last4: "Ab3~", savedAt: "2026-12-10T09:00:00.000Z", savedByName: "Dana Admin" } } };
    assert.equal(settingsReadReply.safeParse(saved).success, true);
  });

  it("takes the host's kind as one of two words or null (story 1.18, D-15)", () => {
    const taken = (kind) => settingsReadReply.safeParse(Object.assign({}, reply, Object.fromEntries([["host", kind]]))).success;
    for (const kind of ["cloudflare", "selfhost", null]) assert.equal(taken(kind), true, String(kind));
    for (const kind of ["", "docker", undefined]) assert.equal(taken(kind), false, String(kind));
  });

  it("refuses a key, a ciphertext or anything else beside a secret's state", () => {
    const withKey = { ...reply, maps: { version: 1, googleMapsKey: { last4: "Ab3~", savedAt: "2026-12-10T09:00:00.000Z", savedByName: "Dana Admin", ciphertext: "v1.x.y" } } };
    assert.equal(settingsReadReply.safeParse(withKey).success, false);
    assert.equal(settingsReadReply.safeParse({ ...reply, maps: { ...reply.maps, key: "k".repeat(39) } }).success, false);
    assert.equal(settingsReadReply.safeParse({ ...reply, maps: { version: 1, googleMapsKey: { last4: "Ab3", savedAt: "2026-12-10T09:00:00.000Z", savedByName: "D" } } }).success, false);
  });

  it("refuses a version below 1 and a value out of bounds", () => {
    assert.equal(settingsReadReply.safeParse({ ...reply, signIn: { ...reply.signIn, version: 0 } }).success, false);
    assert.equal(settingsReadReply.safeParse({ ...reply, signIn: { ...reply.signIn, sessionIdleMinutes: 14 } }).success, false);
  });
});

describe("two-step verification for everyone in the Sign-in save (story 1.16, spec 2; D-2, D-11)", () => {
  it("is optional in the input, true or false only", () => {
    const input = { accountId: "00000000-0000-4000-8000-000000000001", version: 1, sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false };
    assert.equal(settingsSignInInput.safeParse(input).success, true);
    for (const requireTwoStep of [true, false]) assert.equal(settingsSignInInput.safeParse({ ...input, requireTwoStep }).success, true);
    for (const requireTwoStep of [1, "true", null]) assert.equal(settingsSignInInput.safeParse({ ...input, requireTwoStep }).success, false);
  });

  it("is answered as a change from and to true or false", () => {
    assert.equal(settingChangeReply.safeParse({ setting: "require_two_step", from: false, to: true }).success, true);
    assert.equal(settingChangeReply.safeParse({ setting: "require_two_step", from: 0, to: 1 }).success, false);
  });
});

describe("the Agent access group's rules and the page's words for them (story 1.19, build 11; D-17)", () => {
  it("the longest lifetime is a whole number of days within the bounds the page's hint and field line name", () => {
    for (const days of [ACCESS_TOKEN_DAYS_MIN, 30, ACCESS_TOKEN_DAYS_MAX]) assert.equal(accessTokenMaxDaysField.safeParse(days).success, true, String(days));
    for (const days of [ACCESS_TOKEN_DAYS_MIN - 1, ACCESS_TOKEN_DAYS_MAX + 1, 1.5, "30", NaN]) assert.equal(accessTokenMaxDaysField.safeParse(days).success, false, String(days));
    const T = SETTINGS_MESSAGES.agentAccess;
    assert.equal(T.maxDaysHint, `From ${ACCESS_TOKEN_DAYS_MIN} to ${ACCESS_TOKEN_DAYS_MAX}.`);
    assert.equal(T.maxDaysBounds, `Enter a whole number of days from ${ACCESS_TOKEN_DAYS_MIN} to ${ACCESS_TOKEN_DAYS_MAX}.`);
  });

  it("the save takes both values, as the page sends them, and nothing else", () => {
    const input = { accountId: "00000000-0000-4000-8000-000000000001", version: 1, enabled: true, maxDays: 30 };
    assert.equal(settingsAgentAccessInput.safeParse(input).success, true);
    assert.equal(settingsAgentAccessInput.safeParse({ ...input, apiAddress: "https://survey.example.test/api/v1/" }).success, false);
    for (const field of ["enabled", "maxDays"]) assert.equal(settingsAgentAccessInput.safeParse({ ...input, [field]: undefined }).success, false, field);
  });

  it("the page's change sentences read in the settings' own words, singular for one day", () => {
    assert.equal(agentAccessChangeSentence({ setting: "agent_access", from: true, to: false }, settingValueWords), "Agent access changed from On to Off.");
    assert.equal(agentAccessChangeSentence({ setting: "agent_access_max_days", from: 365, to: 1 }, settingValueWords), "Longest lifetime changed from 365 days to 1 day.");
  });
});

describe("the settings_changed refusal (D-12)", () => {
  it("is 409 with wording.md's text", () => {
    assert.deepEqual(REFUSALS.settings_changed, {
      status: 409,
      message: "These settings were changed by someone else since you opened them. Reload to see them. Nothing was changed.",
    });
  });
});
