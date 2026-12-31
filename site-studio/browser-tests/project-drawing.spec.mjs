import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { pdf, png } from "./drawing-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { person, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import {
  answered, changesOf, expectAccessible, holdTimers, list, markOf, open, openList, openedBy, rows, sentBy, status, store, withoutChecks,
} from "./wall-helpers.mjs";
import { centreOf, clearMap, clickMap, drag, field, inspector, map, mapStill, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// A drawing in a shared project (story 2.2; E01-REQ-22, 37 to 41, 56): where it lies is saved by itself, the drawing is
// not, and the page says so; imported again after a reload, it takes its saved place and nothing is sent.

test.describe.configure({ mode: "serial", timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const SPEC = "projectdrawing";
const SAVED_LINE = "Position saved. The drawing itself is not saved yet.";
const missing = (name) => `${name} is placed on this floor, but the drawing is not saved yet. Import it again to see it.`;
const missingForViewer = (name) => `${name} is placed on this floor, but drawings are not saved yet.`;
const planImage = (page) => page.locator(".physec-plan-image img");
const said = (place) => place.locator(".drawing-line");
const planRow = (page) => sidebar(page).locator(".plan-row");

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
const choosePlan = async (page) => { await press(planRow(page).locator(".plan-select")); await openProperties(page); };
const tab = (page, name) => press(inspector(page).getByRole("tab", { name, includeHidden: true }));
const importFile = (page, file) => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(file);
/** Imports the page `number` of a PDF, with its password when it has one. */
async function importPage(page, file, number = 1, password) {
  await importFile(page, file);
  if (password) {
    await page.getByLabel("PDF password").fill(password);
    await page.getByRole("button", { name: "Unlock PDF" }).click();
  }
  if (number > 1) await page.getByRole("button", { name: `Select page ${number}` }).click();
  await page.getByRole("button", { name: `Use page ${number}` }).click();
}
const placements = async (playwright, origin, project) => (await store(playwright, origin, project)).filter(({ item }) => item === "placement");
const valuesOf = async (playwright, origin, project) => (await placements(playwright, origin, project))[0].values;
/** Every request the page makes from here on, with its address and its body. */
function requestsOf(page) {
  const made = [];
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) made.push(`${request.url()} ${request.postData() ?? ""}`);
  });
  return made;
}
/** Everything the browser keeps for this address: its two stores of text and every record of every database. */
const kept = (page) => page.evaluate(async () => {
  const all = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage }), document.cookie];
  const ask = (request) => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  for (const { name } of await indexedDB.databases()) {
    const database = await ask(indexedDB.open(name));
    for (const table of database.objectStoreNames) all.push(JSON.stringify(await ask(database.transaction(table).objectStore(table).getAll())));
    database.close();
  }
  return all.join("\n");
});

