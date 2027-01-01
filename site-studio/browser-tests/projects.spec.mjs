import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, answerPrototypeProject, setUpSecondServer } from "./project-test-helpers.mjs";
import { SIGN_IN_ADMIN, completeSetupThroughApi, emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// The projects list page (story 1.7, spec 3; criteria 1, 2, 5, 7, 9 and 12, supporting 11; D-5,
// D-6, D-7, D-9, D-11, D-12) against the real built Worker. Real projects are made only on each
// project's second sign-in server (D-11), through the page or the API, as SECOND, its one
// administrator (project-test-helpers.mjs, which signin.spec.mjs shares). The first sign-in server
// never holds a project: counts that depend on the list's size (none, one, two) are answered there
// by `page.route` on `GET /api/v1/projects`, and the file ends by checking its list is still empty.
// Every password here is made up for the test; none is printed.

// Serial, as each server holds one installation; the no-answer row waits out the 15-second limit.
test.describe.configure({ mode: "serial", timeout: 90_000 });

const APP = { "x-site-survey-design": "1" };
const PROJECTS_PATH = "/api/v1/projects";
const SESSION_PATH = "/api/v1/session";
const PASSWORD = "a projects tester's long passphrase";
const NOTICE = "This build does not save drawings: import them again after you reload the page. If you leave the page while it says Saving, Unsaved or Conflict, those edits are lost. Do not use it for real project data.";
const STANDARD_EMPTY = "You have not been added to a project yet. Ask an administrator.";
const ADMIN_EMPTY = "There are no projects yet.";
const LOAD_FAILED = "The projects could not be loaded. Check the connection and try again.";
const NO_ANSWER = "The project may have been created. Check the list before trying again.";
const CAPPED = "Only the first 2,000 projects, by name, are shown.";
const SCOPE_HINT = "1 to 80 characters. You can add later scopes when this one is closed.";
const ACTIVITY_LINE = /^Last activity \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/;
const CREATED_LINE = /^Created \d{1,2} [A-Z][a-z]+ \d{4}$/;
const ONE = { id: "11111111-1111-4111-8111-111111111111", name: "The Only Project", createdAt: "2026-11-30T09:00:00.000Z", role: "editor", scope: { name: "Initial design", state: "in_progress" }, lastActivityAt: "2026-11-30T09:00:00.000Z" };
const TWO = [ONE, { ...ONE, id: "22222222-2222-4222-8222-222222222222", name: "The Other Project", createdAt: "2026-11-30T10:00:00.000Z" }];

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "projects");
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
// One matcher per path, so `page.unroute(isPath(path))` removes the route `page.route(isPath(path))`
// added: Playwright matches a function by identity.
const matchers = new Map();
const isPath = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};
const projectLink = (page, id) => page.locator(`a[href="/projects/${id}"]`);
const projectsHeading = (page) => page.getByRole("heading", { name: "Projects", exact: true, level: 1 });
const createButton = (page) => page.getByRole("button", { name: "Create project" });
const nameField = (page) => page.getByLabel("Project name");
const scopeField = (page) => page.getByLabel("First work scope");
const projectRow = (page, id) => page.locator(".projects-list li", { has: projectLink(page, id) });
// The projects page's own status line: the page also has the reset notice's live region, always
// rendered (story 1.11), so a bare status role matches two elements.
const projectsStatus = (page) => page.getByRole("status").and(page.locator(".projects-status"));
const signInHeading = (page, installationName) => page.getByRole("heading", { name: `Sign in to ${installationName}` });

/** Answers every `GET /api/v1/projects` with `projects` (none, one, two); anything else goes to the server. */
async function answerList(page, projects, { canCreate = true, projectsTruncated = false } = {}) {
  await page.unroute(isPath(PROJECTS_PATH)).catch(() => {});
  await page.route(isPath(PROJECTS_PATH), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ canCreate, projects, projectsTruncated }))
    : route.fallback()));
}

/** Counts the requests the page sends with `method` to `path` from now on. */
function countRequests(page, method, path) {
  let count = 0;
  page.on("request", (request) => { if (request.method() === method && new URL(request.url()).pathname === path) count += 1; });
  return () => count;
}

/** Signs the browser context in through the API (its cookies are the page's). */
async function signInContext(context, origin, who) {
  const reply = await context.request.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: who.email, password: who.password } });
  expect(reply.status(), "the sign-in through the API").toBe(200);
}

/** Signs in on the full sign-in page at `path` (the browser signed out). */
async function signInOnPage(page, origin, who, installationName, path = "/") {
  await page.goto(`${origin}${path}`);
  await expect(signInHeading(page, installationName)).toBeVisible();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Makes projects named `names` on `origin` as SECOND through the API, from a separate request context; answers `{ id, name }` each. */
async function projectsThroughApi(playwright, origin, names) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInContext({ request: api }, origin, SECOND);
    const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
    const made = [];
    for (const name of names) {
      const reply = await api.post(`${origin}${PROJECTS_PATH}`, { headers: { origin, ...APP }, data: { accountId, name, scopeName: "Initial design" } });
      expect(reply.status(), "a create through the API").toBe(200);
      made.push((await reply.json()).project);
    }
    return made;
  } finally {
    await api.dispose();
  }
}

