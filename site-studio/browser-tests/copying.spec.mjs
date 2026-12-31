import { expect, test } from "@playwright/test";
import { refusalFor } from "./answer-in-turn.mjs";
import { WITH_UNSAVED, controlsOn, editingAmong, listProblems } from "./editing-controls.mjs";
import { signInServers } from "./playwright.config.mjs";
import { setUpSecondServer, showBuildings, stayLocal, buildings } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { completeSetupThroughApi } from "./two-step-helpers.mjs";
import {
  CHANGE_PATH, chooseWall, close, expectAccessible, heading, heightShown, heldBack, heldRepeats, holdTimers, list, openList, rows, setHeight, setRole, status, statusButton, store, withWalls as withWallsFor, withoutChecks,
} from "./wall-helpers.mjs";
import { field, inspector, press, pressIn, sidebar } from "./workspace-helpers.mjs";
import { SECOND } from "./project-test-helpers.mjs";

// Every unsaved edit can be copied (version 6 story 2.3, story 3; E03-REQ-14 to 17 and 19): the Copy at each Unsaved item of
// the list, "Copy all", the text they put on the clipboard, and the field with it where the browser does not let the page
// copy. Against the real built Worker, with real accounts and projects on each browser project's second sign-in server; a
// reply is held back, dropped or refused by the test. Every password here is made up.