test("An import, a drag, rotation, width, opacity, the lock and a two-point alignment with its undo are one change each, the page says that the drawing is not saved, and no request and nothing kept holds the drawing or a PDF's password (E01-REQ-01 to 04, 37; INV-2, INV-5)", async ({ page, playwright }, testInfo) => {
  const requests = requestsOf(page);
  const { origin, project } = await openedBy(page, playwright, testInfo, "saved", SPEC);
  const changes = await changesOf(page);
  await holdTimers(page, 2000);
  const image = png("Ground.png", 300, 200);
  await answered(page, () => importFile(page, image));
  await expect(status(page)).toHaveText("Saved");
  await openProperties(page);
  await expect(markOf(page)).toHaveText("Saved");
  await expect(said(inspector(page))).toHaveText(SAVED_LINE);
  // The whole line, on a phone too: none of it is cut off.
  expect(await said(inspector(page)).evaluate((line) => line.scrollWidth <= line.clientWidth)).toBe(true);
  await expect(said(planRow(page))).toHaveText(SAVED_LINE);
  await expect(planRow(page).locator(".save-state")).toHaveText("Saved");
  await expectAccessible(page, ".drawing-line");

  /** Makes one edit, and answers what of the placement it sent. */
  async function sent(edit) {
    const before = changes.sent.length;
    await answered(page, edit);
    await expect(status(page)).toHaveText("Saved");
    expect(await sentBy(page, changes), "one change").toBe(before + 1);
    const [change] = changes.sent.at(-1).changes;
    expect([change.item, change.action]).toEqual(["placement", "change"]);
    return change.values;
  }
  await clearMap(page);
  const dragged = await sent(async () => drag(page, await centreOf(page.getByRole("button", { name: "Move site plan" }).first()), [30, 20]));
  expect(Object.keys(dragged).sort()).toEqual(["lat", "lng"]);
  await choosePlan(page);
  expect(await sent(async () => { await field(inspector(page), "Rotation").fill("12"); await field(inspector(page), "Rotation").blur(); })).toEqual({ rotation: 12 });
  expect(Object.keys(await sent(async () => { await field(inspector(page), "Width").fill("70"); await field(inspector(page), "Width").blur(); })).sort()).toEqual(["height", "width"]);
  const slider = inspector(page).locator("#opacity");
  // In the middle of the properties: on a phone the map's attribution lies over their bottom edge.
  await slider.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const faded = await sent(async () => {
    const box = await slider.boundingBox();
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 8 });
    // Shown while it is held, and not sent.
    await expect(page.locator(".physec-plan-image")).not.toHaveCSS("opacity", "0.75");
    await expect(status(page)).toHaveText("Unsaved 1");
    await page.mouse.up();
  });
  expect(Object.keys(faded)).toEqual(["opacity"]);
  expect(await sent(() => pressIn(inspector(page), "Lock alignment"))).toEqual({ locked: true });
  expect(await sent(() => pressIn(inspector(page), "Unlock alignment"))).toEqual({ locked: false });

  const before = await valuesOf(playwright, origin, project);
  const count = changes.sent.length;
  await pressIn(inspector(page), "Two-point alignment");
  // Two places on the drawing and then two on the map, given to the map itself: on a phone the guide lies over most of it.
  const pick = async (locator, [fx, fy]) => {
    await mapStill(page);
    const box = await locator.boundingBox();
    await map(page).evaluate((element, [clientX, clientY]) => {
      for (const type of ["mousedown", "mouseup", "click"]) element.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY }));
    }, [box.x + box.width * fx, box.y + box.height * fy]);
    await page.waitForTimeout(350);
  };
  const image2 = page.locator(".physec-plan-image");
  for (const [number, part] of [[1, 0.35], [2, 0.65]]) {
    await expect(async () => {
      await pick(image2, [part, part]);
      await expect(page.locator(".inspector")).toContainText(`Point ${number} selected`, { timeout: 1000 });
    }).toPass();
  }
  await pressIn(inspector(page), "Match building");
  await pick(map(page), [0.4, 0.4]);
  await pick(map(page), [0.62, 0.6]);
  await expect(inspector(page).getByRole("button", { name: "Apply alignment", includeHidden: true })).toHaveCount(1);
  expect(await sentBy(page, changes), "nothing while it is previewed").toBe(count);
  await sent(() => pressIn(inspector(page), "Apply alignment"));
  const aligned = await valuesOf(playwright, origin, project);
  expect([aligned.lat, aligned.lng, aligned.width]).not.toEqual([before.lat, before.lng, before.width]);
  await choosePlan(page);
  await sent(() => pressIn(inspector(page), "Undo last alignment"));
  const undone = await valuesOf(playwright, origin, project);
  expect([undone.lat, undone.lng, undone.width, undone.height, undone.rotation]).toEqual([before.lat, before.lng, before.width, before.height, before.rotation]);

  // A PDF with a password, on the same floor: another drawing, placed as a new one.
  const password = randomBytes(12).toString("base64url");
  const before3 = changes.sent.length;
  await answered(page, () => importPage(page, pdf("Locked.pdf", 2, password), 2, password));
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(before3 + 1);
  const held = await valuesOf(playwright, origin, project);
  expect([held.filename.value, held.filename.source, held.sourcePdf.pageNumber, held.sourcePdf.pageCount, held.sourcePdf.pageLabel.source]).toEqual(["Locked.pdf · Page 2", "file_name", 2, 2, "pdf_text"]);

  const shown = await planImage(page).getAttribute("src");
  expect(shown.startsWith("data:image/")).toBe(true);
  const secrets = ["data:image", image.buffer.toString("base64").slice(0, 40), shown.slice(-60), password];
  const everything = `${requests.join("\n")}\n${await kept(page)}`;
  for (const [n, secret] of secrets.entries()) expect(everything.includes(secret), `secret ${n} is in no request and nothing kept`).toBe(false);
  // The requests that were looked through are the ones that saved.
  expect(requests.filter((request) => request.includes("/api/v1/project/change")).length).toBe(changes.sent.length);
});

