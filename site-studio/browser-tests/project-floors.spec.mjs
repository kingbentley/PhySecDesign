// A project opened floor by floor (version 6 story 2.6; E06-REQ-06, 07, 10 to 30): the page opens with the first floor,
// reads another when it is chosen or when a window needs it, and shows nothing of a floor that is not loaded as if the
// floor held nothing. What others change meanwhile is there once the floor is. Against the real built Worker, with real
// accounts on each browser project's second sign-in server.
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { POINT, SOON, camera, colleague, placement, wall } from "./news-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { buildings, setUpSecondServer, showBuildings, stayLocal, untilClosed } from "./project-test-helpers.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import { CHANGE_PATH, changesOf, open, openedBy, setRole, status, walls, withoutChecks } from "./wall-helpers.mjs";
import { clickMap, field, inspector, press, pressTool, sidebar } from "./workspace-helpers.mjs";

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const PROJECT_PATH = "/api/v1/project";
const at = (pathname) => (url) => new URL(url).pathname === pathname;
const floorRow = (page, name) => buildings(page).getByRole("button", { name: new RegExp(`^${name},`) });
const floorLine = (page) => page.locator(".floor-line");
const dialog = (page) => page.locator("dialog.modal[open]");
const nav = (page, name) => page.getByRole("navigation", { name: "Project workflow" }).getByRole("button", { name, exact: true });
/** A folder outside the repository that the screenshots are put in, to be looked at; without it none are taken. */
const SHOTS = process.env.SITE_SURVEY_SHOTS;
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

const sized = (page, width) => page.setViewportSize({ width, height: width < 800 ? 812 : 800 });

/** Chooses the floor `name` in the list, which a phone opens first. */
async function choose(page, name) {
  await showBuildings(page);
  await floorRow(page, name).click();
}

/**
 * An Editor's project of three floors with a wall on each, and someone else at it; with `cameras`, that many on each floor
 * after the first, or on each floor where it is an array. The page is left on the projects list.
 */
async function threeFloors(page, playwright, testInfo, label, { cameras = [0, 0, 0] } = {}) {
  const made = await openedBy(page, playwright, testInfo, label, "floors");
  const other = await colleague(playwright, made.origin, made.project);
  const { floors: [ground], buildings: [building] } = await other.read();
  const ids = { floors: [ground.id, crypto.randomUUID(), crypto.randomUUID()], walls: [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()] };
  await other.send(
    { action: "add", item: "floor", id: ids.floors[1], buildingId: building.id, name: "First floor" },
    { action: "add", item: "floor", id: ids.floors[2], buildingId: building.id, name: "Second floor" },
  );
  await other.send(...ids.floors.map((floorId, n) => ({ action: "add", item: "obstruction", id: ids.walls[n], floorId, values: wall(`Wall ${n + 1}`, n + 1) })));
  const devices = cameras.flatMap((count, floor) => Array.from({ length: count }, (_, n) => ({ action: "add", item: "device", id: crypto.randomUUID(), floorId: ids.floors[floor], values: camera(`Camera ${floor + 1}.${n + 1}`, n) })));
  if (devices.length) await other.send(...devices);
  await page.goto(`${made.origin}/projects`);
  return { ...made, other, ids, building };
}

/** The floors that the page asks for from now on, one entry for each reading, the first floor as null. */
function readingsOf(page) {
  const asked = [];
  page.on("request", (request) => { const url = new URL(request.url()); if (url.pathname === PROJECT_PATH) asked.push(url.searchParams.get("floor")); });
  return asked;
}

/**
 * Holds, drops or answers the readings of floors: `on(floorId)` is asked of each, and answers a function of the route, or
 * nothing to let it go on. Answers once the route is there.
 */
const readingsBy = (page, on) => page.route(at(PROJECT_PATH), untilClosed(page, async (route) => {
  const act = on(new URL(route.request().url()).searchParams.get("floor"));
  if (act) await act(route);
  else await route.continue();
}));

/** A gate for one floor's readings: they are held until `release()`. */
async function holding(page, floorId) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const seen = { count: 0 };
  await readingsBy(page, (floor) => (floor === floorId ? async (route) => { seen.count += 1; await held; await route.continue().catch(() => {}); } : null));
  return { release, seen };
}

/** Resolves once a check that was sent after this call has been answered and its news taken. */
async function checked(page) {
  for (let n = 0; n < 2; n += 1) await page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project/news" && response.ok(), SOON);
}

