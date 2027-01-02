import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, openWithoutServer, person, secondServerProjects, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import { drawingFile, nav, openWindow } from "./design-walk.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { expectWholeButtons } from "./whole-buttons.mjs";
import { changesOf, deactivate, drawWall, expectAccessible, handle, lines, open, signInAgain, status, withoutChecks } from "./wall-helpers.mjs";
import { GOOGLE_STAND_IN, clearMap, clickMap, freePlace, inspector, map, mapList, mapStill, press, pressIn, pressTool } from "./workspace-helpers.mjs";

// Google Maps for every member, with the key an administrator saved (version 6 story 2.7, part 1; E07-REQ-11 to 28),
// against the real built Worker with a made-up key saved in Settings. Google's script is a stand-in answered here: no
// request leaves the computer. The key is made in each test, compared as booleans and in no trace.

test.describe.configure({ timeout: 180_000 });
test.use({ actionTimeout: 20_000, trace: "off" });

const APP = { "x-site-survey-design": "1" };
const SPEC = "googlemaps";
const KEY_PATH = "/api/v1/maps/google-key";
const LOOKING = "Looking for Google Maps…";
const OFFERED = "Google Maps can be chosen.";
const UNREADABLE = "Google Maps cannot be used: its saved key cannot be read. Ask an administrator.";
const UNKNOWN = "Could not find out whether Google Maps can be used. Open this list again to try once more.";
const REMOVED = "The Google Maps key was removed. The map shown stays until you choose another.";
const OPENING = "Opening Google Maps…";
const FAILED = "Google Maps could not be opened. The map you had is still shown.";
const REFUSED = "Google refused this installation's Google Maps key, so another map is shown. Ask an administrator to check the key.";

const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;
const madeKey = () => `${randomBytes(27).toString("base64url")}~zz`;
const menu = (page) => page.locator(".source-menu");
const googleChoice = (page) => menu(page).locator(".source-choice", { hasText: "Google Maps" });
const said = (page) => page.locator(".source-said");
const googleLine = (page) => page.locator(".map-google-line");
const frames = (page) => page.locator("iframe[title='Google Maps security site map']");
const isKeyRequest = (request) => new URL(request.url()).pathname === KEY_PATH;

/** Saves `key` in Settings, or removes the saved one with null, as the administrator SECOND from outside the page. */
async function saveKey(playwright, origin, key) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: api }, origin, SECOND);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { maps } = await (await api.get(`${origin}/api/v1/settings`, { headers: APP })).json();
    const reply = await api.post(`${origin}/api/v1/settings/maps`, { headers: { origin, ...APP }, data: { accountId, version: maps.version, googleMapsKey: key } });
    expect(reply.status(), "the maps save through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** An administrator, SECOND, requires two-step verification of `member`. */
async function requireTwoStep(playwright, origin, member) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: api }, origin, SECOND);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { accounts } = await (await api.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { id, version } = accounts.find(({ email }) => email === member.email);
    const reply = await api.post(`${origin}/api/v1/accounts/two-step/require`, { headers: { origin, ...APP }, data: { accountId, userId: id, version, required: true } });
    expect(reply.status(), "two-step required through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** A project with a new member of `role` in it, open in `page`. */
async function openAs(page, playwright, testInfo, label, role = "editor") {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Google ${label} ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor(label, testInfo, SPEC), name: `Google ${label}`, projects: [{ projectId: project.id, role }] });
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  return { origin, project, member };
}

/**
 * Answers Google's script with the stand-in. `asked` holds each request's address, of which only booleans are to be
 * printed. While `holding` is true a request waits for `release()`; `with_` changes what is answered.
 */
async function google(page) {
  const state = { asked: [], holding: false, waiting: [], body: GOOGLE_STAND_IN, isBlocked: false };
  await page.route((url) => url.hostname === "maps.googleapis.com", async (route) => {
    state.asked.push(new URL(route.request().url()));
    if (state.holding) await new Promise((resolve) => state.waiting.push(resolve));
    if (state.isBlocked) await route.abort().catch(() => {});
    else await route.fulfill({ contentType: "text/javascript", body: state.body }).catch(() => {});
  });
  state.release = () => { state.holding = false; for (const resolve of state.waiting.splice(0)) resolve(); };
  state.hasKey = (key) => state.asked.at(-1)?.searchParams.get("key") === key;
  return state;
}

