// What is typed at a hidden prompt, for both acceptance prompts: `createAskHidden` (two-step.mjs) and
// `createTerminal` (smtp-prompts.mjs). One reader for each prompt, fed the chunks of a raw-mode terminal.
import { StringDecoder } from "node:string_decoder";

/**
 * Reads the characters typed, leaving out escape sequences (arrow keys, the marks around a paste, a title).
 * A sequence may be split between chunks. An Escape, or Alt, before [ O ] P _ or ^ opens one too, and what
 * is typed after it is lost until the sequence ends; Enter, Ctrl+C and Ctrl+D always end it, and are read.
 */
export function createCharacters() {
  const decoder = new StringDecoder("utf8");
  /** "" outside a sequence; "escape" after ESC; "control" in ESC [; "one" before ESC O's last; "text" in one ended by BEL or ESC \. */
  let inside = "";
  return (chunk) => {
    const characters = [];
    for (const character of decoder.write(Buffer.from(chunk))) {
      // Enter, Ctrl+C and Ctrl+D are never part of a sequence.
      if (character === "\r" || character === "\n" || character === "\x03" || character === "\x04") inside = "";
      else if (inside === "escape") {
        inside = { "[": "control", O: "one", "]": "text", P: "text", _: "text", "^": "text" }[character] ?? "";
        if (inside !== "" || character === "\\") continue;
      } else if (inside === "control") {
        if (character >= "@" && character <= "~") inside = "";
        continue;
      } else if (inside === "one") {
        inside = "";
        continue;
      } else if (inside === "text") {
        if (character === "\x07") inside = "";
        else if (character === "\x1b") inside = "escape";
        continue;
      }
      if (character === "\x1b") inside = "escape";
      else characters.push(character);
    }
    return characters;
  };
}
