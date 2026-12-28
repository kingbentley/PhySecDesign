import { expect, test } from "@playwright/test";
import { NO_ANSWER, refusalFor } from "./answer-in-turn.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, buildings, setUpSecondServer, showBuildings, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi, currentCode } from "./two-step-helpers.mjs";
import { chooseWall, drawWall, expectAccessible, expectList, expectState, heightShown, heldBack, heldRepeats, holdTimeouts, list, markOf, openList, rowOf, rows, sentBy, setHeight, setRole, signInAgain, status, statusButton, stopClock, store, told, walls, withWalls as withWallsFor } from "./wall-helpers.mjs";
import { inspector, pressIn, readAgain } from "./workspace-helpers.mjs";

// A save without an answer (story 2.2, story 4): sent again by itself, looked for in the project, said to be possibly saved
// meanwhile, and in the end Saved; the same for the forms of buildings and floors, which send nothing by themselves. Against
// the real built Worker, with real accounts and projects on each browser project's second sign-in server. A reply is lost or
// held back by the test, and what the page puts off comes when the test lets it. Every password is made up.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const APP = { "x-site-survey-design": "1" };
const PLACE = "Wall · Building A · Ground floor";
const LINE = {
  again: "The server has not confirmed this, so it may have been saved. It is sent again by itself and is never saved twice.",
  signedOut: "This may have been saved. It is checked when you sign in again with the same account.",
  twoStep: "This may have been saved. It is checked when you have set up two-step verification.",
  otherAccount: "This may have been saved. Another account is signed in in this browser.",
  access: "This may have been saved. Your access has changed.",
  noMember: "This may have been saved. Ask someone who can open the project to check.",
  reload: "This may have been saved. Reload the page to check.",
  inForm: "This may have been saved. Save again in its form to check.",
  notSignedIn: "not saved: you were signed out. This is sent when you sign in again with the same account.",
  notSetUp: "not saved: set up two-step verification first. This is sent when you have.",
  notEditor: "not saved: access changed",
};
/** The server makes the change, and its answer is lost. */
const MADE = async (route) => { const made = await route.fetch(); expect(made.status(), "the server made the change").toBe(200); await route.abort("connectionreset"); };
const withWalls = (page, playwright, testInfo, label, names, more) => withWallsFor(page, playwright, testInfo, label, names, { spec: "savesettles", ...more });
const viewOnly = (page) => page.locator(".view-only-mark");
const setupDialog = (page) => page.getByRole("dialog", { name: "Set up two-step verification" });
const isProjectRead = (url) => new URL(url).pathname === "/api/v1/project";
/** The reasons in the list, also while a dialog has the page behind it out of reach. */
const reasonsBehind = (page) => page.locator(".save-list .save-reason");
/** The page's readings of the project from now on; with `fail`, none is answered. */
async function readings(page, { fail = false } = {}) {
  const read = { count: 0, fail };
  await page.route(isProjectRead, (route) => { read.count += 1; return read.fail ? route.abort("connectionreset") : route.fallback(); });
  return read;
}
/** Sets a wall's height, whose reply is lost once the server has made the change. */
async function loseHeight(page, changes, name, value) {
  await chooseWall(page, name);
  const lose = await heldBack(changes, () => setHeight(page, value));
  await lose(MADE);
  await expect(rowOf(page, name)).toHaveText("Unsaved");
}
/** An administrator says whether the person must have two-step verification. */
async function requireTwoStep(playwright, origin, email) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { accounts } = await (await admin.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { id, version } = accounts.find((account) => account.email === email);
    const reply = await admin.post(`${origin}/api/v1/accounts/two-step/require`, { headers: { origin, ...APP }, data: { accountId, userId: id, required: true, version } });
    expect(reply.status(), "the requirement through the API").toBe(200);
  } finally {
    await admin.dispose();
  }
}
async function completeSetup(page, password) {
  const dialog = setupDialog(page);
  await dialog.getByLabel("Password", { exact: true }).fill(password);
  await dialog.getByRole("button", { name: "Continue" }).click();
  const key = await dialog.getByTestId("two-step-key").textContent();
  await dialog.getByLabel("Code from the app").fill(currentCode(key).code);
  await dialog.getByRole("button", { name: "Turn on" }).click();
  await dialog.getByRole("button", { name: "I have saved my codes" }).click();
  await expect(dialog).toHaveCount(0);
}
/** The versions of the project's walls by name: 2 for one that was changed once. */
const versions = async (playwright, origin, project) => Object.fromEntries((await store(playwright, origin, project)).map(({ version, values }) => [values.name.value, version]));

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("The reply to a save is lost, then answered as possibly saved: Unsaved with that line, the same request again by itself after 2 and 5 seconds, then Saved; one change in the store, told once (E01-REQ-23, 24)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes, byName } = await withWalls(page, playwright, testInfo, "lostreply", [{ name: "North" }], { clock: true });
  await chooseWall(page, "North");
  await stopClock(page);
  changes.hold = true;
  await setHeight(page, "4");
  await expect.poll(() => changes.held.length).toBe(1);
  await openList(page);
  await expectList(page, "Saving 1", [["North", "Saving", PLACE]]);
  for (const [n, answer, wait] of [[0, MADE, 2000], [1, refusalFor("may_have_been_saved"), 5000]]) {
    await changes.held[n](answer);
    await expectList(page, "Unsaved 1", [["North", "Unsaved", PLACE, LINE.again]]);
    expect(await sentBy(page, changes)).toBe(n + 1);
    await page.clock.runFor(wait - 100);
    expect(await sentBy(page, changes), "not before").toBe(n + 1);
    await page.clock.runFor(100);
    await expect.poll(() => changes.held.length).toBe(n + 2);
    await expectState(page, "Unsaved 1", "Unsaved", "North");
  }
  await expect(told(page)).toHaveText(`Unsaved 1. North: ${LINE.again}`);
  await expect(inspector(page).locator(".save-reason")).toHaveText([LINE.again]);
  await changes.held[2]();
  await expectList(page, "Saved", []);
  await expectState(page, "Saved", "Saved", "North");
  for (const again of changes.sent.slice(1)) expect(again).toEqual(changes.sent[0]);
  expect([await byName(), await versions(playwright, origin, project)]).toEqual([{ North: 4 }, { North: 2 }]);
});

