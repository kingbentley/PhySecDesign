import { expect, test } from "@playwright/test";
import { logOf } from "./change-log.mjs";
import { signInServers } from "./playwright.config.mjs";
import { buildings, person, setUpSecondServer, showBuildings, stayLocal } from "./project-test-helpers.mjs";
import { SOON } from "./news-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { inspector, pressIn } from "./workspace-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  CHANGE_PATH, chooseWall, expectAccessible, heightShown, heldBack, holdTimeouts, holdTimers, list, open, openList, rows as listRows, setHeight, setRole, signInAgain, status, stopClock, store, withWalls, withoutChecks,
} from "./wall-helpers.mjs";

// Kept edits are put back and saved (version 6 story 2.3, story 7; E03-REQ-31 to 37, 40): "Put back" in the panel of a
// project's kept edits. Against the real built Worker, with real accounts on each browser project's second sign-in
// server. Where a test is not about how edits come to be kept (another-account.spec.mjs is), it writes the entry itself,
// in the form that account/keptEdits.js checks, with the store's own identifiers and versions. Every password here is
// made up.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const PREFIX = "site-survey-design:unsaved:";
const APP = { "x-site-survey-design": "1" };
const NOTHING_LEFT = "Nothing is left to put back.";

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

const sessionOf = (page) => page.evaluate((headers) => fetch("/api/v1/session", { headers }).then((reply) => reply.json()), APP);
const entriesOf = (page) => page.evaluate((prefix) => Object.keys(localStorage).filter((key) => key.startsWith(prefix)).map((key) => JSON.parse(localStorage.getItem(key))), PREFIX);
const notices = (page) => page.locator(".kept-notice");
const showThem = (page) => page.getByRole("button", { name: "Show them" });
const panel = (page) => page.getByRole("dialog", { name: "Edits that may not be saved" });
const keptRows = (page) => panel(page).getByRole("listitem");
const putBack = (page) => panel(page).getByRole("button", { name: "Put back" });
/** What "Put back" says where the notices stand. */
const said = (page) => page.locator(".app > div.kept-said");
const compared = (page) => page.getByRole("dialog", { name: /^Compare: / });
const side = (page, name, which) => compared(page).getByRole("group", { name, exact: true }).getByRole("group", { name: which, exact: true });
const choose = (page, name, which) => side(page, name, which).getByRole("radio", { name: which, exact: true }).check();
const use = (page) => pressIn(compared(page), "Use these choices");
/** A folder outside the repository that the screenshots are put in, to be looked at; without it none are taken. */
const SHOTS = process.env.SITE_SURVEY_SHOTS;
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

const PLACES = [{ lat: 41.8897, lng: -87.6369 }, { lat: 41.8897, lng: -87.6364 }, { lat: 41.8896, lng: -87.6364 }];

/** A project with walls, open for a member of it, with what seeding an entry needs. */
async function opened(page, playwright, testInfo, label, names = [{ name: "North" }, { name: "South" }, { name: "East" }], options = {}) {
  const made = await withWalls(page, playwright, testInfo, label, names, { spec: "putback", ...options });
  const { accountId } = await sessionOf(page);
  const read = () => store(playwright, made.origin, made.project);
  const floor = (await read())[0].floorId;
  return { ...made, accountId, floor, read };
}
/** A kept change of the height of the wall `name`. */
const wallEdit = (of, name, height, more = {}) => ({ item: "obstruction", id: of.ids[name], floorId: of.floor, kind: "Wall", name, place: "Building A · Ground floor", action: "change", version: 1, values: { height }, sent: [], ...more });
/** A kept edit of another item. */
const edit = (of, item, id, name, more) => ({ item, id, floorId: of.floor, kind: name, name, place: "Building A · Ground floor", action: "add", version: null, sent: [], ...more });

/** Writes an entry as a replaced page would, dated a moment ago, and loads the page, which offers it. */
async function keep(page, of, ...entries) {
  let age = 1000 * entries.length;
  for (const edits of entries) {
    const key = `${PREFIX}${of.accountId}:${crypto.randomUUID()}`;
    const value = JSON.stringify({ v: 1, projectId: of.project.id, keptAt: Date.now() - age, edits });
    await page.evaluate(([name, text]) => localStorage.setItem(name, text), [key, value]);
    age -= 1000;
  }
  await open(page, of.origin, of.project);
}
async function show(page) {
  await showThem(page).click();
  await expect(panel(page)).toBeVisible();
}
const heights = async (of) => Object.fromEntries((await of.read()).filter(({ item }) => item === "obstruction").map(({ values }) => [values.name.value, values.height]));
const changesSent = (page) => {
  const sent = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === CHANGE_PATH) sent.push(request.postDataJSON()); });
  return sent;
};

