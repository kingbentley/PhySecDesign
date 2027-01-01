// A project's members page's client (story 1.12, spec 3a; D-5 to D-9, D-11 to D-13; wording.md "A
// project's members"): the page's wording, the members read's reply mapped to what the page shows
// and the read itself, and story 1.8's three changes (add, role, remove), each reply mapped as story
// 1.10's `changeOutcome` maps one (D-12), every kind for every change, Remove's included; each change
// sent once with the app's header and the input its route takes. The shared reply schemas (story
// 1.8's, tested there) are replaced here by stand-ins, as shared/projects.ts cannot be loaded under
// `node --test`.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import {
  MEMBERS_MESSAGES,
  MEMBERS_URL,
  MEMBER_CHANGE_URLS,
  addedDate,
  memberChangeInput,
  memberChangeOutcome,
  memberRoleText,
  membersOutcome,
  offeredPeople,
  otherRole,
  readMembers,
  sendMemberChange,
} from "../src/admin/membersClient.js";

const refusal = (code, extra = {}) => ({ error: { code, message: REFUSALS[code].message, ...extra } });

/** A stand-in for a zod schema: accepts what `accepts` says, answering the value unchanged. */
const schema = (accepts) => ({ safeParse: (value) => (accepts(value) ? { success: true, data: value } : { success: false }) });
const isObject = (value) => value !== null && typeof value === "object";
const MEMBERS_SCHEMA = schema((value) => isObject(value) && Array.isArray(value.members));
const MEMBER_SCHEMA = schema((value) => isObject(value) && isObject(value.member) && typeof value.member.version === "number");
const REMOVE_SCHEMA = schema((value) => isObject(value) && value.removed === true);
const RULES = { projectMembersReply: MEMBERS_SCHEMA, projectMemberReply: MEMBER_SCHEMA, projectMemberRemoveReply: REMOVE_SCHEMA };
const loadRules = async () => RULES;
const headers = async () => ({ "content-type": "application/json", accept: "application/json", "x-site-survey-design": "1" });

const PROJECT_ID = "0b6f8f1e-3c4d-4e5f-8a9b-0c1d2e3f4a5b";
const ITEM = { accountId: "u2", name: "Bea Builder", email: "bea@example.test", role: "editor", version: 2, addedAt: "2026-12-03T09:05:00.000Z", active: true };
const MEMBERS_BODY = { members: [ITEM] };
const MEMBER = { accountId: "u2", name: "Bea Builder", email: "bea@example.test", role: "viewer", version: 3 };
const MEMBER_BODY = { member: MEMBER };
const REMOVE_BODY = { removed: true };
const CHANGES = ["add", "role", "remove"];
const SUCCESS = { add: MEMBER_BODY, role: MEMBER_BODY, remove: REMOVE_BODY };
const SCHEMA_OF = { add: MEMBER_SCHEMA, role: MEMBER_SCHEMA, remove: REMOVE_SCHEMA };
const INPUT = { accountId: "me", projectId: PROJECT_ID, memberId: "u2", role: "viewer", version: 2 };

const reply = (status, body) => ({ status, text: async () => JSON.stringify(body), headers: new Map() });
const internal = `Not saved: ${REFUSALS.internal_error.message}`;

