import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { drawingFile } from "./design-walk.mjs";
import { SECOND, buildings, person, placeNamedDevice, secondServerProjects, setUpSecondServer, showBuildings, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";
import { logOf } from "./change-log.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { refusalFor } from "./answer-in-turn.mjs";
import { changesOf, drawWall, heldRepeats, list, openList, rows, sentBy, setRole, status, store, told, withoutNews, withoutChecks } from "./wall-helpers.mjs";
import { centreOf, drag, field as labelled, fillHidden, inspector, readAgain } from "./workspace-helpers.mjs";

// Buildings and floors saved for everyone (Story 2.1, story 3; E01-REQ-13, 14, 23, 29 to 31, 35), their names saved like
// every other edit (version 6 story 2.3, story 8; E03-REQ-41 to 53) in the workspace, against the real built Worker. Real projects, accounts and memberships are made on each browser project's second
// sign-in server, through the routes. Every password here is made up for the test; none is printed.

test.describe.configure({ mode: "serial", timeout: 120_000 });

const APP = { "x-site-survey-design": "1" };
const CHANGE_PATH = "/api/v1/project/change";
const DAY = 24 * 60 * 60 * 1000;

const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "projectchanges");
const field = (page) => buildings(page).getByRole("textbox");
const refusal = (page) => buildings(page).getByRole("alert");
const button = (page, name) => buildings(page).getByRole("button", { name, exact: true });
/** The button that opens a floor, by the start of its name. */
const floorButton = (page, name) => buildings(page).getByRole("button", { name: new RegExp(`^${name}, `) });
const rowNamed = (page, name) => rows(page).filter({ has: page.locator("strong", { hasText: new RegExp(`^${name}$`) }) });
const chooseRow = async (page, name) => { await openList(page); await rowNamed(page, name).locator(".save-list-item").click(); };
const WIDTHS = [{ width: 1280, height: 800 }, { width: 375, height: 812 }];
const TAKEN = "not saved: another floor in this building already uses this name.";
const WAITS = "Can be opened once it is saved.";
const NOT_CONFIRMED = "The server has not confirmed this, so it may have been saved. It is sent again by itself and is never saved twice.";
const buildingNames = (page) => buildings(page).locator(".floor-building-toggle > span:not(.save-state)");
/** The floor shown on the map, with the building it is listed under. */
const shownFloor = (page) => buildings(page).locator(".floor-building-group", { has: page.locator('.floor-select[aria-current="page"]') });
async function expectShown(page, building, floor) {
  await showBuildings(page);
  await expect(buildings(page).locator('.floor-select[aria-current="page"]')).toHaveCount(1);
  await expect(shownFloor(page).locator(".floor-building-toggle > span:not(.save-state)")).toHaveText(building);
  await expect(shownFloor(page).locator('.floor-select[aria-current="page"] .floor-row-copy > strong')).toHaveText(floor);
}
/** Holds the page's next changes back until the function answered is called. */
async function holdChanges(page) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, async (route) => { await held; await route.continue(); });
  return release;
}
/** On a phone the project panel and the properties lie over the map. */
async function clearMap(page) {
  for (const name of ["Project & layers", "Properties"]) {
    const panel = page.getByRole("button", { name, exact: true });
    if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) === "true") await panel.click();
  }
}
/** Where a device is put so that neither the coverage card nor a notice lies over it. */
const clearPlace = (page) => (page.viewportSize().width > 850 ? { x: 400, y: 260 } : { x: 270, y: 240 });
const deviceAt = async (device) => { const box = await device.boundingBox(); return [Math.round(box.x + 16), Math.round(box.y + 16)]; };
const floorNames = (page) => buildings(page).locator(".floor-row-copy > strong");
async function manage(page) {
  await showBuildings(page);
  const button = buildings(page).getByRole("button", { name: "Manage" });
  if (await button.isVisible()) await button.click();
}
/** Opens one of the forms, types `name` and sends it with Enter. */
async function submit(page, control, name) {
  await manage(page);
  await buildings(page).getByRole("button", { name: control, exact: true }).first().click();
  await field(page).fill(name);
  await field(page).press("Enter");
}
const openProject = async (page, origin, project) => {
  await page.goto(`${origin}/projects/${project.id}`);
  await manage(page);
};
/** The form still holds `typed`, with `reason` after "not saved:". */
async function expectNotSaved(page, typed, reason) {
  await expect(refusal(page)).toHaveText(`not saved: ${reason}`);
  await expect(field(page)).toHaveValue(typed);
  await expect(field(page), "the field has the focus").toBeFocused();
}
/** A project of its own, opened by the second server's administrator, with what the page sends. */
async function freshProject(page, playwright, testInfo, label) {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`${label} ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await openProject(page, origin, project);
  const changes = await changesOf(page);
  return { origin, project, changes };
}
/** What the store holds: the names of its floors. */
async function storedFloors(playwright, origin, project) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { floors } = await (await admin.get(`${origin}/api/v1/project?id=${project.id}`, { headers: APP })).json();
    return floors.map(({ name }) => name.value);
  } finally {
    await admin.dispose();
  }
}
/** Someone else adds a floor to the project's building. */
const colleagueAdds = (playwright, origin, project, name) => store(playwright, origin, project, ({ buildings: [building] }) => ({ action: "add", item: "floor", id: crypto.randomUUID(), buildingId: building.id, name }));
/** Someone else renames the floor called `from`. */
const colleagueRenames = (playwright, origin, project, from, name) => store(playwright, origin, project, ({ floors }) => {
  const floor = floors.find((one) => one.name.value === from);
  return { action: "rename", item: "floor", id: floor.id, version: floor.version, name };
});
/** The reply to the next change is lost, after the server made it; `lost` is given the request. */
const loseNext = (page, lost) => page.route((url) => new URL(url).pathname === CHANGE_PATH, async (route) => {
  lost.push(route.request().postDataJSON());
  await route.fetch();
  await route.abort();
}, { times: 1 });

/** Renames the project's only floor as SECOND, from outside the page. */
async function renamedMeanwhile(playwright, origin, project, name) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { floors: [floor] } = await (await admin.get(`${origin}/api/v1/project?id=${project.id}`, { headers: APP })).json();
    const saved = await admin.post(`${origin}${CHANGE_PATH}`, {
      headers: { origin, ...APP },
      data: {
        projectId: project.id, accountId, operationId: `${new Date().toISOString().slice(0, 19)}Z.${crypto.randomUUID()}`,
        changes: [{ action: "rename", item: "floor", id: floor.id, version: floor.version, name }],
      },
    });
    expect(saved.status(), "renaming through the API").toBe(200);
  } finally {
    await admin.dispose();
  }
}

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("For everyone: what one member adds and renames, another sees after a reload, and it stays; a second project shows none of it (E01-REQ-13, 14, 29)", async ({ browser, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project, other] = await secondServerProjects(playwright, origin, [`Saved for all ${testInfo.project.name}`, `Beside it ${testInfo.project.name}`]);
  const pages = [];
  const contexts = [];
  try {
    for (const label of ["one", "two"]) {
      const member = await person(playwright, origin, {
        email: emailFor(label, testInfo), name: `Member ${label}`, projects: [project, other].map(({ id }) => ({ projectId: id, role: "editor" })),
      });
      const context = await browser.newContext();
      contexts.push(context);
      await stayLocal(context);
      await signInThroughApi(context, origin, member);
      const page = await context.newPage();
      await openProject(page, origin, project);
      // What another saved comes by a reload alone in this test, and by no check (version 6 story 2.4).
      await withoutChecks(page);
      pages.push(page);
    }
    const [one, two] = pages;
    await submit(one, "Add building", "Annexe");
    await expect(one.locator(".toast")).toContainText("Annexe added.");
    await expectShown(one, "Annexe", "Ground floor");
    await submit(one, "Rename Building A", "Main  block");
    await expect(buildingNames(one)).toHaveText(["Main block", "Annexe"]);
    await submit(one, "Add floor", "Level 2");
    await expect(floorNames(one)).toHaveText(["Ground floor", "Level 2", "Ground floor"]);
    await expectShown(one, "Main block", "Level 2");
    await expect(buildingNames(two), "until a reload the other page shows what it opened").toHaveText(["Building A"]);

    await two.reload();
    await manage(two);
    await expect(buildingNames(two)).toHaveText(["Main block", "Annexe"]);
    await expect(floorNames(two)).toHaveText(["Ground floor", "Level 2", "Ground floor"]);
    await submit(two, "Rename floor Level 2", "Roof");
    await expect(floorNames(two)).toHaveText(["Ground floor", "Roof", "Ground floor"]);
    await one.reload();
    await manage(one);
    await expect(floorNames(one)).toHaveText(["Ground floor", "Roof", "Ground floor"]);

    await openProject(one, origin, other);
    await expect(buildingNames(one)).toHaveText(["Building A"]);
    await expect(floorNames(one)).toHaveText(["Ground floor"]);
  } finally {
    for (const context of contexts) await context.close();
  }
});

test("Names refused in the form: 81 characters, only unseen characters, a name another beside it shows or is still saved under, with nothing sent (E03-REQ-43; axe)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await freshProject(page, playwright, testInfo, "Names");
  const long = "x".repeat(81);
  await submit(page, "Add building", long);
  await expectNotSaved(page, long, "Use 80 characters or fewer.");
  await page.screenshot({ path: testInfo.outputPath("not-saved.png") });
  await expectAccessible(page, ".floor-form-error");
  await field(page).fill("\u200b");
  await field(page).press("Enter");
  await expectNotSaved(page, "\u200b", "Enter a name to continue.");
  await field(page).fill(" BUILDING  a");
  await field(page).press("Enter");
  await expectNotSaved(page, " BUILDING  a", "A building already uses this name.");
  await button(page, "Cancel").click();
  await expect(button(page, "Add building"), "the focus is on the button the form belongs to").toBeFocused();
  await submit(page, "Add floor", "ground\u200b floor");
  await expectNotSaved(page, "ground\u200b floor", "A floor in this building already uses this name.");
  await button(page, "Cancel").click();
  await expect(button(page, "Add floor")).toBeFocused();
  expect(changes.sent).toEqual([]);
  // The saved name of a floor whose rename is not saved yet.
  changes.hold = true;
  await submit(page, "Rename floor Ground floor", "Lobby");
  await submit(page, "Add floor", "Ground floor");
  await expectNotSaved(page, "Ground floor", "another floor in this building is still saved under this name. Use it once that floor’s new name is saved.");
  expect(await sentBy(page, changes)).toBe(1);
  changes.hold = false;
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held[0]();
  await expect(status(page)).toHaveText("Saved");
  await field(page).press("Enter");
  await expect(floorNames(page)).toHaveText(["Lobby", "Ground floor"]);
  await expect(status(page)).toHaveText("Saved");
  // 80 characters of any kind are saved; and a wall drawn on that floor is no edit of its name.
  const emoji = "\u{1F3E2}".repeat(80);
  await submit(page, "Add floor", emoji);
  // By its name: the floor before it was also "added.", and a wall begun then is dropped as this one opens.
  await expectShown(page, "Building A", emoji);
  await clearMap(page);
  await drawWall(page, [0.35, 0.3], [0.55, 0.4]);
  await expect(status(page)).toHaveText("Saved");
  // Nor is a drawing placed on it and changed, or a camera placed there and moved.
  await page.locator('input[type=file][accept*="application/pdf"]').setInputFiles(await drawingFile(page, "Upper.png"));
  await expect(page.locator(".physec-plan-image")).toHaveCount(1);
  await fillHidden(labelled(inspector(page), "Width"), "50");
  await expect(status(page)).toHaveText("Saved");
  await clearMap(page);
  await placeNamedDevice(page, "Door camera", clearPlace(page));
  await expect(status(page)).toHaveText("Saved");
  await clearMap(page);
  const camera = page.locator('.leaflet-marker-icon[title$="Door camera"]');
  const before = changes.sent.length;
  await drag(page, await centreOf(camera), [40, 30]);
  await expect.poll(() => changes.sent.length).toBeGreaterThan(before);
  await expect(status(page)).toHaveText("Saved");
  expect(await storedFloors(playwright, origin, project)).toEqual(["Lobby", "Ground floor", emoji]);
  const logged = logOf(project.id)().flat();
  const changed = (item) => logged.filter((entry) => entry.item === item && entry.before && entry.after);
  expect(changed("placement").length, "the drawing's placement was changed").toBeGreaterThan(0);
  expect(changed("device").some(({ before: was, after }) => was.values.lat !== after.values.lat), "the camera was moved").toBe(true);
  expect([changed("floor").map(({ after }) => after.name.value), changed("building")], "no floor was renamed but the one").toEqual([["Lobby"], []]);
});

for (const viewport of WIDTHS) {
  test(`At ${viewport.width} wide, replies held back: each form closes before any reply, the name is in the list of floors marked Saving and counted once, then saved once each (E03-REQ-41, 42, 48, 53; axe)`, async ({ page, playwright, browser }, testInfo) => {
    await page.setViewportSize(viewport);
    const { origin, project, changes } = await freshProject(page, playwright, testInfo, `Held ${viewport.width}`);
    const log = logOf(project.id);
    changes.hold = true;
    await submit(page, "Rename Building A", "Main block");
    await expect(field(page)).toHaveCount(0);
    await expect(button(page, "Rename Main block"), "the focus is on the button the form belongs to").toBeFocused();
    await submit(page, "Rename floor Ground floor", "Lobby");
    await expect(button(page, "Rename floor Lobby")).toBeFocused();
    await submit(page, "Add floor", "Level 2");
    await expect(button(page, "Add floor")).toBeFocused();
    await button(page, "Add building").click();
    await field(page).fill("Annex");
    // A double click makes one building.
    await button(page, "Add").dblclick();
    await expect(floorNames(page)).toHaveText(["Lobby", "Level 2", "Ground floor"]);
    await expect(buildingNames(page)).toHaveText(["Main block", "Annex"]);
    await expect(status(page)).toHaveText("Saving 4");
    await expect(buildings(page).locator(".floor-building-toggle .save-state")).toHaveText(["Saving", "Saving"]);
    await expect(buildings(page).locator(".floor-row-copy .save-state")).toHaveText(["Saving", "Saving"]);
    // A floor that is not saved says when it can be opened, to a screen reader too, and does not open.
    for (const name of ["Level 2", "Ground floor"]) await expect(floorButton(page, name)).toHaveAttribute("aria-disabled", "true");
    await expect(floorButton(page, "Level 2")).toHaveAccessibleDescription(WAITS);
    await floorButton(page, "Level 2").click({ force: true });
    await expect(floorButton(page, "Lobby")).toHaveAttribute("aria-current", "page");
    // The first floor of a building that is not saved has no rename of its own.
    await expect(button(page, "Rename floor Ground floor")).toHaveCount(0);
    await expectAccessible(page, ".floor-building-toggle .save-state");
    await expectAccessible(page, ".floor-waiting-line");
    await openList(page);
    await expect(rows(page)).toHaveCount(4);
    await expectAccessible(page, ".project-save-state");
    await expectSharedClasses(page, { within: ".project-save-state" });
    await page.screenshot({ path: testInfo.outputPath(`held-${viewport.width}.png`) });
    await list(page).getByRole("button", { name: "Close the list" }).click();
    for (let n = 0; n < 4; n += 1) {
      await expect.poll(() => changes.held.length).toBe(n + 1);
      await changes.held[n]();
    }
    await expect(status(page)).toHaveText("Saved");
    await showBuildings(page);
    await expect(buildings(page).locator(".save-state")).toHaveCount(0);
    expect(log().map((entry) => entry.map(({ after }) => after.name.value))).toEqual([["Main block"], ["Lobby"], ["Level 2"], ["Annex", "Ground floor"]]);
    const other = await browser.newContext({ ignoreHTTPSErrors: true });
    try {
      await stayLocal(other);
      await signInThroughApi(other, origin, SECOND);
      const second = await other.newPage();
      await openProject(second, origin, project);
      await expect(buildingNames(second)).toHaveText(["Main block", "Annex"]);
      await expect(floorNames(second)).toHaveText(["Lobby", "Level 2", "Ground floor"]);
    } finally {
      await other.close();
    }
  });

  test(`At ${viewport.width} wide, a name that a colleague's floor has taken: it stays marked and listed, its row opens its form, and another name or the same one saves it (E03-REQ-44 to 46; axe)`, async ({ page, playwright }, testInfo) => {
    await page.setViewportSize(viewport);
    const { origin, project, changes } = await freshProject(page, playwright, testInfo, `Taken ${viewport.width}`);
    // The names here are ones that the page has not heard of: a check would show it the colleague's floors.
    await withoutNews(page);
    // A check would bring the colleague's item to the page (version 6 story 2.4).
    await withoutChecks(page);
    await colleagueAdds(playwright, origin, project, "Level 3");
    changes.hold = true;
    await submit(page, "Add floor", "Level 3");
    await button(page, "Done").focus();
    await expect.poll(() => changes.held.length).toBe(1);
    await changes.held[0]();
    changes.hold = false;
    await expect(status(page)).toHaveText("Unsaved 1");
    await expect(button(page, "Done"), "a refusal that comes later does not move the focus").toBeFocused();
    await expect(told(page)).toHaveText(`Unsaved 1. Level 3: ${TAKEN}`);
    await expect(field(page)).toHaveCount(0);
    await expect(buildings(page).locator(".floor-row-copy .save-state")).toHaveText(["Unsaved"]);
    await submit(page, "Rename floor Ground floor", "Level 3");
    await expectNotSaved(page, "Level 3", "A floor in this building already uses this name.");
    await button(page, "Cancel").click();
    // A check would bring the colleague's item to the page (version 6 story 2.4).
    await withoutChecks(page);
    await colleagueAdds(playwright, origin, project, "Attic");
    await submit(page, "Rename floor Ground floor", "Attic");
    await expect(status(page)).toHaveText("Unsaved 2");
    await openList(page);
    await expect(rows(page).filter({ hasText: "Building A · Ground floor" }).locator(".save-reason")).toHaveText(TAKEN);
    await expect(rowNamed(page, "Level 3").locator(".save-list-place")).toContainText("Building A");
    await expectAccessible(page, ".project-save-state");
    await page.evaluate(() => {
      window.copied = "";
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (text) => { window.copied = text; return Promise.resolve(); } } });
    });
    await rowNamed(page, "Level 3").getByRole("button", { name: "Copy", exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.copied)).toBe(["Floor: Level 3", "Building A", TAKEN, "The name: Level 3"].join("\n"));
    await list(page).getByRole("button", { name: "Close the list" }).click();

    // The rename: the form has the name in it, with the saved one beside it, and another name saves it.
    await chooseRow(page, "Attic");
    await expect(field(page)).toHaveValue("Attic");
    await expect(field(page)).toBeFocused();
    await expect(buildings(page).locator(".floor-form-help")).toHaveText("Saved name: Ground floor");
    await expect(field(page)).toHaveAccessibleDescription("Saved name: Ground floor");
    await expectAccessible(page, ".floor-saved-name");
    await page.screenshot({ path: testInfo.outputPath(`from-row-${viewport.width}.png`) });
    // Cancel, and Escape, with another name typed: the refused one stays.
    await field(page).fill("Never");
    await field(page).press("Escape");
    await expect(button(page, "Rename floor Attic")).toBeFocused();
    await chooseRow(page, "Attic");
    await field(page).fill("Never");
    await button(page, "Cancel").click();
    await expect(button(page, "Rename floor Attic")).toBeFocused();
    await expect(status(page)).toHaveText("Unsaved 2");
    await chooseRow(page, "Attic");
    await field(page).fill("Basement");
    await field(page).press("Enter");
    await expect(button(page, "Rename floor Basement")).toBeFocused();
    await expect(status(page)).toHaveText("Unsaved 1");
    // The new floor: the colleague renames theirs away, and Save sends the same name, under the same identifier.
    await colleagueRenames(playwright, origin, project, "Level 3", "Roof");
    await chooseRow(page, "Level 3");
    await expect(field(page)).toHaveValue("Level 3");
    await expect(field(page)).toBeFocused();
    await field(page).press("Enter");
    await expect(status(page)).toHaveText("Saved");
    const additions = changes.sent.filter(({ changes: [change] }) => change.action === "add");
    expect(additions.map(({ changes: [change] }) => change.id)).toEqual([additions[0].changes[0].id, additions[0].changes[0].id]);
    expect((await storedFloors(playwright, origin, project)).toSorted()).toEqual(["Attic", "Basement", "Level 3", "Roof"]);
  });
}

