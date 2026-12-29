import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { addressFor } from "./test-addresses.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// Administration's Activity (story 1.14, spec 4; criteria 1 and 9, supporting 8, 10 and 13; D-7 to
// D-10, D-18, D-19) against the real built Worker, on each project's second sign-in server
// (`signInServers(project)[1]`), where real accounts and projects may be made. Real actions make the
// entries (D-18): accounts, invitations, role changes and projects through the routes, the browser's
// own actions through its own cookie (`page.request`), and failed sign-ins through the sign-in page
// from a browser context of their own, counted under this test's own network address
// (test-addresses.mjs), so each is its own failure entry. Refusals, paging, an empty log, a slow
// answer and an unknown kind are answered by `page.route`. The installation also holds other files'
// entries, so a test reads the newest rows it made, filters to its own people, or checks every row
// shown. Every test is named after its row of the spec's I/O matrix. Every password here is made up
// for the test; none is printed.

// One at a time (the config's single worker). Each sign-in runs a slow scrypt hash.
test.describe.configure({ timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an activity page tester's long passphrase";
const WRONG_PASSWORD = "not the activity tester's passphrase at all";
const ACTIVITY_PATH = "/administration/activity";
const USERS_PATH = "/administration/users";
const ACTIVITY_READ = "/api/v1/activity";
const ACCOUNTS_READ = "/api/v1/accounts";
const STANDARD_ONLY = "Only an administrator can open Administration.";
const ADMIN_ONLY = "Only an administrator can do this.";
const ENDED_HEADING = "Your session has ended";
const PEOPLE_CAPPED = "Only the first 2,000 people are listed here.";
const OLDER_FAILED = "Older entries could not be loaded. Check the connection and try again.";
const LEAD = "Sign-ins and changes to accounts, links, projects and settings on this installation, newest first. Entries are never removed. A failed sign-in's count can still rise during its first minute.";
const CAPTION = "Activity on this installation, newest first";
const COLUMNS = ["Time", "Who", "What", "Detail"];
const KINDS = [
  "All kinds", "Sign-ins and sign-outs", "Failed sign-ins", "Passwords and two-step verification", "Invitations and reset links",
  "Accounts and roles", "Projects and members", "Administrator recovery", "Settings", "Access tokens",
];
const DATES_HINT = "Dates are in your time zone.";
const TO_BEFORE_FROM = "\"To\" must be on or after \"From\".";
const NOTHING_YET = "Nothing has been recorded yet.";
const NO_MATCH = "No entries match these filters.";
const LOAD_FAILED = "Activity could not be loaded. Check the connection and try again.";
const BAD_FILTER = "The filters could not be used. Clear them and try again.";
const PEOPLE_FAILED = "People could not be loaded, so only Everyone can be chosen.";
const SHOW_OLDER = "Show older entries";
const TIME = /^\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}:\d{2}$/;
const EXPIRES = String.raw`Expires \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}:\d{2}\.`;

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "activity");
const nameFor = (label, testInfo) => `${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
// One matcher per path, so `page.unroute(isPath(path))` removes the route `page.route(isPath(path))`
// added: Playwright matches a function by identity.
const matchers = new Map();
const isPath = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};
const leftList = (page) => page.getByRole("navigation", { name: "Administration" });
const activityHeading = (page) => page.getByRole("heading", { name: "Activity", exact: true, level: 2 });
const filters = (page) => page.getByRole("group", { name: "Filter the log" });
const personField = (page) => page.getByLabel("Person", { exact: true });
const kindField = (page) => page.getByLabel("Kind", { exact: true });
const fromField = (page) => page.getByLabel("From", { exact: true });
const toField = (page) => page.getByLabel("To", { exact: true });
const applyButton = (page) => page.getByRole("button", { name: "Apply filters" });
const clearButton = (page) => page.getByRole("button", { name: "Clear filters" });
const table = (page) => page.getByRole("table", { name: CAPTION });
const tableRegion = (page) => page.getByRole("region", { name: CAPTION });
const activitySection = (page) => page.getByRole("region", { name: "Activity", exact: true });
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const menuButton = (page) => page.locator(".account-trigger");
const administrationItem = (page) => page.getByRole("link", { name: "Administration" });
const rows = (page) => table(page).locator("tbody tr");
const statusLine = (page) => page.locator(".activity-status");
const olderButton = (page) => page.getByRole("button", { name: SHOW_OLDER });

/** Presses Apply filters and waits for the read it sends to be answered. */
async function applyAndWait(page) {
  const answered = page.waitForResponse((response) => isPath(ACTIVITY_READ)(response.url()));
  await applyButton(page).click();
  await answered;
}

/** A row's cells: Time, Who, What (its words, then its marks) and Detail. */
async function rowText(row) {
  const cells = row.locator("td");
  return {
    time: (await cells.nth(0).textContent()).trim(),
    who: (await cells.nth(1).textContent()).trim(),
    what: (await cells.nth(2).locator(".activity-what").textContent()).trim(),
    marks: (await cells.nth(2).locator(".activity-mark").allTextContents()).map((text) => text.trim()),
    detail: (await cells.nth(3).textContent()).trim(),
  };
}

/** The first `count` rows' text, newest first. */
async function newestRows(page, count) {
  await expect.poll(() => rows(page).count()).toBeGreaterThanOrEqual(count);
  const read = [];
  for (let index = 0; index < count; index += 1) read.push(await rowText(rows(page).nth(index)));
  return read;
}

/** Every request the page sends to `path`, from now on, as its query string. */
function watchReads(page, path) {
  const seen = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === path) seen.push(new URL(request.url()).searchParams); });
  return seen;
}

/** An administrator's API as SECOND, from a request context of its own. */
async function secondApi(playwright, origin) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
  return { api, accountId };
}

/** Accepts the invitation `link` as `{ name }` from a request context of its own. */
async function accept(playwright, origin, link, name) {
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
    });
    expect(reply.status(), "accepting through the API").toBe(200);
  } finally {
    await person.dispose();
  }
}

/** Runs `act` with SECOND's role change and sign out everywhere, from a request context used once. */
async function asSecond(playwright, origin, act) {
  const { api, accountId } = await secondApi(playwright, origin);
  const headers = { origin, ...APP };
  const entry = async (email) => (await (await api.get(`${origin}${ACCOUNTS_READ}`, { headers: APP })).json()).accounts.find((account) => account.email === email);
  try {
    return await act({
      async setRole(email, role) {
        const { id, version } = await entry(email);
        const reply = await api.post(`${origin}/api/v1/accounts/role`, { headers, data: { accountId, userId: id, version, role } });
        expect(reply.status(), "a role change through the API").toBe(200);
      },
      async signOutEverywhere(email) {
        const { id } = await entry(email);
        const reply = await api.post(`${origin}/api/v1/accounts/sign-out`, { headers, data: { accountId, userId: id } });
        expect(reply.status(), "signing out everywhere through the API").toBe(200);
      },
    });
  } finally {
    await api.dispose();
  }
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Hides and shows the tab: the page's visibility read (the session read) runs. */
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

/** Checks the menu offers "Administration" exactly when `offered`. The menu is closed again. */
async function menuOffersAdministration(page, offered, message) {
  await menuButton(page).click();
  await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
  await expect(administrationItem(page), message).toHaveCount(offered ? 1 : 0);
  await page.keyboard.press("Escape");
}

/** A promise held until `release` is called. */
function gate() {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  return { held, release };
}

/** Makes an account with `role` through an invitation from SECOND; answers `{ email, name, password }`. */
async function accountThroughApi(playwright, origin, { email, name, role }) {
  const { api, accountId } = await secondApi(playwright, origin);
  let link;
  try {
    const reply = await api.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role, projects: [] } });
    expect(reply.status(), "inviting through the API").toBe(200);
    ({ link } = await reply.json());
  } finally {
    await api.dispose();
  }
  await accept(playwright, origin, link, name);
  return { email, name, password: PASSWORD };
}

/** A fresh administrator for the test (never SECOND). */
function administratorFor(playwright, origin, label, testInfo) {
  return accountThroughApi(playwright, origin, { email: emailFor(label, testInfo), name: nameFor(`Activity ${label}`, testInfo), role: "administrator" });
}

/** The browser's own administrator actions, through its cookie (`page.request`). */
async function browserApi(page, origin) {
  const { accountId } = await (await page.request.get(`${origin}/api/v1/session`, { headers: APP })).json();
  const headers = { origin, ...APP };
  return {
    async invite({ email, name, role }) {
      const reply = await page.request.post(`${origin}/api/v1/invitations`, { headers, data: { accountId, email, name, role, projects: [] } });
      expect(reply.status(), "inviting from the browser's session").toBe(200);
      return (await reply.json()).link;
    },
    async setRole(email, role) {
      const read = await page.request.get(`${origin}${ACCOUNTS_READ}`, { headers: APP });
      const { id, version } = (await read.json()).accounts.find((account) => account.email === email);
      const reply = await page.request.post(`${origin}/api/v1/accounts/role`, { headers, data: { accountId, userId: id, version, role } });
      expect(reply.status(), "a role change from the browser's session").toBe(200);
    },
    async idOf(email) {
      const read = await page.request.get(`${origin}${ACCOUNTS_READ}`, { headers: APP });
      return (await read.json()).accounts.find((account) => account.email === email).id;
    },
    async rename(email, name) {
      const read = await page.request.get(`${origin}${ACCOUNTS_READ}`, { headers: APP });
      const { id, version } = (await read.json()).accounts.find((account) => account.email === email);
      const reply = await page.request.post(`${origin}/api/v1/accounts/name`, { headers, data: { accountId, userId: id, version, name } });
      expect(reply.status(), "a rename from the browser's session").toBe(200);
    },
    async createProject(name) {
      const reply = await page.request.post(`${origin}/api/v1/projects`, { headers, data: { accountId, name, scopeName: "Initial design" } });
      expect(reply.status(), "creating a project from the browser's session").toBe(200);
      return (await reply.json()).project;
    },
  };
}

/** Signs the browser in through the API as `person` (a `signed_in` entry). */
async function signIn(page, origin, person) {
  await signInThroughApi(page.context(), origin, person);
}

async function openActivity(page, origin) {
  await page.goto(`${origin}${ACTIVITY_PATH}`);
  await expect(activityHeading(page)).toBeVisible();
}

/**
 * A failed sign-in through the sign-in page, from a browser context of its own counted under this
 * test's own network address. Answers the address key the entry shows as Who (an IPv6 address by
 * its /64, as the server counts it).
 */
async function failedSignIn(browser, origin, testInfo, email, password) {
  const address = addressFor(testInfo);
  const context = await browser.newContext({ ignoreHTTPSErrors: true, extraHTTPHeaders: { "CF-Connecting-IP": address } });
  try {
    const other = await context.newPage();
    await other.goto(`${origin}/`);
    await other.getByLabel("Email").fill(email);
    await other.getByLabel("Password").fill(password);
    await other.getByRole("button", { name: "Sign in" }).click();
    await expect(other.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible();
  } finally {
    await context.close();
  }
  return address.replace(/::1$/, "::/64");
}

/**
 * The viewer's today and tomorrow as date fields take them (YYYY-MM-DD), and today as the Time cell
 * writes it; with `at` (an ISO 8601 instant), that instant's day and the day after it instead, in the
 * browser's time zone.
 */
function days(page, at = null) {
  return page.evaluate((instant) => {
    const field = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const now = instant === null ? new Date() : new Date(instant);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const parts = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).formatToParts(now);
    const part = (type) => parts.find((item) => item.type === type).value;
    return { today: field(now), tomorrow: field(tomorrow), todayText: `${part("day")} ${part("month")} ${part("year")}` };
  }, at);
}

/** The first time of the newest `signed_in` entry of the browser's own account, through the read route. */
async function ownSignInAt(page, origin) {
  const { accountId } = await (await page.request.get(`${origin}/api/v1/session`, { headers: APP })).json();
  const reply = await page.request.get(`${origin}${ACTIVITY_READ}?person=${encodeURIComponent(accountId)}&limit=100`, { headers: APP });
  expect(reply.status(), "the log read for the browser's own account").toBe(200);
  const signedIn = (await reply.json()).entries.find((entry) => entry.kind === "signed_in" && entry.actor.id === accountId);
  expect(signedIn, "the browser's own sign-in entry").toBeTruthy();
  return signedIn.at;
}

/** Sets a date field's value as a person's entry would, a value the field holds but Playwright's fill would refuse. */
function setDateValue(field, value) {
  return field.evaluate((input, next) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, next);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

// Mocked entries (D-8's reply shape, shared/activity.ts): `name_changed` entries one second apart.
const MOCK_BASE = Date.parse("2026-12-09T14:03:22.000Z");
const mockActor = { kind: "account", id: "mock-actor", name: "Mocked Actor", email: "mocked.actor@harbourside.example", via: null };
function mockEntry(id, label = `${id}`) {
  const at = new Date(MOCK_BASE - id * 1000).toISOString();
  return {
    id, at, lastAt: at, kind: "name_changed", actor: mockActor, subject: null, project: null, networkAddress: null, count: 1,
    detail: { from: `Old ${label}`, to: `New ${label}` }, accounts: [],
  };
}
const cursorOf = (entry) => `${Date.parse(entry.at)}.${entry.id}`;
const mockPage = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => mockEntry(from + index));

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, server(testInfo));
});

test("Open: an administrator opens Activity from the list; the heading, lead, filters and table show, Activity is the current page, and the page never scrolls sideways (criterion 1; D-9)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "open", testInfo);
  await signIn(page, origin, admin);
  await page.goto(`${origin}${USERS_PATH}`);
  await expect(page.getByTestId("account-name")).toHaveText(admin.name);
  // Story 1.15 (D-14) adds Settings before Activity.
  await expect(leftList(page).getByRole("link")).toHaveText(["Users", "Projects", "Settings", "Activity"]);
  const activityItem = leftList(page).getByRole("link", { name: "Activity", exact: true });
  await expect(activityItem).toHaveAttribute("href", ACTIVITY_PATH);
  await expect(activityItem).not.toHaveAttribute("aria-current", /.*/);
  await activityItem.click();
  await expect(page).toHaveURL(`${origin}${ACTIVITY_PATH}`);
  await expect(page).toHaveTitle("Administration · Site Survey Design");
  await expect(activityHeading(page)).toBeVisible();
  await expect(activityItem).toHaveAttribute("aria-current", "page");
  for (const other of ["Users", "Projects", "Settings"]) await expect(leftList(page).getByRole("link", { name: other, exact: true })).not.toHaveAttribute("aria-current", /.*/);
  await expect(page.getByText(LEAD, { exact: true })).toBeVisible();
  await expect(filters(page)).toBeVisible();
  await expect(personField(page).locator("option").first()).toHaveText("Everyone");
  await expect(kindField(page).locator("option")).toHaveText(KINDS);
  await expect(fromField(page)).toHaveAttribute("type", "date");
  await expect(toField(page)).toHaveAttribute("type", "date");
  await expect(page.getByText(DATES_HINT, { exact: true })).toBeVisible();
  await expect(applyButton(page)).toBeVisible();
  await expect(clearButton(page)).toBeVisible();
  await expect(table(page)).toBeVisible();
  await expect(table(page).locator("thead th")).toHaveText(COLUMNS);
  // The Users table is not drawn here.
  await expect(page.getByRole("table", { name: "People on this installation" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no sideways scroll of the page").toBe(true);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  if (testInfo.project.name === "webkit-iphone") {
    // On a phone the table's own region scrolls sideways instead (D-9).
    await expect(rows(page).first()).toBeVisible();
    const region = await tableRegion(page).evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth, overflow: getComputedStyle(element).overflowX }));
    expect(region.scroll, "the table is wider than its region").toBeGreaterThan(region.client);
    expect(region.overflow).toBe("auto");
  }
});

test("Entries (criterion 1): the administrator signed in, invited a person, changed a role and created a project; the rows show newest first with Time, Who, What and Detail as wording.md words them", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "entries", testInfo);
  const person = { email: emailFor("entriesperson", testInfo), name: nameFor("Entries Person", testInfo) };
  const projectName = nameFor("Activity Entries Project", testInfo);
  await signIn(page, origin, admin);
  const api = await browserApi(page, origin);
  const link = await api.invite({ ...person, role: "standard" });
  await accept(playwright, origin, link, person.name);
  await api.setRole(person.email, "administrator");
  await api.createProject(projectName);
  await openActivity(page, origin);
  const [created, role, accepted, invited, signedIn] = await newestRows(page, 5);
  for (const row of [created, role, accepted, invited, signedIn]) expect(row.time).toMatch(TIME);
  expect(created).toMatchObject({ who: admin.name, what: "Project created", detail: `Project: ${projectName}.` });
  expect(role).toMatchObject({ who: admin.name, what: "Installation role changed", detail: `Account: ${person.name} (${person.email}). From Standard user to Administrator.` });
  expect(accepted).toMatchObject({ who: person.name, what: "Invitation accepted" });
  expect(accepted.detail).toMatch(new RegExp(`^Account created as Standard user, invited by ${admin.name}\\. Added to no project\\. Signed in\\. From .+\\.$`));
  expect(invited).toMatchObject({ who: admin.name, what: "Invitation issued" });
  expect(invited.detail).toMatch(new RegExp(`^To ${person.email.replace(/\./g, "\\.")} as Standard user\\. Projects: none\\. ${EXPIRES}$`));
  expect(signedIn).toMatchObject({ who: admin.name, what: "Signed in", marks: [] });
  expect(signedIn.detail).toMatch(/^With a password\. From .+\.$/);
  // Newest first: each row's time is no later than the one above it.
  const times = await rows(page).locator("td:first-child time").evaluateAll((cells) => cells.slice(0, 5).map((cell) => Date.parse(cell.getAttribute("datetime"))));
  expect(times).toEqual([...times].sort((a, b) => b - a));
});

test("Marks (criterion 9): a failed sign-in made through the page from another context shows Failed, a role change Administrative change, each an icon and a label; a sign-in is unmarked", async ({ page, browser, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "marks", testInfo);
  const person = await accountThroughApi(playwright, origin, { email: emailFor("marksperson", testInfo), name: nameFor("Marks Person", testInfo), role: "standard" });
  const address = await failedSignIn(browser, origin, testInfo, admin.email, WRONG_PASSWORD);
  await signIn(page, origin, admin);
  await (await browserApi(page, origin)).setRole(person.email, "administrator");
  await openActivity(page, origin);
  const [role, signedIn, failed] = await newestRows(page, 3);
  expect(role).toMatchObject({ who: admin.name, what: "Installation role changed", marks: ["Administrative change"] });
  expect(signedIn).toMatchObject({ who: admin.name, what: "Signed in", marks: [] });
  expect(failed).toMatchObject({
    who: address, what: "Failed sign-in", marks: ["Failed"],
    detail: `1 failed: wrong password ×1. Accounts tried: ${admin.name} (${admin.email}) ×1.`,
  });
  // Each mark is an icon and a label, never colour alone (standing rule 3).
  for (const index of [0, 2]) {
    const mark = rows(page).nth(index).locator(".activity-mark");
    await expect(mark).toHaveCount(1);
    await expect(mark.locator("svg")).toHaveCount(1);
    await expect(mark.locator("svg")).toHaveAttribute("aria-hidden", "true");
  }
  await expect(rows(page).nth(1).locator(".activity-mark")).toHaveCount(0);
});

test("Unknown address (criterion 8): a failed sign-in with an unknown email reads Who as the network address and \"unknown address\"; the entered text is nowhere on the page", async ({ page, browser, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "unknown", testInfo);
  const entered = `nobody-${Date.now().toString(36)}.${testInfo.project.name}@harbourside.example`;
  const address = await failedSignIn(browser, origin, testInfo, entered, WRONG_PASSWORD);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  const [, failed] = await newestRows(page, 2);
  expect(failed).toMatchObject({ who: address, what: "Failed sign-in", marks: ["Failed"], detail: "1 failed: unknown address ×1. Accounts tried: none." });
  const shown = await page.evaluate(() => document.documentElement.outerHTML);
  expect(shown.includes(entered), "the email entered is not on the page").toBe(false);
  expect(shown.includes(entered.split("@")[0]), "no part of the email entered is on the page").toBe(false);
  expect(shown.includes(WRONG_PASSWORD), "the password entered is not on the page").toBe(false);
});

test("Person: filtering to the invited person shows only entries by or about them, each with the names it recorded", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "person", testInfo);
  const person = { email: emailFor("personfiltered", testInfo), name: nameFor("Filtered Person", testInfo) };
  const renamed = nameFor("Renamed Person", testInfo);
  await signIn(page, origin, admin);
  const api = await browserApi(page, origin);
  const link = await api.invite({ ...person, role: "standard" });
  await accept(playwright, origin, link, person.name);
  await api.setRole(person.email, "administrator");
  // Renamed afterwards: the older entries keep the name they recorded, not today's (D-6).
  await api.rename(person.email, renamed);
  await openActivity(page, origin);
  const personId = await api.idOf(person.email);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(3);
  const reads = watchReads(page, ACTIVITY_READ);
  await personField(page).selectOption({ label: `${renamed} (${person.email})` });
  await applyAndWait(page);
  await expect(rows(page)).toHaveCount(3);
  const [rename, role, accepted] = await newestRows(page, 3);
  expect(rename).toMatchObject({ who: admin.name, what: "Name changed", marks: ["Administrative change"] });
  expect(rename.detail.endsWith(`From ${person.name} to ${renamed}.`), rename.detail).toBe(true);
  expect(role).toMatchObject({ who: admin.name, what: "Installation role changed", detail: `Account: ${person.name} (${person.email}). From Standard user to Administrator.` });
  expect(accepted).toMatchObject({ who: person.name, what: "Invitation accepted" });
  expect(reads.map((query) => query.get("person"))).toEqual([personId]);
});

test("Kind: Failed sign-ins shows only failures", async ({ page, browser, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "kind", testInfo);
  const address = await failedSignIn(browser, origin, testInfo, admin.email, WRONG_PASSWORD);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(1);
  await kindField(page).selectOption({ label: "Failed sign-ins" });
  await applyAndWait(page);
  await expect(rows(page).first().locator("td").nth(1)).toHaveText(address);
  const whats = await rows(page).locator(".activity-what").allTextContents();
  expect(whats.length).toBeGreaterThan(0);
  expect(new Set(whats.map((text) => text.trim()))).toEqual(new Set(["Failed sign-in"]));
  const marked = await rows(page).locator(".activity-mark").allTextContents();
  expect(marked.map((text) => text.trim())).toEqual(whats.map(() => "Failed"));
});

test("Dates: From today and To today show today's entries; From tomorrow shows No entries match these filters.", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "dates", testInfo);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  // The day of this sign-in's entry, and the day after it, in the browser's time zone: not the day
  // this line runs, which is later than the entry's after a midnight (pull request 26, review round 1).
  const { today, tomorrow, todayText } = await days(page, await ownSignInAt(page, origin));
  await fromField(page).fill(today);
  await toField(page).fill(today);
  await applyAndWait(page);
  expect((await newestRows(page, 1))[0]).toMatchObject({ who: admin.name, what: "Signed in" });
  const times = await rows(page).locator("td:first-child").allTextContents();
  for (const time of times) expect(time.trim().startsWith(`${todayText}, `), time).toBe(true);
  await fromField(page).fill(tomorrow);
  await toField(page).fill("");
  await applyAndWait(page);
  await expect(statusLine(page)).toHaveText(NO_MATCH);
  await expect(table(page)).toHaveCount(0);
});

test("To before From: Apply shows the page's line and sends no read", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "tobefore", testInfo);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(table(page)).toBeVisible();
  const { today, tomorrow } = await days(page);
  const reads = watchReads(page, ACTIVITY_READ);
  await fromField(page).fill(tomorrow);
  await toField(page).fill(today);
  await applyButton(page).click();
  await expect(page.getByText(TO_BEFORE_FROM, { exact: true })).toBeVisible();
  await expect(toField(page)).toHaveAttribute("aria-invalid", "true");
  // The table already shown stays, and nothing is read.
  await expect(table(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(reads).toEqual([]);
});

test("Unusable date (pull request 26, review round 1): a From holding a five-digit year shows the refused-filter line on From and sends no read; Export CSV still exports with the filters applied before", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "baddate", testInfo);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(table(page)).toBeVisible();
  const { today } = await days(page);
  const applies = watchReads(page, ACTIVITY_READ);
  await fromField(page).fill(today);
  await applyAndWait(page);
  const appliedFrom = applies.at(-1).get("from");
  expect(appliedFrom).toBeTruthy();
  const reads = watchReads(page, ACTIVITY_READ);
  await setDateValue(fromField(page), "10000-01-01");
  await expect(fromField(page)).toHaveValue("10000-01-01");
  await applyButton(page).click();
  await expect(page.getByText(BAD_FILTER, { exact: true })).toBeVisible();
  await expect(fromField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(toField(page)).not.toHaveAttribute("aria-invalid", "true");
  // The table already shown stays, and nothing is read.
  await expect(table(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(reads).toEqual([]);
  // The export reads with the filters applied before, never without a date.
  const downloading = page.waitForEvent("download");
  await exportButton(page).click();
  await downloading;
  await expect(exportStatus(page)).toHaveText(/^Exported [\d,]+ entr(y|ies)\.$/);
  const exports = reads.filter((query) => query.get("limit") === "500");
  expect(exports.length).toBeGreaterThan(0);
  expect(exports.map((query) => query.get("from"))).toEqual(exports.map(() => appliedFrom));
});

test("Part of a date (pull request 26, review round 1; Chromium, whose date field takes typed parts): a From holding only a month answers no value; Apply shows the refused-filter line on From and sends no read", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "The iPhone's date field is set through its picker, never part by part.");
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "partdate", testInfo);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(table(page)).toBeVisible();
  await fromField(page).click();
  await page.keyboard.type("12");
  expect(await fromField(page).evaluate((input) => [input.value, input.validity.badInput])).toEqual(["", true]);
  const reads = watchReads(page, ACTIVITY_READ);
  await applyButton(page).click();
  await expect(page.getByText(BAD_FILTER, { exact: true })).toBeVisible();
  await expect(fromField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(table(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(reads).toEqual([]);
});

test("Refused date, nothing applied (pull request 26, review round 2): with no filters applied, a refused From or a To before From leaves Export CSV unavailable, described by the refusal's line, and no export read is sent", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "refusednoexport", testInfo);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(table(page)).toBeVisible();
  const reads = watchReads(page, ACTIVITY_READ);
  await setDateValue(fromField(page), "10000-01-01");
  await applyButton(page).click();
  await expect(page.getByText(BAD_FILTER, { exact: true })).toBeVisible();
  await expect(exportButton(page)).toBeDisabled();
  await expect(exportButton(page)).toHaveAccessibleDescription(BAD_FILTER);
  // A To before From, with nothing applied either.
  const { today, tomorrow } = await days(page);
  await fromField(page).fill(tomorrow);
  await toField(page).fill(today);
  await applyButton(page).click();
  await expect(page.getByText(TO_BEFORE_FROM, { exact: true })).toBeVisible();
  await expect(exportButton(page)).toBeDisabled();
  await expect(exportButton(page)).toHaveAccessibleDescription(TO_BEFORE_FROM);
  await page.waitForLoadState("networkidle");
  expect(reads).toEqual([]);
  // A date Apply accepts makes Export CSV available again.
  await fromField(page).fill("");
  await toField(page).fill(today);
  await applyAndWait(page);
  await expect(exportButton(page)).toBeEnabled();
  // The page moves focus to the table once it is read: a date filled before that can be lost with the field's focus.
  await expect(tableRegion(page)).toBeFocused();
  // Only To applied: a From after it is refused, and an export would ignore that From.
  await fromField(page).fill(tomorrow);
  await applyButton(page).click();
  await expect(page.getByText(TO_BEFORE_FROM, { exact: true })).toBeVisible();
  await expect(exportButton(page)).toBeDisabled();
  // Only To applied, and To itself refused: the export of the To applied and shown stays available.
  await fromField(page).fill("");
  await setDateValue(toField(page), "10000-01-01");
  await applyButton(page).click();
  await expect(page.getByText(BAD_FILTER, { exact: true })).toBeVisible();
  await expect(exportButton(page)).toBeEnabled();
});

test("Clear after part of a date (pull request 26, review round 2; Chromium): Clear filters empties a From holding only a month, so the next Apply reads", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "The iPhone's date field is set through its picker, never part by part.");
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "partclear", testInfo);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(table(page)).toBeVisible();
  await fromField(page).click();
  await page.keyboard.type("12");
  await applyButton(page).click();
  await expect(page.getByText(BAD_FILTER, { exact: true })).toBeVisible();
  const cleared = page.waitForResponse((response) => isPath(ACTIVITY_READ)(response.url()));
  await clearButton(page).click();
  await cleared;
  expect(await fromField(page).evaluate((input) => [input.value, input.validity.badInput])).toEqual(["", false]);
  await applyAndWait(page);
  await expect(page.getByText(BAD_FILTER, { exact: true })).toHaveCount(0);
  await expect(fromField(page)).not.toHaveAttribute("aria-invalid", "true");
});

test("Clear: Clear filters empties the form and shows all entries again", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "clear", testInfo);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(1);
  await personField(page).selectOption({ label: `${admin.name} (${admin.email})` });
  await kindField(page).selectOption({ label: "Failed sign-ins" });
  const { today } = await days(page);
  await fromField(page).fill(today);
  await applyButton(page).click();
  await expect(statusLine(page)).toHaveText(NO_MATCH);
  const reads = watchReads(page, ACTIVITY_READ);
  await clearButton(page).click();
  await expect(personField(page)).toHaveValue("");
  await expect(kindField(page)).toHaveValue("");
  await expect(fromField(page)).toHaveValue("");
  await expect(toField(page)).toHaveValue("");
  await expect.poll(() => rows(page).count()).toBeGreaterThan(1);
  expect((await newestRows(page, 1))[0]).toMatchObject({ who: admin.name, what: "Signed in" });
  expect(reads.map((query) => [...query.keys()].sort())).toEqual([["limit"]]);
  // Focus moves to the table's region, which its caption names, after the read (D-9).
  await expect(tableRegion(page)).toBeFocused();
});

test("Older (mocked): a first page with next shows 100 rows, Show older entries reads with the cursor and shows 200, and the button goes when next is null", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "older", testInfo);
  const first = mockPage(1, 100);
  const second = mockPage(101, 200);
  await page.route(isPath(ACTIVITY_READ), (route) => {
    const before = new URL(route.request().url()).searchParams.get("before");
    if (before === null) return route.fulfill(jsonReply({ entries: first, next: cursorOf(first.at(-1)) }));
    if (before === cursorOf(first.at(-1))) return route.fulfill(jsonReply({ entries: second, next: null }));
    return route.fulfill(jsonReply({ error: { code: "invalid_input", message: "x" } }, 400));
  });
  const reads = watchReads(page, ACTIVITY_READ);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(100);
  await expect(olderButton(page)).toBeVisible();
  await olderButton(page).click();
  await expect(rows(page)).toHaveCount(200);
  expect(await rowText(rows(page).nth(199))).toMatchObject({ who: "Mocked Actor", what: "Name changed", detail: "From Old 200 to New 200." });
  expect(await rowText(rows(page).nth(100))).toMatchObject({ detail: "From Old 101 to New 101." });
  await expect(olderButton(page)).toHaveCount(0);
  expect(reads.map((query) => [query.get("before"), query.get("limit")])).toEqual([[null, "100"], [cursorOf(first.at(-1)), "100"]]);
});

test("Read failed (mocked): no answer shows the failure line with Try again, which reads again and shows the table", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "failed", testInfo);
  let failing = true;
  await page.route(isPath(ACTIVITY_READ), (route) => (failing ? route.abort("connectionreset") : route.fulfill(jsonReply({ entries: [mockEntry(1, "After retry")], next: null }))));
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(statusLine(page)).toHaveText(LOAD_FAILED);
  await expect(table(page)).toHaveCount(0);
  failing = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(rows(page)).toHaveCount(1);
  expect(await rowText(rows(page).first())).toMatchObject({ detail: "From Old After retry to New After retry." });
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect(tableRegion(page)).toBeFocused();
});

test("Bad filter (mocked): a read answered invalid_input shows its line, and focus moves to the status line", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "badfilter", testInfo);
  await page.route(isPath(ACTIVITY_READ), (route) => {
    const group = new URL(route.request().url()).searchParams.get("group");
    if (group === null) return route.fulfill(jsonReply({ entries: [mockEntry(1)], next: null }));
    return route.fulfill(jsonReply({ error: { code: "invalid_input", message: "The request is not valid.", field: "group" } }, 400));
  });
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(1);
  await kindField(page).selectOption({ label: "Failed sign-ins" });
  await applyButton(page).click();
  await expect(statusLine(page)).toHaveText(BAD_FILTER);
  await expect(statusLine(page)).toBeFocused();
  await expect(table(page)).toHaveCount(0);
});

test("Standard user: a standard user at the address sees story 1.10's administrator-only text; no read of the log is sent, and the route refuses administrator_only", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const standard = await accountThroughApi(playwright, origin, { email: emailFor("standard", testInfo), name: nameFor("Standard Person", testInfo), role: "standard" });
  const reads = watchReads(page, ACTIVITY_READ);
  await signIn(page, origin, standard);
  await page.goto(`${origin}${ACTIVITY_PATH}`);
  await expect(page.getByTestId("account-name")).toHaveText(standard.name);
  await expect(page.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect(activityHeading(page)).toHaveCount(0);
  await expect(table(page)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(reads).toEqual([]);
  const direct = await page.request.get(`${origin}${ACTIVITY_READ}`, { headers: APP });
  expect(direct.status()).toBe(403);
  expect((await direct.json()).error.code).toBe("administrator_only");
});

test("Empty (mocked): no entries shows Nothing has been recorded yet.", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "empty", testInfo);
  await page.route(isPath(ACTIVITY_READ), (route) => route.fulfill(jsonReply({ entries: [], next: null })));
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(statusLine(page)).toHaveText(NOTHING_YET);
  await expect(table(page)).toHaveCount(0);
  await expect(olderButton(page)).toHaveCount(0);
});

test("Stale answer (mocked): Apply while the first read is slow; when the slow answer arrives the table shows the second read's rows only", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "stale", testInfo);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let slowDone;
  const slowAnswered = new Promise((resolve) => { slowDone = resolve; });
  await page.route(isPath(ACTIVITY_READ), async (route) => {
    const group = new URL(route.request().url()).searchParams.get("group");
    if (group === null) {
      await held;
      await route.fulfill(jsonReply({ entries: [mockEntry(1, "Slow first"), mockEntry(2, "Slow second")], next: cursorOf(mockEntry(2)) }));
      slowDone();
      return;
    }
    await route.fulfill(jsonReply({ entries: [mockEntry(3, "Applied")], next: null }));
  });
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(statusLine(page)).toHaveText("Loading activity…");
  await kindField(page).selectOption({ label: "Accounts and roles" });
  await applyButton(page).click();
  await expect(rows(page)).toHaveCount(1);
  release();
  await slowAnswered;
  // Let the slow answer reach the page and be dropped.
  await page.evaluate(() => new Promise((resolve) => { setTimeout(resolve, 300); }));
  await expect(rows(page)).toHaveCount(1);
  expect(await rowText(rows(page).first())).toMatchObject({ detail: "From Old Applied to New Applied." });
  await expect(olderButton(page)).toHaveCount(0);
});

test("People unavailable (mocked): the Users read fails; Person offers only Everyone with its line, and the table loads", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "people", testInfo);
  await page.route(isPath(ACCOUNTS_READ), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(personField(page).locator("option")).toHaveText(["Everyone"]);
  await expect(page.getByText(PEOPLE_FAILED, { exact: true })).toBeVisible();
  await expect.poll(async () => (await newestRows(page, 1))[0]).toMatchObject({ who: admin.name, what: "Signed in" });
});

test("Unknown kind (mocked): an entry of kind unknown shows Unknown entry and its detail; the rest of the page is intact", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "unknownkind", testInfo);
  const at = new Date(MOCK_BASE).toISOString();
  const unknown = {
    id: 9, at, lastAt: at, kind: "unknown", actor: { kind: "unknown", id: null, name: null, email: null, via: null },
    subject: null, project: null, networkAddress: null, count: 1, detail: null, accounts: [],
  };
  await page.route(isPath(ACTIVITY_READ), (route) => route.fulfill(jsonReply({ entries: [unknown, mockEntry(1, "Known")], next: null })));
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(2);
  expect(await rowText(rows(page).nth(0))).toMatchObject({ what: "Unknown entry", marks: [], detail: "Recorded by a later version of the software." });
  expect(await rowText(rows(page).nth(1))).toMatchObject({ who: "Mocked Actor", what: "Name changed", detail: "From Old Known to New Known." });
  await expect(filters(page)).toBeVisible();
  await expect(page.getByText(LEAD, { exact: true })).toBeVisible();
});

test("Accessibility: the page with real entries and marks, and with filters applied, has no serious or critical axe violation (standing rule 15)", async ({ page, browser, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "axe", testInfo);
  await failedSignIn(browser, origin, testInfo, admin.email, WRONG_PASSWORD);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(1);
  await expect(page.locator(".activity-mark").first()).toBeVisible();
  await expectAccessible(page);
  await kindField(page).selectOption({ label: "Failed sign-ins" });
  await applyAndWait(page);
  await expect(rows(page).first().locator(".activity-mark")).toHaveText("Failed");
  await expectAccessible(page);
  const { today, tomorrow } = await days(page);
  await fromField(page).fill(tomorrow);
  await toField(page).fill(today);
  await applyButton(page).click();
  await expect(page.getByText(TO_BEFORE_FROM, { exact: true })).toBeVisible();
  await expectAccessible(page);
});

test("People capped (mocked): a Users read cut at its cap shows Only the first 2,000 people are listed here., which describes the Person field", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "peoplecapped", testInfo);
  await page.route(isPath(ACCOUNTS_READ), async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, accountsTruncated: true } });
  });
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(page.getByText(PEOPLE_CAPPED, { exact: true })).toBeVisible();
  await expect(personField(page)).toHaveAccessibleDescription(PEOPLE_CAPPED);
  await expect(personField(page).locator("option", { hasText: `${admin.name} (${admin.email})` })).toHaveCount(1);
  await expect(page.getByText(PEOPLE_FAILED)).toHaveCount(0);
});

test("Older failed (mocked): the second page fails; the first 100 rows stay, its line shows, focus is on its Try again, which appends the next page; focus then stays on Show older entries while more remain, and goes to the table once next is null", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "olderfailed", testInfo);
  const first = mockPage(1, 100);
  const second = mockPage(101, 200);
  const third = mockPage(201, 250);
  let secondFails = true;
  await page.route(isPath(ACTIVITY_READ), (route) => {
    const before = new URL(route.request().url()).searchParams.get("before");
    if (before === null) return route.fulfill(jsonReply({ entries: first, next: cursorOf(first.at(-1)) }));
    if (before === cursorOf(first.at(-1))) {
      if (secondFails) return route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500));
      return route.fulfill(jsonReply({ entries: second, next: cursorOf(second.at(-1)) }));
    }
    if (before === cursorOf(second.at(-1))) return route.fulfill(jsonReply({ entries: third, next: null }));
    return route.fulfill(jsonReply({ error: { code: "invalid_input", message: "x" } }, 400));
  });
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(100);
  await olderButton(page).click();
  const failure = page.getByRole("alert").filter({ hasText: OLDER_FAILED });
  await expect(failure).toHaveText(OLDER_FAILED);
  await expect(rows(page)).toHaveCount(100);
  await expect(olderButton(page)).toHaveCount(0);
  const retry = page.locator(".activity-more").getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  secondFails = false;
  await retry.click();
  await expect(rows(page)).toHaveCount(200);
  await expect(page.getByText(OLDER_FAILED)).toHaveCount(0);
  expect(await rowText(rows(page).nth(199))).toMatchObject({ detail: "From Old 200 to New 200." });
  await expect(olderButton(page)).toBeFocused();
  await olderButton(page).click();
  await expect(rows(page)).toHaveCount(250);
  await expect(olderButton(page)).toHaveCount(0);
  await expect(tableRegion(page)).toBeFocused();
});

test("Signed out, then the dialog closes: a read refused not_signed_in shows the session-ended dialog; signing in again as the same account reads the log again with the applied filters", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "signedout", testInfo);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(0);
  await markDocument(page);
  await kindField(page).selectOption({ label: "Sign-ins and sign-outs" });
  await applyAndWait(page);
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  // The page learns of it from its next read (story 1.6's E1).
  await applyButton(page).click();
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  // The section beneath the dialog (hidden from assistive technology, so found by its selector).
  await expect(page.locator(".administration-section h2")).toHaveText("Activity");
  const reads = watchReads(page, ACTIVITY_READ);
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => reads.length, { message: "the log read again after the dialog's sign-in" }).toBe(1);
  expect(Object.fromEntries(reads[0])).toEqual({ group: "sign_ins", limit: "100" });
  await expect(kindField(page)).toHaveValue("sign_ins");
  await expect.poll(async () => (await newestRows(page, 1))[0]).toMatchObject({ who: admin.name, what: "Signed in" });
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Demoted, Try again: a read answered administrator_only shows the standard user's text in place of the section and reads the session; promoted again, the table returns without a reload", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "demoted", testInfo);
  // The first read fails, so the page offers Try again.
  await page.route(isPath(ACTIVITY_READ), (route) => route.abort("failed"));
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(statusLine(page)).toHaveText(LOAD_FAILED);
  await page.unroute(isPath(ACTIVITY_READ));
  await markDocument(page);
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  const sessionReads = watchReads(page, "/api/v1/session");
  await page.getByRole("button", { name: "Try again" }).click();
  const section = activitySection(page);
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect(section.getByRole("link", { name: "Go to Projects" })).toHaveAttribute("href", "/projects");
  await expect(table(page)).toHaveCount(0);
  await expect(filters(page)).toHaveCount(0);
  await expect(page.getByText(LOAD_FAILED)).toHaveCount(0);
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  await menuOffersAdministration(page, false, "the menu lost Administration");
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await expect(table(page)).toBeVisible();
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toHaveCount(0);
  await expect(filters(page)).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Promoted before a stale refusal: a read sent before the session showed a standard user, answered administrator_only after the session showed the promotion, reads the log again once, and the table returns (as ProjectsAdmin; pull request 24, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "promotedbefore", testInfo);
  await page.route(isPath(ACTIVITY_READ), (route) => route.abort("failed"));
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(statusLine(page)).toHaveText(LOAD_FAILED);
  await page.unroute(isPath(ACTIVITY_READ));
  await markDocument(page);
  // Demoted, and the page has not read it yet: once it has, Try again is held (SCRUM-274).
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  // Try again's read is held; promoted meanwhile, and the session shows it; then the held read is
  // answered administrator_only, as it was sent before the promotion.
  const stale = gate();
  let held = 0;
  await page.route(isPath(ACTIVITY_READ), async (route) => {
    if (held > 0) return route.fallback();
    held += 1;
    await stale.held;
    return route.fulfill(jsonReply({ error: { code: "administrator_only", message: ADMIN_ONLY } }, 403));
  });
  const reads = watchReads(page, ACTIVITY_READ);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => held, { message: "Try again's read is held" }).toBe(1);
  // The session now shows a standard user; the page stays (story 1.10's D-17).
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows a standard user");
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await menuOffersAdministration(page, true, "the session shows the promotion");
  stale.release();
  await expect(table(page)).toBeVisible();
  await expect(activitySection(page).getByText(STANDARD_ONLY, { exact: true })).toHaveCount(0);
  expect(reads, "Try again's read, then one more").toHaveLength(2);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await page.unroute(isPath(ACTIVITY_READ));
});

test("Promoted before a refusal, refused again (mocked): when the read after a stale administrator_only is refused administrator_only too, the standard user's text stays and no further read is sent (as ProjectsAdmin; pull request 24, review round 1)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "refusedagain", testInfo);
  await page.route(isPath(ACTIVITY_READ), (route) => route.abort("failed"));
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(statusLine(page)).toHaveText(LOAD_FAILED);
  await page.unroute(isPath(ACTIVITY_READ));
  // Demoted, and the page has not read it yet: once it has, Try again is held (SCRUM-274).
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  // Every read from now on is answered administrator_only; the first is held until the session
  // shows the promotion.
  const stale = gate();
  let held = 0;
  await page.route(isPath(ACTIVITY_READ), async (route) => {
    held += 1;
    if (held === 1) await stale.held;
    return route.fulfill(jsonReply({ error: { code: "administrator_only", message: ADMIN_ONLY } }, 403));
  });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => held, { message: "Try again's read is held" }).toBe(1);
  // The session now shows a standard user; the page stays (story 1.10's D-17).
  await reread(page);
  await menuOffersAdministration(page, false, "the session shows a standard user");
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "administrator"));
  await reread(page);
  await menuOffersAdministration(page, true, "the session shows the promotion");
  stale.release();
  const section = activitySection(page);
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect.poll(() => held, { message: "one more read after the stale refusal" }).toBe(2);
  // A loop of reads would have sent more by now.
  await page.waitForTimeout(1_500);
  expect(held, "no further read").toBe(2);
  await expect(section.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await page.unroute(isPath(ACTIVITY_READ));
});

// The CSV export (story 1.14, spec 5; D-11, D-18, D-19; criteria 10 and 15). Real entries reach the
// downloaded file through the real read; the paging, a failure, a cancel and a slow read are answered
// by `page.route`. The file's times are UTC (D-19) and the table's the viewer's, so rows are matched
// by each row's instant and the Detail with its times set aside.
const EXPORT_HEADER = ["Time (UTC)", "Last time (UTC)", "Who", "Via", "What", "Detail", "Account", "Account's email", "Project", "Network address", "Count", "Marks"];
const EXPORT_CANCELLED = "Export cancelled. Nothing was saved.";
const EXPORT_FAILED = "The export stopped: Activity could not be loaded. Check the connection and try again. Nothing was saved.";
const exportButton = (page) => page.getByRole("button", { name: "Export CSV" });
const cancelExportButton = (page) => page.getByRole("button", { name: "Cancel", exact: true });
const exportStatus = (page) => page.locator(".activity-export-status");
const isExportRead = (url) => isPath(ACTIVITY_READ)(url) && new URL(url).searchParams.get("limit") === "500";

/** RFC 4180's records: quoted cells, doubled quotes, CRLF between records. */
function parseCsv(text) {
  const records = [];
  let record = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === "\"" && text[index + 1] === "\"") {
        cell += "\"";
        index += 1;
      } else if (char === "\"") quoted = false;
      else cell += char;
    } else if (char === "\"") quoted = true;
    else if (char === ",") {
      record.push(cell);
      cell = "";
    } else if (char === "\r" && text[index + 1] === "\n") {
      record.push(cell);
      records.push(record);
      record = [];
      cell = "";
      index += 1;
    } else cell += char;
  }
  if (cell !== "" || record.length > 0) {
    record.push(cell);
    records.push(record);
  }
  return records;
}

/** Presses Export CSV and answers the download's name and records; checks the byte-order mark, CRLF and the header. */
async function exportAndRead(page) {
  const downloading = page.waitForEvent("download");
  await exportButton(page).click();
  const download = await downloading;
  const bytes = await readFile(await download.path());
  expect([...bytes.subarray(0, 3)], "UTF-8's byte-order mark").toEqual([0xef, 0xbb, 0xbf]);
  const text = bytes.subarray(3).toString("utf8");
  expect(text.endsWith("\r\n")).toBe(true);
  expect(/[^\r]\n/.test(text), "every line ends with CRLF").toBe(false);
  const [header, ...records] = parseCsv(text);
  expect(header).toEqual(EXPORT_HEADER);
  return { name: download.suggestedFilename(), records };
}

/** Every row of the table: its instant, Who, What, marks and Detail. */
async function tableRows(page) {
  const count = await rows(page).count();
  const read = [];
  for (let index = 0; index < count; index += 1) {
    const row = rows(page).nth(index);
    read.push({ at: await row.locator("time").getAttribute("datetime"), ...(await rowText(row)) });
  }
  return read;
}

const localTimes = /\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}:\d{2}/g;
const utcTimes = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/g;
const utcSeconds = (iso) => new Date(iso).toISOString().replace(/\.\d{3}Z$/, "Z");

/** Counts the page's downloads from now on. */
function countDownloads(page) {
  const seen = { count: 0 };
  page.on("download", () => {
    seen.count += 1;
  });
  return seen;
}

/** Keeps the signal of each export read the page sends (`limit=500`), so a test can see it aborted. */
async function watchExportSignals(page) {
  await page.addInitScript(() => {
    const original = window.fetch;
    window.__exportSignals = [];
    window.fetch = (input, init) => {
      if (String(input).includes("/api/v1/activity?") && String(input).includes("limit=500")) window.__exportSignals.push(init?.signal);
      return original(input, init);
    };
  });
}

const exportSignalsAborted = (page) => page.evaluate(() => window.__exportSignals.map((signal) => Boolean(signal?.aborted)));

test("Download (criteria 10 and 15): an account renamed to begin with = and filtered to; the file's rows match the table's, in UTC, and its cells beginning = begin '=", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "download", testInfo);
  const person = { email: emailFor("downloadperson", testInfo), name: nameFor("Download Person", testInfo) };
  const formula = `=HYPERLINK("x") ${nameFor("Formula", testInfo)}`;
  await signIn(page, origin, admin);
  const api = await browserApi(page, origin);
  const link = await api.invite({ ...person, role: "standard" });
  await accept(playwright, origin, link, person.name);
  await api.rename(person.email, formula);
  // Recorded with the new name: its Account cell, and its Detail's account, begin with =.
  await api.setRole(person.email, "administrator");
  await openActivity(page, origin);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(1);
  await personField(page).selectOption({ label: `${formula} (${person.email})` });
  await applyAndWait(page);
  await expect(rows(page)).toHaveCount(3);
  const shown = await tableRows(page);
  const reads = watchReads(page, ACTIVITY_READ);
  // The file is named on the browser's day as the download starts: the day before the click and the
  // day after the download are both allowed, and they differ only when midnight fell between them
  // (pull request 26, review round 1).
  const before = (await days(page)).today;
  const { name, records } = await exportAndRead(page);
  const after = (await days(page)).today;
  expect([...new Set([before, after])].map((day) => `activity-log-${day}.csv`)).toContain(name);
  await expect(exportStatus(page)).toHaveText("Exported 3 entries.");
  await expect(exportButton(page)).toBeEnabled();
  // The export read with the filters applied, 500 entries a request.
  const personId = await api.idOf(person.email);
  expect(reads.map((query) => [query.get("person"), query.get("limit")])).toEqual([[personId, "500"]]);
  expect(records).toHaveLength(shown.length);
  records.forEach((record, index) => {
    const row = shown[index];
    expect(record).toHaveLength(EXPORT_HEADER.length);
    const [at, , who, , what, detail, , , , , , marks] = record;
    expect(at).toBe(utcSeconds(row.at));
    expect(who.replace(/^'(?=[=+\-@])/, "")).toBe(row.who);
    expect(what).toBe(row.what);
    expect(marks).toBe(row.marks.join("; "));
    expect(detail.replace(utcTimes, "‹time›")).toBe(row.detail.replace(localTimes, "‹time›"));
  });
  // The role change, newest: its Account cell is the formula name, guarded.
  const [role] = records;
  expect(role[4]).toBe("Installation role changed");
  expect(role[6]).toBe(`'${formula}`);
  expect(role[7]).toBe(person.email);
  expect(role[11]).toBe("Administrative change");
  // No cell of the file begins with a formula character unguarded.
  for (const record of records) for (const cell of record) expect(/^[=+\-@\t\r]/.test(cell), cell).toBe(false);
});

