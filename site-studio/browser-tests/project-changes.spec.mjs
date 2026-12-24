import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, buildings, person, placeNamedDevice, secondServerProjects, setUpSecondServer, showBuildings, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";

// Buildings and floors saved for everyone (Story 2.1, story 3; E01-REQ-13, 14, 23, 29 to 31, 35) in the workspace,
// against the real built Worker. Real projects, accounts and memberships are made on each browser project's second
// sign-in server, through the routes. Every password here is made up for the test; none is printed.

test.describe.configure({ mode: "serial", timeout: 120_000 });

const APP = { "x-site-survey-design": "1" };
const CHANGE_PATH = "/api/v1/project/change";
const DAY = 24 * 60 * 60 * 1000;

const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "projectchanges");
const field = (page) => buildings(page).getByRole("textbox");
const refusal = (page) => buildings(page).getByRole("alert");
const buildingNames = (page) => buildings(page).locator(".floor-building-toggle > span");
/** The floor shown on the map, with the building it is listed under. */
const shownFloor = (page) => buildings(page).locator(".floor-building-group", { has: page.locator('.floor-select[aria-current="page"]') });
async function expectShown(page, building, floor) {
  await showBuildings(page);
  await expect(buildings(page).locator('.floor-select[aria-current="page"]')).toHaveCount(1);
  await expect(shownFloor(page).locator(".floor-building-toggle > span")).toHaveText(building);
  await expect(shownFloor(page).locator('.floor-select[aria-current="page"] .floor-row-copy > strong')).toHaveText(floor);
}
/** Holds the page's next changes back until the function answered is called. */
async function holdChanges(page) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, async (route) => { await held; await route.continue(); });
  return release;
}
/** On a phone the project panel and the properties lie over the map. */
async function clearMap(page) {
  for (const name of ["Project & layers", "Properties"]) {
    const panel = page.getByRole("button", { name, exact: true });
    if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) === "true") await panel.click();
  }
}
/** Where a device is put so that neither the coverage card nor a notice lies over it. */
const clearPlace = (page) => (page.viewportSize().width > 850 ? { x: 400, y: 260 } : { x: 270, y: 240 });
const deviceAt = async (device) => { const box = await device.boundingBox(); return [Math.round(box.x + 16), Math.round(box.y + 16)]; };
const floorNames = (page) => buildings(page).locator(".floor-row-copy > strong");
/** Every change the page sends, as sent. */
function changesOf(page) {
  const sent = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === CHANGE_PATH) sent.push(request.postDataJSON()); });
  return sent;
}

async function manage(page) {
  await showBuildings(page);
  const button = buildings(page).getByRole("button", { name: "Manage" });
  if (await button.isVisible()) await button.click();
}
/** Opens one of the forms, types `name` and sends it with Enter. */
async function submit(page, control, name) {
  await manage(page);
  await buildings(page).getByRole("button", { name: control, exact: true }).first().click();
  await field(page).fill(name);
  await field(page).press("Enter");
}
const openProject = async (page, origin, project) => {
  await page.goto(`${origin}/projects/${project.id}`);
  await manage(page);
};
/** The form still holds `typed`, with `reason` after "not saved:". */
async function expectNotSaved(page, typed, reason, { focused = true } = {}) {
  await expect(refusal(page)).toHaveText(`not saved: ${reason}`);
  await expect(field(page)).toHaveValue(typed);
  await expect(field(page)).toBeEnabled();
  if (focused) await expect(field(page), "the field has the focus again").toBeFocused();
}
/** Renames the project's only floor as SECOND, from outside the page. */
async function renamedMeanwhile(playwright, origin, project, name) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { floors: [floor] } = await (await admin.get(`${origin}/api/v1/project?id=${project.id}`, { headers: APP })).json();
    const saved = await admin.post(`${origin}${CHANGE_PATH}`, {
      headers: { origin, ...APP },
      data: {
        projectId: project.id, accountId, operationId: `${new Date().toISOString().slice(0, 19)}Z.${crypto.randomUUID()}`,
        changes: [{ action: "rename", item: "floor", id: floor.id, version: floor.version, name }],
      },
    });
    expect(saved.status(), "renaming through the API").toBe(200);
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

