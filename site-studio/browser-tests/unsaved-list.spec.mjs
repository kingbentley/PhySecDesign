import { expect, test } from "@playwright/test";
import { NO_ANSWER, refusalFor } from "./answer-in-turn.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, buildings, setUpSecondServer, showBuildings, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import { answered, changesOf, chooseWall, drawWall, expectAccessible, expectState, heightShown, holdTimers, lines, markOf, open, openedBy, rowOf, sentBy, status, stopClock, store, told, walls } from "./wall-helpers.mjs";
import { clickMap, inspector, press, pressIn, pressTool, readAgain } from "./workspace-helpers.mjs";

// The list of what is not saved (story 2.2, story 3): what the header's status opens, the reason of each item, going to one,
// and what comes back or goes with a deletion that is not made. Against the real built Worker, with real accounts and
// projects on each browser project's second sign-in server; other people's changes are made through the API. A reply is
// held back or answered by the test, and the page's clock is the test's own where time counts. Every password is made up.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const APP = { "x-site-survey-design": "1" };
const LINE = {
  typing: "Finish typing to save this.",
  updating: "Site Survey Design is updating. This is sent again by itself.",
  changed: "not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit.",
  deleted: "not saved: someone else deleted this.",
  access: "not saved: access changed",
  refused: "not saved: the server did not accept the height.",
  unanswered: "The server has not confirmed this, so it may have been saved.",
  empty: "All edits are saved. Drawings are not: import them again after you reload the page. A note, a shape or a name you have not finished is not saved.",
};
const statusButton = (page) => page.locator(".project-save-state > button");
const list = (page) => page.getByRole("region", { name: "Not saved yet" });
const rows = (page) => list(page).getByRole("listitem");
const close = (page) => list(page).getByRole("button", { name: "Close the list" });
const heading = (page) => inspector(page).getByRole("heading", { level: 1 });
const toast = (page) => page.locator(".toast");

/** Opens the list and says what it shows: each row's text, piece by piece. */
async function openList(page) {
  await statusButton(page).click();
  await expect(list(page)).toBeVisible();
}
const shown = (page) => rows(page).evaluateAll((items) => items.map((item) => [...item.querySelectorAll("strong, .save-state, .save-list-item > span:not(.save-list-name)")].map((part) => part.textContent.trim())));
/** The rows are these, and the header, whose number they must agree with, says `says`. */
async function expectList(page, says, expected) {
  await expect.poll(() => shown(page)).toEqual(expected);
  await expect(status(page)).toHaveText(says);
  const unsaved = expected.filter(([, state]) => state === "Unsaved").length;
  const saving = expected.filter(([, state]) => state === "Saving").length;
  expect(says).toBe(unsaved ? `Unsaved ${unsaved}` : saving ? `Saving ${saving}` : "Saved");
}
const setHeight = async (page, value) => { await heightShown(page).fill(value); await heightShown(page).press("Enter"); };