for (const width of [1280, 375]) {
  test(`A changed height, a new wall, a deleted zone, a new analysis area, retention and a placement, ${width} wide: nothing is sent for a minute, then Put back saves each once, and the offer is gone (E03-REQ-31, 32)`, async ({ page, playwright }, testInfo) => {
    const of = await opened(page, playwright, testInfo, `kinds${width}`, undefined, { clock: true });
    const zone = crypto.randomUUID();
    const wall = crypto.randomUUID();
    await store(playwright, of.origin, of.project, () => ({ action: "add", item: "zone", id: zone, floorId: of.floor, values: { name: "Yard", type: "perimeter", targetLevel: null, targetPercent: 80, points: PLACES } }));
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    const sent = changesSent(page);
    const logged = logOf(of.project.id, { whole: true });
    const before = logged().length;
    await keep(page, of, [
      wallEdit(of, "North", 4),
      edit(of, "obstruction", wall, "Fence", { values: { type: "wall", name: "Fence", points: PLACES.slice(0, 2), height: 2, blocksViews: true } }),
      edit(of, "zone", zone, "Yard", { action: "delete", version: 1 }),
      edit(of, "analysis", of.floor, "Analysis settings", { values: { area: { points: PLACES }, targetHeight: 1.5 } }),
      edit(of, "capacity", of.project.id, "Capacity settings", { floorId: null, place: "", values: { retentionDays: 45 } }),
      edit(of, "placement", of.floor, "Survey", { values: { lat: 41.8897, lng: -87.6366, width: 40, height: 30, rotation: 0, opacity: 0.5, visible: true, locked: false, name: "Survey", filename: "sheet.png", sourcePdf: null } }),
    ]);
    await expect(notices(page)).toContainText("6 edits you made here");
    await stopClock(page);
    await page.clock.runFor(60_000);
    expect(sent, "nothing goes out before the press").toEqual([]);
    await page.clock.resume();
    await show(page);
    await expect(keptRows(page)).toHaveCount(6);
    await expectAccessible(page, ".kept-panel");
    await expectSharedClasses(page, { within: ".kept-panel" });
    const box = await putBack(page).boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(width === 375 ? 44 : 32);
    await putBack(page).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(notices(page)).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    await expect.poll(() => sent.length).toBe(6);
    expect(await entriesOf(page)).toEqual([]);
    await expect.poll(() => logged().length - before).toBe(6);
    for (const entry of logged().slice(before)) expect(JSON.stringify(entry)).toContain(of.accountId);
    const items = await of.read();
    const one = (item, id) => items.find((found) => found.item === item && (id === undefined || found.id === id));
    expect((await heights(of)).North).toBe(4);
    expect(one("obstruction", wall).values).toMatchObject({ height: 2 });
    expect(one("zone")).toBeUndefined();
    expect(one("analysis").values).toEqual({ area: { points: PLACES }, targetHeight: 1.5 });
    expect(one("capacity").values).toEqual({ retentionDays: 45 });
    expect(one("placement").values).toMatchObject({ width: 40, filename: { value: "sheet.png" } });
  });
}

const CAMERA = { type: "camera", lat: 41.8897, lng: -87.6367, bearing: 0, height: 3, fov: 2 * Math.atan(6.4 / 8) * 180 / Math.PI, range: 20, lens: 4, catalogId: "", model: "", mounting: "", requirement: "", notes: "", status: "proposed", sensorWidth: 6.4, aspectRatio: 16 / 9, tilt: 25, targetHeight: 0, imageWidth: 1920, poeWatts: 15.4, networked: true, bitrateMbps: 4, recordingPercent: 100 };

test("A new device with a new route and a new note on it: the device goes first and gets the server's number, then the two, and nothing is left waiting (E03-REQ-31)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "device");
  const [door, gate, route, note] = [1, 2, 3, 4].map(() => crypto.randomUUID());
  const sent = changesSent(page);
  await keep(page, of, [
    edit(of, "route", route, "Run", { values: { name: "Run", fromDeviceId: door, toDeviceId: gate, via: [], cableType: "cat6", slackPercent: 10 } }),
    edit(of, "note", note, "Post", { values: { title: "Post", notes: "", measurements: [], anchor: { kind: "device", deviceId: door } } }),
    edit(of, "device", door, "C-07", { values: { ...CAMERA, name: "Door" } }),
    edit(of, "device", gate, "C-08", { values: { ...CAMERA, name: "Gate", lng: -87.6365 } }),
  ]);
  await show(page);
  await putBack(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  await expect.poll(() => sent.map(({ changes: [{ item }] }) => item)).toEqual(["device", "device", "route", "note"]);
  const items = await of.read();
  expect(items.filter(({ item }) => item === "device").map(({ values }) => values.label).sort()).toEqual(["C-01", "C-02"]);
  await expect(page.locator(".sidebar")).not.toContainText("provisional");
  await expect(page.locator("main.workspace")).not.toContainText("Waiting for");
});

