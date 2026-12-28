// Invitations whose reply came after the invite panel closed (SCRUM-306 row 11): what the page holds
// in memory until it is shown or dismissed, and which Users read shows an entry to be stale. Every
// name, email and link is made up for the test.
import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";

const {
  addLateInvitation, cancelledBy, endLateInvitations, goneByRead, lateStamp, markLateInvitationGone, noteInvited, readLateInvitations, removeLateInvitations,
  subscribeLateInvitations,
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

  test("a later link for the same account and email replaces the earlier one; another account's stays", () => {
    addLateInvitation(made());
    addLateInvitation(made({ accountId: "acct-bob" }));
    addLateInvitation(made({ name: "Sam F", email: " SAM@harbourside.example " }));
    assert.deepEqual(readLateInvitations().map((entry) => [entry.accountId, entry.name]), [["acct-bob", "Sam Field"], ["acct-ann", "Sam F"]]);
  });

  test("an entry marked gone keeps its id and has no link", () => {
    addLateInvitation(made());
    const [entry] = readLateInvitations();
    markLateInvitationGone(entry.id);
    assert.deepEqual(readLateInvitations().map((each) => [each.id, each.gone, each.link]), [[entry.id, true, null]]);
  });
});

// Two invitations of one email whose replies overlap (SCRUM-306): ordered by when each was sent. Each
// test has its own account, so that what one says was invited does not reach another.
describe("overlapping invitations of one email", () => {
  const held = () => readLateInvitations().map((entry) => [entry.name, entry.link]);
  const sent = (accountId) => {
    const first = lateStamp();
    const second = lateStamp();
    return { first: made({ accountId, name: "First", link: "http://site.example/invite#first", sentAt: first }), second: made({ accountId, name: "Second", link: "http://site.example/invite#second", sentAt: second }) };
  };
  const unknown = (entry) => ({ ...entry, link: null, expiresAt: null });

  test("an earlier one that ends after a later one succeeded adds nothing, with or without a link", () => {
    const { first, second } = sent("acct-o1");
    noteInvited(second);
    addLateInvitation(unknown(first));
    addLateInvitation(first);
    assert.deepEqual(held(), []);
  });

  test("a later success takes away what an earlier one held; an earlier success leaves a later one's", () => {
    const { first, second } = sent("acct-o2");
    addLateInvitation(unknown(first));
    noteInvited(second);
    assert.deepEqual(held(), []);
    const next = sent("acct-o3");
    addLateInvitation(next.second);
    noteInvited(next.first);
    assert.deepEqual(held(), [["Second", next.second.link]]);
  });

  test("of two, the one sent later stays, whichever ends first: an earlier one never takes a later one's place", () => {
    const { first, second } = sent("acct-o4");
    addLateInvitation(second);
    addLateInvitation(unknown(first));
    addLateInvitation(first);
    assert.deepEqual(held(), [["Second", second.link]]);
    const next = sent("acct-o5");
    removeLateInvitations(() => true);
    addLateInvitation(unknown(next.second));
    addLateInvitation(next.first);
    assert.deepEqual(held(), [["Second", null], ["First", next.first.link]]);
    addLateInvitation(next.second);
    assert.deepEqual(held(), [["Second", next.second.link]]);
  });
});

// The invitation sent first may reach the server last: it is then the live one, and it expires later.
describe("two invitations of one email that both have a link", () => {
  const LATER = "2027-01-05T10:00:01.000Z";
  const held = () => readLateInvitations().map((entry) => [entry.name, entry.link]);
  const sent = (accountId, firstExpires, secondExpires) => {
    const firstAt = lateStamp();
    const secondAt = lateStamp();
    return {
      first: made({ accountId, name: "First", link: "http://site.example/invite#first", sentAt: firstAt, expiresAt: firstExpires }),
      second: made({ accountId, name: "Second", link: "http://site.example/invite#second", sentAt: secondAt, expiresAt: secondExpires }),
    };
  };
  // As the invite panel tells a late reply: noted as invited, then held.
  const late = (entry) => { noteInvited(entry); addLateInvitation(entry); };
  const read = (entry) => loaded({ invitations: [listed(entry.email, entry.expiresAt)] });

  for (const [order, replies] of [["sent order", ["first", "second"]], ["the other order", ["second", "first"]]]) {
    test(`both late, replies in ${order}: the one that expires later is held, and the Users read keeps it`, () => {
      removeLateInvitations(() => true);
      const both = sent(`acct-e-${order}`, LATER, EXPIRES);
      for (const which of replies) late(both[which]);
      assert.deepEqual(held(), [["First", both.first.link]]);
      assert.equal(goneByRead(readLateInvitations()[0], read(both.first), lateStamp()), false);
    });
  }

  test("the later one's link was shown in the panel: the earlier one, which expires later, is still told when its reply comes", () => {
    const { first, second } = sent("acct-e3", LATER, EXPIRES);
    noteInvited(second);
    late(first);
    assert.deepEqual(held(), [["First", first.link]]);
  });

  test("the later one succeeds in the panel after the earlier one was held: the one that expires later stays", () => {
    const { first, second } = sent("acct-e4", LATER, EXPIRES);
    late(first);
    noteInvited(second);
    assert.deepEqual(held(), [["First", first.link]]);
  });

  test("an equal expiry: the one sent later", () => {
    for (const replies of [["first", "second"], ["second", "first"]]) {
      removeLateInvitations(() => true);
      const both = sent(`acct-e5-${replies[0]}`, EXPIRES, EXPIRES);
      for (const which of replies) late(both[which]);
      assert.deepEqual(held(), [["Second", both.second.link]]);
    }
  });
});

