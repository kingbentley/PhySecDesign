import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { USERS_PATH, inviteButton, invitePanel, openInvitePanel } from "./invite-helpers.mjs";
import { madeButNotKnown, refusalFor } from "./answer-in-turn.mjs";
import { emailFor as emailForSpec, expectAccessible, focusedOnAppear, watchFocusOnAppear } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// The invite panel in Users (story 1.10, spec 5; D-6, D-8, D-9, D-17, D-18; criterion 3, supporting
// 4, 9, 12 and 13; deferred row A6) against the real built Worker, on each project's second sign-in
// server (`signInServers(project)[1]`), where real accounts may be made (story 1.7's D-11). Accounts,
// projects, role changes and deactivations are made through the routes from separate request
// contexts, as SECOND; the browser keeps its own cookie. Each test makes its own accounts with emails
// no other spec uses. The two rows of a role dropped under the panel ("Demoted, sends" and
// "Demoted, link shown") are account-state.spec.mjs's, which already held them for the menu's panel.
// No test here makes a refused sign-in. Every password here is made up for the test; none is printed.

// One at a time (the config's single worker); every test makes its own accounts. Each sign-in runs
// a slow scrypt hash.
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a users-invite tester's long passphrase";
const SESSION_PATH = "/api/v1/session";
const INVITE_PATH = "/api/v1/invitations";
const CANCEL_PATH = "/api/v1/invitations/cancel";
const PROJECTS_PATH = "/api/v1/projects";
const ACCOUNTS_PATH = "/api/v1/accounts";
const MAY_BE_INVITED = "The invitation may have been made, but its link cannot be shown. Make a new one.";
const ENDED_HEADING = "Your session has ended";
const ACCESS_CHANGED = "Your access does not allow this, or it has changed. Nothing was changed.";
const refusalMessage = (code) => JSON.parse(refusalFor(code).body).error.message;
const DEACTIVATED_EMAIL = "That email belongs to a deactivated account. Reactivate it in Users instead.";
const PROJECT_GONE = "Not saved: one of the chosen projects is no longer on this installation. The list was read again.";
const NO_PROJECTS = "There are no projects yet.";
const PROJECTS_NOT_LOADED = "Projects could not be loaded. You can invite without them, or close and try again.";
const HINT = "They are added to these projects when they accept the invitation.";
const ACCOUNT_CHANGED = "This page was showing a different account from the one now signed in. Nothing was changed.";
const INVITE_NOT_LOADED = "The invite panel could not be loaded. Check the connection and try again.";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "usersinvite");
const menuButton = (page) => page.locator(".account-trigger");
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const usersTable = (page) => page.getByRole("table", { name: "People on this installation" });
const rowFor = (page, email) => usersTable(page).getByRole("row").filter({ has: page.getByRole("cell", { name: email, exact: true }) });
const projectsSection = (page) => invitePanel(page).getByRole("group", { name: "Projects (optional)" });
const projectChoice = (page, name) => projectsSection(page).getByRole("radiogroup", { name, exact: true });
const matchers = new Map();
/** One matcher per path, so `page.unroute` removes what `page.route` added. */
const pathIs = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};

/** Every request the page sends with `method` to `path`, from now on. */
function watch(page, method, path) {
  const seen = [];
  page.on("request", (request) => { if (request.method() === method && new URL(request.url()).pathname === path) seen.push(request); });
  return seen;
}

