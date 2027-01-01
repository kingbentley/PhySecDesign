import { expect, test } from "@playwright/test";
import { refusalFor } from "./answer-in-turn.mjs";
import { controlsOn, editingAmong, listProblems } from "./editing-controls.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, buildings, person, setUpSecondServer, showBuildings, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import { POINT, SOON, camera, openProperties, opened, placement, wall } from "./news-helpers.mjs";
import {
  changesOf, chooseWall, expectAccessible, heldBack, list, open, openList, rows, sentBy, setHeight, setRole, signInAgain, status, statusButton, walls, withoutChecks,
} from "./wall-helpers.mjs";
import { centreOf, field, fillHidden, inspector, mapStill, press, pressIn, sidebar } from "./workspace-helpers.mjs";

// The comparison of an item in conflict (version 6 story 2.5, story 2; E05-REQ-08 to 20). Against the real built Worker, a
// colleague's changes made through the server's own route. The first tests see that showing it sends nothing; those after them choose (story 3).

test.describe.configure({ timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

/** A folder outside the repository that the screenshots are put in, to be looked at; without it none are taken. */
const SHOTS = process.env.SITE_SURVEY_SHOTS;
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

const panel = (page) => page.getByRole("dialog", { name: /^Compare: / });
const value = (page, name) => panel(page).getByRole("group", { name, exact: true });
const side = (page, name, which) => value(page, name).getByRole("group", { name: which, exact: true }).locator(".compare-value");
const markers = (page) => page.locator(".physec-device-marker");
const other = (page) => panel(page).locator(".compare-other");
const WHO = new RegExp(`^Last changed by ${SECOND.name}, \\d{1,2} \\w+ \\d{4}, \\d{2}:\\d{2}\\.$`);
const sizes = { 1280: { width: 1280, height: 800 }, 375: { width: 375, height: 812 }, zoomed: { width: 640, height: 400 } };

/** Moves the focus by Tab until it is on `target`: a person at the keyboard. WebKit's Tab passes buttons over. */
async function tabTo(page, target) {
  if (page.context().browser().browserType().name() !== "chromium") return target.focus();
  for (let turn = 0; turn < 80; turn += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("Tab does not reach it");
}

/** Nothing in the panel is wider than it, and it is not wider than the screen (E05-REQ-19). */
async function expectWithinWidth(page) {
  const wide = await panel(page).evaluate((element) => {
    const backdrop = element.parentElement;
    const edge = element.getBoundingClientRect();
    const out = [...element.querySelectorAll("*")].filter((each) => {
      if (each.closest("svg") && each.tagName !== "svg") return false;
      const box = each.getBoundingClientRect();
      return box.width > 1 && (box.right > edge.right + 0.5 || box.left < edge.left - 0.5 || each.scrollWidth > each.clientWidth + 1 && getComputedStyle(each).overflowX !== "visible");
    }).map((each) => each.className);
    return { out, sideways: backdrop.scrollWidth - backdrop.clientWidth, past: edge.right - innerWidth };
  });
  expect(wide.out).toEqual([]);
  expect(wide.sideways).toBeLessThanOrEqual(0);
  expect(wide.past).toBeLessThanOrEqual(0);
  // Each saved value beside the person's own, not under it.
  for (const sides of await panel(page).locator(".compare-sides").all()) {
    const boxes = await sides.locator(":scope > .compare-side").evaluateAll((all) => all.map((each) => { const { x, y } = each.getBoundingClientRect(); return { x, y }; }));
    if (boxes.length === 2) expect([boxes[1].y === boxes[0].y, boxes[1].x > boxes[0].x]).toEqual([true, true]);
  }
}

for (const width of [1280, 375]) {
  test(`A camera moved by a colleague and renamed offline, ${width} wide: Conflict, and Compare by the keyboard has the name under Saved and Yours and the position under Also changed, with who and when (story 2's Verify; E05-REQ-08, 09, 12 to 14, 18)`, async ({ page, context, playwright }, testInfo) => {
    const { other: colleague, ids, changes } = await opened(page, playwright, testInfo, `verify${width}`, "conflict");
    await page.setViewportSize(sizes[width]);
    await press(markers(page).nth(0));
    await openProperties(page);
    await expect(field(inspector(page), "Device name")).toHaveValue("Gate");
    await context.setOffline(true);
    await fillHidden(field(inspector(page), "Device name"), "My gate");
    await colleague.change("device", ids.c1, { lat: POINT(3).lat + 0.0002 });
    await context.setOffline(false);
    await expect(status(page)).toHaveText("Conflict 1", SOON);
    const sent = await sentBy(page, changes);
    await expect(inspector(page).locator(".save-state")).toHaveText(["Conflict"]);
    await expect(inspector(page).locator(".save-reason")).toHaveText([`not saved: ${SECOND.name} changed this.`]);

    await statusButton(page).focus();
    await page.keyboard.press("Enter");
    const compare = list(page).getByRole("button", { name: "Compare", exact: true });
    await tabTo(page, compare);
    await page.keyboard.press("Enter");
    await expect(panel(page).getByRole("heading", { level: 2 })).toBeFocused();
    await expect(panel(page).locator(".compare-who")).toHaveText(WHO);
    await expect(side(page, "The name", "Saved")).toHaveText(["Gate"]);
    await expect(side(page, "The name", "Yours")).toHaveText(["My gate"]);
    await expect(value(page, "The name").getByText("The saved value is as it was when you made your edit.")).toBeVisible();
    await expect(other(page).getByRole("heading", { level: 3 })).toHaveText("Also changed, and kept as saved");
    await expect(other(page).getByRole("group", { name: "The position", exact: true })).toBeVisible();
    await expect(side(page, "The position", "Saved")).toHaveText([`${POINT(3).lat + 0.0002}, ${POINT(3).lng}`]);
    await expect(value(page, "The position").getByRole("group", { name: "Yours" })).toHaveCount(0);
    await expectWithinWidth(page);
    await expectAccessible(page, ".compare-backdrop");
    await expectSharedClasses(page, { within: ".compare-backdrop" });
    await shot(page, `camera-${width}`);

    // Read and closed with the keyboard; the focus goes back to where it was opened from, and the item stays in Conflict.
    await tabTo(page, panel(page).getByRole("button", { name: "Close", exact: true }));
    await page.keyboard.press("Enter");
    await expect(panel(page)).toHaveCount(0);
    await expect(compare).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(compare).toBeFocused();
    await expect(status(page)).toHaveText("Conflict 1");
    expect(await sentBy(page, changes), "nothing is sent by the comparison").toBe(sent);
    await colleague.dispose();
  });

  test(`One item in Conflict, one Unsaved and one Saving, ${width} wide: three rows with their marks; when someone saves just the person's values the comparison closes and says so (E05-REQ-09, 10)`, async ({ page, playwright }, testInfo) => {
    const { other: colleague, ids, changes } = await opened(page, playwright, testInfo, `three${width}`, "conflict");
    await page.setViewportSize(sizes[width]);
    const news = await withoutChecks(page);
    await chooseWall(page, "North");
    const refuseNorth = await heldBack(changes, () => setHeight(page, "4"));
    await colleague.change("obstruction", ids.north, { height: 7 });
    await refuseNorth();
    await chooseWall(page, "South");
    const refuseSouth = await heldBack(changes, () => setHeight(page, "2"));
    await refuseSouth(refusalFor("invalid_input", { field: "changes.0.values.height" }));
    await press(markers(page).nth(0));
    await openProperties(page);
    await heldBack(changes, () => fillHidden(field(inspector(page), "Device name"), "Held"));
    await news();
    await expect(status(page)).toHaveText("Conflict 1", SOON);
    await openList(page);
    await expect(rows(page).locator(".save-state")).toHaveText(["Conflict", "Unsaved", "Saving"]);
    await expect(rows(page).getByRole("button", { name: "Copy", exact: true })).toHaveCount(2);
    await expect(rows(page).nth(0).getByRole("button", { name: "Compare" })).toBeVisible();
    await expect(rows(page).getByRole("button", { name: "Compare" })).toHaveCount(1);
    await expect(rows(page).nth(0).locator(".save-reason")).toHaveText([`not saved: ${SECOND.name} changed this.`]);
    await expectAccessible(page, ".project-save-state");
    await shot(page, `list-${width}`);

    await press(rows(page).nth(0).getByRole("button", { name: "Compare" }));
    await expect(side(page, "The height", "Saved")).toHaveText(["7 m"]);
    await expect(side(page, "The height", "Yours")).toHaveText(["4 m"]);
    // Changed once more while it is open: shown, and told once.
    await colleague.change("obstruction", ids.north, { height: 8 });
    await expect(side(page, "The height", "Saved")).toHaveText(["8 m"], SOON);
    await expect(panel(page).locator(".compare-news")).toHaveText(`${SECOND.name} changed this again. Look at the marked values once more.`);
    await expect(value(page, "The height").getByText("Changed on both sides.")).toBeVisible();
    await shot(page, `changed-again-${width}`);
    // Someone saves just the person's values: the conflict is over.
    await colleague.change("obstruction", ids.north, { height: 4 });
    await expect(panel(page)).toHaveCount(0, SOON);
    await expect(page.locator(".toast")).toContainText("This is saved now: the same values were saved by someone else.");
    await expect(status(page)).toHaveText("Unsaved 1");
    // Its button is gone with the conflict: the focus is on the save status, or the row that took its place in the list.
    await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest(".project-save-state")))).toBe(true);
    await colleague.dispose();
  });
}