test.describe.configure({ timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const GROUND = "Building A · Ground floor";
const REFUSED = "not saved: the server did not accept the height.";
const CHANGED = "not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit.";
// The colleague is named once a check has said who it was (version 6 story 2.4, E04-REQ-34).
const CHANGED_BY_SECOND = `not saved: ${SECOND.name} changed this. Reload the page to see the latest. Reloading loses your edit.`;
const UNANSWERED = "The server has not confirmed this, so it may have been saved. It is sent again by itself and is never saved twice.";
const ACCESS = "not saved: access changed";
const NOT_ALLOWED = "Copying is not allowed here. This is the text as it was when you pressed Copy: select it and copy it.";
const EMPTY = "Nothing on this page is waiting to be saved. Drawings are never saved: import them again after you reload the page. A note, a shape or a name you have not finished is not saved.";
/** A note's text of 5,000 characters, the most it can be, in 100 lines. */
const LONG = Array.from({ length: 100 }, (_, index) => `${String(index).padStart(3, "0")} ${"x".repeat(45)}`).join("\n").padEnd(5000, "y");

const withWalls = (page, playwright, testInfo, label, names, more) => withWallsFor(page, playwright, testInfo, label, names, { spec: "copying", ...more });
const at = (path) => (url) => new URL(url).pathname === path;
const copy = (page, name) => rows(page).filter({ hasText: name }).getByRole("button", { name: "Copy", exact: true });
const copyAll = (page) => list(page).getByRole("button", { name: "Copy all", exact: true });
const rowButton = (page, name) => rows(page).filter({ hasText: name }).locator(".save-list-item");
const textField = (page) => list(page).getByRole("textbox", { name: NOT_ALLOWED });
const said = (page) => list(page).locator(".copy-text-done", { hasText: "Copied." });
const wallText = (name, reason, height) => [`Wall: ${name}`, GROUND, reason, `The height: ${height}`].join("\n");

/**
 * The page's clipboard, and what was put on it last. Chromium's own, with the permission to read it; WebKit gives none, so
 * there the page's is replaced by one that keeps the text.
 */
async function clipboard(page, testInfo) {
  if (testInfo.project.name === "chromium") {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: signInServers("chromium")[1].origin });
    await page.evaluate(() => navigator.clipboard.writeText(""));
    return () => page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, "\n"));
  }
  await page.evaluate(() => {
    window.copied = "";
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (text) => { window.copied = text; return Promise.resolve(); } } });
  });
  return () => page.evaluate(() => window.copied);
}
/** Refuses the next change for the value `field`. */
async function refused(changes, field_, edit) {
  const answer = await heldBack(changes, edit);
  await answer(refusalFor("invalid_input", { field: `changes.0.values.${field_}` }));
}
/** The next change is dropped, so that it has no answer. */
async function dropped(changes, edit) {
  const answer = await heldBack(changes, edit);
  await answer((route) => route.abort("connectionreset"));
}
async function chooseNote(page, title) {
  await press(sidebar(page).locator(".survey-note-list button", { hasText: title }));
}

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("A wall and a note refused, a wall changed by someone else, one without an answer and one being saved: Copy puts one on the clipboard with its values whole, Copy all the four in the list's order, and the one being saved has no Copy (E03-REQ-14 to 16, 19; INV-5; axe)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes, other } = await withWalls(page, playwright, testInfo, "all", [{ name: "North" }, { name: "South" }, { name: "East" }, { name: "West" }]);
  await store(playwright, origin, project, ({ floors: [floor] }) => ({ action: "add", item: "note", id: crypto.randomUUID(), floorId: floor.id, values: { title: "Site visit", notes: "Before", anchor: { kind: "point", lat: 41.8898, lng: -87.6366 }, measurements: [] } }));
  await page.reload();
  await expect(status(page)).toHaveText("Saved");
  const clip = await clipboard(page, testInfo);
  await heldRepeats(page);
  // A check would tell the page of the change before the edit is made (version 6 story 2.4), so none is answered.
  await withoutChecks(page);
  await other("South", { action: "change", values: { height: 9 } });

  await chooseWall(page, "North");
  await refused(changes, "height", () => setHeight(page, "4"));
  await openList(page);
  await expect(rows(page)).toHaveCount(1);
  await expect(copyAll(page), "one item has its own button").toHaveCount(0);
  await copy(page, "North").click();
  await expect(said(page)).toHaveCount(1);
  expect(await clip()).toBe(wallText("North", REFUSED, 4));
  await statusButton(page).click();

  await chooseWall(page, "South");
  await setHeight(page, "5");
  await expect(status(page)).toHaveText("Unsaved 2");
  await chooseNote(page, "Site visit");
  await field(inspector(page), "Survey title").fill("Second visit");
  await field(inspector(page), "Installation notes").fill(LONG);
  await refused(changes, "title", () => pressIn(inspector(page), "Save survey note"));
  await expect(status(page)).toHaveText("Unsaved 3");
  await chooseWall(page, "East");
  await dropped(changes, () => setHeight(page, "6"));
  await expect(status(page)).toHaveText("Unsaved 4");
  await chooseWall(page, "West");
  const save = await heldBack(changes, () => setHeight(page, "7"));

  await openList(page);
  await expect(rows(page)).toHaveCount(5);
  await expect(copy(page, "West"), "one that is being saved is not copied").toHaveCount(0);
  await expect(rows(page).getByRole("button", { name: "Copy", exact: true })).toHaveCount(4);
  const note = ["Survey note: Second visit", GROUND, "not saved: the server did not accept the title.", "The title: Second visit", `The installation notes:\n${LONG}`].join("\n");
  const all = [wallText("North", REFUSED, 4), wallText("South", CHANGED, 5), note, wallText("East", UNANSWERED, 6)];
  await copy(page, "East").click();
  await expect(said(page)).toHaveCount(1);
  expect(await clip()).toBe(all[3]);
  expect(all[3]).not.toContain("not saved");
  await copy(page, "Second visit").click();
  await expect.poll(clip).toBe(note);
  await expect(said(page), "the clipboard holds one text, so one line says so").toHaveCount(1);
  await copyAll(page).click();
  await expect.poll(clip).toBe(all.join("\n\n"));
  await expect(said(page)).toHaveCount(1);
  // Told to a screen reader, with no second status.
  await expect(list(page).locator("[aria-live=polite]", { hasText: "Copied." })).toHaveCount(1);
  await expect(list(page).locator("[role=status]")).toHaveCount(0);
  await expectAccessible(page, ".project-save-state");
  await expectSharedClasses(page, { within: ".project-save-state" });
  // What was copied is no longer what the item holds: the line goes.
  await copy(page, "North").click();
  await expect(said(page)).toHaveCount(1);
  await chooseWall(page, "North");
  await holdTimers(page, 2000);
  await heightShown(page).fill("45");
  await expect(rows(page).filter({ hasText: "North" })).toContainText("Finish typing to save this.");
  await expect(copy(page, "North"), "the row and its button stay").toBeVisible();
  await expect(said(page)).toHaveCount(0);
  await save();
});

