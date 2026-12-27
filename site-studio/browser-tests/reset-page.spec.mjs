import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { addressFor, useOwnAddress } from "./test-addresses.mjs";
import {
  SIGN_IN_ADMIN,
  accountThroughApi,
  completeSetupThroughApi,
  emailFor as emailForSpec,
  expectAccessible,
  nextCode,
  signInWithPassword,
} from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { NO_ANSWER as CONNECTION_LOST, answerInTurn, expectNoneSentByItself, refusalFor } from "./answer-in-turn.mjs";
import { TOO_EASY, expectRefusedByEnter, expectTooEasyShown, watchDescriptionOnFocus } from "./common-password-helpers.mjs";

// The reset page (S-27 at /reset, story 1.11, spec 4; D-4, D-6, D-7, D-8) and the notice shown once
// at the next sign-in after a reset link's use, against the real built Worker. Real accounts on the
// first sign-in server of each project, made through invitations; links issued and cancelled through
// the `accountResetLink` and `accountResetLinkCancel` routes as the administrator. Nothing here prints
// a secret, a password or a code: links are opened, never logged, and passwords are compared only by
// the server.

// Serial, as each server holds one installation; most tests run several deliberately slow hashes.
test.describe.configure({ mode: "serial", timeout: 150_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a reset tester's long first passphrase";
const NEW_PASSWORD = "a reset tester's long brand-new passphrase";
const RESET_LINK_PATTERN = /^https?:\/\/127\.0\.0\.1:\d+\/reset#[A-Za-z0-9_-]{43}$/;
const USE_PATH = "/api/v1/reset-links/use";
const READ_PATH = "/api/v1/reset-links/read";

const TITLE = "Reset your password · Site Survey Design";
const HEADING = "Set a new password";
/** Story 1.19, build 14: said before the link is used, under the introduction. */
const REVOKES_TOKENS = "Using it revokes the account's access tokens.";
const SUCCESS = "Your password was changed, every session of this account has ended and its access tokens were revoked. Sign in with your new password.";
const NO_ANSWER = "The password may have been changed. Try signing in with the new one; if it does not work, ask an administrator for a new link.";
const BUSY = "Site Survey Design is busy. Try again shortly.";
const WAIT = "Too many attempts. Wait 45 seconds before trying again.";
const REOPEN = "Open the reset link again to continue.";
const UNUSABLE_TITLE = "This reset link no longer works.";
const UNUSABLE_DETAIL = "It may have been used, or it expired. Ask an administrator for a new one.";
const CANCELLED_TITLE = "This reset link was cancelled and is no longer valid.";
const CANCELLED_DETAIL = "Ask an administrator for a new one.";
const CANNOT_CHECK = "We could not check this reset link. Check the connection and try again.";
const READING = "Checking the reset link…";
const UPDATING = "Site Survey Design is updating. Try this reset link again in a moment.";
const SHORT = "Use 12 to 128 characters.";
const IS_EMAIL = "The password must not be the same as your email.";
const MISMATCH = "The two passwords do not match.";
const ENDED_HEADING = "Your session has ended";
const THIRD_PASSWORD = "a reset tester's long third passphrase";
const PASSWORD_SERVER = "Use 12 to 128 characters, not the same as your email.";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "reset");
const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SIGN_IN_ADMIN.installationName}` });
const newPassword = (page) => page.getByLabel("New password", { exact: true });
const newPasswordAgain = (page) => page.getByLabel("New password again", { exact: true });
const setButton = (page) => page.getByRole("button", { name: "Set password" });
const notice = (page) => page.getByRole("status").filter({ hasText: "Your password was reset by" });
const leadFor = (email) => `${SIGN_IN_ADMIN.name} issued this link to reset the password of the account ${email} on ${SIGN_IN_ADMIN.installationName}.`;

/** The link's path and fragment on the test server's own https:// origin (as invitation.spec.mjs). */
function openable(link, origin) {
  const url = new URL(link);
  return `${origin}${url.pathname}${url.hash}`;
}

/**
 * As the administrator, from a separate request context: issues a reset link for the account with
 * `email` through `accountResetLink`. Answers `{ url, secret, linkId, accountId }`; `url` is the link
 * on the test server's https:// origin. Nothing of it is printed.
 */
async function issueResetLink(playwright, origin, email) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const signIn = await admin.post(`${origin}/api/v1/session/sign-in`, {
      headers: { origin, ...APP },
      data: { email: SIGN_IN_ADMIN.email, password: SIGN_IN_ADMIN.password },
    });
    expect(signIn.status(), "the administrator's sign-in through the API").toBe(200);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const users = await (await admin.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const target = users.accounts.find((account) => account.email === email);
    expect(target, "the account is listed in Users").toBeTruthy();
    const reply = await admin.post(`${origin}/api/v1/accounts/reset-link`, { headers: { origin, ...APP }, data: { accountId, userId: target.id } });
    expect(reply.status(), "issuing a reset link through the API").toBe(200);
    const { link, linkId } = await reply.json();
    expect(RESET_LINK_PATTERN.test(link), "the link has the reset page's shape").toBe(true);
    return { url: openable(link, origin), secret: new URL(link).hash.slice(1), linkId, accountId };
  } finally {
    await admin.dispose();
  }
}

/** As the administrator, cancels the reset link `linkId` through `accountResetLinkCancel`. */
async function cancelResetLink(playwright, origin, linkId) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await admin.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: SIGN_IN_ADMIN.email, password: SIGN_IN_ADMIN.password } });
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const reply = await admin.post(`${origin}/api/v1/accounts/reset-link/cancel`, { headers: { origin, ...APP }, data: { accountId, linkId } });
    expect(reply.status(), "cancelling the reset link through the API").toBe(200);
  } finally {
    await admin.dispose();
  }
}

/** Uses a reset link through `resetLinkUse` from a separate request context with no cookies. */
async function useThroughApi(playwright, origin, secret, password = NEW_PASSWORD) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}${USE_PATH}`, { headers: { origin, ...APP }, data: { secret, password } });
    expect(reply.status(), "using the reset link through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** A standard account made through an invitation (with `twoStep`, two-step verification on). */
function newAccount(playwright, server, testInfo, label, name, { twoStep = false } = {}) {
  return accountThroughApi(playwright, server.origin, { email: emailFor(label, testInfo), name, password: PASSWORD, twoStep, confirmPreviousStep: true });
}

/** Opens the reset link and waits for the form. */
async function openForm(page, url) {
  await page.goto(url);
  await expect(page.getByRole("heading", { name: HEADING })).toBeVisible();
}

/**
 * Story 1.19, build 14: the form says that using the link revokes the account's access tokens, once, in a
 * paragraph of its own directly after the introduction and before the form's fields.
 */
async function expectRevokesTokensOnForm(page) {
  await expect(page.getByTestId("reset-tokens")).toHaveText(REVOKES_TOKENS);
  await expect(page.getByTestId("reset-tokens")).toBeVisible();
  await expect(page.getByText(REVOKES_TOKENS)).toHaveCount(1);
  await expect(page.locator('[data-testid="reset-lead"] + p')).toHaveAttribute("data-testid", "reset-tokens");
  const before = await page.getByTestId("reset-tokens").evaluate((line) =>
    [...document.querySelectorAll("form, input")].map((part) => Boolean(line.compareDocumentPosition(part) & Node.DOCUMENT_POSITION_FOLLOWING)));
  expect(before.length, "the form and its fields are found").toBeGreaterThanOrEqual(3);
  expect(before.every(Boolean), "the line stands before the form and every field").toBe(true);
}

/** The line is on no other view of the page. */
async function expectNoRevokesTokens(page) {
  await expect(page.getByTestId("reset-tokens")).toHaveCount(0);
  await expect(page.getByText(REVOKES_TOKENS)).toHaveCount(0);
}

/**
 * Fills the password form on the sign-in page and sends it; answers the sign-in reply's body, so a
 * test can read the notice's date without printing anything.
 */
async function passwordStep(page, email, password) {
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-in");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  return (await reply).json();
}

/**
 * Story 1.11, spec 7 (D-6, D-14): a reset link's use while two-step verification is off offers set-up
 * at the next sign-in, and the offer comes before the notice. Checks the offer shows with no notice,
 * then presses Skip for now, which goes on to the page.
 */
async function skipOffer(page) {
  await expect(page.getByRole("heading", { name: "Protect your account" })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("heading", { name: "Protect your account" })).toHaveCount(0);
}

/** The notice's date as the page writes it: day, month name and year, en-GB, the browser's time zone. */
async function noticeDate(page, at) {
  const date = await page.evaluate((value) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value)), at);
  // Written out as wording.md says, independently of the call above: "5 December 2026".
  expect(date).toMatch(/^([1-9]|[12][0-9]|3[01]) (January|February|March|April|May|June|July|August|September|October|November|December) 20[0-9]{2}$/);
  return date;
}