test("Compare from a wall's properties, a building's and a floor's name with Rename, the retention and a device in the Capacity window (E05-REQ-11)", async ({ page, playwright }, testInfo) => {
  const { other: colleague, ids, project } = await opened(page, playwright, testInfo, "places", "conflict");
  await colleague.send({ action: "add", item: "capacity", id: project.id, values: { retentionDays: 30 } });
  await expect.poll(async () => (await colleague.read()).items.some(({ item }) => item === "capacity")).toBe(true);
  await page.reload();
  await expect(status(page)).toHaveText("Saved");
  const news = await withoutChecks(page);
  const held = await changesOf(page);
  const conflicted = async (edit, theirs) => {
    const refuse = await heldBack(held, edit);
    await theirs();
    await refuse();
  };
  await chooseWall(page, "North");
  await conflicted(() => setHeight(page, "4"), () => colleague.change("obstruction", ids.north, { height: 7 }));
  await showBuildings(page);
  await pressIn(buildings(page), "Manage");
  const rename = async (button, name) => {
    await pressIn(buildings(page), button);
    await buildings(page).locator(".floor-inline-form input").fill(name);
    await buildings(page).locator(".floor-inline-form input").press("Enter");
  };
  const theirName = (item, id, name) => colleague.send((now) => ({ action: "rename", item, id, version: (item === "floor" ? now.floors : now.buildings)[0].version, name }));
  await conflicted(() => rename("Rename Building A", "My building"), () => theirName("building", ids.building, "Their building"));
  await conflicted(() => rename("Rename floor Ground floor", "My floor"), () => theirName("floor", ids.floor, "Their floor"));
  await pressIn(page.locator(".workflow-nav"), "Capacity");
  const capacity = page.locator("dialog.modal[open]");
  await conflicted(() => fillHidden(field(capacity, "Retention days"), "45"), () => colleague.change("capacity", project.id, { retentionDays: 60 }));
  await conflicted(() => fillHidden(field(capacity, "Gate PoE allocation").or(capacity.getByRole("spinbutton", { name: /PoE allocation$/ })).first(), "9"), () => colleague.change("device", ids.c1, { poeWatts: 12 }));
  await news();
  await expect(status(page)).toHaveText("Conflict 5", SOON);

  // In the Capacity window, over it, and back to it.
  const inWindow = capacity.getByRole("button", { name: "Compare", exact: true });
  await expect(inWindow).toHaveCount(2);
  for (const [at, name, saved, mine] of [[0, "The retention", "60 days", "45 days"], [1, "The PoE allocation", "12 W", "9 W"]]) {
    await inWindow.nth(at).click();
    await expect(side(page, name, "Saved")).toHaveText([saved]);
    await expect(side(page, name, "Yours")).toHaveText([mine]);
    await shot(page, `capacity-${at}`);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(capacity).toBeVisible();
    await expect(inWindow.nth(at)).toBeFocused();
  }
  await pressIn(capacity, "Close dialog");

  const sent = await sentBy(page, held);
  await chooseWall(page, "North");
  await openProperties(page);
  await inspector(page).getByRole("button", { name: "Compare", exact: true }).click();
  await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText("Compare: North");
  await expect(side(page, "The height", "Saved")).toHaveText(["7 m"]);
  await panel(page).getByRole("button", { name: "Close the comparison" }).click();
  await expect(inspector(page).getByRole("button", { name: "Compare", exact: true })).toBeFocused();

  await showBuildings(page);
  await expect(buildings(page).getByRole("button", { name: "Compare", exact: true })).toHaveCount(2);
  await shot(page, "floor-list");
  for (const [rename, saved, mine] of [["Rename My building", "Their building", "My building"], ["Rename floor My floor", "Their floor", "My floor"]]) {
    if (await buildings(page).getByRole("button", { name: "Manage" }).count()) await pressIn(buildings(page), "Manage");
    const button = buildings(page).getByRole("button", { name: rename, exact: true });
    await button.click();
    await expect(buildings(page).locator(".floor-inline-form")).toHaveCount(0);
    await expect(side(page, "The name", "Saved")).toHaveText([saved]);
    await expect(side(page, "The name", "Yours")).toHaveText([mine]);
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
  }
  await buildings(page).getByRole("button", { name: "Compare", exact: true }).first().click();
  await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText("Compare: My building");
  await page.keyboard.press("Escape");
  expect(await sentBy(page, held), "nothing is sent by the comparisons").toBe(sent);
  await colleague.dispose();
});