test("One edit refused for its value, one as someone else changed the wall, then the role lost with a third unsaved: three reasons side by side with a Copy each, and Copy and Copy all stay for a Viewer, who sends nothing by them (E03-REQ-19, 14, 15)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes, other } = await withWalls(page, playwright, testInfo, "reasons", [{ name: "North" }, { name: "South" }, { name: "East" }]);
  const clip = await clipboard(page, testInfo);
  // A check would tell the page of the change before the edit is made (version 6 story 2.4), so none is answered.
  const checksThrough = await withoutChecks(page);
  await other("South", { action: "change", values: { height: 9 } });
  await chooseWall(page, "North");
  await refused(changes, "height", () => setHeight(page, "4"));
  await chooseWall(page, "South");
  await setHeight(page, "5");
  await expect(status(page)).toHaveText("Unsaved 2");
  // From here a check gives the refused edit its colleague's name (E04-REQ-34): while the person is still an Editor, as a
  // Viewer is not told it (story 2.27).
  await checksThrough();
  await openList(page);
  await expect(rows(page).locator(".save-reason")).toHaveText([REFUSED, CHANGED_BY_SECOND]);
  await list(page).getByRole("button", { name: "Close the list" }).click();
  await chooseWall(page, "East");
  const go = await heldBack(changes, () => setHeight(page, "6"));
  await setRole(playwright, origin, project, member, "viewer");
  await go();
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await openList(page);
  await expect(rows(page).locator(".save-reason")).toHaveText([REFUSED, CHANGED_BY_SECOND, ACCESS]);
  const sent = changes.sent.length;
  const all = [wallText("North", REFUSED, 4), wallText("South", CHANGED_BY_SECOND, 5), wallText("East", ACCESS, 6)];
  for (const [n, name] of ["North", "South", "East"].entries()) {
    await copy(page, name).click();
    await expect.poll(clip).toBe(all[n]);
  }
  await copyAll(page).click();
  await expect.poll(clip).toBe(all.join("\n\n"));
  // Of the list of controls that stay for a Viewer (editing-controls.mjs), with those of the field below.
  const copies = async () => (await controlsOn(page)).filter((control) => /Copy|Close the text/.test(control));
  expect(await copies()).toEqual(["header / button / Copy all", "header / button / Copy"]);
  await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
  await copyAll(page).click();
  const found = await copies();
  expect(listProblems(found)).toEqual([]);
  expect(editingAmong(found)).toEqual([]);
  for (const pattern of WITH_UNSAVED) expect(found.some((control) => pattern.test(control)), String(pattern)).toBe(true);
  expect(changes.sent.length).toBe(sent);
});

test("A half-typed height is copied as it is typed, and the field keeps its text and the focus; a row that goes while its Copy has the focus gives it to the next row; with none left the list says so, with no button (E03-REQ-14)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "typing", [{ name: "North" }, { name: "South" }]);
  const clip = await clipboard(page, testInfo);
  await holdTimers(page, 2000);
  await chooseWall(page, "North");
  await openList(page);
  await expect(list(page).locator("p")).toHaveText(EMPTY);
  await expect(list(page).getByRole("button", { name: /^Copy/ })).toHaveCount(0);
  await heightShown(page).fill("45");
  await heightShown(page).focus();
  await expect(rows(page)).toHaveCount(1);
  await copy(page, "North").click();
  await expect.poll(clip).toBe(["Wall: North", GROUND, "Finish typing to save this.", "Height above floor: “45”"].join("\n"));
  await expect(heightShown(page)).toBeFocused();
  await expect(heightShown(page)).toHaveValue("45");
  expect(changes.sent).toHaveLength(0);
  // One more key, which the page is not told of: what was copied is not what the field holds.
  await expect(said(page)).toHaveCount(1);
  await page.keyboard.press("6");
  await expect(said(page)).toHaveCount(0);
  // Two walls refused, and North chosen.
  await refused(changes, "height", () => heightShown(page).press("Enter"));
  await chooseWall(page, "South");
  await refused(changes, "height", () => setHeight(page, "4"));
  await chooseWall(page, "North");
  await expect(rows(page).locator(".save-reason")).toHaveCount(2);
  /** The chosen wall's height is typed and its field left, with the focus where it is. */
  const retype = (value) => heightShown(page).evaluate((element, text) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, text);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  }, value);
  // Back to what the store holds: North's row goes while its Copy has the focus.
  await copy(page, "North").focus();
  await retype("3");
  await expect(rows(page)).toHaveCount(1);
  await expect(rowButton(page, "South"), "the next row has the focus").toBeFocused();
  // South is sent again: its Copy goes with its turn, and the focus is on its row.
  await chooseWall(page, "South");
  await copy(page, "South").focus();
  const save = await heldBack(changes, () => retype("5"));
  await expect(copy(page, "South")).toHaveCount(0);
  await expect(rowButton(page, "South")).toBeFocused();
  await save();
  await expect(rows(page)).toHaveCount(0);
  await expect(statusButton(page)).toBeFocused();
});

