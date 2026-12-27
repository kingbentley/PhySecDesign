// The three secrets' one rule (story 1.18, spec 7; D-18): the two keys and the SMTP password are made by one helper
// of shared/email.ts, and each keeps its own limits. The edge tests passed before the helper existed and must pass
// after it, which shows that what a secret may contain has not changed. Every value is a generated shape.
import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";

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

const ok = (schema, value) => schema.safeParse(value).success;
const shape = (length) => "k".repeat(length);

// Each field with its own limits, and what it takes inside: a key only visible ASCII, a password anything a
// server's reply cleaning would leave alone.
const FIELDS = [
  { name: "the service key", field: email.emailServiceKeyField, min: 20, max: 200, asciiOnly: true },
  { name: "the Maps key", field: settings.mapsKeyField, min: 20, max: 200, asciiOnly: true },
  { name: "the SMTP password", field: email.smtpPasswordField, min: 8, max: 256, asciiOnly: false },
];

for (const { name, field, min, max, asciiOnly } of FIELDS) {
  describe(`${name}: the edges`, () => {
    it("takes the least and the greatest length, and refuses one below and one above", () => {
      assert.equal(ok(field, shape(min - 1)), false);
      assert.equal(ok(field, shape(min)), true);
      assert.equal(ok(field, shape(max)), true);
      assert.equal(ok(field, shape(max + 1)), false);
    });

    it("trims white space around it before it counts, and returns it trimmed", () => {
      assert.equal(field.parse(`  \t${shape(min)}\r\n`), shape(min));
      assert.equal(ok(field, `${shape(min - 1)}   `), false);
      assert.equal(ok(field, `   ${shape(max)}  `), true);
      assert.equal(ok(field, "   "), false);
      assert.equal(ok(field, ""), false);
    });

    it(asciiOnly ? "refuses a space inside it" : "keeps a space inside it", () => {
      const inside = `${shape(Math.floor(min / 2))} ${shape(Math.ceil(min / 2))}`;
      assert.equal(ok(field, inside), !asciiOnly);
    });

    it(asciiOnly ? "refuses a non-ASCII letter" : "takes a non-ASCII letter", () => {
      assert.equal(ok(field, `${shape(min)}\u00E9`), !asciiOnly);
    });

    it(asciiOnly ? "refuses a character outside the basic plane" : "counts one outside the basic plane once", () => {
      if (asciiOnly) {
        assert.equal(ok(field, `${shape(min)}\u{1F600}`), false);
        return;
      }
      assert.equal(ok(field, "\u{1F600}".repeat(min)), true);
      assert.equal(ok(field, "\u{1F600}".repeat(min - 1)), false);
      assert.equal(ok(field, "\u{1F600}".repeat(max)), true);
      assert.equal(ok(field, "\u{1F600}".repeat(max + 1)), false);
    });

    it("refuses an invisible, control or line-separating character inside it", () => {
      for (const inside of ["\n", "\t", "\u0000", "\u007F", "\u200B", "\u200D", "\u00AD", "\u2028", "\u2029", "\uDC00"]) {
        assert.equal(ok(field, `${shape(min)}${inside}${shape(min)}`), false, JSON.stringify(inside));
      }
    });
  });
}

describe("the one helper", () => {
  it("is shared/email.ts' own and makes a field from a least length, a greatest length and a pattern of the allowed characters", () => {
    assert.equal(typeof email.secretField, "function");
    const field = email.secretField(3, 5, /^[a-c]*$/);
    assert.equal(field.parse("  abc "), "abc");
    assert.equal(ok(field, "ab"), false);
    assert.equal(ok(field, "abcabc"), false);
    assert.equal(ok(field, "abd"), false);
    assert.equal(ok(field, "a c"), false);
  });

  it("leaves no second copy of the Maps key's rule", () => {
    assert.equal("normaliseMapsKey" in settings, false);
    assert.equal("isValidMapsKey" in settings, false);
  });
});
