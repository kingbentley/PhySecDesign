import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { expectBackdropColours } from "./backdrop-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { addressFor, useOwnAddress } from "./test-addresses.mjs";
import {
  SIGN_IN_ADMIN,
  completeSetupThroughApi,
  emailFor as emailForSpec,
  expectAccessible,
  focusedOnAppear,
  signInWithPassword,
  watchFocusOnAppear,
} from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { NO_ANSWER, answerInTurn, expectNoneSentByItself, refusalFor } from "./answer-in-turn.mjs";
import { TOO_EASY, expectRefusedByEnter, expectTooEasyShown, watchDescriptionOnFocus } from "./common-password-helpers.mjs";

// My account's Profile, Password and "Where you're signed in" beside two-step verification (story
// 1.6, spec 6; criteria 1, 2 and 5, supporting 3, 4 and 7; D-4, D-5, D-7, D-8, D-9, D-17, D-18; C1
// as ruled) against the real built Worker, on the first sign-in server of each project. Each test
// makes its own account through an invitation, with an email no other spec uses, and signs in on
// the sign-in page, so the session's device is the browser's own. A second browser context, with a
// fixed Firefox-on-Linux user agent, is the "other browser". Tests that leave a counted failure send
// their own address (test-addresses.mjs). Every password here is made up for the test; none is
// printed.

// Serial, as each server holds one installation; the password changes run slow scrypt hashes, and
// the no-answer row waits out the 30-second limit.
test.describe.configure({ mode: "serial", timeout: 150_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an account tester's long passphrase";
const NEW_PASSWORD = "an account tester's new passphrase";
const WRONG_PASSWORD = "not this person's passphrase at all";
const ACCOUNT_PATH = "/api/v1/account";
const STATE_PATH = "/api/v1/account/two-step";
const SESSION_PATH = "/api/v1/session";
const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;
const OTHER_USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
const FILE_NAME = "site-survey-design-recovery-codes.txt";
const LOAD_FAILED = "My account could not be loaded. Check the connection and try again.";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "account");
const dialog = (page) => page.getByRole("dialog", { name: "My account" });
// One matcher per path, so `page.unroute(pathIs(path))` removes the route `page.route(pathIs(path))`
// added: Playwright matches a function by identity.
const matchers = new Map();
const pathIs = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
/** This browser's own device label: the projects' user agents are Chrome on Windows and an iPhone's Safari. */
const ownDevice = (testInfo) => (testInfo.project.name === "chromium" ? "Chrome on Windows" : "Safari on iPhone");

/** The dialog's and the pages' targets are 44 px (standing rule 5). */
async function expectTarget(locator, minimum = 44) {
  const box = await locator.boundingBox();
  expect(box.height, "target height").toBeGreaterThanOrEqual(minimum);
}

/** Lets the page finish what it was doing: two animation frames and a task. */
async function settlePage(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
}

/** Holds every request `matches` until `release()`; `arrived` settles at the first; `count()` counts them. */
function holdRoute(page, matches, reply) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrive;
  const arrived = new Promise((resolve) => { arrive = resolve; });
  let count = 0;
  const ready = page.route(matches, async (route) => {
    count += 1;
    arrive();
    await held;
    // The page may have given up on the request meanwhile (its own time limit): nothing to answer.
    await (reply ? route.fulfill(reply) : route.continue()).catch(() => {});
  });
  return { ready, arrived, release: () => release(), count: () => count };
}

/** Counts the POSTs the page sends to `path`. */
function countPosts(page, path) {
  let count = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === path) count += 1;
  });
  return () => count;
}

/**
 * A new standard account (no two-step verification), made through an invitation from separate
 * request contexts. Accepting signs the accepting context in; that session is signed out here, so
 * the account's only sessions are the ones a test's browsers make (no session no browser holds).
 */
async function newAccount(playwright, server, testInfo, label, name) {
  const origin = server.origin;
  const email = emailFor(label, testInfo);
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    const signIn = await admin.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: SIGN_IN_ADMIN.email, password: SIGN_IN_ADMIN.password } });
    expect(signIn.status(), "the administrator's sign-in through the API").toBe(200);
    // The invite is bound to the page's account (story 1.10, D-6): the session read names it.
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role: "standard" } });
    expect(invite.status(), "inviting through the API").toBe(200);
    ({ link } = await invite.json());
  } finally {
    await admin.dispose();
  }
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD } });
    expect(accept.status(), "accepting through the API").toBe(200);
    const signOut = await person.post(`${origin}/api/v1/session/sign-out`, { headers: { origin, ...APP }, data: {} });
    expect(signOut.status(), "signing the accepting context out").toBe(200);
  } finally {
    await person.dispose();
  }
  return { email, name, password: PASSWORD };
}

/** Signs `page` in on the sign-in page and waits for the app. */
async function signIn(page, origin, account) {
  await page.goto(`${origin}/`);
  await expect(page.getByRole("heading", { name: `Sign in to ${SIGN_IN_ADMIN.installationName}` })).toBeVisible();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
}

/** A second browser (its own cookies, a Firefox-on-Linux user agent), signed in as `account`. */
async function otherBrowser(browser, origin, account) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, userAgent: OTHER_USER_AGENT });
  const page = await context.newPage();
  await signIn(page, origin, account);
  return { context, page };
}

async function openMyAccount(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByTestId("account-sessions").or(dialog(page).getByTestId("two-step-load-failed"))).toBeVisible();
}

/**
 * The other browser's next action (opening My account) is refused: the account read is answered
 * `not_signed_in`, and, the session being gone, the session-ended dialog opens over the app (story
 * 1.6, spec 7a2, E1; orchestrator ruling of 2026-11-28), with none of the account's data readable
 * or reachable behind it.
 */
