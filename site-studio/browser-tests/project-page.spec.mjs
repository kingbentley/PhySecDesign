import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import {
  PROTOTYPE_PATH, PROTOTYPE_PROJECT, SECOND, answerPrototypeProject, readProjectData, renameDraft, secondServerProjects,
  setUpSecondServer, signInThroughApi,
} from "./project-test-helpers.mjs";
import { SIGN_IN_ADMIN, completeSetupThroughApi, expectAccessible } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// A project's address (story 1.7, spec 4; criteria 3, 4, 8, 10 and 13; D-6, D-8, D-10, D-11) against
// the real built Worker. Real projects are made only on each project's second sign-in server, as
// SECOND (D-11); on the first server a project's address is opened with its record read answered by
// `page.route` (PROTOTYPE_PATH), and the list read too where the test needs a count. The test of two
// installations uses both servers: a project made on the second is not found on the first. Every
// password here is made up for the test; none is printed.

// Serial, as each server holds one installation; each sign-in runs a deliberately slow hash.
test.describe.configure({ mode: "serial", timeout: 120_000 });

const NOT_FOUND_TEXT = "This project is not on this installation, or you do not have access to it.";
const LOAD_FAILED = "The project could not be loaded. Check the connection and try again.";
const RECORD_PATH = "/api/v1/project";
const ONE = { id: "11111111-1111-4111-8111-111111111111", name: "The Only Project", createdAt: "2026-11-30T09:00:00.000Z", role: "editor", scope: { name: "Initial design", state: "in_progress" }, lastActivityAt: "2026-11-30T09:00:00.000Z" };

const servers = (testInfo) => signInServers(testInfo.project.name);
const prototype = (page) => page.locator(".studio-label");
const draftName = (page) => page.locator(".breadcrumb strong");
const projectLink = (page, id) => page.locator(`a[href="/projects/${id}"]`);
const notFoundHeading = (page) => page.getByRole("heading", { name: "Project not found", level: 1 });
const isRecordPath = (url) => new URL(url).pathname === RECORD_PATH;
const isListPath = (url) => new URL(url).pathname === "/api/v1/projects";

/**
 * Whether `request` carries `text` in its address (the path, and the query parameters decoded with
 * `+` read as a space) or its body, as sent and decoded (pull request 18, review round 1). Headers
 * are not read: the app sets none from project data.
 */
function carries(request, text) {
  const decode = (value) => {
    try { return decodeURIComponent(value.replace(/\+/g, " ")); } catch { return value; }
  };
  const url = new URL(request.url());
  const body = request.postData() ?? "";
  const parts = [url.href, decode(url.pathname), ...[...url.searchParams].flat(), body, decode(body)];
  return parts.some((part) => part.includes(text));
}

/** Counts the requests the page sends to `path` from now on. */
function countRequests(page, path) {
  let count = 0;
  page.on("request", (request) => { if (new URL(request.url()).pathname === path) count += 1; });
  return () => count;
}

/** Opens the account menu. */
async function openAccountMenu(page) {
  await page.locator(".account-trigger").click();
  await expect(page.getByRole("group", { name: "Account" })).toBeVisible();
}

/** "Project not found": the heading, the refusal's text and the link to the list, with the account menu (D-8). */
async function expectNotFound(page) {
  await expect(notFoundHeading(page)).toBeVisible();
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to projects" })).toHaveAttribute("href", "/projects");
  await expect(prototype(page)).toHaveCount(0);
}

test.beforeEach(async ({ request }, testInfo) => {
  const [first, second] = servers(testInfo);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("Open from list, two addresses: two projects have different addresses; opening one from the list loads its address, the prototype and a title naming it, and both addresses show the same browser draft (criterion 3; axe)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [north, south] = await secondServerProjects(playwright, second.origin, ["Page North site", "Page South site"]);
  expect(north.id).not.toBe(south.id);
  await signInThroughApi(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await expect(projectLink(page, north.id)).toHaveText(north.name);
  await expect(projectLink(page, south.id)).toHaveText(south.name);
  await projectLink(page, north.id).click();
  await expect(page).toHaveURL(`${second.origin}/projects/${north.id}`);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(page).toHaveTitle(`${north.name} · Site Survey Design`);
  // The prototype's own header has colour-contrast failures of its own (`App.jsx`, unchanged here; build record), so axe checks the account menu in it.
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: ".account-menu" });
  await expectAccessible(page, ".account-menu");
  await renameDraft(page, "One draft for every project");
  await expect.poll(async () => (await readProjectData(page)).draftName).toBe("One draft for every project");
  await page.goto(`${second.origin}/projects`);
  await projectLink(page, south.id).click();
  await expect(page).toHaveURL(`${second.origin}/projects/${south.id}`);
  await expect(page).toHaveTitle(`${south.name} · Site Survey Design`);
  await expect(draftName(page)).toHaveText("One draft for every project");
});

