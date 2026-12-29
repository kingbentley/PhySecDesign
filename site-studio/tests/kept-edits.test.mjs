import assert from "node:assert/strict";
import { test } from "node:test";
import {
  KEPT_KINDS, KEPT_MAX_AGE_MS, KEPT_PREFIX, keptCount, keptText, parseKept, purgeKept, removeKept, writeKept,
} from "../src/account/keptEdits.js";
import { PENDING_PREFIX, purgePending, writePendingName } from "../src/account/pendingInput.js";
import { ITEM_KINDS } from "../src/sync/itemKinds.js";

// The unsaved edits kept in the browser as the page goes for another account (version 6 story 2.3, story 5): the form of
// an entry, and its storage over a stand-in. The page's use of it is tested in browser-tests/another-account.spec.mjs.

const NOW = Date.UTC(2026, 11, 28, 12);
const edit = (more = {}) => ({ item: "obstruction", id: "wall-1", floorId: "floor-1", kind: "Wall", name: "North", place: "Building A · Ground floor", action: "change", version: 2, values: { height: 5 }, sent: [{ height: 4 }], base: { height: 3 }, ...more });
const entryOf = (edits = [edit()], more = {}) => ({ v: 1, projectId: "project-1", keptAt: NOW, edits, ...more });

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
const write = (storage, entry = entryOf(), accountId = "account-a") => writeKept({ storage, accountId, entry });
const keys = (storage) => [...storage.map.keys()];

test("The kinds an entry may hold are the kinds the page saves", () => {
  assert.deepEqual([...KEPT_KINDS].sort(), Object.keys(ITEM_KINDS).sort());
});

test("An entry of each form reads back as it was written", () => {
  const entries = [
    edit(),
    edit({ action: "add", version: null, values: { height: null, points: [] }, sent: [], base: undefined }),
    edit({ action: "add", version: null, sent: [{ height: 4 }], base: undefined }),
    edit({ action: "delete", version: null, values: undefined, sent: [{ height: 4 }], base: undefined }),
    edit({ action: "delete", values: undefined, sent: [null], base: undefined }),
    edit({ action: "delete", values: undefined, sent: [{ height: 4 }, null] }),
    edit({ action: "delete", values: undefined, sent: [], why: "access", deletionNotSaved: true, base: undefined }),
    edit({ action: "typed", values: undefined, sent: [], base: undefined, typed: [{ field: "Height above floor", text: "" }, { field: "Name", text: "x", isUnreadable: true }] }),
    edit({ why: "refused", line: "not saved: the height must be from 0 to 100." }),
    ...["access", "changed", "changedSince", "deleted", "deletedSince", "used"].map((why) => edit({ why })),
    edit({ item: "building", action: "add", version: null, sent: [], base: undefined, values: { name: "Annex" }, floor: { id: "floor-9", name: "Ground floor" } }),
    edit({ item: "capacity", floorId: null, place: "" }),
  ].map((one) => Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined)));
  const entry = entryOf(entries);
  assert.deepEqual(parseKept(keptText(entry)), entry);
});

test("Only the declared parts: an entry with anything else, or without what it needs, is no entry", () => {
  const bad = {
    "no JSON": "{",
    "not an object": "[]",
    "an unknown format": keptText(entryOf([edit()], { v: 2 })),
    "a part of its own": keptText(entryOf([edit()], { projectName: "Plant" })),
    "no project": keptText(entryOf([edit()], { projectId: "" })),
    "a time that is none": keptText(entryOf([edit()], { keptAt: "today" })),
    "no edits": keptText(entryOf([])),
    "an edit with a part of its own": keptText(entryOf([edit({ email: "a@b.test" })])),
    "an unknown kind": keptText(entryOf([edit({ item: "account" })])),
    "an unknown action": keptText(entryOf([edit({ action: "rename" })])),
    "a version that is none": keptText(entryOf([edit({ version: "2" })])),
    "values that are no object": keptText(entryOf([edit({ values: [1] })])),
    "a change without values": keptText(entryOf([edit({ values: undefined })])),
    "a typed edit without a text": keptText(entryOf([edit({ action: "typed", values: undefined, sent: [] })])),
    "a sending that is no object": keptText(entryOf([edit({ sent: [4] })])),
    "a reason that is none": keptText(entryOf([edit({ why: "because" })])),
    "a line without a refusal": keptText(entryOf([edit({ why: "access", line: "x" })])),
    "a floor with more than its identifier and name": keptText(entryOf([edit({ floor: { id: "f", name: "n", x: 1 } })])),
    "a typed text with a part of its own": keptText(entryOf([edit({ typed: [{ field: "Name", text: "a", value: 1 }] })])),
  };
  // What the page never writes (version 6 story 2.3, story 5, separate review).
  Object.assign(bad, {
    "a change without a version": keptText(entryOf([edit({ version: null, base: undefined })])),
    "a deletion without a version that nothing was sent for": keptText(entryOf([edit({ action: "delete", values: undefined, version: null, sent: [], base: undefined })])),
    "a deletion without a version that was taken back": keptText(entryOf([edit({ action: "delete", values: undefined, version: null, deletionNotSaved: true, base: undefined })])),
    "an unanswered change without the values it was made on": keptText(entryOf([edit({ base: undefined })])),
    "values it was made on with nothing sent": keptText(entryOf([edit({ sent: [] })])),
    "values it was made on with a deletion alone sent": keptText(entryOf([edit({ action: "delete", values: undefined, sent: [null] })])),
    "values it was made on that are no object": keptText(entryOf([edit({ base: [3] })])),
  });
  for (const name of ["__proto__", "constructor", "prototype"]) {
    for (const [part, plain] of [["values", { height: 5 }], ["sent", { height: 4 }], ["base", { height: 3 }]]) {
      const text = keptText(entryOf([edit()])).replace(JSON.stringify(plain), `{"${name}":{"x":1}}`);
      assert.ok(text.includes(name));
      bad[`${name} in ${part}`] = text;
    }
  }
  for (const [what, text] of Object.entries(bad)) assert.equal(parseKept(text), null, what);
  assert.equal(parseKept(null), null);
});

