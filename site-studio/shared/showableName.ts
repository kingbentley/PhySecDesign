// What a name may not hide (SCRUM-287), written once for the pages and the server. It imports nothing,
// so `shared/setup.ts` can use it, which `shared/projects.ts` imports, and a page without zod.
//
// `isShowableName` is a project's rule (D-13, shared/projects.ts). `hasHiddenCharacter` is stricter and
// is asked of a new person's or installation name: it refuses every character a reader cannot see, with
// which one person could look like another, but for the few that real names and emoji need, each only
// next to the kind of character that takes it.

/** A control character (Unicode category Cc, line breaks and tabs included) or a lone surrogate (Cs). */
export const CONTROL_CHARACTER = /[\p{Cc}\p{Cs}]/u;
/**
 * A character that shows something on its own: not a space, a control, a surrogate, a
 * default-ignorable character (U+200B, bidirectional controls), a combining mark or U+2800.
 */
const VISIBLE_CHARACTER = /[^\p{White_Space}\p{Cc}\p{Cs}\p{Default_Ignorable_Code_Point}\p{M}\u2800]/u;

/** True when a normalised name has no control character and at least one visible character (D-13). */
export function isShowableName(value: string): boolean {
  return !CONTROL_CHARACTER.test(value) && VISIBLE_CHARACTER.test(value);
}

/**
 * A character that is not seen: a control, a lone surrogate, a line or paragraph separator, a format
 * character (the bidirectional controls among them), anything else Unicode says to ignore where it is
 * not supported, the blank braille pattern, the null notehead and two blank hieroglyphs. Spaces are
 * not among them: names are written with U+3000 and U+00A0 too.
 */
const UNSEEN = /[\p{Cc}\p{Cs}\u2028\u2029\p{Cf}\p{Default_Ignorable_Code_Point}\u2800\u{1D159}\u{13441}\u{13442}]/u;

/**
 * Unicode 15.1's viramas and their like (combining class 9), after which a joiner chooses a letter's
 * form, at the end of a word too (older Malayalam and Bengali spelling). The Thai, Lao and Tibetan
 * ones are left out: their spelling needs no joiner.
 */
const VIRAMA = /[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D3B\u0D3C\u0D4D\u0DCA\u1039\u103A\u1714\u1715\u1734\u17D2\u1A60\u1B44\u1BAA\u1BAB\u1BF2\u1BF3\u2D7F\uA806\uA82C\uA8C4\uA953\uA9C0\uAAF6\uABED\u{10A3F}\u{11046}\u{11070}\u{1107F}\u{110B9}\u{11133}\u{11134}\u{111C0}\u{11235}\u{112EA}\u{1134D}\u{11442}\u{114C2}\u{115BF}\u{1163F}\u{116B6}\u{1172B}\u{11839}\u{1193D}\u{1193E}\u{119E0}\u{11A34}\u{11A47}\u{11A99}\u{11C3F}\u{11D44}\u{11D45}\u{11D97}\u{11F41}\u{11F42}]/u;
/**
 * A letter or mark of a script that writes with joiners: Arabic, Syriac, N'Ko, Mandaic, Mongolian,
 * Adlam, the Indic ones, Myanmar, Khmer, Tai Tham and those of Indonesia and the Philippines listed.
 * Between two of them a joiner is allowed even where it changes nothing one can see; to be exact would
 * take Unicode's joining-type data.
 */
const JOINING_SCRIPT = /[\p{scx=Arabic}\p{scx=Syriac}\p{scx=Nko}\p{scx=Mandaic}\p{scx=Mongolian}\p{scx=Adlam}\p{scx=Devanagari}\p{scx=Bengali}\p{scx=Gurmukhi}\p{scx=Gujarati}\p{scx=Oriya}\p{scx=Tamil}\p{scx=Telugu}\p{scx=Kannada}\p{scx=Malayalam}\p{scx=Sinhala}\p{scx=Myanmar}\p{scx=Khmer}\p{scx=Tai_Tham}\p{scx=Balinese}\p{scx=Javanese}\p{scx=Sundanese}\p{scx=Batak}\p{scx=Tagalog}\p{scx=Hanunoo}]/u;
const LETTER_OR_MARK = /[\p{L}\p{M}]/u;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;
const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Presentation}]/u;
const SKIN_TONE_OR_EMOJI_SIGN = /[\p{Emoji_Modifier}\uFE0F]/u;
/** The variation selectors a Han ideograph takes, as Japanese names do. */
const HAN_SELECTOR = /[\uFE00-\uFE02\u{E0100}-\u{E01EF}]/u;
const HAN_IDEOGRAPH = /\p{Unified_Ideograph}/u;
/** Mongolian's free variation selectors and vowel separator. */
const MONGOLIAN_SIGN = /[\u180B-\u180F]/u;
const MONGOLIAN_LETTER = /(?=\p{L})\p{Script=Mongolian}/u;

const joins = (character: string): boolean => LETTER_OR_MARK.test(character) && JOINING_SCRIPT.test(character);

/** Whether the unseen character at `index` stands next to the kind of character that takes it. */
function isNeeded(characters: string[], index: number): boolean {
  const character = characters[index] as string;
  const before = characters[index - 1] ?? "";
  const after = characters[index + 1] ?? "";
  // The zero width non-joiner and joiner. After one of these comes neither a letter nor a virama, so
  // two never stand together.
  if (character === "\u200C" || character === "\u200D") {
    if (VIRAMA.test(before) || (joins(before) && joins(after))) return true;
    // Between two emoji, as in a family: a skin tone or U+FE0F may stand before the joiner.
    const emoji = SKIN_TONE_OR_EMOJI_SIGN.test(before) ? (characters[index - 2] ?? "") : before;
    return character === "\u200D" && PICTOGRAPH.test(emoji) && PICTOGRAPH.test(after);
  }
  // U+FE0F (as an emoji) and U+FE0E (as text), and U+FE0F inside a keycap.
  if (character === "\uFE0F") return EMOJI.test(before) || (/[0-9#*]/.test(before) && after === "\u20E3");
  if (character === "\uFE0E") return EMOJI.test(before);
  if (HAN_SELECTOR.test(character)) return HAN_IDEOGRAPH.test(before);
  return MONGOLIAN_SIGN.test(character) && MONGOLIAN_LETTER.test(before);
}

/** True when a normalised name holds a character that is not seen and not needed where it stands. */
export function hasHiddenCharacter(name: string): boolean {
  const characters = [...name];
  return characters.some((character, index) => UNSEEN.test(character) && !isNeeded(characters, index));
}

/** What a page says of a name with a hidden character. */
export const HIDDEN_NAME_MESSAGE = "Remove the hidden characters from this name.";

/**
 * The message for a new name a page refuses: the hidden characters' one where the name, as it would be
 * stored (trimmed, NFC), has one, a name of nothing else included; otherwise `otherwise`.
 */
export function nameMessage<T>(typed: string, otherwise: T): string | T {
  return hasHiddenCharacter(typed.trim().normalize("NFC")) ? HIDDEN_NAME_MESSAGE : otherwise;
}
