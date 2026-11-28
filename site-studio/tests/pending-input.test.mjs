import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PENDING_MAX_AGE_MS,
  PENDING_PREFIX,
  entryShouldGo,
  newestChange,
  parseEntry,
  pendingExpired,
  pendingKey,
  purgePending,
  readPendingName,
  removePending,
  removePendingIfEquals,
  removedEntryHolds,
  removedName,
  writePendingName,
} from "../src/account/pendingInput.js";

// Pending input bound to its account (story 1.6, spec 8; D-14, CA-20, CA-48). The browser parts are
// tested in browser-tests/pending-input.spec.mjs; here, the pure rules over a stand-in storage.

/** A `localStorage` stand-in over a Map, with `length` and `key(i)` as the real one has. */
function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() { return map.size; },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

/** A storage whose every access throws, as a private window's may. */
const throwingStorage = {
  get length() { throw new Error("denied"); },
  key() { throw new Error("denied"); },
  getItem() { throw new Error("denied"); },
  setItem() { throw new Error("denied"); },
  removeItem() { throw new Error("denied"); },
};

const entry = (value, changedAt) => JSON.stringify({ v: 1, items: { name: { value, changedAt } } });
const NOW = 1_800_000_000_000;

test("the key is the prefix and the account's identifier, and the limit is pinned at 604 800 000 ms", () => {
  assert.equal(PENDING_PREFIX, "site-survey-design:pending:");
  assert.equal(pendingKey("acc-1"), "site-survey-design:pending:acc-1");
  assert.equal(PENDING_MAX_AGE_MS, 604_800_000);
});

test("an entry 604 799 999 ms old is kept, and one 604 800 000 ms old is removed", () => {
  assert.equal(entryShouldGo(entry("Ann", NOW - 604_799_999), NOW), false);
  assert.equal(entryShouldGo(entry("Ann", NOW - 604_800_000), NOW), true);
  assert.equal(entryShouldGo(entry("Ann", NOW), NOW), false);
  assert.equal(pendingExpired(NOW - 604_799_999, NOW), false);
  assert.equal(pendingExpired(NOW - 604_800_000, NOW), true);
  assert.equal(pendingExpired(NOW + 1, NOW), true);
});

test("an entry dated in the future, or malformed, is removed", () => {
  assert.equal(entryShouldGo(entry("Ann", NOW + 1), NOW), true);
  for (const bad of [
    "not json",
    "null",
    "[]",
    JSON.stringify({ v: 2, items: { name: { value: "Ann", changedAt: NOW } } }),
    JSON.stringify({ v: 1 }),
    JSON.stringify({ v: 1, items: {} }),
    JSON.stringify({ v: 1, items: { name: { value: 5, changedAt: NOW } } }),
    JSON.stringify({ v: 1, items: { name: { value: "Ann", changedAt: "yesterday" } } }),
    JSON.stringify({ v: 1, items: { name: { value: "Ann" } } }),
    JSON.stringify({ v: 1, items: { name: { value: "Ann", changedAt: NOW }, password: { value: "x", changedAt: NOW } } }),
    JSON.stringify({ v: 1, items: { name: { value: "Ann", changedAt: NOW }, extra: true } }),
  ]) {
    assert.equal(parseEntry(bad), null, bad);
    assert.equal(entryShouldGo(bad, NOW), true, bad);
  }
});

test("the age is the newest changedAt among the items", () => {
  // One kind of item today (the name); the rule is written for the newest of them.
  const parsed = parseEntry(entry("Ann", NOW - 10));
  assert.deepEqual(parsed, { name: { value: "Ann", changedAt: NOW - 10 } });
  // Items of more than one kind, as the rule allows for later fields: the newest decides.
  assert.equal(newestChange({ name: { changedAt: NOW - PENDING_MAX_AGE_MS }, later: { changedAt: NOW - 5 } }), NOW - 5);
});

test("the purge removes old, malformed and future entries under the prefix, keeps fresh ones and every other key", () => {
  const storage = memoryStorage({
    [pendingKey("old")]: entry("Old", NOW - PENDING_MAX_AGE_MS),
    [pendingKey("fresh")]: entry("Fresh", NOW - 6 * 24 * 60 * 60 * 1000),
    [pendingKey("bad")]: "{",
    [pendingKey("future")]: entry("Future", NOW + 60_000),
    "physec-other": entry("Not ours", NOW - PENDING_MAX_AGE_MS * 2),
  });
  purgePending({ storage, now: NOW });
  assert.deepEqual([...storage.map.keys()].sort(), [pendingKey("fresh"), "physec-other"].sort());
});

