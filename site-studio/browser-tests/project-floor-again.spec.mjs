// Unsaved work on a deleted floor added again as a new floor, and the whole of buildings and floors with two people
// (version 6 story 2.6, part 5; E06-REQ-61, 62, 66, 67; INV-1 to INV-5). Against the real built Worker, with real
// accounts on each browser project's second sign-in server.
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { SOON, colleague } from "./news-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, buildings, person, setUpSecondServer, showBuildings, signInThroughApi, stayLocal, untilClosed } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import { CHANGE_PATH, close, expectAccessible, holdTimers, list, open, openList, openedBy, setRole, signInAgain, status } from "./wall-helpers.mjs";
import { clearMap, clickMap, field, inspector, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

test.describe.configure({ timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const floorRow = (page, name) => buildings(page).getByRole("button", { name: new RegExp(`^${name},`) });
const floorLine = (page) => page.locator(".floor-line");
const toast = (page) => page.locator(".toast");
const countLine = (page) => sidebar(page).locator(".workspace-label small");
const panel = (page, name) => page.getByRole("dialog", { name: `${name} was deleted` });
const sized = (page, width) => page.setViewportSize({ width, height: width < 800 ? 812 : 800 });
const press = async (page, locator) => {
  await locator.focus();
  await page.keyboard.press("Enter");
};

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

/**
 * Every button under a window of a deleted place lies inside the window and has its whole text inside it, with room round
 * it. The place of the text is measured too: a row that is set to the right runs out of the window on the left, where
 * nothing scrolls.
 */
async function expectWholeButtons(window_) {
  await expect.poll(() => window_.locator(".modal-actions button").evaluateAll((buttons) => buttons.filter((button) => {
    const range = document.createRange();
    range.selectNodeContents(button);
    const [box, text, inside] = [button.getBoundingClientRect(), range.getBoundingClientRect(), button.closest("dialog").getBoundingClientRect()];
    return button.scrollHeight > button.clientHeight || button.scrollWidth > button.clientWidth
      || box.left < inside.left || box.right > inside.right
      || text.top - box.top < 4 || box.bottom - text.bottom < 4 || text.left - box.left < 8 || box.right - text.right < 8;
  }).map((button) => button.textContent)), "no button cuts off its text").toEqual([]);
  expect(await window_.evaluate((element) => element.scrollWidth <= element.clientWidth), "no scrolling sideways").toBe(true);
}

/** Chooses the floor `name` and waits until it is shown; a phone opens the list first, which the choice closes. */
async function choose(page, name) {
  await showBuildings(page);
  await floorRow(page, name).click();
  await expect(async () => {
    await showBuildings(page);
    await expect(floorRow(page, name)).toHaveAttribute("aria-current", "page", { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

/** A second person's own page on the project, `width` wide. */
async function secondPage(browser, of, width) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: width < 800 ? 812 : 800 } });
  await stayLocal(context);
  await signInThroughApi(context, of.origin, SECOND);
  const page = await context.newPage();
  await open(page, of.origin, of.project);
  return { page, context };
}

/** An Editor's project, open, with the ground floor and an empty Loft, and someone else at it. */
async function withLoft(page, playwright, testInfo, label) {
  const made = await openedBy(page, playwright, testInfo, label, "again");
  const other = await colleague(playwright, made.origin, made.project);
  const { floors: [ground], buildings: [building] } = await other.read();
  const ids = { Ground: ground.id, Loft: crypto.randomUUID() };
  await other.send({ action: "add", item: "floor", id: ids.Loft, buildingId: building.id, name: "Loft" });
  await open(page, made.origin, made.project);
  return { ...made, other, ids, building };
}

/** Three cameras and a cable route between the first two of them, on the floor shown. */
async function placeAndJoin(page) {
  await clearMap(page);
  for (const at of [[0.3, 0.35], [0.55, 0.35], [0.4, 0.6]]) {
    await pressTool(page, "Camera");
    await clickMap(page, at);
  }
  await clearMap(page);
  await pressTool(page, "Cable");
  await pressIn(inspector(page), "Save route");
}

for (const width of [1280, 375]) {
  test(`${width} wide: three cameras and a route placed without a connection on a floor that another person deletes are added again by keyboard as a new floor with 4 items, and both people have it (E06-REQ-61, 64; INV-2, INV-3)`, async ({ page, context, browser, playwright }, testInfo) => {
    await sized(page, width);
    const of = await withLoft(page, playwright, testInfo, `again${width}`);
    const them = await secondPage(browser, of, width);
    await choose(page, "Loft");
    await context.setOffline(true);
    await placeAndJoin(page);
    await expect(status(page)).toHaveText("Unsaved 4", SOON);
    // The other person deletes the floor, which is empty in the store, with the control of their list.
    await showBuildings(them.page);
    await buildings(them.page).getByRole("button", { name: "Manage" }).click();
    await buildings(them.page).getByRole("button", { name: "Delete Loft", exact: true }).click();
    await buildings(them.page).locator("[data-delete-box]").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(floorRow(them.page, "Loft")).toHaveCount(0);
    await context.setOffline(false);
    await expect(floorLine(page)).toContainText("Loft was deleted by", SOON);

    await press(page, floorLine(page).getByRole("button", { name: /items? not saved/ }));
    const window_ = panel(page, "Loft");
    await expect(window_.getByRole("listitem")).toHaveCount(4);
    await expectSharedClasses(page, { within: "dialog.modal[open] .deleted-panel" });
    await expectAccessible(page, "dialog.modal[open]");
    await expectWholeButtons(window_);
    await press(page, window_.getByRole("button", { name: "Add it again as a new floor, with 4 items" }));
    await expect(window_).toHaveCount(0);
    await expect(toast(page)).toContainText(/Loft (was added again and is being saved|added)\./);

    // It is opened once it is saved, with what was on the old one.
    await expect(status(page)).toHaveText("Saved", SOON);
    await showBuildings(page);
    await expect(floorRow(page, "Loft")).toHaveCount(1);
    await expect(floorRow(page, "Loft")).toHaveAttribute("aria-current", "page", SOON);
    await expect(floorRow(page, "Loft")).toHaveAttribute("aria-label", /3 devices/);
    await expect(floorLine(page)).toHaveText("");
    await expect(countLine(page)).toHaveText(/^2 floors/);

    const held = await of.other.read();
    const floor = held.floors.find((one) => one.name.value === "Loft");
    expect(floor.id, "a new floor").not.toBe(of.ids.Loft);
    const on = held.items.filter((item) => item.floorId === floor.id);
    const cameras = on.filter((item) => item.item === "device");
    expect(cameras.map((item) => item.values.label).sort(), "numbered by the server").toEqual(["C-01", "C-02", "C-03"]);
    const [route] = on.filter((item) => item.item === "route");
    expect(cameras.map((item) => item.id)).toEqual(expect.arrayContaining([route.values.fromDeviceId, route.values.toDeviceId]));

    // The other person has it too.
    await showBuildings(them.page);
    await expect(floorRow(them.page, "Loft")).toHaveCount(1, SOON);
    await choose(them.page, "Loft");
    await showBuildings(them.page);
    await expect(floorRow(them.page, "Loft")).toHaveAttribute("aria-label", /3 devices/);
    await them.context.close();
    await of.other.dispose();
  });

  test(`${width} wide: two people in a project of three buildings and ten floors each open one floor, each other floor once, and every window and file holds all ten (E06 Done when; E06-REQ-10, 11, 18; INV-1)`, async ({ page, browser, playwright }, testInfo) => {
    await sized(page, width);
    const of = await openedBy(page, playwright, testInfo, `whole${width}`, "again");
    const other = await colleague(playwright, of.origin, of.project);
    const { floors: [ground], buildings: [building] } = await other.read();
    const annexe = crypto.randomUUID(), works = crypto.randomUUID();
    const floors = [[ground.id, "Ground floor"]];
    const make = (name) => { const id = crypto.randomUUID(); floors.push([id, name]); return id; };
    await other.send(
      { action: "add", item: "floor", id: make("Level 2"), buildingId: building.id, name: "Level 2" },
      { action: "add", item: "floor", id: make("Level 3"), buildingId: building.id, name: "Level 3" },
      { action: "add", item: "building", id: annexe, name: "Annexe", floor: { id: make("Annexe 1"), name: "Annexe 1" } },
      ...["Annexe 2", "Annexe 3"].map((name) => ({ action: "add", item: "floor", id: make(name), buildingId: annexe, name })),
      { action: "add", item: "building", id: works, name: "Works", floor: { id: make("Works 1"), name: "Works 1" } },
      ...["Works 2", "Works 3", "Works 4"].map((name) => ({ action: "add", item: "floor", id: make(name), buildingId: works, name })),
    );
    expect(floors).toHaveLength(10);
    // A camera on each floor, so that a schedule or a file that lacks one floor is seen to.
    await other.send(...floors.map(([floorId, name], n) => ({ action: "add", item: "device", id: crypto.randomUUID(), floorId, values: { type: "camera", name: `At ${name}`, lat: 41.8898 + n / 100000, lng: -87.6369, bearing: 180, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed", sensorWidth: 8 * Math.tan(Math.PI / 5), aspectRatio: 16 / 9, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 6, bitrateMbps: 4, recordingPercent: 100 } })));

    const them = await secondPage(browser, of, width);
    await them.page.goto(`${of.origin}/projects`);
    const people = [page, them.page];
    const asked = people.map((one) => {
      const list = [];
      one.on("request", (request) => { const url = new URL(request.url()); if (url.pathname === "/api/v1/project") list.push(url.searchParams.get("floor")); });
      return list;
    });
    for (const [at, one] of people.entries()) {
      await open(one, of.origin, of.project);
      expect(asked[at], "opened with one reading").toEqual([null]);
      // Two floors are opened, and the first again: each is asked for once.
      for (const name of ["Works 4", "Annexe 2", "Ground floor", "Works 4"]) await choose(one, name);
      expect(asked[at]).toEqual([null, floors[9][0], floors[4][0]]);
      const nav = (name) => one.getByRole("navigation", { name: "Project workflow" }).getByRole("button", { name, exact: true });
      const dialog = one.locator("dialog.modal[open]");
      await press(one, nav("Equipment"));
      await dialog.getByRole("tab", { name: /^Project schedule/ }).click();
      await expect(dialog.getByRole("tab", { name: /^Project schedule/ })).toHaveText("Project schedule 10", SOON);
      for (const [, name] of floors) await expect(dialog).toContainText(`At ${name}`);
      // Every other floor was asked for once.
      expect(asked[at].slice(1).sort()).toEqual(floors.slice(1).map(([id]) => id).sort());
      await dialog.getByRole("button", { name: /^Close/ }).first().click();
      for (const name of ["Materials", "Capacity"]) {
        await press(one, nav(name));
        await expect(dialog).toBeVisible();
        await expect(dialog.getByText(/Loading every floor/)).toHaveCount(0);
        await dialog.getByRole("button", { name: /^Close/ }).first().click();
      }
      await one.locator(".app-header").getByRole("button", { name: "Export", exact: true }).click();
      const exporting = one.getByRole("dialog", { name: "Export design" });
      await expect(exporting.getByLabel("Floors").locator("option")).toContainText(["All floors \u00b7 10"]);
      await exporting.getByLabel("Floors").selectOption("project");
      await exporting.getByRole("button", { name: "Preview PDF" }).click();
      await expect(exporting.getByRole("button", { name: "Download PDF" })).toBeVisible({ timeout: 90_000 });
      const download = one.waitForEvent("download");
      await exporting.getByRole("button", { name: "Download editable project (JSON)" }).click();
      const file = JSON.parse(await readFile(await (await download).path(), "utf8"));
      expect(file.buildings).toHaveLength(3);
      expect(file.floors.map((floor) => floor.devices.length)).toEqual(Array(10).fill(1));
      expect(asked[at], "no floor was asked for twice").toHaveLength(10);
    }
    await them.context.close();
    await other.dispose();
  });
}

test("Two people delete at once the last two floors: one floor is left, one page says that it deleted its floor and the other that a project keeps at least one (E06-REQ-67)", async ({ page, browser, playwright }, testInfo) => {
  await sized(page, 1280);
  const of = await withLoft(page, playwright, testInfo, "lasttwo");
  const them = await secondPage(browser, of, 1280);
  const waiting = [];
  for (const one of [page, them.page]) {
    await one.route((url) => new URL(url).pathname === CHANGE_PATH, untilClosed(one, async (route) => {
      await new Promise((resolve) => { waiting.push(resolve); });
      await route.continue().catch(() => {});
    }));
  }
  for (const [one, name] of [[page, "Ground floor"], [them.page, "Loft"]]) {
    await buildings(one).getByRole("button", { name: "Manage" }).click();
    await buildings(one).getByRole("button", { name: `Delete ${name}`, exact: true }).click();
    await buildings(one).locator("[data-delete-box]").getByRole("button", { name: "Delete", exact: true }).click();
  }
  await expect.poll(() => waiting.length).toBe(2);
  waiting[0]();
  await expect(toast(page)).toContainText("Ground floor deleted.", SOON);
  waiting[1]();
  await expect(buildings(them.page).locator("[data-delete-box]")).toContainText("A project keeps at least one floor and one building", SOON);
  expect((await of.other.read()).floors.map((floor) => floor.name.value)).toEqual(["Loft"]);
  await them.context.close();
  await of.other.dispose();
});

test("Edits of a deleted floor that are kept while another member is signed in stay in the offer with that reason, to be copied or discarded (E06-REQ-66; INV-3)", async ({ page, context, playwright }, testInfo) => {
  await sized(page, 1280);
  const of = await withLoft(page, playwright, testInfo, "kept");
  const otherMember = await person(playwright, of.origin, { email: emailFor("keptother", testInfo, "again"), name: "Another Other", projects: [{ projectId: of.project.id, role: "editor" }] });
  const sent = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === CHANGE_PATH) sent.push(request.postDataJSON()); });
  await choose(page, "Loft");
  await context.setOffline(true);
  await placeAndJoin(page);
  await of.other.send((held) => ({ action: "delete", item: "floor", id: of.ids.Loft, version: held.floors.find((floor) => floor.id === of.ids.Loft).version }));
  await context.setOffline(false);
  await expect(floorLine(page)).toContainText("Loft was deleted by", SOON);
  await expect(status(page)).toHaveText("Unsaved 4", SOON);
  // Someone else signs in, in this browser: the page keeps the edits there and goes.
  const visibility = (value) => page.evaluate((state) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  }, value);
  await visibility("hidden");
  await context.clearCookies();
  await visibility("visible");
  await signInAgain(page, otherMember);
  await expect(page.getByTestId("account-name")).toHaveText(otherMember.name);
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByLabel("Email").fill(of.member.email);
  await page.getByLabel("Password").fill(of.member.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(of.member.name);
  await open(page, of.origin, of.project);
  const before = sent.length;
  await expect(page.locator(".kept-notice")).toContainText("4 edits you made here");
  await page.getByRole("button", { name: "Show them" }).click();
  const kept = page.getByRole("dialog", { name: "Edits that may not be saved" });
  await expect(kept.getByRole("listitem")).toHaveCount(4);
  // Those that the server has refused say why; one still without an answer says that it may have been saved.
  await expect(kept.getByRole("listitem").filter({ hasText: "its floor was deleted." }).first()).toBeVisible();
  await kept.getByRole("button", { name: "Put back" }).click();
  await expect(kept.getByRole("listitem")).toHaveCount(4);
  for (const row of await kept.getByRole("listitem").all()) await expect(row).toContainText("not put back: its floor was deleted.");
  expect(sent, "nothing is sent").toHaveLength(before);
  await kept.getByRole("listitem").first().getByRole("button", { name: "Copy" }).click();
  await expect(kept.locator(".copy-text-done, .copy-text-refused label").filter({ hasText: /Copied|Copying is not allowed/ })).toHaveCount(1);
  await kept.getByRole("button", { name: "Discard", exact: true }).click();
  await kept.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.locator(".kept-notice")).toHaveCount(0);
  await of.other.dispose();
});

for (const width of [1280, 375]) {
  test(`${width} wide: a floor added again under a name that is taken by then waits with what is on it, Remove asks first, and a new name saves all (E06-REQ-63, 65; INV-3)`, async ({ page, context, playwright }, testInfo) => {
    await sized(page, width);
    const of = await withLoft(page, playwright, testInfo, `taken${width}`);
    await choose(page, "Loft");
    await context.setOffline(true);
    await clearMap(page);
    await pressTool(page, "Camera");
    await clickMap(page, [0.4, 0.4]);
    // Another deletes the floor, and makes a new one of the same name.
    await of.other.send((held) => ({ action: "delete", item: "floor", id: of.ids.Loft, version: held.floors.find((floor) => floor.id === of.ids.Loft).version }));
    await of.other.send({ action: "add", item: "floor", id: crypto.randomUUID(), buildingId: of.building.id, name: "Loft" });
    await context.setOffline(false);
    await expect(floorLine(page)).toContainText("Loft was deleted by", SOON);
    // While a wall is being drawn there, the window says what to finish first, and nothing is done.
    await clearMap(page);
    await pressTool(page, "Wall");
    await clickMap(page, [0.3, 0.6]);
    await press(page, floorLine(page).getByRole("button", { name: "1 item not saved" }));
    const addIt = panel(page, "Loft").getByRole("button", { name: "Add it again as a new floor, with 1 item" });
    await press(page, addIt);
    await expect(panel(page, "Loft").locator("p.save-reason[role=status]")).toHaveText("Finish or cancel what you are doing there, and wait for what is being saved, then add it again.");
    await panel(page, "Loft").getByRole("button", { name: "Close", exact: true }).click();
    await pressIn(inspector(page), "Cancel");
    await press(page, floorLine(page).getByRole("button", { name: "1 item not saved" }));
    // A page that fails as it makes the new floor says that it failed, not that something on the floor is missing.
    await page.evaluate(() => {
      window.realRandomUUID = Crypto.prototype.randomUUID;
      Crypto.prototype.randomUUID = () => { window.madeUp = true; throw new Error("made up"); };
    });
    await press(page, addIt);
    await expect(panel(page, "Loft").locator("p.save-reason[role=status]")).toHaveText("It could not be added again. Nothing was changed.");
    expect(await page.evaluate(() => { Crypto.prototype.randomUUID = window.realRandomUUID; return window.madeUp; })).toBe(true);
    await press(page, addIt);
    await expect(status(page)).toHaveText("Unsaved 2", SOON);

    // Chosen in the list of what is not saved, an item of the floor that waits goes to the floor's row: it cannot be opened.
    await page.locator(".save-status").click();
    await page.locator(".save-list").getByRole("button", { name: /^C-/ }).first().click();
    await expect(buildings(page).locator(".floor-select:focus")).toHaveAttribute("aria-label", /^Loft, .*unsaved/i);

    await showBuildings(page);
    const row = floorRow(page, "Loft").filter({ hasText: "Unsaved" });
    await expect(row).toHaveCount(1);
    await expect(buildings(page).locator(".floor-waiting-line")).toHaveText("Can be opened once it is saved.");
    await buildings(page).getByRole("button", { name: "Manage" }).click();
    await press(page, buildings(page).getByRole("button", { name: "Remove Loft", exact: true }));
    const question = buildings(page).getByRole("group", { name: "Confirm removal of Loft" });
    await expect(question).toContainText("What is on it is not saved, and is removed with it.");
    await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expectAccessible(page, ".delete-place");
    await expectSharedClasses(page, { within: ".delete-place" });
    await page.keyboard.press("Enter");
    await expect(question).toHaveCount(0);
    await expect(status(page)).toHaveText("Unsaved 2");

    // The row that is not saved is the one that the store does not have: the second of the two.
    await buildings(page).getByRole("button", { name: "Rename floor Loft" }).nth(1).click();
    await buildings(page).getByLabel("Floor name").fill("Loft 2");
    await buildings(page).getByRole("button", { name: "Save", exact: true }).click();
    await expect(status(page)).toHaveText("Saved", SOON);
    const held = await of.other.read();
    const floor = held.floors.find((one) => one.name.value === "Loft 2");
    expect(held.items.filter((item) => item.floorId === floor.id).map((item) => item.item)).toEqual(["device"]);
    await of.other.dispose();
  });
}

for (const width of [1280, 375]) {
  test(`${width} wide: the window of a deleted building has a button for each of its floors with something unsaved, whole also with names of 80 letters, and both floors end up in one new building (E06-REQ-62; INV-2, INV-3)`, async ({ page, context, playwright }, testInfo) => {
    await sized(page, width);
    const of = await openedBy(page, playwright, testInfo, `building${width}`, "again");
    const other = await colleague(playwright, of.origin, of.project);
    const works = crypto.randomUUID();
    const names = ["A".repeat(80), "C".repeat(80)];
    const ids = names.map(() => crypto.randomUUID());
    await other.send(
      { action: "add", item: "building", id: works, name: "Works", floor: { id: ids[0], name: names[0] } },
      { action: "add", item: "floor", id: ids[1], buildingId: works, name: names[1] },
    );
    await open(page, of.origin, of.project);
    // Both are read while connected.
    for (const name of names) await choose(page, name);
    await context.setOffline(true);
    for (const name of names) {
      await choose(page, name);
      await clearMap(page);
      await pressTool(page, "Camera");
      await clickMap(page, [0.4, 0.4]);
    }
    await expect(status(page)).toHaveText("Unsaved 2", SOON);
    await other.send(...ids.map((id) => (held) => ({ action: "delete", item: "floor", id, version: held.floors.find((floor) => floor.id === id).version })));
    await other.send((held) => ({ action: "delete", item: "building", id: works, version: held.buildings.find((building) => building.id === works).version }));
    await context.setOffline(false);
    await expect(floorLine(page)).toContainText("was deleted by", SOON);

    const window_ = panel(page, "Works");
    const addOf = (name) => window_.getByRole("button", { name: `Add ${name} again as a new floor, with 1 item`, exact: true });
    // The building's own button in the list: the line above the map opens the window of the floor alone.
    const openBuilding = async (name) => {
      await showBuildings(page);
      await press(page, buildings(page).getByRole("button", { name }));
    };
    await openBuilding("2 items not saved in Works");
    for (const name of names) await expect(addOf(name)).toBeVisible();
    await expect(window_.getByRole("button", { name: /^Add / })).toHaveCount(2);
    await expectWholeButtons(window_);
    await expectSharedClasses(page, { within: "dialog.modal[open] .deleted-panel" });
    await expectAccessible(page, "dialog.modal[open]");
    // The floor that is not shown first, then the one that is.
    await press(page, addOf(names[0]));
    await expect(window_).toHaveCount(0);
    await expect(status(page)).toHaveText("Unsaved 1", SOON);
    await showBuildings(page);
    // The new floor is opened once it is saved; only then is the window asked for again, from the list.
    await expect(floorRow(page, names[0])).toHaveAttribute("aria-current", "page", SOON);
    await openBuilding("1 item not saved in Works");
    await expect(window_.getByRole("button", { name: /^Add / })).toHaveCount(1);
    await expectWholeButtons(window_);
    await press(page, addOf(names[1]));
    await expect(window_).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved", SOON);

    const held = await other.read();
    const [building, ...more] = held.buildings.filter((one) => one.name.value === "Works");
    expect([building.id === works, more]).toEqual([false, []]);
    const floors = held.floors.filter((floor) => floor.buildingId === building.id);
    expect(floors.map((floor) => floor.name.value).sort()).toEqual(names);
    for (const floor of floors) expect(held.items.filter((item) => item.floorId === floor.id).map((item) => item.item), floor.name.value).toEqual(["device"]);
    await other.dispose();
  });
}

test("A height typed as the role went keeps the floor from being added again until it is taken in with Save again, and is then on the new floor (E03-REQ-13; INV-3)", async ({ page, playwright }, testInfo) => {
  await sized(page, 1280);
  const of = await withLoft(page, playwright, testInfo, "typed");
  await choose(page, "Loft");
  // The camera's addition gets no answer, so that the store's floor stays empty and can be deleted.
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, (route) => route.abort());
  await clearMap(page);
  await pressTool(page, "Camera");
  await clickMap(page, [0.4, 0.4]);
  await expect(status(page)).toHaveText("Unsaved 1", SOON);
  await holdTimers(page, 2000);
  await field(inspector(page), "Mounting height").fill("4");
  await setRole(playwright, of.origin, of.project, of.member, "viewer");
  await expect(page.locator(".view-only-mark")).toBeVisible(SOON);
  await of.other.send((held) => ({ action: "delete", item: "floor", id: of.ids.Loft, version: held.floors.find((floor) => floor.id === of.ids.Loft).version }));
  await expect(floorLine(page)).toContainText("Loft was deleted by", SOON);
  await setRole(playwright, of.origin, of.project, of.member, "editor");
  await expect(page.locator(".view-only-mark")).toHaveCount(0, SOON);
  const open_ = floorLine(page).getByRole("button", { name: /items? not saved/ });
  await press(page, open_);
  const addIt = panel(page, "Loft").getByRole("button", { name: "Add it again as a new floor, with 1 item" });
  await press(page, addIt);
  await expect(panel(page, "Loft").locator("p.save-reason[role=status]")).toHaveText("First choose \u201cSave again\u201d in the list of unsaved items, or type the value again: a text that you typed is not taken in yet.");
  await expect(panel(page, "Loft")).toHaveCount(1);
  await panel(page, "Loft").getByRole("button", { name: "Close", exact: true }).click();
  // The advice, followed.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await openList(page);
  await list(page).getByRole("button", { name: "Save again", exact: true }).click();
  await close(page).click();
  await press(page, open_);
  await press(page, addIt);
  await expect(status(page)).toHaveText("Saved", SOON);
  const held = await of.other.read();
  const floor = held.floors.find((one) => one.name.value === "Loft");
  expect(held.items.filter((item) => item.floorId === floor.id).map((item) => [item.item, item.values.height])).toEqual([["device", 4]]);
  await of.other.dispose();
});
