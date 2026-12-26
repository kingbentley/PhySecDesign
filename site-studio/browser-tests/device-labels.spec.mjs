import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { openWithoutServer, setUpSecondServer, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import { changesOf, holdTimers, openedBy, setRole, status } from "./wall-helpers.mjs";
import { GOOGLE_STAND_IN, clickMap, field, fillHidden, inspector, press, pressIn, pressTool, readAgain, sidebar } from "./workspace-helpers.mjs";

// A device of a shared project has a random identifier and a label, such as "C-01" (story 2.2, E01-REQ-34 and 50). A
// person sees the label everywhere and the identifier nowhere. Each test places its own devices.

test.describe.configure({ mode: "serial", timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const openWindow = (page) => page.locator("dialog.modal[open]");
const nav = (page, name) => page.getByRole("navigation", { name: "Project workflow", includeHidden: true }).getByRole("button", { name, exact: true, includeHidden: true });
const heading = (page) => inspector(page).getByRole("heading", { level: 1, includeHidden: true });
const markers = (page) => page.locator(".physec-device-marker");
const cameraChoices = (page) => page.locator("#coverage-camera option");

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

/**
 * No text of the page is an identifier: what it shows or folds away, each name, title and alternative text, each field's
 * value, each choice of a list and each title and text of a drawing, in every frame.
 */
async function expectNoIdentifier(page, view) {
  const texts = [];
  for (const frame of page.frames()) {
    texts.push(...await frame.evaluate(() => {
      const said = [document.body?.textContent ?? ""];
      for (const element of document.querySelectorAll("*")) {
        for (const name of ["aria-label", "aria-description", "aria-valuetext", "title", "alt", "placeholder"]) said.push(element.getAttribute(name) ?? "");
        if (element.matches("textarea, input:not([type=hidden], [type=file])")) said.push(element.value);
      }
      return said;
    }));
  }
  expect(texts.length, view).toBeGreaterThan(1);
  expect(texts.map((text) => text.match(UUID)?.[0]).filter(Boolean), view).toEqual([]);
}

/** Everything this origin keeps in the browser, as one text. */
const browserStorage = (page) => page.evaluate(async () => {
  const kept = [Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, await caches.keys()];
  for (const { name, version } of await indexedDB.databases()) {
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open(name, version); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    for (const storeName of db.objectStoreNames) {
      const rows = db.transaction(storeName).objectStore(storeName).getAll();
      kept.push([name, storeName, await new Promise((resolve) => { rows.onsuccess = () => resolve(rows.result); })]);
    }
    db.close();
  }
  return JSON.stringify(kept);
});

async function place(page, tool, label, ...at) {
  await pressTool(page, tool);
  await clickMap(page, at);
  await expect(heading(page)).toHaveText(label);
}
async function placeSwitch(page, label, ...at) {
  await press(nav(page, "Equipment"));
  await press(openWindow(page).getByRole("button", { name: "Place 8-port PoE switch" }));
  await clickMap(page, at);
  await expect(heading(page)).toHaveText(label);
}
async function schedule(page) {
  await press(nav(page, "Equipment"));
  const tab = openWindow(page).getByRole("tab", { name: /Project schedule/ });
  if (await tab.count()) await press(tab);
}
async function chooseDevice(page, label) {
  await schedule(page);
  await press(openWindow(page).getByRole("button", { name: `Locate ${label} on Ground floor` }));
  await expect(heading(page)).toHaveText(label);
}
const closeWindow = (page) => page.keyboard.press("Escape");

/** Two cameras, a reader and a switch, a route from the first camera to the switch and a note on that camera. */
async function design(page) {
  // The message goes after 4.5 seconds: held, so that a busy computer finds it still there.
  await holdTimers(page, 4500);
  await place(page, "Camera", "C-01", 0.4, 0.35);
  await expect(page.locator(".toast"), "no message names a number that is not final").toHaveText("Camera placed on Ground floor.");
  await place(page, "Camera", "C-02", 0.6, 0.35);
  await place(page, "Reader", "R-01", 0.4, 0.65);
  await placeSwitch(page, "SW-01", 0.65, 0.65);
  await pressTool(page, "Cable");
  await expect(inspector(page).locator("select").first()).toBeAttached();
  await expectNoIdentifier(page, "the route form");
  await pressIn(inspector(page), "Save route");
  await chooseDevice(page, "C-01");
  await pressIn(inspector(page), "Add device survey note");
  await fillHidden(field(inspector(page), "Survey title"), "Bracket check");
  await pressIn(inspector(page), "Save survey note");
}

/** The route's two ends, not the choices that stand beside them: an Editor's selected options, a Viewer's lines. */
async function expectRouteEnds(page, who) {
  if (who === "Viewer") {
    await expect(inspector(page)).toContainText(/From device.*C-01 — .*To device.*SW-01 — /);
    return;
  }
  await expect(field(inspector(page), "From device").locator("option:checked")).toHaveText(/^C-01 — /);
  await expect(field(inspector(page), "To device").locator("option:checked")).toHaveText(/^SW-01 — /);
}

/** The note, the route, the Equipment and Capacity windows and the coverage views, as the person may see them now. */
async function everyView(page, who) {
  await press(sidebar(page).locator("button", { hasText: "Bracket check" }));
  await expect(sidebar(page).locator(".survey-note-list button small:not(.save-row)")).toHaveText("C-01");
  await expect(inspector(page)).toContainText(/Ground floor · C-01 · /);
  await expectNoIdentifier(page, `${who}: a note on a camera`);

  await press(sidebar(page).locator(".route-sidebar-list button"));
  await expectRouteEnds(page, who);
  await expectNoIdentifier(page, `${who}: a route`);

  await chooseDevice(page, "C-01");
  await expectNoIdentifier(page, `${who}: a camera's properties`);
  await expect(cameraChoices(page)).toHaveText([/^All cameras/, /^C-01 · /, /^C-02 · /]);
  // The second camera: the first is what the view falls back to when no choice is taken.
  await fillHidden(page.locator("#coverage-camera"), await cameraChoices(page).nth(2).getAttribute("value"));
  await expect(page.locator("main.workspace")).toContainText("C-02 · target");
  await expectNoIdentifier(page, `${who}: one camera's coverage`);
  await chooseDevice(page, "SW-01");
  await expectNoIdentifier(page, `${who}: a switch's properties`);

  await schedule(page);
  await expect(openWindow(page).locator(".poc-device-id")).toHaveText(["C-01", "C-02", "R-01", "SW-01"]);
  await expectNoIdentifier(page, `${who}: the schedule`);
  const search = openWindow(page).getByRole("textbox", { name: "Search equipment" });
  await search.fill("c-02");
  await expect(openWindow(page).locator(".poc-device-id")).toHaveText(["C-02"]);
  const identifier = await cameraChoices(page).nth(1).getAttribute("value");
  await search.fill(identifier);
  await expect(openWindow(page).locator(".poc-equipment-row"), "an identifier finds nothing").toHaveCount(0);
  await search.fill("");
  await closeWindow(page);

  await press(nav(page, "Capacity"));
  const capacity = openWindow(page).locator(".capacity-panel");
  await expect(capacity.locator(".capacity-table tbody tr td:first-child strong")).toHaveText([/^C-01 · /, /^C-02 · /]);
  await expect(capacity.locator(".capacity-table tbody tr").first().locator("td").nth(5)).toHaveText("SW-01");
  await expectNoIdentifier(page, `${who}: Capacity, recording`);
  await press(capacity.getByRole("button", { name: /^Switches/ }));
  await expect(capacity.locator(".capacity-switch")).toContainText("1 endpoint · 0 copper uplink ports · C-01");
  await expectNoIdentifier(page, `${who}: Capacity, switches`);
  await press(capacity.getByRole("button", { name: /^Unassigned/ }));
  await expect(capacity.locator(".capacity-table tbody tr td:first-child strong")).toHaveText([/^C-02 · /]);
  await expectNoIdentifier(page, `${who}: Capacity, unassigned`);
  await closeWindow(page);

  await press(sidebar(page).locator(".combined-sidebar-button"));
  await expectNoIdentifier(page, `${who}: combined coverage`);
}

test("Labels: a camera, a switch and a reader of a shared project are shown and searched by their labels, and no identifier is shown anywhere, to an Editor or a Viewer; the exported file names them by their labels and opens with no server; the browser keeps nothing (E01-REQ-34, 50; INV-5)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project, member } = await openedBy(page, playwright, testInfo, "labels", "devicelabels");
  const changes = await changesOf(page);
  await design(page);

  // Every device's identifier, read from the values of a route's choice of ends: they are random, and are what the
  // page's lists choose by.
  await press(sidebar(page).locator(".route-sidebar-list button"));
  const everyIdentifier = await field(inspector(page), "From device").locator("option:not([value=''])").evaluateAll((options) => options.map((option) => option.value));
  expect(everyIdentifier).toEqual(Array(4).fill(expect.stringMatching(UUID)));
  await chooseDevice(page, "C-01");
  const identifiers = await cameraChoices(page).evaluateAll((options) => options.map((option) => option.value).filter((value) => value !== "all"));
  expect(identifiers).toEqual([expect.stringMatching(UUID), expect.stringMatching(UUID)]);
  await expect(markers(page)).toHaveText(["C-01", "C-02", "R-01", "SW-01"]);
  expect(await markers(page).evaluateAll((items) => items.map((item) => item.title.split(" — ")[0]))).toEqual(["C-01", "C-02", "R-01", "SW-01"]);
  await expectNoIdentifier(page, "the map and the lists");

  // A switch that the camera's power exceeds names it in its warning.
  await press(nav(page, "Capacity"));
  await press(openWindow(page).getByRole("button", { name: /^Switches/ }));
  await fillHidden(openWindow(page).getByRole("spinbutton", { name: "SW-01 max PoE per port" }), "1");
  await expect(openWindow(page).locator(".capacity-switch-warning")).toContainText("High-power endpoints: C-01");
  await expectNoIdentifier(page, "Capacity, over a limit");
  await closeWindow(page);
  await everyView(page, "Editor");

  await press(page.getByRole("button", { name: "Export", exact: true, includeHidden: true }));
  await expectNoIdentifier(page, "the export window");
  await openWindow(page).getByRole("button", { name: /Preview PDF/ }).click();
  await expect(openWindow(page).getByRole("button", { name: /Download PDF/ })).toBeVisible();
  await expectNoIdentifier(page, "the report's preview");
  const downloading = page.waitForEvent("download");
  await openWindow(page).getByRole("button", { name: /Download editable project/ }).click();
  const file = await readFile(await (await downloading).path(), "utf8");
  await closeWindow(page);
  const { floors: [floor] } = JSON.parse(file);
  expect(floor.devices.map(({ id, type, label }) => [id, type, label])).toEqual([["C-01", "camera", undefined], ["C-02", "camera", undefined], ["R-01", "reader", undefined], ["SW-01", "switch", undefined]]);
  expect(floor.devices[3].capacity.poePerPortWatts).toBe(1);
  expect(floor.routes.map((route) => [route.fromDeviceId, route.toDeviceId])).toEqual([["C-01", "SW-01"]]);
  expect(floor.surveyNotes.map((note) => note.anchor)).toEqual([{ kind: "device", deviceId: "C-01" }]);
  for (const identifier of identifiers) expect(file.includes(identifier), "no identifier of the page in the file").toBe(false);

  // The devices are saved (project-devices.spec.mjs), and the browser keeps nothing of them.
  expect(changes.sent.length).toBeGreaterThan(0);
  await expect(status(page)).toHaveText("Saved");
  const stored = await browserStorage(page);
  const { accountId } = await page.evaluate(async () => (await fetch("/api/v1/session", { headers: { "x-site-survey-design": "1" } })).json());
  expect(stored.includes(accountId), "the storage was read: it holds whose it is").toBe(true);
  for (const text of [...identifiers, "Bracket check", project.id]) expect(stored.includes(text), "nothing of the project in the browser's storage").toBe(false);

  await setRole(playwright, origin, project, member, "viewer");
  await readAgain(page, member);
  await expect(page.locator(".app-header").getByText("View only", { exact: true })).toHaveCount(1);
  await expectNoIdentifier(page, "Viewer: the map and the lists");
  await everyView(page, "Viewer");
  const afterViewing = await browserStorage(page);
  expect(afterViewing.includes(accountId), "the storage was read again").toBe(true);
  for (const text of [...everyIdentifier, "Bracket check", project.id]) expect(afterViewing.includes(text), "nothing of the project in the browser's storage, for a Viewer too").toBe(false);

  const context = await browser.newContext();
  try {
    await stayLocal(context);
    const other = await context.newPage();
    await openWithoutServer(other, signInServers(testInfo.project.name)[0].origin);
    await expect(other.locator("main.workspace")).toBeVisible();
    // A label written into a file is not this build's, so it is dropped as the file is opened.
    const strayed = JSON.parse(file);
    strayed.floors[0].devices[1].label = "Something else";
    await holdTimers(other, 4500);
    await other.locator('input[type=file][accept=".json"]').setInputFiles({ name: "shared.physec.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(strayed)) });
    await expect(other.locator(".toast")).toHaveText(/Project restored/);
    await expect(markers(other)).toHaveText(["C-01", "C-02", "R-01", "SW-01"]);
    await chooseDevice(other, "C-01");
    await expect(sidebar(other).locator(".survey-note-list button small:not(.save-row)")).toHaveText("C-01");
    await press(sidebar(other).locator(".route-sidebar-list button"));
    await expect(field(inspector(other), "From device")).toHaveValue("C-01");
    await expect(field(inspector(other), "To device")).toHaveValue("SW-01");
  } finally {
    await context.close();
  }
});

test("A route or a wall whose name is emptied is named on the map by its kind, not by its identifier", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "unnamed", "devicelabels");
  await place(page, "Camera", "C-01", 0.4, 0.35);
  await placeSwitch(page, "SW-01", 0.65, 0.65);
  await pressTool(page, "Cable");
  await pressIn(inspector(page), "Save route");
  await fillHidden(field(inspector(page), "Route name"), "");
  await pressTool(page, "Wall");
  await clickMap(page, [0.3, 0.5], [0.45, 0.55]);
  await pressIn(inspector(page), "Save wall");
  // Saved, and not the drawing still under way, which has the same name on the map.
  await expect(inspector(page).getByRole("button", { name: "Remove wall", includeHidden: true })).toHaveCount(1);
  await fillHidden(field(inspector(page), "Wall name"), "");
  await pressTool(page, "Obstacle");
  await clickMap(page, [0.65, 0.25], [0.75, 0.25], [0.75, 0.4]);
  await pressIn(inspector(page), "Save obstruction");
  await expect(inspector(page).getByRole("button", { name: "Remove obstruction", includeHidden: true })).toHaveCount(1);
  await fillHidden(field(inspector(page), "Obstruction name"), "");
  await expect(page.locator('path[aria-label="Obstacle"]')).toHaveCount(1);
  await expect(page.locator('path[aria-label="Cable route"]')).toHaveCount(1);
  await expect(page.locator('path[aria-label="Wall"]')).toHaveCount(1);
  await expectNoIdentifier(page, "a route and a wall without names");
  for (const [name, words] of [["Wall", /^Wall · /], ["Obstacle", /^Obstacle · /], ["Cable route", /^Cable route/]]) {
    await page.locator(`path[aria-label="${name}"]`).dispatchEvent("mouseover");
    await expect(page.locator(".leaflet-tooltip"), name).toHaveText(words);
    await expectNoIdentifier(page, `the tooltip of ${name}`);
    await page.locator(`path[aria-label="${name}"]`).dispatchEvent("mouseout");
    await expect(page.locator(".leaflet-tooltip"), name).toHaveCount(0);
  }
});

test("On Google Maps the marker of a device carries its label, in its text and in its title (a stand-in for the map script; E01-REQ-34)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "google", "devicelabels");
  await place(page, "Camera", "C-01", 0.45, 0.4);
  await placeSwitch(page, "SW-01", 0.6, 0.6);
  await page.route((url) => new URL(url).hostname === "maps.googleapis.com", (route) => route.fulfill({ contentType: "text/javascript", body: GOOGLE_STAND_IN }));
  await pressIn(page.locator(".map-topbar"), "Choose map provider");
  await press(page.locator(".source-menu button", { hasText: "Google Maps" }));
  await openWindow(page).getByLabel("Maps JavaScript API key").fill("made-up-for-this-test");
  await openWindow(page).getByRole("button", { name: "Connect Google Maps" }).click();
  const shown = async () => {
    const frame = await (await page.locator("iframe[title='Google Maps security site map']").elementHandle()).contentFrame();
    return frame.evaluate(() => [...(window.liveMarkers ?? [])].filter(({ options }) => options.label).map(({ options }) => [options.label.text, options.title]));
  };
  await expect.poll(shown).toEqual([["C-01", expect.stringMatching(/^C-01 — /)], ["SW-01", expect.stringMatching(/^SW-01 — /)]]);
});
