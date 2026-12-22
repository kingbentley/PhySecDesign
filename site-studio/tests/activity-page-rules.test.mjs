// The Activity page's pure rules (story 1.14, spec 4; D-9, D-19): the date fields turned into the
// read's instants, From as the start of its day and To as the start of the day after, both by
// calendar arithmetic in the viewer's time zone (never by adding 24 hours), so a daylight-saving day
// is whole; "To" before "From" stopped on the page; the Time cell assembled from `formatToParts`, so
// Chromium's and WebKit's different literals give the same text; and the read's query string.
//
// The time zone is fixed for this file: Node's test runner runs each file in its own process, and
// Node applies a change to `process.env.TZ` at once, so the days below are the zones' real 23-hour
// and 25-hour days whatever zone the machine is in. Each test checks the zone took effect.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { appliedFilters, activityTimeText, dayAfter, dayStart, timeTextFromParts } from "../src/admin/activityRules.js";
import { ACTIVITY_PAGE_SIZE, ACTIVITY_URL, activityOutcome, activityQuery, readActivity } from "../src/admin/activityClient.js";

const HOUR = 60 * 60 * 1000;

function inZone(zone) {
  process.env.TZ = zone;
  // The zone took effect: New York is five hours behind UTC in January, London none.
  const offset = new Date(2026, 0, 15).getTimezoneOffset();
  assert.equal(offset, { "America/New_York": 300, "Europe/London": 0 }[zone], `the time zone ${zone} is in effect`);
}

describe("Daylight saving (unit): From and To on a 23-hour and a 25-hour day are instants at local midnights", () => {
  test("New York: 8 March 2026 has 23 hours, 1 November 2026 has 25", () => {
    inZone("America/New_York");
    assert.equal(dayStart("2026-03-08").toISOString(), "2026-03-08T05:00:00.000Z");
    assert.equal(dayAfter("2026-03-08").toISOString(), "2026-03-09T04:00:00.000Z");
    assert.equal(dayAfter("2026-03-08") - dayStart("2026-03-08"), 23 * HOUR);
    assert.equal(dayStart("2026-11-01").toISOString(), "2026-11-01T04:00:00.000Z");
    assert.equal(dayAfter("2026-11-01").toISOString(), "2026-11-02T05:00:00.000Z");
    assert.equal(dayAfter("2026-11-01") - dayStart("2026-11-01"), 25 * HOUR);
    // An ordinary day, the last of a month and the last of the year roll over by the calendar.
    assert.equal(dayAfter("2026-12-09").toISOString(), "2026-12-10T05:00:00.000Z");
    assert.equal(dayAfter("2026-02-28").toISOString(), "2026-03-01T05:00:00.000Z");
    assert.equal(dayAfter("2026-12-31").toISOString(), "2027-01-01T05:00:00.000Z");
  });

  test("London: 29 March 2026 has 23 hours, 25 October 2026 has 25", () => {
    inZone("Europe/London");
    assert.equal(dayStart("2026-03-29").toISOString(), "2026-03-29T00:00:00.000Z");
    assert.equal(dayAfter("2026-03-29").toISOString(), "2026-03-29T23:00:00.000Z");
    assert.equal(dayStart("2026-10-25").toISOString(), "2026-10-24T23:00:00.000Z");
    assert.equal(dayAfter("2026-10-25").toISOString(), "2026-10-26T00:00:00.000Z");
  });

  test("the applied filters carry those instants: From and To on the same short day give the whole day", () => {
    inZone("America/New_York");
    const applied = appliedFilters({ person: "", group: "", from: "2026-03-08", to: "2026-03-08" });
    assert.deepEqual(applied, { ok: true, filters: { from: "2026-03-08T05:00:00.000Z", to: "2026-03-09T04:00:00.000Z" } });
    const long = appliedFilters({ person: "", group: "", from: "2026-11-01", to: "2026-11-01" });
    assert.deepEqual(long, { ok: true, filters: { from: "2026-11-01T04:00:00.000Z", to: "2026-11-02T05:00:00.000Z" } });
  });

  test("a year below 100 stays itself (never read as 19xx), and To is still the next calendar day", () => {
    inZone("America/New_York");
    const start = dayStart("0050-01-01");
    assert.deepEqual([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours(), start.getMinutes()], [50, 0, 1, 0, 0]);
    const after = dayAfter("0050-12-31");
    assert.deepEqual([after.getFullYear(), after.getMonth(), after.getDate(), after.getHours()], [51, 0, 1, 0]);
    assert.equal(dayStart("0000-02-29").getFullYear(), 0, "year 0 is a leap year");
    assert.equal(dayStart("0001-02-29"), null);
    const applied = appliedFilters({ person: "", group: "", from: "0050-01-01", to: "" });
    assert.equal(applied.ok, true);
    assert.equal(applied.filters.from, start.toISOString());
  });

  test("an empty or malformed date field is no date", () => {
    for (const value of ["", "2026-13-01", "2026-02-30", "09/12/2026", "2026-1-1", null, undefined]) {
      assert.equal(dayStart(value), null, String(value));
      assert.equal(dayAfter(value), null, String(value));
    }
  });
});

