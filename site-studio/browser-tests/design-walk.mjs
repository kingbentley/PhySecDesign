// The design that view-only.spec.mjs and every-control.spec.mjs make, with one of everything on it, and the way through
// every tab, panel, inspector and window of the workspace (stories 2.1 and 2.2). Kept out of any *.spec.mjs file, which
// Playwright would register as tests.
import { expect } from "@playwright/test";
import { showBuildings } from "./project-test-helpers.mjs";
import { clickMap, field, fillHidden, inspector, mapStill, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

export const nav = (page, name) => page.getByRole("navigation", { name: "Project workflow" }).getByRole("button", { name, exact: true });
export const openWindow = (page) => page.locator("dialog.modal[open]");
/** The list of buildings and floors, out of sight on a phone too. */
export const buildings = (page) => page.locator(".floor-manager");

/** A drawing of `width` by `height`, made in the page. */
export async function drawingFile(page, name, width = 80, height = 60) {
  const data = await page.evaluate(([w, h]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff"; context.fillRect(0, 0, w, h);
    context.strokeRect(4, 4, w - 8, h - 8);
    return canvas.toDataURL("image/png").split(",")[1];
  }, [width, height]);
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

export async function chooseDevice(page, id) {
  await press(nav(page, "Equipment"));
  const schedule = openWindow(page).getByRole("tab", { name: /Project schedule/ });
  if (await schedule.count()) await press(schedule);
  await press(openWindow(page).getByRole("button", { name: new RegExp(`^Locate ${id} on`) }));
  await expect(inspector(page).getByRole("heading", { level: 1, includeHidden: true })).toHaveText(id);
}

/** Puts one of everything on the ground floor, as an Editor, by the app's own controls. */
export async function drawDesign(page) {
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
  // To the right: on a phone the coverage card lies over the left of the map, and places under it would all become one.
  await clickMap(page, [0.62, 0.42], [0.85, 0.45], [0.72, 0.55]);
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
  await pressIn(inspector(page), "Save survey note");
  await chooseDevice(page, "C-01");
  await pressIn(inspector(page), "Add device survey note");
  await fillHidden(field(inspector(page), "Survey title"), "Device check");
  await pressIn(inspector(page), "Save survey note");

}
export async function closeWindow(page) {
  await pressIn(openWindow(page), "Close dialog");
  await expect(openWindow(page)).toHaveCount(0);
}
/** Adds a second floor, and shows the first again. */
export async function addSecondFloor(page) {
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
export async function chooseFloor(page, name) {
  await press(buildings(page).locator(".floor-select", { hasText: name }));
  await expect(page.locator('.floor-select[aria-current="page"]')).toContainText(name);
}

/** Goes through every tab, panel, inspector and window that both an Editor and a Viewer have; `look` is given each. */
export async function visitAll(page, look) {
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
  }
  for (const id of ["C-01", "R-01", "SW-01"]) { await chooseDevice(page, id); await look(id); }
  await pressTool(page, "Coverage");
  await look("combined coverage");
  await chooseDevice(page, "C-01");
  await look("a camera, with combined coverage shown");
  await fillHidden(page.getByLabel("Coverage view"), await page.locator("#coverage-camera option", { hasText: /^C-01 · / }).getAttribute("value"));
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
export async function visitEditing(page, look) {
  const list = buildings(page);
  await showBuildings(page);
  await pressIn(list, "Manage");
  for (const name of ["Rename Building A", "Rename floor Ground floor", "Add floor", "Add building"]) {
    await press(list.getByRole("button", { name, exact: true, includeHidden: true }).first());
    await look(name);
    await pressIn(list, "Cancel");
  }
  // A shared project's Delete: the question of a floor, and what is said of the only building (version 6 story 2.6).
  for (const [name, leave] of [["Delete Level 2", "Cancel"], ["Delete Building A", "Close"]]) {
    const control = list.getByRole("button", { name, exact: true, includeHidden: true });
    if (!(await control.count())) continue;
    await press(control);
    await look(name);
    await pressIn(list, leave);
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
  const onDrawing = (u, v) => page.evaluate(([x, y]) => {
    const [plan, box] = [".physec-plan-image", ".leaflet-container"].map((selector) => document.querySelector(selector).getBoundingClientRect());
    return [(plan.left + plan.width * x - box.left) / box.width, (plan.top + plan.height * y - box.top) / box.height];
  }, [u, v]);
  // The map moves to the drawing first; a point counts only inside it.
  await mapStill(page);
  await clickMap(page, await onDrawing(0.3, 0.4));
  await pointsPicked(1);
  await mapStill(page);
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
  await look("a saved survey note's form");
  await chooseDevice(page, "C-01");
  await fillHidden(inspector(page).getByLabel("Camera aspect ratio"), "custom");
  await look("a custom aspect ratio");

  await press(nav(page, "Equipment"));
  await press(openWindow(page).getByRole("tab", { name: /Project schedule/ }));
  await look("the schedule");
  await closeWindow(page);
  await pressIn(sidebar(page), "Import site plan");
  await look("the import");
  await press(openWindow(page).getByRole("button", { name: "Try a sample PDF drawing set" }));
  await expect(openWindow(page).getByRole("button", { name: /^Use page/ })).toBeEnabled({ timeout: 60_000 });
  await look("a PDF's pages");
  await closeWindow(page);
}
