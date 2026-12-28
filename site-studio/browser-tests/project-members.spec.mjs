import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// A project's members in Administration (story 1.12, spec 3a; criterion 3's add and change; D-1,
// D-5 to D-7, D-9, D-11 to D-13, D-18; deferred rows I1, I4, I8, I9's stale part) against the real
// built Worker, on each project's second sign-in server (`signInServers(project)[1]`), where real
// accounts and projects may be made (story 1.7's D-11; the first server's list must stay empty,
// projects.spec.mjs checks it). Accounts, projects, memberships and changes "meanwhile" are made
// through the routes from separate request contexts, as SECOND, between the page's read and the
// press; the browser keeps its own cookie. Each test signs in an administrator made for it, never
// SECOND, and the administrators of the D-9 rows are fresh accounts made by the test, so memberships
// left on the shared server do not change other files' views. Project names and emails carry this
// file's label, the browser project and the repeat; rows are found by email, never counted across
// the server. Spec 3b adds Remove (criteria 3's remove and 4), no answer, held controls, the
// refresh after a dialog, the guard and criterion 5 (D-1, D-7, D-8, D-12, D-14; deferred rows I7 and
// I9's no-answer part); a no-answer row waits out a change's 15-second limit. No test here makes a
// refused sign-in. Every password here is made up for the test; none is printed.

// One at a time (the config's single worker). Each sign-in runs a slow scrypt hash.
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a project members tester's long passphrase";
const SESSION_PATH = "/api/v1/session";
const MEMBERS_API = "/api/v1/project/members";
const ROLE_API = "/api/v1/project/members/role";
const REMOVE_API = "/api/v1/project/members/remove";
const ACCOUNTS_API = "/api/v1/accounts";
const PROJECTS_PATH = "/administration/projects";
const STANDARD_ONLY = "Only an administrator can open Administration.";
const ADMINISTRATORS_LINE = "Administrators open every project as an Editor, member or not. A role given to an administrator here decides what their access tokens may do in this project, and applies to them if they become a standard user.";
const EMPTY = "No one is a member of this project yet. Administrators can still open it.";
const CAPTION = "Project members";
const MEMBERS_FAILED = "The members could not be loaded. Check the connection and try again.";
const PEOPLE_FAILED = "People could not be loaded, so no one can be added now.";
const NO_PERSON = "Choose a person.";
const PEOPLE_CAPPED = "Only the first 2,000 people, by name, can be chosen.";
const NONE_LEFT = "Everyone who can be added is already a member.";
const PROJECT_FAILED = "This project could not be loaded. Check the connection and try again.";
const ACCESS_CHANGED_LINE = "Not saved: access changed.";
const PROJECT_NOT_FOUND = "This project is not on this installation, or you do not have access to it.";
const MEMBER_EXISTS = "This person is already a member of this project. Nothing was changed.";
const MEMBERSHIP_CHANGED = "This person's access to the project was changed or removed by someone else. Nothing was changed. Read the members again.";
const ACCOUNT_DEACTIVATED = "This account is deactivated. Reactivate it first. Nothing was changed.";
const DATE = /^\d{1,2} [A-Z][a-z]+ \d{4}$/;

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "projectmembers");
const namesFor = (labels, testInfo) => labels.map((label) => `Project members ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`);
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
// One matcher per path, so `page.unroute(pathIs(path))` removes the route `page.route(pathIs(path))`
// added: Playwright matches a function by identity.
const matchers = new Map();
const pathIs = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};
const membersPath = (id) => `${PROJECTS_PATH}/${id}`;
const menuButton = (page) => page.locator(".account-trigger");
const administrationItem = (page) => page.getByRole("link", { name: "Administration" });
const projectHeading = (page, name) => page.getByRole("heading", { name, exact: true, level: 2 });
const membersHeading = (page) => page.getByRole("heading", { name: "Members", exact: true, level: 3 });
const membersTable = (page) => page.getByRole("table", { name: CAPTION });
const rowFor = (page, person) => membersTable(page).getByRole("row").filter({ hasText: person.email });
const personField = (page) => page.getByRole("combobox", { name: "Person" });
const roleRadio = (page, name) => page.getByRole("radio", { name, exact: true });
const addButton = (page) => page.getByRole("button", { name: "Add", exact: true });
const readAgainButton = (page) => page.getByRole("button", { name: "Read again", exact: true });
const optionText = (person, administrator = false) => `${person.name} (${person.email})${administrator ? " — Administrator" : ""}`;
const rowButton = (page, label, person) => page.getByRole("button", { name: `${label}: ${person.name} (${person.email})`, exact: true });
// The page's own status line: the page also has the reset notice's live region, always rendered
// (story 1.11), so a bare status role matches more than one element.
const membersStatus = (page) => page.getByRole("status").and(page.locator(".project-members-status"));

/** Every request the page sends to `path` with `method`, from now on, each as its parsed body (or null). */
function watchRequests(page, path, method) {
  const seen = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname !== path || request.method() !== method) return;
    let body = null;
    try { body = request.postDataJSON(); } catch { body = null; }
    seen.push(body);
  });
  return seen;
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Hides and shows the tab: the page's visibility read of the session runs. */
async function reread(page) {
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
}

