// The limits on requests with access tokens (story 1.19, build 7; D-7 steps 5 and 6, D-10; CG-04, CG-13, CG-14,
// CA-43), counted over a sliding minute in the installation object's memory alone: nothing is written to storage, so
// a restart of the object starts every count again. The gate asks this class in `admitToken`, the first decision on a
// token's request, and nowhere else, so that a request is counted once; the decision in the work's own step never
// asks it.
//
// - A token is limited to 300 requests a minute, and a person's tokens together to 600, ended ones of the last minute
//   included. A request over either is refused and not added; one past the limits counts, whatever is answered after it.
// - An address is limited to 20 tokens not accepted a minute; the 21st and later are refused and not added. A valid
//   token is never counted by its address. Requests whose address is not known share one key (`UNKNOWN_ADDRESS`).
// - A time counts while it is less than a minute old: `t` counts at `now` when `now - 60000 < t <= now`. A time ahead
//   of the clock (it stepped back) is dropped when its list is next read, so no request is held up for more than a
//   minute. A list left empty is removed, with its token's person.
// - At most 10,000 addresses are kept; a new one pushes out the one seen longest ago (`AddressRate`).
//
// The clock is the caller's: every method takes the time to count at and reads no clock of its own. A refusal is
// answered as its wait, in whole seconds, rounded up and at least 1, until the count falls below the limit that
// refused; the gate refuses with it. Nothing here is logged: no address, token id or count.
//
// `AddressRate`, the count by address alone, also counts the looks at password reset links (SCRUM-322,
// resetLinkStore.ts) and at invitations (SCRUM-291, invitationStore.ts), each with a count of its own; what an
// unknown address means there is that store's to say. This file imports nothing and has
// no constructor shorthand, so that tests/ loads it under `node --test`.

/** Requests a minute with one access token (CG-04). */
export const TOKEN_REQUESTS_PER_MINUTE = 300;
/** Requests a minute with one person's access tokens together (CG-13). */
export const PERSON_REQUESTS_PER_MINUTE = 600;
/** Tokens not accepted a minute from one address before the address is refused (CG-14). */
export const REFUSED_PER_ADDRESS_PER_MINUTE = 20;
/** The most addresses kept at once. */
export const ADDRESSES_KEPT = 10_000;

const MINUTE_MS = 60_000;

/** Requests by network address over the sliding minute, of which one address may make `limit`. */
export class AddressRate {
  /** Each address's times, in the order the addresses were last seen, the oldest first. */
  private readonly addresses = new Map<string, number[]>();
  /** When every list was last cleared of old times. */
  private sweptAt = Number.NEGATIVE_INFINITY;

  private readonly limit: number;

  /** `limit` is how many requests a minute one address may make. */
  constructor(limit: number) {
    this.limit = limit;
  }

  /** A request from `address` at `at`: null once it is counted, or the wait in seconds when the address already has `limit` in the minute. */
  count(address: string, at: number): number | null {
    this.sweep(at);
    const times = inMinute(this.addresses.get(address) ?? [], at);
    // Read or written, the address is now the one seen last.
    this.addresses.delete(address);
    if (times.length >= this.limit) {
      this.addresses.set(address, times);
      return waitFor(times, this.limit, at);
    }
    if (this.addresses.size >= ADDRESSES_KEPT) {
      const oldest = this.addresses.keys().next();
      if (!oldest.done) this.addresses.delete(oldest.value);
    }
    times.push(at);
    this.addresses.set(address, times);
    return null;
  }

  /** How many addresses are kept, for the tests of the bound. */
  size(): number {
    return this.addresses.size;
  }

  /** Once a minute, or when the clock has stepped back, removes the times that no longer count. */
  sweep(at: number): void {
    if (at - this.sweptAt < MINUTE_MS && at >= this.sweptAt) return;
    this.sweptAt = at;
    for (const [address, times] of [...this.addresses]) {
      const kept = inMinute(times, at);
      if (kept.length === 0) this.addresses.delete(address);
      else this.addresses.set(address, kept);
    }
  }
}