/** A project of a new Editor's with walls named `names`, each `{ name, floor, north }`, `north` being how far away in degrees, on "Ground floor" or a second floor "Level 2", open in `page`. */
async function withWalls(page, playwright, testInfo, label, names, { clock = false } = {}) {
  if (clock) await page.clock.install({ time: Date.now() });
  const opened = await openedBy(page, playwright, testInfo, label, "unsavedlist");
  const { origin, project } = opened;
  const [ground, level] = [{}, { id: crypto.randomUUID() }];
  await store(playwright, origin, project, ({ buildings: [building], floors: [floor] }) => { ground.id = floor.id; return { action: "add", item: "floor", id: level.id, buildingId: building.id, name: "Level 2" }; });
  const ids = {};
  let row = 0;
  for (const { name, floor = "Ground floor", north = 0 } of names) {
    ids[name] = crypto.randomUUID();
    const lat = 41.8898 + 0.0001 * row + north;
    row += 1;
    await store(playwright, origin, project, () => ({ action: "add", item: "obstruction", id: ids[name], floorId: floor === "Level 2" ? level.id : ground.id, values: { type: "wall", name, points: [{ lat, lng: -87.6369 }, { lat, lng: -87.6364 }], height: 3, blocksViews: true } }));
  }
  await open(page, origin, project);
  await expect(status(page)).toHaveText("Saved");
  const changes = await changesOf(page);
  const byName = async () => Object.fromEntries((await store(playwright, origin, project)).map(({ values }) => [values.name.value, values.height]));
  /** Someone else changes or deletes a wall. */
  const other = (name, change) => store(playwright, origin, project, ({ items }) => { const { id, version } = items.find((item) => item.id === ids[name]); return { item: "obstruction", id, version, ...change }; });
  return { ...opened, ids, changes, byName, other };
}
const showFloor = (page, name) => press(page.locator(".floor-select", { hasText: name }));
/** Whether the `n`th line of the map is drawn on the part of it that is shown: one that is far away has no extent. */
const drawn = (page, n) => lines(page).nth(n).evaluate((line) => { const box = line.getBoundingClientRect(); return box.width > 20 && box.right > 0 && box.left < innerWidth; });
/** Every line that a screen reader is told from now on. */
async function toldFromNow(page) {
  await page.evaluate(() => {
    window.said = [];
    new MutationObserver((records) => { for (const { addedNodes } of records) for (const node of addedNodes) if (node.textContent && node.parentElement?.closest("[role=status]")) window.said.push(node.textContent); }).observe(document.body, { childList: true, subtree: true });
  });
  return () => page.evaluate(() => window.said);
}
/** The next change is held back; answers a function that lets it be answered. */
async function heldBack(changes, edit) {
  const before = changes.held.length;
  changes.hold = true;
  await edit();
  await expect.poll(() => changes.held.length).toBe(before + 1);
  changes.hold = false;
  return changes.held[before];
}
/** An administrator changes the person's role in the project, or with null takes them out of it. */
async function setRole(playwright, origin, project, member, role) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { members } = await (await admin.get(`${origin}/api/v1/project/members?projectId=${project.id}`, { headers: APP })).json();
    const { accountId: memberId, version } = members.find(({ email }) => email === member.email);
    const reply = await admin.post(`${origin}/api/v1/project/members/${role ? "role" : "remove"}`, { headers: { origin, ...APP }, data: { accountId, projectId: project.id, memberId, version, ...(role ? { role } : {}) } });
    expect(reply.status(), "the role is changed").toBe(200);
  } finally {
    await admin.dispose();
  }
}

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("The list: a wall being saved, one refused, one half typed and a deletion that waits, on two floors, each with kind, name, place, state and reason; choosing one goes to it (E01-REQ-21, 22; axe)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "list", [{ name: "North", north: 0.05 }, { name: "South" }, { name: "East", floor: "Level 2" }, { name: "West", floor: "Level 2" }, { name: "Mid", floor: "Level 2" }]);
  await chooseWall(page, "North");
  const refuse = await heldBack(changes, () => setHeight(page, "4"));
  await refuse(refusalFor("invalid_input", { field: "changes.0.values.height" }));
  await expect(status(page)).toHaveText("Unsaved 1");
  await showFloor(page, "Level 2");
  await chooseWall(page, "East");
  const save = await heldBack(changes, () => setHeight(page, "5"));
  await chooseWall(page, "West");
  await pressIn(inspector(page), "Remove wall");
  await chooseWall(page, "Mid");
  await openList(page);
  // The list stays open beside the work, and shows a value while it is typed.
  await heightShown(page).fill("");
  const [ground, level] = ["Wall · Building A · Ground floor", "Wall · Building A · Level 2"];
  const refused = ["North", "Unsaved", ground, LINE.refused];
  const [saving, waiting] = [["East", "Saving", level], ["West (deleted)", "Saving", level]];
  await expectList(page, "Unsaved 2", [refused, saving, waiting, ["Mid", "Unsaved", level, LINE.typing]]);
  await expect(rowOf(page, "East")).toHaveText("Saving");
  await expect(rowOf(page, "Mid")).toHaveText("Unsaved");
  await expectAccessible(page, ".project-save-state");
  await expectSharedClasses(page, { within: ".project-save-state" });

  // The refused wall, on the other floor: selected, its value there with the reason, and the focus on its heading.
  await rows(page).nth(0).getByRole("button").click();
  await expect(list(page)).toHaveCount(0);
  await expect(heading(page)).toHaveText("North");
  await expect(heading(page)).toBeFocused();
  await expect(heightShown(page)).toHaveValue("4");
  await expect(inspector(page).locator(".save-reason")).toHaveText([LINE.refused]);
  await expect(walls(page)).toHaveText(["North", "South"]);
  await expect.poll(() => drawn(page, 0), "the map has gone to it, far from where the floor opens").toBe(true);
  await expectAccessible(page, ".inspector .save-reason");

  // The deletion, on the first: its floor alone, and the focus stays on the status.
  await openList(page);
  await expectList(page, "Unsaved 1", [refused, saving, waiting]);
  await rows(page).nth(2).getByRole("button").click();
  await expect(walls(page)).toHaveText(["East", "Mid"]);
  await expect(inspector(page)).not.toContainText("WALL");
  await expect(statusButton(page)).toBeFocused();
  // It is all saved, while the list is open.
  await openList(page);
  await save();
  await expectList(page, "Unsaved 1", [refused]);
});

