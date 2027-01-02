import { expect, test } from "@playwright/test";
import { png } from "./drawing-helpers.mjs";
import { POINT, SOON, colleague, openProperties, opened, placement, wall } from "./news-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import {
  answered, changesOf, chooseWall, drawWall, handle, heightShown, holdTimers, openList, rows, sentBy, setRole, status, walls, withoutChecks,
} from "./wall-helpers.mjs";
import { centreOf, clearMap, clickMap, drag, field, inspector, map, mapStill, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// What the page says of a colleague's change where it touches what the person is at (version 6 story 2.4, story 3;
// E04-REQ-29 to 37), against the real built Worker. What stays on the page meanwhile is also in project-news-changes.spec.mjs:
// a half-typed height and a note's form finished, a wall's corner and a camera held and dragged by mouse and finger, two
// fingers, an analysis area being drawn, an alignment applied and a drawing chosen in a file window.

test.describe.configure({ timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const NAME = SECOND.name;
const CHANGED_IN_USE = `${NAME} changed this while you were working on it. Your input is kept. If you save it, it stays on this page as not saved.`;
const DELETED_IN_USE = `${NAME} deleted this while you were working on it. Your input is kept on this page and cannot be saved.`;
const TIME = String.raw`\d{1,2} \p{L}+ \d{4}, \d{2}:\d{2}`;
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
const CHANGED_BY = new RegExp(`^Last changed by ${literal(NAME)}, ${TIME}\\.$`, "u");
const theirLine = (page) => inspector(page).locator(".colleague-line");
const toast = (page) => page.locator(".toast span");
const markers = (page) => page.locator(".physec-device-marker");
const chooseCamera = (page, at = 0) => press(markers(page).nth(at));

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

/** Notes each line a screen reader is told of another's change: what is put into a live region, the short message too. */
const listen = (page) => page.evaluate(() => {
  window.heard = [];
  new MutationObserver((records) => {
    for (const { addedNodes } of records) for (const node of addedNodes) {
      if (!(node instanceof Element)) continue;
      if (node.closest("[role=status]") && /changed this|deleted this|Last changed by|was deleted by/.test(node.textContent)) window.heard.push(node.textContent);
    }
  }).observe(document.body, { childList: true, subtree: true });
});
const heard = (page) => page.evaluate(() => window.heard);

/** A change of the south wall, seen beside the map: what was answered with it has been taken in. */
async function passed(page, other, ids, name) {
  await other.change("obstruction", ids.south, { name });
  await expect(walls(page).filter({ hasText: name })).toHaveCount(1, SOON);
}

test("A camera's name half typed as a colleague moves it: the text stays, a line names the colleague and is told once; the text cleared again, the camera is at its new place; chosen away, nothing is said (E04-REQ-29 to 31, 35; INV-1)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "typed");
  await page.setViewportSize({ width: 1280, height: 800 });
  await clearMap(page);
  await mapStill(page);
  await chooseCamera(page);
  await holdTimers(page, 2000);
  await listen(page);
  const name = field(inspector(page), "Device name");
  await name.click();
  await name.press("End");
  await name.pressSequentially(" north");
  await name.press("ArrowLeft");
  const caret = () => name.evaluate((element) => [element.selectionStart, document.activeElement === element]);
  const [was, at] = [await caret(), await markers(page).first().boundingBox()];
  await other.change("device", ids.c1, { lat: POINT(5).lat });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(name).toHaveValue("Gate north");
  expect([await caret(), (await markers(page).first().boundingBox()).y]).toEqual([was, at.y]);
  await other.change("device", ids.c1, { lat: POINT(6).lat });
  await passed(page, other, ids, "South wall");
  expect(await heard(page), "told once, also for a later change").toHaveLength(1);
  // Given up: the text is as it was.
  await name.fill("Gate");
  await name.blur();
  await expect(theirLine(page)).toHaveText(CHANGED_BY, SOON);
  await expect.poll(async () => (await markers(page).first().boundingBox()).y, SOON).not.toBe(at.y);
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  expect(await heard(page)).toHaveLength(2);
  // Another is chosen, and the first again: nothing is said.
  await chooseCamera(page, 1);
  await expect(theirLine(page)).toHaveCount(0);
  await chooseCamera(page);
  await expect(theirLine(page)).toHaveCount(0);
  await other.dispose();
});

test("At 375 wide, a camera dragged by finger as a colleague moves it: the short message names the colleague; the edit is listed with the name (E04-REQ-29, 30, 34, 35; INV-2)", async ({ page, context, playwright, browserName }, testInfo) => {
  test.skip(browserName !== "chromium", "only Chromium sends a finger's drag");
  const { other, ids, changes } = await opened(page, playwright, testInfo, "finger");
  await page.setViewportSize({ width: 375, height: 812 });
  await clearMap(page);
  await mapStill(page);
  // The coverage card lies over the camera: the map is moved until the camera is above it.
  await drag(page, [340, 600], [0, -130]);
  await mapStill(page);
  await listen(page);
  const at = await centreOf(markers(page).first());
  expect(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest(".leaflet-marker-icon")), at), "the finger is on the camera").toBe(true);
  const cdp = await context.newCDPSession(page);
  const touch = (type, to) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: to ? [{ x: to[0], y: to[1] }] : [] });
  await touch("touchStart", at);
  for (let step = 1; step <= 3; step += 1) await touch("touchMove", [at[0] + 6 * step, at[1] + 6 * step]);
  await other.change("device", ids.c1, { lat: POINT(5).lat });
  await expect(toast(page)).toContainText("changed this while you were working on it", SOON);
  await expect(toast(page)).toContainText(NAME);
  const box = await page.locator(".toast").boundingBox();
  expect(box.x >= 0 && box.x + box.width <= 375, "it fits").toBe(true);
  for (let step = 4; step <= 6; step += 1) await touch("touchMove", [at[0] + 6 * step, at[1] + 6 * step]);
  const dragged = await centreOf(markers(page).first());
  await touch("touchEnd");
  await expect(status(page)).toHaveText("Conflict 1");
  // A drag gives no click, so the map is drawn again a moment after the finger is up: the camera goes where theirs is.
  await expect.poll(() => centreOf(markers(page).first()), "drawn again").not.toEqual(dragged);
  await mapStill(page);
  // The line of the use goes with it, and its message.
  await expect(toast(page).filter({ hasText: "while you were working" })).toHaveCount(0);
  await chooseCamera(page);
  await openProperties(page);
  await expect(inspector(page).locator(".save-reason")).toHaveText([`not saved: ${NAME} changed this.`]);
  await openList(page);
  await expect(rows(page).locator(".save-reason")).toContainText([NAME]);
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  expect((await other.read()).items.find((item) => item.id === ids.c1).values.lat).toBeCloseTo(POINT(5).lat, 9);
  expect((await heard(page)).filter((line) => line.includes("while you were working")), "the line of the use, once").toHaveLength(1);
  await other.dispose();
});