const openList = async (page) => { await press(mapList(page)); await expect(menu(page)).toBeVisible(); };
const closeList = async (page) => { await press(mapList(page)); await expect(menu(page)).toHaveCount(0); };
const chooseGoogle = async (page) => { await openList(page); await press(googleChoice(page)); };
const chooseOwn = async (page, name) => { await openList(page); await press(menu(page).locator(".source-choice", { hasText: name })); };
const googleFrame = async (page) => (await frames(page).elementHandle()).contentFrame();
const inGoogle = async (page, run) => (await googleFrame(page)).evaluate(run);
/** Google refuses the key, as its script says it: a moment later, as the frame goes with it. */
const refuse = (page) => inGoogle(page, () => { setTimeout(window.gm_authFailure, 0); });
/** Google's map is the one shown: its frame is in sight and holds a map. */
async function shown(page) {
  await expect(frames(page)).toBeVisible();
  await expect.poll(() => inGoogle(page, () => Boolean(window.map))).toBe(true);
  await expect(mapList(page)).toHaveText("Google Maps");
  await expect(page.locator(".leaflet-marker-pane")).toHaveCount(0);
}
/** The own map is the one shown, named `name`, and there is no frame. */
async function own(page, name = "OpenStreetMap") {
  await expect(frames(page)).toHaveCount(0);
  await expect(page.locator(".leaflet-marker-pane")).toHaveCount(1);
  await expect(mapList(page)).toHaveText(name);
}
async function placeCamera(page, place) {
  await pressTool(page, "Camera");
  await clickMap(page, place);
  await expect(page.locator(".physec-device-marker")).toHaveCount(1);
  await pressTool(page, "Select");
}
async function beginWall(page) {
  await pressTool(page, "Wall");
  await clickMap(page, [0.35, 0.55], [0.6, 0.65]);
  await expect(handle(page, 2)).toHaveCount(1);
}
const zoomOfOwnMap = async (page) => {
  await press(page.getByRole("button", { name: "Zoom out", includeHidden: true }));
  await mapStill(page);
};
/** Where the marker of the device is on the map, once the map stands still. */
const placeOfMarker = async (page) => {
  await mapStill(page);
  const box = await page.locator(".physec-device-marker").boundingBox();
  return [Math.round(box.x), Math.round(box.y)];
};

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});
test.afterEach(async ({ playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), null);
});

