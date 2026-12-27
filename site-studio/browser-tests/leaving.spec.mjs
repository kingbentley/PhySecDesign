import { expect, test } from "@playwright/test";
import { refusalFor } from "./answer-in-turn.mjs";
import { png } from "./drawing-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  CHANGE_PATH, answered, changesOf, chooseWall, expectAccessible, heightShown, heldBack, holdTimers, open, setHeight, status, store, withWalls as withWallsFor,
} from "./wall-helpers.mjs";
import { clickMap, field, inspector, map, mapStill, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// Leaving never loses an edit unasked (version 6 story 2.3, story 1; E03-REQ-01 to 05): the browser's leave-page warning,
// the warning before signing out, and the page kept under the session-ended dialog after a sign-out in another tab.
// Against the real built Worker, with real accounts and projects on each browser project's second sign-in server. A reply
// is held back or answered by the test. Every password here is made up for the test.

test.describe.configure({ timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const HEADING = "Sign out and lose what is not saved?";
const NAME_HEADING = "Sign out and remove your unsaved change?";
const NAME_TEXT = "Your name change on My account has not been saved. Signing out removes it from this browser.";
const ONE = "1 edit of this project may not be saved. If you sign out, this page forgets it.";
const TWO = "2 edits of this project may not be saved. If you sign out, this page forgets them.";
const BEGUN = "What you have begun and not finished is lost.";
const BEGUN_TOO = "What you have begun and not finished is lost too.";
const NOT_CONFIRMED = "You may still be signed in. Sign out again.";
const SIGN_OUT_PATH = "/api/v1/session/sign-out";
const WIDTHS = { 1280: { width: 1280, height: 800 }, 375: { width: 375, height: 812 } };
const APP = { "x-site-survey-design": "1" };

const withWalls = (page, playwright, testInfo, label, names, more) => withWallsFor(page, playwright, testInfo, label, names, { spec: "leaving", ...more });
const endedDialog = (page) => page.getByRole("dialog", { name: "Your session has ended" });
const setupDialog = (page) => page.getByRole("dialog", { name: "Set up two-step verification" });
const warning = (page) => page.locator(".signout-warning");
const lines = (page) => warning(page).locator(".signout-warning-text");
const floors = (page) => page.getByRole("region", { name: "Project buildings and floors", includeHidden: true });

test.beforeEach(async ({ page, request, context }, testInfo) => {
  await stayLocal(context);
  await useOwnAddress(page, testInfo);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

/** Whether the browser would now be asked to warn before the page is left. */
const warns = (page) => page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));

/** The ways out, each begun a moment later so that the call returns before the browser asks. */
const WAYS = {
  reload: (page) => page.evaluate(() => { setTimeout(() => location.reload()); }),
  link: (page) => page.evaluate(() => { setTimeout(() => { const link = Object.assign(document.createElement("a"), { href: "/projects" }); document.body.append(link); link.click(); }); }),
  close: (page) => page.close({ runBeforeUnload: true }),
};
/** Takes a way out; the browser asks, and the person stays, or with `leave` goes. */
async function asked(page, way, { leave = false } = {}) {
  const dialog = page.waitForEvent("dialog");
  await way(page);
  const shown = await dialog;
  expect(shown.type()).toBe("beforeunload");
  await (leave ? shown.accept() : shown.dismiss());
}
/** Reloads the page, which must not be asked about. */
async function leavesFreely(page) {
  const asks = [];
  const heard = (dialog) => { asks.push(dialog.type()); dialog.accept(); };
  page.on("dialog", heard);
  await page.reload();
  page.off("dialog", heard);
  expect(asks).toEqual([]);
}

// A wall's height in each state in which it is not saved.
const STATES = {
  refused: async (page, changes) => {
    const refuse = await heldBack(changes, () => setHeight(page, "4"));
    await refuse(refusalFor("invalid_input", { field: "changes.0.values.height" }));
    return "Unsaved 1";
  },
  "on its way": async (page, changes) => {
    await heldBack(changes, () => setHeight(page, "4"));
    return "Saving 1";
  },
  "without an answer": async (page) => {
    await page.route((url) => new URL(url).pathname === CHANGE_PATH, (route) => route.abort("connectionreset"));
    await setHeight(page, "4");
    return "Unsaved 1";
  },
  "half typed": async (page) => {
    await holdTimers(page, 2000);
    await heightShown(page).fill("4");
    return "Unsaved 1";
  },
};

for (const [width, size] of Object.entries(WIDTHS)) {
  for (const [name, make] of Object.entries(STATES)) {
    test(`A wall's height ${name}, ${width} wide: reload, a link and closing the tab each ask; staying leaves page and edit, leaving goes (E03-REQ-01)`, async ({ page, playwright }, testInfo) => {
      await page.setViewportSize(size);
      const made = await withWalls(page, playwright, testInfo, `ask${width}${name.replaceAll(" ", "")}`, [{ name: "North" }]);
      const { origin, project } = made;
      let { changes } = made;
      const change = (url) => new URL(url).pathname === CHANGE_PATH;
      const again = async () => {
        await chooseWall(page, "North");
        const says = await make(page, changes);
        await expect(status(page)).toHaveText(says);
        return says;
      };
      const says = await again();
      await page.evaluate(() => { window.stayed = true; });
      for (const way of Object.values(WAYS)) {
        await asked(page, way);
        await expect(status(page)).toHaveText(says);
        await expect(heightShown(page)).toHaveValue("4");
        expect(await page.evaluate(() => window.stayed)).toBe(true);
      }
      await asked(page, WAYS.reload, { leave: true });
      await expect.poll(() => page.evaluate(() => window.stayed).catch(() => true)).toBeUndefined();
      await expect(status(page)).toHaveText("Saved");
      // Again for the link and for closing the tab: what the last run did to the requests is taken back first.
      for (const way of ["link", "close"]) {
        await page.unroute(change);
        await open(page, origin, project);
        await expect(status(page)).toHaveText("Saved");
        changes = await changesOf(page);
        await chooseWall(page, "North");
        await setHeight(page, "3");
        await expect(status(page)).toHaveText("Saved");
        await again();
        if (way === "link") {
          await asked(page, WAYS.link, { leave: true });
          await expect(page).toHaveURL(`${origin}/projects`);
        } else {
          const closed = page.waitForEvent("close");
          await asked(page, WAYS.close, { leave: true });
          await closed;
        }
      }
    });
  }
}

const panel = async (page) => {
  const button = page.getByRole("button", { name: "Properties", exact: true });
  if ((await button.isVisible()) && (await button.getAttribute("aria-pressed")) !== "true") await button.click();
};
/** Pins a note at `at` of the map and writes `title` in its form, without saving. */
async function beginNote(page, title, at = [0.6, 0.3]) {
  await pressTool(page, "Survey");
  await clickMap(page, at);
  await panel(page);
  await field(inspector(page), "Survey title").fill(title);
}
/** Manage, then the form that renames "Ground floor"; a phone's project panel is opened for it. */
async function floorForm(page) {
  const project = page.getByRole("button", { name: "Project & layers", exact: true });
  if ((await project.isVisible()) && (await project.getAttribute("aria-pressed")) !== "true") await project.click();
  await press(floors(page).getByRole("button", { name: "Manage", includeHidden: true }));
  await press(floors(page).getByRole("button", { name: "Rename floor Ground floor", includeHidden: true }));
  return floors(page).getByRole("textbox", { name: "Floor name", includeHidden: true });
}
/** Types into a field as a person does, which the browser counts as something done on the page. */
async function typed(page, locator, text) {
  await locator.evaluate((element) => element.focus());
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(text);
}
/** Each kind of unfinished work: begun, then ended by its own control, saved where `saves` says so. */
const BEGUN_WORK = {
  "a wall half drawn": {
    begin: async (page) => { await pressTool(page, "Wall"); await clickMap(page, [0.3, 0.3]); },
    end: async (page) => { await panel(page); await pressIn(inspector(page), "Cancel"); },
  },
  "a route": {
    devices: true,
    begin: async (page) => { await pressTool(page, "Cable"); await clickMap(page, [0.5, 0.5]); },
    end: async (page) => { await panel(page); await answered(page, () => pressIn(inspector(page), "Save route")); },
  },
  "a zone": {
    begin: async (page) => { await pressTool(page, "Zone"); await clickMap(page, [0.25, 0.25], [0.45, 0.25], [0.35, 0.4]); },
    end: async (page) => { await panel(page); await answered(page, () => pressIn(inspector(page), "Save zone")); },
  },
  "an analysis area": {
    begin: async (page) => { await pressTool(page, "Coverage"); await panel(page); await pressIn(inspector(page), "Draw area"); await clickMap(page, [0.2, 0.2]); },
    end: async (page) => { await panel(page); await pressIn(inspector(page), "Cancel"); },
  },
  "a wall's shape drawn anew": {
    begin: async (page) => { await chooseWall(page, "North"); await panel(page); await pressIn(inspector(page), "Edit shape"); await clickMap(page, [0.3, 0.3]); },
    end: async (page) => { await panel(page); await pressIn(inspector(page), "Cancel"); },
  },
  "an alignment begun": {
    drawing: true,
    begin: async (page) => { await panel(page); await pressIn(inspector(page), "Two-point alignment"); await expect(page.locator(".alignment-points")).toBeAttached(); },
    end: async (page) => { await pressIn(inspector(page), "Cancel two-point alignment"); },
  },
  "a new note with a title typed": {
    begin: (page) => beginNote(page, "Door"),
    end: async (page) => { await answered(page, () => pressIn(inspector(page), "Save survey note")); },
  },
  "a saved note with a changed text": {
    note: true,
    begin: async (page) => { await press(sidebar(page).locator(".survey-note-list button")); await panel(page); await typed(page, field(inspector(page), "Installation notes"), "Changed"); },
    end: async (page) => { await pressIn(inspector(page), "Cancel"); },
  },
  "a floor's name typed in its form": {
    begin: async (page) => { await typed(page, await floorForm(page), "Basement"); },
    end: async (page) => { await press(floors(page).getByRole("button", { name: "Cancel", includeHidden: true })); },
  },
};

for (const [name, work] of Object.entries(BEGUN_WORK)) {
  test(`Nothing unsaved and ${name}: the warning, and none once it is ended (E03-REQ-02, 03)`, async ({ page, playwright }, testInfo) => {
    const { origin, project } = await withWalls(page, playwright, testInfo, `begun${Object.keys(BEGUN_WORK).indexOf(name)}`, [{ name: "North" }]);
    if (work.devices) {
      for (const at of [[0.3, 0.6], [0.7, 0.6]]) await answered(page, async () => { await pressTool(page, "Camera"); await clickMap(page, at); });
    }
    if (work.drawing) {
      await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("plan.png", 400, 300)));
    }
    if (work.note) {
      await beginNote(page, "Entrance");
      await answered(page, () => pressIn(inspector(page), "Save survey note"));
      await open(page, origin, project);
    }
    await expect(status(page)).toHaveText("Saved");
    expect(await warns(page), "before it is begun").toBe(false);
    await mapStill(page);
    await work.begin(page);
    await expect(status(page)).toHaveText("Saved");
    await expect.poll(() => warns(page)).toBe(true);
    await asked(page, WAYS.reload);
    expect(await warns(page), "staying leaves it begun").toBe(true);
    await work.end(page);
    await expect(status(page)).toHaveText("Saved");
    await expect.poll(() => warns(page)).toBe(false);
    await leavesFreely(page);
  });
}

test("No warning with everything Saved, a note opened and not changed, a note's form and a floor's form with nothing typed, a name typed back, for a Viewer, or on the projects list (E03-REQ-03)", async ({ page, playwright, browser }, testInfo) => {
  const { origin, project } = await withWalls(page, playwright, testInfo, "nocause", [{ name: "North" }]);
  await chooseWall(page, "North");
  await setHeight(page, "4");
  await expect(status(page)).toHaveText("Saved");
  await leavesFreely(page);

  await beginNote(page, "");
  await expect(field(inspector(page), "Survey title")).toBeAttached();
  expect(await warns(page), "a new note with nothing typed").toBe(false);
  await typed(page, field(inspector(page), "Survey title"), "Door");
  await expect.poll(() => warns(page)).toBe(true);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await expect.poll(() => warns(page), "typed and taken out again").toBe(false);
  await typed(page, field(inspector(page), "Survey title"), "Entrance");
  await answered(page, () => pressIn(inspector(page), "Save survey note"));
  await open(page, origin, project);
  await press(sidebar(page).locator(".survey-note-list button"));
  await panel(page);
  await expect(field(inspector(page), "Survey title")).toHaveValue("Entrance");
  expect(await warns(page), "a note opened and not changed").toBe(false);

  const name = await floorForm(page);
  await expect(name).toHaveValue("Ground floor");
  expect(await warns(page), "a form opened with nothing typed").toBe(false);
  await typed(page, name, "Ground floors");
  await expect.poll(() => warns(page)).toBe(true);
  await page.keyboard.press("Backspace");
  await expect.poll(() => warns(page), "the name typed back").toBe(false);
  await leavesFreely(page);

  const viewer = await person(playwright, origin, { email: emailFor("nocauseviewer", testInfo, "leaving"), name: "Leaving Viewer", projects: [{ projectId: project.id, role: "viewer" }] });
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    await stayLocal(context);
    const theirs = await context.newPage();
    await signInThroughApi(context, origin, viewer);
    await open(theirs, origin, project);
    await press(sidebar(theirs).locator(".survey-note-list button"));
    await theirs.mouse.click(2, 2);
    expect(await warns(theirs), "a Viewer").toBe(false);
    await leavesFreely(theirs);
    await theirs.goto(`${origin}/projects`);
    await theirs.mouse.click(2, 2);
    expect(await warns(theirs), "the projects list").toBe(false);
    await leavesFreely(theirs);
  } finally {
    await context.close();
  }
});