async function expectSignedOut(page) {
  const refused = page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === "/api/v1/account");
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  const reply = await refused;
  expect(reply.status(), "My account's read is refused").toBe(401);
  expect((await reply.json()).error?.code).toBe("not_signed_in");
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  // Nothing of the account behind it: My account shows none of its sections, and everything else
  // under the body is inert and hidden, behind the dialog's opaque backdrop.
  await expect(page.locator('.my-account-panel [data-testid="account-profile"], .my-account-panel [data-testid="account-sessions"], .my-account-panel [data-testid="account-email"]')).toHaveCount(0);
  const behind = await page.evaluate(() => {
    const backdrop = document.querySelector('[data-testid="session-ended"]');
    const others = [...document.body.children].filter((child) => child !== backdrop && !["SCRIPT", "STYLE", "LINK", "TEMPLATE"].includes(child.tagName));
    return {
      opaque: getComputedStyle(backdrop).opacity === "1",
      covered: [[0.02, 0.02], [0.5, 0.5], [0.98, 0.98]].every(([x, y]) => backdrop.contains(document.elementFromPoint(Math.floor(innerWidth * x), Math.floor(innerHeight * y)))),
      others: others.map((child) => child.hasAttribute("inert") && child.getAttribute("aria-hidden") === "true"),
    };
  });
  expect(behind.opaque, "the backdrop is opaque").toBe(true);
  await expectBackdropColours(page, page.locator('[data-testid="session-ended"]'));
  expect(behind.covered, "the dialog covers the page").toBe(true);
  expect(behind.others.length).toBeGreaterThan(0);
  expect(behind.others.every(Boolean), "everything behind is inert and hidden").toBe(true);
  // The account menu (the name) is out of the accessibility tree.
  await expect(page.getByRole("button", { name: /^Account:/ })).toHaveCount(0);
}

/** The session rows as the list shows them: `{ current, lines }`. */
async function sessionRows(panel) {
  return panel.getByTestId("account-sessions").locator("li").evaluateAll((items) => items.map((item) => ({
    current: item.dataset.current === "true",
    lines: [...item.querySelectorAll("[data-line]")].map((line) => line.textContent),
  })));
}

/** The password form's fields, filled. */
async function fillPasswordForm(panel, { current = PASSWORD, next = NEW_PASSWORD, again = next } = {}) {
  await panel.getByLabel("Current password").fill(current);
  await panel.getByLabel("New password", { exact: true }).fill(next);
  await panel.getByLabel("New password again").fill(again);
}

/** Recovery codes in Crockford's base32 (D-9), made up at run time. */
function madeUpCodes() {
  const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";
  return Array.from({ length: 10 }, () => Array.from({ length: 16 }, () => alphabet[randomInt(32)]).join(""));
}

test.beforeEach(async ({ request }, testInfo) => {
  await completeSetupThroughApi(request, servers(testInfo)[0]);
});

test("Open, criterion 1: My account shows Profile (name and email), Password, Two-step verification, Where you're signed in and Access tokens, in that order (axe: each section)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "open", "Oona Open");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  await expect(panel.getByRole("heading", { level: 3 })).toHaveText(["Profile", "Password", "Two-step verification", "Where you're signed in", "Access tokens"]);
  const name = panel.getByLabel("Name", { exact: true });
  await expect(name).toHaveValue(account.name);
  await expect(name).toHaveAttribute("autocomplete", "name");
  await expect(name).toHaveCSS("font-size", "16px");
  await expect(name).toHaveAccessibleDescription(/1 to 80 characters\./);
  await expect(panel.getByTestId("account-email")).toHaveText(`Email: ${account.email}`);
  await expect(panel.getByText("Ask an administrator to change your email.")).toBeVisible();
  await expect(panel.getByTestId("two-step-chip")).toHaveText("Off");
  await expect(panel.getByText("Changing your password signs you out everywhere else.")).toBeVisible();
  for (const field of [panel.getByLabel("Current password"), panel.getByLabel("New password", { exact: true }), panel.getByLabel("New password again")]) {
    await expect(field).toHaveCSS("font-size", "16px");
  }
  await expect(panel.getByLabel("Current password")).toHaveAttribute("autocomplete", "current-password");
  await expect(panel.getByLabel("New password", { exact: true })).toHaveAttribute("autocomplete", "new-password");
  await expect(panel.getByLabel("New password again")).toHaveAttribute("autocomplete", "new-password");
  // The password form carries the account's email as its hidden user name, as the other password forms do.
  await expect(panel.locator('[data-testid="account-password-form"] input[name="username"]')).toHaveValue(account.email);
  for (const target of [panel.getByRole("button", { name: "Save name" }), panel.getByRole("button", { name: "Change password" })]) await expectTarget(target);
  await expect(panel.getByText("You are signed in only on this device.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Sign out everywhere else" })).toHaveCount(0);
  for (const section of ["account-profile", "account-password", "two-step-section", "account-sessions-section", "access-tokens"]) {
    await expectAccessible(page, `[data-testid="${section}"]`);
  }
  await expectAccessible(page, ".my-account-panel");
});

test("Name, criterion 2: a new name is saved and the menu shows it without a reload or a remount; a reload shows it too", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "name", "Nell Name");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  // A marker in the document: a reload would lose it.
  await page.evaluate(() => { window.__notReloaded = true; });
  const field = panel.getByLabel("Name", { exact: true });
  await field.fill("  Nell Renamed  ");
  await panel.getByRole("button", { name: "Save name" }).click();
  await expect(panel.getByRole("status").filter({ hasText: "Name saved." })).toBeVisible();
  await expect(field).toHaveValue("Nell Renamed");
  await expect(page.getByTestId("account-name")).toHaveText("Nell Renamed");
  // No reload, and My account stayed open: <App> was not remounted.
  expect(await page.evaluate(() => window.__notReloaded)).toBe(true);
  await expect(panel).toBeVisible();
  await expectAccessible(page, '[data-testid="account-profile"]');
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText("Nell Renamed");
});

test("Name, bad: an empty name and one of 81 characters are not sent; the field says why", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "namebad", "Bea Bad");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const posts = countPosts(page, "/api/v1/account/name");
  const field = panel.getByLabel("Name", { exact: true });
  for (const value of ["", "   ", "x".repeat(81)]) {
    await field.fill(value);
    await panel.getByRole("button", { name: "Save name" }).click();
    await expect(panel.getByText("Enter your name, 1 to 80 characters.")).toBeVisible();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toBeFocused();
  }
  // A hidden character has its own sentence (SCRUM-287), also in a name of nothing else.
  for (const value of ["Bea\u200BBad", "\u202E"]) {
    await field.fill(value);
    await panel.getByRole("button", { name: "Save name" }).click();
    await expect(field).toHaveAccessibleDescription(/^Remove the hidden characters from this name\./);
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toBeFocused();
  }
  await settlePage(page);
  expect(posts(), "no name change sent").toBe(0);
  await expectAccessible(page, '[data-testid="account-profile"]');
});