test("An Editor and a Viewer of different projects choose Google Maps without typing a key; it is asked for at each opening of the list and at no other time, and kept nowhere (E07-REQ-09, 11 to 13)", async ({ page, playwright, browser }, testInfo) => {
  const origin = originOf(testInfo);
  const key = madeKey();
  await saveKey(playwright, origin, key);
  const requests = [];
  const printed = [];
  page.on("request", (request) => { if (isKeyRequest(request)) requests.push(request.url()); });
  page.on("console", (message) => printed.push(message.text()));
  const stand = await google(page);
  await openAs(page, playwright, testInfo, "editor", "editor");
  await placeCamera(page, [0.45, 0.4]);
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  await press(nav(page, "Overview"));
  await pressIn(openWindow(page), "Close dialog");
  expect([requests.length, stand.asked.length], "nothing asked before the list is opened").toEqual([0, 0]);

  await openList(page);
  await expect(googleChoice(page)).toHaveText("Google MapsStreet & satellite");
  await expect(said(page)).toHaveText(OFFERED);
  await closeList(page);
  expect([requests.length, stand.asked.length]).toEqual([1, 0]);
  await openList(page);
  await expect(googleChoice(page)).toBeVisible();
  expect(requests.length, "asked again at the next opening").toBe(2);
  await press(googleChoice(page));
  await shown(page);
  expect([stand.asked.length, stand.hasKey(key)], "one script request, with the very key").toEqual([1, true]);

  // Kept nowhere: not in the page's address or title, its text, the browser's stores, the files it makes or a message.
  const kept = await page.evaluate(async () => {
    const stores = [location.href, document.title, document.documentElement.outerHTML, document.cookie, JSON.stringify(localStorage), JSON.stringify(sessionStorage)];
    for (const { name } of await indexedDB.databases()) {
      const database = await new Promise((resolve, reject) => { const open = indexedDB.open(name); open.onsuccess = () => resolve(open.result); open.onerror = reject; });
      for (const table of database.objectStoreNames) {
        const rows = await new Promise((resolve, reject) => { const all = database.transaction(table).objectStore(table).getAll(); all.onsuccess = () => resolve(all.result); all.onerror = reject; });
        stores.push(JSON.stringify(rows));
      }
      database.close();
    }
    return stores.join("\n");
  });
  expect(kept.includes(key), "the page, its address or a store holds the key").toBe(false);
  await pressIn(page.locator(".app-header"), "Export");
  const download = async (press_) => {
    const event = page.waitForEvent("download");
    await press_();
    return readFileSync(await (await event).path()).toString("latin1");
  };
  const file = await download(() => openWindow(page).getByRole("button", { name: "Download editable project (JSON)" }).click());
  expect(JSON.parse(file).floors.length, "a project file").toBeGreaterThan(0);
  await pressIn(openWindow(page), "Preview PDF");
  const report = await download(() => openWindow(page).getByRole("button", { name: "Download PDF" }).click({ timeout: 60_000 }));
  expect(report.startsWith("%PDF"), "a report").toBe(true);
  expect([file.includes(key), report.includes(key), printed.some((text) => text.includes(key)), requests.some((url) => url.includes(key))]).toEqual([false, false, false, false]);

  // A Viewer of another project, on another computer.
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: page.viewportSize() });
  try {
    await stayLocal(context);
    const other = await context.newPage();
    const theirs = await google(other);
    await openAs(other, playwright, testInfo, "viewer", "viewer");
    await chooseGoogle(other);
    await shown(other);
    expect(theirs.hasKey(key), "the very key").toBe(true);
    await expect(other.getByLabel("Maps JavaScript API key")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("With no key Google Maps is not offered; one that cannot be read, and an answer that does not come or is not usable, are each said, and asked again (E07-REQ-13 to 15)", async ({ page, playwright }, testInfo) => {
  await openAs(page, playwright, testInfo, "none", "viewer");
  await page.clock.install();
  await openList(page);
  await expect(menu(page).locator(".source-line")).toHaveCount(0);
  await expect(menu(page).locator(".source-choice")).toHaveCount(2);
  await expect(said(page)).toHaveText("");
  await closeList(page);

  let answer = (route) => route.fulfill({ contentType: "application/json", body: '{"state":"unreadable"}' });
  let asked = 0;
  await page.route((url) => url.pathname === KEY_PATH, (route) => { asked += 1; return answer(route); });
  const saysInList = async (line) => {
    await openList(page);
    await expect(menu(page).locator(".source-line")).toHaveText(line);
    await expect(said(page)).toHaveText(line);
    await expect(googleChoice(page)).toHaveCount(0);
  };
  await saysInList(UNREADABLE);
  await closeList(page);
  for (const [what, reply] of [
    ["500", (route) => route.fulfill({ status: 500, contentType: "application/json", body: '{"error":{"code":"internal_error","message":"x"}}' })],
    ["not JSON", (route) => route.fulfill({ contentType: "application/json", body: "{" })],
    ["cut off", (route) => route.abort("connectionreset")],
  ]) {
    answer = reply;
    const before = asked;
    await saysInList(UNKNOWN);
    await closeList(page);
    expect(asked, what).toBeGreaterThan(before);
  }
  // No answer at all: ten seconds on the page's clock.
  answer = () => {};
  await openList(page);
  await expect(menu(page).locator(".source-line")).toHaveText(LOOKING);
  await page.clock.runFor(9_000);
  await expect(menu(page).locator(".source-line")).toHaveText(LOOKING);
  await page.clock.runFor(1_100);
  await expect(menu(page).locator(".source-line")).toHaveText(UNKNOWN);
});

test("The answer comes into the open list without moving what is there or the focus, and is said once; by keyboard alone, every button whole, at 1280 and 375 (E07-REQ-17, 28; axe)", async ({ page, playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), madeKey());
  await google(page);
  await openAs(page, playwright, testInfo, "keys", "editor");
  await withoutChecks(page);
  await beginWall(page);
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 800 });
    let release;
    await page.route((url) => url.pathname === KEY_PATH, async (route) => { await new Promise((resolve) => { release = resolve; }); await route.continue(); });
    await mapList(page).focus();
    await page.keyboard.press("Enter");
    await expect(menu(page).locator(".source-line")).toHaveText(LOOKING);
    const second = menu(page).locator(".source-choice", { hasText: "USGS Imagery" });
    await second.focus();
    const places = () => menu(page).locator(".source-choice").evaluateAll((buttons) => buttons.slice(0, 2).map((button) => JSON.stringify(button.getBoundingClientRect())));
    const before = await places();
    await expectWholeButtons(menu(page), "button");
    await said(page).evaluate((element) => {
      window.heard = [];
      window.hearing?.disconnect();
      window.hearing = new MutationObserver(() => window.heard.push(element.textContent));
      window.hearing.observe(element, { childList: true, characterData: true, subtree: true });
    });
    await expect.poll(() => Boolean(release)).toBe(true);
    release();
    await expect(googleChoice(page)).toBeVisible();
    await expect(second).toBeFocused();
    expect(await places(), `${width}: nothing above moves`).toEqual(before);
    await expect(said(page)).toHaveText(OFFERED);
    expect(await page.evaluate(() => window.heard), `${width}: announced once`).toEqual([OFFERED]);
    await expectWholeButtons(menu(page), "button");
    await expectSharedClasses(page, { within: ".source-wrap" });
    await expectAccessible(page, ".source-wrap");
    // The list keeps to the page.
    const box = await menu(page).boundingBox();
    expect([box.x >= 0, box.x + box.width <= width], `${width}: the list is on the page`).toEqual([true, true]);
    // Escape closes the list and leaves the wall that is being drawn.
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(mapList(page)).toBeFocused();
    await expect(handle(page, 2)).toHaveCount(1);
    await page.unroute((url) => url.pathname === KEY_PATH);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await google(page);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  // Chosen with the keyboard: the focus goes back to what opened the list, and the wall is still being drawn.
  await mapList(page).focus();
  await page.keyboard.press("Enter");
  await googleChoice(page).focus();
  await page.keyboard.press("Enter");
  await expect(mapList(page)).toBeFocused();
  await shown(page);
  await page.keyboard.press("Enter");
  await menu(page).locator(".source-choice", { hasText: "OpenStreetMap" }).focus();
  await page.keyboard.press("Enter");
  await own(page);
  await expect(handle(page, 2)).toHaveCount(1);
});