test("After a reload the drawing is named as missing, to another Editor and to a Viewer too, in the list of floors, the sidebar and the properties, and nowhere is it said that there is no drawing (E01-REQ-38, 41)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "missing", SPEC);
  await changesOf(page);
  await answered(page, () => importFile(page, png("Ground.png", 300, 200)));
  await expect(status(page)).toHaveText("Saved");
  // Far from where the map usually starts.
  await openProperties(page);
  await answered(page, async () => { await field(inspector(page), "Latitude").fill("51.50100"); await field(inspector(page), "Latitude").blur(); });
  await answered(page, async () => { await field(inspector(page), "Longitude").fill("-0.12400"); await field(inspector(page), "Longitude").blur(); });
  await expect(status(page)).toHaveText("Saved");
  // A camera, so that the default analysis area has percentages, and the floor no card over its map.
  await clearMap(page);
  await pressTool(page, "Camera");
  await answered(page, () => clickMap(page, [0.5, 0.5]));
  await expect(status(page)).toHaveText("Saved");
  /** A floor opens at its placement (E01-REQ-41): the map's tiles are those around it. */
  const atPlacement = (on) => expect.poll(() => on.evaluate(() => [...document.querySelectorAll(".leaflet-tile")].map((tile) => tile.getAttribute("src")).join(" "))).toMatch(/\/19\/2619\d\d\/1743\d\d\.png/);
  /** The source of the default area and what is covered of it, as the map's card says them. */
  const analysed = async () => {
    await pressTool(page, "Coverage");
    const card = page.locator(".coverage-map-card");
    await expect(card).toContainText("Site plan extent");
    return (await card.locator("p").innerText()).replace(/\s+/g, " ");
  };
  const with_ = await analysed();
  expect(with_).toMatch(/\d+% covered/);
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  const line = missing("Ground.png");
  await atPlacement(page);
  // The same without the image (E01-REQ-40), and the map itself names the drawing (E01-REQ-38).
  expect(await analysed()).toBe(with_);
  await press(page.locator(".app-header .brand"));
  await expect(page.locator(".map-hint")).toContainText(line);
  // Where a card would lie over it, on a phone, it is not drawn half under the card.
  const isNarrow = page.viewportSize().width <= 850;
  await expect(page.locator(".coverage-map-card")).toHaveCount(1);
  await expect(page.locator(".map-hint")).toBeVisible({ visible: !isNarrow });

  async function says(on, text) {
    await expect(planImage(on)).toHaveCount(0);
    await expect(said(sidebar(on).locator(".floor-item-wrap"))).toHaveText(text);
    await expect(sidebar(on).locator(".floor-select")).toHaveAttribute("aria-label", /drawing not saved/);
    await expect(planRow(on)).toContainText("Ground.png");
    await expect(said(planRow(on))).toHaveText(text);
    await choosePlan(on);
    await expect(said(inspector(on).locator(".inspector-header"))).toHaveText(text);
    await expect(on.locator("body")).not.toContainText(/no drawing/i);
    await expect(on.locator('[aria-label*="no drawing" i]')).toHaveCount(0);
    await expectAccessible(on, ".drawing-line");
  }
  await says(page, line);
  await expect(inspector(page).getByRole("button", { name: "Import drawing", exact: true, includeHidden: true })).not.toHaveCount(0);
  await expect(inspector(page).getByRole("button", { name: "Two-point alignment", includeHidden: true })).toBeDisabled();

  const second = await person(playwright, origin, { email: emailFor("missingtwo", testInfo, SPEC), name: "Walls missingtwo", projects: [{ projectId: project.id, role: "editor" }] });
  const viewer = await person(playwright, origin, { email: emailFor("missingview", testInfo, SPEC), name: "Walls missingview", projects: [{ projectId: project.id, role: "viewer" }] });
  for (const [who, text] of [[second, line], [viewer, missingForViewer("Ground.png")]]) {
    const context = await browser.newContext();
    try {
      await stayLocal(context);
      const other = await context.newPage();
      await signInThroughApi(context, origin, who);
      await open(other, origin, project);
      await atPlacement(other);
      await says(other, text);
      if (who === viewer) {
        await expect(other.locator("body")).not.toContainText("Import it again");
        await expect(other.getByRole("button", { name: /import/i, includeHidden: true })).toHaveCount(0);
        await expect(planRow(other).locator(".plan-meta")).toBeHidden();
      }
    } finally {
      await context.close();
    }
  }
  expect((await placements(playwright, origin, project))[0].version).toBe(3);
});

