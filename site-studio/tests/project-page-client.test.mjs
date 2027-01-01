// The project page's client (story 1.7, spec 4; D-2, D-8, wording.md): the record read's reply mapped
// to what the page shows, and a project's address made canonical. The shared reply schema and the
// identifier pattern (spec 1's, tested there) are replaced here by stand-ins, as shared/projects.ts
// cannot be loaded under `node --test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import { FLOOR_BODY_LIMIT_MS, LIST_TIMEOUT_MS, PROJECT_MESSAGES, isAnothers, newsOutcome, readFloors, readNews, readProject, readProjectFor, recordOutcome } from "../src/projects/projectsClient.js";
import { canonicalProjectPath } from "../src/projects/projectAddress.js";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code].message, ...extra } });
const RECORD = { safeParse: (value) => (value !== null && typeof value === "object" && typeof value.id === "string" && typeof value.name === "string" ? { success: true, data: value } : { success: false }) };
const loadRules = async () => ({ projectReply: RECORD });
const reply = (status, body) => ({ status, text: async () => JSON.stringify(body) });
/** A reading of a project of `floors` that holds the content of `floor`, an item of it on each. */
const recordOf = (floors, floor = floors[0], more = {}) => ({
  id: ID, name: "Head office", accountId: "a", role: "editor", serverTime: "2026-01-01T00:00:00.000Z", sequence: 3,
  floors: floors.map((id) => ({ id })),
  projectItems: [{ id: "capacity", floorId: null }],
  floor: floor === null ? null : { floorId: floor, items: [{ id: `on ${floor}`, floorId: floor }] },
  ...more,
});
const RECORD_OF_ONE = recordOf(["f1"]);

describe("recordOutcome", () => {
  test("a record of the project asked for is found", () => {
    assert.deepEqual(recordOutcome(200, RECORD_OF_ONE, RECORD, ID), { kind: "found", project: RECORD_OF_ONE });
  });
  test("a record of another project, or not the declared reply, is a failure", () => {
    assert.deepEqual(recordOutcome(200, { id: "another", name: "Head office" }, RECORD, ID), { kind: "failed" });
    assert.deepEqual(recordOutcome(200, { name: "Head office" }, RECORD, ID), { kind: "failed" });
  });
  test("project_not_found is not found, with the reply's message, else the code's", () => {
    assert.deepEqual(recordOutcome(404, refusal("project_not_found"), RECORD, ID), { kind: "notFound", message: REFUSALS.project_not_found.message });
    assert.deepEqual(recordOutcome(404, { error: { code: "project_not_found" } }, RECORD, ID), { kind: "notFound", message: REFUSALS.project_not_found.message });
  });
  test("two_step_setup_required is a failure that says so", () => {
    assert.deepEqual(recordOutcome(403, refusal("two_step_setup_required"), RECORD, ID), { kind: "failed", setupRequired: true });
  });
  test("not_signed_in is signed out; anything else a failure", () => {
    assert.deepEqual(recordOutcome(401, refusal("not_signed_in"), RECORD, ID), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    // Story 1.9's D-10: a read answers a live account project_not_found, so access_changed here is a deactivation, which
    // names its account (version 6 story 2.4, E04-REQ-08). One that names nobody is only a session that ended.
    assert.deepEqual(recordOutcome(403, refusal("access_changed", { accountId: "a" }), RECORD, ID), { kind: "signedOut", message: REFUSALS.access_changed.message, deactivated: true, accountId: "a" });
    assert.deepEqual(recordOutcome(403, refusal("access_changed"), RECORD, ID), { kind: "signedOut", message: REFUSALS.access_changed.message });
    for (const [status, body] of [[500, refusal("internal_error")], [503, refusal("updating")], [400, refusal("invalid_input", { field: "id" })], [500, null], [404, {}]]) {
      assert.deepEqual(recordOutcome(status, body, RECORD, ID), { kind: "failed" }, `${status} ${JSON.stringify(body)}`);
    }
  });
});

describe("readProject", () => {
  test("asks for the record by its identifier in the query string, with no cache", async () => {
    let asked;
    const outcome = await readProject(ID, { loadRules, fetcher: async (url, init) => { asked = { url, init }; return reply(200, RECORD_OF_ONE); } });
    assert.deepEqual(outcome, { kind: "found", project: RECORD_OF_ONE });
    assert.equal(asked.url, `/api/v1/project?id=${ID}`);
    assert.equal(asked.init.cache, "no-store");
    assert.equal(asked.init.credentials, "same-origin");
  });
  test("a failure to send, a body that cannot be read, or no answer in time is a failure", async () => {
    assert.deepEqual(await readProject(ID, { loadRules, fetcher: async () => { throw new TypeError("offline"); } }), { kind: "failed", noAnswer: true });
    assert.deepEqual(await readProject(ID, { loadRules, fetcher: async () => ({ status: 200, text: async () => { throw new Error("cut"); } }) }), { kind: "failed" });
    let signal;
    assert.deepEqual(await readProject(ID, { loadRules, timeoutMs: 20, fetcher: (url, init) => { signal = init.signal; return new Promise(() => {}); } }), { kind: "failed", noAnswer: true });
    assert.equal(signal.aborted, true, "the request is aborted at the deadline");
  });
  test("rules that cannot be loaded abandon the request still out, so no read is left running without a deadline (pull request 24, review round 2)", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readProject(ID, { fetcher, loadRules: async () => { throw new Error("chunk"); }, timeoutMs: 60_000 });
    assert.deepEqual(outcome, { kind: "failed", noAnswer: true });
    assert.equal(signal.aborted, true);
  });
});