for (const isLost of [false, true]) {
  test(`A new wall removed while its addition is ${isLost ? "without an answer" : "on its way"}: the deletion waits, then goes on the version the addition made, and the wall is gone from the store (E01-REQ-65)`, async ({ page, playwright }, testInfo) => {
    const { changes, byName } = await withWalls(page, playwright, testInfo, `removed${isLost}`, [{ name: "North" }]);
    const repeats = await heldRepeats(page);
    const answer = await heldBack(changes, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
    if (isLost) { await answer(MADE); await expect(status(page)).toHaveText("Unsaved 1"); }
    await pressIn(inspector(page), "Remove wall");
    await expect(walls(page)).toHaveText(["North"]);
    await openList(page);
    await expectList(page, isLost ? "Unsaved 1" : "Saving 1", [["Wall 2 (deleted)", isLost ? "Unsaved" : "Saving", PLACE, ...(isLost ? [LINE.again] : [])]]);
    expect(await sentBy(page, changes)).toBe(1);
    if (isLost) { await expectAccessible(page, ".project-save-state"); await repeats.run(); }
    else await answer();
    await expectList(page, "Saved", []);
    expect(changes.sent.map(({ changes: [{ action, version }] }) => [action, version])).toEqual([["add", undefined], ...(isLost ? [["add", undefined]] : []), ["delete", 1]]);
    expect(await byName()).toEqual({ North: 3 });
  });
}

/** Opens the form for a new floor of the first building and sends `name`. */
async function addFloor(page, name) {
  await showBuildings(page);
  const manage = buildings(page).getByRole("button", { name: "Manage" });
  if (await manage.isVisible()) await manage.click();
  await buildings(page).getByRole("button", { name: "Add floor" }).click();
  await buildings(page).getByRole("textbox").fill(name);
  await buildings(page).getByRole("textbox").press("Enter");
}
const floors = (page) => buildings(page).locator(".floor-row-copy > strong");

test("A floor added, its answer held back and then lost: Saving, then Unsaved with the line that points to its form, which nothing sends again by itself; choosing it shows the form; Saved once the form settles it (E01-REQ-29; axe)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "floorlist", []);
  const repeats = await heldRepeats(page);
  const answer = await heldBack(changes, () => addFloor(page, "Roof"));
  await expect(status(page)).toHaveText("Saving 1");
  await answer(MADE);
  await expect(buildings(page).getByRole("alert")).toHaveText("not saved: the server did not answer, so this may have been saved. Save again to check: it is not saved twice.");
  await openList(page);
  await expectList(page, "Unsaved 1", [["Roof", "Unsaved", "Floor · Building A", LINE.inForm]]);
  await expect(told(page), "the form says it itself").toHaveText("");
  await expectAccessible(page, ".project-save-state");
  await expectSharedClasses(page, { within: ".project-save-state" });
  // Its building is folded, which takes the form off the page.
  await showBuildings(page);
  await buildings(page).locator(".floor-building-toggle").click();
  await expect(buildings(page).getByRole("textbox")).toHaveCount(0);
  await rows(page).locator(".save-list-item").click();
  await expect(buildings(page).getByRole("textbox")).toBeFocused();
  await expect(buildings(page).getByRole("textbox")).toBeInViewport();
  // And with the form on the page.
  await openList(page);
  await rows(page).locator(".save-list-item").click();
  await expect(buildings(page).getByRole("textbox")).toBeFocused();
  await expect(buildings(page).getByRole("textbox")).toHaveValue("Roof");
  expect([await sentBy(page, changes), await repeats.waits()]).toEqual([1, []]);
  await expect(status(page)).toHaveText("Unsaved 1");
  await buildings(page).getByRole("textbox").press("Enter");
  await expect(floors(page)).toHaveText(["Ground floor", "Roof", "Level 2"].toSorted());
  await expect(status(page)).toHaveText("Saved");
  expect(changes.sent[1]).toEqual(changes.sent[0]);
  expect(changes.sent).toHaveLength(2);
});