test("A selected camera changed with the focus in its status: the new value at once and no line of use; chosen then, it is sent on the colleague's version and the line goes (E04-REQ-29, 31)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "select");
  await page.setViewportSize({ width: 1280, height: 800 });
  await clearMap(page);
  await chooseCamera(page);
  const select = field(inspector(page), "Installation status");
  await select.focus();
  await other.change("device", ids.c1, { status: "existing" });
  await expect(select).toHaveValue("existing", SOON);
  await expect(theirLine(page)).toHaveText(CHANGED_BY);
  expect(await select.evaluate((element) => document.activeElement === element)).toBe(true);
  await answered(page, () => select.selectOption("proposed"));
  await expect(theirLine(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  await other.dispose();
});

for (const width of [1280, 375]) {
  test(`A wall deleted by a colleague, ${width} wide: selected only, the floor's properties say which and by whom; with its height half typed, the input stays and the line says that it cannot be saved (E04-REQ-30, 32; INV-1)`, async ({ page, playwright }, testInfo) => {
    const { other, ids, changes } = await opened(page, playwright, testInfo, `deleted${width}`);
    await page.setViewportSize({ width, height: 812 });
    await chooseWall(page, "North");
    await openProperties(page);
    // With the focus in the properties it goes to the heading of those shown instead; from elsewhere it does not move.
    const outside = page.getByRole("button", { name: /^Account/ });
    await (width === 1280 ? heightShown(page) : outside).focus();
    await other.remove("obstruction", ids.north);
    await expect(theirLine(page)).toHaveText(`North was deleted by ${NAME}.`, SOON);
    await expect(width === 1280 ? inspector(page).locator("h1") : outside).toBeFocused();
    await expect(inspector(page).getByText("PLAN OVERLAY")).toBeVisible();
    await expect(walls(page)).toHaveText(["South"]);

    await chooseWall(page, "South");
    await openProperties(page);
    await expect(theirLine(page)).toHaveCount(0);
    await holdTimers(page, 2000);
    await heightShown(page).fill("5");
    await other.remove("obstruction", ids.south);
    await expect(theirLine(page)).toHaveText(DELETED_IN_USE, SOON);
    await expect(heightShown(page)).toHaveValue("5");
    const box = await theirLine(page).boundingBox();
    expect(box.x >= 0 && box.x + box.width <= width, "it fits").toBe(true);
    await heightShown(page).press("Enter");
    await expect(status(page)).toHaveText("Conflict 1");
    await expect(theirLine(page)).toHaveCount(0);
    await expect(inspector(page).locator(".save-reason")).toHaveText([`not saved: ${NAME} deleted this.`]);
    await expect(heightShown(page)).toHaveValue("5");
    expect(await sentBy(page, changes), "nothing is sent").toBe(0);
    await other.dispose();
  });
}

test("Given up with nothing edited, what waited is shown and the line goes: a height typed back, a note's form closed, a corner let go unmoved, a shape and a route of points cancelled (E04-REQ-25, 29, 30)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "givenup");
  await page.setViewportSize({ width: 1280, height: 800 });
  const note = crypto.randomUUID();
  await other.send({ action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder", notes: "", measurements: [], anchor: { kind: "device", deviceId: ids.c1 } } });
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Ladder"], SOON);
  await clearMap(page);
  await mapStill(page);
  const nothingWaits = async () => {
    await expect(theirLine(page).filter({ hasText: "while you were working" })).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  };

  await chooseWall(page, "North");
  await holdTimers(page, 2000);
  await heightShown(page).fill("5");
  await other.change("obstruction", ids.north, { height: 7 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await heightShown(page).fill("3");
  await heightShown(page).press("Enter");
  await expect(heightShown(page)).toHaveValue("7", SOON);
  await nothingWaits();

  await press(sidebar(page).locator(".survey-note-list button", { hasText: "Ladder" }));
  await field(inspector(page), "Survey title").fill("My ladder");
  await other.change("note", note, { title: "Their ladder" });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(field(inspector(page), "Survey title")).toHaveValue("My ladder");
  await press(inspector(page).getByRole("button", { name: /^(Close|Cancel)/ }).first());
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Their ladder"], SOON);
  await nothingWaits();

  await chooseWall(page, "North");
  await mapStill(page);
  await page.mouse.move(...await centreOf(handle(page, 1)));
  await page.mouse.down();
  await other.change("obstruction", ids.north, { height: 8 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  // With no check after it: the release itself has the page judge what waited.
  const checks = await withoutChecks(page);
  await page.mouse.up();
  await expect(heightShown(page)).toHaveValue("8");
  await expect(theirLine(page).filter({ hasText: "while you were working" })).toHaveCount(0);
  await checks();
  await nothingWaits();

  // Its shape drawn again, and cancelled.
  await pressIn(inspector(page), "Edit shape");
  await other.change("obstruction", ids.north, { height: 9 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await pressIn(inspector(page), "Cancel");
  await chooseWall(page, "North");
  await expect(heightShown(page)).toHaveValue("9", SOON);
  await nothingWaits();

  // A wall and a route being drawn, as others' items change: every point stays.
  await pressTool(page, "Wall");
  await clickMap(page, [0.3, 0.3], [0.6, 0.35]);
  await other.change("device", ids.c1, { lat: POINT(5).lat });
  await passed(page, other, ids, "South wall");
  await expect(inspector(page)).toContainText("2 points");
  await expect(theirLine(page)).toHaveCount(0);
  await other.dispose();
});

test("A camera's bearing held by its slider, and the drawing dragged by its handle, as a colleague changes each: neither moves, the colleague is named, and let go each is listed (E04-REQ-29, 30; INV-1)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "held");
  await page.setViewportSize({ width: 1280, height: 800 });
  // With its image, so that the drawing has handles.
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  const sent = await sentBy(page, changes);
  await clearMap(page);
  await mapStill(page);
  await chooseCamera(page);
  const slider = inspector(page).locator(".coverage-bearing-slider");
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 4 });
  const bearing = await slider.inputValue();
  await other.change("device", ids.c1, { bearing: 10 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(slider).toHaveValue(bearing);
  await page.mouse.up();
  await expect(status(page)).toHaveText("Conflict 1");
  await expect(slider).toHaveValue(bearing);

  await press(sidebar(page).locator(".plan-row button").first());
  await expect(inspector(page).getByLabel("Rotation")).toHaveValue("0");
  const move = page.getByTitle("Move site plan").first();
  await mapStill(page);
  const [x, y] = await centreOf(move);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 20, { steps: 4 });
  await other.change("placement", ids.floor, { rotation: 30 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(inspector(page).getByLabel("Rotation")).toHaveValue("0");
  await page.mouse.up();
  await expect(status(page)).toHaveText("Conflict 2");
  expect(await sentBy(page, changes), "nothing is sent").toBe(sent);
  const held = await other.read();
  expect([held.items.find((item) => item.id === ids.c1).values.bearing, held.items.find((item) => item.item === "placement").values.rotation]).toEqual([10, 30]);
  await other.dispose();
});

test("A slider pressed and not yet moved is in use: a colleague's value waits, what it is moved to is listed and not sent, and let go unmoved theirs is shown at once; a drawing's opacity alike (E04-REQ-24, 25, 29; INV-1, INV-2)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "grasp");
  await page.setViewportSize({ width: 1280, height: 800 });
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  const sent = await sentBy(page, changes);
  await clearMap(page);
  await mapStill(page);
  const slider = inspector(page).locator(".coverage-bearing-slider");
  /** Presses the thumb of a slider that stands in the middle, so that nothing moves, whatever width a browser gives it. */
  async function grasp(control) {
    await control.scrollIntoViewIfNeeded();
    const [value, box] = [await control.inputValue(), await control.boundingBox()];
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(control, "pressed, not moved").toHaveValue(value);
    return { x, y, value };
  }

  await chooseCamera(page, 1);
  await grasp(slider);
  await other.change("device", ids.c2, { bearing: 30 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(slider).toHaveValue("180");
  // No check brings it again: it is the release that shows it.
  const checksAgain = await withoutChecks(page);
  await page.mouse.up();
  await expect(slider).toHaveValue("30");
  await checksAgain();

  await chooseCamera(page, 0);
  const bearing = await grasp(slider);
  await other.change("device", ids.c1, { bearing: 20 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(slider).toHaveValue("180");
  await page.mouse.move(bearing.x + 6, bearing.y, { steps: 2 });
  const moved = await slider.inputValue();
  expect(moved).not.toBe("180");
  await page.mouse.up();
  await expect(status(page)).toHaveText("Conflict 1");
  await expect(slider).toHaveValue(moved);

  await press(sidebar(page).locator(".plan-row button").first());
  const opacity = page.locator("#opacity");
  await other.change("placement", ids.floor, { opacity: 0.5 });
  await expect(opacity).toHaveValue("50", SOON);
  const fade = await grasp(opacity);
  await other.change("placement", ids.floor, { opacity: 0.2 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(opacity).toHaveValue(fade.value);
  await page.mouse.move(fade.x + 8, fade.y, { steps: 2 });
  await page.mouse.up();
  await expect(status(page)).toHaveText("Conflict 2");
  expect(await sentBy(page, changes), "nothing is sent").toBe(sent);
  const held = await other.read();
  expect([held.items.find((item) => item.id === ids.c1).values.bearing, held.items.find((item) => item.item === "placement").values.opacity]).toEqual([20, 0.2]);
  await other.dispose();
});

test("The drawing: Undo last alignment goes when a colleague moves it and stays otherwise; an alignment begun is told of it, and cancelled, shows theirs (E04-REQ-29, 30, 37; INV-2)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "undo");
  await page.setViewportSize({ width: 1280, height: 800 });
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  await clearMap(page);
  await mapStill(page);
  const onDrawing = (u, v) => page.evaluate(([x, y]) => {
    const [plan, box] = [".physec-plan-image", ".leaflet-container"].map((selector) => document.querySelector(selector).getBoundingClientRect());
    return [(plan.left + plan.width * x - box.left) / box.width, (plan.top + plan.height * y - box.top) / box.height];
  }, [u, v]);
  const align = async () => {
    await pressIn(inspector(page), "Two-point alignment");
    await mapStill(page);
    await clickMap(page, await onDrawing(0.3, 0.4));
    await mapStill(page);
    await clickMap(page, await onDrawing(0.7, 0.6));
    await pressIn(inspector(page), "Match building");
    await clickMap(page, [0.4, 0.4], [0.62, 0.5]);
  };
  await align();
  await answered(page, () => pressIn(inspector(page), "Apply alignment"));
  const undo = inspector(page).getByRole("button", { name: "Undo last alignment" });
  await expect(undo).toBeVisible();
  await passed(page, other, ids, "South wall");
  await expect(undo, "another item's change leaves it").toBeVisible();
  const placed = async (values) => {
    const { id, version } = (await other.read()).items.find((item) => item.item === "placement");
    await other.send({ action: "change", item: "placement", id, version, values });
  };
  // Also while their move waits for a text typed in a field of the drawing.
  await holdTimers(page, 2000);
  const width = inspector(page).getByLabel("Width");
  const was = await width.inputValue();
  await width.fill("80");
  await placed({ rotation: 6 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(undo).toHaveCount(0);
  await width.fill(was);
  await width.press("Enter");
  await expect(inspector(page).getByLabel("Rotation")).toHaveValue("6", SOON);
  await align();
  await answered(page, () => pressIn(inspector(page), "Apply alignment"));
  await expect(undo).toBeVisible();
  await placed({ rotation: 12 });
  await expect(undo).toHaveCount(0, SOON);
  await expect(theirLine(page)).toHaveText(CHANGED_BY);

  await pressIn(inspector(page), "Two-point alignment");
  await mapStill(page);
  await clickMap(page, await onDrawing(0.3, 0.4));
  await placed({ rotation: 24 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await expect(inspector(page)).toContainText("Mark two plan corners");
  await pressIn(inspector(page), "Cancel");
  await expect(inspector(page).getByLabel("Rotation")).toHaveValue("24", SOON);
  await expect(theirLine(page)).toHaveText(CHANGED_BY);
  await expect(undo).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  await other.dispose();
});

test("A width that a colleague changes by less than it shows: the same text typed again is sent on their version (E04-REQ-36)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes } = await opened(page, playwright, testInfo, "width");
  await page.setViewportSize({ width: 1280, height: 800 });
  await other.send({ action: "add", item: "placement", id: ids.floor, floorId: ids.floor, values: placement() });
  const width = inspector(page).getByLabel("Width");
  await expect(width).toHaveValue("70", SOON);
  const stored = async () => (await other.read()).items.find((item) => item.item === "placement");
  // Sent by the field's own two seconds, so that it keeps the focus and the text that it sent.
  await answered(page, () => width.fill("45.72"));
  const { version } = await stored();
  await other.send({ action: "change", item: "placement", id: ids.floor, version, values: { width: 45.721 } });
  await passed(page, other, ids, "South wall");
  await expect(width, "the field holds what it sent still").toHaveValue("45.72");
  await expect(width).toBeFocused();
  const sent = await sentBy(page, changes);
  // The last digit taken off and typed again, sent by Enter and not by the two seconds between the two keys.
  await holdTimers(page, 2000);
  await width.press("End");
  await width.press("Backspace");
  await width.pressSequentially("2");
  await answered(page, () => width.press("Enter"));
  expect(await sentBy(page, changes)).toBe(sent + 1);
  expect((await stored()).values.width).toBe(45.72);
  await expect(status(page)).toHaveText("Saved");

  // A change that the field shows: a step there and back is no edit, so the exact value is not written over.
  const latitude = inspector(page).getByLabel("Latitude");
  const moved = await stored();
  await other.send({ action: "change", item: "placement", id: ids.floor, version: moved.version, values: { lat: 41.8912344 } });
  await expect(latitude).toHaveValue("41.89123", SOON);
  const before = await sentBy(page, changes);
  await latitude.press("ArrowUp");
  await latitude.press("ArrowDown");
  await expect(latitude).toHaveValue("41.89123");
  await latitude.press("Enter");
  expect(await sentBy(page, changes), "nothing is sent").toBe(before);
  expect((await stored()).values.lat).toBe(41.8912344);
  await expect(status(page)).toHaveText("Saved");
  await other.dispose();
});

test("With the panel closed at 375 wide, a window open and My account open, a change of the selected item is told once, where it is heard (E04-REQ-31, 35)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "places");
  await page.setViewportSize({ width: 375, height: 812 });
  await chooseWall(page, "North");
  await clearMap(page);
  await listen(page);
  await other.change("obstruction", ids.north, { height: 5 });
  await expect(toast(page)).toContainText(`North: Last changed by ${NAME}`, SOON);
  await openProperties(page);
  await expect(theirLine(page)).toHaveText(CHANGED_BY);
  await clearMap(page);
  expect(await heard(page)).toHaveLength(1);

  // In a window of the page's: the short message is in it.
  await page.setViewportSize({ width: 1280, height: 800 });
  await chooseWall(page, "South");
  await press(page.getByRole("button", { name: "Import site plan" }));
  await other.change("obstruction", ids.south, { height: 6 });
  await expect(page.locator("dialog.modal .toast")).toContainText(`South: Last changed by ${NAME}`, SOON);
  await page.keyboard.press("Escape");

  await chooseWall(page, "North");
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("button", { name: "My account" }).click();
  const account = page.getByRole("dialog", { name: "My account" });
  await expect(account).toBeVisible();
  await other.change("obstruction", ids.north, { height: 7 });
  await expect(account).toContainText(`North: Last changed by ${NAME}`, SOON);
  expect(await heard(page)).toHaveLength(3);
  await other.dispose();
});

test("An edit refused before the check has come says someone else, then the name; a change from the person's own other window says so (E04-REQ-33, 34)", async ({ page, playwright }, testInfo) => {
  const { other, ids, origin, project, member } = await opened(page, playwright, testInfo, "names");
  await page.setViewportSize({ width: 1280, height: 800 });
  await chooseWall(page, "North");
  await page.evaluate(() => {
    window.told = [];
    new MutationObserver((records) => {
      for (const { addedNodes } of records) for (const node of addedNodes) {
        if (node instanceof Element && node.closest("[role=status]") && node.textContent.includes("not saved:")) window.told.push(node.textContent);
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  const reasonsTold = () => page.evaluate(() => window.told);
  const checks = await withoutChecks(page);
  await other.change("obstruction", ids.north, { height: 7 });
  await heightShown(page).fill("5");
  await answeredRefused(page, () => heightShown(page).press("Enter"));
  const reason = inspector(page).locator(".save-reason");
  await expect(reason).toHaveText(["not saved: someone else changed this."]);
  await checks();
  await expect(reason).toHaveText([`not saved: ${NAME} changed this.`], SOON);
  await expect(heightShown(page)).toHaveValue("5");
  expect(await reasonsTold(), "the reason was told before the name came, and is not told again").toHaveLength(1);

  const window_ = await colleague(playwright, origin, project, member);
  await chooseWall(page, "South");
  await window_.change("obstruction", ids.south, { height: 8 });
  await expect(theirLine(page)).toContainText("Last changed by you, in another window,", SOON);
  await window_.dispose();
  await other.dispose();
});

test("Made a Viewer while a change waits for a typed height: the text is kept and listed, and nothing is sent (E04-REQ-29, 30; INV-1)", async ({ page, playwright }, testInfo) => {
  const { other, ids, changes, origin, project, member } = await opened(page, playwright, testInfo, "viewer");
  await page.setViewportSize({ width: 1280, height: 800 });
  await chooseWall(page, "North");
  await holdTimers(page, 2000);
  await heightShown(page).fill("5");
  await other.change("obstruction", ids.north, { height: 7 });
  await expect(theirLine(page)).toHaveText(CHANGED_IN_USE, SOON);
  await setRole(playwright, origin, project, member, "viewer");
  await expect(heightShown(page), "view only").toHaveCount(0, SOON);
  await expect(status(page)).toHaveText("Unsaved 1");
  await openList(page);
  await expect(rows(page)).toContainText(["not saved: access changed"]);
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  await other.dispose();
});

test("Another floor's drawing and analysis settings are not in use here: a colleague changes them while this floor's drawing and area are held, and nothing is said; nor is this floor's drawing while its area is drawn (E04-REQ-24, 30; INV-5)", async ({ page, playwright }, testInfo) => {
  const { other, ids } = await opened(page, playwright, testInfo, "floors");
  await page.setViewportSize({ width: 1280, height: 800 });
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  const upper = crypto.randomUUID();
  const area = { points: [POINT(1), { ...POINT(1), lng: -87.636 }, POINT(4)] };
  await other.send(
    { action: "add", item: "floor", id: upper, buildingId: ids.building, name: "Upper" },
    { action: "add", item: "placement", id: upper, floorId: upper, values: placement() },
    { action: "add", item: "analysis", id: upper, floorId: upper, values: { area: null, targetHeight: 1 } },
    { action: "add", item: "analysis", id: ids.floor, floorId: ids.floor, values: { area, targetHeight: 0 } },
  );
  await passed(page, other, ids, "South wall");
  await clearMap(page);
  await mapStill(page);
  await listen(page);
  const theirsChange = async (turn) => {
    for (const [item, values] of [["placement", { rotation: turn }], ["analysis", { targetHeight: turn / 10 }]]) {
      const { version } = (await other.read()).items.find((one) => one.item === item && one.id === upper);
      await other.send({ action: "change", item, id: upper, version, values });
    }
    await passed(page, other, ids, `South ${turn}`);
  };
  const hold = async (marker) => {
    await mapStill(page);
    const [x, y] = await centreOf(marker);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 20, y + 15, { steps: 4 });
  };

  await press(sidebar(page).locator(".plan-row button").first());
  await hold(page.getByTitle("Move site plan").first());
  await theirsChange(20);
  expect(await heard(page), "the drawing held").toEqual([]);
  await answered(page, () => page.mouse.up());

  await pressTool(page, "Coverage");
  await pressIn(inspector(page), "Edit boundary");
  await hold(page.locator(".physec-coverage-area-handle").first());
  await theirsChange(30);
  expect(await heard(page), "the area's corner held").toEqual([]);
  await answered(page, () => page.mouse.up());

  // In use is by kind: an area being drawn does not hold the drawing of its floor.
  await pressTool(page, "Coverage");
  await pressIn(inspector(page), "Redraw area");
  await clickMap(page, [0.3, 0.3], [0.6, 0.35]);
  const { version } = (await other.read()).items.find((one) => one.item === "placement" && one.id === ids.floor);
  await other.send({ action: "change", item: "placement", id: ids.floor, version, values: { rotation: 40 } });
  await passed(page, other, ids, "South again");
  expect(await heard(page), "the area being drawn").toEqual([]);
  await expect(status(page)).toHaveText("Saved");
  await other.dispose();
});

test("A retention and a camera's bitrate being typed in the Capacity window as a colleague changes each: the line stands beside the one in question for as long as the news waits (E04-REQ-30)", async ({ page, playwright }, testInfo) => {
  const { other, ids, project, changes } = await opened(page, playwright, testInfo, "capacity");
  await page.setViewportSize({ width: 1280, height: 800 });
  await press(page.getByRole("button", { name: "Capacity", exact: true }));
  const window_ = page.getByRole("dialog", { name: "Capacity planning" });
  const lineIn = (place) => window_.locator(place).locator(".colleague-line");
  await holdTimers(page, 2000);

  const retention = window_.getByLabel("Retention days");
  const was = await retention.inputValue();
  await retention.fill("45");
  await other.send({ action: "add", item: "capacity", id: project.id, values: { retentionDays: 60 } });
  await expect(lineIn(".capacity-controls")).toHaveText(CHANGED_IN_USE, SOON);
  // The short message goes; the line stays, as the news waits still.
  await expect(window_.locator(".toast")).toHaveCount(0, SOON);
  await expect(lineIn(".capacity-controls")).toHaveText(CHANGED_IN_USE);
  await expect(window_.locator(".colleague-line")).toHaveCount(1);
  await retention.fill(was);
  await retention.press("Enter");
  await expect(retention).toHaveValue("60", SOON);
  await expect(window_.locator(".colleague-line")).toHaveCount(0);

  await window_.getByLabel("C-01 stream bitrate").fill("9");
  await other.change("device", ids.c1, { bitrateMbps: 8 });
  await expect(window_.locator("tr", { hasText: "Gate" }).locator(".colleague-line")).toHaveText(CHANGED_IN_USE, SOON);
  await expect(window_.locator(".colleague-line")).toHaveCount(1);
  expect(await sentBy(page, changes), "nothing is sent").toBe(0);
  await other.dispose();
});

test("A new wall removed while its addition had no answer arrives after all: it is back, and the page says so (E04-REQ-23)", async ({ page, playwright }, testInfo) => {
  const { origin, other, ids, changes } = await opened(page, playwright, testInfo, "late");
  await page.setViewportSize({ width: 1280, height: 800 });
  await clearMap(page);
  await mapStill(page);
  await holdTimers(page, 4500);
  changes.hold = true;
  await drawWall(page, [0.3, 0.3], [0.6, 0.35]);
  await expect.poll(() => changes.held.length).toBe(1);
  // The first sending never answers; the next is refused as the floor is full, so that the removal has nothing to send.
  await changes.held[0]((route) => route.abort());
  await expect.poll(() => changes.held.length, SOON).toBe(2);
  await changes.held[1]({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "item_limit", message: "Full." } }) });
  await expect(inspector(page).locator(".save-reason")).toHaveCount(1);
  await pressIn(inspector(page), "Remove wall");
  await expect(walls(page)).toHaveText(["North", "South"]);
  await expect(status(page)).toHaveText("Saved");
  // The first sending reaches the server after all.
  const reply = await page.request.post(`${origin}/api/v1/project/change`, { headers: { origin, "x-site-survey-design": "1" }, data: changes.sent[0] });
  expect(reply.status(), "the late addition is saved").toBe(200);
  await expect(walls(page)).toHaveCount(3, SOON);
  await expect(toast(page)).toContainText("was saved after all and is shown again.");
  await expect(status(page)).toHaveText("Saved");
  await other.dispose();
});

/** Makes an edit that the store refuses, and waits for that answer. */
async function answeredRefused(page, edit) {
  const [reply] = await Promise.all([page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project/change"), edit()]);
  expect(reply.status(), "refused").toBe(409);
}
