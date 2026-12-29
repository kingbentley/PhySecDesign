import { expect, test } from "@playwright/test";
import { REFUSALS } from "../shared/refusal.ts";
import { ACCOUNT_MESSAGES } from "../src/account/accountClient.js";
import { signInServers } from "./playwright.config.mjs";
import { person, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec } from "./two-step-helpers.mjs";

// My account's branches that no other test reaches (SCRUM-300, story 1.6 row 58; review round 1, rows R7 and R8):
// replies of another account on the load and on a later read, and two ways Save name settles. The replies that a real
// server cannot be made to give are made with page.route.

test.describe.configure({ mode: "serial", timeout: 150_000 });

const ACCOUNT_PATH = "/api/v1/account";
const SESSION_PATH = "/api/v1/session";
const NAME_PATH = "/api/v1/account/name";
const PASSWORD_PATH = "/api/v1/account/password";
const OTHER_ID = "00000000-0000-4000-8000-0000000000ff";
const NOT_SAVED = "Not saved yet.";

const servers = (testInfo) => signInServers(testInfo.project.name);
const dialog = (page) => page.getByRole("dialog", { name: "My account" });
const profile = (page) => dialog(page).getByTestId("account-profile");
const nameField = (page) => profile(page).getByLabel("Name", { exact: true });
const notSaved = (page) => dialog(page).getByTestId("account-name-unsaved");
const projectsHeading = (page) => page.getByRole("heading", { name: "Projects", level: 1 });
const pathIs = (path) => (url) => url.pathname === path;

/** A new account signed in on the page, at the projects list. */
async function signedIn(page, playwright, testInfo, label) {
  const { origin } = servers(testInfo)[1];
  const account = await person(playwright, origin, { email: emailForSpec(label, testInfo, "branches"), name: `${label} person` });
  await signInThroughApi(page.context(), origin, account);
  await page.goto(`${origin}/`);
  await expect(projectsHeading(page)).toBeVisible();
  return account;
}

async function openMenuItem(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
}

async function openMyAccount(page) {
  await openMenuItem(page);
  await expect(dialog(page).getByTestId("account-sessions")).toBeVisible();
}

/** Every GET of `path` the page sends from now on. */
function countReads(page, path) {
  const reads = [];
  page.on("request", (request) => { if (request.method() === "GET" && new URL(request.url()).pathname === path) reads.push(request.url()); });
  return reads;
}

/** Answers the next `count` GETs of `path` with the server's reply changed by `change`, then lets the rest through. */
async function changeReads(page, path, change, count = 1) {
  let left = count;
  await page.route(pathIs(path), async (route) => {
    if (route.request().method() !== "GET" || left === 0) return route.fallback();
    left -= 1;
    const response = await route.fetch();
    await route.fulfill({ response, json: change(await response.json()) });
  });
}

/** Holds the page's POSTs to `path` until `release(route => ...)`. */
async function holdPost(page, path) {
  let held;
  const arrived = new Promise((resolve) => { held = resolve; });
  await page.route(pathIs(path), (route) => (route.request().method() === "POST" ? held(route) : route.fallback()));
  return { arrived };
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, servers(testInfo)[1]);
});

test("the load: a session read naming another account than the account read shows nothing of either, and the page reads the session", async ({ page, playwright }, testInfo) => {
  await signedIn(page, playwright, testInfo, "loadother");
  const sessionReads = countReads(page, SESSION_PATH);
  await changeReads(page, SESSION_PATH, (body) => ({ ...body, accountId: OTHER_ID }));
  await openMenuItem(page);
  await expect(dialog(page).getByTestId("two-step-load-failed")).toHaveText(ACCOUNT_MESSAGES.loadFailed);
  await expect(profile(page)).toHaveCount(0);
  // The dialog's own read, then the one the page makes for the mismatch.
  await expect.poll(() => sessionReads.length).toBe(2);
  await dialog(page).getByRole("button", { name: "Try again" }).click();
  await expect(profile(page)).toBeVisible();
});