test("A refused new floor can be removed: it goes from the page and the count, nothing is sent, and the focus goes to Add floor (E03-REQ-47, 51)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await freshProject(page, playwright, testInfo, "Removed");
  // A check would bring the colleague's item to the page (version 6 story 2.4).
  await withoutChecks(page);
  await colleagueAdds(playwright, origin, project, "Level 3");
  await submit(page, "Add floor", "Level 3");
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(floorButton(page, "Level 3")).toHaveAttribute("aria-disabled", "true");
  // Its row opens its form, not the floor.
  await chooseRow(page, "Level 3");
  await expect(field(page)).toHaveValue("Level 3");
  await expect(floorButton(page, "Ground floor")).toHaveAttribute("aria-current", "page");
  await button(page, "Cancel").click();
  // Removing it drops nothing that is typed in another item's form.
  await button(page, "Rename Building A").click();
  await field(page).fill("Still typed");
  await button(page, "Remove Level 3").click();
  await expect(page.locator(".toast")).toHaveText("Level 3 removed.");
  await expect(field(page)).toHaveValue("Still typed");
  await expect(status(page)).toHaveText("Saved");
  await expect(floorNames(page)).toHaveText(["Ground floor"]);
  await expect(button(page, "Add floor")).toBeFocused();
  expect(await sentBy(page, changes)).toBe(1);
  await button(page, "Cancel").click();
});

