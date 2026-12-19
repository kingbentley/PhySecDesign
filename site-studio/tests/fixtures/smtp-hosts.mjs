// What the mail server field takes and refuses (story 1.18, spec 2): `smtpHostField` in shared/email.ts. Its
// rule asks the URL parser, which is not the same one in Node and in the server's runtime, so both lists run
// in both: tests/email-rules.test.mjs and server-tests/email-smtp-settings.test.ts.
//
// "xn--a.test" is in neither list: Node's parser refuses that broken punycode, while workerd, Chromium and
// WebKit accept it. Such a name belongs to no server, so accepting it does no harm.

const LABEL = "a".repeat(63);
/** A name of 253 characters, the most there can be. */
const LONGEST = `${LABEL}.${LABEL}.${LABEL}.${"a".repeat(61)}`;

export const ACCEPTED_SMTP_HOSTS = [
  { entered: "  Mail.Example.TEST ", stored: "mail.example.test" },
  { entered: "localhost", stored: "localhost" },
  { entered: "b\u00FCcher.test", stored: "xn--bcher-kva.test" },
  { entered: "xn--bcher-kva.test", stored: "xn--bcher-kva.test" },
  { entered: "127.0.0.1", stored: "127.0.0.1" },
  { entered: "3com.test", stored: "3com.test" },
  { entered: LONGEST, stored: LONGEST },
];

export const REFUSED_SMTP_HOSTS = [
  // Nothing, or more than a name.
  "", " ", "https://mail.example.test", "mail.example.test:465", "mail.example.test/", "mail.example.test?x", "mail.example.test#x", "user@mail.example.test",
  // White space, control characters and escapes.
  "mail\\example.test", "mail example.test", "mail\texample.test", "mail\nexample.test", "mail\u00A0example.test", "mail\u0000.test", "mail%2Eexample.test", "%6dail.test",
  // IPv6 numbers.
  "::1", "[::1]", "2001:db8::1", "[mail]",
  // Labels and length.
  "mail..example.test", ".example.test", "mail.example.test.", "mail.example.test\u3002", "-mail.test", "mail-.test", "ma_il.test", `a${LABEL}.test`, `${LONGEST}a`,
  // Numbers written otherwise than as four decimal parts.
  "127.1", "0x7f000001", "2130706433", "127.0.0.01", "0177.0.0.1", "127.0.0.256", "1.2.3.4.5", "127.0.0.1.", "mail.1", "\uFF11\uFF12\uFF17.0.0.1",
  // Characters a parser would drop or rewrite.
  "ma\u00ADil.test", "ma\u200Bil.test", "ma\u2060il.test", "mail\uFE0F.test", "mail\uFF0Fx.test", "xn--\u00FC.test",
];