test("A new name of a floor, a new building and a new floor in it: the building goes with its first floor as one change, the name on the version it was made on, then the floor; none is opened (E03-REQ-31)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "names");
  const [annex, annexGround, roof] = [1, 2, 3].map(() => crypto.randomUUID());
  const ground = of.floor;
  const sent = changesSent(page);
  const logged = logOf(of.project.id);
  const before = logged().length;
  await keep(page, of, [
    { item: "building", id: annex, floorId: annexGround, kind: "Building", name: "Annex", place: "Annex", action: "add", version: null, values: { name: "Annex" }, sent: [], floor: { id: annexGround, name: "Ground floor" } },
    { item: "floor", id: ground, floorId: ground, kind: "Floor", name: "Lobby", place: "Building A · Ground floor", action: "change", version: 1, values: { name: "Lobby" }, sent: [] },
    { item: "floor", id: roof, floorId: roof, kind: "Floor", name: "Roof", place: "Annex · Roof", action: "add", version: null, values: { name: "Roof", buildingId: annex }, sent: [] },
  ]);
  await show(page);
  await putBack(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  await expect.poll(() => sent.map(({ changes: [{ action, item, version }] }) => `${action} ${item} ${version ?? ""}`.trim())).toEqual(["add building", "rename floor 1", "add floor"]);
  await expect.poll(() => logged().length - before).toBe(3);
  // The floor that was shown stays shown. A phone has the list behind "Project & layers".
  await showBuildings(page);
  await expect(buildings(page).locator(".floor-select[aria-current=page]")).toHaveAttribute("title", "Lobby");
  await expect(buildings(page).locator(".floor-select")).toContainText(["Lobby", "Level 2", "Ground floor", "Roof"]);
});

test("A wall whose shape is being edited has an edit of the page: its kept edit stays with that reason, and another's is saved (E03-REQ-40, INV-2)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "shape");
  await keep(page, of, [wallEdit(of, "North", 4), wallEdit(of, "South", 5)]);
  await chooseWall(page, "North");
  await pressIn(inspector(page), "Edit shape");
  await show(page);
  await putBack(page).click();
  await expect(keptRows(page)).toHaveCount(1);
  await expect(keptRows(page)).toContainText("North");
  await expect(keptRows(page)).toContainText("not put back: this page has another edit of it.");
  await expect.poll(() => heights(of)).toEqual({ North: 3, South: 5, East: 3 });
});

for (const width of [1280, 375]) {
  test(`A wall's height and a floor's name are kept and both changed by a colleague, ${width} wide: Put back sends nothing and both read Conflict, Compare has both sides with nothing chosen, and Yours saves the kept value, Saved leaves theirs (version 6 story 2.5, E05-REQ-36, 37)`, async ({ page, playwright }, testInfo) => {
    const of = await opened(page, playwright, testInfo, `conflicts${width}`);
    await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
    const floorName = () => page.evaluate(([id, headers]) => fetch(`/api/v1/project?id=${id}`, { headers }).then((reply) => reply.json()).then((read) => read.floors[0].name.value), [of.project.id, APP]);
    await store(playwright, of.origin, of.project, (read) => ({ action: "rename", item: "floor", id: of.floor, version: read.floors[0].version, name: "Lobby" }));
    await of.other("North", { action: "change", values: { height: 7 } });
    const sent = changesSent(page);
    await keep(page, of, [
      wallEdit(of, "North", 4),
      { item: "floor", id: of.floor, floorId: of.floor, kind: "Floor", name: "Yard level", place: "Building A \u00b7 Ground floor", action: "change", version: 1, values: { name: "Yard level" }, sent: [] },
    ]);
    await show(page);
    await putBack(page).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(status(page)).toHaveText("Conflict 2");
    await expect(said(page)).toHaveText("");
    expect(await entriesOf(page)).toEqual([]);
    await openList(page);
    await expect(listRows(page).locator(".save-reason")).toHaveText(["not saved: this was changed since your edit.", "not saved: this was changed since your edit."]);
    await shot(page, `put-back-list-${width}`);
    expect(sent).toEqual([]);

    await pressIn(listRows(page).filter({ hasText: "North" }), "Compare");
    await expect(compared(page).locator(".compare-who")).toHaveText("This was changed since your edit.");
    await expect(side(page, "The height", "Saved").locator(".compare-value")).toHaveText(["7 m"]);
    await expect(side(page, "The height", "Yours").locator(".compare-value")).toHaveText(["4 m"]);
    await expect(compared(page).getByRole("radio", { checked: true })).toHaveCount(0);
    await expectAccessible(page, ".compare-backdrop");
    await shot(page, `put-back-compare-${width}`);
    await choose(page, "The height", "Yours");
    await use(page);
    await expect.poll(() => heights(of)).toEqual({ North: 4, South: 3, East: 3 });
    await expect(status(page)).toHaveText("Conflict 1", SOON);

    if (!(await listRows(page).first().isVisible())) await openList(page);
    await pressIn(listRows(page).filter({ hasText: "Floor" }), "Compare");
    await expect(side(page, "The name", "Saved").locator(".compare-value")).toHaveText(["Lobby"]);
    await expect(side(page, "The name", "Yours").locator(".compare-value")).toHaveText(["Yard level"]);
    await choose(page, "The name", "Saved");
    await use(page);
    await expect(status(page)).toHaveText("Saved", SOON);
    expect(await floorName()).toBe("Lobby");
    expect(sent.map(({ changes: [{ action, item, version }] }) => `${action} ${item} ${version}`)).toEqual(["change obstruction 2"]);
  });
}

