import { describe, expect, it } from "vitest";
import { invitationMessage, resetMessage, resetNoticeMessage, testMessage } from "../server/email/messages";
import { mimeMessage, type MimeGiven } from "../server/email/mime";
import type { EmailMessage } from "../server/email/sender";

// The message as SMTP carries it (story 1.18, build 1a; D-12). Addresses are made up, on `.test`.

const GIVEN: MimeGiven = { date: Date.UTC(2026, 11, 18, 9, 5, 7), random: "a1B2c3D4e5F6" };
const PARTIES = { installation: "Acme Survey", sender: "survey@acme.test", recipient: "pat@client.test" };

const base = (over: Partial<EmailMessage> = {}): EmailMessage => ({
  from: '"Acme" <survey@acme.test>',
  fromName: "Acme",
  fromAddress: "survey@acme.test",
  to: "pat@client.test",
  subject: "Hello",
  text: "Hi",
  ...over,
});

/** Header fields unfolded, and the body decoded from base64. */
function read(raw: string) {
  const at = raw.indexOf("\r\n\r\n");
  const head = raw.slice(0, at);
  const body = raw.slice(at + 4);
  const fields = new Map<string, string>();
  for (const line of head.replace(/\r\n(?=[ \t])/g, "").split("\r\n")) {
    const colon = line.indexOf(":");
    const key = line.slice(0, colon);
    if (fields.has(key)) throw new Error(`The header ${key} is written twice.`);
    fields.set(key, line.slice(colon + 1).trim());
  }
  const bytes = Uint8Array.from(atob(body.replace(/\r\n/g, "")), (c) => c.charCodeAt(0));
  return { head, body, fields, text: new TextDecoder().decode(bytes) };
}

