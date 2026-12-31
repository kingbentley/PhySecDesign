import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { refusalBody, REFUSALS } from "../shared/refusal.ts";
import { signInServers } from "./playwright.config.mjs";
import { buildings, openWithoutServer, person, setUpSecondServer, showBuildings, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  answered, changesOf, expectAccessible, heading, heldRepeats, holdTimers, markOf, open, openList, openedBy, rows,
  sentBy, setRole, status, stopClock, store, told, withoutChecks,
} from "./wall-helpers.mjs";
import { GOOGLE_STAND_IN, centreOf, clearMap, clickMap, drag, field, freePlace, inspector, map, mapStill, press, pressIn, pressTool, readAgain, sidebar } from "./workspace-helpers.mjs";

// The devices of a shared project (story 2.2; E01-REQ-32, 33, 35, 36, 41, 59 and 60): every value is saved by itself, the
// store gives each its label, and until it has, the label on the page is a guess that says so.

test.describe.configure({ mode: "serial", timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const SPEC = "projectdevices";
const markers = (page) => page.locator(".physec-device-marker");
const openWindow = (page) => page.locator("dialog.modal[open]");
const nav = (page, name) => page.getByRole("navigation", { name: "Project workflow", includeHidden: true }).getByRole("button", { name, exact: true, includeHidden: true });
const removeButton = (page) => inspector(page).getByRole("button", { name: /^Remove device/, includeHidden: true });
const devicesIn = async (playwright, origin, project) => (await store(playwright, origin, project)).filter((item) => item.item === "device");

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
async function place(page, at) {
  await pressTool(page, "Camera");
  await clickMap(page, at);
}
async function placeSwitch(page, at) {
  await press(nav(page, "Equipment"));
  await press(openWindow(page).getByRole("button", { name: "Place 8-port PoE switch" }));
  await clickMap(page, at);
}
/** Chooses a device by its marker. */
async function choose(page, label) {
  await press(markers(page).filter({ hasText: new RegExp(`^${label}$`) }));
  await openProperties(page);
  await expect(heading(page)).toHaveText(label);
}
/** A change that adds a camera, as someone else would send it. */
const addCamera = (floor, more = {}) => ({ buildings, floors }) => ({
  action: "add", item: "device", id: crypto.randomUUID(), floorId: floor ?? floors[0].id,
  values: {
    type: "camera", name: "Dome", lat: 41.8898, lng: -87.6366, bearing: 180, height: 3.2, range: 28, catalogId: "camera-dome-4mp",
    model: "Generic", mounting: "Ceiling", requirement: "", notes: "", status: "proposed", sensorWidth: 6.4, aspectRatio: 16 / 9, tilt: 25,
    targetHeight: 0, imageWidth: 2688, lens: 4, fov: (2 * Math.atan(6.4 / 8) * 180) / Math.PI, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100, ...more,
  },
});

/** Watches the page for two devices showing one number, and keeps every short message it shows. */
const watchNumbers = (page) => page.evaluate(() => {
  window.twice = [];
  window.messages = [];
  const read = () => {
    const numbers = [...document.querySelectorAll(".physec-device-marker")].map((marker) => marker.textContent.split(" ")[0]);
    window.twice.push(...numbers.filter((number, at) => numbers.indexOf(number) !== at));
    for (const said of document.querySelectorAll(".toast, .sr-only[role=status], .sr-only:not([role]) > span")) window.messages.push(said.textContent);
  };
  new MutationObserver(read).observe(document.body, { subtree: true, childList: true, characterData: true });
});

test("Two members who each place a camera at once get C-01 and C-02, and after a reload both see each where it was placed (E01-REQ-32, 33)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "both", SPEC);
  const second = await person(playwright, origin, { email: emailFor("bothtwo", testInfo, SPEC), name: "Walls bothtwo", projects: [{ projectId: project.id, role: "editor" }] });
  const context = await browser.newContext();
  try {
    await stayLocal(context);
    await signInThroughApi(context, origin, second);
    const other = await context.newPage();
    await open(other, origin, project);
    const [mine, theirs] = [await changesOf(page), await changesOf(other)];
    mine.hold = theirs.hold = true;
    await place(page, [0.35, 0.4]);
    await place(other, [0.65, 0.6]);
    await expect.poll(() => [mine.held.length, theirs.held.length]).toEqual([1, 1]);
    await Promise.all([mine.held[0](), theirs.held[0]()]);
    await expect(status(page)).toHaveText("Saved");
    await expect(status(other)).toHaveText("Saved");
    const held = await devicesIn(playwright, origin, project);
    expect(held.map(({ values }) => values.label).sort()).toEqual(["C-01", "C-02"]);
    for (const each of [page, other]) {
      await each.reload();
      await expect(markers(each)).toHaveCount(2);
      await expect(markers(each)).toContainText(["C-0", "C-0"]);
    }
    const at = new Map(held.map(({ values }) => [values.label, values]));
    const [first, last] = [at.get(await mineLabel(mine)), at.get(await mineLabel(theirs))];
    expect(first.lng, "each where it was placed: mine west of theirs").toBeLessThan(last.lng);
    function mineLabel(changes) {
      return held.find(({ id }) => id === changes.sent[0].changes[0].id).values.label;
    }
  } finally {
    await context.close();
  }
});

test("A number is marked as provisional until the server answers, gives way to a number the server gave, never shows twice, and no message names it (E01-REQ-33, 59)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "guess", SPEC);
  const changes = await changesOf(page);
  await watchNumbers(page);
  changes.hold = true;
  await place(page, [0.35, 0.4]);
  await place(page, [0.65, 0.6]);
  await expect(markers(page)).toHaveText(["C-01 · provisional", "C-02 · provisional"]);
  await expect(heading(page)).toHaveText("C-02 · provisional");
  expect(await markers(page).last().getAttribute("title")).toMatch(/^C-02 · provisional — /);
  // Another member places one meanwhile: it is C-01, as nothing of this page has reached the server.
  // A check would bring the other member's camera to the page (version 6 story 2.4).
  await withoutChecks(page);
  await store(playwright, origin, project, addCamera());
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held[0]();
  await expect(markers(page)).toHaveText(["C-02", "C-03 · provisional"]);
  await expect(heading(page), "the chosen camera stays chosen").toHaveText("C-03 · provisional");
  await expect(status(page)).toHaveText("Saving 1");
  await expect.poll(() => changes.held.length).toBe(2);
  // The map stays where the person put it as an answer comes in.
  await openProperties(page);
  const before = await centreOf(markers(page).first());
  await changes.held[1]();
  await expect(markers(page)).toHaveText(["C-02", "C-03"]);
  await expect(heading(page)).toHaveText("C-03");
  await expect(markOf(page)).toHaveText("Saved");
  expect(await centreOf(markers(page).first())).toEqual(before);
  expect(await page.evaluate(() => window.twice)).toEqual([]);
  const messages = await page.evaluate(() => window.messages);
  expect(messages.some((message) => message.includes("Camera placed on Ground floor."))).toBe(true);
  expect(messages.filter((message) => /C-\d/.test(message))).toEqual([]);
  expect((await devicesIn(playwright, origin, project)).map(({ values }) => values.label)).toEqual(["C-01", "C-02", "C-03"]);
});