function noticeText(date) {
  return `Your password was reset by ${SIGN_IN_ADMIN.name} on ${date}. If you did not ask for this, tell an administrator.`;
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Counts the requests the page sends to `path`. */
function countRequests(page, path) {
  const sent = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === path) sent.push(request.method()); });
  return sent;
}

test.beforeEach(async ({ page, request }, testInfo) => {
  await completeSetupThroughApi(request, servers(testInfo)[0]);
  await useOwnAddress(page, testInfo);
});

test("Open, Query (criterion 2): a link opened with a query shows the form with the lead naming issuer, email and installation, with no hash or query in the address bar and Referrer-Policy: no-referrer (axe on the form)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "open", "Olive Open");
  const link = await issueResetLink(playwright, server.origin, account.email);
  const withQuery = link.url.replace("/reset#", "/reset?x=1#");
  const response = await page.goto(withQuery);
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(page.getByRole("heading", { name: HEADING })).toBeVisible();
  await expect(page.getByText(leadFor(account.email))).toBeVisible();
  await expect(page.getByTestId("reset-lead")).toHaveText(leadFor(account.email));
  await expectRevokesTokensOnForm(page);
  const address = new URL(page.url());
  expect(address.pathname).toBe("/reset");
  // Compared without printing either: the fragment would be the link's secret.
  expect(address.hash === "", "no fragment in the address bar").toBe(true);
  expect(address.search === "", "no query in the address bar").toBe(true);
  expect(await page.title()).toBe(TITLE);
  // Story 1.4's live rule list, reused.
  await expect(page.getByRole("list", { name: "Password rules" })).toBeVisible();
  await expect(newPassword(page)).toHaveAttribute("autocomplete", "new-password");
  await expect(newPasswordAgain(page)).toHaveAttribute("autocomplete", "new-password");
  await expect(page.locator('input[name="username"]')).toHaveValue(account.email);
  // Both password fields are required for assistive technology; the form keeps its own checks
  // (pull request 23, review round 1).
  await expect(newPassword(page)).toHaveAttribute("required", "");
  await expect(newPasswordAgain(page)).toHaveAttribute("required", "");
  await expect(page.locator("form.invitation-form")).toHaveJSProperty("noValidate", true);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
});

test("Emailed link (story 1.17, D-9): a read with no issuer shows the form with the lead that names none (shared classes, axe)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  // No request makes an emailed link yet, so the read is answered here, for a secret no link has.
  const email = "emailed@reset.example";
  let answerRead;
  const held = new Promise((resolve) => { answerRead = resolve; });
  await page.route((url) => new URL(url).pathname === READ_PATH, async (route) => {
    await held;
    await route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ issuerName: null, installationName: SIGN_IN_ADMIN.installationName, email, name: "Emil Emailed" }),
    });
  });
  await openForm(page, `${server.origin}/reset#${"Q".repeat(43)}`);
  // While the link is being read, the page does not yet say what using it does (story 1.19, build 14).
  await expect(page.getByText(READING)).toBeVisible();
  await expectNoRevokesTokens(page);
  answerRead();
  await expect(page.getByTestId("reset-lead")).toHaveText(`This link sets a new password for the account ${email} on ${SIGN_IN_ADMIN.installationName}.`);
  await expect(page.getByText("issued this link")).toHaveCount(0);
  await expectRevokesTokensOnForm(page);
  await expect(newPassword(page)).toBeVisible();
  await expect(setButton(page)).toBeVisible();
  await expectSharedClasses(page);
  await expectAccessible(page);
});

