import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";

// Projects created by standard users on the projects list (story 1.15, spec 4; criterion 8; D-7,
// D-8, D-19) against the real built Worker, on each project's second sign-in server, where real
// projects are made (story 1.7's D-11). SECOND, its one administrator, turns "Standard users may
// create projects" on through the API (the Settings page is spec 6's); every test puts the setting
// back off in `afterEach`, re-reading the group's version first, because the other files of the
// project share this server and expect it off (projects.spec.mjs's standard user sees no Create
// project). The file ends by checking the Sign-in group's defaults and set-up's name and address are
// back. Every password here is made up for the test; none is printed.

// Serial, as each server holds one installation.
test.describe.configure({ mode: "serial", timeout: 90_000 });

const APP = { "x-site-survey-design": "1" };
const SESSION_PATH = "/api/v1/session";
const PROJECTS_PATH = "/api/v1/projects";
const SETTINGS_PATH = "/api/v1/settings";
const SIGN_IN_GROUP_PATH = "/api/v1/settings/sign-in";
const MEMBERS_PATH = "/api/v1/project/members";
const PASSWORD = "a standard creator's long passphrase";
const SIGN_IN_DEFAULTS = { sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false };
const MAY_CREATE_EMPTY = "No projects yet. Create one, or ask an administrator to add you to a project.";
const STANDARD_EMPTY = "You have not been added to a project yet. Ask an administrator.";
const CREATION_OFF = "Not created: only an administrator can create projects on this installation now.";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "standard-create");
/** A project name no other file uses: `label`, the browser project and, under `--repeat-each`, the repeat. */
const nameFor = (label, testInfo) => `Standard ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
const projectLink = (page, id) => page.locator(`a[href="/projects/${id}"]`);
const projectRow = (page, id) => page.locator(".projects-list li", { has: projectLink(page, id) });
const createButton = (page) => page.getByRole("button", { name: "Create project" });
const nameField = (page) => page.getByLabel("Project name");
// The projects page's own status line (the reset notice's live region is a status too).
const projectsStatus = (page) => page.getByRole("status").and(page.locator(".projects-status"));

/** A request context signed in as SECOND, with its account id (the page binding a save carries). */
async function administratorApi(playwright, origin) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  return { api, accountId };
}

/** The settings as the read answers them to SECOND. */
async function settingsOf(playwright, origin) {
  const { api } = await administratorApi(playwright, origin);
  try {
    const reply = await api.get(`${origin}${SETTINGS_PATH}`, { headers: APP });
    expect(reply.status(), "the settings read").toBe(200);
    return await reply.json();
  } finally {
    await api.dispose();
  }
}

/**
 * Sets "Standard users may create projects" as SECOND through the Sign-in save, re-reading the
 * group's version first, with the group's other values at their defaults.
 */
async function setCreation(playwright, origin, on) {
  const { api, accountId } = await administratorApi(playwright, origin);
  try {
    const read = await api.get(`${origin}${SETTINGS_PATH}`, { headers: APP });
    expect(read.status(), "the settings read").toBe(200);
    const { signIn } = await read.json();
    const reply = await api.post(`${origin}${SIGN_IN_GROUP_PATH}`, {
      headers: { origin, ...APP },
      data: { accountId, version: signIn.version, ...SIGN_IN_DEFAULTS, standardUsersCreate: on },
    });
    expect(reply.status(), "the Sign-in save through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** Makes a standard account on `origin` through an invitation from SECOND; answers `{ email, name, password, accountId }`. */
async function standardThroughApi(playwright, origin, { email, name }) {
  const { api: admin, accountId } = await administratorApi(playwright, origin);
  let link;
  try {
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role: "standard" } });
    expect(invite.status(), "invite through the API").toBe(200);
    ({ link } = await invite.json());
  } finally {
    await admin.dispose();
  }
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
    });
    expect(accept.status(), "accept through the API").toBe(200);
    const { accountId: personId } = await (await person.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
    expect(personId, "the new account's id").toBeTruthy();
    return { email, name, password: PASSWORD, accountId: personId };
  } finally {
    await person.dispose();
  }
}

/** The Installation group as this file found it, for the last test's check (set-up's name and address). */
let installationAtStart = null;

test.beforeAll(async ({ playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const request = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await setUpSecondServer(request, second);
  } finally {
    await request.dispose();
  }
  ({ installation: installationAtStart } = await settingsOf(playwright, second.origin));
});

test.beforeEach(async ({ request }, testInfo) => {
  const [, second] = servers(testInfo);
  await setUpSecondServer(request, second);
});

// D-19: whatever a test did, the setting is put back off, so the other files of this project see it off.
test.afterEach(async ({ playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  await setCreation(playwright, second.origin, false);
});

test("Allowed (criterion 8): a standard user sees the new empty line and Create project, creates a project, is its Editor and opens it; adding a member is refused; axe on the list", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  await setCreation(playwright, second.origin, true);
  const person = await standardThroughApi(playwright, second.origin, { email: emailFor("allowed", testInfo), name: "Casey Creator" });
  await signInThroughApi(page.context(), second.origin, person);
  await page.goto(`${second.origin}/projects`);
  await expect(page.getByText(MAY_CREATE_EMPTY)).toBeVisible();
  await expect(page.getByText(STANDARD_EMPTY)).toHaveCount(0);
  await expect(createButton(page)).toBeVisible();
  await expectAccessible(page);

  await createButton(page).click();
  const name = nameFor("Allowed", testInfo);
  await nameField(page).fill(name);
  // The first work scope (story 2.1: E01-REQ-01, 04): filled in, and refused by its field when empty.
  const scope = page.getByLabel("First work scope");
  await expect(scope).toHaveValue("Initial design");
  await scope.fill(" ");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(scope).toHaveAccessibleDescription(/^Enter a name for the first work scope\./);
  await scope.fill("Phase one");
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const created = await reply;
  expect(created.status(), "the create").toBe(200);
  const { project } = await created.json();
  await expect(projectsStatus(page)).toHaveText("Project created.");
  await expect(projectLink(page, project.id)).toHaveText(name);
  await expect(projectRow(page, project.id).locator(".projects-role")).toHaveText("Your role: Editor");
  await expect(projectRow(page, project.id).locator(".projects-scope")).toHaveText("Phase one · In progress");
  await expect(nameField(page)).toHaveCount(0);
  await expectAccessible(page);

  // The list read again answers the project with the role Editor.
  const list = await page.request.get(`${second.origin}${PROJECTS_PATH}`, { headers: APP });
  expect((await list.json()).projects).toContainEqual(expect.objectContaining({ id: project.id, name, role: "editor" }));

  // The creator cannot add a member: the route stays administrator only (D-8).
  const added = await page.request.post(`${second.origin}${MEMBERS_PATH}`, {
    headers: { origin: second.origin, ...APP },
    data: { accountId: person.accountId, projectId: project.id, memberId: person.accountId, role: "viewer" },
  });
  expect(added.status()).toBe(403);
  expect((await added.json()).error.code).toBe("administrator_only");

  // Opening it: the record read admits the Editor, and the project opens.
  const record = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project");
  await projectLink(page, project.id).click();
  expect((await record).status(), "the project's record read").toBe(200);
  await expect(page).toHaveURL(`${second.origin}/projects/${project.id}`);
  await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
});

test("Turned off meanwhile: Create project shown, the setting turned off through the API, the user creates: the line is shown, the list is read again, Create project and the form go and the page's status line keeps the line; nothing is created", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  await setCreation(playwright, second.origin, true);
  const person = await standardThroughApi(playwright, second.origin, { email: emailFor("meanwhile", testInfo), name: "Robin Refused" });
  await signInThroughApi(page.context(), second.origin, person);
  await page.goto(`${second.origin}/projects`);
  await expect(createButton(page)).toBeVisible();
  await createButton(page).click();
  await nameField(page).fill(nameFor("Meanwhile", testInfo));

  await setCreation(playwright, second.origin, false);

  const sessionRead = page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === SESSION_PATH);
  const createReply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === PROJECTS_PATH);
  // The list read after the refusal (the session read comes first).
  const listRead = page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const refused = await createReply;
  expect(refused.status()).toBe(403);
  expect((await refused.json()).error.code).toBe("administrator_only");
  expect((await sessionRead).status(), "the session read after the refusal").toBe(200);
  expect(await (await listRead).json(), "the list read again").toEqual({ canCreate: false, projects: [], projectsTruncated: false });

  // The form has gone with Create project, and the page's own status line keeps the line (ruling on
  // review finding B1 / E2, 2026-12-11).
  await expect(createButton(page)).toHaveCount(0);
  await expect(nameField(page)).toHaveCount(0);
  await expect(projectsStatus(page)).toHaveText(CREATION_OFF);
  await expect(page.getByText(STANDARD_EMPTY)).toBeVisible();
  await expectAccessible(page);

  // Nothing was created for them.
  const list = await page.request.get(`${second.origin}${PROJECTS_PATH}`, { headers: APP });
  expect(await list.json()).toEqual({ canCreate: false, projects: [], projectsTruncated: false });
});

// Last in the file (D-19): the settings this file changed are back.
test("the Sign-in group is at its defaults and set-up's name and address are unchanged", async ({ playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const settings = await settingsOf(playwright, second.origin);
  expect(settings.signIn).toMatchObject(SIGN_IN_DEFAULTS);
  // The address set-up recorded (behind the local HTTPS proxy it is the server's own http: origin).
  expect(settings.installation).toEqual(installationAtStart);
  expect(settings.installation.installationName).toBe(SECOND.installationName);
});