test("With the line about Google Maps up and a camera's coverage card, the line and every map in the open list can be pressed where they are drawn, at 1280 and 375 (E07-REQ-20, 28)", async ({ page, playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), madeKey());
  const stand = await google(page);
  stand.isBlocked = true;
  await openAs(page, playwright, testInfo, "layers", "editor");
  await placeCamera(page, [0.75, 0.5]);
  await clearMap(page);
  /** Whether a press on the middle of the element, and near its left end, lands on it. */
  const isOnTop = (locator) => locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return [[box.x + box.width / 2, box.y + box.height / 2], [box.x + 12, box.y + box.height / 2]].every(([x, y]) => element.contains(document.elementFromPoint(x, y)));
  });
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await chooseGoogle(page);
    await expect(googleLine(page)).toHaveText(FAILED);
    await expect.poll(() => isOnTop(page.getByRole("button", { name: "Dismiss Google Maps message" })), `${width}: the line`).toBe(true);
    await openList(page);
    await expect(googleChoice(page)).toBeVisible();
    for (const choice of await menu(page).locator(".source-choice").all()) expect(await isOnTop(choice), `${width}: ${await choice.textContent()}`).toBe(true);
    await closeList(page);
    await page.getByRole("button", { name: "Dismiss Google Maps message" }).click();
    await expect(googleLine(page)).toHaveText("");
  }
});

test("While Google Maps is opened the map shown works on; Google's then opens at the same view and in the kind chosen meanwhile, with what was placed (E07-REQ-18, 19, 23)", async ({ page, playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), madeKey());
  const stand = await google(page);
  await openAs(page, playwright, testInfo, "opening", "editor");
  await zoomOfOwnMap(page);
  stand.holding = true;
  await chooseGoogle(page);
  await expect(googleLine(page)).toHaveText(OPENING);
  await expect(frames(page)).toBeHidden();
  await expect(mapList(page)).toHaveText("OpenStreetMap");
  // The line takes no press: what is under its middle is the map or what else was there.
  expect(await page.locator(".map-google-line .map-line").evaluate((line) => {
    const box = line.getBoundingClientRect();
    return line.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  }), "the line takes a press").toBe(false);
  await placeCamera(page, [0.45, 0.4]);
  await press(page.getByRole("button", { name: "Satellite", exact: true, includeHidden: true }));
  await expect(mapList(page)).toHaveText("USGS Imagery");
  // Another map chosen ends the opening, and what comes of it later is nothing.
  await chooseOwn(page, "OpenStreetMap");
  await own(page);
  await expect(googleLine(page)).toHaveText("");
  stand.release();
  await page.waitForTimeout(500);
  await own(page);
  await expect(googleLine(page)).toHaveText("");

  stand.holding = true;
  await chooseGoogle(page);
  await expect(googleLine(page)).toHaveText(OPENING);
  await press(page.getByRole("button", { name: "Satellite", exact: true, includeHidden: true }));
  await expect.poll(() => stand.waiting.length).toBe(1);
  stand.release();
  await shown(page);
  await expect(googleLine(page)).toHaveText("");
  const view = await inGoogle(page, () => ({ zoom: window.map.options.zoom, kind: window.map.options.mapTypeId, markers: [...window.liveMarkers].filter(({ options }) => options.title?.startsWith("C-01")).length }));
  expect(view).toEqual({ zoom: 18, kind: "satellite", markers: 1 });
});

test("A script that is blocked, one that takes 20 seconds, and a key refused before the map is shown each leave the own map with its line, and what was begun (E07-REQ-20, 21; INV-5)", async ({ page, playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), madeKey());
  const stand = await google(page);
  await openAs(page, playwright, testInfo, "fails", "editor");
  await withoutChecks(page);
  await beginWall(page);
  await page.clock.install();
  const stays = async (line) => {
    await expect(googleLine(page)).toHaveText(line);
    await own(page);
    await expect(handle(page, 2)).toHaveCount(1);
    await expect(inspector(page).getByRole("button", { name: "Save wall", includeHidden: true })).toHaveCount(1);
  };
  stand.isBlocked = true;
  await chooseGoogle(page);
  await stays(FAILED);
  await press(page.getByRole("button", { name: "Dismiss Google Maps message", includeHidden: true }));
  await expect(googleLine(page)).toHaveText("");

  stand.isBlocked = false;
  stand.holding = true;
  await chooseGoogle(page);
  await expect(googleLine(page)).toHaveText(OPENING);
  await expect.poll(() => stand.waiting.length).toBe(1);
  await page.clock.runFor(19_000);
  await expect(googleLine(page)).toHaveText(OPENING);
  await page.clock.runFor(1_100);
  await stays(FAILED);
  stand.release();

  stand.body = `window.gm_authFailure(); ${GOOGLE_STAND_IN}`;
  await chooseGoogle(page);
  await stays(REFUSED);
});

test("A key refused once Google's map is shown brings back the own map of the same kind at the same place, with its line, and a wall half drawn is finished on it (E07-REQ-21; INV-5)", async ({ page, playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), madeKey());
  await google(page);
  await openAs(page, playwright, testInfo, "late", "editor");
  await placeCamera(page, [0.45, 0.35]);
  await zoomOfOwnMap(page);
  await beginWall(page);
  await press(page.getByRole("button", { name: "Satellite", exact: true, includeHidden: true }));
  const place = await placeOfMarker(page);
  await chooseGoogle(page);
  await shown(page);
  await refuse(page);
  await own(page, "USGS Imagery");
  await expect(googleLine(page)).toHaveText(REFUSED);
  await expect(handle(page, 2)).toHaveCount(1);
  expect(await placeOfMarker(page), "the same view").toEqual(place);
  await pressIn(inspector(page), "Save wall");
  await expect(lines(page)).toHaveCount(1);
});