for (const [width, size] of Object.entries({ 1280: { width: 1280, height: 800 }, 375: { width: 375, height: 812 } })) {
  test(`No clipboard, and one that refuses, ${width} wide: the line and a field with the whole text, selected; Escape closes it and gives Copy the focus again; never "Copied." (E03-REQ-17; axe)`, async ({ page, playwright }, testInfo) => {
    await page.setViewportSize(size);
    const { changes } = await withWalls(page, playwright, testInfo, `noclip${width}`, [{ name: "North" }, { name: "South" }]);
    for (const [name, height] of [["North", "4"], ["South", "5"]]) {
      await chooseWall(page, name);
      await refused(changes, "height", () => setHeight(page, height));
    }
    await openList(page);
    const all = [wallText("North", REFUSED, 4), wallText("South", REFUSED, 5)];
    for (const clipboardNow of ["refuses", "none"]) {
      await page.evaluate((now) => {
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: now === "none" ? undefined : { writeText: () => Promise.reject(new Error("denied")) } });
      }, clipboardNow);
      for (const [button, text] of [[copy(page, "South"), all[1]], [copyAll(page), all.join("\n\n")]]) {
        await button.click();
        await expect(textField(page), clipboardNow).toBeFocused();
        await expect(textField(page)).toHaveValue(text);
        expect(await textField(page).evaluate(({ selectionStart, selectionEnd, value }) => [selectionStart, selectionEnd === value.length])).toEqual([0, true]);
        await expect(said(page)).toHaveCount(0);
        await expectAccessible(page, ".project-save-state");
        await expectSharedClasses(page, { within: ".project-save-state" });
        await page.keyboard.press("Escape");
        await expect(textField(page)).toHaveCount(0);
        await expect(button).toBeFocused();
        await expect(list(page), "the list stays").toBeVisible();
      }
    }
    // A press again selects the text again, and the field has a button that closes it.
    await copy(page, "North").click();
    await textField(page).evaluate((element) => element.setSelectionRange(0, 0));
    await copy(page, "North").click();
    await expect.poll(() => textField(page).evaluate(({ selectionStart, selectionEnd, value }) => [selectionStart, selectionEnd === value.length])).toEqual([0, true]);
    await list(page).getByRole("button", { name: "Close the text" }).click();
    await expect(textField(page)).toHaveCount(0);
    await expect(copy(page, "North")).toBeFocused();
    // It goes with the list.
    await copy(page, "North").click();
    await close(page).click();
    await openList(page);
    await expect(textField(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(list(page)).toHaveCount(0);
  });
}

