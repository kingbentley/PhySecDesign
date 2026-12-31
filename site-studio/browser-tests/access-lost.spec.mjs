import { expect, test } from "@playwright/test";
import { logOf } from "./change-log.mjs";
import { EDITING } from "./editing-controls.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, buildings, person, setUpSecondServer, showBuildings, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import {
  chooseWall, deactivate, drawWall, expectAccessible, heightShown, heldBack, heldRepeats, holdTimers, list, openList, rows, setHeight, setRole, sentBy, signInAgain, status, statusButton, walls, withWalls as withWallsFor, withoutNews, withoutChecks,
} from "./wall-helpers.mjs";
import { field, inspector, pressIn } from "./workspace-helpers.mjs";

// An edit that lost its access stays, and is never sent by itself (version 6 story 2.3, story 4; E03-REQ-11 to 13, 18, 39):
// the edits of a person made a Viewer, removed or deactivated are marked and wait for "Save again", and a deactivated
// person copies them in the session-ended dialog. Against the real built Worker, with real changes of the membership and
// the account on each browser project's second sign-in server. After a run the project's change log is read: it holds no
// entry that the person had not chosen. Every password here is made up.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const ACCESS = "not saved: access changed";
const MAY_BE = "This may have been saved. Your access has changed.";
const NO_MEMBER = "This may have been saved. Ask someone who can open the project to check.";
const CHANGED = "not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit.";
const DIALOG_NOT_SAVED = "Your access has changed, so these edits were not saved. You can still copy them.";
const DIALOG_MAY_BE = "Your access has changed. You can still copy these edits.";
const PROJECT_PATH = "/api/v1/project";
const NEWS_PATH = "/api/v1/project/news";
const APP = { "x-site-survey-design": "1" };

const withWalls = (page, playwright, testInfo, label, names, more) => withWallsFor(page, playwright, testInfo, label, names, { spec: "accesslost", ...more });
const FOUR = [{ name: "North" }, { name: "South" }, { name: "East" }, { name: "West" }];
const saveAgain = (page) => list(page).getByRole("button", { name: "Save again", exact: true });
const rowNamed = (page, name) => rows(page).filter({ has: page.locator("strong", { hasText: new RegExp(`^${name}( \\(deleted\\))?$`) }) });
const dialogOf = (page) => page.getByRole("dialog", { name: "Your session has ended" });
const accessList = (page) => dialogOf(page).locator(".access-list");
const show = (page, state) => page.evaluate((next) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => next });
  document.dispatchEvent(new Event("visibilitychange"));
}, state);
/** The page is hidden and shown again. */
async function shownAgain(page) {
  await show(page, "hidden");
  await show(page, "visible");
}
/** The readings of the open project that the page has sent since. */
function readingsOf(page) {
  const readings = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === PROJECT_PATH) readings.push(request.url()); });
  return readings;
}
/** Each change of the log after its first `from` entries, as `[action, item, id]`. */
const logged = (log, from) => log().slice(from).flat().map(({ before, after }) => [before ? (after ? "change" : "delete") : "add", (after ?? before).id]);

/**
 * Two heights, a new wall, a deleted wall and a half-typed height, none saved: the first change is held on its way.
 * Answers how to answer it.
 */
async function fiveUnsaved(page, changes) {
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await chooseWall(page, "South");
  await setHeight(page, "5");
  await drawWall(page, [0.35, 0.3], [0.55, 0.4]);
  await chooseWall(page, "East");
  await pressIn(inspector(page), "Remove wall");
  await chooseWall(page, "West");
  await heightShown(page).fill("6");
  await expect(status(page)).toHaveText("Unsaved 1");
  return go;
}

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

for (const [what, take] of [["made a Viewer", "viewer"], ["removed", null], ["deactivated", "deactivated"]]) {
  for (const width of [1280, 375]) {
    test(`A person ${what} with five edits unsaved, ${width} wide: all are listed as not saved: access changed, the deleted wall is back, one change is refused and none follows it (E03-REQ-11, 12; INV-2)`, async ({ page, playwright, context }, testInfo) => {
      const { origin, project, member, changes, ids } = await withWalls(page, playwright, testInfo, `${take}${width}`, FOUR, { clock: true });
      const log = logOf(project.id);
      const before = log().length;
      await holdTimers(page, 2000);
      const go = await fiveUnsaved(page, changes);
      await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
      if (take === "deactivated") await deactivate(playwright, origin, member);
      else await setRole(playwright, origin, project, member, take);
      await go();
      if (take === "deactivated") {
        // A check finds the deactivation: the dialog comes by itself (version 6 story 2.4, E04-REQ-11).
        await expect(accessList(page).locator(".save-reason")).toHaveText(Array(5).fill(ACCESS));
      } else {
        await expect(page.locator(".view-only-mark")).toBeVisible();
        await expect(status(page)).toHaveText("Unsaved 5");
        await openList(page);
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).locator(".save-reason")).toHaveText(Array(5).fill(ACCESS));
        await expect(rowNamed(page, "East"), "the deletion brought its wall back").not.toContainText("(deleted)");
        await expect(walls(page).filter({ hasText: "East" })).toHaveCount(1);
        await expect(saveAgain(page), "a Viewer has no Save again").toHaveCount(0);
        await expectAccessible(page, ".project-save-state");
      }

      // After 30 seconds, without the network and with it, and with the page shown again.
      await page.clock.runFor(31_000);
      await context.setOffline(true);
      await context.setOffline(false);
      await page.clock.runFor(31_000);
      await shownAgain(page);
      if (take === "deactivated") {
        await expect(accessList(page).locator("strong")).toHaveCount(5);
        await expect(accessList(page)).toContainText(DIALOG_NOT_SAVED);
      } else {
        await expect(rows(page).locator(".save-reason")).toHaveText(Array(5).fill(ACCESS));
      }
      await page.clock.runFor(31_000);
      expect(changes.sent.map(({ changes: [change] }) => change.id)).toEqual([ids.North]);
      expect(logged(log, before), "nothing was saved").toEqual([]);
    });
  }
}

