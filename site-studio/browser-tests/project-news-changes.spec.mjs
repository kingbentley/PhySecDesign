import { expect, test } from "@playwright/test";
import { png } from "./drawing-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  answered, changesOf, chooseWall, heightShown, heldBack, holdTimers, open, openList, openedBy, rows, sentBy, setRole, status, store, walls,
} from "./wall-helpers.mjs";
import { clearMap, clickMap, drag, field, inspector, map, mapStill, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// What a colleague saves is on an open page a few seconds later, and never replaces what the person has not saved (version 6
// story 2.4, story 2; E04-REQ-15 to 28). Against the real built Worker, the colleague's changes made through the server's
// own route or in a second browser. Every password here is made up.

test.describe.configure({ timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const SPEC = "newschanges";
const APP = { "x-site-survey-design": "1" };
const CHANGED = "not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit.";
/** A check is 3 seconds after the last; the measuring of the 5 seconds is story 4's. */
const SOON = { timeout: 20_000 };
const missing = (name) => `${name} is placed on this floor, but the drawing is not saved yet. Import it again to see it.`;
const planImage = (page) => page.locator(".physec-plan-image img");
const markers = (page) => page.locator(".physec-device-marker");
const POINT = (n) => ({ lat: 41.8898 + 0.0001 * n, lng: -87.6369 });
const camera = (name, n) => ({
  type: "camera", name, ...POINT(n), bearing: 180, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed",
  sensorWidth: 8 * Math.tan(Math.PI / 5), aspectRatio: 16 / 9, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 6, bitrateMbps: 4, recordingPercent: 100,
});
const wall = (name, n, height = 3) => ({ type: "wall", name, points: [POINT(n), { ...POINT(n), lng: -87.6364 }], height, blocksViews: true });
const placement = (more = {}) => ({ ...POINT(0), width: 70, height: 50, rotation: 0, opacity: 0.6, visible: true, locked: false, name: "Theirs", filename: "theirs.png", sourcePdf: null, ...more });

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

/** On a phone the properties lie behind a button. */
async function openProperties(page) {
  const panel = page.getByRole("button", { name: "Properties", exact: true });
  if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) !== "true") await panel.click();
}

/**
 * Someone else at the project, through the server's route: `send` makes one operation of its changes, each a function of
 * what the store holds then, and `read` answers that.
 */
async function colleague(playwright, origin, project) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
  const read = async () => (await (await api.get(`${origin}/api/v1/project?id=${project.id}`, { headers: APP })).json());
  async function send(...changes) {
    const held = await read();
    const reply = await api.post(`${origin}/api/v1/project/change`, {
      headers: { origin, ...APP },
      data: { projectId: project.id, accountId, operationId: `${new Date().toISOString().slice(0, 19)}Z.${crypto.randomUUID()}`, changes: changes.map((change) => (typeof change === "function" ? change(held) : change)) },
    });
    expect(reply.status(), `the colleague's change is saved: ${await reply.text()}`).toBe(200);
  }
  const itemOf = (held, id) => held.items.find((item) => item.id === id);
  return {
    read, send, dispose: () => api.dispose(),
    change: (item, id, values) => send((held) => ({ action: "change", item, id, version: itemOf(held, id).version, values })),
    remove: (item, id) => send((held) => ({ action: "delete", item, id, version: itemOf(held, id).version })),
  };
}

/** An Editor's project with walls North and South and two cameras, open, and someone else at it. */
async function opened(page, playwright, testInfo, label) {
  const made = await openedBy(page, playwright, testInfo, label, SPEC);
  const { origin, project } = made;
  const other = await colleague(playwright, origin, project);
  const { floors: [floor], buildings: [building] } = await other.read();
  const ids = { floor: floor.id, building: building.id, north: crypto.randomUUID(), south: crypto.randomUUID(), c1: crypto.randomUUID(), c2: crypto.randomUUID() };
  await other.send(
    { action: "add", item: "obstruction", id: ids.north, floorId: floor.id, values: wall("North", 1) },
    { action: "add", item: "obstruction", id: ids.south, floorId: floor.id, values: wall("South", 2) },
    { action: "add", item: "device", id: ids.c1, floorId: floor.id, values: camera("Gate", 3) },
    { action: "add", item: "device", id: ids.c2, floorId: floor.id, values: camera("Door", 4) },
  );
  await open(page, origin, project);
  await expect(walls(page)).toHaveText(["North", "South"]);
  const changes = await changesOf(page);
  return { ...made, other, ids, changes };
}

