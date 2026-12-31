import { expect, test } from "@playwright/test";
import { pdf, png } from "./drawing-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, buildings, person, setUpSecondServer, showBuildings, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { POINT, SOON, camera, colleague, openProperties, opened, placement, wall } from "./news-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  answered, changesOf, chooseWall, handle, heightShown, heldBack, holdTimers, list, open, openList, openedBy, rows, sentBy, setHeight, setRole, status, store, walls, withoutChecks } from "./wall-helpers.mjs";
import { centreOf, clearMap, clickMap, drag, field, inspector, map, mapStill, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// What a colleague saves is on an open page a few seconds later, and never replaces what the person has not saved (version 6
// story 2.4, story 2; E04-REQ-15 to 28). Against the real built Worker, the colleague's changes made through the server's
// own route or in a second browser. Every password here is made up.

test.describe.configure({ timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const APP = { "x-site-survey-design": "1" };
// The colleague is named, as a check has said who it was (E04-REQ-34).
const CHANGED = `not saved: ${SECOND.name} changed this. Reload the page to see the latest. Reloading loses your edit.`;
const missing = (name) => `${name} is placed on this floor, but the drawing is not saved yet. Import it again to see it.`;
const planImage = (page) => page.locator(".physec-plan-image img");
const markers = (page) => page.locator(".physec-device-marker");
test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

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
    await showBuildings(page);
    await expect(buildings(page).getByText("Entrance level").first()).toBeVisible();
    await expect(buildings(page).getByText("Shed", { exact: true }).first()).toBeVisible();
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
  const second = await person(playwright, origin, { email: emailFor("twosecond", testInfo, "newschanges"), name: "Second designer", projects: [{ projectId: project.id, role: "editor" }] });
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
  await expect(buildings(there).getByText("Yard level").first()).toBeVisible(SOON);

  await context.setOffline(true);
  await answered(page, async () => { await heightShown(page).fill("6"); await heightShown(page).press("Enter"); });
  await heightShown(there).fill("2");
  await heightShown(there).press("Enter");
  await context.setOffline(false);
  await expect(status(there)).toHaveText("Unsaved 1", SOON);
  await openList(there);
  await expect(rows(there).locator(".save-reason")).toHaveText([CHANGED.replace(SECOND.name, "Walls two")]);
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
    await showBuildings(page);
    await buildings(page).getByRole("button", { name: /Level 2/ }).first().click({ timeout: 20_000 });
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

// The findings of the separate review of story 2 (its page half).

/** The held-still press of `at`, as a mouse does it or a finger (Chromium alone can send a finger's). */
async function pointer(page, context, kind, at) {
  if (kind === "mouse") {
    await page.mouse.move(...at);
    await page.mouse.down();
    return async (by) => {
      await page.mouse.move(at[0] + by, at[1] + by, { steps: 6 });
      await page.mouse.up();
    };
  }
  const cdp = await context.newCDPSession(page);
  const touch = (type, to) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: to ? [{ x: to[0], y: to[1] }] : [] });
  await touch("touchStart", at);
  return async (by) => {
    for (let step = 1; step <= 6; step += 1) await touch("touchMove", [at[0] + (by * step) / 6, at[1] + (by * step) / 6]);
    await touch("touchEnd");
  };
}

for (const kind of ["mouse", "finger"]) {
  test(`A wall's corner and a camera pressed by ${kind} and held still while a colleague moves them, then dragged: the colleague's places stay in the store, both edits are listed and nothing is sent (E04-REQ-24, 29; INV-1, INV-2)`, async ({ page, context, playwright, browserName }, testInfo) => {
    test.skip(kind === "finger" && browserName !== "chromium", "only Chromium sends a finger's drag");
    const { other, ids, changes } = await opened(page, playwright, testInfo, `press${kind}`);
    // At a phone's width the properties and the cards lie over the corner and the camera that are pressed.
    await page.setViewportSize({ width: 1280, height: 800 });
    await clearMap(page);
    await mapStill(page);
    const moved = { ...POINT(1), lng: -87.636 };
    for (const [n, press_, change] of [
      [1, async () => { await chooseWall(page, "North"); await mapStill(page); return centreOf(handle(page, 1)); },
        () => other.change("obstruction", ids.north, { points: [POINT(1), moved] })],
      [2, async () => centreOf(markers(page).first()),
        () => other.change("device", ids.c1, { lat: POINT(3).lat + 0.0001 })],
    ]) {
      const release = await pointer(page, context, kind, await press_());
      await change();
      // The answer with it has been taken in: the list beside the map shows the next change of the same one.
      await other.change("obstruction", ids.south, { name: `South ${n}` });
      await expect(walls(page)).toHaveText(["North", `South ${n}`], SOON);
      await release(40);
      await expect(status(page)).toHaveText(`Unsaved ${n}`);
    }
    await openList(page);
    await expect(rows(page).locator(".save-reason")).toHaveText([CHANGED, CHANGED]);
    expect(await sentBy(page, changes), "nothing is sent").toBe(0);
    const held = await other.read();
    expect(held.items.find((item) => item.id === ids.north).values.points[1].lng).toBe(moved.lng);
    expect(held.items.find((item) => item.id === ids.c1).values.lat).toBeCloseTo(POINT(3).lat + 0.0001, 9);
    await other.dispose();
  });
}

test("Two fingers on two cameras as a colleague moves the first: dragged and lifted, the colleague's place stays (E04-REQ-24; INV-2)", async ({ page, context, playwright, browserName }, testInfo) => {
  test.skip(browserName !== "chromium", "only Chromium sends a finger's drag");
  await page.setViewportSize({ width: 1280, height: 800 });
  const { other, ids, changes } = await opened(page, playwright, testInfo, "twofingers");
  await clearMap(page);
  await mapStill(page);
  const [first, second] = [await centreOf(markers(page).nth(0)), await centreOf(markers(page).nth(1))];
  const cdp = await context.newCDPSession(page);
  const touch = (type, ...points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  // The first drags, and the second comes down on the other camera before it is let go.
  await touch("touchStart", first);
  for (let step = 1; step <= 6; step += 1) await touch("touchMove", [first[0] + 7 * step, first[1] + 7 * step]);
  const at = [first[0] + 42, first[1] + 42];
  await touch("touchStart", at, second);
  const lat = POINT(3).lat + 0.0001;
  await other.change("device", ids.c1, { lat });
  await other.change("obstruction", ids.south, { name: "South wall" });
  await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
  await touch("touchEnd");
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  expect((await other.read()).items.find((item) => item.id === ids.c1).values.lat).toBeCloseTo(lat, 9);
  await other.dispose();
});

test("A camera dragged by the mouse's middle button as a colleague moves it: the colleague's place stays (E04-REQ-24; INV-2)", async ({ page, playwright }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { other, ids, changes } = await opened(page, playwright, testInfo, "middle");
  await clearMap(page);
  await mapStill(page);
  const at = await centreOf(markers(page).first());
  await page.mouse.move(...at);
  await page.mouse.down({ button: "middle" });
  const lat = POINT(3).lat + 0.0001;
  await other.change("device", ids.c1, { lat });
  await other.change("obstruction", ids.south, { name: "South wall" });
  await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
  await page.mouse.move(at[0] + 40, at[1] + 40, { steps: 6 });
  await page.mouse.up({ button: "middle" });
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  expect((await other.read()).items.find((item) => item.id === ids.c1).values.lat).toBeCloseTo(lat, 9);
  await other.dispose();
});

test("A press on a camera whose release the browser never tells, as its menu opens or the window loses the focus, is over: what a colleague changed is then shown (E04-REQ-25)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "letgo");
  await page.setViewportSize({ width: 1280, height: 800 });
  await clearMap(page);
  await mapStill(page);
  for (const [n, end] of [["contextmenu", () => window.dispatchEvent(new Event("contextmenu"))], ["blur", () => window.dispatchEvent(new Event("blur"))]]) {
    const marker = markers(page).filter({ hasText: "C-01" });
    const at = await marker.boundingBox();
    await page.mouse.move(...await centreOf(marker));
    await page.mouse.down();
    await other.change("device", ids.c1, { lat: POINT(n === "blur" ? 5 : 4).lat });
    await other.change("obstruction", ids.south, { name: n });
    await expect(walls(page)).toHaveText(["North", n], SOON);
    expect((await marker.boundingBox()).y, "kept back while pressed").toBe(at.y);
    await page.evaluate(end);
    await expect.poll(async () => (await marker.boundingBox()).y, SOON).not.toBe(at.y);
    await page.mouse.up();
  }
  await expect(status(page)).toHaveText("Saved");
  await other.dispose();
});

test("An analysis area being drawn on a floor that has none, as a colleague saves the first one: finished, it is listed as not saved and the colleague's stays (E04-REQ-24; INV-2)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "firstarea");
  await clearMap(page);
  await mapStill(page);
  await pressTool(page, "Coverage");
  await openProperties(page);
  await pressIn(inspector(page), "Draw area");
  await clickMap(page, [0.3, 0.3], [0.6, 0.35], [0.45, 0.6]);
  const theirs = { points: [POINT(1), { ...POINT(1), lng: -87.636 }, POINT(4)] };
  await other.send({ action: "add", item: "analysis", id: ids.floor, floorId: ids.floor, values: { area: theirs, targetHeight: 0 } });
  await other.change("obstruction", ids.south, { name: "South wall" });
  await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
  await openProperties(page);
  await pressIn(inspector(page), "Finish area");
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  expect((await other.read()).items.find((item) => item.item === "analysis").values.area).toEqual(theirs);
  await other.dispose();
});