test("Opened after a refusal and before the check: the saved version is being loaded, then both sides, told once; a Viewer is told someone else; a deleted item shows the person's values alone (E05-REQ-13, 17)", async ({ page, playwright }, testInfo) => {
  const { other: colleague, ids, origin, project, member, changes } = await opened(page, playwright, testInfo, "waits", "conflict");
  const news = await withoutChecks(page);
  await chooseWall(page, "North");
  const refuse = await heldBack(changes, () => setHeight(page, "4"));
  await colleague.change("obstruction", ids.north, { height: 7 });
  await refuse();
  await chooseWall(page, "South");
  const refuseSouth = await heldBack(changes, () => setHeight(page, "2"));
  await colleague.remove("obstruction", ids.south);
  await refuseSouth();
  await chooseWall(page, "North");
  await inspector(page).getByRole("button", { name: "Compare", exact: true }).click();
  await expect(panel(page).locator(".compare-waiting")).toHaveText("The saved version is being loaded.");
  await expect(panel(page).locator(".compare-row, .compare-who")).toHaveCount(0);
  await shot(page, "waiting");
  await page.evaluate(() => {
    window.said = [];
    new MutationObserver((records) => {
      for (const { addedNodes } of records) for (const node of addedNodes) if (node.textContent && node.parentElement?.closest("[aria-live], [role=status]")) window.said.push(node.textContent);
    }).observe(document.body, { childList: true, subtree: true });
  });
  await setRole(playwright, origin, project, member, "viewer");
  await news();
  await expect(side(page, "The height", "Saved")).toHaveText(["7 m"], SOON);
  await expect(panel(page).locator(".compare-who")).toHaveText(/^Last changed by someone else, /);
  await expect(panel(page).locator(".compare-news")).toHaveText(/^The saved version is loaded\. Last changed by someone else, /);
  await expect(side(page, "The height", "Yours")).toHaveText(["4 m"]);
  expect((await page.evaluate(() => window.said)).filter((line) => line.startsWith("The saved version is loaded"))).toHaveLength(1);
  await shot(page, "viewer");
  await page.keyboard.press("Escape");

  await openList(page);
  // A Viewer's page: every "Compare" on it is one that stays for a Viewer (editing-controls.mjs).
  const compares = (await controlsOn(page)).filter((control) => control.endsWith("/ Compare"));
  expect(compares).toContain("header / button / Compare");
  expect(compares).toContain("inspector / button / Compare");
  expect([listProblems(compares), editingAmong(compares)]).toEqual([[], []]);
  await press(rows(page).filter({ hasText: "South" }).getByRole("button", { name: "Compare" }));
  await expect(panel(page).locator(".compare-who")).toHaveText(/^Deleted by someone else, /);
  await expect(panel(page).locator(".compare-summary")).toHaveText("Your values are not in the project.");
  await expect(panel(page).getByRole("group", { name: "Saved", exact: true })).toHaveCount(0);
  await expect(side(page, "The height", "Yours")).toHaveText(["2 m"]);
  await shot(page, "deleted");
  await page.keyboard.press("Escape");

  // The session ends and the same person signs in again: the comparison is still there. Another account: it is gone.
  await press(rows(page).filter({ hasText: "North" }).getByRole("button", { name: "Compare" }));
  await page.context().clearCookies();
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible(SOON);
  await signInAgain(page, member);
  await expect(side(page, "The height", "Saved")).toHaveText(["7 m"]);
  const another = await person(playwright, origin, { email: emailFor("waitsother", testInfo, "conflict"), name: "Another Other", projects: [{ projectId: project.id, role: "editor" }] });
  // The checks are held off until the other account is signed in: one in between would find the session ended.
  const resume = await withoutChecks(page);
  // The browser keeps nothing more: the page cannot put the edits by and load itself again, so that it stays, covered,
  // with the comparison still open in it and its list withheld.
  await page.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key, text) {
      if (String(key).startsWith("site-survey-design:unsaved:")) throw new DOMException("made up: full", "QuotaExceededError");
      return real.call(this, key, text);
    };
  });
  await page.context().clearCookies();
  await signInThroughApi(page.context(), origin, another);
  await resume();
  await expect(page.getByText("This page still holds edits of the account that was signed in here before.")).toBeVisible(SOON);
  await expect(page.locator(".compare-panel")).toHaveCount(0);
  await expect(page.getByText("Compare: North")).toHaveCount(0);
  await colleague.dispose();
});