test("Field checks, Set (supporting 5): a short password, one equal to the email and two that do not match each show the field's line and send nothing; a valid password shows the success line and Sign in; the old password then fails and the new one signs in (axe on success)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "set", "Seth Set");
  const link = await issueResetLink(playwright, server.origin, account.email);
  const uses = countRequests(page, USE_PATH);
  await openForm(page, link.url);

  // Empty, both required: the page's own line and focus, never the browser's bubble (pull request 23,
  // review round 1); the browser's check is never run on submit.
  await setButton(page).click();
  await expect(page.getByText(SHORT)).toBeVisible();
  await expect(newPassword(page)).toBeFocused();
  expect(await newPassword(page).evaluate((input) => input.validity.valueMissing), "the field is required").toBe(true);

  await newPassword(page).fill("too short");
  await newPasswordAgain(page).fill("too short");
  await setButton(page).click();
  await expect(page.getByText(SHORT)).toBeVisible();
  await expect(newPassword(page)).toBeFocused();

  await newPassword(page).fill(account.email);
  await newPasswordAgain(page).fill(account.email);
  await setButton(page).click();
  await expect(page.getByText(IS_EMAIL)).toBeVisible();

  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(`${NEW_PASSWORD} but different`);
  await setButton(page).click();
  await expect(page.getByText(MISMATCH)).toBeVisible();
  await expect(newPasswordAgain(page)).toBeFocused();
  expect(uses, "no request was sent for a field check").toEqual([]);

  await newPasswordAgain(page).fill(NEW_PASSWORD);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === USE_PATH);
  await setButton(page).click();
  expect((await reply).status()).toBe(200);
  await expect(page.getByText(SUCCESS)).toBeVisible();
  await expectNoRevokesTokens(page);
  const signInLink = page.getByRole("link", { name: "Sign in" });
  await expect(signInLink).toHaveAttribute("href", "/");
  await expectAccessible(page);

  const old = await signInWithPassword(playwright, server.origin, { email: account.email, password: PASSWORD }, { address: addressFor(testInfo) });
  expect(old.status, "the old password no longer signs in").toBe(401);
  expect(old.body?.error?.code).toBe("signin_failed");
  const fresh = await signInWithPassword(playwright, server.origin, { email: account.email, password: NEW_PASSWORD }, { address: addressFor(testInfo) });
  expect(fresh.status, "the new password signs in").toBe(200);
});

test("Too easy to guess (story 12.2): refused at New password with everything kept, announced also with the focus there; another password then works with the same link (axe)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  const account = await newAccount(playwright, server, testInfo, "easy", "Ezra Easy");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await openForm(page, link.url);
  await newPassword(page).fill("PASSWORDPASSWORD");
  await newPasswordAgain(page).fill("PASSWORDPASSWORD");
  const typed = [["New password", "PASSWORDPASSWORD"], ["New password again", "PASSWORDPASSWORD"]];
  await expectRefusedByEnter(page, { field: newPassword(page), path: USE_PATH, typed });
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  await newPassword(page).press("End");
  await newPassword(page).press("Backspace");
  await expect(page.getByText(TOO_EASY)).toHaveCount(0);
  await newPassword(page).fill("123456789012");
  await newPasswordAgain(page).fill("123456789012");
  const described = await watchDescriptionOnFocus(newPassword(page));
  await setButton(page).click();
  await expectTooEasyShown(page, newPassword(page), [["New password", "123456789012"], ["New password again", "123456789012"]]);
  expect(await described(), "the line is drawn when the focus arrives").toContain(TOO_EASY);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await setButton(page).click();
  await expect(page.getByTestId("reset-done")).toHaveText(SUCCESS);
  expect((await signInWithPassword(playwright, server.origin, { email: account.email, password: NEW_PASSWORD })).status).toBe(200);
});

test("After a use with no answer, a refused password settles nothing: a link that then no longer works says that the password may have been changed (story 12.2)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await useOwnAddress(page, testInfo);
  const account = await newAccount(playwright, server, testInfo, "easyafter", "Ada Easy");
  const link = await issueResetLink(playwright, server.origin, account.email);
  const sent = await answerInTurn(page, USE_PATH, [CONNECTION_LOST, null, refusalFor("reset_link_unusable")]);
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await setButton(page).click();
  await expect(page.getByRole("alert")).toHaveText(NO_ANSWER);
  await newPassword(page).fill("PASSWORDPASSWORD");
  await newPasswordAgain(page).fill("PASSWORDPASSWORD");
  await setButton(page).click();
  await expectTooEasyShown(page, newPassword(page), [["New password", "PASSWORDPASSWORD"], ["New password again", "PASSWORDPASSWORD"]]);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await setButton(page).click();
  await expect(page.getByRole("alert")).toContainText(NO_ANSWER);
  await expect(page.getByRole("link", { name: "Go to sign in" })).toBeVisible();
  await expect(page.getByText(UNUSABLE_TITLE)).toHaveCount(0);
  expect(sent.count()).toBe(3);
});

test("Notice (criterion 6): the next sign-in after the use shows the issuer's name and date once as a status with focus unchanged; Dismiss removes it; signing out and in again shows none (axe on the notice)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "notice", "Nina Notice");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await useThroughApi(playwright, server.origin, link.secret);

  await page.goto(`${server.origin}/`);
  const body = await passwordStep(page, account.email, NEW_PASSWORD);
  expect(typeof body.passwordReset?.at).toBe("string");
  await skipOffer(page);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  const shown = notice(page);
  await expect(shown).toContainText(noticeText(await noticeDate(page, body.passwordReset.at)));
  // The notice takes no focus.
  expect(await shown.evaluate((element) => element.contains(document.activeElement))).toBe(false);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: ".reset-notice" });
  await expectAccessible(page, ".reset-notice");
  await shown.getByRole("button", { name: "Dismiss" }).click();
  await expect(notice(page)).toHaveCount(0);
  // Its button gone, focus goes to the account menu's button, as after the pending-input notice.
  await expect(page.locator(".account-trigger")).toBeFocused();

  // Signing out and in again: the server answered the notice once, so none.
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  const again = await passwordStep(page, account.email, NEW_PASSWORD);
  expect(again.passwordReset).toBeUndefined();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(notice(page)).toHaveCount(0);
});

test("Notice gone on reload: a reload after the notice is shown shows none, and storage holds no handover entry and no issuer's name", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "reload", "Rhea Reload");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await useThroughApi(playwright, server.origin, link.secret);
  await page.goto(`${server.origin}/`);
  await passwordStep(page, account.email, NEW_PASSWORD);
  await skipOffer(page);
  await expect(notice(page)).toContainText("Your password was reset by");
  await expect(page.getByTestId("reset-notice")).toBeVisible();
  expect(await handover(page), "no handover entry").toBeNull();
  const stored = await page.evaluate(() => JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage }));
  expect(stored.includes(SIGN_IN_ADMIN.name), "the issuer's name is in no storage").toBe(false);
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(notice(page)).toHaveCount(0);
});

