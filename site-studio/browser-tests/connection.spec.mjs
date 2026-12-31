import { expect, test } from "@playwright/test";
import { refusalFor } from "./answer-in-turn.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import {
  CHANGE_PATH, changesOf, chooseWall, expectAccessible, heightShown, heldBack, openList, open, rows, setHeight, setRole, status, store, withWalls as withWallsFor,
} from "./wall-helpers.mjs";
import { clickMap, field, fillHidden, inspector, map, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// The connection (version 6 story 2.3, story 2; E03-REQ-06 to 10): the banner while the server cannot be reached, what
// waits tried at once when the network is back or the page is shown again, and the dialog that is due opened though a
// reading of the session fails. Against the real built Worker, with real accounts and projects on each browser project's
// second sign-in server; the browser's network is taken away, or a request is dropped or answered by the test. Every
// password here is made up for the test.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const TEXT = "Not connected. Your entries are kept on this page until you are back online. Keep this page open.";
const SESSION_PATH = "/api/v1/session";
const PROJECT_PATH = "/api/v1/project";
const WIDTHS = { 1280: { width: 1280, height: 800 }, 375: { width: 375, height: 812 } };

const withWalls = (page, playwright, testInfo, label, names) => withWallsFor(page, playwright, testInfo, label, names, { spec: "connection" });
const banner = (page) => page.locator(".connection-banner");
const at = (path) => (url) => new URL(url).pathname === path;
const endedDialog = (page) => page.getByRole("dialog", { name: "Your session has ended" });
const setupDialog = (page) => page.getByRole("dialog", { name: "Set up two-step verification" });
const floors = (page) => page.getByRole("region", { name: "Project buildings and floors", includeHidden: true });
const event = (page, name) => page.evaluate((type) => { window.dispatchEvent(new Event(type)); }, name);
const heightOf = async (playwright, origin, project) => (await store(playwright, origin, project)).filter(({ item }) => item === "obstruction").map(({ version, values }) => [version, values.height]);

test.beforeEach(async ({ page, request, context }, testInfo) => {
  await stayLocal(context);
  await useOwnAddress(page, testInfo);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

for (const [width, size] of Object.entries(WIDTHS)) {
  test(`With the network off, ${width} wide: the banner, Unsaved and the value kept, told once; with it back the wall is Saved at once, changed once (E03-REQ-06 to 08; axe)`, async ({ page, context, playwright }, testInfo) => {
    await page.setViewportSize(size);
    const { origin, project } = await withWalls(page, playwright, testInfo, `off${width}`, [{ name: "North" }]);
    await chooseWall(page, "North");
    await expect(banner(page)).toHaveCount(0);
    await page.evaluate(() => {
      window.told = 0;
      new MutationObserver((records) => { window.told += records.reduce((sum, { addedNodes }) => sum + addedNodes.length, 0); })
        .observe(document.querySelector(".connection-line"), { childList: true, subtree: true });
    });
    // Just after the page has heard a check's reply: one heard after the network goes takes the banner away for a moment.
    // The body that may still be arriving says nothing of the connection.
    await page.evaluate(() => new Promise((done) => window.addEventListener("site-survey-design:check-answered", () => done(), { once: true })));
    await context.setOffline(true);
    await expect(banner(page)).toHaveText(TEXT);
    await setHeight(page, "4");
    await expect(status(page)).toHaveText("Unsaved 1");
    await expect(heightShown(page)).toHaveValue("4");
    await expect(page.locator(".connection-line")).toHaveAttribute("aria-live", "polite");
    expect(await page.evaluate(() => window.told)).toBe(1);
    await expectAccessible(page, ".connection-line");
    // The banner has no control of its own; its notice carries the shared class.
    await expectSharedClasses(page, { within: ".connection-line", allowEmpty: true });
    await expect(banner(page)).toHaveClass(/(^| )ui-notice( |$)/);
    // The map stays usable under the banner and the notice: two-point alignment on a phone needs 360 px of it (MapCanvas.jsx).
    const { height } = await map(page).boundingBox();
    testInfo.annotations.push({ type: "map height", description: `${height} px at ${width} wide` });
    console.log(`map height under the banner, ${width} wide: ${height}`);
    expect(height).toBeGreaterThanOrEqual(360);
    await context.setOffline(false);
    await expect(status(page)).toHaveText("Saved", { timeout: 4000 });
    await expect(banner(page)).toHaveCount(0);
    expect(await heightOf(playwright, origin, project)).toEqual([[2, 4]]);
  });
}

test("The browser says it is online and nothing answers: a name's save brings the banner as a wall's does, until an answer comes (E03-REQ-06, 07, 42)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "silent", [{ name: "North" }]);
  const drop = (route) => route.abort("connectionreset");
  const [changeRoute, projectRoute] = [at(CHANGE_PATH), at(PROJECT_PATH)];
  await page.route(changeRoute, drop);
  await page.route(projectRoute, drop);
  await renameFloor(page);
  await expect(banner(page)).toHaveText(TEXT);
  await page.unroute(changeRoute, drop);
  await page.unroute(projectRoute, drop);
  await event(page, "online");
  await expect(banner(page)).toHaveCount(0, { timeout: 4000 });
  await expect(status(page)).toHaveText("Saved");

  await page.route(changeRoute, drop);
  await chooseWall(page, "North");
  await setHeight(page, "4");
  await expect(banner(page)).toHaveText(TEXT);
  // Online again while the save is still without an answer: there until an answer comes.
  await event(page, "online");
  await expect(banner(page)).toHaveText(TEXT);
  await page.unroute(changeRoute, drop);
  await event(page, "online");
  await expect(banner(page)).toHaveCount(0, { timeout: 4000 });
  await expect(status(page)).toHaveText("Saved");
});

test("The browser says it is offline and the server answers: the edit is Saved and the banner goes (E03-REQ-07)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "local", [{ name: "North" }]);
  await chooseWall(page, "North");
  await event(page, "offline");
  await expect(banner(page)).toHaveText(TEXT);
  await setHeight(page, "4");
  await expect(status(page)).toHaveText("Saved");
  await expect(banner(page)).toHaveCount(0);
});

test("The browser says it is offline and the server has answered: a project that opens has no banner (E03-REQ-06)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await withWalls(page, playwright, testInfo, "lan", [{ name: "North" }]);
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get: () => false }); });
  await open(page, origin, project);
  await chooseWall(page, "North");
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  await expect(status(page)).toHaveText("Saved");
  await expect(banner(page)).toHaveCount(0);
});