test("A drawing being aligned as a colleague moves it: applied, the alignment is listed as not saved and the colleague's place stays (E04-REQ-24, 29; INV-2)", async ({ page, playwright }, testInfo) => {
  const { other, changes } = await opened(page, playwright, testInfo, "aligned");
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  await clearMap(page);
  await mapStill(page);
  const sent = await sentBy(page, changes);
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
  let lat;
  await other.send((held) => {
    const { id, version, values } = held.items.find((item) => item.item === "placement");
    lat = values.lat + 0.0002;
    return { action: "change", item: "placement", id, version, values: { lat } };
  });
  await other.change("obstruction", (await other.read()).items.find((item) => item.values.name?.value === "South").id, { name: "South wall" });
  await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
  await clickMap(page, [0.4, 0.4], [0.62, 0.5]);
  await pressIn(inspector(page), "Apply alignment");
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await sentBy(page, changes), "nothing is sent").toBe(sent);
  expect((await other.read()).items.find((item) => item.item === "placement").values.lat).toBe(lat);
  await other.dispose();
});

for (const chosen of ["a PDF page", "an image"]) {
  test(`A colleague's first placement of a drawing, saved while the person is choosing ${chosen} for the floor: imported, it is listed as not saved and the colleague's stays (E04-REQ-24; INV-2)`, async ({ page, playwright }, testInfo) => {
    const { other, ids, changes } = await opened(page, playwright, testInfo, `choosing${chosen.length}`);
    await page.setViewportSize({ width: 1280, height: 800 });
    const choose = () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(chosen === "a PDF page" ? pdf("Ground.pdf", 2) : png("Ground.png", 300, 200));
    if (chosen === "a PDF page") {
      await choose();
      await expect(page.getByRole("button", { name: "Use page 1" })).toBeEnabled(SOON);
    } else await press(page.getByRole("button", { name: "Import site plan" }));
    await other.send({ action: "add", item: "placement", id: ids.floor, floorId: ids.floor, values: placement() });
    // Another change, to see that the answer with the first has been taken in.
    await other.change("obstruction", ids.south, { name: "South wall" });
    await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
    if (chosen === "a PDF page") await page.getByRole("button", { name: "Use page 1" }).click();
    else await choose();
    await expect(status(page)).toHaveText("Unsaved 1", SOON);
    expect(await sentBy(page, changes), "nothing is sent").toBe(0);
    expect((await other.read()).items.find((item) => item.item === "placement").values.filename.value).toBe("theirs.png");
    await other.dispose();
  });
}