test("A map is not exchanged while a device is held: the drag ends as it was made and is saved, then Google's map is shown; and a refusal waits likewise (E07-REQ-22)", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "a drag by mouse; the phone's code is the same");
  await saveKey(playwright, originOf(testInfo), madeKey());
  const stand = await google(page);
  await openAs(page, playwright, testInfo, "held", "editor");
  // To the right: on a phone the coverage card lies over the left of the map.
  await placeCamera(page, [0.75, 0.5]);
  await expect(status(page)).toHaveText("Saved");
  await mapStill(page);
  const from = await placeOfMarker(page);
  stand.holding = true;
  await chooseGoogle(page);
  await expect.poll(() => stand.waiting.length).toBe(1);
  await clearMap(page);
  const box = await page.locator(".physec-device-marker").boundingBox();
  const middle = [box.x + box.width / 2, box.y + box.height / 2];
  expect(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest(".physec-device-marker")), middle), "the press is on the camera").toBe(true);
  await page.mouse.move(...middle);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 40, { steps: 8 });
  stand.release();
  // The script is there; the map under the pointer is the one it was.
  await expect.poll(() => inGoogle(page, () => Boolean(window.google))).toBe(true);
  await page.mouse.move(box.x + 120, box.y + 60, { steps: 4 });
  await expect(frames(page)).toBeHidden();
  await expect(mapList(page)).toHaveText("OpenStreetMap");
  await expect(googleLine(page)).toHaveText(OPENING);
  await page.waitForTimeout(100);
  await page.mouse.up();
  await shown(page);
  await expect(status(page)).toHaveText("Saved");
  await chooseOwn(page, "OpenStreetMap");
  await own(page);
  await expect.poll(async () => (await placeOfMarker(page))[0] - from[0], "the drag moved the device").toBeGreaterThan(60);

  // A refusal while a pointer is held on Google's map waits for it.
  await chooseGoogle(page);
  await shown(page);
  const inside = await googleFrame(page);
  await inside.evaluate(() => {
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 7, pointerType: "mouse" }));
    window.gm_authFailure();
  });
  await page.waitForTimeout(300);
  await expect(frames(page)).toBeVisible();
  await expect(googleLine(page)).toHaveText("");
  await inside.evaluate(() => window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerId: 7, pointerType: "mouse" })));
  await own(page);
  await expect(googleLine(page)).toHaveText(REFUSED);
});

test("An alignment that was begun goes on through each exchange of the map", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "the alignment is the workspace's, at any width");
  await saveKey(playwright, originOf(testInfo), madeKey());
  await google(page);
  await openAs(page, playwright, testInfo, "align", "editor");
  await page.locator('input[type=file][accept*="application/pdf"]').setInputFiles(await drawingFile(page, "Ground.png"));
  await expect(page.locator(".physec-plan-image")).toHaveCount(1);
  await press(page.getByRole("button", { name: "Two-point alignment", includeHidden: true }));
  const guide = page.locator(".alignment-guide");
  await expect(guide).toBeVisible();
  const text = await guide.textContent();
  await chooseGoogle(page);
  await expect(frames(page)).toBeVisible();
  await expect(guide).toHaveText(text);
  await refuse(page);
  await expect(frames(page)).toHaveCount(0);
  await expect(guide).toHaveText(text);
  await expect(page.locator(".physec-plan-image")).toHaveCount(1);
});

test("A key removed or replaced while Google's map is shown leaves that map; the next opening goes by what the server answers then (E07-REQ-24)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  await saveKey(playwright, origin, madeKey());
  const stand = await google(page);
  await openAs(page, playwright, testInfo, "changed", "editor");
  await chooseGoogle(page);
  await shown(page);
  await saveKey(playwright, origin, null);
  await shown(page);
  await openList(page);
  await expect(menu(page).locator(".source-line")).toHaveText(REMOVED);
  await expect(said(page)).toHaveText(REMOVED);
  await expect(googleChoice(page)).toHaveCount(0);
  await closeList(page);
  await shown(page);
  const newer = madeKey();
  await saveKey(playwright, origin, newer);
  await openList(page);
  await press(googleChoice(page));
  await shown(page);
  expect(stand.asked.length, "the map that is shown is not loaded anew").toBe(1);
  await chooseOwn(page, "OpenStreetMap");
  await own(page);
  await chooseGoogle(page);
  await shown(page);
  expect([stand.asked.length, stand.hasKey(newer)], "the new key").toEqual([2, true]);
  await chooseOwn(page, "OpenStreetMap");
  await saveKey(playwright, origin, null);
  await openList(page);
  await expect(menu(page).locator(".source-choice")).toHaveCount(2);
  await expect(menu(page).locator(".source-line")).toHaveCount(0);
});

