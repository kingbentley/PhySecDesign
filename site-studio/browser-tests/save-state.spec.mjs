import { expect, test } from "@playwright/test";
import { NO_ANSWER, refusalFor } from "./answer-in-turn.mjs";
import { signInServers } from "./playwright.config.mjs";
import { openWithoutServer, person, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import { answered, changesOf, chooseWall, drawWall, handle, heightShown, lines, open, openedBy as openedFor, store, walls } from "./wall-helpers.mjs";
import { centreOf, clearMap, clickMap, drag, field, freePlace, inspector, mapStill, press, pressIn, pressTool, readAgain, sidebar } from "./workspace-helpers.mjs";

// Whether an edit is saved, as the page says it (story 2.2, story 2): the status in the header, the marks on a wall's
// properties and on its row, and when a typed value is committed. Against the real built Worker, with real accounts and
// projects on each browser project's second sign-in server. The page's clock is the test's own where two seconds of
// typing count, so nothing here depends on how fast the computer is. Every password here is made up for the test.

test.describe.configure({ mode: "serial", timeout: 120_000 });
test.use({ actionTimeout: 20_000 });

const openedBy = (page, playwright, testInfo, label, names) => openedFor(page, playwright, testInfo, label, "savestate", names);
const status = (page) => page.locator(".app-header .save-state");
const markOf = (page) => inspector(page).locator(".save-state");
const rowOf = (page, name) => sidebar(page).locator(".barrier-sidebar-list button", { hasText: name }).locator(".save-state");
const nameShown = (page) => field(inspector(page), "Wall name");
const told = (page) => page.locator(".app > .sr-only[role=status]");
/** What the header, the chosen wall's properties and its row say. */
async function expectState(page, header, wall, name = "Wall 1") {
  await expect(status(page)).toHaveText(header);
  await expect(markOf(page)).toHaveText(wall);
  await expect(rowOf(page, name)).toHaveText(wall);
}
/** Types `text` over what `input` holds, key by key, and stays in it. */
async function typeOver(page, input, text) {
  await input.click();
  await input.press("ControlOrMeta+a");
  if (text === "") await page.keyboard.press("Delete");
  else await page.keyboard.type(text);
}
/** Lets the page do what it has begun: its own next turns, and the timers that are due at once. */
const settle = (page) => page.evaluate(async () => {
  for (let turn = 0; turn < 3; turn += 1) await new Promise((resolve) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = resolve; port2.postMessage(null); });
  await new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve, 20)); });
});
/** Lets the page do what it has begun, and then says how many changes it has sent: a request of the test's own goes after them. */
async function sentBy(page, changes) {
  await page.evaluate(async () => {
    for (let turn = 0; turn < 3; turn += 1) await new Promise((resolve) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = resolve; port2.postMessage(null); });
    await fetch("/api/v1/setup/state", { headers: { "x-site-survey-design": "1" } });
  });
  return changes.sent.length;
}
/** Stops the page's clock, which only `page.clock.runFor` then moves. */
async function stopClock(page) {
  // The clock runs on until it is stopped, so on a busy computer the moment may be past by then: another one is taken.
  await expect(async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))).toPass();
}
/** Every text the header's status shows from now on, one after the other. */
async function historyOf(page) {
  await page.evaluate(() => {
    const read = () => document.querySelector(".app-header .save-state")?.textContent ?? "";
    window.statuses = [read()];
    new MutationObserver(() => { if (read() !== window.statuses.at(-1)) window.statuses.push(read()); })
      .observe(document.querySelector(".app-header"), { childList: true, characterData: true, subtree: true });
  });
  return () => page.evaluate(() => window.statuses);
}
async function expectAccessible(page, selector) {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page }).include(selector).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`), selector).toEqual([]);
}
/** A project with Wall 1 in it, saved, chosen and with its properties open. */
async function withWall(page, playwright, testInfo, label, { clock = false, names } = {}) {
  if (clock) await page.clock.install({ time: Date.now() });
  const opened = await openedBy(page, playwright, testInfo, label, names);
  const changes = await changesOf(page);
  await answered(page, () => drawWall(page, [0.35, 0.5], [0.55, 0.6]));
  await chooseWall(page, "Wall 1");
  await expect(heightShown(page)).toBeVisible();
  await expectState(page, "Saved", "Saved");
  return { ...opened, changes };
}
const valuesOf = (changes) => changes.sent.map(({ changes: [{ values }] }) => values);

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("When a typed value is saved: on leaving the field, on Enter, and after two seconds without typing; one request for each and none before (E01-REQ-02, 20)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWall(page, playwright, testInfo, "typist", { clock: true });
  await stopClock(page);
  const statuses = await historyOf(page);
  let count = 1;
  for (const [input, text, value] of [[heightShown(page), "4.25", { height: 4.25 }], [nameShown(page), "Lobby", { name: "Lobby" }]]) {
    for (const [how, commit] of [
      ["left", () => input.evaluate((element) => element.blur())],
      ["Enter", () => input.press("Enter")],
      ["two seconds", () => page.clock.runFor(200)],
    ]) {
      const [key] = Object.keys(value);
      const [typed, wanted] = key === "height" ? [`${text}${count}`, Number(`${text}${count}`)] : [`${text} ${count}`, `${text} ${count}`];
      await typeOver(page, input, typed.slice(0, -1));
      await page.clock.runFor(1500);
      // Another key: the two seconds begin again.
      await page.keyboard.type(typed.slice(-1));
      await page.clock.runFor(1900);
      expect(await sentBy(page, changes), `${key}, ${how}: nothing before`).toBe(count);
      await expect(status(page)).toHaveText("Unsaved 1");
      await expect(markOf(page)).toHaveText("Unsaved");
      await answered(page, commit);
      count += 1;
      expect(await sentBy(page, changes), `${key}, ${how}: one request`).toBe(count);
      expect(valuesOf(changes).at(-1)).toEqual({ [key]: wanted });
      await expect(status(page)).toHaveText("Saved");
      // A field that is still in use holds nothing more: leaving it sends nothing.
      await input.evaluate((element) => element.blur());
      await page.clock.runFor(5000);
      expect(await sentBy(page, changes), `${key}, ${how}: and no second`).toBe(count);
    }
  }
  // Not once was it "Saved" between the typing and the answer.
  expect(await statuses()).toEqual(["Saved", ...Array.from({ length: 6 }, () => ["Unsaved 1", "Saving 1", "Saved"]).flat()]);
});

test("Typing goes on: a value sent after two seconds leaves the text and the place in it as they are (E01-REQ-64)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWall(page, playwright, testInfo, "goingon", { clock: true });
  await stopClock(page);
  await typeOver(page, heightShown(page), "2.50");
  await answered(page, () => page.clock.runFor(2000));
  expect(valuesOf(changes).at(-1)).toEqual({ height: 2.5 });
  await expect(status(page)).toHaveText("Saved");
  await expect(heightShown(page)).toHaveValue("2.50");
  await expect(heightShown(page)).toBeFocused();
  await page.keyboard.type("5");
  await expect(heightShown(page)).toHaveValue("2.505");
  await expect(status(page)).toHaveText("Unsaved 1");
  await answered(page, () => page.clock.runFor(2000));
  // In the middle of the text, in both fields.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("1");
  await answered(page, () => page.clock.runFor(2000));
  await page.keyboard.type("2");
  await expect(heightShown(page)).toHaveValue("2.50125");
  await answered(page, () => heightShown(page).press("Enter"));
  await typeOver(page, nameShown(page), "Loby  ");
  for (let left = 0; left < 4; left += 1) await page.keyboard.press("ArrowLeft");
  await answered(page, () => page.clock.runFor(2000));
  await expect(nameShown(page)).toHaveValue("Loby  ");
  await page.keyboard.type("b");
  await expect(nameShown(page)).toHaveValue("Lobby  ");
  await answered(page, () => nameShown(page).press("Enter"));
  await expect(nameShown(page), "a name's field stays in use on Enter").toBeFocused();
});

test("Not valid yet: nothing, a minus, 0 or 60 is neither sent nor spoken of while the field is in use; on leaving, the field does what it always did (E01-REQ-62)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWall(page, playwright, testInfo, "invalid", { clock: true });
  await stopClock(page);
  let count = 1;
  for (const [text, shown, left, sent] of [["", "", "3", null], ["-", "", "3", null], ["0", "0", "0.1", 0.1], ["60", "60", "50", 50]]) {
    const before = await heightShown(page).inputValue();
    await typeOver(page, heightShown(page), text);
    await page.clock.runFor(5000);
    expect(await sentBy(page, changes), `"${text}": nothing sent`).toBe(count);
    await expect(heightShown(page)).toHaveValue(shown);
    await expect(status(page)).toHaveText("Unsaved 1");
    await expect(page.locator(".toast, [role=alert]").filter({ visible: true })).toHaveCount(0);
    await expect(told(page)).toHaveText("");
    if (sent === null) {
      await heightShown(page).evaluate((element) => element.blur());
      await expect(heightShown(page)).toHaveValue(before);
    } else {
      await answered(page, () => heightShown(page).evaluate((element) => element.blur()));
      count += 1;
      await expect(heightShown(page)).toHaveValue(left);
      expect(valuesOf(changes).at(-1)).toEqual({ height: sent });
    }
    await expect(status(page)).toHaveText("Saved");
    expect(await sentBy(page, changes)).toBe(count);
  }
});

test("A field that goes away while it is typed in: a valid value is saved on its own wall, another is dropped with its count, a wall removed stays gone, and a reshaped one keeps both edits (E01-REQ-63)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await withWall(page, playwright, testInfo, "leaving", { clock: true });
  await answered(page, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
  await stopClock(page);
  const held = async () => (await store(playwright, origin, project)).map(({ values }) => [values.name.value, values.height, values.points.length]);
  await chooseWall(page, "Wall 1");
  await typeOver(page, heightShown(page), "4.5");
  // Escape does not take a wall's properties away, and the value stays typed.
  await page.keyboard.press("Escape");
  await expect(status(page)).toHaveText("Unsaved 1");
  await answered(page, () => chooseWall(page, "Wall 2"));
  await expect(heightShown(page)).toHaveValue("3");
  await expect(status(page)).toHaveText("Saved");
  expect(await held()).toEqual([["Wall 1", 4.5, 2], ["Wall 2", 3, 2]]);

  await typeOver(page, heightShown(page), "");
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(rowOf(page, "Wall 2")).toHaveText("Unsaved");
  await chooseWall(page, "Wall 1");
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(3);
  await chooseWall(page, "Wall 2");
  await expect(heightShown(page)).toHaveValue("3");

  await typeOver(page, heightShown(page), "5");
  await pressIn(inspector(page), "Edit shape");
  await fillDraftShape(page);
  await pressIn(inspector(page), "Save wall");
  await expect(status(page)).toHaveText("Saved");
  await expect.poll(held).toEqual([["Wall 1", 4.5, 2], ["Wall 2", 5, 3]]);

  // Drawing on a phone's map has closed the properties.
  await chooseWall(page, "Wall 2");
  await typeOver(page, heightShown(page), "6");
  await pressIn(inspector(page), "Remove wall");
  await expect(status(page)).toHaveText("Saved");
  await expect(walls(page)).toHaveText(["Wall 1"]);
  await expect.poll(held).toEqual([["Wall 1", 4.5, 2]]);
});
/** One more point on the shape being drawn anew. The map's own clicks need the page's clock. */
async function fillDraftShape(page) {
  await page.clock.resume();
  await clickMap(page, [0.6, 0.5]);
  await stopClock(page);
}

test("Held back: the wall, its row and the header say Saving until the server has answered, and only then Saved (E01-REQ-19, 20; INV-2; axe)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWall(page, playwright, testInfo, "waiting");
  const statuses = await historyOf(page);
  changes.hold = true;
  // A text that is no height stays as it is however long the checks take.
  await heightShown(page).fill("");
  await expectState(page, "Unsaved 1", "Unsaved");
  await expectAccessible(page, ".app-header .save-state");
  await expectAccessible(page, ".barrier-sidebar-list .save-state");
  await heightShown(page).fill("4");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(1);
  await expectState(page, "Saving 1", "Saving");
  await expectAccessible(page, ".app-header .save-state");
  await expectAccessible(page, ".inspector .save-state");
  // A second wall waits its turn.
  await drawWall(page, [0.35, 0.3], [0.55, 0.4]);
  await expectState(page, "Saving 2", "Saving", "Wall 2");
  await expect(told(page), "saving is not announced").toHaveText("");
  expect(await sentBy(page, changes)).toBe(2);
  await changes.held[0]();
  await expect(rowOf(page, "Wall 1")).toHaveText("Saved");
  await expect(status(page)).toHaveText("Saving 1");
  await expect.poll(() => changes.held.length).toBe(2);
  await changes.held[1]();
  await expectState(page, "Saved", "Saved", "Wall 2");
  await expectAccessible(page, ".app-header .save-state");
  await expect(told(page), "nor is saved").toHaveText("");
  expect(await statuses()).toEqual(["Saved", "Unsaved 1", "Saving 1", "Saving 2", "Saving 1", "Saved"]);
  // Label and shape: each state has its own.
  await expect(status(page).locator("svg")).toHaveCount(1);

  // Opened again: Saved, which is so. A Viewer has nothing to save, and no status.
  await open(page, origin, project);
  await expect(status(page)).toHaveText("Saved");
  const reader = await person(playwright, origin, { email: emailFor("reader", testInfo, "savestate"), name: "Save state reader", projects: [{ projectId: project.id, role: "viewer" }] });
  expect(reader.email).not.toBe(member.email);
  await page.context().clearCookies();
  await signInThroughApi(page.context(), origin, reader);
  await open(page, origin, project);
  await chooseWall(page, "Wall 1");
  await expect(inspector(page)).toContainText("Height above floor");
  await expect(page.locator(".save-state")).toHaveCount(0);
});

for (const [what, answer] of [
  ["refuses", refusalFor("invalid_input")],
  ["does not answer", NO_ANSWER],
  ["made it, and the reply is lost", async (route) => { await route.fetch(); await route.abort("connectionreset"); }],
  ["may have made it", refusalFor("may_have_been_saved")],
]) {
  test(`The server ${what}: Unsaved on the wall and in the header, the typed value still there, never Saved, and told to a screen reader (E01-REQ-19, 20; INV-2, INV-4)`, async ({ page, playwright }, testInfo) => {
    const { changes } = await withWall(page, playwright, testInfo, `lost${what.replace(/\W/g, "").slice(0, 12)}`);
    const statuses = await historyOf(page);
    changes.hold = true;
    await heightShown(page).fill("4");
    await heightShown(page).press("Enter");
    await expect.poll(() => changes.held.length).toBe(1);
    changes.hold = false;
    // With a window open, which makes the page behind it silent, the line is in the window.
    if (what === "refuses") await press(page.getByRole("navigation", { name: "Project workflow" }).getByRole("button", { name: "Overview" }));
    await changes.held[0](answer);
    await expectState(page, "Unsaved 1", "Unsaved");
    if (what === "refuses") {
      await expect(page.locator("dialog[open] [role=status]")).toHaveText("Unsaved 1");
      await pressIn(page.locator("dialog[open]"), "Close dialog");
      await expect(told(page), "and is not said again").toHaveText("");
    } else await expect(told(page)).toHaveText("Unsaved 1");
    await expect(heightShown(page)).toHaveValue("4");
    await expectAccessible(page, ".app-header .save-state");
    await expectAccessible(page, ".inspector .save-state");
    expect(await sentBy(page, changes)).toBe(2);
    expect(await statuses()).toEqual(["Saved", "Unsaved 1", "Saving 1", "Unsaved 1"]);
    // Another wall is saved, and does not make this one so.
    await answered(page, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
    await expect(status(page)).toHaveText("Unsaved 1");
    await expect(rowOf(page, "Wall 1")).toHaveText("Unsaved");
    await expect(rowOf(page, "Wall 2")).toHaveText("Saved");
  });
}

test("Two edits, the first refused as stale: the wall stays Unsaved with the last value, whatever is done to it (E01-REQ-19, 20; INV-3, INV-4)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await withWall(page, playwright, testInfo, "stale");
  changes.hold = true;
  await heightShown(page).fill("4");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(1);
  await heightShown(page).fill("5");
  await heightShown(page).press("Enter");
  await expectState(page, "Saving 1", "Saving");
  await store(playwright, origin, project, ({ items: [{ id, version }] }) => ({ action: "change", item: "obstruction", id, version, values: { height: 9 } }));
  changes.hold = false;
  await changes.held[0]();
  await expectState(page, "Unsaved 1", "Unsaved");
  await heightShown(page).fill("3");
  await heightShown(page).press("Enter");
  await expectState(page, "Unsaved 1", "Unsaved");
  await expect(heightShown(page)).toHaveValue("3");
  expect(await sentBy(page, changes)).toBe(2);
  expect((await store(playwright, origin, project)).map(({ values }) => values.height)).toEqual([9]);
});

test("A press on the map while a value is typed: the value is saved, and the press still drags a corner or chooses another wall (E01-REQ-02)", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "on a phone the properties lie over the map");
  const { origin, project, changes } = await withWall(page, playwright, testInfo, "presser", { clock: true });
  await answered(page, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
  await chooseWall(page, "Wall 1");
  await mapStill(page);
  const [, before] = (await store(playwright, origin, project))[0].values.points;
  const [x, y] = await centreOf(handle(page, 2));
  // The clock stands still, so it is the press that takes the value from the field, not two seconds without typing.
  await stopClock(page);
  await heightShown(page).fill("5");
  expect(await sentBy(page, changes)).toBe(2);
  await drag(page, [x, y], [-30, 24]);
  await page.clock.resume();
  await expect(status(page)).toHaveText("Saved");
  const [first] = (await store(playwright, origin, project)).map(({ values }) => values);
  expect(first.height).toBe(5);
  expect(first.points[1], "the corner was dragged").not.toEqual(before);
  await stopClock(page);
  await heightShown(page).fill("6");
  const box = await lines(page).nth(1).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.clock.resume();
  await expect(nameShown(page)).toHaveValue("Wall 2");
  await expect(status(page)).toHaveText("Saved");
  expect((await store(playwright, origin, project)).map(({ values }) => values.height)).toEqual([6, 3]);
  expect(await sentBy(page, changes)).toBeLessThanOrEqual(5);
});

test("The header at each width: whole on screen with the status in it, and so is the account menu when it is open (E01-REQ-20)", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "the widths are set here; the phone's own is one of them");
  const { changes } = await withWall(page, playwright, testInfo, "widths", { names: { person: "Alexandra Bartholomew-Fitzgerald Montgomery", project: `Harbourside Estate, north and south buildings ${testInfo.project.name}` } });
  const onScreen = async (part, what) => {
    const { x, width } = await part.boundingBox();
    expect(x >= 0 && x + width <= page.viewportSize().width, what).toBe(true);
  };
  // Up to 500 px the name is not shown.
  const name = page.locator(".app-header .breadcrumb strong");
  const menuOnScreen = async (what) => {
    await page.locator(".account-trigger").click();
    await onScreen(page.locator(".account-panel"), `${what}: the account menu`);
    await page.locator(".account-trigger").click();
  };
  const WIDTHS = [360, 375, 430, 501, 600, 700, 850, 851, 900, 950, 1050, 1051, 1150, 1250, 1251, 1280, 1400, 1401];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    if (!(await heightShown(page).isVisible())) await page.getByRole("button", { name: "Properties", exact: true }).click();
    for (const [text, says] of [["3", "Saved"], ["", "Unsaved 1"]]) {
      await heightShown(page).fill(text);
      if (text) await heightShown(page).press("Enter");
      await expect(status(page)).toHaveText(says);
      await onScreen(status(page), `${width}: the status, ${says}`);
      await onScreen(page.locator(".account-trigger"), `${width}: the account button, ${says}`);
      if (width > 500) expect.soft((await name.boundingBox()).width, `${width}: the project's name can be read, ${says}`).toBeGreaterThan(50);
    }
    await menuOnScreen(`${width}`);
  }
  // "View only" beside it: an edit is refused because the role is gone.
  changes.hold = true;
  await heightShown(page).fill("4");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held[0](refusalFor("access_changed"));
  const viewOnly = page.locator(".view-only-mark");
  await expect(viewOnly).toBeVisible();
  await expect(status(page)).toHaveText("Unsaved 1");
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const [part, what] of [[status(page), "the status"], [viewOnly, "View only"], [page.locator(".account-trigger"), "the account button"]]) await onScreen(part, `${width}, view only: ${what}`);
    if (width > 500) expect.soft((await name.boundingBox()).width, `${width}, view only: the project's name can be read`).toBeGreaterThan(50);
    await menuOnScreen(`${width}, view only`);
  }
});