test("A save without an answer is decided from the next check: made, it is Saved; not made and changed by a colleague, it is listed (E04-REQ-20; INV-2)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "noanswer");
  // The page's own repeats are held off: a check alone says what became of the save.
  await holdTimers(page, 2000, 5000);
  await chooseWall(page, "North");
  await openProperties(page);
  const made = await heldBack(changes, async () => { await heightShown(page).fill("4"); await heightShown(page).press("Enter"); });
  await made(async (route) => { await route.fetch(); await route.abort("connectionreset"); });
  await expect(status(page)).toHaveText("Saved", SOON);
  expect((await other.read()).items.find((item) => item.id === ids.north).values.height).toBe(4);
  await chooseWall(page, "South");
  await openProperties(page);
  const lost = await heldBack(changes, async () => { await heightShown(page).fill("2"); await heightShown(page).press("Enter"); });
  await other.change("obstruction", ids.south, { height: 7 });
  await lost((route) => route.abort("connectionreset"));
  await expect(status(page)).toHaveText("Unsaved 1", SOON);
  await openList(page);
  await expect(rows(page).locator(".save-reason")).toHaveText([CHANGED], SOON);
  expect(changes.sent.length, "neither is sent again").toBe(2);
  expect((await other.read()).items.find((item) => item.id === ids.south).values.height).toBe(7);
  await other.dispose();
});