test("While a camera's number is provisional neither the project file nor the report is made, with the line that names it; then both are (E01-REQ-60)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "files", SPEC);
  const changes = await changesOf(page);
  changes.hold = true;
  await place(page, [0.4, 0.4]);
  await press(page.getByRole("button", { name: "Export", exact: true, includeHidden: true }));
  const line = "C-01 · provisional has no final number yet. Export again once it is saved or removed.";
  await expect(openWindow(page).locator(".report-error")).toHaveText(line);
  await expect(openWindow(page).getByRole("button", { name: /Preview PDF/ })).toBeDisabled();
  await expect(openWindow(page).getByRole("button", { name: /Download editable project/ })).toBeDisabled();
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held[0]();
  await expect(openWindow(page).locator(".report-error")).toHaveCount(0);
  await openWindow(page).getByRole("button", { name: /Preview PDF/ }).click();
  await expect(openWindow(page).getByRole("button", { name: /Download PDF/ })).toBeVisible();
  const downloading = page.waitForEvent("download");
  await openWindow(page).getByRole("button", { name: /Download editable project/ }).click();
  const { floors: [floor] } = JSON.parse(await readFile(await (await downloading).path(), "utf8"));
  expect(floor.devices.map(({ id }) => id)).toEqual(["C-01"]);
});

test("A camera whose addition was refused can be removed, and nothing is sent; one without an answer cannot until it is known; a saved one is not offered removal (E01-REQ-36, 58)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "remove", SPEC);
  const changes = await changesOf(page);
  const repeats = await heldRepeats(page);
  changes.hold = true;
  await place(page, [0.4, 0.4]);
  await openProperties(page);
  await expect.poll(() => changes.held.length).toBe(1);
  await expect(removeButton(page), "on its way").toHaveCount(0);
  await changes.held[0]((route) => route.abort());
  await expect(markOf(page)).toHaveText("Unsaved");
  await expect(removeButton(page), "without an answer").toHaveCount(0);
  changes.hold = false;
  await repeats.run();
  await expect(markOf(page)).toHaveText("Saved");
  await expect(removeButton(page), "saved").toHaveCount(0);
  changes.hold = true;
  await place(page, [0.65, 0.6]);
  await openProperties(page);
  await expect.poll(() => changes.held.length).toBe(2);
  await changes.held[1]({ status: REFUSALS.item_limit.status, contentType: "application/json", body: JSON.stringify(refusalBody("item_limit", { message: "A floor holds at most 5000 devices. Nothing was changed." })) });
  await expect(heading(page)).toHaveText("C-02 · provisional");
  await expect(inspector(page).locator(".save-reason")).toHaveText("not saved: this floor already has 5000 devices, the most it can hold.");
  await expectAccessible(page, ".device-inspector-header .save-reason");
  const sent = changes.sent.length;
  await removeButton(page).evaluate((button) => button.click());
  await expect(markers(page)).toHaveText(["C-01"]);
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(sent);
});