test("Data in browser: an edit at a project's address is autosaved to IndexedDB and no request carries it (criterion 4)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [project] = await secondServerProjects(playwright, second.origin, ["Page data site"]);
  await signInThroughApi(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects/${project.id}`);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  const requests = [];
  page.on("request", (request) => { requests.push(request); });
  await renameDraft(page, "Drawings kept in this browser");
  await expect(draftName(page)).toHaveText("Drawings kept in this browser");
  await expect.poll(async () => (await readProjectData(page)).draftName).toBe("Drawings kept in this browser");
  // Decoded too, so a name sent as `?name=Drawings+kept+in+this+browser` or percent-encoded is caught.
  const carrying = requests.filter((request) => carries(request, "Drawings kept in this browser")).map((request) => new URL(request.url()).pathname);
  expect(carrying, "no request carries the draft").toEqual([]);
});

test("Reach the list: sent straight to the one project (mocked), the account menu's Projects, not marked current there, opens the list, and so does typing /projects (criterion 8; spec 3's V3)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await page.route(isListPath, (route) => (route.request().method() === "GET"
    ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ canCreate: true, projects: [ONE], projectsTruncated: false }) })
    : route.fallback()));
  await answerPrototypeProject(page, ONE);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.goto(`${first.origin}/`);
  await expect(page).toHaveURL(`${first.origin}/projects/${ONE.id}`);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await openAccountMenu(page);
  const projects = page.getByRole("group", { name: "Account" }).getByRole("link", { name: "Projects" });
  await expect(projects).toHaveAttribute("href", "/projects");
  await expect(projects).not.toHaveAttribute("aria-current", /.*/);
  await projects.click();
  await expect(page).toHaveURL(`${first.origin}/projects`);
  await expect(projectLink(page, ONE.id)).toHaveText(ONE.name);
  await page.goto(`${first.origin}/projects/${ONE.id}`);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await page.goto(`${first.origin}/projects`);
  await expect(page).toHaveURL(`${first.origin}/projects`);
  await expect(projectLink(page, ONE.id)).toHaveText(ONE.name);
});

test("Signed out at the address: loading a project's address signed out shows the sign-in page there, and signing in opens that project (D-6)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [project] = await secondServerProjects(playwright, second.origin, ["Page bookmarked site"]);
  await page.goto(`${second.origin}/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: `Sign in to ${SECOND.installationName}` })).toBeVisible();
  await page.getByLabel("Email").fill(SECOND.email);
  await page.getByLabel("Password").fill(SECOND.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(page).toHaveURL(`${second.origin}/projects/${project.id}`);
  await expect(page).toHaveTitle(`${project.name} · Site Survey Design`);
});

test("Address forms: an upper-case id and one trailing slash are replaced by the canonical address; /projects/<id>/x is Project not found with no record read (D-8)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [project] = await secondServerProjects(playwright, second.origin, ["Page address forms"]);
  await signInThroughApi(page.context(), second.origin, SECOND);
  for (const path of [`/projects/${project.id.toUpperCase()}`, `/projects/${project.id}/`]) {
    await page.goto(`${second.origin}${path}`);
    await expect(page, path).toHaveURL(`${second.origin}/projects/${project.id}`);
    await expect(prototype(page)).toHaveText("Site Survey Design");
    await expect(page).toHaveTitle(`${project.name} · Site Survey Design`);
  }
  const reads = countRequests(page, RECORD_PATH);
  await page.goto(`${second.origin}/projects/${project.id}/x`);
  await expectNotFound(page);
  await expect(page).toHaveURL(`${second.origin}/projects/${project.id}/x`);
  expect(reads(), "no record read").toBe(0);
});