test("An added floor corrected is announced by its last name, two added one after the other are each announced, and Enter twice makes one floor (E03-REQ-41, 50)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await freshProject(page, playwright, testInfo, "Announced");
  // A check would bring the colleague's item to the page (version 6 story 2.4).
  await withoutChecks(page);
  await colleagueAdds(playwright, origin, project, "Level 3");
  await submit(page, "Add floor", "Level 3");
  await expect(status(page)).toHaveText("Unsaved 1");
  await chooseRow(page, "Level 3");
  await field(page).fill("Level 4");
  await field(page).press("Enter");
  await expect(page.locator(".toast")).toContainText("Level 4 added.");

  changes.hold = true;
  await submit(page, "Add floor", "A1");
  await submit(page, "Add floor", "B1");
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held.at(-1)();
  await expect(page.locator(".toast")).toContainText("A1 added.");
  await expect.poll(() => changes.held.length).toBe(2);
  changes.hold = false;
  await changes.held.at(-1)();
  await expect(page.locator(".toast")).toContainText("B1 added.");
  await expect(status(page)).toHaveText("Saved");

  // The second Enter lands on "Add floor", which has the focus by then, and opens an empty form.
  await manage(page);
  await button(page, "Add floor").click();
  await field(page).fill("C1");
  await field(page).press("Enter");
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveValue("");
  await expect(status(page)).toHaveText("Saved");
  expect((await storedFloors(playwright, origin, project)).filter((name) => name === "C1")).toEqual(["C1"]);

  // Removing a refused floor while the form of a new floor in its building is open leaves the focus in that form.
  // A check would bring the colleague's item to the page (version 6 story 2.4).
  await withoutChecks(page);
  await colleagueAdds(playwright, origin, project, "Roof");
  await field(page).fill("Roof");
  await field(page).press("Enter");
  await expect(status(page)).toHaveText("Unsaved 1");
  await button(page, "Add floor").click();
  await field(page).fill("Still typed");
  await button(page, "Remove Roof").click();
  await expect(field(page)).toHaveValue("Still typed");
  await expect(field(page)).toBeFocused();
});