test("Another button, and a window left: a right press on the map does not hold back its drawing, a left one does until it is let go or the window loses the focus", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "a mouse's buttons");
  await withWall(page, playwright, testInfo, "buttons");
  await mapStill(page);
  const [x, y] = await freePlace(page, 0.2, 0.5);
  // The two seconds never run out: only leaving the field commits a height here, however slow the computer is.
  await page.evaluate(() => {
    const later = window.setTimeout;
    window.setTimeout = (run, delay, ...rest) => (delay === 2000 ? 0 : later(run, delay, ...rest));
  });
  /** Whether the wall's line was drawn anew since `mark`. */
  const mark = () => lines(page).first().evaluate((line) => { line.marked = true; });
  const drawnAnew = () => lines(page).first().evaluate((line) => !line.marked);
  await page.mouse.move(x, y);
  for (const [height, button] of [["4", "right"], ["5", "left"]]) {
    await heightShown(page).fill(height);
    await mark();
    await page.mouse.down({ button });
    await expect(sidebar(page).locator(".barrier-sidebar-list button", { hasText: "Wall 1" })).toContainText(`${height} m`);
    await settle(page);
    expect(await drawnAnew(), `${button} button down`).toBe(button === "right");
    if (button === "left") {
      // A field's own blur, which the press caused, is not the window's.
      await page.evaluate(() => window.dispatchEvent(new FocusEvent("blur")));
      await expect.poll(drawnAnew, "the window lost the focus").toBe(true);
    }
    await page.mouse.up({ button });
  }
  // Two fingers: drawing waits for the last one.
  const finger = (type, pointerId) => page.locator(".physec-map-canvas").evaluate((map, [name, id]) => map.dispatchEvent(new PointerEvent(name, { pointerId: id, pointerType: "touch", button: 0, bubbles: true })), [type, pointerId]);
  await chooseWall(page, "Wall 1");
  await settle(page);
  await finger("pointerdown", 11);
  await finger("pointerdown", 12);
  await mark();
  await heightShown(page).fill("6");
  await heightShown(page).press("Enter");
  await finger("pointerup", 11);
  await page.locator(".physec-map-canvas").evaluate((map) => map.dispatchEvent(new PointerEvent("contextmenu", { pointerType: "touch", bubbles: true })));
  await settle(page);
  expect(await drawnAnew(), "one finger is still down, its long press too").toBe(false);
  await finger("pointerup", 12);
  await expect.poll(drawnAnew, "both are lifted").toBe(true);
});

