import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { controlsOn, editingAmong, listProblems, unseenEditing, unseenReading } from "./editing-controls.mjs";
import { signInServers } from "./playwright.config.mjs";
import {
  SECOND, openWithoutServer, person, secondServerProjects, setUpSecondServer, showBuildings, signInThroughApi, stayLocal,
} from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor as emailForSpec } from "./two-step-helpers.mjs";

// A Viewer sees the project with nothing to edit (Story 2.1, story 4; E01-REQ-27), against the real built Worker, with
// real accounts, projects and memberships on each browser project's second sign-in server. The server holds only
// buildings and floors so far, so a Viewer's project has a design on it only when the person drew it as an Editor and
// became a Viewer with the page open: that is how these tests come to one. Every password here is made up for the test.

test.describe.configure({ timeout: 240_000 });
test.use({ actionTimeout: 20_000 });

const APP = { "x-site-survey-design": "1" };
const VIEW_NOTICE = "This build saves only buildings and floors. Nothing else is kept when a page closes. Do not use it for real project data.";
const EDIT_NOTICE = "This build saves only buildings and floors. Other changes are lost when you close the page. Do not use it for real project data.";
const BECAME_VIEWER = "You can no longer edit this project.";

const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "viewonly");
const mark = (page) => page.locator(".app-header").getByText("View only", { exact: true });
const nav = (page, name) => page.getByRole("navigation", { name: "Project workflow" }).getByRole("button", { name, exact: true });
const map = (page) => page.locator(".leaflet-container");
const openWindow = (page) => page.locator("dialog.modal[open]");
const inspector = (page) => page.locator(".inspector");
const sidebar = (page) => page.locator(".sidebar");
/** The list of buildings and floors, out of sight on a phone too. */
const buildings = (page) => page.locator(".floor-manager");

/** Presses a control as the page has it, wherever a phone's panels lie. */
const press = (locator) => locator.evaluate((element) => element.click());
const pressIn = (place, name) => press(place.getByRole("button", { name, exact: true, includeHidden: true }));
const pressTool = (page, name) => pressIn(page.getByRole("toolbar", { name: "Map drawing tools", includeHidden: true }), `${name} tool`);
/** Sets a field that a phone may have out of sight, and leaves it, as a person would. */
async function fillHidden(locator, value) {
  await locator.evaluate((field, text) => {
    const type = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement : field instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(type.prototype, "value").set.call(field, text);
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  }, value);
}
const field = (place, name) => place.locator(`label:has(> span:text-is("${name}")) :is(input, select, textarea), [aria-label="${name}"]`).first();

/** On a phone the project panel and the properties lie over the map. */
async function clearMap(page) {
  for (const name of ["Project & layers", "Properties"]) {
    const panel = page.getByRole("button", { name, exact: true });
    if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) === "true") await panel.click();
  }
  // No map tile loads in these tests, and the map says so over its middle.
  const message = page.getByRole("button", { name: "Dismiss map message" });
  if (await message.count()) await press(message);
}
/** The place nearest `fx`, `fy` (parts of the map's width and height) where nothing lies over the map. */
async function freePlace(page, fx, fy) {
  // The app slides or zooms the map to what was found or chosen. A place picked before that ends can have a device's
  // marker over it by the time it is pressed, and the press then chooses the device. Leaflet marks the map meanwhile.
  await expect(page.locator(".leaflet-pan-anim, .leaflet-zoom-anim"), "the map has come to rest").toHaveCount(0);
  const place = await map(page).evaluate((element, [x, y]) => {
    const box = element.getBoundingClientRect();
    const free = [];
    for (let left = box.left + 24; left < box.right - 24; left += 10) for (let top = box.top + 24; top < box.bottom - 24; top += 10) {
      const near = [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([dx, dy]) => {
        const over = document.elementFromPoint(left + dx, top + dy);
        return over && element.contains(over) && !over.closest(".leaflet-marker-icon, .leaflet-control");
      });
      if (near) free.push([left, top]);
    }
    const from = ([left, top]) => Math.hypot(left - box.left - box.width * x, top - box.top - box.height * y);
    return free.sort((a, b) => from(a) - from(b))[0];
  }, [fx, fy]);
  expect(place, "a free place on the map").toBeTruthy();
  return place;
}
async function clickMap(page, ...places) {
  for (const place of places) {
    await clearMap(page);
    await page.mouse.click(...await freePlace(page, ...place));
    // Two clicks at once would be a double click, which zooms.
    await page.waitForTimeout(350);
  }
}
async function drag(page, [x, y], [dx, dy]) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
}
const centreOf = async (locator) => { const box = await locator.boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; };

