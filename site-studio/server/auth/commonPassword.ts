import { PASSWORD_MIN } from "../../shared/setup";
import { comparedCharacters } from "./comparedPassword";
import listText from "./common-passwords.txt?raw";

// Which new passwords are too easy to guess (story 12.2, AD-12): one of the common passwords, one
// character repeated, or a simple run of digits or letters. The whole password is judged, never a part
// of it. The check runs here, on the server, and asks no other service (INV-2); it says only yes or no,
// so nothing of the password goes into a reply or a log (INV-1). Ask it of a new password, after the
// rules of its length and the email, and before the password is hashed or anything is used up. A
// password already in use is never asked about.
//
// common-passwords.txt, beside this file, holds passwords that people have chosen often, one a line, as
// they are compared. Some are offensive: attackers try them, so they are refused like the others. It is
// made by scripts/make-common-passwords.mjs, never by hand; THIRD_PARTY_NOTICES.md names its source and
// licence. Only the server build holds it: never import this file from shared/ or src/.

let cached: ReadonlySet<string> | undefined;

/** The list, made ready at its first use and not while the server starts. */
export function commonPasswords(): ReadonlySet<string> {
  // A checkout may give the file Windows line ends.
  cached ??= new Set(listText.split(/\r?\n/).filter((entry) => entry.length >= PASSWORD_MIN));
  return cached;
}

/** True when every character is the same. */
function isOneCharacter(characters: string[]): boolean {
  return characters.every((character) => character === characters[0]);
}

const DIGITS = "0123456789";
const LETTERS = "abcdefghijklmnopqrstuvwxyz";

/**
 * True when `next` follows `previous` in a simple run going up (`step` 1) or down (-1): the next digit
 * or letter, from the last back to the first. Among the digits, where keyboards put 0 after 9, going up
 * may also go from 9 to 1, and going down from 1 to 9.
 */
function follows(previous: string, next: string, step: 1 | -1): boolean {
  for (const alphabet of [DIGITS, LETTERS]) {
    const from = alphabet.indexOf(previous);
    const to = alphabet.indexOf(next);
    if (previous.length !== 1 || next.length !== 1 || from < 0 || to < 0) continue;
    if (to === (from + step + alphabet.length) % alphabet.length) return true;
    if (alphabet === DIGITS && (step === 1 ? previous === "9" && next === "1" : previous === "1" && next === "9")) return true;
  }
  return false;
}

/** True when the characters are one simple run from the first to the last, in one direction. */
function isSimpleRun(characters: string[]): boolean {
  return ([1, -1] as const).some((step) =>
    characters.every((character, index) => index === 0 || follows(characters[index - 1]!, character, step)),
  );
}

/**
 * Whether a new password is too easy to guess. `list` is for tests; the server asks with the build's
 * own list.
 */
export function isTooEasyToGuess(password: string, list?: ReadonlySet<string>): boolean {
  const characters = comparedCharacters(password);
  if (characters.length === 0) return false;
  return isOneCharacter(characters) || isSimpleRun(characters) || (list ?? commonPasswords()).has(characters.join(""));
}
