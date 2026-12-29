import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// Administration's Projects (story 1.12, spec 2; criteria 1 and 2, supporting 5; D-1, D-2, D-4, D-14;
// deferred rows I6 and I7) against the real built Worker, on each project's second sign-in server
// (`signInServers(project)[1]`), where real accounts and projects may be made (story 1.7's D-11; the
// first server's list must stay empty, projects.spec.mjs checks it). Accounts, projects, memberships
// and role changes are made through the routes from separate request contexts, as SECOND; the
// browser keeps its own cookie. Each test signs in an administrator made for it, never SECOND, and
// names its projects and emails with this file's label, the browser project and the repeat, so the
// table also holds other files' projects: rows are found by the project's id, never counted. Counts
// that need a size (none, beyond the cap) are answered by `page.route`. No test here makes a refused
// sign-in. Every password here is made up for the test; none is printed.

// One at a time (the config's single worker). Each sign-in runs a slow scrypt hash, and the no-answer
// row waits out the create's 15-second limit.
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an administration projects tester's long passphrase";
const SESSION_PATH = "/api/v1/session";
const ALL_PROJECTS = "/api/v1/projects/all";
const CREATE_PATH = "/api/v1/projects";
const ACCOUNTS_PATH = "/api/v1/accounts";
const USERS_PATH = "/administration/users";
const PROJECTS_PATH = "/administration/projects";
const STANDARD_ONLY = "Only an administrator can open Administration.";
const LOAD_FAILED = "Projects could not be loaded. Check the connection and try again.";
const CAPTION = "Projects on this installation";
const EMPTY = "There are no projects yet.";
const CAPPED = "Only the first 2,000 projects, by name, are shown.";
const CREATED = "Project created.";
const NO_ANSWER = "The project may have been created. Check the list before trying again.";
const ADMIN_ONLY = "Only an administrator can do this.";
const ACCESS_CHANGED = "Your access does not allow this, or it has changed. Nothing was changed.";
const ENDED_HEADING = "Your session has ended";
const DATE = /^\d{1,2} [A-Z][a-z]+ \d{4}$/;
const DATE_AND_TIME = /^\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/;

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "adminprojects");
const namesFor = (labels, testInfo) => labels.map((label) => `Admin projects ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`);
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
const leftList = (page) => page.getByRole("navigation", { name: "Administration" });
const projectsHeading = (page) => page.getByRole("heading", { name: "Projects", exact: true, level: 2 });
const projectsSection = (page) => page.getByRole("region", { name: "Projects", exact: true });
const projectsTable = (page) => page.getByRole("table", { name: CAPTION });
const createButton = (page) => page.getByRole("button", { name: "Create project" });
const nameField = (page) => page.getByLabel("Project name");
const scopeField = (page) => page.getByLabel("First work scope");
const sendButton = (page) => page.getByRole("button", { name: "Create", exact: true });
const formAlert = (page) => page.locator(".projects-form").getByRole("alert");
// The table's own status line: the page also has the reset notice's live region, always rendered
// (story 1.11), so a bare status role matches more than one element.
const adminStatus = (page) => page.getByRole("status").and(page.locator(".projects-admin-status"));
const projectLink = (page, id) => projectsTable(page).locator(`a[href="${membersPath(id)}"]`);
const rowFor = (page, id) => projectsTable(page).getByRole("row").filter({ has: page.locator(`a[href="${membersPath(id)}"]`) });
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });

/** Every request the page sends to `path`, from now on, as "METHOD path". */
function watchRequests(page, path) {
  const seen = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === path) seen.push(`${request.method()} ${path}`); });
  return seen;
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Hides and shows the tab: the page's visibility read runs. */
async function reread(page) {
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
}

/** Marks the current document, so a reload is seen (the mark goes with the document). */
async function markDocument(page) {
  await page.evaluate(() => { window.__notReloaded = true; });
}

async function documentMarked(page) {
  return page.evaluate(() => window.__notReloaded === true);
}

/**
 * Starts watching, in the page, for a project link in the table that is not there yet: records
 * whether it already has focus when it appears (focus moved in a layout effect is seen, a passive
 * effect's is not).
 */