test("The page loads again by itself for another account with an edit unsaved: the browser does not ask (E03-REQ-03)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await withWalls(page, playwright, testInfo, "reloadas", [{ name: "North" }]);
  const other = await person(playwright, origin, { email: emailFor("reloadasother", testInfo, "leaving"), name: "Leaving Other", projects: [{ projectId: project.id, role: "editor" }] });
  await chooseWall(page, "North");
  await heldBack(changes, () => setHeight(page, "4"));
  await expect.poll(() => warns(page)).toBe(true);
  const asks = [];
  page.on("dialog", (dialog) => { asks.push(dialog.type()); dialog.accept(); });
  await signInThroughApi(page.context(), origin, other);
  await page.evaluate(() => { window.stayed = true; document.dispatchEvent(new Event("visibilitychange")); });
  await expect(page.getByTestId("account-name")).toHaveText("Leaving Other");
  await expect.poll(() => page.evaluate(() => window.stayed)).toBeUndefined();
  expect(asks).toEqual([]);
});

const openMenu = async (page) => {
  const trigger = page.getByRole("button", { name: /^Account:/ });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
};
async function pressSignOut(page) {
  await openMenu(page);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
}
const signInHeading = (page) => page.getByRole("heading", { name: /^Sign in/ });
/** Nothing of the project in the browser's storage, where this story writes nothing. */
const stored = (page) => page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]));
/** Two walls' heights on their way. */
async function twoHeld(page, changes) {
  await chooseWall(page, "North");
  await heldBack(changes, () => setHeight(page, "4"));
  changes.hold = true;
  await chooseWall(page, "South");
  await setHeight(page, "5");
  await expect(status(page)).toHaveText("Saving 2");
}