test("Unknown and malformed: a random id is Project not found with the refusal's text and the link to the list; /projects/not-an-id is too, with no record read; the account menu stays (criterion 10, D-8; axe)", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  await signInThroughApi(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects/${crypto.randomUUID()}`);
  await expectNotFound(page);
  await expectAccessible(page);
  await openAccountMenu(page);
  await expect(page.getByRole("group", { name: "Account" }).getByRole("link", { name: "Projects" })).not.toHaveAttribute("aria-current", /.*/);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.keyboard.press("Escape");
  const reads = countRequests(page, RECORD_PATH);
  await page.goto(`${second.origin}/projects/not-an-id`);
  await expectNotFound(page);
  expect(reads(), "no record read").toBe(0);
  await page.getByRole("link", { name: "Go to projects" }).click();
  await expect(page).toHaveURL(`${second.origin}/projects`);
  await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
});

test("Two installations of one build share no project: a project made on the second server is not in the first's list, and its address there is Project not found (criterion 10, D-10)", async ({ page, playwright }, testInfo) => {
  const [first, second] = servers(testInfo);
  const [project] = await secondServerProjects(playwright, second.origin, ["Page made on the second"]);
  await signInThroughApi(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects`);
  await expect(projectLink(page, project.id)).toHaveText(project.name);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.goto(`${first.origin}/projects`);
  await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText("There are no projects yet.")).toBeVisible();
  await expect(projectLink(page, project.id)).toHaveCount(0);
  await page.goto(`${first.origin}/projects/${project.id}`);
  await expectNotFound(page);
});

test("Load fails: a record read answering 500 shows the load-failure line with Try again and the account menu; Try again recovers and opens the project (D-8; axe)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.route(isRecordPath, (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal_error" } }) }));
  await page.goto(`${first.origin}${PROTOTYPE_PATH}`);
  await expect(page.getByText(LOAD_FAILED)).toBeVisible();
  await expect(prototype(page)).toHaveCount(0);
  await expect(page.locator(".account-trigger")).toBeVisible();
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  // A second failure keeps the line, with focus on the new Try again.
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(LOAD_FAILED)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeFocused();
  await page.unroute(isRecordPath);
  await answerPrototypeProject(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(page).toHaveTitle(`${PROTOTYPE_PROJECT.name} · Site Survey Design`);
});

test("Retry finds none: a record read answering 500, then Try again answered project_not_found, shows Project not found with focus on its heading (pull request 18, review round 1)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.route(isRecordPath, (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal_error" } }) }));
  await page.goto(`${first.origin}${PROTOTYPE_PATH}`);
  await expect(page.getByText(LOAD_FAILED)).toBeVisible();
  await page.unroute(isRecordPath);
  await page.route(isRecordPath, (route) => route.fulfill({
    status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "project_not_found", message: NOT_FOUND_TEXT } }),
  }));
  await page.getByRole("button", { name: "Try again" }).click();
  await expectNotFound(page);
  await expect(notFoundHeading(page)).toBeFocused();
  await page.unroute(isRecordPath);
});

test("Opening: while the record read is held, the page shows Opening the project… with the account menu, and not the prototype (D-8)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(isRecordPath, async (route) => {
    await held;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: PROTOTYPE_PROJECT.id, name: PROTOTYPE_PROJECT.name }) });
  });
  await page.goto(`${first.origin}${PROTOTYPE_PATH}`);
  await expect(page.getByText("Opening the project…")).toBeVisible();
  await expect(page.locator(".account-trigger")).toBeVisible();
  await expect(prototype(page)).toHaveCount(0);
  await expectAccessible(page);
  release();
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(page.getByText("Opening the project…")).toHaveCount(0);
});