async function watchNewLinkFocus(page) {
  await page.evaluate(() => {
    const before = new Set(document.querySelectorAll(".projects-admin-table a"));
    window.__newLinkFocused = undefined;
    const observer = new MutationObserver(() => {
      const link = [...document.querySelectorAll(".projects-admin-table a")].find((element) => !before.has(element));
      if (!link) return;
      window.__newLinkFocused = document.activeElement === link;
      observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

/** SECOND's API, from a request context of its own; `dispose` when done. */
async function secondApi(playwright, origin) {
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
    async signOutEverywhere(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/sign-out`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "signing out everywhere through the API").toBe(200);
    },
    async addMember(projectId, email, role) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/project/members`, { headers, data: { accountId, projectId, memberId: id, role } });
      expect(reply.status(), "adding a member through the API").toBe(200);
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

/** Signs the browser in through the API as `person` and opens `path`. */
async function openAt(page, origin, person, path = PROJECTS_PATH) {
  await signInThroughApi(page.context(), origin, person);
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(person.name);
}

/** Checks the menu offers "Administration" exactly when `offered`. The menu is closed again. */
async function menuOffersAdministration(page, offered, message) {
  await menuButton(page).click();
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  await expect(administrationItem(page), message).toHaveCount(offered ? 1 : 0);
  await page.keyboard.press("Escape");
}

/** A project as the read answers it, for mocked replies. */
const mockedProject = (n, name) => ({
  id: `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`, name, createdAt: "2026-12-03T09:05:00.000Z", memberCount: n % 3,
  scope: { name: "Initial design", state: "in_progress" }, lastActivityAt: "2026-12-03T09:05:00.000Z",
});

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("List: the left-hand list holds Users then Projects; Projects opens /administration/projects, marked as the current page, and a reload keeps it; at a project's members address it is the current section (criterion 1; D-1; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "list", testInfo, "Lis List");
  const [project] = await secondServerProjects(playwright, origin, namesFor(["List"], testInfo));
  await openAt(page, origin, admin, USERS_PATH);
  // Story 1.14 (D-9) adds Activity after Projects; story 1.15 (D-14) adds Settings before Activity.
  await expect(leftList(page).getByRole("link")).toHaveText(["Users", "Projects", "Settings", "Activity"]);
  const projectsItem = leftList(page).getByRole("link", { name: "Projects", exact: true });
  const usersItem = leftList(page).getByRole("link", { name: "Users", exact: true });
  await expect(projectsItem).toHaveAttribute("href", PROJECTS_PATH);
  await expect(projectsItem).not.toHaveAttribute("aria-current", /.*/);
  // The page's own Users read is sent only at the Users and detail views (D-1; whole-story review, finding 4).
  const accountsReads = watchRequests(page, ACCOUNTS_PATH);
  await projectsItem.click();
  await expect(page).toHaveURL(`${origin}${PROJECTS_PATH}`);
  for (let pass = 0; pass < 2; pass += 1) {
    await expect(projectsHeading(page)).toBeVisible();
    await expect(page).toHaveTitle("Administration · Site Survey Design");
    await expect(projectsItem).toHaveAttribute("aria-current", "page");
    await expect(usersItem).not.toHaveAttribute("aria-current", /.*/);
    await expect(projectLink(page, project.id)).toBeVisible();
    // The Users table is not drawn, nor read, here (D-1).
    await expect(page.getByRole("table", { name: "People on this installation" })).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    expect(accountsReads, "no Users read at /administration/projects (D-1)").toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no sideways scroll of the page").toBe(true);
    if (pass === 0) {
      await expectAccessible(page);
      await page.reload();
      await expect(page).toHaveURL(`${origin}${PROJECTS_PATH}`);
    }
  }
  // The row's link opens the project's members address, where Projects is the current section.
  await projectLink(page, project.id).click();
  await expect(page).toHaveURL(`${origin}${membersPath(project.id)}`);
  await expect(projectsItem).toHaveAttribute("aria-current", "true");
  await expect(usersItem).not.toHaveAttribute("aria-current", /.*/);
  const back = page.getByRole("link", { name: "Back to Projects", exact: true });
  await expect(back).toHaveAttribute("href", PROJECTS_PATH);
  await expectAccessible(page);
  await back.click();
  await expect(page).toHaveURL(`${origin}${PROJECTS_PATH}`);
  await expect(projectsItem).toHaveAttribute("aria-current", "page");
});

test("Table: projects made through the API show their stored names, their member counts (2 members, 1 member, None) and their dates, under the caption (criterion 2; D-2; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "table", testInfo, "Tab Table");
  const [two, one, none] = await secondServerProjects(playwright, origin, namesFor(["Two", "One", "None"], testInfo));
  const first = await accountThroughApi(playwright, origin, { email: emailFor("tablemember1", testInfo), name: "Tam Member", role: "standard" });
  const second = await accountThroughApi(playwright, origin, { email: emailFor("tablemember2", testInfo), name: "Tom Member", role: "standard" });
  await asSecond(playwright, origin, async (api) => {
    await api.addMember(two.id, first.email, "editor");
    await api.addMember(two.id, second.email, "viewer");
    await api.addMember(one.id, first.email, "viewer");
  });
  await openAt(page, origin, admin);
  const table = projectsTable(page);
  await expect(table).toBeVisible();
  await expect(table.locator("caption")).toHaveText(CAPTION);
  await expect(table.locator("thead th")).toHaveText(["Name", "Work scope", "Members", "Last activity", "Created"]);
  for (const [project, members] of [[two, "2 members"], [one, "1 member"], [none, "None"]]) {
    const row = rowFor(page, project.id);
    await expect(row).toHaveCount(1);
    const cells = row.locator("th, td");
    await expect(cells.nth(0)).toHaveText(project.name);
    await expect(cells.nth(1)).toHaveText("Initial design · In progress");
    await expect(cells.nth(2)).toHaveText(members);
    await expect(cells.nth(3)).toHaveText(DATE_AND_TIME);
    await expect(cells.nth(4)).toHaveText(DATE);
    await expect(row.getByRole("link", { name: project.name, exact: true })).toHaveAttribute("href", membersPath(project.id));
  }
  await expect(page.getByText(EMPTY)).toHaveCount(0);
  await expect(page.getByText(CAPPED)).toHaveCount(0);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
});

test("Empty and Cap (mocked): no projects shows There are no projects yet.; a truncated read shows the truncation line; a project created beyond the cap sends focus to the status line (criterion 2; D-2, D-4)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "cap", testInfo, "Cap Capped");
  let answer = { projects: [], projectsTruncated: false };
  await page.route(pathIs(ALL_PROJECTS), (route) => route.fulfill(jsonReply(answer)));
  await openAt(page, origin, admin);
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible();
  await expect(projectsTable(page)).toHaveCount(0);
  await expect(page.getByText(CAPPED)).toHaveCount(0);
  await expect(createButton(page)).toBeVisible();

  const shown = [mockedProject(1, "Mocked Alpha"), mockedProject(2, "Mocked Beta")];
  answer = { projects: shown, projectsTruncated: true };
  await page.reload();
  await expect(projectsTable(page)).toBeVisible();
  await expect(page.getByText(CAPPED, { exact: true })).toBeVisible();
  await expect(page.getByText(EMPTY)).toHaveCount(0);
  for (const project of shown) await expect(projectLink(page, project.id)).toHaveText(project.name);
  await expectAccessible(page);

  // A real create whose project the (mocked) truncated read leaves out: focus goes to the status line.
  await createButton(page).click();
  const [name] = namesFor(["Beyond The Cap"], testInfo);
  await nameField(page).fill(name);
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH);
  await sendButton(page).click();
  const { project } = await (await reply).json();
  await expect(adminStatus(page)).toHaveText(CREATED);
  await expect(adminStatus(page)).toBeFocused();
  await expect(projectLink(page, project.id)).toHaveCount(0);
  await expect(nameField(page)).toHaveCount(0);
});

test("Read fails: a read answered 500 shows the failure text with Try again, which reads again and shows the table, focus on Projects (D-2; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "fails", testInfo, "Fae Fails");
  // The first read fails; the read after Try again answers one (mocked) project, so the table shows
  // whatever this server already holds.
  const shown = mockedProject(1, "Mocked After Retry");
  let failing = true;
  // The read after Try again is held until its loading line has been seen (whole-story review, finding 11).
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(pathIs(ALL_PROJECTS), async (route) => {
    if (failing) return route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500));
    await held;
    return route.fulfill(jsonReply({ projects: [shown], projectsTruncated: false }));
  });
  const reads = watchRequests(page, ALL_PROJECTS);
  await openAt(page, origin, admin);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toHaveText(`${LOAD_FAILED}Try again`);
  await expect(projectsTable(page)).toHaveCount(0);
  await expectAccessible(page);
  failing = false;
  const before = reads.length;
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".projects-admin-body")).toHaveText("Loading projects…");
  await expect(page.getByText("Loading projects…", { exact: true })).toBeVisible();
  release();
  await expect(projectsTable(page)).toBeVisible();
  await expect(projectLink(page, shown.id)).toHaveText(shown.name);
  await expect(projectsHeading(page)).toBeFocused();
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  expect(reads.length - before, "Try again read once more").toBe(1);
});