test("A kept edit with a sending that had no answer, put back as a conflict: Compare says once that it may have been saved and was changed since, and a deletion without what its version had says that it is not known what was changed (version 6 story 2.5)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "sending");
  const [{ values }] = await of.read();
  const base = { type: values.type, name: values.name.value, points: values.points, height: values.height, blocksViews: values.blocksViews };
  await of.other("North", { action: "change", values: { height: 7 } });
  await of.other("South", { action: "change", values: { height: 7 } });
  await keep(page, of, [wallEdit(of, "North", 5, { sent: [{ height: 4 }], base }), wallEdit(of, "South", 3, { action: "delete", values: undefined })]);
  await show(page);
  await putBack(page).click();
  await expect(status(page)).toHaveText("Conflict 2");
  await openList(page);
  await pressIn(listRows(page).filter({ hasText: "North" }), "Compare");
  await expect(compared(page).locator(".compare-may-be")).toHaveText("This may have been saved, and was changed since.");
  await expect(compared(page).locator(".compare-who")).toHaveCount(0);
  await pressIn(compared(page), "Close");
  if (!(await listRows(page).first().isVisible())) await openList(page);
  await pressIn(listRows(page).filter({ hasText: "South" }), "Compare");
  await expect(compared(page)).toContainText("You deleted this. It was changed since.");
  await expect(compared(page)).toContainText("What was changed is not known here. The page shows the item as it is saved.");
  await expectAccessible(page, ".compare-backdrop");
  await shot(page, "put-back-deletion");
  // A later change is listed, and what came before is still said not to be known.
  await of.other("South", { action: "change", values: { height: 8 } });
  await expect(side(page, "The height", "Saved").locator(".compare-value")).toHaveText(["8 m"], SOON);
  await expect(compared(page)).toContainText("What was changed before you put this back is not known here.");
});

test("Two walls are kept as another member signs in; they change one of them and delete a third: Put back saves the other, the changed one is compared and saved, and the deleted one stays with its reason and Copy (E03-REQ-33, version 6 story 2.5's Verify; INV-3)", async ({ page, context, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "real");
  const other = await person(playwright, of.origin, { email: emailFor("realother", testInfo, "putback"), name: "Another Other", projects: [{ projectId: of.project.id, role: "editor" }] });
  await holdTimers(page, 2000);
  await chooseWall(page, "North");
  const answer = await heldBack(of.changes, () => setHeight(page, "4"));
  of.changes.hold = true;
  for (const [name, height] of [["South", "5"], ["East", "6"]]) {
    await chooseWall(page, name);
    await setHeight(page, height);
  }
  await context.clearCookies();
  await answer({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "not_signed_in", message: "Sign in to do this." } }) });
  await signInAgain(page, other);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(page.locator("main.workspace")).toBeVisible();
  of.changes.hold = false;

  await of.other("South", { action: "change", values: { height: 9 } });
  await of.other("East", { action: "delete" });
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByLabel("Email").fill(of.member.email);
  await page.getByLabel("Password").fill(of.member.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(of.member.name);
  await expect(notices(page)).toContainText("3 edits you made here");
  await show(page);
  await putBack(page).click();
  await expect(keptRows(page)).toHaveCount(1);
  await expect(keptRows(page)).toContainText("East");
  await expect(keptRows(page)).toContainText("not saved: this was deleted since.");
  await expect(keptRows(page).getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(status(page)).toHaveText("Conflict 1");
  await expect.poll(() => heights(of)).toEqual({ North: 4, South: 9 });

  await pressIn(panel(page), "Close");
  await openList(page);
  await pressIn(listRows(page), "Compare");
  await expect(side(page, "The height", "Saved").locator(".compare-value")).toHaveText(["9 m"]);
  await expect(side(page, "The height", "Yours").locator(".compare-value")).toHaveText(["5 m"]);
  await choose(page, "The height", "Yours");
  await use(page);
  await expect(status(page)).toHaveText("Saved", SOON);
  await expect.poll(() => heights(of)).toEqual({ North: 4, South: 5 });
});

test("The wall is changed after the project is opened and before Put back is pressed: the store refuses, the list says that someone else changed it, and their value stays (E03-REQ-33, INV-3)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "later");
  await keep(page, of, [wallEdit(of, "North", 4)]);
  await show(page);
  // A check would tell the page of the change, and "Put back" would judge by it (version 6 story 2.4, E04-REQ-38).
  await withoutChecks(page);
  await of.other("North", { action: "change", values: { height: 7 } });
  await putBack(page).click();
  await expect(status(page)).toHaveText("Conflict 1");
  await openList(page);
  await expect(listRows(page)).toContainText("not saved: someone else changed this.");
  expect((await heights(of)).North).toBe(7);
});