test("The same image, or the same PDF and page, imported again takes the saved place, name, opacity, lock and hidden state and sends nothing; other proportions send the height alone; another page or file is a new drawing, sent once (E01-REQ-39)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "again", SPEC);
  let changes = await changesOf(page);
  await holdTimers(page, 2000);
  const image = png("Ground.png", 300, 200);
  const reload = async () => {
    await page.reload();
    await expect(page.locator("main.workspace")).toBeVisible();
    await expect(planImage(page)).toHaveCount(0);
    // With nothing else on the floor, the card over the map names the drawing.
    await expect(page.locator(".blank-floor-card p")).toContainText("is placed on this floor, but the drawing is not saved yet.");
    changes = await changesOf(page);
  };
  /** Imports, and answers the changes it sent. */
  async function imported(run, sends) {
    const before = changes.sent.length;
    if (sends) await answered(page, run);
    else await run();
    await expect(page.locator(".toast")).toContainText(/imported/i);
    await expect(status(page)).toHaveText("Saved");
    expect((await sentBy(page, changes)) - before).toBe(sends);
    return changes.sent.slice(before).map(({ changes: [change] }) => change);
  }
  await imported(() => importFile(page, image), 1);
  await openProperties(page);
  await tab(page, "Details");
  await answered(page, async () => { await field(inspector(page), "Plan name").fill("East wing"); await field(inspector(page), "Plan name").blur(); });
  await tab(page, "Alignment");
  await answered(page, () => pressIn(inspector(page), "Hide plan"));
  await answered(page, () => pressIn(inspector(page), "Lock alignment"));
  const saved = await placements(playwright, origin, project);

  await reload();
  await imported(() => importFile(page, image), 0);
  await expect(page.locator(".toast")).toContainText("Drawing imported again at its saved place.");
  // Saved as hidden, it stays hidden, with the button that shows it.
  await expect(planImage(page)).toHaveCount(0);
  await openProperties(page);
  await expect(inspector(page).getByRole("heading", { level: 1 })).toHaveText("East wing");
  await expect(said(inspector(page))).toHaveText(SAVED_LINE);
  await expect(inspector(page).getByRole("button", { name: "Unlock alignment", includeHidden: true })).toHaveCount(1);
  await answered(page, () => pressIn(inspector(page), "Show plan"));
  await expect(planImage(page)).toHaveCount(1);
  expect(changes.sent.at(-1).changes[0].values).toEqual({ visible: true });
  await answered(page, () => pressIn(inspector(page), "Unlock alignment"));

  // The same name with other proportions: the saved place and width, the new image's height.
  await reload();
  const [taller] = await imported(() => importFile(page, png("Ground.png", 300, 300)), 1);
  expect([taller.action, taller.values]).toEqual(["change", { height: saved[0].values.width }]);
  const after = await valuesOf(playwright, origin, project);
  expect([after.lat, after.lng, after.width, after.rotation, after.name.value]).toEqual([saved[0].values.lat, saved[0].values.lng, saved[0].values.width, 0, "East wing"]);

  // Another file.
  await reload();
  const [other] = await imported(() => importFile(page, png("Level.png", 300, 200)), 1);
  expect([other.action, other.values.name, other.values.filename, other.values.opacity]).toEqual(["change", "Level", "Level.png", undefined]);
  expect((await valuesOf(playwright, origin, project)).name).toMatchObject({ value: "Level", source: "file_name" });

  // A PDF's page: the same again sends nothing, and another page of it is a new drawing.
  const set = pdf("Set.pdf", 3);
  await imported(() => importPage(page, set, 2), 1);
  const page2 = await valuesOf(playwright, origin, project);
  await reload();
  await imported(() => importPage(page, set, 2), 0);
  await expect(planImage(page)).toHaveCount(1);
  await reload();
  const [third] = await imported(() => importPage(page, set, 3), 1);
  expect([third.values.filename, third.values.sourcePdf.pageNumber]).toEqual(["Set.pdf · Page 3", 3]);
  expect(page2.sourcePdf.pageNumber).toBe(2);
});

