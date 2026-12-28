import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible, turnOnThroughApi } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// The Administration area and the Users table (story 1.10, spec 4; D-1 to D-5, D-17, D-18, D-20;
// criteria 1, 2 and 8) against the real built Worker, on each project's second sign-in server
// (`signInServers(project)[1]`), where real accounts may be made (story 1.7's D-11). Every account,
// invitation, membership, role change and deactivation is made through the routes from separate
// request contexts, as SECOND; the browser keeps its own cookie. The tab is hidden and shown to run
// the page's visibility read (the re-read). A `window` marker set before a change shows that the page
// did not reload. Each test makes its own accounts with emails no other spec uses, so the table also
// holds other files' accounts; rows are found by email. No test here makes a refused sign-in. Every
// password here is made up for the test; none is printed.

// One at a time (the config's single worker); every test makes its own accounts. Each sign-in runs
// a slow scrypt hash.
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an administration tester's long passphrase";
const SESSION_PATH = "/api/v1/session";
const USERS_PATH = "/administration/users";
const ENDED_HEADING = "Your session has ended";
const STANDARD_ONLY = "Only an administrator can open Administration.";
const LOAD_FAILED = "Users could not be loaded. Check the connection and try again.";
const COLUMNS = ["Name", "Email", "Role", "State", "Two-step verification", "Projects", "Active tokens", "Last sign-in"];
const DATE_TIME = /^\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/;
const INVITED = /^Invited, expires \d{1,2} [A-Z][a-z]+ \d{4}$/;

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "administration");
const menuButton = (page) => page.locator(".account-trigger");
const administrationItem = (page) => page.getByRole("link", { name: "Administration" });
const pageHeading = (page) => page.getByRole("heading", { name: "Administration", exact: true, level: 1 });
const usersHeading = (page) => page.getByRole("heading", { name: "Users", exact: true, level: 2 });
const usersTable = (page) => page.getByRole("table", { name: "People on this installation" });
const standardOnly = (page) => page.getByText(STANDARD_ONLY, { exact: true });
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
/** The table's row for `email`, and its cells in column order (the name is the row's header). */
const rowFor = (page, email) => usersTable(page).getByRole("row").filter({ has: page.getByRole("cell", { name: email, exact: true }) });
const cellsOf = (row) => row.locator("th, td");
const isUsersRead = (url) => new URL(url).pathname.startsWith("/api/v1/accounts");
const usersReadMatcher = (url) => new URL(url).pathname === "/api/v1/accounts";

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Hides and shows the tab: the page's visibility read runs. */
async function reread(page) {
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
}

/** Marks the current document, so a reload is seen (the mark goes with the document). */
async function markDocument(page) {
  await page.evaluate(() => { window.__notReloaded = true; });
}

async function documentMarked(page) {
  return page.evaluate(() => window.__notReloaded === true);
}

/** Every request the page sends to /api/v1/accounts*, from now on. */
function watchUsersReads(page) {
  const seen = [];
  page.on("request", (request) => { if (isUsersRead(request.url())) seen.push(`${request.method()} ${new URL(request.url()).pathname}`); });
  return seen;
}

