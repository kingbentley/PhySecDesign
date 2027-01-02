import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { expectSettingsBackdrop } from "./backdrop-helpers.mjs";
import { expectSecretField } from "./email-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";

// Administration's Settings (story 1.15, spec 6; criteria 1, 2, 3, 12 and 17, supporting 5, 9, 10, 11
// and 16; D-4, D-9, D-10, D-12 to D-14, D-18, D-19) against the real built Worker, on each project's
// second sign-in server (`signInServers(project)[1]`), where every Administration file makes its
// accounts (story 1.7's D-11) and spec 4's file changes a setting; the first sign-in server, which
// signin.spec.mjs signs in on, is never touched. Real actions make the saves; a refusal the served app
// cannot be brought to give (a server bounds refusal past the page's check, no answer, an unknown
// code, no deployment key, a failed read, a stored `http:` address on a test host) is answered by
// `page.route`. The servers are shared by every file of the project (D-19): every test puts every
// setting back through the API in `afterEach` as SECOND, re-reading each group's version first, and
// the file ends by checking the defaults and set-up's name and address are back. Every password here
// is made up for the test, and every map key is generated at run time and never printed: a check on
// a key fails with a message that names no part of it.

// One at a time (the config's single worker). Each new account runs a slow scrypt hash.
test.describe.configure({ mode: "serial", timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a settings page tester's long passphrase";
const USERS_PATH = "/administration/users";
const SETTINGS_PAGE = "/administration/settings";
const ACTIVITY_PAGE = "/administration/activity";
const SETTINGS_READ = "/api/v1/settings";
const SAVES = { installation: "/api/v1/settings/installation", signIn: "/api/v1/settings/sign-in", maps: "/api/v1/settings/maps" };
const SIGN_IN_DEFAULTS = { sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false };

const STANDARD_ONLY = "Only an administrator can open Administration.";
const LEAD = "Each group saves on its own. Changes are recorded in Activity.";
const LOAD_FAILED = "Settings could not be loaded. Check the connection and try again.";
const NOTHING_CHANGED = "Nothing changed.";
const STALE = "Not saved: these settings were changed by someone else since you opened them.";
const NO_ANSWER = "Not known whether this was saved: there was no answer. Reload to check before saving again.";
/** A save lost to an ended session (Kevin, 2026-12-11): "Not saved: " and `not_signed_in`'s message. */
const NOT_SAVED_SIGNED_OUT = "Not saved: Sign in to do this.";
const NAME_BOUNDS = "Enter a name of 1 to 80 characters.";
const ADDRESS_BOUNDS = "Enter an address such as https://survey.example.com, with no path. It must start with https://, except for localhost.";
const HTTP_NOTE = "This address starts with http://, so links sent from it are not encrypted. Change it to the https:// address people use.";
const PERIOD_BOUNDS = "Enter a period from 15 minutes to 30 days, in whole minutes, hours or days.";
const INVITATION_BOUNDS = "Enter a whole number of days from 1 to 30.";
const KEY_BOUNDS = "Enter a key of 20 to 200 characters with no spaces.";
const MAPS_LEAD = "OpenStreetMap and USGS imagery need no key. A Google Maps key lets members use Google's street and satellite maps.";
const NOTICE = "Visible to signed-in users: this key is sent to the browsers of signed-in users so they can load Google maps, so anyone signed in can read it. In Google Cloud, restrict it to this installation's public address and to the Maps JavaScript API.";
const NO_KEY = "No Google Maps key is saved.";
const DEPLOYMENT_KEY_MISSING = "Two-step verification is not available on this installation yet: it has no deployment key. Ask an administrator.";
/** "‹day› ‹month name› ‹year›, ‹HH›:‹mm›", story 1.10's date and time. */
const DATE_TIME = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "settings");
const nameFor = (label, testInfo) => `Settings ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// One matcher per path, so `page.unroute(isPath(path))` removes the route `page.route(isPath(path))`
// added: Playwright matches a function by identity.
const matchers = new Map();
const isPath = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};

const leftList = (page) => page.getByRole("navigation", { name: "Administration" });
const settingsHeading = (page) => page.getByRole("heading", { name: "Settings", exact: true, level: 2 });
const section = (page) => page.getByRole("region", { name: "Settings", exact: true });
const group = (page, name) => page.getByRole("form", { name, exact: true });
const groupHeading = (page, name) => page.getByRole("heading", { name, exact: true, level: 3 });
const statusOf = (page, name) => group(page, name).locator(".settings-status");
const saveIn = (page, name) => group(page, name).getByRole("button", { name: "Save", exact: true });
const reloadIn = (page, name) => group(page, name).getByRole("button", { name: "Reload", exact: true });
const nameField = (page) => page.getByLabel("Installation name", { exact: true });
const addressField = (page) => page.getByLabel("Public address", { exact: true });
const periodField = (page) => page.getByRole("textbox", { name: "Sign out after this long without use", exact: true });
const periodUnit = (page) => page.getByRole("combobox", { name: "Sign out after this long without use Unit", exact: true });
const invitationField = (page) => page.getByLabel("Invitations last", { exact: true });
const creationField = (page) => page.getByLabel("Standard users may create projects", { exact: true });
const keyField = (page) => page.getByLabel("Google Maps key", { exact: true });
const keyState = (page) => group(page, "Maps").locator(".settings-key-state");
const removeDialog = (page) => page.getByRole("dialog", { name: "Remove the Google Maps key?" });
const menuButton = (page) => page.locator(".account-trigger");

/** An administrator's API as SECOND, from a request context of its own. */
async function secondApi(playwright, origin) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, SECOND);
  const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
  return { api, accountId };
}

/** The settings as the read answers them to SECOND. */
async function settingsOf(playwright, origin) {
  const { api } = await secondApi(playwright, origin);
  try {
    const reply = await api.get(`${origin}${SETTINGS_READ}`, { headers: APP });
    expect(reply.status(), "the settings read").toBe(200);
    return await reply.json();
  } finally {
    await api.dispose();
  }
}

/** Saves `group` as SECOND through the API with `values`, re-reading the group's version first. */
async function saveThroughApi(playwright, origin, groupKey, values) {
  const { api, accountId } = await secondApi(playwright, origin);
  try {
    const read = await api.get(`${origin}${SETTINGS_READ}`, { headers: APP });
    expect(read.status(), "the settings read").toBe(200);
    const { version } = (await read.json())[groupKey];
    const reply = await api.post(`${origin}${SAVES[groupKey]}`, { headers: { origin, ...APP }, data: { accountId, version, ...values } });
    expect(reply.status(), `the ${groupKey} save through the API`).toBe(200);
  } finally {
    await api.dispose();
  }
}

/** Accepts an invitation from SECOND as a new account with `role`; answers `{ email, name, password }`. */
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
  return { email, name, password: PASSWORD };
}

/** Ends every session of the account `email` as SECOND through the API (sign out everywhere). */
async function signOutEverywhere(playwright, origin, email) {
  const { api, accountId } = await secondApi(playwright, origin);
  try {
    const { accounts } = await (await api.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { id } = accounts.find((account) => account.email === email);
    const reply = await api.post(`${origin}/api/v1/accounts/sign-out`, { headers: { origin, ...APP }, data: { accountId, userId: id } });
    expect(reply.status(), "signing out everywhere through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** A fresh administrator for the test (never SECOND, whose sessions the resets use). */
function administratorFor(playwright, origin, label, testInfo) {
  return accountThroughApi(playwright, origin, { email: emailFor(label, testInfo), name: nameFor(label, testInfo), role: "administrator" });
}

/** Signs `person` in and opens Settings, waiting for its groups. */
async function openSettings(page, origin, person) {
  await signInThroughApi(page.context(), origin, person);
  await page.goto(`${origin}${SETTINGS_PAGE}`);
  await expect(settingsHeading(page)).toBeVisible();
  await expect(groupHeading(page, "Maps")).toBeVisible();
}

/** Every request the page sends to `path` with `method`, from now on: its body as JSON, or null. */
function watchRequests(page, path, method = "POST") {
  const seen = [];
  page.on("request", (request) => {
    if (request.method() === method && new URL(request.url()).pathname === path) seen.push(request.postDataJSON?.() ?? null);
  });
  return seen;
}

/**
 * A map key made for this test run, never printed: 39 characters, three random base64url characters
 * then a "~", over and over, so every part of 5 characters holds a "~" (as D-15's server-test keys
 * hold one) and a hashed asset name or an id, which never holds one, cannot match a part by chance.
 */
function generatedKey() {
  const random = randomBytes(30).toString("base64url");
  let key = "";
  for (let start = 0; start < 30; start += 3) key += `${random.slice(start, start + 3)}~`;
  return key.slice(0, 39);
}

/**
 * Whether `text` holds a part of `key` of 5 characters or more: any such part is a part beyond the
 * last 4 the page may show. Every such part of a generated key holds a "~". Answers a boolean only,
 * so a failure prints nothing of the key.
 */
function holdsKeyPart(text, key) {
  for (let start = 0; start + 5 <= key.length; start += 1) {
    if (text.includes(key.slice(start, start + 5))) return true;
  }
  return false;
}

/** The page's whole DOM, every field's value, and every browser storage it can read, as one text. */
async function pageAndStorage(page) {
  return page.evaluate(async () => {
    const parts = [document.documentElement.outerHTML, document.body.innerText];
    for (const field of document.querySelectorAll("input, textarea, select")) parts.push(field.value ?? "");
    for (const storage of [localStorage, sessionStorage]) {
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        parts.push(key, storage.getItem(key) ?? "");
      }
    }
    parts.push(document.cookie);
    // IndexedDB: every record of every store of every database this origin holds.
    if (indexedDB.databases) {
      for (const { name } of await indexedDB.databases()) {
        if (!name) continue;
        const db = await new Promise((resolve, reject) => {
          const opening = indexedDB.open(name);
          opening.onsuccess = () => resolve(opening.result);
          opening.onerror = () => reject(opening.error);
        });
        for (const store of db.objectStoreNames) {
          const records = await new Promise((resolve) => {
            const reading = db.transaction(store, "readonly").objectStore(store).getAll();
            reading.onsuccess = () => resolve(reading.result);
            reading.onerror = () => resolve([]);
          });
          parts.push(JSON.stringify(records));
        }
        db.close();
      }
    }
    if (window.caches) {
      for (const cacheName of await caches.keys()) parts.push(cacheName);
    }
    return parts.join("\n");
  });
}

/** The Installation group as this file found it, for the resets and the last test's check. */
let installationAtStart = null;

test.beforeAll(async ({ playwright }, testInfo) => {
  const request = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await setUpSecondServer(request, server(testInfo));
  } finally {
    await request.dispose();
  }
  ({ installation: installationAtStart } = await settingsOf(playwright, server(testInfo).origin));
});

// D-19: whatever a test did, every setting is put back through the API, each group's version read again first.
test.afterEach(async ({ playwright }, testInfo) => {
  // A failed beforeAll leaves nothing to put back; its own failure is the one reported.
  if (installationAtStart === null) return;
  const { origin } = server(testInfo);
  await saveThroughApi(playwright, origin, "installation", {
    installationName: installationAtStart.installationName, publicAddress: installationAtStart.publicAddress,
  });
  await saveThroughApi(playwright, origin, "signIn", SIGN_IN_DEFAULTS);
  const { maps } = await settingsOf(playwright, origin);
  if (maps.googleMapsKey !== null) await saveThroughApi(playwright, origin, "maps", { googleMapsKey: null });
});

test("List (criterion 1): the left-hand list holds Users, Projects, Settings, Activity; Settings opens five groups, Installation, Sign-in, Email, Maps and Agent access, with the stored values; axe on the loaded section", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "list", testInfo);
  await signInThroughApi(page.context(), origin, admin);
  await page.goto(`${origin}${USERS_PATH}`);
  await expect(page.getByTestId("account-name")).toHaveText(admin.name);
  await expect(leftList(page).getByRole("link")).toHaveText(["Users", "Projects", "Settings", "Activity"]);
  const settingsItem = leftList(page).getByRole("link", { name: "Settings", exact: true });
  await expect(settingsItem).toHaveAttribute("href", SETTINGS_PAGE);
  await expect(settingsItem).not.toHaveAttribute("aria-current", /.*/);
  await settingsItem.click();
  await expect(page).toHaveURL(`${origin}${SETTINGS_PAGE}`);
  await expect(page).toHaveTitle("Administration · Site Survey Design");
  await expect(settingsHeading(page)).toBeVisible();
  await expect(settingsItem).toHaveAttribute("aria-current", "page");
  for (const other of ["Users", "Projects", "Activity"]) await expect(leftList(page).getByRole("link", { name: other, exact: true })).not.toHaveAttribute("aria-current", /.*/);
  await expect(section(page).getByText(LEAD, { exact: true })).toBeVisible();
  // Story 1.17, spec 7: the Email group sits between Sign-in and Maps (UX S-33's order); story 1.19, build 11: Agent access is last.
  await expect(section(page).getByRole("heading", { level: 3 })).toHaveText(["Installation", "Sign-in", "Email", "Maps", "Agent access"]);

  // The stored values: set-up's name and address, and the defaults.
  await expect(nameField(page)).toHaveValue(installationAtStart.installationName);
  await expect(addressField(page)).toHaveValue(installationAtStart.publicAddress);
  await expect(page.getByText(HTTP_NOTE)).toHaveCount(0);
  await expect(periodField(page)).toHaveValue("1");
  await expect(periodUnit(page)).toHaveValue("days");
  await expect(periodUnit(page).locator("option")).toHaveText(["minutes", "hours", "days"]);
  // The unit has a name of its own, read after the period's label (finding B10; Kevin, 2026-12-11).
  await expect(periodUnit(page)).toHaveAccessibleName("Sign out after this long without use Unit");
  await expect(periodField(page)).toHaveAccessibleName("Sign out after this long without use");
  await expect(invitationField(page)).toHaveValue("7");
  await expect(creationField(page)).not.toBeChecked();
  for (const name of ["Installation", "Sign-in"]) await expect(saveIn(page, name)).toBeVisible();

  // Maps: the lead, the key's state, the key field (empty, a password field that is never filled),
  // the notice beside it with its icon and label (criterion 17), and Save key.
  const maps = group(page, "Maps");
  await expect(maps.getByText(MAPS_LEAD, { exact: true })).toBeVisible();
  await expect(keyState(page)).toHaveText(NO_KEY);
  await expect(keyField(page)).toHaveValue("");
  await expectSecretField(page, keyField(page));
  await expect(maps.getByRole("button", { name: "Save key", exact: true })).toBeVisible();
  await expect(maps.getByRole("button", { name: "Remove key" })).toHaveCount(0);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page, ".settings");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "no sideways scroll").toBeLessThanOrEqual(0);
});

// Story 1.16, spec 3 (criterion 1, D-12, D-20): the setting-off cases. Every case with the setting on is in
// two-step-everyone.spec.mjs (D-14); this file never turns it on.
test("The checkbox, saved off (story 1.16, criterion 1): Require two-step verification sits between Invitations last and project creation with its hint, unticked; a Sign-in save leaves it off and sends it off; ticking and unticking it again says nothing changed; shared classes", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "require-off", testInfo);
  const sent = watchRequests(page, SAVES.signIn);
  await openSettings(page, origin, admin);
  await expect(group(page, "Sign-in").locator("label")).toHaveText([
    "Sign out after this long without use", "Invitations last", "Require two-step verification", "Standard users may create projects",
  ]);
  const box = page.getByLabel("Require two-step verification", { exact: true });
  await expect(box).not.toBeChecked();
  await expect(box).toHaveClass(/\bui-choice\b/);
  await expect(box).toHaveClass(/\bui-focus-ring\b/);
  await expect(box).toHaveAccessibleDescription("Everyone without two-step verification must set it up at their next request before doing anything else. Turn on your own in My account first.");
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);

  // A save of another field leaves it off, and sends it off.
  await periodField(page).fill("2");
  await periodUnit(page).selectOption("days");
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText("Saved. Session period changed from 1 day to 2 days.");
  expect(sent).toHaveLength(1);
  expect(sent[0].requireTwoStep).toBe(false);
  await expect(box).not.toBeChecked();
  expect((await settingsOf(playwright, origin)).signIn.requireTwoStep, "stored").toBe(false);

  // Ticked and unticked again before saving: nothing changed.
  await box.check();
  await box.uncheck();
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText(NOTHING_CHANGED);
  expect((await settingsOf(playwright, origin)).signIn.requireTwoStep, "stored").toBe(false);
});

test("Notice (criterion 17): the Maps notice is beside the key field, with its information icon and its label, and describes the field", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "notice", testInfo);
  await openSettings(page, origin, admin);
  const notice = group(page, "Maps").locator(".settings-notice");
  await expect(notice).toHaveText(NOTICE);
  await expect(notice.locator("strong")).toHaveText("Visible to signed-in users");
  await expect(notice.locator("svg[aria-hidden=true]")).toHaveCount(1);
  // Described by the notice, so it is read with the field.
  const noticeId = await notice.getAttribute("id");
  expect((await keyField(page).getAttribute("aria-describedby")).split(" ")).toContain(noticeId);
  // Beside the field: on a wide screen at its side, on a phone right under it; never far from it.
  const fieldBox = await keyField(page).boundingBox();
  const noticeBox = await notice.boundingBox();
  const beside = noticeBox.x >= fieldBox.x + fieldBox.width - 1 && Math.abs(noticeBox.y - fieldBox.y) < 200;
  const under = noticeBox.y >= fieldBox.y + fieldBox.height - 1 && noticeBox.y - (fieldBox.y + fieldBox.height) < 120;
  expect(beside || under, "the notice is beside the key field").toBe(true);
});

test("Saves on its own (criterion 2, supporting 5): the period changed to 2 days and saved in Sign-in; only the Sign-in save is sent, with its version; Installation and Maps are unchanged; then the invitation life and creation; Save with no change says nothing changed", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "own", testInfo);
  const before = await settingsOf(playwright, origin);
  const sent = { installation: watchRequests(page, SAVES.installation), signIn: watchRequests(page, SAVES.signIn), maps: watchRequests(page, SAVES.maps) };
  await openSettings(page, origin, admin);

  // A day or more (whole-story review P5): putting the period back to 1 day is then never a lengthening.
  await periodField(page).fill("2");
  await periodUnit(page).selectOption("days");
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText("Saved. Session period changed from 1 day to 2 days.");
  expect(sent.signIn).toHaveLength(1);
  expect(sent.signIn[0]).toMatchObject({ version: before.signIn.version, sessionIdleMinutes: 2880, invitationDays: 7, standardUsersCreate: false });
  expect(sent.installation).toHaveLength(0);
  expect(sent.maps).toHaveLength(0);
  // The other groups' fields and statuses are as they were.
  await expect(nameField(page)).toHaveValue(installationAtStart.installationName);
  await expect(addressField(page)).toHaveValue(installationAtStart.publicAddress);
  await expect(keyState(page)).toHaveText(NO_KEY);
  await expect(statusOf(page, "Installation")).toHaveText("");
  await expect(statusOf(page, "Maps")).toHaveText("");
  await expect(periodField(page)).toHaveValue("2");
  await expect(periodUnit(page)).toHaveValue("days");
  const after = await settingsOf(playwright, origin);
  expect(after.signIn).toMatchObject({ version: before.signIn.version + 1, sessionIdleMinutes: 2880 });
  expect(after.installation.version, "the Installation group's version").toBe(before.installation.version);
  expect(after.maps.version, "the Maps group's version").toBe(before.maps.version);

  // Supporting 5: the invitation life and project creation, saved together, each named.
  await invitationField(page).fill("2");
  await creationField(page).check();
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText("Saved. Invitation life changed from 7 days to 2 days. Standard users may now create projects.");
  expect(sent.signIn[1]).toMatchObject({ version: before.signIn.version + 1, sessionIdleMinutes: 2880, invitationDays: 2, standardUsersCreate: true });

  // Nothing changed: the save is sent and answers no change.
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText(NOTHING_CHANGED);
  expect(sent.signIn).toHaveLength(3);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(NOTHING_CHANGED);
  await expect(statusOf(page, "Sign-in")).toHaveText(NOTHING_CHANGED);
  expect((await settingsOf(playwright, origin)).installation.version).toBe(before.installation.version);
});

test("Held save (whole-story review P2, P3): while a Sign-in save's reply is held, the button reads Saving…, a second press (the button or Enter) sends nothing, and a field edited meanwhile keeps the edit once the save is answered", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "held", testInfo);
  const before = await settingsOf(playwright, origin);
  const sent = watchRequests(page, SAVES.signIn);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(isPath(SAVES.signIn), async (route) => {
    await held;
    return route.continue();
  });
  await openSettings(page, origin, admin);

  await invitationField(page).fill("5");
  await saveIn(page, "Sign-in").click();
  const saving = group(page, "Sign-in").getByRole("button", { name: "Saving…", exact: true });
  await expect(saving).toBeVisible();
  await expect.poll(() => sent.length, { message: "the save is sent" }).toBe(1);
  // A second press, by the button and by Enter in a field, sends nothing.
  await saving.click({ force: true });
  await invitationField(page).press("Enter");
  // An edit made while the save is on its way.
  await invitationField(page).fill("6");
  const reply = page.waitForResponse((response) => isPath(SAVES.signIn)(response.url()));
  release();
  expect((await reply).status(), "the held save").toBe(200);
  await expect(statusOf(page, "Sign-in")).toHaveText("Saved. Invitation life changed from 7 days to 5 days.");
  await expect(invitationField(page)).toHaveValue("6");
  expect(sent, "one save for the three presses").toHaveLength(1);
  expect(sent[0]).toMatchObject({ invitationDays: 5 });
  expect((await settingsOf(playwright, origin)).signIn.invitationDays, "the stored invitation life").toBe(5);
  // The kept edit saves on the version the held save answered.
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText("Saved. Invitation life changed from 5 days to 6 days.");
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({ version: before.signIn.version + 1, invitationDays: 6 });
});

test("Name on sign-in (criterion 3): the installation renamed to a test name and saved; after signing out the sign-in page reads Sign in to the new name", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "name", testInfo);
  await openSettings(page, origin, admin);
  const renamed = `Renamed ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  await nameField(page).fill(`  ${renamed} `);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(`Saved. Installation name changed from ${installationAtStart.installationName} to ${renamed}.`);
  await expect(nameField(page)).toHaveValue(renamed);
  await menuButton(page).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("heading", { name: `Sign in to ${renamed}`, level: 1 })).toBeVisible();
});

