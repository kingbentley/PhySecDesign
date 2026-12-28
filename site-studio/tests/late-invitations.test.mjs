// Invitations whose reply came after the invite panel closed (SCRUM-306 row 11): what the page holds
// in memory until it is shown or dismissed, and which Users read shows an entry to be stale. Every
// name, email and link is made up for the test.
import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";

const {
  addLateInvitation, goneByRead, lateStamp, markLateInvitationGone, readLateInvitations, removeLateInvitations, subscribeLateInvitations,
} = await import("../src/admin/lateInvitations.js");

const EXPIRES = "2027-01-05T10:00:00.000Z";
const made = (extra = {}) => ({ accountId: "acct-ann", name: "Sam Field", email: "sam@harbourside.example", link: "http://site.example/invite#secret", expiresAt: EXPIRES, ...extra });
const loaded = (extra = {}) => ({ accounts: [], invitations: [], invitationsTruncated: false, ...extra });
const listed = (email, expiresAt = EXPIRES) => ({ email, expiresAt });

beforeEach(() => removeLateInvitations(() => true));

describe("the entries held in memory", () => {
  test("add, read, subscribe and remove", () => {
    let calls = 0;
    const stop = subscribeLateInvitations(() => { calls += 1; });
    const before = readLateInvitations();
    addLateInvitation(made());
    const [entry] = readLateInvitations();
    assert.equal(entry.name, "Sam Field");
    assert.equal(typeof entry.id, "number");
    assert.notEqual(readLateInvitations(), before, "a new array, so React sees the change");
    assert.equal(readLateInvitations(), readLateInvitations(), "the same array while nothing changed");
    removeLateInvitations((each) => each.id === entry.id);
    assert.deepEqual(readLateInvitations(), []);
    assert.equal(calls, 2);
    removeLateInvitations(() => true);
    assert.equal(calls, 2, "removing nothing tells no one");
    stop();
    addLateInvitation(made());
    assert.equal(calls, 2);
  });

  test("a later entry for the same account and email replaces the earlier one; another account's stays", () => {
    addLateInvitation(made());
    addLateInvitation(made({ accountId: "acct-bob" }));
    addLateInvitation({ accountId: "acct-ann", name: "Sam F", email: " SAM@harbourside.example " });
    assert.deepEqual(readLateInvitations().map((entry) => [entry.accountId, entry.name]), [["acct-bob", "Sam Field"], ["acct-ann", "Sam F"]]);
    assert.equal(readLateInvitations()[1].link, null);
  });

  test("an entry marked gone keeps its id and has no link", () => {
    addLateInvitation(made());
    const [entry] = readLateInvitations();
    markLateInvitationGone(entry.id);
    assert.deepEqual(readLateInvitations().map((each) => [each.id, each.gone, each.link]), [[entry.id, true, null]]);
  });
});

describe("which Users read makes an entry stale", () => {
  const entryOf = (extra) => {
    removeLateInvitations(() => true);
    addLateInvitation(made(extra));
    return readLateInvitations()[0];
  };

  test("a link: gone when no invitation has its email and expiry; kept while one does", () => {
    const entry = entryOf();
    const after = lateStamp();
    assert.equal(goneByRead(entry, loaded(), after), true, "cancelled or accepted");
    assert.equal(goneByRead(entry, loaded({ invitations: [listed("sam@harbourside.example")] }), after), false);
    assert.equal(goneByRead(entry, loaded({ invitations: [listed("sam@harbourside.example", "2027-02-01T00:00:00.000Z")] }), after), true, "replaced by a newer one");
    assert.equal(goneByRead(entry, loaded({ invitationsTruncated: true }), after), false, "a cut list shows nothing");
  });

  test("a read that started before the entry was held says nothing of it", () => {
    const before = lateStamp();
    assert.equal(goneByRead(entryOf(), loaded(), before), false);
  });

  test("one that may have been made: stale only once its person has an account", () => {
    const entry = entryOf({ link: null, expiresAt: null });
    const after = lateStamp();
    assert.equal(goneByRead(entry, loaded(), after), false);
    assert.equal(goneByRead(entry, loaded({ accounts: [{ email: "Sam@harbourside.example" }] }), after), true);
  });
});