/** An administrator's API as SECOND, from a request context of its own. */
async function administratorApi(playwright, origin) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  const headers = { origin, ...APP };
  async function entry(email) {
    const reply = await api.get(`${origin}/api/v1/accounts`, { headers: APP });
    expect(reply.status(), "the accounts read").toBe(200);
    const found = (await reply.json()).accounts.find((account) => account.email === email);
    expect(found, `an account for ${email}`).toBeTruthy();
    return found;
  }
  return {
    async deactivate(email) {
      const { id, version } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/deactivate`, { headers, data: { accountId, userId: id, version } });
      expect(reply.status(), "deactivating through the API").toBe(200);
    },
    async setRole(email, role) {
      const { id, version } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/role`, { headers, data: { accountId, userId: id, version, role } });
      expect(reply.status(), "changing the role through the API").toBe(200);
    },
    async signOut(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/sign-out`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "signing out everywhere through the API").toBe(200);
    },
    async cancelInvitation(email) {
      const found = (await (await api.get(`${origin}/api/v1/accounts`, { headers: APP })).json()).invitations.find((invitation) => invitation.email === email);
      const reply = await api.post(`${origin}/api/v1/invitations/cancel`, { headers, data: { accountId, linkId: found.linkId } });
      expect(reply.status(), "cancelling through the API").toBe(200);
    },
    async invite({ email, name, role }) {
      const reply = await api.post(`${origin}${INVITE_PATH}`, { headers, data: { accountId, email, name, role } });
      expect(reply.status(), "inviting through the API").toBe(200);
      return (await reply.json()).link;
    },
    dispose: () => api.dispose(),
  };
}

/** Runs `act` with SECOND's API, from a request context used once. */
async function asSecond(playwright, origin, act) {
  const api = await administratorApi(playwright, origin);
  try {
    return await act(api);
  } finally {
    await api.dispose();
  }
}

/** Accepts the invitation `link` from a request context of its own; answers that context, signed in as the new account. */
async function acceptThroughApi(playwright, origin, link, name) {
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
    headers: { origin, ...APP },
    data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
  });
  expect(accept.status(), "accepting through the API").toBe(200);
  return person;
}

/** Makes an account with `role` through an invitation from SECOND. Answers `{ email, name, password }`. */
async function accountThroughApi(playwright, origin, { email, name, role }) {
  const link = await asSecond(playwright, origin, (api) => api.invite({ email, name, role }));
  const person = await acceptThroughApi(playwright, origin, link, name);
  await person.dispose();
  return { email, name, password: PASSWORD };
}

/** Signs the browser in through the API as `person` (SECOND unless given) and opens Users. */
async function openUsers(page, origin, person = SECOND) {
  await signInThroughApi(page.context(), origin, person);
  await page.goto(`${origin}${USERS_PATH}`);
  await expect(page.getByTestId("account-name")).toHaveText(person.name);
  await expect(inviteButton(page)).toBeVisible();
}

async function fillInvite(page, { email, name }) {
  await invitePanel(page).getByLabel("Email").fill(email);
  await invitePanel(page).getByLabel("Name", { exact: true }).fill(name);
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Menu, Open, Escape: the account menu has no Invite a person; Users' Invite a person opens the panel with focus on Email, the projects section and axe; Escape and Close return focus to it (criterion 3; D-6, D-8)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await secondServerProjects(playwright, origin, [`Menu one ${testInfo.project.name}`, `Menu two ${testInfo.project.name}`]);
  await openUsers(page, origin);
  // Menu: no invite item; Projects, Administration, My account (and Sign out).
  await menuButton(page).click();
  await expect(page.locator(".account-panel .account-item")).toHaveText(["Projects", "Administration", "My account"]);
  await expect(page.locator(".account-panel").getByRole("button", { name: "Invite a person" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  // Open: the panel appears once its code has loaded, with focus on Email as it appears.
  await watchFocusOnAppear(page, "field", "Email");
  await inviteButton(page).click();
  const panel = invitePanel(page);
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("aria-modal", "true");
  await expect(panel.getByLabel("Email")).toBeFocused();
  expect(await focusedOnAppear(page, "Email"), "the Email field has focus as it appears").toBe(true);
  await expect(panel.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(panel.getByRole("radio", { name: "Standard user" })).toBeChecked();
  // The projects section: each project with Not added (chosen), Editor, Viewer.
  await expect(projectsSection(page)).toHaveAccessibleDescription(HINT);
  const first = projectChoice(page, `Menu one ${testInfo.project.name}`);
  await expect(first.getByRole("radio")).toHaveCount(3);
  await expect(first.getByRole("radio", { name: "Not added" })).toBeChecked();
  await expect(first.getByRole("radio", { name: "Editor" })).not.toBeChecked();
  await expect(first.getByRole("radio", { name: "Viewer" })).not.toBeChecked();
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: ".invite-panel" });
  await expectAccessible(page, ".invite-panel");
  // Tab stays inside the panel.
  for (let index = 0; index < 4; index += 1) {
    await page.keyboard.press("Shift+Tab");
    expect(await panel.evaluate((element) => element.contains(document.activeElement)), "focus stays in the panel").toBe(true);
  }
  // Escape: the panel closes, focus on Users' Invite a person (moved there by script).
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(inviteButton(page)).toBeFocused();
  await openInvitePanel(page);
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);
  await expect(inviteButton(page)).toBeFocused();
});

test("Projects: P1 chosen as Editor is sent; the link is shown, Users is read again with an Invited row of 1 project, and the accepted invitee has P1 as Editor (criterion 3, supporting 4; D-6)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  // Two, never one: a sign-in landing with exactly one project opens it (story 1.7's D-5).
  const [p1] = await secondServerProjects(playwright, origin, [`Invite P1 ${testInfo.project.name}`, `Invite P2 ${testInfo.project.name}`]);
  const invitee = { email: emailFor("projects", testInfo), name: "Pia Projects" };
  await openUsers(page, origin);
  await openInvitePanel(page);
  await fillInvite(page, invitee);
  await projectChoice(page, p1.name).getByRole("radio", { name: "Editor" }).check();
  const invites = watch(page, "POST", INVITE_PATH);
  const usersReads = watch(page, "GET", "/api/v1/accounts");
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const link = invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`);
  await expect(link).toBeVisible();
  expect(invites.length, "one invite").toBe(1);
  expect(invites[0].postDataJSON().projects, "the chosen project is sent").toEqual([{ projectId: p1.id, role: "editor" }]);
  await expect.poll(() => usersReads.length, { message: "Users is read again" }).toBeGreaterThan(0);
  await expect(rowFor(page, invitee.email).locator("td").nth(4)).toHaveText("1 project");
  const made = await link.inputValue();
  const person = await acceptThroughApi(playwright, origin, made, invitee.name);
  try {
    const list = await (await person.get(`${origin}${PROJECTS_PATH}`, { headers: APP })).json();
    expect(list.projects.map(({ id, role }) => ({ id, role })), "the invitee's projects").toEqual([{ id: p1.id, role: "editor" }]);
  } finally {
    await person.dispose();
  }
});

test("No projects; projects fail: an empty list and a failed read each show their line, and inviting without projects works (D-6)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const invites = watch(page, "POST", INVITE_PATH);
  // None: the read answers an empty list.
  await page.route(pathIs(PROJECTS_PATH), (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ canCreate: true, projects: [], projectsTruncated: false }) }));
  await openInvitePanel(page);
  await expect(projectsSection(page)).toContainText(NO_PROJECTS);
  await expect(projectsSection(page).getByRole("radio")).toHaveCount(0);
  await fillInvite(page, { email: emailFor("noprojects", testInfo), name: "Noa Noprojects" });
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  await expect(invitePanel(page).getByLabel("Invitation link for Noa Noprojects")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.unroute(pathIs(PROJECTS_PATH));
  // Fails: the read is aborted.
  await page.route(pathIs(PROJECTS_PATH), (route) => route.abort("failed"));
  await openInvitePanel(page);
  await expect(projectsSection(page)).toContainText(PROJECTS_NOT_LOADED);
  await expect(projectsSection(page)).not.toContainText(NO_PROJECTS);
  await fillInvite(page, { email: emailFor("projectsfail", testInfo), name: "Fay Projectsfail" });
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  await expect(invitePanel(page).getByLabel("Invitation link for Fay Projectsfail")).toBeVisible();
  expect(invites.map((request) => request.postDataJSON().projects ?? []), "no projects sent").toEqual([[], []]);
  await page.unroute(pathIs(PROJECTS_PATH));
});

test("Projects refused as signed out: the session ended elsewhere before the panel opened brings the session-ended dialog, not only the projects line (SCRUM-308; story 1.6's E1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("outprojects", testInfo), name: "Ola Outside", role: "administrator" });
  await openUsers(page, origin, admin);
  await expect(usersTable(page)).toBeVisible();
  await page.context().clearCookies();
  await inviteButton(page).click();
  await expect(endedDialog(page)).toBeVisible();
});

test("Projects cut (mocked): the panel says when the projects read was cut, and not otherwise (story 2.1: E01-REQ-08; axe)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const project = {
    id: "11111111-1111-4111-8111-111111111111", name: "The Only Project", createdAt: "2026-11-30T09:00:00.000Z", role: "editor",
    scope: { name: "Initial design", state: "in_progress" }, lastActivityAt: "2026-11-30T09:00:00.000Z",
  };
  for (const projectsTruncated of [false, true]) {
    await page.route(pathIs(PROJECTS_PATH), (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ canCreate: true, projects: [project], projectsTruncated }) }));
    await openInvitePanel(page);
    await expect(projectChoice(page, project.name)).toBeVisible();
    await expect(projectsSection(page).getByText("Only the first 2,000 projects, by name, and any already chosen are listed.", { exact: true })).toHaveCount(projectsTruncated ? 1 : 0);
    if (projectsTruncated) await expectAccessible(page, ".invite-panel");
    await page.keyboard.press("Escape");
    await page.unroute(pathIs(PROJECTS_PATH));
  }
});