describe("the wording", () => {
  test("is wording.md's, word for word", () => {
    const text = MEMBERS_MESSAGES;
    assert.equal(text.backToProjects, "Back to Projects");
    assert.equal(text.loadingProject, "Loading the project…");
    assert.equal(text.loadingMembers, "Loading members…");
    assert.equal(text.loadingPeople, "Loading people…");
    assert.equal(text.openProject, "Open project");
    assert.equal(text.administratorsLine, "Administrators open every project as an Editor, member or not. A role given to an administrator here decides what their access tokens may do in this project, and applies to them if they become a standard user.");
    assert.equal(text.projectFailed, "This project could not be loaded. Check the connection and try again.");
    assert.equal(text.notFoundHeading, "Project not found");
    assert.equal(text.notFound, REFUSALS.project_not_found.message);
    assert.equal(text.membersHeading, "Members");
    assert.equal(text.caption, "Project members");
    assert.deepEqual(text.columns, ["Name", "Email", "Role", "State", "Added"]);
    assert.equal(text.actions, "Actions");
    assert.deepEqual(text.roles, { editor: "Editor", viewer: "Viewer" });
    assert.equal(text.active, "Active");
    assert.equal(text.deactivated, "Deactivated");
    assert.equal(text.empty, "No one is a member of this project yet. Administrators can still open it.");
    assert.equal(text.membersFailed, "The members could not be loaded. Check the connection and try again.");
    assert.equal(text.tryAgain, "Try again");
    assert.equal(text.makeViewer, "Make Viewer");
    assert.equal(text.makeEditor, "Make Editor");
    assert.equal(text.remove, "Remove");
    assert.equal(text.removeQuestion("Bea Builder", "Harbour Building"), "Remove Bea Builder from Harbour Building?");
    // With no project name read (whole-story review, finding 2; orchestrator ruling of 2026-12-07).
    assert.equal(text.removeQuestionThisProject("Bea Builder"), "Remove Bea Builder from this project?");
    assert.equal(text.removeDetail, "They can no longer open this project. Everything they entered in it stays, with their name on it.");
    assert.equal(text.removeSelf, "This is your account: you still open every project as an administrator.");
    assert.equal(text.removeOtherAdministrator, "They are an administrator, so they can still open this project as an Editor.");
    assert.equal(text.cancel, "Cancel");
    assert.equal(text.addHeading, "Add a member");
    assert.equal(text.personLabel, "Person");
    assert.equal(text.choosePerson, "Choose a person");
    assert.equal(text.roleLegend, "Role");
    assert.equal(text.add, "Add");
    assert.equal(text.adding, "Adding…");
    assert.equal(text.noPerson, "Choose a person.");
    assert.equal(text.noneLeft, "Everyone who can be added is already a member.");
    assert.equal(text.peopleCapped, "Only the first 2,000 people, by name, can be chosen.");
    assert.equal(text.peopleFailed, "People could not be loaded, so no one can be added now.");
    assert.equal(text.administratorsUnmarked, "Administrators are not marked, because the people could not be loaded.");
    assert.equal(text.removeMayBeAdministrator, "They may be an administrator, who could still open this project as an Editor.");
    assert.equal(text.readAgain, "Read again");
    assert.equal(text.accessChanged, "Not saved: access changed.");
    assert.equal(text.noAnswer, "Not known whether this was saved: there was no answer from the server. The members were read again: check them before trying once more.");
    assert.equal(text.noAnswerUnread, "Not known whether this was saved: there was no answer from the server. Read the members again before trying once more.");
  });

  test("the row buttons' accessible names begin with the visible label and carry name and email (D-7)", () => {
    assert.equal(MEMBERS_MESSAGES.rowLabel("Make Viewer", "Bea Builder", "bea@example.test"), "Make Viewer: Bea Builder (bea@example.test)");
    assert.equal(MEMBERS_MESSAGES.rowLabel("Make Editor", "Bea Builder", "bea@example.test"), "Make Editor: Bea Builder (bea@example.test)");
    assert.equal(MEMBERS_MESSAGES.rowLabel("Remove", "Bea Builder", "bea@example.test"), "Remove: Bea Builder (bea@example.test)");
  });

  test("a person in the list: name and email, an administrator's marked (D-6, D-9)", () => {
    assert.equal(MEMBERS_MESSAGES.personOption("Bea Builder", "bea@example.test", false), "Bea Builder (bea@example.test)");
    assert.equal(MEMBERS_MESSAGES.personOption("Ada Admin", "ada@example.test", true), "Ada Admin (ada@example.test) — Administrator");
  });

  test("the status lines after adding, a role change and removing (D-12)", () => {
    assert.equal(MEMBERS_MESSAGES.status.added("Bea Builder", "editor"), "Bea Builder was added as an Editor.");
    assert.equal(MEMBERS_MESSAGES.status.added("Bea Builder", "viewer"), "Bea Builder was added as a Viewer.");
    assert.equal(MEMBERS_MESSAGES.status.role("Bea Builder", "editor"), "Bea Builder is now an Editor.");
    assert.equal(MEMBERS_MESSAGES.status.role("Bea Builder", "viewer"), "Bea Builder is now a Viewer.");
    assert.equal(MEMBERS_MESSAGES.status.removed("Bea Builder"), "Bea Builder was removed from this project. Their earlier entries stay.");
  });

  test("the role as text, the other role for the row's button, and the Added date in the viewer's time zone (D-5, D-7)", () => {
    assert.equal(memberRoleText("editor"), "Editor");
    assert.equal(memberRoleText("viewer"), "Viewer");
    assert.equal(otherRole("editor"), "viewer");
    assert.equal(otherRole("viewer"), "editor");
    assert.equal(addedDate("2026-12-03T09:05:00.000Z", "UTC"), "3 December 2026");
    assert.equal(addedDate("2026-12-03T23:30:00.000Z", "Pacific/Auckland"), "4 December 2026");
  });

  test("the people offered: active accounts that are not members, in the read's order (D-6, D-13)", () => {
    const accounts = [
      { id: "a1", name: "Ada Admin", role: "administrator", active: true },
      { id: "u2", name: "Bea Builder", role: "standard", active: true },
      { id: "u3", name: "Cy Closed", role: "standard", active: false },
      { id: "u4", name: "Di Drafter", role: "standard", active: true },
    ];
    assert.deepEqual(offeredPeople(accounts, [ITEM]).map((entry) => entry.id), ["a1", "u4"]);
    assert.deepEqual(offeredPeople(accounts, []).map((entry) => entry.id), ["a1", "u2", "u4"]);
    assert.deepEqual(offeredPeople([], [ITEM]), []);
  });
});

