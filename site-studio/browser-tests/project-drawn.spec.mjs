import { expect, test } from "@playwright/test";
import { refusalFor } from "./answer-in-turn.mjs";
import { signInServers } from "./playwright.config.mjs";
import { openWithoutServer, person, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  answered, changesOf, heldRepeats, holdTimers, list, markOf, open, openList, openedBy, rows, sentBy, status, store, withoutChecks,
} from "./wall-helpers.mjs";
import { centreOf, clearMap, clickMap, drag, field, inspector, map, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// What is drawn and written on a floor besides devices and walls in a shared project (story 2.2; E01-REQ-12, 28, 45):
// cable routes, security zones, survey notes and a floor's analysis settings, saved by themselves.

test.describe.configure({ mode: "serial", timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const SPEC = "projectdrawn";
const markers = (page) => page.locator(".physec-device-marker");
const routeRow = (page) => sidebar(page).locator(".route-sidebar-list button");
const zoneRow = (page) => sidebar(page).locator(".zone-sidebar-list button");
const noteRow = (page) => sidebar(page).locator(".survey-note-list button");
const removeButton = (page) => inspector(page).getByRole("button", { name: /^Remove device/, includeHidden: true });
const reasons = (page) => inspector(page).locator(".save-reason");
const height = (page) => field(inspector(page), "Combined coverage target height");
const drawnIn = async (playwright, origin, project) => (await store(playwright, origin, project)).filter(({ item }) => item !== "device");
const byKind = (items) => Object.fromEntries(items.map((item) => [item.item, item]));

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
async function chooseDevice(page, label) {
  await press(markers(page).filter({ hasText: new RegExp(`^${label}( |$)`) }));
  await openProperties(page);
}
/** Draws a route with one bend between the floor's first two devices, or between those chosen. */
async function drawRoute(page, { to, bend = [0.5, 0.5] } = {}) {
  await pressTool(page, "Cable");
  if (to) {
    await openProperties(page);
    await field(inspector(page), "To device").selectOption({ label: to });
  }
  await clickMap(page, bend);
  await openProperties(page);
  await pressIn(inspector(page), "Save route");
}
async function drawZone(page) {
  await pressTool(page, "Zone");
  await clickMap(page, [0.25, 0.25], [0.45, 0.25], [0.35, 0.4]);
  await openProperties(page);
  await pressIn(inspector(page), "Save zone");
}
async function drawArea(page) {
  await pressTool(page, "Coverage");
  await openProperties(page);
  await pressIn(inspector(page), "Draw area");
  await clickMap(page, [0.2, 0.2], [0.8, 0.2], [0.8, 0.75], [0.2, 0.75]);
  await openProperties(page);
  await pressIn(inspector(page), "Finish area");
}
async function writeNote(page, title) {
  await openProperties(page);
  await field(inspector(page), "Survey title").fill(title);
  await pressIn(inspector(page), "Save survey note");
}
async function pinNote(page, title, at = [0.6, 0.3]) {
  await pressTool(page, "Survey");
  await clickMap(page, at);
  await writeNote(page, title);
}
/** Two saved cameras, as the floor's first. */
async function twoCameras(page) {
  await answered(page, () => place(page, [0.3, 0.6]));
  await answered(page, () => place(page, [0.7, 0.6]));
  await expect(status(page)).toHaveText("Saved");
}
/** Drags the first of `handles` a little, and answers how many changes that sent, all of them after the release. */
async function dragged(page, changes, handles) {
  await expect(handles.first()).toBeAttached();
  const panel = page.getByRole("button", { name: "Properties", exact: true });
  if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) === "true") await panel.click();
  const sent = changes.sent.length;
  await answered(page, () => centreOf(handles.first()).then((at) => drag(page, at, [14, 10])));
  await expect(status(page)).toHaveText("Saved");
  return (await sentBy(page, changes)) - sent;
}

test("A route, a zone, an analysis area and a note are saved: a second member sees all four; a drag is one change; the route and the zone are deleted by one each (E01-REQ-01 to 05, 09)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "four", SPEC);
  const changes = await changesOf(page);
  await twoCameras(page);
  await answered(page, () => drawRoute(page));
  await answered(page, () => drawZone(page));
  await answered(page, () => drawArea(page));
  await answered(page, () => pinNote(page, "Site visit"));
  await expect(status(page)).toHaveText("Saved");
  const held = await drawnIn(playwright, origin, project);
  expect(held.map(({ item, version }) => [item, version]).sort()).toEqual([["analysis", 1], ["note", 1], ["route", 1], ["zone", 1]]);
  await expect(routeRow(page).locator(".save-state")).toHaveText("Saved");
  await expect(zoneRow(page).locator(".save-state")).toHaveText("Saved");
  await expect(noteRow(page).locator(".save-state")).toHaveText("Saved");

  const second = await person(playwright, origin, { email: emailFor("fourtwo", testInfo, SPEC), name: "Walls fourtwo", projects: [{ projectId: project.id, role: "editor" }] });
  const context = await browser.newContext();
  try {
    await stayLocal(context);
    const other = await context.newPage();
    await signInThroughApi(context, origin, second);
    await open(other, origin, project);
    await expect(routeRow(other)).toContainText("Cable route 1");
    await expect(zoneRow(other)).toContainText("Zone 1");
    await expect(noteRow(other)).toContainText("Site visit");
    await pressTool(other, "Coverage");
    await expect(other.locator(".combined-area-source")).toHaveText("Custom area");
  } finally {
    await context.close();
  }

  // A waypoint, a zone's corner and the area's corner: one change each, when it is let go.
  await press(routeRow(page));
  expect(await dragged(page, changes, page.locator(".physec-route-handle"))).toBe(1);
  await press(zoneRow(page));
  expect(await dragged(page, changes, page.locator(".physec-coverage-area-handle"))).toBe(1);
  await press(page.getByRole("button", { name: "Close zone overlay", includeHidden: true }));
  await pressTool(page, "Coverage");
  await openProperties(page);
  await pressIn(inspector(page), "Edit boundary");
  expect(await dragged(page, changes, page.locator(".physec-coverage-area-handle"))).toBe(1);
  expect(changes.sent.slice(-3).map(({ changes: [change] }) => [change.item, change.action, Object.keys(change.values)])).toEqual([
    ["route", "change", ["via"]], ["zone", "change", ["points"]], ["analysis", "change", ["area"]],
  ]);
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  const after = byKind(await drawnIn(playwright, origin, project));
  expect([after.route.version, after.zone.version, after.analysis.version]).toEqual([2, 2, 2]);

  const again = await changesOf(page);
  await press(routeRow(page));
  await openProperties(page);
  await answered(page, () => pressIn(inspector(page), "Remove route"));
  await press(zoneRow(page));
  await openProperties(page);
  await pressIn(inspector(page), "Remove zone");
  await answered(page, () => pressIn(inspector(page), "Remove"));
  expect(again.sent.map(({ changes: [change] }) => [change.item, change.action])).toEqual([["route", "delete"], ["zone", "delete"]]);
  expect((await drawnIn(playwright, origin, project)).map(({ item }) => item).sort()).toEqual(["analysis", "note"]);
});