/** The page's clipboard refuses, each time when the test says: `refuse()` answers the earliest press. */
async function refusingLater(page) {
  await page.evaluate(() => {
    window.refusals = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => new Promise((_, reject) => window.refusals.push(reject)) } });
  });
  return () => page.evaluate(async () => {
    window.refusals.shift()(new Error("denied"));
    for (let turn = 0; turn < 2; turn += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

// A height typed and not left, as the text takes the focus: saved, brought to its limit or dropped, as whenever its field is
// left.
for (const [what, typed, stored] of [["a valid", "4", 4], ["an out-of-range", "0", 0.1], ["an invalid", "", 3]]) {
  test(`With a clipboard that refuses, ${what} half-typed height is left like any other as the text takes the focus, and the text stays as it was (E03-REQ-17; INV-5)`, async ({ page, playwright }, testInfo) => {
    const { changes, byName } = await withWalls(page, playwright, testInfo, `left${stored}`, [{ name: "North" }]);
    await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("denied")) } }); });
    await holdTimers(page, 2000);
    await chooseWall(page, "North");
    await openList(page);
    await heightShown(page).fill(typed);
    await heightShown(page).focus();
    const text = ["Wall: North", GROUND, "Finish typing to save this.", `Height above floor: ${typed ? `“${typed}”` : "left empty"}`].join("\n");
    await copy(page, "North").click();
    await expect(textField(page)).toBeFocused();
    await expect(textField(page)).toHaveValue(text);
    await expect(rows(page), "nothing is left unsaved").toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    await expect(heightShown(page)).toHaveValue(String(stored));
    expect((await byName()).North).toBe(stored);
    expect(changes.sent).toHaveLength(stored === 3 ? 0 : 1);
    await expect(textField(page)).toHaveValue(text);
    // Its button has gone with the row: the focus goes to the status.
    await page.keyboard.press("Escape");
    await expect(textField(page)).toHaveCount(0);
    await expect(statusButton(page)).toBeFocused();
  });
}

test("A second press keeps the shown text until its answer is there, and then shows the new one in the same field (E03-REQ-17)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "twice", [{ name: "North" }]);
  const refuse = await refusingLater(page);
  await chooseWall(page, "North");
  await refused(changes, "height", () => setHeight(page, "4"));
  await openList(page);
  await copy(page, "North").click();
  await refuse();
  await expect(textField(page)).toBeFocused();
  await textField(page).evaluate((element) => { element.mine = true; });
  await refused(changes, "height", () => setHeight(page, "5"));
  await expect(textField(page)).toHaveValue(wallText("North", REFUSED, 4));
  await copy(page, "North").click();
  await expect(textField(page), "the present text until the answer").toHaveValue(wallText("North", REFUSED, 4));
  await refuse();
  await expect(textField(page)).toHaveValue(wallText("North", REFUSED, 5));
  expect(await textField(page).evaluate(({ mine, selectionStart, selectionEnd, value }) => [mine, selectionStart, selectionEnd === value.length])).toEqual([true, 0, true]);
});

test("A refusal that comes after the person has typed or moved on shows the text and leaves the focus where it is (E03-REQ-17)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "late", [{ name: "North" }]);
  const refuse = await refusingLater(page);
  await holdTimers(page, 2000);
  await chooseWall(page, "North");
  await refused(changes, "height", () => setHeight(page, "4"));
  await openList(page);
  // Typed on, with the focus where it was at the press.
  await heightShown(page).focus();
  await copy(page, "North").click();
  await heightShown(page).pressSequentially("5");
  await refuse();
  await expect(textField(page)).toHaveValue(wallText("North", REFUSED, 4));
  await expect(heightShown(page)).toBeFocused();
  expect(changes.sent).toHaveLength(1);
  await list(page).getByRole("button", { name: "Close the text" }).click();
  await expect(textField(page)).toHaveCount(0);
  await expect(heightShown(page), "the focus was not in the text").toBeFocused();
  // Moved on, with nothing typed: the height is left by the person's own move, and the text takes no focus from the next.
  await copy(page, "North").click();
  const next = field(inspector(page), "Wall name");
  const save = await heldBack(changes, () => next.focus());
  await refuse();
  await expect(textField(page)).toBeVisible();
  await expect(next).toBeFocused();
  await save();
});

test("A shown text stays as it was once its item is refused and then saved, until it is closed or the list is (E03-REQ-17; INV-5)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWalls(page, playwright, testInfo, "stays", [{ name: "North" }]);
  await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); });
  const repeats = await heldRepeats(page);
  await chooseWall(page, "North");
  await dropped(changes, () => setHeight(page, "4"));
  await openList(page);
  await copy(page, "North").click();
  await expect(textField(page)).toHaveValue(wallText("North", UNANSWERED, 4));
  const answer = await heldBack(changes, () => repeats.run());
  await answer(refusalFor("invalid_input", { field: "changes.0.values.height" }));
  await expect(rows(page).locator(".save-reason")).toHaveText([REFUSED]);
  await expect(textField(page)).toHaveValue(wallText("North", UNANSWERED, 4));
  await expect(textField(page)).toBeFocused();
  await setHeight(page, "5");
  await expect(rows(page)).toHaveCount(0);
  await expect(textField(page)).toHaveValue(wallText("North", UNANSWERED, 4));
  await close(page).click();
  await openList(page);
  await expect(textField(page)).toHaveCount(0);
});