describe("a floor in a reading (version 6 story 2.6, E06-REQ-07)", () => {
  const floors = ["f1", "f2"];
  const kindOf = (body, floor) => recordOutcome(200, body, RECORD, ID, floor).kind;

  test("the floor asked for, or the first; no content only where the project has no such floor", () => {
    assert.equal(kindOf(recordOf(floors)), "found");
    assert.equal(kindOf(recordOf(floors, "f2"), "f2"), "found");
    assert.equal(kindOf(recordOf(floors, null), "f9"), "found");
  });

  test("another floor, no content for a floor that is there, or an item of another floor is an answer that cannot be used", () => {
    assert.equal(kindOf(recordOf(floors, "f1"), "f2"), "failed", "another floor than asked");
    assert.equal(kindOf(recordOf(floors, "f2")), "failed", "another than the first");
    assert.equal(kindOf(recordOf(floors, null), "f2"), "failed", "no content, though the floor is listed");
    assert.equal(kindOf(recordOf(floors, null)), "failed");
    assert.equal(kindOf(recordOf(["f1"], "f2"), "f2"), "failed", "content of a floor that the answer does not list");
    assert.equal(kindOf(recordOf(floors, "f1", { floor: { floorId: "f1", items: [{ floorId: "f2" }] } }), "f1"), "failed", "an item of another floor");
    assert.equal(kindOf(recordOf(floors, "f1", { floor: { floorId: "f1", items: [{ floorId: null }] } }), "f1"), "failed");
    assert.equal(kindOf(recordOf(floors, "f1", { projectItems: [{ floorId: "f2" }] }), "f1"), "failed", "a floor's item among those of none");
  });

  test("the floor is asked for by name", async () => {
    let asked;
    await readProject(ID, { floor: "f2", loadRules, fetcher: async (url) => { asked = url; return reply(200, recordOf(floors, "f2")); } });
    assert.equal(asked, `/api/v1/project?id=${ID}&floor=f2`);
  });

  test("the reply has 10 seconds to begin, and then its body 60 (E06-REQ-09)", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    assert.deepEqual([LIST_TIMEOUT_MS, FLOOR_BODY_LIMIT_MS], [10000, 60000]);
    const settled = async () => { for (let turn = 0; turn < 20; turn += 1) await Promise.resolve(); };
    let body, outcome;
    let begin;
    void readProject(ID, { loadRules, fetcher: () => new Promise((resolve) => { begin = () => resolve({ status: 200, text: () => new Promise((read) => { body = read; }) }); }) }).then((made) => { outcome = made; });
    await settled();
    t.mock.timers.tick(9999);
    begin();
    await settled();
    t.mock.timers.tick(59999);
    await settled();
    assert.equal(outcome, undefined, "still waited for, long after the reply's own 10 seconds");
    body(JSON.stringify(RECORD_OF_ONE));
    await settled();
    assert.equal(outcome.kind, "found");

    let never;
    void readProject(ID, { loadRules, fetcher: async () => ({ status: 200, text: () => new Promise(() => {}) }) }).then((made) => { never = made; });
    await settled();
    t.mock.timers.tick(60000);
    await settled();
    assert.deepEqual(never, { kind: "failed" });
    let unanswered;
    void readProject(ID, { loadRules, fetcher: () => new Promise(() => {}) }).then((made) => { unanswered = made; });
    await settled();
    t.mock.timers.tick(10000);
    await settled();
    assert.deepEqual(unanswered, { kind: "failed", noAnswer: true });
  });
});