test("Project gone: an invite answered project_not_found on projects shows wording.md's line, focus on the section, the list read again without the gone project, every other field and choice kept, nothing sent again (D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [p1, p2] = await secondServerProjects(playwright, origin, [`Gone P1 ${testInfo.project.name}`, `Gone P2 ${testInfo.project.name}`]);
  const invitee = { email: emailFor("gone", testInfo), name: "Gus Gone" };
  await openUsers(page, origin);
  await openInvitePanel(page);
  await fillInvite(page, invitee);
  await invitePanel(page).getByRole("radio", { name: "Administrator" }).check();
  await projectChoice(page, p1.name).getByRole("radio", { name: "Viewer" }).check();
  await projectChoice(page, p2.name).getByRole("radio", { name: "Editor" }).check();
  await page.route(pathIs(INVITE_PATH), (route) => route.fulfill({
    status: 404, contentType: "application/json",
    body: JSON.stringify({ error: { code: "project_not_found", message: "This project is not on this installation, or you do not have access to it.", field: "projects" } }),
  }));
  // The read again answers the list without P1, as if it had been removed meanwhile.
  await page.route(pathIs(PROJECTS_PATH), async (route) => {
    const reply = await route.fetch();
    const body = await reply.json();
    await route.fulfill({ response: reply, json: { ...body, projects: body.projects.filter((project) => project.id !== p1.id) } });
  });
  const projectReads = watch(page, "GET", PROJECTS_PATH);
  const invites = watch(page, "POST", INVITE_PATH);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  await expect(projectsSection(page)).toContainText(PROJECT_GONE);
  await expect(projectsSection(page)).toBeFocused();
  await expect.poll(() => projectReads.length, { message: "the projects are read again" }).toBe(1);
  await expect(projectChoice(page, p1.name)).toHaveCount(0);
  await expect(projectChoice(page, p2.name).getByRole("radio", { name: "Editor" })).toBeChecked();
  await expect(invitePanel(page).getByLabel("Email")).toHaveValue(invitee.email);
  await expect(invitePanel(page).getByLabel("Name", { exact: true })).toHaveValue(invitee.name);
  await expect(invitePanel(page).getByRole("radio", { name: "Administrator" })).toBeChecked();
  await expect(invitePanel(page).getByRole("textbox", { name: /Invitation link/ })).toHaveCount(0);
  expect(invites.length, "one invite request, nothing sent again").toBe(1);
  // Sent in the list's order (by name: P1, then P2).
  expect(invites[0].postDataJSON().projects).toEqual([{ projectId: p1.id, role: "viewer" }, { projectId: p2.id, role: "editor" }]);
  await expectAccessible(page, ".invite-panel");
  await page.unroute(pathIs(INVITE_PATH));
  await page.unroute(pathIs(PROJECTS_PATH));
});

test("Other refusals: account_changed shows \"Not saved: \" and its message and brings the session read; invalid_input naming a project's role is the section's \"Not saved:\" line with focus there, each chosen project's choice marked invalid until a new choice; every field kept (D-18; pull request 21, round 1, finding 4)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [p1] = await secondServerProjects(playwright, origin, [`Refused P1 ${testInfo.project.name}`, `Refused P2 ${testInfo.project.name}`]);
  await openUsers(page, origin);
  await openInvitePanel(page);
  await fillInvite(page, { email: emailFor("refused", testInfo), name: "Rex Refused" });
  await projectChoice(page, p1.name).getByRole("radio", { name: "Editor" }).check();
  let reply = { status: 409, error: { code: "account_changed", message: ACCOUNT_CHANGED } };
  await page.route(pathIs(INVITE_PATH), (route) => route.fulfill({ status: reply.status, contentType: "application/json", body: JSON.stringify({ error: reply.error }) }));
  const sessionReads = watch(page, "GET", SESSION_PATH);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  await expect(invitePanel(page).getByRole("alert")).toHaveText(`Not saved: ${ACCOUNT_CHANGED}`);
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await expect(invitePanel(page).getByLabel("Name", { exact: true })).toHaveValue("Rex Refused");
  await expect(projectChoice(page, p1.name).getByRole("radio", { name: "Editor" })).toBeChecked();
  // invalid_input naming a path inside `projects`.
  reply = { status: 400, error: { code: "invalid_input", message: "The request is not valid.", field: "projects.0.role" } };
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  await expect(projectsSection(page)).toContainText("Not saved: The request is not valid.");
  await expect(projectsSection(page)).toBeFocused();
  await expect(invitePanel(page).getByRole("alert")).toHaveCount(0);
  await expect(invitePanel(page).getByLabel("Name", { exact: true })).toHaveValue("Rex Refused");
  await expect(projectChoice(page, p1.name).getByRole("radio", { name: "Editor" })).toBeChecked();
  // The refusal is exposed on each project's choice, a radio group, described by the line; the
  // section keeps its description (pull request 21, round 1, finding 4).
  await expect(projectChoice(page, p1.name)).toHaveAttribute("aria-invalid", "true");
  await expect(projectChoice(page, p1.name)).toHaveAccessibleDescription("Not saved: The request is not valid.");
  // A project left at Not added was not refused.
  await expect(projectChoice(page, `Refused P2 ${testInfo.project.name}`)).not.toHaveAttribute("aria-invalid", /.*/);
  await expect(projectsSection(page)).toHaveAccessibleDescription(`${HINT} Not saved: The request is not valid.`);
  await expectAccessible(page, ".invite-panel");
  // A new choice clears the line and the mark.
  await projectChoice(page, p1.name).getByRole("radio", { name: "Viewer" }).check();
  await expect(projectChoice(page, p1.name)).not.toHaveAttribute("aria-invalid", /.*/);
  await expect(projectsSection(page)).not.toContainText("Not saved:");
  await page.unroute(pathIs(INVITE_PATH));
});

test("Load fails: when the panel's code cannot be loaded, Users says so beside Invite a person, and no panel opens (D-8)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const chunk = /\/assets\/InvitePanel-[^/]*\.js$/;
  await page.route(chunk, (route) => route.abort("failed"));
  await inviteButton(page).click();
  await expect(page.locator(".administration-main").getByRole("alert")).toHaveText(INVITE_NOT_LOADED);
  await expect(invitePanel(page)).toHaveCount(0);
  await page.unroute(chunk);
});

test("Hidden characters: a name with one is not sent and the Name field says to remove it (SCRUM-287; axe)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const sent = watch(page, "POST", INVITE_PATH);
  await openUsers(page, origin);
  await openInvitePanel(page);
  await fillInvite(page, { email: emailFor("hiddenname", testInfo), name: "Nat\u2060Hidden" });
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const name = invitePanel(page).getByLabel("Name", { exact: true });
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription("Remove the hidden characters from this name.");
  await expect(name).toBeFocused();
  await expectAccessible(page);
  expect(sent).toHaveLength(0);
});

