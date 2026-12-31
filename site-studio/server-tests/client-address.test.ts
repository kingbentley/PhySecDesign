import { afterEach, describe, expect, it, vi } from "vitest";
import { addressKey, canonicalAddress, clientAddress, clientAddressKey, ipv6Groups, resetTrustedProxiesNotice, UNKNOWN_ADDRESS } from "../server/api/clientAddress";
import { requestPlace, sessionClient } from "../server/api/handlers";

// The address a set-up attempt is counted under (story 1.2, CA-05; deferred item from spec 1):
// IPv4 whole, IPv6 by its /64, anything else in one shared bucket.

describe("counted client address", () => {
  it("keeps an IPv4 address whole", () => {
    expect(addressKey("198.51.100.7")).toBe("198.51.100.7");
    expect(addressKey(" 203.0.113.255 ")).toBe("203.0.113.255");
  });

  it("groups IPv6 addresses by their /64 prefix, however they are written", () => {
    const key = "2001:db8:aa:bb::/64";
    for (const address of [
      "2001:db8:aa:bb::1",
      "2001:0DB8:00AA:00BB:0000:0000:0000:0001",
      "2001:db8:aa:bb:ffff:ffff:ffff:ffff",
      "2001:db8:aa:bb:1:2:3:4",
      "2001:db8:aa:bb::",
      "2001:db8:aa:bb::1%eth0",
    ]) {
      expect(addressKey(address), address).toBe(key);
    }
    expect(addressKey("2001:db8:aa:bc::1")).toBe("2001:db8:aa:bc::/64");
    expect(addressKey("::1")).toBe("0:0:0:0::/64");
    expect(addressKey("2001:db8::")).toBe("2001:db8:0:0::/64");
  });

  it("counts an IPv4-mapped IPv6 address as its IPv4 address", () => {
    expect(addressKey("::ffff:192.0.2.10")).toBe("192.0.2.10");
    expect(addressKey("::ffff:c000:20a")).toBe("192.0.2.10");
  });

  it("puts a missing or unreadable address in the shared bucket", () => {
    for (const raw of [null, "", "   ", "not an address", "256.1.1.1", "1.2.3", "1::2::3", "12345::1", "1:2:3:4:5:6:7:8:9", ":1", "1:::2", "::ffff:999.0.0.1"]) {
      expect(addressKey(raw), String(raw)).toBe(UNKNOWN_ADDRESS);
    }
  });

  it("parses the eight groups of an IPv6 address", () => {
    expect(ipv6Groups("1:2:3:4:5:6:7:8")).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(ipv6Groups("1::8")).toEqual([1, 0, 0, 0, 0, 0, 0, 8]);
    expect(ipv6Groups("::")).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(ipv6Groups("1:2:3:4:5:6:7::8")).toBeNull();
  });

  it("reads the address from CF-Connecting-IP only", () => {
    const request = (headers: Record<string, string>) => new Request("https://survey.acme.test/", { headers });
    expect(clientAddressKey(request({ "cf-connecting-ip": "2001:db8:1:2::9" }), {})).toBe("2001:db8:1:2::/64");
    expect(clientAddressKey(request({ "x-forwarded-for": "198.51.100.1" }), {})).toBe(UNKNOWN_ADDRESS);
    expect(clientAddressKey(request({}), {})).toBe(UNKNOWN_ADDRESS);
  });
});

// Where the address comes from (story 1.19, spec 1; D-11). `TRUSTED_PROXIES` being present at all says
// "self-hosted": then the runtime's own `request.cf.clientIp` is believed, and `X-Forwarded-For` only
// behind a listed proxy. The forms of `clientIp` are those seen with workerd 1.20261117.1.

const FORGED = { "cf-connecting-ip": "203.0.113.66", "x-forwarded-for": "203.0.113.67, 203.0.113.68" };

/** A request as a Worker receives it; `clientIp` undefined leaves `request.cf` without one. */
function arriving(clientIp: unknown, headers: Record<string, string> = FORGED): Request {
  const request = new Request("https://survey.acme.test/", { headers });
  Object.defineProperty(request, "cf", { value: clientIp === undefined ? {} : { clientIp } });
  return request;
}

/** The address found behind the list `proxies`, for a connection from `clientIp` with `forwarded`. */
const behind = (proxies: string | null, clientIp: unknown, forwarded?: string) =>
  clientAddress(arriving(clientIp, forwarded === undefined ? FORGED : { ...FORGED, "x-forwarded-for": forwarded }), { TRUSTED_PROXIES: proxies });

