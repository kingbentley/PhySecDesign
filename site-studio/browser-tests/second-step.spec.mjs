import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import {
  SIGN_IN_ADMIN,
  accountThroughApi,
  completeSetupThroughApi,
  emailFor as emailWith,
  expectAccessible,
  focusedOnAppear,
  nextCode,
  watchFocusOnAppear,
  wrongCode,
} from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { countHandledReplies } from "./handled-replies.mjs";
import { answerInTurn, expectNoneSentByItself, refusalFor } from "./answer-in-turn.mjs";

// The sign-in page's second step (story 1.5, spec 8; CAP-2's recovery-code sign-in, CAP-3, CAP-4,
// CAP-13, CAP-14; D-3, D-13) against the real built Worker, which has a per-run test deployment key
// (finding 17). The tests use the first sign-in server of each project, set up with signin.spec.mjs's
// administrator, never the baseURL server. Each account is made, and two-step verification turned
// on, from separate request contexts, so the browser signs in through the page. Each email is used
// by no other spec and is distinct per project. Codes are computed by the tests' own RFC 6238 helper
// and never printed. Each test opens one address.
//
// Each test's page sends its own `CF-Connecting-IP` (`addressFor`), distinct per test and per
// repeat. Without one, the local runtime (Miniflare) sets the header to the client's own address,
// 127.0.0.1, so every browser test's failures would share one known address and its 20-failure
// limit (CA-05): the second steps these tests leave unfinished pushed a later file's tests on the
// same server over it (the build session's full run, 2026-11-23).

// Serial, as each server holds one installation. Each sign-in runs a deliberately slow scrypt hash.
test.describe.configure({ mode: "serial", timeout: 120_000 });

const PASSWORD = "a second-step tester's long passphrase";
const SECOND_STEP_PATH = "/api/v1/session/second-step";
// The header the app's own page adds (standing rule 13).
const APP = { "x-site-survey-design": "1" };
const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;
const PENDING_COOKIE = /^__Host-ssd-p-[0-9a-f]{32}$/;
const HEADING = "Two-step verification";
const CODE_LEAD = `Open your authenticator app and enter the 6-digit code for ${SIGN_IN_ADMIN.installationName}.`;
const RECOVERY_LEAD = "Enter one of the recovery codes you saved when you turned on two-step verification. Each code works once.";
const CODE_WRONG = "That code does not match or was already used. Wait for the next code in your authenticator app and try again.";
const RECOVERY_WRONG = "That recovery code does not match, or it has already been used.";
const EXPIRED = "This sign-in has expired. Sign in again with your email and password.";
const MISMATCH =
  "Two-step verification cannot be checked on this installation: its deployment key does not match the one its secrets were saved with. Ask an administrator to deploy it again with the original key.";
const RECOVERY_LINE = "You can still sign in with a recovery code.";
const CODE_FIELD_MESSAGE = "Enter the 6 digits from your authenticator app.";
const RECOVERY_FIELD_MESSAGE = "Enter a recovery code: 16 letters and digits.";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailWith(label, testInfo, "secondstep");

const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SIGN_IN_ADMIN.installationName}` });
const secondHeading = (page) => page.getByRole("heading", { name: HEADING });
const codeField = (page) => page.getByLabel("Code", { exact: true });
const recoveryField = (page) => page.getByLabel("Recovery code", { exact: true });
const passwordField = (page) => page.getByLabel("Password", { exact: true });

async function cookiesNamed(context, pattern) {
  return (await context.cookies()).filter((cookie) => pattern.test(cookie.name));
}

/** Checks that `actual` equals `expected` without printing either on failure. */
function expectSecretEqual(actual, expected, what) {
  expect(String(actual) === String(expected), what).toBe(true);
}

/**
 * Fills the password form on the page and signs in; with `watchHeading`, also records whether the
 * second step's heading has focus as it appears (it shows after the sign-in reply).
 */
async function passwordStep(page, account, { watchHeading = false } = {}) {
  await page.getByLabel("Email").fill(account.email);
  await passwordField(page).fill(account.password);
  if (watchHeading) await watchFocusOnAppear(page, "heading", HEADING);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-in");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await reply;
}

/** Opens the sign-in page once and completes the password step, ending on the second step. */
async function openSecondStep(page, origin, account, options) {
  await page.goto(`${origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await passwordStep(page, account, options);
  await expect(secondHeading(page)).toBeVisible();
}

/** Submits the shown second-step form and waits for its reply; answers the reply's status. */
async function submitAndWait(page, button) {
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === SECOND_STEP_PATH);
  await page.getByRole("button", { name: button, exact: true }).click();
  return (await reply).status();
}

/** Records every request to the second-step route, for the "no request" rows. */
function countSecondStepRequests(page) {
  const sent = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === SECOND_STEP_PATH) sent.push(request.method());
  });
  return sent;
}

/** The second step's targets are 44 px tall (standing rule 5). */
async function expectTarget(locator) {
  const box = await locator.boundingBox();
  expect(box.height, "target height").toBeGreaterThanOrEqual(44);
}

/** A private address of the test's own, from its line in this file and its repeat index. */
const addressFor = (testInfo) => `10.${testInfo.repeatEachIndex % 256}.${testInfo.line >> 8}.${testInfo.line & 255}`;

test.beforeEach(async ({ page, request }, testInfo) => {
  await completeSetupThroughApi(request, servers(testInfo)[0]);
  await page.setExtraHTTPHeaders({ "CF-Connecting-IP": addressFor(testInfo) });
});

test("Password, two-step on, Code, Phone attributes, axe (code mode): the right password shows the second step with no session, and a current code typed with a space opens the app", async ({ page, context, playwright }, testInfo) => {
  test.setTimeout(150_000);
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("code", testInfo), name: "Cora Code", password: PASSWORD });
  await openSecondStep(page, server.origin, account, { watchHeading: true });
  expect(await focusedOnAppear(page, HEADING), "the second step's heading has focus as it appears").toBe(true);
  await expect(secondHeading(page)).toBeFocused();
  await expect(page.getByText(CODE_LEAD)).toBeVisible();
  // No account menu, no session and no marker: only the pending cookie (criterion 3).
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  expect(await cookiesNamed(context, PENDING_COOKIE)).toHaveLength(1);
  // The password is gone from the page: no password field, and nothing on the page holds it.
  await expect(passwordField(page)).toHaveCount(0);
  expect(await page.evaluate((typed) => [...document.querySelectorAll("input")].some((input) => input.value === typed), PASSWORD)).toBe(false);

  // Phone attributes (CAP-13, criterion 27's automated part), asserted in both projects.
  const field = codeField(page);
  await expect(field).toHaveAttribute("type", "text");
  await expect(field).toHaveAttribute("inputmode", "numeric");
  await expect(field).toHaveAttribute("autocomplete", "one-time-code");
  await expect(field).toHaveAttribute("pattern", "[0-9]*");
  await expect(field).toHaveAttribute("maxlength", "12");
  await expect(field).toHaveCSS("font-size", "16px");
  await expect(field).toHaveAccessibleDescription("6 digits. Spaces are ignored.");
  expect(await field.evaluate((element) => element.form.noValidate)).toBe(true);
  for (const name of ["Verify and sign in", "Use a recovery code", "Back to sign in"]) await expectTarget(page.getByRole("button", { name, exact: true }));
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page);

  // The set-up confirmed a code at `account.step`; a code is accepted only for a later step (D-6).
  const { code } = await nextCode(account.secret, account.step);
  await field.fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  const sending = page.waitForResponse((response) => new URL(response.url()).pathname === SECOND_STEP_PATH);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  expect((await sending).status()).toBe(200);
  // The code goes with the name of its password step (SCRUM-293), so another tab's pending sign-in is not taken.
  expect((await sending).request().postDataJSON().run).toMatch(/^[0-9a-f]{32}$/);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toHaveLength(1);
  expect(await cookiesNamed(context, PENDING_COOKIE)).toEqual([]);
});

test("Second step that may have been completed: back to the email and password with the line asking to sign in again, nothing about the code, and no session (story 12.1, E01-REQ-10)", async ({ page, context, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("maybe", testInfo), name: "Mae Maybe", password: PASSWORD });
  const sent = await answerInTurn(page, SECOND_STEP_PATH, [refusalFor("may_have_been_saved")]);
  await openSecondStep(page, server.origin, account);
  const line = "The server was updating. Sign in again.";
  await watchFocusOnAppear(page, "alert", line);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText(line);
  expect(await focusedOnAppear(page, line), "the alert has focus as its message appears").toBe(true);
  await expect(signInHeading(page)).toBeVisible();
  await expect(secondHeading(page)).toHaveCount(0);
  await expect(page.getByLabel("Email")).toHaveValue(account.email);
  await expect(passwordField(page)).toHaveValue("");
  for (const wrong of [CODE_WRONG, RECOVERY_WRONG, EXPIRED]) await expect(page.getByText(wrong)).toHaveCount(0);
  await expectNoneSentByItself(page, sent, 1);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  await expectAccessible(page);
  // Signing in again, as asked: the password, then a code, opens the app.
  await passwordStep(page, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  expect(await submitAndWait(page, "Verify and sign in")).toBe(200);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  expect(sent.count()).toBe(2);
});