test("For everyone: what one member adds and renames, another sees after a reload, and it stays; a second project shows none of it (E01-REQ-13, 14, 29)", async ({ browser, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project, other] = await secondServerProjects(playwright, origin, [`Saved for all ${testInfo.project.name}`, `Beside it ${testInfo.project.name}`]);
  const pages = [];
  const contexts = [];
  try {
    for (const label of ["one", "two"]) {
      const member = await person(playwright, origin, {
        email: emailFor(label, testInfo), name: `Member ${label}`, projects: [project, other].map(({ id }) => ({ projectId: id, role: "editor" })),
      });
      const context = await browser.newContext();
      contexts.push(context);
      await stayLocal(context);
      await signInThroughApi(context, origin, member);
      const page = await context.newPage();
      await openProject(page, origin, project);
      pages.push(page);
    }
    const [one, two] = pages;
    await submit(one, "Add building", "Annexe");
    await expect(one.locator(".toast")).toContainText("Annexe added.");
    await expectShown(one, "Annexe", "Ground floor");
    await submit(one, "Rename Building A", "Main  block");
    await expect(buildingNames(one)).toHaveText(["Main block", "Annexe"]);
    await submit(one, "Add floor", "Level 2");
    await expect(floorNames(one)).toHaveText(["Ground floor", "Level 2", "Ground floor"]);
    await expectShown(one, "Main block", "Level 2");
    await expect(buildingNames(two), "until a reload the other page shows what it opened").toHaveText(["Building A"]);

    await two.reload();
    await manage(two);
    await expect(buildingNames(two)).toHaveText(["Main block", "Annexe"]);
    await expect(floorNames(two)).toHaveText(["Ground floor", "Level 2", "Ground floor"]);
    await submit(two, "Rename floor Level 2", "Roof");
    await expect(floorNames(two)).toHaveText(["Ground floor", "Roof", "Ground floor"]);
    await one.reload();
    await manage(one);
    await expect(floorNames(one)).toHaveText(["Ground floor", "Roof", "Ground floor"]);

    await openProject(one, origin, other);
    await expect(buildingNames(one)).toHaveText(["Building A"]);
    await expect(floorNames(one)).toHaveText(["Ground floor"]);
  } finally {
    for (const context of contexts) await context.close();
  }
});

test("Names refused: 81 characters, only unseen characters, and a building's and a floor's repeated name stay typed after 'not saved:', with nothing sent (E01-REQ-23, 30; axe)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Names ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await openProject(page, origin, project);
  const sent = changesOf(page);
  const long = "x".repeat(81);
  await submit(page, "Add building", long);
  await expectNotSaved(page, long, "Use 80 characters or fewer.");
  await page.screenshot({ path: testInfo.outputPath("not-saved.png") });
  await expectAccessible(page, ".floor-form-error");
  await field(page).fill("\u200b");
  await field(page).press("Enter");
  await expectNotSaved(page, "\u200b", "Enter a name to continue.");
  await field(page).fill(" BUILDING  a");
  await field(page).press("Enter");
  await expectNotSaved(page, " BUILDING  a", "A building already uses this name.");
  await buildings(page).getByRole("button", { name: "Cancel" }).click();
  await submit(page, "Add floor", "ground\u200b floor");
  await expectNotSaved(page, "ground\u200b floor", "A floor in this building already uses this name.");
  expect(sent).toEqual([]);
  // 80 characters of any kind are saved.
  await field(page).fill("\u{1F3E2}".repeat(80));
  await field(page).press("Enter");
  await expect(floorNames(page)).toHaveText(["Ground floor", "\u{1F3E2}".repeat(80)]);
});

test("Refused by the server: a stale rename, a name taken meanwhile, access removed while the form is open, and another account signed in: the typed name stays with the reason, and each is sent once (E01-REQ-16, 23, 34)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Refused ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor("refused", testInfo), name: "Refused member", projects: [{ projectId: project.id, role: "editor" }] });
  await signInThroughApi(page.context(), origin, member);
  await openProject(page, origin, project);
  const sent = changesOf(page);
  await renamedMeanwhile(playwright, origin, project, "Lobby");
  await submit(page, "Rename floor Ground floor", "Reception");
  await expectNotSaved(page, "Reception", "someone else changed this. Reload the page to see the latest.");
  await expect(floorNames(page)).toHaveText(["Ground floor"]);
  await buildings(page).getByRole("button", { name: "Cancel" }).click();
  await submit(page, "Add floor", "Lobby");
  await expectNotSaved(page, "Lobby", "A floor in this building already uses this name.");

  // Another account signs in in this browser: its session, not the page's, would make the change.
  await signInThroughApi(page.context(), origin, SECOND);
  await field(page).fill("Level 2");
  await field(page).press("Enter");
  await expectNotSaved(page, "Level 2", "another account is signed in in this browser");
  await signInThroughApi(page.context(), origin, member);

  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { members } = await (await admin.get(`${origin}/api/v1/project/members?projectId=${project.id}`, { headers: APP })).json();
    const found = members.find(({ name }) => name === "Refused member");
    const removed = await admin.post(`${origin}/api/v1/project/members/remove`, { headers: { origin, ...APP }, data: { accountId, projectId: project.id, memberId: found.accountId, version: found.version } });
    expect(removed.status(), "removing the member through the API").toBe(200);
  } finally {
    await admin.dispose();
  }
  await field(page).fill("Level 3");
  await field(page).press("Enter");
  // The form goes with the right to edit (story 2.1, story 4); what was typed stays with the reason.
  await expect(refusal(page)).toHaveText("Level 3 not saved: access changed");
  await expect(field(page)).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(sent.map(({ changes: [change] }) => change.name), "each was sent once").toEqual(["Reception", "Lobby", "Level 2", "Level 3"]);
});

