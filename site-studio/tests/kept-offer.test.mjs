import assert from "node:assert/strict";
import { test } from "node:test";
import { KEPT_MAX_AGE_MS, KEPT_PREFIX, keptText, parseKept, readKept, takeKept } from "../src/account/keptEdits.js";
import { createKeptWatch, keptNotices, noticeText, opensOnlyProject, groupKept } from "../src/account/keptOffer.js";

// What is offered of the kept edits, and to whom (version 6 story 2.3, story 6; E03-REQ-25, 27, 30; INV-1, INV-2,
// INV-5): every account, page and order of events, without a page. The page's use of it is tested in
// browser-tests/kept-offer.spec.mjs.

const NOW = Date.UTC(2026, 11, 28, 12);
const DAY = 24 * 3_600_000;
const edit = (id, more = {}) => ({ item: "obstruction", id, floorId: "floor-1", kind: "Wall", name: id, place: "Building A · Ground floor", action: "change", version: 2, values: { height: 5 }, sent: [], ...more });
const entryOf = (projectId, ids, keptAt = NOW) => ({ v: 1, projectId, keptAt, edits: ids.map((id) => edit(id)) });
const keyOf = (account, n) => `${KEPT_PREFIX}${account}:${n}`;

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
const stored = (entries) => memoryStorage(Object.fromEntries(entries.map(([key, entry]) => [key, keptText(entry)])));
const names = (groups) => groups.flatMap(({ rows }) => rows.map(({ edit: one }) => one.id));

test("The entries read are the account's own, oldest first, and none that is to go", () => {
  const storage = stored([
    [keyOf("a", 1), entryOf("p1", ["late"], NOW - 1)],
    [keyOf("a", 2), entryOf("p1", ["early"], NOW - DAY)],
    [keyOf("a", 3), entryOf("p1", ["old"], NOW - KEPT_MAX_AGE_MS)],
    [keyOf("a", 4), entryOf("p1", ["future"], NOW + 1)],
    [keyOf("b", 5), entryOf("p1", ["theirs"])],
    [keyOf("aa", 6), entryOf("p1", ["another"])],
  ]);
  storage.setItem(keyOf("a", 7), "{");
  storage.setItem("other", "x");
  assert.deepEqual(readKept({ storage, accountId: "a", now: NOW }).map(({ entry }) => entry.edits[0].id), ["early", "late"]);
  assert.deepEqual(readKept({ storage, accountId: null, now: NOW }), []);
  assert.deepEqual(readKept({ storage: null, accountId: "a", now: NOW }), []);
});

test("Edits go one by one: the rest of an entry stays under its key with its time, and an entry with none left goes", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"], NOW - DAY)], [keyOf("a", 2), entryOf("p1", ["three"])], [keyOf("b", 3), entryOf("p1", ["one"])]]);
  takeKept({ storage, accountId: "a", refs: [{ key: keyOf("a", 1), item: "obstruction", id: "one" }, { key: keyOf("a", 2), item: "obstruction", id: "three" }, { key: keyOf("b", 3), item: "obstruction", id: "one" }] });
  assert.deepEqual([...storage.map.keys()].sort(), [keyOf("a", 1), keyOf("b", 3)], "another account's entry is not touched");
  assert.deepEqual(parseKept(storage.getItem(keyOf("a", 1))), entryOf("p1", ["two"], NOW - DAY));
  assert.deepEqual(parseKept(storage.getItem(keyOf("b", 3))), entryOf("p1", ["one"]));
  // The same identifier of another kind is another edit.
  takeKept({ storage, accountId: "a", refs: [{ key: keyOf("a", 1), item: "device", id: "two" }] });
  assert.equal(parseKept(storage.getItem(keyOf("a", 1))).edits.length, 1);
});

test("An edit is taken by its entry, its kind and its identifier: the same item in another entry stays (E03-REQ-27)", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])], [keyOf("a", 2), entryOf("p1", ["one", "three"])]]);
  const refs = [{ key: keyOf("a", 1), item: "obstruction", id: "one" }, { key: keyOf("a", 2), item: "obstruction", id: "three" }];
  assert.deepEqual(takeKept({ storage, accountId: "a", refs }), refs);
  assert.deepEqual([1, 2].map((n) => parseKept(storage.getItem(keyOf("a", n))).edits.map(({ id }) => id)), [["two"], ["one"]]);
});