test("Notice, second step (criterion 6): for an account with two-step on, the notice shows after the code is accepted", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "code", "Cody Code", { twoStep: true });
  const link = await issueResetLink(playwright, server.origin, account.email);
  await useThroughApi(playwright, server.origin, link.secret);

  await page.goto(`${server.origin}/`);
  const first = await passwordStep(page, account.email, NEW_PASSWORD);
  expect(first.secondStep, "two-step stays on after the reset").toBe(true);
  await expect(page.getByRole("heading", { name: "Two-step verification" })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  const { code } = await nextCode(account.secret, account.step);
  await page.getByLabel("Code", { exact: true }).fill(code);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/second-step");
  await page.getByRole("button", { name: "Verify and sign in", exact: true }).click();
  const body = await (await reply).json();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(notice(page)).toContainText(noticeText(await noticeDate(page, body.passwordReset.at)));
});

test("Notice, recovery code: signing in with a recovery code after the use shows the notice", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "recovery", "Remy Recovery", { twoStep: true });
  const link = await issueResetLink(playwright, server.origin, account.email);
  await useThroughApi(playwright, server.origin, link.secret);

  await page.goto(`${server.origin}/`);
  await passwordStep(page, account.email, NEW_PASSWORD);
  await page.getByRole("button", { name: "Use a recovery code" }).click();
  await page.getByLabel("Recovery code", { exact: true }).fill(account.recoveryCodes[0]);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/second-step");
  await page.getByRole("button", { name: "Sign in with recovery code", exact: true }).click();
  const body = await (await reply).json();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(notice(page)).toContainText(noticeText(await noticeDate(page, body.passwordReset.at)));
});

test("Notice in place: a link used while another tab is signed in ends its session; signing in again from that tab's session-ended dialog shows the notice on the page the dialog returns to", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "inplace", "Ivo Inplace");
  await page.goto(`${server.origin}/`);
  await passwordStep(page, account.email, PASSWORD);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  // Something done in the app, so an ended session asks to sign in again in place (story 1.6, ruling 3).
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  const myAccount = page.getByRole("dialog", { name: "My account" });
  await expect(myAccount.getByLabel("Name", { exact: true })).toBeVisible();
  await myAccount.getByLabel("Name", { exact: true }).fill("A name typed and not yet saved");

  const link = await issueResetLink(playwright, server.origin, account.email);
  await setVisibility(page, "hidden");
  await useThroughApi(playwright, server.origin, link.secret);
  await setVisibility(page, "visible");
  const dialog = page.getByRole("dialog", { name: ENDED_HEADING });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(account.email);
  await dialog.getByLabel("Password").fill(NEW_PASSWORD);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-in");
  await dialog.getByRole("button", { name: "Sign in" }).click();
  const body = await (await reply).json();
  await expect(dialog).toHaveCount(0);
  await skipOffer(page);
  await expect(myAccount).toBeVisible();
  // Spec 7: the offer closed over My account, so focus goes back to My account's heading.
  await expect(myAccount.getByRole("heading", { name: "My account" })).toBeFocused();
  await expect(notice(page)).toContainText(noticeText(await noticeDate(page, body.passwordReset.at)));
});

const HANDOVER_KEY = "site-survey-design:sign-in-handover";
const handover = (page) => page.evaluate((key) => sessionStorage.getItem(key), HANDOVER_KEY);
const offerHeading = (page) => page.getByRole("heading", { name: "Protect your account" });
const isSignIn = (url) => new URL(url).pathname === "/api/v1/session/sign-in";
const isSessionRead = (url) => new URL(url).pathname === "/api/v1/session";

/** The server's sign-in reply, without `fields`. */
async function withoutReplyFields(page, fields) {
  await page.route(isSignIn, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const field of fields) delete body[field];
    await route.fulfill({ response, json: body });
  });
}

/** Resolves once what the page has been told so far is on screen: two frames, then a request of its own. */
const drawn = (page) => page.evaluate(async () => {
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await (await fetch("/api/v1/setup")).text();
});

test("Another account signs in from the session-ended dialog: after the reload it sees its offer, then its notice, and storage is empty (SCRUM-321)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await newAccount(playwright, server, testInfo, "first", "Fern First");
  const other = await newAccount(playwright, server, testInfo, "other", "Otto Other");
  const link = await issueResetLink(playwright, server.origin, other.email);
  await useThroughApi(playwright, server.origin, link.secret);
  await page.goto(`${server.origin}/`);
  await passwordStep(page, first.email, PASSWORD);
  await expect(page.getByTestId("account-name")).toHaveText(first.name);
  // Something done in the app, so an ended session asks to sign in again in place.
  await page.locator(".account-trigger").click();
  await setVisibility(page, "hidden");
  await page.context().clearCookies();
  await setVisibility(page, "visible");
  const dialog = page.getByRole("dialog", { name: ENDED_HEADING });
  await expect(dialog).toBeVisible();
  await page.evaluate(() => { window.__beforeReload = true; });
  await dialog.getByLabel("Email").fill(other.email);
  await dialog.getByLabel("Password").fill(NEW_PASSWORD);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-in");
  // The read after the sign-in fails, so the reload waits for Try again and the reply's body is read before it.
  await page.route(isSessionRead, (route) => route.fulfill({ status: 500, body: "" }), { times: 1 });
  await dialog.getByRole("button", { name: "Sign in" }).click();
  const { passwordReset } = await (await reply).json();
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(offerHeading(page)).toBeVisible();
  expect(await page.evaluate(() => window.__beforeReload), "the page was reloaded").toBeUndefined();
  expect(await handover(page), "nothing is left in storage").toBeNull();
  await skipOffer(page);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(notice(page)).toContainText(noticeText(await noticeDate(page, passwordReset.at)));
});

test("A handed-over notice arrives in a status region already on the page, so it is announced (SCRUM-321)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "announced", "Anne Announced");
  await page.goto(`${server.origin}/`);
  const { accountId } = await passwordStep(page, account.email, PASSWORD);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  // Notes content added to the region after the region itself; one mounted with its text adds nothing to it.
  await page.addInitScript(() => new MutationObserver((records) => {
    if (records.some((record) => record.target.classList?.contains("reset-notice-region") && record.addedNodes.length > 0)) window.__noticeAdded = true;
  }).observe(document, { childList: true, subtree: true }));
  await page.evaluate(([key, id]) => sessionStorage.setItem(key, JSON.stringify({ accountId: id, at: Date.now(), passwordReset: { by: "Ann Admin", at: "2026-12-05T10:00:00.000Z" } })), [HANDOVER_KEY, accountId]);
  await page.reload();
  await expect(notice(page)).toContainText("Your password was reset by Ann Admin");
  expect(await page.evaluate(() => window.__noticeAdded), "the text was added to the mounted region").toBe(true);
});