test("Wrong account (mocked): a name change answered account_changed shows its line by the form and nothing else changes", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "changed", "Cass Changed");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const line = "This page was showing a different account from the one now signed in. Nothing was changed.";
  await page.route(pathIs("/api/v1/account/name"), (route) => route.fulfill(jsonReply({ error: { code: "account_changed", message: line } }, 409)));
  const field = panel.getByLabel("Name", { exact: true });
  await field.fill("Cass Other");
  await watchFocusOnAppear(page, "alert", line);
  await panel.getByRole("button", { name: "Save name" }).click();
  const alert = panel.getByTestId("account-profile").getByRole("alert");
  await expect(alert).toHaveText(line);
  expect(await focusedOnAppear(page, line), "the refusal has focus as it appears").toBe(true);
  await expect(field).toHaveValue("Cass Other");
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(panel.getByText("Name saved.")).toHaveCount(0);
  await expectAccessible(page, '[data-testid="account-profile"]');
});

test("Password, rules: a short new password, one equal to the email and two that do not match are not sent; the rule list and the fields say why", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "rules", "Rory Rules");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const posts = countPosts(page, "/api/v1/account/password");
  const rules = panel.getByRole("list", { name: "Password rules" });
  const rule = (id) => rules.locator(`[data-rule="${id}"]`);
  await expect(rule("length")).toContainText("12 to 128 characters");
  await expect(rule("length")).toContainText("Not yet met");
  await expect(rule("notEmail")).toContainText("Not the same as your email");

  // Short: the length rule not met.
  await fillPasswordForm(panel, { next: "short" });
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect(rule("length")).toHaveAttribute("data-met", "false");
  await expect(panel.getByText("Use 12 to 128 characters.")).toBeVisible();
  await expect(panel.getByLabel("New password", { exact: true })).toBeFocused();

  // The email: the length rule met, the other not.
  await fillPasswordForm(panel, { next: account.email });
  await expect(rule("length")).toHaveAttribute("data-met", "true");
  await expect(rule("length")).toContainText("Met");
  await expect(rule("notEmail")).toHaveAttribute("data-met", "false");
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect(panel.getByText("The password must not be the same as your email.")).toBeVisible();

  // Not matching, and no current password.
  await fillPasswordForm(panel, { current: "", next: NEW_PASSWORD, again: `${NEW_PASSWORD} but not` });
  await expect(rule("notEmail")).toHaveAttribute("data-met", "true");
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect(panel.getByText("Enter your current password.")).toBeVisible();
  await expect(panel.getByText("The two passwords do not match.")).toBeVisible();
  await expect(panel.getByLabel("Current password")).toBeFocused();
  await settlePage(page);
  expect(posts(), "no password change sent").toBe(0);
  await expectAccessible(page, '[data-testid="account-password"]');
});

test("Password, wrong current, supporting criterion 3: a wrong current password is refused by its field and the password is unchanged", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  const account = await newAccount(playwright, server, testInfo, "wrong", "Will Wrong");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  await fillPasswordForm(panel, { current: WRONG_PASSWORD });
  await panel.getByRole("button", { name: "Change password" }).click();
  const current = panel.getByLabel("Current password");
  await expect(panel.getByText("That password is not correct.")).toBeVisible();
  await expect(current).toHaveAttribute("aria-invalid", "true");
  await expect(current).toHaveAccessibleDescription(/That password is not correct\./);
  await expect(current).toBeFocused();
  await expectAccessible(page, '[data-testid="account-password"]');
  // The password is still the old one.
  expect((await signInWithPassword(playwright, server.origin, account, { address: addressFor(testInfo) })).status).toBe(200);
});

const NO_ANSWER_LINE = "The change may have been made. If your current password no longer works, sign in with the new one.";

test("Password, too easy to guess (story 12.2): refused at New password with everything kept, announced also with the focus there; another password then changes it (axe)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  const account = await newAccount(playwright, server, testInfo, "easy", "Ezra Easy");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const field = panel.getByLabel("New password", { exact: true });
  await fillPasswordForm(panel, { next: "PASSWORDPASSWORD" });
  const typed = [["Current password", PASSWORD], ["New password", "PASSWORDPASSWORD"], ["New password again", "PASSWORDPASSWORD"]];
  await expectRefusedByEnter(page, { field, path: "/api/v1/account/password", typed });
  await expect(panel.getByTestId("account-password").getByRole("alert")).toHaveCount(0);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page, '[data-testid="account-password"]');
  // The line goes as soon as the person types there.
  await field.press("End");
  await field.press("Backspace");
  await expect(panel.getByText(TOO_EASY)).toHaveCount(0);
  await fillPasswordForm(panel, { next: "123456789012" });
  const described = await watchDescriptionOnFocus(field);
  await panel.getByRole("button", { name: "Change password" }).click();
  await expectTooEasyShown(page, field, [["Current password", PASSWORD], ["New password", "123456789012"], ["New password again", "123456789012"]]);
  expect(await described(), "the line is drawn when the focus arrives").toContain(TOO_EASY);
  // The same session still changes it.
  await fillPasswordForm(panel);
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect(panel.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
  await expect(panel.getByText(TOO_EASY)).toHaveCount(0);
  expect((await signInWithPassword(playwright, server.origin, { email: account.email, password: NEW_PASSWORD })).status).toBe(200);
});

test("Password, no answer and then a refused password (story 12.2): the line that the change may have been made stays until one succeeds", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  const account = await newAccount(playwright, server, testInfo, "easyafter", "Ada Easy");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const alert = panel.getByTestId("account-password").getByRole("alert");
  const field = panel.getByLabel("New password", { exact: true });
  const submit = panel.getByRole("button", { name: "Change password" });
  // The first gets no answer; then the server's own refusals; then a wait, mocked; then the server again.
  await answerInTurn(page, "/api/v1/account/password", [NO_ANSWER, null, null, refusalFor("signin_wait", { retryAfterSeconds: 45 })]);
  await fillPasswordForm(panel);
  await submit.click();
  await expect(alert).toHaveText(NO_ANSWER_LINE);
  await fillPasswordForm(panel, { next: "PASSWORDPASSWORD" });
  await submit.click();
  await expect(field).toBeFocused();
  await expect(panel.getByText(TOO_EASY)).toBeVisible();
  await expect(alert).toHaveText(NO_ANSWER_LINE);
  await fillPasswordForm(panel, { current: WRONG_PASSWORD });
  await submit.click();
  await expect(panel.getByLabel("Current password")).toHaveAccessibleDescription(/That password is not correct\./);
  await expect(panel.getByLabel("Current password")).toBeFocused();
  await expect(alert).toHaveText(NO_ANSWER_LINE);
  // Another line takes its place; a later refusal of the password brings it back.
  await fillPasswordForm(panel, { next: "PASSWORDPASSWORD" });
  await submit.click();
  await expect(alert).toContainText("Too many attempts");
  await submit.click();
  await expect(field).toBeFocused();
  await expect(alert).toHaveText(NO_ANSWER_LINE);
  await fillPasswordForm(panel);
  await submit.click();
  await expect(panel.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
  await expect(alert).toHaveCount(0);
});