/** Enter held down: the keyboard repeats it, with `repeat` set on each keydown after the first. */
async function holdEnter(page) {
  for (let n = 0; n < 4; n += 1) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
}

test("A held Enter does nothing more than one press: on a rename button the form stays open, Add opens no empty form, and a row of the unsaved list sends nothing (E03-REQ-12, 45, 53)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await freshProject(page, playwright, testInfo, "Held Enter");
  await button(page, "Rename Building A").focus();
  await holdEnter(page);
  await expect(field(page)).toHaveValue("Building A");
  await expect(field(page)).toBeFocused();
  await button(page, "Cancel").click();
  await button(page, "Add floor").click();
  await field(page).fill("C1");
  await holdEnter(page);
  await expect(button(page, "Add floor")).toBeFocused();
  await expect(status(page)).toHaveText("Saved");
  await expect(field(page)).toHaveCount(0);
  // A check would bring the colleague's item to the page (version 6 story 2.4).
  await withoutChecks(page);
  await colleagueAdds(playwright, origin, project, "Level 3");
  await submit(page, "Add floor", "Level 3");
  await expect(status(page)).toHaveText("Unsaved 1");
  // The press begins on the row and is still down when the form has the focus.
  await openList(page);
  await rowNamed(page, "Level 3").locator(".save-list-item").focus();
  await holdEnter(page);
  await expect(field(page)).toHaveValue("Level 3");
  await expect(field(page)).toBeFocused();
  expect(await sentBy(page, changes), "choosing the row sent nothing").toBe(2);
});