/** A long text with line breaks, and words with no space. */
const LONG = `${"A long line about the ladder. ".repeat(60)}\n\n${"Unbroken".repeat(150)}\n${"Second part. ".repeat(80)}`.slice(0, 3996).trim() + " end";
/** A ring of `n` corners. */
const ring = (n, more = 0) => Array.from({ length: n }, (_, at) => ({ lat: 41.8899 + 0.0002 * Math.sin((2 * Math.PI * at) / n) + (at === 3 ? more : 0), lng: -87.6366 + 0.0003 * Math.cos((2 * Math.PI * at) / n) }));

test("The longest texts and names, an outline of 100 corners and a drawing: saved beside own at 1280, 375 and 1280 at 200%, nothing wider than the screen (E05-REQ-16, 19)", async ({ page, playwright }, testInfo) => {
  const { other: colleague, ids } = await opened(page, playwright, testInfo, "long", "conflict");
  const [note, zone, ringed] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  await colleague.send(
    { action: "add", item: "obstruction", id: ringed, floorId: ids.floor, values: { type: "obstacle", name: "Ring", points: ring(100), height: 3, blocksViews: true } },
    { action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder", notes: "", measurements: [], anchor: { kind: "point", ...POINT(2) } } },
    { action: "add", item: "zone", id: zone, floorId: ids.floor, values: { name: "Yard", type: "other", targetLevel: null, targetPercent: 90, points: ring(100) } },
    { action: "add", item: "placement", id: ids.floor, floorId: ids.floor, values: placement({ name: "Plan" }) },
  );
  await page.reload();
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Ladder"], SOON);
  const news = await withoutChecks(page);
  const held = await changesOf(page);
  const conflicted = async (edit, theirs) => {
    const refuse = await heldBack(held, edit);
    await theirs();
    await refuse();
  };
  await press(sidebar(page).locator(".survey-note-list button", { hasText: "Ladder" }));
  await openProperties(page);
  await fillHidden(field(inspector(page), "Survey title"), "N".repeat(100));
  await fillHidden(field(inspector(page), "Installation notes"), LONG);
  await conflicted(() => pressIn(inspector(page), "Save survey note"), () => colleague.change("note", note, { title: "Their title ".repeat(8).trim(), notes: "" }));
  await press(sidebar(page).locator(".zone-sidebar-list button", { hasText: "Yard" }));
  await conflicted(() => fillHidden(field(inspector(page), "Zone name"), "Zed".repeat(26)), () => colleague.change("zone", zone, { name: "Their yard", points: ring(100, 0.0000126) }));
  await chooseWall(page, "Ring");
  await openProperties(page);
  await pressIn(inspector(page), "Edit shape");
  await pressIn(inspector(page), "Undo last point");
  await conflicted(() => pressIn(inspector(page), "Save obstruction"), () => colleague.change("obstruction", ringed, { points: ring(100, 0.0000126) }));
  await press(page.locator(".brand"));
  await conflicted(() => fillHidden(field(inspector(page), "Width").or(field(inspector(page), "Rotation")).first(), "33"), () => colleague.change("placement", ids.floor, { rotation: 25, name: "Their plan" }));
  await news();
  await expect(status(page)).toHaveText("Conflict 4", SOON);
  const sent = await sentBy(page, held);
  for (const [at, what] of ["note", "zone", "outline", "drawing"].entries()) {
    for (const [name, size] of Object.entries(sizes)) {
      await page.setViewportSize(size);
      await openList(page);
      await press(rows(page).nth(at).getByRole("button", { name: "Compare" }));
      await expect(panel(page).locator(".compare-row").first()).toBeVisible();
      await expectWithinWidth(page);
      await shot(page, `${what}-${name}`);
      if (what === "note") {
        expect(await side(page, "The installation notes", "Yours").textContent(), "whole").toBe(LONG);
        await expect(side(page, "The installation notes", "Saved")).toHaveText(["left empty"]);
        await panel(page).evaluate((element) => element.parentElement.scrollTo(0, 1e6));
        await shot(page, `${what}-${name}-end`);
      } else if (what === "zone") {
        // Only the colleague redrew it: measures under Saved alone.
        await expect(other(page).getByRole("group", { name: "The outline" })).toContainText("100 points");
        await expect(panel(page).locator(".compare-sketch")).toHaveCount(0);
      } else {
        if (what === "outline") await expect(value(page, "The outline")).toContainText("apart from the saved one.");
        const sketch = panel(page).locator(".compare-sketch");
        await sketch.scrollIntoViewIfNeeded();
        await expect(sketch.locator("figcaption")).toContainText("Saved: full line");
        await expect(sketch.locator("figcaption")).toContainText("Yours: broken line");
        await shot(page, `${what}-${name}-sketch`);
      }
      await page.keyboard.press("Escape");
      await press(page.locator(".project-save-state .save-list-close"));
    }
    await page.setViewportSize(sizes[1280]);
  }
  expect(await sentBy(page, held)).toBe(sent);
  await colleague.dispose();
});

// A person chooses (version 6 story 2.5, story 3; E05-REQ-21 to 35).

const radio = (page, name, which) => value(page, name).getByRole("radio", { name: which, exact: true });
const press2 = (page, name) => press(panel(page).getByRole("button", { name, exact: true }));
const stored = async (colleague, id) => (await colleague.read()).items.find((item) => item.id === id)?.values;
const toast = (page) => page.locator(".toast");
const onStatus = (page) => page.evaluate(() => Boolean(document.activeElement?.closest(".save-status")));

for (const width of [1280, 375]) {
  test(`A camera whose height both changed, ${width} wide, by the keyboard: a press with a choice missing says so; Yours for the name and Saved for the height are saved, and the position stays the colleague's; changed again while open, the choice goes and nothing is written over (E05-REQ-21 to 24, 26, 27, 35; the story's Verify)`, async ({ page, context, playwright }, testInfo) => {
    const { other: colleague, ids, changes } = await opened(page, playwright, testInfo, `choose${width}`, "conflict");
    await page.setViewportSize(sizes[width]);
    await press(markers(page).nth(0));
    await openProperties(page);
    const clash = async (name, mine, theirs, moved) => {
      await context.setOffline(true);
      await fillHidden(field(inspector(page), "Device name"), name);
      await fillHidden(field(inspector(page), "Mounting height"), mine);
      await colleague.change("device", ids.c1, { height: theirs, lat: moved });
      await context.setOffline(false);
      await expect(status(page)).toHaveText("Conflict 1", SOON);
    };
    await clash("My gate", "4", 5, POINT(6).lat);
    const sent = await sentBy(page, changes);
    await statusButton(page).focus();
    await page.keyboard.press("Enter");
    const compare = list(page).getByRole("button", { name: "Compare", exact: true });
    await tabTo(page, compare);
    await page.keyboard.press("Enter");
    await expect(radio(page, "The name", "Yours")).toBeChecked();
    await expect(value(page, "The mounting height").getByRole("radio", { checked: true })).toHaveCount(0);
    await shot(page, `choices-${width}`);

    const use = panel(page).getByRole("button", { name: "Use these choices" });
    await tabTo(page, use);
    await page.keyboard.press("Enter");
    await expect(panel(page).locator(".compare-refused")).toHaveText("Choose “Saved” or “Yours” for each value first.");
    await expect(radio(page, "The mounting height", "Saved")).toBeFocused();
    expect(await sentBy(page, changes)).toBe(sent);
    await shot(page, `missing-${width}`);
    await expectWithinWidth(page);
    await expectAccessible(page, ".compare-backdrop");
    await expectSharedClasses(page, { within: ".compare-backdrop" });
    await page.keyboard.press("Space");
    await expect(radio(page, "The mounting height", "Saved")).toBeChecked();
    await expect(panel(page).locator(".compare-refused")).toHaveText("");
    await tabTo(page, use);
    await page.keyboard.press("Enter");
    await expect(panel(page)).toHaveCount(0);
    await expect(toast(page)).toContainText(": your choices are being saved.");
    await expect.poll(() => onStatus(page)).toBe(true);
    await expect(status(page)).toHaveText("Saved", SOON);
    await expect(field(inspector(page), "Device name")).toHaveValue("My gate");
    await expect(field(inspector(page), "Mounting height")).toHaveValue("5");
    expect(await stored(colleague, ids.c1)).toMatchObject({ name: { value: "My gate" }, height: 5, lat: POINT(6).lat });

    // Again, and the colleague changes the height while the comparison is open.
    await clash("Mine again", "6", 7, POINT(7).lat);
    await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
    await radio(page, "The mounting height", "Yours").check();
    const before = await sentBy(page, changes);
    await colleague.change("device", ids.c1, { height: 8 });
    await expect(side(page, "The mounting height", "Saved")).toHaveText(["8 m"], SOON);
    await expect(value(page, "The mounting height").getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(value(page, "The mounting height").locator(".compare-again")).toHaveText("Changed again: choose once more.");
    await expect(radio(page, "The name", "Yours")).toBeChecked();
    await expect(panel(page).locator(".compare-news")).toHaveText(`${SECOND.name} changed this again. Look at the marked values once more.`);
    await shot(page, `changed-while-open-${width}`);
    await press2(page, "Use these choices");
    await expect(panel(page).locator(".compare-refused")).toHaveText("Choose “Saved” or “Yours” for each value first.");
    expect(await sentBy(page, changes)).toBe(before);
    expect(await stored(colleague, ids.c1)).toMatchObject({ name: { value: "My gate" }, height: 8 });

    // Changed once more after the press and before the store has the change: refused, and a new comparison (E05-REQ-28).
    const resume = await withoutChecks(page);
    await radio(page, "The mounting height", "Yours").check();
    const release = await heldBack(changes, () => press2(page, "Use these choices"));
    await colleague.change("device", ids.c1, { height: 9 });
    await release();
    await resume();
    await expect(status(page)).toHaveText("Conflict 1", SOON);
    expect(await stored(colleague, ids.c1)).toMatchObject({ name: { value: "My gate" }, height: 9 });
    await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
    await expect(side(page, "The mounting height", "Saved")).toHaveText(["9 m"], SOON);
    await expect(side(page, "The mounting height", "Yours")).toHaveText(["6 m"]);
    await expect(side(page, "The name", "Yours")).toHaveText(["Mine again"]);
    await colleague.dispose();
  });
}

for (const width of [1280, 375]) {
  test(`Two items edited without a connection, one of them changed meanwhile by someone else, ${width} wide: the connection comes back, one is saved and one reads Conflict with their value in the store, and Yours ends it (E05-REQ-41)`, async ({ page, context, playwright }, testInfo) => {
    const { other: colleague, ids } = await opened(page, playwright, testInfo, `offline${width}`, "conflict");
    await page.setViewportSize(sizes[width]);
    await context.setOffline(true);
    await press(markers(page).nth(0));
    await openProperties(page);
    await fillHidden(field(inspector(page), "Device name"), "My gate");
    await chooseWall(page, "North");
    await setHeight(page, "4");
    await colleague.change("obstruction", ids.north, { height: 7 });
    await context.setOffline(false);
    await expect(status(page)).toHaveText("Conflict 1", SOON);
    await expect.poll(async () => (await stored(colleague, ids.c1)).name.value).toBe("My gate");
    expect((await stored(colleague, ids.north)).height).toBe(7);
    await openList(page);
    await expect(rows(page)).toHaveCount(1);
    await shot(page, `offline-${width}`);
    await press(rows(page).getByRole("button", { name: "Compare", exact: true }));
    await radio(page, "The height", "Yours").check();
    await press2(page, "Use these choices");
    await expect(status(page)).toHaveText("Saved", SOON);
    expect((await stored(colleague, ids.north)).height).toBe(4);
    await colleague.dispose();
  });
}

test("Two people move two cameras at the same time, ten times: both are saved each time and neither sees a conflict (E05-REQ-42)", async ({ page, browser, playwright }, testInfo) => {
  const { origin, project, other: colleague, ids } = await opened(page, playwright, testInfo, "two", "conflict");
  const second = await person(playwright, origin, { email: emailFor("twomove", testInfo, "conflict"), name: "Second designer", projects: [{ projectId: project.id, role: "editor" }] });
  // Both wide, also in a project of a phone's size.
  await page.setViewportSize(sizes[1280]);
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: sizes[1280] });
  await stayLocal(context);
  await signInThroughApi(context, origin, second);
  const there = await context.newPage();
  await open(there, origin, project);
  await expect(markers(there)).toHaveCount(2, SOON);
  /** Takes the marker up and moves it, and answers how to set it down. */
  const held = async (on, marker, by) => {
    // News of the other's move draws the markers anew.
    await mapStill(on);
    const [x, y] = await centreOf(markers(on).nth(marker));
    await on.mouse.move(x, y);
    await on.mouse.down();
    await on.mouse.move(x + by, y + by, { steps: 4 });
    return () => on.mouse.up();
  };
  /** From the first camera to the second, on the screen of `on`. */
  const apart = async (on) => {
    await mapStill(on);
    const [one, two] = [await centreOf(markers(on).nth(0)), await centreOf(markers(on).nth(1))];
    return [two[0] - one[0], two[1] - one[1]];
  };
  const places = async () => [await stored(colleague, ids.c1), await stored(colleague, ids.c2)].map(({ lat, lng }) => `${lat} ${lng}`);
  for (let turn = 0; turn < 10; turn += 1) {
    const before = await places();
    const by = turn % 2 ? -18 : 18;
    const drop = [await held(page, 0, by), await held(there, 1, by)];
    await Promise.all(drop.map((each) => each()));
    await expect.poll(async () => (await places()).map((place, at) => place !== before[at]), SOON).toEqual([true, true]);
    for (const each of [page, there]) await expect(status(each)).toHaveText("Saved", SOON);
    // Each page has the other's move too: the two cameras lie to each other as they do on the other page, however each
    // map is panned. Asked each time, as the moves go to and fro.
    await expect.poll(async () => {
      const [here, over] = [await apart(page), await apart(there)];
      return Math.max(Math.abs(here[0] - over[0]), Math.abs(here[1] - over[1]));
    }, SOON).toBeLessThan(3);
  }
  await context.close();
  await colleague.dispose();
});