test("Deactivated email: inviting a deactivated account's email shows its message by the Email field, with focus there, and no \"Not saved:\" (D-9, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const gone = await accountThroughApi(playwright, origin, { email: emailFor("deactivated", testInfo), name: "Dee Deactivated", role: "standard" });
  await asSecond(playwright, origin, (api) => api.deactivate(gone.email));
  await openUsers(page, origin);
  await openInvitePanel(page);
  await fillInvite(page, { email: gone.email, name: "Dee Again" });
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const email = invitePanel(page).getByLabel("Email");
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription(DEACTIVATED_EMAIL);
  await expect(email).toBeFocused();
  await expect(email).toHaveValue(gone.email);
  await expect(invitePanel(page)).not.toContainText("Not saved:");
  await expect(invitePanel(page).getByRole("textbox", { name: /Invitation link/ })).toHaveCount(0);
});

test("Unchecked read: a deactivated administrator's invite whose session read fails shows access_changed's own message, not the session-ended dialog (deferred row A6; story 1.9's D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("unchecked", testInfo), name: "Uri Unchecked", role: "administrator" });
  await openUsers(page, origin, person);
  await openInvitePanel(page);
  await fillInvite(page, { email: emailFor("uncheckedinvitee", testInfo), name: "Una Invitee" });
  await asSecond(playwright, origin, (api) => api.deactivate(person.email));
  // Every session read fails from now on: the page cannot tell whether the session is live.
  let sessionReads = 0;
  await page.route(pathIs(SESSION_PATH), (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    sessionReads += 1;
    return route.abort("failed");
  });
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  await expect(invitePanel(page).getByRole("alert")).toHaveText(ACCESS_CHANGED);
  expect(sessionReads, "the refusal brought a session read, which failed").toBeGreaterThan(0);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(invitePanel(page).getByLabel("Name", { exact: true })).toHaveValue("Una Invitee");
  await page.unroute(pathIs(SESSION_PATH));
});

test("Copy with no clipboard API (a plain-http install): Copy link says how to copy by hand and selects the link in the same click, and pressing it twice renders the status once, never emptied between (story 1.21, spec 3)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  // Before any page script runs: the browser has no clipboard API.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "clipboard", { value: undefined, configurable: true });
  });
  await openUsers(page, origin);
  expect(await page.evaluate(() => navigator.clipboard), "no clipboard API").toBeUndefined();
  await openInvitePanel(page);
  const invitee = { email: emailFor("noclipboard", testInfo), name: "Cora Clipboard" };
  await fillInvite(page, invitee);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const link = invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`);
  await expect(link).toBeVisible();
  const status = invitePanel(page).getByTestId("invite-copy-status");
  const copy = invitePanel(page).getByRole("button", { name: "Copy link" });
  const COPY_FAILED = "Select the link and copy it.";
  await copy.click();
  await expect(status).toHaveText(COPY_FAILED);
  await expect(link).toBeFocused();
  expect(await link.evaluate((input) => input.selectionStart === 0 && input.selectionEnd === input.value.length), "the link is selected").toBe(true);
  // The second press: the status line is never seen empty, so the line is not announced a second time.
  await status.evaluate((element) => {
    window.__statusTexts = [];
    new MutationObserver(() => window.__statusTexts.push(element.textContent)).observe(element, { childList: true, characterData: true, subtree: true });
  });
  await copy.click();
  await expect(link).toBeFocused();
  expect(await link.evaluate((input) => input.selectionStart === 0 && input.selectionEnd === input.value.length), "the link is selected again").toBe(true);
  await expect(status).toHaveText(COPY_FAILED);
  expect(await page.evaluate(() => window.__statusTexts), "no emptied status between the two presses").not.toContain("");
});

// Story 1.21, spec 4 (D-16, D-21; criterion 20): the panel's Tab trap and the approved exception
// (focus that has got outside it is brought back), added before its mechanics move into the shared
// PanelDialog. Both pass on the unchanged tree.

test("Story 1.21 spec 4: invite panel, Tab from the last item goes to the first and Shift+Tab from the first to the last", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  await openInvitePanel(page);
  const panel = invitePanel(page);
  // The form's first item is Close, its last Create invitation.
  const first = panel.getByRole("button", { name: "Close" });
  const last = panel.getByRole("button", { name: "Create invitation" });
  await last.focus();
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
});

test("Story 1.21 spec 4: invite panel, with focus on the Users heading outside the panel, Tab brings it to the first item and Shift+Tab to the last (the approved exception, D-21)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  await openInvitePanel(page);
  const panel = invitePanel(page);
  const first = panel.getByRole("button", { name: "Close" });
  const last = panel.getByRole("button", { name: "Create invitation" });
  // A real element outside the panel: the Users heading, made focusable by script.
  const outside = () => page.evaluate(() => {
    const heading = [...document.querySelectorAll("h1, h2")].find((element) => element.textContent.trim() === "Users" && !element.closest(".invite-panel"));
    if (!heading) return "no Users heading";
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    heading.focus();
    return document.activeElement === heading && !document.querySelector(".invite-panel").contains(document.activeElement) ? "outside" : "not focused";
  });
  expect(await outside(), "focus is on the Users heading, outside the panel").toBe("outside");
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  expect(await outside(), "focus is on the Users heading again, outside the panel").toBe("outside");
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
});

test("Story 1.21 spec 4, copy: Copy link with a clipboard whose write throws at once says how to copy by hand and selects the link in the same click", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  // Before any page script runs: `writeText` throws synchronously instead of returning a promise.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "clipboard", { value: { writeText: () => { throw new Error("denied"); } }, configurable: true });
  });
  await openUsers(page, origin);
  await openInvitePanel(page);
  const invitee = { email: emailFor("throwingclipboard", testInfo), name: "Thea Throws" };
  await fillInvite(page, invitee);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const link = invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`);
  await expect(link).toBeVisible();
  await invitePanel(page).getByRole("button", { name: "Copy link" }).click();
  await expect(invitePanel(page).getByTestId("invite-copy-status")).toHaveText("Select the link and copy it.");
  await expect(link).toBeFocused();
  expect(await link.evaluate((input) => input.selectionStart === 0 && input.selectionEnd === input.value.length), "the link is selected").toBe(true);
});

// Story 1.17, spec 9 (D-11; wording.md "Invite panel"; deferred row 1375 for this panel). Email is off on
// this server here (only email.spec.mjs and email-smtp.spec.mjs turn it on, and put it off after each test): the panel offers no
// "Email it", and copying is as before. The settings read the panel makes when a link is shown is answered
// by the test for "on but not working yet" and "the read fails". "Email it" itself is in email.spec.mjs.

const SETTINGS_READ_PATH = "/api/v1/settings";