describe("the members read's reply", () => {
  test("a declared reply answers the members", () => {
    assert.deepEqual(membersOutcome(200, MEMBERS_BODY, MEMBERS_SCHEMA), { kind: "members", members: [ITEM] });
    assert.deepEqual(membersOutcome(200, { members: [] }, MEMBERS_SCHEMA), { kind: "members", members: [] });
  });

  test("a reply that is not the declared one is a failure", () => {
    assert.deepEqual(membersOutcome(200, { members: "none" }, MEMBERS_SCHEMA), { kind: "failed" });
    assert.deepEqual(membersOutcome(200, null, MEMBERS_SCHEMA), { kind: "failed" });
  });

  test("project_not_found: the project is gone, with the code's message (D-5)", () => {
    assert.deepEqual(membersOutcome(404, refusal("project_not_found"), MEMBERS_SCHEMA), { kind: "projectGone", message: REFUSALS.project_not_found.message });
  });

  test("not_signed_in and access_changed are a lost session, each with its own message", () => {
    assert.deepEqual(membersOutcome(401, refusal("not_signed_in"), MEMBERS_SCHEMA), { kind: "signedOut", message: REFUSALS.not_signed_in.message });
    assert.deepEqual(membersOutcome(403, refusal("access_changed"), MEMBERS_SCHEMA), { kind: "signedOut", message: REFUSALS.access_changed.message });
    assert.deepEqual(membersOutcome(403, { error: { code: "access_changed" } }, MEMBERS_SCHEMA), { kind: "signedOut", message: REFUSALS.access_changed.message });
  });

  test("administrator_only: the standard user's text in place of the page (D-1)", () => {
    assert.deepEqual(membersOutcome(403, refusal("administrator_only"), MEMBERS_SCHEMA), { kind: "adminOnly" });
  });

  test("account_changed: the session read", () => {
    assert.deepEqual(membersOutcome(409, refusal("account_changed"), MEMBERS_SCHEMA), { kind: "accountChanged" });
  });

  test("a 5xx, internal_error, updating or a reply with no known code is a failure", () => {
    assert.deepEqual(membersOutcome(500, refusal("internal_error"), MEMBERS_SCHEMA), { kind: "failed" });
    assert.deepEqual(membersOutcome(503, refusal("updating"), MEMBERS_SCHEMA), { kind: "failed" });
    assert.deepEqual(membersOutcome(400, refusal("internal_error"), MEMBERS_SCHEMA), { kind: "failed" });
    assert.deepEqual(membersOutcome(500, refusal("project_not_found"), MEMBERS_SCHEMA), { kind: "failed" });
    assert.deepEqual(membersOutcome(400, { error: { code: "no_such_code", message: "x" } }, MEMBERS_SCHEMA), { kind: "failed" });
    assert.deepEqual(membersOutcome(400, "not json", MEMBERS_SCHEMA), { kind: "failed" });
  });

  test("any other known refusal is refused, with its message", () => {
    assert.deepEqual(membersOutcome(400, refusal("invalid_input"), MEMBERS_SCHEMA), { kind: "refused", message: REFUSALS.invalid_input.message });
    assert.deepEqual(membersOutcome(403, refusal("origin_refused"), MEMBERS_SCHEMA), { kind: "refused", message: REFUSALS.origin_refused.message });
  });
});