test("Wrong code, Wrong codes to the wait, axe (a refusal shown): a wrong code stays with the field kept, a mode switch clears the alert, and the fourth wrong code returns to the password form with the wait", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("wrong", testInfo), name: "Will Wrong", password: PASSWORD });
  await openSecondStep(page, server.origin, account);
  const wrong = wrongCode(account.secret);
  const alert = page.getByRole("alert");
  // An ordinary refusal sends no leave (only a failed session read does; review round 4).
  const leaves = countRequests(page, "/api/v1/session/leave-sign-in");

  await codeField(page).fill(wrong);
  await watchFocusOnAppear(page, "alert", CODE_WRONG);
  expect(await submitAndWait(page, "Verify and sign in")).toBe(401);
  await expect(alert).toHaveText(CODE_WRONG);
  expect(await focusedOnAppear(page, CODE_WRONG), "the refusal's alert has focus as it appears").toBe(true);
  await expect(alert).toBeFocused();
  await expect(secondHeading(page)).toBeVisible();
  expectSecretEqual(await codeField(page).inputValue(), wrong, "the field keeps the code for correction");
  await expectAccessible(page);

  // A mode switch clears the alert; switching back keeps the code field's value.
  await page.getByRole("button", { name: "Use a recovery code" }).click();
  await expect(page.locator('[role="alert"]')).toHaveText("");
  await page.getByRole("button", { name: "Use a code from your authenticator app" }).click();
  await expect(codeField(page)).toBeVisible();

  // The password attempt counted once and cleared nothing (D-4); wrong codes two and three are
  // refused as wrong, and the fourth starts the wait (finding 3).
  for (const attempt of [2, 3]) {
    expect(await submitAndWait(page, "Verify and sign in"), `wrong code ${attempt}`).toBe(401);
    await expect(alert).toHaveText(CODE_WRONG);
    await expect(alert).toBeFocused();
    await expect(secondHeading(page)).toBeVisible();
  }
  await afterFrames(page);
  expect(leaves, "no leave after a wrong code").toEqual([]);
  expect(await submitAndWait(page, "Verify and sign in"), "wrong code 4").toBe(429);
  await expect(signInHeading(page)).toBeVisible();
  await expect(alert).toHaveText(/^Too many attempts\. Wait .+ before trying again\.$/);
  await expect(alert).toBeFocused();
  await expect(page.getByLabel("Email")).toHaveValue(account.email);
  await expect(passwordField(page)).toHaveValue("");
  await expect(codeField(page)).toHaveCount(0);
});

test("Recovery code, Recovery code reused, axe (recovery mode): a saved code in upper case signs in, and the same code is refused at a later sign-in", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("recovery", testInfo), name: "Rhea Recovery", password: PASSWORD });
  const saved = account.recoveryCodes[0];
  await openSecondStep(page, server.origin, account);

  // The mode switch shows the recovery field with focus already on it, and back again.
  await watchFocusOnAppear(page, "field", "Recovery code");
  await page.getByRole("button", { name: "Use a recovery code" }).click();
  await expect(recoveryField(page)).toBeVisible();
  expect(await focusedOnAppear(page, "Recovery code"), "the recovery field has focus as it appears").toBe(true);
  await expect(recoveryField(page)).toBeFocused();
  await watchFocusOnAppear(page, "field", "Code");
  await page.getByRole("button", { name: "Use a code from your authenticator app" }).click();
  await expect(codeField(page)).toBeVisible();
  expect(await focusedOnAppear(page, "Code"), "the code field has focus as it appears").toBe(true);
  await page.getByRole("button", { name: "Use a recovery code" }).click();

  await expect(page.getByText(RECOVERY_LEAD)).toBeVisible();
  const field = recoveryField(page);
  await expect(field).toHaveAttribute("type", "text");
  await expect(field).toHaveAttribute("autocomplete", "off");
  await expect(field).toHaveAttribute("autocapitalize", "none");
  await expect(field).toHaveAttribute("spellcheck", "false");
  await expect(field).toHaveCSS("font-size", "16px");
  expect(await field.evaluate((element) => element.form.noValidate)).toBe(true);
  for (const name of ["Sign in with recovery code", "Use a code from your authenticator app", "Back to sign in"]) {
    await expectTarget(page.getByRole("button", { name, exact: true }));
  }
  await expectAccessible(page);

  await field.fill(saved.toUpperCase());
  expect(await submitAndWait(page, "Sign in with recovery code")).toBe(200);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);

  // A later sign-in, after signing out, with the same code (criterion 6).
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await passwordStep(page, account);
  await expect(secondHeading(page)).toBeVisible();
  await page.getByRole("button", { name: "Use a recovery code" }).click();
  await recoveryField(page).fill(saved);
  expect(await submitAndWait(page, "Sign in with recovery code")).toBe(401);
  await expect(page.getByRole("alert")).toHaveText(RECOVERY_WRONG);
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(secondHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
});

test("Bad shape, Back to sign in: a 5-digit code and a 15-character recovery code send no request, and Back to sign in returns to the password form without one", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("shape", testInfo), name: "Shay Shape", password: PASSWORD });
  await openSecondStep(page, server.origin, account);
  const sent = countSecondStepRequests(page);
  // Back with nothing in flight sends no request at all, not even a leave (spec 8's note on the
  // frozen block's reading, orchestrator ruling of 2026-11-24).
  const leaves = countRequests(page, "/api/v1/session/leave-sign-in");

  await codeField(page).fill("12345");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByText(CODE_FIELD_MESSAGE)).toBeVisible();
  await expect(codeField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(codeField(page)).toBeFocused();
  await expect(codeField(page)).toHaveAccessibleDescription(`${CODE_FIELD_MESSAGE} 6 digits. Spaces are ignored.`);

  await page.getByRole("button", { name: "Use a recovery code" }).click();
  await expect(page.getByText(CODE_FIELD_MESSAGE)).toHaveCount(0);
  await recoveryField(page).fill("abcd-efgh-jkmn-pqr");
  await page.getByRole("button", { name: "Sign in with recovery code" }).click();
  await expect(page.getByText(RECOVERY_FIELD_MESSAGE)).toBeVisible();
  await expect(recoveryField(page)).toBeFocused();
  await expect(recoveryField(page)).toHaveAccessibleDescription(RECOVERY_FIELD_MESSAGE);

  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(account.email);
  await expect(passwordField(page)).toHaveValue("");
  await expect(passwordField(page)).toBeFocused();
  await expect(page.locator('[role="alert"]')).toHaveText("");
  await afterFrames(page);
  expect(sent, "no second-step request was sent").toEqual([]);
  expect(leaves, "Back with nothing in flight sends no leave").toEqual([]);
});

test("Expired: with the pending cookie removed, a code returns to the password form with the expired message", async ({ page, context, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("expired", testInfo), name: "Ezra Expired", password: PASSWORD });
  await openSecondStep(page, server.origin, account);
  expect(await cookiesNamed(context, PENDING_COOKIE)).toHaveLength(1);
  // As if the second step were sent from another browser: only the pending cookie is removed.
  await context.clearCookies({ name: PENDING_COOKIE });
  expect(await cookiesNamed(context, PENDING_COOKIE)).toEqual([]);
  await codeField(page).fill(wrongCode(account.secret));
  await watchFocusOnAppear(page, "alert", EXPIRED);
  expect(await submitAndWait(page, "Verify and sign in")).toBe(401);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText(EXPIRED);
  expect(await focusedOnAppear(page, EXPIRED), "the expired message's alert has focus as it appears").toBe(true);
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByLabel("Email")).toHaveValue(account.email);
  await expect(passwordField(page)).toHaveValue("");
});

test("Invalid code from the server, Key mismatch (replies mocked): invalid_input naming code marks the field; the mismatch message and the recovery line show, the page switches to recovery mode with focus on its field, and the sent code is cleared", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("mismatch", testInfo), name: "Mona Mismatch", password: PASSWORD });
  const replies = [
    { status: 400, body: { error: { code: "invalid_input", message: "The request is not valid.", field: "code" } } },
    { status: 503, body: { error: { code: "deployment_key_mismatch", message: MISMATCH } } },
  ];
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, (route) => {
    const { status, body } = replies.shift();
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  await openSecondStep(page, server.origin, account);

  // The server refuses the field's form: the page words it under the field.
  await codeField(page).fill(wrongCode(account.secret));
  expect(await submitAndWait(page, "Verify and sign in")).toBe(400);
  await expect(page.getByText(CODE_FIELD_MESSAGE)).toBeVisible();
  await expect(codeField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(codeField(page)).toBeFocused();

  await codeField(page).fill(wrongCode(account.secret));
  await watchFocusOnAppear(page, "field", "Recovery code");
  expect(await submitAndWait(page, "Verify and sign in")).toBe(503);
  await expect(recoveryField(page)).toBeVisible();
  expect(await focusedOnAppear(page, "Recovery code"), "the recovery field has focus as it appears").toBe(true);
  await expect(recoveryField(page)).toBeFocused();
  await expect(page.getByRole("alert")).toHaveText(`${MISMATCH} ${RECOVERY_LINE}`);
  await expect(page.getByText(RECOVERY_LEAD)).toBeVisible();
  await expect(secondHeading(page)).toBeVisible();
  await expectAccessible(page);
  // The code that could not be checked is not shown again.
  await page.getByRole("button", { name: "Use a code from your authenticator app" }).click();
  await expect(codeField(page)).toHaveValue("");
});

/**
 * Counts, per path, the reply bodies the page has finished reading (the clients read each with
 * `response.json()`), so a test can tell when a held reply has reached the page's code. Call before
 * the page loads (pull request 13, review round 1).
 */
async function countBodiesRead(page) {
  await page.addInitScript(() => {
    const read = Response.prototype.json;
    Response.prototype.json = async function json() {
      try {
        return await read.call(this);
      } finally {
        const path = new URL(this.url, location.href).pathname;
        window.__bodiesRead = window.__bodiesRead ?? {};
        window.__bodiesRead[path] = (window.__bodiesRead[path] ?? 0) + 1;
      }
    };
  });
}

/**
 * Waits until the page has read a reply body from `path`, then for two frames and a task, so checks
 * after it see the page once it has acted on that reply, not before.
 */
async function afterBodyRead(page, path) {
  await page.waitForFunction((wanted) => (window.__bodiesRead?.[wanted] ?? 0) >= 1, path);
  await afterFrames(page);
}

/** Two frames and a task: what the page does in response to something that has already happened is done. */
async function afterFrames(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
}