test("The plan's name, rotation, width, latitude and longitude count while typed, are sent once and wait while not valid; the opacity slider by keys is one change; an unsaved placement is chosen from another floor; only a floor with a placement offers to move its drawing (E01-REQ-02, 20, 22, 56, 62 to 64)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "typed", SPEC);
  await store(playwright, origin, project, ({ buildings: [building] }) => ({ action: "add", item: "floor", id: crypto.randomUUID(), buildingId: building.id, name: "Level 2" }));
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  const changes = await changesOf(page);
  await holdTimers(page, 2000);
  const bringHere = page.getByRole("button", { name: "Bring plan here", includeHidden: true });
  async function locate() {
    await clearMap(page);
    await page.getByLabel("Search address or coordinates").fill("41.8899, -87.6367");
    await press(page.getByRole("button", { name: "Search property", includeHidden: true }));
    await expect(page.locator(".property-actions")).toBeVisible();
  }
  await locate();
  await expect(bringHere).toHaveCount(0);
  await press(page.getByRole("button", { name: "Dismiss located property" }));

  await answered(page, () => importFile(page, png("Ground.png", 300, 200)));
  await expect(status(page)).toHaveText("Saved");
  await locate();
  await answered(page, () => press(bringHere));
  expect(Object.keys(changes.sent.at(-1).changes[0].values).sort()).toEqual(["lat", "lng", "opacity"]);
  await expect(status(page)).toHaveText("Saved");

  /** Types `good`, sent once when the field is left; then `bad`, which is neither sent nor corrected before that. */
  async function typed(name, good, bad, { shows = good, sheet = "Alignment" } = {}) {
    await choosePlan(page);
    await tab(page, sheet);
    const box = field(inspector(page), name);
    const sent = changes.sent.length;
    await box.fill(good);
    await expect(status(page), `typing ${name}`).toHaveText("Unsaved 1");
    expect(await sentBy(page, changes)).toBe(sent);
    await answered(page, () => box.blur());
    await expect(status(page)).toHaveText("Saved");
    await expect(box).toHaveValue(shows);
    expect(changes.sent.length).toBe(sent + 1);
    if (bad === undefined) return;
    await box.fill(bad);
    await expect(status(page), `typing ${bad}`).toHaveText("Unsaved 1");
    await expect(box).toHaveValue(bad);
    expect(await sentBy(page, changes)).toBe(sent + 1);
    // Left empty, it takes its earlier value and nothing is sent.
    await box.fill("");
    await box.blur();
    await expect(status(page)).toHaveText("Saved");
    await expect(box).toHaveValue(shows);
    expect(await sentBy(page, changes)).toBe(sent + 1);
  }
  await typed("Plan name", "East wing", undefined, { sheet: "Details" });
  await typed("Rotation", "15", "200", { shows: "15" });
  await typed("Width", "60", "2");
  await typed("Latitude", "41.89000", "90");
  await typed("Longitude", "-87.63600", "-200");
  // Out of range when the field is left: the nearest limit, as with no server.
  await answered(page, async () => { await field(inspector(page), "Rotation").fill("200"); await field(inspector(page), "Rotation").blur(); });
  await expect(field(inspector(page), "Rotation")).toHaveValue("180");

  await expect(status(page)).toHaveText("Saved");
  const slider = inspector(page).locator("#opacity");
  const before = changes.sent.length;
  await slider.focus();
  for (let turn = 0; turn < 3; turn += 1) await page.keyboard.press("ArrowLeft");
  await expect(status(page)).toHaveText("Unsaved 1");
  expect(await sentBy(page, changes)).toBe(before);
  await answered(page, () => slider.blur());
  expect([changes.sent.length - before, changes.sent.at(-1).changes[0].values]).toEqual([1, { opacity: 0.47 }]);

  // Held on its way, and chosen in the list from another floor.
  await expect(status(page)).toHaveText("Saved");
  changes.hold = true;
  await pressIn(inspector(page), "Lock alignment");
  await expect(status(page)).toHaveText("Saving 1");
  await expect(said(inspector(page))).toHaveText("The drawing itself is not saved yet.");
  await press(page.locator(".floor-select", { hasText: "Level 2" }));
  await locate();
  await expect(bringHere).toHaveCount(0);
  await press(page.getByRole("button", { name: "Dismiss located property" }));
  await openList(page);
  await expect(rows(page)).toHaveText([/East wing.*Drawing · Building A/]);
  await rows(page).first().locator(".save-list-item").click();
  await expect(list(page)).toHaveCount(0);
  await expect(inspector(page).getByRole("heading", { level: 1 })).toHaveText("East wing");
  await expect(inspector(page).getByRole("heading", { level: 1 })).toBeFocused();
  await expect(sidebar(page).locator(".floor-row.is-active")).toContainText("Ground floor");
  await expect(markOf(page)).toHaveText("Saving");
});