test("Each number and text of a camera and a switch counts while it is typed, is sent once when its field is left, and waits while it is not valid (E01-REQ-02, 20, 62 to 64)", async ({ page, playwright }, testInfo) => {
  await page.clock.install({ time: Date.now() });
  await openedBy(page, playwright, testInfo, "typed", SPEC);
  const changes = await changesOf(page);
  await placeSwitch(page, [0.65, 0.6]);
  await answered(page, () => place(page, [0.35, 0.4]));
  await expect(status(page)).toHaveText("Saved");
  await openProperties(page);
  await stopClock(page);
  const input = (name) => inspector(page).locator(`[aria-label="${name}"]`);
  const unfold = async () => inspector(page).locator("details").evaluateAll((all) => all.forEach((one) => { one.open = true; }));
  await press(inspector(page).getByRole("group", { name: "Coverage overlay", includeHidden: true }).getByRole("button", { name: "DORI", includeHidden: true }));

  /** Types `good`, which is sent when the field is left, then `bad`, which is neither sent nor corrected before that. */
  async function typed(box, good, bad, shown = good) {
    await unfold();
    const sent = changes.sent.length;
    await box.fill(good);
    await expect(status(page), `typing ${good}`).toHaveText("Unsaved 1");
    expect(await sentBy(page, changes)).toBe(sent);
    // Sent after two seconds without typing, with the field still in use and its text as typed.
    await answered(page, () => page.clock.runFor(2100));
    await expect(status(page)).toHaveText("Saved");
    await expect(box).toHaveValue(good);
    await expect(box).toBeFocused();
    await box.blur();
    await expect(box).toHaveValue(shown);
    expect(await sentBy(page, changes)).toBe(sent + 1);
    if (bad === null) return;
    await box.fill(bad);
    await page.clock.runFor(5000);
    await expect(box, "not corrected while in use").toHaveValue(bad);
    await expect(status(page)).toHaveText("Unsaved 1");
    await box.blur();
    await expect(box).toHaveValue(shown);
    await expect(status(page)).toHaveText("Saved");
    // Enter leaves a number field: what is not valid is dealt with then, and nothing of it is sent.
    await box.fill(bad);
    await box.press("Enter");
    await expect(box).toHaveValue(shown);
    await expect(status(page)).toHaveText("Saved");
    expect(await sentBy(page, changes)).toBe(sent + 1);
  }
  await typed(input("Horizontal stream resolution"), "1920", "7");
  await typed(input("Lens focal length"), "6", "900");
  await typed(input("Horizontal FOV"), "90", "200");
  await typed(input("Mounting height"), "4", "60");
  await typed(input("Tilt downward"), "30", "-1");
  await typed(input("Target plane height"), "1", "9");
  await typed(input("Analysis distance"), "30", "0");
  await typed(input("Aim / bearing"), "45", "400");
  await typed(input("Sensor width"), "7", "99");
  /** A value that would change another with it waits until the field is left. */
  async function waits(box, value, names) {
    await unfold();
    const sent = changes.sent.length;
    await box.fill(value);
    await page.clock.runFor(5000);
    expect(await sentBy(page, changes), `${value} waits`).toBe(sent);
    await answered(page, () => box.blur());
    expect(Object.keys(changes.sent.at(-1).changes[0].values)).toEqual(expect.arrayContaining(names));
    await expect(status(page)).toHaveText("Saved");
  }
  await waits(input("Mounting height"), "0.9", ["height", "targetHeight"]);
  // A short lens that fits the sensor there is, and not the widest one.
  await typed(input("Lens focal length"), "2", "900");
  await waits(input("Sensor width"), "36", ["sensorWidth", "lens"]);
  await press(field(inspector(page), "Camera aspect ratio"));
  await answered(page, () => field(inspector(page), "Camera aspect ratio").selectOption("4:3"));
  await unfold();
  await field(inspector(page), "Camera aspect ratio").selectOption("custom");
  await typed(input("Width / height ratio"), "1.5", "9");
  await typed(input("C-01 stream bitrate"), "6", "300");
  await typed(input("C-01 recording time"), "50", "101");
  await typed(input("C-01 PoE allocation"), "12", "101");
  for (const [name, text] of [["Device name", "Lobby door"], ["Model / specification", "Model 9"], ["Mounting / installation", "Pole"]]) await typed(field(inspector(page), name), text, null);
  await typed(inspector(page).getByPlaceholder("What should this device protect?"), "The door", null);
  await typed(field(inspector(page), "Installation notes"), "One\nTwo", null);

  // A field that goes away with a valid value sends it: here as the switch is chosen.
  await field(inspector(page), "Device name").fill("Front door");
  await answered(page, () => press(markers(page).filter({ hasText: /^SW-01$/ })));
  await openProperties(page);
  await expect(heading(page)).toHaveText("SW-01");
  await typed(input("SW-01 copper ports"), "16", "200");
  await typed(input("SW-01 PoE ports"), "4", "20");
  await typed(input("SW-01 total PoE budget"), "120", "6000");
  await typed(input("SW-01 max PoE per port"), "20", "101");
  // Fewer copper ports than there are powered ones lower both, so the value waits until the field is left.
  await unfold();
  const sent = changes.sent.length;
  await input("SW-01 copper ports").fill("2");
  await page.clock.runFor(5000);
  expect(await sentBy(page, changes)).toBe(sent);
  await answered(page, () => input("SW-01 copper ports").blur());
  expect(changes.sent.at(-1).changes[0].values).toEqual({ copperPorts: 2, poePorts: 2 });
  await expect(status(page)).toHaveText("Saved");
  // The mark beside the label, which this story adds; the check needs the page's timers. The properties' own colours and
  // headings are the prototype's.
  await page.clock.resume();
  await expectAccessible(page, ".device-inspector-header .save-state");
});