for (const width of [1280, 375]) {
  test(`A project of three floors, ${width} wide, opens with one reading; the others say Not opened yet with their devices, and nothing of a drawing or walls, until news of a device there (E06-REQ-10, 16, 17)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `opens${width}`, { cameras: [1, 2, 0] });
    const asked = readingsOf(page);
    await open(page, of.origin, of.project);
    await expect(walls(page)).toHaveText(["Wall 1"]);
    expect(asked).toEqual([null]);
    await showBuildings(page);
    for (const [name, devices] of [["First floor", "2 devices"], ["Second floor", "0 devices"]]) {
      await expect(floorRow(page, name)).toHaveAttribute("aria-label", `${name}, not opened yet, ${devices}`);
      await expect(floorRow(page, name).locator("small")).toHaveText(`Not opened yet·${devices}`);
    }
    // Devices of the whole project are not counted from a part.
    await expect(sidebar(page).locator(".workspace-label small")).toHaveText("3 floors");
    await expect(floorLine(page)).toHaveText("");

    await of.other.send({ action: "add", item: "obstruction", id: crypto.randomUUID(), floorId: of.ids.floors[1], values: wall("Theirs", 4) });
    await checked(page);
    await expect(floorRow(page, "First floor")).toHaveAttribute("aria-label", "First floor, not opened yet, 2 devices");
    await expect(walls(page)).toHaveText(["Wall 1"]);
    await of.other.send({ action: "add", item: "device", id: crypto.randomUUID(), floorId: of.ids.floors[1], values: camera("Theirs", 5) });
    await expect(floorRow(page, "First floor")).toHaveAttribute("aria-label", "First floor, not opened yet", SOON);
    await expect(floorRow(page, "First floor").locator("small")).toHaveText("Not opened yet");
    await expect(floorRow(page, "Second floor")).toHaveAttribute("aria-label", "Second floor, not opened yet, 0 devices");
    expect(asked, "news reads no floor").toEqual([null]);
    await of.other.dispose();
  });

  test(`A floor chosen by keyboard, ${width} wide: the first stays, the row and the line say it is being opened, then it is shown with its own drawing and is not read again (E06-REQ-11, 12, 15)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `chosen${width}`);
    await of.other.send({ action: "add", item: "placement", id: of.ids.floors[1], floorId: of.ids.floors[1], values: placement() });
    const asked = readingsOf(page);
    const gate = await holding(page, of.ids.floors[1]);
    await open(page, of.origin, of.project);
    await showBuildings(page);
    await floorRow(page, "First floor").focus();
    await page.keyboard.press("Enter");
    await expect(floorRow(page, "First floor").locator("small")).toHaveText("Opening…");
    await expect(floorLine(page)).toHaveText("Opening First floor…");
    await expect(floorLine(page)).toHaveAttribute("role", "status");
    await expect(floorRow(page, "Ground floor")).toHaveAttribute("aria-current", "page");
    await expect(walls(page)).toHaveText(["Wall 1"]);
    await shot(page, `opening-${width}`);
    gate.release();
    await expect(walls(page)).toHaveText(["Wall 2"]);
    await expect(floorLine(page)).toHaveText("");
    await expect(inspector(page).locator(".drawing-line")).toContainText("theirs.png is placed on this floor");
    for (const [name, shown] of [["Ground floor", "Wall 1"], ["First floor", "Wall 2"]]) {
      await choose(page, name);
      await expect(walls(page)).toHaveText([shown]);
    }
    expect(asked).toEqual([null, of.ids.floors[1]]);
    await of.other.dispose();
  });
}

test("A wall begun while the chosen floor is read keeps the floor shown, and the line says that the other can be opened; the map moved does not (E06-REQ-13)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "takenup");
  const asked = readingsOf(page);
  let gate = await holding(page, of.ids.floors[1]);
  await open(page, of.origin, of.project);
  await choose(page, "First floor");
  await expect(floorLine(page)).toHaveText("Opening First floor…");
  await pressTool(page, "Wall");
  await clickMap(page, [0.5, 0.5], [0.6, 0.6]);
  gate.release();
  await expect(floorLine(page)).toHaveText("First floor can be opened now.");
  await expect(walls(page)).toHaveText(["Wall 1"]);
  // A phone has the properties out of sight.
  await expect(inspector(page).getByRole("button", { name: "Save wall", includeHidden: true })).toHaveCount(1);
  await choose(page, "First floor");
  await expect(walls(page)).toHaveText(["Wall 2"]);
  await expect(floorLine(page)).toHaveText("");
  expect(asked, "read once").toEqual([null, of.ids.floors[1]]);

  await page.unroute(at(PROJECT_PATH));
  gate = await holding(page, of.ids.floors[2]);
  await choose(page, "Second floor");
  await expect(floorLine(page)).toHaveText("Opening Second floor…");
  await page.getByRole("button", { name: "Zoom in" }).click();
  gate.release();
  await expect(walls(page)).toHaveText(["Wall 3"]);
  await of.other.dispose();
});

test("Of two floors chosen quickly the one chosen last is shown, whichever answer comes late, and the other stays unread (E06-REQ-14)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "lastchoice");
  const gate = await holding(page, of.ids.floors[1]);
  await open(page, of.origin, of.project);
  await choose(page, "First floor");
  await expect.poll(() => gate.seen.count).toBe(1);
  await choose(page, "Second floor");
  await expect(walls(page)).toHaveText(["Wall 3"]);
  gate.release();
  await showBuildings(page);
  await expect(floorRow(page, "First floor").locator("small")).toContainText("Not opened yet");
  await expect(walls(page)).toHaveText(["Wall 3"]);
  await expect(floorLine(page)).toHaveText("");
  await of.other.dispose();
});