test("A link dragged off the map: the browser's own drag ends the press without a release, and the map is still drawn again after it", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "a mouse's drag");
  await withWall(page, playwright, testInfo, "linkdrag");
  await mapStill(page);
  await page.evaluate(() => {
    window.pressed = [];
    for (const name of ["mousedown", "dragstart", "pointercancel", "mouseup", "dragend"]) window.addEventListener(name, () => window.pressed.push(name), true);
  });
  await drag(page, await centreOf(page.locator(".leaflet-control-attribution a").last()), [-60, -60]);
  expect(await page.evaluate(() => window.pressed), "the drag took the release").toEqual(["mousedown", "dragstart", "pointercancel", "dragend"]);
  await lines(page).first().evaluate((line) => { line.marked = true; });
  await heightShown(page).fill("4");
  await heightShown(page).press("Enter");
  await expect.poll(() => lines(page).first().evaluate((line) => !line.marked), "the height is drawn").toBe(true);
  await pressIn(inspector(page), "Remove wall");
  await expect(lines(page)).toHaveCount(0);
});

test("Half typed: a wall's name and its height count as one unsaved item, and no key sends a request (E01-REQ-20)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWall(page, playwright, testInfo, "halftyped", { clock: true });
  await stopClock(page);
  changes.hold = true;
  await typeOver(page, nameShown(page), "Lobby partition");
  await expectState(page, "Unsaved 1", "Unsaved");
  expect(await sentBy(page, changes), "no request at a key").toBe(1);
  // The name is on its way and the height half typed: one item, and Unsaved, not Saving.
  await typeOver(page, heightShown(page), "4.7");
  await expect.poll(() => changes.held.length).toBe(1);
  await expectState(page, "Unsaved 1", "Unsaved", "Lobby partition");
  expect(await sentBy(page, changes)).toBe(2);
  await changes.held[0]();
  await expect(status(page)).toHaveText("Unsaved 1");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(2);
  await expectState(page, "Saving 1", "Saving", "Lobby partition");
  await changes.held[1]();
  await expectState(page, "Saved", "Saved", "Lobby partition");
});