test("A new name of a floor that another floor has taken is put back, refused by the store and listed with that reason, its row opening its form (E03-REQ-33)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "taken");
  let floors;
  await store(playwright, of.origin, of.project, (read) => {
    floors = read.floors;
    return { action: "add", item: "floor", id: crypto.randomUUID(), buildingId: read.buildings[0].id, name: "Cellar" };
  });
  const [ground] = floors;
  await keep(page, of, [{ item: "floor", id: ground.id, floorId: ground.id, kind: "Floor", name: "Cellar", place: "Building A · Ground floor", action: "change", version: 1, values: { name: "Cellar" }, sent: [] }]);
  await show(page);
  await putBack(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(status(page)).toHaveText("Unsaved 1");
  await openList(page);
  await expect(listRows(page)).toContainText("not saved: another floor in this building already uses this name.");
  await listRows(page).getByRole("button", { name: /Cellar/ }).first().click();
  await expect(buildings(page).getByRole("textbox")).toHaveValue("Cellar");
});

test("Beside the page's own unsaved edits: another wall's is saved, the same wall's stays with its reason, also once the page's own is saved; of two entries the later is put back (E03-REQ-40)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "own");
  await keep(page, of, [wallEdit(of, "North", 4), wallEdit(of, "East", 5)], [wallEdit(of, "East", 6)]);
  await chooseWall(page, "North");
  of.changes.hold = true;
  await setHeight(page, "8");
  await expect(status(page)).toHaveText("Saving 1");
  await show(page);
  await putBack(page).click();
  await expect(keptRows(page)).toHaveCount(2);
  await expect(keptRows(page).nth(0)).toContainText("not put back: this page has another edit of it.");
  await expect(keptRows(page).nth(1)).toContainText("not put back: a later edit of it was.");
  of.changes.hold = false;
  for (const answer of of.changes.held) await answer();
  await expect(status(page)).toHaveText("Saved");
  await expect.poll(() => heights(of)).toEqual({ North: 8, South: 3, East: 6 });
  // Left all the same, and its line follows what became of the page's own (version 6 story 2.4, E04-REQ-39).
  await expect(keptRows(page).nth(0)).toContainText("not saved: this was still waiting to be saved.");
  await expect(keptRows(page).nth(1)).toContainText("not put back: a later edit of it was.");
});

test("A 4 sent without an answer and made, then 5 typed and kept: Put back saves the 5 on the version that the 4 made; what the project already holds leaves the offer, and the page says that it was saved (E03-REQ-31, 34)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "unanswered");
  const [{ values }] = await of.read();
  const base = { type: values.type, name: values.name.value, points: values.points, height: values.height, blocksViews: values.blocksViews };
  await of.other("North", { action: "change", values: { height: 4 } });
  await of.other("South", { action: "change", values: { height: 4 } });
  const sent = changesSent(page);
  await keep(page, of, [wallEdit(of, "North", 5, { sent: [{ height: 4 }], base }), wallEdit(of, "South", 4, { sent: [{ height: 4 }], base: { ...base, name: "South", points: (await of.read())[1].values.points } })]);
  await show(page);
  await putBack(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(said(page)).toHaveText("South was saved after all.");
  await expect(status(page)).toHaveText("Saved");
  await expect.poll(() => heights(of)).toEqual({ North: 5, South: 4, East: 3 });
  expect(sent.map(({ changes: [change] }) => change.version)).toEqual([2]);
});

test("A half-typed text stays to be copied, and the rest of its entry is put back (E03-REQ-37)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "half");
  await keep(page, of, [wallEdit(of, "North", 4), wallEdit(of, "South", 3, { action: "typed", values: undefined, typed: [{ field: "Height above floor", text: "4." }] })]);
  await show(page);
  await putBack(page).click();
  await expect(keptRows(page)).toHaveCount(1);
  await expect(keptRows(page)).toContainText("Height above floor: “4.”");
  await expect(keptRows(page)).toContainText("not saved: this was still being typed.");
  await expect(keptRows(page).getByRole("button", { name: "Copy" })).toBeVisible();
  await expect.poll(async () => (await heights(of)).North).toBe(4);
  await expect(status(page)).toHaveText("Saved");
});

test("The offer open, another account signs in in another tab, and Put back is pressed: nothing is saved for the other account, and the edits are still kept for the first (E03-REQ-31, INV-1)", async ({ page, context, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "who");
  const other = await person(playwright, of.origin, { email: emailFor("whoother", testInfo, "putback"), name: "Another Other", projects: [{ projectId: of.project.id, role: "editor" }] });
  await keep(page, of, [wallEdit(of, "North", 4)]);
  await show(page);
  const sent = changesSent(page);
  const elsewhere = await context.newPage();
  await elsewhere.goto(`${of.origin}/projects`);
  await elsewhere.getByRole("button", { name: /^Account:/ }).click();
  // The cookie alone changes: the first tab hears of nothing before the press.
  const checksThrough = await withoutChecks(page);
  await context.clearCookies();
  await (await context.request.post(`${of.origin}/api/v1/session/sign-in`, { headers: { origin: of.origin, ...APP }, data: { email: other.email, password: other.password } })).body();
  await putBack(page).click();
  await checksThrough();
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(panel(page)).toHaveCount(0);
  await expect(notices(page)).toHaveCount(0);
  expect(sent).toEqual([]);
  expect((await entriesOf(page)).flatMap((entry) => entry.edits)).toHaveLength(1);
  expect((await heights(of)).North).toBe(3);
});