for (const [what, answer] of [["made", MADE], ["not made", NO_ANSWER]]) {
  test(`A floor without an answer, then Cancel, ${what}: it is looked for in the project; the row goes${what === "made" ? ", and the floor is there" : ""}, and nothing is sent (E01-REQ-55)`, async ({ page, playwright }, testInfo) => {
    const { changes } = await withWalls(page, playwright, testInfo, `closed${what.replace(" ", "")}`, []);
    const lose = await heldBack(changes, () => addFloor(page, "Roof"));
    await lose(answer);
    await expect(status(page)).toHaveText("Unsaved 1");
    const read = await readings(page);
    await buildings(page).getByRole("button", { name: "Cancel" }).click();
    await expect(status(page)).toHaveText("Saved");
    await expect(floors(page)).toHaveCount(what === "made" ? 3 : 2);
    await expect(floors(page).filter({ hasText: "Roof" })).toHaveCount(what === "made" ? 1 : 0);
    expect([await sentBy(page, changes), read.count]).toEqual([1, 1]);
  });
}

test("A floor without an answer, then Cancel, and the project cannot be read: the row stays and says to reload, no second addition is sent, and it goes once the project is read (E01-REQ-55)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "closedunread", []);
  const repeats = await heldRepeats(page);
  const lose = await heldBack(changes, () => addFloor(page, "Roof"));
  await lose(MADE);
  const read = await readings(page, { fail: true });
  await buildings(page).getByRole("button", { name: "Cancel" }).click();
  await openList(page);
  await expectList(page, "Unsaved 1", [["Roof", "Unsaved", "Floor · Building A", LINE.reload]]);
  await expect(told(page)).toHaveText(`Unsaved 1. Roof: ${LINE.reload}`);
  expect(await repeats.waits()).toEqual([2000]);
  // Another form is open: choosing the row, whose own is closed, does not put the focus into it.
  await showBuildings(page);
  await buildings(page).getByRole("button", { name: "Rename Building A" }).click();
  await expect.poll(() => read.count).toBe(2);
  await expect.poll(() => repeats.waits()).toEqual([2000, 5000]);
  if (!(await list(page).isVisible())) await openList(page);
  await rows(page).locator(".save-list-item").click();
  await expect(list(page)).toHaveCount(0);
  await expect(buildings(page).getByRole("textbox")).toBeVisible();
  await expect(statusButton(page)).toBeFocused();
  await openList(page);
  await repeats.run();
  await expect.poll(() => read.count).toBe(3);
  await expect.poll(() => repeats.waits()).toEqual([15000]);
  await expectList(page, "Unsaved 1", [["Roof", "Unsaved", "Floor · Building A", LINE.reload]]);
  read.fail = false;
  await repeats.run();
  await expectList(page, "Saved", []);
  await showBuildings(page);
  await expect(floors(page).filter({ hasText: "Roof" })).toHaveCount(1);
  expect(await sentBy(page, changes)).toBe(1);
});

