import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import {
  SECOND, openWithoutServer, placeNamedDevice, readProjectData, readStoredDraft, renameDraft, secondServerProjects, seedProjectData,
  setUpSecondServer, signInThroughApi,
} from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";

// A project as one shared copy on the server (Story 2.1, story 2; E01-REQ-09 to 12, 24 to 26 and 33)
// against the real built Worker, and the browser's own project where there is no server, unchanged. Real
// projects, accounts and memberships are made on each browser project's second sign-in server, through the
// routes. Every password here is made up for the test; none is printed.

test.describe.configure({ mode: "serial", timeout: 120_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a shared project tester's long passphrase";
const NOTICE = "This build saves only buildings and floors. Other changes are lost when you close the page. Do not use it for real project data.";
const UNAVAILABLE = "Not available yet in a shared project.";
const BACKUP_ADVICE = "Export a project file to transfer or back up your work.";
const OLD_DRAFT = "Old drawings from an earlier build";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "sharedproject");
const projectName = (page) => page.locator(".breadcrumb strong");
const buildings = (page) => page.getByRole("region", { name: "Project buildings and floors" });
const notice = (page) => page.locator(".shared-project-notice");
/** Waits well past the browser copy's 350 ms autosave, so a write that should not happen would show. */
const pastAutosave = (page) => page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 1500)));

/** Makes an account with `role` through an invitation from SECOND, a member of `projects` (`[{ projectId, role }]`). */
async function person(playwright, origin, { email, name, role = "standard", projects }) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const invited = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role, ...(projects ? { projects } : {}) } });
    expect(invite.status(), "inviting through the API").toBe(200);
    const { link } = await invite.json();
    const accept = await invited.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD } });
    expect(accept.status(), "accepting through the API").toBe(200);
  } finally {
    await admin.dispose();
    await invited.dispose();
  }
  return { email, name, password: PASSWORD };
}

/** Shows the project panel, which a phone opens from "Project & layers". */
async function showBuildings(page) {
  if (!(await buildings(page).isVisible())) await page.getByRole("button", { name: "Project & layers" }).click();
  await expect(buildings(page)).toBeVisible();
}

/** Adds a floor named `name` to the one building, from the managed floor list. */
async function addFloor(page, name) {
  await showBuildings(page);
  const manage = buildings(page).getByRole("button", { name: "Manage" });
  if (await manage.isVisible()) await manage.click();
  await buildings(page).getByRole("button", { name: "Add floor" }).click();
  await buildings(page).getByRole("textbox").fill(name);
  await buildings(page).getByRole("textbox").press("Enter");
  await expect(buildings(page).locator(".floor-select")).toHaveCount(2);
}

/** The project's own Building A and Ground floor, with nothing on the floor, and its scope. */
async function expectNewProject(page, name) {
  await expect(projectName(page)).toHaveText(name);
  await showBuildings(page);
  await expect(buildings(page).locator(".floor-building-toggle")).toHaveCount(1);
  await expect(buildings(page).locator(".floor-building-toggle")).toContainText("Building A");
  await expect(buildings(page).locator(".floor-select")).toHaveCount(1);
  await expect(buildings(page).getByRole("button", { name: /^Ground floor, no drawing, 0 devices/ })).toBeVisible();
  // Not covered by anything drawn over the list, such as the empty floor's own card on a phone.
  for (const row of [".floor-building-toggle", ".floor-select"]) {
    const onTop = await buildings(page).locator(row).evaluate((element) => {
      const box = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    });
    expect(onTop, `${row} is not covered`).toBe(true);
  }
  await expect(page.locator(".shared-project-scope")).toHaveText(/^Work scope Initial design/);
}

/** Refuses everything but this computer, map tiles included, so the tests use no outside service. */
const stayLocal = (context) => context.route((url) => new URL(url).hostname !== "127.0.0.1" && /^https?:$/.test(new URL(url).protocol), (route) => route.abort());

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = servers(testInfo);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("One shared copy: an Editor and a Viewer open one new project from two browsers and both see Building A, its Ground floor and the scope, under the same identifiers (E01-REQ-09, 10)", async ({ browser, playwright }, testInfo) => {
  const { origin } = servers(testInfo)[1];
  const [project] = await secondServerProjects(playwright, origin, [`Shared by two ${testInfo.project.name}`]);
  const opened = [];
  for (const role of ["editor", "viewer"]) {
    const member = await person(playwright, origin, { email: emailFor(role, testInfo), name: `Shared ${role}`, projects: [{ projectId: project.id, role }] });
    const context = await browser.newContext();
    try {
      await stayLocal(context);
      await signInThroughApi(context, origin, member);
      const page = await context.newPage();
      const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project");
      await page.goto(`${origin}/projects/${project.id}`);
      opened.push(await (await reply).json());
      await expectNewProject(page, project.name);
    } finally {
      await context.close();
    }
  }
  expect(opened.map(({ role }) => role)).toEqual(["editor", "viewer"]);
  expect({ ...opened[1], role: "editor" }).toEqual(opened[0]);
});