test("What was really taken out is answered, so that nothing is put back that also stays in the offer", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])], [keyOf("a", 2), entryOf("p1", ["three"])], [keyOf("b", 3), entryOf("p1", ["four"])]]);
  const ref = (account, n, id) => ({ key: keyOf(account, n), item: "obstruction", id });
  storage.setItem = () => { throw new Error("full"); };
  const refs = [ref("a", 1, "one"), ref("a", 2, "three"), ref("a", 9, "gone"), ref("b", 3, "four")];
  assert.deepEqual(takeKept({ storage, accountId: "a", refs }), [ref("a", 2, "three")], "the rest stays in its entry, is gone already or is another's");
  assert.deepEqual(takeKept({ storage, accountId: "a", refs }), [], "nothing is taken twice");
  assert.deepEqual(takeKept({ storage: null, accountId: "a", refs }), []);
  const { watch } = watched(stored([[keyOf("a", 1), entryOf("p1", ["one"])]]));
  assert.deepEqual(watch.discard("a", [ref("a", 1, "one")]), [ref("a", 1, "one")]);
});

test("An edit is not taken where what would stay of it is no edit of the form: the entry stays whole (INV-2)", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])]]);
  const whole = storage.getItem(keyOf("a", 1));
  const refs = [{ key: keyOf("a", 1), item: "obstruction", id: "one", leaves: { item: "obstruction", id: "one" } }];
  assert.deepEqual(takeKept({ storage, accountId: "a", refs }), []);
  assert.equal(storage.getItem(keyOf("a", 1)), whole);
});

test("A write that the storage takes and does not keep takes nothing out, and each edit is answered once", () => {
  const ref = (id) => ({ key: keyOf("a", 1), item: "obstruction", id });
  for (const setItem of [() => {}, function short(key, value) { this.map.set(key, value.slice(0, 10)); }]) {
    const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])]]);
    const whole = storage.getItem(keyOf("a", 1));
    let writes = 0;
    storage.setItem = (key, value) => { if ((writes += 1) === 1) setItem.call(storage, key, value); else storage.map.set(key, value); };
    assert.deepEqual(takeKept({ storage, accountId: "a", refs: [ref("one")] }), []);
    assert.equal(storage.getItem(keyOf("a", 1)), whole);
  }
  const kept = stored([[keyOf("a", 1), entryOf("p1", ["one"])]]);
  kept.removeItem = () => {};
  assert.deepEqual(takeKept({ storage: kept, accountId: "a", refs: [ref("one")] }), [], "an entry that stays is not taken out");
  const twice = stored([[keyOf("a", 1), entryOf("p1", ["one", "one"])]]);
  assert.deepEqual(takeKept({ storage: twice, accountId: "a", refs: [ref("one"), ref("one")] }), [ref("one")]);
});

test("What cannot be written back stays whole", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])]]);
  storage.setItem = () => { throw new Error("full"); };
  takeKept({ storage, accountId: "a", refs: [{ key: keyOf("a", 1), item: "obstruction", id: "one" }] });
  assert.equal(parseKept(storage.getItem(keyOf("a", 1))).edits.length, 2);
});

test("Written and then not readable back: the entry from before is written again, so the edit is not gone while said to be kept", () => {
  for (const [what, ids] of [["a change of the entry", ["one", "two"]], ["its removal", ["one"]]]) {
    const storage = stored([[keyOf("a", 1), entryOf("p1", ids)]]);
    const whole = storage.getItem(keyOf("a", 1));
    const read = storage.getItem;
    let reads = 0;
    // The reading back throws, as does the next: nothing says how the entry stands.
    storage.getItem = (key) => { if ((reads += 1) > 1 && reads < 4) throw new Error("denied"); return read(key); };
    assert.deepEqual(takeKept({ storage, accountId: "a", refs: [{ key: keyOf("a", 1), item: "obstruction", id: "one" }] }), [], what);
    assert.equal(read(keyOf("a", 1)), whole, what);
  }
  // The reading back throws once, and the next one finds what was written: it is out, and is said to be.
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])]]);
  const read = storage.getItem;
  let reads = 0;
  storage.getItem = (key) => { if ((reads += 1) === 2) throw new Error("denied"); return read(key); };
  const ref = { key: keyOf("a", 1), item: "obstruction", id: "one" };
  assert.deepEqual(takeKept({ storage, accountId: "a", refs: [ref] }), [ref]);
  assert.deepEqual(parseKept(read(keyOf("a", 1))), entryOf("p1", ["two"]));
});

