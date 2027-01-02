// The projects list page's client (story 1.7, spec 3; D-2, D-9, wording.md): the list read's and
// the create's replies mapped to what the page shows, the creation date's wording, and the create's
// time limit, which shows the no-answer line without abandoning the request, so a success that
// arrives later is still seen. The shared reply schemas (spec 1's, tested there) are replaced here by
// a stand-in, as shared/projects.ts cannot be loaded under `node --test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  PROJECTS_MESSAGES,
  createOutcome,
  createProject,
  createdLine,
  lastActivityLine,
  listOutcome,
  readProject,
  readProjects,
  scopeText,
} from "../src/projects/projectsClient.js";
import { LIST_PATH, isLandingPath, isProjectPath, projectPath } from "../src/projects/projectAddress.js";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code].message, ...extra } });

/** A stand-in for a zod schema: accepts what `accepts` says, answering the value unchanged. */
const schema = (accepts) => ({ safeParse: (value) => (accepts(value) ? { success: true, data: value } : { success: false }) });
const LIST = schema((value) => value !== null && typeof value === "object" && Array.isArray(value.projects) && typeof value.canCreate === "boolean");
const CREATED = schema((value) => value !== null && typeof value === "object" && typeof value.project?.id === "string");
const RULES = { projectsReply: LIST, projectCreateReply: CREATED };
const loadRules = async () => RULES;

const reply = (status, body) => ({ status, text: async () => JSON.stringify(body) });

describe("a create refused by the limit on creating projects", () => {
  test("says how long to wait, and \"a few minutes\" when the reply carries no wait", () => {
    const said = (wait) => `You have created many projects in a short time. Wait ${wait} before creating another. Nothing was created.`;
    assert.deepEqual(createOutcome(429, refusal("project_create_wait", { retryAfterSeconds: 3300 }), CREATED), { kind: "refused", message: said("55 minutes") });
    assert.deepEqual(createOutcome(429, refusal("project_create_wait", { retryAfterSeconds: 90 }), CREATED), { kind: "refused", message: said("1 minute 30 seconds") });
    assert.deepEqual(createOutcome(429, refusal("project_create_wait"), CREATED), { kind: "refused", message: said("a few minutes") });
  });
});

describe("the list read", () => {
  test("a declared reply answers the projects and whether the person may create", () => {
    const body = { canCreate: true, projects: [{ id: ID, name: "Harbour Building", createdAt: "2026-11-30T09:00:00.000Z", role: "editor", scope: { name: "Initial design", state: "in_progress" }, lastActivityAt: "2026-11-30T09:00:00.000Z" }], projectsTruncated: true };
    assert.deepEqual(listOutcome(200, body, LIST), { kind: "list", canCreate: true, projects: body.projects, projectsTruncated: true });
  });

  test("a reply that is not the declared one, a 5xx and an unknown refusal are a failure", () => {
    assert.deepEqual(listOutcome(200, { projects: "none" }, LIST), { kind: "failed" });
    assert.deepEqual(listOutcome(200, null, LIST), { kind: "failed" });
    assert.deepEqual(listOutcome(500, refusal("internal_error"), LIST), { kind: "failed" });
    assert.deepEqual(listOutcome(503, null, LIST), { kind: "failed" });
  });

  test("two_step_setup_required fails, marked so a landing can be made again after set-up (story 1.11; whole-story review, finding 1)", () => {
    assert.deepEqual(listOutcome(403, refusal("two_step_setup_required"), LIST), { kind: "failed", setupRequired: true });
  });

  test("not_signed_in is the session's (story 1.6's E1)", () => {
    assert.deepEqual(listOutcome(401, refusal("not_signed_in"), LIST), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
  });

  test("access_changed (a session ended by deactivation, story 1.9's D-10) is the session's too, with its own message", () => {
    assert.deepEqual(listOutcome(403, refusal("access_changed"), LIST), { kind: "signedOut", message: REFUSALS.access_changed.message });
    assert.deepEqual(listOutcome(403, { error: { code: "access_changed" } }, LIST), { kind: "signedOut", message: REFUSALS.access_changed.message });
  });

  test("readProjects asks GET /api/v1/projects and gives up at its time limit as a failure", async () => {
    const asked = [];
    const answered = await readProjects({
      fetcher: async (url, init) => { asked.push({ url, method: init.method ?? "GET" }); return reply(200, { canCreate: false, projects: [], projectsTruncated: false }); },
      loadRules,
    });
    assert.deepEqual(answered, { kind: "list", canCreate: false, projects: [], projectsTruncated: false });
    assert.deepEqual(asked, [{ url: "/api/v1/projects", method: "GET" }]);
    const silent = await readProjects({ fetcher: () => new Promise(() => {}), timeoutMs: 20, loadRules });
    assert.deepEqual(silent, { kind: "failed" });
    const broken = await readProjects({ fetcher: async () => { throw new TypeError("offline"); }, loadRules });
    assert.deepEqual(broken, { kind: "failed" });
  });

  test("rules that cannot be loaded abandon the request still out, so no read is left running without a deadline (pull request 24, review round 2)", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readProjects({ fetcher, loadRules: async () => { throw new Error("chunk"); }, timeoutMs: 60_000 });
    assert.deepEqual(outcome, { kind: "failed" });
    assert.equal(signal.aborted, true);
  });
});