test("Filtered download (criterion 10): Kind = Failed sign-ins exports only failures", async ({ page, browser, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "filtereddownload", testInfo);
  const address = await failedSignIn(browser, origin, testInfo, admin.email, WRONG_PASSWORD);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(1);
  const reads = watchReads(page, ACTIVITY_READ);
  await kindField(page).selectOption({ label: "Failed sign-ins" });
  await applyAndWait(page);
  const group = reads.at(-1).get("group");
  expect(group).not.toBeNull();
  // An edit to the form that is not applied does not reach the export.
  await kindField(page).selectOption({ label: "Accounts and roles" });
  const { records } = await exportAndRead(page);
  expect(records.length).toBeGreaterThan(0);
  expect(new Set(records.map((record) => record[4]))).toEqual(new Set(["Failed sign-in"]));
  expect(new Set(records.map((record) => record[11]))).toEqual(new Set(["Failed"]));
  expect(records.some((record) => record[2] === address && record[6] === admin.name && record[7] === admin.email)).toBe(true);
  const exportReads = reads.filter((query) => query.get("limit") === "500");
  expect(exportReads.length).toBeGreaterThan(0);
  for (const query of exportReads) expect(query.get("group")).toBe(group);
});

test("Snapshot (mocked): Apply pressed during an export; every export read carries the filters of the start, and the file holds every page", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "snapshot", testInfo);
  const first = mockPage(1, 2);
  const second = mockPage(3, 3);
  const firstHeld = gate();
  await page.route(isPath(ACTIVITY_READ), async (route) => {
    const url = route.request().url();
    if (!isExportRead(url)) return route.fulfill(jsonReply({ entries: [mockEntry(1)], next: null }));
    const before = new URL(url).searchParams.get("before");
    if (before === null) {
      await firstHeld.held;
      return route.fulfill(jsonReply({ entries: first, next: cursorOf(first.at(-1)) }));
    }
    return route.fulfill(jsonReply({ entries: second, next: null }));
  });
  const reads = watchReads(page, ACTIVITY_READ);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await kindField(page).selectOption({ label: "Failed sign-ins" });
  await applyAndWait(page);
  const started = reads.at(-1).get("group");
  expect(started).not.toBeNull();
  const downloading = page.waitForEvent("download");
  await exportButton(page).click();
  await expect(exportStatus(page)).toHaveText("Exporting… 0 entries");
  await expect(exportButton(page)).toBeDisabled();
  await expect(cancelExportButton(page)).toBeFocused();
  await kindField(page).selectOption({ label: "Accounts and roles" });
  await applyAndWait(page);
  expect(reads.at(-1).get("group")).not.toBe(started);
  firstHeld.release();
  const download = await downloading;
  await expect(exportStatus(page)).toHaveText("Exported 3 entries.");
  const [, ...records] = parseCsv((await readFile(await download.path(), "utf8")).replace(/^\uFEFF/, ""));
  expect(records.map((record) => record[5])).toEqual(["From Old 1 to New 1.", "From Old 2 to New 2.", "From Old 3 to New 3."]);
  const exportReads = reads.filter((query) => query.get("limit") === "500");
  expect(exportReads.map((query) => [query.get("group"), query.get("before")])).toEqual([[started, null], [started, cursorOf(first.at(-1))]]);
  await page.unroute(isPath(ACTIVITY_READ));
});