test("Address: a new https: address is saved and the status names the change", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "address", testInfo);
  await openSettings(page, origin, admin);
  const address = `https://settings-${testInfo.project.name}.example.com`;
  // Upper case and one trailing "/" are normalised to the origin (D-4).
  await addressField(page).fill(`${address.toUpperCase().replace("HTTPS", "https")}/`);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(`Saved. Public address changed from ${installationAtStart.publicAddress} to ${address}.`);
  await expect(addressField(page)).toHaveValue(address);
  expect((await settingsOf(playwright, origin)).installation.publicAddress).toBe(address);
});

test("Stored http: note: an installation whose stored address is http: on a test host (mocked read) shows the note under the field, and a rename saves with that address unchanged", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "note", testInfo);
  const plain = "http://survey.example.test";
  const stored = await settingsOf(playwright, origin);
  const shown = { ...stored, installation: { ...stored.installation, publicAddress: plain } };
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply(shown)));
  const renamed = `Noted ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  let sentBody = null;
  // The save's reply as a server holding that address answers it (the served one holds a loopback address).
  await page.route(isPath(SAVES.installation), (route) => {
    sentBody = route.request().postDataJSON();
    return route.fulfill(jsonReply({
      installation: { version: shown.installation.version + 1, installationName: renamed, publicAddress: plain },
      changes: [{ setting: "installation_name", from: shown.installation.installationName, to: renamed }],
    }));
  });
  await openSettings(page, origin, admin);
  await expect(addressField(page)).toHaveValue(plain);
  const note = group(page, "Installation").getByText(HTTP_NOTE, { exact: true });
  await expect(note).toBeVisible();
  expect((await addressField(page).getAttribute("aria-describedby")).split(" ")).toContain(await note.getAttribute("id"));
  await expectAccessible(page, ".settings");

  await nameField(page).fill(renamed);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(`Saved. Installation name changed from ${shown.installation.installationName} to ${renamed}.`);
  expect(sentBody).toMatchObject({ version: shown.installation.version, installationName: renamed, publicAddress: plain });
  await expect(page.getByText(ADDRESS_BOUNDS)).toHaveCount(0);
});

test("Hidden characters (SCRUM-287): a new installation name with one is not sent; a stored one (mocked read) is sent back with a new address", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "hidden", testInfo);
  const stored = await settingsOf(playwright, origin);
  const hidden = "Harbour\u200Bside";
  const address = "https://survey.example.test";
  await openSettings(page, origin, admin);
  const sent = watchRequests(page, SAVES.installation);
  await nameField(page).fill(hidden);
  await saveIn(page, "Installation").click();
  await expect(nameField(page)).toBeFocused();
  await expect(nameField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(nameField(page)).toHaveAccessibleDescription(/Remove the hidden characters from this name\./);
  await expectAccessible(page, ".settings");
  expect(sent).toHaveLength(0);

  const shown = { ...stored, installation: { ...stored.installation, installationName: hidden } };
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply(shown)));
  let sentBody = null;
  await page.route(isPath(SAVES.installation), (route) => {
    sentBody = route.request().postDataJSON();
    return route.fulfill(jsonReply({
      installation: { version: shown.installation.version + 1, installationName: hidden, publicAddress: address },
      changes: [{ setting: "public_address", from: shown.installation.publicAddress, to: address }],
    }));
  });
  await page.reload();
  await expect(nameField(page)).toHaveValue(hidden);
  await addressField(page).fill(address);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toContainText("Saved.");
  expect(sentBody).toMatchObject({ installationName: hidden, publicAddress: address });
});

test("Bounds (criterion 12): an http: address on a test host, a period of 10 minutes, an invitation of 31 days and a 5-character key each show their bounds sentence, focus moves to the first such field, and nothing is sent; axe with the errors shown", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "bounds", testInfo);
  const posts = [];
  page.on("request", (request) => { if (request.method() === "POST" && new URL(request.url()).pathname.startsWith(SETTINGS_READ)) posts.push(request.url()); });
  await openSettings(page, origin, admin);

  /** The field shows `sentence`, is marked invalid and is described by it. */
  async function shows(field, sentence) {
    const line = page.getByText(sentence, { exact: true });
    await expect(line).toBeVisible();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    expect((await field.getAttribute("aria-describedby")).split(" ")).toContain(await line.getAttribute("id"));
  }

  // Installation: an empty name and an http: address on a test host; focus goes to the name.
  await nameField(page).fill("   ");
  await addressField(page).fill("http://survey.example.test");
  await saveIn(page, "Installation").click();
  await shows(nameField(page), NAME_BOUNDS);
  await shows(addressField(page), ADDRESS_BOUNDS);
  await expect(nameField(page)).toBeFocused();
  // A name in bounds leaves only the address, which then takes focus.
  await nameField(page).fill(installationAtStart.installationName);
  await saveIn(page, "Installation").click();
  await shows(addressField(page), ADDRESS_BOUNDS);
  await expect(page.getByText(NAME_BOUNDS)).toHaveCount(0);
  await expect(addressField(page)).toBeFocused();

  // Sign-in: 10 minutes and 31 days; focus goes to the period.
  await periodField(page).fill("10");
  await periodUnit(page).selectOption("minutes");
  await invitationField(page).fill("31");
  await saveIn(page, "Sign-in").click();
  await shows(periodField(page), PERIOD_BOUNDS);
  // The unit select is described by the same sentence (finding B10).
  expect((await periodUnit(page).getAttribute("aria-describedby")).split(" ")).toContain(await page.getByText(PERIOD_BOUNDS, { exact: true }).getAttribute("id"));
  await shows(invitationField(page), INVITATION_BOUNDS);
  await expect(periodField(page)).toBeFocused();

  // Maps: a key of 5 characters; it stays in the field, which takes focus.
  await keyField(page).fill("abcde");
  await group(page, "Maps").getByRole("button", { name: "Save key", exact: true }).click();
  await shows(keyField(page), KEY_BOUNDS);
  await expect(keyField(page)).toHaveValue("abcde");
  await expect(keyField(page)).toBeFocused();

  await expectAccessible(page, ".settings");
  // No save was sent (the network log).
  expect(posts).toEqual([]);
  for (const name of ["Installation", "Sign-in", "Maps"]) await expect(statusOf(page, name)).toHaveText("");
});

test("Server bounds (criterion 12): a save refused invalid_input on sessionIdleMinutes (mocked reply) shows the period's bounds sentence, and focus moves to the field", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "server-bounds", testInfo);
  await page.route(isPath(SAVES.signIn), (route) => route.fulfill(jsonReply({ error: { code: "invalid_input", message: "The request is not valid.", field: "sessionIdleMinutes" } }, 400)));
  await openSettings(page, origin, admin);
  await periodField(page).fill("2");
  await periodUnit(page).selectOption("hours");
  const answered = page.waitForResponse((response) => isPath(SAVES.signIn)(response.url()));
  await saveIn(page, "Sign-in").click();
  await answered;
  const line = page.getByText(PERIOD_BOUNDS, { exact: true });
  await expect(line).toBeVisible();
  await expect(periodField(page)).toHaveAttribute("aria-invalid", "true");
  expect((await periodField(page).getAttribute("aria-describedby")).split(" ")).toContain(await line.getAttribute("id"));
  await expect(periodField(page)).toBeFocused();
  // The entered value is kept.
  await expect(periodField(page)).toHaveValue("2");
  await expect(periodUnit(page)).toHaveValue("hours");
});

test("Stale (D-12): a second session saves Sign-in first; this page's Sign-in save reads Not saved with Reload; Reload shows the other session's values in Sign-in only, focus on its heading; an unsaved Installation edit stays and its save carries Installation's own version", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "stale", testInfo);
  const before = await settingsOf(playwright, origin);
  const installationSaves = watchRequests(page, SAVES.installation);
  await openSettings(page, origin, admin);
  // An unsaved edit in another group.
  const renamed = `Stale ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  await nameField(page).fill(renamed);

  // A second session saves Sign-in first.
  // Periods of a day or more (whole-story review P5): putting the period back to 1 day afterwards is
  // then never a lengthening, which would end the shared server's sessions idle longer than the period.
  await saveThroughApi(playwright, origin, "signIn", { sessionIdleMinutes: 2880, invitationDays: 3, standardUsersCreate: false });

  await periodField(page).fill("3");
  await periodUnit(page).selectOption("days");
  const refused = page.waitForResponse((response) => isPath(SAVES.signIn)(response.url()));
  await saveIn(page, "Sign-in").click();
  const reply = await refused;
  expect(reply.status()).toBe(409);
  expect((await reply.json()).error.code).toBe("settings_changed");
  await expect(statusOf(page, "Sign-in")).toHaveText(STALE);
  // The entered values are kept until Reload.
  await expect(periodField(page)).toHaveValue("3");
  await expect(periodUnit(page)).toHaveValue("days");
  await expectAccessible(page, ".settings");

  await reloadIn(page, "Sign-in").click();
  await expect(periodField(page)).toHaveValue("2");
  await expect(periodUnit(page)).toHaveValue("days");
  await expect(invitationField(page)).toHaveValue("3");
  await expect(groupHeading(page, "Sign-in")).toBeFocused();
  await expect(statusOf(page, "Sign-in")).toHaveText("");
  await expect(reloadIn(page, "Sign-in")).toHaveCount(0);
  // The other group keeps its unsaved edit, and saves with its own version.
  await expect(nameField(page)).toHaveValue(renamed);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(`Saved. Installation name changed from ${installationAtStart.installationName} to ${renamed}.`);
  expect(installationSaves).toHaveLength(1);
  expect(installationSaves[0].version).toBe(before.installation.version);

  // Sign-in now saves on the version Reload read.
  await periodField(page).fill("3");
  await periodUnit(page).selectOption("days");
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText("Saved. Session period changed from 2 days to 3 days.");
});