test("Written under the account and a part of its own, so that two pages never write over each other", () => {
  const storage = memoryStorage();
  assert.equal(write(storage), true);
  assert.equal(write(storage), true);
  assert.equal(keys(storage).length, 2);
  for (const key of keys(storage)) assert.match(key, /^site-survey-design:unsaved:account-a:[0-9a-f-]{36}$/);
  assert.ok(KEPT_PREFIX !== PENDING_PREFIX);
});

test("Nothing is left when the browser does not take all of it: it throws, is full, or does not give it back", () => {
  const failing = {
    "setItem throws": (storage) => { storage.setItem = () => { throw new Error("full"); }; },
    "a part is written and then it throws": (storage) => { storage.setItem = (key, value) => { storage.map.set(key, value.slice(0, 10)); throw new Error("full"); }; },
    "it takes the value and keeps none": (storage) => { storage.setItem = () => {}; },
    "it keeps a part of the value": (storage) => { storage.setItem = (key, value) => { storage.map.set(key, value.slice(0, 10)); }; },
    "reading it back throws": (storage) => { storage.getItem = () => { throw new Error("denied"); }; },
  };
  for (const [what, break_] of Object.entries(failing)) {
    const storage = memoryStorage({ "another-feature": "kept" });
    break_(storage);
    assert.equal(write(storage), false, what);
    assert.deepEqual(keys(storage), ["another-feature"], what);
  }
  assert.equal(writeKept({ storage: null, accountId: "account-a", entry: entryOf() }), false);
});

test("An entry that the form does not take is not written", () => {
  const storage = memoryStorage();
  assert.equal(write(storage, entryOf([])), false);
  assert.deepEqual(keys(storage), []);
});

test("The purge: 7 days old, from the future, unreadable and of an unknown format go, whoever's; younger ones and other keys stay", () => {
  const at = (age) => keptText(entryOf([edit()], { keptAt: NOW - age }));
  const storage = memoryStorage({
    [`${KEPT_PREFIX}account-a:young`]: at(KEPT_MAX_AGE_MS - 3_600_000),
    [`${KEPT_PREFIX}account-a:just`]: at(KEPT_MAX_AGE_MS - 1),
    [`${KEPT_PREFIX}account-a:old`]: at(KEPT_MAX_AGE_MS),
    [`${KEPT_PREFIX}account-b:future`]: at(-1),
    [`${KEPT_PREFIX}account-b:text`]: "no JSON",
    [`${KEPT_PREFIX}account-b:format`]: keptText(entryOf([edit()], { v: 9 })),
    "another-feature": "kept",
    [`${PENDING_PREFIX}account-a`]: JSON.stringify({ v: 1, items: { name: { value: "Ann", changedAt: NOW } } }),
  });
  assert.equal(KEPT_MAX_AGE_MS, 604_800_000);
  purgeKept({ storage, now: () => NOW });
  assert.deepEqual(keys(storage), [`${KEPT_PREFIX}account-a:young`, `${KEPT_PREFIX}account-a:just`, "another-feature", `${PENDING_PREFIX}account-a`]);
});

test("Neither purge takes the other's keys for its own", () => {
  const storage = memoryStorage();
  write(storage);
  writePendingName({ storage, accountId: "account-a", value: "Ann", changedAt: NOW });
  purgePending({ storage, now: NOW });
  purgeKept({ storage, now: () => NOW });
  assert.equal(keys(storage).length, 2);
});

test("The number of an account's kept edits, and their removal, leave every other account's", () => {
  const storage = memoryStorage();
  write(storage, entryOf([edit(), edit({ id: "wall-2" })]));
  write(storage);
  write(storage, entryOf(), "account-b");
  write(storage, entryOf([edit()], { keptAt: NOW - KEPT_MAX_AGE_MS }));
  assert.equal(keptCount({ storage, accountId: "account-a", now: NOW }), 3);
  assert.equal(keptCount({ storage, accountId: "account-b", now: NOW }), 1);
  assert.equal(keptCount({ storage, accountId: "account", now: NOW }), 0, "an identifier that begins another's is not that account");
  removeKept({ storage, accountId: "account-a" });
  assert.deepEqual(keys(storage).map((key) => key.split(":")[2]), ["account-b"]);
});

test("Storage that throws at every access stops nothing", () => {
  const storage = { get length() { throw new Error("denied"); }, key() { throw new Error("denied"); }, getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); }, removeItem() { throw new Error("denied"); } };
  assert.equal(write(storage), false);
  assert.equal(keptCount({ storage, accountId: "account-a", now: NOW }), 0);
  assert.doesNotThrow(() => { purgeKept({ storage, now: () => NOW }); removeKept({ storage, accountId: "account-a" }); });
});