test("Signed out, and another person signed in in the same tab, and another project: no frame, and nothing that comes late is drawn (E07-REQ-16, 25)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  await saveKey(playwright, origin, madeKey());
  const stand = await google(page);
  const { project, member } = await openAs(page, playwright, testInfo, "leaves", "editor");
  const [second] = await secondServerProjects(playwright, origin, [`Google second ${testInfo.project.name}`]);
  const other = await person(playwright, origin, { email: emailFor("next", testInfo, SPEC), name: "Google next", projects: [{ projectId: second.id, role: "viewer" }] });

  await chooseGoogle(page);
  await shown(page);
  // Signed out from the page's own menu, with Google's map shown.
  await press(page.locator(".account-menu > button").first());
  await press(page.getByRole("button", { name: "Sign out", exact: true }));
  await expect(page.locator("main.workspace")).toHaveCount(0);
  await expect(frames(page)).toHaveCount(0);
  // Another person, in the same tab.
  await signInThroughApi(page.context(), origin, other);
  await open(page, origin, second);
  await own(page);

  // Another project, while Google's script is held: what comes of it is nothing there.
  stand.holding = true;
  await chooseGoogle(page);
  await expect(googleLine(page)).toHaveText(OPENING);
  await page.goto(`${origin}/projects`);
  await expect(frames(page)).toHaveCount(0);
  stand.release();
  await open(page, origin, second);
  await own(page);
  await expect(googleLine(page)).toHaveText("");

  // The session ended elsewhere: the answer about it is taken for nothing and the page does as after a check.
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await withoutChecks(page);
  await placeCamera(page, [0.45, 0.4]);
  await expect(status(page)).toHaveText("Saved");
  await page.context().clearCookies();
  await press(mapList(page));
  await expect(page.getByTestId("session-ended")).toBeVisible();
  await expect(menu(page)).toHaveCount(0);
  await expect(page.getByText(LOOKING)).toHaveCount(0);
  await expect(page.getByText(UNKNOWN)).toHaveCount(0);
  await expect(frames(page)).toHaveCount(0);
});

test("A page covered for another account, its edits not kept, takes Google's frame off and asks nothing more with the key it had (E07-REQ-25)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  await saveKey(playwright, origin, madeKey());
  await google(page);
  const { project } = await openAs(page, playwright, testInfo, "covered", "editor");
  const other = await person(playwright, origin, { email: emailFor("coveredby", testInfo, SPEC), name: "Google covered by", projects: [{ projectId: project.id, role: "viewer" }] });
  await chooseGoogle(page);
  await shown(page);
  await chooseOwn(page, "OpenStreetMap");
  // An edit that the store has not, and that the browser will not keep: the page then stays, covered.
  const changes = await changesOf(page);
  changes.hold = true;
  await drawWall(page, [0.35, 0.55], [0.6, 0.65]);
  await expect.poll(() => changes.held.length).toBe(1);
  await chooseGoogle(page);
  await shown(page);
  await page.evaluate(() => {
    window.stayed = true;
    window.refusedSaves = 0;
    Storage.prototype.setItem = () => { window.refusedSaves += 1; throw new DOMException("denied", "SecurityError"); };
  });
  await expect(frames(page)).toBeVisible();
  await signInThroughApi(page.context(), origin, other);
  // The next check answers for the other account, and the page is covered.
  await expect(page.getByTestId("session-ended")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.refusedSaves), "the browser was asked to keep the edit, and refused").toBeGreaterThan(0);
  await expect(frames(page)).toHaveCount(0);
  await expect(mapList(page)).toHaveText("OpenStreetMap");
  expect(await page.evaluate(() => window.stayed), "the page was not loaded anew").toBe(true);
});

test("Two-step set-up owed, and a deactivation, answered to the opening of the list: nothing is said of Google and the dialog of that comes, over the map that is shown (E07-REQ-16)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  await saveKey(playwright, origin, madeKey());
  await google(page);
  const { member } = await openAs(page, playwright, testInfo, "owed", "editor");
  await withoutChecks(page);
  await requireTwoStep(playwright, origin, member);
  await press(mapList(page));
  await expect(page.getByRole("dialog", { name: /two-step/i })).toBeVisible();
  await expect(menu(page)).toHaveCount(0);
  await expect(page.getByText(UNKNOWN)).toHaveCount(0);

  const context = await page.context().browser().newContext({ ignoreHTTPSErrors: true });
  try {
    await stayLocal(context);
    const second = await context.newPage();
    await google(second);
    const gone = await openAs(second, playwright, testInfo, "deactivated", "editor");
    await chooseGoogle(second);
    await shown(second);
    await withoutChecks(second);
    await deactivate(playwright, origin, gone.member);
    await press(mapList(second));
    // As after a check that says so: the session is read, and the role is gone from the page.
    await expect(second.getByTestId("session-ended")).toBeVisible();
    await expect(second.locator(".app-header").getByText("View only", { exact: true })).toHaveCount(1);
    await expect(menu(second)).toHaveCount(0);
    await expect(second.getByText(UNKNOWN)).toHaveCount(0);
    await expect(frames(second)).toHaveCount(1);
  } finally {
    await context.close();
  }
});