describe("A date the page cannot use (unit; pull request 26, review round 1)", () => {
  test("a five-digit year, which a date field can hold, is refused, never read as no date; an empty field is no date", () => {
    inZone("America/New_York");
    assert.deepEqual(appliedFilters({ person: "", group: "", from: "10000-01-01", to: "" }), { ok: false, reason: "badDate", fields: ["from"] });
    assert.deepEqual(appliedFilters({ person: "", group: "", from: "", to: "10000-01-01" }), { ok: false, reason: "badDate", fields: ["to"] });
    assert.deepEqual(appliedFilters({ person: "acct-1", group: "", from: "10000-01-01", to: "2026-02-30" }), { ok: false, reason: "badDate", fields: ["from", "to"] });
    // Before To-before-From: a later unusable From is refused for what it is.
    assert.deepEqual(appliedFilters({ person: "", group: "", from: "2026-12-10", to: "10000-01-01" }), { ok: false, reason: "badDate", fields: ["to"] });
    assert.deepEqual(appliedFilters({ person: "", group: "", from: "", to: "" }), { ok: true, filters: {} });
  });
});

describe("To before From (unit)", () => {
  test("stopped on the page: no filters to read with", () => {
    inZone("America/New_York");
    assert.deepEqual(appliedFilters({ person: "", group: "", from: "2026-12-10", to: "2026-12-09" }), { ok: false, reason: "toBeforeFrom" });
  });

  test("the same day, From alone, To alone and none are accepted; the person and kind go as chosen", () => {
    inZone("America/New_York");
    assert.equal(appliedFilters({ person: "", group: "", from: "2026-12-09", to: "2026-12-09" }).ok, true);
    assert.deepEqual(appliedFilters({ person: "", group: "", from: "2026-12-09", to: "" }), { ok: true, filters: { from: "2026-12-09T05:00:00.000Z" } });
    assert.deepEqual(appliedFilters({ person: "", group: "", from: "", to: "2026-12-09" }), { ok: true, filters: { to: "2026-12-10T05:00:00.000Z" } });
    assert.deepEqual(appliedFilters({ person: "", group: "", from: "", to: "" }), { ok: true, filters: {} });
    assert.deepEqual(appliedFilters({ person: "acct-1", group: "failed_sign_ins", from: "", to: "" }), { ok: true, filters: { person: "acct-1", group: "failed_sign_ins" } });
  });
});

describe("Agent actions only (unit; story 1.19, D-19)", () => {
  const form = { person: "", group: "", agents: false, from: "", to: "" };

  test("applied only when ticked, beside the other filters; not ticked, it is no filter", () => {
    inZone("America/New_York");
    assert.deepEqual(appliedFilters(form), { ok: true, filters: {} });
    assert.deepEqual(appliedFilters({ ...form, agents: true }), { ok: true, filters: { agents: true } });
    assert.deepEqual(appliedFilters({ person: "acct-1", group: "projects", agents: true, from: "2026-12-09", to: "" }), {
      ok: true, filters: { person: "acct-1", group: "projects", agents: true, from: "2026-12-09T05:00:00.000Z" },
    });
  });

  test("sent as agents=true, with the cursor too, and not at all without it", () => {
    assert.equal(activityQuery({ agents: true }, "1765288800000.42"), "agents=true&before=1765288800000.42&limit=100");
    assert.equal(new URLSearchParams(activityQuery({ group: "projects" }, null)).has("agents"), false);
  });
});

/** `formatToParts` output for 9 December 2026, 14:03:22, with the literals each engine uses. */
function partsWith(dateTimeLiteral, extra = []) {
  return [
    { type: "day", value: "9" },
    { type: "literal", value: " " },
    { type: "month", value: "December" },
    { type: "literal", value: " " },
    { type: "year", value: "2026" },
    { type: "literal", value: dateTimeLiteral },
    { type: "hour", value: "14" },
    { type: "literal", value: ":" },
    { type: "minute", value: "03" },
    { type: "literal", value: ":" },
    { type: "second", value: "22" },
    ...extra,
  ];
}

describe("Time text (unit): a time formatted in Chromium's and WebKit's parts", () => {
  test("Chromium's parts (' at ' between date and time) give 9 December 2026, 14:03:22", () => {
    assert.equal(timeTextFromParts(partsWith(" at ")), "9 December 2026, 14:03:22");
  });

  test("WebKit's parts (', ' between date and time) give 9 December 2026, 14:03:22", () => {
    assert.equal(timeTextFromParts(partsWith(", ")), "9 December 2026, 14:03:22");
  });

  test("a part the format does not ask for is not shown", () => {
    assert.equal(timeTextFromParts(partsWith(" ", [{ type: "dayPeriod", value: "pm" }])), "9 December 2026, 14:03:22");
  });

  test("an instant in a given time zone, with seconds and a 24-hour clock", () => {
    assert.equal(activityTimeText("2026-12-09T14:03:22.000Z", "UTC"), "9 December 2026, 14:03:22");
    assert.equal(activityTimeText("2026-12-09T14:03:22.000Z", "America/New_York"), "9 December 2026, 09:03:22");
    assert.equal(activityTimeText("2026-12-09T00:00:05.000Z", "UTC"), "9 December 2026, 00:00:05");
  });
});