for (const [width, size] of Object.entries(WIDTHS)) {
  test(`Sign out in the menu with two edits unsaved, ${width} wide: named, Cancel keeps page, session and edits; confirmed, signed out with no browser warning and nothing kept (E03-REQ-04; axe)`, async ({ page, playwright }, testInfo) => {
    await page.setViewportSize(size);
    const { changes } = await withWalls(page, playwright, testInfo, `menu${width}`, [{ name: "North" }, { name: "South" }]);
    await twoHeld(page, changes);
    await pressSignOut(page);
    await expect(warning(page).getByRole("heading", { name: HEADING })).toBeFocused();
    await expect(lines(page)).toHaveText([TWO]);
    await expectAccessible(page, ".account-panel");
    await warning(page).getByRole("button", { name: "Cancel" }).click();
    await expect(warning(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeFocused();
    await expect(status(page)).toHaveText("Saving 2");
    await expect(heightShown(page)).toHaveValue("5");
    await expect(page.getByTestId("account-name")).toBeVisible();
    await expect(endedDialog(page)).toHaveCount(0);

    const asks = [];
    page.on("dialog", (dialog) => { asks.push(dialog.type()); dialog.accept(); });
    await pressSignOut(page);
    await warning(page).getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(signInHeading(page)).toBeVisible();
    expect(asks).toEqual([]);
    expect(await warns(page)).toBe(false);
    expect(await stored(page)).not.toMatch(/North|South|unsaved/);
  });
}

test("Sign out with one edit on its way and one without an answer: both are counted and neither is called not saved; unconfirmed, the edits stay on the page (E03-REQ-04, INV-5)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "noanswer", [{ name: "North" }, { name: "South" }]);
  await chooseWall(page, "North");
  const lose = await heldBack(changes, () => setHeight(page, "4"));
  changes.hold = true;
  await lose((route) => route.abort("connectionreset"));
  await expect(status(page)).toHaveText("Unsaved 1");
  await chooseWall(page, "South");
  await setHeight(page, "5");
  // One Unsaved and one Saving: the header counts the worst first.
  await expect(status(page)).toHaveText("Unsaved 1");
  await pressSignOut(page);
  await expect(lines(page)).toHaveText([TWO]);
  expect(await warning(page).textContent()).not.toContain("not saved.");

  await page.route((url) => new URL(url).pathname === SIGN_OUT_PATH, (route) => route.abort("connectionreset"));
  await warning(page).getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: NOT_CONFIRMED })).toBeVisible();
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(heightShown(page)).toHaveValue("5");
  await expect.poll(() => warns(page)).toBe(true);
});