test("A session ended under Google's map leaves it there, and the same person signed in again goes on with it (E07-REQ-25)", async ({ page, playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), madeKey());
  const stand = await google(page);
  const { member } = await openAs(page, playwright, testInfo, "again", "editor");
  await placeCamera(page, [0.75, 0.5]);
  await expect(status(page)).toHaveText("Saved");
  await chooseGoogle(page);
  await shown(page);
  await page.context().clearCookies();
  await expect(page.getByTestId("session-ended")).toBeVisible();
  await expect(frames(page)).toHaveCount(1);
  await signInAgain(page, member);
  await shown(page);
  expect(stand.asked.length, "the same map, not loaded anew").toBe(1);
});

test("A finger's drag holds the map as a pointer does: Google's map is shown only once the finger is up (E07-REQ-22)", async ({ page, context, playwright, browserName }, testInfo) => {
  test.skip(browserName !== "chromium", "only Chromium sends a finger's drag");
  await saveKey(playwright, originOf(testInfo), madeKey());
  const stand = await google(page);
  await openAs(page, playwright, testInfo, "finger", "editor");
  await placeCamera(page, [0.75, 0.5]);
  await expect(status(page)).toHaveText("Saved");
  const from = await placeOfMarker(page);
  stand.holding = true;
  await chooseGoogle(page);
  await expect.poll(() => stand.waiting.length).toBe(1);
  await clearMap(page);
  await mapStill(page);
  const box = await page.locator(".physec-device-marker").boundingBox();
  const at = [box.x + box.width / 2, box.y + box.height / 2];
  expect(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest(".physec-device-marker")), at), "the finger is on the camera").toBe(true);
  const cdp = await context.newCDPSession(page);
  const touch = (type, to) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: to ? [{ x: to[0], y: to[1] }] : [] });
  await touch("touchStart", at);
  for (let step = 1; step <= 3; step += 1) await touch("touchMove", [at[0] - 8 * step, at[1] - 8 * step]);
  stand.release();
  await expect.poll(() => inGoogle(page, () => Boolean(window.google))).toBe(true);
  for (let step = 4; step <= 6; step += 1) await touch("touchMove", [at[0] - 8 * step, at[1] - 8 * step]);
  await expect(frames(page)).toBeHidden();
  await touch("touchEnd");
  await shown(page);
  await expect(status(page)).toHaveText("Saved");
  await chooseOwn(page, "OpenStreetMap");
  await own(page);
  // Up and to the left, as the finger went.
  await expect.poll(async () => from[0] - (await placeOfMarker(page))[0], "the drag moved the device").toBeGreaterThan(30);
});