test("Create: a name and Create show Project created., the row without a reload with focus on its link as it appears; the projects list shows it too (criterion 2; D-4; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "create", testInfo, "Cre Create");
  await openAt(page, origin, admin);
  await expect(projectsTable(page).or(page.getByText(EMPTY, { exact: true }))).toBeVisible();
  await markDocument(page);
  await createButton(page).click();
  await expect(nameField(page)).toBeFocused();
  await expectAccessible(page, ".projects-form");
  const [name] = namesFor(["Created Here"], testInfo);
  await nameField(page).fill(`  ${name}  `);
  // The first work scope (story 2.1: E01-REQ-01, 04): filled in, refused when empty or of 81 characters.
  await expect(scopeField(page)).toHaveValue("Initial design");
  const creates = watchRequests(page, CREATE_PATH);
  for (const [value, reason] of [["", "Enter a name for the first work scope."], ["x".repeat(81), "Use 80 characters or fewer."]]) {
    await scopeField(page).fill(value);
    await sendButton(page).click();
    await expect(scopeField(page)).toHaveAccessibleDescription(new RegExp(`^${reason.replace(".", "\\.")}`));
    await expect(scopeField(page)).toBeFocused();
  }
  expect(creates, "nothing sent").toEqual([]);
  await scopeField(page).fill("Cable renewal");
  await watchNewLinkFocus(page);
  const reads = watchRequests(page, ALL_PROJECTS);
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH);
  const readsBefore = reads.length;
  await sendButton(page).click();
  const { project } = await (await reply).json();
  await expect(adminStatus(page)).toHaveText(CREATED);
  const link = projectLink(page, project.id);
  await expect(link).toHaveText(name);
  await expect(link).toBeFocused();
  expect(await page.evaluate(() => window.__newLinkFocused), "focus on the link as it appears").toBe(true);
  expect(reads.length, "the table read again after the create").toBeGreaterThan(readsBefore);
  const cells = rowFor(page, project.id).locator("th, td");
  await expect(cells.nth(1)).toHaveText("Cable renewal · In progress");
  await expect(cells.nth(2)).toHaveText("None");
  await expect(cells.nth(3)).toHaveText(DATE_AND_TIME);
  await expect(cells.nth(4)).toHaveText(DATE);
  const activity = await cells.nth(3).textContent();
  await expect(nameField(page)).toHaveCount(0);
  expect(await documentMarked(page), "no reload").toBe(true);
  await expectAccessible(page);
  // The projects list shows it too.
  await page.goto(`${origin}/projects`);
  const listed = page.locator(".projects-list li", { has: page.locator(`a[href="/projects/${project.id}"]`) });
  await expect(listed.getByRole("link")).toHaveText(name);
  // The same three values as in Administration (E01-REQ-05, 06).
  await expect(listed.locator(".projects-scope")).toHaveText("Cable renewal · In progress");
  await expect(listed.locator(".projects-activity")).toHaveText(`Last activity ${activity}`);
});