test("Sign out with only unfinished work, then with an unsaved name too: says that it is lost, names both; with everything Saved it signs out without asking; a warning with nothing left to lose goes (E03-REQ-04)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "begunout", [{ name: "North" }]);
  await pressTool(page, "Wall");
  await clickMap(page, [0.3, 0.3]);
  await pressSignOut(page);
  await expect(warning(page).getByRole("heading", { name: HEADING })).toBeVisible();
  await expect(lines(page)).toHaveText([BEGUN]);
  await warning(page).getByRole("button", { name: "Cancel" }).click();

  await openMenu(page);
  await page.getByRole("button", { name: "My account" }).click();
  const account = page.getByRole("dialog", { name: "My account" });
  await account.getByLabel("Name", { exact: true }).fill("Another Name");
  await account.getByRole("button", { name: "Close" }).click();
  await pressSignOut(page);
  await expect(lines(page)).toHaveText([BEGUN_TOO, NAME_TEXT]);
  await warning(page).getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(signInHeading(page)).toBeVisible();
  expect(await stored(page)).not.toContain("Another Name");

  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  // What is saved while the warning is open leaves nothing to lose: the warning goes.
  await chooseWall(page, "North");
  changes.hold = false;
  const release = await heldBack(changes, () => setHeight(page, "4"));
  await pressSignOut(page);
  await expect(lines(page)).toHaveText([ONE]);
  await release();
  await expect(warning(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  await pressSignOut(page);
  await expect(signInHeading(page)).toBeVisible();
});

test("The name alone, with everything Saved: the warning is as it was (story 1.6)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "namealone", [{ name: "North" }]);
  await openMenu(page);
  await page.getByRole("button", { name: "My account" }).click();
  const account = page.getByRole("dialog", { name: "My account" });
  await account.getByLabel("Name", { exact: true }).fill("Another Name");
  await account.getByRole("button", { name: "Close" }).click();
  await pressSignOut(page);
  await expect(warning(page).getByRole("heading", { name: NAME_HEADING })).toBeVisible();
  await expect(lines(page)).toHaveText([NAME_TEXT]);
  await expect(warning(page).getByRole("button", { name: "Sign out and remove it" })).toBeVisible();
});