test("Email off (story 1.17, spec 9): a link shown reads the settings, and with email off, not yet working, or a failed read there is no Email it and no second status line; Copy link copies as before; shared classes", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const reads = watch(page, "GET", SETTINGS_READ_PATH);
  await openUsers(page, origin);
  await openInvitePanel(page);
  const invitee = { email: emailFor("emailoff", testInfo), name: "Eli Off" };
  await fillInvite(page, invitee);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const link = invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`);
  await expect(link).toBeVisible();
  await expect.poll(() => reads.length, { message: "the settings read when the link is shown" }).toBe(1);
  await page.waitForLoadState("networkidle");
  await expect(invitePanel(page).getByRole("button", { name: /^Email it/ })).toHaveCount(0);
  await expect(invitePanel(page).getByTestId("invite-email-status")).toHaveCount(0);
  await expect(invitePanel(page).getByRole("button")).toHaveText(["Close", "Copy link", "Invite another person"]);
  await invitePanel(page).getByRole("button", { name: "Copy link" }).click();
  await expect(invitePanel(page).getByTestId("invite-copy-status")).toHaveText(/^(Copied|Select the link and copy it\.)$/);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page, ".invite-panel");

  // On but not working yet (D-11), then a read that fails: no button either way. Each read is answered
  // in full before the route is removed (`answered`): `waitForLoadState` returns at once once the page
  // has been idle, so it cannot tell that a routed read is still being answered.
  let answered = 0;
  for (const answer of [
    async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({ response, json: { ...body, email: { ...body.email, service: "resend", working: false } } });
      answered += 1;
    },
    async (route) => {
      await route.abort("connectionreset");
      answered += 1;
    },
  ]) {
    const answeredBefore = answered;
    await page.route(pathIs(SETTINGS_READ_PATH), answer);
    await invitePanel(page).getByRole("button", { name: "Invite another person" }).click();
    const next = { email: emailFor(`emailoff${reads.length}`, testInfo), name: `Eli Off ${reads.length}` };
    await fillInvite(page, next);
    const before = reads.length;
    await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
    await expect(invitePanel(page).getByLabel(`Invitation link for ${next.name}`)).toBeVisible();
    await expect.poll(() => reads.length, { message: "the settings read" }).toBe(before + 1);
    await expect.poll(() => answered, { message: "the settings read was answered" }).toBe(answeredBefore + 1);
    await page.waitForTimeout(300);
    await expect(invitePanel(page).getByRole("button", { name: /^Email it/ })).toHaveCount(0);
    await page.unroute(pathIs(SETTINGS_READ_PATH));
  }
});

test("Copy result order (deferred row 1375, story 1.17 spec 9): a copy whose result comes after a later press's is dropped, so the line shows the last press's result", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  // Before any page script runs: the first write waits for the test, every later one is refused at once.
  await page.addInitScript(() => {
    let calls = 0;
    window.__releaseFirstCopy = null;
    Object.defineProperty(Navigator.prototype, "clipboard", {
      configurable: true,
      value: {
        writeText: () => {
          calls += 1;
          if (calls === 1) return new Promise((resolve) => { window.__releaseFirstCopy = resolve; });
          return Promise.reject(new Error("denied"));
        },
      },
    });
  });
  await openUsers(page, origin);
  await openInvitePanel(page);
  const invitee = { email: emailFor("copyorder", testInfo), name: "Ora Order" };
  await fillInvite(page, invitee);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const link = invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`);
  await expect(link).toBeVisible();
  const status = invitePanel(page).getByTestId("invite-copy-status");
  const copy = invitePanel(page).getByRole("button", { name: "Copy link" });
  await copy.click();
  await expect.poll(() => page.evaluate(() => typeof window.__releaseFirstCopy === "function"), { message: "the first copy is waiting" }).toBe(true);
  await copy.click();
  await expect(status).toHaveText("Select the link and copy it.");
  // The first press's result, older than the second's, comes now: it is dropped.
  await page.evaluate(() => window.__releaseFirstCopy());
  await page.waitForTimeout(300);
  await expect(status).toHaveText("Select the link and copy it.");
  await expect(link).toBeVisible();
});

// SCRUM-306 (story 1.9 row 11): an invitation whose reply arrives after the panel closed. The reply is
// held by the test until the panel is gone. The notice and its link are held in the page's memory only.

const LATE_MADE = (name, email) => `The invitation for ${name} (${email}) was created, but the invite panel was closed before its link could be shown.`;
const LATE_MAYBE = (name, email) => `The invitation for ${name} (${email}) may have been created: the invite panel was closed before the outcome was known. Its link cannot be shown. Look in Unused links, under Users: if it is there, cancel it and invite again.`;
const LATE_MAYBE_LATER = (name, email) => `A later invitation for ${name} (${email}) may have been created: the invite panel was closed before the outcome was known. Its link cannot be shown. If it was made, the earlier link no longer works. The one in Unused links may be either, so to be sure of a working link, invite the person again and send the new one.`;
const LATE_GONE = (name, email) => `The invitation for ${name} (${email}) is no longer waiting: it was accepted, cancelled or replaced. Its link would not work.`;
/** The status region the notices are put in: always in the page of an administrator. */
const lateRegion = (page) => page.locator(".late-invitations");
const lateNotices = (page) => lateRegion(page).locator(".late-invitation");
const showLink = (page) => lateRegion(page).getByRole("button", { name: "Show the link", exact: true });
const dismiss = (page) => lateRegion(page).getByRole("button", { name: "Dismiss", exact: true });
const adminHeading = (page) => page.getByRole("heading", { name: "Administration", level: 1 });

/**
 * Holds the page's next invite request: `send(invitee)` fills the open panel and presses Create
 * invitation, answering once the request is waiting; `release()` lets the server answer it (through
 * `answer`, for a lost reply or a made-but-not-known one) and answers once the page has read it.
 */
async function heldInvite(page, answer = async (route) => route.fulfill({ response: await route.fetch() })) {
  let let_;
  const gate = new Promise((resolve) => { let_ = resolve; });
  let answered;
  const done = new Promise((resolve) => { answered = resolve; });
  let waiting = false;
  await page.route(pathIs(INVITE_PATH), async (route) => {
    if (route.request().method() !== "POST" || waiting) return route.fallback();
    waiting = true;
    await gate;
    await answer(route);
    answered();
  });
  return {
    async send(invitee) {
      await fillInvite(page, invitee);
      await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
      await expect.poll(() => waiting, { message: "the invite request is waiting" }).toBe(true);
    },
    async release() {
      let_();
      await done;
      await page.unroute(pathIs(INVITE_PATH));
    },
  };
}

/** Sends an invite from the panel, closes it with Escape and lets the reply come. */
async function lateInvite(page, invitee, answer) {
  await openInvitePanel(page);
  const held = await heldInvite(page, answer);
  await held.send(invitee);
  await page.keyboard.press("Escape");
  await expect(invitePanel(page)).toHaveCount(0);
  await held.release();
}