test("A drag, an aim, the slider by pointer and by keys, a lens, a status and a note are one operation each, the lens with its angle; a second member sees them after a reload (E01-REQ-01, 03, 05, 07, 35)", async ({ browser, page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "drags with a mouse");
  await page.clock.install({ time: Date.now() });
  const { origin, project } = await openedBy(page, playwright, testInfo, "one", SPEC);
  const changes = await changesOf(page);
  await answered(page, () => place(page, [0.4, 0.45]));
  const id = changes.sent[0].changes[0].id;
  await stopClock(page);
  const operations = async (edit, ...values) => {
    const sent = changes.sent.length;
    await answered(page, edit);
    await expect(status(page)).toHaveText("Saved");
    expect(await sentBy(page, changes)).toBe(sent + 1);
    expect(Object.keys(changes.sent.at(-1).changes[0].values).sort()).toEqual(values.sort());
  };
  const marker = markers(page).first();
  await operations(async () => drag(page, await centreOf(marker), [60, 40]), "lat", "lng");
  await page.clock.runFor(1000);
  const aim = page.locator(".leaflet-marker-icon[title='Drag to aim camera']");
  await operations(async () => drag(page, await centreOf(aim), [-90, -60]), "bearing");
  const slider = inspector(page).locator(".coverage-bearing-slider");
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
  const sent = changes.sent.length;
  await page.mouse.down();
  // Let go outside the slider.
  await page.mouse.move(box.x + box.width + 40, box.y - 30, { steps: 5 });
  await page.clock.runFor(5000);
  await expect(field(inspector(page), "Aim / bearing"), "where the slider is, shown at once").toHaveValue("360");
  expect(await sentBy(page, changes), "nothing while it is held").toBe(sent);
  await operations(() => page.mouse.up(), "bearing");
  await slider.focus();
  for (let n = 0; n < 3; n += 1) await slider.press("ArrowLeft");
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await sentBy(page, changes)).toBe(sent + 1);
  await operations(() => page.clock.runFor(2100), "bearing");
  const lens = field(inspector(page), "Lens focal length");
  await lens.fill("8");
  await operations(() => lens.press("Enter"), "fov", "lens");
  await operations(() => field(inspector(page), "Installation status").selectOption("existing"), "status");
  const notes = field(inspector(page), "Installation notes");
  await notes.fill("First\nSecond\nThird");
  await operations(() => notes.blur(), "notes");

  await page.clock.resume();
  const second = await person(playwright, origin, { email: emailFor("onetwo", testInfo, SPEC), name: "Walls onetwo", projects: [{ projectId: project.id, role: "editor" }] });
  const context = await browser.newContext();
  try {
    await stayLocal(context);
    await signInThroughApi(context, origin, second);
    const other = await context.newPage();
    await open(other, origin, project);
    await choose(other, "C-01");
    await expect(field(inspector(other), "Installation notes")).toHaveValue("First\nSecond\nThird");
    await expect(field(inspector(other), "Installation status")).toHaveValue("existing");
    await expect(field(inspector(other), "Lens focal length")).toHaveValue("8");
  } finally {
    await context.close();
  }
  const [held] = await devicesIn(playwright, origin, project);
  expect([held.id, held.values.notes.value, held.values.lens]).toEqual([id, "First\nSecond\nThird", 8]);
});

test.describe("by a finger", () => {
  test.use({ hasTouch: true });
  test("A camera moved by a touch drag alone, the session ended, keeps the page under the dialog, and the move is saved after signing in again (story 1.6; E01-REQ-30)", async ({ page, context, playwright }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "touches are sent through Chromium's protocol");
    const { origin, project, member } = await openedBy(page, playwright, testInfo, "finger", SPEC);
    const [before] = (await store(playwright, origin, project, addCamera())).filter((item) => item.item === "device");
    // Opened afresh, and nothing typed or pressed on it: only the drag says that the person did something.
    await page.reload();
    const marker = markers(page).first();
    await expect(marker).toBeVisible();
    await mapStill(page);
    // A check would tell the page first (version 6 story 2.4), and its dialog would lie over the camera.
    const checksThrough = await withoutChecks(page);
    await context.clearCookies();
    const [x, y] = await centreOf(marker);
    const cdp = await context.newCDPSession(page);
    const touch = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
    await touch("touchStart", [x, y]);
    for (let step = 1; step <= 6; step += 1) await touch("touchMove", [x + step * 10, y + step * 7]);
    await touch("touchEnd");
    const dialog = page.getByRole("dialog", { name: "Your session has ended" });
    await expect(dialog).toBeVisible();
    await checksThrough();
    await dialog.getByLabel("Email").fill(member.email);
    await dialog.getByLabel("Password").fill(member.password);
    await dialog.getByRole("button", { name: "Sign in" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    const [held] = await devicesIn(playwright, origin, project);
    expect(held.values.lng, "moved east, and saved").toBeGreaterThan(before.values.lng);
    expect(held.values.lat, "moved south").toBeLessThan(before.values.lat);
  });
});

test("The map opens at a floor's devices, also when floors are switched, and a device on another floor is reached from the list (E01-REQ-22, 41)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "far", SPEC);
  const level = crypto.randomUUID();
  await store(playwright, origin, project, ({ buildings: [building] }) => ({ action: "add", item: "floor", id: level, buildingId: building.id, name: "Level 2" }));
  await store(playwright, origin, project, addCamera(undefined, { lat: 41.99, lng: -87.7 }));
  await store(playwright, origin, project, addCamera(level, { lat: 40.5, lng: -74.2 }));
  await open(page, origin, project);
  const inSight = async (label) => {
    await expect(markers(page)).toHaveText([label]);
    await expect.poll(async () => {
      const [x, y] = await centreOf(markers(page).first());
      const box = await map(page).boundingBox();
      return x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height;
    }, label).toBe(true);
  };
  await inSight("C-01");
  await press(page.locator(".floor-select", { hasText: "Level 2" }));
  await inSight("C-02");
  await press(page.locator(".floor-select", { hasText: "Ground floor" }));
  await inSight("C-01");

  // A change that was made from an old version is not sent over someone else's (INV-2 to 4).
  await choose(page, "C-01");
  // The project's items are listed floor by floor, in the order of the floors' identifiers.
  const first = ({ values }) => values.label === "C-01";
  // A check would tell the page of the change before the edit is made (version 6 story 2.4), so none is answered.
  await withoutChecks(page);
  await store(playwright, origin, project, ({ items }) => { const { id, version } = items.find(first); return { action: "change", item: "device", id, version, values: { bearing: 10 } }; });
  await field(inspector(page), "Aim / bearing").fill("90");
  await field(inspector(page), "Aim / bearing").blur();
  const reason = "not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit.";
  await expect(inspector(page).locator(".save-reason")).toHaveText(reason);
  await expect(markOf(page)).toHaveText("Unsaved");
  await expect(field(inspector(page), "Aim / bearing")).toHaveValue("90");
  expect((await devicesIn(playwright, origin, project)).find(first).values.bearing).toBe(10);
  await press(page.locator(".floor-select", { hasText: "Level 2" }));
  await openList(page);
  await expect(rows(page)).toContainText(["Camera · Building A · Ground floor"]);
  await rows(page).locator(".save-list-item").click();
  await expect(heading(page)).toHaveText("C-01");
  await expect(heading(page)).toBeFocused();
  await inSight("C-01");
});