test("No answer: a save answered internal_error, then a save with no answer (both mocked), each read Not known whether this was saved with Reload; Reload shows the stored state", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "no-answer", testInfo);
  let answered = 0;
  await page.route(isPath(SAVES.signIn), (route) => {
    answered += 1;
    // R2 (Kevin, 2026-12-11): internal_error may follow a committed save, so it reads as no answer.
    if (answered === 1) return route.fulfill(jsonReply({ error: { code: "internal_error", message: "Something went wrong on the server. Try again." } }, 500));
    return route.abort("connectionreset");
  });
  await openSettings(page, origin, admin);
  await invitationField(page).fill("12");
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText(NO_ANSWER);
  await expect(reloadIn(page, "Sign-in")).toBeVisible();
  await saveIn(page, "Sign-in").click();
  await expect.poll(() => answered, { message: "the second save is sent" }).toBe(2);
  await expect(statusOf(page, "Sign-in")).toHaveText(NO_ANSWER);
  await expect(invitationField(page)).toHaveValue("12");
  await reloadIn(page, "Sign-in").click();
  await expect(invitationField(page)).toHaveValue("7");
  await expect(groupHeading(page, "Sign-in")).toBeFocused();
  await expect(statusOf(page, "Sign-in")).toHaveText("");
});