test("Create, read fails: after a create, a failing table read shows the new project from the create's reply in the table's order, focused, with Project created. and no failure line (D-2, D-4; whole-story review, finding 7)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "createreadfails", testInfo, "Crf Read Fails");
  // A project whose name sorts after the new one, so the table has a row the new one goes before.
  await secondServerProjects(playwright, origin, namesFor(["Read Fails Later Row"], testInfo));
  await openAt(page, origin, admin);
  await expect(projectsTable(page)).toBeVisible();
  await createButton(page).click();
  // A digit sorts before every letter.
  const name = `0 ${namesFor(["Shown From The Reply"], testInfo)[0]}`;
  await nameField(page).fill(name);
  let posted = false;
  page.on("response", (response) => {
    if (response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH) posted = true;
  });
  // Once the create has answered, the next table read fails.
  await page.route(pathIs(ALL_PROJECTS), (route) => (posted ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)) : route.fallback()));
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH);
  await sendButton(page).click();
  const { project } = await (await reply).json();
  await expect(adminStatus(page)).toHaveText(CREATED);
  const link = projectLink(page, project.id);
  await expect(link).toHaveText(name);
  await expect(link).toBeFocused();
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(nameField(page)).toHaveCount(0);
  // In the read's order (D-2), as the server sorts: by name, letter case ignored, accents not.
  const names = await projectsTable(page).locator("tbody th").allTextContents();
  const order = new Intl.Collator("en", { sensitivity: "accent" });
  const at = names.indexOf(name);
  const before = names.filter((other, index) => index !== at && order.compare(other, name) <= 0).length;
  expect(at, "the new row in the table's order, not appended last").toBe(before);
  expect(names.length, "rows after the new one").toBeGreaterThan(before + 1);
  await page.unroute(pathIs(ALL_PROJECTS));
});

test("Create, read fails, capped (mocked): with the table cut at the cap, a create whose read fails adds no row; focus goes to the status line with Project created. (D-4; whole-story review, finding 7)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "createreadfailscap", testInfo, "Crc Read Fails Capped");
  const shown = [mockedProject(1, "Mocked Alpha"), mockedProject(2, "Mocked Beta")];
  let posted = false;
  page.on("response", (response) => {
    if (response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH) posted = true;
  });
  // The table read answers a truncated table; once the create has answered, the next read fails.
  await page.route(pathIs(ALL_PROJECTS), (route) => route.fulfill(posted
    ? jsonReply({ error: { code: "internal_error", message: "x" } }, 500)
    : jsonReply({ projects: shown, projectsTruncated: true })));
  await openAt(page, origin, admin);
  await expect(page.getByText(CAPPED, { exact: true })).toBeVisible();
  await createButton(page).click();
  const [name] = namesFor(["Capped Read Fails"], testInfo);
  await nameField(page).fill(name);
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH);
  await sendButton(page).click();
  const { project } = await (await reply).json();
  await expect(adminStatus(page)).toHaveText(CREATED);
  await expect(adminStatus(page)).toBeFocused();
  await expect(projectLink(page, project.id)).toHaveCount(0);
  await expect(projectsTable(page).locator("tbody tr")).toHaveCount(shown.length);
  await expect(page.getByText(CAPPED, { exact: true })).toBeVisible();
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(nameField(page)).toHaveCount(0);
  await page.unroute(pathIs(ALL_PROJECTS));
});

/** A held request's release: `held` resolves once `release` is called. */
function gate() {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  return { held, release };
}

test("Create, first read failed: with the table never read, a create whose read fails shows the new project from the create's reply and keeps the failure line with Try again, which reads the table (D-4; pull request 24, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "createfirstfailed", testInfo, "Cff First Failed");
  // Every table read fails until the test lets them through.
  let failReads = true;
  await page.route(pathIs(ALL_PROJECTS), (route) => (failReads
    ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500))
    : route.fallback()));
  await openAt(page, origin, admin);
  await expect(page.getByRole("alert").filter({ hasText: LOAD_FAILED })).toBeVisible();
  await createButton(page).click();
  const [name] = namesFor(["First Read Failed"], testInfo);
  await nameField(page).fill(name);
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH);
  await sendButton(page).click();
  const { project } = await (await reply).json();
  await expect(adminStatus(page)).toHaveText(CREATED);
  await expect(projectLink(page, project.id)).toHaveText(name);
  await expect(projectsTable(page).locator("tbody tr")).toHaveCount(1);
  // The other projects were never read: the failure line stays, with Try again.
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toHaveText(`${LOAD_FAILED}Try again`);
  failReads = false;
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(projectLink(page, project.id)).toHaveText(name);
  await expect(projectsHeading(page)).toBeFocused();
  await page.unroute(pathIs(ALL_PROJECTS));
});

