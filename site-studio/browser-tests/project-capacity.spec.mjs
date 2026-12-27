import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { closeWindow, nav, openWindow } from "./design-walk.mjs";
import { signInServers } from "./playwright.config.mjs";
import { openWithoutServer, person, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import { answered, changesOf, expectAccessible, list, open, openList, openedBy, status, store } from "./wall-helpers.mjs";
import { clearMap, clickMap, field, inspector, press, pressIn, pressTool, sidebar } from "./workspace-helpers.mjs";

// The Capacity and Materials windows of a shared project (story 2.2; E01-REQ-22, 42 to 44, and 02, 20, 62 to 64 for the
// values typed in the Capacity window).

test.describe.configure({ mode: "serial", timeout: 180_000 });
test.use({ actionTimeout: 20_000 });

const SPEC = "projectcapacity";
const COSTS = "Costs are not available yet in a shared project.";
/** A word of a price, a cost, an accessory or labour, the line on costs aside. */
const PRICE_WORDS = /\$|USD|price|cost|accessor|labou?r|allowance|subtotal|estimate/i;

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

async function place(page, tool, at) {
  await pressTool(page, tool);
  await clickMap(page, at);
  await expect(status(page)).toHaveText("Saved");
}
async function placeSwitch(page, at) {
  await press(nav(page, "Equipment"));
  await press(openWindow(page).getByRole("button", { name: "Place 8-port PoE switch" }));
  await clickMap(page, at);
  await expect(status(page)).toHaveText("Saved");
}
/** Two cameras, one of them existing, a switch, and two routes to the switch. */
async function design(page) {
  await place(page, "Camera", [0.3, 0.3]);
  await place(page, "Camera", [0.7, 0.3]);
  await field(inspector(page), "Installation status").selectOption("existing");
  await placeSwitch(page, [0.5, 0.65]);
  for (const from of ["C-01", "C-02"]) {
    await clearMap(page);
    await pressTool(page, "Cable");
    const value = await field(inspector(page), "From device").evaluate((select, label) => [...select.options].find((option) => option.textContent.startsWith(label)).value, from);
    await field(inspector(page), "From device").selectOption(value);
    await pressIn(inspector(page), "Save route");
    await expect(status(page)).toHaveText("Saved");
  }
}
const openCapacity = async (page) => { await press(nav(page, "Capacity")); await expect(openWindow(page)).toHaveAttribute("aria-label", "Capacity planning"); };
const retention = (page) => openWindow(page).getByLabel("Retention days");
const inWindow = (page, name) => openWindow(page).getByLabel(name, { exact: true });
const switches = async (page) => press(openWindow(page).getByRole("button", { name: /^Switches/ }));
const capacitySettings = async (playwright, origin, project) => (await store(playwright, origin, project)).filter(({ item }) => item === "capacity");
const devices = async (playwright, origin, project) => (await store(playwright, origin, project)).filter(({ item }) => item === "device");
const summary = (page) => openWindow(page).locator(".capacity-summary").textContent();

test("Retention and each device's inputs are one change each, the device's own form shows the same, and a second member who opens the project sees the same figures (E01-REQ-42)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "figures", SPEC);
  const changes = await changesOf(page);
  await design(page);
  expect(await capacitySettings(playwright, origin, project)).toEqual([]);
  await openCapacity(page);
  const sent = async (edit) => {
    const before = changes.sent.length;
    await answered(page, edit);
    await expect(status(page)).toHaveText("Saved");
    expect(changes.sent.length, "one operation").toBe(before + 1);
    return changes.sent.at(-1).changes[0];
  };
  const commit = (label, value) => async () => { await inWindow(page, label).fill(value); await inWindow(page, label).press("Enter"); };
  expect(await sent(commit("Retention days", "45"))).toMatchObject({ action: "add", item: "capacity", id: project.id, values: { retentionDays: 45 } });
  await expect(openWindow(page).locator(".capacity-controls .save-state")).toHaveText("Saved");
  expect(await sent(commit("Retention days", "90"))).toMatchObject({ action: "change", item: "capacity", values: { retentionDays: 90 } });
  expect(await sent(commit("C-01 stream bitrate", "6"))).toMatchObject({ item: "device", values: { bitrateMbps: 6 } });
  expect(await sent(commit("C-01 recording time", "50"))).toMatchObject({ item: "device", values: { recordingPercent: 50 } });
  expect(await sent(commit("C-01 PoE allocation", "20"))).toMatchObject({ item: "device", values: { poeWatts: 20 } });
  await switches(page);
  expect(await sent(commit("SW-01 copper ports", "6"))).toMatchObject({ item: "device", values: { copperPorts: 6, poePorts: 6 } });
  expect(await sent(commit("SW-01 PoE ports", "4"))).toMatchObject({ item: "device", values: { poePorts: 4 } });
  expect(await sent(commit("SW-01 total PoE budget", "75"))).toMatchObject({ item: "device", values: { poeBudgetWatts: 75 } });
  expect(await sent(commit("SW-01 max PoE per port", "25"))).toMatchObject({ item: "device", values: { poePerPortWatts: 25 } });
  await expect(openWindow(page).locator(".capacity-device-name .save-state").first()).toHaveText("Saved");
  await expectAccessible(page, "dialog[open]");
  const figures = await summary(page);
  expect(figures).toContain("90 days");
  await closeWindow(page);
  // The camera's own form shows what the window saved.
  await openCapacity(page);
  await press(openWindow(page).getByRole("button", { name: "Locate" }).first());
  await expect(field(inspector(page), "C-01 stream bitrate")).toHaveValue("6");
  await expect(field(inspector(page), "C-01 recording time")).toHaveValue("50");
  await expect(field(inspector(page), "C-01 PoE allocation")).toHaveValue("20");
  expect((await capacitySettings(playwright, origin, project)).map(({ version, values }) => [version, values.retentionDays])).toEqual([[2, 90]]);

  // A second member, in a browser of their own, once the first is closed.
  const reader = await person(playwright, origin, { email: emailFor("reader", testInfo, SPEC), name: "Capacity reader", projects: [{ projectId: project.id, role: "viewer" }] });
  await page.close();
  const context = await browser.newContext();
  try {
    await stayLocal(context);
    await signInThroughApi(context, origin, reader);
    const other = await context.newPage();
    const theirs = await changesOf(other);
    await open(other, origin, project);
    await openCapacity(other);
    expect(await summary(other)).toBe(figures);
    await expect(openWindow(other).locator(".item-values")).toContainText("90 days");
    await expect(openWindow(other).locator("tbody tr").first()).toContainText(/6 Mbps.*50%.*20 W/);
    await switches(other);
    await expect(openWindow(other).locator(".capacity-switch .item-values")).toContainText(/Copper ports6.*PoE ports4.*75 W.*25 W/);
    await expect(openWindow(other).locator("input, .save-state")).toHaveCount(0);
    await other.waitForTimeout(500);
    expect(theirs.sent, "opening sends nothing").toEqual([]);
  } finally {
    await context.close();
  }
});