test("A wall not finished: the header still says Saved, with a height typed into it too, and Cancel sends nothing (E01-REQ-20)", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWall(page, playwright, testInfo, "unfinished");
  await pressTool(page, "Wall");
  await clickMap(page, [0.35, 0.3]);
  const statuses = await historyOf(page);
  if (!(await heightShown(page).isVisible())) await page.getByRole("button", { name: "Properties", exact: true }).click();
  await heightShown(page).fill("4.2");
  await expect(page.locator(".barrier-status")).toHaveText("Draft");
  await expect(inspector(page).locator(".save-state")).toHaveCount(0);
  await pressIn(inspector(page), "Cancel");
  await expect(walls(page)).toHaveText(["Wall 1"]);
  expect(await sentBy(page, changes)).toBe(1);
  expect(await statuses()).toEqual(["Saved"]);
});

test("The session ends, and the role goes: what waits is Unsaved, a text half typed too, on a page that is then view-only; once they may edit again it is saved (E01-REQ-20, 63; INV-2, INV-4)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWall(page, playwright, testInfo, "sessionend", { clock: true });
  await answered(page, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
  await chooseWall(page, "Wall 1");
  changes.hold = true;
  await heightShown(page).fill("4");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(1);
  await page.context().clearCookies();
  await changes.held[0](refusalFor("not_signed_in"));
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await expect(status(page)).toHaveText("Unsaved 1");
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => changes.held.length).toBe(2);
  await expectState(page, "Saving 1", "Saving");

  // The role goes while a height is half typed on the other wall.
  await chooseWall(page, "Wall 2");
  await stopClock(page);
  await heightShown(page).fill("6");
  await changes.held[1](refusalFor("access_changed"));
  await expect(page.locator(".view-only-mark")).toBeVisible();
  await expect(status(page)).toHaveText("Unsaved 2");
  await expect(markOf(page)).toHaveText("Unsaved");
  for (const name of ["Wall 1", "Wall 2"]) await expect(rowOf(page, name)).toHaveText("Unsaved");
  await page.clock.resume();
  await expectAccessible(page, ".app-header .save-state");
  expect(await sentBy(page, changes)).toBe(4);
  const heights = async () => (await store(playwright, origin, project)).map(({ values }) => values.height);
  expect(await heights()).toEqual([3, 3]);

  // The role is back: both are saved, the text as if its field had been left.
  changes.hold = false;
  await readAgain(page, member);
  await expect(page.locator(".view-only-mark")).toHaveCount(0);
  await expectState(page, "Saved", "Saved", "Wall 2");
  expect(await heights()).toEqual([4, 6]);
  // A text that is no height is dropped then.
  await chooseWall(page, "Wall 1");
  changes.hold = true;
  await heightShown(page).fill("5");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(3);
  await chooseWall(page, "Wall 2");
  await heightShown(page).fill("");
  await changes.held[2](refusalFor("access_changed"));
  await expect(status(page)).toHaveText("Unsaved 2");
  changes.hold = false;
  await readAgain(page, member);
  await expectState(page, "Saved", "Saved", "Wall 2");
  await expect(heightShown(page)).toHaveValue("6");
  expect(await heights()).toEqual([5, 6]);
});