test("Restore: at a project's address, a revision saved, the draft renamed and the revision restored leave the title and the list showing the catalogue name (criterion 13)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [project] = await secondServerProjects(playwright, second.origin, ["Page catalogue name"]);
  await signInThroughApi(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/projects/${project.id}`);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await page.getByRole("button", { name: "Revisions" }).click();
  await page.getByLabel("Revision name").fill("Before the rename");
  await page.getByRole("button", { name: "Save revision" }).click();
  await expect(page.getByRole("button", { name: "Restore Before the rename" })).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  const savedName = await draftName(page).textContent();
  await renameDraft(page, "A draft name that is not the catalogue's");
  await expect(draftName(page)).toHaveText("A draft name that is not the catalogue's");
  await page.getByRole("button", { name: "Revisions", exact: true }).click();
  await page.getByRole("button", { name: "Restore Before the rename" }).click();
  await expect(page.getByText("Restored Before the rename.")).toBeVisible();
  await expect(draftName(page)).toHaveText(savedName);
  await expect(page).toHaveTitle(`${project.name} · Site Survey Design`);
  await page.goto(`${second.origin}/projects`);
  await expect(projectLink(page, project.id)).toHaveText(project.name);
  await page.goto(`${second.origin}/projects/${project.id}`);
  await expect(page).toHaveTitle(`${project.name} · Site Survey Design`);
});

/** Ends the browser's session through the API from a separate request context; the browser keeps its cookie. */
async function endSessionThroughApi(playwright, context, origin) {
  const session = (await context.cookies()).find((cookie) => /^__Host-ssd-[0-9a-f]{32}$/.test(cookie.name));
  expect(session, "the browser holds a session cookie").toBeTruthy();
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/session/sign-out`, {
      headers: { origin, "x-site-survey-design": "1", cookie: `${session.name}=${session.value}` },
      data: {},
    });
    expect(reply.status()).toBe(200);
  } finally {
    await api.dispose();
  }
}

test("Session ends, Dialog return: a record read refused not_signed_in after the session ended shows the session-ended dialog over the page; signing in again as the same account reads the record again and opens the project (story 1.6's E1, E6; D-8, review finding E11)", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.route(isRecordPath, (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "internal_error" } }) }));
  await page.goto(`${first.origin}${PROTOTYPE_PATH}`);
  await expect(page.getByText(LOAD_FAILED)).toBeVisible();
  await page.unroute(isRecordPath);
  await endSessionThroughApi(playwright, page.context(), first.origin);
  await page.route(isRecordPath, (route) => route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "not_signed_in", message: "Sign in to do this." } }) }));
  const reads = countRequests(page, RECORD_PATH);
  await page.getByRole("button", { name: "Try again" }).click();
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  expect(reads(), "the refused record read").toBe(1);
  await expect(prototype(page)).toHaveCount(0);
  await page.unroute(isRecordPath);
  await answerPrototypeProject(page);
  await dialog.getByLabel("Email").fill(SIGN_IN_ADMIN.email);
  await dialog.getByLabel("Password").fill(SIGN_IN_ADMIN.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(page).toHaveTitle(`${PROTOTYPE_PROJECT.name} · Site Survey Design`);
  expect(reads(), "the record read again after the dialog's sign-in").toBe(2);
});

test("Chunk retry: the project page's code or stylesheet failing once to load is asked for again, and the page shows, styled (orchestrator ruling of 2026-11-30)", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  for (const kind of ["js", "css"]) {
    // Routing turns the browser's cache off, so each load asks the server for the chunk.
    let failed = 0;
    const chunk = (url) => new RegExp(`/assets/ProjectPage-[^/]*\\.${kind}$`).test(new URL(url).pathname);
    await page.route(chunk, (route) => {
      if (failed > 0) return route.fallback();
      failed += 1;
      return route.abort("failed");
    });
    // The record read is held, so the page's own Opening state, styled by its stylesheet, shows.
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route(isRecordPath, async (route) => {
      await held;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: PROTOTYPE_PROJECT.id, name: PROTOTYPE_PROJECT.name }) });
    });
    await page.goto(`${first.origin}${PROTOTYPE_PATH}`);
    await expect(page.getByText("Opening the project…"), kind).toBeVisible();
    expect(failed, `the first ${kind} request failed`).toBe(1);
    await expect(page.getByText("The project page could not be loaded")).toHaveCount(0);
    await expect(page.locator(".project-page-main"), `${kind}: styled`).toHaveCSS("max-width", "880px");
    release();
    await expect(prototype(page)).toHaveText("Site Survey Design");
    await page.unroute(chunk);
    await page.unroute(isRecordPath);
  }
});