/** An administrator's API as SECOND (or `who`), from a request context of its own. */
async function administratorApi(playwright, origin, who = SECOND) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, who);
  const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
  const headers = { origin, ...APP };
  async function read() {
    const reply = await api.get(`${origin}/api/v1/accounts`, { headers: APP });
    expect(reply.status(), "the accounts read").toBe(200);
    return reply.json();
  }
  async function entry(email) {
    const found = (await read()).accounts.find((account) => account.email === email);
    expect(found, `an account for ${email}`).toBeTruthy();
    return found;
  }
  async function change(path, email, extra = {}) {
    const { id, version } = await entry(email);
    const reply = await api.post(`${origin}${path}`, { headers, data: { accountId, userId: id, version, ...extra } });
    expect(reply.status(), `${path} through the API`).toBe(200);
  }
  return {
    entry,
    setRole: (email, role) => change("/api/v1/accounts/role", email, { role }),
    async signOutEverywhere(email) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/accounts/sign-out`, { headers, data: { accountId, userId: id } });
      expect(reply.status(), "signing out everywhere through the API").toBe(200);
    },
    deactivate: (email) => change("/api/v1/accounts/deactivate", email),
    async addMember(projectId, email, role) {
      const { id } = await entry(email);
      const reply = await api.post(`${origin}/api/v1/project/members`, { headers, data: { accountId, projectId, memberId: id, role } });
      expect(reply.status(), "adding a member through the API").toBe(200);
    },
    /** Invites without accepting: the invitation stays live. Answers the link, which is never printed. */
    async invite({ email, name, role, projects = [] }) {
      const reply = await api.post(`${origin}/api/v1/invitations`, { headers, data: { accountId, email, name, role, projects } });
      expect(reply.status(), "inviting through the API").toBe(200);
      return (await reply.json()).link;
    },
    dispose: () => api.dispose(),
  };
}

/** Runs `act` with SECOND's API, from a request context used once. */
async function asSecond(playwright, origin, act) {
  const api = await administratorApi(playwright, origin);
  try {
    return await act(api);
  } finally {
    await api.dispose();
  }
}

/**
 * Makes an account with `role` on `origin` through an invitation from SECOND, from separate request
 * contexts, so the test's browser holds no session for it. With `twoStep`, the new person also turns
 * two-step verification on. Answers `{ email, name, password }`.
 */
async function accountThroughApi(playwright, origin, { email, name, role, twoStep = false }) {
  const link = await asSecond(playwright, origin, (api) => api.invite({ email, name, role }));
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
    });
    expect(accept.status(), "accepting through the API").toBe(200);
    if (twoStep) await turnOnThroughApi(person, origin, PASSWORD);
  } finally {
    await person.dispose();
  }
  return { email, name, password: PASSWORD };
}

/** Signs the browser in through the API as `person` and opens `path` (the Users table unless given). */
async function openAt(page, origin, person, path = USERS_PATH) {
  await signInThroughApi(page.context(), origin, person);
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(person.name);
}

/** Checks the menu offers "Administration" exactly when `offered`. The menu is closed again. */
async function menuOffersAdministration(page, offered, message) {
  await menuButton(page).click();
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  // Retried inside the open menu, so a read still settling is waited for (pull request 21, round 1, finding 6).
  await expect(administrationItem(page), message).toHaveCount(offered ? 1 : 0);
  await page.keyboard.press("Escape");
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Open: an administrator's menu offers Administration above My account; it opens /administration/users with the heading, the left-hand list with Users current, the account menu and the table; a reload keeps it (criterion 1; D-1; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("opens", testInfo), name: "Ada Opens", role: "administrator" });
  await openAt(page, origin, admin, "/projects");
  await menuButton(page).click();
  const items = page.locator(".account-panel .account-item");
  // "Invite a person" is in Users, not the menu (spec 5, D-8).
  await expect(items).toHaveText(["Projects", "Administration", "My account"]);
  await expect(administrationItem(page)).toHaveAttribute("href", USERS_PATH);
  await expect(administrationItem(page)).not.toHaveAttribute("aria-current", "page");
  await administrationItem(page).click();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  for (let pass = 0; pass < 2; pass += 1) {
    await expect(pageHeading(page)).toBeVisible();
    // The tab's title (wording.md; whole-story review, ruling 4).
    await expect(page).toHaveTitle("Administration · Site Survey Design");
    const list = page.getByRole("navigation", { name: "Administration" });
    // Story 1.12 (D-1) adds Projects after Users; story 1.14 (D-9) adds Activity after Projects; story
    // 1.15 (D-14) adds Settings between Projects and Activity.
    await expect(list.getByRole("link")).toHaveText(["Users", "Projects", "Settings", "Activity"]);
    await expect(list.getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
    await expect(usersHeading(page)).toBeVisible();
    await expect(usersTable(page)).toBeVisible();
    await expect(rowFor(page, admin.email)).toHaveCount(1);
    await menuButton(page).click();
    await expect(administrationItem(page)).toHaveAttribute("aria-current", "page");
    // The account menu's Projects, scoped: the left-hand list has a Projects link too (story 1.12, D-1).
    await expect(page.getByRole("group", { name: "Account" }).getByRole("link", { name: "Projects" })).not.toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    // Only the table's own region scrolls sideways, never the page (a phone in webkit-iphone).
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no sideways scroll of the page").toBe(true);
    if (pass === 0) {
      if (testInfo.project.name === "chromium") await expectSharedClasses(page);
      await expectAccessible(page);
      await page.reload();
      await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
    }
  }
});

test("Odd address: /administration, /administration/x, /administration/users/ and a multi-segment id are each replaced by /administration/users; a detail address keeps its address and shows the person's detail (D-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("odd", testInfo), name: "Odo Odd", role: "administrator" });
  await openAt(page, origin, admin, "/projects");
  for (const odd of ["/administration", "/administration/", "/administration/x", "/administration/users/", "/administration/users/a/b"]) {
    await page.goto(`${origin}${odd}`);
    await expect(page, odd).toHaveURL(`${origin}${USERS_PATH}`);
    await expect(usersTable(page)).toBeVisible();
  }
  const { id } = await asSecond(playwright, origin, (api) => api.entry(admin.email));
  await page.goto(`${origin}${USERS_PATH}/${id}`);
  // Spec 6 draws the detail there: the person's name as its heading, and no table.
  await expect(page.getByRole("heading", { name: admin.name, exact: true, level: 2 })).toBeVisible();
  await expect(usersTable(page)).toHaveCount(0);
  await expect(page).toHaveURL(`${origin}${USERS_PATH}/${id}`);
});

test("Columns: each account's and each live invitation's cells as wording.md gives them: two-step on, deactivated, a standard member of two projects, an administrator, an Invited standard user with one project and an Invited administrator (criterion 2; D-2 to D-5, D-20; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const label = testInfo.project.name;
  const twoStep = await accountThroughApi(playwright, origin, { email: emailFor("twostep", testInfo), name: "Tess Two-Step", role: "standard", twoStep: true });
  const gone = await accountThroughApi(playwright, origin, { email: emailFor("gone", testInfo), name: "Gil Deactivated", role: "standard" });
  const member = await accountThroughApi(playwright, origin, { email: emailFor("member", testInfo), name: "Mel Member", role: "standard" });
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("admin", testInfo), name: "Abe Columns", role: "administrator" });
  // Two projects at once, so the server never holds exactly one (a landing then opens it).
  const [first, second] = await secondServerProjects(playwright, origin, [`Columns one ${label}`, `Columns two ${label}`]);
  const invitedStandard = { email: emailFor("invited", testInfo), name: "Ivo Invited", role: "standard" };
  const invitedAdmin = { email: emailFor("invitedadmin", testInfo), name: "Ida Invited Admin", role: "administrator" };
  const ids = await asSecond(playwright, origin, async (api) => {
    await api.deactivate(gone.email);
    await api.addMember(first.id, member.email, "editor");
    await api.addMember(second.id, member.email, "viewer");
    await api.invite({ ...invitedStandard, projects: [{ projectId: first.id, role: "viewer" }] });
    await api.invite(invitedAdmin);
    const found = {};
    for (const person of [twoStep, gone, member, admin]) found[person.email] = (await api.entry(person.email)).id;
    return found;
  });
  await openAt(page, origin, admin);
  await expect(usersTable(page).getByRole("columnheader")).toHaveText(COLUMNS);

  /** Checks one account row: its name links to its detail address, and each later cell. */
  async function expectAccount(person, { role, state, twoStepValue, projects }) {
    const row = rowFor(page, person.email);
    await expect(row).toHaveCount(1);
    const cells = cellsOf(row);
    await expect(cells.nth(0).getByRole("link", { name: person.name, exact: true })).toHaveAttribute("href", `${USERS_PATH}/${ids[person.email]}`);
    await expect(cells.nth(1)).toHaveText(person.email);
    await expect(cells.nth(2)).toHaveText(role);
    await expect(cells.nth(3)).toHaveText(state);
    await expect(cells.nth(4)).toHaveText(twoStepValue);
    await expect(cells.nth(5)).toHaveText(projects);
    // A plain number, 0 included (story 1.19, build 12); user-tokens.spec.mjs has a person with some.
    await expect(cells.nth(6)).toHaveText("0");
    // Every one of these signed in when accepting their invitation.
    await expect(cells.nth(7)).toHaveText(DATE_TIME);
  }
  await expectAccount(twoStep, { role: "Standard user", state: "Active", twoStepValue: "On", projects: "None" });
  await expectAccount(gone, { role: "Standard user", state: "Deactivated", twoStepValue: "Off", projects: "None" });
  await expectAccount(member, { role: "Standard user", state: "Active", twoStepValue: "Off", projects: "2 projects" });
  await expectAccount(admin, { role: "Administrator", state: "Active", twoStepValue: "Off", projects: "All projects" });

  /** Checks one Invited row: its name is not a link, and each later cell. */
  async function expectInvited(person, { role, projects }) {
    const row = rowFor(page, person.email);
    await expect(row).toHaveCount(1);
    const cells = cellsOf(row);
    await expect(cells.nth(0)).toHaveText(person.name);
    await expect(cells.nth(0).getByRole("link")).toHaveCount(0);
    await expect(cells.nth(1)).toHaveText(person.email);
    await expect(cells.nth(2)).toHaveText(role);
    await expect(cells.nth(3)).toHaveText(INVITED);
    await expect(cells.nth(4)).toHaveText("Off");
    await expect(cells.nth(5)).toHaveText(projects);
    // Active tokens: a dash to the eye, "None" to a screen reader (story 1.19, build 12).
    await expect(cells.nth(6).locator("[aria-hidden=true]")).toHaveText("\u2014");
    await expect(cells.nth(6).locator(".sr-only")).toHaveText("None");
    await expect(cells.nth(7)).toHaveText("Never");
  }
  await expectInvited(invitedStandard, { role: "Standard user", projects: "1 project" });
  await expectInvited(invitedAdmin, { role: "Administrator", projects: "All projects" });

  // Account rows come first, then the Invited rows.
  const rows = usersTable(page).getByRole("row");
  const texts = await rows.allTextContents();
  const lastAccount = Math.max(...[twoStep, gone, member, admin].map((person) => texts.findIndex((text) => text.includes(person.email))));
  const firstInvited = Math.min(...[invitedStandard, invitedAdmin].map((person) => texts.findIndex((text) => text.includes(person.email))));
  expect(lastAccount, "accounts before invitations").toBeLessThan(firstInvited);
  await expectAccessible(page, "main");
});

test("Columns, edge: an account that has never signed in shows Never, and each list cut at the cap says so (D-3, D-4)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("capped", testInfo), name: "Cap Capped", role: "administrator" });
  // The real reply, with this account's last sign-in taken away and both lists marked as cut.
  await page.route(usersReadMatcher, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const account of body.accounts) if (account.email === admin.email) account.lastSignedInAt = null;
    await route.fulfill({ response, json: { ...body, accountsTruncated: true, invitationsTruncated: true } });
  });
  await openAt(page, origin, admin);
  await expect(cellsOf(rowFor(page, admin.email)).nth(7)).toHaveText("Never");
  await expect(page.getByText("Only the first 2,000 people, by name, are shown.", { exact: true })).toBeVisible();
  // Under the people table; story 1.11's Unused links (spec 6, D-11) repeats the line under its own section.
  await expect(peopleCapped(page, "Only the first 2,000 invitations, by email, are shown.")).toBeVisible();
  await page.unroute(usersReadMatcher);
  await page.reload();
  await expect(usersTable(page)).toBeVisible();
  await expect(page.getByText("Only the first 2,000 people, by name, are shown.", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Only the first 2,000 invitations, by email, are shown.", { exact: true })).toHaveCount(0);
});

/** A cap line directly under the people table (not Unused links' copy, story 1.11, spec 6). */
function peopleCapped(page, text) {
  return page.locator(".administration-section > .users-capped").filter({ hasText: text });
}

test("Standard user: no Administration in the menu; /administration/users and a detail address show the standard user's page with Go to Projects, and no request goes to /api/v1/accounts (criterion 8; D-1; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("standard", testInfo), name: "Stan Standard", role: "standard" });
  const { id } = await asSecond(playwright, origin, (api) => api.entry(SECOND.email));
  const reads = watchUsersReads(page);
  await openAt(page, origin, person, "/projects");
  await menuOffersAdministration(page, false, "a standard user is not offered Administration");
  for (const path of [USERS_PATH, `${USERS_PATH}/${id}`]) {
    await page.goto(`${origin}${path}`);
    await expect(standardOnly(page)).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to Projects" })).toHaveAttribute("href", "/projects");
    // Under the heading an administrator sees (SCRUM-308).
    await expect(pageHeading(page)).toBeVisible();
    await expect(usersTable(page)).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Administration" })).toHaveCount(0);
    await expect(page).toHaveURL(`${origin}${path}`);
    await menuOffersAdministration(page, false, "still no Administration");
  }
  await expectAccessible(page);
  // On a phone too (SCRUM-308).
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pageHeading(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no sideways scroll of the page").toBe(true);
  const [headingBox, textBox] = [await pageHeading(page).boundingBox(), await standardOnly(page).boundingBox()];
  expect(headingBox.y + headingBox.height, "the heading stands above the text").toBeLessThanOrEqual(textBox.y);
  await expectAccessible(page);
  await page.waitForLoadState("networkidle");
  expect(reads, "no request to /api/v1/accounts").toEqual([]);
});

test("Signed out: /administration/users shows the sign-in page, and after signing in, Administration (D-1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("signedout", testInfo), name: "Sid Signed Out", role: "administrator" });
  await page.goto(`${origin}${USERS_PATH}`);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(usersTable(page)).toHaveCount(0);
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(pageHeading(page)).toBeVisible();
  await expect(usersTable(page)).toBeVisible();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
});

test("Read fails: an aborted read shows the failure text with Try again, which reads again and shows the table, focus on Users (D-2, D-18; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("fails", testInfo), name: "Fay Fails", role: "administrator" });
  await page.route(usersReadMatcher, (route) => route.abort("failed"));
  const reads = watchUsersReads(page);
  await openAt(page, origin, admin);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toHaveText(`${LOAD_FAILED}Try again`);
  await expect(usersTable(page)).toHaveCount(0);
  await expectAccessible(page);
  await page.unroute(usersReadMatcher);
  const before = reads.length;
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect(usersTable(page)).toBeVisible();
  await expect(usersHeading(page)).toBeFocused();
  expect(reads.length - before, "Try again read once more").toBe(1);
});

test("Demoted, page open: the table stays, the menu loses Administration (focus returning to the menu button), and a detail address or Back then shows the standard user's page (criterion 8; D-17)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const demoted = await accountThroughApi(playwright, origin, { email: emailFor("demoted", testInfo), name: "Bea Demoted", role: "administrator" });
  await openAt(page, origin, demoted, "/projects");
  await menuButton(page).click();
  await administrationItem(page).click();
  await expect(usersTable(page)).toBeVisible();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  // The menu open with focus on Administration as the role drops.
  await menuButton(page).click();
  await administrationItem(page).focus();
  await expect(administrationItem(page)).toBeFocused();
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(demoted.email, "standard"));
  await reread(page);
  await expect(administrationItem(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  await expect(menuButton(page)).toBeFocused();
  await page.keyboard.press("Escape");
  // The page stays as it was: the heading, the list and the rows already read.
  await expect(pageHeading(page)).toBeVisible();
  await expect(usersTable(page)).toBeVisible();
  await expect(rowFor(page, demoted.email)).toHaveCount(1);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  // A move to a detail address shows the standard user's page, and so does Back.
  const reads = watchUsersReads(page);
  await rowFor(page, demoted.email).getByRole("link", { name: demoted.name }).click();
  await expect(page).toHaveURL(new RegExp(`${USERS_PATH}/[^/]+$`));
  await expect(standardOnly(page)).toBeVisible();
  await expect(usersTable(page)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  await expect(standardOnly(page)).toBeVisible();
  await expect(usersTable(page)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(reads, "the standard user's page sent no request to /api/v1/accounts").toEqual([]);
});

test("Promoted: a standard user at /administration/users gains Administration in the menu on a re-read, and the page shows the table without a reload (D-17)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("promoted", testInfo), name: "Sol Promoted", role: "standard" });
  await openAt(page, origin, person);
  await expect(standardOnly(page)).toBeVisible();
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "administrator"));
  await reread(page);
  await expect(usersTable(page)).toBeVisible();
  await expect(rowFor(page, person.email)).toHaveCount(1);
  await expect(standardOnly(page)).toHaveCount(0);
  await menuOffersAdministration(page, true, "an administrator is offered Administration");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Deactivated self: an administrator deactivated through the routes who presses Try again sees the session-ended dialog (D-18; story 1.9's D-10)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const self = await accountThroughApi(playwright, origin, { email: emailFor("deactivated", testInfo), name: "Dee Deactivated", role: "administrator" });
  // The first read fails, so the page offers Try again.
  await page.route(usersReadMatcher, (route) => route.abort("failed"));
  await openAt(page, origin, self);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(usersReadMatcher);
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.deactivate(self.email));
  await failure.getByRole("button", { name: "Try again" }).click();
  await expect(endedDialog(page)).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Demoted, then Try again: a read answered administrator_only shows the standard user's text in place of the table and the menu loses Administration; promoted again, the table is read at once (D-17, D-18)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("retrydemoted", testInfo), name: "Rae Retry Demoted", role: "administrator" });
  // The first read fails, so the page offers Try again.
  await page.route(usersReadMatcher, (route) => route.abort("failed"));
  await openAt(page, origin, person);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(usersReadMatcher);
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "standard"));
  const sessionReads = [];
  page.on("request", (request) => { if (request.method() === "GET" && new URL(request.url()).pathname === SESSION_PATH) sessionReads.push(request.url()); });
  await failure.getByRole("button", { name: "Try again" }).click();
  const section = page.getByRole("region", { name: "Users" });
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect(section.getByRole("link", { name: "Go to Projects" })).toHaveAttribute("href", "/projects");
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(usersTable(page)).toHaveCount(0);
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await menuOffersAdministration(page, false, "the menu lost Administration");
  await asSecond(playwright, origin, (api) => api.setRole(person.email, "administrator"));
  await reread(page);
  await expect(usersTable(page)).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Signed in again: after the session ends under the page, signing in again as the same account in the session-ended dialog reads the table again (story 1.6's E11)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("signedinagain", testInfo), name: "Sia Signed In Again", role: "administrator" });
  await page.route(usersReadMatcher, (route) => route.abort("failed"));
  await openAt(page, origin, person);
  const failure = page.getByRole("alert").filter({ hasText: LOAD_FAILED });
  await expect(failure).toBeVisible();
  await page.unroute(usersReadMatcher);
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(person.email));
  await failure.getByRole("button", { name: "Try again" }).click();
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(person.email);
  await dialog.getByLabel("Password").fill(person.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(usersTable(page)).toBeVisible();
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Chunk retry: the Administration page's code or stylesheet failing once to load is asked for again, and the page shows, styled (as the projects list's, orchestrator ruling of 2026-11-30)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("chunk", testInfo), name: "Chu Chunk", role: "administrator" });
  await signInThroughApi(page.context(), origin, admin);
  for (const kind of ["js", "css"]) {
    // Routing turns the browser's cache off, so each load asks the server for the chunk.
    let failed = 0;
    const chunk = (url) => new RegExp(`/assets/AdministrationPage-[^/]*\\.${kind}$`).test(new URL(url).pathname);
    await page.route(chunk, (route) => {
      if (failed > 0) return route.fallback();
      failed += 1;
      return route.abort("failed");
    });
    await page.goto(`${origin}${USERS_PATH}`);
    await expect(pageHeading(page), kind).toBeVisible();
    expect(failed, `the first ${kind} request failed`).toBe(1);
    await expect(page.getByText("The administration page could not be loaded")).toHaveCount(0);
    const current = page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Users" });
    await expect(current, `${kind}: styled`).toHaveCSS("border-left-color", "rgb(0, 126, 115)");
    await page.unroute(chunk);
  }
});

// The retry above asks for the chunk's address with a query, a second module: it must still export what the page reads,
// and a chunk that imported the plain address would get the failed or a second copy (main.jsx's CHUNK_PATTERNS).
test("Chunk retry, the built files: each retried chunk keeps its exports, and only the entry imports from it", async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "the files are the same for every browser");
  const assets = new URL("../dist/client/assets/", import.meta.url);
  const scripts = readdirSync(assets).filter((file) => file.endsWith(".js"));
  const wanted = {
    SignInPage: ["default", "SignInUnknown"],
    ProjectsPage: ["default"],
    ProjectPage: ["default"],
    AdministrationPage: ["default"],
    TwoStepRequiredDialog: ["default", "TwoStepOfferDialog"],
    RecoverPage: ["default"],
  };
  for (const [name, exported] of Object.entries(wanted)) {
    const own = scripts.filter((file) => new RegExp(`^${name}-[^.]*\\.js$`).test(file));
    expect(own, `${name}: one chunk`).toHaveLength(1);
    const list = /export\s*\{([^{}]*)\};?\s*$/.exec(readFileSync(new URL(own[0], assets), "utf8").trim())?.[1] ?? "";
    const names = list.split(",").map((entry) => entry.trim().split(" as ").pop());
    expect(names, `${name}: its exports`).toEqual(expect.arrayContaining(exported));
    const importers = scripts.filter((file) => !file.startsWith("index-") && readFileSync(new URL(file, assets), "utf8").includes(`./${own[0]}`));
    expect(importers, `${name}: imported by`).toEqual([]);
  }
});

// SCRUM-308: the pages say they are loading, keep focus through Try again, and open a person without
// a load.

const DETAIL_URL = "/api/v1/accounts/detail";
const DETAIL_FAILED = "This person's details could not be loaded. Check the connection and try again.";
const detailMatcher = (url) => new URL(url).pathname === DETAIL_URL;
const personHeading = (page, name) => page.getByRole("heading", { name, exact: true, level: 2 });
const nameLink = (page, person) => rowFor(page, person.email).getByRole("link", { name: person.name });

/** Holds every request `matcher` finds until `release(how)`, `how` being "continue" or "abort"; `held` counts them. */
async function holdRequests(page, matcher) {
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  const state = { held: 0 };
  const settled = [];
  const handler = (route) => {
    state.held += 1;
    const done = released.then((how) => (how === "abort" ? route.abort("failed") : route.continue()));
    settled.push(done);
    return done;
  };
  await page.route(matcher, handler);
  return {
    state,
    /** Lets every held request go, then stops holding; the removal waits, so none is handled twice. */
    async release(how = "continue") {
      await expect.poll(() => state.held, { message: "a request is held" }).toBeGreaterThan(0);
      release(how);
      await Promise.all(settled);
      await page.unroute(matcher, handler);
    },
  };
}

/** Makes an administrator and a standard person, and opens the Users table as the first. */
async function openTableWithPerson(page, playwright, testInfo, label) {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor(label, testInfo), name: `${label} admin`, role: "administrator" });
  const person = await accountThroughApi(playwright, origin, { email: emailFor(`${label}person`, testInfo), name: `${label} person`, role: "standard" });
  await openAt(page, origin, admin);
  await expect(usersTable(page)).toBeVisible();
  return { origin, admin, person };
}

test("Loading and Try again: Users says Loading users…; Try again keeps focus on the Users heading while it reads, then goes to the new Try again or stays over the table (SCRUM-308; axe)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("loading", testInfo), name: "Lou Loading", role: "administrator" });
  const loading = page.getByText("Loading users…", { exact: true });
  const tryAgain = page.getByRole("button", { name: "Try again" });
  let read = await holdRequests(page, usersReadMatcher);
  await openAt(page, origin, admin);
  await expect(loading).toBeVisible();
  // A load moves no focus.
  await expect(usersHeading(page)).not.toBeFocused();
  await expectAccessible(page);
  await read.release("abort");
  await expect(tryAgain).toBeVisible();

  read = await holdRequests(page, usersReadMatcher);
  await tryAgain.click();
  await expect(loading).toBeVisible();
  await expect(usersHeading(page)).toBeFocused();
  await read.release("abort");
  await expect(tryAgain).toBeFocused();

  read = await holdRequests(page, usersReadMatcher);
  await tryAgain.click();
  await expect(usersHeading(page)).toBeFocused();
  await read.release();
  await expect(usersTable(page)).toBeVisible();
  await expect(loading).toHaveCount(0);
  await expect(usersHeading(page)).toBeFocused();
});

test("Try again elsewhere: in Projects and Settings focus holds on the section's heading while it reads, in Activity on the loading status (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("retries", testInfo), name: "Ren Retries", role: "administrator" });
  await signInThroughApi(page.context(), origin, admin);
  const sections = [
    ["projects", "/api/v1/projects/all", page.getByRole("heading", { name: "Projects", exact: true, level: 2 })],
    ["settings", "/api/v1/settings", page.getByRole("heading", { name: "Settings", exact: true, level: 2 })],
    ["activity", "/api/v1/activity", page.locator(".activity-status")],
  ];
  for (const [section, path, holder] of sections) {
    const matcher = (url) => new URL(url).pathname === path;
    await page.route(matcher, (route) => route.abort("failed"));
    await page.goto(`${origin}/administration/${section}`);
    const tryAgain = page.getByRole("button", { name: "Try again" });
    await expect(tryAgain).toBeVisible();
    await page.unroute(matcher);
    const read = await holdRequests(page, matcher);
    await tryAgain.click();
    await expect(tryAgain).toHaveCount(0);
    await expect.poll(() => read.state.held, { message: `${section}: the read is held` }).toBe(1);
    await expect(holder).toBeFocused();
    await read.release();
    await expect(page.getByText(/^Loading/)).toHaveCount(0);
  }
});

test("Open in the page: a plain click on a name opens the person without a load, focus on the loading line and then their heading; Back returns to Users with focus on its heading and Forward to the person (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  const { origin, person } = await openTableWithPerson(page, playwright, testInfo, "inpage");
  await markDocument(page);
  const address = await nameLink(page, person).getAttribute("href");
  const read = await holdRequests(page, detailMatcher);
  await nameLink(page, person).click();
  await expect(page).toHaveURL(`${origin}${address}`);
  await expect(page.getByText("Loading this person…", { exact: true })).toBeFocused();
  await expectAccessible(page);
  await read.release();
  await expect(personHeading(page, person.name)).toBeFocused();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  await expect(usersTable(page)).toBeVisible();
  await expect(usersHeading(page)).toBeFocused();
  await page.goForward();
  await expect(personHeading(page, person.name)).toBeFocused();
  expect(await documentMarked(page), "Back and Forward did not reload").toBe(true);
  // Loaded afresh, nothing is focused for the person.
  await page.reload();
  await expect(personHeading(page, person.name)).toBeVisible();
  await expect(personHeading(page, person.name)).not.toBeFocused();
});

test("Open in the page, the keyboard and focus moved meanwhile: Enter opens the person; focus moved elsewhere while they are read stays there; a failed read gives it to Try again, an unknown person to Back to Users (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  const { person } = await openTableWithPerson(page, playwright, testInfo, "keyboard");
  await markDocument(page);
  let read = await holdRequests(page, detailMatcher);
  await nameLink(page, person).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Loading this person…", { exact: true })).toBeFocused();
  await menuButton(page).focus();
  await read.release();
  await expect(personHeading(page, person.name)).toBeVisible();
  await expect(menuButton(page)).toBeFocused();
  await page.goBack();
  await expect(usersTable(page)).toBeVisible();

  read = await holdRequests(page, detailMatcher);
  await nameLink(page, person).click();
  await expect(page.getByText("Loading this person…", { exact: true })).toBeFocused();
  await read.release("abort");
  await expect(page.getByRole("alert").filter({ hasText: DETAIL_FAILED }).getByRole("button", { name: "Try again" })).toBeFocused();
  await page.goBack();
  await expect(usersTable(page)).toBeVisible();

  await page.route(detailMatcher, (route) => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "account_not_found", message: "There is no such account on this installation." } }) }));
  await nameLink(page, person).click();
  await expect(page.getByRole("link", { name: "Back to Users", exact: true })).toBeFocused();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Which clicks on a name the page takes: a click with Ctrl, Shift, Meta or Alt and a middle click are left to the browser; a plain click opens the person in the page (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "modifier and middle clicks are a desktop pointer's; checked in Chromium only");
  const { origin, person } = await openTableWithPerson(page, playwright, testInfo, "clicks");
  await markDocument(page);
  const link = nameLink(page, person);
  const address = `${USERS_PATH}/${(await asSecond(playwright, origin, (api) => api.entry(person.email))).id}`;
  await expect(link).toHaveAttribute("href", address);
  // What the page left of each click on a link. React listens below `window`, so it has had its turn;
  // the browser's own action (a tab, a window, a download) is then stopped, as none of it is ours.
  await page.evaluate(() => {
    window.__clicks = [];
    const record = (event) => {
      if (!event.target.closest("a")) return;
      const { type, button, ctrlKey, shiftKey, metaKey, altKey, defaultPrevented } = event;
      window.__clicks.push({ type, button, ctrlKey, shiftKey, metaKey, altKey, defaultPrevented, href: event.target.closest("a").getAttribute("href") });
      event.preventDefault();
    };
    window.addEventListener("click", record);
    window.addEventListener("auxclick", record);
  });
  const clicks = () => page.evaluate(() => window.__clicks.splice(0));
  const plain = { type: "click", button: 0, ctrlKey: false, shiftKey: false, metaKey: false, altKey: false, href: address };
  for (const [what, options, seen] of [
    ["Control", { modifiers: ["Control"] }, { ctrlKey: true }],
    ["Shift", { modifiers: ["Shift"] }, { shiftKey: true }],
    ["Meta", { modifiers: ["Meta"] }, { metaKey: true }],
    ["Alt", { modifiers: ["Alt"] }, { altKey: true }],
    ["middle", { button: "middle" }, { type: "auxclick", button: 1 }],
  ]) {
    await link.click(options);
    expect(await clicks(), `${what}: left to the browser`).toEqual([{ ...plain, ...seen, defaultPrevented: false }]);
    await expect(page, `${what}: this page stays`).toHaveURL(`${origin}${USERS_PATH}`);
    await expect(usersTable(page)).toBeVisible();
  }
  await link.click();
  expect(await clicks(), "a plain click: taken by the page").toEqual([{ ...plain, defaultPrevented: true }]);
  await expect(page).toHaveURL(`${origin}${address}`);
  await expect(personHeading(page, person.name)).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Open in the page sends the use ping a load would have sent (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  await page.clock.install();
  const { person } = await openTableWithPerson(page, playwright, testInfo, "ping");
  const pings = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session/use") pings.push(request.method()); });
  // Past the minute within which no second ping is sent (D-1 of story 1.6).
  await page.clock.fastForward("02:00");
  await nameLink(page, person).click();
  await expect.poll(() => pings, { message: "one ping for the opening" }).toEqual(["POST"]);
});

test("Back with My account open: the address is loaded, so the unsaved name is offered again as before (SCRUM-308; story 1.6's D-14)", async ({ page, playwright }, testInfo) => {
  const { origin, person } = await openTableWithPerson(page, playwright, testInfo, "backdialog");
  await nameLink(page, person).click();
  await expect(personHeading(page, person.name)).toBeVisible();
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Not Yet Saved");
  await markDocument(page);
  await page.goBack();
  await expect(page.getByTestId("pending-notice")).toBeVisible();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  expect(await documentMarked(page), "the address was loaded").toBe(false);
  await page.getByTestId("pending-notice").getByRole("button", { name: "Discard" }).click();
});

/** Types `name` in My account and closes it, leaving it unsaved. */
async function leaveUnsavedName(page, name) {
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("pending-notice")).toHaveCount(0);
}

test("Unsaved name, then a name in the table: the click is left to the browser, so the person's page is loaded and offers the name again (SCRUM-308; story 1.6's D-14)", async ({ page, playwright }, testInfo) => {
  const { origin, person } = await openTableWithPerson(page, playwright, testInfo, "unsavedclick");
  const address = await nameLink(page, person).getAttribute("href");
  await leaveUnsavedName(page, "Not Yet Saved");
  await markDocument(page);
  // Kept in the tab's storage, which outlives the document: whether the page took the click.
  await page.evaluate(() => window.addEventListener("click", (event) => sessionStorage.setItem("taken", String(event.defaultPrevented)), { once: true }));
  await nameLink(page, person).click();
  await expect(page.getByTestId("pending-notice")).toBeVisible();
  await expect(page).toHaveURL(`${origin}${address}`);
  await expect(personHeading(page, person.name)).toBeVisible();
  expect(await documentMarked(page), "the address was loaded").toBe(false);
  expect(await page.evaluate(() => sessionStorage.getItem("taken")), "the browser followed the link").toBe("false");
  await page.getByTestId("pending-notice").getByRole("button", { name: "Discard" }).click();
});

test("Unsaved name, then Back from a person opened in the page: the address is loaded once and offers the name again (SCRUM-308; story 1.6's D-14)", async ({ page, playwright }, testInfo) => {
  const { origin, person } = await openTableWithPerson(page, playwright, testInfo, "unsavedback");
  await nameLink(page, person).click();
  await expect(personHeading(page, person.name)).toBeVisible();
  await leaveUnsavedName(page, "Not Yet Saved");
  await markDocument(page);
  let loads = 0;
  page.on("load", () => { loads += 1; });
  await page.goBack();
  await expect(page.getByTestId("pending-notice")).toBeVisible();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  await expect(usersTable(page)).toBeVisible();
  expect(await documentMarked(page), "the address was loaded").toBe(false);
  await page.waitForLoadState("networkidle");
  expect(loads, "loaded once, not again and again").toBe(1);
  await page.getByTestId("pending-notice").getByRole("button", { name: "Discard" }).click();
});

test("Standard user's page reached in the page: demoted while the table is open, a click on a name and then Back each give focus to the Administration heading (SCRUM-308; D-17)", async ({ page, playwright }, testInfo) => {
  const { origin, admin, person } = await openTableWithPerson(page, playwright, testInfo, "standardfocus");
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows the demotion");
  await markDocument(page);
  await nameLink(page, person).click();
  await expect(standardOnly(page)).toBeVisible();
  await expect(pageHeading(page)).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  await expect(pageHeading(page)).toBeFocused();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  // Loaded, it takes none.
  await page.reload();
  await expect(standardOnly(page)).toBeVisible();
  await expect(pageHeading(page)).not.toBeFocused();
});

test("Try again, then focus moved: in Users, Projects, Settings and Activity focus moved during the read stays there, and focus left alone goes to what the read shows (SCRUM-308)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await accountThroughApi(playwright, origin, { email: emailFor("moves", testInfo), name: "Mo Moves", role: "administrator" });
  await signInThroughApi(page.context(), origin, admin);
  const heading = (name) => page.getByRole("heading", { name, exact: true, level: 2 });
  const sections = [
    ["users", "/api/v1/accounts", usersHeading(page), usersTable(page)],
    ["projects", "/api/v1/projects/all", heading("Projects"), page.getByRole("button", { name: "Create project" }).and(page.locator(":visible"))],
    ["settings", "/api/v1/settings", heading("Settings"), page.getByRole("heading", { level: 3 }).first()],
    ["activity", "/api/v1/activity", page.locator(".activity-scroll"), page.locator(".activity-scroll")],
  ];
  for (const [section, path, target, shown] of sections) {
    const matcher = (url) => new URL(url).pathname === path;
    for (const moved of [false, true]) {
      await page.route(matcher, (route) => route.abort("failed"));
      await page.goto(`${origin}/administration/${section}`);
      const tryAgain = page.getByRole("button", { name: "Try again" });
      await expect(tryAgain).toBeVisible();
      await page.unroute(matcher);
      const read = await holdRequests(page, matcher);
      await tryAgain.click();
      await expect.poll(() => read.state.held, { message: `${section}: the read is held` }).toBe(1);
      if (moved) await menuButton(page).focus();
      await read.release();
      await expect(shown).toBeVisible();
      await expect(page.getByText(/^Loading/)).toHaveCount(0);
      // The focus a reply brings is set as its view is drawn: two frames, so a late move is seen.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await expect(moved ? menuButton(page) : target, `${section}, ${moved ? "moved" : "left alone"}`).toBeFocused();
    }
  }
});

/** A standard user's page reached in the page, at the person's address: `admin` demoted, then a click on the person's name. */
async function openStandardArrival(page, playwright, testInfo, label) {
  const made = await openTableWithPerson(page, playwright, testInfo, label);
  await asSecond(playwright, made.origin, (api) => api.setRole(made.admin.email, "standard"));
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows the demotion");
  await nameLink(page, made.person).click();
  await expect(pageHeading(page)).toBeFocused();
  return made;
}

/** `admin` made an administrator again, and the page reading the session. */
async function promote(page, playwright, origin, admin) {
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
}

test("Promoted after arriving in the page: at a person's address focus goes to the loading line and then their heading; at the table to the Users heading (SCRUM-308; D-17)", async ({ page, playwright }, testInfo) => {
  const { origin, admin, person } = await openStandardArrival(page, playwright, testInfo, "promotedfocus");
  const read = await holdRequests(page, detailMatcher);
  await promote(page, playwright, origin, admin);
  await expect(page.getByText("Loading this person…", { exact: true })).toBeFocused();
  await read.release();
  await expect(personHeading(page, person.name)).toBeFocused();
  // The same from the table: demoted again, back to the standard user's page there.
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows the demotion");
  await page.goBack();
  await expect(page).toHaveURL(`${origin}${USERS_PATH}`);
  await expect(pageHeading(page)).toBeFocused();
  await promote(page, playwright, origin, admin);
  await expect(usersTable(page)).toBeVisible();
  await expect(usersHeading(page)).toBeFocused();
});

test("Promoted with focus elsewhere, or after a load: no focus is taken (SCRUM-308; D-17)", async ({ page, playwright }, testInfo) => {
  const { origin, admin, person } = await openStandardArrival(page, playwright, testInfo, "promotedelsewhere");
  await menuButton(page).focus();
  await promote(page, playwright, origin, admin);
  await expect(personHeading(page, person.name)).toBeVisible();
  await expect(menuButton(page)).toBeFocused();
  // A load, as a standard user's page: a promotion seen there moves nothing.
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  await page.reload();
  await expect(standardOnly(page)).toBeVisible();
  await promote(page, playwright, origin, admin);
  await expect(personHeading(page, person.name)).toBeVisible();
  expect(await page.evaluate(() => document.activeElement === document.body), "focus is not moved").toBe(true);
});