test("A reload with one name Saving and one Unsaved asks first, and staying keeps both (INV-2)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await freshProject(page, playwright, testInfo, "Reload asks");
  // A check would bring the colleague's item to the page (version 6 story 2.4).
  await withoutChecks(page);
  await colleagueAdds(playwright, origin, project, "Level 3");
  await submit(page, "Add floor", "Level 3");
  await expect(status(page)).toHaveText("Unsaved 1");
  changes.hold = true;
  await submit(page, "Rename floor Ground floor", "Lobby");
  await expect(buildings(page).locator(".floor-row-copy .save-state")).toHaveText(["Saving", "Unsaved"]);
  await page.evaluate(() => { window.stayed = true; });
  const asked = page.waitForEvent("dialog");
  await page.evaluate(() => { setTimeout(() => location.reload()); });
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  expect(await page.evaluate(() => window.stayed)).toBe(true);
  await expect(floorNames(page)).toHaveText(["Lobby", "Level 3"]);
  changes.hold = false;
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held.at(-1)();
  await expect(buildings(page).locator(".floor-row-copy .save-state")).toHaveText(["Unsaved"]);
});

test("A new building without a reply yet takes a floor, which waits for it: the building goes first, then the floor, once each (E03-REQ-48, 49)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await freshProject(page, playwright, testInfo, "Waiting");
  changes.hold = true;
  await submit(page, "Add building", "Annex");
  await expect(button(page, "Add building"), "the focus is on the button the form belongs to").toBeFocused();
  await manage(page);
  await buildings(page).getByRole("button", { name: "Add floor" }).last().click();
  await field(page).fill("Level 2");
  await field(page).press("Enter");
  await expect(status(page)).toHaveText("Unsaved 1");
  // Held until its building is saved, and not to be opened.
  await expect(floorButton(page, "Level 2")).toHaveAttribute("aria-disabled", "true");
  await expect(floorButton(page, "Level 2")).toHaveAccessibleDescription(WAITS);
  await floorButton(page, "Level 2").click({ force: true });
  await expect(floorButton(page, "Level 2")).not.toHaveAttribute("aria-current", "page");
  await openList(page);
  await expect(rowNamed(page, "Level 2").locator(".save-reason")).toHaveText("Waiting for Annex to be saved.");
  expect(await sentBy(page, changes)).toBe(1);
  changes.hold = false;
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held[0]();
  await expect(status(page)).toHaveText("Saved");
  expect(changes.sent.map(({ changes: [{ item, name }] }) => [item, name])).toEqual([["building", "Annex"], ["floor", "Level 2"]]);
  expect(await storedFloors(playwright, origin, project)).toEqual(["Ground floor", "Ground floor", "Level 2"]);
});

