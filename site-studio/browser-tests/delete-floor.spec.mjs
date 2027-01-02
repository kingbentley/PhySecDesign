// A person deletes a floor or a building (version 6 story 2.6, part 4; E06-REQ-50 to 59; INV-3, INV-4): the question,
// the wait, the refusal with what stands in the way, no answer, the last one, and where the page and the focus go
// afterwards, by keyboard. Against the real built Worker, with real accounts on each browser project's second sign-in
// server.
import { expect, test } from "@playwright/test";
import { SOON, camera, colleague, wall } from "./news-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { buildings, openWithoutServer, setUpSecondServer, showBuildings, stayLocal } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import { changesOf, expectAccessible, open, openedBy, sentBy, status, walls } from "./wall-helpers.mjs";
import { clearMap, clickMap, inspector, pressIn, pressTool } from "./workspace-helpers.mjs";

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const floorRow = (page, name) => buildings(page).getByRole("button", { name: new RegExp(`^${name},`) });
const deleteControl = (page, name) => buildings(page).getByRole("button", { name: `Delete ${name}`, exact: true });
const box = (page) => buildings(page).locator("[data-delete-box]");
const title = (page) => box(page).locator(".delete-place-title");
const floorLine = (page) => page.locator(".floor-line");
const toast = (page) => page.locator(".toast");
const sized = (page, width) => page.setViewportSize({ width, height: width < 800 ? 812 : 800 });
const noSidewaysScroll = async (page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "the page does not scroll sideways").toBe(true);
  for (const selector of [".sidebar", "[data-delete-box]"]) {
    expect(await page.locator(selector).first().evaluate((element) => element.scrollWidth <= element.clientWidth), `${selector} does not scroll sideways`).toBe(true);
  }
};
const press = async (page, locator, key = "Enter") => {
  await locator.focus();
  await page.keyboard.press(key);
};
const manage = async (page) => {
  await showBuildings(page);
  if (!(await buildings(page).getByRole("button", { name: "Done" }).count())) await press(page, buildings(page).getByRole("button", { name: "Manage" }));
};
/** Delete and then "Delete" in the question, by keys. */
async function deleteByKeys(page, name) {
  await press(page, deleteControl(page, name));
  await expect(title(page)).toHaveText(`Delete \u201c${name}\u201d?`);
  await press(page, box(page).getByRole("button", { name: "Delete", exact: true }));
}
const versionOf = (held, item, id) => held[`${item}s`].find((one) => one.id === id).version;

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

/**
 * An Editor's project, open, with the ground floor, Loft and Cellar in the first building, and someone else at it.
 * `before` is what that person adds before the page opens.
 */
async function threeFloors(page, playwright, testInfo, label, before = () => []) {
  const made = await openedBy(page, playwright, testInfo, label, "delfloor");
  const other = await colleague(playwright, made.origin, made.project);
  const { floors: [ground], buildings: [building] } = await other.read();
  const ids = { Ground: ground.id, Loft: crypto.randomUUID(), Cellar: crypto.randomUUID(), building: building.id };
  await other.send(
    { action: "add", item: "floor", id: ids.Loft, buildingId: building.id, name: "Loft" },
    { action: "add", item: "floor", id: ids.Cellar, buildingId: building.id, name: "Cellar" },
    ...before(ids),
  );
  await open(page, made.origin, made.project);
  const addCamera = (floor, name) => other.send({ action: "add", item: "device", id: crypto.randomUUID(), floorId: ids[floor], values: camera(name, 2) });
  return { ...made, other, ids, addCamera };
}