/** Makes a standard account on `origin` through an invitation from SECOND, as invitation.spec.mjs does; answers `{ email, name, password }`. */
async function standardThroughApi(playwright, origin, { email, name }) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    await signInContext({ request: admin }, origin, SECOND);
    // The invite is bound to the page's account (story 1.10, D-6): the session read names it.
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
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
  } finally {
    await person.dispose();
  }
  return { email, name, password: PASSWORD };
}

/** Ends the browser's session through the API from a separate request context; the browser keeps its cookie. */
async function endSessionThroughApi(playwright, context, origin) {
  const session = (await context.cookies()).find((cookie) => /^__Host-ssd-[0-9a-f]{32}$/.test(cookie.name));
  expect(session, "the browser holds a session cookie").toBeTruthy();
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/session/sign-out`, {
      headers: { origin, ...APP, cookie: `${session.name}=${session.value}` },
      data: {},
    });
    expect(reply.status()).toBe(200);
  } finally {
    await api.dispose();
  }
}

/** The testing-only notice (D-12): a note labelled "Testing only", with its text. */
async function expectNotice(page) {
  const notice = page.getByRole("note", { name: "Testing only" });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText(NOTICE);
  await expect(notice.locator("svg")).toHaveCount(1);
}

async function expectNoSidewaysScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/**
 * Starts watching, in the page, for a project link that is not there yet: records whether it already
 * has focus when it appears (focus moved in a layout effect is seen, a passive effect's is not).
 */
async function watchNewLinkFocus(page) {
  await page.evaluate(() => {
    const before = new Set(document.querySelectorAll(".projects-list a"));
    window.__newLinkFocused = undefined;
    const observer = new MutationObserver(() => {
      const link = [...document.querySelectorAll(".projects-list a")].find((element) => !before.has(element));
      if (!link) return;
      window.__newLinkFocused = document.activeElement === link;
      observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

test.beforeEach(async ({ request }, testInfo) => {
  const [first, second] = servers(testInfo);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

// The first sign-in server, with the list read answered by the test.

test("Land, one (mocked): signing in at / and a signed-in load of / open the one project, the address replaced so Back does not return to / (criterion 7)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await answerList(page, [ONE]);
  await answerPrototypeProject(page, ONE);
  // An address before the sign-in page, for Back to return to.
  const before = `${first.origin}/api/v1/setup/state`;
  await page.goto(before);
  await signInOnPage(page, first.origin, SIGN_IN_ADMIN, SIGN_IN_ADMIN.installationName);
  await expect(page).toHaveURL(`${first.origin}/projects/${ONE.id}`);
  await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
  await page.goBack();
  await expect(page).toHaveURL(before);
  // A signed-in load of /.
  await page.goto(`${first.origin}/projects/${ONE.id}`);
  await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
  await page.goto(`${first.origin}/`);
  await expect(page).toHaveURL(`${first.origin}/projects/${ONE.id}`);
  await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
  await page.goBack();
  await expect(page).toHaveURL(`${first.origin}/projects/${ONE.id}`);
  await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
  // /index.html is the same landing.
  await page.goto(`${first.origin}/index.html`);
  await expect(page).toHaveURL(`${first.origin}/projects/${ONE.id}`);
});

test("List address, one (mocked): a signed-in load of /projects or /projects/ shows the list with its one project and does not redirect (D-5, criterion 8)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, [ONE]);
  for (const path of ["/projects", "/projects/"]) {
    await page.goto(`${first.origin}${path}`);
    await expect(projectLink(page, ONE.id), path).toHaveText(ONE.name);
    await expect(page).toHaveURL(`${first.origin}/projects`);
    await expect(page).toHaveTitle("Projects · Site Survey Design");
  }
});

test("Other path: a signed-in load of any other address shows the list at /projects; zero or two projects at / land on the list (D-6)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, TWO);
  await page.goto(`${first.origin}/somewhere/else?x=1`);
  await expect(page).toHaveURL(`${first.origin}/projects`);
  await expect(projectsHeading(page)).toBeVisible();
  await expect(projectLink(page, TWO[0].id)).toBeVisible();
  await expect(projectLink(page, TWO[1].id)).toBeVisible();
  await page.goto(`${first.origin}/`);
  await expect(page).toHaveURL(`${first.origin}/projects`);
  await expect(projectLink(page, TWO[1].id)).toBeVisible();
  await answerList(page, []);
  await page.goto(`${first.origin}/`);
  await expect(page).toHaveURL(`${first.origin}/projects`);
  await expect(page.getByText(ADMIN_EMPTY)).toBeVisible();
});

test("Sign-in elsewhere: signing in at another address, /projects included, with one project (mocked) opens the project (D-5)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await answerList(page, [ONE]);
  await answerPrototypeProject(page, ONE);
  for (const path of ["/somewhere", "/projects"]) {
    await page.context().clearCookies();
    await signInOnPage(page, first.origin, SIGN_IN_ADMIN, SIGN_IN_ADMIN.installationName, path);
    await expect(page, path).toHaveURL(`${first.origin}/projects/${ONE.id}`);
    await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
  }
});

test("Retry read: Sign-in cannot be checked's Try again at /projects shows the list with one project (mocked), no redirect; at / it opens the project (D-5)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, [ONE]);
  await answerPrototypeProject(page, ONE);
  const cannotCheck = page.getByRole("heading", { name: "Sign-in cannot be checked" });
  for (const [path, landsAt] of [["/projects", "/projects"], ["/", `/projects/${ONE.id}`]]) {
    await page.route(isPath(SESSION_PATH), (route) => route.fulfill({ status: 500, body: "" }));
    await page.goto(`${first.origin}${path}`);
    await expect(cannotCheck, path).toBeVisible();
    await page.unroute(isPath(SESSION_PATH));
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page, path).toHaveURL(`${first.origin}${landsAt}`);
    if (path === "/projects") await expect(projectLink(page, ONE.id)).toBeVisible();
    else await expect(page.locator(".studio-label")).toHaveText("Site Survey Design");
  }
});

test("Admin, none (mocked): There are no projects yet., Create project and the notice (D-7, criterion 12; axe)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  await page.goto(`${first.origin}/projects`);
  await expect(page.getByText(ADMIN_EMPTY)).toBeVisible();
  await expect(createButton(page)).toBeVisible();
  await expect(page.getByText(STANDARD_EMPTY)).toHaveCount(0);
  await expectNotice(page);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
});

test("Load fails: a list read answering 500 shows the failure line with Try again, which recovers (axe)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.route(isPath(PROJECTS_PATH), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await page.goto(`${first.origin}/`);
  // A landing whose read failed leaves /projects (D-5).
  await expect(page).toHaveURL(`${first.origin}/projects`);
  await expect(page.getByRole("alert")).toContainText(LOAD_FAILED);
  await expect(createButton(page)).toHaveCount(0);
  await expectNotice(page);
  await expectAccessible(page);
  // Its Try again never redirects, even with one project.
  await answerList(page, [ONE]);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(projectLink(page, ONE.id)).toBeVisible();
  await expect(page).toHaveURL(`${first.origin}/projects`);
  await expect(projectsHeading(page)).toBeFocused();
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
});

test("Session ends, Dialog return: a list read refused not_signed_in after the session ended shows the session-ended dialog over the inert list; signing in again as the same account reads the list again (story 1.6's E1, E6)", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.route(isPath(PROJECTS_PATH), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await page.goto(`${first.origin}/projects`);
  await expect(page.getByText(LOAD_FAILED)).toBeVisible();
  await page.unroute(isPath(PROJECTS_PATH));
  await endSessionThroughApi(playwright, page.context(), first.origin);
  const reads = countRequests(page, "GET", PROJECTS_PATH);
  await page.getByRole("button", { name: "Try again" }).click();
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  expect(reads(), "the refused list read").toBe(1);
  await expect(page.locator("#root")).toHaveAttribute("inert", "");
  await expect(page.locator("#root")).toHaveAttribute("aria-hidden", "true");
  // The list is still there, beneath the dialog (hidden from assistive technology, so found by its selector).
  await expect(page.locator(".projects-main h1")).toHaveText("Projects");
  await expectAccessible(page);
  await dialog.getByLabel("Email").fill(SIGN_IN_ADMIN.email);
  await dialog.getByLabel("Password").fill(SIGN_IN_ADMIN.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  // The first server's list is empty, and its administrator may create.
  await expect(page.getByText(ADMIN_EMPTY)).toBeVisible();
  await expect(createButton(page)).toBeVisible();
  expect(reads(), "the list read again after the dialog's sign-in").toBe(2);
  await expect(page).toHaveURL(`${first.origin}/projects`);
});

test("Menu: the account menu holds Projects first, a link to /projects marked as the current page on the list, then, for an administrator, Administration (story 1.10, D-1), then My account (axe)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  await page.goto(`${first.origin}/projects`);
  await page.locator(".account-trigger").click();
  const panel = page.getByRole("group", { name: "Account" });
  await expect(panel).toBeVisible();
  const items = panel.locator("a, button");
  await expect(items.nth(0)).toHaveText("Projects");
  await expect(items.nth(1)).toHaveText("Administration");
  await expect(items.nth(2)).toHaveText("My account");
  const link = panel.getByRole("link", { name: "Projects" });
  await expect(link).toHaveAttribute("href", "/projects");
  await expect(link).toHaveAttribute("aria-current", "page");
  await expectAccessible(page, ".account-menu");
  await link.click();
  await expect(page).toHaveURL(`${first.origin}/projects`);
  await expect(projectsHeading(page)).toBeVisible();
});

test("Review link: at /projects a well-formed #review= link opens the review page and a malformed one its error, as before (D-6)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  const reviewHeading = page.getByRole("heading", { name: /^(Review unavailable|Opening revision review)$/ });
  await page.goto(`${first.origin}/projects#review=${"a".repeat(32)}.${"b".repeat(64)}`);
  await expect(reviewHeading).toBeVisible();
  await expect(projectsHeading(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/projects#review=/);
  await page.goto(`${first.origin}/projects#review=x`);
  await expect(page.getByRole("heading", { name: "Invalid review link" })).toBeVisible();
  await expect(projectsHeading(page)).toHaveCount(0);
});

test("Chunk retry: the list page's code or stylesheet failing once to load is asked for again, and the list shows, styled (orchestrator ruling of 2026-11-30)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  for (const kind of ["js", "css"]) {
    // Routing turns the browser's cache off, so each load asks the server for the chunk.
    let failed = 0;
    const chunk = (url) => new RegExp(`/assets/ProjectsPage-[^/]*\\.${kind}$`).test(new URL(url).pathname);
    await page.route(chunk, (route) => {
      if (failed > 0) return route.fallback();
      failed += 1;
      return route.abort("failed");
    });
    await page.goto(`${first.origin}/projects`);
    await expect(projectsHeading(page), kind).toBeVisible();
    expect(failed, `the first ${kind} request failed`).toBe(1);
    await expect(page.getByText("The projects page could not be loaded")).toHaveCount(0);
    await expect(page.getByRole("note", { name: "Testing only" }), `${kind}: styled`).toHaveCSS("border-top-color", "rgb(138, 90, 0)");
    await page.unroute(chunk);
  }
});