test("A Viewer without a network reads a line of their own; one who lost the role with an edit unsaved reads the editor's (E03-REQ-06; E04-REQ-12)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "viewer", [{ name: "North" }]);
  await chooseWall(page, "North");
  const answer = await heldBack(changes, () => setHeight(page, "4"));
  await setRole(playwright, origin, project, member, "viewer");
  await answer(refusalFor("access_changed"));
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await context.setOffline(true);
  await expect(banner(page)).toHaveText(TEXT);
  await context.setOffline(false);
  await expect(banner(page)).toHaveCount(0);
  await open(page, origin, project);
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await page.evaluate(() => { window.addEventListener("offline", () => requestAnimationFrame(() => setTimeout(() => { window.heard = true; }))); });
  await context.setOffline(true);
  // The browser's word has reached the page, and what it draws for it is drawn.
  await expect.poll(() => page.evaluate(() => window.heard === true)).toBe(true);
  await expect(banner(page)).toHaveText("Not connected. Changes other people make are not shown until you are back online.");
});

/** Keeps the waits of 30 seconds from running out and makes those of 5 and 15 short; a request's own limit stays. */
const hurry = (page) => page.evaluate(() => {
  const later = window.setTimeout;
  window.setTimeout = (run, delay, ...rest) => {
    const isRepeat = run?.waitFor === "repeat";
    if (isRepeat && delay === 30000) return 0;
    return later(run, isRepeat && delay > 2000 ? 50 : delay, ...rest);
  };
});
const setShown = (page, state) => page.evaluate((value) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
  document.dispatchEvent(new Event("visibilitychange"));
}, state);
const AGAIN = {
  "the network is back": (page) => event(page, "online"),
  "the page is shown again": async (page) => { await setShown(page, "hidden"); await setShown(page, "visible"); },
};