test("A zone's name and percentage, a route's name and slack and the common target height count while typed, are sent once when left and wait while not valid; a height, an area and the default again are versions 1, 2 and 3 (E01-REQ-02, 04, 20, 62 to 64)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "typed", SPEC);
  const changes = await changesOf(page);
  await twoCameras(page);
  await answered(page, () => drawRoute(page));
  await answered(page, () => drawZone(page));
  await openProperties(page);
  await answered(page, () => field(inspector(page), "DORI target").selectOption("detect"));
  await holdTimers(page, 2000);

  /** Types `good`, sent when the field is left, then `bad`, which is neither sent nor corrected before that. */
  async function typed(box, good, bad) {
    await openProperties(page);
    const sent = changes.sent.length;
    await box.fill(good);
    await expect(status(page), `typing ${good}`).toHaveText("Unsaved 1");
    expect(await sentBy(page, changes)).toBe(sent);
    await answered(page, () => box.blur());
    await expect(status(page)).toHaveText("Saved");
    await expect(box).toHaveValue(good);
    expect(changes.sent.length).toBe(sent + 1);
    if (bad === undefined) return;
    await box.fill(bad);
    await expect(status(page), `typing ${bad}`).toHaveText("Unsaved 1");
    await expect(box).toHaveValue(bad);
    // Something else is chosen: the field leaves the page with what is not valid, which is dropped.
    await chooseDevice(page, "C-01");
    await expect(status(page)).toHaveText("Saved");
    expect(await sentBy(page, changes)).toBe(sent + 1);
  }

  await press(zoneRow(page));
  await typed(field(inspector(page), "Zone name"), "Loading dock", "  ");
  await press(zoneRow(page));
  await typed(field(inspector(page), "Required zone coverage (%)"), "55", "200");
  await press(page.getByRole("button", { name: "Close zone overlay", includeHidden: true }));
  await press(routeRow(page));
  await typed(field(inspector(page), "Route name"), "Camera to switch");
  await press(routeRow(page));
  await typed(field(inspector(page), "Slack allowance"), "25", "");
  await pressTool(page, "Coverage");
  await typed(height(page), "1.5", "20");
  await pressTool(page, "Coverage");
  await openProperties(page);
  await expect(height(page)).toHaveValue("1.5");
  await expect(markOf(page)).toHaveText("Saved");

  const settings = async () => byKind(await drawnIn(playwright, origin, project)).analysis;
  expect([(await settings()).version, (await settings()).values]).toEqual([1, { area: null, targetHeight: 1.5 }]);
  await answered(page, () => drawArea(page));
  expect((await settings()).version).toBe(2);
  await openProperties(page);
  await answered(page, () => pressIn(inspector(page), "Use default area"));
  expect([(await settings()).version, (await settings()).values]).toEqual([3, { area: null, targetHeight: 1.5 }]);
  const held = byKind(await drawnIn(playwright, origin, project));
  expect([held.zone.values.name.value, held.zone.values.targetPercent, held.route.values.name.value, held.route.values.slackPercent]).toEqual(["Loading dock", 55, "Camera to switch", 25]);
});