/** Encoded words decoded, the whitespace between two of them dropped. */
function decodeWords(value: string): string {
  return value
    .replace(/(\?=)\s+(?==\?)/g, "$1")
    .replace(/=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=/g, (_, b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
}

/** The text with every line break written as CRLF, as the body carries it. */
const crlf = (text: string) => text.replace(/\r\n|\r|\n/g, "\r\n");

const nameOf = (from: string) => {
  const decoded = decodeWords(from);
  const match = /^(?:(?:"(.*)"|(.*)) )?<[^>]*>$/.exec(decoded);
  return match?.[1] ?? match?.[2] ?? "";
};

describe("the headers", () => {
  it("writes D-12's headers, in CRLF lines", () => {
    const raw = mimeMessage(base(), GIVEN);
    const { fields, head } = read(raw);
    expect(head.split("\r\n").every((line) => !/[\r\n]/.test(line))).toBe(true);
    expect(fields.get("From")).toBe('"Acme" <survey@acme.test>');
    expect(fields.get("To")).toBe("pat@client.test");
    expect(fields.get("Subject")).toBe("Hello");
    expect(fields.get("Date")).toBe("Fri, 18 Dec 2026 09:05:07 +0000");
    expect(fields.get("Message-ID")).toBe("<a1B2c3D4e5F6@acme.test>");
    expect(fields.get("MIME-Version")).toBe("1.0");
    expect(fields.get("Auto-Submitted")).toBe("auto-generated");
    expect(fields.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(fields.get("Content-Transfer-Encoding")).toBe("base64");
    expect(raw.endsWith("\r\n")).toBe(true);
  });

  it("is the same for the same input", () => {
    expect(mimeMessage(base(), GIVEN)).toBe(mimeMessage(base(), GIVEN));
  });

  it("uses the sender's domain in Message-ID, and the given random part", () => {
    const raw = mimeMessage(base({ fromAddress: "x@mail.example.test" }), { ...GIVEN, random: "zzz" });
    expect(read(raw).fields.get("Message-ID")).toBe("<zzz@mail.example.test>");
  });

  it("refuses a random part that is not safe", () => {
    expect(() => mimeMessage(base(), { ...GIVEN, random: "a b" })).toThrow();
    expect(() => mimeMessage(base(), { ...GIVEN, random: "a@b>" })).toThrow();
    expect(() => mimeMessage(base(), { ...GIVEN, random: "..a." })).toThrow();
  });

  it("refuses a date that is not a time", () => {
    for (const date of [Number.NaN, Number.POSITIVE_INFINITY, 1e300]) expect(() => mimeMessage(base(), { ...GIVEN, date })).toThrow();
  });
});

describe("the text", () => {
  const cases: Record<string, string> = {
    "a line of one dot": "first\n.\nlast",
    "one line of 2,000 characters": "x".repeat(2000),
    emoji: "Hello \u{1F600}\u{1F468}\u200D\u{1F469} done",
    "right-to-left text": "\u0645\u0631\u062D\u0628\u0627 \u05E9\u05DC\u05D5\u05DD",
    "a link": `Open https://acme.test/reset?token=${"A".repeat(120)}&x=1 now`,
    "a dot first": ".leading dot\r\n..two",
    empty: "",
  };
  it("writes every line break as CRLF", () => {
    expect(read(mimeMessage(base({ text: "a\n\nb" }), GIVEN)).text).toBe("a\r\n\r\nb");
    expect(read(mimeMessage(base({ text: "a\rb\r\nc\nd" }), GIVEN)).text).toBe("a\r\nb\r\nc\r\nd");
  });

  it("carries a text of more than 32,768 bytes whole", () => {
    const text = "line \u00E9\n".repeat(8000);
    expect(new TextEncoder().encode(text).length).toBeGreaterThan(32768);
    expect(read(mimeMessage(base({ text }), GIVEN)).text).toBe(crlf(text));
  });

  for (const [name, text] of Object.entries(cases)) {
    it(`carries ${name} whole, in lines of at most 76 characters`, () => {
      const raw = mimeMessage(base({ text }), GIVEN);
      expect(read(raw).text).toBe(crlf(text));
      const body = raw.slice(raw.indexOf("\r\n\r\n") + 4);
      for (const line of body.split("\r\n")) {
        expect(line.length).toBeLessThanOrEqual(76);
        expect(line.startsWith(".")).toBe(false);
      }
    });
  }
});

describe("names and subjects", () => {
  const names = ["=?UTF-8?B?SGk=?=", "Acme X ", "Acme  X", "A".repeat(72), "A".repeat(73), 'say "hi"', "Smith, Jo", "\u00E9\u00E8\u00FC \u4F60\u597D", "N".repeat(80), "N ".repeat(40).trim(), "\u{1F600}".repeat(30), ""];
  for (const name of names) {
    it(`reads back ${JSON.stringify(name.slice(0, 20))} (${name.length}) as written`, () => {
      const raw = mimeMessage(base({ fromName: name, subject: name }), GIVEN);
      const { head, fields } = read(raw);
      expect(decodeWords(fields.get("Subject") ?? "")).toBe(name);
      expect(nameOf(fields.get("From") ?? "")).toBe(name === "" ? "" : name);
      expect(fields.get("From")).toMatch(/<survey@acme\.test>$/);
      for (const line of head.split("\r\n")) expect(line.length).toBeLessThanOrEqual(76);
      expect(head.match(/^From:/gm)).toHaveLength(1);
      expect(head.match(/^Subject:/gm)).toHaveLength(1);
    });
  }

  it("reads a lone surrogate back as U+FFFD", () => {
    const { fields } = read(mimeMessage(base({ fromName: "a\uD800b", subject: "a\uD800b" }), GIVEN));
    expect(decodeWords(fields.get("Subject") ?? "")).toBe("a\uFFFDb");
    expect(nameOf(fields.get("From") ?? "")).toBe("a\uFFFDb");
  });

  it("writes a plain word of 72 characters as it is and one of 73 as encoded words", () => {
    expect(read(mimeMessage(base({ subject: "A".repeat(72) }), GIVEN)).fields.get("Subject")).toBe("A".repeat(72));
    expect(read(mimeMessage(base({ subject: "A".repeat(73) }), GIVEN)).fields.get("Subject")).toMatch(/^=\?UTF-8\?B\?/);
  });

  it("writes a short non-ASCII name as one encoded word, never in quotes", () => {
    const raw = mimeMessage(base({ fromName: "\u00E9" }), GIVEN);
    expect(raw.split("\r\n")[0]).toBe("From: =?UTF-8?B?w6k=?= <survey@acme.test>");
    const long = mimeMessage(base({ fromName: "\u{1F600}".repeat(60) }), GIVEN);
    expect(long.slice(long.indexOf("From:"), long.indexOf("\r\nTo:"))).not.toContain('"');
  });

  it("never splits a character inside an encoded word", () => {
    const name = "\u{1F600}".repeat(60);
    const { head } = read(mimeMessage(base({ fromName: name, subject: name }), GIVEN));
    for (const word of head.matchAll(/=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=/g)) {
      const bytes = Uint8Array.from(atob(word[1] ?? ""), (c) => c.charCodeAt(0));
      expect(() => new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes)).not.toThrow();
      expect(word[0].length).toBeLessThanOrEqual(75);
    }
  });
});

describe("addresses", () => {
  it("writes a quoted part before the @ once in From and in To", () => {
    const address = '"a b, c"@acme.test';
    const raw = mimeMessage(base({ fromAddress: address, to: '"p q"@client.test' }), GIVEN);
    const { fields } = read(raw);
    expect(fields.get("From")).toBe(`"Acme" <${address}>`);
    expect(fields.get("To")).toBe('"p q"@client.test');
  });

  it("writes a non-ASCII address as it is, once", () => {
    const raw = mimeMessage(base({ fromAddress: "j\u00FCrgen@acme.test", to: "\u4F60@client.test" }), GIVEN);
    const { fields } = read(raw);
    expect(fields.get("From")).toBe('"Acme" <j\u00FCrgen@acme.test>');
    expect(fields.get("To")).toBe("\u4F60@client.test");
  });
});

describe("long addresses", () => {
  it("keeps each header line within 76 characters and reads each address back whole", () => {
    const address = `${"l".repeat(52)}@${"d".repeat(14)}.test`;
    expect(address.length).toBeGreaterThanOrEqual(70);
    const raw = mimeMessage(base({ fromAddress: address, to: address }), GIVEN);
    const { head, fields } = read(raw);
    for (const line of head.split("\r\n")) expect(line.length).toBeLessThanOrEqual(76);
    expect(fields.get("From")).toBe(`"Acme" <${address}>`);
    expect(fields.get("To")).toBe(address);
  });

  it("keeps an address of 254 characters whole on one line of the raw head", () => {
    const address = `${"l".repeat(64)}@${"d".repeat(63)}.${"d".repeat(63)}.${"d".repeat(56)}.test`;
    expect(address.length).toBe(254);
    const raw = mimeMessage(base({ fromAddress: address, to: address }), GIVEN);
    const { head, fields } = read(raw);
    const lines = head.split("\r\n");
    // The raw lines, not only the unfolded field: the address is never split by a fold.
    expect(lines.filter((line) => line.includes(address)).length).toBe(2);
    // One for From (after a fold, in angle brackets) and one for To.
    expect(lines.some((line) => line.trim() === `<${address}>` || line.endsWith(`<${address}>`))).toBe(true);
    expect(lines.some((line) => line.trim() === address || line === `To: ${address}`)).toBe(true);
    expect(fields.get("From")).toBe(`"Acme" <${address}>`);
    expect(fields.get("To")).toBe(address);
  });
});

describe("Message-ID", () => {
  const table: [string, string][] = [
    ['"a@b"@acme.test', "<r1@acme.test>"],
    ["a@[192.0.2.1]", "<r1@192.0.2.1>"],
    ["a@!!!", "<r1@client.invalid>"],
  ];
  for (const [address, id] of table) {
    it(`for ${address} is ${id}`, () => {
      expect(read(mimeMessage(base({ fromAddress: address }), { ...GIVEN, random: "r1" })).fields.get("Message-ID")).toBe(id);
    });
  }
});

describe("a line break or a NUL", () => {
  const bad = ["\r", "\n", "\0", "a\r\nBcc: x@evil.test"];
  for (const value of bad) {
    for (const field of ["fromName", "subject", "fromAddress", "to"] as const) {
      it(`in ${field} (${JSON.stringify(value)}) is a fault`, () => {
        expect(() => mimeMessage(base({ [field]: field === "fromAddress" || field === "to" ? `a${value}@x.test` : `a${value}b` }), GIVEN)).toThrow();
      });
    }
  }
});

describe("the four messages", () => {
  const messages: Record<string, EmailMessage> = {
    test: testMessage({ ...PARTIES, administrator: "Ada" }),
    reset: resetMessage({ ...PARTIES, name: "Pat", link: "https://acme.test/r/abc" }),
    invitation: invitationMessage({ ...PARTIES, name: "Pat", inviter: "Ada", link: "https://acme.test/i/abc", expiresAt: Date.UTC(2026, 11, 20, 9, 5) }),
    notice: resetNoticeMessage({ ...PARTIES, name: "Pat", administrator: "Ada" }),
  };
  for (const [name, message] of Object.entries(messages)) {
    it(`${name}: the parts rebuild "from", and the text and subject come back as written`, () => {
      expect(message.from).toBe(`"${message.fromName}" <${message.fromAddress}>`);
      expect(message.fromAddress).toBe("survey@acme.test");
      expect(message.to).toBe("pat@client.test");
      const { fields, text } = read(mimeMessage(message, GIVEN));
      expect(text).toBe(crlf(message.text));
      expect(decodeWords(fields.get("Subject") ?? "")).toBe(message.subject);
    });
  }

  it("carries the cleaned installation name and a quoted address as parts", () => {
    const message = testMessage({ installation: 'Ac<m>e "X"\n\\', sender: "a b@acme.test", recipient: "pat@client.test", administrator: "Ada" });
    expect(message.fromName).toBe("Acme X "); // the line break became a space, as before
    expect(message.fromAddress).toBe('"a b"@acme.test');
    expect(message.from).toBe('"Acme X " <"a b"@acme.test>');
  });
});