test("The two seconds run out just as the role goes: the text is kept and counted, and saved once the role is back (E01-REQ-63; INV-4)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member, changes } = await withWall(page, playwright, testInfo, "justasrole");
  await answered(page, () => drawWall(page, [0.35, 0.3], [0.55, 0.4]));
  await chooseWall(page, "Wall 1");
  changes.hold = true;
  await heightShown(page).fill("4");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(1);
  await chooseWall(page, "Wall 2");
  // The end of the two seconds is the test's: at the moment the page has become view-only, before anything else runs.
  await page.evaluate(() => {
    const later = window.setTimeout;
    window.setTimeout = (run, delay, ...rest) => {
      if (delay !== 2000) return later(run, delay, ...rest);
      window.twoSecondsOver = run;
      return 0;
    };
    new MutationObserver((_, observer) => {
      if (!document.querySelector(".view-only-mark")) return;
      observer.disconnect();
      window.twoSecondsOver();
      window.ranOut = true;
    }).observe(document.querySelector(".app-header"), { childList: true });
  });
  await heightShown(page).fill("6");
  await changes.held[0](refusalFor("access_changed"));
  await expect(page.locator(".view-only-mark")).toBeVisible();
  expect(await page.evaluate(() => window.ranOut)).toBe(true);
  await expect(status(page)).toHaveText("Unsaved 2");
  await expect(rowOf(page, "Wall 2")).toHaveText("Unsaved");
  changes.hold = false;
  await readAgain(page, member);
  await expect(page.locator(".view-only-mark")).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect((await store(playwright, origin, project)).map(({ values }) => values.height)).toEqual([4, 6]);
});