describe("the members read", () => {
  test("one GET of the read's address with the project as its query, without the app's header", async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, MEMBERS_BODY); };
    const outcome = await readMembers(PROJECT_ID, { fetcher, loadRules });
    assert.deepEqual(outcome, { kind: "members", members: [ITEM] });
    assert.equal(calls.length, 1);
    assert.equal(MEMBERS_URL, "/api/v1/project/members");
    assert.equal(calls[0].url, `/api/v1/project/members?projectId=${PROJECT_ID}`);
    assert.equal(calls[0].init.method ?? "GET", "GET");
    assert.deepEqual(calls[0].init.headers, { accept: "application/json" });
    assert.equal(calls[0].init.credentials, "same-origin");
    assert.equal(calls[0].init.cache, "no-store");
    assert.equal(calls[0].init.body, undefined);
  });

  test("a refusal is mapped as membersOutcome maps it", async () => {
    assert.deepEqual(await readMembers(PROJECT_ID, { fetcher: async () => reply(403, refusal("administrator_only")), loadRules }), { kind: "adminOnly" });
    assert.deepEqual(await readMembers(PROJECT_ID, { fetcher: async () => reply(404, refusal("project_not_found")), loadRules }), { kind: "projectGone", message: REFUSALS.project_not_found.message });
  });

  test("a failure to send, a body cut off, or rules that cannot be loaded is no answer", async () => {
    assert.deepEqual(await readMembers(PROJECT_ID, { fetcher: async () => { throw new TypeError("network"); }, loadRules }), { kind: "noAnswer" });
    const cut = { status: 200, text: async () => { throw new TypeError("reset"); } };
    assert.deepEqual(await readMembers(PROJECT_ID, { fetcher: async () => cut, loadRules }), { kind: "noAnswer" });
    assert.deepEqual(await readMembers(PROJECT_ID, { fetcher: async () => reply(200, MEMBERS_BODY), loadRules: async () => { throw new Error("chunk"); } }), { kind: "noAnswer" });
  });

  test("rules that cannot be loaded abandon the request still out, so no read is left running without a deadline (pull request 24, review round 1)", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readMembers(PROJECT_ID, { fetcher, loadRules: async () => { throw new Error("chunk"); }, timeoutMs: 60_000 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
  });

  test("past the deadline (10 seconds by default) the request is abandoned and the read is no answer", async () => {
    let signal;
    const fetcher = (url, init) => { signal = init.signal; return new Promise(() => {}); };
    const outcome = await readMembers(PROJECT_ID, { fetcher, loadRules, timeoutMs: 20 });
    assert.deepEqual(outcome, { kind: "noAnswer" });
    assert.equal(signal.aborted, true);
    const { MEMBERS_TIMEOUT_MS, MEMBER_CHANGE_TIMEOUT_MS } = await import("../src/admin/membersClient.js");
    assert.equal(MEMBERS_TIMEOUT_MS, 10000);
    assert.equal(MEMBER_CHANGE_TIMEOUT_MS, 15000);
  });
});