test("Create, read replaced: with the table failed, Try again pressed while a create's read is out replaces that read; when both fail, the new project is still shown from the create's reply (D-4; pull request 24, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "createreadreplaced", testInfo, "Crr Read Replaced");
  // Every table read fails; the one after the create is held until Try again has replaced it.
  let posted = false;
  let held = 0;
  const followUp = gate();
  page.on("response", (response) => {
    if (response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH) posted = true;
  });
  await page.route(pathIs(ALL_PROJECTS), async (route) => {
    if (posted && held === 0) {
      held += 1;
      await followUp.held;
    }
    try { await route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)); } catch { /* the page has moved on */ }
    return undefined;
  });
  await openAt(page, origin, admin);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await createButton(page).click();
  const [name] = namesFor(["Read Replaced"], testInfo);
  await nameField(page).fill(name);
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH);
  await sendButton(page).click();
  const { project } = await (await reply).json();
  await expect.poll(() => held, { message: "the read after the create is held" }).toBe(1);
  const reads = watchRequests(page, ALL_PROJECTS);
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => reads.length, { message: "Try again sent its read" }).toBe(1);
  await expect(page.getByRole("alert").filter({ hasText: LOAD_FAILED })).toBeVisible();
  followUp.release();
  await expect(adminStatus(page)).toHaveText(CREATED);
  await expect(projectLink(page, project.id)).toHaveText(name);
  await expect(page.getByRole("alert").filter({ hasText: LOAD_FAILED })).toHaveText(`${LOAD_FAILED}Try again`);
  await page.unroute(pathIs(ALL_PROJECTS));
});

test("Read signed out: a table read refused not_signed_in shows the session-ended dialog; one refused access_changed whose session read cannot be checked shows access_changed's own message in the failure line (D-1; story 1.9's D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "readsignedout", testInfo, "Rso Read Signed Out");
  // access_changed, with every session read failing: the refusal's own message.
  await page.route(pathIs(ALL_PROJECTS), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await openAt(page, origin, admin);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(pathIs(ALL_PROJECTS));
  await page.route(pathIs(ALL_PROJECTS), (route) => route.fulfill(jsonReply({ error: { code: "access_changed", message: ACCESS_CHANGED } }, 403)));
  let sessionReads = 0;
  await page.route(pathIs(SESSION_PATH), (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    sessionReads += 1;
    return route.abort("failed");
  });
  await failure.getByRole("button", { name: "Try again" }).click();
  const unchecked = page.getByRole("alert").filter({ hasText: ACCESS_CHANGED });
  await expect(unchecked).toHaveText(`${ACCESS_CHANGED}Try again`);
  expect(sessionReads, "the refusal brought a session read, which failed").toBeGreaterThan(0);
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(endedDialog(page)).toHaveCount(0);
  await page.unroute(pathIs(SESSION_PATH));
  await page.unroute(pathIs(ALL_PROJECTS));

  // not_signed_in, the session really ended: the session-ended dialog.
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  await unchecked.getByRole("button", { name: "Try again" }).click();
  await expect(endedDialog(page)).toBeVisible();
  // The section beneath the dialog (hidden from assistive technology, so found by its selector).
  await expect(page.locator(".administration-section h2")).toHaveText("Projects");
});

test("Create refused: an administrator demoted meanwhile is refused administrator_only; the form keeps the name and shows story 1.7's line, and the session is read (D-4; story 1.9's D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "refused", testInfo, "Ref Refused");
  await openAt(page, origin, admin);
  await createButton(page).click();
  const [name] = namesFor(["Refused"], testInfo);
  await nameField(page).fill(name);
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  const sessionReads = watchRequests(page, SESSION_PATH);
  const creates = watchRequests(page, CREATE_PATH);
  await sendButton(page).click();
  await expect(formAlert(page)).toHaveText(ADMIN_ONLY);
  await expect.poll(() => sessionReads.filter((entry) => entry.startsWith("GET")).length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await expect(nameField(page)).toHaveValue(name);
  await menuOffersAdministration(page, false, "the menu lost Administration");
  // The page stays as it is (story 1.10's D-17 latch); nothing was sent again.
  await expect(nameField(page)).toHaveValue(name);
  await expect(adminStatus(page)).toHaveText("");
  expect(creates.filter((entry) => entry.startsWith("POST")), "one refused create, not resent").toHaveLength(1);
});

test("Create, too many: a create refused project_create_wait says how long to wait in the form and keeps what was typed (mocked; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "toomany", testInfo, "Tom Toomany");
  const refused = { error: { code: "project_create_wait", message: "You have created many projects in a short time. Wait before creating another. Nothing was created.", retryAfterSeconds: 90 } };
  await page.route(pathIs(CREATE_PATH), (route) => (route.request().method() === "POST" ? route.fulfill(jsonReply(refused, 429)) : route.fallback()));
  await openAt(page, origin, admin);
  await createButton(page).click();
  const [name] = namesFor(["Too many"], testInfo);
  await nameField(page).fill(name);
  await sendButton(page).click();
  await expect(formAlert(page)).toHaveText("You have created many projects in a short time. Wait 1 minute 30 seconds before creating another. Nothing was created.");
  await expect(nameField(page)).toHaveValue(name);
  await expect(scopeField(page)).toHaveValue("Initial design");
  await expect(sendButton(page)).toBeEnabled();
  await expectAccessible(page, ".projects-form");
});