/**
 * Whether the list takes in the address: only then is the forwarded one believed. That one is of the other
 * family, so that a range as wide as 0.0.0.0/0 does not take it in too.
 */
function listed(proxies: string, address: string): boolean {
  const forwarded = address.includes(".") ? "2001:db8::77" : "192.0.2.77";
  return behind(proxies, address.includes(":") ? `[${address}]:4000` : `${address}:4000`, forwarded) === forwarded;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the address without TRUSTED_PROXIES (Cloudflare, the test runtimes)", () => {
  it("is CF-Connecting-IP, whatever else the request holds", () => {
    expect(clientAddress(arriving("192.0.2.1:4000"), {})).toBe("203.0.113.66");
    expect(clientAddress(arriving("192.0.2.1:4000", { "x-forwarded-for": "203.0.113.67" }), {})).toBeNull();
  });

  it("does not depend on HOST_KIND", () => {
    expect(clientAddress(arriving("192.0.2.1:4000"), { HOST_KIND: "selfhost" } as {})).toBe("203.0.113.66");
    expect(clientAddress(arriving("192.0.2.1:4000"), { HOST_KIND: "cloudflare", TRUSTED_PROXIES: "" } as {})).toBe("192.0.2.1");
  });
});

describe("the address self-hosted", () => {
  it("is the connection's with an empty list, null or a value that is no text, whatever the headers say", () => {
    for (const proxies of ["", "   ", null, undefined, 7, ["192.0.2.1"]]) {
      expect(clientAddress(arriving("192.0.2.1:4000"), { TRUSTED_PROXIES: proxies } as { TRUSTED_PROXIES: string }), String(proxies)).toBe("192.0.2.1");
    }
  });

  it("is not known without a connection's address, also with a list, and never a header", () => {
    const none = [undefined, null, 5, "", "unix:/run/site.sock", "unix:", "not an address", "192.0.2.1:", "192.0.2.1:x", "192.0.2.1:123456", "192.0.2.256:80", "[::1]", "[::1]:", "::1", "[192.0.2.1]:80", "[1::2::3]:80", " 192.0.2.1:80"];
    for (const clientIp of none) {
      for (const proxies of ["", "0.0.0.0/0, ::/0", null]) expect(behind(proxies, clientIp), `${String(clientIp)} with ${String(proxies)}`).toBeNull();
    }
    const bare = new Request("https://survey.acme.test/", { headers: FORGED });
    expect(clientAddress(bare, { TRUSTED_PROXIES: "" })).toBeNull();
    Object.defineProperty(bare, "cf", { value: null });
    expect(clientAddress(bare, { TRUSTED_PROXIES: "" })).toBeNull();
    expect(clientAddressKey(bare, { TRUSTED_PROXIES: "" })).toBe(UNKNOWN_ADDRESS);
  });

  it("takes the port off IPv4 and IPv6", () => {
    expect(behind("", "192.0.2.1:65535")).toBe("192.0.2.1");
    expect(behind("", "192.0.2.1")).toBe("192.0.2.1");
    expect(behind("", "[2001:db8::5]:4000")).toBe("2001:db8::5");
    expect(clientAddressKey(arriving("[2001:db8:1:2::5]:4000"), { TRUSTED_PROXIES: "" })).toBe("2001:db8:1:2::/64");
    // As seen on a dual-stack socket: an IPv4 client, and a link-local one with its zone.
    expect(clientAddressKey(arriving("[::ffff:192.0.2.1]:4000"), { TRUSTED_PROXIES: "" })).toBe("192.0.2.1");
    expect(requestPlace(arriving("[fe80::1%15]:4000"), { TRUSTED_PROXIES: "" }).address).toBe("fe80::1");
  });

  it("is the same one for a session's place and the count", () => {
    const env = { TRUSTED_PROXIES: "192.0.2.1/32" };
    const request = arriving("192.0.2.1:4000", { ...FORGED, "x-forwarded-for": "203.0.113.67, 198.51.100.9" });
    expect(clientAddressKey(request, env)).toBe("198.51.100.9");
    expect(requestPlace(request, env)).toEqual({ address: "198.51.100.9", city: null, country: null });
    expect(sessionClient(request, env).address).toBe("198.51.100.9");
  });
});

