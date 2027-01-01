// The network address of a request: the one it is counted under (CA-05) and the one a session shows.
// `clientAddress` finds it, and nothing else in the server reads an address header (story 1.19, D-11).
//
// On Cloudflare the client's address is the `CF-Connecting-IP` header, which Cloudflare sets on
// every request and a client cannot override. Self-hosted, anyone can send that header, so it is
// never read there: the address is the connection's own, which workerd gives in
// `request.cf.clientIp` and a client cannot set. Only when that is a proxy listed in
// `TRUSTED_PROXIES` is `X-Forwarded-For` read. A self-hosted configuration is known by that value
// being there at all, also empty. The bundled web server (story 2.21, D-3) connects by a Unix socket,
// which has no address: the list names it with the word `unix`; story 2.22 adds an operator's own
// proxy. A server that runs self-hosted without
// that line, known by the runtime's own `clientIp`, still believes the header, and says so in one log line
// (story 1.19, build 7).
//
// Under Wrangler's local runtime (Miniflare), a request that arrives without `CF-Connecting-IP` is
// given the client's address, 127.0.0.1, so it is counted under that known address. Only where no
// address is known does every request share the one unknown bucket.
//
// An IPv6 client usually controls a whole /64, so IPv6 addresses are counted by their /64 prefix;
// IPv4 addresses (including IPv4-mapped IPv6) are counted whole.

const CLOUDFLARE_ADDRESS_HEADER = "cf-connecting-ip";
const FORWARDED_HEADER = "x-forwarded-for";
/** The bucket shared by requests whose address is absent or unreadable. */
export const UNKNOWN_ADDRESS = "unknown";

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const HEXTET = /^[0-9a-f]{1,4}$/;

/** The eight 16-bit groups of an IPv6 address, or null if it is not one. */
export function ipv6Groups(text: string): number[] | null {
  let value = text.toLowerCase();
  // A zone index (fe80::1%eth0) names an interface, not part of the address.
  const zone = value.indexOf("%");
  if (zone !== -1) value = value.slice(0, zone);
  // An IPv4 tail (::ffff:192.0.2.1) is rewritten as its two groups.
  const lastColon = value.lastIndexOf(":");
  if (lastColon === -1) return null;
  const last = value.slice(lastColon + 1);
  if (last.includes(".")) {
    if (!IPV4.test(last)) return null;
    const [a, b, c, d] = last.split(".").map(Number) as [number, number, number, number];
    value = value.slice(0, lastColon + 1) + (((a << 8) | b).toString(16) + ":" + ((c << 8) | d).toString(16));
  }
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === "") return [];
    const groups = part.split(":");
    if (!groups.every((group) => HEXTET.test(group))) return null;
    return groups.map((group) => parseInt(group, 16));
  };
  const head = parse(halves[0] ?? "");
  const tail = halves.length === 2 ? parse(halves[1] ?? "") : [];
  if (!head || !tail) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  const missing = 8 - head.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...new Array<number>(missing).fill(0), ...tail];
}

/** The last two groups of an IPv4-mapped IPv6 address, which hold its IPv4 address; null for any other. */
function mappedGroups(groups: number[]): [number, number] | null {
  const mapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  return mapped ? [groups[6] ?? 0, groups[7] ?? 0] : null;
}

/**
 * The key a request's address is counted under: an IPv4 address as it is, an IPv6 address as its
 * /64 prefix (`2001:db8:1:2::/64`), an IPv4-mapped IPv6 address as its IPv4 address, and anything
 * else as the shared unknown bucket.
 */
export function addressKey(raw: string | null): string {
  const text = raw?.trim() ?? "";
  if (text === "") return UNKNOWN_ADDRESS;
  if (IPV4.test(text)) return text;
  const groups = ipv6Groups(text);
  if (!groups) return UNKNOWN_ADDRESS;
  const mapped = mappedGroups(groups);
  if (mapped) {
    const [high, low] = mapped;
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join(".");
  }
  return groups.slice(0, 4).map((group) => group.toString(16)).join(":") + "::/64";
}

/** What of the Worker's `env` decides where the address comes from. */
export interface AddressEnv {
  TRUSTED_PROXIES?: string | null;
}

/**
 * The address a request came from, as it was written, or null when it is not known. With
 * `TRUSTED_PROXIES` in `env`, whatever its value, the server is self-hosted: the connection's own
 * address, or behind a listed proxy the last `X-Forwarded-For` entry that is not a listed proxy. A
 * Unix socket's connection has no address: it is null unless the list holds `unix` and the header gives one.
 * Without it: Cloudflare's header.
 */