test("Sessions, criterion 5: two signed-in browsers are both listed with device, last use and address, this one first and marked This device (axe)", async ({ page, browser, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "sessions", "Sid Sessions");
  const other = await otherBrowser(browser, server.origin, account);
  try {
    await signIn(page, server.origin, account);
    await openMyAccount(page);
    const panel = dialog(page);
    const rows = await sessionRows(panel);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.current)).toEqual([true, false]);
    // This device: the chip's label and a filled dot (standing rule 3).
    const chip = panel.getByTestId("account-sessions").locator("li").first().getByTestId("account-this-device");
    await expect(chip).toHaveText("This device");
    await expect(chip.locator("svg circle")).toHaveCount(1);
    expect(rows[0].lines[0]).toBe(ownDevice(testInfo));
    expect(rows[1].lines[0]).toBe("Firefox on Linux");
    expect(rows[0].lines[1]).toMatch(/^Last used (now|\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2})$/);
    expect(rows[1].lines[1]).toMatch(/^Last used \d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}$/);
    for (const row of rows) expect(row.lines[2]).toMatch(/^Address (?!not known)\S+/);
    await expect(panel.getByRole("button", { name: "Sign out everywhere else" })).toBeVisible();
    await expectAccessible(page, '[data-testid="account-sessions-section"]');
  } finally {
    await other.context.close();
  }
});

test("Place (mocked): a session with a city and a country code shows the country's name after its address", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "place", "Pia Place");
  await signIn(page, server.origin, account);
  await page.route(pathIs(ACCOUNT_PATH), async (route) => {
    const real = await route.fetch();
    const body = await real.json();
    body.sessions[0] = { ...body.sessions[0], address: "192.0.2.44", city: "Leeds", country: "GB" };
    await route.fulfill(jsonReply(body));
  });
  await openMyAccount(page);
  const rows = await sessionRows(dialog(page));
  expect(rows[0].lines[2]).toBe("Address 192.0.2.44 · Leeds, United Kingdom");
});

test("Place, unmocked: the local runtime's place is shown after the address (skipped when Miniflare supplied none)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "placereal", "Paz Real");
  await signIn(page, server.origin, account);
  const read = await page.request.get(`${server.origin}${ACCOUNT_PATH}`);
  const { sessions } = await read.json();
  test.skip(!sessions[0]?.country, "Miniflare supplied no country for this run (its cf fetch failed)");
  await openMyAccount(page);
  const rows = await sessionRows(dialog(page));
  expect(rows[0].lines[2]).toMatch(/^Address \S+ · .+$/);
});

test("Password, supporting criteria 3 and 4: the change says how many sessions ended, clears both new-password fields, the other browser's next action is refused, and only the new password signs in", async ({ page, browser, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  const account = await newAccount(playwright, server, testInfo, "password", "Pat Password");
  const other = await otherBrowser(browser, server.origin, account);
  try {
    await signIn(page, server.origin, account);
    await openMyAccount(page);
    const panel = dialog(page);
    expect(await sessionRows(panel)).toHaveLength(2);
    await fillPasswordForm(panel);
    const changed = "Password changed. You were signed out of 1 other session.";
    await panel.getByRole("button", { name: "Change password" }).click();
    await expect(panel.getByRole("status").filter({ hasText: changed })).toBeVisible();
    for (const label of ["Current password", "New password again"]) await expect(panel.getByLabel(label)).toHaveValue("");
    await expect(panel.getByLabel("New password", { exact: true })).toHaveValue("");
    // The list is read again: only this browser.
    await expect(panel.getByText("You are signed in only on this device.")).toBeVisible();
    expect(await sessionRows(panel)).toHaveLength(1);
    await expectAccessible(page, '[data-testid="account-password"]');
    // This page carries on; the other browser's next action is refused.
    await expect(page.getByTestId("account-name")).toHaveText(account.name);
    await expectSignedOut(other.page);
    // Only the new password signs in.
    expect((await signInWithPassword(playwright, server.origin, { email: account.email, password: NEW_PASSWORD })).status).toBe(200);
    expect((await signInWithPassword(playwright, server.origin, account, { address: addressFor(testInfo) })).status).toBe(401);
  } finally {
    await other.context.close();
  }
});

test("Sign out everywhere else, supporting criterion 7: one row is left, the count and the only-this-device line show, and the other browser's next action is refused", async ({ page, browser, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "others", "Otto Others");
  const other = await otherBrowser(browser, server.origin, account);
  try {
    await signIn(page, server.origin, account);
    await openMyAccount(page);
    const panel = dialog(page);
    expect(await sessionRows(panel)).toHaveLength(2);
    const done = "Signed out of 1 other session.";
    await watchFocusOnAppear(page, "status", done);
    await panel.getByRole("button", { name: "Sign out everywhere else" }).click();
    await expect(panel.getByRole("status").filter({ hasText: done })).toBeVisible();
    // The button goes with the other session: focus is on the line that says what happened.
    expect(await focusedOnAppear(page, done), "the count has focus as it appears").toBe(true);
    await expect(panel.getByText("You are signed in only on this device.")).toBeVisible();
    expect(await sessionRows(panel)).toHaveLength(1);
    await expect(panel.getByRole("button", { name: "Sign out everywhere else" })).toHaveCount(0);
    await expectAccessible(page, '[data-testid="account-sessions-section"]');
    await expect(page.getByTestId("account-name")).toHaveText(account.name);
    await expectSignedOut(other.page);
  } finally {
    await other.context.close();
  }
});

test("Sign out everywhere else, the read after it failing (orchestrator ruling of 2026-11-27): the count shows, the list keeps only this device's row as last read, and no load-failure text appears", async ({ page, browser, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "othersfail", "Ola Fails");
  const other = await otherBrowser(browser, server.origin, account);
  try {
    await signIn(page, server.origin, account);
    await openMyAccount(page);
    const panel = dialog(page);
    const before = await sessionRows(panel);
    expect(before).toHaveLength(2);
    // Every account read from now on fails.
    await page.route(pathIs(ACCOUNT_PATH), (route) => route.abort("connectionrefused"));
    const failedRead = page.waitForEvent("requestfailed", (request) => new URL(request.url()).pathname === ACCOUNT_PATH);
    const done = "Signed out of 1 other session.";
    await watchFocusOnAppear(page, "status", done);
    await panel.getByRole("button", { name: "Sign out everywhere else" }).click();
    await expect(panel.getByRole("status").filter({ hasText: done })).toBeVisible();
    await failedRead;
    await settlePage(page);
    expect(await focusedOnAppear(page, done), "the count has focus as it appears").toBe(true);
    const rows = await sessionRows(panel);
    expect(rows, "only this device's row, as last read").toEqual([before[0]]);
    await expect(panel.getByText("You are signed in only on this device.")).toBeVisible();
    await expect(panel.getByText(LOAD_FAILED)).toHaveCount(0);
    await expect(panel.getByRole("status").filter({ hasText: done })).toBeFocused();
    await expectSignedOut(other.page);
  } finally {
    await other.context.close();
  }
});

/**
 * Makes the page's fetch of `path` go to the real server and come back with its headers (and so its
 * cookies) at once, while its body is held until `window.__releaseBody()`, as second-step-helpers.mjs's
 * `holdSecondStepBody` does. `window.__bodyHeaders` counts the replies whose headers arrived.
 */
async function holdReplyBody(page, path) {
  await page.addInitScript((held) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname !== held) return realFetch(input, init);
      const { signal, ...rest } = init;
      const real = await realFetch(input, rest);
      const text = await real.text();
      let release;
      window.__releaseBody = () => release?.();
      const body = new ReadableStream({
        start(controller) {
          release = () => { try { controller.enqueue(new TextEncoder().encode(text)); controller.close(); } catch { /* errored */ } };
          signal?.addEventListener("abort", () => { try { controller.error(new DOMException("aborted", "AbortError")); } catch { /* closed */ } });
        },
      });
      window.__bodyHeaders = (window.__bodyHeaders ?? 0) + 1;
      return new Response(body, { status: real.status, headers: real.headers });
    };
  }, path);
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** This browser's session cookie as it is now. */
async function sessionCookie(page) {
  const [cookie] = (await page.context().cookies()).filter((candidate) => SESSION_COOKIE.test(candidate.name));
  return cookie;
}

