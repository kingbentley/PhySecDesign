import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { colleagueLines, named, who } from "../src/sync/colleagueLines.js";
import { REASONS } from "../src/sync/unsavedReasons.js";

// What the page says of another's change (version 6 story 2.4, story 3; E04-REQ-30 to 35): who it names, which lines
// stand, and when a line is a new one to be told.

const bo = { accountId: "account-2", name: "Bo", tokenName: null };
const mine = { accountId: "account-1", name: "Ann", tokenName: null };
const agent = { accountId: "account-1", name: "Ann", tokenName: "Scout" };
const at = "2026-12-24T12:00:05.000Z";
const wall = { item: "obstruction", id: "w" };
const key = "obstruction w";
const lines = (more = {}) => colleagueLines({ waiting: [], told: null, shown: key, unsaved: new Map(), me: "account-1", nameOf: () => "North", timeText: (time) => `at ${time}`, ...more });
const texts = (more) => lines(more).map((line) => line.text);

describe("who it was (E04-REQ-33)", () => {
  test("a person by name; an agent by its token's and its owner's, also one's own; the own account as you", () => {
    assert.deepEqual([who(bo, "account-1"), who(agent, "account-1"), who(mine, "account-1")], ["Bo", "Scout, an agent of Ann", "you, in another window"]);
  });
});

describe("the lines that stand", () => {
  const waiting = (by, isDeletion = false) => [{ ...wall, by, at, isDeletion }];

  test("an item in use: changed, or deleted, with what becomes of the input (E04-REQ-30)", () => {
    assert.deepEqual(texts({ waiting: waiting(bo) }), ["Bo changed this while you were working on it. Your input is kept. If you save it, it stays on this page as not saved."]);
    assert.deepEqual(texts({ waiting: waiting(agent, true) }), ["Scout, an agent of Ann, deleted this while you were working on it. Your input is kept on this page and cannot be saved."]);
    assert.match(texts({ waiting: waiting(mine) })[0], /^You, in another window, changed this /);
    assert.match(lines({ waiting: waiting(bo), shown: "device d" })[0].spoken, /^North: Bo changed this /);
  });

  test("the selected item: with the time, until another is chosen or the person edits it (E04-REQ-31)", () => {
    const told = { ...wall, key, by: bo, at };
    assert.deepEqual(texts({ told }), [`Last changed by Bo, at ${at}.`]);
    assert.deepEqual(texts({ told, shown: "device d" }), []);
    assert.deepEqual(texts({ told, unsaved: new Map([[key, {}]]) }), []);
    // While it is also in use, the line of that alone.
    assert.equal(lines({ told, waiting: waiting(bo) }).length, 1);
  });

  test("deleted while selected, said at the floor's properties (E04-REQ-32)", () => {
    assert.deepEqual(texts({ told: { key, by: bo, at, gone: "North" } }), ["North was deleted by Bo."]);
  });

  test("a later change says the same line, a deletion another (E04-REQ-35)", () => {
    const id = (more) => lines(more)[0].id;
    assert.equal(id({ waiting: waiting(bo) }), id({ waiting: [{ ...waiting(agent)[0], at: "2027-01-01T00:00:00.000Z" }] }));
    assert.equal(id({ told: { key, by: bo, at } }), id({ told: { key, by: mine, at: "2027-01-01T00:00:00.000Z" } }));
    assert.notEqual(id({ waiting: waiting(bo) }), id({ waiting: waiting(bo, true) }));
  });
});

// Where the server withholds the maker (version 6 story 2.27, E27-REQ-09), the queue is given this one (projectChanges.js).
describe("a maker that is withheld", () => {
  const withheld = { accountId: null, name: "someone else", tokenName: null };
  const waiting = [{ ...wall, by: withheld, at, isDeletion: false }];

  test("is someone else in each line, never the person themselves", () => {
    assert.equal(who(withheld, "account-1"), "someone else");
    assert.deepEqual(texts({ told: { key, by: withheld, at } }), [`Last changed by someone else, at ${at}.`]);
    assert.deepEqual(texts({ told: { key, by: withheld, at, gone: "North" } }), ["North was deleted by someone else."]);
    assert.match(texts({ waiting })[0], /^Someone else changed this while you were working on it\. Your input is kept\. /);
    const rows = new Map([[key, { reasons: [REASONS.changed], by: withheld }]]);
    assert.deepEqual(named(rows, "account-1").get(key).reasons, [REASONS.changed]);
  });
});

describe("the name in the reason of an edit that is not sent (E04-REQ-34)", () => {
  const rows = (by) => new Map([[key, { reasons: [REASONS.changed], by }], ["a", { reasons: [REASONS.deleted], by: mine }], ["b", { reasons: [REASONS.changed] }], ["c", { reasons: [REASONS.changedSince], by }]]);
  const reasons = (of) => [...of.values()].flatMap((row) => row.reasons);

  test("in place of someone else, where known; other reasons stay; the rows given are left as they are, to tell a reason once", () => {
    const given = rows(bo);
    assert.deepEqual(reasons(named(given, "account-1")), [
      "not saved: Bo changed this. Reload the page to see the latest. Reloading loses your edit.",
      "not saved: you, in another window, deleted this.",
      REASONS.changed,
      REASONS.changedSince,
    ]);
    assert.deepEqual(given, rows(bo));
  });

  test("a name that is a word of the line, or one letter, is put in that one place only", () => {
    for (const name of ["not", "a"]) {
      assert.equal(named(rows({ ...bo, name }), "account-1").get(key).reasons[0], `not saved: ${name} changed this. Reload the page to see the latest. Reloading loses your edit.`);
    }
  });
});
