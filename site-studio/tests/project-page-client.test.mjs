// The project page's client (story 1.7, spec 4; D-2, D-8, wording.md): the record read's reply mapped
// to what the page shows, and a project's address made canonical. The shared reply schema and the
// identifier pattern (spec 1's, tested there) are replaced here by stand-ins, as shared/projects.ts
// cannot be loaded under `node --test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import { PROJECT_MESSAGES, readProject, recordOutcome } from "../src/projects/projectsClient.js";
import { canonicalProjectPath } from "../src/projects/projectAddress.js";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code].message, ...extra } });
const RECORD = { safeParse: (value) => (value !== null && typeof value === "object" && typeof value.id === "string" && typeof value.name === "string" ? { success: true, data: value } : { success: false }) };
const loadRules = async () => ({ projectReply: RECORD });
const reply = (status, body) => ({ status, text: async () => JSON.stringify(body) });

describe("recordOutcome", () => {
  test("a record of the project asked for is found", () => {
    assert.deepEqual(recordOutcome(200, { id: ID, name: "Head office" }, RECORD, ID), { kind: "found", project: { id: ID, name: "Head office" } });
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
    // Story 1.9's D-10: a read answers a live account project_not_found, so access_changed here is a deactivation.
    assert.deepEqual(recordOutcome(403, refusal("access_changed"), RECORD, ID), { kind: "signedOut", message: REFUSALS.access_changed.message, deactivated: true });
    for (const [status, body] of [[500, refusal("internal_error")], [503, refusal("updating")], [400, refusal("invalid_input", { field: "id" })], [500, null], [404, {}]]) {
      assert.deepEqual(recordOutcome(status, body, RECORD, ID), { kind: "failed" }, `${status} ${JSON.stringify(body)}`);
    }
  });
});

describe("readProject", () => {
  test("asks for the record by its identifier in the query string, with no cache", async () => {
    let asked;
    const outcome = await readProject(ID, { loadRules, fetcher: async (url, init) => { asked = { url, init }; return reply(200, { id: ID, name: "Head office" }); } });
    assert.deepEqual(outcome, { kind: "found", project: { id: ID, name: "Head office" } });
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
  assert.equal(PROJECT_MESSAGES.title("Head office"), "Head office · Site Survey Design");
  assert.equal(PROJECT_MESSAGES.notFoundHeading, "Project not found");
  assert.equal(PROJECT_MESSAGES.notFound, "This project is not on this installation, or you do not have access to it.");
  assert.equal(PROJECT_MESSAGES.toProjects, "Go to projects");
  assert.equal(PROJECT_MESSAGES.loadFailed, "The project could not be loaded. Check the connection and try again.");
  assert.equal(PROJECT_MESSAGES.claimBlocked, "Project data in this browser could not be checked, so the project was not opened. Close other tabs of Site Survey Design and try again.");
  assert.equal(PROJECT_MESSAGES.claimFailed, "Project data in this browser could not be checked, so the project was not opened. Try again, or check that this browser allows sites to store data.");
  assert.equal(PROJECT_MESSAGES.tryAgain, "Try again");
});
