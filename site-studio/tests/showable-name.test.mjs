import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HIDDEN_NAME_MESSAGE, hasHiddenCharacter, isShowableName, nameMessage } from "../shared/showableName.ts";

// The rule for a new person's or installation name (SCRUM-287). Characters that are not seen are
// written as \u escapes throughout, so the file can be read.

const accepted = {
  "an apostrophe": "Sinéad O'Brien",
  hyphens: "Jean-Luc Picard",
  "Vietnamese, decomposed": "Nguye\u0302\u0303n",
  "a combining mark": "Jose\u0301",
  "an ideographic space": "\u5C71\u7530\u3000\u592A\u90CE",
  "a no-break space and a thin space": "Ana\u00A0Maria\u2009Lopes",
  "Persian with a zero width non-joiner": "\u0639\u0644\u06CC\u200C\u0631\u0636\u0627",
  "a non-joiner after an Arabic mark": "\u0647\u0654\u200C\u0627",
  "Hindi with a joiner after a virama": "\u0915\u094D\u200D\u0937",
  "Bengali ra with ya-phala": "\u09B0\u200D\u09CD\u09AF\u09BE\u09AC",
  "Sinhala with a joiner": "\u0DC1\u0DCA\u200D\u0DBB\u0DD3",
  "an older Malayalam chillu ending in a joiner": "\u0D05\u0D35\u0D28\u0D4D\u200D",
  "a Bengali khanda ta ending in a joiner": "\u0989\u09CE \u09A4\u09CD\u200D",
  "a Malayalam word ending in a joiner after U+0D3B": "\u0D05\u0D28\u0D3B\u200D",
  "an Adlam word with a non-joiner between letters": "\u{1E900}\u{1E923}\u200C\u{1E922}",
  "Japanese with an ideographic variation selector": "\u845B\u{E0100}\u57CE",
  "Japanese with a standardised variation selector": "\u795E\uFE00",
  "Mongolian with a variation selector": "\u1820\u180B\u1828",
  "Mongolian with a vowel separator": "\u182E\u1828\u180E\u1820",
  "a family emoji": "Ann \u{1F468}\u200D\u{1F469}\u200D\u{1F467}",
  "a rainbow flag": "Sam \u{1F3F3}\uFE0F\u200D\u{1F308}",
  "a skin tone before a joiner": "Kim \u{1F469}\u{1F3FD}\u200D\u{1F4BB}",
  "a keycap": "Team 1\uFE0F\u20E3",
  "a heart shown as an emoji": "Lee \u2764\uFE0F",
  "a heart shown as text": "Lee \u2764\uFE0E",
  "a copyright sign shown as an emoji": "Lee \u00A9\uFE0F",
};

const bidi = [0x061c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069];

const refused = {
  ...Object.fromEntries(bidi.map((point) => [`the bidirectional control ${point.toString(16)}`, `Ana${String.fromCodePoint(point)}Lima`])),
  "a zero width space": "Ana\u200BLima",
  "a word joiner": "Ana\u2060Lima",
  "a byte order mark inside": "Ana\uFEFFLima",
  "a soft hyphen": "Ana\u00ADLima",
  "tag characters": "Ana\u{E0061}\u{E007F}",
  "an annotation anchor": "Ana\uFFF9Lima",
  "a combining grapheme joiner": "Ana\u034FLima",
  "a Hangul filler": "Ana\u3164Lima",
  "the blank braille pattern": "Ana\u2800Lima",
  "the null notehead": "Ana\u{1D159}Lima",
  "a blank hieroglyph": "Ana\u{13441}",
  "a tab": "Ana\tLima",
  "a line break": "Ana\nLima",
  "a delete character": "Ana\u007FLima",
  "a lone surrogate": "Ana\uD800",
  "a line separator": "Ana\u2028Lima",
  "a paragraph separator": "Ana\u2029Lima",
  "a joiner between Latin letters": "An\u200Da",
  "a non-joiner between Latin letters": "An\u200Ca",
  "a joiner between Greek letters": "\u0391\u200D\u0392",
  "a joiner between Cyrillic letters": "\u0410\u200D\u0411",
  "a joiner between Han ideographs": "\u5C71\u200D\u7530",
  "a joiner between Hebrew letters": "\u05D0\u200D\u05D1",
  "a non-joiner inside a Thai word": "\u0E2A\u0E21\u200C\u0E0A\u0E32\u0E22",
  "a joiner inside a Thai word": "\u0E2A\u0E21\u200D\u0E0A\u0E32\u0E22",
  "a joiner after a Thai sign": "\u0E1B\u0E3A\u200D",
  "a non-joiner inside a Lao word": "\u0EAA\u0EBB\u200C\u0EA1",
  "a joiner inside a Lao word": "\u0EAA\u0EBB\u200D\u0EA1",
  "a joiner after a Lao sign": "\u0E9B\u0EBA\u200D",
  "a non-joiner inside a Tibetan word": "\u0F56\u0F40\u200C\u0FB2",
  "a joiner inside a Tibetan word": "\u0F56\u0F40\u200D\u0FB2",
  "a joiner after a Tibetan sign": "\u0F40\u0F84\u200D",
  "a joiner between Arabic and Latin": "\u0639\u200Da",
  "a joiner at the end of an Arabic word": "\u0639\u200D",
  "two joiners after a virama": "\u0915\u094D\u200D\u200D",
  "a non-joiner after a joiner": "\u0915\u094D\u200D\u200C\u0937",
  "a non-joiner between emoji": "\u{1F468}\u200C\u{1F469}",
  "a joiner after an emoji and before a letter": "\u{1F468}\u200Da",
  "a joiner before an emoji and after a letter": "a\u200D\u{1F469}",
  "an emoji sign after a letter": "Ana\uFE0F",
  "a text sign after a letter": "Ana\uFE0E",
  "an emoji sign on a digit that is no keycap": "1\uFE0F",
  "two emoji signs": "\u2764\uFE0F\uFE0F",
  "a variation selector after a Latin letter": "Ana\u{E0100}",
  "a standardised selector after a Latin letter": "Ana\uFE00",
  "a Mongolian selector after a Latin letter": "Ana\u180B",
  "only a zero width space": "\u200B",
  "only controls of direction": "\u202E\u202C",
};

describe("hasHiddenCharacter (SCRUM-287)", () => {
  for (const [what, name] of Object.entries(accepted)) {
    it(`accepts ${what}`, () => {
      assert.equal(hasHiddenCharacter(name), false);
      assert.equal(isShowableName(name), true);
    });
  }

  for (const [what, name] of Object.entries(refused)) {
    it(`refuses ${what}`, () => assert.equal(hasHiddenCharacter(name), true));
  }

  it("a page says so for such a name, as it would be stored, and otherwise keeps its own message", () => {
    assert.equal(HIDDEN_NAME_MESSAGE, "Remove the hidden characters from this name.");
    assert.equal(nameMessage("Ana\u200BLima", "own"), HIDDEN_NAME_MESSAGE);
    assert.equal(nameMessage("\u200B", "own"), HIDDEN_NAME_MESSAGE);
    // Trimmed away before it is stored, so not the fault.
    assert.equal(nameMessage("\tAna\n", "own"), "own");
    assert.equal(nameMessage("", "own"), "own");
    assert.equal(nameMessage("x".repeat(81), "own"), "own");
  });
});
