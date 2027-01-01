// A floor that someone else deletes while a page has it (version 6 story 2.6, part 3; E06-REQ-42 to 48): it goes where
// nothing needs it, stays marked while it is shown or holds something unsaved, and nothing that was typed, drawn or
// dragged is dropped. Against the real built Worker, with real accounts on each browser project's second sign-in server.
// No page offers a deletion yet: the other person sends it through the change route.
import { expect, test } from "@playwright/test";
import { SOON, colleague, placement, wall } from "./news-helpers.mjs";
import { png } from "./drawing-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { buildings, setUpSecondServer, showBuildings, stayLocal, untilClosed } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import { answered, changesOf, expectAccessible, open, openedBy, sentBy, status, walls } from "./wall-helpers.mjs";
import { centreOf, clearMap, clickMap, inspector, mapStill, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const at = (pathname) => (url) => new URL(url).pathname === pathname;
const floorRow = (page, name) => buildings(page).getByRole("button", { name: new RegExp(`^${name},`) });
const floorLine = (page) => page.locator(".floor-line");
const panel = (page, name) => page.getByRole("dialog", { name: `${name} was deleted` });
const countLine = (page) => sidebar(page).locator(".workspace-label small");
const sized = (page, width) => page.setViewportSize({ width, height: width < 800 ? 812 : 800 });
/** Whether leaving the page would be asked about. */
const isAskedOnLeaving = (page) => page.evaluate(() => { const event = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; });

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

/** Chooses the floor `name` and waits until it is shown; a phone opens the list first, which the choice closes. */
async function choose(page, name) {
  await showBuildings(page);
  await floorRow(page, name).click();
  // A phone closes the list as the floor is shown, which may be after a reading.
  await expect(async () => {
    await showBuildings(page);
    await expect(floorRow(page, name)).toHaveAttribute("aria-current", "page", { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

/**
 * An Editor's project, open, with the ground floor and two empty floors, Loft and Cellar, and someone else at it, who
 * deletes a floor by its name: `remove("Loft")`, with anything else of the same operation.
 */
async function threeFloors(page, playwright, testInfo, label) {
  const made = await openedBy(page, playwright, testInfo, label, "deleted");
  const other = await colleague(playwright, made.origin, made.project);
  const { floors: [ground], buildings: [building] } = await other.read();
  const ids = { Ground: ground.id, Loft: crypto.randomUUID(), Cellar: crypto.randomUUID() };
  await other.send(
    { action: "add", item: "floor", id: ids.Loft, buildingId: building.id, name: "Loft" },
    { action: "add", item: "floor", id: ids.Cellar, buildingId: building.id, name: "Cellar" },
  );
  await open(page, made.origin, made.project);
  const remove = (name, ...more) => other.send(...more, (held) => ({ action: "delete", item: "floor", id: ids[name], version: held.floors.find((floor) => floor.id === ids[name]).version }));
  return { ...made, other, ids, remove };
}

for (const width of [1280, 375]) {
  test(`${width} wide: a deleted floor that is not shown goes from the list; the one shown stays, says who deleted it, and goes once another is chosen (E06-REQ-42, 43, 47)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `goes${width}`);
    await choose(page, "Loft");
    // Nothing of the floor shown is disturbed.
    await of.remove("Cellar");
    await showBuildings(page);
    await expect(floorRow(page, "Cellar")).toHaveCount(0, SOON);
    await expect(floorRow(page, "Loft")).toHaveAttribute("aria-current", "page");
    await expect(floorLine(page)).toHaveText("");

    await of.remove("Loft");
    await expect(floorLine(page)).toHaveText(/^Loft was deleted by .+\. Nothing more can be saved on it\. Choose another floor\.$/, SOON);
    await expect(buildings(page).locator(".floor-deleted-line")).toHaveText(/^Deleted by .+$/);
    await expect(floorRow(page, "Loft")).toHaveAttribute("aria-label", /, deleted$/);
    await expect(countLine(page)).toHaveText("1 floors · 0 devices", SOON);
    await expect(status(page)).toHaveText("Saved");
    await expectAccessible(page, ".floor-deleted-line");
    await choose(page, "Ground floor");
    await showBuildings(page);
    await expect(floorRow(page, "Loft")).toHaveCount(0);
    await expect(floorLine(page)).toHaveText("");
    await of.other.dispose();
  });

  test(`${width} wide: a wall being drawn as its floor is deleted is finished and listed as not saved; its window copies it and lets it go by keyboard, and sends nothing (E06-REQ-40, 43 to 47; INV-3)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `wall${width}`);
    const changes = await changesOf(page);
    await choose(page, "Loft");
    await clearMap(page);
    await pressTool(page, "Wall");
    await clickMap(page, [0.3, 0.4], [0.6, 0.45]);
    await of.remove("Loft");
    await expect(floorLine(page)).toContainText("Loft was deleted by", SOON);
    await expect(inspector(page)).toContainText("2 points");
    expect(await isAskedOnLeaving(page), "a drawing under way is work").toBe(true);
    await pressIn(inspector(page), "Save wall");
    await expect(status(page)).toHaveText("Unsaved 1", SOON);
    await expect(inspector(page).locator(".save-reason")).toHaveText("not saved: its floor was deleted.");
    await expect(walls(page)).toHaveCount(1);
    expect(await isAskedOnLeaving(page)).toBe(true);
    // No part of the project: Ground floor and Cellar, which was never read.
    await expect(countLine(page)).toHaveText("2 floors");
    const sent = await sentBy(page, changes);

    const open_ = floorLine(page).getByRole("button", { name: "1 item not saved" });
    await open_.focus();
    await page.keyboard.press("Enter");
    const window_ = panel(page, "Loft");
    await expect(window_.getByRole("listitem")).toHaveText(/Wall.*not saved: its floor was deleted\./);
    await expectSharedClasses(page, { within: "dialog.modal[open] .deleted-panel" });
    await expectAccessible(page, "dialog.modal[open]");
    expect(await window_.evaluate((element) => element.scrollWidth <= element.clientWidth), "no scrolling sideways").toBe(true);
    await window_.getByRole("button", { name: "Copy", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(window_.locator(".copy-text-done, .copy-text-refused label").filter({ hasText: /Copied|Copying is not allowed/ })).toHaveCount(1);
    await window_.getByRole("button", { name: "Let it all go" }).focus();
    await page.keyboard.press("Enter");
    await expect(window_).toHaveCount(0);
    await expect(page.locator(".toast")).toContainText("Loft was let go.");
    await expect(walls(page)).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    expect(await sentBy(page, changes), "nothing is sent").toBe(sent);
    // It is shown, so it stays until another floor is.
    await expect(floorLine(page)).toContainText("Loft was deleted by");
    await choose(page, "Ground floor");
    await showBuildings(page);
    await expect(floorRow(page, "Loft")).toHaveCount(0);
    await of.other.dispose();
  });
}

test("A floor's name typed in its form keeps the floor until the form is closed; a floor being opened as it is deleted is said to be, and the floor shown stays (E06-REQ-44, 48)", async ({ page, playwright }, testInfo) => {
  await sized(page, 1280);
  const of = await threeFloors(page, playwright, testInfo, "forms");
  // A drawing's place on the Cellar, which goes with it.
  await of.other.send({ action: "add", item: "placement", id: of.ids.Cellar, floorId: of.ids.Cellar, values: placement() });
  await buildings(page).getByRole("button", { name: "Manage" }).click();
  await buildings(page).getByRole("button", { name: "Rename floor Loft" }).click();
  await buildings(page).getByLabel("Floor name").fill("Attic");
  await of.remove("Loft");
  await expect(buildings(page).locator(".floor-deleted-line")).toHaveText(/^Deleted by /, SOON);
  await expect(buildings(page).getByLabel("Floor name")).toHaveValue("Attic");
  expect(await isAskedOnLeaving(page)).toBe(true);
  await buildings(page).getByRole("button", { name: "Cancel" }).click();
  await expect(floorRow(page, "Loft")).toHaveCount(0);
  await buildings(page).getByRole("button", { name: "Done" }).click();

  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(at("/api/v1/project"), untilClosed(page, async (route) => {
    if (new URL(route.request().url()).searchParams.get("floor") !== of.ids.Cellar) return route.continue();
    await held;
    await route.continue().catch(() => {});
  }));
  await floorRow(page, "Cellar").click();
  await expect(floorLine(page)).toHaveText("Opening Cellar…");
  await of.remove("Cellar");
  await expect(floorLine(page)).toHaveText(/^Cellar was deleted by .+\.$/, SOON);
  await expect(floorRow(page, "Cellar")).toHaveCount(0);
  await expect(floorRow(page, "Ground floor")).toHaveAttribute("aria-current", "page");
  release();

  // The only loaded floor is deleted: it stays shown, with nothing else to show, until another is chosen.
  await of.other.send({ action: "add", item: "floor", id: crypto.randomUUID(), buildingId: (await of.other.read()).buildings[0].id, name: "Annexe" });
  await expect(floorRow(page, "Annexe")).toBeVisible(SOON);
  await page.reload();
  await expect(floorRow(page, "Ground floor")).toHaveAttribute("aria-current", "page");
  await of.remove("Ground");
  await expect(floorLine(page)).toContainText("Ground floor was deleted by", SOON);
  await expect(floorRow(page, "Ground floor")).toHaveAttribute("aria-current", "page");
  await floorRow(page, "Annexe").click();
  await expect(floorRow(page, "Annexe")).toHaveAttribute("aria-current", "page");
  await expect(floorRow(page, "Ground floor")).toHaveCount(0);
  await of.other.dispose();
});

test("A drawing dragged by its handle as its floor is deleted stays where it is let go, and is listed with the reason (E06-REQ-44)", async ({ page, playwright }, testInfo) => {
  await sized(page, 1280);
  const of = await threeFloors(page, playwright, testInfo, "drag");
  const changes = await changesOf(page);
  await choose(page, "Loft");
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Loft.png", 300, 200)));
  await clearMap(page);
  await mapStill(page);
  const move = page.getByTitle("Move site plan").first();
  const [x, y] = await centreOf(move);
  const sent = await sentBy(page, changes);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 20, { steps: 4 });
  await of.remove("Loft");
  await expect(floorLine(page)).toContainText("Loft was deleted by", SOON);
  await page.mouse.up();
  await expect(status(page)).toHaveText(/^(Conflict|Unsaved) 1$/, SOON);
  await expect(sidebar(page).locator(".plan-row .save-reason")).toHaveText("not saved: its floor was deleted.");
  expect(await sentBy(page, changes)).toBeLessThanOrEqual(sent + 1);
  await of.other.dispose();
});