for (const width of [1280, 375]) {
  test(`${width} wide: by keys, a floor is asked about once more; one with a camera and a building with floors are refused with what is there; an empty one goes and the focus takes its place (E06-REQ-50, 53, 54, 58, 59)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `keys${width}`);
    const changes = await changesOf(page);
    await manage(page);
    await expect(deleteControl(page, "Loft")).toBeVisible();

    await press(page, deleteControl(page, "Loft"));
    await expect(title(page)).toBeFocused();
    await expect(box(page)).toContainText("Only an empty floor can be deleted. The place of its drawing and its analysis settings are deleted with it. This cannot be undone.");
    await expectSharedClasses(page, { within: "[data-delete-box]" });
    await expectAccessible(page, ".floor-manager [data-delete-box]");
    await noSidewaysScroll(page);
    await page.keyboard.press("Escape");
    await expect(box(page)).toHaveCount(0);
    await expect(deleteControl(page, "Loft")).toBeFocused();
    await page.keyboard.press("Enter");
    await press(page, box(page).getByRole("button", { name: "Cancel" }));
    await expect(box(page)).toHaveCount(0);
    await expect(deleteControl(page, "Loft")).toBeFocused();
    expect(await sentBy(page, changes), "nothing is sent").toBe(0);

    // A colleague has just put a camera on Cellar, with a long name that is markup.
    const long = `<img src=x> ${"Gate".repeat(16)}`;
    await of.addCamera("Cellar", long);
    await deleteByKeys(page, "Cellar");
    await expect(title(page)).toHaveText("\u201cCellar\u201d was not deleted. It holds 1 device:", SOON);
    await expect(title(page)).toBeFocused();
    await expect(box(page).getByRole("listitem")).toHaveText([new RegExp(`${long.replaceAll("?", "\\?")}$`)]);
    await expect(box(page).locator("img")).toHaveCount(0);
    await expect(floorRow(page, "Cellar")).toHaveCount(1);
    await expectAccessible(page, ".floor-manager [data-delete-box]");
    await noSidewaysScroll(page);
    await press(page, box(page).getByRole("button", { name: "Close" }));
    await expect(deleteControl(page, "Cellar")).toBeFocused();

    // Loft, between Ground floor and Cellar: the next floor's row takes the focus.
    await deleteByKeys(page, "Loft");
    await expect(floorRow(page, "Loft")).toHaveCount(0, SOON);
    await expect(floorRow(page, "Cellar")).toBeFocused();
    await expect(toast(page)).toContainText("Loft deleted.");
    await expect(floorRow(page, "Ground floor")).toHaveAttribute("aria-current", "page");
    await expect(walls(page)).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    await of.other.dispose();
  });

  test(`${width} wide: a deleted floor that is shown gives way to the next one, which is read first where it is not loaded; the last of a building leaves the focus on Add floor (E06-REQ-53, 57, 58)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `shown${width}`);
    const readings = [];
    await page.route((url) => new URL(url).pathname === "/api/v1/project" && url.search.includes(of.ids.Loft), (route) => new Promise((resolve) => {
      readings.push(() => route.continue().then(resolve));
    }));
    await manage(page);
    // Ground floor is shown, and Loft has not been read.
    await deleteByKeys(page, "Ground floor");
    await expect.poll(() => readings.length, SOON).toBe(1);
    // Until Loft is there the deleted floor stays, with its line.
    await expect(floorRow(page, "Ground floor")).toHaveAttribute("aria-current", "page");
    await expect(floorLine(page)).toContainText("You deleted this floor. Choose another floor.");
    await expect(toast(page)).toContainText("Ground floor deleted.");
    await expect(floorRow(page, "Loft")).toBeFocused();
    await readings[0]();
    await showBuildings(page);
    await expect(floorRow(page, "Loft")).toHaveAttribute("aria-current", "page", SOON);
    await expect(floorRow(page, "Ground floor")).toHaveCount(0);
    await expect(floorLine(page)).toHaveText("");

    // The last of its building, shown or not: "Add floor" takes the focus.
    await manage(page);
    await deleteByKeys(page, "Cellar");
    await expect(floorRow(page, "Cellar")).toHaveCount(0, SOON);
    await expect(toast(page)).toContainText("Cellar deleted.");
    await expect(buildings(page).getByRole("button", { name: "Add floor" })).toBeFocused();

    // One floor and one building are left: the reason is at each control, and a press sends nothing (E06-REQ-51).
    const changes = await changesOf(page);
    for (const [name, reason] of [["Loft", "A project keeps at least one floor."], ["Building A", "A project keeps at least one building."]]) {
      await expect(deleteControl(page, name)).toHaveAttribute("aria-disabled", "true");
      await expect(deleteControl(page, name)).toHaveAccessibleDescription(reason);
      await press(page, deleteControl(page, name));
      await expect(title(page)).toHaveText(reason);
      await expect(box(page).getByRole("button", { name: "Delete" })).toHaveCount(0);
      await press(page, box(page).getByRole("button", { name: "Close" }));
    }
    expect(await sentBy(page, changes)).toBe(0);
    await of.other.dispose();
  });
}