test("Another account found by the read: after a sign-in whose session read finds another account, that account is not shown the notice, which is dropped, and neither is it a handed-over entry of a third (SCRUM-321)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const shown = await newAccount(playwright, server, testInfo, "shown", "Shona Shown");
  const signing = await newAccount(playwright, server, testInfo, "signing", "Sid Signing");
  const link = await issueResetLink(playwright, server.origin, signing.email);
  await useThroughApi(playwright, server.origin, link.secret);
  const apiSignIn = async (email, password) => {
    const reply = await page.request.post(`${server.origin}/api/v1/session/sign-in`, { headers: { origin: server.origin, ...APP }, data: { email, password } });
    expect(reply.status()).toBe(200);
  };
  // The notice without the offer, so it is drawn in the same render as the account.
  await withoutReplyFields(page, ["offerTwoStep"]);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  // Before the read after the sign-in goes out, the browser's cookie becomes another account's.
  await page.route(isSessionRead, async (route) => {
    await apiSignIn(shown.email, PASSWORD);
    await route.fulfill({ response: await page.request.get(`${server.origin}/api/v1/session`, { headers: APP }) });
  }, { times: 1 });
  expect((await passwordStep(page, signing.email, NEW_PASSWORD)).passwordReset).toBeTruthy();
  await expect(page.getByTestId("account-name")).toHaveText(shown.name);
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  // Dropped, not waiting: the session turning out to be the signed-in account's again shows none either.
  await apiSignIn(signing.email, NEW_PASSWORD);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect(page.getByTestId("account-name")).toHaveText(signing.name);
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);

  await page.evaluate((key) => sessionStorage.setItem(key, JSON.stringify({ accountId: "another-account", at: Date.now(), passwordReset: { by: "Ann Admin", at: "2026-12-05T10:00:00.000Z" } })), HANDOVER_KEY);
  await page.reload();
  await expect(page.getByTestId("account-name")).toHaveText(signing.name);
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  expect(await handover(page), "the load removed the entry").toBeNull();
  await expect(notice(page)).toHaveCount(0);
});

test("A sign-in answering after the page already shows another account shows that account neither the notice nor the offer (SCRUM-321)", async ({ page, context, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const shown = await newAccount(playwright, server, testInfo, "early", "Erin Early");
  const late = await newAccount(playwright, server, testInfo, "late", "Lars Late");
  const notified = await newAccount(playwright, server, testInfo, "latenotice", "Nola Notified");
  for (const account of [late, notified]) {
    const link = await issueResetLink(playwright, server.origin, account.email);
    await useThroughApi(playwright, server.origin, link.secret);
  }
  const other = await context.newPage();
  const offerReads = countRequests(page, "/api/v1/account/two-step");
  // The offer, then (without it) the notice alone, which is drawn with no read of its own.
  // For the second, the read after the late sign-in fails first, so the page leaves the first account for "cannot be
  // checked" holding what is not its own.
  for (const { account, without, fails } of [{ account: late, without: [] }, { account: notified, without: ["offerTwoStep"], fails: true }]) {
    await context.clearCookies();
    await page.goto(`${server.origin}/`);
    await expect(signInHeading(page)).toBeVisible();
    await other.goto(`${server.origin}/`);
    await expect(signInHeading(other)).toBeVisible();
    let held;
    await page.route(isSignIn, (route) => { held = route; }, { times: 1 });
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect.poll(() => Boolean(held), "the sign-in is out").toBe(true);
    await passwordStep(other, shown.email, PASSWORD);
    await expect(page.getByTestId("account-name")).toHaveText(shown.name);
    await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
    // The late sign-in answers; the read after it is held, so the page still shows the first account.
    let read;
    await page.route(isSessionRead, (route) => { read ??= route; });
    const response = await held.fetch();
    const body = await response.json();
    for (const field of without) delete body[field];
    await held.fulfill({ response, json: body });
    await expect.poll(() => Boolean(read), "the read after the late sign-in is out").toBe(true);
    await drawn(page);
    // Counted once, not waited for: the held read gives up after a few seconds, which would take a notice away.
    expect([await offerHeading(page).count(), await notice(page).count()], "no offer and no notice").toEqual([0, 0]);
    await expect(page.getByTestId("account-name")).toHaveText(shown.name);
    expect(offerReads, "no two-step state is read for the offer").toEqual([]);
    // Its own account, once found, is shown them.
    if (fails) await read.fulfill({ status: 500, body: "" });
    else await read.continue();
    await page.unroute(isSessionRead);
    if (fails) await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByTestId("account-name")).toHaveText(account.name);
    if (without.length === 0) await skipOffer(page);
    await expect(notice(page)).toContainText("Your password was reset by");
    offerReads.length = 0;
  }
});

test("A sign-in reply that names no account completes the sign-in and shows neither the notice nor the offer (SCRUM-321)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const offered = await newAccount(playwright, server, testInfo, "unnamed", "Una Unnamed");
  const notified = await newAccount(playwright, server, testInfo, "unnamednotice", "Ned Unnamed");
  for (const account of [offered, notified]) {
    const link = await issueResetLink(playwright, server.origin, account.email);
    await useThroughApi(playwright, server.origin, link.secret);
  }
  const offerReads = countRequests(page, "/api/v1/account/two-step");
  for (const { account, without } of [{ account: offered, without: ["accountId"] }, { account: notified, without: ["accountId", "offerTwoStep"] }]) {
    await page.context().clearCookies();
    await page.unroute(isSignIn);
    await withoutReplyFields(page, without);
    await page.goto(`${server.origin}/`);
    const body = await passwordStep(page, account.email, NEW_PASSWORD);
    expect(body.passwordReset, "the reply carried the notice").toBeTruthy();
    expect(body.accountId).toBeUndefined();
    await expect(page.getByTestId("account-name")).toHaveText(account.name);
    await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
    await drawn(page);
    await expect(offerHeading(page)).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0);
    expect(offerReads, "no two-step state is read for the offer").toEqual([]);
  }
});