test("Lost reply to a new floor, and a second name while it has no answer: sent again by itself, one floor under the last name (E03-REQ-42, INV-2)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await freshProject(page, playwright, testInfo, "Lost reply");
  // Answered here, before what records the page's requests.
  const lost = [];
  // A check would show the floor as made before the request is sent again (version 6 story 2.4, E04-REQ-20).
  await withoutChecks(page);
  await loseNext(page, lost);
  const repeats = await heldRepeats(page);
  await submit(page, "Add floor", "Level 2");
  await expect(status(page)).toHaveText("Unsaved 1");
  // Without an answer it is not to be opened.
  await expect(floorButton(page, "Level 2")).toHaveAttribute("aria-disabled", "true");
  await floorButton(page, "Level 2").click({ force: true });
  await expect(floorButton(page, "Ground floor")).toHaveAttribute("aria-current", "page");
  await openList(page);
  await expect(rows(page).locator(".save-reason")).toHaveText(NOT_CONFIRMED);
  await list(page).getByRole("button", { name: "Close the list" }).click();
  await submit(page, "Rename floor Level 2", "Roof");
  await openList(page);
  await expect(rows(page)).toHaveCount(1);
  await repeats.run();
  await expect(status(page)).toHaveText("Saved");
  expect(changes.sent[0], "the very same request").toEqual(lost[0]);
  expect(changes.sent.map(({ changes: [{ action, name }] }) => [action, name])).toEqual([["add", "Level 2"], ["rename", "Roof"]]);
  expect(await storedFloors(playwright, origin, project)).toEqual(["Ground floor", "Roof"]);
});