test("Nothing unsaved: the list says so, also while a wall is half drawn; Escape closes it and leaves the drawing (E01-REQ-21)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "empty", [{ name: "North" }]);
  await expect(statusButton(page)).toHaveAttribute("aria-expanded", "false");
  await openList(page);
  await expect(statusButton(page)).toHaveAttribute("aria-expanded", "true");
  await expect(list(page).locator("p")).toHaveText(LINE.empty);
  await expect(rows(page)).toHaveCount(0);
  await expectAccessible(page, ".project-save-state");
  await statusButton(page).click();
  await expect(list(page)).toHaveCount(0);
  await pressTool(page, "Wall");
  await clickMap(page, [0.35, 0.3]);
  await openList(page);
  await expect(list(page).locator("p")).toHaveText(LINE.empty);
  // At once, and after a click on its text, which has no control in it.
  for (const first of [async () => {}, () => list(page).locator("p").click()]) {
    if (!(await list(page).isVisible())) await openList(page);
    await first();
    await page.keyboard.press("Escape");
    await expect(list(page)).toHaveCount(0);
    await expect(statusButton(page)).toBeFocused();
    await expect(page.locator(".barrier-status")).toHaveText("Draft");
  }
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(0);
});

test("The server is updating: Unsaved with that line, the same request again by itself after 2 and 5 seconds, then Saved; never \"not saved\", and told once (E01-REQ-25)", async ({ page, playwright }, testInfo) => {
  const { changes, byName } = await withWalls(page, playwright, testInfo, "updating", [{ name: "North" }], { clock: true });
  await chooseWall(page, "North");
  await stopClock(page);
  await openList(page);
  const said = await toldFromNow(page);
  changes.hold = true;
  await setHeight(page, "4");
  await expect.poll(() => changes.held.length).toBe(1);
  for (const [n, wait] of [[0, 2000], [1, 5000]]) {
    await changes.held[n](refusalFor("updating"));
    // The page has read the answer, and so begun to wait, before its clock goes on.
    expect(await sentBy(page, changes)).toBe(n + 1);
    await expectList(page, "Unsaved 1", [["North", "Unsaved", "Wall · Building A · Ground floor", LINE.updating]]);
    await page.clock.runFor(wait - 100);
    expect(await sentBy(page, changes), "not before").toBe(n + 1);
    await page.clock.runFor(100);
    await expect.poll(() => changes.held.length).toBe(n + 2);
    await expectState(page, "Unsaved 1", "Unsaved", "North");
  }
  await changes.held[2]();
  await expectList(page, "Saved", []);
  expect(changes.sent[1]).toEqual(changes.sent[0]);
  expect(changes.sent[2]).toEqual(changes.sent[0]);
  expect(await byName()).toEqual({ North: 4 });
  expect(await said()).toEqual([`Unsaved 1. North: ${LINE.updating}`]);
});