test("A handed-over entry is dropped by a reload that finds the session signed out: no later sign-in or session shows it (SCRUM-321)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const owner = await newAccount(playwright, server, testInfo, "owner", "Orla Owner");
  const someone = await newAccount(playwright, server, testInfo, "someone", "Sam Someone");
  const signIn = (email) => page.request.post(`${server.origin}/api/v1/session/sign-in`, { headers: { origin: server.origin, ...APP }, data: { email, password: PASSWORD } });
  expect((await signIn(owner.email)).status()).toBe(200);
  const { accountId } = await (await page.request.get(`${server.origin}/api/v1/session`, { headers: APP })).json();
  const reloadSignedOut = async () => {
    await page.context().clearCookies();
    await page.goto(`${server.origin}/`);
    await expect(signInHeading(page)).toBeVisible();
    await page.evaluate(([key, id]) => sessionStorage.setItem(key, JSON.stringify({ accountId: id, at: Date.now(), passwordReset: { by: "Ann Admin", at: "2026-12-05T10:00:00.000Z" }, offerTwoStep: true })), [HANDOVER_KEY, accountId]);
    await page.reload();
    await expect(signInHeading(page)).toBeVisible();
    expect(await handover(page), "the load removed the entry").toBeNull();
  };
  const offerReads = countRequests(page, "/api/v1/account/two-step");
  const shows = async (account) => {
    await expect(page.getByTestId("account-name")).toHaveText(account.name);
    await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
    await drawn(page);
    await expect(offerHeading(page)).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0);
    expect(offerReads, "no two-step state is read for the offer").toEqual([]);
  };

  await reloadSignedOut();
  await passwordStep(page, someone.email, PASSWORD);
  await shows(someone);
  // The entry's own account, arriving without a sign-in on this page.
  await reloadSignedOut();
  expect((await signIn(owner.email)).status()).toBe(200);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await shows(owner);
});

test("A session-changed message between the sign-in and its read drops neither the offer nor the notice (SCRUM-321)", async ({ page, context, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "message", "Mel Message");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await useThroughApi(playwright, server.origin, link.secret);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  const other = await context.newPage();
  await other.goto(`${server.origin}/`);
  await expect(signInHeading(other)).toBeVisible();
  const held = [];
  await page.route((url) => new URL(url).pathname === "/api/v1/session", (route) => { held.push(route); });
  await passwordStep(page, account.email, NEW_PASSWORD);
  await expect.poll(() => held.length, "the read after the sign-in is out").toBe(1);
  await other.evaluate(() => {
    const channel = new BroadcastChannel("site-survey-design-session");
    channel.postMessage({ kind: "session-changed" });
    channel.close();
  });
  await expect.poll(() => held.length, "the message's read is out").toBe(2);
  // The message's read is answered first, so it is the one that finds the account signed in.
  await held[1].continue();
  await expect(offerHeading(page)).toBeVisible();
  await held[0].continue();
  await skipOffer(page);
  await expect(notice(page)).toContainText("Your password was reset by");
});

test("Used (supporting 14): a link opened again after its use shows reset_link_unusable's heading and text (axe on the refused view)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "used", "Uma Used");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await useThroughApi(playwright, server.origin, link.secret);
  await page.goto(link.url);
  await expect(page.getByRole("heading", { name: UNUSABLE_TITLE })).toBeVisible();
  await expect(page.getByText(UNUSABLE_DETAIL)).toBeVisible();
  await expect(newPassword(page)).toHaveCount(0);
  await expectNoRevokesTokens(page);
  expect(new URL(page.url()).hash === "", "no fragment in the address bar").toBe(true);
  await expectAccessible(page);
});

test("Cancelled (supporting 16): a link cancelled through the route shows reset_link_cancelled's heading and text (axe)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "cancelled", "Cass Cancelled");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await cancelResetLink(playwright, server.origin, link.linkId);
  await page.goto(link.url);
  await expect(page.getByRole("heading", { name: CANCELLED_TITLE })).toBeVisible();
  await expect(page.getByText(CANCELLED_DETAIL, { exact: true })).toBeVisible();
  await expect(newPassword(page)).toHaveCount(0);
  await expectNoRevokesTokens(page);
  await expectAccessible(page);
});

test("No secret: /reset opened without a fragment shows the reopen line and reads nothing", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  const reads = countRequests(page, READ_PATH);
  await page.goto(`${server.origin}/reset`);
  await expect(page.getByRole("heading", { name: REOPEN })).toBeVisible();
  await expectNoRevokesTokens(page);
  expect(await page.title()).toBe(TITLE);
  expect(reads).toEqual([]);
});

test("Cannot check, updating: a read that fails says the link could not be checked and Try again reads again; a read answered updating says so, and one over the limit how long to wait (axe)", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  let answer = { status: 500, body: "" };
  await page.route((url) => new URL(url).pathname === READ_PATH, (route) => route.fulfill(answer));
  // A well-formed secret of the test's own that no link has: the read is answered by the route above.
  await page.goto(`${server.origin}/reset#${"Q".repeat(43)}`);
  await expect(page.getByRole("heading", { name: "Reset link" })).toBeVisible();
  await expect(page.getByText(CANNOT_CHECK)).toBeVisible();
  await expectNoRevokesTokens(page);
  answer = { status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "updating", message: "x" } }) };
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(UPDATING)).toBeVisible();
  await expectNoRevokesTokens(page);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  // SCRUM-322: too many looks at links from this address.
  answer = refusalFor("signin_wait", { retryAfterSeconds: 45 });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(WAIT)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reset link" })).toBeFocused();
  await expectAccessible(page);
});

test("No answer: when the use request is aborted the page shows the no-answer line and the form stays", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "noanswer", "Nell Noanswer");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await page.route((url) => new URL(url).pathname === USE_PATH, (route) => route.abort("connectionreset"));
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await setButton(page).click();
  await expect(page.getByRole("alert")).toHaveText(NO_ANSWER);
  await expect(newPassword(page)).toBeVisible();
  await expect(setButton(page)).toBeVisible();
});

test("May have been changed: a use that was made and answered so says it; the used link sent again says it still, with a way to sign in; the new password signs in (story 12.1, E01-REQ-12)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "maybe", "Mona Maybe");
  const link = await issueResetLink(playwright, server.origin, account.email);
  // The use is made on the server and its reply is lost there: the page is told what the server then answers.
  const sent = await answerInTurn(page, USE_PATH, [async (route) => {
    await useThroughApi(playwright, server.origin, link.secret);
    return route.fulfill(refusalFor("may_have_been_saved"));
  }]);
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await setButton(page).click();
  const alert = page.getByRole("alert");
  await expect(alert).toHaveText(NO_ANSWER);
  await expect(alert).toBeFocused();
  await expect(newPassword(page)).toBeVisible();
  await expectNoneSentByItself(page, sent, 1);
  // Sent again: the server itself now answers that the link was used.
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === USE_PATH);
  await setButton(page).click();
  expect((await (await answered).json()).error.code).toBe("reset_link_unusable");
  await expect(alert).toContainText(NO_ANSWER);
  await expect(alert).toBeFocused();
  await expect(page.getByText(UNUSABLE_TITLE)).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 2);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);
  await alert.getByRole("link", { name: "Go to sign in", exact: true }).click();
  await passwordStep(page, account.email, NEW_PASSWORD);
  await skipOffer(page);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
});