test("Late link: the panel closed by Escape while the create is out, the reply brings a notice; Show the link opens the panel with that link, which works; closing discards it (SCRUM-306; D-9; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  await expect(lateRegion(page)).toHaveAttribute("role", "status");
  await expect(lateNotices(page)).toHaveCount(0);
  const invitee = { email: emailFor("latelink", testInfo), name: "Lia Late" };
  await openInvitePanel(page);
  const held = await heldInvite(page);
  await held.send(invitee);
  await page.keyboard.press("Escape");
  await expect(inviteButton(page)).toBeFocused();
  await held.release();
  await expect(lateNotices(page)).toHaveCount(1);
  await expect(lateNotices(page).locator("p")).toHaveText(LATE_MADE(invitee.name, invitee.email));
  await expect(inviteButton(page), "focus is not moved when it arrives").toBeFocused();
  await expect(showLink(page)).toHaveAccessibleDescription(LATE_MADE(invitee.name, invitee.email));
  await expect(rowFor(page, invitee.email)).toHaveCount(1);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  const stored = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, history.state]));
  expect(/invite#/.test(await stored()), "no link in storage or the address").toBe(false);

  await showLink(page).click();
  const link = invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`);
  await expect(link).toBeVisible();
  await expect(invitePanel(page).getByRole("heading", { name: `Invitation link for ${invitee.name}` })).toBeFocused();
  await expect(lateNotices(page)).toHaveCount(0);
  const value = await link.inputValue();
  expect(/\/invite#[A-Za-z0-9_-]{43}$/.test(value), "an invitation link").toBe(true);
  const person = await acceptThroughApi(playwright, origin, value, invitee.name);
  await person.dispose();
  await invitePanel(page).getByRole("button", { name: "Close" }).click();
  await expect(inviteButton(page)).toBeFocused();
  await expect(lateNotices(page)).toHaveCount(0);
});

test("Late link elsewhere: a reply that comes once a person's detail is open in the page is told there; a second invitation makes a second notice; Dismiss moves to the next notice and then to the Administration heading; Show the link works there (SCRUM-306, SCRUM-308)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const first = { email: emailFor("latefirst", testInfo), name: "Fay First" };
  await openInvitePanel(page);
  const held = await heldInvite(page);
  await held.send(first);
  await invitePanel(page).getByRole("button", { name: "Close" }).click();
  // Opened in the page, not loaded: the reply is still coming.
  await usersTable(page).getByRole("link", { name: SECOND.name, exact: true }).click();
  await expect(page.getByRole("heading", { name: SECOND.name, level: 2 })).toBeVisible();
  await held.release();
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(first.name, first.email)]);
  // Back, which stays in the page: "Back to Users" would load it afresh and drop what is held.
  await page.goBack();
  await expect(inviteButton(page)).toBeVisible();
  await expect(lateNotices(page)).toHaveCount(1);

  const second = { email: emailFor("latesecond", testInfo), name: "Sy Second" };
  await lateInvite(page, second);
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(first.name, first.email), LATE_MADE(second.name, second.email)]);
  await dismiss(page).first().click();
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(second.name, second.email)]);
  await expect(showLink(page), "focus on the next notice").toBeFocused();
  // At the person's address again, where there is no Invite a person.
  await page.goForward();
  await expect(page.getByRole("heading", { name: SECOND.name, level: 2 })).toBeVisible();
  await expect(lateNotices(page)).toHaveCount(1);
  await showLink(page).click();
  await expect(invitePanel(page).getByLabel(`Invitation link for ${second.name}`)).toBeVisible();
  await invitePanel(page).getByRole("button", { name: "Close" }).click();
  await expect(adminHeading(page), "no Invite button at a detail").toBeFocused();

  await page.goBack();
  await expect(inviteButton(page)).toBeVisible();
  const third = { email: emailFor("latethird", testInfo), name: "Theo Third" };
  await lateInvite(page, third);
  await dismiss(page).click();
  await expect(lateNotices(page)).toHaveCount(0);
  await expect(adminHeading(page)).toBeFocused();
});

test("Late link under a dialog: a reply that comes while another invite panel is open is put in the status region only once no dialog is open (SCRUM-306)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const invitee = { email: emailFor("latedialog", testInfo), name: "Dee Dialog" };
  await openInvitePanel(page);
  const held = await heldInvite(page);
  await held.send(invitee);
  await page.keyboard.press("Escape");
  await openInvitePanel(page);
  await held.release();
  await expect(rowFor(page, invitee.email)).toHaveCount(1);
  await page.waitForTimeout(500);
  await expect(lateNotices(page)).toHaveCount(0);
  await expect(invitePanel(page).getByLabel("Email")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(lateNotices(page)).toHaveCount(1);
});

test("Late link cancelled meanwhile: cancelling it in Unused links takes the notice away; cancelled elsewhere, a press says that it is no longer waiting and opens nothing (SCRUM-306)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const invitee = { email: emailFor("latecancel", testInfo), name: "Cal Cancel" };
  await lateInvite(page, invitee);
  await expect(lateNotices(page)).toHaveCount(1);
  await page.getByRole("button", { name: `Cancel the invitation for ${invitee.name} (${invitee.email})`, exact: true }).click();
  await expect(lateNotices(page)).toHaveCount(0);

  const other = { email: emailFor("lateelsewhere", testInfo), name: "Ela Elsewhere" };
  await lateInvite(page, other);
  await expect(lateNotices(page)).toHaveCount(1);
  await asSecond(playwright, origin, (api) => api.cancelInvitation(other.email));
  await showLink(page).click();
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_GONE(other.name, other.email)]);
  await expect(showLink(page)).toHaveCount(0);
  await expect(invitePanel(page)).toHaveCount(0);
  await expect(dismiss(page), "the pressed button went: its notice's Dismiss holds focus").toBeFocused();
  await expectAccessible(page);
  await dismiss(page).click();
  await expect(lateNotices(page)).toHaveCount(0);
});

test("Late link, a slow Cancel: a newer invitation of the same email, made while the cancel's reply is held, keeps its notice and link (SCRUM-306)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const invitee = { email: emailFor("lateslowcancel", testInfo), name: "Slo Cancel" };
  await lateInvite(page, invitee);
  await expect(lateNotices(page)).toHaveCount(1);
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let cancelled = false;
  await page.route(pathIs(CANCEL_PATH), async (route) => {
    const response = await route.fetch();
    cancelled = true;
    await gate;
    await route.fulfill({ response });
  });
  await page.getByRole("button", { name: `Cancel the invitation for ${invitee.name} (${invitee.email})`, exact: true }).click();
  await expect.poll(() => cancelled, { message: "the server has cancelled" }).toBe(true);
  const newer = { email: invitee.email, name: "Newer Cancel" };
  await lateInvite(page, newer);
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(newer.name, newer.email)]);
  release();
  await expect(page.getByText("Cancelled. The link no longer works.")).toBeVisible();
  await expect(rowFor(page, invitee.email)).toHaveCount(1);
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(newer.name, newer.email)]);
  await showLink(page).click();
  await expect(invitePanel(page).getByLabel(`Invitation link for ${newer.name}`)).toBeVisible();
});

test("Late link and a later invitation that never reached the server: both are told, the second without the advice to cancel, and the first link is still offered (SCRUM-306)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const invitee = { email: emailFor("latetwo", testInfo), name: "Two Notes" };
  await lateInvite(page, invitee);
  await expect(lateNotices(page)).toHaveCount(1);
  await lateInvite(page, invitee, (route) => route.abort("connectionreset"));
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(invitee.name, invitee.email), LATE_MAYBE_LATER(invitee.name, invitee.email)]);
  await dismiss(page).last().click();
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(invitee.name, invitee.email)]);
  await expect(showLink(page), "focus on the notice left").toBeFocused();
  await showLink(page).click();
  await expect(invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`)).toBeVisible();
});