test("Unknown refusal: a save answered with an unknown code (mocked) reads the no-answer line with Reload; a failed Reload shows the read's failure line under the group", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "unknown", testInfo);
  await page.route(isPath(SAVES.installation), (route) => route.fulfill(jsonReply({ error: { code: "not_a_known_code", message: "Something else." } }, 409)));
  await openSettings(page, origin, admin);
  await nameField(page).fill(`Unknown ${testInfo.project.name}`);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(NO_ANSWER);
  await expect(reloadIn(page, "Installation")).toBeVisible();
  // Reload with the read failing: the read's failure line under the group, Reload still offered.
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await reloadIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(LOAD_FAILED);
  await expect(reloadIn(page, "Installation")).toBeVisible();
  await expect(nameField(page)).toHaveValue(`Unknown ${testInfo.project.name}`);
});

test("Key (supporting 9, 10, 16), Remove: a generated key saved; the field is emptied; the state names its last 4, who saved it and when; the page, its DOM and browser storage hold no other part of it; the field is empty on load; Remove key with its dialog (axe), Keep it, then Remove", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "key", testInfo);
  await openSettings(page, origin, admin);
  const key = generatedKey();
  const last4 = key.slice(-4);
  await keyField(page).fill(key);
  const sent = page.waitForResponse((response) => isPath(SAVES.maps)(response.url()));
  await group(page, "Maps").getByRole("button", { name: "Save key", exact: true }).click();
  expect((await sent).status(), "the key's save").toBe(200);
  await expect(statusOf(page, "Maps")).toHaveText("Saved. Google Maps key saved.");
  await expect(keyField(page)).toHaveValue("");
  const state = (await keyState(page).textContent()) ?? "";
  expect(new RegExp(`^Saved key ending in ${escaped(last4)}, saved by ${escaped(admin.name)} on ${DATE_TIME}\\.$`).test(state), "the saved key's state").toBe(true);
  expect(holdsKeyPart(await pageAndStorage(page), key), "the page or its storage holds a part of the key beyond its last 4").toBe(false);
  await expect(group(page, "Maps").getByRole("button", { name: "Replace key", exact: true })).toBeVisible();

  // Replace key: a second generated key saved over the first.
  const second = generatedKey();
  const secondLast4 = second.slice(-4);
  await keyField(page).fill(second);
  await group(page, "Maps").getByRole("button", { name: "Replace key", exact: true }).click();
  await expect(statusOf(page, "Maps")).toHaveText("Saved. Google Maps key replaced.");
  await expect(keyField(page)).toHaveValue("");
  expect(new RegExp(`^Saved key ending in ${escaped(secondLast4)}, saved by ${escaped(admin.name)} on ${DATE_TIME}\\.$`).test((await keyState(page).textContent()) ?? ""), "the replaced key's state").toBe(true);
  const shownNow = await pageAndStorage(page);
  expect(holdsKeyPart(shownNow, key) || holdsKeyPart(shownNow, second), "the page or its storage holds a part of a key beyond the last 4 shown").toBe(false);

  // On load the field is empty, and still a secret's field that is never filled.
  await page.reload();
  await expect(groupHeading(page, "Maps")).toBeVisible();
  await expect(keyField(page)).toHaveValue("");
  await expectSecretField(page, keyField(page));
  expect(new RegExp(`^Saved key ending in ${escaped(secondLast4)}, `).test((await keyState(page).textContent()) ?? ""), "the state after a reload").toBe(true);
  const reloaded = await pageAndStorage(page);
  expect(holdsKeyPart(reloaded, key) || holdsKeyPart(reloaded, second), "after a reload, the page or its storage holds a part of a key beyond the last 4 shown").toBe(false);

  // Remove key: the dialog; Keep it sends nothing.
  const removals = watchRequests(page, SAVES.maps);
  const removeButton = group(page, "Maps").getByRole("button", { name: "Remove key", exact: true });
  await removeButton.click();
  await expect(removeDialog(page)).toBeVisible();
  // Story 1.20, D-12, criterion 8: the Settings dialog's ::backdrop is #17312665.
  await expectSettingsBackdrop(page, removeDialog(page));
  await expect(removeDialog(page)).toContainText("Members will no longer be offered Google maps. A page that shows one keeps it until it is reloaded or another map is chosen. This does not end the key at Google: delete it in Google Cloud too. You can save a key again later.");
  // D-10 (a): the Remove key dialog keeps its own look and mechanics, so it takes no shared dialog class.
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { except: [".settings-dialog"] });
  await expect(removeDialog(page).getByRole("button", { name: "Keep it" })).toBeFocused();
  await expectAccessible(page);
  await removeDialog(page).getByRole("button", { name: "Keep it" }).click();
  await expect(removeDialog(page)).toHaveCount(0);
  expect(removals).toEqual([]);
  // Escape closes it too, and sends nothing.
  await removeButton.click();
  await expect(removeDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(removeDialog(page)).toHaveCount(0);
  expect(removals).toEqual([]);
  await removeButton.click();
  await removeDialog(page).getByRole("button", { name: "Remove key", exact: true }).click();
  await expect(statusOf(page, "Maps")).toHaveText("Saved. Google Maps key removed.");
  await expect(keyState(page)).toHaveText(NO_KEY);
  expect(removals).toHaveLength(1);
  expect(removals[0].googleMapsKey).toBeNull();
  await expect(group(page, "Maps").getByRole("button", { name: "Save key", exact: true })).toBeVisible();
  expect((await settingsOf(playwright, origin)).maps.googleMapsKey).toBeNull();
});