/** SECOND's API, from a request context of its own; `dispose` when done. */
async function secondApi(playwright, origin) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  const headers = { origin, ...APP };
  async function entry(email) {
    const reply = await api.get(`${origin}${ACCOUNTS_API}`, { headers: APP });
    expect(reply.status(), "the accounts read").toBe(200);
    const found = (await reply.json()).accounts.find((account) => account.email === email);
    expect(found, `an account for ${email}`).toBeTruthy();
    return found;
  }
  async function member(projectId, email) {
    const reply = await api.get(`${origin}${MEMBERS_API}?projectId=${projectId}`, { headers: APP });
    expect(reply.status(), "the members read").toBe(200);
    return (await reply.json()).members.find((item) => item.email === email) ?? null;
  }
  return {
    entry,
    member,
    async invite({ email, name, role }) {
      const reply = await api.post(`${origin}/api/v1/invitations`, { headers, data: { accountId, email, name, role, projects: [] } });
      expect(reply.status(), "inviting through the API").toBe(200);
      return (await reply.json()).link;
    },
    async setRole(email, role) {
      const { id, version } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/role`, { headers, data: { accountId, userId: id, version, role } });
      expect(reply.status(), "a role change through the API").toBe(200);
    },
    async deactivate(email) {
      const { id, version } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/deactivate`, { headers, data: { accountId, userId: id, version } });
      expect(reply.status(), "a deactivation through the API").toBe(200);
    },
    async addMember(projectId, email, role) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}${MEMBERS_API}`, { headers, data: { accountId, projectId, memberId: id, role } });
      expect(reply.status(), "adding a member through the API").toBe(200);
    },
    async removeMember(projectId, email) {
      const { accountId: memberId, version } = await member(projectId, email);
      const reply = await api.post(`${origin}${REMOVE_API}`, { headers, data: { accountId, projectId, memberId, version } });
      expect(reply.status(), "removing a member through the API").toBe(200);
    },
    async signOutEverywhere(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/sign-out`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "signing out everywhere through the API").toBe(200);
    },
    async require(email, required) {
      const { id, version } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/two-step/require`, { headers, data: { accountId, userId: id, required, version } });
      expect(reply.status(), "the requirement through the API").toBe(200);
    },
    async setMemberRole(projectId, email, role) {
      const { accountId: memberId, version } = await member(projectId, email);
      const reply = await api.post(`${origin}${ROLE_API}`, { headers, data: { accountId, projectId, memberId, role, version } });
      expect(reply.status(), "a member's role change through the API").toBe(200);
    },
    dispose: () => api.dispose(),
  };
}

/** Runs `act` with SECOND's API, from a request context used once. */
async function asSecond(playwright, origin, act) {
  const api = await secondApi(playwright, origin);
  try {
    return await act(api);
  } finally {
    await api.dispose();
  }
}

/** Makes an account with `role` on `origin` through an invitation from SECOND; answers `{ email, name, password }`. */
async function accountThroughApi(playwright, origin, { email, name, role }) {
  const link = await asSecond(playwright, origin, (api) => api.invite({ email, name, role }));
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
    });
    expect(accept.status(), "accepting through the API").toBe(200);
  } finally {
    await person.dispose();
  }
  return { email, name, password: PASSWORD };
}

/** A fresh administrator for the test (never SECOND, whose memberships other files read). */
function administratorFor(playwright, origin, label, testInfo, name) {
  return accountThroughApi(playwright, origin, { email: emailFor(label, testInfo), name, role: "administrator" });
}

/** A fresh standard account for the test. */
function standardFor(playwright, origin, label, testInfo, name) {
  return accountThroughApi(playwright, origin, { email: emailFor(label, testInfo), name, role: "standard" });
}

/** Signs the browser in through the API as `person` and opens `path`. */
async function openAt(page, origin, person, path) {
  await signInThroughApi(page.context(), origin, person);
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(person.name);
}

/** Opens a project's members page as `person` and waits for its project, members and people reads. */
async function openMembers(page, origin, person, project) {
  await openAt(page, origin, person, membersPath(project.id));
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(membersTable(page).or(page.getByText(EMPTY, { exact: true }))).toBeVisible();
  await expect(page.getByText("Loading people…")).toHaveCount(0);
}

/** Checks the menu offers "Administration" exactly when `offered`. The menu is closed again. */
async function menuOffersAdministration(page, offered, message) {
  await menuButton(page).click();
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  await expect(administrationItem(page), message).toHaveCount(offered ? 1 : 0);
  await page.keyboard.press("Escape");
}

/**
 * Waits until no member control is held: after a change the members and people are read again, and
 * every control stays held (`aria-disabled`) until that read has answered.
 */
async function settled(page) {
  await expect(page.locator('.project-members [aria-disabled="true"]')).toHaveCount(0);
}

/** The row's cells: name, email, role, state, added. */
async function expectRow(page, person, { role, state }) {
  const row = rowFor(page, person);
  await expect(row).toHaveCount(1);
  const cells = row.locator("th, td");
  await expect(cells.nth(0).getByRole("link", { name: person.name, exact: true })).toHaveAttribute("href", /^\/administration\/users\/.+/);
  await expect(cells.nth(1)).toHaveText(person.email);
  await expect(cells.nth(2)).toHaveText(role);
  await expect(cells.nth(3)).toHaveText(state);
  await expect(cells.nth(4)).toHaveText(DATE);
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Open, Empty, Add Editor; add Viewer: the Projects table's row opens the members page with its heading, Open project and the line about administrators; two people added as Editor and Viewer show their rows, leave the person list, and the form is cleared with Viewer chosen (criterion 3; D-5, D-6, D-11; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "open", testInfo, "Ope Open");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Open"], testInfo));
  const editor = await standardFor(playwright, origin, "openeditor", testInfo, "Eve Editor");
  const viewer = await standardFor(playwright, origin, "openviewer", testInfo, "Vic Viewer");
  const editorId = await asSecond(playwright, origin, async (api) => (await api.entry(editor.email)).id);

  await openAt(page, origin, admin, PROJECTS_PATH);
  await page.getByRole("table", { name: "Projects on this installation" }).locator(`a[href="${membersPath(project.id)}"]`).click();
  await expect(page).toHaveURL(`${origin}${membersPath(project.id)}`);
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(page.getByRole("link", { name: "Open project", exact: true })).toHaveAttribute("href", `/projects/${project.id}`);
  await expect(page.getByRole("link", { name: "Back to Projects", exact: true })).toHaveAttribute("href", PROJECTS_PATH);
  await expect(page.getByText(ADMINISTRATORS_LINE, { exact: true })).toBeVisible();
  await expect(membersHeading(page)).toBeVisible();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(membersTable(page)).toHaveCount(0);
  await expect(personField(page)).toBeVisible();
  await expect(roleRadio(page, "Viewer")).toBeChecked();
  await expect(roleRadio(page, "Editor")).not.toBeChecked();
  await expect(membersStatus(page)).toHaveText("");
  // The add form's heading and its first option, word for word (whole-story review, finding 11).
  await expect(page.getByRole("heading", { name: "Add a member", exact: true, level: 3 })).toBeVisible();
  await expect(personField(page).locator("option").first()).toHaveText("Choose a person");
  await expect(personField(page)).toHaveValue("");
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);

  const adds = watchRequests(page, MEMBERS_API, "POST");
  const reads = watchRequests(page, MEMBERS_API, "GET");
  const peopleReads = watchRequests(page, ACCOUNTS_API, "GET");
  await personField(page).selectOption({ label: optionText(editor) });
  await roleRadio(page, "Editor").check();
  await addButton(page).click();
  await expect(membersStatus(page)).toHaveText(`${editor.name} was added as an Editor.`);
  await expect(membersStatus(page)).toBeFocused();
  await expectRow(page, editor, { role: "Editor", state: "Active" });
  await expect(rowFor(page, editor).getByRole("link", { name: editor.name, exact: true })).toHaveAttribute("href", `/administration/users/${encodeURIComponent(editorId)}`);
  expect(adds, "one add, with no version").toHaveLength(1);
  expect(adds[0]).toEqual({ accountId: expect.any(String), projectId: project.id, memberId: editorId, role: "editor" });
  await expect.poll(() => reads.length, { message: "the members read again after the add (D-11)" }).toBeGreaterThan(0);
  await expect.poll(() => peopleReads.length, { message: "the people read again after the add (D-11)" }).toBeGreaterThan(0);
  await expect(personField(page).locator("option", { hasText: optionText(editor) })).toHaveCount(0);
  await expect(personField(page)).toHaveValue("");
  await expect(roleRadio(page, "Viewer")).toBeChecked();
  await expect(page.getByText(EMPTY)).toHaveCount(0);

  await settled(page);
  await personField(page).selectOption({ label: optionText(viewer) });
  await addButton(page).click();
  await expect(membersStatus(page)).toHaveText(`${viewer.name} was added as a Viewer.`);
  await expectRow(page, viewer, { role: "Viewer", state: "Active" });
  await expectRow(page, editor, { role: "Editor", state: "Active" });
  await expect(personField(page).locator("option", { hasText: optionText(viewer) })).toHaveCount(0);
  await expect(personField(page)).toHaveValue("");
  await expect(roleRadio(page, "Viewer")).toBeChecked();
  await expect(rowButton(page, "Make Viewer", editor)).toHaveText("Make Viewer");
  await expect(rowButton(page, "Make Editor", viewer)).toHaveText("Make Editor");
  // The members table's column headers, the last one visually hidden (whole-story review, finding 11).
  await expect(membersTable(page).getByRole("columnheader")).toHaveText(["Name", "Email", "Role", "State", "Added", "Actions"]);
  await expect(membersTable(page).locator("thead th").last().locator(".sr-only")).toHaveText("Actions");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no sideways scroll of the page").toBe(true);
  await expectAccessible(page);
});

test("No person: Add with Choose a person shows Choose a person., sends nothing and focuses Person (D-6, D-12)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "noperson", testInfo, "Nop No Person");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["No Person"], testInfo));
  await openMembers(page, origin, admin, project);
  const adds = watchRequests(page, MEMBERS_API, "POST");
  await expect(personField(page)).toHaveValue("");
  await addButton(page).click();
  await expect(page.getByText(NO_PERSON, { exact: true })).toBeVisible();
  await expect(personField(page)).toBeFocused();
  await expect(personField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(membersStatus(page)).toHaveText("");
  expect(adds, "nothing sent").toEqual([]);
});

test("Role change: Make Viewer on an Editor sends the version read, shows ‹name› is now a Viewer., reads the members again, and that member signed in elsewhere sees Viewer on their projects list (criterion 3; D-7, D-11; deferred rows I1, I8)", async ({ page, browser, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "role", testInfo, "Rol Role");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Role"], testInfo));
  const member = await standardFor(playwright, origin, "rolemember", testInfo, "Rom Member");
  const stored = await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, member.email, "editor");
    return api.member(project.id, member.email);
  });
  await openMembers(page, origin, admin, project);
  await expectRow(page, member, { role: "Editor", state: "Active" });
  const changes = watchRequests(page, ROLE_API, "POST");
  const reads = watchRequests(page, MEMBERS_API, "GET");
  await rowButton(page, "Make Viewer", member).click();
  await expect(membersStatus(page)).toHaveText(`${member.name} is now a Viewer.`);
  await expect(membersStatus(page)).toBeFocused();
  await expectRow(page, member, { role: "Viewer", state: "Active" });
  await expect(rowButton(page, "Make Editor", member)).toBeVisible();
  await expect(rowButton(page, "Make Viewer", member)).toHaveCount(0);
  expect(changes, "one role change").toHaveLength(1);
  expect(changes[0], "the role change carries the version read").toEqual({ accountId: expect.any(String), projectId: project.id, memberId: stored.accountId, role: "viewer", version: stored.version });
  await expect.poll(() => reads.length, { message: "the members read again after the change (D-11)" }).toBeGreaterThan(0);

  // The member, signed in elsewhere, sees the new role on their projects list (accepted limit 1.8 row 23).
  const elsewhere = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const other = await elsewhere.newPage();
    await signInThroughApi(elsewhere, origin, member);
    await other.goto(`${origin}/projects`);
    const link = other.locator(`a[href="/projects/${project.id}"]`);
    const row = other.locator(".projects-list li", { has: link });
    await expect(row.locator("a")).toHaveText(project.name);
    await expect(row.locator(".projects-role")).toHaveText("Your role: Viewer");
  } finally {
    await elsewhere.close();
  }
});

test("Administrator: a fresh administrator added as Viewer and oneself added are listed with the Administrator chip and their role; the person list marks administrators; Make Editor works on them (D-9, Kevin's; deferred row I4)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "admin", testInfo, "Adm Self");
  const other = await administratorFor(playwright, origin, "adminother", testInfo, "Ado Other Administrator");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Administrators"], testInfo));
  await openMembers(page, origin, admin, project);
  await expect(page.getByText(ADMINISTRATORS_LINE, { exact: true })).toBeVisible();
  await expect(personField(page).locator("option", { hasText: optionText(other, true) })).toHaveCount(1);
  await expect(personField(page).locator("option", { hasText: optionText(admin, true) })).toHaveCount(1);

  await personField(page).selectOption({ label: optionText(other, true) });
  await expect(roleRadio(page, "Viewer")).toBeChecked();
  await addButton(page).click();
  await expect(membersStatus(page)).toHaveText(`${other.name} was added as a Viewer.`);
  await expectRow(page, other, { role: "Viewer", state: "Active" });
  await expect(rowFor(page, other).locator("th .users-role")).toHaveText("Administrator");

  await settled(page);
  await personField(page).selectOption({ label: optionText(admin, true) });
  await roleRadio(page, "Editor").check();
  await addButton(page).click();
  await expect(membersStatus(page)).toHaveText(`${admin.name} was added as an Editor.`);
  await expectRow(page, admin, { role: "Editor", state: "Active" });
  await expect(rowFor(page, admin).locator("th .users-role")).toHaveText("Administrator");

  await settled(page);
  await rowButton(page, "Make Editor", other).click();
  await expect(membersStatus(page)).toHaveText(`${other.name} is now an Editor.`);
  await expectRow(page, other, { role: "Editor", state: "Active" });
  await expectAccessible(page);
});

test("Deactivated: a member deactivated through the routes shows the Deactivated chip and Make Editor works; a deactivated account is not in the person list (D-13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "deactivated", testInfo, "Dea Deactivated");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Deactivated"], testInfo));
  const member = await standardFor(playwright, origin, "deactivatedmember", testInfo, "Dem Member");
  const outsider = await standardFor(playwright, origin, "deactivatedoutsider", testInfo, "Deo Outsider");
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, member.email, "viewer");
    await api.deactivate(member.email);
    await api.deactivate(outsider.email);
  });
  await openMembers(page, origin, admin, project);
  await expectRow(page, member, { role: "Viewer", state: "Deactivated" });
  await expect(personField(page).locator("option", { hasText: outsider.email })).toHaveCount(0);
  await expect(personField(page).locator("option", { hasText: member.email })).toHaveCount(0);
  await rowButton(page, "Make Editor", member).click();
  await expect(membersStatus(page)).toHaveText(`${member.name} is now an Editor.`);
  await expectRow(page, member, { role: "Editor", state: "Deactivated" });
  await expectAccessible(page);
});

test("Stale role: a role changed through the API after the page's read is refused membership_changed with Read again; Read again shows the new state, clears the line and focuses Members (D-12)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "stalerole", testInfo, "Str Stale Role");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Stale Role"], testInfo));
  const member = await standardFor(playwright, origin, "stalerolemember", testInfo, "Srm Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  await expectRow(page, member, { role: "Editor", state: "Active" });
  await asSecond(playwright, origin, (api) => api.setMemberRole(project.id, member.email, "viewer"));
  const changes = watchRequests(page, ROLE_API, "POST");
  await rowButton(page, "Make Viewer", member).click();
  await expect(membersStatus(page)).toHaveText(`Not saved: ${MEMBERSHIP_CHANGED}`);
  await expect(membersStatus(page)).toBeFocused();
  await expect(readAgainButton(page)).toBeVisible();
  // Not read again by itself: the row still shows what the page read.
  await expectRow(page, member, { role: "Editor", state: "Active" });
  expect(changes, "sent once, never again").toHaveLength(1);
  await readAgainButton(page).click();
  await expectRow(page, member, { role: "Viewer", state: "Active" });
  await expect(membersStatus(page)).toHaveText("");
  await expect(readAgainButton(page)).toHaveCount(0);
  await expect(membersHeading(page)).toBeFocused();
  expect(changes, "Read again sends no change").toHaveLength(1);
});

test("Stale add, Choice gone: a person added through the API after the page's read is refused member_exists with Read again, the choice kept; Read again resets the choice to Choose a person, keeps the role, clears the line and focuses Members (D-6, D-12; deferred row I9)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "staleadd", testInfo, "Sta Stale Add");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Stale Add"], testInfo));
  const person = await standardFor(playwright, origin, "staleaddperson", testInfo, "Sap Person");
  await openMembers(page, origin, admin, project);
  await personField(page).selectOption({ label: optionText(person) });
  const chosen = await personField(page).inputValue();
  await roleRadio(page, "Editor").check();
  await asSecond(playwright, origin, (api) => api.addMember(project.id, person.email, "viewer"));
  const adds = watchRequests(page, MEMBERS_API, "POST");
  await addButton(page).click();
  await expect(membersStatus(page)).toHaveText(`Not saved: ${MEMBER_EXISTS}`);
  await expect(membersStatus(page)).toBeFocused();
  await expect(readAgainButton(page)).toBeVisible();
  await expect(personField(page)).toHaveValue(chosen);
  await expect(roleRadio(page, "Editor")).toBeChecked();
  expect(adds, "sent once, never again").toHaveLength(1);

  await readAgainButton(page).click();
  await expectRow(page, person, { role: "Viewer", state: "Active" });
  await expect(personField(page)).toHaveValue("");
  await expect(personField(page).locator("option", { hasText: person.email })).toHaveCount(0);
  await expect(roleRadio(page, "Editor")).toBeChecked();
  await expect(membersStatus(page)).toHaveText("");
  await expect(membersHeading(page)).toBeFocused();
  expect(adds, "Read again sends no add").toHaveLength(1);
});

test("Deactivated meanwhile: a person deactivated through the API after the page's read is refused account_deactivated with Read again (D-12, D-13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "meanwhile", testInfo, "Mea Meanwhile");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Meanwhile"], testInfo));
  const person = await standardFor(playwright, origin, "meanwhileperson", testInfo, "Mep Person");
  await openMembers(page, origin, admin, project);
  await personField(page).selectOption({ label: optionText(person) });
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  await addButton(page).click();
  await expect(membersStatus(page)).toHaveText(`Not saved: ${ACCOUNT_DEACTIVATED}`);
  await expect(readAgainButton(page)).toBeVisible();
  await readAgainButton(page).click();
  await expect(personField(page).locator("option", { hasText: person.email })).toHaveCount(0);
  await expect(personField(page)).toHaveValue("");
});

test("Demoted: the page's administrator demoted through the API, then a role change, shows Not saved: access changed., reads the session, and the page stays (D-12; story 1.10's D-17)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "demoted", testInfo, "Dmt Demoted");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Demoted"], testInfo));
  const member = await standardFor(playwright, origin, "demotedmember", testInfo, "Dmm Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  const sessionReads = watchRequests(page, SESSION_PATH, "GET");
  const changes = watchRequests(page, ROLE_API, "POST");
  await rowButton(page, "Make Viewer", member).click();
  await expect(membersStatus(page)).toHaveText(ACCESS_CHANGED_LINE);
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await menuOffersAdministration(page, false, "the menu lost Administration");
  // The page stays as it is (the latch): the table, its row and the line.
  await expectRow(page, member, { role: "Editor", state: "Active" });
  await expect(membersStatus(page)).toHaveText(ACCESS_CHANGED_LINE);
  await expect(page.getByText(STANDARD_ONLY)).toHaveCount(0);
  expect(changes, "sent once, never again").toHaveLength(1);
});

test("Demoted, Try again: with the members read failed, the page's administrator demoted, Try again shows the standard user's text, not Project not found (D-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "demotedretry", testInfo, "Dtr Demoted Retry");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Demoted Retry"], testInfo));
  await page.route(pathIs(MEMBERS_API), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500))
    : route.fallback()));
  await openAt(page, origin, admin, membersPath(project.id));
  const failure = page.getByRole("alert").filter({ hasText: MEMBERS_FAILED });
  await expect(failure).toHaveText(`${MEMBERS_FAILED}Try again`);
  await page.unroute(pathIs(MEMBERS_API));
  await page.evaluate(() => { window.__notReloaded = true; });
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  const sessionReads = watchRequests(page, SESSION_PATH, "GET");
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect(page.locator(".administration-section").getByRole("link", { name: "Go to Projects" })).toHaveAttribute("href", "/projects");
  await expect(page.getByText("Project not found")).toHaveCount(0);
  await expect(page.getByText(PROJECT_NOT_FOUND)).toHaveCount(0);
  await expect(membersTable(page)).toHaveCount(0);
  await expect(personField(page)).toHaveCount(0);
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await menuOffersAdministration(page, false, "the menu lost Administration");

  // Promoted again: a session read shows the role's rise, and the page reads everything again,
  // without a reload (D-1).
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(membersHeading(page)).toBeVisible();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(personField(page)).toBeVisible();
  await expect(page.getByText(STANDARD_ONLY)).toHaveCount(0);
  expect(await page.evaluate(() => window.__notReloaded === true), "the page did not reload").toBe(true);
});

test("Promoted before a stale refusal: a members read sent before the session showed a standard user, answered administrator_only after the session showed the promotion, reads the page again once, and the members return (D-1; pull request 24, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "promotedbefore", testInfo, "Pmb Promoted Before");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Promoted Before"], testInfo));
  // The first members read fails, so the page offers Try again.
  await page.route(pathIs(MEMBERS_API), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500))
    : route.fallback()));
  await openAt(page, origin, admin, membersPath(project.id));
  const failure = page.getByRole("alert").filter({ hasText: MEMBERS_FAILED });
  await expect(failure).toHaveText(`${MEMBERS_FAILED}Try again`);
  await page.unroute(pathIs(MEMBERS_API));
  await page.evaluate(() => { window.__notReloaded = true; });
  // Demoted, and the page has not read it yet: once it has, Try again is held (SCRUM-274).
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  // Try again's read is held; promoted meanwhile, and the session shows it; then the held read is
  // answered administrator_only, as it was sent before the promotion.
  const stale = gate();
  let held = 0;
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() !== "GET" || held > 0) return route.fallback();
    held += 1;
    await stale.held;
    return route.fulfill(jsonReply({ error: { code: "administrator_only", message: "Only an administrator can do this." } }, 403));
  });
  const reads = watchRequests(page, MEMBERS_API, "GET");
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => held, { message: "Try again's read is held" }).toBe(1);
  // The session now shows a standard user; the page stays (story 1.10's D-17).
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows a standard user");
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await menuOffersAdministration(page, true, "the session shows the promotion");
  stale.release();
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(personField(page)).toBeVisible();
  await expect(page.getByText(STANDARD_ONLY)).toHaveCount(0);
  expect(reads, "Try again's read, then one more").toHaveLength(2);
  expect(await page.evaluate(() => window.__notReloaded === true), "the page did not reload").toBe(true);
  await page.unroute(pathIs(MEMBERS_API));
});

test("Promoted before a stale people refusal: with the members read failed, a people read sent before the session showed a standard user, then the promotion seen and the members' Try again answered, the people read answering administrator_only reads the page again once, and the page returns (D-1; pull request 24, review round 2)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "promotedpeople", testInfo, "Ppp Promoted People");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Promoted People"], testInfo));
  // The first members read and the first people read fail, so each offers Try again.
  const internalError = jsonReply({ error: { code: "internal_error", message: "x" } }, 500);
  await page.route(pathIs(MEMBERS_API), (route) => (route.request().method() === "GET" ? route.fulfill(internalError) : route.fallback()));
  await page.route(pathIs(ACCOUNTS_API), (route) => (route.request().method() === "GET" ? route.fulfill(internalError) : route.fallback()));
  await openAt(page, origin, admin, membersPath(project.id));
  const membersFailure = page.getByRole("alert").filter({ hasText: MEMBERS_FAILED });
  const peopleFailure = page.getByRole("alert").filter({ hasText: PEOPLE_FAILED });
  await expect(membersFailure).toHaveText(`${MEMBERS_FAILED}Try again`);
  await expect(peopleFailure).toHaveText(`${PEOPLE_FAILED}Try again`);
  await page.unroute(pathIs(MEMBERS_API));
  await page.unroute(pathIs(ACCOUNTS_API));
  await page.evaluate(() => { window.__notReloaded = true; });
  // Demoted, and the page has not read it yet: once it has, Try again is held (SCRUM-274).
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  // The people's Try again sends a read before the page has read the demotion; it is held, and
  // answered administrator_only only after the members have been read again as an administrator.
  const stale = gate();
  let held = 0;
  await page.route(pathIs(ACCOUNTS_API), async (route) => {
    if (route.request().method() !== "GET" || held > 0) return route.fallback();
    held += 1;
    await stale.held;
    try { await route.fulfill(jsonReply({ error: { code: "administrator_only", message: "Only an administrator can do this." } }, 403)); } catch { /* the page abandoned it at its deadline */ }
    return undefined;
  });
  const peopleReads = watchRequests(page, ACCOUNTS_API, "GET");
  const membersReads = watchRequests(page, MEMBERS_API, "GET");
  await peopleFailure.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => held, { message: "the people's Try again read is held" }).toBe(1);
  // The session now shows a standard user; the page stays (story 1.10's D-17).
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows a standard user");
  // Promoted, and the session shows it while the page is not the standard user's text.
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await menuOffersAdministration(page, true, "the session shows the promotion");
  // The members' Try again answers as an administrator.
  await membersFailure.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  expect(membersReads, "the members' Try again read").toHaveLength(1);
  // The held people read answers administrator_only, as it was sent before the promotion.
  stale.release();
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(personField(page)).toBeVisible();
  await expect(page.getByText(STANDARD_ONLY)).toHaveCount(0);
  expect(peopleReads, "the people's Try again read, then one more").toHaveLength(2);
  expect(membersReads, "the members' Try again read, then one more").toHaveLength(2);
  expect(await page.evaluate(() => window.__notReloaded === true), "the page did not reload").toBe(true);
  await page.unroute(pathIs(ACCOUNTS_API));
});

test("People read fails: with /api/v1/accounts answering 500, its line and Try again show, members show no chip and the table still works; Try again brings the form and the chip (D-6, D-9)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "peoplefails", testInfo, "Pef People Fails");
  const other = await administratorFor(playwright, origin, "peoplefailsadmin", testInfo, "Pfa Administrator Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["People Fails"], testInfo));
  await asSecond(playwright, origin, (api) => api.addMember(project.id, other.email, "editor"));
  await page.route(pathIs(ACCOUNTS_API), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await openAt(page, origin, admin, membersPath(project.id));
  const failure = page.getByRole("alert").filter({ hasText: PEOPLE_FAILED });
  await expect(failure).toHaveText(`${PEOPLE_FAILED}Try again`);
  await expect(personField(page)).toHaveCount(0);
  await expectRow(page, other, { role: "Editor", state: "Active" });
  await expect(rowFor(page, other).locator(".users-role")).toHaveCount(0);
  await expectAccessible(page);
  // The members table still works.
  await rowButton(page, "Make Viewer", other).click();
  await expect(membersStatus(page)).toHaveText(`${other.name} is now a Viewer.`);
  await expectRow(page, other, { role: "Viewer", state: "Active" });
  await settled(page);
  await page.unroute(pathIs(ACCOUNTS_API));
  await page.getByRole("alert").filter({ hasText: PEOPLE_FAILED }).getByRole("button", { name: "Try again" }).click();
  await expect(personField(page)).toBeVisible();
  await expect(page.getByText(PEOPLE_FAILED)).toHaveCount(0);
  await expect(rowFor(page, other).locator("th .users-role")).toHaveText("Administrator");
});

test("Members read pending: with the members read held and the people answered, the add form is held until the members read answers (D-6)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "pending", testInfo, "Pen Pending");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Pending"], testInfo));
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await held;
    return route.continue();
  });
  const people = page.waitForResponse((response) => new URL(response.url()).pathname === ACCOUNTS_API);
  await openAt(page, origin, admin, membersPath(project.id));
  expect((await people).status(), "the people read answered").toBe(200);
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(page.getByText("Loading members…", { exact: true })).toBeVisible();
  await expect(page.getByText("Loading people…")).toHaveCount(0);
  await expect(personField(page)).toHaveCount(0);
  await expect(addButton(page)).toHaveCount(0);
  release();
  await expect(personField(page)).toBeVisible();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await page.unroute(pathIs(MEMBERS_API));
});

test("Loading lines: with the project read and the people read held, Loading the project… and Loading people… show, word for word, until each answers (D-5, D-6; whole-story review, finding 11)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "loading", testInfo, "Loa Loading");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Loading"], testInfo));
  const projectRead = gate();
  const peopleRead = gate();
  await page.route(pathIs("/api/v1/project"), async (route) => {
    await projectRead.held;
    return route.fallback();
  });
  await page.route(pathIs(ACCOUNTS_API), async (route) => {
    await peopleRead.held;
    return route.fallback();
  });
  await signInThroughApi(page.context(), origin, admin);
  await page.goto(`${origin}${membersPath(project.id)}`);
  await expect(page.locator(".project-members > .projects-admin-quiet")).toHaveText("Loading the project…");
  await expect(page.getByText("Loading the project…", { exact: true })).toBeVisible();
  await expect(page.getByText("Loading people…", { exact: true })).toBeVisible();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(personField(page)).toHaveCount(0);
  projectRead.release();
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(page.getByText("Loading the project…")).toHaveCount(0);
  await expect(page.getByText("Loading people…", { exact: true })).toBeVisible();
  peopleRead.release();
  await expect(personField(page)).toBeVisible();
  await expect(page.getByText("Loading people…")).toHaveCount(0);
  await page.unroute(pathIs("/api/v1/project"));
  await page.unroute(pathIs(ACCOUNTS_API));
});

test("Same names: two members with one name have row buttons whose accessible names differ by email (D-7)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "samenames", testInfo, "San Same Names");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Same Names"], testInfo));
  const first = await standardFor(playwright, origin, "samenames1", testInfo, "Sam Alike");
  const second = await standardFor(playwright, origin, "samenames2", testInfo, "Sam Alike");
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, first.email, "editor");
    await api.addMember(project.id, second.email, "editor");
  });
  await openMembers(page, origin, admin, project);
  await expect(rowButton(page, "Make Viewer", first)).toHaveCount(1);
  await expect(rowButton(page, "Make Viewer", second)).toHaveCount(1);
  await expect(membersTable(page).getByRole("button", { name: `Make Viewer: ${first.name}`, exact: false })).toHaveCount(2);
  await rowButton(page, "Make Viewer", second).click();
  await expect(membersStatus(page)).toHaveText(`${second.name} is now a Viewer.`);
  await expectRow(page, second, { role: "Viewer", state: "Active" });
  await expectRow(page, first, { role: "Editor", state: "Active" });
});

test("Unknown project: an address with an id no project has shows Project not found, project_not_found's message and Back to Projects (D-5; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "unknown", testInfo, "Unk Unknown");
  await openAt(page, origin, admin, membersPath("00000000-0000-4000-8000-00000000dead"));
  await expect(page.getByRole("heading", { name: "Project not found", exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText(PROJECT_NOT_FOUND, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Projects", exact: true })).toHaveAttribute("href", PROJECTS_PATH);
  await expect(personField(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open project" })).toHaveCount(0);
  await expectAccessible(page);
});

test("Unknown project, members read fails: with the members read answered 500, an address with an id no project has still shows Project not found and project_not_found's message (D-5; whole-story review, finding 6)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "unknownfails", testInfo, "Unf Unknown Fails");
  await page.route(pathIs(MEMBERS_API), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500))
    : route.fallback()));
  const memberReads = watchRequests(page, MEMBERS_API, "GET");
  await openAt(page, origin, admin, membersPath("00000000-0000-4000-8000-00000000beef"));
  await expect.poll(() => memberReads.length, { message: "the members read was sent" }).toBeGreaterThan(0);
  await expect(page.getByRole("heading", { name: "Project not found", exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText(PROJECT_NOT_FOUND, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Projects", exact: true })).toHaveAttribute("href", PROJECTS_PATH);
  await expect(page.getByText(MEMBERS_FAILED)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open project" })).toHaveCount(0);
  await page.unroute(pathIs(MEMBERS_API));
});

test("Read fails: a members read answered 500 shows its line and Try again; Try again reads again and shows the members, focus on Members (D-5)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "readfails", testInfo, "Ref Read Fails");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Read Fails"], testInfo));
  const member = await standardFor(playwright, origin, "readfailsmember", testInfo, "Rfm Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "viewer"));
  let failing = true;
  await page.route(pathIs(MEMBERS_API), (route) => (route.request().method() === "GET" && failing
    ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500))
    : route.fallback()));
  await openAt(page, origin, admin, membersPath(project.id));
  const failure = page.getByRole("alert").filter({ hasText: MEMBERS_FAILED });
  await expect(failure).toHaveText(`${MEMBERS_FAILED}Try again`);
  await expect(membersTable(page)).toHaveCount(0);
  await expect(personField(page)).toHaveCount(0);
  await expectAccessible(page);
  failing = false;
  await failure.getByRole("button", { name: "Try again" }).click();
  await expectRow(page, member, { role: "Viewer", state: "Active" });
  await expect(membersHeading(page)).toBeFocused();
  await expect(page.getByText(MEMBERS_FAILED)).toHaveCount(0);
  await expect(personField(page)).toBeVisible();
  await page.unroute(pathIs(MEMBERS_API));
});

test("Project read fails: a project read answered 500 shows its line and Try again; Try again reads it again, and the heading shows the project's name, focused (D-5)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "projectfails", testInfo, "Prf Project Fails");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Project Fails"], testInfo));
  let failing = true;
  await page.route(pathIs("/api/v1/project"), (route) => (route.request().method() === "GET" && failing
    ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500))
    : route.fallback()));
  await openAt(page, origin, admin, membersPath(project.id));
  const failure = page.getByRole("alert").filter({ hasText: PROJECT_FAILED });
  await expect(failure).toHaveText(`${PROJECT_FAILED}Try again`);
  await expect(projectHeading(page, project.name)).toHaveCount(0);
  // The rest of the page still works.
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  failing = false;
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(projectHeading(page, project.name)).toBeFocused();
  await expect(page.getByText(PROJECT_FAILED)).toHaveCount(0);
  await page.unroute(pathIs("/api/v1/project"));
});

test("Try again holds focus: while the project, the members or the people are read, focus is on the loading line or the part's heading; a failure gives it to the new Try again, and focus moved elsewhere meanwhile stays (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "holds", testInfo, "Hal Holds");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Holds"], testInfo));
  const parts = [
    { path: "/api/v1/project", line: PROJECT_FAILED, holder: page.getByText("Loading the project…", { exact: true }), shown: projectHeading(page, project.name) },
    { path: MEMBERS_API, line: MEMBERS_FAILED, holder: membersHeading(page), shown: page.getByText(EMPTY, { exact: true }) },
    { path: ACCOUNTS_API, line: PEOPLE_FAILED, holder: page.getByRole("heading", { name: "Add a member", exact: true, level: 3 }), shown: personField(page) },
  ];
  // Every read of the three fails until it is let through; `next` answers the one after a Try again.
  const next = new Map();
  for (const { path } of parts) {
    await page.route(pathIs(path), async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      const answer = next.get(path);
      if (await answer === "answer") return route.fallback();
      return route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500));
    });
  }
  await openAt(page, origin, admin, membersPath(project.id));
  const elsewhere = page.getByRole("link", { name: "Back to Projects", exact: true });
  for (const { path, line, holder, shown } of parts) {
    const tryAgain = page.getByRole("alert").filter({ hasText: line }).getByRole("button", { name: "Try again" });
    await expect(tryAgain).toBeVisible();
    let release;
    next.set(path, new Promise((resolve) => { release = resolve; }));
    await tryAgain.click();
    await expect(holder).toBeFocused();
    release("fail");
    await expect(tryAgain).toBeFocused();
    next.set(path, new Promise((resolve) => { release = resolve; }));
    await tryAgain.click();
    await expect(holder).toBeFocused();
    await elsewhere.focus();
    release("answer");
    await expect(shown).toBeVisible();
    await expect(elsewhere).toBeFocused();
    next.delete(path);
  }
});

test("Cap and no one left (people read modified): truncated with no one left shows the cap line and no Person; truncated with people left shows the form with the cap line; not truncated with no one left shows Everyone who can be added is already a member. (D-6)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "cap", testInfo, "Cap Capped People");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Cap"], testInfo));
  // `keep` decides which accounts the people read answers; the members read is real (the project has none).
  let answer = { truncated: true, keep: () => false };
  await page.route(pathIs(ACCOUNTS_API), async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.accounts = body.accounts.filter((entry) => answer.keep(entry));
    body.accountsTruncated = answer.truncated;
    return route.fulfill({ response, json: body });
  });

  // (1) Truncated, no one left: the cap line instead of the form.
  await openMembers(page, origin, admin, project);
  await expect(page.getByText(PEOPLE_CAPPED, { exact: true })).toBeVisible();
  await expect(page.getByText(NONE_LEFT)).toHaveCount(0);
  await expect(personField(page)).toHaveCount(0);

  // (2) Truncated, people left (the administrator alone): the form, with the cap line under it.
  answer = { truncated: true, keep: (entry) => entry.email === admin.email };
  await page.reload();
  await expect(personField(page)).toBeVisible();
  await expect(personField(page).locator("option", { hasText: admin.email })).toHaveCount(1);
  await expect(page.locator(".project-members-form").getByText(PEOPLE_CAPPED, { exact: true })).toBeVisible();
  await expect(page.getByText(NONE_LEFT)).toHaveCount(0);

  // (3) Not truncated, no one left: "Everyone who can be added is already a member."
  answer = { truncated: false, keep: () => false };
  await page.reload();
  await expect(page.getByText(NONE_LEFT, { exact: true })).toBeVisible();
  await expect(page.getByText(PEOPLE_CAPPED)).toHaveCount(0);
  await expect(personField(page)).toHaveCount(0);
  await page.unroute(pathIs(ACCOUNTS_API));
});

// Spec 3b: Remove, the remaining outcomes and criterion 5 (D-1, D-7, D-8, D-9, D-12 to D-14;
// criteria 3's remove, 4 and 5; deferred rows I7, I9's no-answer part).

const REMOVE_DETAIL = "They can no longer open this project. Everything they entered in it stays, with their name on it.";
const REMOVE_SELF = "This is your account: you still open every project as an administrator.";
const REMOVE_OTHER_ADMINISTRATOR = "They are an administrator, so they can still open this project as an Editor.";
const NO_ANSWER = "Not known whether this was saved: there was no answer from the server. The members were read again: check them before trying once more.";
const NO_ANSWER_UNREAD = "Not known whether this was saved: there was no answer from the server. Read the members again before trying once more.";
const ACCOUNT_CHANGED = "This page was showing a different account from the one now signed in. Nothing was changed.";
const NOT_SIGNED_IN = "Sign in to do this.";
const ENDED_HEADING = "Your session has ended";
const removedLine = (person) => `${person.name} was removed from this project. Their earlier entries stay.`;
const removeStep = (page, person, project) => page.getByRole("group", { name: `Remove ${person.name} from ${project.name}?`, exact: true });
const stepRemove = (step) => step.getByRole("button", { name: "Remove", exact: true });
const stepCancel = (step) => step.getByRole("button", { name: "Cancel", exact: true });
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const focusInDialog = (page) => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));

/** Every request the page sends to any of `paths` with GET, from now on, as its path. */
function watchReads(page, paths) {
  const seen = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() === "GET" && paths.includes(pathname)) seen.push(pathname);
  });
  return seen;
}

/** A promise and its resolver, for a route held until the test lets it go. */
function gate() {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  return { held, release };
}

test("Remove: a row's Remove opens the step with criterion 4's text before any request; its Remove sends the version read, shows ‹name› was removed from this project. Their earlier entries stay., the row goes and focus is on the status line (criteria 3, 4; D-8, D-11; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "remove", testInfo, "Rem Remove");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Remove"], testInfo));
  const member = await standardFor(playwright, origin, "removemember", testInfo, "Rmm Member");
  const stored = await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, member.email, "editor");
    return api.member(project.id, member.email);
  });
  await openMembers(page, origin, admin, project);
  const removes = watchRequests(page, REMOVE_API, "POST");
  const reads = watchRequests(page, MEMBERS_API, "GET");
  await expect(rowButton(page, "Remove", member)).toHaveText("Remove");
  await rowButton(page, "Remove", member).click();
  const step = removeStep(page, member, project);
  await expect(step).toBeVisible();
  await expect(step.getByRole("heading", { level: 4 })).toBeFocused();
  await expect(step.getByText(REMOVE_DETAIL, { exact: true })).toBeVisible();
  await expect(step.getByText(REMOVE_SELF)).toHaveCount(0);
  await expect(step.getByText(REMOVE_OTHER_ADMINISTRATOR)).toHaveCount(0);
  expect(removes, "nothing sent before confirming (criterion 4)").toEqual([]);
  await expectAccessible(page);

  await stepRemove(step).click();
  await expect(membersStatus(page)).toHaveText(removedLine(member));
  await expect(membersStatus(page)).toBeFocused();
  await expect(step).toHaveCount(0);
  await expect(rowFor(page, member)).toHaveCount(0);
  expect(removes, "one removal, with the version read").toEqual([{ accountId: expect.any(String), projectId: project.id, memberId: stored.accountId, version: stored.version }]);
  await expect.poll(() => reads.length, { message: "the members read again after the removal (D-11)" }).toBeGreaterThan(0);
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  // Offered again in the person list.
  await expect(personField(page).locator("option", { hasText: optionText(member) })).toHaveCount(1);
});

test("Remove, project unread: with the project read failing, a row's Remove opens the step as Remove ‹name› from this project? (criterion 4; D-8; whole-story review, finding 2)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "removeunread", testInfo, "Rmu Remove Unread");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Remove Unread"], testInfo));
  const member = await standardFor(playwright, origin, "removeunreadmember", testInfo, "Rum Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await page.route(pathIs("/api/v1/project"), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500))
    : route.fallback()));
  await openAt(page, origin, admin, membersPath(project.id));
  await expect(page.getByRole("alert").filter({ hasText: PROJECT_FAILED })).toBeVisible();
  await expectRow(page, member, { role: "Editor", state: "Active" });
  const removes = watchRequests(page, REMOVE_API, "POST");
  await rowButton(page, "Remove", member).click();
  const step = page.getByRole("group", { name: `Remove ${member.name} from this project?`, exact: true });
  await expect(step).toBeVisible();
  await expect(step.getByRole("heading", { level: 4 })).toHaveText(`Remove ${member.name} from this project?`);
  await expect(step.getByRole("heading", { level: 4 })).toBeFocused();
  await expect(step.getByText(REMOVE_DETAIL, { exact: true })).toBeVisible();
  expect(removes, "nothing sent before confirming").toEqual([]);
  await stepCancel(step).click();
  await page.unroute(pathIs("/api/v1/project"));
});

test("Remove cancelled: Cancel sends nothing, closes the step and returns focus to that row's Remove, by script (criterion 4; D-8)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "cancel", testInfo, "Can Cancel");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Cancel"], testInfo));
  const first = await standardFor(playwright, origin, "cancelfirst", testInfo, "Caf First");
  const second = await standardFor(playwright, origin, "cancelsecond", testInfo, "Cas Second");
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, first.email, "viewer");
    await api.addMember(project.id, second.email, "viewer");
  });
  await openMembers(page, origin, admin, project);
  const removes = watchRequests(page, REMOVE_API, "POST");
  await rowButton(page, "Remove", second).click();
  const step = removeStep(page, second, project);
  await expect(step.getByRole("heading", { level: 4 })).toBeFocused();
  await stepCancel(step).click();
  await expect(step).toHaveCount(0);
  await expect(rowButton(page, "Remove", second)).toBeFocused();
  await expectRow(page, second, { role: "Viewer", state: "Active" });
  await expectRow(page, first, { role: "Viewer", state: "Active" });
  expect(removes, "nothing sent").toEqual([]);
});

test("Remove an administrator: a fresh administrator member's step adds the other-administrator line, a deactivated administrator's adds none; one's own adds the oneself line, and removing oneself works (D-8, D-9, Kevin's)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "removeadmin", testInfo, "Rad Self");
  const other = await administratorFor(playwright, origin, "removeadminother", testInfo, "Rao Other Administrator");
  const inactive = await administratorFor(playwright, origin, "removeadmininactive", testInfo, "Rai Deactivated Administrator");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Remove Administrators"], testInfo));
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, other.email, "viewer");
    await api.addMember(project.id, admin.email, "editor");
    await api.addMember(project.id, inactive.email, "viewer");
    await api.deactivate(inactive.email);
  });
  await openMembers(page, origin, admin, project);
  await expect(rowFor(page, other).locator("th .users-role")).toHaveText("Administrator");

  await rowButton(page, "Remove", other).click();
  const otherStep = removeStep(page, other, project);
  await expect(otherStep.getByText(REMOVE_DETAIL, { exact: true })).toBeVisible();
  await expect(otherStep.getByText(REMOVE_OTHER_ADMINISTRATOR, { exact: true })).toBeVisible();
  await expect(otherStep.getByText(REMOVE_SELF)).toHaveCount(0);
  await expectAccessible(page);
  await stepCancel(otherStep).click();

  // A deactivated administrator: the plain text only (review E7).
  await rowButton(page, "Remove", inactive).click();
  const inactiveStep = removeStep(page, inactive, project);
  await expect(inactiveStep.getByText(REMOVE_DETAIL, { exact: true })).toBeVisible();
  await expect(inactiveStep.getByText(REMOVE_OTHER_ADMINISTRATOR)).toHaveCount(0);
  await expect(inactiveStep.getByText(REMOVE_SELF)).toHaveCount(0);
  await stepCancel(inactiveStep).click();

  await rowButton(page, "Remove", admin).click();
  const selfStep = removeStep(page, admin, project);
  await expect(selfStep.getByText(REMOVE_SELF, { exact: true })).toBeVisible();
  await expect(selfStep.getByText(REMOVE_OTHER_ADMINISTRATOR)).toHaveCount(0);
  await stepRemove(selfStep).click();
  await expect(membersStatus(page)).toHaveText(removedLine(admin));
  await expect(rowFor(page, admin)).toHaveCount(0);
  await expectRow(page, other, { role: "Viewer", state: "Active" });
});

test("Remove deactivated: a deactivated member can be removed (D-8, D-13)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "removedeactivated", testInfo, "Rdc Remove Deactivated");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Remove Deactivated"], testInfo));
  const member = await standardFor(playwright, origin, "removedeactivatedmember", testInfo, "Rdm Member");
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, member.email, "editor");
    await api.deactivate(member.email);
  });
  await openMembers(page, origin, admin, project);
  await expectRow(page, member, { role: "Editor", state: "Deactivated" });
  await rowButton(page, "Remove", member).click();
  await stepRemove(removeStep(page, member, project)).click();
  await expect(membersStatus(page)).toHaveText(removedLine(member));
  await expect(rowFor(page, member)).toHaveCount(0);
});

test("Stale Remove: with the step open, the row removed through the API, the step's Remove shows Not saved: ‹membership_changed› with Read again; the step is closed and focus is on the status line (D-8, D-12)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "staleremove", testInfo, "Srv Stale Remove");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Stale Remove"], testInfo));
  const member = await standardFor(playwright, origin, "staleremovemember", testInfo, "Srr Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  await rowButton(page, "Remove", member).click();
  const step = removeStep(page, member, project);
  await expect(step).toBeVisible();
  await asSecond(playwright, origin, (api) => api.removeMember(project.id, member.email));
  const removes = watchRequests(page, REMOVE_API, "POST");
  await stepRemove(step).click();
  await expect(membersStatus(page)).toHaveText(`Not saved: ${MEMBERSHIP_CHANGED}`);
  await expect(membersStatus(page)).toBeFocused();
  await expect(step).toHaveCount(0);
  await expect(readAgainButton(page)).toBeVisible();
  expect(removes, "sent once, never again").toHaveLength(1);
  await readAgainButton(page).click();
  await expect(rowFor(page, member)).toHaveCount(0);
  await expect(membersStatus(page)).toHaveText("");
});

test("Row changes under the step: with the step open, a Read again that shows the row's new version, or the row gone, closes the step, focus on the status line (D-8)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "underthestep", testInfo, "Uts Under The Step");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Under The Step"], testInfo));
  const member = await standardFor(playwright, origin, "underthestepmember", testInfo, "Utm Member");
  const other = await standardFor(playwright, origin, "underthestepother", testInfo, "Uto Other");
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, member.email, "editor");
    await api.addMember(project.id, other.email, "editor");
  });
  await openMembers(page, origin, admin, project);
  // A stale refusal on the other row brings Read again.
  await asSecond(playwright, origin, (api) => api.setMemberRole(project.id, other.email, "viewer"));
  await rowButton(page, "Make Viewer", other).click();
  await expect(readAgainButton(page)).toBeVisible();
  await settled(page);
  // The step opens on the member's row, whose role then changes through the API.
  await rowButton(page, "Remove", member).click();
  const step = removeStep(page, member, project);
  await expect(step).toBeVisible();
  await asSecond(playwright, origin, (api) => api.setMemberRole(project.id, member.email, "viewer"));
  const removes = watchRequests(page, REMOVE_API, "POST");
  await readAgainButton(page).click();
  await expectRow(page, member, { role: "Viewer", state: "Active" });
  await expect(step).toHaveCount(0);
  await expect(membersStatus(page)).toBeFocused();
  expect(removes, "nothing sent").toEqual([]);

  // Again, with the step's row removed through the API (a Remove step must not survive a read
  // removing its row).
  await settled(page);
  await asSecond(playwright, origin, (api) => api.setMemberRole(project.id, other.email, "editor"));
  await rowButton(page, "Make Editor", other).click();
  await expect(readAgainButton(page)).toBeVisible();
  await settled(page);
  await rowButton(page, "Remove", member).click();
  await expect(step).toBeVisible();
  await asSecond(playwright, origin, (api) => api.removeMember(project.id, member.email));
  await readAgainButton(page).click();
  await expect(rowFor(page, member)).toHaveCount(0);
  await expect(step).toHaveCount(0);
  await expect(membersStatus(page)).toBeFocused();
  expect(removes, "nothing sent").toEqual([]);
});

test("Held: while an Add is out, every row's Make and Remove, the open step's Remove and Add are held, and a press sends nothing (D-7)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "held", testInfo, "Hel Held");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Held"], testInfo));
  const member = await standardFor(playwright, origin, "heldmember", testInfo, "Hem Member");
  const person = await standardFor(playwright, origin, "heldperson", testInfo, "Hep Person");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  await rowButton(page, "Remove", member).click();
  const step = removeStep(page, member, project);
  await expect(step).toBeVisible();
  const { held, release } = gate();
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    return route.continue();
  });
  const removes = watchRequests(page, REMOVE_API, "POST");
  const changes = watchRequests(page, ROLE_API, "POST");
  const adds = watchRequests(page, MEMBERS_API, "POST");
  await personField(page).selectOption({ label: optionText(person) });
  await addButton(page).click();
  await expect(page.getByRole("button", { name: "Adding…", exact: true })).toHaveAttribute("aria-disabled", "true");
  await expect(rowButton(page, "Make Viewer", member)).toHaveAttribute("aria-disabled", "true");
  await expect(rowButton(page, "Remove", member)).toHaveAttribute("aria-disabled", "true");
  await expect(stepRemove(step)).toHaveAttribute("aria-disabled", "true");
  // Held buttons are aria-disabled, which Playwright counts as not enabled: pressed with force.
  await stepRemove(step).click({ force: true });
  await rowButton(page, "Make Viewer", member).click({ force: true });
  await page.getByRole("button", { name: "Adding…", exact: true }).click({ force: true });
  expect(removes, "the held Remove sends nothing").toEqual([]);
  expect(changes, "the held Make sends nothing").toEqual([]);
  expect(adds, "one add").toHaveLength(1);
  release();
  await expect(membersStatus(page)).toHaveText(`${person.name} was added as a Viewer.`);
  await settled(page);
  await expect(stepRemove(step)).not.toHaveAttribute("aria-disabled", /.*/);
  expect(adds, "one add").toHaveLength(1);
  expect(removes, "nothing removed").toEqual([]);
  await page.unroute(pathIs(MEMBERS_API));
});

test("No answer, landed: an Add whose reply is held past the limit while it lands shows the no-answer line, reads again, then shows the success status and clears the form (D-12; deferred row I9)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "landed", testInfo, "Lan Landed");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Landed"], testInfo));
  const person = await standardFor(playwright, origin, "landedperson", testInfo, "Lap Person");
  await openMembers(page, origin, admin, project);
  // The add reaches the server (`route.fetch`), but its reply is never given to the page in time;
  // the members read after the no-answer is held until the test has seen the line.
  const answer = gate();
  const reading = gate();
  let landed = false;
  let holdReads = false;
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() === "POST") {
      const response = await route.fetch();
      landed = true;
      await answer.held;
      try { await route.fulfill({ response }); } catch { /* the page abandoned it at its deadline */ }
      return undefined;
    }
    if (holdReads) await reading.held;
    return route.fallback();
  });
  const adds = watchRequests(page, MEMBERS_API, "POST");
  await personField(page).selectOption({ label: optionText(person) });
  await roleRadio(page, "Editor").check();
  holdReads = true;
  await addButton(page).click();
  await expect.poll(() => landed, { message: "the add reached the server" }).toBe(true);
  await expect(membersStatus(page)).toHaveText(NO_ANSWER, { timeout: 25_000 });
  await expect(membersStatus(page)).toBeFocused();
  reading.release();
  await expect(membersStatus(page)).toHaveText(`${person.name} was added as an Editor.`);
  await expectRow(page, person, { role: "Editor", state: "Active" });
  await expect(personField(page)).toHaveValue("");
  await expect(roleRadio(page, "Viewer")).toBeChecked();
  await expect(readAgainButton(page)).toHaveCount(0);
  expect(adds, "never resent").toHaveLength(1);
  answer.release();
  await page.unroute(pathIs(MEMBERS_API));
});

test("No answer, landed (Remove): a removal whose reply is held past the limit while it lands shows the no-answer line, reads again, then shows ‹name› was removed from this project. Their earlier entries stay., the row gone (D-12; deferred row I9)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "landedremove", testInfo, "Lar Landed Remove");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Landed Remove"], testInfo));
  const member = await standardFor(playwright, origin, "landedremovemember", testInfo, "Lrm Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  // The removal reaches the server (`route.fetch`), but its reply is never given to the page in
  // time; the members read after the no-answer is held until the test has seen the line.
  const answer = gate();
  const reading = gate();
  let landed = false;
  let holdReads = false;
  await page.route(pathIs(REMOVE_API), async (route) => {
    const response = await route.fetch();
    landed = true;
    await answer.held;
    try { await route.fulfill({ response }); } catch { /* the page abandoned it at its deadline */ }
    return undefined;
  });
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() === "GET" && holdReads) await reading.held;
    return route.fallback();
  });
  const removes = watchRequests(page, REMOVE_API, "POST");
  await rowButton(page, "Remove", member).click();
  holdReads = true;
  await stepRemove(removeStep(page, member, project)).click();
  await expect.poll(() => landed, { message: "the removal reached the server" }).toBe(true);
  await expect(membersStatus(page)).toHaveText(NO_ANSWER, { timeout: 25_000 });
  reading.release();
  await expect(membersStatus(page)).toHaveText(removedLine(member));
  await expect(rowFor(page, member)).toHaveCount(0);
  await expect(readAgainButton(page)).toHaveCount(0);
  expect(removes, "never resent").toHaveLength(1);
  answer.release();
  await page.unroute(pathIs(REMOVE_API));
  await page.unroute(pathIs(MEMBERS_API));
});

test("No answer, not landed: an Add held past the limit that never reaches the server shows the no-answer line, reads again, and the line stays with the choice kept (D-12)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "notlanded", testInfo, "Nol Not Landed");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Not Landed"], testInfo));
  const person = await standardFor(playwright, origin, "notlandedperson", testInfo, "Nlp Person");
  await openMembers(page, origin, admin, project);
  const answer = gate();
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await answer.held;
    try { await route.abort("failed"); } catch { /* already abandoned */ }
    return undefined;
  });
  const adds = watchRequests(page, MEMBERS_API, "POST");
  const reads = watchRequests(page, MEMBERS_API, "GET");
  await personField(page).selectOption({ label: optionText(person) });
  const chosen = await personField(page).inputValue();
  await roleRadio(page, "Editor").check();
  await addButton(page).click();
  await expect(membersStatus(page)).toHaveText(NO_ANSWER, { timeout: 25_000 });
  await expect.poll(() => reads.length, { message: "the members read again" }).toBeGreaterThan(0);
  await settled(page);
  await expect(membersStatus(page)).toHaveText(NO_ANSWER);
  await expect(readAgainButton(page)).toHaveCount(0);
  await expect(personField(page)).toHaveValue(chosen);
  await expect(roleRadio(page, "Editor")).toBeChecked();
  await expect(rowFor(page, person)).toHaveCount(0);
  expect(adds, "never resent").toHaveLength(1);
  answer.release();
  await page.unroute(pathIs(MEMBERS_API));
});

test("No answer, read fails: when the read after an Add with no answer does not answer either, the second no-answer line shows with Read again, which reads again and focuses Members (D-12)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "readfailsnoanswer", testInfo, "Rfn Read Fails");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["No Answer Read Fails"], testInfo));
  const person = await standardFor(playwright, origin, "readfailsnoanswerperson", testInfo, "Rnp Person");
  await openMembers(page, origin, admin, project);
  const answer = gate();
  let failReads = false;
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() === "POST") {
      failReads = true;
      await answer.held;
      try { await route.abort("failed"); } catch { /* already abandoned */ }
      return undefined;
    }
    return failReads ? route.abort("failed") : route.fallback();
  });
  await personField(page).selectOption({ label: optionText(person) });
  await addButton(page).click();
  await expect(membersStatus(page)).toHaveText(NO_ANSWER_UNREAD, { timeout: 25_000 });
  await expect(membersStatus(page)).toBeFocused();
  await expect(readAgainButton(page)).toBeVisible();
  failReads = false;
  await readAgainButton(page).click();
  await expect(membersStatus(page)).toHaveText("");
  await expect(membersHeading(page)).toBeFocused();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  answer.release();
  await page.unroute(pathIs(MEMBERS_API));
});

test("No answer, read replaced (mocked): when the read after a change with no answer is replaced by the read a closing dialog raises, the second no-answer line shows with Read again (D-12; whole-story review, finding 5)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "readreplaced", testInfo, "Rrp Read Replaced");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Read Replaced"], testInfo));
  const member = await standardFor(playwright, origin, "readreplacedmember", testInfo, "Rrm Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  // The role change has no answer; the members read after it is held until the dialog's read has answered.
  await page.route(pathIs(ROLE_API), (route) => route.abort("failed"));
  const followUp = gate();
  let holdNext = true;
  let held = 0;
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() !== "GET" || !holdNext) return route.fallback();
    holdNext = false;
    held += 1;
    await followUp.held;
    try { await route.abort("failed"); } catch { /* the page has moved on */ }
    return undefined;
  });
  await rowButton(page, "Make Viewer", member).click();
  await expect(membersStatus(page)).toHaveText(NO_ANSWER);
  await expect.poll(() => held, { message: "the read after the no-answer is held" }).toBe(1);
  // The session ends under the page; signing in again as the same account raises the page's refresh.
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  await reread(page);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expectRow(page, member, { role: "Editor", state: "Active" });
  followUp.release();
  await expect(membersStatus(page)).toHaveText(NO_ANSWER_UNREAD);
  await expect(readAgainButton(page)).toBeVisible();
  await readAgainButton(page).click();
  await expect(membersStatus(page)).toHaveText("");
  await expect(membersHeading(page)).toBeFocused();
  await page.unroute(pathIs(ROLE_API));
  await page.unroute(pathIs(MEMBERS_API));
});

test("No answer, landed, list replaced: when the read after an Add with no answer has shown the person added, and a dialog's members read answering a different list lands before the people read answers, the success status shows from the first read's list (D-12; pull request 24, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "landedreplaced", testInfo, "Lrp Landed Replaced");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Landed Replaced"], testInfo));
  const person = await standardFor(playwright, origin, "landedreplacedperson", testInfo, "Lrq Person");
  await openMembers(page, origin, admin, project);
  // The add reaches the server, but its reply is never given to the page in time.
  const answer = gate();
  let landed = false;
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    landed = true;
    await answer.held;
    try { await route.fulfill({ response }); } catch { /* the page abandoned it at its deadline */ }
    return undefined;
  });
  // The people read after the no-answer is held until the dialog's members read has answered.
  const people = gate();
  let holdPeople = false;
  let heldPeople = 0;
  await page.route(pathIs(ACCOUNTS_API), async (route) => {
    if (route.request().method() !== "GET" || !holdPeople || heldPeople > 0) return route.fallback();
    heldPeople += 1;
    await people.held;
    try { await route.abort("failed"); } catch { /* the page has moved on */ }
    return undefined;
  });
  await personField(page).selectOption({ label: optionText(person) });
  await roleRadio(page, "Editor").check();
  holdPeople = true;
  const followUpMembers = page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === MEMBERS_API);
  await addButton(page).click();
  await expect.poll(() => landed, { message: "the add reached the server" }).toBe(true);
  await expect(membersStatus(page)).toHaveText(NO_ANSWER, { timeout: 25_000 });
  // The read after the no-answer: its members read answered, showing the person; its people read held.
  await followUpMembers;
  await expect.poll(() => heldPeople, { message: "the people read after the no-answer is held" }).toBe(1);
  await expectRow(page, person, { role: "Editor", state: "Active" });
  // The dialog's members read answers the list without the person.
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    body.members = body.members.filter((member) => member.email !== person.email);
    return route.fulfill({ response, json: body });
  });
  // The session ends under the page; signing in again as the same account raises the page's refresh.
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  await reread(page);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(rowFor(page, person)).toHaveCount(0);
  // The check has not run yet: the people read is still held, so the status that follows can only
  // come from the lists read after the dialog's read landed (pull request 24, review round 2).
  await expect(membersStatus(page)).toHaveText(NO_ANSWER);
  people.release();
  await expect(membersStatus(page)).toHaveText(`${person.name} was added as an Editor.`);
  await expect(readAgainButton(page)).toHaveCount(0);
  answer.release();
  await page.unroute(pathIs(MEMBERS_API));
  await page.unroute(pathIs(ACCOUNTS_API));
});

test("Account changed; signed out (mocked): a change answered account_changed shows its Not saved: line and reads the session; one answered not_signed_in after the session ended brings story 1.6's dialog (D-12)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "accountchanged", testInfo, "Acc Account Changed");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Account Changed"], testInfo));
  const member = await standardFor(playwright, origin, "accountchangedmember", testInfo, "Acm Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  let code = "account_changed";
  const messages = { account_changed: ACCOUNT_CHANGED, not_signed_in: NOT_SIGNED_IN };
  await page.route(pathIs(ROLE_API), (route) => route.fulfill(jsonReply({ error: { code, message: messages[code] } }, code === "account_changed" ? 409 : 401)));
  const sessionReads = watchRequests(page, SESSION_PATH, "GET");
  await rowButton(page, "Make Viewer", member).click();
  await expect(membersStatus(page)).toHaveText(`Not saved: ${ACCOUNT_CHANGED}`);
  await expect(membersStatus(page)).toBeFocused();
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await expectRow(page, member, { role: "Editor", state: "Active" });
  await settled(page);

  code = "not_signed_in";
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  await rowButton(page, "Make Viewer", member).click();
  await expect(endedDialog(page)).toBeVisible();
  await page.unroute(pathIs(ROLE_API));
});

test("Project gone (mocked): a change answered project_not_found shows Project not found (D-12)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "gone", testInfo, "Gon Gone");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Gone"], testInfo));
  const member = await standardFor(playwright, origin, "gonemember", testInfo, "Gom Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  await page.route(pathIs(ROLE_API), (route) => route.fulfill(jsonReply({ error: { code: "project_not_found", message: PROJECT_NOT_FOUND } }, 404)));
  await rowButton(page, "Make Viewer", member).click();
  const heading = page.getByRole("heading", { name: "Project not found", exact: true, level: 2 });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(page.getByText(PROJECT_NOT_FOUND, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Projects", exact: true })).toHaveAttribute("href", PROJECTS_PATH);
  await expect(membersTable(page)).toHaveCount(0);
  await page.unroute(pathIs(ROLE_API));
});

test("Dialog closes: after the session ends under the page (seen by a refused change), signing in again as the same account in the session-ended dialog reads the project, the members and the people again (D-1; story 1.6's E11)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "dialog", testInfo, "Dil Dialog");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Dialog"], testInfo));
  const member = await standardFor(playwright, origin, "dialogmember", testInfo, "Dim Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  await page.evaluate(() => { window.__notReloaded = true; });
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  const reads = watchReads(page, ["/api/v1/project", MEMBERS_API, ACCOUNTS_API]);
  const changes = watchRequests(page, ROLE_API, "POST");
  await rowButton(page, "Make Viewer", member).click();
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  expect(reads, "no read while the session is ended").toEqual([]);
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => [...new Set(reads)].sort(), { message: "the project, the members and the people read again" })
    .toEqual([ACCOUNTS_API, "/api/v1/project", MEMBERS_API].sort());
  await expectRow(page, member, { role: "Editor", state: "Active" });
  await page.waitForLoadState("networkidle");
  // Each read once: the page's own Users read is not sent here as well (D-1; whole-story review, finding 4).
  expect(reads.filter((path) => path === ACCOUNTS_API), "one accounts read").toHaveLength(1);
  expect(reads.filter((path) => path === MEMBERS_API), "one members read").toHaveLength(1);
  expect(reads.filter((path) => path === "/api/v1/project"), "one project read").toHaveLength(1);
  expect(changes, "the refused change was not sent again").toHaveLength(1);
  expect(await page.evaluate(() => window.__notReloaded === true), "the page did not reload").toBe(true);
});

test("Guard: a change's reply arriving while My account is open moves no focus; the dialog keeps it (deferred row I7)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "guard", testInfo, "Gua Guard");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Guard"], testInfo));
  const member = await standardFor(playwright, origin, "guardmember", testInfo, "Gum Member");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  const { held, release } = gate();
  let answered = false;
  await page.route(pathIs(ROLE_API), async (route) => {
    await held;
    answered = true;
    return route.continue();
  });
  await rowButton(page, "Make Viewer", member).click();
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(page.getByRole("dialog", { name: "My account" })).toBeVisible();
  await expect.poll(() => focusInDialog(page), { message: "focus in My account" }).toBe(true);
  release();
  await expect.poll(() => answered, { message: "the held change answered" }).toBe(true);
  // The reply is drawn beneath the dialog (hidden from assistive technology, so found by its selector).
  await expect(page.locator(".project-members-status")).toHaveText(`${member.name} is now a Viewer.`);
  await expect(page.locator(".project-members [aria-disabled=\"true\"]")).toHaveCount(0);
  expect(await focusInDialog(page), "focus stays in My account").toBe(true);
  await page.unroute(pathIs(ROLE_API));
});

// SCRUM-328: the page under a dialog, and without the people.
const PROJECT_API = "/api/v1/project";
const SETUP_REQUIRED = "Set up two-step verification to continue. An administrator requires it for your account.";
const UNMARKED = "Administrators are not marked, because the people could not be loaded.";
const MAY_BE_ADMINISTRATOR = "They may be an administrator, who could still open this project as an Editor.";
const IS_ADMINISTRATOR = "They are an administrator, so they can still open this project as an Editor.";
const LOADING_LINES = ["Loading the project…", "Loading members…", "Loading people…"];
const setupDialog = (page) => page.getByRole("dialog", { name: "Set up two-step verification" });
const myAccountDialog = (page) => page.getByRole("dialog", { name: "My account" });
const refusedForSetup = () => jsonReply({ error: { code: "two_step_setup_required", message: SETUP_REQUIRED } }, 403);

/** Records, from now on, every failure line drawn, and every line put into the status region. */
const watchDrawn = (page) => page.evaluate(() => {
  window.__failures = [];
  window.__statusLines = [];
  new MutationObserver((records) => {
    for (const node of records.flatMap((record) => [...record.addedNodes])) {
      if (!(node instanceof Element)) continue;
      if (node.matches(".users-failure") || node.querySelector(".users-failure")) window.__failures.push(node.textContent);
      if (node.parentElement?.matches(".project-members-status")) {
        const covered = Boolean(document.querySelector('[aria-modal="true"]')) || Boolean(node.closest("[inert], [aria-hidden='true']"));
        window.__statusLines.push({ text: node.textContent, covered });
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
});
const failuresDrawn = (page) => page.evaluate(() => window.__failures);
const statusLines = (page) => page.evaluate(() => window.__statusLines);

/** Holds the page's GET of `path`, then lets it through to the server; answers the release. */
async function holdRead(page, path) {
  const { held, release } = gate();
  await page.route(pathIs(path), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await held;
    return route.continue();
  });
  return release;
}

async function openMyAccountDialog(page) {
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect.poll(() => focusInDialog(page), { message: "focus in My account" }).toBe(true);
}

/** Closes My account by keyboard: focus goes to the menu's button, as the dialog puts it. */
async function closeMyAccount(page) {
  await page.keyboard.press("Escape");
  await expect(myAccountDialog(page)).toHaveCount(0);
  await expect(menuButton(page)).toBeFocused();
}

/** With the set-up dialog over `line`: once it closes, and the page is read again, the line is put in once more. */
async function expectAnnouncedOnce(page, api, admin, member, line, role = "Editor") {
  const beneath = (await statusLines(page)).length;
  await api.require(admin.email, false);
  const members = page.waitForResponse((response) => new URL(response.url()).pathname === MEMBERS_API);
  await reread(page);
  await expect(setupDialog(page)).toHaveCount(0);
  expect((await members).status(), "the members read again").toBe(200);
  await expectRow(page, member, { role, state: "Active" });
  await expect.poll(async () => (await statusLines(page)).slice(beneath)).toEqual([{ text: line, covered: false }]);
  // A check that no second one follows has to wait.
  await page.waitForTimeout(500);
  expect(await statusLines(page)).toHaveLength(beneath + 1);
  await expect(membersStatus(page)).toHaveText(line);
}

test("Set-up due: reads refused two_step_setup_required draw no failure and keep their loading lines under the set-up dialog; once it closes the parts show what is read then; a change refused so keeps its Not saved line (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "setupdue", testInfo, "Sed Setup Due");
  const member = await standardFor(playwright, origin, "setupduemember", testInfo, "Sdm Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Setup Due"], testInfo));
  // Signed in before the reads are held: each read gives up after 10 seconds.
  const api = await secondApi(playwright, origin);
  await api.addMember(project.id, member.email, "editor");
  const releases = [];
  for (const path of [PROJECT_API, MEMBERS_API, ACCOUNTS_API]) releases.push(await holdRead(page, path));
  await openAt(page, origin, admin, membersPath(project.id));
  for (const line of LOADING_LINES) await expect(page.getByText(line, { exact: true })).toBeVisible();
  await watchDrawn(page);
  await api.require(admin.email, true);
  const refusals = [PROJECT_API, MEMBERS_API, ACCOUNTS_API].map((path) => page.waitForResponse((response) => new URL(response.url()).pathname === path));
  releases.forEach((release) => release());
  for (const reply of await Promise.all(refusals)) expect(reply.status(), "the read refused").toBe(403);
  await expect(setupDialog(page)).toBeVisible();
  // Beneath the dialog, so found by text, not role.
  for (const line of LOADING_LINES) await expect(page.getByText(line, { exact: true })).toHaveCount(1);
  for (const path of [PROJECT_API, MEMBERS_API, ACCOUNTS_API]) await page.unroute(pathIs(path));
  await api.require(admin.email, false);
  await reread(page);
  await expect(setupDialog(page)).toHaveCount(0);
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expectRow(page, member, { role: "Editor", state: "Active" });
  await expect(personField(page)).toBeVisible();
  expect(await failuresDrawn(page), "no failure line, even for a moment").toEqual([]);

  await api.require(admin.email, true);
  await rowButton(page, "Make Viewer", member).click();
  await expect(setupDialog(page)).toBeVisible();
  const refused = `Not saved: ${SETUP_REQUIRED}`;
  await expect(page.locator(".project-members-status")).toHaveText(refused);
  await expectAnnouncedOnce(page, api, admin, member, refused);

  // A change with no answer, then found to be due by the read after it: the same.
  await api.require(admin.email, true);
  await page.route(pathIs(ROLE_API), (route) => route.abort());
  await rowButton(page, "Make Viewer", member).click();
  await expect(setupDialog(page)).toBeVisible();
  await expect(page.locator(".project-members-status")).toHaveText(NO_ANSWER_UNREAD);
  await expectAnnouncedOnce(page, api, admin, member, NO_ANSWER_UNREAD);
  await page.unroute(pathIs(ROLE_API));
  await api.dispose();
});

test("Set-up due, one refusal late: a read refused two_step_setup_required whose reply arrives under the set-up dialog, after the requirement was lifted, draws no failure (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "late", testInfo, "Lat Late");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Late"], testInfo));
  const api = await secondApi(playwright, origin);
  const releases = [await holdRead(page, PROJECT_API), await holdRead(page, MEMBERS_API)];
  // The people read reaches the server with the others, and its reply is held.
  const ask = gate();
  const give = gate();
  let refused = null;
  await page.route(pathIs(ACCOUNTS_API), async (route) => {
    await ask.held;
    const response = await route.fetch();
    refused = response.status();
    await give.held;
    return route.fulfill({ response });
  });
  await openAt(page, origin, admin, membersPath(project.id));
  for (const line of LOADING_LINES) await expect(page.getByText(line, { exact: true })).toBeVisible();
  await watchDrawn(page);
  await api.require(admin.email, true);
  releases.forEach((release) => release());
  ask.release();
  await expect.poll(() => refused, { message: "the people read refused" }).toBe(403);
  await expect(setupDialog(page)).toBeVisible();
  await api.require(admin.email, false);
  const arrived = page.waitForResponse((response) => new URL(response.url()).pathname === ACCOUNTS_API);
  give.release();
  await arrived;
  // A check that nothing is drawn has to wait.
  await page.waitForTimeout(1000);
  expect(await failuresDrawn(page), "no failure line, even for a moment").toEqual([]);
  await expect(setupDialog(page)).toBeVisible();
  await expect(page.getByText(LOADING_LINES[2], { exact: true })).toHaveCount(1);
  for (const path of [PROJECT_API, MEMBERS_API, ACCOUNTS_API]) await page.unroute(pathIs(path));
  await reread(page);
  await expect(setupDialog(page)).toHaveCount(0);
  await expect(personField(page)).toBeVisible();
  expect(await failuresDrawn(page)).toEqual([]);
  await api.dispose();
});

test("Set-up held after a change: a role change saved, then its reads refused two_step_setup_required, shows the loading lines and no old row, a failed part included, until the page reads again, the success line then put in once more (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "heldchange", testInfo, "Hel Held Change");
  const member = await standardFor(playwright, origin, "heldchangemember", testInfo, "Hcm Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Held Change"], testInfo));
  const api = await secondApi(playwright, origin);
  await api.addMember(project.id, member.email, "editor");
  // The people read has failed already.
  await page.route(pathIs(ACCOUNTS_API), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await openAt(page, origin, admin, membersPath(project.id));
  await expectRow(page, member, { role: "Editor", state: "Active" });
  await expect(page.getByText(UNMARKED, { exact: true })).toBeVisible();
  await page.unroute(pathIs(ACCOUNTS_API));
  // The requirement comes between the change and the reads after it.
  await page.route(pathIs(ROLE_API), async (route) => {
    const response = await route.fetch();
    await api.require(admin.email, true);
    return route.fulfill({ response });
  });
  await watchDrawn(page);
  await rowButton(page, "Make Viewer", member).click();
  await expect(setupDialog(page)).toBeVisible();
  for (const line of LOADING_LINES.slice(1)) await expect(page.getByText(line, { exact: true })).toHaveCount(1);
  await expect(page.locator(".project-members-table")).toHaveCount(0);
  await expect(page.locator(".project-members .users-failure")).toHaveCount(0);
  await expect(page.getByText(UNMARKED)).toHaveCount(0);
  await page.unroute(pathIs(ROLE_API));
  await expectAnnouncedOnce(page, api, admin, member, `${member.name} is now a Viewer.`, "Viewer");
  await expect(page.getByText(UNMARKED)).toHaveCount(0);
  // The same when the change got no answer: it was made, and the read after it is held.
  await page.route(pathIs(ROLE_API), async (route) => {
    await route.fetch();
    await api.require(admin.email, true);
    return route.abort();
  });
  await rowButton(page, "Make Editor", member).click();
  await expect(setupDialog(page)).toBeVisible();
  await expect(page.getByText(LOADING_LINES[1], { exact: true })).toHaveCount(1);
  await expect(page.locator(".project-members-table")).toHaveCount(0);
  await api.require(admin.email, false);
  await reread(page);
  await expectRow(page, member, { role: "Editor", state: "Active" });
  await api.dispose();
});

test("Set-up held Read again: a Read again refused two_step_setup_required keeps the Not saved line and its button (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "heldread", testInfo, "Her Held Read");
  const member = await standardFor(playwright, origin, "heldreadmember", testInfo, "Hrm Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Held Read"], testInfo));
  const api = await secondApi(playwright, origin);
  await api.addMember(project.id, member.email, "editor");
  await openMembers(page, origin, admin, project);
  await api.setMemberRole(project.id, member.email, "viewer");
  await rowButton(page, "Make Viewer", member).click();
  const stale = `Not saved: ${MEMBERSHIP_CHANGED}`;
  await expect(membersStatus(page)).toHaveText(stale);
  await api.require(admin.email, true);
  await readAgainButton(page).click();
  await expect(setupDialog(page)).toBeVisible();
  await settled(page);
  await expect(page.locator(".project-members-status")).toHaveText(stale);
  await api.require(admin.email, false);
  await reread(page);
  await expect(setupDialog(page)).toHaveCount(0);
  await expectRow(page, member, { role: "Viewer", state: "Active" });
  await expect(membersStatus(page)).toHaveText(stale);
  await expect(readAgainButton(page)).toBeVisible();
  await api.dispose();
});

test("Set-up held, the read after a change replaced: the read a closing dialog raises, refused two_step_setup_required, shows the loading line and no old row (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "heldreplaced", testInfo, "Hrp Held Replaced");
  const member = await standardFor(playwright, origin, "heldreplacedmember", testInfo, "Hrq Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Held Replaced"], testInfo));
  const api = await secondApi(playwright, origin);
  await api.addMember(project.id, member.email, "editor");
  await openMembers(page, origin, admin, project);
  // The read after the change is held; the next, the closing dialog's, finds set-up required.
  const followUp = gate();
  let reads = 0;
  await page.route(pathIs(MEMBERS_API), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    reads += 1;
    if (reads === 1) {
      await followUp.held;
      try { await route.abort("failed"); } catch { /* the page has moved on */ }
      return undefined;
    }
    if (reads === 2) await api.require(admin.email, true);
    return route.continue();
  });
  await rowButton(page, "Make Viewer", member).click();
  await expect.poll(() => reads, { message: "the read after the change is held" }).toBe(1);
  // The session ends under the page; signing in again as the same account raises the page's refresh.
  await asSecond(playwright, origin, (second) => second.signOutEverywhere(admin.email));
  await reread(page);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(setupDialog(page)).toBeVisible();
  await expect(page.getByText(LOADING_LINES[1], { exact: true })).toHaveCount(1);
  await expect(page.locator(".project-members-table")).toHaveCount(0);
  followUp.release();
  await api.require(admin.email, false);
  await reread(page);
  await expectRow(page, member, { role: "Viewer", state: "Active" });
  // That list was read after the change: a closing dialog's next read, held so, keeps the table.
  await page.unroute(pathIs(MEMBERS_API));
  await page.route(pathIs(MEMBERS_API), async (route) => {
    await api.require(admin.email, true);
    return route.continue();
  });
  await asSecond(playwright, origin, (second) => second.signOutEverywhere(admin.email));
  await reread(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  const refused = page.waitForResponse((response) => new URL(response.url()).pathname === MEMBERS_API);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  expect((await refused).status()).toBe(403);
  await expect(setupDialog(page)).toBeVisible();
  await settled(page);
  await expect(page.locator(".project-members-table")).toHaveCount(1);
  await expect(page.getByText(LOADING_LINES[1], { exact: true })).toHaveCount(0);
  await api.dispose();
});

test("Set-up dialog not loaded: with its code failing to load, the parts held for set-up read again and show their failure lines with Try again; once set-up is no longer required the page reads again (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "nochunk", testInfo, "Noc No Chunk");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["No Chunk"], testInfo));
  const api = await secondApi(playwright, origin);
  // The dialogs' chunk, and its retry (the same address with a query), fail once let go.
  const chunk = gate();
  const loads = [];
  await page.route(/\/assets\/TwoStepRequiredDialog-[^/?]*\.js(\?.*)?$/, async (route) => {
    loads.push(new URL(route.request().url()).search);
    await chunk.held;
    return route.abort("connectionrefused");
  });
  const releases = [];
  for (const path of [PROJECT_API, MEMBERS_API, ACCOUNTS_API]) releases.push(await holdRead(page, path));
  await openAt(page, origin, admin, membersPath(project.id));
  for (const line of LOADING_LINES) await expect(page.getByText(line, { exact: true })).toBeVisible();
  await api.require(admin.email, true);
  const refusals = [PROJECT_API, MEMBERS_API, ACCOUNTS_API].map((path) => page.waitForResponse((response) => new URL(response.url()).pathname === path));
  releases.forEach((release) => release());
  await Promise.all(refusals);
  await expect.poll(() => loads.length, { message: "the dialog's code asked for" }).toBeGreaterThan(0);
  for (const path of [PROJECT_API, MEMBERS_API, ACCOUNTS_API]) await page.unroute(pathIs(path));
  for (const line of LOADING_LINES) await expect(page.getByText(line, { exact: true })).toBeVisible();
  chunk.release();
  for (const text of [PROJECT_FAILED, MEMBERS_FAILED, PEOPLE_FAILED]) {
    await expect(page.getByRole("alert").filter({ hasText: text })).toHaveText(`${text}Try again`);
  }
  for (const line of LOADING_LINES) await expect(page.getByText(line, { exact: true })).toHaveCount(0);
  expect(loads, "asked for, and once more").toContain("?retry=1");
  await expect(setupDialog(page)).toHaveCount(0);
  const again = page.waitForResponse((response) => new URL(response.url()).pathname === MEMBERS_API);
  await page.getByRole("alert").filter({ hasText: MEMBERS_FAILED }).getByRole("button", { name: "Try again" }).click();
  expect((await again).status()).toBe(403);
  await expect(page.getByRole("alert").filter({ hasText: MEMBERS_FAILED })).toHaveText(`${MEMBERS_FAILED}Try again`);
  await api.require(admin.email, false);
  await reread(page);
  await expect(projectHeading(page, project.name)).toBeVisible();
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(personField(page)).toBeVisible();
  await api.dispose();
});

test("Set-up dialog not loaded, a refused change: its line is put in once, and opening and closing My account does not repeat it (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "nochunkline", testInfo, "Nol No Line");
  const member = await standardFor(playwright, origin, "nochunklinemember", testInfo, "Nlm Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["No Line"], testInfo));
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  const api = await secondApi(playwright, origin);
  await page.route(/\/assets\/TwoStepRequiredDialog-[^/?]*\.js(\?.*)?$/, (route) => route.abort("connectionrefused"));
  await openMembers(page, origin, admin, project);
  await watchDrawn(page);
  await api.require(admin.email, true);
  await rowButton(page, "Make Viewer", member).click();
  await expect(membersStatus(page)).toHaveText(`Not saved: ${SETUP_REQUIRED}`);
  // The members read again, and shown to be refused: the page knows the dialog cannot be drawn.
  await expect(page.getByRole("alert").filter({ hasText: MEMBERS_FAILED })).toBeVisible();
  const lines = (await statusLines(page)).length;
  await openMyAccountDialog(page);
  await closeMyAccount(page);
  // A check that nothing is put in has to wait.
  await page.waitForTimeout(500);
  expect(await statusLines(page)).toHaveLength(lines);
  await api.require(admin.email, false);
  await api.dispose();
});

test("Own row, not an administrator: once the session shows a standard user, one's own Remove step says nothing about being an administrator (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "ownrow", testInfo, "Own Row");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Own Row"], testInfo));
  await asSecond(playwright, origin, (api) => api.addMember(project.id, admin.email, "editor"));
  await page.route(pathIs(ACCOUNTS_API), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await openAt(page, origin, admin, membersPath(project.id));
  await expect(page.getByText(UNMARKED, { exact: true })).toBeVisible();
  await rowButton(page, "Remove", admin).click();
  const step = page.locator(".project-members-step");
  await expect(step.getByText(REMOVE_SELF, { exact: true })).toBeVisible();
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await reread(page);
  await expect(step.getByText(REMOVE_SELF)).toHaveCount(0);
  await expect(step).toBeVisible();
  await expect(step.getByText(MAY_BE_ADMINISTRATOR)).toHaveCount(0);
});

test("Under two dialogs: a status shown under My account with the session-ended dialog over it is put in again only once no dialog is open, once (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "two", testInfo, "Twd Two Dialogs");
  const member = await standardFor(playwright, origin, "twomember", testInfo, "Twm Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Two Dialogs"], testInfo));
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  const change = gate();
  await page.route(pathIs(ROLE_API), async (route) => {
    await change.held;
    return route.continue();
  });
  await rowButton(page, "Make Viewer", member).click();
  await openMyAccountDialog(page);
  await watchDrawn(page);
  change.release();
  const done = `${member.name} is now a Viewer.`;
  await expect(page.locator(".project-members-status")).toHaveText(done);
  await settled(page);
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  await reread(page);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  // A check that nothing is put in has to wait.
  await page.waitForTimeout(500);
  expect(await statusLines(page)).toHaveLength(1);
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(myAccountDialog(page)).toBeVisible();
  await page.waitForTimeout(500);
  expect(await statusLines(page), "My account still open").toHaveLength(1);
  await page.keyboard.press("Escape");
  await expect(myAccountDialog(page)).toHaveCount(0);
  await expect.poll(async () => (await statusLines(page)).slice(1)).toEqual([{ text: done, covered: false }]);
  await page.waitForTimeout(500);
  expect(await statusLines(page)).toHaveLength(2);
  await page.unroute(pathIs(ROLE_API));
});

test("Set-up not due: reads refused two_step_setup_required while the session read finds none due, or cannot be checked, show their failure lines with Try again, never a loading line that stays (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "notdue", testInfo, "Ned Not Due");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Not Due"], testInfo));
  for (const path of [PROJECT_API, MEMBERS_API, ACCOUNTS_API]) await page.route(pathIs(path), (route) => route.fulfill(refusedForSetup()));
  await openAt(page, origin, admin, membersPath(project.id));
  for (const text of [PROJECT_FAILED, MEMBERS_FAILED, PEOPLE_FAILED]) {
    await expect(page.getByRole("alert").filter({ hasText: text })).toHaveText(`${text}Try again`);
  }
  for (const line of LOADING_LINES) await expect(page.getByText(line, { exact: true })).toHaveCount(0);
  await expect(setupDialog(page)).toHaveCount(0);

  await page.route(pathIs(SESSION_PATH), (route) => route.fulfill({ status: 500, body: "" }));
  const tryProject = page.getByRole("alert").filter({ hasText: PROJECT_FAILED }).getByRole("button", { name: "Try again" });
  const unchecked = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH);
  await tryProject.focus();
  await page.keyboard.press("Enter");
  expect((await unchecked).status(), "the session not checked").toBe(500);
  await expect(tryProject).toBeFocused();
  await expect(page.getByText(LOADING_LINES[0], { exact: true })).toHaveCount(0);
});

test("Announced after the dialog: a status shown while My account covers the page is put into the status region again once it is closed, once, as its last text only, focus staying where the dialog put it (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "announce", testInfo, "Ann Announce");
  const member = await standardFor(playwright, origin, "announcemember", testInfo, "Anm Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Announce"], testInfo));
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  const { held, release } = gate();
  // The change lands and its reply is lost: the no-answer line, then, once read, the success.
  await page.route(pathIs(ROLE_API), async (route) => {
    await held;
    await route.fetch();
    return route.abort();
  });
  await rowButton(page, "Make Viewer", member).click();
  await openMyAccountDialog(page);
  await watchDrawn(page);
  release();
  const done = `${member.name} is now a Viewer.`;
  await expect(page.locator(".project-members-status")).toHaveText(done);
  await settled(page);
  const beneath = await statusLines(page);
  expect(beneath, "two lines beneath the dialog").toHaveLength(2);
  expect(beneath.map((line) => line.covered)).toEqual([true, true]);
  await closeMyAccount(page);
  await expect.poll(async () => (await statusLines(page)).slice(2)).toEqual([{ text: done, covered: false }]);
  await expect(membersStatus(page)).toHaveText(done);
  await expect(menuButton(page)).toBeFocused();

  // Announced already: another opening and closing puts nothing in.
  await openMyAccountDialog(page);
  await closeMyAccount(page);
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  expect(await statusLines(page)).toHaveLength(3);
  await page.unroute(pathIs(ROLE_API));
});

test("Cleared under the dialog: a status cleared while My account covers the page is not announced when it closes (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "cleared", testInfo, "Cle Cleared");
  const member = await standardFor(playwright, origin, "clearedmember", testInfo, "Clm Member");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Cleared"], testInfo));
  await asSecond(playwright, origin, (api) => api.addMember(project.id, member.email, "editor"));
  await openMembers(page, origin, admin, project);
  const change = gate();
  await page.route(pathIs(ROLE_API), async (route) => {
    await change.held;
    return route.continue();
  });
  // The read after the change clears the line: it answers that the reader is no administrator.
  const read = gate();
  await page.route(pathIs(MEMBERS_API), async (route) => {
    await read.held;
    return route.fulfill(jsonReply({ error: { code: "administrator_only", message: "x" } }, 403));
  });
  await rowButton(page, "Make Viewer", member).click();
  await openMyAccountDialog(page);
  await watchDrawn(page);
  change.release();
  await expect(page.locator(".project-members-status")).toHaveText(`${member.name} is now a Viewer.`);
  read.release();
  await expect(page.locator(".project-members-standard")).toHaveCount(1);
  await closeMyAccount(page);
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  expect((await statusLines(page)).filter((line) => !line.covered)).toEqual([]);
  await expect(page.locator(".project-members-status")).toHaveText("");
  await page.unroute(pathIs(ROLE_API));
  await page.unroute(pathIs(MEMBERS_API));
});

test("Without the people: the Remove step says an administrator could still open the project until they are read; once their read fails the page says beside the table that administrators are not marked; both go when they are read (SCRUM-328)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "unmarked", testInfo, "Unm Unmarked");
  const other = await administratorFor(playwright, origin, "unmarkedadmin", testInfo, "Una Administrator Member");
  const gone = await standardFor(playwright, origin, "unmarkedgone", testInfo, "Ung Deactivated");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Unmarked"], testInfo));
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(project.id, other.email, "editor");
    await api.addMember(project.id, gone.email, "editor");
    await api.addMember(project.id, admin.email, "editor");
    await api.deactivate(gone.email);
  });
  let answer = gate();
  let fails = true;
  await page.route(pathIs(ACCOUNTS_API), async (route) => {
    await answer.held;
    return fails ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)) : route.continue();
  });
  const step = page.locator(".project-members-step");
  const remove = async (person) => {
    await rowButton(page, "Remove", person).click();
    await expect(step).toBeVisible();
  };
  await openAt(page, origin, admin, membersPath(project.id));
  await expectRow(page, other, { role: "Editor", state: "Active" });
  await expect(page.getByText(UNMARKED, { exact: true }), "the first read still running").toHaveCount(0);
  await remove(other);
  await expect(step.getByText(MAY_BE_ADMINISTRATOR, { exact: true })).toBeVisible();

  answer.release();
  await expect(page.getByText(UNMARKED, { exact: true })).toBeVisible();
  await expect(step.getByText(MAY_BE_ADMINISTRATOR, { exact: true })).toBeVisible();
  await remove(gone);
  await expect(step.getByText(MAY_BE_ADMINISTRATOR), "a deactivated member cannot open it").toHaveCount(0);
  await remove(admin);
  await expect(step.getByText(REMOVE_SELF, { exact: true })).toBeVisible();
  await expect(step.getByText(MAY_BE_ADMINISTRATOR)).toHaveCount(0);
  await remove(other);

  answer = gate();
  fails = false;
  await page.getByRole("alert").filter({ hasText: PEOPLE_FAILED }).getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Loading people…", { exact: true })).toBeVisible();
  await expect(page.getByText(UNMARKED, { exact: true }), "read again, not yet answered").toBeVisible();
  await expect(step.getByText(MAY_BE_ADMINISTRATOR, { exact: true })).toBeVisible();
  answer.release();
  await expect(step.getByText(IS_ADMINISTRATOR, { exact: true })).toBeVisible();
  await expect(page.getByText(UNMARKED)).toHaveCount(0);
  await expect(page.getByText(MAY_BE_ADMINISTRATOR)).toHaveCount(0);
  await page.unroute(pathIs(ACCOUNTS_API));
});

test("Standard Editor: a standard user who is a project's Editor sees the standard user's text and Go to Projects at /administration/projects and the members address, with no request to the Projects, members or accounts reads; /projects and the project's page offer no members control (criterion 5; D-14; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Standard Editor"], testInfo));
  const editor = await standardFor(playwright, origin, "standardeditor", testInfo, "Sed Standard Editor");
  await asSecond(playwright, origin, (api) => api.addMember(project.id, editor.email, "editor"));
  const administrationReads = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname === "/api/v1/projects/all" || pathname.startsWith(MEMBERS_API) || pathname.startsWith(ACCOUNTS_API)) administrationReads.push(pathname);
  });
  const noMembersControl = async (where) => {
    await expect(page.getByRole("heading", { name: "Add a member" }), where).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Members", exact: true }), where).toHaveCount(0);
    await expect(personField(page), where).toHaveCount(0);
    await expect(membersTable(page), where).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^(Make Editor|Make Viewer|Remove): / }), where).toHaveCount(0);
  };
  await openAt(page, origin, editor, "/projects");
  for (const path of [PROJECTS_PATH, membersPath(project.id)]) {
    await page.goto(`${origin}${path}`);
    await expect(page.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to Projects" })).toHaveAttribute("href", "/projects");
    await expect(page).toHaveURL(`${origin}${path}`);
    await noMembersControl(path);
    await expectAccessible(page);
  }
  await page.waitForLoadState("networkidle");
  expect(administrationReads, "no Administration request").toEqual([]);

  await page.goto(`${origin}/projects`);
  const link = page.locator(`a[href="/projects/${project.id}"]`);
  await expect(page.locator(".projects-list").locator(link)).toHaveText(project.name);
  await expect(page.locator(".projects-list li", { has: link }).locator(".projects-role")).toHaveText("Your role: Editor");
  await noMembersControl("/projects");
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
  await noMembersControl("the project's page");
  await page.waitForLoadState("networkidle");
  expect(administrationReads, "no Administration request").toEqual([]);
});