test("Shared stylesheet retry: the create form's own stylesheet (CreateProjectForm-*.css) failing once to load is asked for again, and the opened form is styled (story 1.12, whole-story review, finding 1)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  // Routing turns the browser's cache off, so the load asks the server for the stylesheet.
  let failed = 0;
  const stylesheet = (url) => /\/assets\/CreateProjectForm-[^/]*\.css$/.test(new URL(url).pathname);
  await page.route(stylesheet, (route) => {
    if (failed > 0) return route.fallback();
    failed += 1;
    return route.abort("failed");
  });
  await page.goto(`${first.origin}/projects`);
  await expect(projectsHeading(page)).toBeVisible();
  expect(failed, "the first request for the form's stylesheet failed").toBe(1);
  await createButton(page).click();
  await expect(page.locator(".projects-form")).toHaveCSS("border-top-color", "rgb(217, 224, 219)");
  await expect(nameField(page)).toHaveCSS("border-top-left-radius", "8px");
  await expect(nameField(page)).toHaveCSS("font-size", "16px");
  await expect(page.getByRole("button", { name: "Create", exact: true })).toHaveCSS("background-color", "rgb(0, 126, 115)");
  await page.unroute(stylesheet);
});

test("Shared stylesheet fails twice: the create form's own stylesheet (CreateProjectForm-*.css) failing to load on the page's load and again on its retry fails the page, which shows its load failure rather than opening unstyled (pull request 24, review round 1)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  // Routing turns the browser's cache off, so each load asks the server for the stylesheet.
  let failed = 0;
  const stylesheet = (url) => /\/assets\/CreateProjectForm-[^/]*\.css$/.test(new URL(url).pathname);
  await page.route(stylesheet, (route) => {
    failed += 1;
    return route.abort("failed");
  });
  await page.goto(`${first.origin}/projects`);
  await expect(page.getByRole("heading", { name: "The projects page could not be loaded" })).toBeVisible();
  expect(failed, "the page's load and its one retry each asked for the form's stylesheet").toBe(2);
  await expect(projectsHeading(page)).toHaveCount(0);
  await expect(createButton(page)).toHaveCount(0);
  await page.unroute(stylesheet);
});