test("Abort and accessibility (mocked): Cancel during a slow read aborts the request and reads as cancelled; the section replaced while an export runs aborts it too; nothing is saved; an export running has no serious or critical axe violation", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "abort", testInfo);
  await watchExportSignals(page);
  // Export reads are never answered: only an abort ends them. The table's read is refused
  // administrator_only once `demoted` is set.
  let demoted = false;
  await page.route(isPath(ACTIVITY_READ), (route) => {
    if (isExportRead(route.request().url())) return undefined;
    if (demoted) return route.fulfill(jsonReply({ error: { code: "administrator_only", message: ADMIN_ONLY } }, 403));
    return route.fulfill(jsonReply({ entries: [mockEntry(1)], next: null }));
  });
  const downloads = countDownloads(page);
  const failedExports = [];
  page.on("requestfailed", (request) => { if (isExportRead(request.url())) failedExports.push(request.url()); });
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(1);
  await exportButton(page).click();
  await expect(exportStatus(page)).toHaveText("Exporting… 0 entries");
  await expect(exportButton(page)).toBeDisabled();
  await expect(cancelExportButton(page)).toBeFocused();
  await expect.poll(() => exportSignalsAborted(page)).toEqual([false]);
  await expectAccessible(page);
  await cancelExportButton(page).click();
  await expect(exportStatus(page)).toHaveText(EXPORT_CANCELLED);
  await expect.poll(() => exportSignalsAborted(page)).toEqual([true]);
  await expect(cancelExportButton(page)).toHaveCount(0);
  await expect(exportButton(page)).toBeEnabled();
  // Focus was on Cancel, which went: it is on Export CSV again.
  await expect(exportButton(page)).toBeFocused();
  await expect.poll(() => failedExports.length, { message: "the cancelled read failed as aborted" }).toBe(1);
  // The section replaced in the page (a read refused administrator_only shows the standard user's
  // text) while an export runs: its request is aborted, as on leaving the section. (The left-hand
  // list loads a new page, which ends the document and its requests.)
  await exportButton(page).click();
  await expect.poll(() => exportSignalsAborted(page)).toEqual([true, false]);
  demoted = true;
  await applyButton(page).click();
  await expect(activitySection(page).getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect.poll(() => exportSignalsAborted(page)).toEqual([true, true]);
  await expect.poll(() => failedExports.length, { message: "the running read failed as aborted" }).toBe(2);
  await page.waitForTimeout(1_000);
  expect(downloads.count, "nothing was saved").toBe(0);
  await page.unroute(isPath(ACTIVITY_READ));
});

