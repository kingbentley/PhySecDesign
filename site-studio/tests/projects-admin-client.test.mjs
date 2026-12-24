// Administration's Projects table's client (story 1.12, spec 2; D-1, D-2; wording.md): the read of
// every project's reply mapped to what the page shows, as the Users read's is (story 1.10's D-18),
// the read itself (a GET without the app's header, under one deadline, raising the set-up-only event
// as the other reads do), and the table's cell wording. The shared reply schema (spec 1's, tested
// there) is replaced here by a stand-in, as shared/projects.ts cannot be loaded under `node --test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  ALL_PROJECTS_URL,
  PROJECTS_ADMIN_MESSAGES,
  PROJECTS_TABLE_CAP,
  allProjectsOutcome,
  createdDate,
  membersText,
  readAllProjects,
  withCreatedProject,
} from "../src/admin/projectsAdminClient.js";

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code].message, ...extra } });

/** A stand-in for a zod schema: accepts what `accepts` says, answering the value unchanged. */
const schema = (accepts) => ({ safeParse: (value) => (accepts(value) ? { success: true, data: value } : { success: false }) });
const ALL = schema((value) => value !== null && typeof value === "object" && Array.isArray(value.projects) && typeof value.projectsTruncated === "boolean");
const loadRules = async () => ({ allProjectsReply: ALL });

const PROJECT = { id: "0b6f8f1e-3c4d-4e5f-8a9b-0c1d2e3f4a5b", name: "Harbour Building", createdAt: "2026-12-03T09:05:00.000Z", memberCount: 2 };
const BODY = { projects: [PROJECT], projectsTruncated: false };

const reply = (status, body) => ({ status, text: async () => JSON.stringify(body) });

describe("the wording", () => {
  test("is wording.md's, word for word", () => {
    assert.equal(PROJECTS_ADMIN_MESSAGES.projectsItem, "Projects");
    assert.equal(PROJECTS_ADMIN_MESSAGES.heading, "Projects");
    assert.equal(PROJECTS_ADMIN_MESSAGES.loading, "Loading projects…");
    assert.equal(PROJECTS_ADMIN_MESSAGES.loadFailed, "Projects could not be loaded. Check the connection and try again.");
    assert.equal(PROJECTS_ADMIN_MESSAGES.tryAgain, "Try again");
    assert.equal(PROJECTS_ADMIN_MESSAGES.caption, "Projects on this installation");
    assert.deepEqual(PROJECTS_ADMIN_MESSAGES.columns, ["Name", "Work scope", "Members", "Last activity", "Created"]);
    assert.equal(PROJECTS_ADMIN_MESSAGES.empty, "There are no projects yet.");
    assert.equal(PROJECTS_ADMIN_MESSAGES.capped, "Only the first 2,000 projects, by name, are shown.");
    assert.equal(PROJECTS_ADMIN_MESSAGES.create, "Create project");
    assert.equal(PROJECTS_ADMIN_MESSAGES.created, "Project created.");
    // The members page's own "Back to Projects" is in membersClient.js (whole-story review, finding 10).
    assert.equal("backToProjects" in PROJECTS_ADMIN_MESSAGES, false);
  });

  test("members: None, 1 member, or the count with en-GB grouping (D-2)", () => {
    assert.equal(membersText(0), "None");
    assert.equal(membersText(1), "1 member");
    assert.equal(membersText(2), "2 members");
    assert.equal(membersText(2000), "2,000 members");
  });

  test("created: the date as the projects list writes it, without the word, in the viewer's time zone (D-2)", () => {
    assert.equal(createdDate("2026-12-03T09:05:00.000Z", "UTC"), "3 December 2026");
    assert.equal(createdDate("2026-12-03T23:30:00.000Z", "Pacific/Auckland"), "4 December 2026");
  });
});

describe("a created project shown from the create's reply (whole-story review, finding 7)", () => {
  const row = (id, name, createdAt = "2026-12-03T09:05:00.000Z") => ({ id, name, createdAt, memberCount: 0 });
  const added = row("new", "Beta", "2026-12-07T10:00:00.000Z");

  test("goes in the table's order: by name, letter case ignored, after rows of the same name", () => {
    const rows = [row("a", "alpha"), row("b", "BETA"), row("c", "Gamma")];
    assert.deepEqual(withCreatedProject({ projects: rows, projectsTruncated: false }, added).projects.map((entry) => entry.id), ["a", "b", "new", "c"]);
    assert.deepEqual(withCreatedProject({ projects: [], projectsTruncated: false }, added).projects, [added]);
    assert.deepEqual(withCreatedProject({ projects: [row("z", "Zeta")], projectsTruncated: false }, added).projects.map((entry) => entry.id), ["new", "z"]);
    // Accents are not ignored, as the server's order (sensitivity "accent").
    assert.deepEqual(withCreatedProject({ projects: [row("e", "Béta")], projectsTruncated: false }, added).projects.map((entry) => entry.id), ["new", "e"]);
  });

  test("is not added to a table cut at the cap, nor twice", () => {
    const capped = { projects: [row("a", "Alpha")], projectsTruncated: true };
    assert.equal(withCreatedProject(capped, added), capped);
    const shown = { projects: [row("a", "Alpha"), added], projectsTruncated: false };
    assert.equal(withCreatedProject(shown, added), shown);
    // A table of exactly the cap's size, not marked truncated, is full too (review of the fix round).
    const full = { projects: Array.from({ length: PROJECTS_TABLE_CAP }, (_, n) => row(`r${n}`, `Row ${n}`)), projectsTruncated: false };
    assert.equal(withCreatedProject(full, added), full);
    const room = { projects: full.projects.slice(1), projectsTruncated: false };
    assert.equal(withCreatedProject(room, added).projects.length, PROJECTS_TABLE_CAP);
  });
});