/**
 * Holds the page's next session read at the network (the visibility check's, started by hiding and
 * showing the page); `held` settles once it is held, `route()` is the held route.
 */
async function holdNextSessionRead(page) {
  let heldRoute;
  let readHeld;
  const held = new Promise((resolve) => { readHeld = resolve; });
  await page.route(pathIs(SESSION_PATH), async (route) => {
    if (heldRoute) return route.continue();
    heldRoute = route;
    readHeld();
  });
  return { held, route: () => heldRoute };
}

/**
 * Answers the held read as the server answers a read presenting the `old` (rotated-away) cookie.
 * A request the browser continues would carry its current cookie, so the read is sent from a context
 * with no cookies of its own, presenting the old one, and its reply, headers and all, is what the
 * page gets: answered signed out, without the line that would clear the cookie (C1's tombstone).
 */
async function answerOnOldCookie(page, playwright, origin, heldRoute, old) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const late = await api.get(`${origin}${SESSION_PATH}`, { headers: { cookie: `${old.name}=${old.value}` } });
    const clearing = late.headersArray().filter((header) => header.name.toLowerCase() === "set-cookie" && header.value.startsWith(`${old.name}=`));
    expect(clearing, "the late read on the old cookie does not clear the session cookie").toEqual([]);
    const answered = page.waitForResponse((response) => response.request() === heldRoute.request());
    await heldRoute.fulfill({ status: late.status(), headers: late.headers(), body: await late.body() });
    const reply = await answered;
    expect((await reply.json()).signedIn, "the held read was answered signed out").toBe(false);
  } finally {
    await api.dispose();
  }
  await settlePage(page);
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
}

/** After the change: the new cookie survived, the next request (the account read) works, the app stays. */
async function expectStillSignedIn(page, origin, account, rotated) {
  const after = await sessionCookie(page);
  expect(after && after.value === rotated.value, "the new session cookie survived the held read").toBe(true);
  expect((await page.request.get(`${origin}${ACCOUNT_PATH}`)).status()).toBe(200);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(dialog(page)).toBeVisible();
}

test("C1, test 3: a session read sent before the password change and answered after the server rotated the session is ignored; the new cookie survives and the page stays signed in", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "inflight", "Ina Flight");
  await holdReplyBody(page, "/api/v1/account/password");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const old = await sessionCookie(page);
  expect(old, "a session cookie").toBeTruthy();
  await fillPasswordForm(panel);
  // The next session read (the visibility check's) is held at the network, carrying the old cookie.
  const read = await holdNextSessionRead(page);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await read.held;
  // The change is sent; the server rotates the session and its reply's headers set the new cookie,
  // while the page is not yet given the reply.
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect.poll(() => page.evaluate(() => window.__bodyHeaders ?? 0), { timeout: 20_000 }).toBe(1);
  const rotated = await sessionCookie(page);
  expect(rotated && rotated.value !== old.value, "the change set a new session cookie").toBe(true);
  await answerOnOldCookie(page, playwright, server.origin, read.route(), old);
  // Ignored: the page is still the app, with My account open.
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(panel).toBeVisible();
  await page.evaluate(() => window.__releaseBody());
  await expect(panel.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
  await expectStillSignedIn(page, server.origin, account, rotated);
});

test("C1, sign out everywhere else (review): a session read sent before it and answered after the server rotated the session is ignored; the new cookie survives and the page stays signed in", async ({ page, browser, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "inflightothers", "Ivo Others");
  const other = await otherBrowser(browser, server.origin, account);
  try {
    await holdReplyBody(page, "/api/v1/account/sessions/sign-out-others");
    await signIn(page, server.origin, account);
    await openMyAccount(page);
    const panel = dialog(page);
    expect(await sessionRows(panel)).toHaveLength(2);
    const old = await sessionCookie(page);
    const read = await holdNextSessionRead(page);
    await setVisibility(page, "hidden");
    await setVisibility(page, "visible");
    await read.held;
    await panel.getByRole("button", { name: "Sign out everywhere else" }).click();
    await expect.poll(() => page.evaluate(() => window.__bodyHeaders ?? 0), { timeout: 20_000 }).toBe(1);
    const rotated = await sessionCookie(page);
    expect(rotated && rotated.value !== old.value, "the sign-out of others set a new session cookie").toBe(true);
    await answerOnOldCookie(page, playwright, server.origin, read.route(), old);
    await expect(page.getByTestId("account-name")).toHaveText(account.name);
    await page.evaluate(() => window.__releaseBody());
    await expect(panel.getByRole("status").filter({ hasText: "Signed out of 1 other session." })).toBeVisible();
    await expectStillSignedIn(page, server.origin, account, rotated);
  } finally {
    await other.context.close();
  }
});