test("Failure (mocked): the second read gets no answer; the export stops with its line and nothing is saved", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "exportfailed", testInfo);
  const first = mockPage(1, 2);
  await page.route(isPath(ACTIVITY_READ), (route) => {
    const url = route.request().url();
    if (!isExportRead(url)) return route.fulfill(jsonReply({ entries: first, next: null }));
    if (new URL(url).searchParams.get("before") === null) return route.fulfill(jsonReply({ entries: first, next: cursorOf(first.at(-1)) }));
    return route.abort("connectionreset");
  });
  const downloads = countDownloads(page);
  const reads = watchReads(page, ACTIVITY_READ);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(2);
  await exportButton(page).click();
  await expect(exportStatus(page)).toHaveText(EXPORT_FAILED);
  await expect(exportButton(page)).toBeEnabled();
  expect(reads.filter((query) => query.get("limit") === "500")).toHaveLength(2);
  await page.waitForTimeout(1_000);
  expect(downloads.count, "nothing was saved").toBe(0);
  // The table is untouched.
  await expect(rows(page)).toHaveCount(2);
  await page.unroute(isPath(ACTIVITY_READ));
});

test("Refused export, signed out (review round 1): an export read refused not_signed_in opens the session-ended dialog; the export stops with its line and nothing is saved", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "exportsignedout", testInfo);
  const downloads = countDownloads(page);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(0);
  await asSecond(playwright, origin, (api) => api.signOutEverywhere(admin.email));
  await exportButton(page).click();
  await expect(endedDialog(page)).toBeVisible();
  // Beneath the dialog (hidden from assistive technology, so found by its selector).
  await expect(exportStatus(page)).toHaveText(/^The export stopped: .+\. Nothing was saved\.$/);
  await expect(page.locator(".activity-export button", { hasText: "Cancel" })).toHaveCount(0);
  expect(downloads.count, "nothing was saved").toBe(0);
});