test("An edit that waits, which a colleague's save makes just the same, is taken as saved and not sent: a height, and a removed wall (E04-REQ-22)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "same");
  await chooseWall(page, "North");
  await openProperties(page);
  // North's is on its way all the while, so that what follows waits behind it.
  const first = await heldBack(changes, async () => { await heightShown(page).fill("4"); await heightShown(page).press("Enter"); });
  await chooseWall(page, "South");
  await openProperties(page);
  await heightShown(page).fill("5");
  await heightShown(page).press("Enter");
  await expect(status(page)).toContainText("Saving");
  await other.change("obstruction", ids.south, { height: 5 });
  // The answer with it has been taken in: South's edit is saved by it, and North's alone is on its way.
  await other.change("device", ids.c2, { name: "Side door" });
  await expect(markers(page).filter({ hasText: "C-02" })).toHaveAttribute("title", /Side door/, SOON);
  await expect(status(page)).toHaveText("Saving 1");
  await pressIn(inspector(page), "Remove wall");
  await other.remove("obstruction", ids.south);
  await other.change("device", ids.c2, { name: "Back door" });
  await expect(markers(page).filter({ hasText: "C-02" })).toHaveAttribute("title", /Back door/, SOON);
  await first();
  await expect(status(page)).toHaveText("Saved");
  expect(changes.sent.length, "North's alone").toBe(1);
  await other.dispose();
});

test("A key typed in a note's measurement, as a colleague changes the note's title, is in that measurement (E04-REQ-28)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "measure");
  const note = crypto.randomUUID();
  await other.send({ action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder", notes: "", measurements: [{ label: "Height", value: 3, unit: "m" }], anchor: { kind: "device", deviceId: ids.c1 } } });
  await press(sidebar(page).locator(".survey-note-list button", { hasText: "Ladder" }));
  await openProperties(page);
  const label = field(inspector(page), "Measurement 1");
  await label.focus();
  await label.press("End");
  await other.change("note", note, { title: "Steps" });
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Steps"], SOON);
  await page.keyboard.type(" above");
  await expect(label).toHaveValue("Height above");
  await other.dispose();
});

test("A key typed in a note's measurement, as a colleague deletes the measurement above it, is in that measurement still (E04-REQ-28)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "above");
  const note = crypto.randomUUID();
  const measurements = ["Height", "Width", "Depth"].map((label, n) => ({ label, value: n + 1, unit: "m" }));
  await other.send({ action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder", notes: "", measurements, anchor: { kind: "device", deviceId: ids.c1 } } });
  await press(sidebar(page).locator(".survey-note-list button", { hasText: "Ladder" }));
  await openProperties(page);
  const width = field(inspector(page), "Measurement 2");
  await expect(width).toHaveValue("Width");
  await width.focus();
  await width.press("End");
  await other.change("note", note, { measurements: measurements.slice(1) });
  await expect(field(inspector(page), "Measurement 1")).toHaveValue("Width", SOON);
  await page.keyboard.type(" at door");
  await expect(field(inspector(page), "Measurement 1")).toHaveValue("Width at door");
  await expect(field(inspector(page), "Measurement 2")).toHaveValue("Depth");
  await other.dispose();
});

test("A camera's marker with the keyboard's focus keeps it as a colleague's changes draw the map anew, twice (E04-REQ-28)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "focus");
  await clearMap(page);
  await mapStill(page);
  const marker = markers(page).filter({ hasText: "C-01" });
  await page.keyboard.press("Tab");
  await marker.focus();
  for (const name of ["First", "Second"]) {
    await other.change("device", ids.c2, { name });
    await expect(markers(page).filter({ hasText: "C-02" })).toHaveAttribute("title", new RegExp(name), SOON);
    await expect(marker).toBeFocused();
  }
  await other.dispose();
});

test("A new floor is opened once saved though a colleague deleted the wall selected while it was on its way (E03-REQ-50)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "newfloor");
  // Selected as Add is pressed, so that the colleague's deletion changes what is selected too.
  await chooseWall(page, "North");
  await showBuildings(page);
  await pressIn(buildings(page), "Manage");
  await buildings(page).getByRole("button", { name: "Add floor" }).first().click();
  await buildings(page).getByRole("textbox").fill("Roof");
  const go = await heldBack(changes, () => buildings(page).getByRole("textbox").press("Enter"));
  await other.remove("obstruction", ids.north);
  await expect(walls(page)).toHaveText(["South"], SOON);
  await go();
  await expect(page.locator(".toast")).toHaveText("Roof added. Import its drawing to begin.");
  await other.dispose();
});