test("Unsaved analysis settings, a route, a zone and a note are chosen in the list from another floor; one changed by someone else first says so (E01-REQ-22; INV-2)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "goto", SPEC);
  await store(playwright, origin, project, ({ buildings: [building] }) => ({ action: "add", item: "floor", id: crypto.randomUUID(), buildingId: building.id, name: "Level 2" }));
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  const changes = await changesOf(page);
  await twoCameras(page);
  await answered(page, () => drawRoute(page));
  await answered(page, () => drawZone(page));
  await answered(page, () => pinNote(page, "Site visit"));
  await answered(page, () => drawArea(page));

  // Someone else changes the zone first.
  // A check would tell the page of the change before the edit is made (version 6 story 2.4), so none is answered.
  await withoutChecks(page);
  await store(playwright, origin, project, ({ items }) => { const { id, version } = items.find(({ item }) => item === "zone"); return { action: "change", item: "zone", id, version, values: { name: "Theirs" } }; });
  await press(zoneRow(page));
  await openProperties(page);
  await field(inspector(page), "Zone type").selectOption("parking");
  await expect(reasons(page)).toHaveText(["not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit."]);
  await expect(field(inspector(page), "Zone type")).toHaveValue("parking");

  // The others are held: each is on its way or waits its turn.
  changes.hold = true;
  await press(page.getByRole("button", { name: "Close zone overlay", includeHidden: true }));
  await pressTool(page, "Coverage");
  await openProperties(page);
  await height(page).fill("2");
  await height(page).blur();
  await press(routeRow(page));
  await openProperties(page);
  await field(inspector(page), "Cable type").selectOption("fiber");
  await press(noteRow(page));
  await openProperties(page);
  await field(inspector(page), "Survey title").fill("Second visit");
  await pressIn(inspector(page), "Save survey note");

  const showFloor = (name) => press(page.locator(".floor-select", { hasText: name }));
  const goTo = async (kind) => {
    await showFloor("Level 2");
    await openList(page);
    await rows(page).filter({ hasText: kind }).locator(".save-list-item").click();
    await expect(list(page)).toHaveCount(0);
  };
  await goTo("Analysis settings");
  await expect(inspector(page).getByRole("heading", { name: "Combined coverage" })).toBeFocused();
  await expect(height(page)).toHaveValue("2");
  await goTo("Cable route");
  await expect(inspector(page).getByRole("heading", { level: 1 })).toHaveText("Cable route 1");
  await expect(inspector(page).getByRole("heading", { level: 1 })).toBeFocused();
  await goTo("Security zone");
  await expect(inspector(page).getByRole("heading", { level: 2, name: "Zone 1" })).toBeFocused();
  await goTo("Survey note");
  await expect(inspector(page).getByRole("heading", { level: 1 })).toHaveText("Second visit");
  await expect(inspector(page).getByRole("heading", { level: 1 })).toBeFocused();
});