test("Abort before headers (the premise of review round 2's fix): a reply whose request the page aborted before its headers arrived sets no cookie", async ({ page }) => {
  const { createServer } = await import("node:http");
  let releaseReply;
  const replyHeld = new Promise((resolve) => { releaseReply = resolve; });
  let reached;
  const requestReached = new Promise((resolve) => { reached = resolve; });
  let replied;
  const replySent = new Promise((resolve) => { replied = resolve; });
  // A local server: the page at `/`, and `/slow`, which the server completes only when the test
  // releases it, then answers with a cookie.
  const server = createServer(async (request, response) => {
    if (request.url === "/control") {
      // The control: answered at once with a cookie, to show this server's cookies are kept.
      response.writeHead(200, { "set-cookie": "control=kept; Path=/", "content-type": "application/json" });
      response.end("{}");
      return;
    }
    if (request.url === "/slow") {
      reached();
      await replyHeld;
      response.writeHead(200, { "set-cookie": "probe=late; Path=/", "content-type": "application/json" });
      response.end("{}");
      replied();
      return;
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<!doctype html><title>probe</title>");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    await page.goto(`${origin}/`);
    await page.evaluate(() => {
      window.__probe = new AbortController();
      window.__probeResult = fetch("/slow", { method: "POST", signal: window.__probe.signal }).then(() => "answered", (error) => error.name);
    });
    await requestReached;
    expect(await page.evaluate(() => { window.__probe.abort(); return window.__probeResult; })).toBe("AbortError");
    releaseReply();
    await replySent;
    // Time for a late reply to land, were the browser to apply it.
    await page.waitForTimeout(500);
    await page.evaluate(() => fetch("/control", { method: "POST" }).then((response) => response.text()));
    const names = (await page.context().cookies(origin)).map((cookie) => cookie.name);
    expect(names, "the control's cookie was kept, so the probe could have seen one").toContain("control");
    expect(names, "the aborted request's late reply set no cookie").not.toContain("probe");
  } finally {
    releaseReply();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("In flight, a late success after Back to sign in (mocked): the abandoned request's success never reaches the page, so the app does not open; the password form stays usable", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("latesuccess", testInfo), name: "Lena Late", password: PASSWORD });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const routed = new Promise((resolve) => { arrived = resolve; });
  await countBodiesRead(page);
  // Mocked: the success body only, with no session cookie, so nothing on the server changes. Since
  // review round 2 the page aborts the request on "Back to sign in", so the fulfil finds nothing to
  // answer; `answered` settles once it has been tried either way.
  let answered;
  const answerTried = new Promise((resolve) => { answered = resolve; });
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    arrived();
    await held;
    try {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ name: account.name }) });
    } catch {
      // Aborted by the page.
    } finally {
      answered();
    }
  });
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill(wrongCode(account.secret));
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await routed;
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  // Opening the app starts with a session read (`onSignedIn` in main.jsx); with no session cookie
  // that read would answer signed out and leave this page showing, so the read itself is what is
  // checked: none may follow the late reply.
  const sessionReads = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session") sessionReads.push(request.url()); });
  release();
  await answerTried;
  await afterFrames(page);
  expect(sessionReads, "no session read after the late reply").toHaveLength(0);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(passwordField(page)).toBeFocused();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).not.toHaveAttribute("aria-disabled", "true");
});

// Pull request 13, review round 2 (orchestrator ruling of 2026-11-24, option (b)): "Back to sign in"
// abandons the second-step request in flight. Round 1's real-server late-success tests stood here;
// with the request aborted, a late success can no longer reach the page from a real server, so they
// became the first two tests below.

/** Counts the requests the page sends to `path`. */
function countRequests(page, path) {
  const seen = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === path) seen.push(request.url()); });
  return seen;
}

test("In flight, Back while a correct code is being checked: the request is abandoned and the sign-in left, whatever the page had seen; the session read answers signed out", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("abandoned", testInfo), name: "Abe Abandon", password: PASSWORD });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const routed = new Promise((resolve) => { arrived = resolve; });
  // Held, then passed to the real server if the browser still wants it (Playwright's continue of a
  // request the page has aborted does nothing, without an error). `continued` settles once that has
  // been tried, so the checks below come after anything the release could cause (review layer).
  let continueTried;
  const continued = new Promise((resolve) => { continueTried = resolve; });
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    arrived();
    await held;
    try { await route.continue(); } catch { /* aborted by the page */ } finally { continueTried(); }
  });
  await openSecondStep(page, server.origin, account);
  const leaves = countRequests(page, "/api/v1/session/leave-sign-in");
  const abandoned = [];
  page.on("requestfailed", (request) => { if (new URL(request.url()).pathname === SECOND_STEP_PATH) abandoned.push(request.url()); });
  const { code } = await nextCode(account.secret, account.step);
  await codeField(page).fill(code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await routed;
  // Waited for, not slept on (review round 3): the abort and the leave's reply.
  const failed = page.waitForEvent("requestfailed", (request) => new URL(request.url()).pathname === SECOND_STEP_PATH);
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await failed;
  expect((await leftReply).status(), "the leave was answered").toBe(200);
  release();
  await continued;
  await afterFrames(page);
  expect(abandoned, "the page abandoned (aborted) the second-step request").toHaveLength(1);
  // Signed out on every abandon of a second step in flight (orchestrator ruling of 2026-11-24, (a)).
  expect(leaves, "the sign-in was left once").toHaveLength(1);
  const session = await context.request.get(`${server.origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText("");
  await expect(passwordField(page)).toBeFocused();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).not.toHaveAttribute("aria-disabled", "true");
});

test("In flight, finding 2's sequence: A's second step held, Back, then B (two-step) signs in with password and code while A's reply is released: B's code signs in", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("seqfirst", testInfo), name: "Ada Seq", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("seqsecond", testInfo), name: "Ben Seq", password: PASSWORD });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const routed = new Promise((resolve) => { arrived = resolve; });
  const context = page.context();
  let firstHeld = true;
  let firstStatus = null;
  let answered;
  const answerTried = new Promise((resolve) => { answered = resolve; });
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    // Only the first account's request is held; the second's goes straight to the server.
    if (!firstHeld) return route.continue();
    firstHeld = false;
    // A's second step reaches the server at once, with A's pending cookie, as a request already on
    // the wire does (a continued request would be sent with the cookies of the moment it is
    // continued, B's); only its reply's delivery to the page is held. It is sent from a separate
    // request context holding the browser's cookies of this moment, because `route.fetch()` stores
    // the reply's cookies in the browser at once (review round 3): A's cookies may reach the browser
    // only with the held reply.
    const isolated = await playwright.request.newContext({ storageState: { cookies: (await context.storageState()).cookies, origins: [] } });
    let response = null;
    try {
      response = await isolated.fetch(route.request());
      firstStatus = response.status();
    } catch (error) {
      // Fails the test at once below (A's status) rather than at its timeout.
      firstStatus = `fetch failed: ${error.message}`;
    }
    arrived();
    try {
      await held;
      if (response) {
        try { await route.fulfill({ response }); } catch { /* aborted by the page */ }
      }
    } finally {
      answered();
      await isolated.dispose();
    }
  });
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await routed;
  expect(firstStatus, "A's code signed in on the server").toBe(200);
  expect(await cookiesNamed(context, SESSION_COOKIE), "A's session cookie has not reached the browser").toEqual([]);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  // B's password step: the page shows B's second step, with B's pending cookie set.
  await passwordStep(page, second);
  await expect(secondHeading(page)).toBeVisible();
  // A's held reply is released now, after B's pending cookie was set, and delivered (or refused,
  // the page having abandoned it) before B's code is sent.
  release();
  await answerTried;
  await afterFrames(page);
  const { code } = await nextCode(second.secret, second.step);
  await codeField(page).fill(code);
  const sending = page.waitForResponse((response) => new URL(response.url()).pathname === SECOND_STEP_PATH);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  expect((await sending).status(), "B's code signs in").toBe(200);
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
});

/**
 * Makes the page's second-step fetch go to the real server and come back with its headers (and so
 * its cookies) at once, while its body is held until `window.__releaseBody()`: the case where a
 * success's headers had already arrived when the person goes back. The page's abort errors the body.
 */
async function holdSecondStepBody(page) {
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname !== path) return realFetch(input, init);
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
      window.__headersArrived = (window.__headersArrived ?? 0) + 1;
      return new Response(body, { status: real.status, headers: real.headers });
    };
  }, SECOND_STEP_PATH);
}

test("In flight, the gap: a success's cookies are stored but the page has not yet seen the reply when the person goes back: the page leaves the sign-in anyway, and the session read answers signed out", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("gap", testInfo), name: "Gail Gap", password: PASSWORD });
  // The page's second-step fetch goes to the real server and completes (the browser stores the
  // session cookie), but the page is not given the reply until `window.__releaseReply()`; the
  // page's abort rejects it. So when Back is pressed the cookie is stored and the page knows nothing.
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname !== path) return realFetch(input, init);
      const { signal, ...rest } = init;
      const real = await realFetch(input, rest);
      window.__replyStored = true;
      return new Promise((resolve, reject) => {
        window.__releaseReply = () => resolve(real);
        signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    };
  }, SECOND_STEP_PATH);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => window.__replyStored === true);
  expect(await cookiesNamed(context, SESSION_COOKIE), "the server's session cookie is in the browser").toHaveLength(1);
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH, { timeout: 20_000 }).catch(() => null);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect((await leftReply)?.status(), "the sign-in was left").toBe(200);
  const session = await context.request.get(`${server.origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText("");
});

test("In flight, Back's leave confirmed after the app has opened (the visibility check found the stored session): the page reloads and shows the sign-in page", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("reopened", testInfo), name: "Rhys Reopened", password: PASSWORD });
  // As in "the gap": the browser stores the success's cookies, the page is never given the reply.
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname !== path) return realFetch(input, init);
      const { signal, ...rest } = init;
      const real = await realFetch(input, rest);
      window.__replyStored = true;
      return new Promise((resolve, reject) => {
        window.__releaseReply = () => resolve(real);
        signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    };
  }, SECOND_STEP_PATH);
  // Back's leave is held until the app has opened.
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    await leaveHeld;
    await route.continue();
  });
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => window.__replyStored === true);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toHaveLength(1);
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in");
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await leaveSent;
  // The tab's visibility check (D-16) reads the session, which the browser still holds: the app opens.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  const reloaded = page.waitForEvent("load");
  releaseLeave();
  await reloaded;
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
});

