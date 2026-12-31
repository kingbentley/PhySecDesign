import { expect, test } from "@playwright/test";
import { png } from "./drawing-helpers.mjs";
import { SOON, camera, colleague, openProperties, opened, wall } from "./news-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, stayLocal, untilClosed } from "./project-test-helpers.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import { answered, changesOf, chooseWall, heightShown, holdTimers, list, open, openList, rows, setRole, status, walls, withoutChecks } from "./wall-helpers.mjs";
import { clearMap, clickMap, inspector, mapStill, pressIn, sidebar } from "./workspace-helpers.mjs";

// Only Editors are told who made a change, and a check tells only what is still so (version 6 story 2.27; E27-REQ-09 to 11,
// 17 to 19), against the real built Worker. The server's side of it is in server-tests/project-news-told.test.ts and
// project-news-present.test.ts.

test.describe.configure({ timeout: 240_000 });
test.use({ actionTimeout: 20_000 });

const NAME = SECOND.name;
const TIME = String.raw`\d{1,2} \p{L}+ \d{4}, \d{2}:\d{2}`;
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
const changedBy = (who) => new RegExp(`^Last changed by ${literal(who)}, ${TIME}\\.$`, "u");
const theirLine = (page) => inspector(page).locator(".colleague-line");
const NEWS = (url) => new URL(url).pathname === "/api/v1/project/news";
/** Waits, with no time of its own, for a check answered with `role`; called before what changes the role. */
const checkSaying = (page, role) => page.waitForResponse(async (response) => NEWS(response.url()) && response.ok() && (await response.json()).role === role, { timeout: 0 });
const viewOnly = (page) => page.locator(".view-only-mark");
const show = (page, state) => page.evaluate((next) => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => next });
  document.dispatchEvent(new Event("visibilitychange"));
}, state);
const southOf = async (other) => (await other.read()).items.find((item) => item.values.name?.value === "South");

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

