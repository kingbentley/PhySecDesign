import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  chooseWall, heightShown, heldBack, holdTimers, list, openList, rows, sentBy, setHeight, setRole, signInAgain, status, stopClock, withWalls as withWallsFor,
} from "./wall-helpers.mjs";

// An open project hears of a changed access or session within seconds (version 6 story 2.4, story 1; E04-REQ-01 to 14):
// it asks by itself, for its own account, and a check sends nothing. Against the real built Worker, with real changes of the
// membership and the account on each browser project's second sign-in server. Every password here is made up.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const APP = { "x-site-survey-design": "1" };
const NEWS_PATH = "/api/v1/project/news";
const PROJECT_PATH = "/api/v1/project";
const SESSION_PATH = "/api/v1/session";
const ACCESS = "not saved: access changed";
const NO_ACCESS = "You no longer have access to this project. What you see here is not kept up to date.";
const CANNOT_LOAD = "Other people\u2019s changes cannot be loaded at the moment. Reload the page to see the latest.";
/** Within this a change of access shows. */
const WITHIN = { timeout: 5000 };

const withWalls = (page, playwright, testInfo, label, names = [{ name: "North" }], more = {}) => withWallsFor(page, playwright, testInfo, label, names, { spec: "news", ...more });
const viewOnly = (page) => page.locator(".view-only-mark");
const line = (page) => page.locator(".connection-banner");
const dialogOf = (page) => page.getByRole("dialog", { name: "Your session has ended" });
const at = (path) => (url) => new URL(url).pathname === path;
/** The paths of the requests that the page sends from here on. */
function sentFrom(page) {
  const paths = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/api/")) paths.push(new URL(request.url()).pathname); });
  return paths;
}
const checksIn = (paths) => paths.filter((path) => path === NEWS_PATH).length;
const answeredCheck = (page, more) => page.waitForResponse((response) => new URL(response.url()).pathname === NEWS_PATH, more);
/**
 * Moves the page's stopped clock in small steps until it sends its next check, and waits for that one's end: a longer step
 * would run out the check's own 10 seconds before the server answered. Answers how far the clock was moved.
 */
async function nextCheck(page) {
  let request = null;
  const sent = page.waitForRequest((one) => new URL(one.url()).pathname === NEWS_PATH).then((one) => { request = one; });
  let moved = 0;
  while (!request) {
    expect(moved, "a check within 30 seconds").toBeLessThan(32_000);
    await page.clock.runFor(500);
    moved += 500;
    await sentBy(page, { sent: [] });
  }
  await sent;
  await (await request.response())?.finished();
  await sentBy(page, { sent: [] });
  return moved;
}
const show = (page, state) => page.evaluate((next) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => next });
  document.dispatchEvent(new Event("visibilitychange"));
}, state);
/** As an administrator, `act` on the account of `member`. */
async function administrator(playwright, origin, member, act) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
    const { accounts } = await (await admin.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const account = accounts.find(({ email }) => email === member.email);
    const post = async (path, data) => expect((await admin.post(`${origin}${path}`, { headers: { origin, ...APP }, data: { accountId, ...data } })).status()).toBe(200);
    await act(post, account);
  } finally {
    await admin.dispose();
  }
}
const signOutElsewhere = (playwright, origin, member) => administrator(playwright, origin, member, (post, { id }) => post("/api/v1/accounts/sign-out", { userId: id }));

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