test("A route and a note on a camera whose answer is held back wait for it by its name and follow it; with the camera refused they wait, and removing it takes the route and makes the note a pin, while a saved route goes back to what is saved (E01-REQ-28, 58; INV-3)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "waits", SPEC);
  const changes = await changesOf(page);
  await twoCameras(page);
  await chooseDevice(page, "C-01");
  const name = await field(inspector(page), "Device name").inputValue();
  const waiting = `Waiting for ${name} to be saved.`;
  const sentKinds = () => changes.sent.map(({ changes: [change] }) => `${change.action} ${change.item}`);

  /** A camera whose addition is held back, with a route to it and a note on it. */
  async function drawnToNew(label, at) {
    const before = changes.held.length;
    changes.hold = true;
    await place(page, at);
    await expect.poll(() => changes.held.length).toBe(before + 1);
    await drawRoute(page, { to: `${label} · provisional — ${name}`, bend: [0.5, 0.45] });
    await chooseDevice(page, label);
    await pressIn(inspector(page), "Add device survey note");
    await writeNote(page, `Note on ${label}`);
    await press(routeRow(page).last());
    await openProperties(page);
    await expect(reasons(page)).toHaveText([waiting]);
    await expect(markOf(page)).toHaveText("Unsaved");
    await press(noteRow(page).last());
    await openProperties(page);
    await expect(reasons(page)).toHaveText([waiting]);
    return changes.held[before];
  }

  const first = await drawnToNew("C-03", [0.5, 0.25]);
  const sent = changes.sent.length;
  changes.hold = false;
  await first();
  await expect(status(page)).toHaveText("Saved");
  expect(sentKinds().slice(sent)).toEqual(["add route", "add note"]);

  const refused = await drawnToNew("C-04", [0.45, 0.75]);
  // The saved route is pointed at the new camera too.
  await press(routeRow(page).first());
  await openProperties(page);
  await field(inspector(page), "To device").selectOption({ label: `C-04 · provisional — ${name}` });
  await expect(reasons(page)).toHaveText([waiting]);
  const held = await sentBy(page, changes);
  changes.hold = false;
  await refused(refusalFor("invalid_input", { field: "changes.0.values.lng" }));
  await expect(status(page)).toHaveText("Unsaved 4");
  expect(await sentBy(page, changes)).toBe(held);

  await chooseDevice(page, "C-04");
  await answered(page, () => pressIn(inspector(page), "Remove device & connected routes"));
  await expect(status(page)).toHaveText("Saved");
  expect(sentKinds().slice(held)).toEqual(["add note"]);
  expect(changes.sent.at(-1).changes[0].values.anchor.kind).toBe("point");
  await expect(routeRow(page)).toHaveCount(1);
  const items = await store(playwright, origin, project);
  const devices = items.filter(({ item }) => item === "device");
  const routes = items.filter(({ item }) => item === "route");
  expect([devices.length, routes.length, items.filter(({ item }) => item === "note").length]).toEqual([3, 1, 2]);
  expect(routes[0].values.toDeviceId, "the saved route goes to what is saved").toBe(devices.find(({ values }) => values.label === "C-03").id);
});

