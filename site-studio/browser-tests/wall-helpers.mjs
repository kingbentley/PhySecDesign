// A shared project's walls in the browser tests (story 2.2): drawing and choosing them, the changes the page sends, and
// what the store holds. Kept out of any *.spec.mjs file, which Playwright would register as tests.
import { expect } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, secondServerProjects, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor } from "./two-step-helpers.mjs";
import { clickMap, field, inspector, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

const APP = { "x-site-survey-design": "1" };
export const CHANGE_PATH = "/api/v1/project/change";
/** The project's second sign-in server, where real projects are made. */
export const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;

export const walls = (page) => sidebar(page).locator(".barrier-sidebar-list").filter({ has: page.locator("small", { hasText: / m$/ }) }).locator("button > span");
export const chooseWall = (page, name) => press(sidebar(page).locator(".barrier-sidebar-list button", { hasText: name }));
export const heightShown = (page) => field(inspector(page), "Height above floor");
export const handle = (page, n) => page.locator(".physec-barrier-handle").nth(n - 1);
export const lines = (page) => page.locator("path.physec-barrier-shape");

export async function drawWall(page, ...places) {
  await pressTool(page, "Wall");
  await clickMap(page, ...places);
  await pressIn(inspector(page), "Save wall");
}
export async function drawObstruction(page, ...places) {
  await pressTool(page, "Obstacle");
  await clickMap(page, ...places);
  await pressIn(inspector(page), "Save obstruction");
}
/**
 * Every change the page sends: `sent`, each one's body, and `held`, while `hold` is true, a function for each that lets it
 * go on to the server, or answers it with a reply, or hands its route to a function.
 */
export async function changesOf(page) {
  const changes = { sent: [], held: [], hold: false };
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, async (route) => {
    changes.sent.push(route.request().postDataJSON());
    if (!changes.hold) return route.continue();
    return new Promise((resolve) => { changes.held.push(async (reply) => { await (typeof reply === "function" ? reply(route) : reply ? route.fulfill(reply) : route.continue()); resolve(); }); });
  });
  return changes;
}
/**
 * Makes one edit and waits until the page has its answer. The page sends one change at a time and joins the edits made
 * meanwhile, so an edit is a request of its own only when the one before it is answered.
 */
export async function answered(page, edit) {
  const [reply] = await Promise.all([page.waitForResponse((response) => new URL(response.url()).pathname === CHANGE_PATH), edit()]);
  expect(reply.status(), "the edit is saved").toBe(200);
}
/** What the store holds, read as SECOND from outside the page; with `change`, after sending that. */
export async function store(playwright, origin, project, change) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const read = async () => (await (await admin.get(`${origin}/api/v1/project?id=${project.id}`, { headers: APP })).json());
    if (change) {
      const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
      const reply = await admin.post(`${origin}${CHANGE_PATH}`, {
        headers: { origin, ...APP },
        data: { projectId: project.id, accountId, operationId: `${new Date().toISOString().slice(0, 19)}Z.${crypto.randomUUID()}`, changes: [change(await read())] },
      });
      expect(reply.status(), "a change through the API").toBe(200);
    }
    return (await read()).items;
  } finally {
    await admin.dispose();
  }
}
/**
 * A new project of `label`'s, an Editor, open in `page`; `spec` is the test file's own part of the email address, and `names`
 * the project's and the person's when a test needs its own.
 */
export async function openedBy(page, playwright, testInfo, label, spec = "projectwalls", names = {}) {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [names.project ?? `Walls ${label} ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor(label, testInfo, spec), name: names.person ?? `Walls ${label}`, projects: [{ projectId: project.id, role: "editor" }] });
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  return { origin, project, member };
}
export async function open(page, origin, project) {
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(page.locator("main.workspace")).toBeVisible();
}