test("C1, a read started while the password change is in flight (review): answered on the old cookie after the change's reply was applied, it is ignored; the page stays signed in", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "inflightafter", "Ida After");
  await holdReplyBody(page, "/api/v1/account/password");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const old = await sessionCookie(page);
  await fillPasswordForm(panel);
  const read = await holdNextSessionRead(page);
  // The change is sent first and held at the network before it reaches the server; the read starts
  // while it is held, so it carries the old cookie, and only then does the change go on to the
  // server, which rotates the session (pull request 14, review round 1: not left to the two slow
  // hashes' timing).
  const change = holdRoute(page, pathIs("/api/v1/account/password"));
  await change.ready;
  await panel.getByRole("button", { name: "Change password" }).click();
  await change.arrived;
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await read.held;
  change.release();
  await expect.poll(() => page.evaluate(() => window.__bodyHeaders ?? 0), { timeout: 20_000 }).toBe(1);
  const rotated = await sessionCookie(page);
  expect(rotated && rotated.value !== old.value, "the change set a new session cookie").toBe(true);
  // The reply is applied, and only then is the read answered.
  await page.evaluate(() => window.__releaseBody());
  await expect(panel.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
  await answerOnOldCookie(page, playwright, server.origin, read.route(), old);
  await expectStillSignedIn(page, server.origin, account, rotated);
});

test("Password, the read after it failing (review, orchestrator ruling of 2026-11-27): the count shows, the list keeps only this device's row as last read, and no load-failure text appears", async ({ page, browser, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "passwordfail", "Pam Fails");
  const other = await otherBrowser(browser, server.origin, account);
  try {
    await signIn(page, server.origin, account);
    await openMyAccount(page);
    const panel = dialog(page);
    const before = await sessionRows(panel);
    expect(before).toHaveLength(2);
    await fillPasswordForm(panel);
    await page.route(pathIs(ACCOUNT_PATH), (route) => route.abort("connectionrefused"));
    const failedRead = page.waitForEvent("requestfailed", (request) => new URL(request.url()).pathname === ACCOUNT_PATH);
    await panel.getByRole("button", { name: "Change password" }).click();
    await expect(panel.getByRole("status").filter({ hasText: "Password changed. You were signed out of 1 other session." })).toBeVisible();
    await failedRead;
    await settlePage(page);
    expect(await sessionRows(panel), "only this device's row, as last read").toEqual([before[0]]);
    await expect(panel.getByText(LOAD_FAILED)).toHaveCount(0);
    await page.unroute(pathIs(ACCOUNT_PATH));
  } finally {
    await other.context.close();
  }
});

test("Try again in the two-step section (review): after a two-step Cancel whose read fails, Try again keeps the sections and moves focus to the Two-step verification heading", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "retrysection", "Rex Retry");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  await panel.getByRole("button", { name: "Turn on two-step verification" }).click();
  await expect(panel.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  await page.route(pathIs(STATE_PATH), (route) => route.abort("connectionrefused"));
  await panel.getByRole("button", { name: "Cancel" }).click();
  const section = panel.getByTestId("two-step-section");
  await expect(section.getByTestId("two-step-load-failed")).toHaveText(LOAD_FAILED);
  // The other sections stay as last read.
  await expect(panel.getByRole("heading", { level: 3 })).toHaveText(["Profile", "Password", "Two-step verification", "Where you're signed in", "Access tokens"]);
  await expect(section.getByRole("heading", { name: "Two-step verification" })).toBeFocused();
  await page.unroute(pathIs(STATE_PATH));
  await section.getByRole("button", { name: "Try again" }).click();
  await expect(section.getByTestId("two-step-chip")).toHaveText("Off");
  await expect(section.getByRole("heading", { name: "Two-step verification" })).toBeFocused();
});

test("Password, pending: Change password pressed twice quickly sends one request, the button disabled and labelled Changing… while it is pending", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "pending", "Pen Pending");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const change = holdRoute(page, pathIs("/api/v1/account/password"), jsonReply({ sessionsEnded: 0 }));
  await change.ready;
  await fillPasswordForm(panel);
  // Pressed twice quickly: two presses in one task, before the page can show the pending state.
  await panel.getByRole("button", { name: "Change password" }).evaluate((button) => { button.click(); button.click(); });
  await change.arrived;
  const pending = panel.getByRole("button", { name: "Changing…" });
  await expect(pending).toHaveAttribute("aria-disabled", "true");
  await pending.click({ force: true });
  await settlePage(page);
  expect(change.count(), "one request").toBe(1);
  change.release();
  await expect(panel.getByRole("status").filter({ hasText: "Password changed." })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Change password" })).not.toHaveAttribute("aria-disabled", "true");
});

test("Password, may have been saved: the server's own reply says the change may have been made and to sign in with the new password; one request, and the account is read again (story 12.1, E01-REQ-12)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "maybesaved", "May Besaved");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const sent = await answerInTurn(page, "/api/v1/account/password", [refusalFor("may_have_been_saved")]);
  await fillPasswordForm(panel);
  const line = "The change may have been made. If your current password no longer works, sign in with the new one.";
  await watchFocusOnAppear(page, "alert", line);
  const read = page.waitForRequest((request) => request.method() === "GET" && new URL(request.url()).pathname === ACCOUNT_PATH);
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect(panel.getByTestId("account-password").getByRole("alert")).toHaveText(line);
  expect(await focusedOnAppear(page, line), "the line has focus as it appears").toBe(true);
  await read;
  await expect(panel.getByLabel("Current password")).not.toHaveAttribute("aria-invalid", "true");
  await expectNoneSentByItself(page, sent, 1);
  await expect(panel.getByTestId("account-password").getByRole("alert")).toHaveText(line);
  await expectAccessible(page, '[data-testid="account-password"]');
});

