import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";

// Project membership on the projects list (story 1.8, spec 7; criterion 4, supporting 15, CA-22;
// D-11) against the real built Worker. Everything is made on each project's second sign-in server
// only (story 1.7's D-11), through the API with the app's header from the same origin: SECOND, its
// one administrator (project-test-helpers.mjs), makes the projects, invites a standard user and
// adds, and removes, that user's memberships. Other files make projects on that server too, in
// other shards, so no test here counts the administrator's whole list (review finding A16). Every
// password here is made up for the test; none is printed.

// Serial, as each server holds one installation.
test.describe.configure({ mode: "serial", timeout: 90_000 });

const APP = { "x-site-survey-design": "1" };
const SESSION_PATH = "/api/v1/session";
const MEMBERS_PATH = "/api/v1/project/members";
const PASSWORD = "a membership tester's long passphrase";
const NOT_FOUND_TEXT = "This project is not on this installation, or you do not have access to it.";
const STANDARD_EMPTY = "You have not been added to a project yet. Ask an administrator.";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "membership");
/** Project names no other file uses: `label`, the browser project and, under `--repeat-each`, the repeat. */
const namesFor = (labels, testInfo) => labels.map((label) => `Membership ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`);
const projectLink = (page, id) => page.locator(`a[href="/projects/${id}"]`);
const projectRow = (page, id) => page.locator(".projects-list li", { has: projectLink(page, id) });
const roleOf = (page, id) => projectRow(page, id).locator(".projects-role");
const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SECOND.installationName}` });
// The projects page's own status line: the page also has the reset notice's live region, always
// rendered (story 1.11), so a bare status role matches two elements.
const projectsStatus = (page) => page.getByRole("status").and(page.locator(".projects-status"));

/** A request context signed in as SECOND, with its account id (the page binding a change carries, D-9). */
async function administratorApi(playwright, origin) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  return { api, accountId };
}

/**
 * Makes a standard account on `origin` through an invitation from SECOND, as invitation.spec.mjs
 * does, from separate request contexts, so the test's browser holds no session for it. Answers
 * `{ email, name, password, accountId }`.
 */
async function standardThroughApi(playwright, origin, { email, name }) {
  // The invite is bound to the page's account (story 1.10, D-6).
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
    const { accountId } = await (await person.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
    expect(accountId, "the new account's id").toBeTruthy();
    return { email, name, password: PASSWORD, accountId };
  } finally {
    await person.dispose();
  }
}

/** Adds `memberId` to each `{ project, role }` as SECOND through the API; answers each membership's version. */
async function addMemberships(playwright, origin, memberId, memberships) {
  const { api, accountId } = await administratorApi(playwright, origin);
  try {
    const versions = [];
    for (const { project, role } of memberships) {
      const reply = await api.post(`${origin}${MEMBERS_PATH}`, { headers: { origin, ...APP }, data: { accountId, projectId: project.id, memberId, role } });
      expect(reply.status(), "adding a member through the API").toBe(200);
      const { member } = await reply.json();
      expect(member.role).toBe(role);
      versions.push(member.version);
    }
    return versions;
  } finally {
    await api.dispose();
  }
}

/** Removes `memberId` from `project` as SECOND through the API, with the version the add answered. */
async function removeMembership(playwright, origin, memberId, project, version) {
  const { api, accountId } = await administratorApi(playwright, origin);
  try {
    const reply = await api.post(`${origin}${MEMBERS_PATH}/remove`, {
      headers: { origin, ...APP },
      data: { accountId, projectId: project.id, memberId, version },
    });
    expect(reply.status(), "removing a member through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** Signs in on the full sign-in page at `/` (the browser signed out): a landing (story 1.7's D-5). */
async function signInAtRoot(page, origin, who) {
  await page.goto(`${origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** The role after a project's name: outside its link, visible as `visible`, read as "Your role: ‹visible›" (wording.md). */
async function expectRole(page, project, visible) {
  await expect(projectLink(page, project.id)).toHaveText(project.name);
  await expect(roleOf(page, project.id)).toHaveText(`Your role: ${visible}`);
  const prefix = roleOf(page, project.id).locator(".sr-only");
  await expect(prefix).toHaveText("Your role:");
  // Visually hidden, so only the role shows.
  await expect(prefix).toHaveCSS("position", "absolute");
  await expect(prefix).toHaveCSS("width", "1px");
}

test.beforeEach(async ({ request }, testInfo) => {
  const [, second] = servers(testInfo);
  await setUpSecondServer(request, second);
});

test("Standard member, two: a standard user who is an Editor of one project and a Viewer of another sees exactly those two, each with its role, and no Create project (criterion 4; axe)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [edited, viewed, other] = await secondServerProjects(playwright, second.origin, namesFor(["Edited", "Viewed", "Other"], testInfo));
  const person = await standardThroughApi(playwright, second.origin, { email: emailFor("two", testInfo), name: "Morgan Member" });
  await addMemberships(playwright, second.origin, person.accountId, [{ project: edited, role: "editor" }, { project: viewed, role: "viewer" }]);

  await signInThroughApi(page.context(), second.origin, person);
  await page.goto(`${second.origin}/projects`);
  await expect(projectLink(page, edited.id)).toBeVisible();
  await expect(page.locator(".projects-list li")).toHaveCount(2);
  await expect(projectLink(page, other.id)).toHaveCount(0);
  await expectRole(page, edited, "Editor");
  await expectRole(page, viewed, "Viewer");
  // Sorted by name (story 1.7's D-2).
  await expect(page.locator(".projects-list a")).toHaveText([edited.name, viewed.name]);
  await expect(page.getByRole("button", { name: "Create project" })).toHaveCount(0);
  await expect(page.getByText(STANDARD_EMPTY)).toHaveCount(0);
  await expectAccessible(page);
});

