// The workspace's controls, in one place (Story 2.1, story 4; E01-REQ-27): `EDITING` are those that change the
// project, or are only there to, and are left out for a Viewer; `READING` stay for everyone. view-only.spec.mjs finds
// every control an Editor is shown and fails on one that is in neither list, or in both, so a control added to the
// workspace has to be put in one of them; it then fails if a Viewer's page holds one of `EDITING`.
//
// A control is written "place / kind / name", as `controlsOn` answers it. The place is the window or the part of the
// page it is in; the kind is button, field, file, link or drag (something on the map that can be dragged).
// every-control.spec.mjs uses each of an Editor's and shows what it saves.
import { expect } from "@playwright/test";

/**
 * Shown only where there is no server: a shared project offers no undo and redo (story 2.2, E01-REQ-47), takes no photo
 * in a survey note (E01-REQ-45), removes no note that its store has (E01-REQ-36), and has no cost, accessory or labour
 * to enter in the materials window (E01-REQ-43).
 */
export const NO_SERVER_ONLY = [
  /^nav \/ button \/ (Undo|Redo)$/, /^inspector \/ button \/ (Add photos|Remove photo \d+|Delete note|Remove note)$/, /^inspector \/ file \/ /,
  /^window Bill of materials \/ field \/ (Include installation labor|Unit cost for .+|Description|Quantity|Unit|Unit cost \(USD\))$/,
  /^window Bill of materials \/ button \/ (Add accessory|Add labor|Edit .+|Remove .+|Cancel|Add line|Save changes)$/,
];

/**
 * The list of the save status offers this to an Editor who holds edits since the right to edit was lost (version 6 story
 * 2.3, story 4): it sends them. every-control.spec.mjs's walk loses no role; access-lost.spec.mjs shows it, with what it
 * saves.
 */
export const EDITING_WITH_UNSAVED = [/^header \/ button \/ Save again$/];

/**
 * Shown only for a floor or a building that was deleted and still holds something not saved (version 6 story 2.6, part
 * 3), which the walk never has: its window, which lets it all go. project-deleted-floor.spec.mjs uses it, and shows that
 * it sends nothing. The button that opens the window stays for a Viewer, who may copy there.
 */
export const EDITING_DELETED = [/^window .+ was deleted \/ button \/ Let it all go$/];