test("A device of a floor with others far from it is gone to from the list, not the whole floor", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "goto", SPEC);
  const level = crypto.randomUUID();
  await store(playwright, origin, project, ({ buildings: [building] }) => ({ action: "add", item: "floor", id: level, buildingId: building.id, name: "Level 2" }));
  await store(playwright, origin, project, addCamera(undefined));
  await store(playwright, origin, project, addCamera(level, { lat: 41.8898 }));
  await store(playwright, origin, project, addCamera(level, { lat: 41.8928 }));
  await open(page, origin, project);
  await press(page.locator(".floor-select", { hasText: "Level 2" }));
  await expect(markers(page)).toHaveCount(2);
  // Leaflet passes over a request to zoom while it zooms, so the map stands still between the presses, as for a person.
  await mapStill(page);
  await press(page.locator(".floor-select", { hasText: "Ground floor" }));
  await expect(markers(page)).toHaveCount(1);
  await mapStill(page);
  await press(nav(page, "Equipment"));
  await press(openWindow(page).getByRole("tab", { name: /Project schedule/, includeHidden: true }));
  await press(openWindow(page).getByRole("button", { name: "Locate C-02 on Level 2", includeHidden: true }));
  await expect(heading(page)).toHaveText("C-02");
  const centred = async () => {
    const [x, y] = await centreOf(markers(page).filter({ hasText: /^C-02$/ }));
    const box = await map(page).boundingBox();
    return Math.abs(x - box.x - box.width / 2) < 20 && Math.abs(y - box.y - box.height / 2) < 20;
  };
  await mapStill(page);
  await expect.poll(centred, "C-02 is in the middle of the map").toBe(true);
});

test("A Viewer sees each device by its label and cannot change it; the package with no server removes devices as before (E01-REQ-36)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project, member } = await openedBy(page, playwright, testInfo, "viewer", SPEC);
  await answered(page, () => place(page, [0.4, 0.4]));
  await holdTimers(page, 4500);
  await setRole(playwright, origin, project, member, "viewer");
  await readAgain(page, member);
  await expect(page.locator(".app-header").getByText("View only", { exact: true })).toHaveCount(1);
  await openProperties(page);
  await expect(heading(page)).toHaveText("C-01");
  await expect(inspector(page)).toContainText("Installation status");
  await expect(inspector(page).locator("input, textarea")).toHaveCount(0);
  await expect(removeButton(page)).toHaveCount(0);
  await expect(status(page)).toHaveCount(0);

  const context = await browser.newContext();
  try {
    await stayLocal(context);
    const other = await context.newPage();
    await openWithoutServer(other, signInServers(testInfo.project.name)[0].origin);
    await expect(markers(other).first()).toBeAttached();
    const count = await markers(other).count();
    await press(markers(other).first());
    await press(removeButton(other));
    await expect(markers(other)).toHaveCount(count - 1);
  } finally {
    await context.close();
  }
});

const refusedFull = { status: REFUSALS.item_limit.status, contentType: "application/json", body: JSON.stringify(refusalBody("item_limit", { message: "A floor holds at most 5000 devices. Nothing was changed." })) };
/** A camera whose addition the store refused, chosen, with its properties open. */
async function refusedCamera(page, changes, at) {
  const before = changes.held.length;
  await place(page, at);
  await openProperties(page);
  await expect.poll(() => changes.held.length).toBe(before + 1);
  await changes.held[before](refusedFull);
  await expect(removeButton(page)).toBeVisible();
}