for (const width of [1280, 375]) {
  test(`A Viewer with a wall selected, ${width} wide: their own other window's change is theirs, a colleague's is someone else's, and so is its deletion; no answer holds the colleague's name or account (E27-REQ-03, 09, 10; INV-1, INV-4)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, member, other, ids } = await opened(page, playwright, testInfo, `viewer${width}`);
    const own = await colleague(playwright, origin, project, member);
    const { accountId: theirs } = (await other.read());
    await chooseWall(page, "South");
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    await openProperties(page);
    // Their own other window's change, made while they were an Editor, and heard of as a Viewer.
    const unhold = await withoutChecks(page);
    await own.change("obstruction", ids.south, { height: 4 });
    await setRole(playwright, origin, project, member, "viewer");
    const texts = [];
    page.on("response", async (response) => { if (NEWS(response.url()) && response.ok()) texts.push(await response.text()); });
    await unhold();
    await expect(theirLine(page)).toHaveText(changedBy("you, in another window"), SOON);
    await expect(viewOnly(page)).toBeVisible();

    await other.change("obstruction", ids.south, { height: 5 });
    await expect(theirLine(page)).toHaveText(changedBy("someone else"), SOON);
    await other.remove("obstruction", ids.south);
    await expect(theirLine(page)).toHaveText("South was deleted by someone else.", SOON);
    await openProperties(page);
    await expect(theirLine(page)).toBeVisible();
    expect(texts.length).toBeGreaterThan(2);
    for (const text of texts) expect([text.includes(NAME), text.includes(theirs)]).toEqual([false, false]);
    await own.dispose();
    await other.dispose();
  });
}

test("A line with a name stays as the role goes, and one with someone else as it comes back; the next change names by the role then (E27-REQ-11)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, other, ids } = await opened(page, playwright, testInfo, "turns");
  await page.setViewportSize({ width: 1280, height: 800 });
  await chooseWall(page, "South");
  await other.change("obstruction", ids.south, { height: 4 });
  await expect(theirLine(page)).toHaveText(changedBy(NAME), SOON);
  const asViewer = checkSaying(page, "viewer");
  await setRole(playwright, origin, project, member, "viewer");
  await asViewer;
  await expect(viewOnly(page)).toBeVisible();
  await expect(theirLine(page)).toHaveText(changedBy(NAME));
  await other.change("obstruction", ids.south, { height: 5 });
  await expect(theirLine(page)).toHaveText(changedBy("someone else"), SOON);
  const asEditor = checkSaying(page, "editor");
  await setRole(playwright, origin, project, member, "editor");
  await asEditor;
  await expect(viewOnly(page)).toHaveCount(0);
  await expect(theirLine(page)).toHaveText(changedBy("someone else"));
  await other.change("obstruction", ids.south, { height: 6 });
  await expect(theirLine(page)).toHaveText(changedBy(NAME), SOON);
  await other.dispose();
});

test("An Editor made a Viewer with an edit unsaved, a value half typed and an alignment to undo, as a colleague changes those: listed with someone else, the typed value kept, the undo gone (E27-REQ-09, 10; INV-4)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, other, ids, changes } = await opened(page, playwright, testInfo, "kept");
  await page.setViewportSize({ width: 1280, height: 800 });
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  await clearMap(page);
  await mapStill(page);
  const onDrawing = (u, v) => page.evaluate(([x, y]) => {
    const [plan, box] = [".physec-plan-image", ".leaflet-container"].map((selector) => document.querySelector(selector).getBoundingClientRect());
    return [(plan.left + plan.width * x - box.left) / box.width, (plan.top + plan.height * y - box.top) / box.height];
  }, [u, v]);
  await pressIn(inspector(page), "Two-point alignment");
  await mapStill(page);
  await clickMap(page, await onDrawing(0.3, 0.4));
  await mapStill(page);
  await clickMap(page, await onDrawing(0.7, 0.6));
  await pressIn(inspector(page), "Match building");
  await clickMap(page, [0.4, 0.4], [0.62, 0.5]);
  await answered(page, () => pressIn(inspector(page), "Apply alignment"));
  const undo = inspector(page).getByRole("button", { name: "Undo last alignment" });
  await expect(undo).toBeVisible();
  // An edit that has no answer, and a height half typed, neither saved as the role goes.
  await holdTimers(page, 2000);
  await chooseWall(page, "North");
  changes.hold = true;
  await heightShown(page).fill("4");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(1);
  await chooseWall(page, "South");
  await heightShown(page).fill("5");
  const asViewer = checkSaying(page, "viewer");
  await setRole(playwright, origin, project, member, "viewer");
  await asViewer;
  await changes.held.shift()((route) => route.abort("connectionreset"));
  changes.hold = false;

  await other.change("obstruction", ids.north, { height: 7 });
  await other.send((held) => {
    const { id, version, values } = held.items.find((item) => item.item === "placement");
    return { action: "change", item: "placement", id, version, values: { lat: values.lat + 0.0002 } };
  });
  await other.change("obstruction", ids.south, { height: 8 });
  await expect(status(page)).toHaveText("Unsaved 2", SOON);
  await openList(page);
  await expect(rows(page).filter({ hasText: "North" }).locator(".save-reason")).toContainText("someone else changed this", SOON);
  // What was half typed is kept and listed, as the role had it listed.
  const typed = rows(page).filter({ hasText: "South" });
  await expect(typed).toContainText("Height above floor: “5”");
  await expect(list(page)).not.toContainText(NAME);
  await list(page).getByRole("button", { name: "Close the list" }).click();
  const asEditor = checkSaying(page, "editor");
  await setRole(playwright, origin, project, member, "editor");
  await asEditor;
  await expect(viewOnly(page)).toHaveCount(0);
  // Back to the drawing's own properties, where "Undo last alignment" was: a wall that is chosen there is deleted.
  const east = crypto.randomUUID();
  await other.send({ action: "add", item: "obstruction", id: east, floorId: ids.floor, values: wall("East", 5) });
  await expect(walls(page)).toContainText(["East"], SOON);
  await chooseWall(page, "East");
  await other.remove("obstruction", east);
  await expect(inspector(page).getByRole("button", { name: "Two-point alignment" })).toBeVisible();
  await expect(undo).toHaveCount(0);
  expect((await other.read()).items.find((item) => item.id === ids.north).values.height).toBe(7);
  await other.dispose();
});

test("A hidden page that missed over 200 changes takes the parts in together: nothing before the last, then a new floor with the wall, route and note on it (E27-REQ-17, 19; INV-3)", async ({ page, playwright }, testInfo) => {
  const { origin, project, other, ids } = await opened(page, playwright, testInfo, "parts");
  await page.setViewportSize({ width: 1280, height: 800 });
  await chooseWall(page, "South");
  const changes = await changesOf(page);
  await show(page, "hidden");
  const made = Object.fromEntries(["building", "floor", "c1", "c2", "wall", "route", "note"].map((name) => [name, crypto.randomUUID()]));
  await other.send({ action: "add", item: "building", id: made.building, name: "Shed", floor: { id: made.floor, name: "Loft" } });
  await other.send(
    { action: "add", item: "device", id: made.c1, floorId: made.floor, values: camera("Eaves", 1) },
    { action: "add", item: "device", id: made.c2, floorId: made.floor, values: camera("Hatch", 2) },
  );
  await other.send(
    { action: "add", item: "obstruction", id: made.wall, floorId: made.floor, values: wall("Gable", 3) },
    { action: "add", item: "route", id: made.route, floorId: made.floor, values: { name: "Riser", fromDeviceId: made.c1, toDeviceId: made.c2, via: [], cableType: "cat6", slackPercent: 10 } },
    { action: "add", item: "note", id: made.note, floorId: made.floor, values: { title: "Ladder", notes: "", measurements: [], anchor: { kind: "device", deviceId: made.c1 } } },
  );
  const south = await southOf(other);
  for (let n = 0; n < 200; n += 1) await other.send({ action: "change", item: "obstruction", id: south.id, version: south.version + n, values: { height: 3 + (n % 5) } });
  await other.send({ action: "rename", item: "building", id: made.building, version: 1, name: "Barn" });
  await other.send({ action: "rename", item: "floor", id: made.floor, version: 1, name: "Attic" });
  await other.change("device", made.c1, { bearing: 90 });

  const parts = [];
  let release;
  const last = new Promise((resolve) => { release = resolve; });
  await page.route(NEWS, untilClosed(page, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    parts.push(body);
    if (parts.length === 3) await last;
    await route.fulfill({ response });
  }));
  await show(page, "visible");
  await expect.poll(() => parts.length, SOON).toBe(3);
  expect(parts.map(({ isMore }) => isMore)).toEqual([true, true, false]);
  expect(parts[1].operations, "a part of which nothing is left").toEqual([]);
  await expect(walls(page)).toHaveText(["North", "South"]);
  await expect(sidebar(page)).not.toContainText("Barn");
  await expect(theirLine(page)).toHaveCount(0);
  release();
  await expect(theirLine(page)).toHaveText(changedBy(NAME), SOON);
  await expect(sidebar(page)).toContainText("Barn");
  await sidebar(page).getByRole("button", { name: /Attic/ }).click();
  await expect(walls(page)).toHaveText(["Gable"]);
  await expect(sidebar(page)).toContainText("Riser");
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Ladder"]);
  await expect(page.locator(".physec-device-marker")).toHaveCount(2);
  await expect(status(page)).toHaveText("Saved");
  expect(changes.sent, "nothing is sent").toEqual([]);
  // As a new opening shows it.
  await open(page, origin, project);
  await sidebar(page).getByRole("button", { name: /Attic/ }).click();
  await expect(walls(page)).toHaveText(["Gable"]);
  await expect(sidebar(page)).toContainText("Riser");
  await other.dispose();
});