test("The note form of a shared project says that photos are not available, and offers no removal of a saved note; with no server both are there (E01-REQ-36, 45)", async ({ browser, page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "photos", SPEC);
  await answered(page, () => pinNote(page, "Site visit", [0.5, 0.4]));
  await expect(status(page)).toHaveText("Saved");
  await press(noteRow(page));
  await openProperties(page);
  await expect(inspector(page)).toContainText("Photos are not available yet in a shared project.");
  await expect(inspector(page).locator("input[type=file]")).toHaveCount(0);
  await expect(inspector(page).getByRole("button", { name: "Delete note", includeHidden: true })).toHaveCount(0);

  const context = await browser.newContext();
  try {
    await stayLocal(context);
    const other = await context.newPage();
    await openWithoutServer(other, signInServers(testInfo.project.name)[0].origin);
    await expect(map(other)).toBeVisible();
    await pinNote(other, "Site visit", [0.5, 0.4]);
    await press(noteRow(other).filter({ hasText: "Site visit" }).first());
    await openProperties(other);
    await expect(inspector(other).locator("input[type=file]")).toHaveCount(1);
    await expect(inspector(other).getByRole("button", { name: "Delete note", includeHidden: true })).toHaveCount(1);
    await expect(inspector(other)).not.toContainText("Photos are not available yet");
  } finally {
    await context.close();
  }
});

test("A floor with a zone and nothing else opens at it, and so does \"Fit plan\" (E01-REQ-41)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "zonefloor", SPEC);
  // Far from where a floor with nothing on it opens.
  const points = [[0, 0], [0, 1], [1, 1]].map(([north, east]) => ({ lat: 47.6 + north * 0.0003, lng: -122.3 + east * 0.0004 }));
  await store(playwright, origin, project, ({ floors: [floor] }) => ({ action: "add", item: "zone", id: crypto.randomUUID(), floorId: floor.id, values: { name: "Yard", type: "other", targetLevel: null, targetPercent: 90, points } }));
  await open(page, origin, project);
  const inSight = () => expect.poll(async () => {
    const box = await map(page).boundingBox();
    const shape = await page.locator("path.physec-coverage-area").first().boundingBox();
    return shape !== null && shape.width > 20 && shape.x > box.x && shape.x + shape.width < box.x + box.width;
  }, "the zone is on the map").toBe(true);
  await inSight();
  await clearMap(page);
  await drag(page, await centreOf(map(page)), [300, 200]);
  await pressIn(page.locator(".map-controls"), "Fit plan");
  await inSight();
});