test("A refused camera is removed by a press or by the keyboard while a field of it holds typed text, which goes with it (E01-REQ-36)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "typedremove", SPEC);
  const changes = await changesOf(page);
  changes.hold = true;
  const isPhone = testInfo.project.name !== "chromium";
  const notes = () => field(inspector(page), "Installation notes");
  // What is typed is never committed by its two seconds here: only leaving the field would.
  await holdTimers(page, 2000);
  await refusedCamera(page, changes, [0.4, 0.4]);
  await notes().fill("Gone with it");
  await removeButton(page).scrollIntoViewIfNeeded();
  if (isPhone) await removeButton(page).tap();
  else {
    await page.mouse.move(...await centreOf(removeButton(page)));
    await page.mouse.down();
    // As long as a person's press.
    await page.waitForTimeout(120);
    await page.mouse.up();
  }
  await expect(markers(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(1);
  // A phone has no keyboard, and WebKit's Tab passes buttons over.
  if (isPhone) return;
  await refusedCamera(page, changes, [0.6, 0.6]);
  await notes().fill("Gone with it");
  await notes().press("Tab");
  await expect(removeButton(page)).toBeFocused();
  expect(await sentBy(page, changes), "the field waits").toBe(2);
  await removeButton(page).press("Enter");
  await expect(markers(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(2);
  // Passed by, the text is committed as when the field is left.
  await refusedCamera(page, changes, [0.5, 0.5]);
  await notes().fill("Kept");
  await notes().press("Tab");
  await page.keyboard.press("Tab");
  await expect.poll(() => changes.held.length).toBe(4);
  expect(changes.sent.at(-1).changes[0].values.notes).toBe("Kept");
});

test("The line for a screen reader names a camera whose number is provisional by its kind, never by a number that becomes another's (E01-REQ-59)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "news", SPEC);
  const changes = await changesOf(page);
  await heldRepeats(page);
  await watchNumbers(page);
  changes.hold = true;
  await place(page, [0.35, 0.4]);
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held[0]((route) => route.abort());
  await expect(told(page)).toContainText("Unsaved 1. Camera: The server has not confirmed this");
  await place(page, [0.65, 0.6]);
  await expect.poll(() => changes.held.length).toBe(2);
  // The second is saved and takes C-01, the guess that the first had.
  await changes.held[1]();
  await expect(markers(page)).toHaveText(["C-02 · provisional", "C-01"]);
  expect((await page.evaluate(() => window.messages)).filter((message) => /C-\d/.test(message))).toEqual([]);
});

test("A new camera held on the map as the project is read for it, and changed by someone else, keeps the person's values and says so (E01-REQ-57)", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "drags with a mouse");
  const { origin, project } = await openedBy(page, playwright, testInfo, "held", SPEC);
  const changes = await changesOf(page);
  const repeats = await heldRepeats(page);
  const garbled = { status: 200, contentType: "application/json", body: '"saved"' };
  changes.hold = true;
  // A check would show the camera as made, and the colleague's name, before the reading (version 6 story 2.4, E04-REQ-20).
  await withoutChecks(page);
  await place(page, [0.4, 0.45]);
  await expect.poll(() => changes.held.length).toBe(1);
  // The server makes it, and its reply is lost.
  await changes.held[0](async (route) => { await route.fetch(); await route.abort(); });
  await store(playwright, origin, project, ({ items: [device] }) => ({ action: "change", item: "device", id: device.id, version: 1, values: { name: "Theirs" } }));
  for (let n = 1; n <= 4; n += 1) {
    await expect(markOf(page)).toHaveText("Unsaved");
    await expect.poll(async () => (await repeats.waits()).length).toBe(1);
    await repeats.run();
    await expect.poll(() => changes.held.length).toBe(n + 1);
    if (n < 4) await changes.held[n](garbled);
  }
  // The fourth reply that the page cannot read has it read the project, while the marker is held.
  await mapStill(page);
  const [x, y] = await centreOf(markers(page).first());
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 40, { steps: 4 });
  changes.hold = false;
  await changes.held[4](garbled);
  // Said while the marker is still held: the drag is not yet on the page.
  await expect(inspector(page).locator(".save-reason")).toHaveText("not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit.");
  await page.mouse.up();
  await expect(markOf(page)).toHaveText("Unsaved");
  await expect(field(inspector(page), "Device name")).not.toHaveValue("Theirs");
  const [held] = await devicesIn(playwright, origin, project);
  expect([held.values.name.value, held.version]).toEqual(["Theirs", 2]);
});

test("On Google Maps a drag that a redrawn map ends without saying so holds no camera any more (a stand-in for the map script)", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "the phone's Google is the same code");
  const { origin, project } = await openedBy(page, playwright, testInfo, "letgo", SPEC);
  const changes = await changesOf(page);
  const repeats = await heldRepeats(page);
  const garbled = { status: 200, contentType: "application/json", body: '"saved"' };
  changes.hold = true;
  // A check would show the camera as made before the reading (version 6 story 2.4, E04-REQ-20).
  await withoutChecks(page);
  await place(page, [0.4, 0.45]);
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held[0](async (route) => { await route.fetch(); await route.abort(); });
  await store(playwright, origin, project, ({ items: [device] }) => ({ action: "change", item: "device", id: device.id, version: 1, values: { name: "Theirs" } }));
  const frame = await useGoogle(page);
  for (let n = 1; n <= 4; n += 1) {
    await expect.poll(async () => (await repeats.waits()).length).toBe(1);
    await repeats.run();
    await expect.poll(() => changes.held.length).toBe(n + 1);
    if (n < 4) await changes.held[n](garbled);
  }
  await frame.evaluate(() => [...window.liveMarkers].find(({ options }) => options.title.startsWith("C-01")).listeners.dragstart());
  // The map is drawn anew, as when the window has lost the focus during the drag: its dragend never comes.
  await openProperties(page);
  await press(inspector(page).getByRole("group", { name: "Coverage overlay", includeHidden: true }).getByRole("button", { name: "DORI", includeHidden: true }));
  await changes.held[4](garbled);
  await expect(field(inspector(page), "Device name")).toHaveValue("Theirs");
  await expect(status(page)).toHaveText("Saved");
});