for (const [width, size] of Object.entries({ 1280: { width: 1280, height: 800 }, 375: { width: 375, height: 812 }, 320: { width: 320, height: 700 } })) {
  test(`A name of 100 letters, ${width} wide: nothing is cut off, a phone's Copy buttons are at least 44 pixels high, and the row still chooses its item (E03-REQ-14, 15; axe)`, async ({ page, playwright }, testInfo) => {
    await page.setViewportSize(size);
    const long = "N".repeat(100);
    const { changes } = await withWalls(page, playwright, testInfo, `wide${width}`, [{ name: long }, { name: "South" }]);
    for (const [name, height] of [[long, "4"], ["South", "5"]]) {
      await chooseWall(page, name);
      await refused(changes, "height", () => setHeight(page, height));
    }
    await openList(page);
    const buttons = list(page).getByRole("button", { name: /^Copy/ });
    await expect(buttons).toHaveCount(3);
    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      if (Number(width) < 850) expect(box.height).toBeGreaterThanOrEqual(44);
    }
    // Nothing reaches past the list, and nothing in it is wider than what it is drawn in.
    expect(await list(page).evaluate((section) => {
      const { left, right } = section.getBoundingClientRect();
      return [...section.querySelectorAll("*")].filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && (box.left < left - 0.5 || box.right > right + 0.5 || (element.tagName !== "svg" && element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1));
      }).map((element) => element.className || element.tagName);
    })).toEqual([]);
    expect(await list(page).evaluate((section) => [section.getBoundingClientRect().right <= innerWidth, section.getBoundingClientRect().left >= 0])).toEqual([true, true]);
    await expectAccessible(page, ".project-save-state");
    await expectSharedClasses(page, { within: ".project-save-state" });
    await rowButton(page, "NNNN").click();
    await expect(list(page)).toHaveCount(0);
    await expect(heading(page)).toHaveText(long);
  });
}

test("A deletion without an answer says deleted, one the role's loss took back says so, and a floor's name without an answer is copied with what may be known of it (E03-REQ-16; INV-5)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWalls(page, playwright, testInfo, "gone", [{ name: "North" }, { name: "South" }]);
  const clip = await clipboard(page, testInfo);
  await heldRepeats(page);
  await chooseWall(page, "North");
  await dropped(changes, () => pressIn(inspector(page), "Remove wall"));
  await expect(status(page)).toHaveText("Unsaved 1");
  await showBuildings(page);
  await pressIn(buildings(page), "Manage");
  await pressIn(buildings(page), "Rename floor Level 2");
  await dropped(changes, async () => { await buildings(page).getByLabel("Floor name").fill("Basement"); await buildings(page).getByLabel("Floor name").press("Enter"); });
  await expect(status(page)).toHaveText("Unsaved 2");
  await openList(page);
  await copy(page, "Basement").click();
  await expect.poll(clip).toBe(["Floor: Basement", "Building A · Level 2", "The server has not confirmed this, so it may have been saved. It is sent again by itself and is never saved twice.", "The name: Basement"].join("\n"));
  await copy(page, "North").click();
  await expect.poll(clip).toBe(["Wall: North (deleted)", GROUND, UNANSWERED, "deleted"].join("\n"));
  // The role goes, and a deletion that was never made is taken back.
  await statusButton(page).click();
  await chooseWall(page, "South");
  // A check would tell the page first (version 6 story 2.4), and the wall could no longer be removed.
  await withoutChecks(page);
  await setRole(playwright, origin, project, member, "viewer");
  await pressIn(inspector(page), "Remove wall");
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await openList(page);
  await copy(page, "South").click();
  await expect.poll(clip).toBe(["Wall: South", GROUND, ACCESS, "its deletion was not saved"].join("\n"));
});