test("Removal held (whole-story review P1): a key typed while the removal's reply is held stays in the field once the removal is answered", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "removal-held", testInfo);
  await saveThroughApi(playwright, origin, "maps", { googleMapsKey: generatedKey() });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(isPath(SAVES.maps), async (route) => {
    await held;
    return route.continue();
  });
  await openSettings(page, origin, admin);
  const removals = watchRequests(page, SAVES.maps);
  await group(page, "Maps").getByRole("button", { name: "Remove key", exact: true }).click();
  await removeDialog(page).getByRole("button", { name: "Remove key", exact: true }).click();
  await expect.poll(() => removals.length, { message: "the removal is sent" }).toBe(1);
  // A key typed while the removal is on its way.
  const typed = generatedKey();
  await keyField(page).fill(typed);
  const reply = page.waitForResponse((response) => isPath(SAVES.maps)(response.url()));
  release();
  expect((await reply).status(), "the held removal").toBe(200);
  await expect(statusOf(page, "Maps")).toHaveText("Saved. Google Maps key removed.");
  await expect(keyState(page)).toHaveText(NO_KEY);
  expect((await keyField(page).inputValue()) === typed, "the key typed meanwhile is still in the field").toBe(true);
  expect(removals).toHaveLength(1);
  expect(removals[0].googleMapsKey).toBeNull();
});