/** One token's times, oldest first, and the person who owns it. */
interface TokenTimes {
  owner: string;
  times: number[];
}

export class TokenRates {
  /** Each token with a time in the minute, by its id. */
  private readonly tokens = new Map<string, TokenTimes>();
  /** Each person's tokens with a time in the minute, by the person's account id. */
  private readonly people = new Map<string, Set<string>>();
  /** The tokens not accepted, by address (`AddressRate`). */
  private readonly refused = new AddressRate(REFUSED_PER_ADDRESS_PER_MINUTE);
  /** When every list was last cleared of old times. */
  private sweptAt = Number.NEGATIVE_INFINITY;

  /**
   * A token not accepted (unknown, malformed, expired, ended, or of an owner who is not active), from `address` at
   * `at`: null once it is counted, or the wait in seconds when the address already has 20 in the minute.
   */
  notAccepted(address: string, at: number): number | null {
    this.sweep(at);
    return this.refused.count(address, at);
  }

  /**
   * A request with a valid token of `owner` at `at`: null once it is counted, or the wait in seconds when the token
   * has 300 in the minute, else when the person's tokens have 600. The token's limit is asked first.
   */
  admit(tokenId: string, owner: string, at: number): number | null {
    this.sweep(at);
    const own = this.timesOf(tokenId, at);
    if (own.length >= TOKEN_REQUESTS_PER_MINUTE) return waitFor(own, TOKEN_REQUESTS_PER_MINUTE, at);
    const persons = [...(this.people.get(owner) ?? [])].flatMap((id) => this.timesOf(id, at));
    if (persons.length >= PERSON_REQUESTS_PER_MINUTE) return waitFor(persons.sort((a, b) => a - b), PERSON_REQUESTS_PER_MINUTE, at);
    const entry = this.tokens.get(tokenId);
    if (entry) entry.times.push(at);
    else {
      this.tokens.set(tokenId, { owner, times: [at] });
      this.people.set(owner, (this.people.get(owner) ?? new Set()).add(tokenId));
    }
    return null;
  }

  /** How many tokens, people and addresses are kept, for the tests of the bounds. */
  sizes(): { tokens: number; people: number; addresses: number } {
    return { tokens: this.tokens.size, people: this.people.size, addresses: this.refused.size() };
  }

  /** A token's times in the minute at `at`; its list, and its person's entry, removed when none is left. */
  private timesOf(tokenId: string, at: number): number[] {
    const entry = this.tokens.get(tokenId);
    if (!entry) return [];
    entry.times = inMinute(entry.times, at);
    if (entry.times.length === 0) this.forget(tokenId, entry.owner);
    return entry.times;
  }

  private forget(tokenId: string, owner: string): void {
    this.tokens.delete(tokenId);
    const tokens = this.people.get(owner);
    tokens?.delete(tokenId);
    if (tokens?.size === 0) this.people.delete(owner);
  }

  /**
   * Once a minute, or when the clock has stepped back, clears every list of the times that no longer count, so that
   * a token or an address never seen again does not stay in memory.
   */
  private sweep(at: number): void {
    if (at - this.sweptAt < MINUTE_MS && at >= this.sweptAt) return;
    this.sweptAt = at;
    for (const tokenId of [...this.tokens.keys()]) this.timesOf(tokenId, at);
    this.refused.sweep(at);
  }
}

/** The times that count at `at`: less than a minute old, and not ahead of it. */
function inMinute(times: readonly number[], at: number): number[] {
  return times.filter((time) => time > at - MINUTE_MS && time <= at);
}

/** Whole seconds, rounded up and at least 1, until fewer than `limit` of `times` (oldest first) count. */
function waitFor(times: readonly number[], limit: number, at: number): number {
  const leaving = times[times.length - limit] ?? at;
  return Math.max(1, Math.ceil((leaving + MINUTE_MS - at) / 1000));
}