test("Create fallback: a create refused access_changed whose session read cannot be checked shows access_changed's own message in the form, not the session-ended dialog (deferred row I6; story 1.9's D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "fallback", testInfo, "Fal Fallback");
  await openAt(page, origin, admin);
  await createButton(page).click();
  const [name] = namesFor(["Fallback"], testInfo);
  await nameField(page).fill(name);
  await page.route(pathIs(CREATE_PATH), (route) => (route.request().method() === "POST"
    ? route.fulfill(jsonReply({ error: { code: "access_changed", message: ACCESS_CHANGED } }, 403))
    : route.fallback()));
  // Every session read fails from now on: the page cannot tell whether the session is live.
  let sessionReads = 0;
  await page.route(pathIs(SESSION_PATH), (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    sessionReads += 1;
    return route.abort("failed");
  });
  await sendButton(page).click();
  await expect(formAlert(page)).toHaveText(ACCESS_CHANGED);
  expect(sessionReads, "the refusal brought a session read, which failed").toBeGreaterThan(0);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(nameField(page)).toHaveValue(name);
  await page.unroute(pathIs(SESSION_PATH));
  await page.unroute(pathIs(CREATE_PATH));
});

test("Create no answer: a reply held past the limit shows story 1.7's no-answer line and reads the table again; the create is not resent, and its late success reads the table again, with no status (D-4)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "noanswer", testInfo, "Noa No Answer");
  await openAt(page, origin, admin);
  await expect(projectsTable(page).or(page.getByText(EMPTY, { exact: true }))).toBeVisible();
  await createButton(page).click();
  const [name] = namesFor(["Answered Late"], testInfo);
  await nameField(page).fill(name);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(pathIs(CREATE_PATH), async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    return route.continue();
  });
  const reads = watchRequests(page, ALL_PROJECTS);
  const creates = watchRequests(page, CREATE_PATH);
  await sendButton(page).click();
  await expect(formAlert(page)).toHaveText(NO_ANSWER, { timeout: 25_000 });
  await expect.poll(() => reads.length, { message: "the table read again" }).toBe(1);
  await expect(sendButton(page)).toBeEnabled();
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === CREATE_PATH);
  release();
  const { project } = await (await reply).json();
  await expect(projectLink(page, project.id)).toHaveText(name);
  expect(reads.length, "the late success reads the table again").toBe(2);
  expect(creates.filter((entry) => entry.startsWith("POST")), "never resent").toHaveLength(1);
  await expect(adminStatus(page)).toHaveText("");
  await page.unroute(pathIs(CREATE_PATH));
});

test("Demoted, Try again: a read answered administrator_only shows the standard user's text in place of the table and reads the session; promoted again, the table returns without a reload (D-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "demoted", testInfo, "Dem Demoted");
  // The first read fails, so the page offers Try again.
  await page.route(pathIs(ALL_PROJECTS), (route) => route.abort("failed"));
  await openAt(page, origin, admin);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(pathIs(ALL_PROJECTS));
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  const sessionReads = watchRequests(page, SESSION_PATH);
  await failure.getByRole("button", { name: "Try again" }).click();
  const section = projectsSection(page);
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect(section.getByRole("link", { name: "Go to Projects" })).toHaveAttribute("href", "/projects");
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(projectsTable(page)).toHaveCount(0);
  await expect(createButton(page)).toHaveCount(0);
  await expect.poll(() => sessionReads.filter((entry) => entry.startsWith("GET")).length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await menuOffersAdministration(page, false, "the menu lost Administration");
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await expect(projectsTable(page).or(section.getByText(EMPTY, { exact: true }))).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toHaveCount(0);
  await expect(createButton(page)).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Promoted before a stale refusal: a read sent before the session showed a standard user, answered administrator_only after the session showed the promotion, reads the table again once, and the table returns (D-1; pull request 24, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "promotedbefore", testInfo, "Pbr Promoted Before");
  // The first read fails, so the page offers Try again.
  await page.route(pathIs(ALL_PROJECTS), (route) => route.abort("failed"));
  await openAt(page, origin, admin);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(pathIs(ALL_PROJECTS));
  await markDocument(page);
  // Demoted, and the page has not read it yet: once it has, Try again is held (SCRUM-274).
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  // Try again's read is held; promoted meanwhile, and the session shows it; then the held read is
  // answered administrator_only, as it was sent before the promotion.
  const stale = gate();
  let held = 0;
  await page.route(pathIs(ALL_PROJECTS), async (route) => {
    if (held > 0) return route.fallback();
    held += 1;
    await stale.held;
    return route.fulfill(jsonReply({ error: { code: "administrator_only", message: ADMIN_ONLY } }, 403));
  });
  const reads = watchRequests(page, ALL_PROJECTS);
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => held, { message: "Try again's read is held" }).toBe(1);
  // The session now shows a standard user; the page stays (story 1.10's D-17).
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows a standard user");
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await menuOffersAdministration(page, true, "the session shows the promotion");
  stale.release();
  const section = projectsSection(page);
  await expect(projectsTable(page).or(section.getByText(EMPTY, { exact: true }))).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toHaveCount(0);
  await expect(createButton(page)).toBeVisible();
  expect(reads, "Try again's read, then one more").toEqual([`GET ${ALL_PROJECTS}`, `GET ${ALL_PROJECTS}`]);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await page.unroute(pathIs(ALL_PROJECTS));
});