/** A drawing of `width` by `height`, made in the page. */
async function drawingFile(page, name, width = 80, height = 60) {
  const data = await page.evaluate(([w, h]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff"; context.fillRect(0, 0, w, h);
    context.strokeRect(4, 4, w - 8, h - 8);
    return canvas.toDataURL("image/png").split(",")[1];
  }, [width, height]);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

/** Gives `member` the role `role` in `project`, or takes them out of it with null, as SECOND from outside the page. */
async function setRole(playwright, origin, project, member, role) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: api }, origin, SECOND);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { members } = await (await api.get(`${origin}/api/v1/project/members?projectId=${project.id}`, { headers: APP })).json();
    const { accountId: memberId, version } = members.find(({ name }) => name === member.name);
    const reply = await api.post(`${origin}/api/v1/project/members/${role === null ? "remove" : "role"}`, {
      headers: { origin, ...APP }, data: { accountId, projectId: project.id, memberId, version, ...(role === null ? {} : { role }) },
    });
    expect(reply.status(), "a member's role change through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Has the open page read its project again, as it does by itself after a session that ended and a new sign-in. */
async function readAgain(page, member) {
  await setVisibility(page, "hidden");
  await page.context().clearCookies();
  await setVisibility(page, "visible");
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project");
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await reply;
}

/** A project with `role` in it for a new account, open in `page`. */
async function openAs(page, playwright, testInfo, label, role) {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`View only ${label} ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor(label, testInfo), name: `View only ${label}`, projects: [{ projectId: project.id, role }] });
  await signInThroughApi(page.context(), origin, member);
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(page.locator("main.workspace")).toBeVisible();
  const change = async (next) => {
    await setRole(playwright, origin, project, member, next);
    await readAgain(page, member);
    await expect(mark(page)).toHaveCount(next === "viewer" ? 1 : 0);
  };
  return { origin, project, member, becomeViewer: () => change("viewer"), becomeEditor: () => change("editor") };
}

async function chooseDevice(page, id) {
  await press(nav(page, "Equipment"));
  const schedule = openWindow(page).getByRole("tab", { name: /Project schedule/ });
  if (await schedule.count()) await press(schedule);
  await press(openWindow(page).getByRole("button", { name: new RegExp(`^Locate ${id} on`) }));
  await expect(inspector(page).getByRole("heading", { level: 1, includeHidden: true })).toHaveText(id);
}

/** Puts one of everything on the ground floor, as an Editor, by the app's own controls. */
async function drawDesign(page) {
  await page.locator('input[type=file][accept*="application/pdf"]').setInputFiles(await drawingFile(page, "Ground.png"));
  await expect(page.locator(".physec-plan-image")).toHaveCount(1);
  // Small enough for the drawing's corner to be on the map at a phone's width.
  await fillHidden(field(inspector(page), "Width"), "50");
  for (const [tool, id, ...place] of [["Camera", "C-01", 0.45, 0.35], ["Reader", "R-01", 0.75, 0.6]]) {
    await pressTool(page, tool);
    await clickMap(page, place);
    await expect(inspector(page).getByRole("heading", { level: 1, includeHidden: true })).toHaveText(id);
  }
  await press(nav(page, "Equipment"));
  await press(openWindow(page).getByRole("button", { name: "Place 8-port PoE switch" }));
  await clickMap(page, [0.7, 0.3]);
  await expect(inspector(page).getByRole("heading", { level: 1, includeHidden: true })).toHaveText("SW-01");

  await pressTool(page, "Cable");
  await clickMap(page, [0.6, 0.5]);
  await pressIn(inspector(page), "Save route");
  await pressTool(page, "Wall");
  await clickMap(page, [0.35, 0.5], [0.55, 0.6]);
  await pressIn(inspector(page), "Save wall");
  await pressTool(page, "Obstacle");
  await clickMap(page, [0.5, 0.2], [0.6, 0.2], [0.55, 0.3]);
  await pressIn(inspector(page), "Save obstruction");
  await pressTool(page, "Zone");
  await clickMap(page, [0.4, 0.3], [0.65, 0.35], [0.5, 0.55]);
  await pressIn(inspector(page), "Save zone");
  await fillHidden(field(inspector(page), "DORI target"), "detect");
  await pressTool(page, "Coverage");
  await pressIn(inspector(page), "Draw area");
  await clickMap(page, [0.35, 0.25], [0.7, 0.3], [0.55, 0.65]);
  await pressIn(inspector(page), "Finish area");

  await pressTool(page, "Survey");
  await clickMap(page, [0.45, 0.65]);
  await fillHidden(field(inspector(page), "Survey title"), "Site visit");
  await pressIn(inspector(page), "Add measurement");
  await fillHidden(field(inspector(page), "Measurement 1"), "Ceiling");
  await fillHidden(field(inspector(page), "Value"), "3.4");
  await inspector(page).locator("input[type=file]").setInputFiles(await drawingFile(page, "Ceiling.png"));
  await expect(inspector(page).locator(".survey-photo")).toHaveCount(1);
  await pressIn(inspector(page), "Save survey note");
  await chooseDevice(page, "C-01");
  await pressIn(inspector(page), "Add device survey note");
  await fillHidden(field(inspector(page), "Survey title"), "Device check");
  await pressIn(inspector(page), "Save survey note");

  await press(nav(page, "Materials"));
  await pressIn(openWindow(page), "Add accessory");
  await field(openWindow(page), "Description").fill("Junction box");
  await field(openWindow(page), "Unit cost (USD)").fill("12");
  await openWindow(page).getByRole("button", { name: "Add line" }).click();
  await expect(openWindow(page).getByRole("row", { name: /Junction box/ })).toBeVisible();
  await closeWindow(page);
}
async function closeWindow(page) {
  await pressIn(openWindow(page), "Close dialog");
  await expect(openWindow(page)).toHaveCount(0);
}
/** Adds a second floor, and shows the first again. */
async function addSecondFloor(page) {
  await showBuildings(page);
  await buildings(page).getByRole("button", { name: "Manage" }).click();
  await buildings(page).getByRole("button", { name: "Add floor" }).click();
  await buildings(page).getByRole("textbox").fill("Level 2");
  await buildings(page).getByRole("textbox").press("Enter");
  await expect(buildings(page).locator(".floor-select")).toHaveCount(2);
  await expect(buildings(page).locator('.floor-select[aria-current="page"]')).toContainText("Level 2");
  await pressIn(buildings(page), "Done");
  await chooseFloor(page, "Ground floor");
}
async function chooseFloor(page, name) {
  await press(buildings(page).locator(".floor-select", { hasText: name }));
  await expect(page.locator('.floor-select[aria-current="page"]')).toContainText(name);
}

/** Goes through every tab, panel, inspector and window that both an Editor and a Viewer have; `look` is given each. */
async function visitAll(page, look) {
  await press(page.locator(".app-header .brand"));
  await look("the plan");
  for (const [list, name] of [[".zone-sidebar-list", "Zone 1"], [".survey-note-list", "Site visit"], [".survey-note-list", "Device check"],
    [".barrier-sidebar-list", "Wall 1"], [".barrier-sidebar-list", "Obstruction 1"], [".route-sidebar-list", "Cable route 1"]]) {
    await press(sidebar(page).locator(`${list} button`, { hasText: name }));
    await look(name);
    if (name === "Zone 1") {
      await chooseDevice(page, "C-01");
      await look("a camera, with a zone shown");
      await press(page.getByRole("button", { name: "Close zone overlay", includeHidden: true }));
    }
    if (name === "Site visit") {
      await pressIn(inspector(page), "Preview photo 1, Ceiling.png");
      await look("a survey photo");
    }
  }
  for (const id of ["C-01", "R-01", "SW-01"]) { await chooseDevice(page, id); await look(id); }
  await pressTool(page, "Coverage");
  await look("combined coverage");
  await chooseDevice(page, "C-01");
  await look("a camera, with combined coverage shown");
  await fillHidden(page.getByLabel("Coverage view"), "C-01");
  await pressIn(page.locator(".coverage-map-card"), "DORI");
  await look("DORI");
  await pressIn(page.locator(".coverage-map-card"), "Visibility");

  for (const [tab, title] of [["Overview", null], ["Revisions", "Design revisions"], ["Equipment", "Equipment"], ["Materials", "Bill of materials"],
    ["Capacity", "Capacity planning"], ["Review", "Review the design"]]) {
    await press(nav(page, tab));
    if (title) await expect(openWindow(page)).toHaveAttribute("aria-label", title);
    await look(tab);
    if (tab === "Capacity") {
      for (const view of [/^Switches/, /^Unassigned/]) { await press(openWindow(page).getByRole("button", { name: view })); await look(`${tab}: ${view}`); }
    }
    await closeWindow(page);
  }
  await pressIn(page.locator(".app-header"), "Export");
  await look("Export");
  await pressIn(openWindow(page), "Preview PDF");
  await expect(openWindow(page).getByRole("button", { name: "Download PDF" })).toBeVisible({ timeout: 60_000 });
  await look("the report");
  await closeWindow(page);
  await pressIn(page.locator(".map-topbar"), "Choose map provider");
  await look("the map's sources");
  await press(page.locator(".source-menu button", { hasText: "Google Maps" }));
  await look("the Google Maps key");
  await closeWindow(page);
  // The address service, answered here: no request leaves the computer.
  await page.route((url) => new URL(url).hostname === "photon.komoot.io", (route) => route.fulfill({
    contentType: "application/json", headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify({ features: [{ geometry: { type: "Point", coordinates: [-87.6366, 41.8898] }, properties: { name: "Test Hall", street: "Example Street 1", city: "Springfield" } }] }),
  }));
  await fillHidden(page.getByLabel("Search address or coordinates"), "Test Hall");
  await pressIn(page.locator(".map-topbar"), "Search property");
  await expect(page.locator(".address-results li")).toHaveCount(1);
  await look("the addresses found");
  await pressIn(page.locator(".address-results"), "Dismiss search results");
  await fillHidden(page.getByLabel("Search address or coordinates"), "41.8898, -87.6366");
  await pressIn(page.locator(".map-topbar"), "Search property");
  await expect(page.locator(".property-found")).toHaveCount(1);
  await look("a property found");
  await press(page.getByRole("button", { name: "Dismiss located property", includeHidden: true }));
  await pressTool(page, "Measure");
  await clickMap(page, [0.4, 0.4], [0.6, 0.6]);
  await expect(page.locator(".measurement")).toContainText(/[1-9][\d.]* m/);
  await look("a measurement");
  await pressIn(page.locator(".measurement"), "Clear measurement");
  await chooseFloor(page, "Level 2");
  await expect(page.locator(".blank-floor-card")).toHaveCount(1);
  await look("an empty floor");
  await chooseFloor(page, "Ground floor");
}

/** Goes through what only an Editor has: forms, drawings under way, confirmations and the import. */
async function visitEditing(page, look) {
  const list = buildings(page);
  await showBuildings(page);
  await pressIn(list, "Manage");
  for (const name of ["Rename Building A", "Rename floor Ground floor", "Add floor", "Add building"]) {
    await press(list.getByRole("button", { name, exact: true, includeHidden: true }).first());
    await look(name);
    await pressIn(list, "Cancel");
  }
  await pressIn(list, "Done");

  await press(page.locator(".app-header .brand"));
  await look("the plan");
  await press(inspector(page).getByRole("tab", { name: "Details", includeHidden: true }));
  await look("the plan's details");
  await press(inspector(page).getByRole("tab", { name: "Alignment", includeHidden: true }));
  await pressIn(inspector(page), "Two-point alignment");
  await look("alignment: the plan");
  const pointsPicked = (count) => expect(page.locator(".alignment-points .picked")).toHaveCount(count);
  // The map moves to the drawing first; a point counts only inside it.
  await page.waitForTimeout(700);
  const onDrawing = (u, v) => page.evaluate(([x, y]) => {
    const [plan, box] = [".physec-plan-image", ".leaflet-container"].map((selector) => document.querySelector(selector).getBoundingClientRect());
    return [(plan.left + plan.width * x - box.left) / box.width, (plan.top + plan.height * y - box.top) / box.height];
  }, [u, v]);
  await clickMap(page, await onDrawing(0.3, 0.4));
  await pointsPicked(1);
  await clickMap(page, await onDrawing(0.7, 0.6));
  await pointsPicked(2);
  await pressIn(inspector(page), "Match building");
  await look("alignment: the building");
  await pressIn(inspector(page), "View plan points");
  await look("alignment: the plan's points shown");
  await pressIn(inspector(page), "Hide plan points");
  await clickMap(page, [0.4, 0.4]);
  await pointsPicked(1);
  await clickMap(page, [0.62, 0.5]);
  await expect(inspector(page).locator(".alignment-summary")).toHaveCount(1);
  await look("alignment: the preview");
  await pressIn(inspector(page), "Apply alignment");
  await look("the plan, aligned");
  await pressIn(inspector(page), "Undo last alignment");
  await pressIn(inspector(page), "Lock alignment");
  await pressIn(inspector(page), "Hide plan");
  await look("the plan, locked and hidden");
  await pressIn(inspector(page), "Show plan");
  await pressIn(inspector(page), "Unlock alignment");

  for (const [name, edit] of [["Wall 1", "Edit shape"], ["Obstruction 1", "Edit shape"], ["Cable route 1", "Edit path"], ["Zone 1", "Redraw boundary"]]) {
    await press(sidebar(page).locator("button", { hasText: name }));
    if (name === "Zone 1") {
      await pressIn(inspector(page), "Remove zone");
      await look("removing a zone");
      await pressIn(inspector(page), "Keep");
    }
    await pressIn(inspector(page), edit);
    await look(`${name}: ${edit}`);
    await pressIn(inspector(page), "Cancel");
  }
  await pressTool(page, "Coverage");
  await pressIn(inspector(page), "Edit boundary");
  await look("the analysis boundary");
  await pressIn(inspector(page), "Redraw area");
  await look("drawing the analysis boundary");
  await pressIn(inspector(page), "Cancel");
  await press(sidebar(page).locator(".survey-note-list button", { hasText: "Site visit" }));
  await pressIn(inspector(page), "Delete note");
  await look("deleting a survey note");
  await chooseDevice(page, "C-01");
  await fillHidden(inspector(page).getByLabel("Camera aspect ratio"), "custom");
  await look("a custom aspect ratio");

  await press(nav(page, "Equipment"));
  await press(openWindow(page).getByRole("tab", { name: /Project schedule/ }));
  await look("the schedule");
  await closeWindow(page);
  await press(nav(page, "Materials"));
  await pressIn(openWindow(page), "Edit Junction box");
  await look("an estimate line");
  await closeWindow(page);
  await pressIn(sidebar(page), "Import site plan");
  await look("the import");
  await press(openWindow(page).getByRole("button", { name: "Try a sample PDF drawing set" }));
  await expect(openWindow(page).getByRole("button", { name: /^Use page/ })).toBeEnabled({ timeout: 60_000 });
  await look("a PDF's pages");
  await closeWindow(page);
}

// Faults of the prototype's own parts, older than this story and the same on an Editor's page: each rule passes over
// these elements and no others, so what the story added is judged by every rule.
const OLDER_FAULTS = {
  "color-contrast": [
    ".floor-manager *:not(.floor-refused, .floor-refused *)", ".breadcrumb > span", ".stage-badge", ".nav-caption", ".tool-dock button > span", ".basemap-style > button", ".canvas-note", ".canvas-note *", ".compact-panels > button[aria-pressed=true]",
    ".leaflet-control-attribution", ".plan-select small", ".plan-opacity", ".combined-sidebar-button small", ".workspace-label small",
    ".eyebrow", ".combined-eyebrow", ".inspector-header > p", ".combined-panel-heading > p", ".proposed-badge", ".device-heading strong", ".device-heading small", ".note > span",
    ".route-path-summary span", ".route-length-row span", ".route-estimate-note > span", ".barrier-shape-summary span", ".barrier-inspector-note > span",
    ".combined-metric-detail > span", ".combined-common-plane-note", ".combined-boundary-note", ".survey-photo-preview figcaption",
    ".source-menu small", ".address-results small", ".search-credit", ".search-credit a", ".property-found > p", ".measurement > span",
  ],
  "label-content-name-mismatch": [".floor-select", ".map-source"],
  "aria-prohibited-attr": ["path.leaflet-interactive"],
  "definition-list": [".estimate-breakdown"],
};
/** No serious or critical axe fault on the whole page, but for those older ones. */
async function expectAccessiblePage(page, where) {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page }).analyze();
  const faults = [];
  for (const { id, impact, nodes } of violations.filter(({ impact }) => impact === "serious" || impact === "critical")) {
    for (const { target } of nodes) {
      const older = (OLDER_FAULTS[id] ?? []).join(", ");
      if (older && await page.locator(target.join(" ")).first().evaluate((element, selectors) => element.matches(selectors), older)) continue;
      faults.push(`${id} (${impact}): ${target.join(" ")}`);
    }
  }
  // Soft, so that one run names the faults of every view.
  expect.soft(faults, `axe, ${where}`).toEqual([]);
}

/** What the properties say of the item chosen, by label. */
const valuesShown = (page) => inspector(page).locator(".item-values > div").evaluateAll((rows) => Object.fromEntries(rows.map((row) => [row.querySelector("dt").textContent, row.querySelector("dd").textContent])));

/** The project's file as an Editor exports it, without the time of the export. */
async function exported(page) {
  await pressIn(page.locator(".app-header"), "Export");
  const download = page.waitForEvent("download");
  await openWindow(page).getByRole("button", { name: "Download editable project (JSON)" }).click();
  const file = JSON.parse(readFileSync(await (await download).path(), "utf8"));
  await closeWindow(page);
  delete file.exportedAt;
  return file;
}

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("Every control: each one an Editor is shown is in the one list of controls, and a Viewer of the same design has none of those that edit, in any tab, panel, inspector or window (E01-REQ-27; axe)", async ({ page, playwright }, testInfo) => {
  test.setTimeout(480_000);
  const { becomeViewer } = await openAs(page, playwright, testInfo, "walk", "editor");
  await expect(mark(page)).toHaveCount(0);
  await expect(page.locator(".shared-project-notice")).toContainText(EDIT_NOTICE);
  await addSecondFloor(page);
  await drawDesign(page);

  const editors = new Map();
  const lookAsEditor = async (where) => { for (const control of await controlsOn(page)) if (!editors.has(control)) editors.set(control, where); };
  await visitAll(page, lookAsEditor);
  await visitEditing(page, lookAsEditor);
  const withPlace = (seen) => (problem) => `${problem} (${seen.get(problem.replace(/^in .+?: /, ""))})`;
  expect(listProblems([...editors.keys()]).map(withPlace(editors)), "put each of these controls in one of the lists of editing-controls.mjs").toEqual([]);
  expect(unseenEditing([...editors.keys()]), "entries of EDITING that no control of an Editor matches").toEqual([]);
  // The comparison does see a control that nobody listed, on screen or not.
  await page.locator(".sidebar-main").evaluate((element) => element.insertAdjacentHTML("beforeend", '<button id="unlisted">Clear this floor</button>'));
  expect(listProblems(await controlsOn(page))).toEqual(["in neither list: sidebar / button / Clear this floor"]);
  await page.locator("#unlisted").evaluate((element) => element.remove());

  await becomeViewer();
  await expect(page.locator(".shared-project-notice")).toContainText(VIEW_NOTICE);
  const viewers = new Map();
  await visitAll(page, async (where) => {
    await expect(mark(page), where).toHaveCount(1);
    const controls = await controlsOn(page);
    for (const control of controls) if (!viewers.has(control)) viewers.set(control, where);
    expect(editingAmong(controls), `editing controls for a Viewer: ${where}`).toEqual([]);
    // No group, list or menu is left with nothing in it (the headings are compared for a new project, below).
    expect(await page.locator(".app").evaluate((app) => [...app.querySelectorAll(".camera-dori-settings, .survey-device-section, [role=group], [role=toolbar], [role=tablist], nav, ul, dl, form, fieldset, .barrier-sidebar-list, .route-sidebar-list, .survey-note-list, .survey-actions, .zone-actions, .route-actions, .barrier-actions")]
      .filter((element) => element.childElementCount === 0).map((element) => element.className || element.tagName)), `left empty: ${where}`).toEqual([]);
    await expectAccessiblePage(page, where);
    await page.screenshot({ path: testInfo.outputPath(`viewer-${viewers.size}-${where.replace(/\W+/g, "-")}.png`) });
  });
  expect(listProblems([...viewers.keys()]).map(withPlace(viewers))).toEqual([]);
  expect(unseenReading([...viewers.keys()]), "entries of READING that no control of a Viewer matches").toEqual([]);
});

test("New Viewer: 'View only' shows, floors are switched and read, and nothing offers to add, move, rename or delete; the empty floor says so (E01-REQ-27; axe)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`View only new ${testInfo.project.name}`]);
  const editor = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: editor }, origin, SECOND);
    const { accountId } = await (await editor.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { buildings: [building] } = await (await editor.get(`${origin}/api/v1/project?id=${project.id}`, { headers: APP })).json();
    const added = await editor.post(`${origin}/api/v1/project/change`, { headers: { origin, ...APP }, data: {
      projectId: project.id, accountId, operationId: `${new Date().toISOString().slice(0, 19)}Z.${crypto.randomUUID()}`,
      changes: [{ action: "add", item: "floor", id: crypto.randomUUID(), buildingId: building.id, name: "Level 2" }],
    } });
    expect(added.status(), "adding a floor through the API").toBe(200);
  } finally {
    await editor.dispose();
  }
  const viewer = await person(playwright, origin, { email: emailFor("new", testInfo), name: "View only new", projects: [{ projectId: project.id, role: "viewer" }] });
  await signInThroughApi(page.context(), origin, viewer);
  const changes = [];
  page.on("request", (request) => { if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/v1/project")) changes.push(request.url()); });
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(mark(page)).toBeVisible();
  // Whole on screen, at a phone's width too, with the menu beside it.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "the header does not widen the page").toBeLessThanOrEqual(0);
  for (const part of [mark(page), page.locator(".account-trigger")]) {
    const box = await part.boundingBox();
    expect(box.x >= 0 && box.x + box.width <= page.viewportSize().width, "on screen").toBe(true);
  }
  await expect(page.locator(".shared-project-notice")).toContainText(VIEW_NOTICE);
  await expect(page.locator(".blank-floor-card")).toContainText("No drawing or devices on this floor yet.");
  await page.screenshot({ path: testInfo.outputPath("new.png") });
  await expectAccessiblePage(page, "a new project");
  expect(editingAmong(await controlsOn(page))).toEqual([]);
  await showBuildings(page);
  await expect(page.locator(".sidebar h2")).toHaveText(["Project", "Security layers"]);
  await expect(page.locator(".floor-select")).toHaveCount(2);
  await buildings(page).getByRole("button", { name: /^Level 2/ }).click();
  await expect(page.locator('.floor-select[aria-current="page"]')).toContainText("Level 2");
  await showBuildings(page);
  await page.screenshot({ path: testInfo.outputPath("new-panel.png") });
  await expectAccessiblePage(page, "a new project's floors");
  for (const [tab, text] of [["Equipment", "No equipment placed yet"], ["Materials", "No estimate lines yet"], ["Capacity", "No cameras yet."]]) {
    await press(nav(page, tab));
    await expect(openWindow(page).getByText(text)).toBeVisible();
    await expectAccessiblePage(page, `${tab}, empty`);
    expect(editingAmong(await controlsOn(page)), tab).toEqual([]);
    await closeWindow(page);
  }
  expect(changes).toEqual([]);
});

/** Where everything on the map is, from the middle of the drawing: dragging the map itself changes none of it. */
async function placesOnMap(page) {
  return page.evaluate(() => {
    const middle = (element) => { const box = element.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; };
    const plan = document.querySelector(".physec-plan-image");
    const [x, y] = middle(plan);
    const places = { drawing: [plan.offsetWidth, plan.offsetHeight] };
    for (const marker of document.querySelectorAll(".physec-device-marker, .physec-survey-marker")) { const at = middle(marker); places[marker.title] = [at[0] - x, at[1] - y]; }
    // The analysis boundary is left out: it is drawn only while no zone is shown.
    for (const path of document.querySelectorAll("path.physec-barrier-shape, path.physec-route-line, path[aria-label^='Zone']")) { const at = middle(path); places[path.getAttribute("aria-label")] = [at[0] - x, at[1] - y]; }
    return Object.fromEntries(Object.entries(places).map(([name, at]) => [name, at.map(Math.round)]));
  });
}
async function expectPlaces(page, before, what) {
  // The same view again: a shape partly out of view is drawn only in part.
  await pressIn(page.locator(".map-controls"), "Fit plan");
  await page.waitForTimeout(600);
  const now = await placesOnMap(page);
  expect(Object.keys(now), what).toEqual(Object.keys(before));
  for (const [name, at] of Object.entries(before)) for (const axis of [0, 1]) expect(Math.abs(now[name][axis] - at[axis]), `${what}: ${name}`).toBeLessThanOrEqual(2);
}
const dropDrawing = async (page, name) => {
  const { buffer, mimeType } = await drawingFile(page, name);
  return page.locator(".map-viewport").evaluate((element, [data, type, title]) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([Uint8Array.from(atob(data), (character) => character.charCodeAt(0))], title, { type }));
    const event = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  }, [buffer.toString("base64"), mimeType, name]);
};

test("Nothing changes: a Viewer's undo, redo and delete keys, drags of a device, the drawing, its corner and the other shapes, a dropped image, and even a control kept from before leave the design as it was, with no request; an Editor again finds the same design and every control (E01-REQ-27)", async ({ page, playwright }, testInfo) => {
  const { becomeViewer, becomeEditor } = await openAs(page, playwright, testInfo, "nothing", "editor");
  await drawDesign(page);
  await clearMap(page);
  await press(page.locator(".app-header .brand"));
  await clearMap(page);
  // A device that nothing lies over.
  const title = await page.locator(".physec-device-marker").evaluateAll((markers) => markers.find((marker) => {
    const box = marker.getBoundingClientRect();
    return marker.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
  })?.title);
  const camera = page.locator(`.physec-device-marker[title="${title}"]`);
  // The same drag by an Editor does move it.
  const unmoved = await placesOnMap(page);
  await drag(page, await centreOf(camera), [30, 24]);
  await expect.poll(async () => JSON.stringify(await placesOnMap(page))).not.toBe(JSON.stringify(unmoved));
  await chooseDevice(page, "C-01");
  await fillHidden(field(inspector(page), "C-01 stream bitrate"), "2.048");
  // Two handlers of an Editor's controls, kept: as a control that this story missed, or one pressed a moment before.
  await inspector(page).evaluate((element) => {
    const props = (control) => control[Object.keys(control).find((key) => key.startsWith("__reactProps$"))];
    const remove = [...element.querySelectorAll("button")].find((button) => button.textContent.startsWith("Remove device"));
    const name = [...element.querySelectorAll("label")].find((label) => label.textContent === "Device name").querySelector("input");
    window.kept = { remove: props(remove).onClick, rename: props(name).onChange };
  });
  const before = await exported(page);
  expect(before.floors[0].devices).toHaveLength(3);
  await becomeViewer();
  const requests = [];
  page.on("request", (request) => { if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/api/v1/project")) requests.push(request.url()); });
  // What was entered reads the same, as text.
  const [floor] = before.floors;
  const [wall] = floor.barriers;
  const cameraDrawn = floor.devices.find(({ id }) => id === "C-01");
  await chooseDevice(page, "C-01");
  expect(await valuesShown(page)).toEqual({
    "Lens focal length": "4 mm", "Horizontal FOV": "77.32°", "Mounting height": "3.2 m", "Tilt downward": `${cameraDrawn.tilt}°`,
    "Target plane height": `${cameraDrawn.targetHeight ?? 0} m`, "Analysis distance": "28 m", "Aim / bearing": `${cameraDrawn.bearing}°`,
    "Horizontal stream resolution": "2688 px", "Sensor width": "6.4 mm", "Aspect ratio": "16:9",
    "Stream bitrate": "2.048 Mbps", "Recording time": "100%", "PoE allocation": `${cameraDrawn.capacity.poeWatts} W`,
    "Device name": "4 MP varifocal dome", "Model / specification": "Generic 4 MP dome", "Installation status": "Proposed · include in materials",
    "Mounting / installation": "Ceiling", "Design intent": "Not set", "Installation notes": "Not set",
  });
  await chooseDevice(page, "SW-01");
  expect(await valuesShown(page)).toMatchObject({ "Copper ports": "8", "PoE ports": "8", "Model / specification": "Generic managed PoE switch" });
  for (const [name, values] of [
    ["Wall 1", { "Height above floor": `${wall.height} m`, "Blocks camera views": "Yes" }],
    ["Cable route 1", { "From device": "C-01 — 4 MP varifocal dome", "To device": "SW-01 — 8-port PoE switch", "Slack allowance": "10%" }],
    ["Zone 1", { "Zone type": "Other area", "DORI target": "Detect", "Required zone coverage": "90%" }],
  ]) {
    await press(sidebar(page).locator("button", { hasText: name }));
    expect(await valuesShown(page), name).toEqual(values);
  }
  await press(sidebar(page).locator("button", { hasText: "Site visit" }));
  await expect(inspector(page).locator(".survey-measurements")).toHaveText("Ceiling: 3.4 m");
  await press(page.locator(".app-header .brand"));
  expect(await valuesShown(page)).toMatchObject({ Building: "Building A", Level: "Ground floor", Dimensions: "50.0 × 37.5 m", Rotation: "0°", Alignment: "Not locked" });

  await clearMap(page);
  await pressIn(page.locator(".map-controls"), "Fit plan");
  await page.waitForTimeout(700);
  const places = await placesOnMap(page);

  await page.evaluate(() => document.activeElement?.blur());
  // Not Backspace, with which the WebKit of these tests leaves the page.
  for (const key of ["Control+z", "Meta+z", "Control+y", "Control+Shift+z", "Delete", "ArrowUp", "ArrowLeft", "w", "z", "c"]) await page.keyboard.press(key);
  await expectPlaces(page, places, "keys");
  await camera.focus();
  for (const key of ["Delete", "ArrowRight", "Control+z"]) await page.keyboard.press(key);
  await expectPlaces(page, places, "keys on the device");

  const corner = async (selector, [x, y]) => { const box = await page.locator(selector).last().boundingBox(); return [box.x + box.width * x, box.y + box.height * y]; };
  const dragged = [];
  for (const [what, choose, at] of [
    ["the device", async () => {}, () => centreOf(camera)],
    ["the drawing", () => press(page.locator(".app-header .brand")), () => corner(".physec-plan-image", [0.5, 0.5])],
    ["the drawing's corner", () => press(page.locator(".app-header .brand")), () => corner(".physec-plan-image", [1, 1])],
    ["the wall's end", () => press(sidebar(page).locator("button", { hasText: "Wall 1" })), () => corner("path.physec-barrier-shape", [0, 0])],
    ["the route's bend", () => press(sidebar(page).locator("button", { hasText: "Cable route 1" })), () => corner("path.physec-route-line", [0.5, 1])],
    ["the zone's corner", () => press(sidebar(page).locator("button", { hasText: "Zone 1" })), () => corner("path.physec-coverage-area", [0, 0])],
  ]) {
    await choose();
    await clearMap(page);
    // The camera's own title for a drag to aim it, and every corner, are gone too.
    await expect(page.locator(".leaflet-marker-draggable, .physec-map-handle, .physec-route-handle, .physec-barrier-handle, .physec-coverage-area-handle")).toHaveCount(0);
    const from = await at();
    const onMap = await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest(".leaflet-container")), from);
    if (onMap) { dragged.push(what); await drag(page, from, [26, 18]); }
    await page.waitForTimeout(400);
    await expectPlaces(page, places, what);
  }
  expect(dragged, "what the ticket names was under the pointer, and most of the rest").toEqual(expect.arrayContaining(["the device", "the drawing's corner"]));
  expect(dragged.length).toBeGreaterThanOrEqual(4);

  expect(await dropDrawing(page, "Dropped.png"), "the browser does not open the file instead").toBe(true);
  await page.waitForTimeout(500);
  await expect(sidebar(page).locator(".plan-select")).toContainText("Ground.png");
  await page.evaluate(() => { window.kept.rename({ target: { value: "Renamed by a Viewer" } }); window.kept.remove(); });
  await page.waitForTimeout(500);
  await expectPlaces(page, places, "controls kept from before");
  await chooseDevice(page, "C-01");
  await expect(inspector(page)).not.toContainText("Renamed by a Viewer");

  // The Viewer hides the drawing for themselves.
  await pressIn(sidebar(page), "Hide site plan");
  await expect(page.locator(".physec-plan-image")).toHaveCount(0);
  await pressIn(sidebar(page), "Show site plan");
  await expect(page.locator(".physec-plan-image")).toHaveCount(1);
  await pressIn(sidebar(page), "Hide site plan");
  const csv = page.waitForEvent("download");
  await press(nav(page, "Materials"));
  await openWindow(page).getByRole("button", { name: "Export materials CSV" }).click();
  expect(readFileSync(await (await csv).path(), "utf8")).toContain("Junction box");
  await closeWindow(page);
  expect(requests).toEqual([]);

  await becomeEditor();
  await expect(page.locator(".shared-project-notice")).toContainText(EDIT_NOTICE);
  await expect(page.locator(".physec-plan-image"), "hidden for the Viewer alone").toHaveCount(1);
  expect(await exported(page)).toEqual(before);
  await expect(page.locator(".leaflet-marker-draggable").first()).toBeAttached();
  await dropDrawing(page, "Dropped.png");
  await expect(sidebar(page).locator(".plan-select")).toContainText("Dropped.png");
  await pressIn(page.locator(".workflow-nav"), "Undo");
  await expect(sidebar(page).locator(".plan-select")).toContainText("Ground.png");
});

test("Role changed while something is half done: a drawing, a form or a window for editing ends, the design and the focus stay sensible, and an Editor again can go on (E01-REQ-27)", async ({ page, playwright }, testInfo) => {
  test.setTimeout(480_000);
  const { becomeViewer, becomeEditor } = await openAs(page, playwright, testInfo, "halfway", "editor");
  await drawDesign(page);
  const design = await exported(page);
  const halfDone = {
    "a wall": async () => { await pressTool(page, "Wall"); await clickMap(page, [0.4, 0.4]); },
    "a wall's new shape": async () => { await press(sidebar(page).locator("button", { hasText: "Wall 1" })); await pressIn(inspector(page), "Edit shape"); },
    "a zone": async () => { await pressTool(page, "Zone"); await clickMap(page, [0.4, 0.4]); },
    "an analysis area": async () => { await pressTool(page, "Coverage"); await pressIn(inspector(page), "Redraw area"); },
    "a cable route": async () => { await pressTool(page, "Cable"); await clickMap(page, [0.4, 0.4]); },
    "an alignment": async () => { await press(page.locator(".app-header .brand")); await pressIn(inspector(page), "Two-point alignment"); },
    "a survey note": async () => { await chooseDevice(page, "C-01"); await pressIn(inspector(page), "Add device survey note"); await fillHidden(field(inspector(page), "Survey title"), "Never kept"); },
    "a device to place": async () => { await pressTool(page, "Camera"); },
    "the import": async () => { await pressIn(sidebar(page), "Import site plan"); },
    "a floor's name": async () => { await showBuildings(page); await pressIn(buildings(page), "Manage"); await pressIn(buildings(page), "Rename floor Ground floor"); await buildings(page).getByRole("textbox").fill("Never saved"); },
    "a device's name": async () => {
      await chooseDevice(page, "C-01");
      const properties = page.getByRole("button", { name: "Properties", exact: true });
      if (!(await field(inspector(page), "Device name").isVisible())) await properties.click();
      await field(inspector(page), "Lens focal length").fill("9");
    },
  };
  for (const [what, begin] of Object.entries(halfDone)) {
    await begin();
    await becomeViewer();
    await expect(page.locator(".toast"), what).toHaveText(BECAME_VIEWER);
    expect(editingAmong(await controlsOn(page)), what).toEqual([]);
    await expect(page.locator(".map-hint"), what).toHaveCount(0);
    await expect(openWindow(page), what).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement !== document.body), `the focus is somewhere, after ${what}`).toBe(true);
    if (what.endsWith("name")) await expect(mark(page), "the focus is on the mark, as its field is gone").toBeFocused();
    const markers = await page.locator(".leaflet-marker-icon").count();
    await clickMap(page, [0.62, 0.62]);
    await expect(page.locator(".leaflet-marker-icon"), `a click after ${what}`).toHaveCount(markers);
    expect(editingAmong(await controlsOn(page)), `a click after ${what}`).toEqual([]);
    await becomeEditor();
  }
  // The last one's value was taken in when its field lost the focus to the sign-in dialog, while it could be: it can be undone.
  await pressIn(page.locator(".workflow-nav"), "Undo");
  expect(await exported(page)).toEqual(design);
  await addSecondFloor(page);
  await expect(page.locator(".floor-row-copy > strong")).toHaveText(["Ground floor", "Level 2"]);
});

test("Role read by a save: when a save reads the project again and finds the person a Viewer, the page becomes view-only and sends nothing more (E01-REQ-27)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await openAs(page, playwright, testInfo, "saving", "editor");
  await showBuildings(page);
  const list = buildings(page);
  const sent = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/project/change") sent.push(request.url()); });
  await page.route((url) => new URL(url).pathname === "/api/v1/project/change", (route) => route.abort(), { times: 1 });
  await list.getByRole("button", { name: "Manage" }).click();
  await list.getByRole("button", { name: "Add floor" }).click();
  await list.getByRole("textbox").fill("Level 2");
  await list.getByRole("textbox").press("Enter");
  await expect(list.getByRole("alert")).toContainText("not saved: the server did not answer");
  await list.getByRole("button", { name: "Cancel" }).click();
  await setRole(playwright, origin, project, member, "viewer");
  await list.getByRole("button", { name: "Add floor" }).click();
  await list.getByRole("textbox").fill("Level 3");
  await list.getByRole("textbox").press("Enter");
  await expect(mark(page)).toBeVisible();
  await expect(page.locator(".toast")).toHaveText(BECAME_VIEWER);
  await expect(list.getByRole("textbox")).toHaveCount(0);
  await expect(list.getByRole("alert"), "what was typed stays, with the reason").toHaveText("Level 3 not saved: access changed");
  await expectAccessiblePage(page, "a save refused");
  await page.waitForTimeout(500);
  expect(editingAmong(await controlsOn(page))).toEqual([]);
  expect(sent, "the save that was lost, and nothing after it").toHaveLength(1);
});

test("Refused save: a Viewer's save from a page still open as an Editor's is refused once, the typed name stays with the reason, and the page becomes view-only (E01-REQ-23, 27)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, becomeEditor } = await openAs(page, playwright, testInfo, "refused", "editor");
  await showBuildings(page);
  const list = buildings(page);
  await list.getByRole("button", { name: "Manage" }).click();
  await list.getByRole("button", { name: "Add floor" }).click();
  await list.getByRole("textbox").fill("Level 2");
  await setRole(playwright, origin, project, member, "viewer");
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project/change");
  await list.getByRole("textbox").press("Enter");
  expect((await answered).status()).toBe(403);
  await expect(mark(page)).toBeVisible();
  await expect(list.getByRole("alert")).toHaveText("Level 2 not saved: access changed");
  await expect(list.getByRole("textbox")).toHaveCount(0);
  await expect(mark(page), "the field that had the focus is gone").toBeFocused();
  expect(editingAmong(await controlsOn(page))).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("refused.png") });
  await becomeEditor();
  await expect(list.getByRole("alert")).toHaveCount(0);
});

test("Lost reply, then a Viewer: a name that had been saved is shown as saved, and one not known to be saved says so without a form to save from (E01-REQ-23, 27)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, becomeViewer, becomeEditor } = await openAs(page, playwright, testInfo, "lost", "editor");
  await showBuildings(page);
  const list = buildings(page);
  const loseReply = async (name) => {
    await page.route((url) => new URL(url).pathname === "/api/v1/project/change", async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
    await list.getByRole("button", { name: "Manage" }).click();
    await list.getByRole("button", { name: "Add floor" }).click();
    await list.getByRole("textbox").fill(name);
    await list.getByRole("textbox").press("Enter");
    await expect(list.getByRole("alert")).toContainText("Save again to check");
  };
  await loseReply("Level 2");
  await becomeViewer();
  await expect(list.getByRole("alert")).toHaveText("Level 2 not saved: the server did not answer, so this may have been saved. Reload the page to check.");
  await expectAccessiblePage(page, "a save without an answer");
  await becomeEditor();
  await expect(list.getByRole("alert")).toHaveCount(0);
  await loseReply("Level 3");
  await setRole(playwright, origin, project, member, "viewer");
  await list.getByRole("textbox").press("Enter");
  await expect(mark(page)).toBeVisible();
  await expect(list.getByRole("alert")).toHaveCount(0);
  await expect(list.locator(".floor-row-copy > strong")).toHaveText(["Ground floor", "Level 2", "Level 3"]);
  await expect(page.locator(".toast")).toHaveText("Level 3 added. " + BECAME_VIEWER);
});

test("Removed: a person taken out of the project keeps what is on the open page, which becomes view-only at its next reading (E01-REQ-27)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await openAs(page, playwright, testInfo, "removed", "editor");
  await pressTool(page, "Camera");
  await clickMap(page, [0.6, 0.5]);
  await expect(page.locator(".physec-device-marker")).toHaveCount(1);
  await setRole(playwright, origin, project, member, null);
  await readAgain(page, member);
  await expect(mark(page)).toBeVisible();
  await expect(page.locator(".toast")).toHaveText(BECAME_VIEWER);
  await expect(page.locator(".physec-device-marker"), "the design stays").toHaveCount(1);
  expect(editingAmong(await controlsOn(page))).toEqual([]);
});

/** Enough of the Google Maps script to hold what the app puts on its map. */
const GOOGLE_STAND_IN = `(() => {
  const live = window.liveMarkers = new Set();
  class Thing { constructor(options = {}) { this.options = options; } setMap(map) { this.options.map = map; } setOptions() {} setPath() {} setStyle() {} setPosition() {} setIcon() {} add() {} addListener() { return { remove() {} }; } }
  class Marker extends Thing { constructor(options) { super(options); live.add(this); } setMap(map) { if (!map) live.delete(this); } }
  class LatLng { constructor(lat, lng) { this.at = [lat, lng]; } lat() { return this.at[0]; } lng() { return this.at[1]; } }
  class Map extends Thing { getCenter() { return new LatLng(this.options.center.lat, this.options.center.lng); } getZoom() { return 19; } setCenter() {} setZoom() {} fitBounds() {} setMapTypeId() {} }
  class Data extends Thing {} Data.MultiPolygon = class {};
  window.google = { maps: { Map, Marker, LatLng, Data, Polyline: Thing, Polygon: Thing, OverlayView: Thing, Size: class {}, Point: class {}, LatLngBounds: class { extend() {} }, SymbolPath: { CIRCLE: 0 }, event: { clearInstanceListeners() {} } } };
  window[new URL(document.currentScript.src).searchParams.get("callback")]();
})();`;

test("On Google Maps too: what an Editor can drag, a Viewer cannot (a stand-in for the map script; E01-REQ-27)", async ({ page, playwright }, testInfo) => {
  const { becomeViewer } = await openAs(page, playwright, testInfo, "google", "editor");
  await drawDesign(page);
  await page.route((url) => new URL(url).hostname === "maps.googleapis.com", (route) => route.fulfill({ contentType: "text/javascript", body: GOOGLE_STAND_IN }));
  await pressIn(page.locator(".map-topbar"), "Choose map provider");
  await press(page.locator(".source-menu button", { hasText: "Google Maps" }));
  await openWindow(page).getByLabel("Maps JavaScript API key").fill("made-up-for-this-test");
  await openWindow(page).getByRole("button", { name: "Connect Google Maps" }).click();
  const markers = async () => {
    const frame = await (await page.locator("iframe[title='Google Maps security site map']").elementHandle()).contentFrame();
    return frame.evaluate(() => [...(window.liveMarkers ?? [])].map(({ options }) => ({ title: options.title, draggable: Boolean(options.draggable) })));
  };
  const choices = [
    ["Move site plan", () => press(page.locator(".app-header .brand"))],
    ["Drag to aim camera", () => chooseDevice(page, "C-01")],
    ["Wall vertex 1", () => press(sidebar(page).locator("button", { hasText: "Wall 1" }))],
    ["Route bend 1", () => press(sidebar(page).locator("button", { hasText: "Cable route 1" }))],
    ["Zone 1 corner 1", () => press(sidebar(page).locator("button", { hasText: "Zone 1" }))],
  ];
  for (const [title, choose] of choices) {
    await choose();
    await expect.poll(async () => (await markers()).filter((marker) => marker.draggable).map((marker) => marker.title), title).toEqual(expect.arrayContaining([title, expect.stringMatching(/^R-01/)]));
  }
  await becomeViewer();
  for (const [title, choose] of choices) {
    await choose();
    await expect.poll(async () => (await markers()).map((marker) => marker.title), title).not.toContain(title);
    const now = await markers();
    expect(now.filter((marker) => marker.draggable), title).toEqual([]);
    expect(now.map((marker) => marker.title), "the devices are still there").toEqual(expect.arrayContaining([expect.stringMatching(/^C-01/), expect.stringMatching(/^SW-01/)]));
  }
});

test("No server: the browser's own project has no 'View only' and offers to edit, as before", async ({ page }, testInfo) => {
  await openWithoutServer(page, signInServers(testInfo.project.name)[0].origin);
  await expect(page.locator("main.workspace")).toBeVisible();
  await expect(page.getByText("View only")).toHaveCount(0);
  const controls = await controlsOn(page);
  for (const control of ["nav / button / Undo", "buildings / button / Manage", "sidebar / button / Import site plan", "map / button / Camera tool"]) expect(controls).toContain(control);
  expect(controls.some((control) => control.startsWith("map / drag / ")), "devices can be dragged").toBe(true);
});