for (const [what, take] of [["made a Viewer", "viewer"], ["removed", null], ["deactivated", "deactivated"]]) {
  test(`A reply lost, then the person ${what}: that edit may have been saved, by the one reading, and the other was not (E03-REQ-11; INV-5)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, `lost${take}`, [{ name: "North" }, { name: "South" }]);
    const log = logOf(project.id);
    const before = log().length;
    await heldRepeats(page);
    await chooseWall(page, "North");
    const drop = await heldBack(changes, () => setHeight(page, "4"));
    await drop((route) => route.abort("connectionreset"));
    await chooseWall(page, "South");
    const go = await heldBack(changes, () => setHeight(page, "5"));
    if (take === "deactivated") await deactivate(playwright, origin, member);
    else await setRole(playwright, origin, project, member, take);
    const readings = readingsOf(page);
    await go();
    await expect(page.locator(".view-only-mark")).toBeVisible();
    if (take === "deactivated") {
      // The one look for the edit is refused, so the page reads its session and the dialog lies over it.
      await expect(accessList(page).locator(".save-reason")).toHaveText([MAY_BE, ACCESS]);
      await expect(accessList(page)).toContainText(DIALOG_MAY_BE);
    } else {
      await openList(page);
      // A person who cannot open the project any more is told to have someone else look.
      await expect(rowNamed(page, "North").locator(".save-reason")).toHaveText(take === null ? NO_MEMBER : MAY_BE);
      await expect(rowNamed(page, "South").locator(".save-reason")).toHaveText(ACCESS);
      expect(readings).toHaveLength(1);
    }
    expect(changes.sent).toHaveLength(2);
    expect(logged(log, before)).toEqual([]);
  });
}

test("The role given back: Save again appears when the page is shown again, nothing is sent until it is chosen, and then each edit is saved on the version it was made on, without a sign-in (E03-REQ-39, 12, 13; axe)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes, ids, byName } = await withWalls(page, playwright, testInfo, "back", [{ name: "North" }, { name: "South" }], { clock: true });
  const log = logOf(project.id);
  const before = log().length;
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await chooseWall(page, "South");
  await setHeight(page, "5");
  await drawWall(page, [0.35, 0.3], [0.55, 0.4]);
  await setRole(playwright, origin, project, member, "viewer");
  await go();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  // A check would tell the page its role by itself, at any moment (version 6 story 2.4).
  const checksThrough = await withoutChecks(page);
  await setRole(playwright, origin, project, member, "editor");
  await openList(page);
  await expect(saveAgain(page), "the page has not heard of it").toHaveCount(0);

  await checksThrough();
  await shownAgain(page);
  await expect(page.locator(".view-only-mark")).toHaveCount(0);
  await expect(saveAgain(page)).toBeVisible();
  await page.clock.runFor(31_000);
  await expect(rows(page).locator(".save-reason")).toHaveText(Array(3).fill(ACCESS));
  expect(changes.sent).toHaveLength(1);
  expect(logged(log, before)).toEqual([]);
  await expectAccessible(page, ".project-save-state");
  await expectSharedClasses(page, { within: ".project-save-state" });
  expect(EDITING.some((pattern) => pattern.test("header / button / Save again"))).toBe(true);
  if (testInfo.project.name === "chromium") await saveAgain(page).focus();
  await saveAgain(page).press("Enter");
  await expect(status(page)).toHaveText("Saved");
  await expect(saveAgain(page)).toHaveCount(0);
  await expect(list(page), "the focus stays in the list").toBeFocused();
  expect(changes.sent.slice(1).map(({ changes: [change] }) => [change.action, change.action === "add" ? "new" : change.id, change.version])).toEqual([["change", ids.North, 1], ["change", ids.South, 1], ["add", "new", undefined]]);
  expect(await byName()).toMatchObject({ North: 4, South: 5 });
  expect(logged(log, before).map(([action, id]) => [action, id === ids.North || id === ids.South ? id : "new"])).toEqual([["change", ids.North], ["change", ids.South], ["add", "new"]]);
});

test("A half-typed 4 as the role goes is saved by Save again, and a half-typed 0 is dropped with its row (E03-REQ-13)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes, ids, byName } = await withWalls(page, playwright, testInfo, "halftyped", [{ name: "North" }, { name: "South" }]);
  const log = logOf(project.id);
  const before = log().length;
  await holdTimers(page, 2000);
  for (const [typed, other] of [["4", "5"], ["0", "6"]]) {
    await chooseWall(page, "South");
    const go = await heldBack(changes, () => setHeight(page, other));
    await chooseWall(page, "North");
    await heightShown(page).fill(typed);
    await setRole(playwright, origin, project, member, "viewer");
    await go();
    await expect(page.locator(".view-only-mark")).toBeVisible();
    await openList(page);
    await expect(rowNamed(page, "North")).toContainText(`Height above floor: “${typed}”`);
    await expect(rowNamed(page, "North").locator(".save-reason")).toHaveText(ACCESS);
    await setRole(playwright, origin, project, member, "editor");
    await shownAgain(page);
    await expect(page.locator(".view-only-mark")).toHaveCount(0);
    await saveAgain(page).click();
    await expect(rows(page)).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    await list(page).getByRole("button", { name: "Close the list" }).click();
  }
  expect(await byName()).toMatchObject({ North: 4, South: 6 });
  expect(logged(log, before)).toEqual([["change", ids.South], ["change", ids.North], ["change", ids.South]]);
});

test("Save again with a deletion, an edit of a marked wall and a wall that someone else changed: the wall edited again is saved with both values, the deletion's line goes and nothing is sent for it, and the other's value stays (E03-REQ-12, 13)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes, ids, byName, other } = await withWalls(page, playwright, testInfo, "mixed", FOUR.slice(0, 3));
  const log = logOf(project.id);
  // A check would say of South's edit that the wall was changed (version 6 story 2.4, E04-REQ-21), and nothing of it
  // would be sent: here the store says it, as "Save again" sends it.
  await withoutNews(page);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await chooseWall(page, "South");
  await setHeight(page, "5");
  await chooseWall(page, "East");
  await pressIn(inspector(page), "Remove wall");
  await setRole(playwright, origin, project, member, "viewer");
  await go();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await other("South", { action: "change", values: { height: 9 } });
  await setRole(playwright, origin, project, member, "editor");
  const before = log().length;
  await openList(page);
  await shownAgain(page);
  await expect(saveAgain(page)).toBeVisible();

  // One wall edited again: it goes, with both values; the others still wait.
  await chooseWall(page, "North");
  await field(inspector(page), "Wall name").fill("Northern");
  await field(inspector(page), "Wall name").press("Enter");
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).locator(".save-reason")).toHaveText([ACCESS, ACCESS]);
  expect(logged(log, before)).toEqual([["change", ids.North]]);

  await saveAgain(page).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rowNamed(page, "South").locator(".save-reason")).toHaveText(CHANGED);
  await expect(walls(page).filter({ hasText: "East" }), "its item stays").toHaveCount(1);
  await expect(saveAgain(page)).toHaveCount(0);
  await expect(rowNamed(page, "East")).toHaveCount(0);
  expect(changes.sent.map(({ changes: [change] }) => change.id)).toEqual([ids.North, ids.North, ids.South]);
  expect(await byName()).toMatchObject({ Northern: 4, South: 9, East: 3 });
  expect(logged(log, before)).toEqual([["change", ids.North]]);
});

test("While edits are held, a return to the page has a check sent at once and no reading of the project (E03-REQ-39; version 6 story 2.4, E04-REQ-02, 13)", async ({ page, playwright, context }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "reads", [{ name: "North" }]);
  const readings = readingsOf(page);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await setRole(playwright, origin, project, member, "viewer");
  await go();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await openList(page);
  await expect(rows(page).locator(".save-reason")).toHaveText(ACCESS);
  for (const back of [
    async () => { await show(page, "hidden"); await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" }); document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); }); },
    () => page.evaluate(() => window.dispatchEvent(new Event("focus"))),
    async () => { await context.setOffline(true); await context.setOffline(false); },
  ]) {
    const checked = page.waitForResponse((response) => new URL(response.url()).pathname === NEWS_PATH, { timeout: 2500 });
    await back();
    await (await checked).finished();
    await sentBy(page, changes);
  }
  expect(readings).toHaveLength(0);
  await expect(rows(page).locator(".save-reason")).toHaveText(ACCESS);
  await expect(page.locator(".view-only-mark")).toBeVisible();
  expect(changes.sent).toHaveLength(1);
  expect(logged(logOf(project.id), 0).filter(([action]) => action !== "add"), "nothing was changed").toEqual([]);
});

test("A removed member with an edit without an answer: the checks leave its line as it is and send nothing (E03-REQ-39; E04-REQ-13)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "removedreads", [{ name: "North" }, { name: "South" }]);
  await heldRepeats(page);
  await chooseWall(page, "North");
  const drop = await heldBack(changes, () => setHeight(page, "4"));
  await drop((route) => route.abort("connectionreset"));
  await chooseWall(page, "South");
  const go = await heldBack(changes, () => setHeight(page, "5"));
  await setRole(playwright, origin, project, member, null);
  await go();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await openList(page);
  await expect(rowNamed(page, "North").locator(".save-reason")).toHaveText(NO_MEMBER);
  const readings = readingsOf(page);
  for (let n = 0; n < 3; n += 1) {
    const checked = page.waitForResponse((response) => new URL(response.url()).pathname === NEWS_PATH);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await (await checked).finished();
    await sentBy(page, changes);
  }
  expect(readings).toHaveLength(0);
  await expect(rowNamed(page, "North").locator(".save-reason")).toHaveText(NO_MEMBER);
  expect(changes.sent).toHaveLength(2);
});

test("The focus on View only goes to the save status as the role comes back (E03-REQ-13)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "viewfocus", [{ name: "North" }]);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await setRole(playwright, origin, project, member, "viewer");
  await go();
  await page.locator(".view-only-mark").focus();
  await setRole(playwright, origin, project, member, "editor");
  await shownAgain(page);
  await expect(page.locator(".view-only-mark")).toHaveCount(0);
  await expect(statusButton(page)).toBeFocused();
});

/** An administrator adds the removed person to the project again, as an Editor, or with `userId` reactivates them. */
async function givenBack(playwright, origin, project, member, take) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { accounts } = await (await admin.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { id, version } = accounts.find(({ email }) => email === member.email);
    const reply = take === "deactivated"
      ? await admin.post(`${origin}/api/v1/accounts/reactivate`, { headers: { origin, ...APP }, data: { accountId, userId: id, version } })
      : await admin.post(`${origin}/api/v1/project/members`, { headers: { origin, ...APP }, data: { accountId, projectId: project.id, memberId: id, role: "editor" } });
    expect(reply.status(), "given back").toBe(200);
  } finally {
    await admin.dispose();
  }
}

for (const [what, take] of [["made a Viewer", "viewer"], ["removed", null], ["deactivated", "deactivated"]]) {
  test(`A rename, a new building and a floor in it unsaved as the person is ${what}: marked and copied, none sent by itself, and once it is back "Save again" saves each once, the building before its floor (E03-REQ-13, 11, 12)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, `names${take}`, [{ name: "North" }]);
    const log = logOf(project.id);
    const before = log().length;
    await showBuildings(page);
    await buildings(page).getByRole("button", { name: "Manage" }).click();
    await buildings(page).getByRole("button", { name: "Rename floor Ground floor" }).click();
    await buildings(page).getByRole("textbox").fill("Lobby");
    const go = await heldBack(changes, () => buildings(page).getByRole("textbox").press("Enter"));
    await buildings(page).getByRole("button", { name: "Add building" }).click();
    await buildings(page).getByRole("textbox").fill("Annex");
    await buildings(page).getByRole("textbox").press("Enter");
    await buildings(page).getByRole("button", { name: "Add floor" }).last().click();
    await buildings(page).getByRole("textbox").fill("Level 2");
    await buildings(page).getByRole("textbox").press("Enter");
    if (take === "deactivated") await deactivate(playwright, origin, member);
    else await setRole(playwright, origin, project, member, take);
    await go();
    await expect(page.locator(".view-only-mark")).toBeVisible();
    await expect(status(page)).toHaveText("Unsaved 3");
    const clip = await clipboard(page);
    if (take === "deactivated") {
      await shownAgain(page);
      await expect(accessList(page).locator("strong")).toHaveText(["Lobby", "Annex", "Level 2"]);
      await accessList(page).getByRole("button", { name: "Copy all" }).click();
    } else {
      await openList(page);
      await expect(rows(page).locator(".save-reason")).toHaveText(Array(3).fill(ACCESS));
      await list(page).getByRole("button", { name: "Copy all" }).click();
    }
    await expect.poll(clip).toContain("The name: Annex");
    await expect.poll(clip).toContain("The name: Lobby");
    expect(changes.sent).toHaveLength(1);
    expect(logged(log, before)).toEqual([]);

    if (take === "viewer") await setRole(playwright, origin, project, member, "editor");
    else await givenBack(playwright, origin, project, member, take);
    if (take === "deactivated") await signInAgain(page, member);
    await shownAgain(page);
    await expect(page.locator(".view-only-mark")).toHaveCount(0);
    if (!(await list(page).isVisible())) await openList(page);
    await expect(saveAgain(page)).toBeVisible();
    expect(await sentBy(page, changes), "nothing goes by itself").toBe(1);
    await saveAgain(page).click();
    await expect(status(page)).toHaveText("Saved");
    expect(changes.sent.slice(1).map(({ changes: [{ action, item, version }] }) => [action, item, version])).toEqual([["rename", "floor", 1], ["add", "building", undefined], ["add", "floor", undefined]]);
    expect(logged(log, before)).toHaveLength(4);
  });
}

