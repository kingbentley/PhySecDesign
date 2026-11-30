import { describe, expect, it } from "vitest";
import { DEVICE_LABEL_MAX, DEVICE_LABEL_PATTERN, deviceLabel, USER_AGENT_MAX } from "../server/auth/device";

// The device label of a session (story 1.6, spec 2a; D-4, wording.md "Device words"): "‹browser› on
// ‹system›" from the `User-Agent` by a fixed rule list, the input bounded to 512 characters and the
// answer at most 60. The raw header is never stored (session-store.test.ts checks storage).
// The strings below are the forms these browsers send.

const REAL_BROWSERS: [string, string, string][] = [
  [
    "Chrome on Windows",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Chrome on Windows",
  ],
  [
    "Edge on Windows",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
    "Edge on Windows",
  ],
  ["Firefox on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Windows"],
  [
    "Opera on Windows",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0",
    "Opera on Windows",
  ],
  [
    "Safari on a Mac",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
    "Safari on macOS",
  ],
  [
    "Chrome on a Mac",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Chrome on macOS",
  ],
  ["Firefox on a Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on macOS"],
  [
    "Safari on an iPhone",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
    "Safari on iPhone",
  ],
  [
    "Chrome on an iPhone",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
    "Chrome on iPhone",
  ],
  [
    "Firefox on an iPhone",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15",
    "Firefox on iPhone",
  ],
  [
    "Edge on an iPhone",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.2903.68 Mobile/15E148 Safari/605.1.15",
    "Edge on iPhone",
  ],
  [
    "Safari on an iPad",
    "Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1",
    "Safari on iPad",
  ],
  [
    "Chrome on Android",
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    "Chrome on Android",
  ],
  [
    "Samsung Internet on Android",
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
    "Samsung Internet on Android",
  ],
  ["Firefox on Android", "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0", "Firefox on Android"],
  [
    "Edge on Android",
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0",
    "Edge on Android",
  ],
  [
    "Chrome on ChromeOS",
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Chrome on ChromeOS",
  ],
  ["Firefox on Linux", "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Linux"],
  [
    "Chrome on Linux",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Chrome on Linux",
  ],
];

describe("the device label (D-4)", () => {
  for (const [what, userAgent, label] of REAL_BROWSERS) {
    it(`names ${what} "${label}"`, () => {
      expect(deviceLabel(userAgent)).toBe(label);
    });
  }

  it("names what it does not know \"Unknown browser\" and \"unknown system\"", () => {
    expect(deviceLabel("curl/8.5.0")).toBe("Unknown browser on unknown system");
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) SomeTool/1.0")).toBe("Unknown browser on Windows");
    expect(deviceLabel("Mozilla/5.0 (PlayStation; PlayStation 5/2.26) AppleWebKit/605.1.15 (KHTML, like Gecko)")).toBe("Unknown browser on unknown system");
  });

  it("answers null when no header was sent", () => {
    expect(deviceLabel(null)).toBeNull();
    expect(deviceLabel(undefined)).toBeNull();
    expect(deviceLabel("")).toBeNull();
    expect(deviceLabel("   ")).toBeNull();
  });

  it("reads only the first 512 characters of the header", () => {
    expect(USER_AGENT_MAX).toBe(512);
    const padding = "x".repeat(USER_AGENT_MAX);
    // The browser and system names come after the bound, so neither is read.
    expect(deviceLabel(`${padding} (Windows NT 10.0) Chrome/131.0.0.0`)).toBe("Unknown browser on unknown system");
    // Within the bound they are.
    expect(deviceLabel(`(Windows NT 10.0) Chrome/131.0.0.0 ${padding}`)).toBe("Chrome on Windows");
    expect(deviceLabel(`(Windows NT 10.0) Chrome/131.0.0.0 ${"y".repeat(100_000)}`)).toBe("Chrome on Windows");
  });

  it("answers at most 60 characters, always one of the label forms, and never any of the header's own text", () => {
    expect(DEVICE_LABEL_MAX).toBe(60);
    const distinctive = "ZebraProbe/7.7.7-distinctive";
    const inputs = [...REAL_BROWSERS.map(([, userAgent]) => `${userAgent} ${distinctive}`), distinctive, `${"Chrome/".repeat(100)}${distinctive}`];
    for (const input of inputs) {
      const label = deviceLabel(input)!;
      expect(label.length, input).toBeLessThanOrEqual(DEVICE_LABEL_MAX);
      expect(DEVICE_LABEL_PATTERN.test(label), label).toBe(true);
      expect(label).not.toContain("ZebraProbe");
    }
  });

  it("accepts only its own label forms in the pattern the store checks", () => {
    expect(DEVICE_LABEL_PATTERN.test("Samsung Internet on unknown system")).toBe(true);
    expect(DEVICE_LABEL_PATTERN.test("Unknown browser on iPad")).toBe(true);
    expect(DEVICE_LABEL_PATTERN.test("Chrome on Windows ")).toBe(false);
    expect(DEVICE_LABEL_PATTERN.test("Netscape on Windows")).toBe(false);
    expect(DEVICE_LABEL_PATTERN.test(REAL_BROWSERS[0]![1])).toBe(false);
  });
});