test("a building with floors is refused with their names, and an empty one goes (E06-REQ-54, 58)", async ({ page, playwright }, testInfo) => {
  const annexe = crypto.randomUUID(), shed = crypto.randomUUID();
  const of = await threeFloors(page, playwright, testInfo, "building", () => [
    { action: "add", item: "building", id: annexe, name: "Annexe", floor: { id: shed, name: "Shed" } },
  ]);
  await manage(page);
  await deleteByKeys(page, "Annexe");
  await expect(title(page)).toHaveText("\u201cAnnexe\u201d was not deleted. It has 1 floor:", SOON);
  await expect(box(page).getByRole("listitem")).toHaveText(["Shed"]);
  await press(page, box(page).getByRole("button", { name: "Close" }));
  await deleteByKeys(page, "Shed");
  await expect(floorRow(page, "Shed")).toHaveCount(0, SOON);
  await expect(buildings(page).getByRole("button", { name: "Add floor" }).last()).toBeFocused();
  await deleteByKeys(page, "Annexe");
  await expect(deleteControl(page, "Annexe")).toHaveCount(0, SOON);
  await expect(toast(page)).toContainText("Annexe deleted.");
  await expect(buildings(page).getByRole("button", { name: "Add building" })).toBeFocused();
  expect((await of.other.read()).buildings.map(({ id }) => id)).toEqual([of.ids.building]);
  await of.other.dispose();
});

test("no deletion is sent while something on the floor is not saved, or a shape is half drawn there (E06-REQ-52; INV-3)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "unsaved");
  const changes = await changesOf(page);
  const saying = "Something on this floor is not saved yet. Wait until it is, or let it go, then delete the floor.";
  await clearMap(page);
  await pressTool(page, "Wall");
  await clickMap(page, [0.3, 0.4], [0.6, 0.45]);
  await manage(page);
  await press(page, deleteControl(page, "Ground floor"));
  await expect(title(page)).toHaveText(saying);
  await expect(title(page)).toBeFocused();
  await expect(box(page).getByRole("button", { name: "Delete" })).toHaveCount(0);
  await expect(inspector(page)).toContainText("2 points");
  expect(await sentBy(page, changes)).toBe(0);

  // The wall is saved, but for the answer, which is held: not saved yet.
  changes.hold = true;
  await pressIn(inspector(page), "Save wall");
  await expect.poll(() => changes.sent.length).toBe(1);
  await press(page, deleteControl(page, "Ground floor"));
  await expect(title(page)).toHaveText(saying);
  expect(await sentBy(page, changes)).toBe(1);
  // Another floor is not touched by it.
  await press(page, deleteControl(page, "Loft"));
  await expect(title(page)).toHaveText("Delete \u201cLoft\u201d?");
  await changes.held[0]();
  await expect(status(page)).toHaveText("Saved", SOON);
  await of.other.dispose();
});