test("Names unsaved, and another member signs in in the dialog: nothing of them on the other's page, and none in the store (INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await withWalls(page, playwright, testInfo, "namesother", [{ name: "North" }]);
  const other = await person(playwright, origin, { email: `other-names-${testInfo.project.name}@example.test`, name: "Other names", projects: [{ projectId: project.id, role: "editor" }] });
  const log = logOf(project.id);
  const before = log().length;
  // A check would tell the page first (version 6 story 2.4), and its dialog would lie over the form.
  const checksThrough = await withoutChecks(page);
  await page.context().clearCookies();
  await showBuildings(page);
  await buildings(page).getByRole("button", { name: "Manage" }).click();
  await buildings(page).getByRole("button", { name: "Add floor" }).first().click();
  await buildings(page).getByRole("textbox").fill("Basement");
  await buildings(page).getByRole("textbox").press("Enter");
  await expect(dialogOf(page)).toBeVisible();
  await checksThrough();
  await dialogOf(page).getByLabel("Email").fill(other.email);
  await dialogOf(page).getByLabel("Password").fill(other.password);
  await dialogOf(page).getByRole("button", { name: "Sign in" }).click();
  await expect(dialogOf(page)).toHaveCount(0);
  await expect(page.locator("main.workspace")).toBeVisible();
  await expect(page.getByText("Basement")).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect(logged(log, before)).toEqual([]);
  expect(await sentBy(page, changes)).toBeLessThanOrEqual(1);
});