test("Two exports (mocked; pull request 26, review round 1): a refused export's session read that answers late, after a second export started, leaves the second running with its Cancel, and it finishes", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "twoexports", testInfo);
  const entries = mockPage(1, 2);
  let exportReads = 0;
  let releaseSecond = null;
  const secondHeld = new Promise((resolve) => { releaseSecond = resolve; });
  await page.route(isPath(ACTIVITY_READ), async (route) => {
    if (!isExportRead(route.request().url())) return route.fulfill(jsonReply({ entries, next: null }));
    exportReads += 1;
    // The first export is refused as signed out; the second is held, then answered.
    if (exportReads === 1) return route.fulfill(jsonReply({ error: { code: "not_signed_in", message: "Sign in again to continue." } }, 401));
    await secondHeld;
    return route.fulfill(jsonReply({ entries, next: null }));
  });
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(2);
  // The refusal's session read is held, then gets no answer: the read cannot be checked, so the first
  // export's line is set again with the refusal's own message, and no dialog opens.
  let holdSession = true;
  let releaseSession = null;
  const sessionHeld = new Promise((resolve) => { releaseSession = resolve; });
  let sessionSeen = false;
  await page.route(isPath("/api/v1/session"), async (route) => {
    if (!holdSession) return route.continue();
    sessionSeen = true;
    await sessionHeld;
    return route.abort("connectionreset");
  });
  const downloads = countDownloads(page);
  await exportButton(page).click();
  await expect(exportStatus(page)).toHaveText(/^The export stopped: .+\. Nothing was saved\.$/);
  await expect.poll(() => sessionSeen, { message: "the refusal's session read was sent" }).toBe(true);
  // The second export starts while the first one's session read is still out.
  await exportButton(page).click();
  await expect(exportStatus(page)).toHaveText("Exporting… 0 entries");
  await expect(cancelExportButton(page)).toBeVisible();
  holdSession = false;
  const sessionFailed = page.waitForEvent("requestfailed", (request) => isPath("/api/v1/session")(request.url()));
  releaseSession();
  await sessionFailed;
  // The page's handler of that failure runs after the event; give it time to have run.
  await page.waitForTimeout(1_000);
  await expect(endedDialog(page)).toHaveCount(0);
  // The first export's late line changed nothing of the second's.
  await expect(exportStatus(page)).toHaveText("Exporting… 0 entries");
  await expect(cancelExportButton(page)).toBeVisible();
  releaseSecond();
  await expect(exportStatus(page)).toHaveText("Exported 2 entries.");
  await expect.poll(() => downloads.count, { message: "the second export was saved" }).toBe(1);
  await page.unroute(isPath("/api/v1/session"));
  await page.unroute(isPath(ACTIVITY_READ));
});