test("Session ended: the sign-in dialog opens over the page, and after signing in again the typed name is still there with the reason and is saved (E01-REQ-23)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Ended ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor("ended", testInfo), name: "Ended member", projects: [{ projectId: project.id, role: "editor" }] });
  await signInThroughApi(page.context(), origin, member);
  await openProject(page, origin, project);
  await page.context().clearCookies();
  await submit(page, "Add floor", "Level 2");
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expectNotSaved(page, "Level 2", "Sign in to do this.", { focused: false });
  await field(page).press("Enter");
  await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
});

test("Lost reply: the name stays typed with the reason, and saving again adds one building, not two (E01-REQ-17, 23)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Lost reply ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await openProject(page, origin, project);
  const sent = changesOf(page);
  // The server gets the change, and its answer never arrives.
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await submit(page, "Add building", "Annexe");
  await expectNotSaved(page, "Annexe", "the server did not answer, so this may have been saved. Save again to check: it is not saved twice.");
  await field(page).press("Enter");
  await expect(buildingNames(page)).toHaveText(["Building A", "Annexe"]);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  await page.reload();
  await manage(page);
  await expect(buildingNames(page)).toHaveText(["Building A", "Annexe"]);
});

test("Slow save: a tool chosen while a floor is being saved is kept, the floor shown stays, and the new one is in the list", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Slow ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await openProject(page, origin, project);
  const release = await holdChanges(page);
  await submit(page, "Add floor", "Level 2");
  await clearMap(page);
  const reader = page.getByRole("toolbar", { name: "Map drawing tools" }).getByRole("button", { name: "Reader" });
  await reader.click();
  await expect(reader).toHaveClass(/active/);
  release();
  await expect(page.locator(".toast")).toContainText("Level 2 added.");
  await expect(page.locator(".toast")).not.toContainText("Import");
  await showBuildings(page);
  await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
  await expectShown(page, "Building A", "Ground floor");
  await expect(reader, "the reader tool is still chosen").toHaveClass(/active/);
});

for (const under of ["finished", "still under way"]) {
  test(`Slow save, a drag ${under}: with the camera selected before a floor is saved and moved meanwhile, the page stays on its floor and the move is kept`, async ({ page, playwright }, testInfo) => {
    const origin = originOf(testInfo);
    const [project] = await secondServerProjects(playwright, origin, [`Slow drag ${under} ${testInfo.project.name}`]);
    await signInThroughApi(page.context(), origin, SECOND);
    await page.goto(`${origin}/projects/${project.id}`);
    await placeNamedDevice(page, "Entrance camera", clearPlace(page));
    const release = await holdChanges(page);
    await submit(page, "Add floor", "Level 2");
    await clearMap(page);
    const camera = page.locator('.leaflet-marker-icon[title$="Entrance camera"]');
    const start = await deviceAt(camera);
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(start[0] + 30, start[1] + 20, { steps: 4 });
    await page.mouse.move(start[0] + 60, start[1] + 40, { steps: 4 });
    if (under === "finished") await page.mouse.up();
    release();
    await expect(page.locator(".toast")).toContainText("Level 2 added.");
    if (under !== "finished") await page.mouse.up();
    await expect(page.locator(".toast")).not.toContainText("Import");
    await expect.poll(async () => (await deviceAt(camera))[0], "the camera stays where it was dragged").toBeGreaterThan(start[0] + 30);
    await expectShown(page, "Building A", "Ground floor");
    await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
  });
}