test("Create, bad: an empty name and one of 121 characters are refused by the field and not sent (supporting 11; axe)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  const creates = countRequests(page, "POST", PROJECTS_PATH);
  await page.goto(`${first.origin}/projects`);
  await createButton(page).click();
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveCSS("font-size", "16px");
  await expect(nameField(page)).toHaveAccessibleDescription("1 to 120 characters. Two projects can have the same name.");
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page, ".projects-form");
  await nameField(page).fill("   ");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(nameField(page)).toHaveAccessibleDescription(/^Enter a project name\./);
  await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(nameField(page)).toBeFocused();
  await nameField(page).fill("x".repeat(121));
  await nameField(page).press("Enter");
  await expect(nameField(page)).toHaveAccessibleDescription(/^Use at most 120 characters\./);
  await expectAccessible(page, ".projects-form");
  expect(creates(), "nothing sent").toBe(0);
  // Cancel closes the form; focus goes back to Create project.
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(nameField(page)).toHaveCount(0);
  await expect(createButton(page)).toBeFocused();
});

test("Create, too many: a create refused project_create_wait says how long to wait and keeps what was typed (mocked; axe)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  const refused = { error: { code: "project_create_wait", message: "You have created many projects in a short time. Wait before creating another. Nothing was created.", retryAfterSeconds: 3300 } };
  await page.route(isPath(PROJECTS_PATH), (route) => (route.request().method() === "POST" ? route.fulfill(jsonReply(refused, 429)) : route.fallback()));
  await page.goto(`${first.origin}/projects`);
  await createButton(page).click();
  await nameField(page).fill("One More Project");
  await scopeField(page).fill("Phase one");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.locator(".projects-form").getByRole("alert")).toHaveText("You have created many projects in a short time. Wait 55 minutes before creating another. Nothing was created.");
  await expect(nameField(page)).toHaveValue("One More Project");
  await expect(scopeField(page)).toHaveValue("Phase one");
  await expect(page.getByRole("button", { name: "Create", exact: true })).toBeEnabled();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page, ".projects-form");
});

