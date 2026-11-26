// The device label of a session (story 1.6, D-4): "‹browser› on ‹system›", made from the
// `User-Agent` header by a fixed rule list, with no dependency. Only the label is stored; the raw
// header is never stored, logged or returned. The words are wording.md's "Device words".
//
// The first rule that matches wins, so the order matters: Edge, Opera and Samsung Internet send
// "Chrome" and "Safari" too, Chrome on an iPhone sends "Safari", and an iPhone sends "Mac OS X".
//
// A known limit: since iPadOS 13 an iPad's Safari sends a Mac's header by default, so it is named
// "Safari on macOS"; only an iPad that sends "iPad" is named "iPad". Nothing in the header tells
// the two apart.

/** The most characters of the header read; the rest is ignored. */
export const USER_AGENT_MAX = 512;
/** The longest label the rule list can answer is well under this. */
export const DEVICE_LABEL_MAX = 60;

const UNKNOWN_BROWSER = "Unknown browser";
const UNKNOWN_SYSTEM = "unknown system";

const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(?:e|A|iOS)?\//, "Edge"],
  [/\bOPR\/|\bOPiOS\/|\bOpera\b/, "Opera"],
  [/\bFirefox\/|\bFxiOS\//, "Firefox"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\bChrome\/|\bCriOS\/|\bChromium\//, "Chrome"],
  [/\bSafari\//, "Safari"],
];

const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/\biPhone\b|\biPod\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bAndroid\b/, "Android"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bWindows\b/, "Windows"],
  [/\bMacintosh\b|\bMac OS X\b/, "macOS"],
  [/\bLinux\b/, "Linux"],
];

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every label `deviceLabel` can answer, and nothing else: what the store accepts as a device. */
export const DEVICE_LABEL_PATTERN = new RegExp(
  `^(?:${[...BROWSERS.map(([, name]) => name), UNKNOWN_BROWSER].map(escape).join("|")}) on (?:${[...SYSTEMS.map(([, name]) => name), UNKNOWN_SYSTEM]
    .map(escape)
    .join("|")})$`,
);

/** The label for a `User-Agent` header, or null when none (or only spaces) was sent. */
export function deviceLabel(userAgent: string | null | undefined): string | null {
  if (typeof userAgent !== "string") return null;
  const text = userAgent.slice(0, USER_AGENT_MAX);
  if (text.trim() === "") return null;
  const browser = BROWSERS.find(([rule]) => rule.test(text))?.[1] ?? UNKNOWN_BROWSER;
  const system = SYSTEMS.find(([rule]) => rule.test(text))?.[1] ?? UNKNOWN_SYSTEM;
  return `${browser} on ${system}`;
}