test("Taken out, not to be read back and not to be written back: it is answered as taken, so that it goes on the page (INV-2)", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])]]);
  const { getItem: read, setItem: write } = storage;
  let [reads, writes] = [0, 0];
  storage.getItem = (key) => { if ((reads += 1) > 1) throw new Error("denied"); return read(key); };
  storage.setItem = (key, value) => { if ((writes += 1) > 1) throw new Error("denied"); write(key, value); };
  const ref = { key: keyOf("a", 1), item: "obstruction", id: "one" };
  assert.deepEqual(takeKept({ storage, accountId: "a", refs: [ref] }), [ref]);
});

test("What another tab removed meanwhile, as a sign-out does, is not written back; what is no entry is", () => {
  const ref = { key: keyOf("a", 1), item: "obstruction", id: "one" };
  for (const [what, found, stays] of [["removed", () => null, null], ["another's writing", () => keptText(entryOf("p1", ["three"])), keptText(entryOf("p1", ["three"]))], ["cut off", () => "{", "whole"]]) {
    for (const thrown of [false, true]) {
      const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])]]);
      const whole = storage.getItem(keyOf("a", 1));
      const { getItem: read, setItem: write } = storage;
      let [reads, writes] = [0, 0];
      storage.setItem = (key, value) => {
        write(key, value);
        if ((writes += 1) === 1) { const then = found(); if (then === null) storage.map.delete(key); else storage.map.set(key, then); }
      };
      storage.getItem = (key) => { if ((reads += 1) === 2 && thrown) throw new Error("denied"); return read(key); };
      assert.deepEqual(takeKept({ storage, accountId: "a", refs: [ref] }), [], `${what} ${thrown}`);
      assert.equal(read(keyOf("a", 1)), stays === "whole" ? whole : stays, `${what} ${thrown}`);
    }
  }
});

test("A project's edits are one group: their number, their rows in order and the date on which the first of them goes", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"], NOW - DAY)], [keyOf("a", 2), entryOf("p2", ["four"], NOW - 2 * DAY)], [keyOf("a", 3), entryOf("p1", ["three"])]]);
  const groups = groupKept(readKept({ storage, accountId: "a", now: NOW }));
  assert.deepEqual(groups.map(({ projectId, count, until }) => [projectId, count, until]), [["p2", 1, NOW - 2 * DAY + KEPT_MAX_AGE_MS], ["p1", 3, NOW - DAY + KEPT_MAX_AGE_MS]]);
  assert.deepEqual(groups[1].rows.map(({ key, item, id }) => [key, item, id]), [[keyOf("a", 1), "obstruction", "one"], [keyOf("a", 1), "obstruction", "two"], [keyOf("a", 3), "obstruction", "three"]]);
});

const group = (projectId) => ({ projectId, count: 1, until: NOW, rows: [] });
const LIST = (ids, projectsTruncated = false) => ({ projects: ids.map((id) => ({ id, name: `name of ${id}` })), projectsTruncated });
const reaches = (where, groups = [group("p1"), group("p2")]) => keptNotices({ groups, where }).map(({ projectId, reach, name }) => [projectId, reach, name ?? null]);

test("Which page offers which project's edits, and what it may say of the project", () => {
  assert.deepEqual(reaches({ page: "project", projectId: "p2" }), [["p2", "here", null]]);
  assert.deepEqual(reaches({ page: "project", projectId: "p3" }), []);
  assert.deepEqual(reaches({ page: "notFound", projectId: "p1" }), [["p1", "unreachable", null]]);
  assert.deepEqual(reaches({ page: "list", list: null }), [], "nothing of any project until the list is read");
  assert.deepEqual(reaches({ page: "list", list: LIST(["p2", "p9"]) }), [["p1", "unreachable", null], ["p2", "listed", "name of p2"]]);
  assert.deepEqual(reaches({ page: "list", list: LIST(["p2"], true) }), [["p1", "unlisted", null], ["p2", "listed", "name of p2"]], "a list that was cut cannot tell");
  assert.deepEqual(reaches({ page: "other" }), []);
});

