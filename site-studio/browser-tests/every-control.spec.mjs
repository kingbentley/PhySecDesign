import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { logOf } from "./change-log.mjs";
import { controlOn, controlsOn } from "./editing-controls.mjs";
import { addSecondFloor, buildings, chooseDevice, chooseFloor, drawDesign, drawingFile, nav, openWindow, visitAll, visitEditing } from "./design-walk.mjs";
import { signInServers } from "./playwright.config.mjs";
import { setUpSecondServer, showBuildings, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import { CHANGE_PATH, holdTimers, openedBy, statusButton } from "./wall-helpers.mjs";
import {
  GOOGLE_STAND_IN, clearMap, clickMap, drag, field, fillHidden, inspector, map, mapStill, press, pressIn, pressTool, sidebar,
} from "./workspace-helpers.mjs";

// Nothing is left in the browser alone (story 2.2; E01-REQ-48, INV-5). Every control that the workspace shows an Editor,
// found as view-only.spec.mjs finds them, is used. One that changes the project is given a value that differs from the one
// before: the project's change log gets exactly one new entry, naming that item and what the control changes. One that
// saves nothing is listed with why, and after it the change log and the project are as before. After each group of controls
// the page is reloaded, and the project file it then makes is the one it made before. A control in neither list fails.
//
// States it does not open, and the tests that do: an item that the server refused or never got, which alone offers
// "Remove device" or "Remove note" (project-devices.spec.mjs, project-drawn.spec.mjs); a refused or unanswered edit and
// the list's rows of it (unsaved-list.spec.mjs, save-settles.spec.mjs); a building's or floor's refused form, and
// a building or floor that the server refused or never got, which alone offers "Remove ‹name›" and saves nothing by it
// (project-changes.spec.mjs); the PDF window's password view (project-drawing.spec.mjs), and its view of a file that
// cannot be read and its pages of thumbnails (project-drawing.spec.mjs, "A PDF that cannot be read"). The Copy, "Copy all"
// and shown text of the list's rows, which save nothing, as copying changes nothing (copying.spec.mjs). The list's "Save
// again", there only after the right to edit was lost and given back, which saves what was held (access-lost.spec.mjs). The
// notice of kept edits with its "Show them", and the panel's Copy, "Copy all" and Discard, which save nothing
// (kept-offer.spec.mjs). "Compare" of an item in conflict, on the item, in the list of the save status, in the list of
// floors and in the Capacity window, which saves nothing, as it opens the comparison; and what is pressed in the
// comparison, which saves the chosen values alone (conflict.spec.mjs).

test.describe.configure({ timeout: 900_000 });
test.use({ actionTimeout: 20_000 });

/** What an entry's one change names: the item, what was done to it and which of its values differ. */
function changeIn({ item, before, after }) {
  const action = before === null ? "add" : after === null ? "delete" : "change";
  if (action !== "change") return { item, action, keys: [] };
  const [was, is] = item === "building" || item === "floor" ? [before, after] : [before.values, after.values];
  const keys = Object.keys(is).filter((key) => key !== "version" && JSON.stringify(was[key]) !== JSON.stringify(is[key]));
  return { item, action, keys };
}

/** A control's "place / kind / name" from parts, as a regular expression of the whole. */
const exact = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("Every control of an Editor: each that changes the project adds one entry naming what it changes, and it is there after a reload; each other one saves nothing, and is listed with why (E01-REQ-48; INV-5)", async ({ page, context, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "every", "everycontrol");
  page.on("popup", (popup) => popup.close());
  const log = logOf(project.id);
  let sent = 0;
  page.on("request", (request) => { if (new URL(request.url()).pathname === CHANGE_PATH) sent += 1; });
  // The address service and Google's script, answered here: no request leaves the computer.
  await page.route((url) => new URL(url).hostname === "photon.komoot.io", (route) => route.fulfill({
    contentType: "application/json", headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify({ features: [{ geometry: { type: "Point", coordinates: [-87.6366, 41.8898] }, properties: { name: "Test Hall", street: "Example Street 1", city: "Springfield" } }] }),
  }));
  await page.route((url) => new URL(url).hostname === "maps.googleapis.com", (route) => route.fulfill({ contentType: "text/javascript", body: GOOGLE_STAND_IN }));
  // A message goes by itself after four and a half seconds: it stays until it is dismissed, on a slow computer too.
  const keepMessages = () => holdTimers(page, 4500);
  await keepMessages();

  await addSecondFloor(page);
  await drawDesign(page);

  /** Waits until everything the page holds is saved. */
  const settled = async () => {
    await page.waitForTimeout(120);
    await expect(statusButton(page).locator(".save-state")).toHaveText("Saved");
  };
  /** The header's state, and each field, button that saves and error line of the properties and of an open window. */
  const shownState = () => page.evaluate(() => {
    const all = (selector) => [...document.querySelectorAll(selector)];
    const text = (element) => element?.textContent.trim().replace(/\s+/g, " ").slice(0, 80);
    return JSON.stringify({
      header: text(document.querySelector(".project-save-state > button")),
      fields: all(".inspector :is(input, select, textarea), dialog[open] :is(input, select, textarea)")
        .map((field) => [field.getAttribute("aria-label") ?? text(field.closest("label")?.querySelector("span")), field.value, field.validity.valid]),
      submits: all(".inspector button[type=submit], dialog[open] button[type=submit]").map((button) => [text(button), button.disabled ? "disabled" : "enabled"]),
      errors: all(".inspector [role=alert], dialog[open] [role=alert], .save-reason, .toast").map(text).filter(Boolean),
    });
  });
  await settled();
  // The reader asks for a switch port and has no route, so that the Capacity window's Unassigned view holds a field.
  await chooseDevice(page, "R-01");
  await press(inspector(page).getByRole("checkbox", { name: "Requires a switch port", includeHidden: true }));
  await settled();

  // Every control an Editor is shown, in each state of view-only.spec.mjs.
  const found = new Map();
  const look = async (where) => {
    await expect(statusButton(page)).not.toContainText("Saving");
    // The opacity slider's name holds where it stands: it is one control.
    for (const each of await controlsOn(page)) {
      const control = each.replace(/Opacity\d+%$/, "Opacity75%");
      if (!found.has(control)) found.set(control, where);
    }
  };
  await visitAll(page, look);
  await visitEditing(page, look);
  await statusButton(page).evaluate((element) => element.click());
  await look("the save status");
  await statusButton(page).evaluate((element) => element.click());
  await settled();

  // ---- Where the page is before a control is used. ----

  /** The drawing on the ground floor, which a reload takes off the page. */
  let drawing = { name: "Ground.png", width: 80, height: 60 };
  // Null once the floor has a page of a PDF, which is not imported again here.
  const planImage = () => page.locator(".physec-plan-image");
  const fileInput = () => page.locator('input[type=file][accept*="application/pdf"]');
  const importDrawing = async () => fileInput().setInputFiles(await drawingFile(page, drawing.name, drawing.width, drawing.height));

  const closeWindows = async () => {
    while (await openWindow(page).count()) await pressIn(openWindow(page).last(), "Close dialog");
  };
  /** The plan chosen on the ground floor, with nothing open, being drawn or typed. */
  const reset = async () => {
    await closeWindows();
    await page.keyboard.press("Escape");
    const list = buildings(page);
    for (const name of ["Cancel", "Close", "Done"]) if (await list.getByRole("button", { name, exact: true, includeHidden: true }).count()) await pressIn(list, name);
    // The first floor is the ground floor, whatever the test has named it since.
    const ground = buildings(page).locator(".floor-select").first();
    if ((await ground.getAttribute("aria-current")) !== "page") await press(ground);
    const zoneShown = page.getByRole("button", { name: "Close zone overlay", includeHidden: true });
    if (await zoneShown.count()) await press(zoneShown);
    await press(page.locator(".app-header .brand"));
    await clearMap(page);
    await mapStill(page);
  };
  const tab = (name) => press(inspector(page).getByRole("tab", { name, includeHidden: true }));
  const item = (name) => async () => { await reset(); await press(sidebar(page).locator("button", { hasText: name })); };
  const camera = async () => { await reset(); await chooseDevice(page, "C-01"); };
  const reader = async () => { await reset(); await chooseDevice(page, "R-01"); };
  const switched = async () => { await reset(); await chooseDevice(page, "SW-01"); };
  const window_ = (name) => async () => { await reset(); await press(nav(page, name)); };
  const coverage = async () => { await reset(); await pressTool(page, "Coverage"); };
  const emptyFloor = async () => { await reset(); await chooseFloor(page, "Level 2"); };
  const inBuildings = async () => { await reset(); await showBuildings(page); await pressIn(buildings(page), "Manage"); };
  const buildingsForm = (name) => async () => { await inBuildings(); await press(buildings(page).getByRole("button", { name, exact: true, includeHidden: true }).first()); };
  const onDrawing = (u, v) => page.evaluate(([x, y]) => {
    const [plan, box] = [".physec-plan-image", ".leaflet-container"].map((selector) => document.querySelector(selector).getBoundingClientRect());
    return [(plan.left + plan.width * x - box.left) / box.width, (plan.top + plan.height * y - box.top) / box.height];
  }, [u, v]);
  /** Two-point alignment taken as far as `stage`: 0 begun, 1 the plan's points picked, 2 matching, 3 the preview. */
  const aligning = (stage) => async () => {
    await reset();
    await pressIn(inspector(page), "Two-point alignment");
    if (stage < 1) return;
    await mapStill(page);
    await clickMap(page, await onDrawing(0.3, 0.4));
    await mapStill(page);
    await clickMap(page, await onDrawing(0.7, 0.6));
    await expect(page.locator(".alignment-points .picked")).toHaveCount(2);
    if (stage < 2) return;
    await pressIn(inspector(page), "Match building");
    if (stage < 3) return;
    await clickMap(page, [0.4, 0.4], [0.62, 0.5]);
    await expect(inspector(page).locator(".alignment-summary")).toHaveCount(1);
  };
  /** A toast, from a choice that saves nothing, and then the window of `open`. */
  const withToast = (open) => async () => {
    await reset();
    await press(nav(page, "Equipment"));
    await press(openWindow(page).getByRole("button", { name: "Place Door contact" }));
    await expect(page.locator(".toast")).toBeVisible();
    await open();
  };
  /** The sample PDF's pages, open in their window. */
  const openPdfPages = async () => {
    await pressIn(sidebar(page), "Import site plan");
    await press(openWindow(page).getByRole("button", { name: "Try a sample PDF drawing set" }));
    await expect(openWindow(page).getByRole("button", { name: /^Use page/ })).toBeEnabled({ timeout: 60_000 });
  };
  const pdfPages = async () => { await reset(); await openPdfPages(); };
  /** How each window is opened from the workspace, by its title, which is the project's name for the overview. */
  const windows = {
    "Bill of materials": () => press(nav(page, "Materials")),
    "Capacity planning": () => press(nav(page, "Capacity")),
    Equipment: () => press(nav(page, "Equipment")),
    "Design revisions": () => press(nav(page, "Revisions")),
    "Review the design": () => press(nav(page, "Review")),
    [project.name]: () => press(nav(page, "Overview")),
    "Export design": () => pressIn(page.locator(".app-header"), "Export"),
    "Bring your site into focus": () => pressIn(sidebar(page), "Import site plan"),
    "Choose a PDF page": openPdfPages,
    "Connect Google Maps": async () => {
      await pressIn(page.locator(".map-topbar"), "Choose map provider");
      await press(page.locator(".source-menu button", { hasText: "Google Maps" }));
    },
  };
  const found_ = async () => {
    await reset();
    await fillHidden(page.getByLabel("Search address or coordinates"), "41.8899, -87.6369");
    await pressIn(page.locator(".map-topbar"), "Search property");
    await expect(page.locator(".property-found")).toHaveCount(1);
  };

  // ---- What is done with a control. ----

  const click = async (element) => press(element);
  const type = (value) => async (element) => fillHidden(element, value);
  const choose = type;
  /** A field of a form that is saved by the form's own button, pressed after. */
  const typeThen = (value, button) => async (element) => { await element.fill(value); await pressIn(inspector(page), button); };
  /** Drags `element` from a place on it that nothing lies over. */
  const dragBy = (dx, dy) => async (element) => {
    await clearMap(page);
    await mapStill(page);
    // On a phone the coverage card can lie over a handle: it is taken out of the way, which changes nothing of the project.
    await page.locator(".coverage-map-card").evaluateAll((cards) => cards.forEach((card) => { card.style.visibility = "hidden"; }));
    const place = await element.evaluate((marker) => {
      const box = marker.getBoundingClientRect();
      for (const [x, y] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7], [0.5, 0.2], [0.5, 0.8]]) {
        const at = [box.left + box.width * x, box.top + box.height * y];
        if (marker.contains(document.elementFromPoint(...at))) return { at };
      }
      return { box: [box.left, box.top, box.width, box.height], over: document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.outerHTML.slice(0, 200) };
    });
    expect(place.at, `nothing over the handle: ${JSON.stringify(place)}`).toBeTruthy();
    await drag(page, place.at, [dx, dy]);
  };
  const link = async (element) => { await element.evaluate((anchor) => { anchor.target = "_blank"; anchor.click(); }); };
  const places = (...at) => async (element) => { await press(element); await clickMap(page, ...at); };
  const thenSave = (button, ...at) => async (element) => { await press(element); if (at.length) await clickMap(page, ...at); await pressIn(inspector(page), button); };
  /** The same, with a name typed into the new item before it is saved. */
  const namedThenSave = (button, label, name, ...at) => async (element) => {
    await press(element);
    await clickMap(page, ...at);
    // On a phone the properties are closed here. This also leaves the field, as a press of the button would.
    await fillHidden(field(inspector(page), label), name);
    await pressIn(inspector(page), button);
  };
  const drawn = (button, ...at) => async (element) => { if (at.length) await clickMap(page, ...at); await press(element); };
  const chooserFile = (name, width, height) => async (element) => {
    const chooser = page.waitForEvent("filechooser");
    await element.evaluate((button) => button.click());
    await (await chooser).setFiles(await drawingFile(page, name, width, height));
    drawing = { name, width, height };
  };

  // ---- The controls: each with where it is used, and what it saves or why it saves nothing. ----

  const PLACED = ["lat", "lng", "width", "height", "rotation", "opacity", "visible", "locked"];
  const changes = (item, keys, also = []) => ({ item, action: "change", keys, also });
  const plan = (keys, also = []) => changes("placement", keys, also);
  const device = (keys, also = []) => changes("device", keys, also);
  const adds = (item) => ({ item, action: "add" });
  const addsNamed = (item, name) => ({ ...adds(item), name });
  const removes = (item) => ({ item, action: "delete" });

  const step = (name, at, use, saves) => ({ name: name instanceof RegExp ? name : exact(name), at, use, saves });
  const changing = (name, at, use, saves) => step(name, at, use, saves);
  const nothing = (why, name, at = reset, use = click) => ({ ...step(name, at, use, null), why });

  const OPENS = "opens a form, a window or a tool; nothing changes until that is finished";
  const VIEW = "changes what this page shows, which is not project data";
  const READS = "shows or finds something, and changes none of it";
  const LEAVES = "leaves a form or a drawing without finishing it";
  const EXPORTS = "makes a file or a picture from the project, and changes none of it";

  const groups = {
    "the drawing": [
      changing("inspector / field / Rotation", reset, type("12"), plan(["rotation"])),
      changing("inspector / button / Reset rotation & scale", reset, click, plan(["rotation"], ["width", "height"])),
      changing("inspector / field / Width", reset, type("42"), plan(["width"], ["height"])),
      changing("inspector / field / Latitude", reset, type("41.88985"), plan(["lat"])),
      changing("inspector / field / Longitude", reset, type("-87.63665"), plan(["lng"])),
      changing(/inspector \/ field \/ Opacity\d+%/, reset, type("40"), plan(["opacity"])),
      changing("inspector / button / 50% overlay", reset, click, plan(["opacity"])),
      changing("inspector / button / Nudge plan north 1 metre", reset, click, plan(["lat"])),
      changing("inspector / button / Nudge plan south 1 metre", reset, click, plan(["lat"])),
      changing("inspector / button / Nudge plan east 1 metre", reset, click, plan(["lng"])),
      changing("inspector / button / Nudge plan west 1 metre", reset, click, plan(["lng"])),
      changing("inspector / button / Lock alignment", reset, click, plan(["locked"])),
      changing("inspector / button / Unlock alignment", reset, click, plan(["locked"])),
      changing("sidebar / button / Lock plan", reset, click, plan(["locked"])),
      changing("sidebar / button / Unlock plan", reset, click, plan(["locked"])),
      changing("inspector / button / Hide plan", reset, click, plan(["visible"])),
      changing("inspector / button / Show plan", reset, click, plan(["visible"])),
      changing("sidebar / button / Hide site plan", reset, click, plan(["visible"])),
      changing("sidebar / button / Show site plan", reset, click, plan(["visible"])),
      changing("inspector / field / Plan name", async () => { await reset(); await tab("Details"); }, type("Level plan"), plan(["name"])),
      changing("map / drag / Move site plan", reset, dragBy(24, 18), plan(["lat"], ["lng"])),
      changing("map / drag / Resize site plan", reset, dragBy(20, 15), plan(["width"], ["height", "lat", "lng"])),
      changing("map / button / Bring plan here", found_, click, plan(["lat"], PLACED)),
      changing("inspector / button / Bring plan to map center", async () => { await found_(); await press(page.getByRole("button", { name: "Dismiss located property", includeHidden: true })); }, click, plan(["lat"], ["lng", "opacity", "visible"])),
      changing("inspector / button / Move plan to map center", async () => {
        await reset();
        await fillHidden(page.getByLabel("Search address or coordinates"), "41.8896, -87.6362");
        await pressIn(page.locator(".map-topbar"), "Search property");
        await press(page.getByRole("button", { name: "Dismiss located property", includeHidden: true }));
        await mapStill(page);
        await tab("Details");
      }, click, plan(["lat"], ["lng", "opacity", "visible"])),
      nothing(VIEW, "inspector / button / Plan details", reset),
      nothing(VIEW, "inspector / button / Alignment", async () => { await reset(); await tab("Details"); }),
      nothing(VIEW, "inspector / button / Details"),
      nothing(OPENS, "inspector / button / Two-point alignment"),
      nothing(LEAVES, "inspector / button / Cancel two-point alignment", aligning(0)),
      nothing(LEAVES, "inspector / button / Start over", aligning(1)),
      nothing(OPENS, "inspector / button / Match building", aligning(1)),
      nothing(VIEW, "inspector / button / Back", aligning(2)),
      nothing(VIEW, "inspector / button / View plan points", aligning(2)),
      nothing(VIEW, "inspector / button / Hide plan points", async () => { await aligning(2)(); await pressIn(inspector(page), "View plan points"); }),
      nothing(VIEW, "inspector / field / Alignment preview opacity", aligning(3), type("35")),
      changing("inspector / button / Apply alignment", aligning(3), click, plan(["lat"], PLACED)),
      changing("inspector / button / Undo last alignment", async () => {
        await aligning(3)();
        await pressIn(inspector(page), "Apply alignment");
        await settled();
        return 1;
      }, click, plan(["lat"], PLACED)),
    ],
    "another drawing": [
      nothing(OPENS, "inspector / button / Replace drawing", async () => { await reset(); await tab("Details"); }),
      nothing(OPENS, "sidebar / button / Import site plan"),
      nothing(OPENS, "panels / button / Import plan"),
      nothing(OPENS, "map / button / Import plan", found_),
      nothing(OPENS, "inspector / button / Import drawing", emptyFloor),
      nothing(OPENS, "map / button / Import floor drawing", emptyFloor),
      nothing(OPENS, /sidebar \/ button \/ Import a drawingLevel 2 · Plan overlay/, emptyFloor),
      nothing(OPENS, /window Bring your site into focus \/ button \/ Try a sample PDF drawing set/, async () => { await reset(); await pressIn(sidebar(page), "Import site plan"); }),
      nothing("says that opening a project file is not available yet", "window Bring your site into focus / button / Open an exported PhySec project instead", async () => { await reset(); await pressIn(sidebar(page), "Import site plan"); }),
      changing(/window Bring your site into focus \/ button \/ Choose a site plan.*/, async () => { await reset(); await pressIn(sidebar(page), "Import site plan"); },
        chooserFile("Second.png", 120, 80), plan(["filename"], ["name", ...PLACED])),
      changing("page / file / ", emptyFloor, async (element) => element.setInputFiles(await drawingFile(page, "Upper.png", 90, 60)), adds("placement")),
    ],
    "a camera": [
      changing("inspector / field / Device name", camera, type("Front door"), device(["name"])),
      changing("inspector / field / Model / specification", camera, type("Dome 4K"), device(["model"])),
      changing("inspector / field / Mounting / installation", camera, type("Soffit"), device(["mounting"])),
      changing("inspector / field / Design intent", camera, type("Faces\nthe entry"), device(["requirement"])),
      changing("inspector / field / Installation notes", camera, type("Run conduit\nfirst"), device(["notes"])),
      changing("inspector / field / Installation status", camera, choose("existing"), device(["status"])),
      changing("inspector / field / Lens focal length", camera, type("6"), device(["lens"], ["fov"])),
      changing("inspector / field / Horizontal FOV", camera, type("60"), device(["fov"], ["lens"])),
      changing("inspector / field / Mounting height", camera, type("4.5"), device(["height"])),
      changing("inspector / field / Tilt downward", camera, type("33"), device(["tilt"])),
      changing("inspector / field / Target plane height", camera, type("1.2"), device(["targetHeight"])),
      changing("inspector / field / Analysis distance", camera, type("40"), device(["range"])),
      changing("inspector / field / Aim / bearing", camera, type("200"), device(["bearing"])),
      changing("inspector / field / Adjust camera bearing", camera, type("120"), device(["bearing"])),
      changing("inspector / field / Sensor width", camera, type("8"), device(["sensorWidth"], ["fov", "lens"])),
      changing("inspector / field / Camera aspect ratio", camera, choose("4:3"), device(["aspectRatio"])),
      changing("inspector / field / Width / height ratio", async () => { await camera(); await fillHidden(inspector(page).getByLabel("Camera aspect ratio"), "custom"); }, type("2.2"), device(["aspectRatio"])),
      changing("inspector / field / Horizontal stream resolution", async () => { await camera(); await pressIn(inspector(page), "DORI"); }, type("1920"), device(["imageWidth"])),
      changing("inspector / field / C-01 stream bitrate", camera, type("6"), device(["bitrateMbps"])),
      changing("inspector / field / C-01 recording time", camera, type("55"), device(["recordingPercent"])),
      changing("inspector / field / C-01 PoE allocation", camera, type("20"), device(["poeWatts"])),
      changing("map / drag / Drag to aim camera", camera, dragBy(-30, 20), device(["bearing"], ["range"])),
      nothing(VIEW, "inspector / button / Advanced optics", camera),
      nothing(VIEW, "inspector / button / Recording & PoE", camera),
      nothing(VIEW, "inspector / button / DORI", camera),
      nothing(VIEW, "inspector / button / Visibility", camera),
      nothing(VIEW, "inspector / button / View combined summary", async () => { await coverage(); await chooseDevice(page, "C-01"); }),
      nothing(READS, "inspector / button / Zone 1", async () => { await item("Zone 1")(); await chooseDevice(page, "C-01"); }),
      nothing(VIEW, /inspector \/ button \/ Device check(Saved)?/, camera),
      nothing(OPENS, "inspector / button / Add device survey note", camera),
      nothing(READS, "inspector / link / IEC 62676-4:2014 DORI thresholds", async () => { await camera(); await pressIn(inspector(page), "DORI"); }, link),
      nothing(VIEW, "map / button / Adjust camera", async () => {
        await reset();
        await fillHidden(page.getByLabel("Coverage view"), await page.locator("#coverage-camera option", { hasText: /^C-01 · / }).getAttribute("value"));
      }),
    ],
    "a reader, a switch and every device on the map": [
      changing("inspector / field / R-01 PoE allocation", reader, type("12"), device(["poeWatts"])),
      changing("window Capacity planning / field / R-01 PoE allocation", async () => { await window_("Capacity")(); await press(openWindow(page).getByRole("button", { name: /^Unassigned/ })); }, type("9"), device(["poeWatts"])),
      changing("inspector / field / Requires a switch port", reader, click, device(["networked"])),
      nothing(VIEW, "inspector / button / Network & PoE", reader),
      nothing(VIEW, "inspector / button / Switch capacity", switched),
      changing("inspector / field / SW-01 copper ports", switched, type("6"), device(["copperPorts"], ["poePorts"])),
      changing("inspector / field / SW-01 PoE ports", switched, type("4"), device(["poePorts"])),
      changing("inspector / field / SW-01 total PoE budget", switched, type("90"), device(["poeBudgetWatts"])),
      changing("inspector / field / SW-01 max PoE per port", switched, type("25"), device(["poePerPortWatts"])),
      changing(/map \/ drag \/ C-01 — .+/, reset, dragBy(20, 14), device(["lat"], ["lng"])),
      changing(/map \/ drag \/ R-01 — .+/, reset, dragBy(-18, 12), device(["lat"], ["lng"])),
      changing(/map \/ drag \/ SW-01 — .+/, reset, dragBy(16, -14), device(["lat"], ["lng"])),
      nothing(READS, /map \/ button \/ C-01 — .+/),
      nothing(READS, /map \/ button \/ R-01 — .+/),
      nothing(READS, /map \/ button \/ SW-01 — .+/),
    ],
    "the Capacity window": [
      changing("window Capacity planning / field / Retention days", window_("Capacity"), type("45"), adds("capacity")),
      changing("window Capacity planning / field / Retention days", window_("Capacity"), type("60"), changes("capacity", ["retentionDays"])),
      changing("window Capacity planning / field / C-01 stream bitrate", window_("Capacity"), type("7"), device(["bitrateMbps"])),
      changing("window Capacity planning / field / C-01 recording time", window_("Capacity"), type("65"), device(["recordingPercent"])),
      changing("window Capacity planning / field / C-01 PoE allocation", window_("Capacity"), type("18"), device(["poeWatts"])),
      ...[["copper ports", "7", "copperPorts"], ["PoE ports", "3", "poePorts"], ["total PoE budget", "80", "poeBudgetWatts"], ["max PoE per port", "28", "poePerPortWatts"]].map(([name, value, key]) =>
        changing(`window Capacity planning / field / SW-01 ${name}`, async () => { await window_("Capacity")(); await press(openWindow(page).getByRole("button", { name: /^Switches/ })); }, type(value), device([key]))),
      nothing(VIEW, /window Capacity planning \/ button \/ Recording/, window_("Capacity")),
      nothing(VIEW, /window Capacity planning \/ button \/ Switches.*/, window_("Capacity")),
      nothing(VIEW, /window Capacity planning \/ button \/ Unassigned \(\d+\)/, window_("Capacity")),
      nothing(READS, "window Capacity planning / button / Locate", window_("Capacity")),
    ],
    "walls and obstructions": [
      changing("inspector / field / Wall name", item("Wall 1"), type("North wall"), changes("obstruction", ["name"])),
      changing("inspector / field / Height above floor", item("North wall"), type("3.8"), changes("obstruction", ["height"])),
      changing("inspector / field / Blocks camera views", item("North wall"), click, changes("obstruction", ["blocksViews"])),
      changing("map / drag / Wall vertex 1", item("North wall"), dragBy(14, 12), changes("obstruction", ["points"])),
      changing("map / drag / Wall vertex 2", item("North wall"), dragBy(-14, 12), changes("obstruction", ["points"])),
      changing("inspector / button / Save wall", async () => { await item("North wall")(); await pressIn(inspector(page), "Edit shape"); }, drawn("Save wall", [0.3, 0.7]), changes("obstruction", ["points"])),
      changing("inspector / field / Obstruction name", item("Obstruction 1"), type("Plant room"), changes("obstruction", ["name"])),
      changing("map / drag / Obstacle vertex 1", item("Plant room"), dragBy(10, 8), changes("obstruction", ["points"])),
      changing("map / drag / Obstacle vertex 2", item("Plant room"), dragBy(-10, 8), changes("obstruction", ["points"])),
      changing("map / drag / Obstacle vertex 3", item("Plant room"), dragBy(10, -8), changes("obstruction", ["points"])),
      changing("inspector / button / Save obstruction", async () => { await item("Plant room")(); await pressIn(inspector(page), "Edit shape"); }, drawn("Save obstruction", [0.3, 0.2]), changes("obstruction", ["points"])),
      nothing(OPENS, "inspector / button / Edit shape", item("North wall")),
      nothing(LEAVES, "inspector / button / Undo last point", async () => { await item("North wall")(); await pressIn(inspector(page), "Edit shape"); await clickMap(page, [0.3, 0.4]); }),
      nothing(LEAVES, "inspector / button / Cancel", async () => { await item("North wall")(); await pressIn(inspector(page), "Edit shape"); await clickMap(page, [0.3, 0.4]); }),
      nothing(READS, /sidebar \/ button \/ (Wall 1|North wall).*/, reset),
      nothing(READS, /sidebar \/ button \/ (Obstruction 1|Plant room).*/),
    ],
    "a cable route": [
      changing("inspector / field / Route name", item("Cable route 1"), type("Riser"), changes("route", ["name"])),
      changing("inspector / field / Slack allowance", item("Riser"), type("25"), changes("route", ["slackPercent"])),
      changing("inspector / field / Cable type", item("Riser"), choose("fiber"), changes("route", ["cableType"])),
      changing("inspector / field / From device", item("Riser"), async (element) => element.evaluate((select) => {
        const option = [...select.options].find((each) => each.textContent.startsWith("R-01"));
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, option.value);
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }), changes("route", ["fromDeviceId"])),
      changing("inspector / field / To device", item("Riser"), async (element) => element.evaluate((select) => {
        const option = [...select.options].find((each) => each.textContent.startsWith("C-01"));
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, option.value);
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }), changes("route", ["toDeviceId"])),
      changing("map / drag / Route bend 1", item("Riser"), dragBy(16, 16), changes("route", ["via"])),
      changing("inspector / button / Save route", async () => { await item("Riser")(); await pressIn(inspector(page), "Edit path"); }, drawn("Save route", [0.3, 0.55]), changes("route", ["via"])),
      nothing(OPENS, "inspector / button / Edit path", item("Riser")),
      nothing(LEAVES, "inspector / button / Undo last waypoint", async () => { await item("Riser")(); await pressIn(inspector(page), "Edit path"); await clickMap(page, [0.3, 0.4]); }),
      nothing(READS, /sidebar \/ button \/ (Cable route 1|Riser).*/),
    ],
    "a security zone": [
      changing("inspector / field / Zone name", item("Zone 1"), type("Loading dock"), changes("zone", ["name"])),
      changing("inspector / field / Zone type", item("Loading dock"), choose("restricted"), changes("zone", ["type"])),
      changing("inspector / field / DORI target", item("Loading dock"), choose("identify"), changes("zone", ["targetLevel"])),
      changing("inspector / field / Required zone coverage (%)", item("Loading dock"), type("70"), changes("zone", ["targetPercent"])),
      changing(/map \/ drag \/ (Zone 1|Loading dock) corner 1/, item("Loading dock"), dragBy(12, 10), changes("zone", ["points"])),
      changing(/map \/ drag \/ (Zone 1|Loading dock) corner 2/, item("Loading dock"), dragBy(-12, 10), changes("zone", ["points"])),
      changing(/map \/ drag \/ (Zone 1|Loading dock) corner 3/, item("Loading dock"), dragBy(12, -10), changes("zone", ["points"])),
      changing("inspector / button / Save zone", async () => { await item("Loading dock")(); await pressIn(inspector(page), "Redraw boundary"); }, drawn("Save zone", [0.3, 0.3], [0.6, 0.3], [0.45, 0.6]), changes("zone", ["points"])),
      nothing(OPENS, "inspector / button / Redraw boundary", item("Loading dock")),
      nothing(LEAVES, "inspector / button / Undo point", async () => { await item("Loading dock")(); await pressIn(inspector(page), "Redraw boundary"); await clickMap(page, [0.3, 0.4]); }),
      nothing(VIEW, "inspector / button / Fit zone", item("Loading dock")),
      nothing(VIEW, "inspector / button / Close zone review", item("Loading dock")),
      nothing(VIEW, "map / button / Close zone overlay", item("Loading dock")),
      nothing(VIEW, "map / button / Zone settings", item("Loading dock")),
      nothing(READS, /sidebar \/ button \/ (Zone 1|Loading dock).*/),
      nothing(OPENS, "inspector / button / Remove zone", item("Loading dock")),
      nothing(LEAVES, "inspector / button / Keep", async () => { await item("Loading dock")(); await pressIn(inspector(page), "Remove zone"); }),
    ],
    "the analysis settings": [
      changing("inspector / field / Combined coverage target height", coverage, type("1.5"), changes("analysis", ["targetHeight"])),
      changing("inspector / button / Finish area", async () => { await coverage(); await pressIn(inspector(page), "Redraw area"); await clickMap(page, [0.2, 0.2], [0.8, 0.25], [0.6, 0.75]); }, click, changes("analysis", ["area"])),
      ...[1, 2, 3].map((corner) => changing(`map / drag / Coverage analysis area corner ${corner}`, async () => { await coverage(); await pressIn(inspector(page), "Edit boundary"); await mapStill(page); },
        dragBy(corner === 2 ? -14 : 14, 12), changes("analysis", ["area"]))),
      nothing(OPENS, "inspector / button / Redraw area", coverage),
      nothing(OPENS, "inspector / button / Edit boundary", coverage),
      nothing(VIEW, "inspector / button / Fit area on map", coverage),
      changing("inspector / button / Use default area", coverage, click, changes("analysis", ["area"])),
      nothing(OPENS, "inspector / button / Draw area", coverage),
      nothing(VIEW, /sidebar \/ button \/ Combined coverage ?Overlap & blind spots/),
      nothing(VIEW, "map / button / Area & analysis settings", reset),
      nothing(VIEW, "map / button / Coverage tool"),
    ],
    "survey notes": [
      changing("inspector / field / Survey title", item("Site visit"), typeThen("Roof visit", "Save survey note"), changes("note", ["title"])),
      changing("inspector / button / Add measurement", item("Roof visit"), async (element) => {
        await press(element);
        await inspector(page).getByRole("textbox", { name: "Measurement 2" }).fill("Span");
        await inspector(page).getByLabel("Value").nth(1).fill("9");
        await pressIn(inspector(page), "Save survey note");
      }, changes("note", ["measurements"])),
      changing("inspector / field / Measurement 1", item("Roof visit"), typeThen("Soffit", "Save survey note"), changes("note", ["measurements"])),
      changing("inspector / field / Value", item("Roof visit"), typeThen("2.9", "Save survey note"), changes("note", ["measurements"])),
      changing("inspector / field / Unit", item("Roof visit"), async (element) => { await element.selectOption("ft"); await pressIn(inspector(page), "Save survey note"); }, changes("note", ["measurements"])),
      changing("inspector / button / Remove measurement 1", item("Roof visit"), async (element) => { await press(element); await pressIn(inspector(page), "Save survey note"); }, changes("note", ["measurements"])),
      changing("inspector / button / Save survey note", async () => { await item("Roof visit")(); await field(inspector(page), "Installation notes").fill("Bring a ladder"); }, click, changes("note", ["notes"])),
      nothing(VIEW, "inspector / button / Close survey note", item("Roof visit")),
      nothing(VIEW, "inspector / button / Close", item("Roof visit")),
      nothing(VIEW, "inspector / button / Locate on map", item("Roof visit")),
      nothing(READS, /sidebar \/ button \/ (Site|Roof) visitMap pin.*/),
      nothing(READS, /sidebar \/ button \/ Device checkC-01.*/),
      nothing(READS, /map \/ button \/ Survey pin: (Site|Roof) visit/),
    ],
    "buildings and floors": [
      changing("buildings / field / Building name", buildingsForm("Rename Building A"), async (element) => { await element.fill("North wing"); await element.press("Enter"); }, changes("building", ["name"])),
      changing("buildings / field / Floor name", buildingsForm("Rename floor Ground floor"), async (element) => { await element.fill("Lobby"); await element.press("Enter"); }, changes("floor", ["name"])),
      changing("buildings / button / Save", async () => {
        await reset();
        await showBuildings(page);
        await pressIn(buildings(page), "Manage");
        await press(buildings(page).getByRole("button", { name: "Rename floor Lobby", includeHidden: true }));
        await buildings(page).getByRole("textbox").fill("Ground floor");
      }, click, changes("floor", ["name"])),
      changing(/buildings \/ field \/ New floor in .+/, buildingsForm("Add floor"), async (element) => { await element.fill("Level 3"); await element.press("Enter"); }, adds("floor")),
      changing("buildings / button / Add", async () => { await buildingsForm("Add floor")(); await buildings(page).getByRole("textbox").fill("Level 4"); }, click, adds("floor")),
      changing("buildings / field / New building", buildingsForm("Add building"), async (element) => { await element.fill("Annexe"); await element.press("Enter"); }, adds("building")),
      nothing(OPENS, "buildings / button / Manage", async () => { await reset(); await showBuildings(page); }),
      nothing(VIEW, "buildings / button / Done", inBuildings),
      nothing(OPENS, "buildings / button / Add floor", inBuildings),
      nothing(OPENS, "buildings / button / Add building", inBuildings),
      nothing(OPENS, /buildings \/ button \/ Rename (Building A|North wing)/, inBuildings),
      nothing(OPENS, "buildings / button / Rename floor Ground floor", inBuildings),
      nothing(OPENS, "buildings / button / Rename floor Level 2", inBuildings),
      nothing(LEAVES, "buildings / button / Cancel", async () => { await buildingsForm("Add floor")(); await buildings(page).getByRole("textbox").fill("Never added"); }),
      nothing(VIEW, /buildings \/ button \/ Ground floor, .+/),
      nothing(VIEW, /buildings \/ button \/ Level 2, .+/),
      nothing(OPENS, "buildings / button / Delete Ground floor", inBuildings),
      nothing(OPENS, "buildings / button / Delete Level 2", inBuildings),
      nothing(OPENS, /buildings \/ button \/ Delete (Building A|North wing)/, inBuildings),
      // A building with floors is refused, which leaves this to close.
      nothing(LEAVES, "buildings / button / Close", async () => {
        await inBuildings();
        await press(buildings(page).getByRole("button", { name: /^Delete (Building A|North wing)$/, includeHidden: true }));
        await pressIn(buildings(page), "Delete");
        await expect(buildings(page).locator("[data-delete-box]")).toContainText("was not deleted");
      }),
      changing("buildings / button / Delete", async () => { await inBuildings(); await press(buildings(page).getByRole("button", { name: "Delete Level 4", exact: true, includeHidden: true })); }, click, removes("floor")),
      // Last: it folds the floors away.
      nothing(VIEW, /buildings \/ button \/ (Building A|North wing) ?\d+/),
    ],
    "tools and new items": [
      changing("map / button / Camera tool", reset, places([0.2, 0.3]), adds("device")),
      changing("map / button / Reader tool", reset, places([0.2, 0.5]), adds("device")),
      changing("map / button / Light tool", reset, places([0.2, 0.7]), adds("device")),
      ...["4 MP varifocal dome", "8 MP outdoor bullet", "Credential reader", "Exterior LED light", "Door contact", "Motion detector", "IP door intercom", "8-port PoE switch", "Wall equipment cabinet"].map((name, index) =>
        changing(`window Equipment / button / Place ${name}`, window_("Equipment"), places([0.12 + 0.09 * index, 0.85]), adds("device"))),
      changing("map / button / Cable tool", reset, namedThenSave("Save route", "Route name", "Typed path", [0.5, 0.15]), addsNamed("route", "Typed path")),
      changing("sidebar / button / Add cable route", reset, thenSave("Save route", [0.6, 0.15]), adds("route")),
      changing("map / button / Wall tool", reset, namedThenSave("Save wall", "Wall name", "Typed barrier", [0.8, 0.2], [0.9, 0.3]), addsNamed("obstruction", "Typed barrier")),
      changing("sidebar / button / Wall", reset, thenSave("Save wall", [0.8, 0.5], [0.9, 0.6]), adds("obstruction")),
      changing("map / button / Obstacle tool", reset, thenSave("Save obstruction", [0.35, 0.2], [0.55, 0.2], [0.45, 0.45]), adds("obstruction")),
      changing("sidebar / button / Obstruction", reset, thenSave("Save obstruction", [0.6, 0.35], [0.85, 0.4], [0.7, 0.65]), adds("obstruction")),
      changing("map / button / Zone tool", reset, namedThenSave("Save zone", "Zone name", "Typed area", [0.3, 0.3], [0.6, 0.35], [0.45, 0.6]), addsNamed("zone", "Typed area")),
      changing("sidebar / button / Draw zone", reset, thenSave("Save zone", [0.4, 0.4], [0.75, 0.45], [0.55, 0.7]), adds("zone")),
      changing("map / button / Survey tool", reset, async (element) => {
        await places([0.55, 0.85])(element);
        await field(inspector(page), "Survey title").fill("Gate");
        await pressIn(inspector(page), "Save survey note");
      }, adds("note")),
      changing("sidebar / button / Pin survey note", reset, async (element) => {
        await places([0.65, 0.85])(element);
        await field(inspector(page), "Survey title").fill("Fence");
        await pressIn(inspector(page), "Save survey note");
      }, adds("note")),
      nothing(OPENS, "map / button / Catalog tool"),
      nothing(OPENS, "sidebar / button / Catalog & equipment"),
      nothing(VIEW, "map / button / Select tool"),
      nothing("measures a distance on the map, which is not kept", "map / button / Measure tool", reset, places([0.3, 0.4], [0.5, 0.5])),
      nothing(VIEW, "map / button / Clear measurement", async () => { await reset(); await pressTool(page, "Measure"); await clickMap(page, [0.3, 0.4], [0.5, 0.5]); }),
    ],
    "deletions": [
      changing("inspector / button / Remove wall", item("North wall"), click, removes("obstruction")),
      changing("inspector / button / Remove obstruction", item("Plant room"), click, removes("obstruction")),
      changing("inspector / button / Remove route", item("Riser"), click, removes("route")),
      changing("inspector / button / Remove", async () => { await item("Loading dock")(); await pressIn(inspector(page), "Remove zone"); }, click, removes("zone")),
    ],
    "the map's view": [
      // First, while the map is still the street map that its links name.
      ...["Leaflet", "OpenStreetMap", "USGS The National Map", "Photon", "© OpenStreetMap contributors"].map((name) =>
        nothing(READS, `map / link / ${name}`, name === "Photon" || name.startsWith("©")
          ? async () => { await reset(); await fillHidden(page.getByLabel("Search address or coordinates"), "Test Hall"); await pressIn(page.locator(".map-topbar"), "Search property"); }
          : name.startsWith("USGS") ? aligning(0) : reset, link)),
      nothing(VIEW, "map / button / Choose map provider"),
      ...["Street", "Satellite", /OpenStreetMapStreet map · no key needed/, /USGS ImagerySatellite \/ aerial · U\.S\. coverage/, /Google Maps(Connect your Maps API key|Satellite & street)/].map((name) =>
        nothing(VIEW, typeof name === "string" ? `map / button / ${name}` : new RegExp(`map / button / ${name.source}`), async () => {
          await reset();
          if (typeof name !== "string") await pressIn(page.locator(".map-topbar"), "Choose map provider");
        })),
      // The map says over its middle that no satellite picture loads in these tests.
      nothing(VIEW, "map / button / Use street map", aligning(0)),
      nothing(VIEW, "map / button / Dismiss map message", aligning(0)),
      nothing(VIEW, "map / button / Fit plan"),
      nothing(VIEW, "map / button / Zoom in"),
      nothing(VIEW, "map / button / Zoom out"),
      nothing(VIEW, "map / button / DORI", reset),
      nothing(VIEW, "map / button / Visibility"),
      nothing(VIEW, /map \/ button \/ (Hide|Show) camera coverage/),
      nothing(VIEW, "map / field / Coverage view", reset, type("combined")),
      nothing(VIEW, "map / field / Search address or coordinates", reset, type("Test Hall")),
      nothing(VIEW, "map / button / Search property", async () => { await reset(); await fillHidden(page.getByLabel("Search address or coordinates"), "41.8898, -87.6366"); }),
      nothing(VIEW, "map / button / Clear address search", async () => { await reset(); await fillHidden(page.getByLabel("Search address or coordinates"), "Test Hall"); }),
      nothing(VIEW, /map \/ button \/ Test HallExample Street 1, Springfield/, async () => { await reset(); await fillHidden(page.getByLabel("Search address or coordinates"), "Test Hall"); await pressIn(page.locator(".map-topbar"), "Search property"); }),
      nothing(VIEW, "map / button / Dismiss search results", async () => { await reset(); await fillHidden(page.getByLabel("Search address or coordinates"), "Test Hall"); await pressIn(page.locator(".map-topbar"), "Search property"); }),
      nothing(VIEW, "map / button / Dismiss located property", found_),
      nothing(VIEW, "sidebar / button / Hide cameras"),
      nothing(VIEW, "sidebar / button / Hide access control"),
      nothing(VIEW, "sidebar / button / Hide network switches"),
      nothing(VIEW, /sidebar \/ button \/ (.+)\.png.+ · Plan overlay/),
      nothing("says that opening a project file is not available yet", "sidebar / button / Open saved project"),
    ],
    "the header, the tabs and the windows": [
      nothing(VIEW, "header / link / PhySec"),
      nothing(EXPORTS, "header / button / Export"),
      nothing("says that review is not available yet", "header / button / Review design"),
      nothing(VIEW, "header / button / Saved"),
      nothing(VIEW, "header / button / Close the list", async () => { await reset(); await press(statusButton(page)); }),
      ...["Overview", "Design", "Revisions", "Equipment", "Materials", "Capacity", "Review"].map((name) => nothing(OPENS, `nav / button / ${name}`)),
      nothing(VIEW, "panels / button / Project & layers"),
      nothing(VIEW, "panels / button / Properties"),
      nothing(VIEW, "page / button / Dismiss notification", withToast(async () => {})),
      ...Object.entries(windows).flatMap(([title, open]) => [
        nothing("removes a message", `window ${title} / button / Dismiss notification`, withToast(open)),
        nothing(VIEW, `window ${title} / button / Close dialog`, async () => { await reset(); await open(); }),
      ]),
      nothing(VIEW, "window Equipment / button / Close", window_("Equipment")),
      nothing(VIEW, "window Bill of materials / button / Close", window_("Materials")),
      nothing(VIEW, /window Equipment \/ button \/ Equipment catalog \d+/, window_("Equipment")),
      nothing(VIEW, /window Equipment \/ button \/ Project schedule \d+/, window_("Equipment")),
      ...["C-01", "R-01", "SW-01"].map((id) => nothing(READS, `window Equipment / button / Locate ${id} on Ground floor`,
        async () => { await window_("Equipment")(); await press(openWindow(page).getByRole("tab", { name: /Project schedule/ })); })),
      nothing(VIEW, "window Equipment / field / Search equipment", window_("Equipment"), type("camera")),
      nothing(VIEW, "window Equipment / field / Filter equipment type", window_("Equipment"), choose("camera")),
      nothing(EXPORTS, "window Bill of materials / button / Export materials CSV", window_("Materials")),
      nothing(READS, "window Bill of materials / button / Quantities", window_("Materials")),
      nothing(VIEW, /window .+ \/ button \/ Continue designing/, window_("Overview")),
      nothing("says that opening a project file is not available yet", /window .+ \/ button \/ Open project/, window_("Overview")),
      nothing(LEAVES, "window Choose a PDF page / button / Cancel", pdfPages),
      nothing(VIEW, "window Choose a PDF page / button / Next PDF page", pdfPages),
      nothing(VIEW, "window Choose a PDF page / button / Previous PDF page", async () => { await pdfPages(); await press(openWindow(page).getByRole("button", { name: "Next PDF page" })); }),
      ...["1 · a-001", "2 · a-101", "3 · a-201"].map((name) => nothing(VIEW, `window Choose a PDF page / button / Select page ${name}`, pdfPages)),
      nothing(VIEW, "window Choose a PDF page / field / PDF page number", pdfPages, type("2")),
      nothing(VIEW, "window Connect Google Maps / field / Maps JavaScript API key", async () => { await reset(); await pressIn(page.locator(".map-topbar"), "Choose map provider"); await press(page.locator(".source-menu button", { hasText: "Google Maps" })); }, type("made-up-for-this-test")),
      nothing(VIEW, "window Connect Google Maps / button / Keep current map", async () => { await reset(); await pressIn(page.locator(".map-topbar"), "Choose map provider"); await press(page.locator(".source-menu button", { hasText: "Google Maps" })); }),
      nothing(READS, "window Connect Google Maps / link / Google Maps setup guide", async () => { await reset(); await pressIn(page.locator(".map-topbar"), "Choose map provider"); await press(page.locator(".source-menu button", { hasText: "Google Maps" })); }, link),
      // Last of these: the map is Google's from here on, until the next reload.
      nothing("keeps a map key for this page alone", "window Connect Google Maps / button / Connect Google Maps",
        async () => { await reset(); await pressIn(page.locator(".map-topbar"), "Choose map provider"); await press(page.locator(".source-menu button", { hasText: "Google Maps" })); await fillHidden(openWindow(page).getByLabel("Maps JavaScript API key"), "made-up-for-this-test"); }),
      nothing(VIEW, "window Export design / field / Floors", async () => { await reset(); await pressIn(page.locator(".app-header"), "Export"); }, choose("all")),
      nothing(VIEW, "window Export design / field / Paper size", async () => { await reset(); await pressIn(page.locator(".app-header"), "Export"); }, choose("a4")),
      nothing(VIEW, "window Export design / field / Plan coverage", async () => { await reset(); await pressIn(page.locator(".app-header"), "Export"); }, choose("dori")),
      nothing(EXPORTS, "window Export design / button / Download editable project (JSON)", async () => { await reset(); await pressIn(page.locator(".app-header"), "Export"); }),
      ...["Preview PDF", "Download PDF", "Next report page", "Previous report page", "Report page"].map((name) =>
        nothing(EXPORTS, `window Export design / ${name === "Report page" ? "field" : "button"} / ${name}`, async () => {
          await reset();
          await pressIn(page.locator(".app-header"), "Export");
          if (name === "Preview PDF") return;
          await pressIn(openWindow(page), "Preview PDF");
          await expect(openWindow(page).getByRole("button", { name: "Download PDF" })).toBeVisible({ timeout: 60_000 });
          if (name === "Previous report page") await press(openWindow(page).getByRole("button", { name: "Next report page" }));
        }, name === "Report page" ? choose("1") : click)),
    ],
    "a drawing dropped on the map, and a PDF page": [
      changing(/window Choose a PDF page \/ button \/ Use page \d/, pdfPages, async (element) => { await press(element); drawing = null; }, plan(["filename"], ["name", "sourcePdf", ...PLACED])),
    ],
  };
  /** Not a control: a drawing dropped on the map, which the list above cannot find. */
  const dropped = async () => {
    await reset();
    const { buffer, mimeType } = await drawingFile(page, "Dropped.png", 100, 50);
    await page.locator(".map-viewport").evaluate((element, [data, type_]) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(data), (character) => character.charCodeAt(0))], "Dropped.png", { type: type_ }));
      element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, [buffer.toString("base64"), mimeType]);
    drawing = { name: "Dropped.png", width: 100, height: 50 };
  };

  // Every control is in one of the two lists, and in one of them alone.
  const all = Object.values(groups).flat();
  const whole = (name) => new RegExp(`^(?:${name.source})$`);
  const unlisted = [...found].filter(([control]) => !all.some(({ name }) => whole(name).test(control))).map(([control, where]) => `${control} (${where})`);
  expect(unlisted, "give each of these controls a use in this test, or a reason why it saves nothing").toEqual([]);
  const both = [...found.keys()].filter((control) => new Set(all.filter(({ name }) => whole(name).test(control)).map(({ saves }) => Boolean(saves))).size > 1);
  expect(both, "a control is in one list alone").toEqual([]);
  // One use shows one control: a pattern that took two could leave one of them never used.
  const wide = all.map(({ name }) => [...found.keys()].filter((control) => whole(name).test(control))).filter((controls) => controls.length > 1);
  expect(wide, "give each of these a use of its own").toEqual([]);

  /** The project file as the page makes it, without what only tells of the page: the floor shown, the time and the images. */
  const projectFile = async () => {
    await reset();
    await pressIn(page.locator(".app-header"), "Export");
    const download = page.waitForEvent("download");
    await openWindow(page).getByRole("button", { name: "Download editable project (JSON)" }).click();
    const file = JSON.parse(readFileSync(await (await download).path(), "utf8"));
    await closeWindows();
    delete file.exportedAt;
    delete file.activeFloorId;
    for (const { plan } of file.floors) {
      delete plan.url;
      // A floor with no drawing has a blank plan, which lies where the map was when the floor was added and is no item.
      if (!plan.filename) { delete plan.lat; delete plan.lng; }
    }
    return file;
  };
  /** How many entries the change log has when nothing but what was expected was saved. */
  let entries;
  const reload = async (group) => {
    const before = await projectFile();
    expect(log().length, `${group}: no edit that was not expected`).toBe(entries);
    await page.reload();
    await expect(page.locator("main.workspace")).toBeVisible();
    await keepMessages();
    await expect(statusButton(page).locator(".save-state")).toHaveText("Saved");
    // The same file imported again takes its saved place, and nothing is sent for it.
    if ((await planImage().count()) === 0 && drawing) {
      await importDrawing();
      await expect(planImage()).toHaveCount(1);
    }
    await page.waitForTimeout(400);
    expect(await projectFile(), `${group}: the same project after a reload`).toEqual(before);
    expect(log().length, `${group}: a reload writes nothing`).toBe(entries);
  };

  entries = log().length;
  await reload("the design");
  const used = new Set();
  for (const [group, steps] of Object.entries(groups)) {
    for (const { name, at, use, saves, why } of steps) {
      const what = `${group}: ${name.source}`;
      await test.step(`${what}${why ? ` (saves nothing: ${why})` : ""}`, async () => {
        // What a control saves late would be met here, at the next one, or at the group's reload.
        expect(log().length, `before ${what}: nothing saved by what went before`).toBe(entries);
        // A way to a control answers how many edits it made itself.
        entries += (await at()) ?? 0;
        const element = await controlOn(page, name);
        expect(log().length, `${what}: nothing saved on the way to it`).toBe(entries);
        const requests = sent;
        // A control that is disabled would save nothing whatever it is for.
        if (!saves) await expect(element, `${what}: enabled`).toBeEnabled();
        await use(element);
        if (saves) {
          await settled();
          try {
            await expect.poll(() => log().length, `${what}: one new entry`).toBe(entries + 1);
          } catch (error) {
            // What the page had then, for a log that is all there is to read: an edit that never reached the queue leaves
            // the header at "Saved", and its form shows why.
            throw new Error(`${error.message}\n${what}: requests sent since the control was used: ${sent - requests}. ${await shownState()}`);
          }
          await settled();
          const added = log().slice(entries);
          entries += added.length;
          expect(added.length, `${what}: one new entry and no more`).toBe(1);
          // A new building always comes with its first floor.
          expect(added[0].map(({ item }) => item), `${what}: one change`).toEqual(saves.item === "building" && saves.action === "add" ? ["building", "floor"] : [saves.item]);
          const change = changeIn(added[0][0]);
          expect([change.item, change.action], what).toEqual([saves.item, saves.action]);
          if (saves.name) expect(added[0][0].after.values.name.value, `${what}: the name typed`).toBe(saves.name);
          if (saves.action === "change") {
            expect(change.keys, what).toEqual(expect.arrayContaining(saves.keys));
            expect(change.keys.filter((key) => ![...saves.keys, ...saves.also].includes(key)), `${what}: nothing else`).toEqual([]);
          }
        } else {
          await page.waitForTimeout(100);
          expect([log().length, sent], `${what}: nothing saved, and nothing sent`).toEqual([entries, requests]);
        }
        for (const control of found.keys()) if (whole(name).test(control)) used.add(control);
      });
    }
    await reload(group);
  }
  expect([...found.keys()].filter((control) => !used.has(control)), "every control was used").toEqual([]);

  // A drawing dropped on the map.
  await dropped();
  await settled();
  await expect.poll(() => log().length).toBe(entries + 1);
  entries += 1;
  expect(changeIn(log().at(-1)[0])).toMatchObject({ item: "placement", action: "change", keys: expect.arrayContaining(["filename"]) });
  await reload("a dropped drawing");
});
