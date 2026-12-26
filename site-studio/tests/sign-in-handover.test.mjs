// SCRUM-321: the reset notice and two-step offer handed across a reload (src/signInHandover.js). The
// reload itself is tested in browser-tests/reset-page.spec.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SIGN_IN_HANDOVER_KEY, takeSignInHandover, writeSignInHandover } from "../src/signInHandover.js";

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

const NOW = 1_800_000_000_000;
const passwordReset = { by: "Ann Admin", at: "2026-12-05T10:00:00.000Z" };

test("what is written is taken once, holding only the account, the notice and the offer", () => {
  const storage = memoryStorage();
  writeSignInHandover({ storage, accountId: "acc-1", passwordReset: { ...passwordReset, token: "x" }, offerTwoStep: true, password: "x", now: NOW });
  assert.deepEqual(JSON.parse(storage.map.get(SIGN_IN_HANDOVER_KEY)), { accountId: "acc-1", at: NOW, passwordReset, offerTwoStep: true });
  assert.deepEqual(takeSignInHandover({ storage, now: NOW + 500 }), { accountId: "acc-1", passwordReset, offerTwoStep: true });
  assert.equal(storage.map.size, 0);
  assert.equal(takeSignInHandover({ storage, now: NOW + 500 }), null);
});

test("with neither a notice nor an offer nothing is written", () => {
  const storage = memoryStorage();
  writeSignInHandover({ storage, accountId: "acc-1", passwordReset: undefined, offerTwoStep: false, now: NOW });
  assert.equal(storage.map.size, 0);
});

test("an entry a minute old is taken; an older one and one dated in the future are removed and dropped", () => {
  for (const [at, kept] of [[NOW - 60_000, true], [NOW - 60_001, false], [NOW + 1, false]]) {
    const storage = memoryStorage({ [SIGN_IN_HANDOVER_KEY]: JSON.stringify({ accountId: "acc-1", at, offerTwoStep: true }) });
    assert.deepEqual(takeSignInHandover({ storage, now: NOW }), kept ? { accountId: "acc-1", offerTwoStep: true } : null, String(at - NOW));
    assert.equal(storage.map.size, 0, String(at - NOW));
  }
});

test("a malformed entry is removed and dropped", () => {
  const odd = [
    "not json",
    "null",
    "[]",
    JSON.stringify({ at: NOW, offerTwoStep: true }),
    JSON.stringify({ accountId: "acc-1", offerTwoStep: true }),
    JSON.stringify({ accountId: "acc-1", at: String(NOW), offerTwoStep: true }),
    JSON.stringify({ accountId: "acc-1", at: NOW, passwordReset: { by: "Ann Admin", at: "yesterday" } }),
    JSON.stringify({ accountId: "acc-1", at: NOW, passwordReset: null }),
  ];
  for (const text of odd) {
    const storage = memoryStorage({ [SIGN_IN_HANDOVER_KEY]: text });
    assert.equal(takeSignInHandover({ storage, now: NOW }), null, text);
    assert.equal(storage.map.size, 0, text);
  }
});

test("storage that is missing or throws hands nothing over and does not throw", () => {
  const throwing = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("denied"); },
    removeItem() { throw new Error("denied"); },
  };
  for (const storage of [null, throwing]) {
    writeSignInHandover({ storage, accountId: "acc-1", offerTwoStep: true, now: NOW });
    assert.equal(takeSignInHandover({ storage, now: NOW }), null);
  }
});