test("the purge, the reads and the writes never throw when storage throws", () => {
  assert.doesNotThrow(() => purgePending({ storage: throwingStorage, now: NOW }));
  assert.equal(readPendingName({ storage: throwingStorage, accountId: "a", now: NOW }), null);
  assert.equal(writePendingName({ storage: throwingStorage, accountId: "a", value: "Ann", changedAt: NOW }), false);
  assert.doesNotThrow(() => removePending({ storage: throwingStorage, accountId: "a" }));
  assert.doesNotThrow(() => removePendingIfEquals({ storage: throwingStorage, accountId: "a", value: "Ann" }));
  assert.doesNotThrow(() => purgePending({ storage: null, now: NOW }));
  assert.equal(readPendingName({ storage: null, accountId: "a", now: NOW }), null);
});

test("an entry is written as { v: 1, items: { name: { value, changedAt } } } and read only for its own account", () => {
  const storage = memoryStorage();
  assert.equal(writePendingName({ storage, accountId: "a", value: "Ann", changedAt: NOW }), true);
  assert.deepEqual(JSON.parse(storage.getItem(pendingKey("a"))), { v: 1, items: { name: { value: "Ann", changedAt: NOW } } });
  assert.deepEqual(readPendingName({ storage, accountId: "a", now: NOW }), { value: "Ann", changedAt: NOW });
  assert.equal(readPendingName({ storage, accountId: "b", now: NOW }), null);
});

test("a read re-checks the age: an entry 7 days old is removed and not answered", () => {
  const storage = memoryStorage({ [pendingKey("a")]: entry("Ann", NOW - PENDING_MAX_AGE_MS) });
  assert.equal(readPendingName({ storage, accountId: "a", now: NOW }), null);
  assert.equal(storage.getItem(pendingKey("a")), null);
});

test("compare and delete: the entry goes only when it still holds this tab's value", () => {
  const storage = memoryStorage({ [pendingKey("a")]: entry("Bea's typing", NOW) });
  removePendingIfEquals({ storage, accountId: "a", value: "Ann's typing" });
  assert.notEqual(storage.getItem(pendingKey("a")), null, "another tab's later value is kept");
  removePendingIfEquals({ storage, accountId: "a", value: "Bea's typing" });
  assert.equal(storage.getItem(pendingKey("a")), null);
});

test("the sign-out's removal takes only that account's key", () => {
  const storage = memoryStorage({ [pendingKey("a")]: entry("Ann", NOW), [pendingKey("b")]: entry("Bob", NOW) });
  removePending({ storage, accountId: "a" });
  assert.equal(storage.getItem(pendingKey("a")), null);
  assert.notEqual(storage.getItem(pendingKey("b")), null);
});

test("a removed entry's name is read from the storage event's old value, or null", () => {
  assert.equal(removedName(entry("Ann", NOW)), "Ann");
  assert.equal(removedName(null), null);
  assert.equal(removedName("{"), null);
});

test("the purge reads the clock after reading each entry, so a draft another tab writes meanwhile is not taken as future-dated (pull request 14, review round 1)", () => {
  let clock = NOW;
  const storage = memoryStorage({ [pendingKey("a")]: entry("Ann", NOW - 10), [pendingKey("b")]: "placeholder" });
  const getItem = storage.getItem;
  storage.getItem = (key) => {
    // Another tab writes B's entry after the purge started, just before it is read.
    if (key === pendingKey("b")) storage.map.set(key, entry("Bea", NOW + 5));
    const text = getItem(key);
    clock += 10;
    return text;
  };
  purgePending({ storage, now: () => clock });
  assert.notEqual(storage.map.get(pendingKey("b")), undefined, "the fresh entry is kept");
  assert.notEqual(storage.map.get(pendingKey("a")), undefined);
  // An entry dated after the clock read for it still goes.
  const later = memoryStorage({ [pendingKey("c")]: entry("Cal", NOW + 60_000) });
  purgePending({ storage: later, now: () => NOW });
  assert.equal(later.map.get(pendingKey("c")), undefined);
  // A fixed time is still accepted.
  const fixed = memoryStorage({ [pendingKey("d")]: entry("Dee", NOW - PENDING_MAX_AGE_MS) });
  purgePending({ storage: fixed, now: NOW });
  assert.equal(fixed.map.get(pendingKey("d")), undefined);
});

test("a removal matches this tab's draft only when the removed entry held the same value and the same changedAt (review round 1)", () => {
  const mine = { value: "Robin H.", changedAt: NOW };
  assert.equal(removedEntryHolds(entry("Robin H.", NOW), mine), true);
  // The same text written again later: a newer draft, kept.
  assert.equal(removedEntryHolds(entry("Robin H.", NOW - 1000), mine), false);
  assert.equal(removedEntryHolds(entry("Robin", NOW), mine), false);
  assert.equal(removedEntryHolds(null, mine), false);
  assert.equal(removedEntryHolds("{", mine), false);
  assert.equal(removedEntryHolds(entry("Robin H.", NOW), null), false);
});