test("A project whose identifier is a word of the language is a project like any other", () => {
  assert.deepEqual(reaches({ page: "list", list: LIST(["constructor"]) }, [group("__proto__"), group("constructor")]), [["__proto__", "unreachable", null], ["constructor", "listed", "name of constructor"]]);
});

test("The front page opens the one project only while no edits of another are kept", () => {
  assert.equal(opensOnlyProject([{ id: "p1" }], []), true);
  assert.equal(opensOnlyProject([{ id: "p1" }], [group("p1")]), true);
  assert.equal(opensOnlyProject([{ id: "p1" }], [group("p1"), group("p2")]), false);
  assert.equal(opensOnlyProject([{ id: "p1" }], [group("p2")]), false);
  assert.equal(opensOnlyProject([{ id: "p1" }, { id: "p2" }], []), false);
  assert.equal(opensOnlyProject([], []), false);
});

test("The words of a notice", () => {
  // Late in the day in UTC, and the next day further east: the date is that of the zone given.
  const until = Date.UTC(2027, 0, 4, 23);
  assert.equal(noticeText({ count: 1, until, reach: "here" }, "UTC"), "1 edit you made here may not be saved. It is kept in this browser until 4 January 2027.");
  assert.equal(noticeText({ count: 4, until, reach: "here" }, "UTC"), "4 edits you made here may not be saved. They are kept in this browser until 4 January 2027.");
  assert.equal(noticeText({ count: 2, until, reach: "listed", name: "Plant <b>" }, "UTC"), "2 edits in Plant <b> may not be saved. They are kept in this browser until 4 January 2027.");
  assert.equal(noticeText({ count: 2, until, reach: "unreachable" }, "UTC"), "2 edits in a project that you cannot open may not be saved. They are kept in this browser until 4 January 2027.");
  assert.equal(noticeText({ count: 2, until, reach: "unlisted" }, "UTC"), "2 edits in a project that is not in this list may not be saved. They are kept in this browser until 4 January 2027.");
});

/** A watch over `storage` whose session readings are answered by hand. */
function watched(storage, clock = { now: NOW }) {
  const asked = [];
  const watch = createKeptWatch({ storage, now: () => clock.now, confirm: (accountId) => new Promise((resolve) => asked.push({ accountId, resolve })) });
  // The page's first reading: what is there then is the account's to see.
  reading(watch, "a");
  reading(watch, "b");
  return { watch, asked, clock };
}
const added = (storage, key, entry) => {
  storage.setItem(key, keptText(entry));
  return { key, oldValue: null, newValue: keptText(entry) };
};
/** A reading of the session that is sent now and finds `accountId`. */
const reading = (watch, accountId) => watch.mark()(accountId);
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("The watch tells its listeners of a change in another tab, of one of this page's, and of nothing else", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one"])]]);
  const { watch } = watched(storage);
  let told = 0;
  const leave = watch.subscribe(() => { told += 1; });
  assert.deepEqual(names(watch.shown("a")), ["one"]);
  storage.removeItem(keyOf("a", 1));
  watch.heard({ key: keyOf("a", 1), oldValue: "x", newValue: null }, "a");
  assert.deepEqual([told, names(watch.shown("a"))], [1, []]);
  watch.heard({ key: "site-survey-design:pending:a", oldValue: null, newValue: "x" }, "a");
  assert.equal(told, 1);
  watch.heard({ key: null }, "a");
  watch.changed();
  assert.equal(told, 3);
  leave();
  watch.changed();
  assert.equal(told, 3);
});