describe("X-Forwarded-For", () => {
  it("behind a listed proxy, is read from its end up to the first that is not a listed proxy", () => {
    expect(behind("192.0.2.1", "192.0.2.1:4000", "198.51.100.1, 198.51.100.2")).toBe("198.51.100.2");
    expect(behind("192.0.2.1, 198.51.100.2", "192.0.2.1:4000", "198.51.100.1, 198.51.100.2")).toBe("198.51.100.1");
    expect(behind("192.0.2.1", "192.0.2.1:4000", "  198.51.100.2\t")).toBe("198.51.100.2");
    expect(behind("192.0.2.1", "192.0.2.1:4000", "2001:db8::9")).toBe("2001:db8::9");
    // What stands before the one found is the client's own, and is not looked at.
    expect(behind("192.0.2.1", "192.0.2.1:4000", "nonsense,, 198.51.100.2")).toBe("198.51.100.2");
  });

  it("sent as more than one header line, is one list in the order of the lines: the last line's last entry counts", () => {
    const headers = new Headers({ "x-forwarded-for": "198.51.100.1, 198.51.100.2" });
    headers.append("x-forwarded-for", "198.51.100.3, 198.51.100.4");
    const request = new Request("https://survey.acme.test/", { headers });
    Object.defineProperty(request, "cf", { value: { clientIp: "192.0.2.1:4000" } });
    expect(clientAddress(request, { TRUSTED_PROXIES: "192.0.2.1" })).toBe("198.51.100.4");
    expect(clientAddress(request, { TRUSTED_PROXIES: "192.0.2.1, 198.51.100.3, 198.51.100.4" })).toBe("198.51.100.2");
  });

  it("through a proxy that is not listed, is not read", () => {
    expect(behind("192.0.2.2/32", "192.0.2.1:4000", "198.51.100.1")).toBe("192.0.2.1");
  });

  it("from a client inside a listed range, is believed, as the configuration's comment warns", () => {
    expect(behind("192.0.2.0/24", "192.0.2.200:4000", "198.51.100.1")).toBe("198.51.100.1");
  });

  it("with only listed proxies, with an entry that is no address, or absent, leaves the connection's address", () => {
    const proxies = "192.0.2.1, 198.51.100.2";
    for (const forwarded of ["198.51.100.2", "198.51.100.2, 192.0.2.1", "", " , ", "198.51.100.1,", "198.51.100.1, unknown", "198.51.100.1, unknown, 198.51.100.2", "198.51.100.1:80", "[2001:db8::9]", "[2001:db8::9]:80"]) {
      expect(behind(proxies, "192.0.2.1:4000", forwarded), forwarded).toBe("192.0.2.1");
    }
    expect(clientAddress(arriving("192.0.2.1:4000", { "cf-connecting-ip": "203.0.113.66" }), { TRUSTED_PROXIES: proxies })).toBe("192.0.2.1");
  });
});

