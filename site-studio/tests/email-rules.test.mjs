// The Email group's shared rules (story 1.17, spec 1; D-1, D-2, D-3, D-11, D-13, D-14; story 1.18, spec 2):
// the services and their names, the sender's, the key's and the SMTP server's rules, the save's input, the
// group as answered and the new refusal's text. Every address is an example domain's and every key a generated shape.
import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import { ACCEPTED_SMTP_HOSTS, REFUSED_SMTP_HOSTS } from "./fixtures/smtp-hosts.mjs";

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
  it("are Resend, Postmark and an SMTP server (story 1.18), with Off as the other choice, each with wording.md's name", () => {
    assert.deepEqual([...email.HTTP_EMAIL_SERVICES], ["resend", "postmark"]);
    assert.deepEqual([...email.EMAIL_SERVICES], ["resend", "postmark", "smtp"]);
    assert.deepEqual(email.EMAIL_SERVICE_NAMES, { off: "Off", resend: "Resend", postmark: "Postmark", smtp: "SMTP server", unknown: "Unknown service" });
    for (const service of ["off", "resend", "postmark", "smtp"]) assert.equal(ok(email.emailServiceField, service), true, service);
    for (const service of ["", "Resend", "unknown", "https://mail.example.test", null]) assert.equal(ok(email.emailServiceField, service), false, String(service));
  });
});

describe("the mail server's rules (story 1.18, D-3, D-6, D-7)", () => {
  const stored = (value) => email.smtpHostField.safeParse(value).data ?? null;

  it("takes a DNS name, trimmed, lower-cased and as punycode, or an IPv4 number", () => {
    for (const host of ACCEPTED_SMTP_HOSTS) assert.equal(stored(host.entered), host.stored, host.entered);
    // A stored host is one the field would give again.
    for (const value of ["mail.example.test", "xn--bcher-kva.test", "127.0.0.1"]) assert.equal(ok(email.smtpHostValue, value), true, value);
    for (const value of ["Mail.example.test", "b\u00FCcher.test", " mail.example.test", ""]) assert.equal(ok(email.smtpHostValue, value), false, value);
  });

  it("refuses a scheme, port, path, user, space, IPv6 number, escape, and anything a URL parser would decode, drop or rewrite", () => {
    for (const value of REFUSED_SMTP_HOSTS) assert.equal(stored(value), null, JSON.stringify(value));
    for (const value of [null, 1, undefined]) assert.equal(stored(value), null);
  });

  it("takes a whole port from 1 to 65535, and one of two forms of encryption", () => {
    for (const port of [1, 465, 587, 65535]) assert.equal(ok(email.smtpPortField, port), true, String(port));
    for (const port of [0, 65536, 1.5, -1, "465", null, Number.NaN]) assert.equal(ok(email.smtpPortField, port), false, String(port));
    for (const encryption of ["tls", "starttls"]) assert.equal(ok(email.smtpEncryptionField, encryption), true);
    for (const encryption of ["", "none", "TLS", null]) assert.equal(ok(email.smtpEncryptionField, encryption), false);
  });

  it("takes a user name of 1 to 256 characters after trimming, with no control, invisible or line-separating character or lone surrogate", () => {
    assert.equal(email.smtpUserField.parse("  a b\u00FC "), "a b\u00FC");
    for (const user of ["u", "u".repeat(256), "\u{1F600}".repeat(256)]) assert.equal(ok(email.smtpUserField, user), true);
    for (const user of ["", "  ", "u".repeat(257), "a\nb", "a\u0000b", "a\u0085b", "a\uD800b", "a\u200Db", "a\u00ADb", "a\u202Eb", "a\u2028b", "a\u2029b"]) assert.equal(ok(email.smtpUserField, user), false, JSON.stringify(user));
    for (const user of [" u", "a\u200Bb"]) assert.equal(ok(email.smtpUserValue, user), false, JSON.stringify(user));
  });

  it("takes a password of 8 to 256 characters after trimming, with none a reply's cleaning would change", () => {
    assert.equal(email.smtpPasswordField.parse(`  ${"p".repeat(4)} ${"p".repeat(4)}\r\n`), "pppp pppp");
    assert.equal(ok(email.smtpPasswordField, "p".repeat(7)), false);
    assert.equal(ok(email.smtpPasswordField, `${"p".repeat(7)}  `), false);
    for (const password of ["p".repeat(8), "p".repeat(256), "\u{1F600}".repeat(256)]) assert.equal(ok(email.smtpPasswordField, password), true);
    assert.equal(ok(email.smtpPasswordField, "p".repeat(257)), false);
    for (const inside of ["\n", "\u0000", "\u200D", "\u00AD", "\u2028", "\u2029", "\uDC00"]) assert.equal(ok(email.smtpPasswordField, `pppp${inside}pppp`), false, JSON.stringify(inside));
  });
});