/** The page's clipboard, replaced by one that keeps the text. */
async function clipboard(page) {
  await page.evaluate(() => {
    window.copied = "";
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (text) => { window.copied = text; return Promise.resolve(); } } });
  });
  return () => page.evaluate(() => window.copied);
}
/** Two heights unsaved, the first change held on its way; then the account is deactivated and the page shown again. */
async function deactivatedWithTwo(page, playwright, testInfo, label) {
  const opened = await withWalls(page, playwright, testInfo, label, [{ name: "North" }, { name: "South" }]);
  await chooseWall(page, "North");
  const go = await heldBack(opened.changes, () => setHeight(page, "4"));
  await chooseWall(page, "South");
  await setHeight(page, "5");
  await expect(status(page)).toHaveText("Saving 2");
  await deactivate(playwright, opened.origin, opened.member);
  await shownAgain(page);
  return { ...opened, go };
}
const textOf = (name, height) => [`Wall: ${name}`, "Building A · Ground floor", ACCESS, `The height: ${height}`].join("\n");

for (const width of [1280, 375]) {
  test(`Deactivated, and the session read before the next save, ${width} wide: the dialog says that access has changed and offers both edits with Copy and Copy all, nothing else of the project, the sign-in form still there (E03-REQ-18; axe)`, async ({ page, playwright }, testInfo) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    const { project, changes, go } = await deactivatedWithTwo(page, playwright, testInfo, `dialog${width}`);
    const log = logOf(project.id);
    const before = log().length;
    const clip = await clipboard(page);
    await expect(dialogOf(page)).toBeVisible();
    await expect(accessList(page).locator("strong")).toHaveText(["North", "South"]);
    // The first is still on its way, so nothing says that it was not saved.
    await expect(accessList(page).locator("p").first()).toHaveText(DIALOG_MAY_BE);
    await go();
    await expect(accessList(page).locator("p").first()).toHaveText(DIALOG_NOT_SAVED);
    await expect(accessList(page).locator(".save-reason")).toHaveText([ACCESS, ACCESS]);
    await accessList(page).getByRole("button", { name: "Copy", exact: true }).first().click();
    await expect.poll(clip).toBe(textOf("North", 4));
    await accessList(page).getByRole("button", { name: "Copy all", exact: true }).click();
    await expect.poll(clip).toBe([textOf("North", 4), textOf("South", 5)].join("\n\n"));
    await expect(dialogOf(page).getByLabel("Email")).toBeVisible();
    await expect(dialogOf(page).getByRole("button", { name: "Sign in" })).toBeVisible();
    // The rest of the page is behind the dialog, out of reach.
    await expect(page.getByRole("region", { name: "Interactive site design map" })).toHaveCount(0);
    await expectAccessible(page, '[data-testid="session-ended"]');
    await expectSharedClasses(page, { within: '[data-testid="session-ended"]' });
    if (width === 375) {
      for (const button of await accessList(page).getByRole("button").all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
      expect(await dialogOf(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    }
    // Without a clipboard the text is shown.
    await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
    await accessList(page).getByRole("button", { name: "Copy all", exact: true }).click();
    await expect(accessList(page).getByRole("textbox")).toHaveValue([textOf("North", 4), textOf("South", 5)].join("\n\n"));
    await accessList(page).getByRole("button", { name: "Close the text" }).click();
    await expect(accessList(page).getByRole("textbox")).toHaveCount(0);
    await accessList(page).getByRole("button", { name: "Copy all", exact: true }).click();
    await expect(accessList(page).getByRole("textbox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(accessList(page).getByRole("textbox")).toHaveCount(0);
    await expect(accessList(page).getByRole("button", { name: "Copy all", exact: true })).toBeFocused();
    await expect(dialogOf(page)).toBeVisible();
    expect(changes.sent).toHaveLength(1);
    expect(logged(log, before)).toEqual([]);
  });
}

test("A session that only expired, with an edit unsaved, the person made a Viewer before: the dialog as it was, without the list (E03-REQ-18; INV-1)", async ({ page, playwright, context }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "expired", [{ name: "North" }]);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await setRole(playwright, origin, project, member, "viewer");
  await go();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  // A check would tell the page first (version 6 story 2.4), and the page would not read the project.
  await withoutChecks(page);
  await context.clearCookies();
  const reading = page.waitForResponse((response) => new URL(response.url()).pathname === PROJECT_PATH && response.status() === 401);
  await shownAgain(page);
  await expect(dialogOf(page)).toBeVisible();
  await reading;
  await page.evaluate(() => fetch("/api/v1/setup/state", { headers: { "x-site-survey-design": "1" } }));
  await expect(dialogOf(page).getByLabel("Email")).toBeVisible();
  await expect(accessList(page)).toHaveCount(0);
  await expect(dialogOf(page)).not.toContainText("access has changed");
  expect(logged(logOf(project.id), 0).filter(([action]) => action === "change"), "nothing was changed").toEqual([]);
});

test("A session that only expired, still an Editor, with a change on its way: the dialog without the list, and the change is not sent again under it (E03-REQ-18; INV-1)", async ({ page, playwright, context }, testInfo) => {
  const { project, changes } = await withWalls(page, playwright, testInfo, "expirededitor", [{ name: "North" }]);
  const log = logOf(project.id);
  const before = log().length;
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  // A check would tell the page first (version 6 story 2.4), and the page would not read the project.
  await withoutChecks(page);
  await context.clearCookies();
  const reading = page.waitForResponse((response) => new URL(response.url()).pathname === PROJECT_PATH && response.status() === 401);
  await go();
  await expect(dialogOf(page)).toBeVisible();
  await reading;
  // What the answer brings about has been done.
  expect(await sentBy(page, changes)).toBe(1);
  await page.waitForTimeout(1000);
  await expect(accessList(page)).toHaveCount(0);
  expect(await sentBy(page, changes)).toBe(1);
  expect(logged(log, before)).toEqual([]);
});

test("A deactivated person who stays on the page gets the list also when the first reading of why fails (E03-REQ-18)", async ({ page, playwright }, testInfo) => {
  const { origin, member, changes } = await withWalls(page, playwright, testInfo, "whyfails", [{ name: "North" }]);
  await chooseWall(page, "North");
  await heldBack(changes, () => setHeight(page, "4"));
  let dropped = 0;
  await page.route((url) => url.pathname === PROJECT_PATH, (route) => (dropped++ === 0 ? route.abort("connectionreset") : route.continue()));
  await deactivate(playwright, origin, member);
  await shownAgain(page);
  await expect(accessList(page).locator("strong")).toHaveText(["North"]);
  expect(dropped).toBeGreaterThan(1);
});

test("The list goes while what another tab said of the session cannot be read, and comes back once it is (E03-REQ-18; INV-1)", async ({ page, playwright }, testInfo) => {
  const { go } = await deactivatedWithTwo(page, playwright, testInfo, "unread");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  const sessionRead = (url) => url.pathname === "/api/v1/session";
  await page.route(sessionRead, (route) => route.abort("connectionreset"));
  await page.evaluate(() => new BroadcastChannel("site-survey-design-session").postMessage({ kind: "session-changed" }));
  await expect(accessList(page)).toHaveCount(0);
  await expect(dialogOf(page)).toBeVisible();
  await page.unroute(sessionRead);
  await expect(accessList(page).locator("strong")).toHaveCount(2);
});

const sessionRead = (url) => url.pathname === "/api/v1/session";
/** The words of the dialog and the names of everything in it. */
const saidInDialog = (page) => dialogOf(page).evaluate((dialog) => dialog.outerHTML);
async function otherMember(playwright, testInfo, origin, project, label) {
  return person(playwright, origin, { email: `accesslost-${label}-${testInfo.project.name}-${testInfo.repeatEachIndex}@example.test`, name: `${label} Member`, projects: [{ projectId: project.id, role: "editor" }] });
}
/** Sends the dialog's sign-in form for `member`. */
async function sendSignIn(page, member) {
  const dialog = dialogOf(page);
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
}

test("Another member signs in in the dialog: the list and every word of the edits go from the dialog while the session is not yet read, and stay gone when it cannot be (E03-REQ-18; INV-1)", async ({ page, playwright }, testInfo) => {
  // One edit: what is told of it to a screen reader, in the dialog too, has its item's name.
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "uncheckable", [{ name: "North" }]);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await deactivate(playwright, origin, member);
  await shownAgain(page);
  await expect(accessList(page).locator("strong")).toHaveText(["North"]);
  await go();
  await expect.poll(() => saidInDialog(page)).toContain("North:");
  const other = await otherMember(playwright, testInfo, origin, project, "Unchecked");
  let answer;
  await page.route(sessionRead, (route) => new Promise((resolve) => { answer = async () => { await route.abort("connectionreset"); resolve(); }; }));
  await sendSignIn(page, other);
  await expect.poll(() => Boolean(answer), "the reading after the sign-in is held").toBe(true);
  // At once: the held reading gives up by itself after a while, and the list is gone then in any case.
  expect(await accessList(page).count()).toBe(0);
  expect(await saidInDialog(page)).not.toContain("North");
  await answer();
  await expect(dialogOf(page).getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(accessList(page)).toHaveCount(0);
  expect(await saidInDialog(page)).not.toContain("North");
});

test("The dialog with the list, and another member signs in in it: the list goes with the page, and nothing of it is on the other's page (E03-REQ-18; INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes, go } = await deactivatedWithTwo(page, playwright, testInfo, "another");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  const other = await otherMember(playwright, testInfo, origin, project, "Other");
  await signInAgain(page, other);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(page.locator(".access-list")).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  await openList(page);
  await expect(rows(page)).toHaveCount(0);
  expect(changes.sent).toHaveLength(1);
});

test("A sign-in in the dialog whose reply is lost takes the list away until the session is read as signed out, and tells the other tabs (E03-REQ-18; INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin, project, go } = await deactivatedWithTwo(page, playwright, testInfo, "lostsignin");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  const other = await otherMember(playwright, testInfo, origin, project, "Unheard");
  // What another tab of this browser hears.
  await page.evaluate(() => {
    window.heard = [];
    new BroadcastChannel("site-survey-design-session").onmessage = ({ data }) => window.heard.push(data.kind);
  });
  await page.route((url) => url.pathname === "/api/v1/session/sign-in", (route) => route.abort("connectionreset"));
  let answer;
  await page.route(sessionRead, (route) => new Promise((resolve) => { answer = async () => { await route.continue(); resolve(); }; }));
  await sendSignIn(page, other);
  await expect.poll(() => Boolean(answer)).toBe(true);
  expect(await accessList(page).count()).toBe(0);
  expect(await saidInDialog(page)).not.toMatch(/North|South/);
  await expect.poll(() => page.evaluate(() => window.heard)).toContain("session-changed");
  await page.unroute(sessionRead);
  await answer();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
});

test("A second step in the dialog whose reply is lost takes the list away until the session is read (E03-REQ-18; INV-1)", async ({ page, playwright }, testInfo) => {
  const { go } = await deactivatedWithTwo(page, playwright, testInfo, "laststep");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  // The password step answers that a code is wanted, and the code's reply is lost: nothing of it reaches the server.
  await page.route((url) => url.pathname === "/api/v1/session/sign-in", (route) => route.fulfill({ json: { secondStep: true } }));
  await page.route((url) => url.pathname === "/api/v1/session/second-step", (route) => route.abort("connectionreset"));
  await sendSignIn(page, { email: "second@example.test", password: "any words at all" });
  await expect(dialogOf(page).getByLabel("Code")).toBeVisible();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  let answer;
  await page.route(sessionRead, (route) => new Promise((resolve) => { answer = async () => { await route.continue(); resolve(); }; }));
  await dialogOf(page).getByLabel("Code").fill("123456");
  await dialogOf(page).getByLabel("Code").press("Enter");
  await expect.poll(() => Boolean(answer)).toBe(true);
  expect(await accessList(page).count()).toBe(0);
  await page.unroute(sessionRead);
  await answer();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
});

test("Under the dialog, a reading of the session that was not answered is made again at once as the network is back (E03-REQ-18)", async ({ page, playwright }, testInfo) => {
  const { go } = await deactivatedWithTwo(page, playwright, testInfo, "networkback");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  // The page's own wait for the next reading never ends.
  await page.evaluate(() => {
    window.waited = 0;
    const later = window.setTimeout;
    window.setTimeout = (run, delay, ...rest) => (run?.waitFor === "session" ? ((window.waited += 1), 0) : later(run, delay, ...rest));
  });
  let reads = 0;
  await page.route(sessionRead, (route) => { reads += 1; return route.abort("connectionreset"); });
  await page.evaluate(() => new BroadcastChannel("site-survey-design-session").postMessage({ kind: "session-changed" }));
  await expect.poll(() => page.evaluate(() => window.waited)).toBe(1);
  expect(reads).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => reads).toBe(2);
});