/**
 * Lets the test hold React's scheduled drawing back (`window.holdDrawing`): what the page does at once, in the step that
 * takes it in, is not held, and what it leaves to a later drawing is.
 */
const canHoldDrawing = (page) => page.addInitScript(() => {
  const Real = window.MessageChannel;
  const waiting = [];
  let isHeld = false;
  window.MessageChannel = class {
    constructor() {
      const channel = new Real();
      const send = channel.port2.postMessage.bind(channel.port2);
      channel.port2.postMessage = (message) => (isHeld ? waiting.push(() => send(message)) : send(message));
      return channel;
    }
  };
  window.holdDrawing = (held) => {
    isHeld = held;
    if (!held) for (const go of waiting.splice(0)) go();
  };
});

test("A wall and a note saved just after a colleague's change came, before React has drawn anything more, leave that change on the page (E04-REQ-28; INV-3)", async ({ page, playwright }, testInfo) => {
  await canHoldDrawing(page);
  const { other, ids } = await opened(page, playwright, testInfo, "moment");
  const note = (title) => ({ action: "add", item: "note", id: crypto.randomUUID(), floorId: ids.floor, values: { title, notes: "", measurements: [], anchor: { kind: "device", deviceId: ids.c1 } } });
  const notes = sidebar(page).locator(".survey-note-list button");
  await other.send(note("Mine"));
  await expect(notes).toHaveCount(1, SOON);
  await clearMap(page);
  await mapStill(page);
  await pressTool(page, "Wall");
  await clickMap(page, [0.3, 0.3], [0.6, 0.35]);
  await openProperties(page);
  await page.evaluate(() => window.holdDrawing(true));
  await other.change("obstruction", ids.south, { name: "South wall" });
  // Drawn though React is held back.
  await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
  await pressIn(inspector(page), "Save wall");
  await page.evaluate(() => window.holdDrawing(false));
  await expect(walls(page)).toHaveText(["North", "South wall", /.+/], SOON);
  await expect(status(page)).toHaveText("Saved");

  await press(notes.filter({ hasText: "Mine" }));
  await openProperties(page);
  await field(inspector(page), "Survey title").fill("My note");
  await page.evaluate(() => window.holdDrawing(true));
  await other.send(note("Theirs"));
  await expect(notes).toHaveCount(2, SOON);
  await pressIn(inspector(page), "Save survey note");
  await page.evaluate(() => window.holdDrawing(false));
  await expect(notes).toContainText(["My note", "Theirs"]);
  await expect(status(page)).toHaveText("Saved");
  await other.dispose();
});

test("A wall's corner dragged at once after a colleague's change of the same wall came, before React has drawn anything more: the change is on the map already, and the colleague's corner stays in the store (E04-REQ-24, INV-2)", async ({ page, playwright }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await canHoldDrawing(page);
  const { other, ids } = await opened(page, playwright, testInfo, "atonce");
  await clearMap(page);
  await mapStill(page);
  await chooseWall(page, "North");
  await mapStill(page);
  const from = await centreOf(handle(page, 1));
  const moved = { ...POINT(1), lng: -87.636 };
  await page.evaluate(() => window.holdDrawing(true));
  const before = await centreOf(handle(page, 2));
  await other.change("obstruction", ids.north, { points: [POINT(1), moved] });
  // On the map though React is held back: it was drawn in the step that took it in.
  await expect.poll(async () => (await centreOf(handle(page, 2)))[0], SOON).not.toBe(before[0]);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.evaluate(() => window.holdDrawing(false));
  await page.mouse.move(from[0] + 20, from[1] + 30, { steps: 6 });
  await page.mouse.up();
  await expect(status(page)).toHaveText("Saved");
  const held = (await other.read()).items.find((item) => item.id === ids.north);
  expect(held.values.points[1].lng, "the colleague's corner").toBe(moved.lng);
  expect(held.values.points[0].lat, "the person's own drag is saved on it").not.toBe(POINT(1).lat);
  await other.dispose();
});