test("Not a member: a standard user typing the project's address sees Project not found and nothing of the project (E01-REQ-11)", async ({ page, playwright }, testInfo) => {
  const { origin } = servers(testInfo)[1];
  const [project] = await secondServerProjects(playwright, origin, [`Not theirs ${testInfo.project.name}`]);
  const outsider = await person(playwright, origin, { email: emailFor("outsider", testInfo), name: "Shared outsider" });
  await signInThroughApi(page.context(), origin, outsider);
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: "Project not found", level: 1 })).toBeVisible();
  await expect(page.getByText(project.name)).toHaveCount(0);
  await expect(page.getByText("Building A")).toHaveCount(0);
});

test("Administrator: one never added to the project opens it, with an Editor's controls (E01-REQ-12)", async ({ page, playwright }, testInfo) => {
  const { origin } = servers(testInfo)[1];
  const [project] = await secondServerProjects(playwright, origin, [`Administrator opens ${testInfo.project.name}`]);
  const admin = await person(playwright, origin, { email: emailFor("admin", testInfo), name: "Shared admin", role: "administrator" });
  await signInThroughApi(page.context(), origin, admin);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project");
  await page.goto(`${origin}/projects/${project.id}`);
  expect((await (await reply).json()).role).toBe("editor");
  await expectNewProject(page, project.name);
  await buildings(page).getByRole("button", { name: "Manage" }).click();
  await expect(buildings(page).getByRole("button", { name: "Rename Building A" })).toBeVisible();
  await expect(buildings(page).getByRole("button", { name: "Rename floor Ground floor" })).toBeVisible();
  await expect(buildings(page).getByRole("button", { name: "Add building" })).toBeVisible();
});