// Story 2.21 (D-3): the bundled web server connects by a Unix socket. The runtime then gives no `clientIp` and
// does give the peer's `clientUid`, and `clientPid` only for a process it can see (workerd 1.20261117.1).
describe("a connection over a Unix socket (`unix` in the list)", () => {
  /** A request whose `request.cf` is `cf`. */
  function peer(cf: unknown, forwarded?: string): Request {
    const headers = new Headers({ "cf-connecting-ip": "203.0.113.66" });
    if (forwarded !== undefined) headers.set("x-forwarded-for", forwarded);
    const request = new Request("https://survey.acme.test/", { headers });
    Object.defineProperty(request, "cf", { value: cf });
    return request;
  }
  const UNIX = { clientUid: 65532 };
  const find = (proxies: string, cf: unknown, forwarded?: string) => clientAddress(peer(cf, forwarded), { TRUSTED_PROXIES: proxies });

  it("is the address its X-Forwarded-For gives: the last that is no listed proxy", () => {
    expect(find("unix", UNIX, "198.51.100.7")).toBe("198.51.100.7");
    expect(find("unix", { clientPid: 12, clientUid: 0 }, "2001:db8::9")).toBe("2001:db8::9");
    expect(find(" unix ", UNIX, "198.51.100.1, 198.51.100.2")).toBe("198.51.100.2");
    expect(find("unix, 198.51.100.2", UNIX, "198.51.100.1, 198.51.100.2")).toBe("198.51.100.1");
    expect(clientAddressKey(peer(UNIX, "2001:db8:1:2::5"), { TRUSTED_PROXIES: "unix" })).toBe("2001:db8:1:2::/64");
    expect(requestPlace(peer(UNIX, "198.51.100.7"), { TRUSTED_PROXIES: "unix" }).address).toBe("198.51.100.7");
  });

  it("is not known without a readable X-Forwarded-For, and never the header's text", () => {
    for (const forwarded of [undefined, "", " , ", "unix", "unknown", "not an address", "198.51.100.1,", "198.51.100.1, unknown", "198.51.100.1:80", "[2001:db8::9]"]) {
      expect(find("unix", UNIX, forwarded), String(forwarded)).toBeNull();
    }
    expect(find("unix, 198.51.100.2", UNIX, "198.51.100.2"), "only listed proxies").toBeNull();
    expect(clientAddressKey(peer(UNIX), { TRUSTED_PROXIES: "unix" })).toBe(UNKNOWN_ADDRESS);
  });

  it("is not believed when `unix` is not listed", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const proxies of ["", "0.0.0.0/0, ::/0", "UNIX", "unix:", "unix/32"]) {
      expect(find(proxies, UNIX, "198.51.100.7"), proxies).toBeNull();
    }
  });

  it("is one only when the runtime says so: an address, or no user of a peer, is something else", () => {
    for (const cf of [{}, null, undefined, { clientPid: 12 }, { clientUid: -1 }, { clientUid: 1.5 }, { clientUid: "65532" }, { clientIp: "", clientUid: 0 }, { clientIp: null, clientUid: 0 }, { clientIp: "unix:", clientUid: 0 }, { clientIp: "nonsense", clientUid: 0 }]) {
      expect(find("unix", cf, "198.51.100.7"), JSON.stringify(cf)).toBeNull();
    }
    // A network connection stays the connection's own, whatever else it holds.
    for (const cf of [{ clientIp: "192.0.2.1:4000" }, { clientIp: "192.0.2.1:4000", clientUid: 65532 }]) {
      expect(find("unix", cf, "198.51.100.7"), JSON.stringify(cf)).toBe("192.0.2.1");
    }
    expect(find("unix, 192.0.2.1", { clientIp: "192.0.2.1:4000" }, "198.51.100.7")).toBe("198.51.100.7");
  });

  it("is read by nothing on Cloudflare, where the list is absent", () => {
    expect(clientAddress(peer(UNIX, "198.51.100.7"), {})).toBe("203.0.113.66");
  });

  it("is no entry that is logged as unreadable", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(find("unix, 203.0.113.0/24", UNIX, "198.51.100.7")).toBe("198.51.100.7");
    expect(log).not.toHaveBeenCalled();
  });
});