describe("what a send can end as (story 1.18, spec 3; D-9, D-10)", () => {
  const { last4: _last4, ...password } = { last4: "", savedAt: "2026-12-17T09:00:00.000Z", savedByName: "Dana Admin" };
  const group = { version: 2, service: "smtp", sender: "survey@acme.test", key: null, smtp: { host: "mail.example.test", port: 465, encryption: "tls", user: "mailer" }, password, working: false, lastAcceptedAt: null };
  const NOTHING = ["not_reached", "secure_failed", "no_secure", "sign_in_not_offered", "not_smtp", "connection_lost"];

  it("is one list, and the steps and limits are two", () => {
    assert.deepEqual([...email.EMAIL_SEND_OUTCOMES].sort(), ["accepted", "refused", "unconfirmed", "timed_out", ...NOTHING].sort());
    assert.deepEqual([...email.SMTP_STEPS], ["greeting", "hello", "sign_in", "sender", "recipient", "data", "message"]);
    assert.deepEqual([...email.SMTP_LIMITS], ["connect", "secure", "reply", "whole"]);
  });

  it("is stored as the outcome, a refusal's number and whether it was the sign-in, or the limit that ran out, and no words", () => {
    const taken = (failure) => ok(email.emailFailure, failure);
    for (const outcome of NOTHING) {
      assert.equal(taken({ outcome }), true, outcome);
      assert.equal(taken({ outcome, status: 535 }), false, outcome);
      assert.equal(taken({ outcome, words: "x" }), false, outcome);
    }
    for (const step of email.SMTP_LIMITS) assert.equal(taken({ outcome: "timed_out", step }), true, step);
    assert.deepEqual([taken({ outcome: "timed_out" }), taken({ outcome: "timed_out", step: "sign_in" })], [false, false]);
    assert.deepEqual([taken({ outcome: "refused", status: 535, signIn: true }), taken({ outcome: "refused", status: 550 })], [true, true]);
    assert.deepEqual([taken({ outcome: "refused", status: 535, signIn: false }), taken({ outcome: "refused", status: 535, step: "sign_in" })], [false, false]);
  });

  it("is stored with the step `secure` only for a connection lost while the secure connection was being set up (story 1.18, spec 6)", () => {
    const taken = (failure) => ok(email.emailFailure, failure);
    assert.deepEqual(email.emailFailure.parse({ outcome: "connection_lost", step: "secure" }), { outcome: "connection_lost", step: "secure" });
    // A failure stored before this had no step.
    assert.deepEqual(email.emailFailure.parse({ outcome: "connection_lost" }), { outcome: "connection_lost" });
    for (const step of ["connect", "reply", "whole", "sign_in", null]) assert.equal(taken({ outcome: "connection_lost", step }), false, String(step));
    for (const outcome of NOTHING.filter((one) => one !== "connection_lost")) assert.equal(taken({ outcome, step: "secure" }), false, outcome);
  });

  it("is answered by the test with its step, and by an invitation as the outcome and number alone", async () => {
    const { invitationEmailReply } = await import("../shared/invitation.ts");
    const reply = { outcome: "refused", status: 550, step: "recipient", words: "no such person", recipient: "ann@example.test", email: { ...group, lastFailure: null } };
    const test = (over) => ok(settings.settingsEmailTestReply, { ...reply, ...over });
    assert.equal(test({}), true);
    // Each outcome has its own steps: any other pair would be a line the page cannot write.
    const steps = { refused: [...email.SMTP_STEPS, null], timed_out: [...email.SMTP_LIMITS], connection_lost: ["secure", null] };
    for (const outcome of email.EMAIL_SEND_OUTCOMES) {
      for (const step of [...email.SMTP_STEPS, ...email.SMTP_LIMITS, null, "later", undefined]) {
        assert.equal(test({ outcome, step }), (steps[outcome] ?? [null]).includes(step), `${outcome}, ${step}`);
      }
      assert.equal(ok(invitationEmailReply, { outcome, status: null, recipient: "ann@example.test" }), true, outcome);
    }
    assert.equal(ok(invitationEmailReply, { outcome: "refused", status: 550, step: "recipient", recipient: "ann@example.test" }), false);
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
    assert.equal(field(settings.settingsEmailInput, { ...on, service: "unknown" }), "service");
    assert.equal(field(settings.settingsEmailInput, { ...on, version: 0 }), "version");
    // No address is ever entered (D-1, D-2): an extra field is refused.
    assert.equal(ok(settings.settingsEmailInput, { ...on, address: "https://mail.example.test" }), false);
  });

  it("is, for an SMTP server, its sender and four details, and a password when one is given (story 1.18)", () => {
    const smtp = { ...base, service: "smtp", sender: "survey@acme.test", host: "mail.example.test", port: 465, encryption: "tls", user: "mailer" };
    assert.deepEqual(settings.settingsEmailInput.parse(smtp), smtp);
    assert.equal(ok(settings.settingsEmailInput, { ...smtp, password: shape(8) }), true);
    assert.equal(field(settings.settingsEmailInput, { ...smtp, key: shape(20) }), "key");
    for (const name of ["sender", "host", "port", "encryption", "user"]) {
      const { [name]: _left, ...rest } = smtp;
      assert.equal(field(settings.settingsEmailInput, rest), name);
    }
    // The password cannot be the user name (the product owner, 2026-12-19), compared after trimming.
    assert.equal(field(settings.settingsEmailInput, { ...smtp, user: " mailer-one", password: "mailer-one " }), "password");
    for (const password of ["Mailer-one", "mailer-one1"]) assert.equal(ok(settings.settingsEmailInput, { ...smtp, user: "mailer-one", password }), true);
    for (const [name, value] of [["host", "mail.example.test"], ["port", 465], ["encryption", "tls"], ["user", "mailer"], ["password", shape(8)]]) {
      assert.equal(field(settings.settingsEmailInput, { ...on, [name]: value }), name, `${name} for Resend`);
      assert.equal(field(settings.settingsEmailInput, { ...base, service: "off", [name]: value }), name, `${name} with off`);
    }
  });
});