export function clientAddress(request: Request, env: AddressEnv): string | null {
  if (!("TRUSTED_PROXIES" in env)) {
    if (!trustedProxiesNoticed && typeof runtimeAddress(request) === "string") {
      trustedProxiesNoticed = true;
      console.error(JSON.stringify({ event: "trusted_proxies_missing" }));
    }
    return request.headers.get(CLOUDFLARE_ADDRESS_HEADER);
  }
  const connection = connectionAddress(request);
  // Without an address only a peer the runtime itself names as one of a Unix socket can be a listed proxy.
  if (connection === null && !isUnixPeer(request)) return null;
  const proxies = trustedProxies(env.TRUSTED_PROXIES);
  if (connection === null ? !proxies.unix : !isListed(connection, proxies.ranges)) return connection;
  const forwarded = request.headers.get(FORWARDED_HEADER)?.split(",") ?? [];
  for (const entry of forwarded.reverse()) {
    const address = entry.trim();
    // Nothing before an entry that is not an address can be relied on either.
    if (!addressBits(address)) return connection;
    if (!isListed(address, proxies.ranges)) return address;
  }
  return connection;
}

/**
 * The connection's address, which workerd writes as `192.0.2.1:4000` or `[2001:db8::1]:4000` (seen
 * with 1.20261117.1; an IPv4 client of a dual-stack socket as `[::ffff:192.0.2.1]:4000`), without its
 * port. Null for anything else, such as a Unix socket.
 */
function connectionAddress(request: Request): string | null {
  const value = runtimeAddress(request);
  if (typeof value !== "string") return null;
  const v6 = /^\[([^\]]+)\]:\d{1,5}$/.exec(value)?.[1];
  if (v6 !== undefined) return ipv6Groups(v6) ? v6 : null;
  const v4 = value.replace(/:\d{1,5}$/, "");
  return IPV4.test(v4) ? v4 : null;
}

/**
 * Whether the runtime says that the connection is one of a Unix socket: it gives no network address
 * (`clientIp`) and it does give the user of the process at the other end (`clientUid`; seen with workerd
 * 1.20261117.1, which leaves out `clientPid` for a process it cannot see, as one in another container).
 * A client cannot set either. Anything else that lacks an address is not believed to be a Unix socket.
 */
function isUnixPeer(request: Request): boolean {
  if (runtimeAddress(request) !== undefined) return false;
  const uid = (request as { cf?: { clientUid?: unknown } | null }).cf?.clientUid;
  return typeof uid === "number" && Number.isInteger(uid) && uid >= 0;
}

/** An address as its 16-bit groups: two for IPv4, also when written as IPv4-mapped IPv6, else eight. */
function addressBits(text: string): number[] | null {
  // IPv4 is read through its mapped form, so that both ways of writing it give the same groups.
  const groups = ipv6Groups(IPV4.test(text) ? `::ffff:${text}` : text);
  return groups && (mappedGroups(groups) ?? groups);
}

/** A trusted proxy, or a range of them: the groups of an address and how many leading bits count. */
interface ProxyRange {
  groups: number[];
  prefix: number;
}

/** One entry of `TRUSTED_PROXIES`, an address or `address/prefix`; null when it cannot be read. */
function proxyRange(entry: string): ProxyRange | null {
  // A zone names an interface of one machine, so it has no place in a list of addresses.
  if (entry.includes("%")) return null;
  const [address = "", prefixText, ...rest] = entry.split("/");
  if (rest.length > 0) return null;
  const written = IPV4.test(address) ? 32 : 128;
  const groups = addressBits(address);
  if (!groups) return null;
  if (prefixText !== undefined && !/^\d+$/.test(prefixText)) return null;
  const prefix = prefixText === undefined ? written : Number(prefixText);
  if (prefix > written) return null;
  if (groups.length === 8 || written === 32) return { groups, prefix };
  // A mapped address: an IPv4 range from 96 bits on. A wider one is IPv6's, so it takes in no IPv4.
  return prefix >= 96 ? { groups, prefix: prefix - 96 } : { groups: [0, 0, 0, 0, 0, 0xffff, ...groups], prefix };
}

function isInRange(address: number[], { groups, prefix }: ProxyRange): boolean {
  if (address.length !== groups.length) return false;
  return groups.every((group, index) => {
    const bits = Math.min(Math.max(prefix - index * 16, 0), 16);
    const mask = (0xffff << (16 - bits)) & 0xffff;
    return ((address[index] ?? 0) & mask) === (group & mask);
  });
}

function isListed(address: string, proxies: ProxyRange[]): boolean {
  const bits = addressBits(address);
  return bits !== null && proxies.some((range) => isInRange(bits, range));
}

/** The entry of the list that stands for a connection over a Unix socket (story 2.21, D-3). */
const UNIX_ENTRY = "unix";

/** What the list names: ranges of addresses, and whether a Unix socket's peer is a proxy. */
interface Proxies {
  ranges: ProxyRange[];
  unix: boolean;
}