test("In flight, a success's headers already arrived when the person goes back: that session is ended at once, and the session read answers signed out", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("headers", testInfo), name: "Hedy Headers", password: PASSWORD });
  await holdSecondStepBody(page);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  expect(await cookiesNamed(context, SESSION_COOKIE), "the server's session cookie is in the browser").toHaveLength(1);
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH, { timeout: 20_000 }).catch(() => null);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect((await leftReply)?.status(), "the page ended the session at once").toBe(200);
  const session = await context.request.get(`${server.origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(page.locator('[role="alert"]')).toHaveText("");
  await expect(passwordField(page)).toBeFocused();
});

/** The session read answers signed out; it also clears the dead cookie that leaving a second step keeps (SCRUM-293). */
async function expectSignedOut(context, origin) {
  const session = await context.request.get(`${origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
}

/**
 * Signs `account` in without the page and puts its cookies in the browser, as a sign-in in another tab does; answers
 * its session cookie. The request presents none of the browser's cookies, so the server replaces no session.
 */
async function signInElsewhere(context, playwright, origin, account, testInfo) {
  const other = await playwright.request.newContext();
  try {
    const reply = await other.post(`${origin}/api/v1/session/sign-in`, {
      headers: { origin, ...APP, "CF-Connecting-IP": addressFor(testInfo) },
      data: { email: account.email, password: account.password },
    });
    expect(reply.status()).toBe(200);
    await context.addCookies((await other.storageState()).cookies);
  } finally {
    await other.dispose();
  }
  const [cookie] = await cookiesNamed(context, SESSION_COOKIE);
  return cookie;
}

/** What the session read answers a browser holding only `cookie`. */
async function sessionReadWith(playwright, origin, cookie) {
  const other = await playwright.request.newContext();
  try {
    return await (await other.get(`${origin}/api/v1/session`, { headers: { ...APP, cookie: `${cookie.name}=${cookie.value}` } })).json();
  } finally {
    await other.dispose();
  }
}

test("Leaving keeps another tab's sign-in (SCRUM-293): after Back to sign in, the session made meanwhile elsewhere stays and the abandoned one is ended", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const left = await accountThroughApi(playwright, server.origin, { email: emailFor("leftback", testInfo), name: "Lena Left", password: PASSWORD });
  const kept = await accountThroughApi(playwright, server.origin, { email: emailFor("keptback", testInfo), name: "Kim Kept", password: PASSWORD, twoStep: false });
  await holdSecondStepBody(page);
  await openSecondStep(page, server.origin, left);
  await codeField(page).fill((await nextCode(left.secret, left.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  const [abandoned] = await cookiesNamed(context, SESSION_COOKIE);
  const other = await signInElsewhere(context, playwright, server.origin, kept, testInfo);
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the abandoned session is alive before the leave").toBe(true);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the abandoned session is ended").toBe(false);
  expect(await sessionReadWith(playwright, server.origin, other)).toMatchObject({ signedIn: true, name: kept.name });
  expectSecretEqual((await cookiesNamed(context, SESSION_COOKIE))[0]?.value, other.value, "the newer cookie is not cleared");
});

test("Leaving keeps another tab's sign-in (SCRUM-297): a failed session read ends the abandoned session only, not one made while the request was on its way", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const left = await accountThroughApi(playwright, server.origin, { email: emailFor("leftread", testInfo), name: "Rolf Left", password: PASSWORD });
  const kept = await accountThroughApi(playwright, server.origin, { email: emailFor("keptread", testInfo), name: "Kaja Kept", password: PASSWORD, twoStep: false });
  await cutSecondStepAndFailReads(page);
  const leaving = await holdRoute(page, LEAVE_PATH);
  await openSecondStep(page, server.origin, left);
  await codeField(page).fill((await nextCode(left.secret, left.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaving.reached;
  const [abandoned] = await cookiesNamed(context, SESSION_COOKIE);
  const other = await signInElsewhere(context, playwright, server.origin, kept, testInfo);
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the abandoned session is alive before the leave").toBe(true);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  leaving.release();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the abandoned session is ended").toBe(false);
  expect(await sessionReadWith(playwright, server.origin, other)).toMatchObject({ signedIn: true, name: kept.name });
});

/**
 * The page's first second-step request is sent to the server from outside the browser, so the server does all of it
 * while the browser gets no reply's cookies: the page gets `answer`, or a dropped connection. `made()` answers the
 * session cookie the server set. Later requests go through.
 */
async function dropSecondStepReply(page, playwright, testInfo, answer = null) {
  let first = true;
  let cookie = null;
  await page.route(isPath(SECOND_STEP_PATH), async (route) => {
    if (!first) return route.continue();
    first = false;
    // With the browser's cookies of this moment: WebKit leaves the Cookie header off an intercepted request.
    const other = await playwright.request.newContext({ storageState: { cookies: (await page.context().storageState()).cookies, origins: [] } });
    try {
      const url = route.request().url();
      const headers = { origin: new URL(url).origin, "content-type": "application/json", ...APP, "CF-Connecting-IP": addressFor(testInfo) };
      const reply = await other.post(url, { headers, data: route.request().postData() });
      expect(reply.status()).toBe(200);
      [cookie] = (await other.storageState()).cookies.filter((each) => SESSION_COOKIE.test(each.name));
    } finally {
      await other.dispose();
    }
    return answer ? route.fulfill(answer) : route.abort("connectionreset");
  });
  return { made: () => cookie };
}

const leaveReply = (page) => page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH, { timeout: 20_000 });
const NETWORK = "The server could not be reached. Check the connection and try again.";

/** An account on its second step whose first code the server takes and whose reply is lost. */
async function unansweredSecondStep(page, playwright, testInfo, label, name, answer = null) {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor(label, testInfo), name, password: PASSWORD });
  const dropped = await dropSecondStepReply(page, playwright, testInfo, answer);
  await openSecondStep(page, server.origin, account);
  const leaves = countRequests(page, LEAVE_PATH);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  return { server, account, leaves, made: dropped.made };
}

test("A second step the server took but never answered: Back to sign in ends the session it made", async ({ page, playwright }, testInfo) => {
  const { server, leaves, made } = await unansweredSecondStep(page, playwright, testInfo, "lostback", "Bea Lost");
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is alive before the leave").toBe(true);
  expect(leaves, "not left at the failure itself: the same code can be tried again").toEqual([]);
  const answered = leaveReply(page);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
});

test("A second step the server took but never answered: Verify again is refused as expired and ends the session it made", async ({ page, playwright }, testInfo) => {
  const { server, made } = await unansweredSecondStep(page, playwright, testInfo, "lostagain", "Ada Again");
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  const answered = leaveReply(page);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(EXPIRED);
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
});

test("A second step the server took and answered may_have_been_saved: the return to the password form ends the session it made", async ({ page, playwright }, testInfo) => {
  // Listened for from the start: the leave follows the reply at once.
  const replies = [];
  page.on("response", (response) => { if (new URL(response.url()).pathname === LEAVE_PATH) replies.push(response); });
  const { server, made } = await unansweredSecondStep(page, playwright, testInfo, "lostmaybe", "May Lost", refusalFor("may_have_been_saved"));
  await expect(signInHeading(page)).toBeVisible();
  await expect.poll(() => replies.length).toBe(1);
  expect(await replies[0].json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
});

test("A second step the server took but never answered: the page going ends the session it made, and another sign-in stays", async ({ page, playwright }, testInfo) => {
  const context = page.context();
  const { server, made } = await unansweredSecondStep(page, playwright, testInfo, "lostgone", "Gus Gone");
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  const kept = await accountThroughApi(playwright, server.origin, { email: emailFor("lostgonekept", testInfo), name: "Kit Kept", password: PASSWORD, twoStep: false });
  await signInElsewhere(context, playwright, server.origin, kept, testInfo);
  const answered = leaveReply(page);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // Its body cannot be read: the answer that a session was ended reloads the app, which another sign-in holds.
  expect((await answered).status()).toBe(200);
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
  await expect(page.getByTestId("account-name")).toHaveText(kept.name);
});

test("A second step the server took, answered by a success of another shape: Back to sign in ends the session it made", async ({ page, playwright }, testInfo) => {
  const answer = { status: 200, contentType: "application/json", body: "{}" };
  const { server, made } = await unansweredSecondStep(page, playwright, testInfo, "lostshape", "Sia Shape", answer);
  await expect(page.getByRole("alert")).not.toBeEmpty();
  const answered = leaveReply(page);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  expect((await sessionReadWith(playwright, server.origin, made())).signedIn, "the session is ended").toBe(false);
});

test("A second step that never reached the server: Verify again signs in, and nothing is left", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("neversent", testInfo), name: "Nils Never", password: PASSWORD });
  let first = true;
  await page.route(isPath(SECOND_STEP_PATH), (route) => {
    if (!first) return route.continue();
    first = false;
    return route.abort("connectionreset");
  });
  await openSecondStep(page, server.origin, account);
  const leaves = countRequests(page, LEAVE_PATH);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  expect(await submitAndWait(page, "Verify and sign in")).toBe(200);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await afterFrames(page);
  expect(leaves).toEqual([]);
});

/**
 * The page's first second-step fetch goes to the real server and completes (the browser stores the
 * session cookie), but the page gets its body cut off part-way; from then on the page's session
 * reads fail as a network error does, until `window.__failSessionReads` is set false. Every other
 * request goes through (review round 4). While `window.__holdSessionReads` is set, a session read
 * goes to the server and is answered there, but the page gets the reply only at
 * `window.__releaseSessionRead()`; `window.__heldReadSignedIn` says what the server answered (review
 * round 5).
 */
async function cutSecondStepAndFailReads(page) {
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname === "/api/v1/session" && window.__failSessionReads) {
        window.__failedReads = (window.__failedReads ?? 0) + 1;
        throw new TypeError("Failed to fetch");
      }
      if (url.pathname === "/api/v1/session" && window.__holdSessionReads) {
        const real = await realFetch(input, init);
        window.__heldReadSignal = init.signal;
        window.__heldReadSignedIn = (await real.clone().json()).signedIn;
        return new Promise((resolve) => { window.__releaseSessionRead = () => resolve(real); });
      }
      if (url.pathname !== path || window.__cutDone) return realFetch(input, init);
      const real = await realFetch(input, init);
      await real.text();
      window.__cutDone = true;
      window.__failSessionReads = true;
      const body = new ReadableStream({
        start(controller) { controller.enqueue(new TextEncoder().encode('{"na')); controller.error(new TypeError("connection reset")); },
      });
      return new Response(body, { status: real.status, headers: real.headers });
    };
  }, SECOND_STEP_PATH);
}