describe("the list of trusted proxies", () => {
  it("takes in a range's first and last address and not their neighbours", () => {
    for (const [range, inside, outside] of [
      ["10.1.2.3/32", ["10.1.2.3"], ["10.1.2.2", "10.1.2.4"]],
      ["10.1.2.3", ["10.1.2.3"], ["10.1.2.2", "10.1.2.4"]],
      ["10.1.2.0/23", ["10.1.2.0", "10.1.3.255"], ["10.1.1.255", "10.1.4.0"]],
      ["10.1.2.77/28", ["10.1.2.64", "10.1.2.79"], ["10.1.2.63", "10.1.2.80"]],
      ["128.0.0.0/1", ["128.0.0.0", "255.255.255.255"], ["127.255.255.255"]],
      ["0.0.0.0/0", ["0.0.0.0", "255.255.255.255", "::ffff:1.2.3.4"], ["::", "2001:db8::1"]],
      ["fd00::5/128", ["fd00::5", "FD00:0:0::0005"], ["fd00::4", "fd00::6"]],
      ["fd00::5", ["fd00::5"], ["fd00::6"]],
      ["fd00:0:0:8::/61", ["fd00:0:0:8::", "fd00:0:0:f:ffff:ffff:ffff:ffff"], ["fd00:0:0:7:ffff:ffff:ffff:ffff", "fd00:0:0:10::"]],
      ["::/0", ["::", "ffff::1"], ["10.1.2.3", "::ffff:10.1.2.3"]],
    ] as const) {
      for (const address of inside) expect(listed(range, address), `${range} takes in ${address}`).toBe(true);
      for (const address of outside) expect(listed(range, address), `${range} leaves out ${address}`).toBe(false);
    }
  });

  it("treats an IPv4-mapped address as its IPv4 address, on either side", () => {
    expect(listed("10.1.2.3/32", "::ffff:10.1.2.3")).toBe(true);
    expect(listed("::ffff:10.1.2.3", "10.1.2.3")).toBe(true);
    expect(listed("::ffff:a01:203/128", "10.1.2.3")).toBe(true);
    expect(listed("::ffff:10.1.2.0/120", "10.1.2.255")).toBe(true);
    expect(listed("::ffff:10.1.2.0/120", "10.1.3.0")).toBe(false);
    expect(listed("::ffff:0:0/96", "203.0.113.1")).toBe(true);
    expect(listed("::ffff:0:0/95", "203.0.113.1")).toBe(false);
    expect(behind("10.1.2.3, 10.1.2.4", "10.1.2.3:4000", "198.51.100.1, ::ffff:10.1.2.4")).toBe("198.51.100.1");
  });

  it("leaves out an entry it cannot read, with one log line that names its place and not the value", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const bad = ["proxy.test", "10.0.0.0/33", "fd00::/129", "10.0.0.0/", "10.0.0.0/-1", "10.0.0.0/8/8", "10.0.0.0 /8", "10.0.0.0/+8", "10.0.0.0/1e1", "/8", "fe80::1%eth0", "fe80::1%eth0/64", "10.0.0", "[fd00::1]", "10.0.0.1:80", ""];
    const list = [...bad, "192.0.2.1", ""].join(",");
    for (let time = 0; time < 3; time += 1) expect(behind(list, "192.0.2.1:4000", "198.51.100.1")).toBe("198.51.100.1");
    expect(log.mock.calls).toEqual([...bad.map((_, at) => at + 1), bad.length + 2].map((entry) => [JSON.stringify({ event: "trusted_proxy_unreadable", entry })]));
    expect(listed(list, "10.0.0.1")).toBe(false);
  });

  it("logs nothing for a blank list, and reads a changed value again", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const blank of ["", " \t "]) expect(behind(blank, "192.0.2.1:4000")).toBe("192.0.2.1");
    expect(listed("192.0.2.1", "192.0.2.1")).toBe(true);
    expect(listed("192.0.2.2", "192.0.2.1")).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });
});

// Build 7 (the rulings on build 1's questions): a self-hosted server without the `TRUSTED_PROXIES` line says so once,
// an IPv4-mapped address is stored and shown as plain IPv4, and `clientAddressKey` cannot be called without `env`.

describe("a self-hosted server without the TRUSTED_PROXIES line (build 7)", () => {
  const notice = JSON.stringify({ event: "trusted_proxies_missing" });

  it("logs one line, once, naming no address; with the line, or without the runtime's own address, none", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    resetTrustedProxiesNotice();
    expect(clientAddress(arriving("[::1]:4000"), { TRUSTED_PROXIES: "" })).toBe("::1");
    expect(clientAddress(arriving(undefined), {})).toBe("203.0.113.66");
    expect(clientAddress(arriving(7), {})).toBe("203.0.113.66");
    expect(log).not.toHaveBeenCalled();
    for (const clientIp of ["192.0.2.1:4000", "[2001:db8::5]:4000", "unix:/run/site.sock"]) {
      expect(clientAddress(arriving(clientIp), {}), "the rule itself stays: the header").toBe("203.0.113.66");
    }
    expect(log.mock.calls).toEqual([[notice]]);
  });

  it("the line says it again in a new isolate, which the reset stands for", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (let time = 0; time < 2; time += 1) {
      resetTrustedProxiesNotice();
      clientAddressKey(arriving("192.0.2.1:4000"), {});
      clientAddressKey(arriving("192.0.2.1:4000"), {});
    }
    expect(log.mock.calls).toEqual([[notice], [notice]]);
  });
});