/** The list last read, with its text: the value is the same for a Worker's whole life. */
let lastRead: { text: string; proxies: Proxies } = { text: "", proxies: { ranges: [], unix: false } };

/**
 * `TRUSTED_PROXIES`: addresses, ranges and the word `unix`, separated by commas. An entry that cannot be
 * read is left out and logged by its place in the list, never by its value.
 */
function trustedProxies(value: unknown): Proxies {
  const text = typeof value === "string" ? value : "";
  if (text === lastRead.text) return lastRead.proxies;
  const proxies: Proxies = { ranges: [], unix: false };
  if (text.trim() !== "") {
    text.split(",").forEach((entry, index) => {
      if (entry.trim() === UNIX_ENTRY) {
        proxies.unix = true;
        return;
      }
      const range = proxyRange(entry.trim());
      if (range) proxies.ranges.push(range);
      else console.error(JSON.stringify({ event: "trusted_proxy_unreadable", entry: index + 1 }));
    });
  }
  lastRead = { text, proxies };
  return proxies;
}

/** What the self-hosted runtime gives as the connection's address, whatever its form; Cloudflare gives none. */
function runtimeAddress(request: Request): unknown {
  return (request as { cf?: { clientIp?: unknown } | null }).cf?.clientIp;
}

/**
 * Whether this isolate has logged that it runs self-hosted without the `TRUSTED_PROXIES` line (story 1.19, build 7;
 * the product owner's ruling on build 1's question 1). The line names no address and nothing of the request.
 */
let trustedProxiesNoticed = false;

/** Lets a test see the line again, as a new isolate would. Used by tests only. */
export function resetTrustedProxiesNotice(): void {
  trustedProxiesNoticed = false;
}

/**
 * The counted address of a request. `env` is required (story 1.19, build 7): without it Cloudflare's header
 * would be read, which self-hosted anyone can send (client-address.test.ts also checks every call).
 */
export function clientAddressKey(request: Request, env: AddressEnv): string {
  return addressKey(clientAddress(request, env));
}

// The address and place a session shows (story 1.6, D-4). The address is stored and shown in
// canonical form, rebuilt from the parsed value, so text after a zone's `%` or any other form of the
// same address never reaches storage. It is the address `clientAddress` finds, so self-hosted a
// client cannot choose it either, unless it stands inside a range listed in `TRUSTED_PROXIES`.

/** The longest city kept for a session, in characters. */
export const SESSION_CITY_MAX = 80;
/** Country codes Cloudflare sends for an unknown country (`XX`) and for Tor (`T1`). */
const NOT_A_COUNTRY = new Set(["XX", "T1"]);

/**
 * The canonical text of an address, or null when it is not one: IPv4 as four decimal parts; IPv6
 * from its eight groups, the zone dropped, in lower case, without leading zeros, and with the
 * longest run of two or more zero groups (the first, of equal runs) written `::`, as RFC 5952
 * section 4 does. An IPv4-mapped address (`::ffff:192.0.2.1`, in any form `ipv6Groups` reads) is
 * written as the plain IPv4 address it holds (story 1.19, build 7; the product owner's ruling on
 * build 1's question 2), as `addressKey` already counts it: self-hosted, workerd gives an IPv4 client
 * of a dual-stack socket in that form, and Cloudflare sends the client's IPv4 address as it is.
 */
export function canonicalAddress(raw: string | null | undefined): string | null {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (text === "") return null;
  if (IPV4.test(text)) return text.split(".").map(Number).join(".");
  const groups = ipv6Groups(text);
  if (!groups) return null;
  const mapped = mappedGroups(groups);
  if (mapped) {
    const [high, low] = mapped;
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join(".");
  }
  let start = -1;
  let length = 0;
  for (let index = 0; index < groups.length; ) {
    if (groups[index] !== 0) {
      index += 1;
      continue;
    }
    let end = index;
    while (end < groups.length && groups[end] === 0) end += 1;
    if (end - index > length) [start, length] = [index, end - index];
    index = end;
  }
  const hex = (part: number[]) => part.map((group) => group.toString(16)).join(":");
  if (length < 2) return hex(groups);
  return `${hex(groups.slice(0, start))}::${hex(groups.slice(start + length))}`;
}

/**
 * The place a session shows (CA-17): the country only as two capital letters other than `XX` and
 * `T1`; the city only as a non-empty string of at most 80 characters, and only with a valid country.
 */
export function sessionPlace(city: unknown, country: unknown): { city: string | null; country: string | null } {
  const validCountry = typeof country === "string" && /^[A-Z]{2}$/.test(country) && !NOT_A_COUNTRY.has(country) ? country : null;
  if (validCountry === null) return { city: null, country: null };
  const validCity = typeof city === "string" && city !== "" && [...city].length <= SESSION_CITY_MAX ? city : null;
  return { city: validCity, country: validCountry };
}