test("A wall, a note and a drawing's place: one value as one's own and one as saved; values that were set back are ended by Show what is saved; a name that is taken by then stays Unsaved (E05-REQ-23 to 25, 29)", async ({ page, playwright }, testInfo) => {
  const { other: colleague, ids, project, changes } = await opened(page, playwright, testInfo, "kinds", "conflict");
  const note = crypto.randomUUID();
  await colleague.send(
    { action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder", notes: "", measurements: [], anchor: { kind: "point", ...POINT(2) } } },
    { action: "add", item: "placement", id: ids.floor, floorId: ids.floor, values: placement({ name: "Plan" }) },
  );
  await page.reload();
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Ladder"], SOON);
  const held = await changesOf(page);
  const news = await withoutChecks(page);
  const conflicted = async (edit, theirs) => {
    const refuse = await heldBack(held, edit);
    await theirs();
    await refuse();
  };
  await chooseWall(page, "North");
  await conflicted(async () => {
    await setHeight(page, "4");
  }, () => colleague.change("obstruction", ids.north, { height: 7, name: "Their north" }));
  await press(sidebar(page).locator(".survey-note-list button", { hasText: "Ladder" }));
  await openProperties(page);
  await fillHidden(field(inspector(page), "Survey title"), "My ladder");
  await fillHidden(field(inspector(page), "Installation notes"), "Mine");
  await conflicted(() => pressIn(inspector(page), "Save survey note"), () => colleague.change("note", note, { title: "Their ladder", notes: "Theirs" }));
  await press(page.locator(".brand"));
  await conflicted(() => fillHidden(field(inspector(page), "Rotation"), "33"), () => colleague.change("placement", ids.floor, { rotation: 25, opacity: 0.3 }));
  await showBuildings(page);
  await pressIn(buildings(page), "Manage");
  await pressIn(buildings(page), "Rename Building A");
  await buildings(page).locator(".floor-inline-form input").fill("Mine");
  await conflicted(() => buildings(page).locator(".floor-inline-form input").press("Enter"), () => colleague.send((now) => ({ action: "rename", item: "building", id: ids.building, version: now.buildings[0].version, name: "Theirs" })));
  await news();
  await expect(status(page)).toHaveText("Conflict 4", SOON);

  const compare = async (name) => {
    // The list stays open behind the comparison that was opened from it.
    if (!(await list(page).isVisible())) await openList(page);
    await press(rows(page).filter({ hasText: name }).getByRole("button", { name: "Compare" }));
  };
  // The wall: the height as one's own; the name only the colleague changed.
  // Each is listed by the name that the page has, which is the person's.
  await compare("North");
  await expect(other(page).getByRole("group", { name: "The name", exact: true })).toBeVisible();
  await expect(other(page).getByRole("radio")).toHaveCount(0);
  await radio(page, "The height", "Yours").check();
  await press2(page, "Use these choices");
  await expect.poll(() => stored(colleague, ids.north)).toMatchObject({ height: 4, name: { value: "Their north" } });
  // The note: their title, my text.
  await compare("My ladder");
  await radio(page, "The title", "Saved").check();
  await radio(page, "The installation notes", "Yours").check();
  await press2(page, "Use these choices");
  await expect.poll(() => stored(colleague, note)).toMatchObject({ title: { value: "Their ladder" }, notes: { value: "Mine" } });
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Their ladder"]);
  // The drawing's place: my rotation, which is part of one value with its file and place.
  await compare("Drawing");
  await radio(page, "The drawing’s file and place", "Yours").check();
  await press2(page, "Use these choices");
  await expect.poll(() => stored(colleague, ids.floor)).toMatchObject({ rotation: 33, opacity: 0.3 });
  await expect(status(page)).toHaveText("Conflict 1", SOON);

  // The name: taken by another building by the time it is chosen.
  await colleague.send({ action: "add", item: "building", id: crypto.randomUUID(), name: "Mine", floor: { id: crypto.randomUUID(), name: "Ground floor" } });
  await compare("Mine");
  await radio(page, "The name", "Yours").check();
  await press2(page, "Use these choices");
  await expect(status(page)).toHaveText("Unsaved 1", SOON);
  await expect(rows(page).locator(".save-reason")).toHaveText(["not saved: another building already uses this name."]);
  expect((await colleague.read()).buildings.find(({ id }) => id === ids.building).name.value).toBe("Theirs");
  await press(page.locator(".project-save-state .save-list-close"));

  // A value that was set back after the colleague's change: nothing of one's own is left.
  const again = await withoutChecks(page);
  await chooseWall(page, "South");
  await conflicted(() => setHeight(page, "5"), () => colleague.change("obstruction", ids.south, { height: 7 }));
  await setHeight(page, "3");
  await again();
  await expect(status(page)).toHaveText("Conflict 1", SOON);
  const sent = await sentBy(page, held);
  await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
  await expect(panel(page).locator(".compare-summary")).toHaveText("You have no other value here than what is saved.");
  await press2(page, "Show what is saved");
  await expect(panel(page)).toHaveCount(0);
  await expect(toast(page)).toContainText("South is shown as saved.");
  await expect(field(inspector(page), "Height above floor")).toHaveValue("7");
  expect(await sentBy(page, held)).toBe(sent);
  await colleague.dispose();
});

test("Deleted by someone else: let go, or added again as a new item that is selected; deleted by the person: kept, deleted, or deleted as it changes once more (E05-REQ-30, 31, 35)", async ({ page, playwright }, testInfo) => {
  const { other: colleague, ids, changes } = await opened(page, playwright, testInfo, "deleted", "conflict");
  const wallId = async (name) => (await colleague.read()).items.find((item) => item.values.name.value === name)?.id;
  const draw = async (name) => {
    const id = crypto.randomUUID();
    await colleague.send({ action: "add", item: "obstruction", id, floorId: ids.floor, values: wall(name, 3) });
    await expect(walls(page).filter({ hasText: name })).toHaveCount(1, SOON);
    return id;
  };
  const east = await draw("East");
  /** The person sets the height to 4 while the colleague deletes the wall. */
  const deletedByThem = async (name, id) => {
    const resume = await withoutChecks(page);
    await chooseWall(page, name);
    const release = await heldBack(changes, () => setHeight(page, "4"));
    await colleague.remove("obstruction", id);
    await release();
    await resume();
    await expect(status(page)).toHaveText("Conflict 1", SOON);
    await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
    await expect(panel(page).locator(".compare-who")).toHaveText(new RegExp(`^Deleted by ${SECOND.name}, `), SOON);
  };
  await deletedByThem("East", east);
  await shot(page, "deleted-by-other");
  await expectAccessible(page, ".compare-backdrop");
  await press2(page, "Let it go");
  await expect(toast(page)).toContainText("East was let go.");
  await expect(walls(page)).toHaveText(["North", "South"]);
  await expect(status(page)).toHaveText("Saved");

  const west = await draw("West");
  await deletedByThem("West", west);
  await press2(page, "Add it again as a new item");
  await expect(toast(page)).toContainText("West was added again.");
  await expect(status(page)).toHaveText("Saved", SOON);
  await expect(walls(page)).toHaveText(["North", "South", "West"]);
  await expect(inspector(page).getByRole("heading", { level: 1 })).toContainText("West");
  await expect(field(inspector(page), "Height above floor")).toHaveValue("4");
  expect(await wallId("West")).not.toBe(west);
  expect(await stored(colleague, await wallId("West"))).toMatchObject({ height: 4 });

  /** The person deletes the wall while the colleague changes it. */
  const deletedHere = async (name, id, height) => {
    const resume = await withoutChecks(page);
    await chooseWall(page, name);
    const release = await heldBack(changes, () => pressIn(inspector(page), "Remove wall"));
    await colleague.change("obstruction", id, { height });
    await release();
    await resume();
    await expect(status(page)).toHaveText("Conflict 1", SOON);
    await chooseWall(page, name);
    await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
    await expect(panel(page).locator(".compare-summary")).toHaveText("You deleted this. It was changed since.");
    await expect(other(page).getByRole("group", { name: "The height", exact: true })).toContainText(`${height} m`, SOON);
  };
  await deletedHere("North", ids.north, 7);
  await expect(other(page).getByRole("heading", { level: 3 })).toHaveText("What was changed");
  await shot(page, "deleted-by-me");
  await press2(page, "Keep it");
  await expect(status(page)).toHaveText("Saved");
  await expect(walls(page)).toHaveText(["North", "South", "West"]);
  expect(await stored(colleague, ids.north)).toMatchObject({ height: 7 });

  await deletedHere("South", ids.south, 8);
  const resume = await withoutChecks(page);
  const release = await heldBack(changes, () => press2(page, "Delete it"));
  await colleague.change("obstruction", ids.south, { height: 9 });
  await release();
  await resume();
  await expect(status(page)).toHaveText("Conflict 1", SOON);
  expect(await stored(colleague, ids.south)).toMatchObject({ height: 9 });
  await chooseWall(page, "South");
  await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
  await expect(other(page).getByRole("group", { name: "The height", exact: true })).toContainText("9 m", SOON);
  await press2(page, "Delete it");
  await expect(toast(page)).toContainText("South is being deleted.");
  await expect(walls(page)).toHaveText(["North", "West"]);
  await expect(status(page)).toHaveText("Saved", SOON);
  expect(await stored(colleague, ids.south)).toBeUndefined();

  // Both delete it while the comparison is open.
  const gone = await draw("Up");
  await deletedHere("Up", gone, 7);
  await colleague.remove("obstruction", gone);
  await expect(panel(page)).toHaveCount(0, SOON);
  await expect(toast(page)).toContainText("This is deleted now: someone else deleted it too.");
  await expect(walls(page)).toHaveText(["North", "West"]);
  await colleague.dispose();
});

test("A note's form with a change holds the press back until it is ended; the choices go with the role and are offered again; applied in the Capacity window, the focus stays in it (E05-REQ-32, 33, 35)", async ({ page, playwright }, testInfo) => {
  const { other: colleague, ids, origin, project, member } = await opened(page, playwright, testInfo, "inuse", "conflict");
  const note = crypto.randomUUID();
  await colleague.send(
    { action: "add", item: "note", id: note, floorId: ids.floor, values: { title: "Ladder", notes: "", measurements: [], anchor: { kind: "point", ...POINT(2) } } },
    { action: "add", item: "capacity", id: project.id, values: { retentionDays: 30 } },
  );
  await page.reload();
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Ladder"], SOON);
  const held = await changesOf(page);
  let news = await withoutChecks(page);
  const conflicted = async (edit, theirs) => {
    const refuse = await heldBack(held, edit);
    await theirs();
    await refuse();
  };
  const chooseNote = async () => {
    await press(sidebar(page).locator(".survey-note-list button", { hasText: "adder" }));
    await openProperties(page);
  };
  await chooseNote();
  await fillHidden(field(inspector(page), "Survey title"), "My ladder");
  await conflicted(() => pressIn(inspector(page), "Save survey note"), () => colleague.change("note", note, { title: "Their ladder" }));
  await news();
  await expect(status(page)).toHaveText("Conflict 1", SOON);
  // A change in the note's form that is not saved yet.
  await chooseNote();
  await fillHidden(field(inspector(page), "Installation notes"), "Half");
  await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
  await radio(page, "The title", "Yours").check();
  const sent = await sentBy(page, held);
  await press2(page, "Use these choices");
  await expect(panel(page).locator(".compare-refused")).toHaveText("Finish or cancel what you are doing with this item first.");
  expect(await sentBy(page, held)).toBe(sent);
  await page.keyboard.press("Escape");
  await pressIn(inspector(page), "Save survey note");
  await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
  await radio(page, "The title", "Yours").check();

  // The role goes while the comparison is open, and comes back.
  await setRole(playwright, origin, project, member, "viewer");
  await expect(panel(page).locator(".compare-viewer")).toHaveText("You can no longer edit this project. You can still copy your values from the list.", SOON);
  await expect(panel(page).getByRole("radio")).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: "Use these choices" })).toHaveCount(0);
  await expect(side(page, "The title", "Yours")).toHaveText(["My ladder"]);
  await expect(side(page, "The title", "Saved")).toHaveText(["Their ladder"]);
  await shot(page, "no-choice");
  await setRole(playwright, origin, project, member, "editor");
  await expect(panel(page).getByRole("button", { name: "Use these choices" })).toBeVisible(SOON);
  // Offered again, and none of the earlier ones: only what is chosen beforehand by the rule.
  await expect(value(page, "The title").getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(radio(page, "The installation notes", "Yours")).toBeChecked();
  await radio(page, "The title", "Yours").check();
  await press2(page, "Use these choices");
  await expect.poll(() => stored(colleague, note)).toMatchObject({ title: { value: "My ladder" }, notes: { value: "Half" } });
  await expect(status(page)).toHaveText("Saved", SOON);

  // In the Capacity window, which makes the page behind it inert.
  news = await withoutChecks(page);
  await pressIn(page.locator(".workflow-nav"), "Capacity");
  const capacity = page.locator("dialog.modal[open]");
  await conflicted(() => fillHidden(field(capacity, "Retention days"), "45"), () => colleague.change("capacity", project.id, { retentionDays: 60 }));
  await news();
  await expect(status(page)).toHaveText("Conflict 1", SOON);
  await capacity.getByRole("button", { name: "Compare", exact: true }).click();
  await radio(page, "The retention", "Yours").check();
  await press2(page, "Use these choices");
  await expect(panel(page)).toHaveCount(0);
  await expect(capacity).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest("dialog.modal[open]")))).toBe(true);
  await expect.poll(() => stored(colleague, project.id)).toMatchObject({ retentionDays: 45 });
  await colleague.dispose();
});