test("After a use that was not settled: updating, busy and a wait leave it so, and a cancelled link is still told as cancelled (story 12.1, E01-REQ-12)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "maybecancelled", "Cass Maybecancelled");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await answerInTurn(page, USE_PATH, [CONNECTION_LOST, refusalFor("updating"), refusalFor("signin_busy"), refusalFor("signin_wait", { retryAfterSeconds: 45 }), refusalFor("reset_link_unusable"), refusalFor("reset_link_cancelled")]);
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  for (const line of [NO_ANSWER, UPDATING, BUSY, WAIT]) {
    await setButton(page).click();
    await expect(page.getByRole("alert")).toHaveText(line);
  }
  await setButton(page).click();
  await expect(page.getByRole("alert")).toContainText(NO_ANSWER);
  await setButton(page).click();
  await expect(page.getByRole("heading", { name: CANCELLED_TITLE })).toBeFocused();
});

test("After uses that were settled (updating, busy, a wait, a refused password), a link that no longer works says so: nothing may have been changed (story 12.1, E01-REQ-12)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "settled", "Seth Settled");
  const link = await issueResetLink(playwright, server.origin, account.email);
  const sent = await answerInTurn(page, USE_PATH, [
    refusalFor("updating"), refusalFor("signin_busy"), refusalFor("signin_wait", { retryAfterSeconds: 45 }), refusalFor("invalid_input", { field: "password" }), refusalFor("reset_link_unusable"),
  ]);
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  for (let asked = 1; asked <= 5; asked += 1) {
    await page.getByRole("button", { name: /^(Set password|Setting…)$/ }).click();
    await expect.poll(sent.count).toBe(asked);
    if (asked < 5) await expect(setButton(page)).not.toHaveAttribute("aria-disabled", /.*/);
  }
  await expect(page.getByRole("heading", { name: UNUSABLE_TITLE })).toBeFocused();
  await expect(page.getByText(NO_ANSWER)).toHaveCount(0);
});

test("Busy: a use answered signin_busy shows the busy text by the form and the form stays", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "busy", "Bea Busy");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await page.route((url) => new URL(url).pathname === USE_PATH, (route) => route.fulfill({
    status: 503, contentType: "application/json", headers: { "retry-after": "5" },
    body: JSON.stringify({ error: { code: "signin_busy", message: BUSY } }),
  }));
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await setButton(page).click();
  await expect(page.getByRole("alert")).toHaveText(BUSY);
  // Compared in the page, so a failure prints no password.
  expect(await newPassword(page).evaluate((element, typed) => element.value === typed, NEW_PASSWORD), "the typed password is kept").toBe(true);
  await expect(setButton(page)).toBeVisible();
});

test("Held password: while Set password is sending, both password fields are read-only and keep focus, and typing changes nothing; editable again once the reply is in (pull request 25, review round 1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "held", "Hal Held");
  const link = await issueResetLink(playwright, server.origin, account.email);
  let releaseUse;
  const useHeld = new Promise((resolve) => { releaseUse = resolve; });
  const sent = [];
  await page.route((url) => new URL(url).pathname === USE_PATH, async (route) => {
    sent.push(route.request().postDataJSON());
    await useHeld;
    await route.fulfill({ status: 503, contentType: "application/json", headers: { "retry-after": "5" }, body: JSON.stringify({ error: { code: "signin_busy", message: BUSY } }) });
  });
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).press("Enter");
  await expect(page.getByRole("button", { name: "Setting…" })).toHaveAttribute("aria-disabled", "true");
  await expect(newPassword(page)).toHaveAttribute("readonly", "");
  await expect(newPasswordAgain(page)).toHaveAttribute("readonly", "");
  await expect(newPasswordAgain(page)).toBeFocused();
  await page.keyboard.type("more");
  // Typed only: in WebKit, Backspace in a read-only field goes back in history.
  await newPassword(page).focus();
  await page.keyboard.type("more");
  // Compared in the page, so a failure prints no password.
  expect(await newPassword(page).evaluate((element, typed) => element.value === typed, NEW_PASSWORD), "the first field is unchanged").toBe(true);
  expect(await newPasswordAgain(page).evaluate((element, typed) => element.value === typed, NEW_PASSWORD), "the second field is unchanged").toBe(true);
  releaseUse();
  await expect(page.getByRole("alert")).toHaveText(BUSY);
  await expect(newPassword(page)).not.toHaveAttribute("readonly");
  await expect(newPasswordAgain(page)).not.toHaveAttribute("readonly");
  expect(sent.length, "one use").toBe(1);
  expect(sent[0].password === NEW_PASSWORD, "the password sent is the one typed").toBe(true);
});

test("Notice once across tabs: a notice left showing is dropped when the session leaves signed in, by a sign-out or by a link's use, so a sign-in picked up from another tab shows none", async ({ page, context, playwright }, testInfo) => {
  test.setTimeout(240_000);
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "tabs", "Tess Tabs");
  const headers = { origin: server.origin, ...APP };
  // Another tab of the same browser: `context.request` shares the page's cookies.
  async function signInElsewhere(password) {
    const reply = await context.request.post(`${server.origin}/api/v1/session/sign-in`, { headers, data: { email: account.email, password } });
    expect(reply.status(), "the other tab's sign-in").toBe(200);
  }

  const first = await issueResetLink(playwright, server.origin, account.email);
  await useThroughApi(playwright, server.origin, first.secret);
  await page.goto(`${server.origin}/`);
  await passwordStep(page, account.email, NEW_PASSWORD);
  await skipOffer(page);
  await expect(notice(page)).toContainText("Your password was reset by");
  // A deliberate sign-out, the notice not dismissed; the same account signs in in another tab.
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await signInElsewhere(NEW_PASSWORD);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(notice(page)).toHaveCount(0);

  // A second link: its notice shows; a third link's use ends the session under the page.
  const second = await issueResetLink(playwright, server.origin, account.email);
  await useThroughApi(playwright, server.origin, second.secret, PASSWORD);
  await page.goto(`${server.origin}/`);
  await passwordStep(page, account.email, PASSWORD);
  await skipOffer(page);
  await expect(notice(page)).toContainText("Your password was reset by");
  const third = await issueResetLink(playwright, server.origin, account.email);
  await setVisibility(page, "hidden");
  await useThroughApi(playwright, server.origin, third.secret, THIRD_PASSWORD);
  await setVisibility(page, "visible");
  await expect(signInHeading(page)).toBeVisible();
  // The other tab's sign-in takes the third link's notice; this tab, picking the session up, shows none.
  await signInElsewhere(THIRD_PASSWORD);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(notice(page)).toHaveCount(0);
});