test("A sign-in in the dialog whose reading says that nobody is signed in leaves the list there (E03-REQ-18)", async ({ page, playwright }, testInfo) => {
  const { origin, project, go } = await deactivatedWithTwo(page, playwright, testInfo, "laterout");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  const other = await otherMember(playwright, testInfo, origin, project, "Gone");
  await page.route(sessionRead, (route) => route.fulfill({ json: { signedIn: false, installationName: "Second", passwordResetByEmail: false } }));
  const read = page.waitForResponse((response) => sessionRead(new URL(response.url())));
  await sendSignIn(page, other);
  await read;
  await expect(accessList(page).locator("strong")).toHaveCount(2);
});

/** Records what another tab of this browser hears, into `window.heard`. */
const listen = (page) => page.evaluate(() => {
  window.heard = [];
  new BroadcastChannel("site-survey-design-session").onmessage = ({ data }) => window.heard.push(data.kind);
});

test("Under the dialog, an older answer of signed out does not bring the list back while another tab's sign-in is still to be read (E03-REQ-18; INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin, project, go } = await deactivatedWithTwo(page, playwright, testInfo, "olderanswer");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  const other = await otherMember(playwright, testInfo, origin, project, "Elsewhere");
  const held = [];
  await page.route(sessionRead, (route) => void held.push(route));
  await sendSignIn(page, other);
  await expect.poll(() => held.length).toBe(1);
  await page.evaluate(() => new BroadcastChannel("site-survey-design-session").postMessage({ kind: "session-changed" }));
  await sentBy(page, { sent: [] });
  await held[0].fulfill({ json: { signedIn: false, installationName: "Second", passwordResetByEmail: false } });
  await expect.poll(() => held.length).toBe(2);
  await sentBy(page, { sent: [] });
  expect(await accessList(page).count()).toBe(0);
});

