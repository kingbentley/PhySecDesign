// The form in which a new password is compared with the list of common passwords and judged for its
// shape (story 12.2): what is hashed (NFKC, D-9), with only the difference between capital and small
// letters taken away. Small letters are made one character (Unicode code point) at a time, and the form that
// sigma has at the end of a word (ς) counts as σ, so that Σ, σ and ς are the same everywhere. Spaces stay.
//
// On its own, with no list: the script that makes the list (scripts/make-common-passwords.mjs) loads
// it under Node, so that entries are compared there as they are here.
// With its extension: that script loads this file under Node, which needs it.
import { normalisePassword } from "../../shared/setup.ts";

/** Each character of the password as it is compared. */
export function comparedCharacters(password: string): string[] {
  return Array.from(normalisePassword(password), (character) => character.toLowerCase().replace("ς", "σ"));
}

/** The password as it is compared, whole. */
export function comparedPassword(password: string): string {
  return comparedCharacters(password).join("");
}