test("No reload at /reset: another account signing in in another tab while the form is filled in neither reloads the page nor loses what was typed", async ({ page, context, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "stay", "Stan Stay");
  const link = await issueResetLink(playwright, server.origin, account.email);
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await page.evaluate(() => { window.__notReloaded = true; });
  await setVisibility(page, "hidden");
  const reply = await context.request.post(`${server.origin}/api/v1/session/sign-in`, {
    headers: { origin: server.origin, ...APP },
    data: { email: SIGN_IN_ADMIN.email, password: SIGN_IN_ADMIN.password },
  });
  expect(reply.status(), "another account's sign-in in another tab").toBe(200);
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
  await setVisibility(page, "visible");
  await read;
  // Give a reload, were one coming, the time to start.
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__notReloaded === true), "the page did not reload").toBe(true);
  await expect(page.getByRole("heading", { name: HEADING })).toBeVisible();
  const kept = await page.evaluate((typed) => [...document.querySelectorAll('input[type="password"]')].every((input) => input.value === typed), NEW_PASSWORD);
  expect(kept, "both typed passwords are kept").toBe(true);
});

test("Signed in at /reset: a browser signed in as another account opens a reset link, and the page sends no page-open use ping (whole-story review, finding 19)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "noping", "Noa Noping");
  const link = await issueResetLink(playwright, server.origin, account.email);
  const reply = await page.request.post(`${server.origin}/api/v1/session/sign-in`, {
    headers: { origin: server.origin, ...APP },
    data: { email: SIGN_IN_ADMIN.email, password: SIGN_IN_ADMIN.password },
  });
  expect(reply.status(), "the browser is signed in as the administrator").toBe(200);
  const pings = countRequests(page, "/api/v1/session/use");
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session");
  await openForm(page, link.url);
  await read;
  // A ping, were one coming, follows the session read at once: give it the time to start.
  await page.waitForTimeout(1000);
  expect(pings, "no page-open use ping at /reset").toEqual([]);
});

test("A malformed fragment says the link no longer works without asking the server", async ({ page }, testInfo) => {
  const [server] = servers(testInfo);
  const reads = countRequests(page, READ_PATH);
  await page.goto(`${server.origin}/reset#not-a-secret`);
  await expect(page.getByRole("heading", { name: UNUSABLE_TITLE })).toBeVisible();
  await expect(page.getByText(UNUSABLE_DETAIL)).toBeVisible();
  expect(new URL(page.url()).hash === "", "no fragment in the address bar").toBe(true);
  expect(reads).toEqual([]);
});

test("Use answered updating, a refused password, then a cancelled link: the updating line by the form, the server's password line on the field, then the cancelled view", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "replies", "Rory Replies");
  const link = await issueResetLink(playwright, server.origin, account.email);
  const replies = [
    { status: 503, code: "updating" },
    { status: 400, code: "invalid_input", field: "password" },
    { status: 410, code: "reset_link_cancelled" },
  ];
  await page.route((url) => new URL(url).pathname === USE_PATH, (route) => {
    const { status, code, field } = replies.shift();
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: { code, message: "x", ...(field ? { field } : {}) } }) });
  });
  await openForm(page, link.url);
  await newPassword(page).fill(NEW_PASSWORD);
  await newPasswordAgain(page).fill(NEW_PASSWORD);
  await setButton(page).click();
  await expect(page.getByRole("alert")).toHaveText(UPDATING);
  await expect(page.getByRole("alert")).toBeFocused();
  // What the field is described by at the moment it takes focus: its error must already be drawn,
  // so a screen reader announces it with the field (whole-story review, finding 7).
  await page.evaluate(() => {
    window.__describedOnFocus = null;
    document.addEventListener("focusin", (event) => {
      const field = event.target;
      if (!(field instanceof HTMLInputElement) || field.autocomplete !== "new-password" || window.__describedOnFocus !== null) return;
      const ids = (field.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
      window.__describedOnFocus = ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    });
  });
  await setButton(page).click();
  await expect(page.getByText(PASSWORD_SERVER)).toBeVisible();
  await expect(newPassword(page)).toBeFocused();
  expect(await page.evaluate(() => window.__describedOnFocus), "the field's error is drawn when focus arrives").toContain(PASSWORD_SERVER);
  await setButton(page).click();
  await expect(page.getByRole("heading", { name: CANCELLED_TITLE })).toBeVisible();
  await expect(page.getByRole("heading", { name: CANCELLED_TITLE })).toBeFocused();
  await expect(newPassword(page)).toHaveCount(0);
});

// Story 1.17, spec 8 (D-22): a refused link's page (used, cancelled) gains a text link to the sign-in page, not a button.
test("Refused pages (D-22): a used and a cancelled link each show a plain text link 'Go to sign in' to /, which opens the sign-in page", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const used = await newAccount(playwright, server, testInfo, "refusedused", "Rhea Refusedused");
  const usedLink = await issueResetLink(playwright, server.origin, used.email);
  await useThroughApi(playwright, server.origin, usedLink.secret);
  const cancelled = await newAccount(playwright, server, testInfo, "refusedcancelled", "Cora Refusedcancelled");
  const cancelledLink = await issueResetLink(playwright, server.origin, cancelled.email);
  await cancelResetLink(playwright, server.origin, cancelledLink.linkId);
  for (const [link, title] of [[usedLink, UNUSABLE_TITLE], [cancelledLink, CANCELLED_TITLE]]) {
    await page.goto(link.url);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    const goToSignIn = page.getByRole("link", { name: "Go to sign in", exact: true });
    await expect(goToSignIn).toHaveAttribute("href", "/");
    await expect(goToSignIn).toHaveJSProperty("tagName", "A");
    await expect(goToSignIn).toHaveClass(/\bui-focus-ring\b/);
    await expect(page.getByRole("button", { name: "Go to sign in" })).toHaveCount(0);
    await expectAccessible(page);
    await goToSignIn.click();
    await expect(signInHeading(page)).toBeVisible();
  }
});