for (const [name, comeBack] of Object.entries(AGAIN)) {
  test(`Four tries without an answer, so that the next is 30 seconds away: when ${name} the same request goes at once and is Saved, changed once (E03-REQ-08)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, changes } = await withWalls(page, playwright, testInfo, `four${name.replaceAll(" ", "")}`, [{ name: "North" }]);
    await chooseWall(page, "North");
    await hurry(page);
    let dropped = 0;
    await page.route(at(CHANGE_PATH), (route) => {
      if (dropped >= 4) return route.fallback();
      dropped += 1;
      changes.sent.push(route.request().postDataJSON());
      return route.abort("connectionreset");
    });
    await setHeight(page, "4");
    await expect.poll(() => dropped).toBe(4);
    await expect(status(page)).toHaveText("Unsaved 1");
    await expect(banner(page)).toHaveText(TEXT);
    expect(changes.sent).toHaveLength(4);
    await comeBack(page);
    await expect(status(page)).toHaveText("Saved", { timeout: 4000 });
    await expect(banner(page)).toHaveCount(0);
    expect(changes.sent).toHaveLength(5);
    expect(new Set(changes.sent.map(({ operationId }) => operationId)).size).toBe(1);
    expect(await heightOf(playwright, origin, project)).toEqual([[2, 4]]);
  });
}

/** Saves a new name for the ground floor by its form. */
async function renameFloor(page) {
  await press(floors(page).getByRole("button", { name: "Manage", includeHidden: true }));
  await press(floors(page).getByRole("button", { name: "Rename floor Ground floor", includeHidden: true }));
  // On a phone the form lies in a panel that is out of sight.
  await fillHidden(floors(page).getByRole("textbox", { name: "Floor name", includeHidden: true }), "Lobby");
  await press(floors(page).getByRole("button", { name: "Save", includeHidden: true }));
}

/** Has every change refused for two-step set-up while `owed`, and the session say so, but for the reads it drops. */
async function owingSetUp(page) {
  // `readings` counts the page's: WebKit sends a request whose connection was reset a second time itself, at once, so two
  // requests less than a second apart are one reading. The page's own are 2 seconds apart and more.
  const state = { owed: true, drop: true, reads: 0, readings: 0 };
  let last = 0;
  await page.route(at(CHANGE_PATH), (route) => (state.owed ? route.fulfill(refusalFor("two_step_setup_required")) : route.fallback()));
  await page.route(at(SESSION_PATH), async (route) => {
    if (!state.owed) return route.fallback();
    state.reads += 1;
    if (Date.now() - last > 1000) state.readings += 1;
    last = Date.now();
    if (state.drop) return route.abort("connectionreset");
    const response = await route.fetch();
    return route.fulfill({ response, json: { ...(await response.json()), twoStepSetupRequired: true } });
  });
  return state;
}
/** As the page hears that set-up was done elsewhere. */
async function setUpDone(page, state) {
  state.owed = false;
  await event(page, "focus");
  await expect(setupDialog(page)).toHaveCount(0);
}

test("A save refused for two-step set-up, and the readings of the session fail: the dialog opens once one is read, and the wall is saved when set-up is done (E03-REQ-10)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await withWalls(page, playwright, testInfo, "owed", [{ name: "North" }]);
  await chooseWall(page, "North");
  const state = await owingSetUp(page);
  await setHeight(page, "4");
  await expect.poll(() => state.reads).toBeGreaterThanOrEqual(2);
  await expect(setupDialog(page)).toHaveCount(0);
  state.drop = false;
  await expect(setupDialog(page)).toBeVisible({ timeout: 20_000 });
  await setUpDone(page, state);
  await expect(status(page)).toHaveText("Saved", { timeout: 40_000 });
  expect(await heightOf(playwright, origin, project)).toEqual([[2, 4]]);
});

test("A floor's name refused for two-step set-up, and the readings of the session fail: the dialog opens once one is read (E03-REQ-10)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "owedform", [{ name: "North" }]);
  const state = await owingSetUp(page);
  await renameFloor(page);
  // At once and after 2 seconds: the next is 5 seconds away, and is the one that is answered.
  await expect.poll(() => state.readings).toBe(2);
  await expect(setupDialog(page)).toHaveCount(0);
  state.drop = false;
  await expect(setupDialog(page)).toBeVisible({ timeout: 15_000 });
  expect(state.readings).toBe(3);
  await setUpDone(page, state);
});

test("The network is back while the page waits 15 seconds to read the session again: it is read at once, and the dialog opens (E03-REQ-08, 10)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "owedback", [{ name: "North" }]);
  const state = await owingSetUp(page);
  await renameFloor(page);
  // At once, after 2 seconds and after 5 more: the next is 15 seconds away.
  await expect.poll(() => state.reads, { timeout: 15_000 }).toBe(3);
  await expect(setupDialog(page)).toHaveCount(0);
  // A wait for the session that began again from now would never run out: only one made at once opens the dialog.
  await page.evaluate(() => {
    const later = window.setTimeout;
    window.setTimeout = (run, delay, ...rest) => (run?.waitFor === "session" ? 0 : later(run, delay, ...rest));
  });
  state.drop = false;
  await event(page, "online");
  await expect(setupDialog(page)).toBeVisible({ timeout: 5000 });
  await setUpDone(page, state);
});

/** Holds every read of the session and counts them: `reads` says how many are held. */
async function sessionReads(page) {
  const held = [];
  await page.route(at(SESSION_PATH), (route) => { held.push(route); });
  return { count: () => held.length, release: () => Promise.all(held.splice(0).map((route) => route.abort("connectionreset"))) };
}

/** Every reading of the session gets no answer while `state.drop`; `state.dropped` counts those. */
async function droppedReads(page) {
  const state = { drop: true, dropped: 0 };
  await page.route(at(SESSION_PATH), (route) => {
    if (!state.drop) return route.fallback();
    state.dropped += 1;
    return route.abort("connectionreset");
  });
  return state;
}

test("Shown again while a wait for the session and the page's own check are due: the session is read once (E03-REQ-09)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "oneshown", [{ name: "North" }]);
  await chooseWall(page, "North");
  const answer = await heldBack(changes, () => setHeight(page, "4"));
  // The reading the page makes for another account's refusal gets no answer, so the page and the queue wait.
  const state = await droppedReads(page);
  // Each wait for the session runs only when the page makes it at once: by itself one would run out after 2 seconds,
  // which a busy computer may let pass before the page is shown.
  await page.evaluate(() => {
    const later = window.setTimeout;
    window.setTimeout = (run, delay, ...rest) => (run?.waitFor === "session" ? 0 : later(run, delay, ...rest));
  });
  await answer(refusalFor("account_changed"));
  await openList(page);
  await expect(rows(page)).toContainText("another account is signed in in this browser");
  await expect.poll(() => state.dropped).toBeGreaterThanOrEqual(1);
  const reads = await sessionReads(page);
  await setShown(page, "hidden");
  await setShown(page, "visible");
  await expect.poll(reads.count).toBe(1);
  await page.waitForTimeout(500);
  expect(reads.count()).toBe(1);
  await reads.release();
});

test("The network back while the queue and the page both wait to read the session: it is read once (E03-REQ-09)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "oneonline", [{ name: "North" }]);
  await chooseWall(page, "North");
  const state = await owingSetUp(page);
  await setHeight(page, "4");
  // The page's own reading has failed, and it and the queue wait.
  await expect.poll(() => state.reads).toBe(1);
  await openList(page);
  await expect(rows(page)).toContainText("two-step verification");
  const reads = await sessionReads(page);
  await event(page, "online");
  await expect.poll(reads.count).toBe(1);
  await page.waitForTimeout(500);
  expect(reads.count()).toBe(1);
  await reads.release();
});

test("The session ends under the set-up dialog, and the reading of it fails: it is made again, and the session-ended dialog opens by itself (E03-REQ-10)", async ({ page, context, playwright }, testInfo) => {
  const { member } = await withWalls(page, playwright, testInfo, "underdialog", [{ name: "North" }]);
  const state = await owingSetUp(page);
  state.drop = false;
  // The save queue reads the session itself 2 seconds after the refusal (story 2.2, E01-REQ-30). On a slow machine it would
  // find the session ended before the form is sent: its wait does not run, and the waits begun after the form is sent do.
  await page.evaluate(() => {
    const later = window.setTimeout;
    window.heldWaits = 0;
    window.setTimeout = (run, delay, ...rest) => {
      if (run?.waitFor !== "session" || window.isFormSent) return later(run, delay, ...rest);
      window.heldWaits += 1;
      return 0;
    };
  });
  await renameFloor(page);
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  await context.clearCookies();
  let dropped = 0;
  await page.route(at(SESSION_PATH), (route) => (dropped++ === 0 ? route.abort("connectionreset") : route.continue()));
  await dialog.getByLabel("Password", { exact: true }).fill(member.password);
  expect(await page.evaluate(() => { window.isFormSent = true; return window.heldWaits; })).toBe(1);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(endedDialog(page)).toBeVisible({ timeout: 10_000 });
  expect(dropped).toBeGreaterThan(1);
});

test("A reading of the session made again finds another account while an edit is unsaved: the page goes for it, and the edit is kept (E03-REQ-10, 22; INV-2)", async ({ page, context, playwright }, testInfo) => {
  const { origin, changes } = await withWalls(page, playwright, testInfo, "kept", [{ name: "North" }]);
  await chooseWall(page, "North");
  const answer = await heldBack(changes, () => setHeight(page, "4"));
  // The other account is signed in before the refusal comes; the first reading of the session fails, and the next is made
  // by the page again.
  await signInThroughApi(context, origin, SECOND);
  const state = await droppedReads(page);
  await answer(refusalFor("not_signed_in"));
  await expect.poll(() => state.dropped).toBeGreaterThanOrEqual(1);
  state.drop = false;
  await expect(page.getByTestId("account-name")).toHaveText(SECOND.name, { timeout: 30_000 });
  const kept = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("site-survey-design:unsaved:")).map((key) => JSON.parse(localStorage.getItem(key)).edits.map(({ values }) => values)));
  expect(kept).toEqual([[{ height: 4 }]]);
});

test("Another account is signed in and cannot be read, then nobody is: the session-ended dialog opens and the line is gone; the same account signs in and the wall is Saved (E03-REQ-10, INV-5)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "other", [{ name: "North" }]);
  await chooseWall(page, "North");
  const answer = await heldBack(changes, async () => {
    await setHeight(page, "4");
  });
  await signInThroughApi(context, origin, SECOND);
  const state = await droppedReads(page);
  await answer();
  await openList(page);
  await expect(rows(page)).toContainText("another account is signed in in this browser");
  await context.clearCookies();
  state.drop = false;
  // The wait for the session is made at once.
  await event(page, "online");
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(page.locator(".save-list")).not.toContainText("another account");
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect(await heightOf(playwright, origin, project)).toEqual([[2, 4]]);
});

async function addCamera(page) {
  await pressTool(page, "Camera");
  await clickMap(page, [0.3, 0.6]);
}
async function addZone(page) {
  await pressTool(page, "Zone");
  await clickMap(page, [0.55, 0.25], [0.75, 0.25], [0.65, 0.4]);
  await pressIn(inspector(page), "Save zone");
}
async function addNote(page) {
  await pressTool(page, "Survey");
  await clickMap(page, [0.7, 0.65]);
  await field(inspector(page), "Survey title").fill("Site visit");
  await pressIn(inspector(page), "Save survey note");
}

test("Five edits of five kinds with the network off, an addition and a deletion among them: all Saved when it is back, and the store holds what the page shows (E03-REQ-08, INV-2)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project } = await withWalls(page, playwright, testInfo, "five", [{ name: "North" }, { name: "South" }]);
  await context.setOffline(true);
  await chooseWall(page, "North");
  await setHeight(page, "4");
  await chooseWall(page, "South");
  await pressIn(inspector(page), "Remove wall");
  await addCamera(page);
  await addZone(page);
  await addNote(page);
  await expect(status(page)).toHaveText("Unsaved 5");
  await expect(banner(page)).toHaveText(TEXT);
  await context.setOffline(false);
  await expect(status(page)).toHaveText("Saved", { timeout: 15_000 });
  await expect(banner(page)).toHaveCount(0);
  const held = await store(playwright, origin, project);
  expect(held.map(({ item }) => item).sort()).toEqual(["device", "note", "obstruction", "zone"]);
  const wall = held.find(({ item }) => item === "obstruction");
  expect([wall.values.name.value, wall.values.height, wall.version]).toEqual(["North", 4, 2]);
  expect(held.every(({ version, item }) => item === "obstruction" || version === 1)).toBe(true);
  await expect(sidebar(page).locator(".barrier-sidebar-list button", { hasText: "South" })).toHaveCount(0);
});