describe("several floors read as one (version 6 story 2.6, E06-REQ-06, 07)", () => {
  const ids = ["f1", "f2", "f3"];
  /** Reads as the server does, each answer later than the one before; `answers` takes the place of a floor's. */
  function server(answers = {}) {
    const asked = [];
    let [out, most, turn] = [0, 0, 0];
    const read = async (floor) => {
      asked.push(floor);
      most = Math.max(most, (out += 1));
      await new Promise((resolve) => setImmediate(resolve));
      out -= 1;
      turn += 1;
      const id = floor ?? "f1";
      return answers[id] ?? recordOutcome(200, recordOf(ids, ids.includes(id) ? id : null, { sequence: 10 + turn, serverTime: `time ${turn}`, role: turn === 3 ? "viewer" : "editor", name: `name ${turn}` }), RECORD, ID, floor);
    };
    return { read, asked, most: () => most };
  }

  test("one at a time, counted; the lists and the number are the first answer's, the role and the time the last's", async () => {
    const made = server();
    const counts = [];
    const outcome = await readFloors(made.read, { onRead: (read, floors) => counts.push([read, floors]) });
    assert.deepEqual(made.asked, [undefined, "f2", "f3"]);
    assert.equal(made.most(), 1);
    assert.deepEqual(counts, [[1, 3], [2, 3], [3, 3]]);
    const { items, floorsRead, sequence, name, role, serverTime, projectItems, floor } = outcome.project;
    assert.deepEqual(items.map(({ id }) => id), ["capacity", "on f1", "on f2", "on f3"]);
    assert.deepEqual([...floorsRead], ids);
    assert.deepEqual([sequence, name, role, serverTime, projectItems, floor], [11, "name 1", "viewer", "time 3", undefined, undefined]);
  });

  test("a floor without an answer, refused, unusable, or gone meanwhile leaves nothing of the others", async () => {
    for (const [what, of, answered, expected] of [
      ["no answer", "f2", { kind: "failed", noAnswer: true }, { kind: "failed", noAnswer: true }],
      ["signed out", "f3", { kind: "signedOut", message: "" }, { kind: "signedOut", message: "" }],
      ["another account", "f2", { kind: "failed", otherAccount: true }, { kind: "failed", otherAccount: true }],
      ["not found", "f2", { kind: "notFound", message: "" }, { kind: "notFound", message: "" }],
      ["gone", "f2", { kind: "found", project: recordOf(["f1", "f3"], null) }, { kind: "failed" }],
    ]) {
      const made = server({ [of]: answered });
      assert.deepEqual(await readFloors(made.read), expected, what);
      assert.equal(made.asked.at(-1), of, `${what}: nothing more is asked for`);
    }
  });

  test("the floors asked for are those read, and one that the project does not have counts as read", async () => {
    const made = server();
    const outcome = await readFloors(made.read, { floors: ["f3", "f9"] });
    assert.deepEqual(made.asked, ["f3", "f9"]);
    assert.deepEqual([...outcome.project.floorsRead].sort(), ["f3", "f9"]);
    assert.deepEqual(outcome.project.items.map(({ id }) => id), ["capacity", "on f3"]);

    const none = server();
    const names = await readFloors(none.read, { floors: [] });
    assert.deepEqual([none.asked, [...names.project.floorsRead]], [[undefined], ["f1"]]);
  });

  test("a page that was left asks for no further floor", async () => {
    const made = server();
    assert.deepEqual(await readFloors(made.read, { isWanted: () => false }), { kind: "failed" });
    assert.deepEqual(made.asked, [undefined]);
  });
});