for (const width of [1280, 375]) {
  test(`A person made a Viewer is view only within 5 seconds without a press, ${width} wide, and Editor again is offered Save again, nothing being sent before it (E04-REQ-01, 09, 13)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, `role${width}`, [{ name: "North" }, { name: "South" }]);
    // What is typed or waits stays so: two seconds without typing never run out.
    await holdTimers(page, 2000);
    await chooseWall(page, "North");
    const go = await heldBack(changes, () => setHeight(page, "4"));
    await chooseWall(page, "South");
    await heightShown(page).fill("5");
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    await setRole(playwright, origin, project, member, "viewer");
    await expect(viewOnly(page)).toBeVisible(WITHIN);
    await go((route) => route.abort("connectionreset"));
    await expect(status(page)).toHaveText("Unsaved 2");
    await openList(page);
    await expect(rows(page).locator(".save-reason").last()).toHaveText(ACCESS);
    await setRole(playwright, origin, project, member, "editor");
    await expect(viewOnly(page)).toHaveCount(0, WITHIN);
    const again = list(page).getByRole("button", { name: "Save again", exact: true });
    await expect(again).toBeVisible(WITHIN);
    await answeredCheck(page);
    expect(await sentBy(page, changes), "nothing sent before Save again").toBe(1);
  });
}

test("A hidden page sends no check for as long as it is hidden, and one at once when it is shown (E04-REQ-02, 05)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "hidden", undefined, { clock: true });
  await answeredCheck(page);
  await show(page, "hidden");
  const paths = sentFrom(page);
  await page.clock.runFor(60_000);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await sentBy(page, { sent: [] });
  expect(checksIn(paths)).toBe(0);
  await stopClock(page);
  const checked = answeredCheck(page);
  await show(page, "visible");
  await checked;
  expect(checksIn(paths)).toBe(1);
});

test("Signed out by an administrator: the dialog within 5 seconds, no check under it, and one at once when the person is back, which reads the project once and the session not after it (E04-REQ-05, 08, 11)", async ({ page, playwright }, testInfo) => {
  const { origin, member } = await withWalls(page, playwright, testInfo, "signedout", undefined, { clock: true });
  // Something was done on the page, so that there is something to keep.
  await chooseWall(page, "North");
  await signOutElsewhere(playwright, origin, member);
  await page.clock.runFor(3000);
  await expect(dialogOf(page)).toBeVisible(WITHIN);
  const paths = sentFrom(page);
  await page.clock.runFor(60_000);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await sentBy(page, { sent: [] });
  expect(checksIn(paths)).toBe(0);
  await stopClock(page);
  await signInAgain(page, member);
  await expect.poll(() => checksIn(paths)).toBe(1);
  await expect.poll(() => paths.filter((path) => path === PROJECT_PATH).length).toBe(1);
  await sentBy(page, { sent: [] });
  // The sign-in's own reading of the session comes before the project's; none follows it.
  expect(paths.slice(paths.indexOf(PROJECT_PATH)).filter((path) => path === SESSION_PATH)).toEqual([]);
});

test("Removed and added again: view only with a line that the project is not kept up to date, a check every 30 seconds, and editing back after one (E04-REQ-10)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await withWalls(page, playwright, testInfo, "removed", undefined, { clock: true });
  await setRole(playwright, origin, project, member, null);
  await page.clock.runFor(3000);
  await expect(line(page)).toHaveText(NO_ACCESS);
  await expect(viewOnly(page)).toBeVisible();
  await expect(page.locator("main.workspace")).toBeVisible();
  await stopClock(page);
  await nextCheck(page);
  expect(await nextCheck(page), "30 seconds on, not 3").toBeGreaterThan(28_000);
  await administrator(playwright, origin, member, (post, { id }) => post("/api/v1/project/members", { projectId: project.id, memberId: id, role: "editor" }));
  await nextCheck(page);
  await expect(line(page)).toHaveCount(0);
  await expect(viewOnly(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
});

test("Four answers that the page cannot read: a line that others' changes cannot be loaded, gone with the next good one; three and then a good one: no line (E04-REQ-14; INV-5)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "unreadable", undefined, { clock: true });
  let [left, seen] = [3, 0];
  await page.route(at(NEWS_PATH), (route) => {
    seen += 1;
    if (left <= 0) return route.continue();
    left -= 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  const checks = async (n) => { for (let count = 0; count < n; count += 1) await nextCheck(page); };
  await stopClock(page);
  await checks(4);
  await expect(line(page)).toHaveCount(0);
  left = 4;
  await checks(4);
  await expect(line(page)).toHaveText(CANNOT_LOAD);
  await checks(1);
  await expect(line(page)).toHaveCount(0);
  expect(seen).toBeGreaterThanOrEqual(9);
});

test("An edit that the store refused is not sent again for any number of checks, answered or not (E04-REQ-13)", async ({ page, playwright }, testInfo) => {
  const { changes, other } = await withWalls(page, playwright, testInfo, "refused", undefined, { clock: true });
  await chooseWall(page, "North");
  await other("North", { action: "change", values: { height: 6 } });
  await setHeight(page, "4");
  await expect(status(page)).toHaveText("Unsaved 1");
  const paths = sentFrom(page);
  let checks = 0;
  await page.route(at(NEWS_PATH), (route) => ((checks += 1) % 3 === 0 ? route.abort("connectionreset") : route.continue()));
  await stopClock(page);
  while (checks < 10) await nextCheck(page);
  expect(changes.sent).toHaveLength(1);
  expect(paths.filter((path) => path !== NEWS_PATH && path !== "/api/v1/setup/state")).toEqual([]);
  await expect(status(page)).toHaveText("Unsaved 1");
});

test("Deactivated after many checks with an edit unsaved: the dialog by itself within 5 seconds, with the edit to copy (E04-REQ-11)", async ({ page, playwright }, testInfo) => {
  const { origin, member, changes } = await withWalls(page, playwright, testInfo, "gone");
  await holdTimers(page, 2000);
  await chooseWall(page, "North");
  await heldBack(changes, () => setHeight(page, "4"));
  await answeredCheck(page);
  await answeredCheck(page);
  await administrator(playwright, origin, member, (post, { id, version }) => post("/api/v1/accounts/deactivate", { userId: id, version }));
  await expect(dialogOf(page).locator(".access-list strong")).toHaveText(["North"], WITHIN);
  await expect(dialogOf(page).getByRole("button", { name: "Copy", exact: true })).toBeVisible();
});

test("Another account is signed in in a hidden tab and deactivated, in a browser without a tab channel: the page shown again offers nothing of the first person's edits (E04-REQ-08; INV-4)", async ({ page, context, playwright }, testInfo) => {
  await page.addInitScript(() => {
    window.BroadcastChannel = class { postMessage() {} addEventListener() {} removeEventListener() {} close() {} };
  });
  const { origin, project, changes } = await withWalls(page, playwright, testInfo, "swap");
  const other = await person(playwright, origin, { email: emailFor("swapother", testInfo, "news"), name: "News Other", projects: [{ projectId: project.id, role: "editor" }] });
  await holdTimers(page, 2000);
  await chooseWall(page, "North");
  await heldBack(changes, () => setHeight(page, "4"));
  await show(page, "hidden");
  await signInThroughApi(context, origin, other);
  await administrator(playwright, origin, other, (post, { id, version }) => post("/api/v1/accounts/deactivate", { userId: id, version }));
  const paths = sentFrom(page);
  await show(page, "visible");
  await expect(dialogOf(page)).toBeVisible();
  // The dialog asks why the session ended, and is answered for the other account.
  await expect.poll(() => paths.filter((path) => path === PROJECT_PATH).length).toBeGreaterThan(0);
  await sentBy(page, changes);
  await expect(dialogOf(page).locator(".access-list")).toHaveCount(0);
  await expect(dialogOf(page)).not.toContainText("deactivated");
  expect(changes.sent).toHaveLength(1);
});

test("A sign-out on its way: no check until it is over (E04-REQ-05)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "signingout", undefined, { clock: true });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(at("/api/v1/session/sign-out"), async (route) => { await held; await route.abort("connectionreset"); });
  await page.getByRole("button", { name: /^Account:/ }).click();
  const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/sign-out");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await sent;
  await stopClock(page);
  const paths = sentFrom(page);
  await page.clock.runFor(9000);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await sentBy(page, { sent: [] });
  expect(checksIn(paths)).toBe(0);
  release();
  await expect.poll(() => checksIn(paths)).toBeGreaterThan(0);
});