test("Another floor, with a height typed and its field not left: one request, for the wall it was typed for (E01-REQ-63)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await withWall(page, playwright, testInfo, "floors", { clock: true });
  const [{ id }] = await store(playwright, origin, project);
  const [level, other] = [crypto.randomUUID(), crypto.randomUUID()];
  await store(playwright, origin, project, ({ buildings: [building] }) => ({ action: "add", item: "floor", id: level, buildingId: building.id, name: "Level 2" }));
  await store(playwright, origin, project, ({ items: [{ values }] }) => ({ action: "add", item: "obstruction", id: other, floorId: level, values: { type: "wall", name: "Wall 1", points: values.points, height: 2, blocksViews: true } }));
  await open(page, origin, project);
  await chooseWall(page, "Wall 1");
  await stopClock(page);
  await typeOver(page, heightShown(page), "4.5");
  await answered(page, () => press(page.locator(".floor-select", { hasText: "Level 2" })));
  await expect(status(page)).toHaveText("Saved");
  await expect(rowOf(page, "Wall 1")).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(2);
  expect(changes.sent[1].changes).toEqual([{ action: "change", item: "obstruction", id, version: 1, values: { height: 4.5 } }]);
  expect(Object.fromEntries((await store(playwright, origin, project)).map((item) => [item.id, item.values.height]))).toEqual({ [id]: 4.5, [other]: 2 });
});