test("Password, no answer: a reply held past the time limit says the change may have been made, never the generic refusal", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "noanswer", "Nia Answer");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const change = holdRoute(page, pathIs("/api/v1/account/password"), jsonReply({ sessionsEnded: 0 }));
  await change.ready;
  await fillPasswordForm(panel);
  const line = "The change may have been made. If your current password no longer works, sign in with the new one.";
  await watchFocusOnAppear(page, "alert", line);
  await panel.getByRole("button", { name: "Change password" }).click();
  await change.arrived;
  await expect(panel.getByTestId("account-password").getByRole("alert")).toHaveText(line, { timeout: 45_000 });
  expect(await focusedOnAppear(page, line), "the line has focus as it appears").toBe(true);
  await expect(panel.getByText("The server could not be reached. Check the connection and try again.")).toHaveCount(0);
  await expectAccessible(page, '[data-testid="account-password"]');
  change.release();
});

test("Pending labels: while their replies are held, Save name, Sign out everywhere else, Continue, Turn on, Make fresh codes and Turn off show their pending labels", async ({ page, browser, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "labels", "Lab Labels");
  const other = await otherBrowser(browser, server.origin, account);
  try {
    await signIn(page, server.origin, account);
    await openMyAccount(page);
    const panel = dialog(page);

    const name = holdRoute(page, pathIs("/api/v1/account/name"), jsonReply({ name: account.name }));
    await name.ready;
    await panel.getByRole("button", { name: "Save name" }).click();
    await name.arrived;
    await expect(panel.getByRole("button", { name: "Saving…" })).toHaveAttribute("aria-disabled", "true");
    name.release();
    await expect(panel.getByRole("button", { name: "Save name" })).toBeVisible();

    const others = holdRoute(page, pathIs("/api/v1/account/sessions/sign-out-others"), jsonReply({ sessionsEnded: 0 }));
    await others.ready;
    await panel.getByRole("button", { name: "Sign out everywhere else" }).click();
    await others.arrived;
    await expect(panel.getByRole("button", { name: "Signing out…" })).toHaveAttribute("aria-disabled", "true");
    others.release();
    await expect(panel.getByRole("status").filter({ hasText: "No other session was signed in." })).toBeVisible();

    // The two-step buttons, with the state read and each reply mocked.
    await page.route(pathIs(STATE_PATH), (route) => route.fulfill(jsonReply({ enabled: false, recoveryCodesRemaining: 0, availability: "available", email: account.email })));
    await panel.getByRole("button", { name: "Close" }).click();
    await openMyAccount(page);
    const start = holdRoute(page, pathIs(`${STATE_PATH}/start`), jsonReply({ error: { code: "signin_busy", message: "busy" } }, 503));
    await start.ready;
    await panel.getByRole("button", { name: "Turn on two-step verification" }).click();
    await panel.getByTestId("two-step-section").getByLabel("Password").fill(PASSWORD);
    await panel.getByRole("button", { name: "Continue" }).click();
    await start.arrived;
    await expect(panel.getByRole("button", { name: "Checking…" })).toHaveAttribute("aria-disabled", "true");
    start.release();
    await expect(panel.getByRole("button", { name: "Continue" })).toBeVisible();
    await page.unroute(pathIs(`${STATE_PATH}/start`));
    const key = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    await page.route(pathIs(`${STATE_PATH}/start`), (route) => route.fulfill(jsonReply({
      setupId: "0123456789abcdef0123456789abcdef",
      secret: key,
      otpauthUri: `otpauth://totp/Mocked:${encodeURIComponent(account.email)}?secret=${key}&issuer=Mocked&algorithm=SHA1&digits=6&period=30`,
      installationName: SIGN_IN_ADMIN.installationName,
      email: account.email,
    })));
    await panel.getByRole("button", { name: "Continue" }).click();
    await expect(panel.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
    const confirm = holdRoute(page, pathIs(`${STATE_PATH}/confirm`), jsonReply({ error: { code: "signin_busy", message: "busy" } }, 503));
    await confirm.ready;
    await panel.getByLabel("Code from the app").fill("123456");
    await panel.getByRole("button", { name: "Turn on", exact: true }).click();
    await confirm.arrived;
    await expect(panel.getByRole("button", { name: "Turning on…" })).toHaveAttribute("aria-disabled", "true");
    confirm.release();
    await expect(panel.getByRole("button", { name: "Turn on", exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Cancel" }).click();
    await page.unroute(pathIs(STATE_PATH));

    await page.route(pathIs(STATE_PATH), (route) => route.fulfill(jsonReply({ enabled: true, recoveryCodesRemaining: 4, availability: "available", email: account.email })));
    await panel.getByRole("button", { name: "Close" }).click();
    await openMyAccount(page);
    const fresh = holdRoute(page, pathIs(`${STATE_PATH}/recovery-codes`), jsonReply({ error: { code: "signin_busy", message: "busy" } }, 503));
    await fresh.ready;
    await panel.getByRole("button", { name: "Make fresh recovery codes" }).click();
    await panel.getByTestId("two-step-section").getByLabel("Password").fill(PASSWORD);
    await panel.getByLabel("Code from the app").fill("123456");
    await panel.getByRole("button", { name: "Make fresh codes" }).click();
    await fresh.arrived;
    await expect(panel.getByRole("button", { name: "Making codes…" })).toHaveAttribute("aria-disabled", "true");
    fresh.release();
    await expect(panel.getByRole("button", { name: "Make fresh codes" })).toBeVisible();
    await panel.getByRole("button", { name: "Cancel" }).click();

    const off = holdRoute(page, pathIs(`${STATE_PATH}/turn-off`), jsonReply({ error: { code: "signin_busy", message: "busy" } }, 503));
    await off.ready;
    await panel.getByRole("button", { name: "Turn off two-step verification" }).click();
    await panel.getByTestId("two-step-section").getByLabel("Password").fill(PASSWORD);
    await panel.getByRole("button", { name: "Turn off", exact: true }).click();
    await off.arrived;
    await expect(panel.getByRole("button", { name: "Turning off…" })).toHaveAttribute("aria-disabled", "true");
    off.release();
    await expect(panel.getByRole("button", { name: "Turn off", exact: true })).toBeVisible();
  } finally {
    await other.context.close();
  }
});

test("Zero codes, mismatch (mocked): on with no recovery codes left under a mismatched key says a fresh set can be made once the key matches again", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "zero", "Zed Zero");
  await signIn(page, server.origin, account);
  await page.route(pathIs(STATE_PATH), (route) => route.fulfill(jsonReply({ enabled: true, recoveryCodesRemaining: 0, availability: "key_mismatch", email: account.email })));
  await openMyAccount(page);
  const panel = dialog(page);
  await expect(panel.getByTestId("two-step-count")).toHaveText("No recovery codes left. You can make a fresh set once the deployment key matches again.");
  await panel.getByRole("button", { name: "Close" }).click();
  await page.unroute(pathIs(STATE_PATH));
  // Without the mismatch, story 1.5's line stays.
  await page.route(pathIs(STATE_PATH), (route) => route.fulfill(jsonReply({ enabled: true, recoveryCodesRemaining: 0, availability: "available", email: account.email })));
  await openMyAccount(page);
  await expect(panel.getByTestId("two-step-count")).toHaveText("No recovery codes left. Make a fresh set so you can still sign in if you lose your phone.");
});

test("Fresh codes file (D-9, finding 33): with the reply routed to name another test account, the file's Account line is that account, not the state read's", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "file", "Fia File");
  const otherEmail = emailFor("fileother", testInfo);
  await signIn(page, server.origin, account);
  await page.route(pathIs(STATE_PATH), (route) => route.fulfill(jsonReply({ enabled: true, recoveryCodesRemaining: 4, availability: "available", email: account.email })));
  await page.route(pathIs(`${STATE_PATH}/recovery-codes`), (route) => route.fulfill(jsonReply({ recoveryCodes: madeUpCodes(), email: otherEmail })));
  await openMyAccount(page);
  const panel = dialog(page);
  await panel.getByRole("button", { name: "Make fresh recovery codes" }).click();
  await panel.getByTestId("two-step-section").getByLabel("Password").fill(PASSWORD);
  await panel.getByLabel("Code from the app").fill("123456");
  await panel.getByRole("button", { name: "Make fresh codes" }).click();
  await expect(panel.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  const downloading = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Download codes" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(FILE_NAME);
  const text = await readFile(await download.path(), "utf8");
  expect(text.includes(`\nAccount: ${otherEmail}\n`), "the file names the reply's account").toBe(true);
  expect(text.includes(`\nAccount: ${account.email}\n`), "the file does not name the state read's account").toBe(false);
});

test("Load fails: an account read answering 500 shows My account could not be loaded with Try again, which reads again and moves focus to Profile", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "loadfail", "Lou Fail");
  await signIn(page, server.origin, account);
  await page.route(pathIs(ACCOUNT_PATH), (route) => route.fulfill(jsonReply({ error: { code: "internal", message: "x" } }, 500)));
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  const panel = dialog(page);
  await expect(panel.getByTestId("two-step-load-failed")).toHaveText(LOAD_FAILED);
  await expect(panel.getByRole("heading", { level: 3 })).toHaveCount(0);
  await expectAccessible(page, ".my-account-panel");
  await page.unroute(pathIs(ACCOUNT_PATH));
  await panel.getByRole("button", { name: "Try again" }).click();
  await expect(panel.getByTestId("account-sessions")).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Profile" })).toBeFocused();
});