test("Standard member, one: after one of two memberships is removed, signing in at / lands in the other project (CA-22)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [kept, removed] = await secondServerProjects(playwright, second.origin, namesFor(["Kept", "Removed"], testInfo));
  const person = await standardThroughApi(playwright, second.origin, { email: emailFor("one", testInfo), name: "Jordan Member" });
  const [, removedVersion] = await addMemberships(playwright, second.origin, person.accountId, [
    { project: kept, role: "viewer" },
    { project: removed, role: "editor" },
  ]);
  await removeMembership(playwright, second.origin, person.accountId, removed, removedVersion);

  await signInAtRoot(page, second.origin, person);
  await expect(page).toHaveURL(`${second.origin}/projects/${kept.id}`);
});

test("Non-member's address: a standard user opening the address of a project they are not a member of sees Project not found (supporting 15)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [mine, theirs] = await secondServerProjects(playwright, second.origin, namesFor(["Mine", "Theirs"], testInfo));
  const person = await standardThroughApi(playwright, second.origin, { email: emailFor("nonmember", testInfo), name: "Casey Member" });
  await addMemberships(playwright, second.origin, person.accountId, [{ project: mine, role: "editor" }]);

  await signInThroughApi(page.context(), second.origin, person);
  const record = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project");
  await page.goto(`${second.origin}/projects/${theirs.id}`);
  const refused = await record;
  expect(refused.status()).toBe(404);
  expect((await refused.json()).error.code).toBe("project_not_found");
  await expect(page.getByRole("heading", { name: "Project not found", level: 1 })).toBeVisible();
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(page.getByText(theirs.name)).toHaveCount(0);
});

test("Administrator: the projects this test made are listed, each with the role Editor (criterion 4, D-11)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const made = await secondServerProjects(playwright, second.origin, namesFor(["Admin one", "Admin two"], testInfo));
  await signInThroughApi(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  for (const project of made) await expectRole(page, project, "Editor");
  // Every row shows a role (no exact count: other files make projects on this server).
  const rows = page.locator(".projects-list li");
  const roles = page.locator(".projects-list li .projects-role");
  await expect(roles).toHaveCount(await rows.count());
  for (const text of await roles.allTextContents()) expect(text).toBe("Your role: Editor");
});

test("Administrator, created from the reply: when the list read after a create fails, the new row shown from the create's reply has the role Editor (D-11, review of spec 7)", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  const [name] = namesFor(["From reply"], testInfo);
  await signInThroughApi(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("Project name").fill(name);
  const isList = (url) => new URL(url).pathname === "/api/v1/projects";
  let posted = false;
  await page.route(isList, async (route) => {
    if (route.request().method() === "POST") {
      posted = true;
      return route.fallback();
    }
    return posted
      ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal_error", message: "x" } }) })
      : route.fallback();
  });
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && isList(response.url()));
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const { project } = await (await reply).json();
  await expect(projectsStatus(page)).toHaveText("Project created.");
  await expectRole(page, project, "Editor");
  await page.unroute(isList);
});