describe("a row's work scope and last activity (story 2.1)", () => {
  test("the scope's name with its state, and the date and 24-hour time in the viewer's time zone", () => {
    assert.equal(scopeText({ name: "Initial design", state: "in_progress" }), "Initial design · In progress");
    assert.equal(lastActivityLine("2026-12-06T14:05:59.000Z", "UTC"), "Last activity 6 December 2026, 14:05");
    assert.equal(lastActivityLine("2026-12-06T00:00:00.000Z", "UTC"), "Last activity 6 December 2026, 00:00");
    assert.equal(lastActivityLine("2026-12-06T14:05:59.000Z", "Pacific/Auckland"), "Last activity 7 December 2026, 03:05");
  });
});

describe("creating a project", () => {
  test("a declared reply is the project made", () => {
    const project = { id: ID, name: "Harbour Building" };
    assert.deepEqual(createOutcome(200, { project }, CREATED), { kind: "created", project });
  });

  test("a 5xx, internal_error, an undeclared success or an unknown code is no answer: the project may have been made (D-9)", () => {
    const noAnswer = { kind: "noAnswer", message: PROJECTS_MESSAGES.noAnswer };
    assert.equal(PROJECTS_MESSAGES.noAnswer, "The project may have been created. Check the list before trying again.");
    assert.deepEqual(createOutcome(500, refusal("internal_error"), CREATED), noAnswer);
    assert.deepEqual(createOutcome(502, null, CREATED), noAnswer);
    assert.deepEqual(createOutcome(200, { project: null }, CREATED), noAnswer);
    assert.deepEqual(createOutcome(409, { error: { code: "no_such_code" } }, CREATED), noAnswer);
    assert.deepEqual(createOutcome(400, null, CREATED), noAnswer);
  });

  test("refusals show the reply\'s message: by the field when it names name or scopeName, else by the form", () => {
    // administrator_only has its own kind since story 1.9 (D-10), below.
    assert.deepEqual(createOutcome(403, refusal("project_not_found"), CREATED), { kind: "refused", message: REFUSALS.project_not_found.message });
    for (const field of ["name", "scopeName"]) {
      assert.deepEqual(createOutcome(400, refusal("invalid_input", { field }), CREATED), { kind: "field", field, message: REFUSALS.invalid_input.message });
    }
    assert.deepEqual(createOutcome(400, refusal("invalid_input", { field: "accountId" }), CREATED), { kind: "refused", message: REFUSALS.invalid_input.message });
    assert.deepEqual(createOutcome(503, refusal("updating"), CREATED), { kind: "refused", message: REFUSALS.updating.message });
    // A known code whose reply carries no message: the code's own message.
    assert.deepEqual(createOutcome(403, { error: { code: "origin_refused" } }, CREATED), { kind: "refused", message: REFUSALS.origin_refused.message });
  });

  test("account_changed is shown by the form and then the session is read (E11); not_signed_in is the session's (E1)", () => {
    assert.deepEqual(createOutcome(409, refusal("account_changed"), CREATED), { kind: "accountChanged", message: REFUSALS.account_changed.message });
    assert.deepEqual(createOutcome(401, refusal("not_signed_in"), CREATED), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
  });

  test("access_changed is the session's (story 1.9's D-10); administrator_only is shown and then the session is read", () => {
    assert.deepEqual(createOutcome(403, refusal("access_changed"), CREATED), { kind: "signedOut", message: REFUSALS.access_changed.message });
    assert.deepEqual(createOutcome(403, refusal("administrator_only"), CREATED), { kind: "adminOnly", message: REFUSALS.administrator_only.message });
  });

  test("createProject posts the account, the name and the first scope\'s name with the app's header, never resending", async () => {
    const sent = [];
    const fetcher = async (url, init) => { sent.push({ url, method: init.method, headers: init.headers, body: JSON.parse(init.body) }); return reply(200, { project: { id: ID, name: "Harbour" } }); };
    const outcome = await createProject({ accountId: "a1", name: "Harbour", scopeName: "Phase one" }, { fetcher, loadHeaders: async () => ({ "x-app": "1" }), loadRules });
    assert.deepEqual(outcome, { kind: "created", project: { id: ID, name: "Harbour" } });
    assert.deepEqual(sent, [{ url: "/api/v1/projects", method: "POST", headers: { "x-app": "1" }, body: { accountId: "a1", name: "Harbour", scopeName: "Phase one" } }]);
    const failing = await createProject({ accountId: "a1", name: "Harbour" }, { fetcher: async () => { throw new TypeError("offline"); }, loadHeaders: async () => ({}), loadRules });
    assert.deepEqual(failing, { kind: "noAnswer", message: PROJECTS_MESSAGES.noAnswer });
  });

  test("past the time limit the create answers no answer, is not abandoned, and a success arriving later is told", async () => {
    let answer;
    let signal = "none";
    const fetcher = (url, init) => { signal = init.signal ?? "none"; return new Promise((resolve) => { answer = resolve; }); };
    let late = 0;
    const outcome = await createProject({ accountId: "a1", name: "Harbour" }, {
      fetcher, timeoutMs: 20, loadHeaders: async () => ({}), loadRules, onLateSuccess: () => { late += 1; },
    });
    assert.deepEqual(outcome, { kind: "noAnswer", message: PROJECTS_MESSAGES.noAnswer });
    assert.equal(signal, "none", "the request is sent with nothing that could abandon it");
    answer(reply(200, { project: { id: ID, name: "Harbour" } }));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(late, 1);
  });

  test("a late refusal, or a late reply to a create that answered in time, tells nothing", async () => {
    let answer;
    let late = 0;
    await createProject({ accountId: "a1", name: "Harbour" }, {
      fetcher: () => new Promise((resolve) => { answer = resolve; }), timeoutMs: 20, loadHeaders: async () => ({}), loadRules, onLateSuccess: () => { late += 1; },
    });
    answer(reply(403, refusal("administrator_only")));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await createProject({ accountId: "a1", name: "Harbour" }, {
      fetcher: async () => reply(200, { project: { id: ID, name: "Harbour" } }), timeoutMs: 1000, loadHeaders: async () => ({}), loadRules, onLateSuccess: () => { late += 1; },
    });
    assert.equal(late, 0);
  });
});

describe("the page's wording and addresses", () => {
  test("a row's creation date is the local date without the time", () => {
    assert.equal(createdLine("2026-11-30T09:00:00.000Z", "UTC"), "Created 30 November 2026");
    assert.equal(createdLine("2026-11-30T23:30:00.000Z", "Pacific/Auckland"), "Created 1 December 2026");
  });

  test("the list's and a project's addresses (D-1, D-5, D-6)", () => {
    assert.equal(LIST_PATH, "/projects");
    assert.equal(projectPath(ID), `/projects/${ID}`);
    assert.equal(isProjectPath(`/projects/${ID}`), true);
    assert.equal(isProjectPath("/projects/anything/else"), true);
    assert.equal(isProjectPath("/projects/"), false);
    assert.equal(isProjectPath("/projects"), false);
    assert.equal(isProjectPath("/projectsx/1"), false);
    assert.equal(isLandingPath("/"), true);
    assert.equal(isLandingPath("/index.html"), true);
    assert.equal(isLandingPath("/projects"), false);
  });
});

// Story 1.11, spec 7 (D-17): the list read, the record read and the create fetch outside `postJson`,
// so each raises the set-up-only event once for a `two_step_setup_required` refusal; outcomes are
// unchanged.
describe("the set-up-only event (story 1.11, spec 7)", () => {
  test("readProjects, readProject and createProject raise it once each for two_step_setup_required, and not for other replies", async () => {
    const { TWO_STEP_SETUP_REQUIRED_EVENT } = await import("../src/twoStepRequired.js");
    const { recordOutcome } = await import("../src/projects/projectsClient.js");
    const target = new EventTarget();
    let raised = 0;
    target.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, () => { raised += 1; });
    globalThis.window = target;
    try {
      const body = refusal("two_step_setup_required");
      const refused = async () => reply(403, body);
      assert.deepEqual(await readProjects({ fetcher: refused, loadRules }), listOutcome(403, body, LIST));
      assert.equal(raised, 1);
      const recordRules = async () => ({ projectReply: CREATED });
      assert.deepEqual(await readProject(ID, { fetcher: refused, loadRules: recordRules }), recordOutcome(403, body, CREATED, ID));
      assert.equal(raised, 2);
      const created = await createProject({ accountId: "a1", name: "Harbour" }, { fetcher: refused, loadHeaders: async () => ({}), loadRules });
      assert.deepEqual(created, createOutcome(403, body, CREATED));
      assert.equal(raised, 3);
      await readProjects({ fetcher: async () => reply(200, { canCreate: true, projects: [] }), loadRules });
      await readProjects({ fetcher: async () => reply(401, refusal("not_signed_in")), loadRules });
      await createProject({ accountId: "a1", name: "Harbour" }, { fetcher: async () => reply(403, refusal("access_changed")), loadHeaders: async () => ({}), loadRules });
      assert.equal(raised, 3);
    } finally {
      delete globalThis.window;
    }
  });
});

test("A read is answered as soon as the request is, also while the rules it is checked by are still to be loaded (version 6 story 2.3, E03-REQ-07)", async () => {
  const before = globalThis.window;
  globalThis.window = new EventTarget();
  try {
    let heard = 0;
    globalThis.window.addEventListener("site-survey-design:answered", () => { heard += 1; });
    for (const read of [readProjects, (options) => readProject(ID, options)]) {
      const sofar = heard;
      const outcome = await read({ fetcher: async () => reply(200, {}), loadRules: () => new Promise(() => {}), timeoutMs: 30, bodyTimeoutMs: 30 });
      assert.equal(outcome.kind, "failed");
      assert.equal(outcome.noAnswer, undefined, "the server did answer");
      assert.equal(heard, sofar + 1);
    }
  } finally {
    globalThis.window = before;
  }
});