describe("the read's query string (activityClient.js)", () => {
  test("the applied filters, the cursor and the page size, and nothing that is not set", () => {
    assert.equal(ACTIVITY_PAGE_SIZE, 100);
    assert.equal(activityQuery({}, null), "limit=100");
    const query = new URLSearchParams(activityQuery({ person: "acct-1", group: "failed_sign_ins", from: "2026-12-09T05:00:00.000Z", to: "2026-12-10T05:00:00.000Z" }, "1765288800000.42"));
    assert.deepEqual(Object.fromEntries(query), {
      person: "acct-1", group: "failed_sign_ins", from: "2026-12-09T05:00:00.000Z", to: "2026-12-10T05:00:00.000Z", before: "1765288800000.42", limit: "100",
    });
  });
});

describe("the read's outcomes (activityClient.js), as the other admin clients map theirs", () => {
  const schema = { safeParse: (body) => (body && Array.isArray(body.entries) ? { success: true, data: body } : { success: false }) };
  const refusal = (status, code) => activityOutcome(status, { error: { code, message: `the ${code} message` } }, schema);

  test("entries and the cursor", () => {
    assert.deepEqual(activityOutcome(200, { entries: [], next: null }, schema), { kind: "entries", entries: [], next: null });
    assert.deepEqual(activityOutcome(200, { nothing: true }, schema), { kind: "failed" });
  });

  test("administrator_only, not_signed_in, access_changed, invalid_input, updating, internal_error and an unknown code", () => {
    assert.deepEqual(refusal(403, "administrator_only"), { kind: "adminOnly" });
    assert.deepEqual(refusal(401, "not_signed_in"), { kind: "signedOut", message: "the not_signed_in message" });
    assert.deepEqual(refusal(403, "access_changed"), { kind: "signedOut", message: "the access_changed message" });
    assert.deepEqual(refusal(400, "invalid_input"), { kind: "invalidInput" });
    assert.deepEqual(refusal(503, "updating"), { kind: "failed" });
    assert.deepEqual(refusal(500, "internal_error"), { kind: "failed" });
    assert.deepEqual(refusal(400, "no_such_code"), { kind: "failed" });
    assert.deepEqual(refusal(409, "account_changed"), { kind: "accountChanged" });
  });

  test("any other known refusal is refused, with the reply's message or else the code's", () => {
    assert.deepEqual(refusal(404, "not_found"), { kind: "refused", message: "the not_found message" });
    assert.deepEqual(activityOutcome(404, { error: { code: "not_found" } }, schema), { kind: "refused", message: "There is nothing at this address." });
  });
});

describe("the read's transport (readActivity), as tests/users-client.test.mjs checks the Users read's", () => {
  const BODY = { entries: [], next: null };
  const loadRules = async () => ({ activityReadReply: { safeParse: (body) => ({ success: true, data: body }) } });
  const reply = (status, body) => ({ status, text: async () => JSON.stringify(body) });

  test("one GET of the read's address with the query string, its reply mapped", async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, BODY); };
    const outcome = await readActivity({ group: "sign_ins" }, "5.6", { fetcher, loadRules });
    assert.deepEqual(outcome, { kind: "entries", entries: [], next: null });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `${ACTIVITY_URL}?group=sign_ins&before=5.6&limit=100`);
    assert.equal(calls[0].init.method ?? "GET", "GET");
    assert.deepEqual(calls[0].init.headers, { accept: "application/json" });
    assert.equal(calls[0].init.credentials, "same-origin");
    assert.equal(calls[0].init.cache, "no-store");
  });

  test("a refusal is mapped as activityOutcome maps it", async () => {
    const outcome = await readActivity({}, null, { fetcher: async () => reply(400, { error: { code: "invalid_input", message: "x" } }), loadRules });
    assert.deepEqual(outcome, { kind: "invalidInput" });
  });

  test("a failure to send, a body cut off, or rules that cannot be loaded is no answer", async () => {
    assert.deepEqual(await readActivity({}, null, { fetcher: async () => { throw new TypeError("network"); }, loadRules }), { kind: "noAnswer" });
    const cut = { status: 200, text: async () => { throw new TypeError("reset"); } };
    assert.deepEqual(await readActivity({}, null, { fetcher: async () => cut, loadRules }), { kind: "noAnswer" });
    assert.deepEqual(await readActivity({}, null, { fetcher: async () => reply(200, BODY), loadRules: async () => { throw new Error("chunk"); } }), { kind: "noAnswer" });
  });

  test("past the deadline the request is abandoned and the read is no answer", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readActivity({}, null, { fetcher, loadRules, timeoutMs: 20 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });
});