test("With My account open: an edit then refused is told in that dialog, which hides the page behind it, and not again when it closes", async ({ page, playwright }, testInfo) => {
  const { changes } = await withWall(page, playwright, testInfo, "myaccount");
  changes.hold = true;
  await heightShown(page).fill("4");
  await heightShown(page).press("Enter");
  await expect.poll(() => changes.held.length).toBe(1);
  await page.locator(".account-trigger").click();
  await page.locator(".account-panel").getByRole("button", { name: "My account" }).click();
  const dialog = page.getByRole("dialog", { name: "My account" });
  await expect(dialog).toBeVisible();
  const line = dialog.locator("> [aria-live=polite]");
  await expect(line, "the place is there before the line").toHaveCount(1);
  await changes.held[0](refusalFor("invalid_input"));
  await expect(line).toHaveText("Unsaved 1");
  await expect(told(page)).toHaveText("");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(status(page)).toHaveText("Unsaved 1");
  await expect(told(page)).toHaveText("");
});

test("Undo and redo: a shared project has neither, and the keys change nothing (E01-REQ-47)", async ({ page, playwright }, testInfo) => {
  const { origin, project, changes } = await withWall(page, playwright, testInfo, "undo");
  await answered(page, async () => { await heightShown(page).fill("4"); await heightShown(page).press("Enter"); });
  const buttons = page.getByRole("button", { name: /^(Undo|Redo)$/, includeHidden: true });
  await expect(buttons).toHaveCount(0);
  const keys = ["Control+z", "Meta+z", "Control+y", "Control+Shift+z"];
  await page.evaluate(() => document.activeElement?.blur());
  for (const key of keys) await page.keyboard.press(key);
  await expect(heightShown(page)).toHaveValue("4");
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(2);
  expect((await store(playwright, origin, project)).map(({ values }) => values.height)).toEqual([4]);
});