// Invitations that did not overlap: the one sent after the other was answered is the later one, though
// the invitation life was shortened in Settings between the two and it expires first.
describe("a later invitation with a shorter life", () => {
  const LONG = "2027-01-09T10:00:00.000Z";
  const held = () => readLateInvitations().map((entry) => [entry.name, entry.link]);
  const earlier = (accountId) => made({ accountId, name: "Earlier", link: "http://site.example/invite#earlier", sentAt: lateStamp(), expiresAt: LONG });
  const later = (accountId) => made({ accountId, name: "Later", link: "http://site.example/invite#later", sentAt: lateStamp() });
  const late = (entry) => { noteInvited(entry); addLateInvitation(entry); };

  test("the earlier one was answered in the panel: the later one's late link is held", () => {
    noteInvited(earlier("acct-s1"));
    const next = later("acct-s1");
    late(next);
    assert.deepEqual(held(), [["Later", next.link]]);
  });

  test("the earlier one's late link is held: the later one's takes its place", () => {
    late(earlier("acct-s2"));
    const next = later("acct-s2");
    late(next);
    assert.deepEqual(held(), [["Later", next.link]]);
  });

  test("the earlier one's late link is held: the later success in the panel takes it away", () => {
    late(earlier("acct-s3"));
    noteInvited(later("acct-s3"));
    assert.deepEqual(held(), []);
  });
});

// A later invite that may never have been made does not take the earlier link away: it may still work.
describe("a link and a later invitation that may have been made", () => {
  const held = () => readLateInvitations().map((entry) => [entry.name, entry.link, entry.besideLink]);
  const sent = (accountId) => {
    const first = made({ accountId, name: "First", link: "http://site.example/invite#first", sentAt: lateStamp() });
    const second = { ...made({ accountId, name: "Second", link: null, expiresAt: null }), sentAt: lateStamp() };
    return { first, second };
  };
  const both = (first) => [["First", first.link, false], ["Second", null, true]];

  test("both are held, and the one without a link knows of the other, whichever reply comes first", () => {
    const { first, second } = sent("acct-t1");
    addLateInvitation(first);
    addLateInvitation(second);
    assert.deepEqual(held(), both(first));
    removeLateInvitations(() => true);
    const next = sent("acct-t2");
    addLateInvitation(next.second);
    addLateInvitation(next.first);
    assert.deepEqual(held(), [["Second", null, true], ["First", next.first.link, false]]);
  });

  test("of two without a link, the later one is held, and it still knows of the link", () => {
    const { first, second } = sent("acct-t3");
    const third = { ...second, name: "Third", sentAt: lateStamp() };
    addLateInvitation(first);
    addLateInvitation(third);
    addLateInvitation(second);
    assert.deepEqual(held(), [["First", first.link, false], ["Third", null, true]]);
    removeLateInvitations(() => true);
    const next = sent("acct-t4");
    addLateInvitation(next.first);
    addLateInvitation(next.second);
    addLateInvitation({ ...next.second, name: "Third", sentAt: lateStamp() });
    assert.deepEqual(held(), [["First", next.first.link, false], ["Third", null, true]]);
  });

  test("the link dismissed or shown: the other still knows of it", () => {
    const { first, second } = sent("acct-t5");
    addLateInvitation(first);
    addLateInvitation(second);
    removeLateInvitations((entry) => entry.link);
    assert.deepEqual(held(), [["Second", null, true]]);
  });

  test("the link's invitation ended (read, cancelled, expired or found gone): the other no longer speaks of it", () => {
    const { first, second } = sent("acct-t6");
    addLateInvitation(first);
    addLateInvitation(second);
    endLateInvitations((entry) => entry.link);
    assert.deepEqual(held(), [["Second", null, false]]);
    removeLateInvitations(() => true);
    const next = sent("acct-t7");
    addLateInvitation(next.first);
    addLateInvitation(next.second);
    markLateInvitationGone(readLateInvitations()[0].id);
    assert.deepEqual(held(), [["First", null, false], ["Second", null, false]]);
  });
});

describe("what a Cancel in Unused links stands for", () => {
  const row = { email: "Sam@harbourside.example", expiresAt: EXPIRES };
  const entryOf = (extra) => {
    removeLateInvitations(() => true);
    addLateInvitation({ ...made({ accountId: "acct-c1" }), sentAt: lateStamp(), ...extra });
    return readLateInvitations()[0];
  };

  test("a link: the one with the row's email and expiry, whenever it was sent", () => {
    const pressedAt = lateStamp();
    assert.equal(cancelledBy(entryOf(), row, pressedAt), true);
    assert.equal(cancelledBy(entryOf({ expiresAt: "2027-02-01T00:00:00.000Z" }), row, pressedAt), false, "another invitation");
    assert.equal(cancelledBy(entryOf({ email: "other@harbourside.example" }), row, pressedAt), false);
  });

  test("no link: only a notice already held when the Cancel was pressed", () => {
    const earlier = entryOf({ link: null, expiresAt: null });
    const pressedAt = lateStamp();
    assert.equal(cancelledBy(earlier, row, pressedAt), true);
    // Sent before the press, answered after it: it may have reached the server after the Cancel and be live.
    const sentAt = lateStamp();
    const laterPress = lateStamp();
    assert.equal(cancelledBy(entryOf({ link: null, expiresAt: null, sentAt }), row, laterPress), false);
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