describe("a change's reply, for each change (D-12)", () => {
  test("a declared reply: the member as stored for an add or a role change, removed for a removal", () => {
    assert.deepEqual(memberChangeOutcome("add", 200, MEMBER_BODY, MEMBER_SCHEMA), { kind: "changed", member: MEMBER });
    assert.deepEqual(memberChangeOutcome("role", 200, MEMBER_BODY, MEMBER_SCHEMA), { kind: "changed", member: MEMBER });
    assert.deepEqual(memberChangeOutcome("remove", 200, REMOVE_BODY, REMOVE_SCHEMA), { kind: "removed" });
  });

  test("a success that is not the declared reply is refused, with internal_error's message", () => {
    for (const change of CHANGES) {
      assert.deepEqual(memberChangeOutcome(change, 200, { other: true }, SCHEMA_OF[change]), { kind: "refused", message: internal }, change);
      assert.deepEqual(memberChangeOutcome(change, 200, null, SCHEMA_OF[change]), { kind: "refused", message: internal }, change);
    }
    // A removal's reply answered to an add, and the reverse, are not the declared reply.
    assert.deepEqual(memberChangeOutcome("add", 200, REMOVE_BODY, MEMBER_SCHEMA), { kind: "refused", message: internal });
    assert.deepEqual(memberChangeOutcome("remove", 200, MEMBER_BODY, REMOVE_SCHEMA), { kind: "refused", message: internal });
  });

  test("member_exists, membership_changed, account_deactivated and account_not_found are stale: \"Not saved: \" and the message, to be read again", () => {
    for (const change of CHANGES) {
      for (const [code, status] of [["member_exists", 409], ["membership_changed", 409], ["account_deactivated", 409], ["account_not_found", 404]]) {
        assert.deepEqual(memberChangeOutcome(change, status, refusal(code), SCHEMA_OF[change]), { kind: "stale", message: `Not saved: ${REFUSALS[code].message}` }, `${change} ${code}`);
      }
    }
  });

  test("a stale refusal shows the code's own message, never the reply's (AD-22)", () => {
    const echoed = { error: { code: "member_exists", message: "typed text" } };
    assert.deepEqual(memberChangeOutcome("add", 409, echoed, MEMBER_SCHEMA), { kind: "stale", message: `Not saved: ${REFUSALS.member_exists.message}` });
  });

  test("project_not_found: the project is gone", () => {
    for (const change of CHANGES) {
      assert.deepEqual(memberChangeOutcome(change, 404, refusal("project_not_found"), SCHEMA_OF[change]), { kind: "projectGone", message: REFUSALS.project_not_found.message }, change);
    }
  });

  test("administrator_only is \"Not saved: access changed.\" (story 1.10's D-17)", () => {
    for (const change of CHANGES) {
      assert.deepEqual(memberChangeOutcome(change, 403, refusal("administrator_only"), SCHEMA_OF[change]), { kind: "adminOnly", message: "Not saved: access changed." }, change);
    }
  });

  test("account_changed brings the session read, with its line", () => {
    for (const change of CHANGES) {
      assert.deepEqual(memberChangeOutcome(change, 409, refusal("account_changed"), SCHEMA_OF[change]), { kind: "accountChanged", message: `Not saved: ${REFUSALS.account_changed.message}` }, change);
    }
  });

  test("not_signed_in and access_changed are a lost session, each with its own message (story 1.9's D-10)", () => {
    for (const change of CHANGES) {
      assert.deepEqual(memberChangeOutcome(change, 401, refusal("not_signed_in"), SCHEMA_OF[change]), { kind: "signedOut", message: REFUSALS.not_signed_in.message }, change);
      assert.deepEqual(memberChangeOutcome(change, 403, refusal("access_changed"), SCHEMA_OF[change]), { kind: "signedOut", message: REFUSALS.access_changed.message }, change);
    }
  });

  test("two_step_setup_required, invalid_input, updating and any other known code are refused with \"Not saved: \" and their message, a 5xx included", () => {
    for (const change of CHANGES) {
      for (const [code, status] of [["two_step_setup_required", 403], ["invalid_input", 400], ["updating", 503], ["origin_refused", 403]]) {
        assert.deepEqual(memberChangeOutcome(change, status, refusal(code), SCHEMA_OF[change]), { kind: "refused", message: `Not saved: ${REFUSALS[code].message}` }, `${change} ${code}`);
      }
    }
  });

  test("a 5xx with no known code, as something between the page and the server answers, is as no answer: the change may have been saved", () => {
    for (const change of CHANGES) {
      for (const [status, body] of [[502, null], [503, "Not available."], [520, "<html></html>"], [500, { error: { code: "no_such_code", message: "typed text" } }]]) {
        assert.deepEqual(memberChangeOutcome(change, status, body, SCHEMA_OF[change]), { kind: "noAnswer", message: MEMBERS_MESSAGES.noAnswer }, `${change} ${status}`);
      }
    }
  });

  test("internal_error, which the router also answers after the work is done, is not known whether it was saved", () => {
    for (const change of CHANGES) {
      assert.deepEqual(memberChangeOutcome(change, 500, refusal("internal_error"), SCHEMA_OF[change]), { kind: "noAnswer", message: MEMBERS_MESSAGES.noAnswer }, change);
    }
    assert.match(MEMBERS_MESSAGES.noAnswer, /^Not known whether this was saved: /);
  });

  test("a 4xx with an unknown code or a body that is not JSON is refused, with internal_error's message", () => {
    for (const change of CHANGES) {
      assert.deepEqual(memberChangeOutcome(change, 400, { error: { code: "no_such_code", message: "typed text" } }, SCHEMA_OF[change]), { kind: "refused", message: internal }, change);
      assert.deepEqual(memberChangeOutcome(change, 413, null, SCHEMA_OF[change]), { kind: "refused", message: internal }, change);
    }
  });
});