test("Create, first work scope: filled in with Initial design; an empty name and one of 81 characters are refused by the field and not sent; a refusal naming scopeName is shown by it (story 2.1: E01-REQ-01, 04; axe)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  const creates = countRequests(page, "POST", PROJECTS_PATH);
  await page.goto(`${first.origin}/projects`);
  await createButton(page).click();
  await expect(scopeField(page)).toHaveValue("Initial design");
  await expect(scopeField(page)).toHaveAccessibleDescription(SCOPE_HINT);
  await expect(scopeField(page)).toHaveCSS("font-size", "16px");
  await nameField(page).fill("Scoped Project");
  const send = page.getByRole("button", { name: "Create", exact: true });
  await scopeField(page).fill("   ");
  await send.click();
  await expect(scopeField(page)).toHaveAccessibleDescription(`Enter a name for the first work scope. ${SCOPE_HINT}`);
  await expect(scopeField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(scopeField(page)).toBeFocused();
  await expect(nameField(page)).not.toHaveAttribute("aria-invalid", /.*/);
  await expectAccessible(page, ".projects-form");
  await scopeField(page).fill("x".repeat(81));
  await expect(scopeField(page)).not.toHaveAttribute("aria-invalid", /.*/);
  await scopeField(page).press("Enter");
  await expect(scopeField(page)).toHaveAccessibleDescription(`Use 80 characters or fewer. ${SCOPE_HINT}`);
  // Both wrong: each shows its own reason, and focus goes to the first.
  await nameField(page).fill("");
  await send.click();
  await expect(nameField(page)).toHaveAccessibleDescription(/^Enter a project name\./);
  await expect(nameField(page)).toBeFocused();
  await expect(scopeField(page)).toHaveAttribute("aria-invalid", "true");
  expect(creates(), "nothing sent").toBe(0);

  // The server's own refusal, with both names as typed kept.
  await nameField(page).fill("Scoped Project");
  await scopeField(page).fill("Refused By The Server");
  await page.route(isPath(PROJECTS_PATH), (route) => (route.request().method() === "POST"
    ? route.fulfill(jsonReply({ error: { code: "invalid_input", message: "The request is not valid.", field: "scopeName" } }, 400))
    : route.fallback()));
  await send.click();
  await expect(scopeField(page)).toHaveAccessibleDescription(`The request is not valid. ${SCOPE_HINT}`);
  await expect(scopeField(page)).toBeFocused();
  await expect(scopeField(page)).toHaveValue("Refused By The Server");
  await expect(nameField(page)).toHaveValue("Scoped Project");
  expect(creates()).toBe(1);
});

test("Long list (mocked): a cut list keeps its order and says more exist; a project created beyond the cut has no row, whether the list read after it answers or fails, and focus goes to the status line (story 2.1: E01-REQ-08; axe)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, TWO);
  await page.goto(`${first.origin}/projects`);
  await expect(projectLink(page, ONE.id)).toBeVisible();
  await expect(page.getByText(CAPPED)).toHaveCount(0);
  const rows = Array.from({ length: 2000 }, (_, n) => ({ ...ONE, id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, name: `Project ${String(n).padStart(4, "0")}` }));
  await answerList(page, rows, { projectsTruncated: true });
  await page.reload();
  await expect(page.getByText(CAPPED, { exact: true })).toBeVisible();
  expect(await page.locator(".projects-list a").allTextContents()).toEqual(rows.map((row) => row.name));

  // One with the longest unbroken scope name, which wraps in its row.
  const cut = [{ ...rows[0], scope: { ...ONE.scope, name: "W".repeat(80) } }, rows[1], rows[2]];
  await answerList(page, cut, { projectsTruncated: true });
  await page.reload();
  await expect(page.locator(".projects-list li")).toHaveCount(3);
  await expect(page.getByText(CAPPED, { exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  const beyond = { id: "99999999-9999-4999-8999-999999999999", name: "Zeta", scope: ONE.scope };
  let posted = false;
  let failReads = false;
  await page.route(isPath(PROJECTS_PATH), (route) => {
    if (route.request().method() === "POST") { posted = true; return route.fulfill(jsonReply({ project: beyond })); }
    return posted && failReads ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)) : route.fallback();
  });
  for (failReads of [false, true]) {
    await createButton(page).click();
    await nameField(page).fill(beyond.name);
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(projectsStatus(page)).toHaveText("Project created.");
    await expect(projectsStatus(page)).toBeFocused();
    await expect(projectLink(page, beyond.id)).toHaveCount(0);
    await expect(page.locator(".projects-list li")).toHaveCount(3);
    await expect(page.getByText(CAPPED, { exact: true })).toBeVisible();
  }
});