test("A reading without an answer: the floor stays, the page says that it is not connected, and the floor is there once it is answered (E06-REQ-25)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "noanswer");
  let isCut = true;
  await readingsBy(page, (floor) => (isCut && floor === of.ids.floors[1] ? (route) => route.abort("connectionreset") : null));
  await open(page, of.origin, of.project);
  await page.route(at("/api/v1/project/news"), untilClosed(page, (route) => (isCut ? route.abort("connectionreset") : route.continue())));
  await choose(page, "First floor");
  await expect(page.locator(".connection-banner")).toContainText("Not connected.");
  await expect(floorLine(page)).toHaveText("Opening First floor…");
  await expect(walls(page)).toHaveText(["Wall 1"]);
  isCut = false;
  await expect(walls(page)).toHaveText(["Wall 2"], SOON);
  await expect(page.locator(".connection-banner")).toHaveCount(0, SOON);
  await of.other.dispose();
});

/** From here, every text that the line "Not connected" has had, the empty one too. */
const connectionTexts = (page) => page.evaluate(() => {
  const line = document.querySelector(".connection-line");
  window.connectionTexts = [line.textContent];
  new MutationObserver(() => window.connectionTexts.push(line.textContent)).observe(line, { childList: true, subtree: true, characterData: true });
});

test("A floor's reading alone is cut while checks are answered: the page goes on saying that it is not connected, until the floor is read (E06-REQ-25)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "cutfloor");
  let isCut = true;
  await readingsBy(page, (floor) => (isCut && floor === of.ids.floors[1] ? (route) => route.abort("connectionreset") : null));
  await open(page, of.origin, of.project);
  await choose(page, "First floor");
  await expect(page.locator(".connection-banner")).toContainText("Not connected.");
  await connectionTexts(page);
  for (let n = 0; n < 2; n += 1) await checked(page);
  const texts = await page.evaluate(() => window.connectionTexts);
  expect(texts.filter((text) => !text.includes("Not connected.")), "the line never went between the checks").toEqual([]);
  isCut = false;
  await expect(walls(page)).toHaveText(["Wall 2"], { timeout: 45_000 });
  await expect(page.locator(".connection-banner")).toHaveCount(0);
  await of.other.dispose();
});

test("A window whose floor is cut is closed: the floor is wanted no more, and the page no longer says that it is not connected, before any check (E06-REQ-25)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "cutwindow");
  await readingsBy(page, (floor) => (floor === of.ids.floors[1] ? (route) => route.abort("connectionreset") : null));
  await open(page, of.origin, of.project);
  await press(nav(page, "Materials"));
  await expect(dialog(page).locator(".every-floor p")).toHaveText(["Loading every floor: 1 of 3.", "Not connected. This is shown once every floor is loaded."]);
  await checked(page);
  await expect(dialog(page).locator(".every-floor p")).toHaveCount(2);
  // From here no check is answered, so that none can take the line away.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(at("/api/v1/project/news"), untilClosed(page, async (route) => { await held; await route.continue().catch(() => {}); }));
  await expect(page.locator(".connection-banner")).toContainText("Not connected.");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".connection-banner")).toHaveCount(0);
  release();
  await of.other.dispose();
});

/** The controls, and the coverage card, that the floor's line lies over: those whose box it crosses and that are on top there. */
const coveredByLine = (page) => page.evaluate(() => {
  const line = document.querySelector(".floor-line p").getBoundingClientRect();
  const covered = [];
  for (const element of document.querySelectorAll("button, input, select, textarea, a[href], .coverage-map-card")) {
    const box = element.getBoundingClientRect();
    const [left, right, top, bottom] = [Math.max(box.left, line.left), Math.min(box.right, line.right), Math.max(box.top, line.top), Math.min(box.bottom, line.bottom)];
    if (right <= left || bottom <= top || !element.checkVisibility()) continue;
    // The line takes no press, so what is found here lies under it.
    const under = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    if (element === under || element.contains(under)) covered.push(element.getAttribute("aria-label") || element.textContent.trim().slice(0, 40) || element.className);
  }
  return covered;
});