test("No server: the browser's own project keeps undo and redo, by button and by key, and its own save status; a typed height goes on at once (E01-REQ-47)", async ({ page }, testInfo) => {
  await page.clock.install({ time: Date.now() });
  await openWithoutServer(page, signInServers(testInfo.project.name)[0].origin);
  await expect(page.locator("main.workspace")).toBeVisible();
  await expect(page.locator(".save-state")).toHaveCount(0);
  await expect(page.locator(".draft-status")).toHaveText("Saved locally");
  await clearMap(page);
  await drawWall(page, [0.35, 0.7], [0.45, 0.75]);
  const buttons = page.getByRole("button", { name: /^(Undo|Redo)$/, includeHidden: true });
  await expect(buttons).toHaveCount(2);
  const count = await walls(page).count();
  await chooseWall(page, "Wall 1");
  await expect(page.locator(".barrier-status")).toHaveText("Saved");
  // Each valid key is passed on at once there, as before: the clock stands still.
  await stopClock(page);
  await heightShown(page).fill("4");
  await expect(sidebar(page).locator(".barrier-sidebar-list button", { hasText: "Wall 1" })).toContainText("4 m");
  await page.clock.resume();
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Control+z");
  await expect(heightShown(page)).toHaveValue("3");
  await press(buttons.filter({ visible: true }).first());
  await expect(walls(page)).toHaveCount(count - 1);
  await page.keyboard.press("Control+y");
  await expect(walls(page)).toHaveCount(count);
});