test("Session lost while Settings is open: a Sign-in save refused not_signed_in brings the session-ended dialog; signed in again as the same account, the Installation entry and its version are kept, and Sign-in shows the stored values and still reads Not saved with the refusal's message", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "session-lost", testInfo);
  const before = await settingsOf(playwright, origin);
  const installationSaves = watchRequests(page, SAVES.installation);
  await openSettings(page, origin, admin);
  const renamed = `Kept ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  await nameField(page).fill(renamed);
  // Another session changes Sign-in, then this account's sessions end.
  await saveThroughApi(playwright, origin, "signIn", { ...SIGN_IN_DEFAULTS, invitationDays: 4 });
  await signOutEverywhere(playwright, origin, admin.email);

  const refused = page.waitForResponse((response) => isPath(SAVES.signIn)(response.url()));
  await saveIn(page, "Sign-in").click();
  const reply = await refused;
  expect(reply.status()).toBe(401);
  expect((await reply.json()).error.code).toBe("not_signed_in");
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  const reread = page.waitForResponse((response) => response.request().method() === "GET" && isPath(SETTINGS_READ)(response.url()));
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  expect((await reread).status(), "the settings read again after the dialog's sign-in").toBe(200);

  // Sign-in, holding nothing entered, shows the stored values, and its line still says the save was
  // not made (Kevin, 2026-12-11); Installation keeps its entry.
  await expect(invitationField(page)).toHaveValue("4");
  await expect(statusOf(page, "Sign-in")).toHaveText(NOT_SAVED_SIGNED_OUT);
  await expect(nameField(page)).toHaveValue(renamed);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(`Saved. Installation name changed from ${installationAtStart.installationName} to ${renamed}.`);
  expect(installationSaves).toHaveLength(1);
  expect(installationSaves[0].version).toBe(before.installation.version);
});

test("Re-read racing a save (pull request 30, round 1): the read after the session-ended dialog, answered by the server before an Installation save but held until that save is saved, leaves the saved name, its version and its Saved line, and the next Installation save is saved; Sign-in is still replaced by the read", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "reread-race", testInfo);
  const before = await settingsOf(playwright, origin);
  const installationSaves = watchRequests(page, SAVES.installation);
  await openSettings(page, origin, admin);
  // Another session changes Sign-in, then this account's sessions end.
  await saveThroughApi(playwright, origin, "signIn", { ...SIGN_IN_DEFAULTS, invitationDays: 4 });
  await signOutEverywhere(playwright, origin, admin.email);

  // The first read after this point is answered by the server at once, and its reply held here.
  let arrived;
  const readArrived = new Promise((resolve) => { arrived = resolve; });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let holding = true;
  await page.route(isPath(SETTINGS_READ), async (route) => {
    if (route.request().method() !== "GET" || !holding) return route.continue();
    holding = false;
    const response = await route.fetch();
    arrived();
    await held;
    return route.fulfill({ response });
  });

  await saveIn(page, "Sign-in").click();
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(admin.email);
  await dialog.getByLabel("Password").fill(admin.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await readArrived;

  // While the read's reply is held, Installation is renamed and saved.
  const renamed = `Raced ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
  await nameField(page).fill(renamed);
  await saveIn(page, "Installation").click();
  const saved = `Saved. Installation name changed from ${installationAtStart.installationName} to ${renamed}.`;
  await expect(statusOf(page, "Installation")).toHaveText(saved);

  const reread = page.waitForResponse((response) => response.request().method() === "GET" && isPath(SETTINGS_READ)(response.url()));
  release();
  expect((await reread).status(), "the held read").toBe(200);
  // Sign-in, saved by no one on this page since the read started, takes the read's values.
  await expect(invitationField(page)).toHaveValue("4");
  await expect(statusOf(page, "Sign-in")).toHaveText(NOT_SAVED_SIGNED_OUT);
  // Installation keeps what its save answered.
  await expect(nameField(page)).toHaveValue(renamed);
  await expect(statusOf(page, "Installation")).toHaveText(saved);

  // The next Installation save carries the version the first one answered, and is saved.
  const renamedAgain = `${renamed} again`;
  await nameField(page).fill(renamedAgain);
  await saveIn(page, "Installation").click();
  await expect(statusOf(page, "Installation")).toHaveText(`Saved. Installation name changed from ${renamed} to ${renamedAgain}.`);
  expect(installationSaves).toHaveLength(2);
  expect(installationSaves[1].version).toBe(before.installation.version + 1);
  expect((await settingsOf(playwright, origin)).installation.installationName, "the stored name").toBe(renamedAgain);
});