for (const newerFirst of [true, false]) {
  test(`Long list (mocked), read replaced: an earlier create's late success replaces the read after a create beyond the cut; with the ${newerFirst ? "newer" : "replaced"} read answered first, focus still goes to the status line (story 2.1, review round 2)`, async ({ page }, testInfo) => {
    const [first] = servers(testInfo);
    await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
    const beyond = { id: "99999999-9999-4999-8999-999999999999", name: "Zeta", scope: ONE.scope };
    const late = { ...beyond, id: "88888888-8888-4888-8888-888888888888", name: "Zulu" };
    const hold = () => {
      let release;
      const held = new Promise((resolve) => { release = resolve; });
      return { held, release };
    };
    const [lateReply, ...listReplies] = [hold(), hold(), hold()];
    let creates = 0;
    let created = false;
    let reads = 0;
    await page.route(isPath(PROJECTS_PATH), async (route) => {
      if (route.request().method() === "POST") {
        creates += 1;
        if (creates === 1) {
          await lateReply.held;
          return route.fulfill(jsonReply({ project: late }));
        }
        created = true;
        return route.fulfill(jsonReply({ project: beyond }));
      }
      // The two reads after the second create are held: its own, then the late success's.
      if (created) await listReplies[reads++].held;
      return route.fulfill(jsonReply({ canCreate: true, projects: TWO, projectsTruncated: true }));
    });
    await page.goto(`${first.origin}/projects`);
    await createButton(page).click();
    await nameField(page).fill(late.name);
    const send = page.getByRole("button", { name: "Create", exact: true });
    await send.click();
    await expect(page.locator(".projects-form").getByRole("alert")).toHaveText(NO_ANSWER, { timeout: 25_000 });
    await nameField(page).fill(beyond.name);
    await send.click();
    await expect.poll(() => reads, { message: "the read after the create is held" }).toBe(1);
    lateReply.release();
    await expect.poll(() => reads, { message: "the late success's read is held" }).toBe(2);
    const answered = () => page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === PROJECTS_PATH);
    for (const index of newerFirst ? [1, 0] : [0, 1]) {
      const reply = answered();
      listReplies[index].release();
      await (await reply).finished();
    }
    await expect(projectsStatus(page)).toHaveText("Project created.");
    await expect(projectsStatus(page)).toBeFocused();
    await expect(projectLink(page, beyond.id)).toHaveCount(0);
    expect(creates).toBe(2);
  });
}

test("Create, refused: administrator_only and account_changed are shown by the form, then each reads the session (criterion 9, E11; story 1.9's D-10)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  await page.goto(`${first.origin}/projects`);
  await createButton(page).click();
  await nameField(page).fill("Refused Project");
  const send = page.getByRole("button", { name: "Create", exact: true });
  for (const [code, status, message] of [
    ["administrator_only", 403, "Only an administrator can do this."],
    ["account_changed", 409, "This page was showing a different account from the one now signed in. Nothing was changed."],
  ]) {
    await page.route(isPath(PROJECTS_PATH), (route) => (route.request().method() === "POST"
      ? route.fulfill(jsonReply({ error: { code, message } }, status))
      : route.fallback()));
    const sessionReads = countRequests(page, "GET", SESSION_PATH);
    await send.click();
    await expect(page.locator(".projects-form").getByRole("alert"), code).toHaveText(message);
    // Story 1.9's D-10 (review finding E11): administrator_only reads the session too, so a demoted
    // administrator's page learns the role at once; still an administrator here, the form stays.
    await expect.poll(sessionReads, { message: "a session read follows" }).toBeGreaterThanOrEqual(1);
    await page.unroute(isPath(PROJECTS_PATH));
    await answerList(page, []);
  }
  // The same account still: the page stays.
  await expect(nameField(page)).toHaveValue("Refused Project");
  await expect(page).toHaveURL(`${first.origin}/projects`);
});

test("Create, 5xx: a create answered 500 shows the no-answer line by the form and the list is read again (D-9)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  await page.goto(`${first.origin}/projects`);
  await expect(page.getByText(ADMIN_EMPTY)).toBeVisible();
  await createButton(page).click();
  await nameField(page).fill("Server Error Project");
  await page.route(isPath(PROJECTS_PATH), (route) => (route.request().method() === "POST"
    ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "Something went wrong on the server. Try again." } }, 500))
    : route.fallback()));
  const reads = countRequests(page, "GET", PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.locator(".projects-form").getByRole("alert")).toHaveText(NO_ANSWER);
  await expect.poll(reads, { message: "the list read again" }).toBe(1);
  await expect(page.getByText("Project created.")).toHaveCount(0);
});