describe("a check's answer (version 6 story 2.4)", () => {
  const NEWS = { safeParse: (value) => (typeof value?.accountId === "string" ? { success: true, data: value } : { success: false }) };
  const session = (now) => async () => now;
  const ask = (answer, more = {}) => readNews(ID, 7, "a", { loadRules: async () => ({ projectNewsReply: NEWS }), session: session({ kind: "signedIn", accountId: "a" }), ...more, fetcher: answer });

  test("each kind of reply", () => {
    assert.deepEqual(newsOutcome(200, { accountId: "a", sequence: 8 }, NEWS), { kind: "news", accountId: "a", sequence: 8 });
    assert.deepEqual(newsOutcome(200, { sequence: 8 }, NEWS), { kind: "unusable" });
    assert.deepEqual(newsOutcome(404, refusal("project_not_found"), NEWS), { kind: "notFound" });
    assert.deepEqual(newsOutcome(401, refusal("not_signed_in"), NEWS), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.equal(newsOutcome(403, refusal("access_changed", { accountId: "b" }), NEWS).kind, "deactivated");
    assert.equal(newsOutcome(403, refusal("access_changed"), NEWS).kind, "signedOut");
    assert.deepEqual(newsOutcome(403, refusal("two_step_setup_required"), NEWS), { kind: "setupOwed" });
    for (const code of ["updating", "data_newer_than_build", "update_not_completed"]) assert.deepEqual(newsOutcome(503, refusal(code), NEWS), { kind: "unusable", isBriefly: true });
    for (const [status, body] of [[500, refusal("internal_error")], [502, null], [400, refusal("invalid_input")], [404, {}]]) assert.deepEqual(newsOutcome(status, body, NEWS), { kind: "unusable" }, `${status}`);
  });

  test("asks after the number, with no cache; no reply is no answer, and a reply that cannot be read is one that cannot be used", async () => {
    let asked;
    const signal = new AbortController().signal;
    await ask(async (url, init) => { asked = { url, init }; return reply(200, { accountId: "a" }); }, { signal });
    assert.equal(asked.url, `/api/v1/project/news?id=${ID}&since=7`);
    assert.equal(asked.init.cache, "no-store");
    assert.equal(asked.init.signal, signal);
    assert.deepEqual(await ask(async () => { throw new TypeError("offline"); }), { kind: "noAnswer" });
    assert.deepEqual(await ask(async () => ({ status: 200, text: async () => { throw new Error("cut"); } })), { kind: "unusable" });
  });

  test("a \"not found\" that names an account is that account's: no session is read", async () => {
    let reads = 0;
    const counted = async () => { reads += 1; return { kind: "signedIn", accountId: "a" }; };
    for (const accountId of ["a", "b"]) {
      assert.deepEqual(await ask(async () => reply(404, refusal("project_not_found", { accountId })), { session: counted }), { kind: "notFound", accountId });
      assert.equal(isAnothers(recordOutcome(404, refusal("project_not_found", { accountId }), RECORD, ID), "a"), accountId === "b");
      const read = async () => recordOutcome(404, refusal("project_not_found", { accountId }), RECORD, ID);
      const outcome = await readProjectFor(ID, "a", { read, session: counted });
      assert.deepEqual([outcome.kind, outcome.otherAccount ?? false], accountId === "a" ? ["notFound", false] : ["failed", true]);
    }
    assert.equal(reads, 0);
  });

  test("the reply is told of as it begins, before its body", async () => {
    const heard = [];
    await ask(async () => ({ status: 200, text: async () => { heard.push("body"); return JSON.stringify({ accountId: "a" }); } }), { onReply: () => heard.push("reply") });
    assert.deepEqual(heard, ["reply", "body"]);
  });

  test("\"not found\" that names nobody has the session read, and answers for the account that it finds", async () => {
    const gone = async () => reply(404, refusal("project_not_found"));
    assert.deepEqual(await ask(gone), { kind: "notFound" });
    assert.deepEqual(await ask(gone, { session: session({ kind: "signedIn", accountId: "b" }) }), { kind: "notFound", accountId: null });
    assert.equal((await ask(gone, { session: session({ kind: "signedOut" }) })).kind, "signedOut");
    assert.deepEqual(await ask(gone, { session: session({ kind: "unknown" }) }), { kind: "unusable" });
    assert.deepEqual(await ask(gone, { session: session({ kind: "unknown", noAnswer: true }) }), { kind: "noAnswer" });
  });
});

describe("canonicalProjectPath", () => {
  test("a project's address, an upper-case identifier and one trailing slash give the canonical address", () => {
    assert.equal(canonicalProjectPath(`/projects/${ID}`, ID_PATTERN), `/projects/${ID}`);
    assert.equal(canonicalProjectPath(`/projects/${ID.toUpperCase()}`, ID_PATTERN), `/projects/${ID}`);
    assert.equal(canonicalProjectPath(`/projects/${ID}/`, ID_PATTERN), `/projects/${ID}`);
  });
  test("anything else under /projects/ is null", () => {
    for (const path of [`/projects/${ID}/x`, `/projects/${ID}//`, "/projects/not-an-id", "/projects/", "/projects", `/projects//${ID}`, `/other/${ID}`, `/projects/${ID}x`]) {
      assert.equal(canonicalProjectPath(path, ID_PATTERN), null, path);
    }
  });
});

test("the project page's wording is wording.md's", () => {
  assert.equal(PROJECT_MESSAGES.opening, "Opening the project…");
  assert.equal(PROJECT_MESSAGES.openingFloors(2, 3), "Opening the project… 2 of 3 floors");
  assert.equal(PROJECT_MESSAGES.title("Head office"), "Head office · Site Survey Design");
  assert.equal(PROJECT_MESSAGES.notFoundHeading, "Project not found");
  assert.equal(PROJECT_MESSAGES.notFound, "This project is not on this installation, or you do not have access to it.");
  assert.equal(PROJECT_MESSAGES.toProjects, "Go to projects");
  assert.equal(PROJECT_MESSAGES.loadFailed, "The project could not be loaded. Check the connection and try again.");
  assert.equal(PROJECT_MESSAGES.claimBlocked, "Project data in this browser could not be checked, so the project was not opened. Close other tabs of Site Survey Design and try again.");
  assert.equal(PROJECT_MESSAGES.claimFailed, "Project data in this browser could not be checked, so the project was not opened. Try again, or check that this browser allows sites to store data.");
  assert.equal(PROJECT_MESSAGES.tryAgain, "Try again");
});