/** What the lists beside the map say, to compare with what a new opening shows. */
const listed = (page) => sidebar(page).evaluate((element) => [...element.querySelectorAll(".barrier-sidebar-list, .route-sidebar-list, .zone-sidebar-list, .survey-note-list")]
  .map((each) => each.textContent.replace(/\s+/g, " ")));

for (const [width, role] of [[1280, "editor"], [375, "viewer"]]) {
  test(`A colleague's new, changed and deleted items of every kind, a new building and a floor's new name appear on the page of ${role === "editor" ? "an Editor" : "a Viewer"}, ${width} wide, as a new opening shows them, and nothing is sent (E04-REQ-15, 16, 28; INV-3)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, member, other, ids, changes } = await opened(page, playwright, testInfo, `kinds${width}`);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    if (role === "viewer") {
      await setRole(playwright, origin, project, member, "viewer");
      await expect(page.locator(".view-only-mark")).toBeVisible(SOON);
    }
    const [east, route, zone, note, shed, ground2] = Array.from({ length: 6 }, () => crypto.randomUUID());
    await other.send(
      { action: "add", item: "obstruction", id: east, floorId: ids.floor, values: wall("East", 5, 4) },
      { action: "add", item: "device", id: crypto.randomUUID(), floorId: ids.floor, values: camera("Yard", 6) },
      { action: "add", item: "route", id: route, floorId: ids.floor, values: { name: "Gate to door", fromDeviceId: ids.c1, toDeviceId: ids.c2, via: [], cableType: "cat6", slackPercent: 10 } },
      { action: "add", item: "zone", id: zone, floorId: ids.floor, values: { name: "Lobby zone", type: "other", targetLevel: null, targetPercent: 90, points: [POINT(1), { ...POINT(1), lng: -87.636 }, POINT(3)] } },
      { action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder needed", notes: "", measurements: [], anchor: { kind: "point", ...POINT(2) } } },
      { action: "add", item: "analysis", id: ids.floor, floorId: ids.floor, values: { area: null, targetHeight: 1.5 } },
      { action: "add", item: "capacity", id: project.id, values: { retentionDays: 45 } },
    );
    await other.send(
      { action: "add", item: "building", id: shed, name: "Shed", floor: { id: ground2, name: "Shed floor" } },
      (held) => ({ action: "rename", item: "floor", id: ids.floor, version: held.floors.find(({ id }) => id === ids.floor).version, name: "Entrance level" }),
    );
    await other.change("obstruction", ids.north, { height: 2.5, name: "North wall" });
    await other.remove("obstruction", ids.south);
    await expect(walls(page)).toHaveText(["North wall", "East"], SOON);
    await expect(markers(page)).toHaveCount(3);
    await expect(sidebar(page).locator(".route-sidebar-list button")).toContainText(["Gate to door"]);
    await expect(sidebar(page).locator(".zone-sidebar-list button")).toContainText(["Lobby zone"]);
    await expect(sidebar(page).getByText("Entrance level").first()).toBeAttached();
    await expect(sidebar(page).getByText("Shed", { exact: true }).first()).toBeAttached();
    await chooseWall(page, "North wall");
    await expect(heightShown(page).or(inspector(page).getByText("2.5 m")).first()).toBeAttached();
    // Changed again, and the others deleted.
    await other.change("route", route, { name: "Back way" });
    await expect(sidebar(page).locator(".route-sidebar-list button")).toContainText(["Back way"], SOON);
    await other.remove("zone", zone);
    await other.remove("route", route);
    await expect(sidebar(page).locator(".zone-sidebar-list button")).toHaveCount(0, SOON);
    await expect(sidebar(page).locator(".route-sidebar-list button")).toHaveCount(0);
    await expect(page.locator(".view-only-mark")).toHaveCount(role === "editor" ? 0 : 1);
    if (role === "editor") await expect(status(page)).toHaveText("Saved");
    expect(await sentBy(page, changes), "nothing is sent").toBe(0);
    const shown = await listed(page);
    await open(page, origin, project);
    await expect.poll(() => listed(page)).toEqual(shown);
    await other.dispose();
  });
}

test("Two browsers: a camera added, a wall changed and a floor renamed in one are in the other; offline, both edit the wall, and the first's is in the store, the second's listed as not saved (story 2's Verify; E04-REQ-15, 17, 21; INV-1, INV-2)", async ({ page, browser, playwright }, testInfo) => {
  const { origin, project, other, ids } = await opened(page, playwright, testInfo, "two");
  const second = await person(playwright, origin, { email: emailFor("twosecond", testInfo, SPEC), name: "Second designer", projects: [{ projectId: project.id, role: "editor" }] });
  // Both wide, also in a project of a phone's size: the other tests take the phone's width.
  await page.setViewportSize({ width: 1280, height: 800 });
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
  await stayLocal(context);
  await signInThroughApi(context, origin, second);
  const there = await context.newPage();
  await open(there, origin, project);
  await expect(walls(there)).toHaveText(["North", "South"]);
  await answered(page, async () => { await pressTool(page, "Camera"); await clickMap(page, [0.3, 0.3]); });
  await chooseWall(page, "North");
  await answered(page, async () => { await heightShown(page).fill("4"); await heightShown(page).press("Enter"); });
  await other.send((held) => ({ action: "rename", item: "floor", id: ids.floor, version: held.floors[0].version, name: "Yard level" }));
  await expect(markers(there)).toHaveCount(3, SOON);
  await chooseWall(there, "North");
  await expect(heightShown(there)).toHaveValue("4", SOON);
  await expect(sidebar(there).getByText("Yard level").first()).toBeAttached(SOON);

  await context.setOffline(true);
  await answered(page, async () => { await heightShown(page).fill("6"); await heightShown(page).press("Enter"); });
  await heightShown(there).fill("2");
  await heightShown(there).press("Enter");
  await context.setOffline(false);
  await expect(status(there)).toHaveText("Unsaved 1", SOON);
  await openList(there);
  await expect(rows(there).locator(".save-reason")).toHaveText([CHANGED]);
  await expect(heightShown(there)).toHaveValue("2");
  const held = await other.read();
  expect(held.items.find((item) => item.id === ids.north).values.height).toBe(6);
  await expect(heightShown(page)).toHaveValue("6");
  await context.close();
  await other.dispose();
});

for (const width of [1280, 375]) {
  test(`A half-typed height and a note's form, ${width} wide, keep what is typed while a colleague changes the item; finished, the edit is listed, the colleague's value is in the store and nothing was sent over it (E04-REQ-24, 25; INV-1, INV-2)`, async ({ page, playwright }, testInfo) => {
    const { other, ids, changes } = await opened(page, playwright, testInfo, `use${width}`);
    const note = crypto.randomUUID();
    await other.send({ action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder", notes: "", measurements: [], anchor: { kind: "device", deviceId: ids.c1 } } });
    await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Ladder"], SOON);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    await holdTimers(page, 2000);
    await chooseWall(page, "North");
    await openProperties(page);
    await heightShown(page).fill("5");
    await other.change("obstruction", ids.north, { height: 7 });
    // Another change, to see that the answer with the first has been taken in.
    await other.change("obstruction", ids.south, { name: "South wall" });
    await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
    await expect(heightShown(page)).toHaveValue("5");
    await heightShown(page).press("Enter");
    await expect(status(page)).toHaveText("Unsaved 1");
    await expect(inspector(page).locator(".save-reason")).toHaveText([CHANGED]);
    await expect(heightShown(page)).toHaveValue("5");

    // The note's form: begun, changed by the colleague, saved.
    await press(sidebar(page).locator(".survey-note-list button", { hasText: "Ladder" }));
    await openProperties(page);
    await field(inspector(page), "Survey title").fill("My ladder");
    await other.change("note", note, { title: "Their ladder" });
    await other.change("obstruction", ids.south, { name: "South end" });
    await expect(walls(page)).toHaveText(["North", "South end"], SOON);
    await expect(field(inspector(page), "Survey title")).toHaveValue("My ladder");
    await pressIn(inspector(page), "Save survey note");
    await expect(status(page)).toHaveText("Unsaved 2");
    expect(await sentBy(page, changes), "nothing was sent over the colleague's values").toBe(0);
    const held = await other.read();
    expect([held.items.find((item) => item.id === ids.north).values.height, held.items.find((item) => item.id === note).values.title.value]).toEqual([7, "Their ladder"]);
    await other.dispose();
  });
}

test("A colleague places a camera while the person's own new camera has the same guess of a number and no answer: theirs has it, the person's another, and both are final once saved (E04-REQ-26)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "numbers");
  await holdTimers(page, 15_000);
  const go = await heldBack(changes, async () => { await pressTool(page, "Camera"); await clickMap(page, [0.7, 0.3]); });
  const guess = (await markers(page).last().innerText()).trim();
  await other.send({ action: "add", item: "device", id: crypto.randomUUID(), floorId: ids.floor, values: camera("Theirs", 7) });
  await expect(markers(page)).toHaveCount(4, SOON);
  const labels = async () => (await markers(page).allInnerTexts()).map((text) => text.trim().split(/\s/)[0]);
  expect(new Set(await labels()).size, "no two alike").toBe(4);
  await go();
  await expect(status(page)).toHaveText("Saved");
  const held = await other.read();
  const theirs = held.items.find((item) => item.item === "device" && item.values.name.value === "Theirs").values.label;
  expect(theirs, "theirs took the number that was guessed").toBe(guess.split(/\s/)[0]);
  await expect.poll(async () => (await labels()).sort()).toEqual(held.items.filter((item) => item.item === "device").map((item) => item.values.label).sort());
  await other.dispose();
});

for (const width of [1280, 375]) {
  test(`A colleague's placement of a drawing, ${width} wide: the image moves; another file is said to be missing; a floor's first drawing the same (E04-REQ-27)`, async ({ page, playwright }, testInfo) => {
    const { other, ids } = await opened(page, playwright, testInfo, `drawing${width}`);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
    await clearMap(page);
    await mapStill(page);
    const before = await planImage(page).boundingBox();
    await other.send((held) => {
      const { id, version, values } = held.items.find((item) => item.item === "placement");
      return { action: "change", item: "placement", id, version, values: { lat: values.lat + 0.0002 } };
    });
    await expect.poll(async () => (await planImage(page).boundingBox())?.y, SOON).not.toBe(before.y);
    await other.change("placement", ids.floor, { filename: "other.png", name: "other.png" });
    await expect(planImage(page)).toHaveCount(0, SOON);
    await expect(sidebar(page).locator(".plan-row .drawing-line")).toHaveText(missing("other.png"));

    // A floor that has none yet, looked at as the colleague places its first.
    const level = crypto.randomUUID();
    await other.send({ action: "add", item: "floor", id: level, buildingId: ids.building, name: "Level 2" });
    const panel = page.getByRole("button", { name: "Project & layers", exact: true });
    if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) !== "true") await panel.click();
    await sidebar(page).getByRole("button", { name: /Level 2/ }).first().click({ timeout: 20_000 });
    await other.send({ action: "add", item: "placement", id: level, floorId: level, values: placement() });
    await expect(sidebar(page).locator(".plan-row .drawing-line")).toHaveText(missing("theirs.png"), SOON);
    await other.dispose();
  });

  test(`News of 20 items, ${width} wide, leaves the selection, the focus and what is typed there, the map's place, an open window and the floor shown as they were (E04-REQ-28)`, async ({ page, playwright }, testInfo) => {
    const { other, ids } = await opened(page, playwright, testInfo, `still${width}`);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    await holdTimers(page, 2000);
    await clearMap(page);
    await mapStill(page);
    const box = await map(page).boundingBox();
    await drag(page, [box.x + box.width * 0.5, box.y + box.height * 0.45], [60, 40]);
    await mapStill(page);
    const place = () => page.locator(".leaflet-map-pane").getAttribute("style");
    const at = await place();
    await chooseWall(page, "North");
    await openProperties(page);
    const name = inspector(page).locator(".barrier-field input").first();
    await name.focus();
    await name.fill("North half");
    const more = Array.from({ length: 19 }, (_, n) => ({ action: "add", item: "obstruction", id: crypto.randomUUID(), floorId: ids.floor, values: wall(`Wall ${n}`, 8 + n) }));
    await other.send(...more, (held) => ({ action: "change", item: "obstruction", id: ids.south, version: held.items.find((item) => item.id === ids.south).version, values: { height: 8 } }));
    await expect(walls(page)).toHaveCount(21, SOON);
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("North half");
    expect(await place()).toBe(at);
    await expect(sidebar(page).locator(".barrier-sidebar-list button.selected")).toContainText("North");

    // An open window stays.
    await name.press("Enter");
    await press(page.getByRole("button", { name: "Capacity", exact: true }).first());
    const window = page.locator("dialog[open]");
    await expect(window).toHaveCount(1);
    await other.change("obstruction", ids.south, { name: "South wall" });
    await expect(walls(page).filter({ hasText: "South wall" })).toHaveCount(1, SOON);
    await expect(window).toHaveCount(1);
    await other.dispose();
  });
}

test("Offline while more than 100 operations are saved, one item many times and one added and deleted again: back online, the page shows the store's present state (E04-REQ-17; INV-3)", async ({ page, context, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "absent");
  await context.setOffline(true);
  const [gone, kept] = [crypto.randomUUID(), crypto.randomUUID()];
  await other.send({ action: "add", item: "obstruction", id: gone, floorId: ids.floor, values: wall("Gone", 9) });
  for (let n = 1; n <= 104; n += 1) await other.change("obstruction", ids.north, { name: `North ${n}` });
  await other.remove("obstruction", gone);
  await other.send({ action: "add", item: "obstruction", id: kept, floorId: ids.floor, values: wall("Last", 10) });
  await context.setOffline(false);
  await expect(walls(page)).toHaveText(["North 104", "South", "Last"], SOON);
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(0);
  await other.dispose();
});