test("while the answer is out the floor stays as it was, also when the news of the deletion comes first; a wall added meanwhile is listed and not lost (E06-REQ-40, 53; INV-3)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "held");
  const changes = await changesOf(page);
  changes.hold = true;
  await manage(page);
  await deleteByKeys(page, "Ground floor");
  await expect(box(page).getByRole("status")).toHaveText("Deleting\u2026");
  await expect.poll(() => changes.held.length).toBe(1);
  await expect(deleteControl(page, "Loft")).toBeDisabled();
  await expect(buildings(page).getByRole("button", { name: "Rename floor Ground floor" })).toBeDisabled();
  // The server deletes it, and the answer is kept from the page: the checks bring the news first.
  let answer;
  await changes.held[0](async (route) => {
    const reply = await route.fetch();
    answer = () => route.fulfill({ response: reply });
  });
  await expect(page.locator(".sidebar .workspace-label small")).toContainText("2 floors", SOON);
  await expect(floorRow(page, "Ground floor")).toHaveAttribute("aria-current", "page");
  await expect(box(page).getByRole("status")).toHaveText("Deleting\u2026");
  await expect(floorLine(page)).toHaveText("");
  await expect(buildings(page).locator(".floor-deleted-line")).toHaveCount(0);

  // A wall drawn on it while the answer is out is refused by the store, and is listed.
  changes.hold = false;
  await clearMap(page);
  await pressTool(page, "Wall");
  await clickMap(page, [0.3, 0.4], [0.6, 0.45]);
  await pressIn(inspector(page), "Save wall");
  await expect(status(page)).toHaveText("Unsaved 1", SOON);
  await answer();
  await expect(toast(page)).toContainText("Ground floor deleted. 1 item on it is not saved.", SOON);
  await expect(page.locator(".toast")).not.toContainText("someone else");
  await showBuildings(page);
  await expect(floorRow(page, "Loft")).toHaveAttribute("aria-current", "page", SOON);
  await expect(floorRow(page, "Ground floor")).toHaveAttribute("aria-label", /, deleted$/);
  await expect(buildings(page).locator(".floor-deleted-line")).toContainText("Deleted by you");
  await expect(status(page)).toHaveText("Unsaved 1");
  await of.other.dispose();
});

for (const width of [1280, 375]) {
  test(`${width} wide: a floor chosen while the answer is out is the one opened, also where it is still being read (E06-REQ-14, 57)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `chosen${width}`);
    const readings = [];
    await page.route((url) => new URL(url).pathname === "/api/v1/project" && url.search.includes(of.ids.Cellar), (route) => new Promise((resolve) => {
      readings.push(() => route.continue().then(resolve, resolve));
    }));
    const changes = await changesOf(page);
    changes.hold = true;
    await manage(page);
    await deleteByKeys(page, "Ground floor");
    await expect.poll(() => changes.held.length).toBe(1);
    await press(page, floorRow(page, "Cellar"));
    await expect(floorLine(page)).toHaveText("Opening Cellar\u2026");
    await expect.poll(() => readings.length, SOON).toBe(1);
    await changes.held[0]();
    await expect(toast(page)).toContainText("Ground floor deleted.", SOON);
    // The choice stands: the next floor in the list is not opened in its place.
    await expect(floorLine(page)).toContainText("Opening Cellar\u2026");
    await readings[0]();
    // Below 800 px the panel closes as the floor is shown: only then is it asked for again.
    await expect(floorLine(page)).toHaveText("", SOON);
    await showBuildings(page);
    await expect(floorRow(page, "Cellar")).toHaveAttribute("aria-current", "page", SOON);
    await expect(floorRow(page, "Ground floor")).toHaveCount(0);
    await expect(floorRow(page, "Loft")).not.toHaveAttribute("aria-current", "page");
    await of.other.dispose();
  });

  test(`${width} wide: the export window offers no report of the floor shown once the news says it is deleted, before the answer (E06-REQ-45, 53)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `export${width}`);
    const changes = await changesOf(page);
    changes.hold = true;
    await manage(page);
    await deleteByKeys(page, "Ground floor");
    await expect.poll(() => changes.held.length).toBe(1);
    let answer;
    await changes.held[0](async (route) => {
      const reply = await route.fetch();
      answer = () => route.fulfill({ response: reply });
    });
    await expect(page.locator(".sidebar .workspace-label small")).toContainText("2 floors", SOON);
    await press(page, page.locator(".app-header").getByRole("button", { name: "Export", exact: true }));
    const window_ = page.getByRole("dialog", { name: "Export design" });
    await expect(window_.getByLabel("Floors").locator("option")).toHaveText(["All floors \u00b7 2"]);
    await press(page, window_.getByRole("button", { name: "Preview PDF" }));
    await expect(window_.getByRole("button", { name: "Download PDF" })).toBeVisible({ timeout: 60_000 });
    await expect(window_.getByRole("alert")).toHaveCount(0);
    await answer();
    await expect(toast(page)).toContainText("Ground floor deleted.", SOON);
    await of.other.dispose();
  });
}