test("Put back, and the network is gone: the edit is Unsaved with the banner, and a reload asks first (E03-REQ-31, INV-2)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "gone");
  await keep(page, of, [wallEdit(of, "North", 4)]);
  await page.route((url) => url.pathname === CHANGE_PATH, (route) => route.abort("internetdisconnected"));
  await show(page);
  await putBack(page).click();
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(page.locator(".connection-banner")).toContainText("Not connected.");
  expect(await entriesOf(page)).toEqual([]);
  expect(await page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }))), "the browser warns").toBe(true);
  await chooseWall(page, "North");
  await expect(heightShown(page)).toHaveValue("4");
});

for (const atOnce of [false, true]) {
  test(`Two tabs with the offer, Put back ${atOnce ? "in both at once" : "in one"}: one entry for each in the change log, none lost, and the tab that came second says that nothing is left (E03-REQ-35)`, async ({ page, context, playwright }, testInfo) => {
    const of = await opened(page, playwright, testInfo, `two${atOnce}`);
    await keep(page, of, [wallEdit(of, "North", 4), wallEdit(of, "South", 5)]);
    const second = await context.newPage();
    await open(second, of.origin, of.project);
    await show(page);
    await show(second);
    const logged = logOf(of.project.id);
    const before = logged().length;
    // At once: the second tab's reading of the session is held, so that it has the browser's lock as the first tab presses,
    // which therefore comes second.
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    if (atOnce) {
      await second.route((url) => url.pathname === "/api/v1/session", async (route) => { await held; await route.continue().catch(() => {}); });
      await putBack(second).click();
      await expect(panel(second)).toContainText("Checking the sign-in…");
    }
    await putBack(page).click();
    if (atOnce) await expect(panel(page)).toContainText("Checking the sign-in…");
    release();
    await expect(panel(page)).toHaveCount(0);
    await expect(panel(second)).toHaveCount(0);
    await expect(said(atOnce ? page : second)).toHaveText(NOTHING_LEFT);
    await expect(said(atOnce ? second : page)).toHaveText("");
    await expect(status(page)).toHaveText("Saved");
    await expect.poll(() => heights(of)).toEqual({ North: 4, South: 5, East: 3 });
    await expect.poll(() => logged().length - before).toBe(2);
    await expect(status(second)).toHaveText("Saved");
    expect(await entriesOf(page)).toEqual([]);
  });
}