test("A floor that was not made, its form closed as the person becomes a Viewer: the list of floors says that it is not saved, though another building has a floor of that name, and it is told once (E01-REQ-52, 55; INV-4)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "samename", []);
  await store(playwright, origin, project, () => ({ action: "add", item: "building", id: crypto.randomUUID(), name: "Annexe", floor: { id: crypto.randomUUID(), name: "Ground floor" } }));
  await page.reload();
  // The page is another one, which would give its requests up as before.
  await holdTimeouts(page);
  await showBuildings(page);
  await buildings(page).getByRole("button", { name: "Manage" }).click();
  await buildings(page).getByRole("button", { name: "Add floor" }).last().click();
  await buildings(page).getByRole("textbox").fill("Level 2");
  const lose = await heldBack(changes, () => buildings(page).getByRole("textbox").press("Enter"));
  await lose(NO_ANSWER);
  await expect(status(page)).toHaveText("Unsaved 1");
  await setRole(playwright, origin, project, member, "viewer");
  await readAgain(page, member);
  await expect(viewOnly(page)).toBeVisible();
  await expect(buildings(page).getByRole("alert")).toHaveText("Level 2 not saved: access changed");
  // Counted, as it is not saved (version 6 story 2.3), and told by the list of floors alone.
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(told(page)).toHaveText("");
  await expect(floors(page).filter({ hasText: "Level 2" })).toHaveCount(1);
  expect(await sentBy(page, changes)).toBe(1);
});