describe("sending a change", () => {
  test("each change's route", () => {
    assert.deepEqual(MEMBER_CHANGE_URLS, {
      add: "/api/v1/project/members",
      role: "/api/v1/project/members/role",
      remove: "/api/v1/project/members/remove",
    });
  });

  test("a change's input: an add carries no version; a role change and a removal carry the version read (standing rule 1); a removal no role", () => {
    assert.deepEqual(memberChangeInput("add", INPUT), { accountId: "me", projectId: PROJECT_ID, memberId: "u2", role: "viewer" });
    assert.deepEqual(memberChangeInput("role", INPUT), { accountId: "me", projectId: PROJECT_ID, memberId: "u2", role: "viewer", version: 2 });
    assert.deepEqual(memberChangeInput("remove", INPUT), { accountId: "me", projectId: PROJECT_ID, memberId: "u2", version: 2 });
  });

  test("each change posts its input as JSON to its route, once, with the app's header, answering the mapped reply", async () => {
    for (const change of CHANGES) {
      const calls = [];
      const fetcher = async (url, init) => { calls.push({ url, init }); return reply(200, SUCCESS[change]); };
      const outcome = await sendMemberChange(change, INPUT, { fetcher, loadHeaders: headers, loadRules });
      assert.deepEqual(outcome, change === "remove" ? { kind: "removed" } : { kind: "changed", member: MEMBER }, change);
      assert.equal(calls.length, 1, change);
      assert.equal(calls[0].url, MEMBER_CHANGE_URLS[change], change);
      assert.equal(calls[0].init.method, "POST", change);
      assert.deepEqual(JSON.parse(calls[0].init.body), memberChangeInput(change, INPUT), change);
      assert.equal(calls[0].init.headers["x-site-survey-design"], "1", change);
      assert.equal(calls[0].init.credentials, "same-origin", change);
    }
  });

  test("every refusal kind is mapped as memberChangeOutcome maps it, for each change, and sent once", async () => {
    const cases = [
      [409, refusal("member_exists"), "stale"],
      [409, refusal("membership_changed"), "stale"],
      [409, refusal("account_deactivated"), "stale"],
      [404, refusal("account_not_found"), "stale"],
      [404, refusal("project_not_found"), "projectGone"],
      [403, refusal("administrator_only"), "adminOnly"],
      [409, refusal("account_changed"), "accountChanged"],
      [401, refusal("not_signed_in"), "signedOut"],
      [403, refusal("access_changed"), "signedOut"],
      [503, refusal("updating"), "refused"],
      [500, refusal("internal_error"), "noAnswer"],
      [400, refusal("invalid_input"), "refused"],
    ];
    for (const change of CHANGES) {
      for (const [status, body, kind] of cases) {
        let sent = 0;
        const fetcher = async () => { sent += 1; return reply(status, body); };
        const outcome = await sendMemberChange(change, INPUT, { fetcher, loadHeaders: headers, loadRules });
        assert.equal(outcome.kind, kind, `${change} ${body.error.code}`);
        assert.deepEqual(outcome, memberChangeOutcome(change, status, body, SCHEMA_OF[change]), `${change} ${body.error.code}`);
        assert.equal(sent, 1, `${change} ${body.error.code}: sent once`);
      }
    }
  });

  test("no reply, a deadline passed, a body cut off or rules that cannot be loaded is no answer, never sent again, for each change", async () => {
    const noAnswer = { kind: "noAnswer", message: MEMBERS_MESSAGES.noAnswer };
    for (const change of CHANGES) {
      let sent = 0;
      const hangUp = async () => { sent += 1; throw new TypeError("reset"); };
      assert.deepEqual(await sendMemberChange(change, INPUT, { fetcher: hangUp, loadHeaders: headers, loadRules }), noAnswer, change);
      assert.equal(sent, 1, change);
      let signal;
      const stall = (url, init) => { signal = init.signal; return new Promise(() => {}); };
      assert.deepEqual(await sendMemberChange(change, INPUT, { fetcher: stall, loadHeaders: headers, loadRules, timeoutMs: 20 }), noAnswer, change);
      assert.equal(signal.aborted, true, change);
      const cut = async () => ({ status: 200, text: async () => { throw new TypeError("reset"); }, headers: new Map() });
      assert.deepEqual(await sendMemberChange(change, INPUT, { fetcher: cut, loadHeaders: headers, loadRules }), noAnswer, change);
      const ok = async () => reply(200, SUCCESS[change]);
      assert.deepEqual(await sendMemberChange(change, INPUT, { fetcher: ok, loadHeaders: headers, loadRules: async () => { throw new Error("chunk"); } }), noAnswer, change);
    }
  });

  test("a 4xx that is not JSON is answered as refused; a 5xx that is not JSON as no answer", async () => {
    for (const change of CHANGES) {
      const html = (status) => async () => ({ status, text: async () => "<html>", headers: new Map() });
      assert.deepEqual(await sendMemberChange(change, INPUT, { fetcher: html(413), loadHeaders: headers, loadRules }), { kind: "refused", message: internal }, change);
      assert.deepEqual(await sendMemberChange(change, INPUT, { fetcher: html(502), loadHeaders: headers, loadRules }), { kind: "noAnswer", message: MEMBERS_MESSAGES.noAnswer }, change);
    }
  });
});