export const EDITING = [
  ...EDITING_DELETED,
  ...NO_SERVER_ONLY,
  ...EDITING_WITH_UNSAVED,
  // The save status, which opens the list of what is not saved: a Viewer has nothing to save
  /^header \/ button \/ (Saved|Close the list)$/,
  // Toolbar and the narrow page's bar
  /^panels \/ button \/ Import plan$/,
  // Buildings and floors
  /^buildings \/ button \/ (Manage|Done|Rename .+|Remove .+|Delete .+|Delete|Close|Add floor|Add building|Cancel|Add|Save)$/,
  /^buildings \/ field \/ (Building name|Floor name|New building|New floor in .+)$/,
  // The other lists beside the map
  /^sidebar \/ button \/ (Lock plan|Unlock plan|Draw zone|Pin survey note|Wall|Obstruction|Add cable route|Import site plan|Open saved project|Catalog & equipment)$/,
  // The map
  /^map \/ button \/ (Camera|Reader|Light|Wall|Obstacle|Zone|Survey|Catalog|Cable) tool$/,
  /^map \/ button \/ (Bring plan here|Import plan|Import floor drawing|Zone settings|Area & analysis settings|Adjust camera)$/,
  /^map \/ drag \/ .+$/,
  // The plan's properties, and matching it by two points
  /^inspector \/ button \/ (Plan details|Alignment|Details|Import drawing|Two-point alignment|Undo last alignment|50% overlay|Hide plan|Show plan|Bring plan to map center|Nudge plan \w+ 1 metre|Lock alignment|Unlock alignment|Reset rotation & scale|Move plan to map center|Replace drawing)$/,
  /^inspector \/ field \/ (Opacity\d+%|Rotation|Width|Latitude|Longitude|Plan name)$/,
  /^inspector \/ button \/ (Cancel two-point alignment|Match building|Apply alignment|Start over|Back|View plan points|Hide plan points)$/,
  /^inspector \/ field \/ Alignment preview opacity$/,
  // An item's properties
  /^inspector \/ button \/ (Add device survey note|Remove device( & connected routes)?)$/,
  /^inspector \/ field \/ (Device name|Model \/ specification|Installation status|Mounting \/ installation|Design intent|Installation notes)$/,
  /^inspector \/ field \/ (Horizontal stream resolution|Lens focal length|Horizontal FOV|Mounting height|Tilt downward|Target plane height|Analysis distance|Aim \/ bearing|Adjust camera bearing|Sensor width|Camera aspect ratio|Width \/ height ratio)$/,
  /^inspector \/ button \/ Advanced optics$/,
  /^inspector \/ field \/ .+ (stream bitrate|recording time|PoE allocation|copper ports|PoE ports|total PoE budget|max PoE per port)$/,
  /^inspector \/ field \/ Requires a switch port$/,
  /^inspector \/ field \/ (Route name|From device|To device|Cable type|Slack allowance)$/,
  /^inspector \/ button \/ (Edit path|Remove route|Save route|Undo last waypoint)$/,
  /^inspector \/ field \/ (Wall name|Obstruction name|Height above floor|Blocks camera views)$/,
  /^inspector \/ button \/ (Edit shape|Remove wall|Remove obstruction|Save wall|Save obstruction|Undo last point)$/,
  /^inspector \/ field \/ (Zone name|Zone type|DORI target|Required zone coverage \(%\))$/,
  /^inspector \/ button \/ (Redraw boundary|Remove zone|Remove|Keep|Save zone|Undo point)$/,
  /^inspector \/ field \/ Combined coverage target height$/,
  /^inspector \/ button \/ (Draw area|Redraw area|Edit boundary|Use default area|Finish area)$/,
  /^inspector \/ field \/ (Survey title|Measurement \d+|Value|Unit)$/,
  /^inspector \/ button \/ (Add measurement|Remove measurement \d+|Save survey note)$/,
  /^inspector \/ button \/ (Cancel|Close)$/,
  // Windows
  /^page \/ file \/ /,
  /^window (Bring your site into focus|Choose a PDF page) \/ (?!button \/ (Close dialog|Dismiss notification)$)/,
  /^window .+ \/ button \/ Open project$/,
  /^window .+ \/ button \/ Continue designing$/,
  /^window Equipment \/ button \/ (Equipment catalog \d+|Project schedule \d+|Place .+)$/,
  /^window Capacity planning \/ field \/ /,
  /^window Export design \/ button \/ Download editable project \(JSON\)$/,
];

/**
 * The list of the save status offers these where something is not saved (version 6 story 2.3, story 3), to a Viewer too:
 * copying changes nothing. Its walks have nothing unsaved; copying.spec.mjs shows them.
 */
export const WITH_UNSAVED = [
  /^header \/ button \/ (Copy|Copy all|Close the text)$/,
  /^header \/ field \/ Copying is not allowed here\. This is the text as it was when you pressed Copy: select it and copy it\.$/,
];

/**
 * "Compare" is offered wherever an item in conflict is shown (version 6 story 2.5, story 2), to a Viewer too: the
 * comparison changes nothing. The walks have no conflict; conflict.spec.mjs shows them, and the buttons of the panel.
 */
export const WITH_CONFLICT = [/^(header|inspector|buildings|window Capacity planning) \/ button \/ Compare$/];

/**
 * The notice of edits kept in this browser offers this, to a Viewer too (version 6 story 2.3, story 6): it opens the panel,
 * which copies and discards what is kept and changes nothing of the project; "Put back" in it, which does, is there for a
 * person who may edit alone (put-back.spec.mjs). The walks keep nothing; kept-offer.spec.mjs shows the notice and the
 * panel's buttons, which are in a window of its own.
 */
export const WITH_KEPT = [/^page \/ button \/ Show them$/];