test("Under the dialog, a page shown again while an answer of signed out is on its way does not keep the list away (E03-REQ-18)", async ({ page, playwright }, testInfo) => {
  const { origin, project, go } = await deactivatedWithTwo(page, playwright, testInfo, "shownmeanwhile");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  const other = await otherMember(playwright, testInfo, origin, project, "Meanwhile");
  const held = [];
  await page.route(sessionRead, (route) => void held.push(route));
  await sendSignIn(page, other);
  await expect.poll(() => held.length).toBe(1);
  await shownAgain(page);
  await held[0].fulfill({ json: { signedIn: false, installationName: "Second", passwordResetByEmail: false } });
  await expect.poll(() => held.length).toBe(2);
  await expect(accessList(page).locator("strong")).toHaveCount(2);
});

test("The list goes from the dialog as a sign-in's success begins, before its body is there (E03-REQ-18; INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin, project, go } = await deactivatedWithTwo(page, playwright, testInfo, "begins");
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(2);
  const other = await otherMember(playwright, testInfo, origin, project, "Stalled");
  // The reply's headers reach the page at once, and its body never.
  await page.evaluate(() => {
    const real = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const reply = await real(input, init);
      if (!String(input).endsWith("/api/v1/session/sign-in")) return reply;
      window.begun = true;
      return new Response(new ReadableStream({}), { status: reply.status, headers: reply.headers });
    };
  });
  await sendSignIn(page, other);
  await page.waitForFunction(() => window.begun);
  await sentBy(page, { sent: [] });
  expect(await accessList(page).count()).toBe(0);
});