test("no answer is said as it is and the same request is sent again: then it was deleted, or it is refused (E06-REQ-55)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "noanswer");
  const changes = await changesOf(page);
  changes.hold = true;
  await manage(page);
  await deleteByKeys(page, "Loft");
  await expect.poll(() => changes.held.length).toBe(1);
  // The server does it, and the answer is lost.
  await changes.held[0](async (route) => {
    await route.fetch();
    await route.abort();
  });
  await expect(box(page).getByRole("status")).toHaveText("It is not known yet whether Loft was deleted. This page asks again by itself.");
  await expect.poll(() => changes.held.length, SOON).toBe(2);
  expect(changes.sent[1]).toEqual(changes.sent[0]);
  await changes.held[1]();
  await expect(floorRow(page, "Loft")).toHaveCount(0, SOON);
  await expect(toast(page)).toContainText("Loft deleted.");

  // The request is lost on its way, and meanwhile the floor is used.
  await deleteByKeys(page, "Cellar");
  await expect.poll(() => changes.held.length, SOON).toBe(3);
  await changes.held[2]((route) => route.abort());
  await expect(box(page).getByRole("status")).toContainText("It is not known yet");
  await of.addCamera("Cellar", "Late");
  await expect.poll(() => changes.held.length, SOON).toBe(4);
  expect(changes.sent[3]).toEqual(changes.sent[2]);
  await changes.held[3]();
  await expect(title(page)).toHaveText("\u201cCellar\u201d was not deleted. It holds 1 device:", SOON);
  await expect(box(page).getByRole("listitem")).toHaveText([/Late$/]);
  expect(versionOf(await of.other.read(), "floor", of.ids.Cellar)).toBe(1);
  await of.other.dispose();
});

test("without a server, restoring a revision keeps the floor added since and the new name of a building, and Undo gives back the design from before (E06-REQ-60)", async ({ page }, testInfo) => {
  await openWithoutServer(page, signInServers(testInfo.project.name)[0].origin);
  const names = buildings(page).locator(".floor-row-copy > strong");
  const addFloor = async (name) => {
    await manage(page);
    await press(page, buildings(page).getByRole("button", { name: "Add floor" }).first());
    await buildings(page).getByRole("textbox").fill(name);
    await buildings(page).getByRole("textbox").press("Enter");
  };
  await showBuildings(page);
  await page.getByRole("button", { name: "Revisions" }).click();
  await page.getByLabel("Revision name").fill("Before");
  await page.getByRole("button", { name: "Save revision" }).click();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await addFloor("Added since");
  await expect(names).toHaveText(["Ground floor", "Added since"]);
  await manage(page);
  await press(page, buildings(page).getByRole("button", { name: "Rename Building A" }));
  await buildings(page).getByRole("textbox").fill("Head office");
  await buildings(page).getByRole("textbox").press("Enter");
  // The floor of the revision is removed, as this package does it.
  await press(page, buildings(page).getByRole("button", { name: "Remove floor Ground floor" }));
  await press(page, buildings(page).getByRole("button", { name: "Remove floor", exact: true }));
  await expect(names).toHaveText(["Added since"]);

  await page.getByRole("button", { name: "Revisions" }).click();
  await page.getByRole("button", { name: "Restore Before" }).click();
  await expect(toast(page)).toContainText("Restored Before. Buildings and floors added since stay, and names are as they are now.");
  await showBuildings(page);
  await expect(names).toHaveText(["Ground floor", "Added since"]);
  await expect(buildings(page).locator(".floor-building-toggle")).toContainText("Head office");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  // On a phone the step back closes the project panel, as the map shows another floor.
  await showBuildings(page);
  await expect(names).toHaveText(["Added since"]);
  await expect(buildings(page).locator(".floor-building-toggle")).toContainText("Head office");
});