export const READING = [
  ...WITH_UNSAVED,
  ...WITH_CONFLICT,
  ...WITH_KEPT,
  /^header \/ link \/ PhySec$/,
  /^header \/ button \/ (Export|Review design)$/,
  /^nav \/ button \/ (Overview|Design|Revisions|Equipment|Materials|Capacity|Review)$/,
  /^panels \/ button \/ (Project & layers|Properties)$/,
  // Floors, and what is on the floor shown
  /^buildings \/ button \/ (Building A|Annexe) ?\d+$/,
  /^buildings \/ button \/ (Ground floor|Level 2), (no drawing|drawing attached|drawing not saved), \d+ devices?, \d+ barriers?$/,
  /^sidebar \/ button \/ (Hide|Show) (site plan|cameras|access control|network switches)$/i,
  /^sidebar \/ button \/ Ground\.pngGround floor · Plan overlay$/,
  /^sidebar \/ button \/ (Import a drawingLevel 2 · Plan overlay|Equipment schedule|Combined coverage ?Overlap & blind spots)$/,
  /^sidebar \/ button \/ (Zone 1Other area(Saved)?|Site visitMap pin(Saved)?|Device checkC-01(Saved)?|Wall 13 m(Saved)?|Obstruction 12 m(Saved)?|Cable route 1(Saved)?)$/,
  // The map
  /^map \/ field \/ (Search address or coordinates|Coverage view)$/,
  /^map \/ button \/ (Clear address search|Search property|Dismiss located property|Dismiss search results|Test HallExample Street 1, Springfield|Choose map provider|Street|Satellite|Use street map|Dismiss map message)$/,
  /^map \/ button \/ (OpenStreetMapStreet map · no key needed|USGS ImagerySatellite \/ aerial · U\.S\. coverage|Google Maps(Connect your Maps API key|Satellite & street))$/,
  /^map \/ button \/ (Select|Coverage|Measure) tool$/,
  /^map \/ button \/ (Fit plan|Zoom in|Zoom out|Clear measurement)$/,
  /^map \/ button \/ ((Hide|Show) camera coverage|Visibility|DORI|Close zone overlay|Zone details|Analysis details|Camera details)$/,
  /^map \/ link \/ (Leaflet|OpenStreetMap|USGS The National Map|Photon|© OpenStreetMap contributors)$/,
  // Items on the map, which can be chosen
  /^map \/ button \/ (C-01 — 4 MP varifocal dome|R-01 — Credential reader|SW-01 — 8-port PoE switch|Survey pin: (Site visit|New survey note))$/,
  // An item's properties
  /^inspector \/ button \/ (Visibility|DORI|Zone 1|View combined summary|Fit zone|Close zone review|Fit area on map|Locate on map|Close survey note)$/,
  /^inspector \/ button \/ (Device check(Saved)?|Recording & PoE|Switch capacity|Network & PoE)$/,
  // Not controls: values that scroll, and so take the focus.
  /^inspector \/ button \/ Values$/,
  /^window Bill of materials \/ button \/ Quantities$/,
  /^inspector \/ link \/ IEC 62676-4:2014 DORI thresholds$/,
  // Windows
  /^window .+ \/ button \/ (Close dialog|Close)$/,
  /^window Equipment \/ (field \/ (Search equipment|Filter equipment type)|button \/ Locate .+)$/,
  /^window Bill of materials \/ button \/ Export materials CSV$/,
  /^window Capacity planning \/ button \/ (Recording|Switches(\d+ over)?|Unassigned \(\d+\)|Locate)$/,
  /^window Export design \/ field \/ (Floors|Paper size|Plan coverage)$/,
  /^window Export design \/ button \/ (Preview PDF|Preparing PDF…|Cancel|Download PDF|Previous report page|Next report page)$/,
  /^window Export design \/ field \/ Report page$/,
  /^window Connect Google Maps \/ (field \/ Maps JavaScript API key|link \/ Google Maps setup guide|button \/ (Keep current map|Connect Google Maps))$/,
  /^(page|window .+) \/ button \/ Dismiss notification$/,
];

/**
 * Every control the workspace holds now, on screen or not, as "place / kind / name". The account menu is left out:
 * it is the same on every page and holds nothing of the project. So is the notice of input kept through a sign-in.
 */
export function controlsOn(page) {
  return read(page, null);
}

/**
 * The first control that is `name`, a regular expression of the whole "place / kind / name", as a locator; it fails when
 * there is none. One that can be seen is taken before one that cannot.
 */