test("An entry that another tab has just written is not shown until a session reading says the account is still there", async () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["here"])]]);
  const { watch, asked } = watched(storage);
  watch.heard(added(storage, keyOf("a", 2), entryOf("p1", ["new"])), "a");
  assert.deepEqual(names(watch.shown("a")), ["here"]);
  assert.deepEqual(names(watch.all("a")), ["here", "new"], "it is there, as the front page and the sign-out count it");
  assert.equal(asked.length, 1);
  asked[0].resolve(false);
  await settle();
  assert.deepEqual(names(watch.shown("a")), ["here"]);
  // Asked again as the page is shown.
  watch.recheck("a");
  asked[1].resolve(true);
  await settle();
  assert.deepEqual(names(watch.shown("a")), ["here", "new"]);
  watch.recheck("a");
  assert.equal(asked.length, 2, "nothing to ask about");
});

test("A reading of the session releases what was there as it was sent, and no more, and another account's entry is never asked about", () => {
  const storage = stored([]);
  const { watch, asked } = watched(storage);
  const before = watch.mark();
  watch.heard(added(storage, keyOf("a", 1), entryOf("p1", ["mine"])), "a");
  before("a");
  assert.deepEqual(names(watch.shown("a")), [], "a reading sent before the entry was written says nothing of it");
  reading(watch, "b");
  assert.deepEqual(names(watch.shown("a")), []);
  reading(watch, "a");
  assert.deepEqual(names(watch.shown("a")), ["mine"]);
  watch.heard(added(storage, keyOf("b", 2), entryOf("p1", ["theirs"])), "a");
  assert.equal(asked.length, 1);
  assert.deepEqual(names(watch.shown("a")), ["mine"]);
});

test("An entry that no reading has seen waits, whether or not its event has come", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["here"])]]);
  const { watch, asked } = watched(storage);
  storage.setItem(keyOf("a", 2), keptText(entryOf("p1", ["new"])));
  // The page is shown again before the event of the writing is heard.
  watch.changed();
  assert.deepEqual(names(watch.shown("a")), ["here"]);
  watch.heard({ key: keyOf("a", 2), oldValue: null, newValue: "x" }, "a");
  assert.equal(asked.length, 1);
});

test("Discarded in this tab: the account's own edits that were named, and the listeners told", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one"])], [keyOf("b", 2), entryOf("p1", ["theirs"])]]);
  const { watch } = watched(storage);
  let told = 0;
  watch.subscribe(() => { told += 1; });
  watch.discard("a", [...watch.shown("a")[0].rows, { key: keyOf("b", 2), item: "obstruction", id: "theirs" }]);
  assert.deepEqual([...storage.map.keys()], [keyOf("b", 2)]);
  assert.deepEqual([told, watch.shown("a")], [1, []]);
});

test("The 7 days pass: told as the page is shown, and the edit is gone from what is offered", () => {
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one"], NOW - KEPT_MAX_AGE_MS + 1000)]]);
  const { watch, clock } = watched(storage);
  assert.deepEqual(names(watch.shown("a")), ["one"]);
  clock.now += 1000;
  watch.changed();
  assert.deepEqual(names(watch.shown("a")), []);
});