describe("the group as answered (D-3, D-11)", () => {
  const state = { last4: "Ab3~", savedAt: "2026-12-17T09:00:00.000Z", savedByName: "Dana Admin" };
  const on = { version: 2, service: "resend", sender: "survey@acme.test", key: state, smtp: null, password: null, working: true, lastAcceptedAt: state.savedAt, lastFailure: null };
  const off = { version: 1, service: "off", sender: null, key: null, smtp: null, password: null, working: false, lastAcceptedAt: null, lastFailure: null };

  it("takes the version, service, sender, key state, working, the last acceptance and the last failure, and nothing more", () => {
    assert.equal(ok(settings.emailGroupReply, on), true);
    assert.equal(ok(settings.emailGroupReply, off), true);
    assert.equal(ok(settings.emailGroupReply, { ...on, key: { ...state, ciphertext: "v1.x.y" } }), false);
    assert.equal(ok(settings.emailGroupReply, { ...on, words: "the service's own" }), false);
  });

  it("takes an SMTP server's details, its password as when and by whom alone, and an unknown service (story 1.18, D-7, D-14)", () => {
    const { last4: _last4, ...passwordState } = state;
    const details = { host: "mail.example.test", port: 465, encryption: "tls", user: "mailer" };
    const smtp = { ...on, service: "smtp", key: null, smtp: details, password: passwordState };
    assert.equal(ok(settings.emailGroupReply, smtp), true);
    assert.equal(ok(settings.emailGroupReply, { ...smtp, password: state }), false);
    assert.equal(ok(settings.emailGroupReply, { ...smtp, smtp: { ...details, password: shape(8) } }), false);
    assert.equal(ok(settings.emailGroupReply, { ...smtp, smtp: { ...details, host: "-mail.example.test" } }), false);
    assert.equal(ok(settings.emailGroupReply, { ...off, service: "unknown" }), true);
    assert.equal(ok(settings.emailGroupReply, { ...off, service: "later-service" }), false);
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

  it("is answered by the save with at most seven changes: the service, the sender, the server, the encryption, the user name, the secret removed and the one saved", () => {
    const changes = [
      { setting: "email_service", from: "unknown", to: "smtp" },
      { setting: "email_sender", from: null, to: "survey@acme.test" },
      { setting: "email_smtp_server", from: null, to: { host: "mail.example.test", port: 465 } },
      { setting: "email_smtp_encryption", from: null, to: "starttls" },
      { setting: "email_smtp_user", from: null, to: "mailer" },
      { setting: "email_service_key", change: "removed" },
      { setting: "email_smtp_password", change: "saved" },
    ];
    const reply = (list) => ok(settings.settingsEmailReply, { email: on, changes: list });
    assert.equal(reply(changes), true);
    assert.equal(reply([...changes, changes[0]]), false);
    // An unknown service is an earlier value only.
    assert.equal(reply([{ setting: "email_service", from: "off", to: "unknown" }]), false);
    assert.equal(reply([{ setting: "email_smtp_server", from: null, to: { host: "mail.example.test", port: 465, user: "mailer" } }]), false);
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
      "Saves the email service, its sender address and key, or an SMTP server's host, port, encryption, user name and password, or turns email off, given the group's version; a saved password is kept only for the same host, port and user name; stores the key or password encrypted, and answers what changed and, of a saved key, its last 4 characters, or of a saved password who saved it and when and none of its characters.",
    );
  });
});