test("A width typed with more decimals than the field shows stays as typed when it is sent after two seconds, and the next key goes on from it (E01-REQ-64)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "typedon", SPEC);
  const changes = await changesOf(page);
  await answered(page, () => importFile(page, png("Ground.png", 300, 200)));
  await expect(status(page)).toHaveText("Saved");
  await openProperties(page);
  const width = field(inspector(page), "Width");
  await answered(page, () => width.fill("45.72"));
  await expect(status(page)).toHaveText("Saved");
  await expect(width).toHaveValue("45.72");
  await answered(page, () => width.pressSequentially("5"));
  await expect(width).toHaveValue("45.725");
  expect(changes.sent.slice(-2).map(({ changes: [change] }) => change.values.width)).toEqual([45.72, 45.725]);
  expect((await valuesOf(playwright, origin, project)).width).toBe(45.725);
  // Taken off again, digit by digit: each is compared with the number last sent, not with the one the field would show.
  await expect(status(page)).toHaveText("Saved");
  await answered(page, () => width.press("Backspace"));
  await expect(status(page)).toHaveText("Saved");
  await answered(page, () => width.press("Backspace"));
  await expect(width).toHaveValue("45.7");
  await expect(status(page)).toHaveText("Saved");
  expect((await valuesOf(playwright, origin, project)).width).toBe(45.7);
  // Left with no new key, nothing is sent.
  const sent = changes.sent.length;
  await width.blur();
  expect(await sentBy(page, changes)).toBe(sent);
});