test("Added again while a survey note's form has unsaved text: the item is added, and the form, its text and the selection stay (E05-REQ-30, INV-2)", async ({ page, playwright }, testInfo) => {
  const { other: colleague, ids, changes } = await opened(page, playwright, testInfo, "noteform", "conflict");
  await colleague.send({ action: "add", item: "note", id: crypto.randomUUID(), floorId: ids.floor, values: { title: "Ladder", notes: "", measurements: [], anchor: { kind: "point", ...POINT(2) } } });
  await page.reload();
  await expect(sidebar(page).locator(".survey-note-list button")).toContainText(["Ladder"], SOON);
  const held = await changesOf(page);
  const resume = await withoutChecks(page);
  await chooseWall(page, "North");
  const release = await heldBack(held, () => setHeight(page, "4"));
  await colleague.remove("obstruction", ids.north);
  await release();
  await resume();
  await expect(status(page)).toHaveText("Conflict 1", SOON);
  await press(sidebar(page).locator(".survey-note-list button", { hasText: "Ladder" }));
  await openProperties(page);
  await fillHidden(field(inspector(page), "Installation notes"), "Half a sentence");
  await openList(page);
  await press(rows(page).getByRole("button", { name: "Compare" }));
  await press2(page, "Add it again as a new item");
  await expect(toast(page)).toContainText("North was added again.");
  await expect(walls(page)).toHaveText(["South", "North"]);
  await expect(field(inspector(page), "Installation notes")).toHaveValue("Half a sentence");
  await expect(field(inspector(page), "Survey title")).toHaveValue("Ladder");
  await colleague.dispose();
});