for (const width of [1280, 375]) {
  test(`The line of a floor being opened, or that cannot be loaded, ${width} wide with coverage shown, lies over no control; it goes once something else has loaded the floor (E06-REQ-12, 26)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `covers${width}`, { cameras: [1, 0, 0] });
    let isBroken = true, release;
    const held = new Promise((resolve) => { release = resolve; });
    await readingsBy(page, (floor) => {
      if (floor === of.ids.floors[1] && isBroken) return (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
      if (floor === of.ids.floors[2]) return async (route) => { await held; await route.continue().catch(() => {}); };
      return null;
    });
    await open(page, of.origin, of.project);
    const again = await withoutChecks(page);
    await page.getByRole("combobox", { name: "Coverage view", includeHidden: true }).selectOption({ index: 0 });
    /** Looks with the map alone, and on a phone also with each side panel over it. */
    async function look(text, what) {
      await expect(floorLine(page)).toHaveText(text, { timeout: 60_000 });
      const panels = width < 800 ? ["Project & layers", "Properties", null] : [null];
      for (const name of panels) {
        const pressed = page.locator(".compact-panels button[aria-pressed=true]");
        if (width < 800 && await pressed.count()) await pressed.click();
        if (name) await page.locator(".compact-panels").getByRole("button", { name }).click();
        else await expect(page.locator(".coverage-map-card")).toBeVisible();
        await expect.poll(() => coveredByLine(page), { message: `${what}, ${name ?? "the map"}` }).toEqual([]);
        await shot(page, `line-${what}-${width}-${name ? name[0] : "map"}`);
      }
    }
    await choose(page, "Second floor");
    await look("Opening Second floor…", "opening");
    release();
    await expect(walls(page)).toHaveText(["Wall 3"]);
    await page.getByRole("combobox", { name: "Coverage view", includeHidden: true }).selectOption({ index: 0 });
    await choose(page, "First floor");
    await look("First floor cannot be loaded at the moment. Choose it again to try again.", "failed");
    // A window that needs every floor loads it, and what the line says of it stops being so.
    isBroken = false;
    await press(nav(page, "Materials"));
    await expect(dialog(page).locator(".quantity-totals")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(floorLine(page)).toHaveText("");
    await expect(walls(page)).toHaveText(["Wall 3"]);
    await again();
    await of.other.dispose();
  });
}

test("A role lost while the floors are read for the project file: no file is made (E06-REQ-18, 24)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "norole");
  const gate = await holding(page, of.ids.floors[2]);
  await open(page, of.origin, of.project);
  const files = [];
  page.on("download", (download) => files.push(download));
  await press(page.locator(".app-header").getByRole("button", { name: "Export", exact: true, includeHidden: true }));
  await dialog(page).getByRole("button", { name: "Download editable project (JSON)" }).click();
  await expect.poll(() => gate.seen.count).toBe(1);
  // The reading of the last floor is out, so no check is: its answer is the first to say that the person is a Viewer.
  await setRole(playwright, of.origin, of.project, of.member, "viewer");
  gate.release();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await expect(dialog(page).locator(".every-floor")).toHaveCount(0);
  await checked(page);
  expect(files).toEqual([]);
  await expect(dialog(page).getByRole("button", { name: "Download editable project (JSON)" })).toHaveCount(0);
  await of.other.dispose();
});

test("A button that waits for the floors keeps the focus it was pressed with, and a second press does nothing", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "keepfocus");
  const asked = readingsOf(page);
  for (const name of ["Download editable project (JSON)", "Preview PDF"]) {
    await page.unroute(at(PROJECT_PATH));
    const gate = await holding(page, of.ids.floors[2]);
    await open(page, of.origin, of.project);
    asked.length = 0;
    const files = [];
    page.on("download", (download) => files.push(download));
    await press(page.locator(".app-header").getByRole("button", { name: "Export", exact: true, includeHidden: true }));
    if (name === "Preview PDF") await field(dialog(page), "Floors").selectOption("project");
    const button = dialog(page).getByRole("button", { name: name === "Preview PDF" ? /^(Preview|Preparing) PDF/ : name });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => gate.seen.count).toBe(1);
    await expect(dialog(page).locator(".every-floor")).toBeVisible();
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Enter");
    await expect(button).toBeFocused();
    gate.release();
    if (name === "Preview PDF") await expect(dialog(page).getByLabel("Report page", { exact: true })).toBeVisible({ timeout: 40_000 });
    else {
      await expect.poll(() => files.length).toBe(1);
      await checked(page);
      expect(files.length).toBe(1);
    }
    expect(asked.filter(Boolean), name).toEqual([of.ids.floors[1], of.ids.floors[2]]);
    page.removeAllListeners("download");
  }
  await of.other.dispose();
});

test("Four readings in a row that cannot be used: the floor is said not to be loadable, and pressing it again starts anew (E06-REQ-26)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "unusable");
  const seen = { count: 0 };
  let isBroken = true;
  await readingsBy(page, (floor) => (floor === of.ids.floors[1] ? async (route) => {
    seen.count += 1;
    if (isBroken) await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    else await route.continue();
  } : null));
  await open(page, of.origin, of.project);
  const again = await withoutChecks(page);
  await choose(page, "First floor");
  await expect(floorLine(page)).toHaveText("First floor cannot be loaded at the moment. Choose it again to try again.", { timeout: 60_000 });
  expect(seen.count).toBe(4);
  await expect(walls(page)).toHaveText(["Wall 1"]);
  isBroken = false;
  await choose(page, "First floor");
  await expect(walls(page)).toHaveText(["Wall 2"]);
  await again();
  await of.other.dispose();
});

/** What each of the five shows only with every floor; `open` opens it, and `whole` looks that it holds all three. */
const NEEDS_EVERY_FLOOR = [
  {
    what: "the project schedule",
    open: async (page) => { await press(nav(page, "Equipment")); await dialog(page).getByRole("tab", { name: /^Project schedule/ }).click(); },
    part: (page) => dialog(page).locator(".poc-equipment-row"),
    async whole(page) {
      await expect(dialog(page).locator(".poc-equipment-row")).toHaveCount(3);
      await expect(dialog(page).getByRole("tab", { name: /^Project schedule/ })).toHaveText("Project schedule 3");
      await dialog(page).getByRole("textbox", { name: "Search equipment" }).fill("Second floor");
      await expect(dialog(page).locator(".poc-equipment-row")).toHaveCount(1);
    },
  },
  {
    what: "the bill of materials",
    open: async (page) => press(nav(page, "Materials")),
    part: (page) => dialog(page).locator(".quantity-totals, .poc-materials-table"),
    async whole(page) {
      await expect(dialog(page).locator(".quantity-totals")).toContainText("3 proposed");
      const downloading = page.waitForEvent("download");
      await dialog(page).getByRole("button", { name: "Export materials CSV" }).click();
      expect(await readFile(await (await downloading).path(), "utf8")).toMatch(/,3,/);
    },
  },
  {
    what: "the capacity plan",
    open: async (page) => press(nav(page, "Capacity")),
    part: (page) => dialog(page).locator(".capacity-panel"),
    async whole(page) {
      await expect(dialog(page).locator(".capacity-panel")).toContainText("3 simultaneous streams");
    },
  },
  {
    what: "the report of all floors",
    open: async (page) => {
      await press(page.locator(".app-header").getByRole("button", { name: "Export", exact: true, includeHidden: true }));
      await field(dialog(page), "Floors").selectOption("project");
      await dialog(page).getByRole("button", { name: "Preview PDF" }).click();
    },
    part: (page) => dialog(page).getByLabel("Report page", { exact: true }),
    async whole(page) {
      const pages = dialog(page).getByLabel("Report page", { exact: true });
      await expect(pages).toBeVisible({ timeout: 40_000 });
      for (const name of ["Ground floor", "First floor", "Second floor"]) await expect(pages.locator("option", { hasText: name }).first()).toHaveCount(1);
    },
  },
  {
    what: "the project file",
    open: async (page, files) => {
      await press(page.locator(".app-header").getByRole("button", { name: "Export", exact: true, includeHidden: true }));
      page.on("download", (download) => files.push(download));
      await dialog(page).getByRole("button", { name: "Download editable project (JSON)" }).click();
    },
    part: (page, files) => files,
    async whole(page, files) {
      await expect.poll(() => files.length).toBe(1);
      const file = JSON.parse(await readFile(await files[0].path(), "utf8"));
      expect(file.floors.map((floor) => floor.barriers.map(({ name }) => name))).toEqual([["Wall 1"], ["Wall 2"], ["Wall 3"]]);
      expect(file.floors.map((floor) => floor.devices.length)).toEqual([1, 1, 1]);
    },
  },
];

for (const width of [1280, 375]) {
  test(`The schedule, the bill of materials, the capacity plan, the report of all floors and the project file, ${width} wide: nothing of any before every floor is there, and then the whole (E06-REQ-18; INV-1)`, async ({ page, playwright }, testInfo) => {
    await sized(page, width);
    const of = await threeFloors(page, playwright, testInfo, `needs${width}`, { cameras: [1, 1, 1] });
    for (const { what, open: openIt, part, whole } of NEEDS_EVERY_FLOOR) {
      await page.unroute(at(PROJECT_PATH));
      const gate = await holding(page, of.ids.floors[2]);
      const asked = readingsOf(page);
      await open(page, of.origin, of.project);
      const files = [];
      await openIt(page, files);
      await expect(dialog(page).locator(".every-floor"), what).toHaveText("Loading every floor: 2 of 3.");
      await expect.poll(() => gate.seen.count, what).toBe(1);
      const partial = part(page, files);
      if (Array.isArray(partial)) expect(partial, what).toEqual([]);
      else await expect(partial, what).toHaveCount(0);
      gate.release();
      await whole(page, files);
      await expect(dialog(page).locator(".every-floor"), what).toHaveCount(0);
      expect(asked.filter(Boolean), `${what}: each floor once`).toEqual([of.ids.floors[1], of.ids.floors[2]]);
      page.removeAllListeners("request");
      page.removeAllListeners("download");
    }
    await of.other.dispose();
  });
}

test("A window without a connection says so under the count and shows nothing; closed and opened again it is whole (E06-REQ-18, 25)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "closedwindow", { cameras: [1, 1, 1] });
  let isCut = true;
  await readingsBy(page, (floor) => (isCut && floor === of.ids.floors[2] ? (route) => route.abort("connectionreset") : null));
  await open(page, of.origin, of.project);
  await page.route(at("/api/v1/project/news"), untilClosed(page, (route) => (isCut ? route.abort("connectionreset") : route.continue())));
  await press(nav(page, "Materials"));
  await expect(dialog(page).locator(".every-floor p")).toHaveText(["Loading every floor: 2 of 3.", "Not connected. This is shown once every floor is loaded."]);
  await expect(dialog(page).locator(".quantity-totals")).toHaveCount(0);
  await shot(page, "loading-window");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  isCut = false;
  await press(nav(page, "Materials"));
  await expect(dialog(page).locator(".quantity-totals")).toContainText("3 proposed", SOON);
  await of.other.dispose();
});

test("A project file of floors that cannot be loaded: nothing is exported, and it says so (E06-REQ-18, 26)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "noexport");
  await readingsBy(page, (floor) => (floor === of.ids.floors[2] ? (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : null));
  await open(page, of.origin, of.project);
  const again = await withoutChecks(page);
  const files = [];
  page.on("download", (download) => files.push(download));
  await press(page.locator(".app-header").getByRole("button", { name: "Export", exact: true, includeHidden: true }));
  await dialog(page).getByRole("button", { name: "Download editable project (JSON)" }).click();
  await expect(dialog(page).getByRole("alert")).toHaveText("Nothing was exported: not every floor can be loaded at the moment.", { timeout: 60_000 });
  expect(files).toEqual([]);
  await again();
  await of.other.dispose();
});

test("A floor with an item of each kind is opened while an edit waits on another: nothing is sent, deleted or listed by it, and the edit goes as it would have (E06-REQ-22; INV-3)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "notanedit", { cameras: [0, 2, 0] });
  await everyKind(of, 1);
  await open(page, of.origin, of.project);
  const changes = await changesOf(page);
  changes.hold = true;
  await press(sidebar(page).locator(".barrier-sidebar-list button", { hasText: "Wall 1" }));
  await inspector(page).getByLabel("Height above floor").first().evaluate((field) => field.blur());
  await pressTool(page, "Camera");
  await clickMap(page, [0.4, 0.4]);
  await expect.poll(() => changes.held.length).toBe(1);
  await choose(page, "First floor");
  await expect(walls(page)).toHaveText(["Wall 2"]);
  await expect(status(page)).toHaveText("Saving 1");
  expect(changes.sent).toHaveLength(1);
  changes.hold = false;
  await changes.held[0]();
  await expect(status(page)).toHaveText("Saved");
  await checked(page);
  expect(changes.sent).toHaveLength(1);
  await of.other.dispose();
});

/** Adds a zone, a note, a route, a placement and analysis settings to the floor `n`, which has two cameras. */
async function everyKind(of, n) {
  const floorId = of.ids.floors[n];
  const { items } = await of.other.read();
  const [from, to] = items.filter((item) => item.item === "device" && item.floorId === floorId).map(({ id }) => id);
  await of.other.send(
    { action: "add", item: "route", id: crypto.randomUUID(), floorId, values: { name: `Route ${n + 1}`, fromDeviceId: from, toDeviceId: to, via: [], cableType: "cat6", slackPercent: 10 } },
    { action: "add", item: "zone", id: crypto.randomUUID(), floorId, values: { name: `Zone ${n + 1}`, type: "other", targetLevel: null, targetPercent: 90, points: [POINT(1), { ...POINT(1), lng: -87.636 }, { ...POINT(3), lng: -87.636 }] } },
    { action: "add", item: "note", id: crypto.randomUUID(), floorId, values: { title: `Note ${n + 1}`, notes: "", measurements: [], anchor: { kind: "point", ...POINT(2) } } },
    { action: "add", item: "placement", id: floorId, floorId, values: placement({ filename: `plan-${n + 1}.png`, name: `Plan ${n + 1}` }) },
    { action: "add", item: "analysis", id: floorId, floorId, values: { area: null, targetHeight: n } },
  );
}

test("Three floors, each with every kind of item and coverage shown: going from one to the next and back, each has its own and no other's (E06-REQ-29; INV-2)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "eachitsown", { cameras: [2, 2, 2] });
  for (const n of [0, 1, 2]) await everyKind(of, n);
  await open(page, of.origin, of.project);
  const names = ["Ground floor", "First floor", "Second floor"];
  for (const n of [0, 1, 2, 1, 0, 2]) {
    await choose(page, names[n]);
    // A phone closes the list as the floor opens, which is after it has been read.
    await expect(async () => {
      await showBuildings(page);
      await expect(floorRow(page, names[n])).toHaveAttribute("aria-current", "page", { timeout: 1000 });
    }).toPass(SOON);
    await expect(walls(page)).toHaveText([`Wall ${n + 1}`]);
    await expect(sidebar(page).locator(".route-sidebar-list button > span")).toHaveText([`Route ${n + 1}`]);
    await expect(sidebar(page).locator(".zone-sidebar-list button > span")).toHaveText([`Zone ${n + 1}`]);
    await expect(sidebar(page)).toContainText(`Note ${n + 1}`);
    await expect(sidebar(page).locator(".plan-select strong")).toHaveText(`plan-${n + 1}.png`);
    await expect(sidebar(page).locator(".layer-row .layer-count")).toHaveText(["2"]);
    const select = page.getByRole("combobox", { name: "Coverage view", includeHidden: true });
    await expect(select.locator("option").first()).toHaveText("All cameras · this floor (2)");
    await expect(select.locator("option", { hasText: `Camera ${n + 1}.` })).toHaveCount(2);
    await press(sidebar(page).locator(".combined-sidebar-button"));
    await expect(inspector(page).getByLabel("Combined coverage target height")).toHaveValue(String(n));
  }
  await of.other.dispose();
});

test("A camera placed on the first floor, where the second has C-01 to C-05: a provisional number, then the server's, without a word of an edit (E06-REQ-28)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "guess", { cameras: [0, 5, 0] });
  await open(page, of.origin, of.project);
  const changes = await changesOf(page);
  changes.hold = true;
  await pressTool(page, "Camera");
  await clickMap(page, [0.5, 0.5]);
  await expect(inspector(page).getByRole("heading", { level: 1 })).toHaveText("C-01 · provisional");
  await expect.poll(() => changes.held.length).toBe(1);
  changes.hold = false;
  await changes.held[0]();
  await expect(inspector(page).getByRole("heading", { level: 1 })).toHaveText("C-06");
  await expect(status(page)).toHaveText("Saved");
  await of.other.dispose();
});

test("What a colleague changes, adds and deletes on a floor before it is opened, while it is read and just after is there, and nothing deleted is shown (E06-REQ-20, 21)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "meanwhile");
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  await of.other.send(
    { action: "add", item: "obstruction", id: ids[0], floorId: of.ids.floors[1], values: wall("Old", 4) },
    { action: "add", item: "obstruction", id: ids[1], floorId: of.ids.floors[1], values: wall("Older", 5) },
  );
  let isAnswered = false;
  // The answer is what the store holds now, and reaches the page after more has changed.
  await readingsBy(page, (floor) => (floor === of.ids.floors[1] ? async (route) => {
    const reply = await route.fetch();
    if (!isAnswered) {
      isAnswered = true;
      await of.other.change("obstruction", of.ids.walls[1], { name: "While" });
      await of.other.remove("obstruction", ids[0]);
      // Also on the floor shown, and on one that is not loaded.
      await of.other.change("obstruction", of.ids.walls[0], { name: "Renamed" });
      await of.other.remove("obstruction", of.ids.walls[2]);
      await of.other.send({ action: "add", item: "obstruction", id: crypto.randomUUID(), floorId: of.ids.floors[2], values: wall("Added", 7) });
    }
    await route.fulfill({ response: reply });
  } : null));
  await open(page, of.origin, of.project);
  // Before.
  await of.other.change("obstruction", ids[1], { name: "Before" });
  await checked(page);
  await expect(walls(page)).toHaveText(["Wall 1"]);
  await choose(page, "First floor");
  await expect(walls(page)).toHaveText(["While", "Before"], SOON);
  // Just loaded.
  await of.other.send({ action: "add", item: "obstruction", id: crypto.randomUUID(), floorId: of.ids.floors[1], values: wall("After", 6) });
  await of.other.remove("obstruction", ids[1]);
  await expect(walls(page)).toHaveText(["While", "After"], SOON);
  await choose(page, "Ground floor");
  await expect(walls(page)).toHaveText(["Renamed"]);
  await choose(page, "Second floor");
  await expect(walls(page)).toHaveText(["Added"]);
  await of.other.dispose();
});

test("A reading of a floor says what a check would: a role that is a Viewer's now, and an ended session (E06-REQ-24)", async ({ page, playwright, context }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "who");
  await open(page, of.origin, of.project);
  const again = await withoutChecks(page);
  await setRole(playwright, of.origin, of.project, of.member, "viewer");
  await choose(page, "First floor");
  await expect(page.locator(".view-only-mark")).toBeVisible();
  // A Viewer may open it, and a change of role ends nothing that was begun here: the one press shows it.
  await expect(walls(page)).toHaveText(["Wall 2"]);
  await context.clearCookies();
  await choose(page, "Second floor");
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  await expect(walls(page)).toHaveText(["Wall 2"]);
  await again();
  await of.other.dispose();
});

test("A kept edit on a floor that is not loaded has its floor read first, and is then put back and saved (E06-REQ-27)", async ({ page, playwright }, testInfo) => {
  const of = await threeFloors(page, playwright, testInfo, "keptfloor");
  await open(page, of.origin, of.project);
  const { accountId } = await page.evaluate(() => fetch("/api/v1/session", { headers: { "x-site-survey-design": "1" } }).then((reply) => reply.json()));
  const entry = { v: 1, projectId: of.project.id, keptAt: Date.now() - 1000, edits: [{ item: "obstruction", id: of.ids.walls[1], floorId: of.ids.floors[1], kind: "Wall", name: "Wall 2", place: "Building A · First floor", action: "change", version: 1, values: { height: 7 }, sent: [] }] };
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`site-survey-design:unsaved:${accountId}:${crypto.randomUUID()}`, JSON.stringify(entry)]);
  const asked = readingsOf(page);
  const gate = await holding(page, of.ids.floors[1]);
  await open(page, of.origin, of.project);
  const sent = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === CHANGE_PATH) sent.push(request.postDataJSON()); });
  await page.getByRole("button", { name: "Show them" }).click();
  const panel = page.getByRole("dialog", { name: "Edits that may not be saved" });
  await panel.getByRole("button", { name: "Put back" }).click();
  await expect(panel.locator(".kept-checking").first()).toHaveText("Loading the floors of these edits…");
  expect(sent).toEqual([]);
  gate.release();
  await expect(panel).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect(asked.filter(Boolean)).toEqual([of.ids.floors[1]]);
  expect((await of.other.read()).items.find(({ id }) => id === of.ids.walls[1]).values.height).toBe(7);
  await of.other.dispose();
});

/** A project opened with an edit of each of the floors `floors` kept in the browser, a wall's height of 7, and the panel of them open. */
async function keptOn(page, playwright, testInfo, label, floors, readings) {
  const of = await threeFloors(page, playwright, testInfo, label);
  await open(page, of.origin, of.project);
  const { accountId } = await page.evaluate(() => fetch("/api/v1/session", { headers: { "x-site-survey-design": "1" } }).then((reply) => reply.json()));
  const names = ["Ground floor", "First floor", "Second floor"];
  const edits = floors.map((n) => ({ item: "obstruction", id: of.ids.walls[n], floorId: of.ids.floors[n], kind: "Wall", name: `Wall ${n + 1}`, place: `Building A · ${names[n]}`, action: "change", version: 1, values: { height: 7 }, sent: [] }));
  const key = `site-survey-design:unsaved:${accountId}:${crypto.randomUUID()}`;
  await page.evaluate(([name, value]) => localStorage.setItem(name, value), [key, JSON.stringify({ v: 1, projectId: of.project.id, keptAt: Date.now() - 1000, edits })]);
  await readings(of);
  await open(page, of.origin, of.project);
  const sent = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === CHANGE_PATH) sent.push(request.postDataJSON()); });
  await page.getByRole("button", { name: "Show them" }).click();
  const panel = page.getByRole("dialog", { name: "Edits that may not be saved" });
  await panel.getByRole("button", { name: "Put back" }).click();
  await expect(panel.locator(".kept-checking").first()).toContainText("Loading the floors of these edits…");
  return { of, panel, sent, entry: () => page.evaluate((name) => localStorage.getItem(name), key) };
}

test("The kept edits' panel says why it waits without a connection, and closed while it loads floors it sends nothing and the edits stay kept (E06-REQ-27)", async ({ page, playwright }, testInfo) => {
  let isCut = true, release;
  const held = new Promise((resolve) => { release = resolve; });
  const { of, panel, sent, entry } = await keptOn(page, playwright, testInfo, "keptclosed", [1], (made) => readingsBy(page, (floor) => {
    if (floor !== made.ids.floors[1]) return null;
    return isCut ? (route) => route.abort("connectionreset") : async (route) => { await held; await route.continue().catch(() => {}); };
  }));
  const kept = await entry();
  await expect(panel.locator(".kept-checking").first()).toContainText("Not connected. This is shown once every floor is loaded.");
  isCut = false;
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator(".connection-banner")).toHaveCount(0);
  release();
  for (let n = 0; n < 2; n += 1) await checked(page);
  expect(sent).toEqual([]);
  expect(await entry()).toBe(kept);
  await expect(page.getByRole("button", { name: "Show them" })).toBeVisible();
  await of.other.dispose();
});

test("\"Put back\" with a floor that cannot be loaded saves the edits of the others, and that one stays with its reason (E06-REQ-26, 27)", async ({ page, playwright }, testInfo) => {
  const { of, panel } = await keptOn(page, playwright, testInfo, "keptbroken", [0, 1], async (made) => {
    // No check is to come between the made-up refusal and what is asserted of the put-back.
    await withoutChecks(page);
    await readingsBy(page, (floor) => (floor === made.ids.floors[1] ? (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : null));
  });
  await expect(panel.locator(".kept-list li")).toHaveCount(1, { timeout: 60_000 });
  await expect(panel.locator(".kept-list li")).toContainText("Wall 2");
  await expect(panel.locator(".kept-list li")).toContainText("not put back: its floor could not be loaded. Try again.");
  await expect(status(page)).toHaveText("Saved");
  const { items } = await of.other.read();
  expect([0, 1].map((n) => items.find(({ id }) => id === of.ids.walls[n]).values.height)).toEqual([7, wall("Wall 2", 2).height]);
  await of.other.dispose();
});

// Two of these routes' points are more than a call takes arguments, as on a floor near its 10 MB.
test("A floor with 150,000 points of cable routes opens (E06-REQ-09)", async ({ page, playwright }, testInfo) => {
  const { origin, project, other, ids } = await threeFloors(page, playwright, testInfo, "manypoints");
  const ends = [crypto.randomUUID(), crypto.randomUUID()];
  await other.send(...ends.map((id, n) => ({ action: "add", item: "device", id, floorId: ids.floors[0], values: camera(`End ${n + 1}`, n) })));
  const via = Array.from({ length: 500 }, (_, n) => POINT(n % 40));
  for (let sent = 0; sent < 300; sent += 40) {
    await other.send(...Array.from({ length: Math.min(40, 300 - sent) }, () => ({ action: "add", item: "route", id: crypto.randomUUID(), floorId: ids.floors[0], values: { name: "Run", fromDeviceId: ends[0], toDeviceId: ends[1], via, cableType: "cat6", slackPercent: 10 } })));
  }
  await open(page, origin, project);
  await expect(walls(page)).toHaveText(["Wall 1"]);
  await expect(page.getByRole("heading", { name: "The project page could not be loaded" })).toHaveCount(0);
  await other.dispose();
});