test("Promoted before a refusal, refused again (mocked): when the read after a stale administrator_only is refused administrator_only too, the standard user's text stays and no further read is sent (D-1; pull request 24, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "refusedagain", testInfo, "Rag Refused Again");
  await page.route(pathIs(ALL_PROJECTS), (route) => route.abort("failed"));
  await openAt(page, origin, admin);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(pathIs(ALL_PROJECTS));
  // Demoted, and the page has not read it yet: once it has, Try again is held (SCRUM-274).
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  // Every read from now on is answered administrator_only; the first is held until the session
  // shows the promotion.
  const stale = gate();
  let held = 0;
  await page.route(pathIs(ALL_PROJECTS), async (route) => {
    held += 1;
    if (held === 1) await stale.held;
    return route.fulfill(jsonReply({ error: { code: "administrator_only", message: ADMIN_ONLY } }, 403));
  });
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => held, { message: "Try again's read is held" }).toBe(1);
  // The session now shows a standard user; the page stays (story 1.10's D-17).
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows a standard user");
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await menuOffersAdministration(page, true, "the session shows the promotion");
  stale.release();
  const section = projectsSection(page);
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect.poll(() => held, { message: "one more read after the stale refusal" }).toBe(2);
  // A loop of reads would have sent more by now.
  await page.waitForTimeout(1_500);
  expect(held, "no further read").toBe(2);
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await page.unroute(pathIs(ALL_PROJECTS));
});

test("Dialog closes: after the session ends under the table (seen by a refused create), signing in again as the same account in the session-ended dialog reads the table again (D-1; story 1.6's E11)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "dialog", testInfo, "Dia Dialog");
  await openAt(page, origin, admin);
  await expect(projectsTable(page).or(page.getByText(EMPTY, { exact: true }))).toBeVisible();
  await markDocument(page);
  await createButton(page).click();
  const [name] = namesFor(["After The Session"], testInfo);
  await nameField(page).fill(name);
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  const reads = watchRequests(page, ALL_PROJECTS);
  const creates = watchRequests(page, CREATE_PATH);
  const accountsReads = watchRequests(page, ACCOUNTS_PATH);
  // The page learns of it from its next request: a create refused not_signed_in (story 1.6's E1).
  await sendButton(page).click();
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  // The table is still there, beneath the dialog (hidden from assistive technology, so found by its selector).
  await expect(page.locator(".administration-section h2")).toHaveText("Projects");
  expect(reads, "no read while the session is ended").toEqual([]);
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => reads.length, { message: "the table read again after the dialog's sign-in" }).toBe(1);
  await expect(projectsTable(page).or(page.getByText(EMPTY, { exact: true }))).toBeVisible();
  // The form is as it was, and the refused create was not sent again.
  await expect(nameField(page)).toHaveValue(name);
  expect(creates.filter((entry) => entry.startsWith("POST")), "one refused create, not resent").toHaveLength(1);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await page.waitForLoadState("networkidle");
  expect(accountsReads, "no Users read at /administration/projects when the dialog closes (D-1; whole-story review, finding 4)").toEqual([]);
});

test("Not a UUID: /administration/projects/abc and an upper-case identifier are replaced by /administration/projects, with no request for them (D-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "notuuid", testInfo, "Nou Not UUID");
  const sent = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/api/")) sent.push(request.url()); });
  await signInThroughApi(page.context(), origin, admin);
  const upper = "0B6F8F1E-3C4D-4E5F-8A9B-0C1D2E3F4A5B";
  for (const segment of ["abc", upper]) {
    await page.goto(`${origin}${PROJECTS_PATH}/${segment}`);
    await expect(page, segment).toHaveURL(`${origin}${PROJECTS_PATH}`);
    await expect(projectsHeading(page)).toBeVisible();
    await expect(leftList(page).getByRole("link", { name: "Projects", exact: true })).toHaveAttribute("aria-current", "page");
  }
  await page.waitForLoadState("networkidle");
  expect(sent.filter((url) => url.includes("abc") || url.toLowerCase().includes(upper.toLowerCase())), "no request names the segment").toEqual([]);
});

test("Create cancelled: Cancel closes the form and returns focus to Create project, by script (D-4)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "cancel", testInfo, "Can Cancel");
  await openAt(page, origin, admin);
  const creates = watchRequests(page, CREATE_PATH);
  await createButton(page).click();
  await nameField(page).fill("Never Sent");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(nameField(page)).toHaveCount(0);
  await expect(createButton(page)).toBeFocused();
  expect(creates, "nothing sent").toEqual([]);
});