test.describe("with a finger's tap", () => {
  test.use({ hasTouch: true });

  /** The finger of `page`, which only Chromium gives: `down` on a place of the page, and `up`. */
  async function finger(page) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    return { down: ([x, y]) => send("touchStart", [{ x, y }]), up: () => send("touchEnd", []) };
  }
  const googleCameras = (page) => inGoogle(page, () => [...window.liveMarkers].filter(({ options }) => /^C-/.test(options.title ?? "")).length);

  test.beforeEach(({ browserName }) => { test.skip(browserName !== "chromium", "only Chromium sends a finger's tap"); });

  test("A finger's tap during which Google Maps becomes ready places its device once, and Google's map is shown after it (E07-REQ-22)", async ({ page, playwright }, testInfo) => {
    await saveKey(playwright, originOf(testInfo), madeKey());
    const stand = await google(page);
    await openAs(page, playwright, testInfo, "tapready", "editor");
    stand.holding = true;
    await chooseGoogle(page);
    await expect.poll(() => stand.waiting.length).toBe(1);
    await pressTool(page, "Camera");
    await clearMap(page);
    const at = await freePlace(page, 0.6, 0.5);
    const { down, up } = await finger(page);
    await down(at);
    stand.release();
    await expect.poll(() => inGoogle(page, () => Boolean(window.google))).toBe(true);
    await expect(frames(page)).toBeHidden();
    await up();
    await shown(page);
    await expect.poll(() => googleCameras(page)).toBe(1);
  });

  test("A finger's tap on Google's map, refused while the finger is down, places its device before the own map comes back (E07-REQ-22)", async ({ page, playwright }, testInfo) => {
    await saveKey(playwright, originOf(testInfo), madeKey());
    await google(page);
    await openAs(page, playwright, testInfo, "taprefused", "editor");
    await chooseGoogle(page);
    await shown(page);
    await pressTool(page, "Camera");
    await clearMap(page);
    // The stand-in's map hears no press of its own: this one tells it of a click, as Google's does.
    await inGoogle(page, () => {
      document.addEventListener("click", () => {
        for (const { name, run } of window.map.listeners) if (name === "click") run({ latLng: window.map.getCenter() });
      });
    });
    const box = await frames(page).boundingBox();
    // Away from the middle, where the stand-in's click says it was: a click that reached the own map would place at the finger.
    const { down, up } = await finger(page);
    await down([box.x + box.width * 0.6, box.y + box.height * 0.5]);
    await refuse(page);
    await page.waitForTimeout(200);
    await expect(frames(page)).toBeVisible();
    await up();
    await own(page);
    await expect(page.locator(".physec-device-marker")).toHaveCount(1);
    await mapStill(page);
    const [whole, marker] = [await map(page).boundingBox(), await page.locator(".physec-device-marker").boundingBox()];
    expect(Math.abs(marker.x + marker.width / 2 - (whole.x + whole.width / 2)), "placed by Google's click, before the exchange").toBeLessThan(10);
  });

  test("A finger's tap on a device, during which the map is to be drawn anew, still chooses the device (E07-REQ-22)", async ({ page, playwright }, testInfo) => {
    await saveKey(playwright, originOf(testInfo), madeKey());
    await google(page);
    await openAs(page, playwright, testInfo, "tapredraw", "editor");
    for (const [count, place] of [[1, [0.45, 0.4]], [2, [0.7, 0.55]]]) {
      await pressTool(page, "Camera");
      await clickMap(page, place);
      await expect(page.locator(".physec-device-marker")).toHaveCount(count);
    }
    await pressTool(page, "Select");
    await clearMap(page);
    await mapStill(page);
    const first = page.locator(".physec-device-marker", { hasText: "C-01" });
    expect(await first.evaluate((node) => node.innerHTML.includes("0 0 0 5px")), "the first is not chosen yet").toBe(false);
    const box = await first.boundingBox();
    const { down, up } = await finger(page);
    await down([box.x + box.width / 2, box.y + box.height / 2]);
    // Hiding the cameras is a change that the map is drawn anew for, made here with no press: a drawing that came
    // before the click would leave no device under it.
    const layer = (name) => page.getByRole("button", { name, exact: true, includeHidden: true }).evaluate((button) => button.click());
    await layer("Hide cameras");
    await expect(page.getByRole("button", { name: "Show cameras", exact: true, includeHidden: true })).toHaveCount(1);
    await expect(page.locator(".physec-device-marker"), "the drawing waits for the finger").toHaveCount(2);
    await up();
    await expect(page.locator(".physec-device-marker")).toHaveCount(0);
    await layer("Show cameras");
    // The chosen device alone has a ring round it.
    await expect.poll(() => first.evaluate((node) => node.innerHTML.includes("0 0 0 5px"))).toBe(true);
  });

  test("A finger lifted with no click holds the map a moment only, and a finger put down in that moment holds it on (E07-REQ-22)", async ({ page, playwright }, testInfo) => {
    await saveKey(playwright, originOf(testInfo), madeKey());
    const stand = await google(page);
    await openAs(page, playwright, testInfo, "noclick", "editor");
    stand.holding = true;
    await chooseGoogle(page);
    await expect.poll(() => stand.waiting.length).toBe(1);
    const say = (...types) => page.evaluate((events) => {
      for (const [type, pointerId] of events) document.querySelector(".physec-map-canvas").dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId, pointerType: "touch" }));
    }, types);
    await say(["pointerdown", 5]);
    stand.release();
    await expect.poll(() => inGoogle(page, () => Boolean(window.google))).toBe(true);
    await say(["pointerup", 5], ["pointerdown", 6]);
    await page.waitForTimeout(1_000);
    await expect(frames(page)).toBeHidden();
    await say(["pointerup", 6]);
    await shown(page);
  });
});

test("Google's map shows a ring inside its edge while it has the focus from the keyboard, and none for a press on it (E07-REQ-28)", async ({ page, playwright, browserName }, testInfo) => {
  test.skip(browserName !== "chromium", "WebKit's Tab is not the one of a person's browser");
  await saveKey(playwright, originOf(testInfo), madeKey());
  await google(page);
  await openAs(page, playwright, testInfo, "ring", "editor");
  await chooseGoogle(page);
  await shown(page);
  const ring = () => frames(page).evaluate((frame) => [document.activeElement === frame, getComputedStyle(frame).outlineStyle]);
  await mapList(page).focus();
  for (let step = 0; step < 80 && !(await ring())[0]; step += 1) await page.keyboard.press("Shift+Tab");
  await expect.poll(ring).toEqual([true, "solid"]);
  // A press on the map takes the ring away, and one that brings the focus there gives none.
  const box = await frames(page).boundingBox();
  const inMap = [box.x + box.width * 0.5, box.y + box.height * 0.7];
  await page.mouse.click(...inMap);
  await expect.poll(ring).toEqual([true, "none"]);
  await mapList(page).focus();
  await page.mouse.click(...inMap);
  await expect.poll(ring).toEqual([true, "none"]);
});

test("A measurement goes with the map it was drawn on: its line and its length, at an exchange of the map", async ({ page, playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), madeKey());
  await google(page);
  await openAs(page, playwright, testInfo, "measure", "editor");
  await pressTool(page, "Measure");
  await clickMap(page, [0.45, 0.4], [0.7, 0.55]);
  const length = page.locator(".measurement");
  await expect(length).toContainText("measured distance");
  await chooseGoogle(page);
  await shown(page);
  await expect(length).toHaveCount(0);
});

test("Without a server two maps are offered and nothing is asked (E07-REQ-27)", async ({ page }, testInfo) => {
  let asked = 0;
  page.on("request", (request) => { if (isKeyRequest(request)) asked += 1; });
  await openWithoutServer(page, originOf(testInfo));
  await expect(map(page)).toBeVisible();
  await openList(page);
  await expect(menu(page).locator(".source-choice")).toHaveCount(2);
  await expect(menu(page).locator(".source-line")).toHaveCount(0);
  expect(asked).toBe(0);
});