test("Any order of events: nothing of another account, nothing that is to go, nothing of a project out of reach before the list is read, and nothing gone but by discard, sign-out or age", async () => {
  let seed = 1;
  const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let run = 0; run < 400; run += 1) {
    const storage = stored([]);
    const { watch, asked, clock } = watched(storage);
    const written = new Map();
    const gone = new Set();
    let shownAs = "a", listRead = null, next = 0;
    for (let step = 0; step < 30; step += 1) {
      const what = random(8);
      if (what === 0) {
        const account = ["a", "b"][random(2)];
        const id = `${account}-${next += 1}`;
        written.set(id, { account, projectId: ["p1", "p2"][random(2)], keptAt: clock.now });
        watch.heard(added(storage, keyOf(account, next), entryOf(written.get(id).projectId, [id], clock.now)), shownAs);
      } else if (what === 1 && storage.length) {
        // Another tab discards, or signs out.
        const key = storage.key(random(storage.length));
        gone.add(parseKept(storage.getItem(key)).edits[0].id);
        storage.removeItem(key);
        watch.heard({ key, oldValue: "x", newValue: null }, shownAs);
      } else if (what === 2) { clock.now += random(3) * DAY; watch.changed(); }
      else if (what === 3) shownAs = [null, "a", "b"][random(3)];
      else if (what === 4) listRead = [null, LIST(["p1"]), LIST(["p1", "p2"]), LIST([], true)][random(4)];
      else if (what === 5 && asked.length) { asked.shift().resolve(random(2) === 0); await settle(); }
      else if (what === 6 && shownAs) {
        const offered = watch.shown(shownAs);
        if (offered.length) {
          const { rows } = offered[random(offered.length)];
          rows.forEach(({ edit: one }) => gone.add(one.id));
          watch.discard(shownAs, rows);
        }
      } else if (what === 7 && shownAs) {
        if (random(2)) watch.recheck(shownAs);
        else reading(watch, shownAs);
      }

      const where = [{ page: "list", list: listRead }, { page: "project", projectId: "p1" }, { page: "notFound", projectId: "p2" }][random(3)];
      const notices = shownAs ? keptNotices({ groups: watch.shown(shownAs), where }) : [];
      for (const { projectId, reach, rows, count } of notices) {
        assert.equal(count, rows.length);
        for (const { edit: one } of rows) {
          const made = written.get(one.id);
          assert.equal(made.account, shownAs, "another account's edit is offered");
          assert.equal(made.projectId, projectId);
          assert.ok(clock.now - made.keptAt < KEPT_MAX_AGE_MS && !gone.has(one.id), "an edit that is to go is offered");
        }
        if (where.page === "list") {
          assert.ok(listRead, "said of a project before the list was read");
          if (reach === "unreachable") assert.ok(!listRead.projectsTruncated && !listRead.projects.some(({ id }) => id === projectId));
        }
      }
      // Whatever was not discarded or signed out and is younger than 7 days is in storage.
      for (const [id, made] of written) {
        if (gone.has(id) || clock.now - made.keptAt >= KEPT_MAX_AGE_MS) continue;
        assert.ok([...storage.map.values()].some((text) => text.includes(`"${id}"`)), `${id} is lost`);
      }
    }
  }
});

test("A write back that neither throws nor keeps is read back: what is not in the storage is answered as taken (INV-2)", () => {
  const ref = { key: keyOf("a", 1), item: "obstruction", id: "one" };
  for (const isUnread of [false, true]) {
    const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])]]);
    const read = storage.getItem;
    let [reads, writes] = [0, 0];
    // The first writing leaves half an entry, and the writing back is taken without being kept.
    storage.setItem = (key, value) => { if ((writes += 1) === 1) storage.map.set(key, value.slice(0, 10)); };
    // With `isUnread`, the reading back of the first writing and the one after it throw too.
    storage.getItem = (key) => { if (isUnread && (reads += 1) > 1 && reads < 4) throw new Error("denied"); return read(key); };
    assert.deepEqual(takeKept({ storage, accountId: "a", refs: [ref] }), [ref], `the reading ${isUnread ? "failed" : "worked"}`);
  }
});

test("The entry is written without the edit, both readings back fail and the write back is not kept: the edit is answered as taken (INV-2)", () => {
  const ref = { key: keyOf("a", 1), item: "obstruction", id: "one" };
  const storage = stored([[keyOf("a", 1), entryOf("p1", ["one", "two"])]]);
  const read = storage.getItem;
  let [reads, writes] = [0, 0];
  storage.setItem = (key, value) => { if ((writes += 1) === 1) storage.map.set(key, value); };
  storage.getItem = (key) => { if ((reads += 1) > 1 && reads < 4) throw new Error("denied"); return read(key); };
  assert.deepEqual(takeKept({ storage, accountId: "a", refs: [ref] }), [ref]);
  assert.equal(writes, 2, "the write back was tried");
  assert.ok(!storage.map.get(keyOf("a", 1)).includes('"one"'), "the edit is not in the storage");
});

test("A notice's date is of the time zone it is asked for in", () => {
  const until = Date.UTC(2027, 0, 4, 12);
  assert.match(noticeText({ count: 1, until, reach: "here" }, "UTC"), /until 4 January 2027\.$/);
  assert.match(noticeText({ count: 1, until, reach: "here" }, "Pacific/Kiritimati"), /until 5 January 2027\.$/);
});