test("Half typed values count as unsaved, a valid one is sent when the window closes by Escape, and an empty one is dropped with its count (E01-REQ-02, 20, 62 to 64)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "typed", SPEC);
  await design(page);
  const changes = await changesOf(page);
  const held = async () => {
    const [settings] = await capacitySettings(playwright, origin, project);
    const [camera, , network] = await devices(playwright, origin, project);
    return [settings?.values.retentionDays, camera.values.bitrateMbps, network.values.copperPorts];
  };
  const fields = [
    { name: "Retention days", view: null, first: "4", valid: "45", index: 0 },
    { name: "C-01 stream bitrate", view: null, first: "1", valid: "12", index: 1 },
    { name: "SW-01 copper ports", view: /^Switches/, first: "1", valid: "12", index: 2 },
  ];
  const expected = [undefined, 4, 8];
  const openOn = async (view) => {
    await openCapacity(page);
    if (view) await press(openWindow(page).getByRole("button", { name: view }));
  };
  for (const { name, view, valid, index } of fields) {
    // A valid value, sent as the window closes.
    await openOn(view);
    const box = inWindow(page, name);
    await box.fill("");
    await box.pressSequentially(valid.slice(0, 1));
    await expect(status(page)).toHaveText("Unsaved 1");
    await box.pressSequentially(valid.slice(1));
    const before = changes.sent.length;
    await answered(page, () => page.keyboard.press("Escape"));
    await expect(openWindow(page)).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    expect(changes.sent.length, name).toBe(before + 1);
    expected[index] = Number(valid);
    expect(await held(), name).toEqual(expected);
    // An empty one, dropped with its count.
    await openOn(view);
    await inWindow(page, name).fill("");
    await expect(status(page)).toHaveText("Unsaved 1");
    await page.keyboard.press("Escape");
    await expect(openWindow(page)).toHaveCount(0);
    await expect(status(page)).toHaveText("Saved");
    await page.waitForTimeout(500);
    expect(changes.sent.length, `${name}, empty`).toBe(before + 1);
    expect(await held(), `${name}, empty`).toEqual(expected);
    await openOn(view);
    await expect(inWindow(page, name)).toHaveValue(valid);
    await closeWindow(page);
  }
  // Two seconds unchanged send it too, and the text stays.
  await openCapacity(page);
  await answered(page, () => retention(page).fill("60"));
  await expect(retention(page)).toHaveValue("60");
  await expect(status(page)).toHaveText("Saved");
});