test("Refused export over a pending read (mocked; pull request 26, review round 1): an export refused administrator_only while Apply's read is out keeps the standard user's text when that read answers later", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "exportoverread", testInfo);
  let holdTable = false;
  let releaseTable = null;
  const tableHeld = new Promise((resolve) => { releaseTable = resolve; });
  await page.route(isPath(ACTIVITY_READ), async (route) => {
    if (isExportRead(route.request().url())) return route.fulfill(jsonReply({ error: { code: "administrator_only", message: ADMIN_ONLY } }, 403));
    if (holdTable) await tableHeld;
    return route.fulfill(jsonReply({ entries: [mockEntry(1, "Late rows")], next: null }));
  });
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(1);
  // Apply's read is held; the export is refused meanwhile.
  holdTable = true;
  const tableAnswered = page.waitForResponse((response) => isPath(ACTIVITY_READ)(response.url()) && !isExportRead(response.url()));
  await applyButton(page).click();
  await expect(statusLine(page)).toHaveText("Loading activity…");
  await exportButton(page).click();
  await expect(activitySection(page).getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  // Apply's read answers now, with rows: they are not shown.
  releaseTable();
  await tableAnswered;
  await page.waitForTimeout(500);
  await expect(activitySection(page).getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect(table(page)).toHaveCount(0);
  await page.unroute(isPath(ACTIVITY_READ));
});