describe("the set-up-only event (story 1.11, spec 7)", () => {
  test("is raised once for two_step_setup_required on the read and on each change, and not for other replies", async () => {
    const { TWO_STEP_SETUP_REQUIRED_EVENT } = await import("../src/twoStepRequired.js");
    const target = new EventTarget();
    let raised = 0;
    target.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, () => { raised += 1; });
    globalThis.window = target;
    try {
      const required = refusal("two_step_setup_required");
      const read = await readMembers(PROJECT_ID, { fetcher: async () => reply(403, required), loadRules });
      assert.deepEqual(read, { kind: "refused", message: REFUSALS.two_step_setup_required.message });
      assert.equal(raised, 1);
      for (const change of CHANGES) {
        const outcome = await sendMemberChange(change, INPUT, { fetcher: async () => reply(403, required), loadHeaders: headers, loadRules });
        assert.deepEqual(outcome, { kind: "refused", message: `Not saved: ${REFUSALS.two_step_setup_required.message}` }, change);
      }
      assert.equal(raised, 4);
      await readMembers(PROJECT_ID, { fetcher: async () => reply(200, MEMBERS_BODY), loadRules });
      await sendMemberChange("add", INPUT, { fetcher: async () => reply(200, MEMBER_BODY), loadHeaders: headers, loadRules });
      await sendMemberChange("role", INPUT, { fetcher: async () => reply(409, refusal("membership_changed")), loadHeaders: headers, loadRules });
      assert.equal(raised, 4);
    } finally {
      delete globalThis.window;
    }
  });
});