test("Two Editors import a floor's first drawing: the one refused reads the whole reason in the drawing's properties; a plan with no name is headed by its file (E01-REQ-21, 26; axe)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "firsttwo", SPEC);
  const second = await person(playwright, origin, { email: emailFor("secondfirst", testInfo, SPEC), name: "Walls secondfirst", projects: [{ projectId: project.id, role: "editor" }] });
  const context = await browser.newContext();
  try {
    await stayLocal(context);
    await signInThroughApi(context, origin, second);
    const other = await context.newPage();
    await open(other, origin, project);
    // A check would tell the page of the change before the edit is made (version 6 story 2.4), so none is answered.
    await withoutChecks(other);
    await answered(page, () => importFile(page, png("Ground.png", 300, 200)));
    await expect(status(page)).toHaveText("Saved");
    await importFile(other, png("Mine.png", 300, 200));
    await expect(status(other)).toHaveText("Unsaved 1");
    await openProperties(other);
    const reason = inspector(other).locator(".save-reason");
    await expect(reason).toHaveText("not saved: someone else changed this. Reload the page to see the latest. Reloading loses your edit.");
    expect(await reason.evaluate((line) => line.scrollWidth <= line.clientWidth), "none of the reason is cut off").toBe(true);
    await expectAccessible(other, ".drawing-inspector-header :is(.save-reason, .drawing-line, .save-state)");
  } finally {
    await context.close();
  }
  await openProperties(page);
  await tab(page, "Details");
  await answered(page, async () => { await field(inspector(page), "Plan name").fill(""); await field(inspector(page), "Plan name").blur(); });
  await expect(inspector(page).getByRole("heading", { level: 1 })).toHaveText("Ground.png");
});

test("The map's line of a missing drawing lies whole inside the map however long the file's name, and covers no control of it (E01-REQ-38)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "longname", SPEC);
  const name = "E-101 First floor security plan - issued for construction.pdf";
  await answered(page, () => importPage(page, pdf(name, 3), 3));
  await expect(status(page)).toHaveText("Saved");
  // A reader, so that the floor has no card over its map.
  await clearMap(page);
  await pressTool(page, "Reader");
  await answered(page, () => clickMap(page, [0.5, 0.6]));
  await expect(status(page)).toHaveText("Saved");
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  await clearMap(page);
  const hint = page.locator(".map-hint");
  await expect(hint).toContainText(missing(`${name} · Page 3`));
  const [box, within] = [await hint.boundingBox(), await page.locator(".map-viewport").boundingBox()];
  expect(box.x >= within.x && box.x + box.width <= within.x + within.width && box.y + box.height <= within.y + within.height, "inside the map").toBe(true);
  expect(await hint.locator("span").evaluate((line) => line.scrollWidth <= line.clientWidth), "no word cut off").toBe(true);
  const covered = await page.locator(".map-viewport").evaluate((map) => [...map.querySelectorAll("button, input, select")].filter((control) => {
    const at = control.getBoundingClientRect();
    return at.width && document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)?.closest(".map-hint");
  }).map((control) => control.getAttribute("aria-label") || control.textContent));
  expect(covered, "controls under the line").toEqual([]);
});