test("A correct code's 200 cut off and the session read failing (review round 4): the page ends the session as Back does and shows the existing refusal on the code form; a code sent meanwhile waits for that leave", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("readfails", testInfo), name: "Reid Readfails", password: PASSWORD });
  await cutSecondStepAndFailReads(page);
  // The leave is held, so the test can see the browser still holds the session, and a code sent
  // meanwhile, before it is answered.
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    await leaveHeld;
    await route.continue();
  });
  const secondSteps = countSecondStepRequests(page);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaveSent;
  expect(await page.evaluate(() => window.__failedReads ?? 0), "the settling session read failed").toBeGreaterThanOrEqual(1);
  // Session reads work again from here, so the rest runs under normal conditions.
  await page.evaluate(() => { window.__failSessionReads = false; });
  expect(await cookiesNamed(context, SESSION_COOKIE), "the session is still in the browser while the leave is held").toHaveLength(1);
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  await expect(secondHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  // A code sent while that leave runs waits for its reply.
  const order = [];
  page.on("response", (response) => { if (new URL(response.url()).pathname === "/api/v1/session/leave-sign-in") order.push("leave answered"); });
  page.on("request", (request) => { if (new URL(request.url()).pathname === SECOND_STEP_PATH) order.push("second step sent"); });
  await codeField(page).fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  await afterFrames(page);
  expect(secondSteps, "no second step sent while the leave runs").toHaveLength(1);
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  const retried = page.waitForResponse((response) => new URL(response.url()).pathname === SECOND_STEP_PATH);
  releaseLeave();
  expect((await leftReply).status(), "the leave was answered").toBe(200);
  // The success had consumed the pending sign-in, so the code sent after the leave finds it expired.
  expect((await retried).status()).toBe(401);
  expect(secondSteps).toHaveLength(2);
  expect(order, "the code was sent only after the leave's reply").toEqual(["leave answered", "second step sent"]);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText(EXPIRED);
  const session = await context.request.get(`${server.origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
});

test("A visibility read that found the session before the failed-read leave was confirmed (review round 5): its answer, arriving after the confirmation, does not open the app; the refusal stays on the code form, and a later read applies", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("staleread", testInfo), name: "Stella Stale", password: PASSWORD });
  const other = await accountThroughApi(playwright, server.origin, { email: emailFor("laterread", testInfo), name: "Lars Later", password: PASSWORD, twoStep: false });
  await countBodiesRead(page);
  // The leave's reply is read as text (`postJson.js`): counted here, so the test knows the page has its confirmation.
  await page.addInitScript(() => {
    const read = Response.prototype.text;
    Response.prototype.text = async function text() {
      try {
        return await read.call(this);
      } finally {
        if (new URL(this.url, location.href).pathname === "/api/v1/session/leave-sign-in") window.__leavesRead = (window.__leavesRead ?? 0) + 1;
      }
    };
  });
  await cutSecondStepAndFailReads(page);
  // The failed read's leave is held, so a visibility read can be answered while the browser still holds the session.
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    await leaveHeld;
    await route.continue();
  });
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaveSent;
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  // The tab's visibility check (D-16) reads the session; the server answers while the leave is held.
  await page.evaluate(() => { window.__failSessionReads = false; window.__holdSessionReads = true; });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForFunction(() => window.__heldReadSignedIn !== undefined);
  expect(await page.evaluate(() => window.__heldReadSignedIn), "the held read found the session").toBe(true);
  await page.evaluate(() => { window.__holdSessionReads = false; });
  // The leave is answered and the page has read its body (the confirmation) before the read's reply reaches it.
  const leftReply = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  releaseLeave();
  expect((await leftReply).status(), "the leave was answered").toBe(200);
  await page.waitForFunction(() => (window.__leavesRead ?? 0) >= 1);
  await afterFrames(page);
  const readsBefore = await page.evaluate(() => window.__bodiesRead?.["/api/v1/session"] ?? 0);
  // Released before the read's own 5-second deadline (`readSession`) aborted it; an aborted read answers
  // "cannot be checked", which the page ignores whatever the fix, so the test would prove nothing.
  const abortedAtRelease = await page.evaluate(() => { const aborted = window.__heldReadSignal?.aborted === true; window.__releaseSessionRead(); return aborted; });
  expect(abortedAtRelease, "the held read was still live when released").toBe(false);
  await page.waitForFunction((before) => (window.__bodiesRead?.["/api/v1/session"] ?? 0) > before, readsBefore);
  await afterFrames(page);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(secondHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  await expectSignedOut(context, server.origin);
  // A read started after the confirmation applies as usual: signed in from another tab, the app opens.
  const tab = await context.newPage();
  await tab.setExtraHTTPHeaders({ "CF-Connecting-IP": addressFor(testInfo) });
  await tab.goto(`${server.origin}/`);
  await passwordStep(tab, other);
  await expect(tab.getByTestId("account-name")).toHaveText(other.name);
  await tab.close();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
});

test("The failed-read leave not confirmed (review round 4): a code submit and, after Back, a password submit both wait for it; the code is never sent, and the sign-in waits for the one retry's reply", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("retryfirst", testInfo), name: "Rory Retry", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("retrysecond", testInfo), name: "Rena Retry", password: PASSWORD, twoStep: false });
  await cutSecondStepAndFailReads(page);
  // The first leave is held, then gets no confirmation (a server error); the second, the one
  // retry, is held, then goes through; later ones go through.
  let leaveCalls = 0;
  let releaseFirst;
  const firstHeld = new Promise((resolve) => { releaseFirst = resolve; });
  let releaseRetry;
  const retryHeld = new Promise((resolve) => { releaseRetry = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    leaveCalls += 1;
    if (leaveCalls === 1) { await firstHeld; return route.fulfill({ status: 500, body: "" }); }
    if (leaveCalls === 2) await retryHeld;
    return route.continue();
  });
  const secondSteps = countSecondStepRequests(page);
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  const firstSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await firstSent;
  await page.evaluate(() => { window.__failSessionReads = false; });
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  // A code submit waits for that leave; Back; then a password submit as another account waits too.
  await codeField(page).fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await afterFrames(page);
  const order = [];
  page.on("response", (response) => { if (new URL(response.url()).pathname === "/api/v1/session/leave-sign-in") order.push("leave answered"); });
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session/sign-in") order.push("sign-in sent"); });
  // The first leave is answered unconfirmed: one waiter starts the retry, and neither sends anything else meanwhile.
  const retrySent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in");
  releaseFirst();
  await retrySent;
  await afterFrames(page);
  expect(order, "no sign-in sent while the retry runs").toEqual(["leave answered"]);
  releaseRetry();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(order).toEqual(["leave answered", "leave answered", "sign-in sent"]);
  expect(secondSteps, "the code typed before Back was never sent").toHaveLength(1);
  expect(leaveCalls, "the leave and one retry, no more").toBe(2);
});

test("An unanswered second step, then a failed session read on the next: Back sends no second leave, and the next sign-in waits for the one running", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("onceleft", testInfo), name: "Opal Once", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("oncenext", testInfo), name: "Oren Next", password: PASSWORD, twoStep: false });
  await cutSecondStepAndFailReads(page);
  // The first leave is held; any later one goes through.
  let leaveCalls = 0;
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    leaveCalls += 1;
    if (leaveCalls === 1) await leaveHeld;
    return route.continue();
  });
  await openSecondStep(page, server.origin, first);
  // The first code gets no reply and never reaches the server.
  const secondStepUrl = (url) => url.pathname === SECOND_STEP_PATH;
  await page.route(secondStepUrl, (route) => route.abort());
  await page.evaluate(() => { window.__cutDone = true; });
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(NETWORK);
  // The same code again: the server takes it, its reply is cut off and the session read fails.
  await page.unroute(secondStepUrl);
  await page.evaluate(() => { window.__cutDone = false; });
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaveSent;
  await page.evaluate(() => { window.__failSessionReads = false; });
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  const order = [];
  page.on("response", (response) => { if (new URL(response.url()).pathname === "/api/v1/session/leave-sign-in") order.push("leave answered"); });
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session/sign-in") order.push("sign-in sent"); });
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await afterFrames(page);
  expect(order, "no sign-in sent while the leave runs").toEqual([]);
  releaseLeave();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(order).toEqual(["leave answered", "sign-in sent"]);
  expect(leaveCalls, "one leave for that run").toBe(1);
});

for (const unansweredFirst of [true, false]) {
  test(`${unansweredFirst ? "An unanswered second step, then a failed session read" : "A first code whose session read failed,"} whose leave is not confirmed: Back sends it once more, which ends the session`, async ({ page, playwright }, testInfo) => {
    const [server] = servers(testInfo);
    const account = await accountThroughApi(playwright, server.origin, { email: emailFor(unansweredFirst ? "putback" : "putbackfirst", testInfo), name: "Perry Back", password: PASSWORD });
    const handled = await countHandledReplies(page, LEAVE_PATH);
    await cutSecondStepAndFailReads(page);
    // The first leave gets no confirmation (a server error); the next goes through.
    let leaveCalls = 0;
    await page.route((url) => url.pathname === LEAVE_PATH, (route) => {
      leaveCalls += 1;
      return leaveCalls === 1 ? route.fulfill({ status: 500, contentType: "application/json", body: "{}" }) : route.continue();
    });
    await openSecondStep(page, server.origin, account);
    if (unansweredFirst) {
      const secondStepUrl = (url) => url.pathname === SECOND_STEP_PATH;
      await page.route(secondStepUrl, (route) => route.abort());
      await page.evaluate(() => { window.__cutDone = true; });
      await codeField(page).fill((await nextCode(account.secret, account.step)).code);
      await page.getByRole("button", { name: "Verify and sign in" }).click();
      await expect(page.getByRole("alert")).toHaveText(NETWORK);
      await page.unroute(secondStepUrl);
      await page.evaluate(() => { window.__cutDone = false; });
    } else {
      await codeField(page).fill((await nextCode(account.secret, account.step)).code);
    }
    const unconfirmed = leaveReply(page);
    await page.getByRole("button", { name: "Verify and sign in" }).click();
    expect((await unconfirmed).status()).toBe(500);
    await page.evaluate(() => { window.__failSessionReads = false; });
    await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
    // The page has finished with the unconfirmed reply.
    await handled.atLeast(1);
    const [abandoned] = await cookiesNamed(page.context(), SESSION_COOKIE);
    expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the session is alive after the unconfirmed leave").toBe(true);
    const answered = leaveReply(page);
    await page.getByRole("button", { name: "Back to sign in" }).click();
    expect(await (await answered).json()).toEqual({ sessionEnded: true });
    expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the session is ended").toBe(false);
    expect(leaveCalls).toBe(2);
  });
}

test("A left run put back, then a sign-in that succeeds with the password alone: no further leave, and the app is not reloaded", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("dropfirst", testInfo), name: "Dora Drop", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("dropsecond", testInfo), name: "Dirk Drop", password: PASSWORD, twoStep: false });
  await cutSecondStepAndFailReads(page);
  // Neither the leave nor its retry is confirmed; a later one would go through. The first is held until after Back.
  let leaveCalls = 0;
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => url.pathname === LEAVE_PATH, async (route) => {
    leaveCalls += 1;
    if (leaveCalls > 2) return route.continue();
    if (leaveCalls === 1) await leaveHeld;
    return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  const sent = page.waitForRequest((request) => new URL(request.url()).pathname === LEAVE_PATH, { timeout: 20_000 });
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await sent;
  await page.evaluate(() => { window.__failSessionReads = false; window.__sameDocument = true; });
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  releaseLeave();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  // A check that nothing more is sent, and nothing reloads, has to wait.
  await page.waitForTimeout(1000);
  expect(leaveCalls, "the leave and its one retry").toBe(2);
  expect(await page.evaluate(() => window.__sameDocument === true), "the page did not reload").toBe(true);
});

test("In flight, a leave from Back still running: the next password submit waits for its reply before the sign-in is sent", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("waitfirst", testInfo), name: "Wyn Wait", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("waitsecond", testInfo), name: "Wes Wait", password: PASSWORD, twoStep: false });
  // The second-step request is held (and abandoned by Back); the leave it causes is held too.
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    await new Promise(() => {});
    void route;
  });
  let releaseLeave;
  const leaveHeld = new Promise((resolve) => { releaseLeave = resolve; });
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    await leaveHeld;
    await route.continue();
  });
  const order = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === "/api/v1/session/sign-in") order.push("sign-in sent"); });
  page.on("response", (response) => { if (new URL(response.url()).pathname === "/api/v1/session/leave-sign-in") order.push("leave answered"); });
  await openSecondStep(page, server.origin, first);
  order.length = 0;
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  const leaveSent = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/v1/session/leave-sign-in");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await leaveSent;
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await afterFrames(page);
  expect(order, "no sign-in sent while the leave runs").toEqual([]);
  releaseLeave();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(order).toEqual(["leave answered", "sign-in sent"]);
});

test("In flight, the leave at Back not confirmed: the next password submit first tries it once more, then signs in", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("unconfirmed", testInfo), name: "Una Confirmed", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("unconfirmednext", testInfo), name: "Ned Next", password: PASSWORD, twoStep: false });
  await holdSecondStepBody(page);
  // The first leave gets no confirmation (a server error); later ones go through.
  let leaveCalls = 0;
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", async (route) => {
    leaveCalls += 1;
    if (leaveCalls === 1) return route.fulfill({ status: 500, body: "" });
    return route.continue();
  });
  const order = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/session/leave-sign-in" || path === "/api/v1/session/sign-in") order.push(path);
  });
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  order.length = 0;
  const unconfirmed = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/leave-sign-in");
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect((await unconfirmed).status()).toBe(500);
  await expect(signInHeading(page)).toBeVisible();
  // The next password submit: the leave is tried again first, then the sign-in is sent.
  await passwordStep(page, second);
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(order, "leave at Back, the retry, then the sign-in").toEqual(["/api/v1/session/leave-sign-in", "/api/v1/session/leave-sign-in", "/api/v1/session/sign-in"]);
});

test("A leave the server does not confirm is kept (SCRUM-293): each later submit and leave tries it again, until its session is ended", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("keptleave", testInfo), name: "Ulla Unended", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("keptleavenext", testInfo), name: "Ivar Next", password: PASSWORD });
  await holdSecondStepBody(page);
  // The first three leaves get no confirmation (a server error); later ones go through.
  const left = [];
  await page.route(isPath(LEAVE_PATH), async (route) => {
    left.push(route.request().postDataJSON().run);
    if (left.length <= 3) return route.fulfill({ status: 500, body: "" });
    return route.continue();
  });
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  const [abandoned] = await cookiesNamed(context, SESSION_COOKIE);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect.poll(() => left.length).toBe(1);
  // Each next submit tries it once more, unconfirmed again, and is not held back.
  await passwordStep(page, second);
  await expect(secondHeading(page)).toBeVisible();
  expect(left).toEqual([left[0], left[0]]);
  const secondSent = await holdRoute(page, SECOND_STEP_PATH);
  await codeField(page).fill((await nextCode(second.secret, second.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await secondSent.reached;
  expect(left).toEqual([left[0], left[0], left[0]]);
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "still alive after three unconfirmed leaves").toBe(true);
  const confirmed = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH && response.request().postDataJSON().run === left[0]);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await confirmed).json()).toEqual({ sessionEnded: true });
  await expect.poll(() => left.length, "both sign-ins are left").toBe(5);
  expect(new Set(left.slice(3)).size).toBe(2);
  expect((await sessionReadWith(playwright, server.origin, abandoned)).signedIn, "the first session is ended").toBe(false);
});

// Story 1.6, spec 5: the sign-in page's leftovers from story 1.5's review rounds 4 and 5
// (deferred-intake rows 22 to 28; row 29 is a record of repeated runs in the spec file, not a test
// here; D-13 and ruling 1 of 2026-11-26). Each test's page keeps this
// file's own address (`addressFor`, set in `beforeEach`; test-addresses.mjs says why this file
// keeps it).

const LEAVE_PATH = "/api/v1/session/leave-sign-in";
const SIGN_IN_PATH = "/api/v1/session/sign-in";
const isPath = (path) => (url) => new URL(url).pathname === path;

/**
 * Session reads and sign-out replies the test can steer, for the stale-read rows. Call before the
 * page loads.
 * - `window.__holdNextSessionRead = true`: the next session read goes to the server and is answered
 *   there, but the page gets the reply only at `window.__releaseHeldRead()`. `window.__heldRead`
 *   records what the server answered (`signedIn`), the read's abort signal (`abortedAtRelease`, so a
 *   test can show the read was still live: `readSession` gives up after 5 seconds and answers
 *   "cannot be checked", which the page ignores whatever the fix), `appDrawnAtRelease` (whether the
 *   app's account name was on screen at release, so a test can show its release came before React
 *   drew the change it is racing) and `read` once the page has read its body. The reply the page
 *   gets is read in microtasks only, never waiting on a task.
 * - `window.__releaseAfterSignOutRead = true`: the next sign-out reply, once the page reads its body,
 *   releases the held read 200 microtask turns later: after the page has acted on the leave's
 *   confirmation (all of it in microtasks) but before React commits the render that follows (a task),
 *   which is the window under a frame that review round 5 left (its triage row T14).
 * - `window.__releaseAfterNextRead = true`: the same, after the next session read that is not held
 *   (the one `onSignedIn` makes).
 * - `window.__leavesRead` counts the leave and sign-out replies whose body the page has read.
 */
async function steerSessionReads(page) {
  await page.addInitScript(() => {
    const realFetch = window.fetch.bind(window);
    // A reply whose body is read without waiting on a task.
    const settled = (status, data, onRead = () => {}) => ({
      status,
      ok: status >= 200 && status < 300,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => { onRead(); return data; },
      text: async () => { onRead(); return JSON.stringify(data); },
    });
    const releaseSoon = () => {
      (async () => {
        for (let turn = 0; turn < 200; turn += 1) await null;
        window.__releaseHeldRead?.();
      })();
    };
    window.fetch = async (input, init = {}) => {
      const path = new URL(typeof input === "string" ? input : input.url, location.href).pathname;
      if (path === "/api/v1/session" && window.__holdNextSessionRead) {
        window.__holdNextSessionRead = false;
        const real = await realFetch(input, init);
        const data = await real.json();
        const held = { signedIn: data.signedIn, signal: init.signal, abortedAtRelease: null, appDrawnAtRelease: null, read: false };
        window.__heldRead = held;
        return new Promise((resolve) => {
          window.__releaseHeldRead = () => {
            window.__releaseHeldRead = null;
            held.abortedAtRelease = held.signal?.aborted === true;
            held.appDrawnAtRelease = document.querySelector('[data-testid="account-name"]') !== null;
            resolve(settled(real.status, data, () => { held.read = true; }));
          };
        });
      }
      if (path === "/api/v1/session" && window.__releaseAfterNextRead) {
        window.__releaseAfterNextRead = false;
        const real = await realFetch(input, init);
        const data = await real.json();
        return settled(real.status, data, releaseSoon);
      }
      if (path === "/api/v1/session/sign-out" || path === "/api/v1/session/leave-sign-in") {
        const release = window.__releaseAfterSignOutRead === true;
        window.__releaseAfterSignOutRead = false;
        const real = await realFetch(input, init);
        const text = await real.text();
        const counted = () => { window.__leavesRead = (window.__leavesRead ?? 0) + 1; if (release) releaseSoon(); };
        return { status: real.status, ok: real.ok, headers: real.headers, text: async () => { counted(); return text; }, json: async () => { counted(); return JSON.parse(text); } };
      }
      return realFetch(input, init);
    };
  });
}

/** Waits until the page has read the body of its `count`th leave reply, then for two frames and a task. */
async function afterLeaveRead(page, count = 1) {
  await page.waitForFunction((wanted) => (window.__leavesRead ?? 0) >= wanted, count);
  await afterFrames(page);
}

/** Releases the held session read, waits until the page has read it, and says whether it was still live. */
async function releaseHeldRead(page) {
  await page.evaluate(() => window.__releaseHeldRead());
  await page.waitForFunction(() => window.__heldRead?.read === true);
  await afterFrames(page);
  expect(await page.evaluate(() => window.__heldRead.abortedAtRelease), "the held read was still live when released").toBe(false);
}

/** Starts the tab's visibility check (D-16) with its session read held; answers what the server said. */
async function heldVisibilityRead(page) {
  await page.evaluate(() => { window.__heldRead = undefined; window.__holdNextSessionRead = true; });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForFunction(() => window.__heldRead !== undefined);
  return page.evaluate(() => window.__heldRead.signedIn);
}

/**
 * Holds a route until the returned `release()`; `reached` settles when the request arrives. With
 * `fulfil`, the held request is answered with it instead of going to the server.
 */
async function holdRoute(page, path, { fulfil } = {}) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const reached = new Promise((resolve) => { arrived = resolve; });
  await page.route(isPath(path), async (route) => {
    arrived();
    await held;
    try {
      if (fulfil) await route.fulfill(fulfil);
      else await route.continue();
    } catch { /* aborted by the page */ }
  });
  return { release, reached };
}

/** Counts the page's `load` events from now on. */
function countLoads(page) {
  const loads = [];
  page.on("load", () => loads.push(Date.now()));
  return loads;
}

/**
 * Waits, so a reload asked for by what the test just did has time to start, then checks that none
 * happened: no `load` since `countLoads`, and the document still the one the caller marked with
 * `window.__notReloaded = true`.
 */
async function expectNotReloaded(page, loads) {
  await page.waitForTimeout(1000);
  expect(loads, "the page was not reloaded").toHaveLength(0);
  expect(await page.evaluate(() => window.__notReloaded === true), "the same document").toBe(true);
}

/**
 * Makes the page's leave go to the real server and come back with its headers (and so its
 * cookie changes) at once, while its body is held until `window.__releaseLeaveBody()`; while
 * `window.__holdLeaveBody` is set. `window.__leaveHeaders` counts the held replies' headers.
 */
async function holdLeaveBody(page) {
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname !== path || !window.__holdLeaveBody) return realFetch(input, init);
      window.__holdLeaveBody = false;
      const real = await realFetch(input, init);
      const text = await real.text();
      let release;
      window.__releaseLeaveBody = () => release?.();
      const body = new ReadableStream({
        start(controller) {
          release = () => { try { controller.enqueue(new TextEncoder().encode(text)); controller.close(); } catch { /* errored */ } };
          init.signal?.addEventListener("abort", () => { try { controller.error(new DOMException("aborted", "AbortError")); } catch { /* closed */ } });
        },
      });
      window.__leaveHeaders = (window.__leaveHeaders ?? 0) + 1;
      return new Response(body, { status: real.status, headers: real.headers });
    };
  }, LEAVE_PATH);
}

test("Spec 5 (1), row 22: a code submit waiting for the failed-read leave sends no code once the page has gone (the app opened); the leave's confirmation then reloads", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5gone", testInfo), name: "Gwen Gone", password: PASSWORD });
  await cutSecondStepAndFailReads(page);
  const leaving = await holdRoute(page, LEAVE_PATH);
  const secondSteps = countSecondStepRequests(page);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await leaving.reached;
  await page.evaluate(() => { window.__failSessionReads = false; });
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  // A code submit waits for the running leave.
  await codeField(page).fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  // The visibility check finds the session the browser still holds: the app opens and the page goes.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  const reloaded = page.waitForEvent("load");
  leaving.release();
  await reloaded;
  await expect(signInHeading(page)).toBeVisible();
  expect(secondSteps, "the waiting code was never sent").toHaveLength(1);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
});

test("Spec 5 (2) and (5), rows 23 and 26: the retried leave confirmed after the app has opened reloads the page, and the password submit that waited for it sends no sign-in", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("s5retry", testInfo), name: "Rita Retried", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("s5retrynext", testInfo), name: "Nico Next", password: PASSWORD, twoStep: false });
  await holdSecondStepBody(page);
  // Back's leave gets no confirmation; the one retry is held.
  let leaveCalls = 0;
  let releaseRetry;
  const retryHeld = new Promise((resolve) => { releaseRetry = resolve; });
  let retryArrived;
  const retryReached = new Promise((resolve) => { retryArrived = resolve; });
  await page.route(isPath(LEAVE_PATH), async (route) => {
    leaveCalls += 1;
    if (leaveCalls === 1) return route.fulfill({ status: 500, body: "" });
    retryArrived();
    await retryHeld;
    return route.continue();
  });
  const signIns = countRequests(page, SIGN_IN_PATH);
  await openSecondStep(page, server.origin, first);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  const unconfirmed = page.waitForResponse((response) => isPath(LEAVE_PATH)(response.url()));
  await page.getByRole("button", { name: "Back to sign in" }).click();
  expect((await unconfirmed).status()).toBe(500);
  await expect(signInHeading(page)).toBeVisible();
  signIns.length = 0;
  // The next password submit tries the leave once more first; that retry is held.
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await retryReached;
  // The visibility check finds the first account's session, still in the browser: the app opens.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("account-name")).toHaveText(first.name);
  const reloaded = page.waitForEvent("load");
  releaseRetry();
  await reloaded;
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  expect(signIns, "the password submit sent no sign-in once the page had gone").toEqual([]);
  expect(leaveCalls, "the leave and one retry").toBe(2);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
});

test("Spec 5 (2b), row 28: the page going while a correct code's reply is held ends that session with endLeftSession; its confirmation after the app has opened reloads the page", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5left", testInfo), name: "Leif Left", password: PASSWORD });
  await holdSecondStepBody(page);
  const leaving = await holdRoute(page, LEAVE_PATH);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toHaveLength(1);
  // The visibility check finds the stored session: the app opens, and the page, going while its
  // second step is in flight, abandons it and ends that session (`endLeftSession`).
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await leaving.reached;
  const reloaded = page.waitForEvent("load");
  leaving.release();
  await reloaded;
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
});

test("A leave that ended no session tells the app nothing: the page going while a code is still on its way leaves it, and another sign-in's app is not reloaded", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5none", testInfo), name: "Siv Unsent", password: PASSWORD });
  const kept = await accountThroughApi(playwright, server.origin, { email: emailFor("s5nonekept", testInfo), name: "Kai Kept", password: PASSWORD, twoStep: false });
  // The code never reaches the server, so this sign-in makes no session.
  const sending = await holdRoute(page, SECOND_STEP_PATH);
  const leaving = await holdRoute(page, LEAVE_PATH);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await sending.reached;
  await signInElsewhere(context, playwright, server.origin, kept, testInfo);
  await page.evaluate(() => { window.__notReloaded = true; document.dispatchEvent(new Event("visibilitychange")); });
  await expect(page.getByTestId("account-name")).toHaveText(kept.name);
  await leaving.reached;
  const loads = countLoads(page);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  leaving.release();
  const reply = await answered;
  await expectNotReloaded(page, loads);
  expect(await reply.json()).toEqual({ sessionEnded: false });
  await expect(page.getByTestId("account-name")).toHaveText(kept.name);
});

test("Spec 5 (3), row 24: a code submit waits for the failed-read leave's body, not its headers; the code is sent once the body has arrived", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5bodycode", testInfo), name: "Bodil Code", password: PASSWORD });
  await cutSecondStepAndFailReads(page);
  await holdLeaveBody(page);
  const secondSteps = countSecondStepRequests(page);
  await openSecondStep(page, server.origin, account);
  await page.evaluate(() => { window.__holdLeaveBody = true; });
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__leaveHeaders ?? 0) >= 1, null, { timeout: 20_000 });
  await page.evaluate(() => { window.__failSessionReads = false; });
  await expect(page.locator('[role="alert"]')).toHaveText("Sign-in could not be completed. Try again.");
  await codeField(page).fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  await afterFrames(page);
  await page.waitForTimeout(500);
  expect(secondSteps, "no code sent while the leave's body is held").toHaveLength(1);
  const retried = page.waitForResponse((response) => isPath(SECOND_STEP_PATH)(response.url()));
  await page.evaluate(() => window.__releaseLeaveBody());
  expect((await retried).status()).toBe(401);
  expect(secondSteps, "then one").toHaveLength(2);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText(EXPIRED);
});

test("Spec 5 (3), row 24: a password submit after Back waits for Back's leave body, not its headers; one sign-in is sent once the body has arrived", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("s5bodyfirst", testInfo), name: "Bo Body", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("s5bodysecond", testInfo), name: "Bea Body", password: PASSWORD, twoStep: false });
  await holdLeaveBody(page);
  // The second step is held and never answered (Back abandons it).
  await page.route(isPath(SECOND_STEP_PATH), async (route) => {
    await new Promise(() => {});
    void route;
  });
  const signIns = countRequests(page, SIGN_IN_PATH);
  await openSecondStep(page, server.origin, first);
  signIns.length = 0;
  await page.evaluate(() => { window.__holdLeaveBody = true; });
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.waitForFunction(() => (window.__leaveHeaders ?? 0) >= 1);
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await afterFrames(page);
  await page.waitForTimeout(500);
  expect(signIns, "no sign-in sent while the leave's body is held").toEqual([]);
  await page.evaluate(() => window.__releaseLeaveBody());
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(signIns, "then one").toHaveLength(1);
});

test("Spec 5 (4a), row 25: a visibility read that found the session before Back's leave was confirmed does not open the app when it arrives after the confirmation", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5backread", testInfo), name: "Bach Read", password: PASSWORD });
  await holdSecondStepBody(page);
  await steerSessionReads(page);
  const leaving = await holdRoute(page, LEAVE_PATH);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await leaving.reached;
  expect(await heldVisibilityRead(page), "the held read found the session").toBe(true);
  leaving.release();
  await afterLeaveRead(page);
  await releaseHeldRead(page);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(signInHeading(page)).toBeVisible();
  await expectSignedOut(context, server.origin);
});

test("Spec 5 (4), row 25, ruling 1: a visibility read that found the session before Back's leave was sent does not open the app when it arrives while that leave runs; nothing reloads", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5sendread", testInfo), name: "Sandor Send", password: PASSWORD });
  await holdSecondStepBody(page);
  await steerSessionReads(page);
  const leaving = await holdRoute(page, LEAVE_PATH);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  // Started before Back, so before its leave is sent.
  expect(await heldVisibilityRead(page), "the held read found the session").toBe(true);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await leaving.reached;
  await page.evaluate(() => { window.__notReloaded = true; });
  const loads = countLoads(page);
  // Released while the leave runs, before its confirmation: only the bump at its sending retires it.
  await releaseHeldRead(page);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(signInHeading(page)).toBeVisible();
  leaving.release();
  await afterLeaveRead(page);
  await expectNotReloaded(page, loads);
  await expect(signInHeading(page)).toBeVisible();
  await expectSignedOut(context, server.origin);
});

test("Spec 5 (4b), row 25: a visibility read that found the session before the retried leave was confirmed does not open the app when it arrives after the confirmation; the waiting sign-in then opens it", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await accountThroughApi(playwright, server.origin, { email: emailFor("s5retryread", testInfo), name: "Rhea Read", password: PASSWORD });
  const second = await accountThroughApi(playwright, server.origin, { email: emailFor("s5retryreadnext", testInfo), name: "Nils Read", password: PASSWORD, twoStep: false });
  await holdSecondStepBody(page);
  await steerSessionReads(page);
  let leaveCalls = 0;
  let releaseRetry;
  const retryHeld = new Promise((resolve) => { releaseRetry = resolve; });
  let retryArrived;
  const retryReached = new Promise((resolve) => { retryArrived = resolve; });
  await page.route(isPath(LEAVE_PATH), async (route) => {
    leaveCalls += 1;
    if (leaveCalls === 1) return route.fulfill({ status: 500, body: "" });
    retryArrived();
    await retryHeld;
    return route.continue();
  });
  await openSecondStep(page, server.origin, first);
  // The sign-in that follows the retry is held too, so the read is released while the sign-in page still shows.
  const signIn = await holdRoute(page, SIGN_IN_PATH);
  await codeField(page).fill((await nextCode(first.secret, first.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await afterLeaveRead(page, 1);
  await page.getByLabel("Email").fill(second.email);
  await passwordField(page).fill(second.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await retryReached;
  expect(await heldVisibilityRead(page), "the held read found the first account's session").toBe(true);
  releaseRetry();
  await afterLeaveRead(page, 2);
  await signIn.reached;
  await releaseHeldRead(page);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(signInHeading(page)).toBeVisible();
  signIn.release();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
});

test("Spec 5 (4c), row 25: a leave that is not confirmed does not tell the app the session ended: with the app opened meanwhile, it stays, unreloaded", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5unconfirmed", testInfo), name: "Ursa Unconfirmed", password: PASSWORD });
  await holdSecondStepBody(page);
  await steerSessionReads(page);
  const leaving = await holdRoute(page, LEAVE_PATH, { fulfil: { status: 500, body: "" } });
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await leaving.reached;
  // A read started after the leave was sent finds the session: the app opens.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await page.evaluate(() => { window.__notReloaded = true; });
  const loads = countLoads(page);
  leaving.release();
  await afterLeaveRead(page);
  await expectNotReloaded(page, loads);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
});

test("Spec 5 (6), row 27: a reviewer link arriving by a hash change after Back, then Back's leave confirmed: no reload, the review stays", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5hashback", testInfo), name: "Hasse Back", password: PASSWORD });
  await steerSessionReads(page);
  await page.route(isPath(SECOND_STEP_PATH), async (route) => {
    await new Promise(() => {});
    void route;
  });
  const leaving = await holdRoute(page, LEAVE_PATH);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await leaving.reached;
  await page.evaluate((link) => { window.__notReloaded = true; location.hash = link; }, `review=${"a".repeat(32)}.${"b".repeat(64)}`);
  const review = page.getByRole("heading", { name: /^(Review unavailable|Opening revision review)$/ });
  await expect(review).toBeVisible();
  const loads = countLoads(page);
  leaving.release();
  await afterLeaveRead(page);
  await expectNotReloaded(page, loads);
  await expect(review).toBeVisible();
});

test("Spec 5 (6), row 27: a reviewer link arriving by a hash change while a code is being checked, then endLeftSession's leave confirmed: no reload, the review stays", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5hashleft", testInfo), name: "Hasse Left", password: PASSWORD });
  await steerSessionReads(page);
  await page.route(isPath(SECOND_STEP_PATH), async (route) => {
    await new Promise(() => {});
    void route;
  });
  const leaving = await holdRoute(page, LEAVE_PATH);
  await openSecondStep(page, server.origin, account);
  await codeField(page).fill((await nextCode(account.secret, account.step)).code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  await page.evaluate((link) => { window.__notReloaded = true; location.hash = link; }, `review=${"a".repeat(32)}.${"b".repeat(64)}`);
  const review = page.getByRole("heading", { name: /^(Review unavailable|Opening revision review)$/ });
  await expect(review).toBeVisible();
  // The page went with its second step in flight: abandoned and left.
  await leaving.reached;
  const loads = countLoads(page);
  leaving.release();
  await afterLeaveRead(page);
  await expectNotReloaded(page, loads);
  await expect(review).toBeVisible();
});

test("Spec 5 (7), row 28: a visibility read held across the account menu's confirmed sign-out, its answer arriving before the sign-in page is drawn, is ignored; the sign-in page stays", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5menu", testInfo), name: "Mena Menu", password: PASSWORD, twoStep: false });
  await steerSessionReads(page);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await passwordStep(page, account);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  expect(await heldVisibilityRead(page), "the held read found the session").toBe(true);
  await page.evaluate(() => { window.__releaseAfterSignOutRead = true; });
  await page.locator(".account-trigger").click();
  await expect(page.getByRole("group", { name: "Account" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForFunction(() => window.__heldRead?.read === true);
  await afterFrames(page);
  expect(await page.evaluate(() => window.__heldRead.abortedAtRelease), "the held read was still live when released").toBe(false);
  // Released before React drew the sign-in page, so inside the window this test is for (the D-16
  // effect's clean-up drops the read once the change is drawn).
  expect(await page.evaluate(() => window.__heldRead.appDrawnAtRelease), "the app was still drawn at release").toBe(true);
  await expect(signInHeading(page)).toBeVisible();
  await afterFrames(page);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(signInHeading(page)).toBeVisible();
});

test("Spec 5 (7b), row 28: a visibility read held across a sign-in on the sign-in page, its answer arriving after the sign-in's reply, is ignored; the app opens once, from the sign-in's own read", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("s5signin", testInfo), name: "Sina Signin", password: PASSWORD, twoStep: false });
  await steerSessionReads(page);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  // The sign-in is held until the visibility read has been answered (signed out, before the sign-in).
  const signIn = await holdRoute(page, SIGN_IN_PATH);
  await page.getByLabel("Email").fill(account.email);
  await passwordField(page).fill(account.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await signIn.reached;
  expect(await heldVisibilityRead(page), "the held read found no session").toBe(false);
  // Released 200 microtask turns after the page has read the sign-in's own session read.
  await page.evaluate(() => { window.__releaseAfterNextRead = true; });
  signIn.release();
  await page.waitForFunction(() => window.__heldRead?.read === true);
  await afterFrames(page);
  expect(await page.evaluate(() => window.__heldRead.abortedAtRelease), "the held read was still live when released").toBe(false);
  // Released before React drew the app, so inside the window this test is for.
  expect(await page.evaluate(() => window.__heldRead.appDrawnAtRelease), "the app was not yet drawn at release").toBe(false);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await afterFrames(page);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(signInHeading(page)).toHaveCount(0);
});


test("In flight, Back to sign in while sending: the button reads Checking…, a second click and a mode switch do nothing, and Back to sign in leaves a usable password form, the held reply abandoned", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("inflight", testInfo), name: "Ivan Inflight", password: PASSWORD });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrived;
  const routed = new Promise((resolve) => { arrived = resolve; });
  // Since review round 2 "Back to sign in" aborts the request, so the fulfil finds nothing to
  // answer; `answered` settles once it has been tried either way.
  let answered;
  const answerTried = new Promise((resolve) => { answered = resolve; });
  await page.route((url) => new URL(url).pathname === SECOND_STEP_PATH, async (route) => {
    arrived();
    await held;
    try {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "second_step_code_wrong", message: CODE_WRONG } }),
      });
    } catch {
      // Aborted by the page.
    } finally {
      answered();
    }
  });
  await openSecondStep(page, server.origin, account);
  const sent = countSecondStepRequests(page);
  await codeField(page).fill(wrongCode(account.secret));
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await routed;
  const checking = page.getByRole("button", { name: "Checking…" });
  await expect(checking).toHaveAttribute("aria-disabled", "true");
  // Forced: Playwright waits for an aria-disabled button to become usable before clicking, which
  // here would last until the page's 30-second deadline.
  await checking.click({ force: true });
  await page.getByRole("button", { name: "Use a recovery code" }).click();
  await expect(codeField(page)).toBeVisible();
  await expect(recoveryField(page)).toHaveCount(0);
  expect(sent, "one second-step request").toHaveLength(1);

  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(signInHeading(page)).toBeVisible();
  release();
  await answerTried;
  await afterFrames(page);
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.locator('[role="alert"]')).toHaveText("");
  await expect(recoveryField(page)).toHaveCount(0);
  await expect(passwordField(page)).toBeFocused();
  const signIn = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(signIn).not.toHaveAttribute("aria-disabled", "true");
  await expect(signIn).toHaveText("Sign in");
  expect(sent, "still one second-step request").toHaveLength(1);
});

test("Reload: reloading on the second step shows the sign-in page again", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("reload", testInfo), name: "Remy Reload", password: PASSWORD });
  await openSecondStep(page, server.origin, account);
  await page.reload();
  await expect(signInHeading(page)).toBeVisible();
  await expect(secondHeading(page)).toHaveCount(0);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await expect(page.getByLabel("Email")).toHaveValue("");
});

test("Two-step off: an account without it signs in straight to the app, with no second step", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await accountThroughApi(playwright, server.origin, { email: emailFor("off", testInfo), name: "Otto Off", password: PASSWORD, twoStep: false });
  const sent = countSecondStepRequests(page);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await passwordStep(page, account);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect(secondHeading(page)).toHaveCount(0);
  expect(sent).toEqual([]);
});