test("Styled on load: a load straight into /administration/projects draws the opened form with the projects list's styles (D-4; review A5)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "styled", testInfo, "Sty Styled");
  await openAt(page, origin, admin);
  await page.reload();
  await createButton(page).click();
  await expect(page.locator(".projects-form")).toHaveCSS("border-top-color", "rgb(217, 224, 219)");
  await expect(nameField(page)).toHaveCSS("border-top-left-radius", "8px");
  await expect(nameField(page)).toHaveCSS("font-size", "16px");
  await expect(sendButton(page)).toHaveCSS("background-color", "rgb(0, 126, 115)");
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toHaveCSS("border-top-color", "rgb(0, 126, 115)");
});

test("Shared stylesheet retry: the create form's own stylesheet (CreateProjectForm-*.css) failing once to load is asked for again, and the opened form is styled (story 1.12, whole-story review, finding 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "sharedcss", testInfo, "Shc Shared Stylesheet");
  await signInThroughApi(page.context(), origin, admin);
  // Routing turns the browser's cache off, so the load asks the server for the stylesheet.
  let failed = 0;
  const stylesheet = (url) => /\/assets\/CreateProjectForm-[^/]*\.css$/.test(new URL(url).pathname);
  await page.route(stylesheet, (route) => {
    if (failed > 0) return route.fallback();
    failed += 1;
    return route.abort("failed");
  });
  await page.goto(`${origin}${PROJECTS_PATH}`);
  await expect(projectsHeading(page)).toBeVisible();
  expect(failed, "the first request for the form's stylesheet failed").toBe(1);
  await createButton(page).click();
  await expect(page.locator(".projects-form")).toHaveCSS("border-top-color", "rgb(217, 224, 219)");
  await expect(nameField(page)).toHaveCSS("border-top-left-radius", "8px");
  await expect(nameField(page)).toHaveCSS("font-size", "16px");
  await expect(sendButton(page)).toHaveCSS("background-color", "rgb(0, 126, 115)");
  await page.unroute(stylesheet);
});

test("Standard user: an Editor of a project at /administration/projects and at the project's members address sees the standard user's text and Go to Projects, and no request goes to /api/v1/projects/all (supporting 5; D-14; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const [project] = await secondServerProjects(playwright, origin, namesFor(["Edited"], testInfo));
  const editor = await accountThroughApi(playwright, origin, { email: emailFor("editor", testInfo), name: "Eda Editor", role: "standard" });
  await asSecond(playwright, origin, (api) => api.addMember(project.id, editor.email, "editor"));
  const reads = watchRequests(page, ALL_PROJECTS);
  const administrationReads = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/v1/accounts") || pathname.startsWith("/api/v1/project/members")) administrationReads.push(pathname);
  });
  await openAt(page, origin, editor, "/projects");
  await expect(page.locator(`.projects-list a[href="/projects/${project.id}"]`)).toBeVisible();
  for (const path of [PROJECTS_PATH, membersPath(project.id)]) {
    await page.goto(`${origin}${path}`);
    await expect(page.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to Projects" })).toHaveAttribute("href", "/projects");
    await expect(leftList(page)).toHaveCount(0);
    await expect(projectsTable(page)).toHaveCount(0);
    await expect(createButton(page)).toHaveCount(0);
    await expect(page).toHaveURL(`${origin}${path}`);
    await expect(page).toHaveTitle("Administration · Site Survey Design");
    await expectAccessible(page);
  }
  await page.waitForLoadState("networkidle");
  expect(reads, "no request to /api/v1/projects/all").toEqual([]);
  expect(administrationReads, "no other Administration request").toEqual([]);
});

test("Odd address: /administration/projects/ and a multi-segment project address are replaced by /administration/users (D-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "odd", testInfo, "Odi Odd");
  await signInThroughApi(page.context(), origin, admin);
  for (const odd of [`${PROJECTS_PATH}/`, `${PROJECTS_PATH}/a/b`]) {
    await page.goto(`${origin}${odd}`);
    await expect(page, odd).toHaveURL(`${origin}${USERS_PATH}`);
    await expect(page.getByRole("table", { name: "People on this installation" })).toBeVisible();
  }
});

test("Guard: a reply arriving while My account is open moves no focus; the dialog keeps it (deferred row I7)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "guard", testInfo, "Gua Guard");
  await page.route(pathIs(ALL_PROJECTS), (route) => route.abort("failed"));
  await openAt(page, origin, admin);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(pathIs(ALL_PROJECTS));
  // The read after Try again is held until My account is open.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let answered = false;
  await page.route(pathIs(ALL_PROJECTS), async (route) => {
    await held;
    answered = true;
    return route.continue();
  });
  await failure.getByRole("button", { name: "Try again" }).click();
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
  const myAccount = page.getByRole("dialog", { name: "My account" });
  await expect(myAccount).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), { message: "focus in My account" }).toBe(true);
  release();
  await expect.poll(() => answered, { message: "the held read answered" }).toBe(true);
  // The reply is drawn beneath the dialog (hidden from assistive technology, so found by its selector).
  await expect(page.locator(".projects-admin-body")).not.toContainText("Loading projects…");
  await expect(page.locator(".projects-admin-body")).not.toContainText(LOAD_FAILED);
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), "focus stays in My account").toBe(true);
  expect(await page.evaluate(() => document.activeElement?.tagName === "H2" && document.activeElement.textContent === "Projects"), "not on the Projects heading").toBe(false);
  await page.unroute(pathIs(ALL_PROJECTS));
});