test("Earlier draft: with a draft from an earlier build in the browser, the project shows the notice and nothing of the draft, and leaves the draft as it was; what is added to the page is lost with it (E01-REQ-24, 26; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = servers(testInfo)[1];
  const [project] = await secondServerProjects(playwright, origin, [`Draft beside ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  const { accountId } = await (await page.request.get(`${origin}/api/v1/session`, { headers: APP })).json();
  // A page of the origin that is not the app, to store the draft from.
  await page.goto(`${origin}/api/v1/setup/state`);
  await seedProjectData(page, { owner: accountId, draftName: OLD_DRAFT });
  const before = await readStoredDraft(page);
  expect(before).toContain("Main entrance");
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(notice(page)).toBeVisible();
  await expect(notice(page)).toContainText(NOTICE);
  await page.screenshot({ path: testInfo.outputPath("shared.png") });
  await expectNewProject(page, project.name);
  await page.screenshot({ path: testInfo.outputPath("shared-panel.png") });
  await expect(page.getByText(OLD_DRAFT)).toHaveCount(0);
  await expect(page.getByText("Main entrance")).toHaveCount(0);
  for (const claim of [/saved locally/i, /saved on this device/i, /local save/i]) await expect(page.getByText(claim)).toHaveCount(0);
  await expectAccessible(page, ".shared-project-notice");
  await expectAccessible(page, ".shared-project-scope");
  await placeNamedDevice(page, "Gone when the page closes");
  await pastAutosave(page);
  expect(await readStoredDraft(page), "the draft is untouched").toBe(before);
  await page.reload();
  await expectNewProject(page, project.name);
  expect(await readStoredDraft(page)).toBe(before);
});

test("On this page only: finishing a wall says it was applied, and no window or panel says anything in the project was saved (E01-REQ-24)", async ({ page, playwright }, testInfo) => {
  const { origin } = servers(testInfo)[1];
  const [project] = await secondServerProjects(playwright, origin, [`Applied ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(notice(page)).toBeVisible();
  const claimsNoSave = async (where) => expect(page.getByText(/\bsaved\b(?! slack)/i), where).toHaveCount(0);
  await claimsNoSave("as opened");
  await showBuildings(page);
  await page.getByRole("button", { name: "Wall", exact: true }).first().click();
  const map = page.locator(".leaflet-container");
  await map.click({ position: { x: 100, y: 250 } });
  // On a phone the wall's properties are open over the map: closed for the next point, then opened to save.
  const properties = page.getByRole("button", { name: "Properties", exact: true });
  if ((await properties.isVisible()) && (await properties.getAttribute("aria-pressed")) === "true") await properties.click();
  await map.click({ position: { x: 180, y: 290 } });
  const save = page.getByRole("button", { name: "Save wall" });
  if (!(await save.isVisible())) await properties.click();
  await save.click();
  await expect(page.locator(".toast")).toHaveText(/^Wall applied\. Camera coverage updated\./);
  await expect(page.locator(".barrier-status")).toHaveText("Applied");
  await claimsNoSave("a finished wall");
  const workflow = page.getByRole("navigation", { name: "Project workflow" });
  for (const tab of ["Overview", "Equipment", "Materials", "Capacity"]) {
    await workflow.getByRole("button", { name: tab, exact: true }).click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    await claimsNoSave(tab);
    const schedule = page.getByRole("tab", { name: /Project schedule/ });
    if (await schedule.isVisible()) { await schedule.click(); await claimsNoSave("the equipment schedule"); }
    await page.getByRole("button", { name: "Close dialog" }).click();
  }
});

test("Not available yet: Revisions, Review and every way to open a project file say so, and no control deletes a floor or renames the project (E01-REQ-25, 33; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = servers(testInfo)[1];
  const [project] = await secondServerProjects(playwright, origin, [`Not yet ${testInfo.project.name}`]);
  await signInThroughApi(page.context(), origin, SECOND);
  await page.goto(`${origin}/projects/${project.id}`);
  await expect(notice(page)).toBeVisible();
  const workflow = page.getByRole("navigation", { name: "Project workflow" });
  const expectUnavailable = async (title) => {
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog.getByText(UNAVAILABLE)).toBeVisible();
    await expect(dialog.getByRole("button"), `${title}: nothing to press but Close`).toHaveCount(1);
    await expectAccessible(page, "dialog[open]");
    await dialog.getByRole("button", { name: "Close dialog" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  };
  await workflow.getByRole("button", { name: "Revisions" }).click();
  await expectUnavailable("Design revisions");
  await workflow.getByRole("button", { name: "Review", exact: true }).click();
  await expectUnavailable("Review the design");
  await page.getByRole("button", { name: "Review design" }).click();
  await expectUnavailable("Review the design");
  // Opening a project file: the Overview window, the import window, and the sidebar's own control.
  await workflow.getByRole("button", { name: "Overview" }).click();
  await expect(page.locator("dialog[open]").getByText(BACKUP_ADVICE), "no advice to keep a file that cannot be opened here").toHaveCount(0);
  await page.locator("dialog[open]").getByRole("button", { name: /open.*project/i }).click();
  await expectUnavailable("Open a project file");
  await showBuildings(page);
  await page.getByRole("button", { name: "Import site plan" }).click();
  await page.locator("dialog[open]").getByRole("button", { name: /project/i }).click();
  await expectUnavailable("Open a project file");
  await showBuildings(page);
  await page.getByRole("button", { name: "Open saved project" }).click();
  await expectUnavailable("Open a project file");
  await expect(page.locator('input[type=file][accept=".json"]'), "no way in for a project file").toHaveCount(0);
  // The other tabs offer no replacement either.
  for (const tab of ["Design", "Equipment", "Materials", "Capacity"]) {
    await workflow.getByRole("button", { name: tab, exact: true }).click();
    await expect(page.getByRole("button", { name: /restore|open project/i })).toHaveCount(0);
    const close = page.getByRole("button", { name: "Close dialog" });
    if (await close.isVisible()) await close.click();
  }
  // The floor list, managed, with a second floor, which a browser's own project could remove.
  await addFloor(page, "Level 2");
  await expect(buildings(page).getByRole("button", { name: /remove|delete/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rename project" })).toHaveCount(0);
});

test("No server: the browser's own project is as before: kept in the browser across a reload, with rename, floor removal, named revisions, review and opening a project file, and no shared-project notice (the Sites package)", async ({ page }, testInfo) => {
  await openWithoutServer(page, servers(testInfo)[0].origin);
  await expect(projectName(page)).toHaveText("Westbrook Campus");
  await expect(notice(page)).toHaveCount(0);
  await expect(page.locator(".shared-project-scope")).toHaveCount(0);
  await expect(page.locator(".draft-status")).toHaveCount(1);
  await page.getByRole("button", { name: "Revisions" }).click();
  await page.getByLabel("Revision name").fill("Before the rename");
  await page.getByRole("button", { name: "Save revision" }).click();
  await expect(page.getByRole("button", { name: "Restore Before the rename" })).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await renameDraft(page, "Kept in this browser");
  await expect.poll(async () => (await readProjectData(page)).draftName).toBe("Kept in this browser");
  expect((await readProjectData(page)).owner, "nobody's data").toBeNull();
  await page.reload();
  await expect(projectName(page)).toHaveText("Kept in this browser");
  await page.getByRole("button", { name: "Revisions" }).click();
  await page.getByRole("button", { name: "Restore Before the rename" }).click();
  await expect(page.getByText("Restored Before the rename.")).toBeVisible();
  await expect(projectName(page)).toHaveText("Westbrook Campus");
  await expect.poll(async () => (await readProjectData(page)).draftName).toBe("Westbrook Campus");
  await addFloor(page, "Level 2");
  await expect(buildings(page).getByRole("button", { name: /(remove|delete).*level 2/i })).toBeVisible();
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(page.locator("dialog[open]").getByText(BACKUP_ADVICE)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Review design" }).click();
  await expect(page.getByRole("dialog", { name: "Review the design" }).getByRole("button", { name: "Back to design" })).toBeVisible();
  await page.keyboard.press("Escape");
  await showBuildings(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open saved project" }).click();
  await chooser;
});