// The page's code is then a module at another address: the panel must hand a late reply to that one.
test("Late link after the page's code was asked for with ?retry: the notice comes and Show the link works (SCRUM-306)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  // Every request for the plain address fails, as in a browser that keeps a failed import; only the query gets through.
  let retried = 0;
  await page.route((url) => /\/assets\/AdministrationPage-[^/]*\.js$/.test(new URL(url).pathname), (route) => {
    if (new URL(route.request().url()).search === "") return route.abort("failed");
    retried += 1;
    return route.fallback();
  });
  await openUsers(page, origin);
  expect(retried, "the page's code came from the address with a query").toBe(1);
  const invitee = { email: emailFor("lateretried", testInfo), name: "Ret Ried" };
  await lateInvite(page, invitee);
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(invitee.name, invitee.email)]);
  await showLink(page).click();
  await expect(invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`)).toBeVisible();
});

test("Late, may have been made: a reply that says so, or a lost one, is told without a link; a late refusal tells nothing (SCRUM-306; story 12.1)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const unknown = { email: emailFor("latemaybe", testInfo), name: "May Maybe" };
  await lateInvite(page, unknown, madeButNotKnown());
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MAYBE(unknown.name, unknown.email)]);
  await expect(showLink(page)).toHaveCount(0);
  const lost = { email: emailFor("latelost", testInfo), name: "Los Lost" };
  await lateInvite(page, lost, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MAYBE(unknown.name, unknown.email), LATE_MAYBE(lost.name, lost.email)]);
  await expectAccessible(page);
  // A reply cut off before its end: made, perhaps.
  const cut = { email: emailFor("latecut", testInfo), name: "Cut Short" };
  await lateInvite(page, cut, async (route) => {
    await route.fetch();
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"link":' });
  });
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MAYBE(unknown.name, unknown.email), LATE_MAYBE(lost.name, lost.email), LATE_MAYBE(cut.name, cut.email)]);
  // Refused: the email has an account already. A later one that is told shows that the refusal added nothing.
  await lateInvite(page, { email: SECOND.email, name: "Ref Used" });
  const after = { email: emailFor("lateafter", testInfo), name: "Aft Er" };
  await lateInvite(page, after);
  await expect(lateNotices(page).locator("p")).toHaveText([
    LATE_MAYBE(unknown.name, unknown.email), LATE_MAYBE(lost.name, lost.email), LATE_MAYBE(cut.name, cut.email), LATE_MADE(after.name, after.email),
  ]);
  // Cancelled in Unused links: its notice goes.
  await page.getByRole("button", { name: `Cancel the invitation for ${unknown.name} (${unknown.email})`, exact: true }).click();
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MAYBE(lost.name, lost.email), LATE_MAYBE(cut.name, cut.email), LATE_MADE(after.name, after.email)]);
  // Invited again successfully: what was said of the earlier one goes.
  await openInvitePanel(page);
  await fillInvite(page, lost);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  await expect(invitePanel(page).getByLabel(`Invitation link for ${lost.name}`)).toBeVisible();
  await invitePanel(page).getByRole("button", { name: "Close" }).click();
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MAYBE(cut.name, cut.email), LATE_MADE(after.name, after.email)]);
});

test("Panel open, no usable answer: a lost reply, a server fault and a reply cut off each say that the invitation may have been made, and Users is read again (SCRUM-306; story 12.1)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const answers = {
    lost: (route) => route.abort("connectionreset"),
    fault: (route) => route.fulfill(refusalFor("internal_error")),
    cut: (route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"link":' }),
  };
  await openInvitePanel(page);
  for (const [label, answer] of Object.entries(answers)) {
    const invitee = { email: emailFor(`open${label}`, testInfo), name: `Open ${label}` };
    await page.route(pathIs(INVITE_PATH), async (route) => {
      await route.fetch();
      await answer(route);
    });
    await fillInvite(page, invitee);
    await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
    await expect(invitePanel(page).getByRole("alert")).toHaveText(MAY_BE_INVITED);
    await expect(rowFor(page, invitee.email), "Users was read again").toHaveCount(1);
    await page.unroute(pathIs(INVITE_PATH));
  }
});

test("Late, overlapping: an earlier invite of the same email that ends after a later one succeeded tells nothing, whether its reply is lost or holds a link (SCRUM-306)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const outcomes = { lost: (route) => route.abort("connectionreset"), linked: (route, response) => route.fulfill({ response }) };
  for (const [label, answer] of Object.entries(outcomes)) {
    const invitee = { email: emailFor(`overlap${label}`, testInfo), name: `Over ${label}` };
    // The first reaches the server at once; only its reply is held.
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    let answered;
    const done = new Promise((resolve) => { answered = resolve; });
    let reached = false;
    await page.route(pathIs(INVITE_PATH), async (route) => {
      if (route.request().method() !== "POST" || reached) return route.fallback();
      const response = await route.fetch();
      reached = true;
      await gate;
      await answer(route, response);
      answered();
    });
    await openInvitePanel(page);
    await fillInvite(page, invitee);
    await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
    await expect.poll(() => reached, { message: "the first invite reached the server" }).toBe(true);
    await page.keyboard.press("Escape");
    await openInvitePanel(page);
    await fillInvite(page, invitee);
    await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
    await expect(invitePanel(page).getByLabel(`Invitation link for ${invitee.name}`)).toBeVisible();
    await invitePanel(page).getByRole("button", { name: "Close" }).click();
    release();
    await done;
    await page.unroute(pathIs(INVITE_PATH));
  }
  const after = { email: emailFor("overlapafter", testInfo), name: "Aft Er" };
  await lateInvite(page, after);
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(after.name, after.email)]);
});

test("Late, held by an earlier mounting: a reply to an invite sent before the page moved in place has Users read again, and the table shows the person (SCRUM-306; D-8)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openUsers(page, origin);
  const invitee = { email: emailFor("lateearlier", testInfo), name: "Ear Lier" };
  await openInvitePanel(page);
  const held = await heldInvite(page);
  await held.send(invitee);
  await page.keyboard.press("Escape");
  await usersTable(page).getByRole("link", { name: SECOND.name, exact: true }).click();
  await expect(page.getByRole("heading", { name: SECOND.name, level: 2 })).toBeVisible();
  await page.goBack();
  await expect(rowFor(page, SECOND.email)).toHaveCount(1);
  await expect(rowFor(page, invitee.email)).toHaveCount(0);
  await held.release();
  await expect(rowFor(page, invitee.email)).toHaveCount(1);
});

test("Late link, read lost or session ended: Show the link opens the link when the Users read fails; with the session ended the dialog comes, and signed in again the notice is still there and Show works (SCRUM-306; story 1.6)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("lateended", testInfo), name: "End Admin", role: "administrator" });
  await openUsers(page, origin, admin);
  const first = { email: emailFor("lateread", testInfo), name: "Rea Lost" };
  await lateInvite(page, first);
  await expect(lateNotices(page)).toHaveCount(1);
  await page.route(pathIs(ACCOUNTS_PATH), (route) => route.abort("connectionreset"));
  await showLink(page).click();
  await expect(invitePanel(page).getByLabel(`Invitation link for ${first.name}`)).toBeVisible();
  await page.unroute(pathIs(ACCOUNTS_PATH));
  await invitePanel(page).getByRole("button", { name: "Close" }).click();

  const second = { email: emailFor("lateagain", testInfo), name: "Aga In" };
  await lateInvite(page, second);
  await expect(lateNotices(page)).toHaveCount(1);
  await asSecond(playwright, origin, (api) => api.signOut(admin.email));
  await showLink(page).click();
  const ended = endedDialog(page);
  await expect(ended).toBeVisible();
  await ended.getByLabel("Email").fill(admin.email);
  await ended.getByLabel("Password").fill(PASSWORD);
  await ended.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(ended).toHaveCount(0);
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(second.name, second.email)]);
  await showLink(page).click();
  await expect(invitePanel(page).getByLabel(`Invitation link for ${second.name}`)).toBeVisible();
});

test("Late link, session not checked: Show the link refused as signed out, with the session read failing, says so below the notices and not inside their status region; opening the invite panel clears it, as does signing in again through the session-ended dialog (SCRUM-306; story 1.6's E1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("lateuncheckedadmin", testInfo), name: "Unch Admin", role: "administrator" });
  await openUsers(page, origin, admin);
  const invitee = { email: emailFor("lateunchecked", testInfo), name: "Una Checked" };
  await lateInvite(page, invitee);
  await expect(lateNotices(page)).toHaveCount(1);
  await page.route(pathIs(ACCOUNTS_PATH), (route) => route.fulfill(refusalFor("not_signed_in")));
  await page.route(pathIs(SESSION_PATH), (route) => route.abort("failed"));
  await showLink(page).click();
  const line = page.getByRole("alert").filter({ hasText: refusalMessage("not_signed_in") });
  await expect(line).toHaveCount(1);
  await expect(lateRegion(page).getByRole("alert")).toHaveCount(0);
  await expect(lateNotices(page)).toHaveCount(1);
  await page.unroute(pathIs(ACCOUNTS_PATH));
  await page.unroute(pathIs(SESSION_PATH));
  await openInvitePanel(page);
  await page.keyboard.press("Escape");
  await expect(line).toHaveCount(0);

  // The line again; then the session is found ended, and the same person signs in again.
  await page.route(pathIs(ACCOUNTS_PATH), (route) => route.fulfill(refusalFor("not_signed_in")));
  await page.route(pathIs(SESSION_PATH), (route) => route.abort("failed"));
  await showLink(page).click();
  await expect(line).toHaveCount(1);
  await page.unroute(pathIs(ACCOUNTS_PATH));
  await page.unroute(pathIs(SESSION_PATH));
  await asSecond(playwright, origin, (api) => api.signOut(admin.email));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const ended = endedDialog(page);
  await expect(ended).toBeVisible();
  await ended.getByLabel("Email").fill(admin.email);
  await ended.getByLabel("Password").fill(PASSWORD);
  await ended.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(ended).toHaveCount(0);
  await expect(lateNotices(page)).toHaveCount(1);
  await expect(line).toHaveCount(0);
});

test("Late link, role removed: demoted before the press, Show the link opens nothing and the notice goes, as the demotion cancelled the invitation (SCRUM-306; D-17)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("latedemoted", testInfo), name: "Dem Admin", role: "administrator" });
  await openUsers(page, origin, admin);
  await lateInvite(page, { email: emailFor("latedemotedinvitee", testInfo), name: "Din Invitee" });
  await expect(lateNotices(page)).toHaveCount(1);
  await lateInvite(page, { email: emailFor("latedemotedmaybe", testInfo), name: "Dan Maybe" }, madeButNotKnown());
  await expect(lateNotices(page)).toHaveCount(2);
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await showLink(page).click();
  await expect(lateRegion(page)).toHaveCount(0);
  await expect(invitePanel(page)).toHaveCount(0);
  // Promoted again, nothing comes back.
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(lateRegion(page)).toHaveCount(1);
  const after = { email: emailFor("latedemotedafter", testInfo), name: "Aft Er" };
  await lateInvite(page, after);
  await expect(lateNotices(page).locator("p")).toHaveText([LATE_MADE(after.name, after.email)]);
});

test("Late link expired: once the invitation's time has passed, its notice goes and the link is not offered (SCRUM-306)", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await page.clock.install();
  await openUsers(page, origin);
  const invitee = { email: emailFor("lateexpired", testInfo), name: "Ex Pired" };
  await openInvitePanel(page);
  const held = await heldInvite(page);
  await held.send(invitee);
  await page.keyboard.press("Escape");
  await held.release();
  // The notice is put in a moment after no dialog is open, by the page's own timer.
  await page.clock.runFor(1000);
  await expect(lateNotices(page)).toHaveCount(1);
  // Focus on the notice, then a click on empty page: its going must not pull focus back.
  await dismiss(page).focus();
  await page.mouse.click(5, 400);
  await expect(dismiss(page)).not.toBeFocused();
  await page.clock.runFor(100);
  await page.clock.fastForward(8 * 24 * 60 * 60 * 1000);
  await expect(lateNotices(page)).toHaveCount(0);
  await expect(page.locator("body")).toBeFocused();
});