describe("the read's reply", () => {
  test("a declared reply answers the projects and the cap's flag", () => {
    assert.deepEqual(allProjectsOutcome(200, BODY, ALL), { kind: "projects", projects: [PROJECT], projectsTruncated: false });
    assert.deepEqual(allProjectsOutcome(200, { projects: [], projectsTruncated: true }, ALL), { kind: "projects", projects: [], projectsTruncated: true });
  });

  test("a reply that is not the declared one is a failure", () => {
    assert.deepEqual(allProjectsOutcome(200, { projects: "none" }, ALL), { kind: "failed" });
    assert.deepEqual(allProjectsOutcome(200, null, ALL), { kind: "failed" });
  });

  test("not_signed_in and access_changed are a lost session, each with its own message", () => {
    assert.deepEqual(allProjectsOutcome(401, refusal("not_signed_in"), ALL), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(allProjectsOutcome(403, refusal("access_changed"), ALL), { kind: "signedOut", message: REFUSALS.access_changed.message });
    assert.deepEqual(allProjectsOutcome(403, { error: { code: "access_changed" } }, ALL), { kind: "signedOut", message: REFUSALS.access_changed.message });
  });

  test("administrator_only: the standard user's text in place of the table (D-1)", () => {
    assert.deepEqual(allProjectsOutcome(403, refusal("administrator_only"), ALL), { kind: "adminOnly" });
  });

  test("account_changed: the session read", () => {
    assert.deepEqual(allProjectsOutcome(409, refusal("account_changed"), ALL), { kind: "accountChanged" });
  });

  test("a 5xx, internal_error, updating or a reply with no known code is a failure", () => {
    assert.deepEqual(allProjectsOutcome(500, refusal("internal_error"), ALL), { kind: "failed" });
    assert.deepEqual(allProjectsOutcome(503, refusal("updating"), ALL), { kind: "failed" });
    assert.deepEqual(allProjectsOutcome(400, refusal("internal_error"), ALL), { kind: "failed" });
    assert.deepEqual(allProjectsOutcome(400, { error: { code: "no_such_code", message: "x" } }, ALL), { kind: "failed" });
    assert.deepEqual(allProjectsOutcome(400, "not json", ALL), { kind: "failed" });
  });

  test("any other known refusal is refused, with its message", () => {
    assert.deepEqual(allProjectsOutcome(403, refusal("origin_refused"), ALL), { kind: "refused", message: REFUSALS.origin_refused.message });
    assert.deepEqual(allProjectsOutcome(400, refusal("invalid_input"), ALL), { kind: "refused", message: REFUSALS.invalid_input.message });
  });
});

describe("the read", () => {
  test("one GET of the read's address, without the app's header, answering the mapped reply", async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, BODY); };
    const outcome = await readAllProjects({ fetcher, loadRules });
    assert.deepEqual(outcome, { kind: "projects", projects: [PROJECT], projectsTruncated: false });
    assert.equal(calls.length, 1);
    assert.equal(ALL_PROJECTS_URL, "/api/v1/projects/all");
    assert.equal(calls[0].url, ALL_PROJECTS_URL);
    assert.equal(calls[0].init.method ?? "GET", "GET");
    assert.deepEqual(calls[0].init.headers, { accept: "application/json" });
    assert.equal(calls[0].init.credentials, "same-origin");
    assert.equal(calls[0].init.cache, "no-store");
    assert.equal(calls[0].init.body, undefined);
  });

  test("a refusal is mapped as allProjectsOutcome maps it", async () => {
    assert.deepEqual(await readAllProjects({ fetcher: async () => reply(403, refusal("administrator_only")), loadRules }), { kind: "adminOnly" });
    assert.deepEqual(await readAllProjects({ fetcher: async () => reply(401, refusal("not_signed_in")), loadRules }), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
  });

  test("a failure to send, a body cut off, or rules that cannot be loaded is no answer", async () => {
    assert.deepEqual(await readAllProjects({ fetcher: async () => { throw new TypeError("network"); }, loadRules }), { kind: "noAnswer" });
    const cut = { status: 200, text: async () => { throw new TypeError("reset"); } };
    assert.deepEqual(await readAllProjects({ fetcher: async () => cut, loadRules }), { kind: "noAnswer" });
    assert.deepEqual(await readAllProjects({ fetcher: async () => reply(200, BODY), loadRules: async () => { throw new Error("chunk"); } }), { kind: "noAnswer" });
  });

  test("past the deadline the request is abandoned and the read is no answer", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readAllProjects({ fetcher, loadRules, timeoutMs: 20 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });

  test("rules that cannot be loaded abandon the request still out, so no read is left running without a deadline (pull request 24, review round 1)", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readAllProjects({ fetcher, loadRules: async () => { throw new Error("chunk"); }, timeoutMs: 60_000 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });

  test("raises the set-up-only event once for two_step_setup_required, and not for other replies (story 1.11, spec 7)", async () => {
    const { TWO_STEP_SETUP_REQUIRED_EVENT } = await import("../src/twoStepRequired.js");
    const target = new EventTarget();
    let raised = 0;
    target.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, () => { raised += 1; });
    globalThis.window = target;
    try {
      const outcome = await readAllProjects({ fetcher: async () => reply(403, refusal("two_step_setup_required")), loadRules });
      assert.deepEqual(outcome, allProjectsOutcome(403, refusal("two_step_setup_required"), ALL));
      assert.equal(raised, 1);
      await readAllProjects({ fetcher: async () => reply(200, BODY), loadRules });
      await readAllProjects({ fetcher: async () => reply(401, refusal("not_signed_in")), loadRules });
      assert.equal(raised, 1);
    } finally {
      delete globalThis.window;
    }
  });
});