describe("an IPv4-mapped address (build 7)", () => {
  it("is stored and shown as plain IPv4, however it is written", () => {
    for (const written of ["::ffff:192.0.2.7", "::FFFF:c000:207", "0:0:0:0:0:ffff:c000:207", "0000:0000:0000:0000:0000:ffff:192.0.2.7", "::ffff:c000:207%eth0", " ::ffff:192.0.2.7 "]) {
      expect(canonicalAddress(written), written).toBe("192.0.2.7");
    }
    expect(requestPlace(arriving("[::ffff:192.0.2.1]:4000"), { TRUSTED_PROXIES: "" }).address, "an IPv4 client of a dual-stack socket").toBe("192.0.2.1");
    expect(requestPlace(arriving(undefined, { "cf-connecting-ip": "::ffff:198.51.100.3" }), {}).address).toBe("198.51.100.3");
  });

  it("is that only when mapped: other IPv6 addresses that hold an IPv4 one stay IPv6", () => {
    for (const [written, shown] of [
      ["::c000:207", "::c000:207"],
      ["64:ff9b::192.0.2.7", "64:ff9b::c000:207"],
      ["::fffe:c000:207", "::fffe:c000:207"],
      ["1::ffff:c000:207", "1::ffff:c000:207"],
      ["::ffff:0:c000:207", "::ffff:0:c000:207"],
    ]) {
      expect(canonicalAddress(written), written).toBe(shown);
    }
  });
});

describe("clientAddressKey's env (build 7)", () => {
  it("is required", () => {
    const request = new Request("https://survey.acme.test/", { headers: { "cf-connecting-ip": "192.0.2.1" } });
    // The type is the rule, so this call is only compiled, never run.
    // @ts-expect-error: without env Cloudflare's header would be read, which self-hosted anyone can send.
    const withoutEnv = () => clientAddressKey(request);
    expect(typeof withoutEnv).toBe("function");
  });
});

// `clientAddressKey`'s `env` is required (build 7), and without it the header anyone can send self-hosted would be
// believed. So the product's calls are read as text too, for one that passes something else.
describe("the one place that reads an address (source)", () => {
  const sources = Object.entries(
    import.meta.glob<string>(["../server/**/*.{ts,mts,js,mjs}"], { query: "?raw", import: "default", eager: true }),
  ).filter(([file]) => file !== "../server/api/clientAddress.ts");
  const READS = /cf-connecting-ip|x-forwarded-for|\bclientIp\b/i;
  /** The text without its comments, imports and the functions' own declarations. */
  const code = (text: string) =>
    text
      .replace(/^\s*\/\*[\s\S]*?\*\//gm, "")
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/^import\b[^;]*;/gm, "")
      .replace(/\bfunction (?:clientAddress|clientAddressKey|requestPlace|sessionClient)\b/g, "");
  /** How often the functions that find an address are named, called or not. */
  const uses = (text: string) => code(text).match(/\b(?:clientAddress|clientAddressKey|requestPlace|sessionClient)\b/g)?.length ?? 0;
  /** Their calls, each with its arguments, which may hold parentheses one deep. */
  const calls = (text: string) =>
    [...code(text).matchAll(/\b(?:clientAddress|clientAddressKey|requestPlace|sessionClient)\(((?:[^()]|\([^()]*\))*)\)/g)].map((call) => call[1]!);
  const withoutEnv = (text: string) => calls(text).filter((given) => !/,\s*env\s*,?\s*$/.test(given));
  /** A use that is no call `calls` can read: one with deeper arguments, or the function passed on. */
  const unread = (text: string) => uses(text) - calls(text).length;

  it("no other file of the server names an address header or the runtime's address", () => {
    expect(sources.length).toBeGreaterThan(20);
    expect(sources.filter(([, text]) => READS.test(text)).map(([file]) => file)).toEqual([]);
  });

  it("every call in the server passes env", () => {
    expect(sources.flatMap(([, text]) => calls(text)).length).toBeGreaterThanOrEqual(13);
    expect(sources.filter(([, text]) => withoutEnv(text).length > 0).map(([file]) => file)).toEqual([]);
    expect(sources.filter(([, text]) => unread(text) !== 0).map(([file]) => file)).toEqual([]);
  });

  it("would catch a call without it", () => {
    expect(withoutEnv("a(clientAddressKey(context.request)); requestPlace(context.request, env); sessionClient(of(request));")).toEqual(["context.request", "of(request)"]);
    expect(unread("clientAddressKey(context.request, env);")).toBe(0);
    for (const missed of ["clientAddressKey(of(first(requests)));", "requests.map(clientAddressKey);", "const find = requestPlace;"]) {
      expect(withoutEnv(missed), missed).toEqual([]);
      expect(unread(missed), missed).toBe(1);
    }
  });
});