test("A typed height committed by its timer and not yet drawn, as a colleague's height for the same wall comes: it is listed as not saved and the colleague's stays (E04-REQ-24; INV-2)", async ({ page, playwright }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await canHoldDrawing(page);
  const { other, ids, changes } = await opened(page, playwright, testInfo, "timer");
  await chooseWall(page, "North");
  await heightShown(page).fill("5");
  await page.evaluate(() => window.holdDrawing(true));
  // The page commits a typed value 2 seconds after the last key; React is held back from drawing that.
  await page.waitForTimeout(2300);
  // Not `sentBy`, which waits on the channel that is held.
  expect(changes.sent.length, "the edit is not drawn, so the queue has not sent it").toBe(0);
  await other.change("obstruction", ids.north, { height: 7 });
  await other.change("obstruction", ids.south, { name: "South wall" });
  await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
  await page.evaluate(() => window.holdDrawing(false));
  await expect(status(page)).toHaveText("Unsaved 1", SOON);
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  expect((await other.read()).items.find((item) => item.id === ids.north).values.height).toBe(7);
  await other.dispose();
});

test("A wall put back by a refused removal and not yet drawn, as a new wall is saved, stays on the page (INV-3)", async ({ page, playwright }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await canHoldDrawing(page);
  const { other, ids, changes } = await opened(page, playwright, testInfo, "putback");
  await clearMap(page);
  await mapStill(page);
  await chooseWall(page, "South");
  const go = await heldBack(changes, () => pressIn(inspector(page), "Remove wall"));
  await expect(walls(page)).toHaveText(["North"]);
  await pressTool(page, "Wall");
  await clickMap(page, [0.3, 0.3], [0.6, 0.35]);
  // A check would take the colleague's change in and draw the page in one step, while drawing is held: none is answered.
  await withoutChecks(page);
  await other.change("obstruction", ids.south, { height: 7 });
  await page.evaluate(() => window.holdDrawing(true));
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project/change");
  await go();
  await reply;
  await page.waitForTimeout(300);
  await expect(walls(page), "not yet drawn").toHaveText(["North"]);
  await pressIn(inspector(page), "Save wall");
  await page.evaluate(() => window.holdDrawing(false));
  await expect(walls(page)).toHaveText(["North", "South", /.+/], SOON);
  await other.dispose();
});

for (const does of ["chooses a file", "dismisses it"]) {
  test(`A colleague's move of a drawing while the computer's file window is open for "Replace drawing": the person ${does} (E04-REQ-24, 25; INV-2)`, async ({ page, playwright }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const { other, ids, changes } = await opened(page, playwright, testInfo, `window${does.length}`);
    const input = page.locator('input[type="file"][accept*="pdf"]');
    await answered(page, () => input.setInputFiles(png("Ground.png", 300, 200)));
    await expect(status(page)).toHaveText("Saved");
    const sent = await sentBy(page, changes);
    const top = async () => Math.round((await page.locator(".physec-plan-image").boundingBox()).y);
    const at = await top();
    const opens = page.waitForEvent("filechooser");
    await press(inspector(page).getByRole("tab", { name: "Details" }));
    await pressIn(inspector(page), "Replace drawing");
    const chooser = await opens;
    let lat;
    await other.send((held) => {
      const { id, version, values } = held.items.find((item) => item.item === "placement");
      lat = values.lat + 0.0002;
      return { action: "change", item: "placement", id, version, values: { lat } };
    });
    // Another change, to see that the answer with the first has been taken in.
    await other.change("obstruction", ids.south, { name: "South wall" });
    await expect(walls(page)).toHaveText(["North", "South wall"], SOON);
    expect(await top(), "the drawing waits while the window is open").toBe(at);
    if (does === "chooses a file") {
      await chooser.setFiles(png("Mine.png", 200, 200));
      await expect(status(page)).toHaveText("Unsaved 1", SOON);
    } else {
      // Playwright cannot close its stand-in for the window: the event that the browser then fires.
      await input.dispatchEvent("cancel");
      await expect.poll(top, SOON).not.toBe(at);
      await expect(status(page)).toHaveText("Saved");
    }
    expect(await sentBy(page, changes), "nothing is sent").toBe(sent);
    const stored = (await other.read()).items.find((item) => item.item === "placement").values;
    expect([stored.lat, stored.filename.value]).toEqual([lat, "Ground.png"]);
    await other.dispose();
  });
}