/** Shows the map as Google Maps, with the stand-in for its script, and answers the map's frame. */
async function useGoogle(page) {
  await page.route((url) => new URL(url).hostname === "maps.googleapis.com", (route) => route.fulfill({ contentType: "text/javascript", body: GOOGLE_STAND_IN }));
  await pressIn(page.locator(".map-topbar"), "Choose map provider");
  await press(page.locator(".source-menu button", { hasText: "Google Maps" }));
  await openWindow(page).getByLabel("Maps JavaScript API key").fill("made-up-for-this-test");
  await openWindow(page).getByRole("button", { name: "Connect Google Maps" }).click();
  const frame = await (await page.locator("iframe[title='Google Maps security site map']").elementHandle()).contentFrame();
  await expect.poll(() => frame.evaluate(() => Boolean(window.liveMarkers?.size))).toBe(true);
  return frame;
}

test("On Google Maps one place is shown at zoom 19, and a fit of several is limited once the map is idle unless the person has moved it (a stand-in for the map script; E01-REQ-41)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "fit", SPEC);
  await store(playwright, origin, project, addCamera(undefined, { lat: 41.99, lng: -87.7 }));
  await open(page, origin, project);
  const frame = await useGoogle(page);
  const moves = () => frame.evaluate(() => window.map.moves.splice(0));
  const state = () => frame.evaluate(() => [window.map.getZoom(), window.map.mapListeners("idle"), window.map.mapListeners("dragstart")]);
  await moves();
  await press(page.getByRole("button", { name: "Fit plan", exact: true, includeHidden: true }));
  const [[, lat, lng], zoomed, ...more] = await moves();
  expect([lat.toFixed(4), lng.toFixed(4), zoomed, more], "a centre and a zoom, and no fit").toEqual(["41.9900", "-87.7000", ["zoom", 19], []]);
  await store(playwright, origin, project, addCamera(undefined, { lat: 41.9901, lng: -87.7001 }));
  await page.reload();
  const second = await useGoogle(page);
  const inFrame = (run) => second.evaluate(run);
  const now = () => inFrame(() => [window.map.getZoom(), window.map.mapListeners("idle"), window.map.mapListeners("dragstart")]);
  await press(page.getByRole("button", { name: "Fit plan", exact: true, includeHidden: true }));
  expect(await now()).toEqual([19, 1, 1]);
  await inFrame(() => window.map.settle(22));
  expect(await now(), "limited, and nothing left listening").toEqual([19, 0, 0]);
  await press(page.getByRole("button", { name: "Fit plan", exact: true, includeHidden: true }));
  await inFrame(() => document.getElementById("map").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
  expect(await now(), "the person has the map").toEqual([19, 0, 0]);
  await inFrame(() => window.map.settle(22));
  expect((await now())[0]).toBe(22);
});

test("\"Fit plan\" and the logo show a floor's items where it has no drawing (E01-REQ-41)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "fitplan", SPEC);
  await store(playwright, origin, project, addCamera(undefined, { lat: 41.99, lng: -87.7 }));
  await open(page, origin, project);
  const inSight = () => expect.poll(async () => {
    const [x, y] = await centreOf(markers(page).first());
    const box = await map(page).boundingBox();
    return x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height;
  }).toBe(true);
  for (const control of [page.getByRole("button", { name: "Fit plan", exact: true, includeHidden: true }), page.locator(".app-header .brand")]) {
    await inSight();
    await clearMap(page);
    // From a free place each time: a drag that began on the marker, in the middle, would move the camera.
    for (let n = 0; n < 4; n += 1) await drag(page, await freePlace(page, 0.8, 0.3), [-(await map(page).boundingBox()).width / 2, 0]);
    await expect.poll(async () => (await centreOf(markers(page).first()))[0] < (await map(page).boundingBox()).x).toBe(true);
    await press(control);
    await mapStill(page);
    await inSight();
  }
});

test("An analysis area is saved on the page beside a camera placed past 180 degrees, which the store refuses", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "places beside the line with a wide map");
  const { origin, project } = await openedBy(page, playwright, testInfo, "beyond", SPEC);
  await store(playwright, origin, project, addCamera(undefined, { lat: 41.8898, lng: -179.99995 }));
  await open(page, origin, project);
  await place(page, [0.2, 0.5]);
  await openProperties(page);
  await expect(inspector(page).locator(".save-reason")).toHaveText("not saved: the server did not accept the position.");
  await pressTool(page, "Coverage");
  await pressIn(inspector(page), "Draw area");
  await clickMap(page, [0.55, 0.3], [0.75, 0.35], [0.65, 0.65]);
  await pressIn(inspector(page), "Finish area");
  await expect(inspector(page).getByRole("button", { name: "Redraw area" })).toBeVisible();
});

test("The bearing slider is sent on Enter, and another button or a release that never comes holds nothing back (E01-REQ-02)", async ({ page, playwright }, testInfo) => {
  await page.clock.install({ time: Date.now() });
  await openedBy(page, playwright, testInfo, "slider", SPEC);
  const changes = await changesOf(page);
  await answered(page, () => place(page, [0.4, 0.45]));
  await openProperties(page);
  await stopClock(page);
  const slider = inspector(page).locator(".coverage-bearing-slider");
  const bearing = () => changes.sent.at(-1).changes[0].values.bearing;
  await slider.focus();
  await slider.press("ArrowLeft");
  await answered(page, () => slider.press("Enter"));
  expect(bearing()).toBe(179);
  const down = (button) => slider.dispatchEvent("pointerdown", { button, bubbles: true });
  // The other button: its release is not waited for.
  await down(2);
  await slider.press("ArrowLeft");
  await answered(page, () => page.clock.runFor(2100));
  expect(bearing()).toBe(178);
  // The first button, and no release: the field is left, and later moves are sent as ever.
  await down(0);
  await answered(page, async () => { await slider.press("ArrowLeft"); await slider.blur(); });
  expect(bearing()).toBe(177);
  await slider.focus();
  await slider.press("ArrowLeft");
  await answered(page, () => page.clock.runFor(2100));
  expect(bearing()).toBe(176);
});