test("No deployment key (mocked refusal): the save reads Not saved and story 1.5's message, and the key field is emptied", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "deployment-key", testInfo);
  await page.route(isPath(SAVES.maps), (route) => route.fulfill(jsonReply({ error: { code: "deployment_key_missing", message: DEPLOYMENT_KEY_MISSING } }, 503)));
  await openSettings(page, origin, admin);
  await keyField(page).fill(generatedKey());
  await group(page, "Maps").getByRole("button", { name: "Save key", exact: true }).click();
  await expect(statusOf(page, "Maps")).toHaveText(`Not saved: ${DEPLOYMENT_KEY_MISSING}`);
  await expect(keyField(page)).toHaveValue("");
  await expect(keyState(page)).toHaveText(NO_KEY);
});

test("Activity (supporting 11): after a period save and a key save on the page, Activity filtered to Settings shows the entries with their words and the Administrative change mark", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "activity", testInfo);
  await openSettings(page, origin, admin);
  // A day or more (whole-story review P5), as in "Saves on its own".
  await periodField(page).fill("2");
  await periodUnit(page).selectOption("days");
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText("Saved. Session period changed from 1 day to 2 days.");
  await keyField(page).fill(generatedKey());
  await group(page, "Maps").getByRole("button", { name: "Save key", exact: true }).click();
  await expect(statusOf(page, "Maps")).toHaveText("Saved. Google Maps key saved.");

  await page.goto(`${origin}${ACTIVITY_PAGE}`);
  await page.getByLabel("Kind", { exact: true }).selectOption({ label: "Settings" });
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/activity");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await read;
  const rows = page.getByRole("table", { name: "Activity on this installation, newest first" }).locator("tbody tr");
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(2);
  const cells = async (index) => {
    const row = rows.nth(index).locator("td");
    return {
      who: (await row.nth(1).textContent()).trim(),
      what: (await row.nth(2).locator(".activity-what").textContent()).trim(),
      marks: (await row.nth(2).locator(".activity-mark").allTextContents()).map((text) => text.trim()),
      detail: (await row.nth(3).textContent()).trim(),
    };
  };
  expect(await cells(0)).toEqual({ who: admin.name, what: "Secret setting changed", marks: ["Administrative change"], detail: "Google Maps key saved." });
  expect(await cells(1)).toEqual({ who: admin.name, what: "Setting changed", marks: ["Administrative change"], detail: "Session period: from 1 day to 2 days." });
});