test("A page that fails as it shows a choice says that it cannot go on, and nothing of what became of the item (E05-REQ-06, 35; INV-5)", async ({ page, playwright }, testInfo) => {
  const { other: colleague, ids, changes } = await opened(page, playwright, testInfo, "failschoice", "conflict");
  const resume = await withoutChecks(page);
  await chooseWall(page, "North");
  const release = await heldBack(changes, () => setHeight(page, "4"));
  await colleague.change("obstruction", ids.north, { height: 7 });
  await release();
  await resume();
  await expect(status(page)).toHaveText("Conflict 1", SOON);
  await press(inspector(page).getByRole("button", { name: "Compare", exact: true }));
  await radio(page, "The height", "Yours").check();
  const sent = await sentBy(page, changes);
  // A made-up fault, once: the page's count of what it has heard of the wall, as it is about to show the choice.
  await page.evaluate((key) => {
    const real = Map.prototype.set;
    Map.prototype.set = function set(at, value) {
      if (at !== key || typeof value !== "number") return real.call(this, at, value);
      Map.prototype.set = real;
      throw new Error("made up: the choice cannot be shown");
    };
  }, `obstruction ${ids.north}`);
  await press2(page, "Use these choices");
  await expect(panel(page)).toHaveCount(0);
  // Read once, and now: a short message goes by itself after a few seconds, which a waiting check would sit out.
  expect((await toast(page).allTextContents()).join(" ")).not.toMatch(/being saved|shown as saved/);
  await expect(page.locator(".connection-banner")).toHaveText("This page cannot go on: a change could not be shown. Copy what is not saved, then reload the page.");
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await sentBy(page, changes)).toBe(sent);
  await colleague.dispose();
});