test("Two-point alignment on a phone shows the whole width of a 140 m drawing, large enough to choose two points on, at map heights from 359 to 540 px, with no jump of size; on a lower map the address search is away while they are chosen (E01-REQ-37)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "heights", SPEC);
  await page.setViewportSize({ width: 390, height: 700 });
  await answered(page, () => importFile(page, png("Ground.png", 400, 300)));
  await expect(status(page)).toHaveText("Saved");
  const heightOfMap = async () => (await map(page).boundingBox()).height;
  const widths = [];
  for (const height of [359, 360, 419, 420, 460, 540]) {
    // What lies above the map takes another height at some window heights, so it is corrected until it fits.
    await expect(async () => {
      await page.setViewportSize({ width: 390, height: page.viewportSize().height + Math.round(height - (await heightOfMap())) });
      expect(Math.abs((await heightOfMap()) - height), `a map ${height} px high`).toBeLessThan(1);
    }).toPass();
    await choosePlan(page);
    await pressIn(inspector(page), "Two-point alignment");
    await expect(page.locator(".alignment-points")).toBeVisible();
    await page.waitForTimeout(300);
    await mapStill(page);
    const [drawing, within] = [await page.locator(".physec-plan-image").boundingBox(), await map(page).boundingBox()];
    expect(drawing.x >= within.x && drawing.x + drawing.width <= within.x + within.width, `${height}: the whole width is on the map`).toBe(true);
    expect(drawing.width, `${height}: large enough to choose two points on`).toBeGreaterThan(140);
    // Two points of it are chosen with the mouse, below the search box and above the guide.
    for (const [count, across, down] of [[1, 0.25, 0.6], [2, 0.75, 0.65]]) {
      // No tile loads in these tests, and the map says so over its middle.
      await clearMap(page);
      await page.mouse.click(drawing.x + drawing.width * across, drawing.y + drawing.height * down);
      await expect(page.locator(".alignment-points .picked"), `${height}: point ${count}`).toHaveCount(count);
      await page.waitForTimeout(350);
    }
    widths.push(drawing.width);
    await pressIn(inspector(page), "Cancel two-point alignment");
  }
  expect(Math.max(...widths) - Math.min(...widths), `one size at these heights: ${widths}`).toBeLessThan(2);

  // A lower map shows the drawing smaller: the address search makes way while its points are chosen.
  await page.setViewportSize({ width: 375, height: 548 });
  expect(await heightOfMap()).toBeLessThan(300);
  const search = page.getByLabel("Search address or coordinates");
  await search.fill("Test Hall");
  await choosePlan(page);
  await pressIn(inspector(page), "Two-point alignment");
  await expect(page.locator(".alignment-points")).toBeVisible();
  await expect(search).toBeHidden();
  await page.waitForTimeout(300);
  await mapStill(page);
  const small = await page.locator(".physec-plan-image").boundingBox();
  for (const [count, across] of [[1, 0.15], [2, 0.75]]) {
    await clearMap(page);
    await page.mouse.click(small.x + small.width * across, small.y + small.height * 0.6);
    await expect(page.locator(".alignment-points .picked"), `low map: point ${count}`).toHaveCount(count);
    await page.waitForTimeout(350);
  }
  await pressIn(inspector(page), "Match building");
  await expect(search).toBeVisible();
  await expect(search).toHaveValue("Test Hall");
  await pressIn(inspector(page), "Back");
  await expect(search).toBeHidden();
  await pressIn(inspector(page), "Cancel");
  await expect(search).toBeVisible();
  await expect(search).toHaveValue("Test Hall");
});

test("A PDF that cannot be read says so and offers another file, and a PDF of many pages shows its thumbnails in turns: none of it saves anything (E01-REQ-48)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "unread", SPEC);
  const changes = await changesOf(page);
  await importFile(page, { name: "Broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a PDF") });
  const window_ = page.locator("dialog.modal[open]");
  await expect(window_.getByRole("alert")).toContainText("Unable to open this PDF");
  await pressIn(window_, "Choose another file");
  await expect(page.getByRole("dialog", { name: "Bring your site into focus" })).toBeVisible();
  await pressIn(page.locator("dialog.modal[open]"), "Close dialog");
  await importFile(page, pdf("Many.pdf", 8));
  const next = window_.getByRole("button", { name: "Next page thumbnails" });
  await expect(next).toBeEnabled();
  await press(next);
  await expect(window_).toContainText("7–8 of 8");
  await press(window_.getByRole("button", { name: "Previous page thumbnails" }));
  await expect(window_).toContainText("1–6 of 8");
  await pressIn(window_, "Cancel");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(status(page)).toHaveText("Saved");
  expect(await sentBy(page, changes)).toBe(0);
});