test("Unsaved capacity settings are listed, and choosing them opens the Capacity window (E01-REQ-22, 26)", async ({ page, playwright }, testInfo) => {
  await openedBy(page, playwright, testInfo, "listed", SPEC);
  const changes = await changesOf(page);
  changes.hold = true;
  await openCapacity(page);
  await retention(page).fill("45");
  await retention(page).press("Enter");
  await expect(status(page)).toHaveText("Saving 1");
  await closeWindow(page);
  await expect.poll(() => changes.held.length).toBe(1);
  await changes.held[0]({ status: 400, json: { error: { code: "invalid_input", message: "The request is not valid.", field: "changes.0.values.retentionDays" } } });
  await expect(status(page)).toHaveText("Unsaved 1");
  await openList(page);
  await expect(list(page).getByRole("listitem")).toContainText(/Capacity settings.*Unsaved.*not saved: the server did not accept the retention\./);
  await press(list(page).getByRole("button", { name: /Capacity settings/ }));
  await expect(openWindow(page)).toHaveAttribute("aria-label", "Capacity planning");
  await expect(retention(page)).toHaveValue("45");
  await expect(openWindow(page).locator(".capacity-controls .save-state")).toHaveText("Unsaved");
  await expect(openWindow(page).locator(".capacity-controls .save-reason")).toHaveText("not saved: the server did not accept the retention.");
  await expectAccessible(page, "dialog[open] .capacity-controls");
});

test("Materials lists what is proposed and existing and the cable, with no price, cost, accessory or labour and no field for one, for an Editor and a Viewer, and so does its CSV file (E01-REQ-43, 44)", async ({ browser, page, playwright }, testInfo) => {
  const { origin, project } = await openedBy(page, playwright, testInfo, "materials", SPEC);
  const viewer = await person(playwright, origin, { email: emailFor("looker", testInfo, SPEC), name: "Materials viewer", projects: [{ projectId: project.id, role: "viewer" }] });
  const check = async (on) => {
    await press(nav(on, "Materials"));
    const window_ = openWindow(on);
    await expect(window_).toContainText(COSTS);
    const words = (await window_.textContent()).replace(COSTS, "");
    expect(words, "no word of a price").not.toMatch(PRICE_WORDS);
    await expect(window_.locator("input, select, textarea")).toHaveCount(0);
    // Every column is on screen, at a phone's width too.
    const table = window_.locator(".poc-table-wrap");
    if (await table.count()) expect(await table.evaluate((wrap) => wrap.scrollWidth - wrap.clientWidth), "no column out of sight").toBeLessThanOrEqual(0);
    return window_;
  };
  // Empty first.
  let window_ = await check(page);
  await expect(window_).toContainText("No equipment or cable yet");
  await expect(window_.getByRole("button", { name: "Export materials CSV" })).toBeDisabled();
  await closeWindow(page);
  await design(page);
  window_ = await check(page);
  const rows = async (on) => openWindow(on).locator("tbody tr").evaluateAll((all) => all.map((row) => [...row.cells].map((cell) => cell.textContent.trim())));
  const table = await rows(page);
  expect(table.map(([item, proposed, existing]) => [item.replace(/Generic.*|\d+(\.\d+)? m route.*/, ""), proposed.replace(/^[\d.]+ m$/, "metres"), existing])).toEqual([
    ["4 MP varifocal dome", "1 each", "1"], ["8-port PoE switch", "1 each", "0"], ["Cat6 cable", "metres", "—"],
  ]);
  await expectAccessible(page, "dialog[open]");
  const csvOf = async (on) => {
    const download = on.waitForEvent("download");
    await openWindow(on).getByRole("button", { name: "Export materials CSV" }).click();
    return readFileSync(await (await download).path(), "utf8").split("\r\n");
  };
  const csv = await csvOf(page);
  expect(csv[0]).toBe('"Item","Category","Proposed quantity","Existing quantity","Unit"');
  expect(csv.slice(1, -1).map((line) => line.split(",").length)).toEqual([5, 5, 5]);
  expect(csv.join()).not.toMatch(PRICE_WORDS);

  const context = await browser.newContext();
  try {
    await stayLocal(context);
    await signInThroughApi(context, origin, viewer);
    const other = await context.newPage();
    await open(other, origin, project);
    await check(other);
    expect(await rows(other)).toEqual(table);
    await expectAccessible(other, "dialog[open]");
    expect(await csvOf(other)).toEqual(csv);
  } finally {
    await context.close();
  }
  await expect(sidebar(page)).toBeAttached();
});

test("No server: an accessory line is added to the estimate, edited, and is in the materials CSV with its price (the Sites package keeps costs)", async ({ page }, testInfo) => {
  await openWithoutServer(page, signInServers(testInfo.project.name)[0].origin);
  await press(nav(page, "Materials"));
  const window_ = openWindow(page);
  await pressIn(window_, "Add accessory");
  await window_.getByLabel("Description").fill("Junction box");
  await window_.getByLabel("Unit cost (USD)").fill("12");
  await pressIn(window_, "Add line");
  await expect(window_.getByRole("row", { name: /Junction box/ })).toContainText("$12.00");
  await pressIn(window_, "Edit Junction box");
  await window_.getByLabel("Quantity").fill("3");
  await pressIn(window_, "Save changes");
  await expect(window_.getByRole("row", { name: /Junction box/ })).toContainText("$36.00");
  const download = page.waitForEvent("download");
  await window_.getByRole("button", { name: "Export materials CSV" }).click();
  const csv = readFileSync(await (await download).path(), "utf8").split("\r\n");
  expect(csv[0]).toContain('"Unit cost (USD)","Line total (USD)"');
  expect(csv).toContain('"Junction box","accessory",3,0,"each",12,36');
});