test("Sign out in the session-ended dialog with an edit unsaved: the same warning (E03-REQ-04)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "endedout", [{ name: "North" }]);
  await chooseWall(page, "North");
  await page.context().clearCookies();
  await setHeight(page, "4");
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: HEADING })).toBeFocused();
  await expect(lines(page)).toHaveText([ONE]);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(warning(page)).toHaveCount(0);
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await dialog.locator(".signout-warning").getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(signInHeading(page)).toBeVisible();
});

test("Sign out in the dialog that asks for two-step set-up, with an edit unsaved: the same warning (E03-REQ-04)", async ({ page, playwright }, testInfo) => {
  const { origin, member } = await withWalls(page, playwright, testInfo, "setupout", [{ name: "North" }]);
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { accounts } = await (await admin.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { id, version } = accounts.find((account) => account.email === member.email);
    const reply = await admin.post(`${origin}/api/v1/accounts/two-step/require`, { headers: { origin, ...APP }, data: { accountId, userId: id, required: true, version } });
    expect(reply.status(), "the requirement through the API").toBe(200);
  } finally {
    await admin.dispose();
  }
  await chooseWall(page, "North");
  await setHeight(page, "4");
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: HEADING })).toBeFocused();
  await expect(lines(page)).toHaveText([ONE]);
  await dialog.locator(".signout-warning").getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(signInHeading(page)).toBeVisible();
});

