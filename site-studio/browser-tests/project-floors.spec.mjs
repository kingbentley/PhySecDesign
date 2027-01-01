// A project opened floor by floor (version 6 story 2.6, story 1; E06-REQ-06, 07): the workspace opens only with every
// floor, says how many it has read, and what others change meanwhile is there after the first check.
import { expect, test } from "@playwright/test";
import { POINT, camera, colleague, wall } from "./news-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { setUpSecondServer, showBuildings, stayLocal, untilClosed } from "./project-test-helpers.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import { open, openedBy, walls } from "./wall-helpers.mjs";

const PROJECT_PATH = "/api/v1/project";
const at = (pathname) => (url) => new URL(url).pathname === pathname;
const floorRow = (page, name) => page.getByRole("region", { name: "Project buildings and floors" }).getByRole("button", { name: new RegExp(`^${name}`) });

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

/** An Editor's project of three floors with a wall on each, and someone else at it. The page is left on the projects list. */
async function threeFloors(page, playwright, testInfo, label) {
  const made = await openedBy(page, playwright, testInfo, label, "floors");
  const other = await colleague(playwright, made.origin, made.project);
  const { floors: [ground], buildings: [building] } = await other.read();
  const ids = { floors: [ground.id, crypto.randomUUID(), crypto.randomUUID()], walls: [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()] };
  await other.send(
    { action: "add", item: "floor", id: ids.floors[1], buildingId: building.id, name: "First floor" },
    { action: "add", item: "floor", id: ids.floors[2], buildingId: building.id, name: "Second floor" },
  );
  await other.send(...ids.floors.map((floorId, n) => ({ action: "add", item: "obstruction", id: ids.walls[n], floorId, values: wall(`Wall ${n + 1}`, n + 1) })));
  await page.goto(`${made.origin}/projects`);
  return { ...made, other, ids };
}

/** The floors that the page asks for from now on, one entry for each reading, the first floor as null. */
function readingsOf(page) {
  const asked = [];
  page.on("request", (request) => { const url = new URL(request.url()); if (url.pathname === PROJECT_PATH) asked.push(url.searchParams.get("floor")); });
  return asked;
}

/** Each floor has its own wall, and no other. */
async function hasEveryFloor(page, names = ["Wall 1", "Wall 2", "Wall 3"]) {
  await expect(walls(page)).toHaveText([names[0]]);
  for (const [floor, name] of [["First floor", names[1]], ["Second floor", names[2]]]) {
    await showBuildings(page);
    await floorRow(page, floor).click();
    await expect(walls(page)).toHaveText([name]);
  }
}

test("A project of three floors says how many it has read, opens with all three, and reads each once (E06-REQ-06, 07)", async ({ page, playwright }, testInfo) => {
  const { origin, project, other, ids } = await threeFloors(page, playwright, testInfo, "counted");
  const asked = readingsOf(page);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(at(PROJECT_PATH), untilClosed(page, async (route) => {
    if (new URL(route.request().url()).searchParams.get("floor") === ids.floors[2]) await held;
    await route.continue();
  }));
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(page.locator(".project-page-quiet")).toHaveText("Opening the project… 2 of 3 floors");
  await expect(page.locator("main.workspace")).toHaveCount(0);
  release();
  await expect(page.locator("main.workspace")).toBeVisible();
  expect(asked).toEqual([null, ids.floors[1], ids.floors[2]]);
  await hasEveryFloor(page);
  expect(asked, "a floor once read is not read again").toHaveLength(3);
  await other.dispose();
});

test("A second floor without an answer keeps the page out of the workspace, and Try again opens it with all three (E06-REQ-07; INV-1)", async ({ page, playwright }, testInfo) => {
  const { origin, project, other, ids } = await threeFloors(page, playwright, testInfo, "unanswered");
  const asked = readingsOf(page);
  let isLost = true;
  await page.route(at(PROJECT_PATH), untilClosed(page, async (route) => {
    if (isLost && new URL(route.request().url()).searchParams.get("floor") === ids.floors[1]) return route.abort("connectionreset");
    return route.continue();
  }));
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(page.getByRole("alert")).toContainText("The project could not be loaded.");
  await expect(page.locator("main.workspace")).toHaveCount(0);
  expect(asked).toEqual([null, ids.floors[1]]);
  isLost = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await hasEveryFloor(page);
  await other.dispose();
});

test("What a colleague changes, adds and deletes on the first and third floor while the second is read is there once the page is open (E06-REQ-07)", async ({ page, playwright }, testInfo) => {
  const { origin, project, other, ids } = await threeFloors(page, playwright, testInfo, "meanwhile");
  let isChanged = false;
  await page.route(at(PROJECT_PATH), untilClosed(page, async (route) => {
    if (!isChanged && new URL(route.request().url()).searchParams.get("floor") === ids.floors[1]) {
      isChanged = true;
      await other.change("obstruction", ids.walls[0], { name: "Renamed" });
      await other.remove("obstruction", ids.walls[2]);
      await other.send({ action: "add", item: "obstruction", id: crypto.randomUUID(), floorId: ids.floors[2], values: wall("Added", 4) });
    }
    await route.continue();
  }));
  await open(page, origin, project);
  await expect(page.locator("main.workspace")).toBeVisible();
  expect(isChanged).toBe(true);
  await hasEveryFloor(page, ["Renamed", "Wall 2", "Added"]);
  await other.dispose();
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
