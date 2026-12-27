// Story 1.18, spec 4: what the real SMTP run asks at the terminal (deploy/acceptance/smtp.mjs), and the
// checks of what is typed. The streams are passed in, so the tests type into stand-ins.
//
// - Nothing typed at a prompt is shown, not even its length, and no refusal repeats it. While no prompt is open
//   the terminal itself echoes what is typed or pasted, and this drops it: the run says at its start to wait.
// - In raw mode Ctrl+C arrives as the character 3, not as a signal: `onInterrupt` must do what SIGINT does.
// - Raw mode is put back however a prompt ends.
import { StringDecoder } from "node:string_decoder";
import { AcceptanceError } from "./two-step.mjs";

/** How long the input must be quiet before a prompt, and after a line break, for what is left of a paste to be dropped. */
const SETTLE_MS = 80;

/** Whether both streams are a terminal that can hide what is typed. */
export function isTerminal(input, output) {
  return input?.isTTY === true && output?.isTTY === true && typeof input.setRawMode === "function";
}

/**
 * Reads the characters typed, leaving out escape sequences (arrow keys, the marks around a paste, a title).
 * A sequence may be split between chunks; an Escape pressed alone takes nothing with it.
 */
function createCharacters() {
  const decoder = new StringDecoder("utf8");
  /** "" outside a sequence; "escape" after ESC; "control" in ESC [; "one" before ESC O's last; "text" in one ended by BEL or ESC \. */
  let inside = "";
  return (chunk) => {
    const characters = [];
    for (const character of decoder.write(Buffer.from(chunk))) {
      // Ctrl+C is never part of a sequence.
      if (character === "\x03") inside = "";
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

/**
 * The run's terminal: `readHidden(question)` answers a line, `readKey(question, keys)` one of `keys`. Both
 * reject when the run's `signal` aborts, on Ctrl+C (after `onInterrupt`) and when the input is closed.
 */
export function createTerminal({ input, output, onInterrupt, signal, settleMs = SETTLE_MS }) {
  /** Shows `question` once the input is quiet, then gives `take` each character until it answers `{ value }`. */
  function ask(question, take) {
    return new Promise((resolve, reject) => {
      const closed = () => new AcceptanceError("The terminal was closed.");
      if (signal?.aborted) return reject(new AcceptanceError("A prompt was interrupted."));
      if (input.readableEnded || input.destroyed) return reject(closed());
      const charactersOf = createCharacters();
      const wasRaw = Boolean(input.isRaw);
      let asked = false;
      let answer = null;
      let timer = null;
      let ended = false;
      const end = (settle, value) => {
        if (ended) return;
        ended = true;
        clearTimeout(timer);
        input.off("data", onData);
        input.off("end", onClosed);
        input.off("close", onClosed);
        input.off("error", onClosed);
        signal?.removeEventListener("abort", onAbort);
        try {
          // First: putting the mode back can throw, and an input left flowing would keep the process alive.
          input.pause();
          input.setRawMode(wasRaw);
          output.write("\n");
        } catch {
          // The terminal is gone.
        }
        settle(value);
      };
      const onClosed = () => end(reject, closed());
      const onAbort = () => end(reject, new AcceptanceError("A prompt was interrupted."));
      // What was typed before the question, and what is left of a paste after its line break, is dropped.
      const quiet = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (answer) return end(resolve, answer.value);
          asked = true;
          output.write(question);
        }, settleMs);
      };
      const onData = (chunk) => {
        for (const character of charactersOf(chunk)) {
          if (character === "\x03") {
            end(reject, new AcceptanceError("A prompt was interrupted."));
            onInterrupt();
            return;
          }
          if (asked && !answer) answer = take(character);
        }
        if (!asked || answer) quiet();
      };
      input.on("data", onData);
      input.on("end", onClosed);
      input.on("close", onClosed);
      input.on("error", onClosed);
      signal?.addEventListener("abort", onAbort, { once: true });
      // Without raw mode what is typed would be shown, so nothing is asked. Node tells it by an `error` event.
      try {
        input.setRawMode(true);
      } catch {
        onClosed();
      }
      if (ended) return;
      input.resume();
      quiet();
    });
  }

  return {
    readHidden(question) {
      const typed = [];
      return ask(question, (character) => {
        if (character === "\r" || character === "\n") return { value: typed.join("") };
        if (character === "\x7f" || character === "\b") typed.pop();
        else if (character >= " " || character === "\t") typed.push(character);
        return null;
      });
    },
    readKey(question, keys) {
      return ask(question, (character) => (keys.includes(character.toLowerCase()) ? { value: character.toLowerCase() } : null));
    },
  };
}

// The checks: `{ value }`, or `{ problem }` with fixed words. They follow shared/setup.ts and shared/email.ts,
// which a script run by Node alone cannot import; the tests check that the product takes what passes here.

const LIGHT_EMAIL = /^[^\s@\p{Cc}]+@[^\s@\p{Cc}.][^\s@\p{Cc}]*$/u;
const NOT_VISIBLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const count = (text) => [...text].length;

export function checkAddress(text) {
  const value = text.trim();
  return count(value) <= 254 && LIGHT_EMAIL.test(value) && !value.endsWith(".") ? { value } : { problem: "That is not an email address." };
}

/** A shorter user name than 6 characters could not be told from ordinary text, so it could not be kept out of the output. */
export function checkUser(text, address) {
  const value = text.trim() || address;
  return count(value) >= 6 && count(value) <= 256 && !NOT_VISIBLE.test(value) ? { value } : { problem: "The user name must have 6 to 256 visible characters." };
}

/** White space is left out: Google shows an app password in groups. */
export function checkPassword(text, user) {
  const value = text.replace(/\s/gu, "");
  if (count(value) < 8 || count(value) > 256 || NOT_VISIBLE.test(value)) return { problem: "The password must have 8 to 256 visible characters." };
  return value === user ? { problem: "The password cannot be the same as the user name." } : { value };
}