test("A reviewer link opened by its hash in the project's tab with an edit unsaved: the browser asks; staying leaves the page and the edit, leaving opens the review (E03-REQ-01, INV-2)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await withWalls(page, playwright, testInfo, "review", [{ name: "North" }]);
  const link = `#review=${crypto.randomUUID()}.${"a".repeat(43)}`;
  await chooseWall(page, "North");
  await heldBack(changes, () => setHeight(page, "4"));
  const openLink = (on) => on.evaluate((hash) => { setTimeout(() => { location.hash = hash; }); }, link);
  await asked(page, openLink);
  await expect(page).toHaveURL(`${origin}/projects/${project.id}`);
  await expect(status(page)).toHaveText("Saving 1");
  await expect(heightShown(page)).toHaveValue("4");
  await asked(page, openLink, { leave: true });
  await expect(page).toHaveURL(`${origin}/${link}`);
  await expect(page.locator("main.workspace")).toHaveCount(0);
});

/** A second tab of the same browser, on the projects list, which signs out. */
async function signOutElsewhere(context, origin) {
  const second = await context.newPage();
  await second.goto(`${origin}/projects`);
  await pressSignOut(second);
  await expect(signInHeading(second)).toBeVisible();
  await second.close();
}
/** Signs in as `member` in the session-ended dialog. */
async function signInInDialog(page, member) {
  const dialog = endedDialog(page);
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
}
/** Whether the full sign-in page, or "Sign-in cannot be checked" as a page, was ever drawn from now on. */
async function watchForReplaced(page) {
  await page.evaluate(() => {
    window.replaced = false;
    new MutationObserver(() => { if (!document.querySelector("main.workspace")) window.replaced = true; }).observe(document.body, { childList: true, subtree: true });
  });
  return () => page.evaluate(() => window.replaced);
}

for (const [width, size] of Object.entries(WIDTHS)) {
  test(`Signed out in another tab, ${width} wide, with a wall's height held back: the dialog over the page, never the sign-in page; signed in again it is Saved, once (E03-REQ-05, INV-2)`, async ({ page, playwright, context }, testInfo) => {
    await page.setViewportSize(size);
    const { origin, project, member, changes, byName } = await withWalls(page, playwright, testInfo, `elsewhere${width}`, [{ name: "North" }]);
    await chooseWall(page, "North");
    const release = await heldBack(changes, () => setHeight(page, "4"));
    const replaced = await watchForReplaced(page);
    await signOutElsewhere(context, origin);
    await expect(endedDialog(page)).toBeVisible();
    await release();
    await signInInDialog(page, member);
    await expect(status(page)).toHaveText("Saved");
    await expect(heightShown(page)).toHaveValue("4");
    expect(await replaced()).toBe(false);
    const [wall] = await store(playwright, origin, project);
    expect([await byName(), wall.version]).toEqual([{ North: 4 }, 2]);
  });
}