test("Slow save, another floor chosen meanwhile: the page stays on the floor chosen", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Slow choice ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await page.goto(`${origin}/projects/${project.id}`);
  await placeNamedDevice(page, "Entrance camera", clearPlace(page));
  await submit(page, "Add floor", "Level 2");
  await expectShown(page, "Building A", "Level 2");
  const release = await holdChanges(page);
  await submit(page, "Add floor", "Level 3");
  // The floor list waits for the save, so the floor is chosen by a device on it.
  await page.getByRole("navigation", { name: "Project workflow" }).getByRole("button", { name: "Equipment", exact: true }).click();
  await page.getByRole("tab", { name: /Project schedule/ }).click();
  await page.getByRole("button", { name: /^Locate .* on .*Ground floor/ }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  release();
  await expect(page.locator(".toast")).toContainText("Level 3 added.");
  await expectShown(page, "Building A", "Ground floor");
  await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2", "Level 3"]);
});

test("Cancel after a lost change: a floor that never reached the server is not made by the next one", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Cancelled ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await openProject(page, origin, project);
  await page.route((url) => new URL(url).pathname === CHANGE_PATH, (route) => route.abort(), { times: 1 });
  await submit(page, "Add floor", "Level 2");
  await expect(refusal(page)).toContainText("not saved: the server did not answer");
  await buildings(page).getByRole("button", { name: "Cancel" }).click();
  await submit(page, "Add floor", "Level 3");
  await expect(floorNames(page)).toHaveText(["Ground floor", "Level 3"]);
  await page.reload();
  await manage(page);
  await expect(floorNames(page)).toHaveText(["Ground floor", "Level 3"]);
});

test("Undo: a camera moves back and forth while the floor renamed and the floor added after the move stay as saved (E01-REQ-31)", async ({ page, playwright }, testInfo) => {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Undo ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await page.goto(`${origin}/projects/${project.id}`);
  await placeNamedDevice(page, "Entrance camera", clearPlace(page));
  await clearMap(page);
  const camera = page.locator('.leaflet-marker-icon[title$="Entrance camera"]');
  const at = () => deviceAt(camera);
  const start = await at();
  await page.mouse.move(...start);
  await page.mouse.down();
  await page.mouse.move(start[0] + 30, start[1] + 20, { steps: 4 });
  await page.mouse.move(start[0] + 60, start[1] + 40, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await at())[0], "the camera was moved").toBeGreaterThan(start[0] + 30);
  const moved = await at();

  await submit(page, "Rename floor Ground floor", "Lobby");
  await expect(floorNames(page)).toHaveText(["Lobby"]);
  await submit(page, "Add floor", "Level 2");
  await expect(floorNames(page)).toHaveText(["Lobby", "Level 2"]);

  const near = (place) => async () => { const [x, y] = await at(); return Math.abs(x - place[0]) < 3 && Math.abs(y - place[1]) < 3; };
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await clearMap(page);
  await expect.poll(near(start), "undo moves the camera back").toBe(true);
  await showBuildings(page);
  await expect(floorNames(page)).toHaveText(["Lobby", "Level 2"]);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await clearMap(page);
  await expect.poll(near(moved), "redo moves it again").toBe(true);
  await showBuildings(page);
  await expect(floorNames(page)).toHaveText(["Lobby", "Level 2"]);
  // All the way back: the camera was never placed, and the floors are still what the server holds.
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  for (let left = 10; left > 0 && await undo.isEnabled(); left -= 1) await undo.click();
  await expect(camera).toHaveCount(0);
  await showBuildings(page);
  await expect(floorNames(page)).toHaveText(["Lobby", "Level 2"]);
});

for (const [what, offset] of [["an hour fast", 60 * 60 * 1000], ["two days slow", -2 * DAY]]) {
  test(`Wrong clock: with the computer's clock ${what}, a floor is saved (E01-REQ-35)`, async ({ page, playwright }, testInfo) => {
    const origin = originOf(testInfo);
    const [project] = await secondServerProjects(playwright, origin, [`Clock ${what} ${testInfo.project.name}`]);
    await signInThroughApi(page.context(), origin, SECOND);
    await page.addInitScript((by) => {
      const Real = Date;
      const now = () => Real.now() + by;
      globalThis.Date = class extends Real {
        constructor(...given) { super(...(given.length === 0 ? [now()] : given)); }
        static now() { return now(); }
      };
    }, offset);
    await openProject(page, origin, project);
    expect(Math.abs(await page.evaluate(() => Date.now()) - Date.now() - offset), "the page's clock is wrong").toBeLessThan(60_000);
    const sent = changesOf(page);
    await submit(page, "Add floor", "Level 2");
    await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
    expect(Math.abs(Date.parse(sent[0].operationId.split(".")[0]) - Date.now()), "the identifier is dated by the server's clock").toBeLessThan(60_000);
    await page.reload();
    await manage(page);
    await expect(floorNames(page)).toHaveText(["Ground floor", "Level 2"]);
  });
}