test("A page that cannot work out a colleague's deletion does not say that it was deleted (version 6 story 2.5, E05-REQ-06)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "cannotsay");
  await page.setViewportSize({ width: 1280, height: 800 });
  await chooseWall(page, "North");
  // A made-up fault: the step that works out the new values of the wall North.
  await page.evaluate((id) => {
    const real = Array.prototype.reduce;
    Array.prototype.reduce = function reduce(...given) {
      if (this[0]?.id === id && "before" in this[0]) throw new Error("made up: the change cannot be worked out");
      return real.apply(this, given);
    };
  }, ids.north);
  await other.remove("obstruction", ids.north);
  await expect(page.locator(".connection-banner")).toContainText("This page cannot go on", SOON);
  await expect(walls(page)).toHaveText(["North", "South"]);
  await expect(page.getByText(/North was deleted by/)).toHaveCount(0);
  await other.dispose();
});

test("A note's form set back to what it was and closed shows at once what a colleague changed meanwhile (E04-REQ-25)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "setback");
  await page.setViewportSize({ width: 1280, height: 800 });
  const note = crypto.randomUUID();
  await other.send({ action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder", notes: "", measurements: [], anchor: { kind: "device", deviceId: ids.c1 } } });
  const notes = sidebar(page).locator(".survey-note-list button");
  await expect(notes).toContainText(["Ladder"], SOON);
  await press(notes.filter({ hasText: "Ladder" }));
  await field(inspector(page), "Survey title").fill("Ladders");
  await field(inspector(page), "Survey title").fill("Ladder");
  await other.change("note", note, { title: "Steps" });
  await expect(inspector(page)).toContainText("changed this while you were working on it", SOON);
  // No further check is answered: only the closing of the form can show it.
  await withoutChecks(page);
  await press(inspector(page).getByRole("button", { name: "Close survey note" }));
  await expect(notes).toContainText(["Steps"]);
  await other.dispose();
});

test("A page that fails while it shows a colleague's change sends nothing more, lists each unsaved edit with Copy and says to reload (version 6 story 2.5, E05-REQ-06; INV-3)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "cannotshow");
  const line = "This page cannot go on: a change could not be shown. Copy what is not saved, then reload the page.";
  // A made-up fault, once: the page's count of what it has heard of the wall North, as it is about to show the change.
  await page.evaluate((key) => {
    const real = Map.prototype.set;
    Map.prototype.set = function set(at, value) {
      if (at !== key || typeof value !== "number") return real.call(this, at, value);
      Map.prototype.set = real;
      throw new Error("made up: the change cannot be shown");
    };
  }, `obstruction ${ids.north}`);
  await other.change("obstruction", ids.north, { height: 7 });
  await expect(page.locator(".connection-banner")).toHaveText(line, SOON);

  // What the page did not show is not taken for an edit; an edit made now is listed and not sent.
  await expect(status(page)).toHaveText("Saved");
  await chooseWall(page, "South");
  await setHeight(page, "4");
  await expect(status(page)).toHaveText("Unsaved 1");
  await openList(page);
  await expect(rows(page).locator(".save-reason")).toHaveText([line]);
  await expect(rows(page).getByRole("button", { name: "Copy", exact: true })).toHaveCount(1);
  await expect(list(page).getByRole("button", { name: "Save again" })).toHaveCount(0);
  // Gone and back: a check is made, and nothing goes.
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  await page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project/news", SOON);
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  await expect(page.locator(".connection-banner")).toHaveText(line);
  const held = await other.read();
  expect([ids.north, ids.south].map((id) => held.items.find((item) => item.id === id).values.height)).toEqual([7, 3]);
  await other.dispose();
});
