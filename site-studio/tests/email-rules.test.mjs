// The Email group's shared rules (story 1.17, spec 1; D-1, D-2, D-3, D-11, D-13, D-14): the services
// and their names, the sender's and the key's rules, the save's input, the group as answered and the
// new refusal's text. Every address is an example domain's and every key a generated shape.
import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";

// The shared modules import their neighbours without an extension (as settings-rules.test.mjs says).
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const email = await import("../shared/email.ts");
const settings = await import("../shared/settings.ts");
const { emailField } = await import("../shared/setup.ts");
const { REFUSALS } = await import("../shared/refusal.ts");
const { ROUTES } = await import("../shared/routes.ts");

const ok = (schema, value) => schema.safeParse(value).success;
/** The first field a schema refuses, as the router names it. */
const field = (schema, value) => schema.safeParse(value).error?.issues[0]?.path.join(".");
const shape = (length) => "k".repeat(length);

describe("the services (D-1)", () => {
  it("are Resend and Postmark, with Off as the third choice, each with wording.md's name", () => {
    assert.deepEqual([...email.EMAIL_SERVICES], ["resend", "postmark"]);
    assert.deepEqual(email.EMAIL_SERVICE_NAMES, { off: "Off", resend: "Resend", postmark: "Postmark" });
    for (const service of ["off", "resend", "postmark"]) assert.equal(ok(email.emailServiceField, service), true, service);
    for (const service of ["", "Resend", "smtp", "https://mail.example.test", null]) assert.equal(ok(email.emailServiceField, service), false, String(service));
  });
});

describe("the sender's rule", () => {
  it("is set-up's email field itself: trimmed, lower-cased, checked lightly", () => {
    assert.equal(email.emailSenderField, emailField);
    assert.equal(email.emailSenderField.parse("  Survey@Acme.Test "), "survey@acme.test");
    for (const sender of ["", "survey", "survey@", "a b@acme.test", "survey@acme.test\r\nbcc: x@acme.test", `${"s".repeat(250)}@acme.test`]) {
      assert.equal(ok(email.emailSenderField, sender), false);
    }
  });
});

describe("the key's rule (D-2)", () => {
  it("takes 20 to 200 visible ASCII characters after trimming", () => {
    assert.equal(ok(email.emailServiceKeyField, shape(19)), false);
    assert.equal(ok(email.emailServiceKeyField, shape(20)), true);
    assert.equal(ok(email.emailServiceKeyField, shape(200)), true);
    assert.equal(ok(email.emailServiceKeyField, shape(201)), false);
    assert.equal(email.emailServiceKeyField.parse(`  ${shape(20)}\r\n`), shape(20));
  });

  it("refuses a space, a line break, a tab, a control character and a character outside ASCII inside it", () => {
    for (const inside of [" ", "\n", "\r\n", "\t", "\u0000", "\u007f", "é", " "]) {
      assert.equal(ok(email.emailServiceKeyField, `${shape(15)}${inside}${shape(15)}`), false, JSON.stringify(inside));
    }
  });
});

describe("the save's input (D-13)", () => {
  const base = { accountId: "00000000-0000-4000-8000-000000000001", version: 1 };
  const on = { ...base, service: "resend", sender: "survey@acme.test" };

  it("is off alone, or a service with its sender and, when one is given, a key", () => {
    assert.equal(ok(settings.settingsEmailInput, { ...base, service: "off" }), true);
    assert.equal(ok(settings.settingsEmailInput, on), true);
    assert.equal(ok(settings.settingsEmailInput, { ...on, key: shape(20) }), true);
    assert.equal(Object.hasOwn(settings.settingsEmailInput.parse(on), "key"), false);
  });

  it("names the field at fault: a missing sender, a bad key, and a sender or key sent with off", () => {
    assert.equal(field(settings.settingsEmailInput, { ...base, service: "postmark" }), "sender");
    assert.equal(field(settings.settingsEmailInput, { ...on, sender: "survey" }), "sender");
    assert.equal(field(settings.settingsEmailInput, { ...on, key: shape(19) }), "key");
    assert.equal(field(settings.settingsEmailInput, { ...on, key: null }), "key");
    assert.equal(field(settings.settingsEmailInput, { ...base, service: "off", sender: "survey@acme.test" }), "sender");
    assert.equal(field(settings.settingsEmailInput, { ...base, service: "off", key: shape(20) }), "key");
    assert.equal(field(settings.settingsEmailInput, { ...on, service: "smtp" }), "service");
    assert.equal(field(settings.settingsEmailInput, { ...on, version: 0 }), "version");
    // No address is ever entered (D-1, D-2): an extra field is refused.
    assert.equal(ok(settings.settingsEmailInput, { ...on, address: "https://mail.example.test" }), false);
  });
});

describe("the group as answered (D-3, D-11)", () => {
  const state = { last4: "Ab3~", savedAt: "2026-12-17T09:00:00.000Z", savedByName: "Dana Admin" };
  const on = { version: 2, service: "resend", sender: "survey@acme.test", key: state, working: true, lastAcceptedAt: state.savedAt, lastFailure: null };
  const off = { version: 1, service: "off", sender: null, key: null, working: false, lastAcceptedAt: null, lastFailure: null };

  it("takes the version, service, sender, key state, working, the last acceptance and the last failure, and nothing more", () => {
    assert.equal(ok(settings.emailGroupReply, on), true);
    assert.equal(ok(settings.emailGroupReply, off), true);
    assert.equal(ok(settings.emailGroupReply, { ...on, key: { ...state, ciphertext: "v1.x.y" } }), false);
    assert.equal(ok(settings.emailGroupReply, { ...on, words: "the service's own" }), false);
  });

  it("takes a last failure as one of D-3's outcomes, the refused one with its status, and never the service's words", () => {
    const failed = (failure) => ok(settings.emailGroupReply, { ...on, lastFailure: { at: state.savedAt, failure } });
    assert.equal(failed({ outcome: "refused", status: 403 }), true);
    assert.equal(failed({ outcome: "unconfirmed" }), true);
    assert.equal(failed({ outcome: "not_prepared" }), true);
    assert.equal(failed({ outcome: "refused" }), false);
    assert.equal(failed({ outcome: "accepted" }), false);
    assert.equal(failed({ outcome: "refused", status: 403, words: "x" }), false);
  });

  it("is answered by the save with at most three changes: the service, the sender and the key", () => {
    const changes = [
      { setting: "email_service", from: "off", to: "resend" },
      { setting: "email_sender", from: null, to: "survey@acme.test" },
      { setting: "email_service_key", change: "saved" },
    ];
    assert.equal(ok(settings.settingsEmailReply, { email: on, changes }), true);
    assert.equal(ok(settings.settingsEmailReply, { email: on, changes: [...changes, changes[0]] }), false);
  });
});

describe("the words and the refusal (wording.md)", () => {
  it("has email_needs_https, 409, word for word", () => {
    assert.deepEqual(REFUSALS.email_needs_https, {
      status: 409,
      message: "Email needs a public address that starts with https://. Change the public address first. Nothing was changed.",
    });
  });

  it("has the route's summary, word for word", () => {
    assert.equal(
      ROUTES.settingsEmail.summary,
      "Saves the email service, its sender address and key, or turns email off, given the group's version; stores the key encrypted and answers only its last 4 characters and what changed.",
    );
  });
});