test("A floor renamed by a colleague before the save: their name stays in the store and the list says so (E03-REQ-42, INV-3)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await freshProject(page, playwright, testInfo, "Overtaken");
  // A check would bring the colleague's name to the page before the save (version 6 story 2.4).
  await withoutChecks(page);
  await renamedMeanwhile(playwright, origin, project, "Lobby");
  await submit(page, "Rename floor Ground floor", "Reception");
  await openList(page);
  await expect(rows(page).locator(".save-reason")).toHaveText("not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit.");
  await expect(floorNames(page)).toHaveText(["Reception"]);
  expect(await storedFloors(playwright, origin, project)).toEqual(["Lobby"]);
});

test("An addition found renamed by a colleague while its form is open: their name is shown, the first Save is refused in the form and the second replaces it (E03-REQ-42, INV-3)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await freshProject(page, playwright, testInfo, "Found renamed");
  // The reply to the addition is lost, and the same request again is answered that it is too old: the project is read.
  // A check would show the floor as made, and the colleague's name, before the reading (version 6 story 2.4, E04-REQ-20).
  await withoutChecks(page);
  let tries = 0;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, async (route) => {
    tries += 1;
    if (tries === 1) { await route.fetch(); return route.abort(); }
    if (tries === 2) { await held; return route.fulfill(refusalFor("operation_expired")); }
    return route.fallback();
  });
  await submit(page, "Add floor", "Level 2");
  await expect.poll(() => tries, { timeout: 30_000 }).toBe(2);
  await button(page, "Rename floor Level 2").click();
  await field(page).fill("Typed");
  await colleagueRenames(playwright, origin, project, "Level 2", "Theirs");
  release();
  await expect(floorNames(page)).toHaveText(["Ground floor", "Theirs"]);
  await expect(buildings(page).locator(".floor-form-help")).toHaveText("Saved name: Theirs");
  await field(page).press("Enter");
  await expectNotSaved(page, "Typed", "someone else changed this.");
  expect(await sentBy(page, changes)).toBe(0);
  expect(tries, "nothing was sent for the refused Save").toBe(2);
  await field(page).press("Enter");
  await expect(status(page)).toHaveText("Saved");
  expect(await storedFloors(playwright, origin, project)).toEqual(["Ground floor", "Typed"]);
});

test("Session ended: the name stays listed, and after signing in again it is saved by itself (E03-REQ-42)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Ended ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor("ended", testInfo), name: "Ended member", projects: [{ projectId: project.id, role: "editor" }] });
  await signInThroughApi(page.context(), origin, member);
  await openProject(page, origin, project);
  // A check would tell the page first (version 6 story 2.4), and its dialog would lie over the form.
  const checksThrough = await withoutChecks(page);
  await page.context().clearCookies();
  await submit(page, "Add floor", "Level 2");
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await checksThrough();
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect(await storedFloors(playwright, origin, project)).toEqual(["Ground floor", "Level 2"]);
});

test("The network off and on again: the name waits under the banner and is then saved, once (E03-REQ-42)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await freshProject(page, playwright, testInfo, "Offline");
  await page.context().setOffline(true);
  await submit(page, "Rename floor Ground floor", "Lobby");
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(page.locator(".connection-banner")).toBeVisible();
  await page.context().setOffline(false);
  await expect(status(page)).toHaveText("Saved", { timeout: 30_000 });
  await expect(page.locator(".connection-banner")).toHaveCount(0);
  expect(await storedFloors(playwright, origin, project)).toEqual(["Lobby"]);
  expect(logOf(project.id)()).toHaveLength(1);
});

test("A row chosen while a wall is being drawn opens the form and the drawing goes on, and a Viewer's choice opens no form (E03-REQ-45)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Chosen ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor("chosen", testInfo), name: "Chosen member", projects: [{ projectId: project.id, role: "editor" }] });
  await signInThroughApi(page.context(), origin, member);
  await openProject(page, origin, project);
  // A check would bring the colleague's item to the page (version 6 story 2.4).
  await withoutChecks(page);
  await colleagueAdds(playwright, origin, project, "Level 3");
  await submit(page, "Add floor", "Level 3");
  await expect(status(page)).toHaveText("Unsaved 1");
  await clearMap(page);
  await page.getByRole("toolbar", { name: "Map drawing tools" }).getByRole("button", { name: "Wall tool" }).click();
  // On a phone the tool opens the properties over the map.
  await clearMap(page);
  await page.locator(".leaflet-container").click({ position: clearPlace(page) });
  await chooseRow(page, "Level 3");
  await expect(field(page)).toHaveValue("Level 3");
  await expect(page.getByRole("toolbar", { name: "Map drawing tools", includeHidden: true }).getByRole("button", { name: "Wall tool", includeHidden: true })).toHaveClass(/active/);
  await expect(floorButton(page, "Ground floor")).toHaveAttribute("aria-current", "page");
  await button(page, "Cancel").click();
  await setRole(playwright, origin, project, member, "viewer");
  await readAgain(page, member);
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await chooseRow(page, "Level 3");
  await showBuildings(page);
  await expect(field(page)).toHaveCount(0);
});