test("the load: when the page's own session read names the other account too, the page reloads", async ({ page, playwright }, testInfo) => {
  await signedIn(page, playwright, testInfo, "loadreload");
  await page.evaluate(() => { window.__loadedBefore = true; });
  await changeReads(page, SESSION_PATH, (body) => ({ ...body, accountId: OTHER_ID }), 2);
  await openMenuItem(page);
  await expect.poll(() => page.evaluate(() => window.__loadedBefore === true).catch(() => true), { message: "the document is a new one" }).toBe(false);
  await expect(projectsHeading(page)).toBeVisible();
});

test("a read after a change that answers another account is not shown, and the page reads the session", async ({ page, playwright }, testInfo) => {
  const account = await signedIn(page, playwright, testInfo, "laterother");
  await openMyAccount(page);
  const sessionReads = countReads(page, SESSION_PATH);
  // A password change with no answer has the account read again, and nothing else read the session.
  await page.route(pathIs(PASSWORD_PATH), (route) => route.abort("connectionreset"));
  await changeReads(page, ACCOUNT_PATH, (body) => ({ ...body, accountId: OTHER_ID, name: "Somebody Else", email: "somebody.else@harbourside.example" }));
  const read = page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === ACCOUNT_PATH);
  await dialog(page).getByLabel("Current password").fill(account.password);
  await dialog(page).getByLabel("New password", { exact: true }).fill("a quite different long passphrase");
  await dialog(page).getByLabel("New password again").fill("a quite different long passphrase");
  await dialog(page).getByRole("button", { name: "Change password" }).click();
  await read;
  await expect.poll(() => sessionReads.length).toBe(1);
  await expect(nameField(page)).toHaveValue(account.name);
  await expect(profile(page).getByTestId("account-email")).toHaveText(`Email: ${account.email}`);
});

test("Save name failing: an edit typed back to the saved name meanwhile is nothing unsaved", async ({ page, playwright }, testInfo) => {
  const account = await signedIn(page, playwright, testInfo, "typedback");
  await openMyAccount(page);
  const save = await holdPost(page, NAME_PATH);
  await nameField(page).fill("Another Name");
  await dialog(page).getByRole("button", { name: "Save name" }).click();
  const held = await save.arrived;
  await nameField(page).fill(account.name);
  await expect(notSaved(page)).toBeVisible();
  const sessionReads = countReads(page, SESSION_PATH);
  const { status, message } = REFUSALS.internal_error;
  await held.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: { code: "internal_error", message } }) });
  await expect(profile(page).getByRole("alert")).toContainText(/\S/);
  await expect(notSaved(page)).toHaveCount(0);
  await expect(profile(page).getByRole("button", { name: "Discard change" })).toHaveCount(0);
  // Dropped as the save ends. Left for the form to find the edit equal to the saved name, the page would read the
  // session, as it does when a held name turns out to be saved. Nothing to wait for by name: a read is given time.
  await page.waitForTimeout(500);
  expect(sessionReads).toHaveLength(0);
});

test("Save name: a stored name that differs from the one sent drops an edit that already reads as it, with one session read", async ({ page, playwright }, testInfo) => {
  await signedIn(page, playwright, testInfo, "trimmed");
  await openMyAccount(page);
  const save = await holdPost(page, NAME_PATH);
  await nameField(page).fill("  Trimmed Name  ");
  await dialog(page).getByRole("button", { name: "Save name" }).click();
  const held = await save.arrived;
  // Typed during the save: the name as the server will store it, which is not what was sent.
  await nameField(page).fill("Trimmed Name");
  const sessionReads = countReads(page, SESSION_PATH);
  const accountRead = page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === ACCOUNT_PATH);
  await held.continue();
  await expect(profile(page).getByTestId("account-name-status")).toHaveText(ACCOUNT_MESSAGES.nameSaved);
  await expect(notSaved(page)).toHaveCount(0);
  await expect(nameField(page)).toHaveValue("Trimmed Name");
  await accountRead;
  // The menu's name is read once. Left to the next read of the account, the edit would have asked for a second one:
  // nothing to wait for by name, so the first is waited for and a second given time.
  await expect.poll(() => sessionReads.length).toBe(1);
  await page.waitForTimeout(500);
  expect(sessionReads).toHaveLength(1);
});