test("Create, session ended: a create refused not_signed_in shows nothing by the form and the session-ended dialog over the list; after signing in again the form is as it was (story 1.6's E1, E6)", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  await signInContext(page.context(), first.origin, SIGN_IN_ADMIN);
  await answerList(page, []);
  await page.goto(`${first.origin}/projects`);
  await createButton(page).click();
  await nameField(page).fill("After The Session");
  await endSessionThroughApi(playwright, page.context(), first.origin);
  const creates = countRequests(page, "POST", PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await expect(page.locator(".projects-form-alert p")).toHaveCount(0);
  await dialog.getByLabel("Email").fill(SIGN_IN_ADMIN.email);
  await dialog.getByLabel("Password").fill(SIGN_IN_ADMIN.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(nameField(page)).toHaveValue("After The Session");
  await expect(page.getByRole("button", { name: "Create", exact: true })).toBeEnabled();
  expect(creates(), "one refused create, not resent").toBe(1);
});

// The second sign-in server, with real projects, made as SECOND.

test("Land, admin, two: an administrator signing in at / lands on /projects listing both projects by name, with Create project and the notice (criteria 1 and 5; axe)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const made = await projectsThroughApi(playwright, second.origin, ["Harbour Building", "Quay Store"]);
  await signInOnPage(page, second.origin, SECOND, SECOND.installationName);
  await expect(page).toHaveURL(`${second.origin}/projects`);
  await expect(projectsHeading(page)).toBeVisible();
  for (const project of made) {
    const link = projectLink(page, project.id);
    await expect(link).toHaveText(project.name);
    await expect(link.locator("xpath=..").locator(".projects-created")).toHaveText(CREATED_LINE);
  }
  await expect(createButton(page)).toBeVisible();
  await expectNotice(page);
  await expect(page).toHaveTitle("Projects · Site Survey Design");
  await expectNoSidewaysScroll(page);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
});

test("Duplicates: two projects with one name are two rows, each with its creation date (CA-21)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const made = await projectsThroughApi(playwright, second.origin, ["Twin Name", "Twin Name"]);
  expect(made[0].id).not.toBe(made[1].id);
  await signInContext(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  for (const project of made) {
    const link = projectLink(page, project.id);
    await expect(link).toHaveText("Twin Name");
    await expect(link.locator("xpath=..").locator(".projects-created")).toHaveText(CREATED_LINE);
  }
});

test("Create: a name and Create show Project created., the new row, and focus on its link, without reloading the page (criterion 2; axe)", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  await signInContext(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await expect(createButton(page)).toBeVisible();
  await page.evaluate(() => { window.__notReloaded = true; });
  await createButton(page).click();
  await expectAccessible(page, ".projects-form");
  const name = `  Created Here ${testInfo.project.name}  `;
  await nameField(page).fill(name);
  await scopeField(page).fill("  Cable renewal  ");
  await watchNewLinkFocus(page);
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === PROJECTS_PATH);
  const reads = countRequests(page, "GET", PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const { project } = await (await reply).json();
  await expect(projectsStatus(page)).toHaveText("Project created.");
  const link = projectLink(page, project.id);
  await expect(link).toHaveText(name.trim());
  await expect(link).toBeFocused();
  expect(await page.evaluate(() => window.__newLinkFocused), "focus on the link as it appears").toBe(true);
  expect(reads(), "the list read again").toBeGreaterThanOrEqual(1);
  await expect(link.locator("xpath=..").locator(".projects-created")).toHaveText(CREATED_LINE);
  // The scope typed, its state, and the creation as the last activity (story 2.1: E01-REQ-05, 07).
  await expect(projectRow(page, project.id).locator(".projects-scope")).toHaveText("Cable renewal · In progress");
  await expect(projectRow(page, project.id).locator(".projects-activity")).toHaveText(ACTIVITY_LINE);
  await expect(nameField(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.__notReloaded), "no reload").toBe(true);
  await expectAccessible(page);
});

test("Create, list read fails: after a create, a failing list read shows the new project from the create's reply, focused, with Project created. (D-9)", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  await signInContext(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await createButton(page).click();
  await nameField(page).fill("Shown From The Reply");
  let posted = false;
  await page.route(isPath(PROJECTS_PATH), async (route) => {
    if (route.request().method() === "POST") {
      posted = true;
      return route.fallback();
    }
    return posted ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)) : route.fallback();
  });
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const { project } = await (await reply).json();
  await expect(projectsStatus(page)).toHaveText("Project created.");
  await expect(projectLink(page, project.id)).toHaveText("Shown From The Reply");
  await expect(projectRow(page, project.id).locator(".projects-scope")).toHaveText("Initial design · In progress");
  await expect(projectRow(page, project.id).locator(".projects-activity")).toHaveText(ACTIVITY_LINE);
  await expect(projectLink(page, project.id)).toBeFocused();
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(nameField(page)).toHaveCount(0);
  await page.unroute(isPath(PROJECTS_PATH));
});

test("Create, pending: pressing Create twice sends one request, with Create and Cancel disabled while it is sent (D-9)", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  await signInContext(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await createButton(page).click();
  await nameField(page).fill("Pressed Twice");
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(isPath(PROJECTS_PATH), async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    return route.continue();
  });
  const creates = countRequests(page, "POST", PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const sending = page.getByRole("button", { name: "Creating…" });
  await expect(sending).toBeDisabled();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await nameField(page).press("Enter");
  await sending.click({ force: true });
  expect(creates(), "one request").toBe(1);
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === PROJECTS_PATH);
  release();
  const { project } = await (await reply).json();
  await expect(projectLink(page, project.id)).toBeFocused();
  expect(creates(), "still one request").toBe(1);
});