test("A zone's name and a route's slack are saved after two seconds while valid, wait while not, and a refusal shown goes as something else is typed (E01-REQ-02, 62, 64)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "seconds", SPEC);
  const changes = await changesOf(page);
  await twoCameras(page);
  await answered(page, () => drawRoute(page));
  await answered(page, () => drawZone(page));
  await press(zoneRow(page));
  await openProperties(page);
  const name = field(inspector(page), "Zone name");
  let sent = changes.sent.length;
  await name.fill(" ");
  await page.waitForTimeout(2600);
  expect([changes.sent.length, await name.inputValue()]).toEqual([sent, " "]);
  await name.blur();
  await expect(inspector(page).locator(".zone-error")).toHaveText("Enter a zone name.");
  await answered(page, () => name.fill("Dock"));
  await expect(inspector(page).locator(".zone-error")).toHaveCount(0);
  await expect(name).toBeFocused();
  await name.blur();
  await expect(inspector(page).locator(".zone-error")).toHaveCount(0);

  await press(page.getByRole("button", { name: "Close zone overlay", includeHidden: true }));
  await press(routeRow(page));
  await openProperties(page);
  const slack = field(inspector(page), "Slack allowance");
  sent = changes.sent.length;
  await slack.fill("150");
  await page.waitForTimeout(2600);
  expect([changes.sent.length, await slack.inputValue()]).toEqual([sent, "150"]);
  await expect(status(page)).toHaveText("Unsaved 1");
  await answered(page, () => slack.blur());
  await expect(slack).toHaveValue("100");
  const held = byKind(await drawnIn(playwright, origin, project));
  expect([held.zone.values.name.value, held.route.values.slackPercent]).toEqual(["Dock", 100]);
});

for (const isTyped of [false, true]) test(isTyped
  ? "An open note with text typed in it keeps it when another member's title is read, and writes nothing over that title when saved (INV-3)"
  : "An open note that nobody has edited takes what another member saved, after its addition's answer could not be read", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, isTyped ? "typednote" : "opennote", SPEC);
  const changes = await changesOf(page);
  const repeats = await heldRepeats(page);
  const unreadable = { status: 200, contentType: "application/json", body: "\"saved\"" };
  changes.hold = true;
  // A check would show the note as made before the request is sent again (version 6 story 2.4, E04-REQ-20).
  await withoutChecks(page);
  await pinNote(page, "Mine", [0.5, 0.4]);
  await expect.poll(() => changes.held.length).toBe(1);
  if (isTyped) {
    await openProperties(page);
    await field(inspector(page), "Installation notes").fill("Behind the door");
  }
  // It is made, and the page cannot read the answer.
  await changes.held[0](async (route) => { await route.fetch(); await route.fulfill(unreadable); });
  for (let turn = 1; turn < 4; turn += 1) {
    await expect.poll(async () => (await repeats.waits()).length).toBe(1);
    await repeats.run();
    await expect.poll(() => changes.held.length).toBe(turn + 1);
    if (turn === 3) await store(playwright, origin, project, ({ items: [note] }) => ({ action: "change", item: "note", id: note.id, version: note.version, values: { title: "Theirs" } }));
    await changes.held[turn](unreadable);
  }
  await expect(status(page)).toHaveText(isTyped ? "Unsaved 1" : "Saved");
  await openProperties(page);
  if (!isTyped) {
    await expect(field(inspector(page), "Survey title")).toHaveValue("Theirs");
    await expect(noteRow(page)).toContainText("Theirs");
    return;
  }
  // Once the project is read the page says whose the note is now; what was typed stays in the form, and saving it sends
  // nothing that writes over the other title.
  const changedByOther = ["not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit."];
  await expect(reasons(page)).toHaveText(changedByOther);
  await expect(field(inspector(page), "Installation notes")).toHaveValue("Behind the door");
  const before = changes.sent.length;
  changes.hold = false;
  await pressIn(inspector(page), "Save survey note");
  await expect(noteRow(page)).toContainText("Mine");
  await sentBy(page, changes);
  await expect(reasons(page)).toHaveText(changedByOther);
  for (const { changes: [change] } of changes.sent.slice(before)) expect(Object.keys(change.values)).not.toContain("title");
  const [held] = (await drawnIn(playwright, origin, project)).filter(({ item }) => item === "note");
  expect([held.values.title.value, held.values.notes.value]).toEqual(["Theirs", ""]);
});