test("A press taken back with Escape while the session is read does nothing; a reading that fails says why; the next press puts back (E03-REQ-31, INV-2)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "back");
  await keep(page, of, [wallEdit(of, "North", 4)]);
  await show(page);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const session = (url) => url.pathname === "/api/v1/session";
  await page.route(session, async (route) => { await held; await route.continue(); });
  await putBack(page).click();
  await expect(panel(page)).toContainText("Checking the sign-in…");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  const read = page.waitForResponse((reply) => session(new URL(reply.url())));
  release();
  await read;
  await page.unroute(session);
  await page.route(session, (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await showThem(page).click();
  // With no conclusive answer "Show them" opens nothing either.
  await expect(page.locator(".kept-unchecked")).toContainText("could not be checked");
  await page.unroute(session);
  await show(page);
  await page.route(session, (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await putBack(page).click();
  await expect(panel(page)).toContainText("Not put back: the sign-in could not be checked. Try again.");
  expect((await entriesOf(page)).flatMap((entry) => entry.edits), "nothing was taken").toHaveLength(1);
  expect((await heights(of)).North).toBe(3);
  await page.unroute(session);
  await putBack(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect.poll(async () => (await heights(of)).North).toBe(4);
});

test("The page fails while Put back waits for the sign-in: nothing is taken out of the browser, and the reload offers it still (version 6 story 2.5, E05-REQ-06; INV-3)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "failswaiting");
  await keep(page, of, [wallEdit(of, "North", 4)]);
  await show(page);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const session = (url) => url.pathname === "/api/v1/session";
  await page.route(session, async (route) => { await held; await route.continue(); });
  await putBack(page).click();
  await expect(panel(page)).toContainText("Checking the sign-in…");
  // A made-up fault, once: the page's count of what it has heard of the wall South, as it is about to show a change of it.
  await page.evaluate((key) => {
    const real = Map.prototype.set;
    Map.prototype.set = function set(at, value) {
      if (at !== key || typeof value !== "number") return real.call(this, at, value);
      Map.prototype.set = real;
      throw new Error("made up: the change cannot be shown");
    };
  }, `obstruction ${of.ids.South}`);
  await of.other("South", { action: "change", values: { height: 9 } });
  await expect(page.locator(".connection-banner")).toContainText("This page cannot go on", SOON);
  const read = page.waitForResponse((reply) => session(new URL(reply.url())));
  release();
  await read;
  await page.unroute(session);
  await expect(panel(page)).not.toContainText("Checking the sign-in…");
  await expect(putBack(page)).toHaveCount(0);
  await expect(keptRows(page)).toHaveCount(1);
  expect((await entriesOf(page)).flatMap((entry) => entry.edits), "nothing was taken").toHaveLength(1);
  await open(page, of.origin, of.project);
  await show(page);
  await putBack(page).click();
  await expect.poll(async () => (await heights(of)).North).toBe(4);
});

test("The page fails while it draws what Put back put on it: the kept edit is in the browser still, and the reload offers it (version 6 story 2.5, E05-REQ-36; INV-2)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "failsdrawing");
  await keep(page, of, [wallEdit(of, "North", 4.25)]);
  await show(page);
  // A made-up fault, once: writing the new height into the page, which React does as it draws.
  await page.evaluate(() => {
    const real = Object.getOwnPropertyDescriptor(Node.prototype, "nodeValue");
    window.failedDrawing = false;
    Object.defineProperty(Node.prototype, "nodeValue", {
      ...real,
      set(value) {
        if (!window.failedDrawing && String(value) === "4.25") {
          window.failedDrawing = true;
          throw new Error("made up: the height cannot be drawn");
        }
        real.set.call(this, value);
      },
    });
  });
  const sent = changesSent(page);
  await putBack(page).click();
  await expect.poll(() => page.evaluate(() => window.failedDrawing)).toBe(true);
  await expect.poll(async () => (await entriesOf(page)).flatMap((entry) => entry.edits).length, "the edit is in the browser").toBe(1);
  expect(sent).toEqual([]);
  await open(page, of.origin, of.project);
  await show(page);
  await putBack(page).click();
  await expect.poll(async () => (await heights(of)).North).toBe(4.25);
});

test("Where the browser gives no lock for tabs, the press ends, and the next one puts back (E03-REQ-31)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "nolock");
  await keep(page, of, [wallEdit(of, "North", 4)]);
  await show(page);
  // On the class: WebKit may make `navigator.locks` anew, without what was put on the object itself.
  await page.evaluate(() => {
    const real = LockManager.prototype.request;
    window.refusedLocks = 0;
    LockManager.prototype.request = function (name, ...rest) {
      if (name !== "site-survey-design:put-back") return real.call(this, name, ...rest);
      LockManager.prototype.request = real;
      window.refusedLocks += 1;
      return Promise.reject(new DOMException("refused", "InvalidStateError"));
    };
  });
  await putBack(page).click();
  await expect.poll(() => page.evaluate(() => window.refusedLocks), "the stand-in was asked for the lock").toBe(1);
  await expect(panel(page)).not.toContainText("Checking the sign-in…");
  expect((await entriesOf(page)).flatMap((entry) => entry.edits)).toHaveLength(1);
  await putBack(page).click();
  await expect(panel(page)).toHaveCount(0);
  await expect.poll(async () => (await heights(of)).North).toBe(4);
});

test("An edit kept while the project is being read is of a page older than it: a deletion of what that page does not have is not called saved (E03-REQ-34, INV-5)", async ({ page, context, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "older");
  const writer = await context.newPage();
  await writer.goto(`${of.origin}/projects`);
  await expect(writer.getByTestId("account-name")).toBeVisible();
  let release, asked;
  const held = new Promise((resolve) => { release = resolve; });
  const isAsked = new Promise((resolve) => { asked = resolve; });
  // The server has answered, and the page has not heard yet.
  await page.route((url) => url.pathname === "/api/v1/project", async (route) => {
    const response = await route.fetch();
    asked();
    await held;
    await route.fulfill({ response });
  });
  // A check after the reading would make the page as new as the edit (version 6 story 2.4, E04-REQ-38).
  await withoutChecks(page);
  await page.reload();
  await isAsked;
  const zone = edit(of, "zone", crypto.randomUUID(), "Yard", { action: "delete", version: 1 });
  const value = JSON.stringify({ v: 1, projectId: of.project.id, keptAt: await writer.evaluate(() => Date.now()), edits: [zone] });
  await writer.evaluate(([name, text]) => localStorage.setItem(name, text), [`${PREFIX}${of.accountId}:${crypto.randomUUID()}`, value]);
  release();
  await expect(page.locator("main.workspace")).toBeVisible();
  await show(page);
  await putBack(page).click();
  await expect(keptRows(page)).toContainText("this page is older than this edit. Reload the page.");
  expect((await entriesOf(page)).flatMap((entry) => entry.edits)).toHaveLength(1);
});

test("A Viewer has Copy and Discard and no Put back, also one who becomes a Viewer with the panel open (E03-REQ-36)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "viewer");
  await keep(page, of, [wallEdit(of, "North", 4)]);
  await chooseWall(page, "South");
  // The page hears of the role from the answer to a save that is under way as the panel is opened.
  const answer = await heldBack(of.changes, () => setHeight(page, "8"));
  await show(page);
  await expect(putBack(page)).toBeVisible();
  await setRole(playwright, of.origin, of.project, of.member, "viewer");
  await answer();
  await expect(page.locator(".view-only-mark")).toBeAttached();
  await expect(panel(page)).toBeVisible();
  await expect(putBack(page)).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Discard" })).toBeVisible();
  await open(page, of.origin, of.project);
  await show(page);
  await expect(panel(page).getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(putBack(page)).toHaveCount(0);
  expect((await entriesOf(page)).flatMap((entry) => entry.edits)).toHaveLength(1);
});

/** Waits until a check sent from now on has been answered and taken in: the one after it has then gone. */
async function checkedOnce(page) {
  const isNews = (request) => new URL(request.url()).pathname === "/api/v1/project/news";
  for (let turn = 0; turn < 2; turn += 1) await page.waitForRequest(isNews);
}

test("With the offer open, others' changes count: Put back judges by the last check, and the rows' reasons then follow the focus and a text shown to be copied staying (version 6 story 2.4, E04-REQ-38, 39)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "living");
  // Wide, as a phone hides the field that the page's own edit is made in.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("refused")) } }));
  await keep(page, of, [wallEdit(of, "North", 4), wallEdit(of, "South", 5)]);
  // The page's own save is held while the checks go by: it is not given up meanwhile.
  await holdTimeouts(page);
  // East's edit is kept after the page was opened, as by another tab: only a later check makes the page as new as it.
  const key = `${PREFIX}${of.accountId}:${crypto.randomUUID()}`;
  await page.evaluate(([name, text]) => {
    localStorage.setItem(name, text);
    window.dispatchEvent(new StorageEvent("storage", { key: name, newValue: text }));
  }, [key, JSON.stringify({ v: 1, projectId: of.project.id, keptAt: Date.now(), edits: [wallEdit(of, "East", 6)] })]);
  await chooseWall(page, "North");
  const answer = await heldBack(of.changes, () => setHeight(page, "7"));
  await show(page);
  await of.other("South", { action: "change", values: { height: 9 } });
  await of.other("East", { action: "delete" });
  await checkedOnce(page);
  await putBack(page).click();
  const row = (name) => keptRows(page).filter({ hasText: name });
  // South, changed since, is a conflict on the page (version 6 story 2.5).
  await expect(row("South")).toHaveCount(0);
  await expect(status(page)).toContainText("Conflict 1");
  await expect(row("East")).toContainText("not saved: this was deleted since.");
  await expect(row("North")).toContainText("not put back: this page has another edit of it.");

  await row("East").getByRole("button", { name: /^Copy/ }).click();
  const text = panel(page).locator(".copy-text-refused textarea");
  await expect(text).toBeFocused();
  const copied = await text.inputValue();
  // The page's own edit of North is saved: its kept edit would now be compared, so it has its own reason again. Then the
  // colleague deletes North.
  await answer();
  await expect(row("North")).toContainText("not saved: this was still waiting to be saved.", SOON);
  await expect.poll(() => heights(of)).toEqual({ North: 7, South: 9 });
  await of.other("North", { action: "delete" });
  await expect(row("North")).toContainText("not saved: this was deleted since.", SOON);
  await expect(text).toBeFocused();
  await expect(text).toHaveValue(copied);
  await expect(said(page)).toHaveText("");
  expect(await heights(of)).toEqual({ South: 9 });
});