test("Menu load fails (row 32): when My account's code cannot be loaded, the menu says My account could not be loaded", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "menufail", "Mel Menu");
  await page.route(/\/assets\/MyAccount[^/]*\.js(\?.*)?$/, (route) => route.abort("connectionrefused"));
  await signIn(page, server.origin, account);
  await page.locator(".account-trigger").click();
  await expect(page.locator(".account-panel")).toBeVisible();
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: ".account-menu" });
  await page.getByRole("button", { name: "My account" }).click();
  await expect(page.locator(".account-panel").getByRole("alert")).toHaveText(LOAD_FAILED);
  await expect(dialog(page)).toHaveCount(0);
});

// Pull request 14, review round 1.

test("Round 1, two requests at once: with Save name and Change password both in flight, Escape and Close stay blocked until the last one settles", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "twobusy", "Tia Busy");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const name = holdRoute(page, pathIs("/api/v1/account/name"), jsonReply({ name: "Tia Busier" }));
  const password = holdRoute(page, pathIs("/api/v1/account/password"), jsonReply({ sessionsEnded: 0 }));
  await name.ready;
  await password.ready;
  await panel.getByLabel("Name", { exact: true }).fill("Tia Busier");
  await panel.getByRole("button", { name: "Save name" }).click();
  await name.arrived;
  await fillPasswordForm(panel);
  await panel.getByRole("button", { name: "Change password" }).click();
  await password.arrived;
  // The first to settle does not free the dialog while the other is still out.
  name.release();
  await expect(panel.getByTestId("account-name-status")).toHaveText("Name saved.");
  const close = panel.getByRole("button", { name: "Close" });
  await expect(close).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  // Forced: Playwright waits for an `aria-disabled` button to be enabled, which would wait out the
  // held request; the press must reach the button while it is held.
  await close.click({ force: true });
  await settlePage(page);
  await expect(panel).toBeVisible();
  password.release();
  await expect(panel.getByTestId("account-password-status")).toHaveText("Password changed.");
  await expect(close).not.toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await page.unroute(pathIs("/api/v1/account/name"));
  await page.unroute(pathIs("/api/v1/account/password"));
});

test("Round 1, an edit while Save name is pending: typed back to the old name before the reply, the field keeps that edit, marked not saved", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "pendingedit", "Una Edit");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const panel = dialog(page);
  const field = panel.getByLabel("Name", { exact: true });
  // Held at the network, then sent on to the server, which saves it.
  const save = holdRoute(page, pathIs("/api/v1/account/name"));
  await save.ready;
  await field.fill("Una Edited");
  await panel.getByRole("button", { name: "Save name" }).click();
  await save.arrived;
  await field.fill(account.name);
  save.release();
  await expect(panel.getByTestId("account-name-status")).toHaveText("Name saved.");
  await expect(page.getByTestId("account-name")).toHaveText("Una Edited");
  await settlePage(page);
  await expect(field).toHaveValue(account.name);
  await expect(panel.getByTestId("account-name-unsaved")).toBeVisible();
  await page.unroute(pathIs("/api/v1/account/name"));
});

test("Round 1, replies of two accounts (mocked): a two-step state naming another account's email is not shown beside this account's Profile; the load fails instead", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "mixedreplies", "Max Mixed");
  await signIn(page, server.origin, account);
  await page.route(pathIs(STATE_PATH), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ enabled: false, recoveryCodesRemaining: 0, availability: "available", email: emailFor("mixedreplies-other", testInfo) }))
    : route.fallback()));
  await openMyAccount(page);
  const panel = dialog(page);
  await expect(panel.getByTestId("two-step-load-failed")).toHaveText(LOAD_FAILED);
  await expect(panel.getByTestId("account-profile")).toHaveCount(0);
  await expect(panel.getByTestId("two-step-chip")).toHaveCount(0);
  // The page read the session (the same account) and stays.
  await settlePage(page);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await page.unroute(pathIs(STATE_PATH));
});