export async function controlOn(page, name) {
  await expect.poll(() => read(page, name.source), `the control ${name.source} is on the page`).toBe(true);
  return page.locator("[data-control-under-test]");
}

/** The controls, or with `wanted` whether there is one of that name, which is then marked for `controlOn`. */
function read(page, wanted) {
  return page.evaluate((target) => {
    const placeOf = (element) => {
      const dialog = element.closest("dialog");
      if (dialog) return `window ${dialog.getAttribute("aria-label")}`;
      const places = [[".floor-manager", "buildings"], [".sidebar", "sidebar"], [".inspector", "inspector"], [".map-viewport", "map"],
        [".app-header", "header"], [".workflow-nav", "nav"], [".compact-panels", "panels"]];
      return places.find(([selector]) => element.closest(selector))?.[1] ?? "page";
    };
    const nameOf = (element) => {
      const label = [...(element.labels ?? [])].map((each) => {
        // A label around its field: its caption, without the field's own words.
        const copy = each.cloneNode(true);
        copy.querySelectorAll("input, select, textarea, small, .unit, .route-number-field, .barrier-number-field").forEach((part) => part.remove());
        return copy.textContent;
      }).join(" ");
      return (element.getAttribute("aria-label") || label || element.textContent.trim() || element.getAttribute("title") || element.querySelector("img")?.alt || "")
        .replace(/\s+/g, " ").trim();
    };
    const kindOf = (element) => {
      if (element.matches("input[type=file]")) return "file";
      if (element.matches("input, select, textarea, [contenteditable]")) return "field";
      return element.matches("a") ? "link" : "button";
    };
    const found = new Set();
    const named = [];
    const add = (element, id) => { found.add(id); named.push([element, id]); };
    const app = document.querySelector(".app");
    for (const element of app.querySelectorAll("button, input, select, textarea, a[href], summary, [contenteditable], [role=button], [role=tab], [role=textbox], [tabindex='0'], .leaflet-interactive.leaflet-marker-icon")) {
      if (element.closest(".account-menu, .pending-notice") || element.matches(".leaflet-container, .leaflet-marker-draggable:not(.physec-device-marker)")) continue;
      const marker = element.classList.contains("leaflet-marker-icon");
      add(element, `${placeOf(element)} / ${kindOf(element)} / ${marker ? element.title : nameOf(element)}`);
    }
    for (const element of app.querySelectorAll(".leaflet-marker-draggable, [draggable=true]")) add(element, `${placeOf(element)} / drag / ${element.title}`);
    if (target === null) return [...found];
    for (const element of document.querySelectorAll("[data-control-under-test]")) element.removeAttribute("data-control-under-test");
    const is = new RegExp(`^(?:${target})$`);
    const matches = named.filter(([, id]) => is.test(id)).map(([element]) => element);
    const element = matches.find((each) => each.checkVisibility()) ?? matches[0];
    element?.setAttribute("data-control-under-test", "");
    return Boolean(element);
  }, wanted);
}

const inList = (list, control) => list.some((pattern) => pattern.test(control));

/** What is wrong with the lists for `controls`: those in neither list, and those in both. */
export function listProblems(controls) {
  return controls.flatMap((control) => {
    const [editing, reading] = [inList(EDITING, control), inList(READING, control)];
    if (editing === reading) return [`${editing ? "in both lists" : "in neither list"}: ${control}`];
    return [];
  });
}

export const editingAmong = (controls) => controls.filter((control) => inList(EDITING, control));

/** The entries of `EDITING` that none of `controls`, a shared project's, matches, but for those the walk cannot be shown. */
export const unseenEditing = (controls) => unseen(EDITING.filter((pattern) => !NO_SERVER_ONLY.includes(pattern) && !EDITING_WITH_UNSAVED.includes(pattern) && !EDITING_DELETED.includes(pattern)), controls);
/** The entries of `READING` that none of `controls` matches. */
export const unseenReading = (controls) => unseen(READING.filter((pattern) => ![...WITH_UNSAVED, ...WITH_CONFLICT, ...WITH_KEPT].includes(pattern)), controls);
const unseen = (list, controls) => list.filter((pattern) => !controls.some((control) => pattern.test(control))).map(String);