test("Create, list read held: while the list read after a create is held, Create stays disabled and a second press (Enter or the button) sends no second create (pull request 18, review round 1)", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  await signInContext(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await createButton(page).click();
  await nameField(page).fill("Pressed During The Refresh");
  let posted = false;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(isPath(PROJECTS_PATH), async (route) => {
    if (route.request().method() === "POST") {
      posted = true;
      return route.fallback();
    }
    if (!posted) return route.fallback();
    await held;
    return route.fallback();
  });
  const creates = countRequests(page, "POST", PROJECTS_PATH);
  const refresh = page.waitForRequest((request) => request.method() === "GET" && new URL(request.url()).pathname === PROJECTS_PATH);
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const { project } = await (await reply).json();
  await refresh;
  // The create has succeeded and the list read is held: the form is still sending.
  const submit = page.locator(".projects-form button[type=submit]");
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveText("Creating…");
  await nameField(page).press("Enter");
  await submit.click({ force: true });
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(creates(), "one create while the list read is held").toBe(1);
  release();
  await expect(projectsStatus(page)).toHaveText("Project created.");
  await expect(projectLink(page, project.id)).toBeFocused();
  await expect(nameField(page)).toHaveCount(0);
  expect(creates(), "still one create").toBe(1);
  await page.unroute(isPath(PROJECTS_PATH));
});

test("Create, list already failed: a create made while the list shows its load failure, whose list read fails too, shows the new project with focus on its link (pull request 18, review round 1)", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  await signInContext(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await createButton(page).click();
  await nameField(page).fill("Made While The List Failed");
  // The first create is answered 500 (no answer, D-9): the list is read again, and that read fails,
  // so the list shows its load failure with the form still open. Every later list read fails too.
  let refusedOnce = false;
  await page.route(isPath(PROJECTS_PATH), (route) => {
    if (route.request().method() === "POST") {
      if (refusedOnce) return route.fallback();
      refusedOnce = true;
      return route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500));
    }
    return refusedOnce ? route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)) : route.fallback();
  });
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.locator(".projects-form-alert")).toHaveText(NO_ANSWER);
  await expect(page.locator(".projects-failure")).toContainText(LOAD_FAILED);
  // The second create succeeds; its list read fails.
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && response.status() === 200 && new URL(response.url()).pathname === PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const { project } = await (await reply).json();
  await expect(projectsStatus(page)).toHaveText("Project created.");
  await expect(projectLink(page, project.id)).toHaveText("Made While The List Failed");
  await expect(projectLink(page, project.id)).toBeFocused();
  await expect(nameField(page)).toHaveCount(0);
  await page.unroute(isPath(PROJECTS_PATH));
});

test("Create, no answer: a reply held past the time limit shows the no-answer line and reads the list again; the create is not abandoned, and its late success puts the project in the list (D-9)", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  await signInContext(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await createButton(page).click();
  await nameField(page).fill("Answered Late");
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(isPath(PROJECTS_PATH), async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    return route.continue();
  });
  const reads = countRequests(page, "GET", PROJECTS_PATH);
  const creates = countRequests(page, "POST", PROJECTS_PATH);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.locator(".projects-form").getByRole("alert")).toHaveText(NO_ANSWER, { timeout: 25_000 });
  await expect.poll(reads, { message: "the list read again" }).toBe(1);
  await expect(page.getByRole("button", { name: "Create", exact: true })).toBeEnabled();
  const reply = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === PROJECTS_PATH);
  release();
  const { project } = await (await reply).json();
  await expect(projectLink(page, project.id)).toHaveText("Answered Late");
  expect(reads(), "the late success reads the list again").toBe(2);
  expect(creates(), "never resent").toBe(1);
  await expect(page.getByText("Project created.")).toHaveCount(0);
});

test("Standard user: an invited standard user signing in sees the empty message and the notice, with no Create project (criteria 5, 9 and 12; axe)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const person = await standardThroughApi(playwright, second.origin, { email: emailFor("standard", testInfo), name: "Sam Standard" });
  await signInOnPage(page, second.origin, person, SECOND.installationName);
  await expect(page).toHaveURL(`${second.origin}/projects`);
  await expect(page.getByText(STANDARD_EMPTY)).toBeVisible();
  await expect(page.getByText(ADMIN_EMPTY)).toHaveCount(0);
  await expectNotice(page);
  await expect(createButton(page)).toHaveCount(0);
  await expect(page.locator(".projects-list a")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
});

// Last in the file (D-11, review finding A5).
test("the first sign-in server's list is still empty: no test made a project there", async ({ playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInContext({ request: api }, first.origin, SIGN_IN_ADMIN);
    const reply = await api.get(`${first.origin}${PROJECTS_PATH}`, { headers: APP });
    expect(reply.status()).toBe(200);
    expect((await reply.json()).projects).toEqual([]);
  } finally {
    await api.dispose();
  }
});