test("A save refused as signed out while the other tab's sign-out is still being looked into: the dialog over the page, never the sign-in page (E03-REQ-05)", async ({ page, playwright, context }, testInfo) => {
  const { origin, changes } = await withWalls(page, playwright, testInfo, "refusedfirst", [{ name: "North" }]);
  await chooseWall(page, "North");
  const release = await heldBack(changes, () => setHeight(page, "4"));
  const replaced = await watchForReplaced(page);
  const reads = [];
  await page.route((url) => new URL(url).pathname === "/api/v1/session", (route) => { reads.push(route); });
  await signOutElsewhere(context, origin);
  // The message's read, then the one the refused save brings, which answers first.
  await expect.poll(() => reads.length).toBe(1);
  await release();
  await expect.poll(() => reads.length).toBe(2);
  await reads[1].continue();
  await expect(endedDialog(page)).toBeVisible();
  await expect(heightShown(page)).toHaveValue("4");
  await reads[0].continue();
  await expect(endedDialog(page)).toBeVisible();
  expect(await replaced()).toBe(false);
});

test("Under the session-ended dialog with an edit unsaved, a sign-out in another tab leaves the page as it is (E03-REQ-05)", async ({ page, playwright, context }, testInfo) => {
  const { origin, member } = await withWalls(page, playwright, testInfo, "endedthen", [{ name: "North" }]);
  await chooseWall(page, "North");
  await context.clearCookies();
  await setHeight(page, "4");
  await expect(endedDialog(page)).toBeVisible();
  const replaced = await watchForReplaced(page);
  await signInThroughApi(context, origin, member);
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
  await signOutElsewhere(context, origin);
  await (await read).finished();
  await signInInDialog(page, member);
  await expect(heightShown(page)).toHaveValue("4");
  await expect(status(page)).toHaveText("Saved");
  expect(await replaced()).toBe(false);
});

test("A floor's new name sent without an answer is counted once; another typed over it is unfinished too (E03-REQ-04, INV-5)", async ({ page, playwright }, testInfo) => {
  await withWalls(page, playwright, testInfo, "namesent", [{ name: "North" }]);
  const name = await floorForm(page);
  await typed(page, name, "Basement");
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, (route) => route.abort("connectionreset"));
  await press(floors(page).getByRole("button", { name: "Save", includeHidden: true }));
  await expect(status(page)).toHaveText("Unsaved 1");
  await pressSignOut(page);
  await expect(lines(page)).toHaveText([ONE]);
  await warning(page).getByRole("button", { name: "Cancel" }).click();
  await typed(page, name, "Cellar");
  await pressSignOut(page);
  await expect(lines(page)).toHaveText([ONE, BEGUN_TOO]);
});

for (const answer of [null, 500]) {
  test(`Signed out in another tab with only a note half written${answer ? ", and the session's reading answered 500" : ""}: the dialog, the note still there (E03-REQ-05)`, async ({ page, playwright, context }, testInfo) => {
    const { origin, member } = await withWalls(page, playwright, testInfo, `note${answer ?? "ok"}`, [{ name: "North" }]);
    await beginNote(page, "Half written");
    await expect.poll(() => warns(page)).toBe(true);
    const replaced = await watchForReplaced(page);
    let reads = 0;
    if (answer) await page.route((url) => new URL(url).pathname === "/api/v1/session", (route) => { reads += 1; return route.fulfill({ status: answer, contentType: "application/json", body: "{}" }); });
    await signOutElsewhere(context, origin);
    await expect(endedDialog(page)).toBeVisible();
    if (answer) await expect.poll(() => reads).toBeGreaterThan(0);
    await expect(endedDialog(page).getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign-in cannot be checked" })).toHaveCount(0);
    await expect(field(page.locator(".inspector"), "Survey title")).toHaveValue("Half written");
    expect(await replaced()).toBe(false);
    if (answer) await page.unroute((url) => new URL(url).pathname === "/api/v1/session");
    if (!answer) {
      await signInInDialog(page, member);
      await expect(field(inspector(page), "Survey title")).toHaveValue("Half written");
    }
  });
}

test("Signed out in another tab with nothing unsaved: the full sign-in page, as before (E03-REQ-05)", async ({ page, playwright, context }, testInfo) => {
  const { origin } = await withWalls(page, playwright, testInfo, "clean", [{ name: "North" }]);
  await chooseWall(page, "North");
  await setHeight(page, "4");
  await expect(status(page)).toHaveText("Saved");
  await signOutElsewhere(context, origin);
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
});