test("The sign-in page goes while a second step is on its way: the other tabs are told (INV-1)", async ({ page, context, playwright }, testInfo) => {
  const { origin, member } = await withWalls(page, playwright, testInfo, "stepleft", [{ name: "North" }]);
  // The full sign-in page. The dialog cannot go while a second step is on its way: it holds back every reading of the session.
  await context.clearCookies();
  await page.goto(origin);
  await page.route((url) => url.pathname === "/api/v1/session/sign-in", (route) => route.fulfill({ json: { secondStep: true } }));
  let step;
  await page.route((url) => url.pathname === "/api/v1/session/second-step", (route) => void (step = route));
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password", { exact: true }).fill("any words at all");
  await page.getByLabel("Password", { exact: true }).press("Enter");
  await page.getByLabel("Code").fill("123456");
  await page.getByLabel("Code").press("Enter");
  await expect.poll(() => Boolean(step)).toBe(true);
  await listen(page);
  // A reviewer link arrives by the address, and the review page takes the sign-in page's place.
  await page.evaluate((link) => { location.hash = link; }, `#review=${"a".repeat(32)}.${"b".repeat(64)}`);
  await expect(page.getByLabel("Code")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.heard)).toContain("session-changed");
});

test("A removed member who signs in again in the dialog is told what a look finds now, not that it waits for the sign-in (E03-REQ-39; E01-REQ-55)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "removedagain", [{ name: "North" }]);
  await showBuildings(page);
  await buildings(page).getByRole("button", { name: "Manage" }).click();
  await buildings(page).getByRole("button", { name: "Add floor" }).first().click();
  await buildings(page).getByRole("textbox").fill("Basement");
  const drop = await heldBack(changes, () => buildings(page).getByRole("button", { name: "Add", exact: true }).click());
  await drop((route) => route.abort("connectionreset"));
  await expect(status(page)).toHaveText("Unsaved 1");
  // The project cannot be read as the person is removed, so the floor cannot be looked for.
  const projectRead = (url) => url.pathname === PROJECT_PATH;
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await setRole(playwright, origin, project, member, null);
  await page.route(projectRead, (route) => route.abort("connectionreset"));
  await go();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await openList(page);
  await expect(rowNamed(page, "Basement").locator(".save-reason")).toHaveText(MAY_BE);
  // A check finds no such project for the person; the look for the floor does not get through, and is put off again.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".connection-banner")).toHaveText("You no longer have access to this project. What you see here is not kept up to date.");
  await sentBy(page, changes);
  await context.clearCookies();
  await shownAgain(page);
  await expect(dialogOf(page)).toBeVisible();
  await page.unroute(projectRead);
  await signInAgain(page, member);
  await expect(rowNamed(page, "Basement").locator(".save-reason")).toHaveText(NO_MEMBER);
});