test("Cancel while a date is refused (mocked; pull request 26, review round 3): an export with no dates applied, a From refused while it runs, then Cancel by keyboard: Export CSV stays unavailable and focus moves to the refused From", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "cancelrefused", testInfo);
  let releaseExport = null;
  const exportHeld = new Promise((resolve) => { releaseExport = resolve; });
  await page.route(isPath(ACTIVITY_READ), async (route) => {
    if (!isExportRead(route.request().url())) return route.fulfill(jsonReply({ entries: mockPage(1, 2), next: null }));
    await exportHeld;
    return route.fulfill(jsonReply({ entries: mockPage(1, 2), next: null })).catch(() => {});
  });
  const downloads = countDownloads(page);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(2);
  await exportButton(page).click();
  await expect(exportStatus(page)).toHaveText("Exporting… 0 entries");
  await setDateValue(fromField(page), "10000-01-01");
  await applyButton(page).click();
  await expect(page.getByText(BAD_FILTER, { exact: true })).toBeVisible();
  await cancelExportButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(exportStatus(page)).toHaveText("Export cancelled. Nothing was saved.");
  await expect(exportButton(page)).toBeDisabled();
  await expect(fromField(page)).toBeFocused();
  releaseExport();
  await page.waitForTimeout(500);
  expect(downloads.count, "nothing was saved").toBe(0);
  await page.unroute(isPath(ACTIVITY_READ));
});