test("Refused: the value stays with its reason, on the wall and in the list, and is not sent again until it is changed; other walls are saved (E01-REQ-26)", async ({ page, playwright }, testInfo) => {
  const { changes, byName } = await withWalls(page, playwright, testInfo, "refused", [{ name: "North" }, { name: "South" }]);
  await chooseWall(page, "North");
  // What the page would not let through, as another build's might: the server itself refuses it.
  await page.route((url) => new URL(url).pathname === "/api/v1/project/change", async (route) => {
    const body = route.request().postDataJSON();
    if (body.changes[0].values.height !== 4) return route.fallback();
    body.changes[0].values.height = 51;
    changes.sent.push(body);
    return route.continue({ postData: JSON.stringify(body) });
  });
  const said = await toldFromNow(page);
  await setHeight(page, "4");
  await expectState(page, "Unsaved 1", "Unsaved", "North");
  await expect(heightShown(page)).toHaveValue("4");
  await expect(inspector(page).locator(".save-reason")).toHaveCount(1);
  const reason = await inspector(page).locator(".save-reason").textContent();
  expect(reason).toMatch(/^not saved: the server did not accept the height\.$/);
  await expect(told(page)).toHaveText(`Unsaved 1. North: ${reason}`);
  await chooseWall(page, "South");
  await answered(page, () => setHeight(page, "6"));
  await expect(rowOf(page, "South")).toHaveText("Saved");
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await said(), "told once, though another wall was saved since").toEqual([`Unsaved 1. North: ${reason}`]);
  await chooseWall(page, "North");
  await setHeight(page, "4");
  expect(await sentBy(page, changes)).toBe(2);
  await answered(page, () => setHeight(page, "4.5"));
  await expectState(page, "Saved", "Saved", "North");
  await expect(inspector(page).locator(".save-reason")).toHaveCount(0);
  await expect(told(page)).toHaveText("");
  expect(await byName()).toEqual({ North: 4.5, South: 6 });
});

test("Someone else changed one wall and deleted another: the reason on each, the person's last value kept, theirs in the store, nothing more sent; deleting then brings the first back and takes the second away (E01-REQ-57, 58, 27; INV-3, INV-4)", async ({ page, playwright }, testInfo) => {
  const { changes, byName, other } = await withWalls(page, playwright, testInfo, "others", [{ name: "North" }, { name: "South" }]);
  await other("North", { action: "change", values: { height: 9 } });
  await other("South", { action: "delete" });
  await holdTimers(page, 4500);
  let sent = 0;
  for (const [name, line] of [["North", LINE.changed], ["South", LINE.deleted]]) {
    await chooseWall(page, name);
    await setHeight(page, "4");
    await expect(markOf(page)).toHaveText("Unsaved");
    sent += 1;
    for (const height of ["5", "6"]) await setHeight(page, height);
    await expect(inspector(page).locator(".save-reason")).toHaveText([line]);
    await expect(heightShown(page)).toHaveValue("6");
    expect(await sentBy(page, changes), name).toBe(sent);
  }
  const place = "Wall · Building A · Ground floor";
  await openList(page);
  await expectList(page, "Unsaved 2", [["North", "Unsaved", place, LINE.changed], ["South", "Unsaved", place, LINE.deleted]]);
  await pressIn(inspector(page), "Remove wall");
  await expectList(page, "Unsaved 1", [["North", "Unsaved", place, LINE.changed]]);
  await expect(walls(page)).toHaveText(["North"]);
  await chooseWall(page, "North");
  await pressIn(inspector(page), "Remove wall");
  await expect(toast(page)).toHaveText("North is back: its deletion is not saved.");
  await expect(walls(page)).toHaveText(["North"]);
  await expect(lines(page)).toHaveCount(1);
  await expectList(page, "Unsaved 1", [["North", "Unsaved", place, LINE.changed]]);
  expect(await sentBy(page, changes)).toBe(2);
  expect(await byName()).toEqual({ North: 9 });
});

test("A deletion the store refuses, as someone else changed the wall: it is back on the map and in its list, with the reason; one that they deleted stays gone, and Saved (E01-REQ-27, 54)", async ({ page, playwright }, testInfo) => {
  const { changes, byName, other } = await withWalls(page, playwright, testInfo, "deletions", [{ name: "North" }, { name: "South" }, { name: "East" }]);
  await other("South", { action: "change", values: { height: 9 } });
  await other("East", { action: "delete" });
  await holdTimers(page, 4500);
  await chooseWall(page, "East");
  await pressIn(inspector(page), "Remove wall");
  await expect.poll(() => sentBy(page, changes)).toBe(1);
  await expect(status(page)).toHaveText("Saved");
  await expect(walls(page)).toHaveText(["North", "South"]);
  await chooseWall(page, "South");
  await pressIn(inspector(page), "Remove wall");
  await expect(toast(page)).toHaveText("South is back: its deletion is not saved.");
  await expect(walls(page)).toHaveText(["North", "South"]);
  await expect(lines(page)).toHaveCount(2);
  await expect(rowOf(page, "South")).toHaveText("Unsaved");
  await chooseWall(page, "South");
  await expect(inspector(page).locator(".save-reason")).toHaveText([LINE.changed]);
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await sentBy(page, changes)).toBe(2);
  expect(await byName()).toEqual({ North: 3, South: 9 });
});