test("Standard user: a standard user at /administration/settings sees story 1.10's text; no read of the settings is sent", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const standard = await accountThroughApi(playwright, origin, { email: emailFor("standard", testInfo), name: nameFor("standard", testInfo), role: "standard" });
  const reads = watchRequests(page, SETTINGS_READ, "GET");
  await signInThroughApi(page.context(), origin, standard);
  await page.goto(`${origin}${SETTINGS_PAGE}`);
  await expect(page.getByTestId("account-name")).toHaveText(standard.name);
  await expect(page.getByText(STANDARD_ONLY, { exact: true })).toBeVisible();
  await expect(settingsHeading(page)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(reads).toEqual([]);
  const direct = await page.request.get(`${origin}${SETTINGS_READ}`, { headers: APP });
  expect(direct.status()).toBe(403);
  expect((await direct.json()).error.code).toBe("administrator_only");
});

test("Read failed: the read refused (mocked 5xx), then with no answer, shows the failure line and Try again; Try again with the read answering shows the groups, focus on the heading", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const admin = await administratorFor(playwright, origin, "read-failed", testInfo);
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: "x" } }, 500)));
  await signInThroughApi(page.context(), origin, admin);
  await page.goto(`${origin}${SETTINGS_PAGE}`);
  await expect(section(page).getByText(LOAD_FAILED, { exact: true })).toBeVisible();
  await expectAccessible(page, ".settings");
  await page.unroute(isPath(SETTINGS_READ));
  await page.route(isPath(SETTINGS_READ), (route) => route.abort("connectionreset"));
  await section(page).getByRole("button", { name: "Try again" }).click();
  await expect(section(page).getByText(LOAD_FAILED, { exact: true })).toBeVisible();
  await expect(section(page).getByRole("button", { name: "Try again" })).toBeFocused();
  await page.unroute(isPath(SETTINGS_READ));
  await section(page).getByRole("button", { name: "Try again" }).click();
  await expect(groupHeading(page, "Maps")).toBeVisible();
  await expect(settingsHeading(page)).toBeFocused();
  await expect(section(page).getByText(LOAD_FAILED)).toHaveCount(0);
});

// Last in the file (D-19): every setting this file changed is back.
test("the settings are at their defaults and set-up's name and address are unchanged", async ({ playwright }, testInfo) => {
  const settings = await settingsOf(playwright, server(testInfo).origin);
  expect(settings.signIn).toMatchObject(SIGN_IN_DEFAULTS);
  expect(settings.maps.googleMapsKey).toBeNull();
  expect(settings.installation).toMatchObject({ installationName: installationAtStart.installationName, publicAddress: installationAtStart.publicAddress });
  expect(settings.installation.installationName).toBe(SECOND.installationName);
});