test("A floor added while a camera's number comes in is still opened (E01-REQ-59)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "floor", SPEC);
  const changes = await changesOf(page);
  changes.hold = true;
  await place(page, [0.4, 0.4]);
  await expect.poll(() => changes.held.length).toBe(1);
  await showBuildings(page);
  await buildings(page).getByRole("button", { name: "Manage" }).click();
  await buildings(page).getByRole("button", { name: "Add floor" }).click();
  await buildings(page).getByRole("textbox").fill("Level 2");
  await buildings(page).getByRole("textbox").press("Enter");
  // The floor's addition waits its turn behind the camera's (version 6 story 2.3, story 8): one request at a time.
  expect(await sentBy(page, changes)).toBe(1);
  await changes.held[0]();
  await expect(markers(page)).toHaveText(["C-01"]);
  await expect.poll(() => changes.held.length).toBe(2);
  await changes.held[1]();
  await expect(sidebar(page).locator(".floor-select[aria-current=page]")).toContainText("Level 2");
});

test("A text typed in a camera whose removal is focused is saved when the camera is sent and the button goes, whatever the browser says of that", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "gonebutton", SPEC);
  const changes = await changesOf(page);
  changes.hold = true;
  const notes = () => field(inspector(page), "Installation notes");
  // What is typed is never committed by its two seconds here: only leaving the field would.
  await holdTimers(page, 2000);
  await place(page, [0.4, 0.4]);
  await openProperties(page);
  await expect.poll(() => changes.held.length).toBe(1);
  await place(page, [0.6, 0.6]);
  await openProperties(page);
  await expect(removeButton(page), "it waits behind the first").toBeVisible();
  await notes().fill("Not lost");
  // WebKit's Tab passes buttons over: there the focus is moved to it as a screen reader moves it.
  if (testInfo.project.name === "chromium") await notes().press("Tab");
  else await removeButton(page).focus();
  await expect(removeButton(page)).toBeFocused();
  await changes.held[0]();
  await expect.poll(() => changes.held.length).toBe(2);
  await expect(removeButton(page), "sent, it cannot be removed").toHaveCount(0);
  changes.hold = false;
  await changes.held[1]();
  await expect.poll(() => changes.sent.at(-1).changes[0].values.notes).toBe("Not lost");
  await expect(status(page)).toHaveText("Saved");
});

test("The two seconds of a typed text that end while the removal of a refused camera is pressed commit nothing, and the camera goes", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "a touch cannot be held by a test");
  await openedBy(page, playwright, testInfo, "longpress", SPEC);
  const changes = await changesOf(page);
  changes.hold = true;
  await refusedCamera(page, changes, [0.4, 0.4]);
  await removeButton(page).scrollIntoViewIfNeeded();
  await field(inspector(page), "Installation notes").fill("Gone with it");
  await page.mouse.move(...await centreOf(removeButton(page)));
  await page.mouse.down();
  await page.waitForTimeout(2600);
  await expect(removeButton(page)).toBeVisible();
  expect(changes.sent.length).toBe(1);
  await page.mouse.up();
  await expect(markers(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(1);
});

test("A camera's number typed, sent, and then shortened by its last digit is sent again as typed, though the field would show the same (E01-REQ-64; INV-2)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "shortened", SPEC);
  const changes = await changesOf(page);
  await answered(page, () => place(page, [0.5, 0.5]));
  await openProperties(page);
  const lens = field(inspector(page), "Lens focal length");
  // The field shows three decimals.
  await answered(page, () => lens.fill("4.1234"));
  await expect(status(page)).toHaveText("Saved");
  await expect(lens).toHaveValue("4.1234");
  await answered(page, () => lens.press("Backspace"));
  await expect(status(page)).toHaveText("Saved");
  expect(changes.sent.slice(-2).map(({ changes: [change] }) => change.values.lens)).toEqual([4.1234, 4.123]);
  expect((await devicesIn(playwright, origin, project))[0].values.lens).toBe(4.123);
});

test("A camera's shown number typed again unchanged, twice, sends nothing: the exact number is not overwritten with the rounded one (E01-REQ-02, 64)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "retyped", SPEC);
  const changes = await changesOf(page);
  await answered(page, () => place(page, [0.5, 0.5]));
  await openProperties(page);
  await expect(status(page)).toHaveText("Saved");
  const before = (await devicesIn(playwright, origin, project))[0].values;
  const sent = await sentBy(page, changes);
  const fov = field(inspector(page), "Horizontal FOV");
  await expect(fov).toHaveValue("77.32");
  await fov.focus();
  await fov.press("End");
  const retype = async () => {
    await fov.press("Backspace");
    await expect(fov).toHaveValue("77.3");
    await fov.press("2");
    await expect(fov).toHaveValue("77.32");
  };
  await retype();
  await page.waitForTimeout(2500);
  await retype();
  await fov.blur();
  expect(await sentBy(page, changes)).toBe(sent);
  await expect(status(page)).toHaveText("Saved");
  const after = (await devicesIn(playwright, origin, project))[0].values;
  expect([after.fov, after.lens]).toEqual([before.fov, before.lens]);
});