test("Two deletions refused one after the other: the message names both while it is up (E01-REQ-27)", async ({ page, playwright }, testInfo) => {
  const { changes, other } = await withWalls(page, playwright, testInfo, "twoback", [{ name: "North" }, { name: "South" }]);
  for (const name of ["North", "South"]) await other(name, { action: "change", values: { height: 9 } });
  await holdTimers(page, 4500);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => pressIn(inspector(page), "Remove wall"));
  await chooseWall(page, "South");
  await pressIn(inspector(page), "Remove wall");
  await go();
  await expect(walls(page)).toHaveText(["North", "South"]);
  await expect(toast(page)).toHaveText("2 items are back: their deletions are not saved.");
  await drawWall(page, [0.35, 0.6], [0.55, 0.65]);
  await expect(toast(page)).toHaveText(/applied/);
});

test("The floor is full: the wall that is refused goes by itself once a deletion has made room (E01-REQ-26, its exception)", async ({ page, playwright }, testInfo) => {
  const { changes, byName } = await withWalls(page, playwright, testInfo, "full", [{ name: "North" }]);
  const refuse = await heldBack(changes, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
  await refuse(refusalFor("item_limit"));
  await expect(status(page)).toHaveText("Unsaved 1");
  await chooseWall(page, "North");
  await pressIn(inspector(page), "Remove wall");
  await expect(walls(page)).toHaveText(["Wall 2"]);
  await expect(status(page)).toHaveText("Saved");
  await expect(rowOf(page, "Wall 2")).toHaveText("Saved");
  expect(changes.sent.map(({ changes: [{ action }] }) => action)).toEqual(["add", "delete", "add"]);
  expect(await byName()).toEqual({ "Wall 2": 3 });
});

test("A wall whose addition the store refuses, and one not sent yet: both go with their deletion, from the page and the list, and nothing is sent for it (E01-REQ-58)", async ({ page, playwright }, testInfo) => {
  const { changes, byName } = await withWalls(page, playwright, testInfo, "neverthere", [{ name: "North" }]);
  const refuse = await heldBack(changes, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
  await refuse(refusalFor("item_limit"));
  await expect(status(page)).toHaveText("Unsaved 1");
  await chooseWall(page, "North");
  const save = await heldBack(changes, () => setHeight(page, "4"));
  await drawWall(page, [0.35, 0.6], [0.55, 0.65]);
  await openList(page);
  const place = "Wall · Building A · Ground floor";
  await expectList(page, "Unsaved 1", [["Wall 2", "Unsaved", place, "not saved: this floor already has 100 walls and obstructions, the most it can hold."], ["North", "Saving", place], ["Wall 3", "Saving", place]]);
  for (const name of ["Wall 2", "Wall 3"]) {
    await chooseWall(page, name);
    await pressIn(inspector(page), "Remove wall");
  }
  await expectList(page, "Saving 1", [["North", "Saving", place]]);
  await save();
  await expectList(page, "Saved", []);
  await expect(walls(page)).toHaveText(["North"]);
  expect(await sentBy(page, changes)).toBe(2);
  expect(await byName()).toEqual({ North: 4 });
});

for (const [what, role] of [["made a Viewer", "viewer"], ["removed from the project", null]]) {
  test(`The person is ${what}, with an edit and a deletion unsaved and a height half typed: a view-only page that keeps the edits listed, the text too, brings the deleted wall back, and sends nothing more (E01-REQ-31, 27)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, member, changes, byName } = await withWalls(page, playwright, testInfo, `role${role ?? "none"}`, [{ name: "North" }, { name: "South" }, { name: "East" }, { name: "West" }]);
    await chooseWall(page, "North");
    const go = await heldBack(changes, () => setHeight(page, "4"));
    await chooseWall(page, "South");
    await setHeight(page, "5");
    await chooseWall(page, "West");
    await pressIn(inspector(page), "Remove wall");
    await chooseWall(page, "East");
    await openList(page);
    await heightShown(page).fill("0");
    await setRole(playwright, origin, project, member, role);
    await holdTimers(page, 4500);
    await go();
    await expect(page.locator(".view-only-mark")).toBeVisible();
    await expect(toast(page)).toHaveText("You can no longer edit this project. West is back: its deletion is not saved.");
    await press(toast(page).getByRole("button", { name: "Dismiss notification" }));
    const place = "Wall · Building A · Ground floor";
    const expected = [["North", "Unsaved", place, LINE.access], ["South", "Unsaved", place, LINE.access], ["West", "Unsaved", place, LINE.access], ["East", "Unsaved", place, "Height above floor: “0”", LINE.access]];
    await expectList(page, "Unsaved 4", expected);
    await expect(walls(page)).toHaveText(["North", "South", "East", "West"]);
    for (const name of ["North", "South", "East", "West"]) await expect(rowOf(page, name)).toHaveText("Unsaved");
    await expect(told(page)).toHaveText(`Unsaved 4. ${LINE.access}`);
    await expectAccessible(page, ".project-save-state");
    // The value is on the view-only page too.
    await rows(page).nth(1).getByRole("button").click();
    await expect(heading(page)).toHaveText("South");
    await expect(heading(page)).toBeFocused();
    await expect(inspector(page)).toContainText("5 m");
    await expect(inspector(page).locator(".save-reason")).toHaveText([LINE.access]);
    expect(await sentBy(page, changes)).toBe(1);
    expect(await byName()).toEqual({ North: 3, South: 3, East: 3, West: 3 });
  });
}

test("A row is chosen while a height is typed: the press opens it, though the rows above it change and move as the field is left, or its own row goes", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "on a phone the properties lie under the list");
  const { changes } = await withWalls(page, playwright, testInfo, "presses", [{ name: "North" }, { name: "South" }]);
  for (const name of ["North", "South"]) {
    await chooseWall(page, name);
    const refuse = await heldBack(changes, () => setHeight(page, "4"));
    await refuse(refusalFor("invalid_input", { field: "changes.0.values.height" }));
    await expect(rowOf(page, name)).toHaveText("Unsaved");
  }
  // It is the press that takes the value from the field, not two seconds without typing.
  await holdTimers(page, 2000);
  await openList(page);
  await chooseWall(page, "North");
  await heightShown(page).fill("5");
  await expect(rows(page).first()).toContainText(LINE.typing);
  const box = await rows(page).nth(1).boundingBox();
  await answered(page, () => page.mouse.click(box.x + box.width / 2, box.y + box.height - 6, { delay: 100 }));
  await expect(heading(page)).toHaveText("South");
  await expect(list(page)).toHaveCount(0);
  await chooseWall(page, "North");
  await openList(page);
  await heightShown(page).fill("");
  await rows(page).filter({ hasText: "North" }).getByRole("button").click({ delay: 100 });
  await expect(list(page)).toHaveCount(0);
  await expect(heading(page)).toBeFocused();
  await expect(heightShown(page)).toHaveValue("5");
  await expect(status(page)).toHaveText("Unsaved 1");
});

test("The role goes while a height alone is half typed: that is told too, once", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "typedalone", [{ name: "North" }]);
  await chooseWall(page, "North");
  // It is a floor's new name that is refused, which has its own form and line: no wall has an edit but the typed one.
  await showBuildings(page);
  await pressIn(buildings(page), "Manage");
  await pressIn(buildings(page), "Rename floor Level 2");
  const refuse = await heldBack(changes, async () => { await buildings(page).getByLabel("Floor name").fill("Level 3"); await buildings(page).getByLabel("Floor name").press("Enter"); });
  // A phone shows one of the two panels at a time.
  if (!(await heightShown(page).isVisible())) await page.getByRole("button", { name: "Properties", exact: true }).click();
  await heightShown(page).fill("0");
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(told(page)).toHaveText("");
  await refuse(refusalFor("access_changed"));
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await openList(page);
  await expect(rows(page)).toContainText(["Height above floor: “0”"]);
  await expect(told(page)).toHaveText(`Unsaved 1. North: ${LINE.access}`);
});

test("Focus: the list comes after the status in the Tab order; when the row with the focus goes, the next one has it, then the one before, then the status (E01-REQ-21)", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "a keyboard's Tab");
  const { changes } = await withWalls(page, playwright, testInfo, "focus", [{ name: "North" }, { name: "South" }, { name: "East" }, { name: "West" }, { name: "Mid" }]);
  changes.hold = true;
  for (const name of ["North", "South", "East", "West", "Mid"]) { await chooseWall(page, name); await setHeight(page, "4"); }
  await expect.poll(() => changes.held.length).toBe(1);
  await statusButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(rows(page)).toHaveCount(5);
  await expect(statusButton(page)).toBeFocused();
  const row = (name) => rows(page).getByRole("button", { name });
  const stops = [close(page), row("North"), row("South"), row("East"), row("West"), row("Mid"), page.getByRole("button", { name: "Export", exact: true })];
  for (const stop of stops) { await page.keyboard.press("Tab"); await expect(stop).toBeFocused(); }
  for (const stop of stops.slice(0, -1).reverse()) { await page.keyboard.press("Shift+Tab"); await expect(stop).toBeFocused(); }
  /** The `n`th change is saved, and its row goes. */
  const saved = async (n) => {
    await expect.poll(() => changes.held.length).toBe(n + 1);
    await changes.held[n]();
    await expect(rows(page)).toHaveCount(4 - n);
  };
  await row("East").focus();
  await saved(0);
  await saved(1);
  await expect(row("East"), "a row that stays keeps the focus").toBeFocused();
  await saved(2);
  await expect(row("West"), "the one after it, though rows before it had gone").toBeFocused();
  await row("Mid").focus();
  await saved(3);
  await expect(row("Mid")).toBeFocused();
  await saved(4);
  await expectList(page, "Saved", []);
  await expect(statusButton(page)).toBeFocused();
  // With the focus elsewhere, a row that goes takes none.
  await chooseWall(page, "North");
  await setHeight(page, "5");
  await expect.poll(() => changes.held.length).toBe(6);
  await heightShown(page).focus();
  await changes.held[5]();
  await expect(rows(page)).toHaveCount(0);
  await expect(heightShown(page)).toBeFocused();
  // The last row goes while one before it stays, which is refused: the focus is on that one.
  await chooseWall(page, "North");
  await setHeight(page, "6");
  await expect.poll(() => changes.held.length).toBe(7);
  await changes.held[6](refusalFor("invalid_input", { field: "changes.0.values.height" }));
  await expect(status(page)).toHaveText("Unsaved 1");
  await chooseWall(page, "South");
  await setHeight(page, "6");
  await expect.poll(() => changes.held.length).toBe(8);
  await row("South").focus();
  await changes.held[7]();
  await expect(rows(page)).toHaveCount(1);
  await expect(row("North")).toBeFocused();
  // Closing from inside gives the focus back to the status.
  await close(page).focus();
  await page.keyboard.press("Enter");
  await expect(list(page)).toHaveCount(0);
  await expect(statusButton(page)).toBeFocused();
});

test("Focus in a window that is not in front: a row that has it by the list's own doing is told of no focus, and when it goes too, the next one has it", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "tried in one browser");
  const names = ["North", "South", "East", "West"];
  const { changes } = await withWalls(page, playwright, testInfo, "behind", names.map((name) => ({ name })));
  changes.hold = true;
  for (const name of names) { await chooseWall(page, name); await setHeight(page, "4"); }
  await openList(page);
  const row = (name) => rows(page).getByRole("button", { name });
  await row("North").focus();
  // A window that is not in front moves its focus and tells of none.
  await page.evaluate(() => { for (const name of ["focus", "focusin"]) window.addEventListener(name, (event) => event.stopImmediatePropagation(), true); });
  for (const [n, next] of [[0, "South"], [1, "East"], [2, "West"]]) {
    await expect.poll(() => changes.held.length).toBe(n + 1);
    await changes.held[n]();
    await expect(rows(page)).toHaveCount(3 - n);
    await expect(row(next)).toBeFocused();
    // The page is drawn again meanwhile, with the focus where it is.
    await chooseWall(page, n % 2 ? "North" : "West");
    await expect(row(next)).toBeFocused();
  }
});

test("Nothing is left to save on a page that is view-only by then: the status goes with its list, and the focus that was in it is on \"View only\"", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "lastone", [{ name: "North" }]);
  await chooseWall(page, "North");
  const go = await heldBack(changes, () => setHeight(page, "4"));
  // The server makes the change while the person is an Editor, and its answer comes later.
  let [made, letGo] = [false, null];
  void go(async (route) => { const response = await route.fetch(); made = response.ok(); await new Promise((resolve) => { letGo = resolve; }); await route.fulfill({ response }); });
  await expect.poll(() => made).toBe(true);
  await setRole(playwright, origin, project, member, "viewer");
  await readAgain(page, member);
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await expect(status(page)).toHaveText("Saving 1");
  await statusButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(rows(page)).toHaveCount(1);
  await rows(page).getByRole("button").focus();
  letGo();
  await expect(statusButton(page)).toHaveCount(0);
  await expect(list(page)).toHaveCount(0);
  await expect(page.locator(".view-only-mark")).toBeFocused();
});

test("At each width, with a name of 100 letters without a space: the list is whole on screen, nothing in it is cut off, and it scrolls when it is long (E01-REQ-21)", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "the widths are set here");
  const long = "W".repeat(100);
  const names = [{ name: long }, ...Array.from({ length: 11 }, (_, n) => ({ name: `Partition ${String.fromCharCode(65 + n)}` }))];
  const { changes } = await withWalls(page, playwright, testInfo, "widths", names);
  changes.hold = true;
  for (const { name } of names) { await chooseWall(page, name); await setHeight(page, "4"); }
  await expect.poll(() => changes.held.length).toBe(1);
  // An Editor's header first: where the status is in its one line, the list hangs under it.
  await openList(page);
  for (const width of [320, 900, 901, 1050, 1051, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    const [button, panel] = [await statusButton(page).boundingBox(), await list(page).boundingBox()];
    expect([panel.x >= 0, panel.x + panel.width <= width, panel.y >= button.y + button.height, button.x < panel.x + panel.width], `${width}, an Editor: ${JSON.stringify(panel)}`).toEqual([true, true, true, true]);
    if (width > 900) expect(Math.abs(panel.x + panel.width - button.x - button.width), `${width}: under the status`).toBeLessThan(2);
  }
  changes.hold = false;
  await changes.held[0](refusalFor("access_changed"));
  await expect(status(page)).toHaveText("Unsaved 12");
  for (const width of [320, 375, 620, 850, 900, 901, 1050, 1051, 1280, 1500]) {
    await page.setViewportSize({ width, height: 700 });
    const seen = await list(page).evaluate((panel) => {
      const box = panel.getBoundingClientRect();
      return { left: box.left, right: innerWidth - box.right, bottom: innerHeight - box.bottom, sideways: panel.scrollWidth - panel.clientWidth, scrolls: panel.scrollHeight > panel.clientHeight,
        cut: [...panel.querySelectorAll("*")].filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== "inline").map(({ className }) => className) };
    });
    expect([seen.left >= 0, seen.right >= 0, seen.bottom >= 0, seen.sideways, seen.scrolls, seen.cut], `${width}: ${JSON.stringify(seen)}`).toEqual([true, true, true, 0, true, []]);
    await rows(page).last().getByRole("button").scrollIntoViewIfNeeded();
    await expect(rows(page).last(), `${width}: the last row can be reached`).toBeInViewport();
  }
  // While a plan is aligned the header cannot be used, so the list, which could not be closed, is not over the map.
  await page.locator(".app-header").evaluate((header) => header.setAttribute("inert", ""));
  await expect(list(page)).toBeHidden();
});

test("A save without an answer: listed as possibly saved, not as refused, and it stays so (INV-2)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "noanswer", [{ name: "North" }]);
  await chooseWall(page, "North");
  const answer = await heldBack(changes, () => setHeight(page, "4"));
  await answer(NO_ANSWER);
  await openList(page);
  await expectList(page, "Unsaved 1", [["North", "Unsaved", "Wall · Building A · Ground floor", LINE.unanswered]]);
  await expect(told(page)).toHaveText(`Unsaved 1. North: ${LINE.unanswered}`);
});