test("An edit kept after the last check is older than the page, and is judged once a check that brings nothing has come (version 6 story 2.4, E04-REQ-39)", async ({ page, playwright }, testInfo) => {
  const of = await opened(page, playwright, testInfo, "quiet");
  // From here a check goes only when the page gets the focus, so that the page stays connected and nothing else draws it.
  const checkNow = () => Promise.all([
    page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project/news"),
    page.evaluate(() => window.dispatchEvent(new Event("focus"))),
  ]);
  await holdTimers(page, 3000);
  await checkNow();
  const key = `${PREFIX}${of.accountId}:${crypto.randomUUID()}`;
  const gone = wallEdit(of, "North", 4, { id: crypto.randomUUID(), name: "Never heard of", version: 3 });
  await page.evaluate(([name, projectId, edits]) => {
    const text = JSON.stringify({ v: 1, projectId, keptAt: Date.now(), edits });
    localStorage.setItem(name, text);
    window.dispatchEvent(new StorageEvent("storage", { key: name, newValue: text }));
  }, [key, of.project.id, [gone]]);
  await show(page);
  await putBack(page).click();
  await expect(keptRows(page)).toContainText("this page is older than this edit.");
  // The next check brings nothing and changes nothing else on the page.
  await checkNow();
  await expect(keptRows(page)).toContainText("this was deleted since.", SOON);
});