test("A dialog that opens while the session cannot be read shows none of the edits until a reading says that nobody is signed in (E03-REQ-18, 20; INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin, member, changes } = await withWalls(page, playwright, testInfo, "dialogunread", [{ name: "North" }, { name: "South" }]);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await deactivate(playwright, origin, member);
  const isSession = (url) => new URL(url).pathname === "/api/v1/session";
  await page.route(isSession, (route) => route.abort("connectionreset"));
  await go();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await page.evaluate(() => {
    const channel = new BroadcastChannel("site-survey-design-session");
    channel.postMessage({ kind: "session-changed" });
    channel.postMessage({ kind: "signed-out" });
  });
  await expect(dialogOf(page)).toBeVisible();
  await expect(accessList(page)).toHaveCount(0);
  await expect(dialogOf(page)).not.toContainText("North");
  await page.unroute(isSession);
  // Read again by itself, and nobody is signed in.
  await expect(accessList(page).locator("strong")).toHaveCount(1, { timeout: 45_000 });
});

test("A deactivated person's list is shown, then another tab signs out: it goes while the session cannot be read, and is back and stays once nobody is signed in (E03-REQ-18, 20; INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin, member, changes } = await withWalls(page, playwright, testInfo, "unchecked", [{ name: "North" }, { name: "South" }]);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await deactivate(playwright, origin, member);
  await go();
  await expect(accessList(page).locator("strong")).toHaveCount(1);
  const isSession = (url) => new URL(url).pathname === "/api/v1/session";
  await page.route(isSession, (route) => route.abort("connectionreset"));
  // The other tab's sign-out: it clears the cookie that both tabs have.
  const signedOut = await page.request.post(`${origin}/api/v1/session/sign-out`, { headers: { origin, ...APP }, data: {} });
  expect(signedOut.ok()).toBe(true);
  await page.evaluate(() => {
    const channel = new BroadcastChannel("site-survey-design-session");
    channel.postMessage({ kind: "session-changed" });
    channel.postMessage({ kind: "signed-out" });
  });
  await expect(accessList(page)).toHaveCount(0);
  await expect(dialogOf(page)).not.toContainText("North");
  await page.unroute(isSession);
  // Read again by itself, and nobody is signed in.
  await expect(accessList(page).locator("strong")).toHaveCount(1, { timeout: 45_000 });
  await expect(dialogOf(page)).toContainText("Your account has been deactivated, so you cannot sign in again.");
  // A return to the page asks nothing that would take it back.
  await shownAgain(page);
  await expect(accessList(page).locator("strong")).toHaveCount(1);
  await expect(dialogOf(page)).not.toContainText("Sign in again to carry on.");
});

test("Deactivated with a wall that someone else changed among the edits: the dialog names no other cause than the change, asks for no reload and no sign-in (E03-REQ-18; INV-5)", async ({ page, playwright }, testInfo) => {
  const { origin, member, changes, other } = await withWalls(page, playwright, testInfo, "stale", [{ name: "North" }, { name: "South" }]);
  // A check would tell the page of the change before the edit is made (version 6 story 2.4), so none is answered.
  await withoutChecks(page);
  await chooseWall(page, "South");
  const first = await heldBack(changes, () => setHeight(page, "5"));
  await other("South", { action: "change", values: { height: 9 } });
  await first();
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  await deactivate(playwright, origin, member);
  const clip = await clipboard(page);
  await go();
  await shownAgain(page);
  await expect(accessList(page).locator(".save-reason")).toHaveText(["not saved: someone else changed this.", ACCESS]);
  await expect(accessList(page).locator("p").first(), "the other was refused for another cause").toHaveText(DIALOG_MAY_BE);
  await accessList(page).getByRole("button", { name: "Copy all", exact: true }).click();
  await expect.poll(clip).toContain("someone else changed this.");
  expect(await clip()).not.toContain("Reload");
  await expect(dialogOf(page)).not.toContainText("Reload");
  await expect(dialogOf(page)).not.toContainText("Sign in again to carry on.");
  await expect(dialogOf(page)).toContainText("Your account has been deactivated, so you cannot sign in again.");
});