test("Slow save: a tool chosen while a floor is being saved is kept, the floor shown stays, and the new one is in the list", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Slow ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await openProject(page, origin, project);
  const release = await holdChanges(page);
  await submit(page, "Add floor", "Level 2");
  await clearMap(page);
  const reader = page.getByRole("toolbar", { name: "Map drawing tools" }).getByRole("button", { name: "Reader" });
  await reader.click();
  await expect(reader).toHaveClass(/active/);
  release();
  await expect(page.locator(".toast")).toContainText("Level 2 added.");
  await expect(page.locator(".toast")).not.toContainText("Import");
  await showBuildings(page);
  await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
  await expectShown(page, "Building A", "Ground floor");
  await expect(reader, "the reader tool is still chosen").toHaveClass(/active/);
});

for (const under of ["finished", "still under way"]) {
  test(`Slow save, a drag ${under}: with the camera selected before a floor is saved and moved meanwhile, the page stays on its floor and the move is kept`, async ({ page, playwright }, testInfo) => {
    const origin = originOf(testInfo);
    const [project] = await secondServerProjects(playwright, origin, [`Slow drag ${under} ${testInfo.project.name}`]);
    await signInThroughApi(page.context(), origin, SECOND);
    await page.goto(`${origin}/projects/${project.id}`);
    await placeNamedDevice(page, "Entrance camera", clearPlace(page));
    const release = await holdChanges(page);
    await submit(page, "Add floor", "Level 2");
    await clearMap(page);
    const camera = page.locator('.leaflet-marker-icon[title$="Entrance camera"]');
    const start = await deviceAt(camera);
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(start[0] + 30, start[1] + 20, { steps: 4 });
    await page.mouse.move(start[0] + 60, start[1] + 40, { steps: 4 });
    if (under === "finished") await page.mouse.up();
    release();
    await expect(page.locator(".toast")).toContainText("Level 2 added.");
    if (under !== "finished") await page.mouse.up();
    await expect(page.locator(".toast")).not.toContainText("Import");
    await expect.poll(async () => (await deviceAt(camera))[0], "the camera stays where it was dragged").toBeGreaterThan(start[0] + 30);
    await expectShown(page, "Building A", "Ground floor");
    await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
  });
}

test("Slow save, another floor chosen meanwhile: the page stays on the floor chosen", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Slow choice ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await page.goto(`${origin}/projects/${project.id}`);
  await placeNamedDevice(page, "Entrance camera", clearPlace(page));
  await submit(page, "Add floor", "Level 2");
  await expectShown(page, "Building A", "Level 2");
  const release = await holdChanges(page);
  await submit(page, "Add floor", "Level 3");
  // The floor list waits for the save, so the floor is chosen by a device on it.
  await page.getByRole("navigation", { name: "Project workflow" }).getByRole("button", { name: "Equipment", exact: true }).click();
  await page.getByRole("tab", { name: /Project schedule/ }).click();
  await page.getByRole("button", { name: /^Locate .* on .*Ground floor/ }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  release();
  await expect(page.locator(".toast")).toContainText("Level 3 added.");
  await expectShown(page, "Building A", "Ground floor");
  await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2", "Level 3"]);
});

for (const what of ["a form begun in the list of floors", "nothing else"]) {
  test(`Slow save, ${what} meanwhile: ${what === "nothing else" ? "the new floor opens" : "the page stays as it is and says that the floor was added"} (E03-REQ-50)`, async ({ page, playwright }, testInfo) => {
    const { changes } = await freshProject(page, playwright, testInfo, `Slow ${what}`);
    changes.hold = true;
    await submit(page, "Add floor", "Level 2");
    if (what !== "nothing else") await button(page, "Rename Building A").click();
    await expect.poll(() => changes.held.length).toBe(1);
    await changes.held[0]();
    changes.hold = false;
    await expect(page.locator(".toast")).toContainText("Level 2 added.");
    await expectShown(page, "Building A", what === "nothing else" ? "Level 2" : "Ground floor");
  });
}

for (const [what, offset] of [["an hour fast", 60 * 60 * 1000], ["two days slow", -2 * DAY]]) {
  test(`Wrong clock: with the computer's clock ${what}, a floor is saved (E01-REQ-35)`, async ({ page, playwright }, testInfo) => {
    const origin = originOf(testInfo);
    const [project] = await secondServerProjects(playwright, origin, [`Clock ${what} ${testInfo.project.name}`]);
    await signInThroughApi(page.context(), origin, SECOND);
    await page.addInitScript((by) => {
      const Real = Date;
      const now = () => Real.now() + by;
      globalThis.Date = class extends Real {
        constructor(...given) { super(...(given.length === 0 ? [now()] : given)); }
        static now() { return now(); }
      };
    }, offset);
    await openProject(page, origin, project);
    expect(Math.abs(await page.evaluate(() => Date.now()) - Date.now() - offset), "the page's clock is wrong").toBeLessThan(60_000);
    const { sent } = await changesOf(page);
    await submit(page, "Add floor", "Level 2");
    await expect(status(page)).toHaveText("Saved");
    await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
    expect(Math.abs(Date.parse(sent[0].operationId.split(".")[0]) - Date.now()), "the identifier is dated by the server's clock").toBeLessThan(60_000);
    await page.reload();
    await manage(page);
    await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
  });
}