for (const what of ["ends", "asks for two-step set-up"]) {
  test(`The session ${what} with two edits unsaved, one without an answer: each says what holds it up, and both are sent and saved once the person has completed the dialog, though the project cannot be read then (E01-REQ-30, 52; INV-2, INV-4)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, member, changes, byName } = await withWalls(page, playwright, testInfo, `session${what === "ends" ? "ends" : "setup"}`, [{ name: "North" }, { name: "South" }]);
    const repeats = await heldRepeats(page);
    await loseHeight(page, changes, "North", "4");
    await chooseWall(page, "South");
    await openList(page);
    if (what === "ends") await page.context().clearCookies();
    else await requireTwoStep(playwright, origin, member.email);
    await setHeight(page, "5");
    const [dialog, open, waiting] = what === "ends"
      ? [page.getByRole("dialog", { name: "Your session has ended" }), LINE.signedOut, LINE.notSignedIn]
      : [setupDialog(page), LINE.twoStep, LINE.notSetUp];
    await expect(dialog).toBeVisible();
    await expect(status(page)).toHaveText("Unsaved 2");
    await expect(reasonsBehind(page)).toHaveText([open, waiting]);
    await repeats.run();
    expect(await sentBy(page, changes), "nothing is sent meanwhile").toBe(2);
    const read = await readings(page, { fail: true });
    if (what === "ends") await signInAgain(page, member);
    else await completeSetup(page, member.password);
    await expect(status(page)).toHaveText("Saved");
    expect(read.count).toBe(1);
    expect(await byName()).toEqual({ North: 4, South: 5 });
    expect(await versions(playwright, origin, project)).toEqual({ North: 2, South: 2 });
    expect(changes.sent.filter(({ operationId }) => operationId === changes.sent[0].operationId)).toHaveLength(2);
  });
}

test("The session ends as a save without an answer is sent again: it is said to be possibly saved and checked after signing in, and then it is Saved, changed once (E01-REQ-52, INV-2)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "sessionlost", [{ name: "North" }]);
  const repeats = await heldRepeats(page);
  await loseHeight(page, changes, "North", "4");
  await openList(page);
  await page.context().clearCookies();
  await repeats.run();
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  await expect(reasonsBehind(page)).toHaveText([LINE.signedOut]);
  await signInAgain(page, member);
  await expectList(page, "Saved", []);
  expect(await versions(playwright, origin, project)).toEqual({ North: 2 });
  expect(new Set(changes.sent.map(({ operationId }) => operationId)).size).toBe(1);
});

for (const [who, role] of [["made a Viewer", "viewer"], ["removed from the project", null]]) for (const isRead of [true, false]) {
  test(`The person is ${who} while an edit and a deletion that were made have no answer, and the project can${isRead ? "" : "not"} be read: read once, ${isRead && role ? "both are found saved" : "both are said to be possibly saved, never as not saved"}, and the deleted wall does not come back (E01-REQ-52, INV-2)`, async ({ page, playwright }, testInfo) => {
    const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, `role${role ?? "none"}${isRead}`, [{ name: "North" }, { name: "South" }]);
    const repeats = await heldRepeats(page);
    await loseHeight(page, changes, "North", "4");
    await chooseWall(page, "South");
    const lose = await heldBack(changes, () => pressIn(inspector(page), "Remove wall"));
    await lose(MADE);
    await expect(status(page)).toHaveText("Unsaved 2");
    await setRole(playwright, origin, project, member, role);
    const read = await readings(page, { fail: !isRead });
    await openList(page);
    await repeats.run();
    await expect(viewOnly(page)).toBeVisible();
    if (isRead && role) {
      await expect(status(page)).toHaveCount(0);
      await expect(markOf(page)).toHaveCount(0);
    } else {
      const line = isRead ? LINE.noMember : LINE.access;
      await expectList(page, "Unsaved 2", [["North", "Unsaved", PLACE, line], ["South (deleted)", "Unsaved", PLACE, line]]);
      expect(await list(page).textContent()).not.toMatch(/not saved:|Reload/);
      await expect(told(page)).toHaveText(`Unsaved 2. ${line}`);
      await expectAccessible(page, ".project-save-state");
    }
    await expect(walls(page)).toHaveText(["North"]);
    expect([await sentBy(page, changes), read.count, await repeats.waits()]).toEqual([3, 1, []]);
    expect(await versions(playwright, origin, project)).toEqual({ North: 2 });
  });
}

test("Another account is signed in in the browser when the project is read for an edit too old to send again: the reading settles nothing, the role stays, and nothing is sent for that account; back as the first, it is found saved (E01-REQ-53, 61)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "otheraccount", [{ name: "North" }, { name: "South" }]);
  const repeats = await heldRepeats(page);
  await loseHeight(page, changes, "North", "4");
  const late = await heldBack(changes, () => repeats.run());
  // The administrator, who has no part in this page: its store would read as "not made" or "made" all the same.
  await signInThroughApi(page.context(), origin, SECOND);
  const read = await readings(page);
  await late(refusalFor("operation_expired"));
  await openList(page);
  await expectList(page, "Unsaved 1", [["North", "Unsaved", PLACE, LINE.otherAccount]]);
  await expect(viewOnly(page)).toHaveCount(0);
  expect([await sentBy(page, changes), read.count, await repeats.waits()]).toEqual([2, 1, []]);
  await signInThroughApi(page.context(), origin, member);
  await chooseWall(page, "South");
  await setHeight(page, "5");
  await expectList(page, "Saved", []);
  expect([await sentBy(page, changes), read.count]).toEqual([3, 2]);
  expect(await versions(playwright, origin, project)).toEqual({ North: 2, South: 2 });
});

test("Too old to be sent again: a wall that was added and that someone else changed since is shown with their value, and Saved; one that was not made is sent as a new request (E01-REQ-53)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes, byName } = await withWalls(page, playwright, testInfo, "tooold", []);
  const repeats = await heldRepeats(page);
  const lose = await heldBack(changes, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
  await lose(MADE);
  await expect(status(page)).toHaveText("Unsaved 1");
  await store(playwright, origin, project, ({ items: [{ id, version }] }) => ({ action: "change", item: "obstruction", id, version, values: { height: 9 } }));
  const late = await heldBack(changes, () => repeats.run());
  await late(refusalFor("operation_expired"));
  await expect(status(page)).toHaveText("Saved");
  await chooseWall(page, "Wall 1");
  await expect(heightShown(page)).toHaveValue("9");
  // And an edit of it goes on their version.
  const never = await heldBack(changes, () => setHeight(page, "8"));
  await never(refusalFor("operation_from_future"));
  await expectState(page, "Saved", "Saved", "Wall 1");
  expect(changes.sent.slice(2).map(({ changes: [{ version, values }] }) => [version, values])).toEqual([[2, { height: 8 }], [2, { height: 8 }]]);
  expect(changes.sent[3].operationId).not.toBe(changes.sent[2].operationId);
  expect(await byName()).toEqual({ "Wall 1": 8 });
});