test("Export finished while a date is refused (mocked; pull request 26, review round 3): the export, started with no dates applied, finishes with focus on Cancel; Export CSV stays unavailable and focus moves to the refused From", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "donerefused", testInfo);
  let releaseExport = null;
  const exportHeld = new Promise((resolve) => { releaseExport = resolve; });
  await page.route(isPath(ACTIVITY_READ), async (route) => {
    if (!isExportRead(route.request().url())) return route.fulfill(jsonReply({ entries: mockPage(1, 2), next: null }));
    await exportHeld;
    return route.fulfill(jsonReply({ entries: mockPage(1, 2), next: null }));
  });
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect(rows(page)).toHaveCount(2);
  await exportButton(page).click();
  await expect(exportStatus(page)).toHaveText("Exporting… 0 entries");
  await setDateValue(fromField(page), "10000-01-01");
  await applyButton(page).click();
  await expect(page.getByText(BAD_FILTER, { exact: true })).toBeVisible();
  await cancelExportButton(page).focus();
  const downloading = page.waitForEvent("download");
  releaseExport();
  await downloading;
  await expect(exportStatus(page)).toHaveText("Exported 2 entries.");
  await expect(exportButton(page)).toBeDisabled();
  await expect(fromField(page)).toBeFocused();
  await page.unroute(isPath(ACTIVITY_READ));
});

test("Refused export, demoted (review round 1): an export read refused administrator_only puts the standard user's text in place of the section and reads the session; nothing is saved", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "exportdemoted", testInfo);
  const downloads = countDownloads(page);
  await signIn(page, origin, admin);
  await openActivity(page, origin);
  await expect.poll(() => rows(page).count()).toBeGreaterThan(0);
  await asSecond(playwright, origin, (api) => api.setRole(admin.email, "standard"));
  const sessionReads = watchReads(page, "/api/v1/session");
  await exportButton(page).click();
  await expect(activitySection(page).getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect(table(page)).toHaveCount(0);
  await expect(exportButton(page)).toHaveCount(0);
  await expect.poll(() => sessionReads.length, { message: "the refusal brought a session read" }).toBeGreaterThan(0);
  expect(downloads.count, "nothing was saved").toBe(0);
});
