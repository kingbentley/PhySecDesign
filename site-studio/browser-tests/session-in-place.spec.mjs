import { expect, test } from "@playwright/test";
import { BACKDROP_COLOUR, expectBackdropColours } from "./backdrop-helpers.mjs";
import { countHandledReplies } from "./handled-replies.mjs";
import { signInServers } from "./playwright.config.mjs";
import { PROTOTYPE_PATH, answerPrototypeProject } from "./project-test-helpers.mjs";
import { openInvitePanel } from "./invite-helpers.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import {
  SIGN_IN_ADMIN,
  accountThroughApi,
  completeSetupThroughApi,
  currentCode,
  emailFor as emailForSpec,
  expectAccessible,
  nextCode,
  signInWithRecoveryCode,
  turnOnThroughApi,
} from "./two-step-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { NO_ANSWER, answerInTurn, expectNoneSentByItself, refusalFor } from "./answer-in-turn.mjs";

// Signing in again in place (story 1.6, spec 7a1; criteria 12 and 13; D-10, D-12, D-13; SPEC.md's
// "The session on the page", events E3, E6, E7 and E10) against the real built Worker, on the first
// sign-in server of each project. A session is ended under an open page through the API from a
// separate request context (the browser keeps its cookie), and the tab is hidden and shown, which
// runs the page's visibility read. Each test makes its own accounts through invitations, with
// emails no other spec uses. A `window` marker set before the session ends shows that the page did
// not reload. Tests that leave a counted failure send their own address (test-addresses.mjs).
// Every password here is made up for the test; none is printed.

// One at a time (the config's single worker), as each server holds one installation; not "serial",
// since every test makes its own accounts and does not depend on another, so one failure does not
// skip the rest. Each sign-in runs a slow scrypt hash.
test.describe.configure({ timeout: 150_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "an in-place tester's long passphrase";
const WRONG_PASSWORD = "not this person's passphrase at all";
const SESSION_PATH = "/api/v1/session";
const SIGN_IN_PATH = "/api/v1/session/sign-in";
const SECOND_STEP_PATH = "/api/v1/session/second-step";
const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;
const ENDED_HEADING = "Your session has ended";
const ENDED_TEXT = "Sign in again to carry on. What you were doing is kept on this page.";
const CHUNK_FAILED = "The sign-in form could not be loaded. Check the connection and try again.";
const TYPED_NAME = "A name typed and not yet saved";

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "inplace");
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const myAccount = (page) => page.getByRole("dialog", { name: "My account" });
const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SIGN_IN_ADMIN.installationName}` });
const matchers = new Map();
/** One matcher per path and method, so `page.unroute` removes what `page.route` added. */
const pathIs = (path, method = null) => {
  const key = `${method ?? "*"} ${path}`;
  if (!matchers.has(key)) {
    matchers.set(key, (url) => new URL(url).pathname === path);
  }
  return matchers.get(key);
};

/** Lets the page finish what it was doing: two animation frames and a task. */
async function settlePage(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

async function cookiesNamed(context, pattern) {
  return (await context.cookies()).filter((cookie) => pattern.test(cookie.name));
}

/** Ends the browser's session through the API from a separate request context; the browser keeps its cookie. */
async function endSessionThroughApi(playwright, context, origin) {
  const [session] = await cookiesNamed(context, SESSION_COOKIE);
  expect(session, "the browser holds a session cookie").toBeTruthy();
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/session/sign-out`, {
      headers: { origin, ...APP, cookie: `${session.name}=${session.value}` },
      data: {},
    });
    expect(reply.status(), "ending the session through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/** A standard account made through an invitation (with `twoStep`, two-step verification on). */
async function newAccount(playwright, server, testInfo, label, name, { twoStep = false } = {}) {
  return accountThroughApi(playwright, server.origin, { email: emailFor(label, testInfo), name, password: PASSWORD, twoStep, confirmPreviousStep: true });
}

/** Signs `page` in on the full sign-in page with the password and waits for the app. */
async function signIn(page, origin, account, path = "/") {
  await page.goto(`${origin}${path}`);
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
}

/** Signs the browser context in through the API with the password and a recovery code (two-step on). */
async function signInContextWithRecoveryCode(context, origin, account, recoveryCode) {
  const headers = { origin, ...APP };
  const first = await context.request.post(`${origin}${SIGN_IN_PATH}`, { headers, data: { email: account.email, password: account.password } });
  expect(first.status(), "the password through the API").toBe(200);
  const second = await context.request.post(`${origin}${SECOND_STEP_PATH}`, { headers, data: { method: "recovery", code: recoveryCode } });
  expect(second.status(), "the recovery code through the API").toBe(200);
}

/** The requests to the API the test's page has sent and not yet had the whole reply to. */
const inFlight = new WeakMap();

test.beforeEach(({ page }) => {
  const open = new Set();
  inFlight.set(page, open);
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/api/")) open.add(request); });
  page.on("requestfinished", (request) => open.delete(request));
  page.on("requestfailed", (request) => open.delete(request));
});

/**
 * Waits until My account, just opened, has nothing left on its way: the access-token list, read last, is shown, and no
 * request of the page's is unanswered. A test then changes the browser's session behind the page. A request still on
 * its way at that moment is refused `not_signed_in`, and the page reads the session and moves on by itself, before
 * the step the test is about (the list's read did so in WebKit, E1 and E11).
 */
async function myAccountSettled(page) {
  const tokens = myAccount(page).getByTestId("access-tokens");
  await expect(tokens).toBeVisible();
  await expect(tokens).not.toHaveAttribute("aria-busy");
  await expect.poll(() => inFlight.get(page)?.size ?? 0, "requests of the page still unanswered").toBe(0);
}

/** Opens My account from the account menu and types a name, which stays unsaved. */
async function typeNameInMyAccount(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page)).toBeVisible();
  const name = myAccount(page).getByLabel("Name", { exact: true });
  await expect(name).toBeVisible();
  await myAccountSettled(page);
  await name.fill(TYPED_NAME);
}

/** Marks the current document, so a reload is seen (the mark goes with the document). */
async function markDocument(page) {
  await page.evaluate(() => { window.__notReloaded = true; });
}

async function documentMarked(page) {
  return page.evaluate(() => window.__notReloaded === true);
}

/** Hides the tab, ends the session elsewhere, and shows the tab again: the visibility read runs. */
async function endSessionUnderPage(page, playwright, origin) {
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, page.context(), origin);
  await setVisibility(page, "visible");
}

/** What My account's Name field holds, read from the page whether or not it is hidden from assistive technology. */
async function typedName(page) {
  return page.evaluate(() => {
    const label = [...document.querySelectorAll(".my-account-panel label")].find((element) => element.textContent === "Name");
    return label ? document.getElementById(label.htmlFor)?.value ?? null : null;
  });
}

/** The session-ended dialog covers the page with an opaque backdrop, and everything else under the body is inert and hidden. */
async function expectNothingBehind(page) {
  const found = await page.evaluate(() => {
    const backdrop = document.querySelector('[data-testid="session-ended"]');
    if (!backdrop) return null;
    const rect = backdrop.getBoundingClientRect();
    const points = [];
    for (const x of [0.02, 0.5, 0.98]) for (const y of [0.02, 0.5, 0.98]) points.push([Math.floor(innerWidth * x), Math.floor(innerHeight * y)]);
    const others = [...document.body.children].filter((child) => child !== backdrop && !["SCRIPT", "STYLE", "LINK", "TEMPLATE"].includes(child.tagName));
    return {
      background: getComputedStyle(backdrop).backgroundColor,
      opacity: getComputedStyle(backdrop).opacity,
      covers: rect.left <= 0 && rect.top <= 0 && rect.right >= innerWidth && rect.bottom >= innerHeight,
      hits: points.map(([x, y]) => backdrop.contains(document.elementFromPoint(x, y))),
      others: others.map((child) => ({ id: child.id || child.className, inert: child.hasAttribute("inert"), hidden: child.getAttribute("aria-hidden") })),
    };
  });
  expect(found, "the session-ended dialog's backdrop").not.toBeNull();
  expect(found.background, "the backdrop is opaque").toBe(BACKDROP_COLOUR);
  await expectBackdropColours(page, page.locator('[data-testid="session-ended"]'));
  expect(found.opacity).toBe("1");
  expect(found.covers, "the backdrop covers the viewport").toBe(true);
  expect(found.hits, "every point of the viewport is the dialog's").toEqual(Array(9).fill(true));
  expect(found.others.length, "the app and the portals are under the body").toBeGreaterThan(0);
  for (const other of found.others) expect(other, "inert and hidden").toMatchObject({ inert: true, hidden: "true" });
}

/** Counts the GET requests the page sends to `path` from now on. */
function countGets(page, path) {
  let count = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === path) count += 1;
  });
  return () => count;
}

/** Holds every request `matches` until `release()`; `arrived` settles at the first. */
function holdRoute(page, matches) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrive;
  const arrived = new Promise((resolve) => { arrive = resolve; });
  const ready = page.route(matches, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    arrive();
    await held;
    await route.continue().catch(() => {});
  });
  return { ready, arrived, release: () => release() };
}

/**
 * The page's second-step fetches go to the real server and complete (the browser stores the
 * session cookie), but while `window.__holdSecondStep` is true the page gets the body only at
 * `window.__releaseBody()`; the page's abort errors it (story 1.5's `holdSecondStepBody`, with a
 * switch, so the same page can then sign in again with the reply let through).
 */
async function holdSecondStepBody(page) {
  await page.addInitScript((path) => {
    const realFetch = window.fetch.bind(window);
    window.__holdSecondStep = true;
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname !== path || !window.__holdSecondStep) return realFetch(input, init);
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

/** Signs in with the password in the session-ended dialog (and nothing more). */
async function passwordInDialog(page, account, password = account.password) {
  const dialog = endedDialog(page);
  await dialog.getByLabel("Email").fill(account.email);
  await dialog.getByLabel("Password").fill(password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
}

test.beforeEach(async ({ request }, testInfo) => {
  await completeSetupThroughApi(request, servers(testInfo)[0]);
});

test("Criterion 12: a session ended under My account asks to sign in again in place, over the mounted app behind an opaque backdrop, with My account and the typed name kept (axe)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "ended", "Edda Ended");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  await expect(dialog.getByRole("heading", { name: ENDED_HEADING })).toBeFocused();
  await expect(dialog.getByText(ENDED_TEXT)).toBeVisible();
  await expect(dialog.getByLabel("Email")).toBeVisible();
  await expect(dialog.getByLabel("Password")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Sign out" })).toBeVisible();
  // The page's own heading and title are not shown in the dialog.
  await expect(signInHeading(page)).toHaveCount(0);
  expect(await page.title()).not.toBe("Sign in · Site Survey Design");
  // Nothing behind is readable; the app and My account are still mounted, the name still typed.
  await expectNothingBehind(page);
  await expect(page.locator(".my-account-panel")).toHaveCount(1);
  await expect(page.getByTestId("account-name")).toHaveCount(1);
  expect(await typedName(page)).toBe(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: '[data-testid="session-ended"]' });
  await expectAccessible(page);
});

test("The account menu open under the dialog stays, and focus returns to its item after signing in again (SCRUM-290)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "menu", "Mina Menu");
  await signIn(page, server.origin, account);
  await page.locator(".account-trigger").click();
  const menu = page.getByRole("group", { name: "Account" });
  const item = menu.getByRole("button", { name: "My account" });
  await item.focus();
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page).getByRole("heading", { name: ENDED_HEADING })).toBeFocused();
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(menu).toBeVisible();
  await expect(item).toBeFocused();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Criterion 13: signing in again in place as the same account closes the dialog; the typed name is still there and Save stores it", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "same", "Sami Same");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  const panel = myAccount(page);
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await expect(page.locator("#root")).not.toHaveAttribute("inert", /.*/);
  await panel.getByRole("button", { name: "Save name" }).click();
  await expect(panel.getByText("Name saved.")).toBeVisible();
  const session = await page.context().request.get(`${server.origin}${SESSION_PATH}`);
  expect((await session.json()).name, "the session read shows the saved name").toBe(TYPED_NAME);
  await expect(page.getByTestId("account-name")).toHaveText(TYPED_NAME);
  // My account, back on top (the app behind it has axe findings of its own, outside this story).
  await expectAccessible(page, ".my-account-panel");
});

test("Criterion 12, two-step in place: the second step shows in the dialog; Back to sign in returns to the dialog's password form; a code signs in and the typed name is kept", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "twostep", "Tove Twostep", { twoStep: true });
  await signInContextWithRecoveryCode(page.context(), server.origin, account, account.recoveryCodes[0]);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await passwordInDialog(page, account);
  await expect(dialog.getByRole("heading", { name: "Two-step verification" })).toBeFocused();
  await expect(dialog.getByLabel("Code")).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Back to sign in" }).click();
  await expect(dialog.getByLabel("Password")).toBeFocused();
  await expect(dialog.getByLabel("Email")).toHaveValue(account.email);
  await dialog.getByLabel("Password").fill(account.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog.getByLabel("Code")).toBeVisible();
  await dialog.getByLabel("Code").fill((await nextCode(account.secret, account.step)).code);
  await dialog.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Held second step, Back: Back to sign in while the second step's reply is held leaves that sign-in without reloading; the same account then signs in and the typed name is still there", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "held", "Hedda Held", { twoStep: true });
  await signInContextWithRecoveryCode(context, server.origin, account, account.recoveryCodes[0]);
  await holdSecondStepBody(page);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await passwordInDialog(page, account);
  await dialog.getByRole("button", { name: "Use a recovery code" }).click();
  await dialog.getByLabel("Recovery code").fill(account.recoveryCodes[1]);
  await dialog.getByRole("button", { name: "Sign in with recovery code" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  const left = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/leave-sign-in", { timeout: 20_000 });
  await dialog.getByRole("button", { name: "Back to sign in" }).click();
  expect(await (await left).json(), "the leave ends the session").toEqual({ sessionEnded: true });
  await settlePage(page);
  await expect(dialog.getByLabel("Password")).toBeFocused();
  expect(await documentMarked(page), "leaving did not reload the page").toBe(true);
  expect(await typedName(page)).toBe(TYPED_NAME);
  await page.evaluate(() => { window.__holdSecondStep = false; });
  await dialog.getByLabel("Password").fill(account.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await dialog.getByRole("button", { name: "Use a recovery code" }).click();
  await dialog.getByLabel("Recovery code").fill(account.recoveryCodes[2]);
  await dialog.getByRole("button", { name: "Sign in with recovery code" }).click();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Sign out after an unconfirmed leave (SCRUM-293): the dialog's Sign out first tries the leave once more, which ends the left session, then signs out", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "leftout", "Lotte Leftout", { twoStep: true });
  await signInContextWithRecoveryCode(context, server.origin, account, account.recoveryCodes[0]);
  await holdSecondStepBody(page);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await typeNameInMyAccount(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await passwordInDialog(page, account);
  await dialog.getByRole("button", { name: "Use a recovery code" }).click();
  await dialog.getByLabel("Recovery code").fill(account.recoveryCodes[1]);
  await dialog.getByRole("button", { name: "Sign in with recovery code" }).click();
  await page.waitForFunction(() => (window.__headersArrived ?? 0) >= 1);
  const order = [];
  page.on("request", (request) => {
    const step = new URL(request.url()).pathname.match(/^\/api\/v1\/session\/(leave-sign-in|sign-out)$/);
    if (step) order.push(step[1]);
  });
  // The first leave gets no confirmation (a server error); the next goes through.
  let leaveCalls = 0;
  await page.route((url) => new URL(url).pathname === "/api/v1/session/leave-sign-in", (route) => {
    leaveCalls += 1;
    return leaveCalls === 1 ? route.fulfill({ status: 500, body: "" }) : route.continue();
  });
  const leaveReply = () => page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/leave-sign-in");
  const unconfirmed = leaveReply();
  await dialog.getByRole("button", { name: "Back to sign in" }).click();
  expect((await unconfirmed).status()).toBe(500);
  await expect(dialog.getByLabel("Password")).toBeFocused();
  const retried = leaveReply();
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  // The typed name is pending input, so the warning comes first (spec 8).
  await dialog.getByRole("button", { name: "Sign out and remove it" }).click();
  expect(await (await retried).json()).toEqual({ sessionEnded: true });
  await expect(signInHeading(page)).toBeVisible();
  expect(order).toEqual(["leave-sign-in", "leave-sign-in", "sign-out"]);
});

test("Another account: signing in in the dialog as another account reloads the page as that account", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await newAccount(playwright, server, testInfo, "another-a", "Anna First");
  const second = await newAccount(playwright, server, testInfo, "another-b", "Bodil Second");
  await signIn(page, server.origin, first);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  await passwordInDialog(page, second);
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(await documentMarked(page), "the page reloaded").toBe(false);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page)).toHaveCount(0);
});

test("Another account found by a check: in the ended state, a visibility read that finds another account signed in reloads the page as that account", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await newAccount(playwright, server, testInfo, "check-a", "Cora First");
  const second = await newAccount(playwright, server, testInfo, "check-b", "Dina Second");
  await signIn(page, server.origin, first);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  await setVisibility(page, "hidden");
  const other = await page.context().newPage();
  await signIn(other, server.origin, second);
  await other.close();
  await setVisibility(page, "visible");
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(await documentMarked(page), "the page reloaded").toBe(false);
  await expect(endedDialog(page)).toHaveCount(0);
});

test("Nothing done yet: a page where nothing was opened, typed or submitted shows the full sign-in page when its session ends, not the dialog (ruling 3)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "nothing", "Nell Nothing");
  // Signed in on the sign-in page and nothing more: its own fields and button do not count.
  await signIn(page, server.origin, account);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
});

test("Live again elsewhere: with the dialog open, the same account signing in in another tab closes the dialog when this tab is shown again; nothing else changes", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "elsewhere", "Elsa Elsewhere");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  await setVisibility(page, "hidden");
  const other = await page.context().newPage();
  await signIn(other, server.origin, account);
  await other.close();
  await setVisibility(page, "visible");
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Cannot be checked after sign-in: when the read after the dialog's sign-in answers 500, the dialog stays with 'Sign-in cannot be checked' and Try again, which reads again", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "unchecked", "Una Unchecked");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const failing = async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "server" }) });
  };
  await page.route(pathIs(SESSION_PATH), failing);
  await passwordInDialog(page, account);
  await expect(dialog.getByRole("heading", { name: "Sign-in cannot be checked" })).toBeFocused();
  await expect(dialog.getByText("The server did not say whether you are signed in. Check the connection and try again.")).toBeVisible();
  await expectAccessible(page);
  await page.unroute(pathIs(SESSION_PATH), failing);
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Deferred check: a visibility change while the dialog's sign-in is in flight reads nothing until the sign-in settles, then reads once", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "deferred", "Dora Deferred");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  // A wrong password, so the read after the sign-in settles is the deferred one.
  await useOwnAddress(page, testInfo);
  const held = holdRoute(page, pathIs(SIGN_IN_PATH));
  await held.ready;
  await passwordInDialog(page, account, WRONG_PASSWORD);
  await held.arrived;
  const reads = countGets(page, SESSION_PATH);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await settlePage(page);
  await page.waitForTimeout(500);
  expect(reads(), "no read while the sign-in is in flight").toBe(0);
  held.release();
  await expect(endedDialog(page).getByRole("alert")).toHaveText("That email and password do not match.");
  await expect.poll(reads).toBe(1);
  await page.waitForTimeout(500);
  expect(reads(), "one read, not more").toBe(1);
  await expect(endedDialog(page)).toBeVisible();
});

test("Focus and stack: over My account, Tab and Shift+Tab stay in the dialog and Escape does nothing; after a same-account sign-in My account reads again and its own trap and Escape work", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "focus", "Fia Focus");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const insideDialog = () => page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="session-ended"]')));
  for (let index = 0; index < 8; index += 1) {
    await page.keyboard.press("Tab");
    expect(await insideDialog(), `Tab ${index + 1} keeps focus in the dialog`).toBe(true);
  }
  for (let index = 0; index < 8; index += 1) {
    await page.keyboard.press("Shift+Tab");
    expect(await insideDialog(), `Shift+Tab ${index + 1} keeps focus in the dialog`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await settlePage(page);
  await expect(dialog).toBeVisible();
  await expect(page.locator(".my-account-panel")).toHaveCount(1);
  expect(await typedName(page)).toBe(TYPED_NAME);
  // My account, beneath, is out of reach: hidden from assistive technology, and its field cannot
  // take focus even when asked to.
  await expect(myAccount(page)).toHaveCount(0);
  const nameTookFocus = await page.evaluate(() => {
    const label = [...document.querySelectorAll(".my-account-panel label")].find((element) => element.textContent === "Name");
    const field = label ? document.getElementById(label.htmlFor) : null;
    field?.focus();
    return Boolean(field) && document.activeElement === field;
  });
  expect(nameTookFocus, "My account's Name field cannot take focus under the dialog").toBe(false);
  expect(await insideDialog(), "focus stays in the dialog").toBe(true);
  const accountReads = countGets(page, "/api/v1/account");
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect.poll(accountReads, "My account reads its data again").toBeGreaterThanOrEqual(1);
  const panel = myAccount(page);
  await expect(panel.getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  const insidePanel = () => page.evaluate(() => Boolean(document.activeElement?.closest(".my-account-panel")));
  await panel.getByLabel("Name", { exact: true }).focus();
  for (let index = 0; index < 30; index += 1) {
    await page.keyboard.press("Tab");
    expect(await insidePanel(), `Tab ${index + 1} keeps focus in My account`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(myAccount(page)).toHaveCount(0);
});

test("Chunk fails: when the sign-in form's code cannot be loaded, the dialog says so with Try again, which loads it without a reload", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "chunk", "Chen Chunk");
  // Signed in through the API, so this browser has never loaded the sign-in page's code (WebKit
  // would serve it from its memory cache, past the route); the app's first request for it fails.
  const signedIn = await page.context().request.post(`${server.origin}${SIGN_IN_PATH}`, {
    headers: { origin: server.origin, ...APP }, data: { email: account.email, password: account.password },
  });
  expect(signedIn.status(), "the sign-in through the API").toBe(200);
  let failed = 0;
  const chunk = (url) => /\/assets\/SignInPage-[^/]*\.js$/.test(new URL(url).pathname);
  await page.route(chunk, async (route) => {
    if (failed === 0) { failed += 1; return route.abort("failed"); }
    return route.fallback();
  });
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await expect.poll(() => failed, "the preload's request failed").toBe(1);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(CHUNK_FAILED)).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog.getByLabel("Email")).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
});

test("Dialog's Sign out: with no pending input it signs out and shows the full sign-in page", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "dialogout", "Disa Dialogout");
  await signIn(page, server.origin, account);
  await page.locator(".account-trigger").click();
  await page.locator(".account-trigger").click();
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const signedOut = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-out");
  await dialog.getByRole("button", { name: "Sign out" }).click();
  expect((await signedOut).status()).toBe(200);
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(page.getByTestId("account-name")).toHaveCount(0);
});

test("Nothing done yet, after signing out and in again: what was done before the sign-out does not count, so the full sign-in page shows (ruling 3; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "again", "Agda Again");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await myAccount(page).getByRole("button", { name: "Close" }).click();
  await page.locator(".account-trigger").click();
  await page.getByRole("group", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
  // Spec 8 (E8): the typed name is pending input, so the warning comes first; it is confirmed.
  await page.getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
});

test("Sign-in that may have been completed, in place: each step asks to sign in again in the dialog, the second one from the email and password; one request each, and the typed name is kept (story 12.1, E01-REQ-10)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "maybe", "Mira Maybe", { twoStep: true });
  await signInContextWithRecoveryCode(page.context(), server.origin, account, account.recoveryCodes[0]);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const firsts = await answerInTurn(page, SIGN_IN_PATH, [refusalFor("may_have_been_saved")]);
  const seconds = await answerInTurn(page, SECOND_STEP_PATH, [refusalFor("may_have_been_saved")]);
  const line = "The server was updating. Sign in again.";
  await passwordInDialog(page, account);
  await expect(dialog.getByRole("alert")).toHaveText(line);
  await expect(dialog.getByRole("alert")).toBeFocused();
  await expectNoneSentByItself(page, firsts, 1);
  await expect(dialog.getByLabel("Email")).toHaveValue(account.email);
  await expect(dialog.getByLabel("Password")).toHaveValue("");
  // The second step.
  await passwordInDialog(page, account);
  await dialog.getByLabel("Code").fill((await nextCode(account.secret, account.step)).code);
  await dialog.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(line);
  await expect(dialog.getByRole("alert")).toBeFocused();
  await expect(dialog.getByLabel("Code")).toHaveCount(0);
  await expect(dialog.getByLabel("Password")).toHaveValue("");
  await expectNoneSentByItself(page, seconds, 1);
  expect(firsts.count()).toBe(2);
  expect(await cookiesNamed(page.context(), SESSION_COOKIE)).toEqual([]);
  await expectAccessible(page);
  // Signing in again, as asked, goes on where the person was.
  await passwordInDialog(page, account);
  await dialog.getByLabel("Code").fill((await nextCode(account.secret, account.step)).code);
  await dialog.getByRole("button", { name: "Verify and sign in" }).click();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Dialog's Sign out, not confirmed: the dialog stays, says that the person may still be signed in, and keeps Sign out (D-12; story 12.1, E01-REQ-21)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "notout", "Nina Notout");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const answers = [refusalFor("may_have_been_saved"), refusalFor("updating"), NO_ANSWER, { status: 500, contentType: "application/json", body: JSON.stringify({ error: "server" }) }];
  const sent = await answerInTurn(page, "/api/v1/session/sign-out", answers);
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  // Spec 8 (E7, ruling 5): the typed name is pending input, so the warning comes first; confirmed,
  // the name is removed before the request, and stays removed when the sign-out is not confirmed.
  await dialog.getByRole("button", { name: "Sign out and remove it" }).click();
  const notConfirmed = "You may still be signed in. Sign out again.";
  await expect(dialog.getByRole("alert")).toHaveText(notConfirmed);
  await expectNoneSentByItself(page, sent, 1);
  for (let asked = 2; asked <= answers.length; asked += 1) {
    await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect.poll(sent.count).toBe(asked);
    await expect(dialog.getByRole("alert")).toHaveText(notConfirmed);
    await expect(dialog.getByRole("alert")).toBeFocused();
    await expectNoneSentByItself(page, sent, asked);
  }
  await expect(signInHeading(page)).toHaveCount(0);
  await expect(page.locator(".my-account-panel")).toHaveCount(1);
  expect(await typedName(page)).toBe(account.name);
  // The stored entry went on confirming and stays gone (ruling 5): no pending-input key is left.
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("site-survey-design:pending:")))).toEqual([]);
  // Asked again and confirmed: the full sign-in page.
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(signInHeading(page)).toBeVisible();
});

test("Focus and stack, the invite panel (opened from Users, story 1.10's D-8): over Invite a person, Tab stays in the dialog and Escape leaves the panel; after a same-account sign-in the panel's own Escape works (review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await signIn(page, server.origin, SIGN_IN_ADMIN);
  await openInvitePanel(page);
  const panel = page.getByRole("dialog", { name: "Invite a person" });
  await expect(panel).toBeVisible();
  await panel.getByLabel("Email").fill("invited.inplace@harbourside.example");
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const insideDialog = () => page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="session-ended"]')));
  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press("Tab");
    expect(await insideDialog(), `Tab ${index + 1} keeps focus in the dialog`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await settlePage(page);
  await expect(dialog).toBeVisible();
  await expect(page.locator(".invite-panel")).toHaveCount(1);
  expect(await page.locator("#invite-email").inputValue()).toBe("invited.inplace@harbourside.example");
  await passwordInDialog(page, SIGN_IN_ADMIN);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(panel.getByLabel("Email")).toHaveValue("invited.inplace@harbourside.example");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await panel.getByLabel("Email").focus();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("At /invite nothing changes: a session found signed out there shows no dialog, and what was typed stays (story 1.4's D-4; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const origin = server.origin;
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    const signedIn = await admin.post(`${origin}${SIGN_IN_PATH}`, { headers: { origin, ...APP }, data: { email: SIGN_IN_ADMIN.email, password: SIGN_IN_ADMIN.password } });
    expect(signedIn.status()).toBe(200);
    // The invite is bound to the page's account (story 1.10, D-6): the session read names it.
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email: emailFor("invite", testInfo), name: "Ivo Invite", role: "standard" } });
    expect(invite.status()).toBe(200);
    ({ link } = await invite.json());
  } finally {
    await admin.dispose();
  }
  await signIn(page, origin, SIGN_IN_ADMIN);
  await page.goto(new URL(new URL(link).pathname + new URL(link).hash, origin).href);
  const name = page.getByLabel("Name", { exact: true });
  await expect(name).toBeVisible();
  await name.fill("Typed at the invitation");
  await markDocument(page);
  // The read the show starts is awaited: it answers signed out, and nothing changes (pull request
  // 14, review round 1: asserted after that read, not after a fixed wait).
  const shownRead = page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === SESSION_PATH);
  await endSessionUnderPage(page, playwright, origin);
  expect((await (await shownRead).json()).signedIn, "the show's read found the session signed out").toBe(false);
  await settlePage(page);
  await page.waitForTimeout(500);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(name).toHaveValue("Typed at the invitation");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Spec 5's row 10: the sign-in page's own session read is not held back by a newer read that fails, and does not overwrite a newer read that answered first (review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "row10", "Rowan Ten");
  for (const newer of ["fails", "answers"]) {
    await page.goto(`${server.origin}/`);
    if (newer === "answers") {
      await page.locator(".account-trigger").click();
      await page.getByRole("group", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
    }
    await expect(signInHeading(page)).toBeVisible();
    // The sign-in's own read is held; the visibility read started after it fails, or answers at once
    // with another account signed in.
    let reads = 0;
    let release;
    let heldRequest = null;
    const held = new Promise((resolve) => { release = resolve; });
    const steer = async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      reads += 1;
      if (reads === 1) { heldRequest = route.request(); await held; return route.continue().catch(() => {}); }
      if (newer === "fails") return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "server" }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedIn: true, accountId: "another-account-from-the-test", name: "Newer Answer", role: "standard", installationName: SIGN_IN_ADMIN.installationName }) });
    };
    await page.route(pathIs(SESSION_PATH), steer);
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password").fill(account.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect.poll(() => reads, "the sign-in's own read was sent").toBe(1);
    await setVisibility(page, "hidden");
    await setVisibility(page, "visible");
    await expect.poll(() => reads, "the newer read was sent").toBe(2);
    if (newer === "answers") await expect(page.getByTestId("account-name")).toHaveText("Newer Answer");
    // The older read is released and its reply reaches the page whole, not aborted (the page's own
    // 5-second limit would abort it, and a read that cannot be checked is ignored whatever the fix):
    // only then is the winner asserted (pull request 14, review round 1).
    // `requestfinished` comes only for a request whose reply was received whole; an aborted one
    // gives `requestfailed`, and the wait then times out.
    const finished = page.waitForEvent("requestfinished", { predicate: (request) => request === heldRequest, timeout: 4_000 });
    release();
    await finished;
    await settlePage(page);
    await page.waitForTimeout(300);
    await expect(page.getByTestId("account-name")).toHaveText(newer === "fails" ? account.name : "Newer Answer");
    await page.unroute(pathIs(SESSION_PATH), steer);
  }
});

test("Over the app's own pop-up: with Review the design open (a native modal), the session-ended dialog is on top and usable, the pop-up out of reach, and after a same-account sign-in the pop-up is still open and usable (axe; follow-up)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "popup", "Pia Popup");
  // The prototype's pop-up, at a fixed project's address (story 1.7, D-11).
  await answerPrototypeProject(page);
  await signIn(page, server.origin, account, PROTOTYPE_PATH);
  await page.getByRole("button", { name: "Review design" }).click();
  const popup = page.getByRole("dialog", { name: "Review the design" });
  await expect(popup).toBeVisible();
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: ENDED_HEADING })).toBeFocused();
  // The dialog is on top: every point of the viewport is the dialog's, everything else under the
  // body is inert and hidden, and the pop-up is out of the accessibility tree.
  await expectNothingBehind(page);
  await expect(popup).toHaveCount(0);
  // Closed by the browser all the same (a close request it lets through): it opens again at once,
  // with focus on its heading, and the pop-up stays open beneath.
  await page.evaluate(() => document.querySelector('[data-testid="session-ended"]').close());
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('[data-testid="session-ended"]').open)).toBe(true);
  await expect(dialog.getByRole("heading", { name: ENDED_HEADING })).toBeFocused();
  await expectNothingBehind(page);
  // Usable: the password field takes focus and typing; Tab stays in the dialog.
  const password = dialog.getByLabel("Password");
  await password.click();
  await expect(password).toBeFocused();
  await password.pressSequentially("abc");
  await expect(password).toHaveValue("abc");
  const insideDialog = () => page.evaluate(() => Boolean(document.activeElement?.closest('[data-testid="session-ended"]')));
  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press("Tab");
    expect(await insideDialog(), `Tab ${index + 1} keeps focus in the dialog`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await settlePage(page);
  await expect(dialog).toBeVisible();
  await expectAccessible(page);
  await password.fill("");
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(popup).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  // The pop-up is usable again: a press reaches it, and its own Escape closes it.
  await popup.getByRole("button", { name: "Close dialog" }).focus();
  await expect(popup.getByRole("button", { name: "Close dialog" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
});

test("Unchanged: after something was typed, the account menu's Sign out still shows the full sign-in page, never the dialog", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "menuout", "Mona Menuout");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await myAccount(page).getByRole("button", { name: "Close" }).click();
  await page.locator(".account-trigger").click();
  await page.getByRole("group", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
  // Spec 8 (E8): the typed name is pending input, so the warning comes first; it is confirmed.
  await page.getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------
// Story 1.6, spec 7a2 (D-10, D-8; SPEC.md's events E1 and E11): a form or read refused
// `not_signed_in` runs a session read first and reaches the session-ended dialog only when the
// session is really gone; a request refused `account_changed` shows its line by the form and then
// reads the session. Each form's test checks both: first with the session still live and only the
// refusal mocked (a stale cookie: the renewed-meanwhile line, nothing else), then with the session
// ended through the API (the dialog over the app, the form's own dialog still mounted beneath).

const RENEWED = "That did not go through because your session was renewed meanwhile. Try again.";
const NOT_SIGNED_IN = "Sign in to do this.";
const ACCOUNT_CHANGED = "This page was showing a different account from the one now signed in. Nothing was changed.";
const ACCOUNT_PATH = "/api/v1/account";
const NAME_PATH = "/api/v1/account/name";
const PASSWORD_PATH = "/api/v1/account/password";
const SIGN_OUT_OTHERS_PATH = "/api/v1/account/sessions/sign-out-others";
const TWO_STEP_START_PATH = "/api/v1/account/two-step/start";
const FRESH_CODES_PATH = "/api/v1/account/two-step/recovery-codes";
const TURN_OFF_PATH = "/api/v1/account/two-step/turn-off";
const INVITE_PATH = "/api/v1/invitations";
const NEW_PASSWORD = "a brand new in-place passphrase";
const jsonReply = (status, body) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const notSignedInReply = () => jsonReply(401, { error: { code: "not_signed_in", message: NOT_SIGNED_IN } });

/** Answers the page's `method` requests to `path` as refused `not_signed_in`; resolves to a function that removes it. */
async function refuseNotSignedIn(page, path, method = "POST") {
  const handler = (route) => (route.request().method() === method ? route.fulfill(notSignedInReply()) : route.fallback());
  await page.route(pathIs(path), handler);
  return () => page.unroute(pathIs(path), handler);
}

/** Answers the page's next session read (GET) with `body`, once; later reads go to the server. */
async function answerNextSessionRead(page, reply) {
  let answered = false;
  const handler = async (route) => {
    if (route.request().method() !== "GET" || answered) return route.fallback();
    answered = true;
    return route.fulfill(reply);
  };
  await page.route(pathIs(SESSION_PATH), handler);
  return () => page.unroute(pathIs(SESSION_PATH), handler);
}

/** Signs the browser context in as `account` through the API (the context's cookie becomes that account's). */
async function signInContextAs(context, origin, account) {
  const reply = await context.request.post(`${origin}${SIGN_IN_PATH}`, { headers: { origin, ...APP }, data: { email: account.email, password: account.password } });
  expect(reply.status(), "the sign-in through the API").toBe(200);
}

/** Leaves one more live session of `account` on the server, from a separate request context. */
async function anotherSession(playwright, origin, account) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}${SIGN_IN_PATH}`, { headers: { origin, ...APP }, data: { email: account.email, password: account.password } });
    expect(reply.status(), "another session through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

/**
 * Holds the page's POSTs to `path` until `release()`, then sends each to the server with the session
 * cookie the browser held when this was set up (`old`), from a separate request context, and gives
 * the page that reply: a request sent before a token rotation reaches the server on the old token,
 * whatever the browser's cookie is by then. `arrived` settles at the first.
 */
async function holdOnOldCookie(page, playwright, origin, path) {
  const [old] = await cookiesNamed(page.context(), SESSION_COOKIE);
  expect(old, "the browser holds a session cookie").toBeTruthy();
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrive;
  const arrived = new Promise((resolve) => { arrive = resolve; });
  const handler = async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    arrive();
    await held;
    const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
    try {
      const reply = await api.post(`${origin}${path}`, {
        headers: { origin, ...APP, "content-type": "application/json", cookie: `${old.name}=${old.value}` },
        data: route.request().postData() ?? "{}",
      });
      await route.fulfill({ status: reply.status(), contentType: "application/json", body: await reply.text() });
    } finally {
      await api.dispose();
    }
  };
  await page.route(pathIs(path), handler);
  return { arrived, release: () => release(), remove: () => page.unroute(pathIs(path), handler) };
}

/** Holds the page's GETs to `path` until `release()`; `arrived` settles at the first. */
async function holdGets(page, path) {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let arrive;
  const arrived = new Promise((resolve) => { arrive = resolve; });
  const handler = async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    arrive();
    await held;
    await route.continue().catch(() => {});
  };
  await page.route(pathIs(path), handler);
  return { arrived, release: () => release(), remove: () => page.unroute(pathIs(path), handler) };
}

/** Opens My account from the account menu and waits for its sections. */
async function openMyAccount(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page).getByRole("heading", { name: "Profile" })).toBeVisible();
  await myAccountSettled(page);
}

const twoStepSection = (page) => myAccount(page).getByTestId("two-step-section");
const twoStepPassword = (page) => twoStepSection(page).getByLabel("Password", { exact: true });

/**
 * One form's E1 test: the refusal mocked while the session is live (one session read, then the
 * renewed-meanwhile line by the form and nothing else), then the session ended through the API and
 * the form sent again (the dialog over the app; the form's own dialog, `container`, still mounted).
 */
async function refusedFormRow(page, playwright, origin, { path, submit, alert, container }) {
  await markDocument(page);
  const restore = await refuseNotSignedIn(page, path);
  const reads = countGets(page, SESSION_PATH);
  await submit();
  await expect(alert()).toHaveText(RENEWED);
  expect(reads(), "one session read before the line was shown").toBe(1);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(signInHeading(page)).toHaveCount(0);
  await restore();
  await endSessionThroughApi(playwright, page.context(), origin);
  await submit();
  await expect(endedDialog(page)).toBeVisible();
  await expect(page.locator(container)).toHaveCount(1);
  await expect(signInHeading(page)).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
}

test("Per form, Save name: refused as not signed in, a live session shows the renewed-meanwhile line; an ended one opens the dialog over My account, the typed name kept (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "form-name", "Nora Formname");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  const profile = () => myAccount(page).getByTestId("account-profile");
  await refusedFormRow(page, playwright, server.origin, {
    path: NAME_PATH, container: ".my-account-panel",
    submit: () => profile().getByRole("button", { name: "Save name" }).click(),
    alert: () => profile().getByRole("alert"),
  });
  expect(await typedName(page)).toBe(TYPED_NAME);
  // A browser that supports it sends the dialog no close request (a precaution; deferred item D).
  await expect(page.getByTestId("session-ended")).toHaveAttribute("closedby", "none");
});

test("Per form, Change password: refused as not signed in, a live session shows the renewed-meanwhile line; an ended one opens the dialog over My account (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "form-password", "Pia Formpassword");
  await useOwnAddress(page, testInfo);
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const section = () => myAccount(page).getByTestId("account-password");
  await section().getByLabel("Current password").fill(account.password);
  await section().getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await section().getByLabel("New password again").fill(NEW_PASSWORD);
  await refusedFormRow(page, playwright, server.origin, {
    path: PASSWORD_PATH, container: ".my-account-panel",
    submit: () => section().getByRole("button", { name: "Change password" }).click(),
    alert: () => section().getByRole("alert"),
  });
});

test("Per form, Sign out everywhere else: refused as not signed in, a live session shows the renewed-meanwhile line; an ended one opens the dialog over My account (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "form-others", "Olle Formothers");
  await anotherSession(playwright, server.origin, account);
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const section = () => myAccount(page).getByTestId("account-sessions-section");
  await expect(section().getByRole("button", { name: "Sign out everywhere else" })).toBeVisible();
  await refusedFormRow(page, playwright, server.origin, {
    path: SIGN_OUT_OTHERS_PATH, container: ".my-account-panel",
    submit: () => section().getByRole("button", { name: "Sign out everywhere else" }).click(),
    alert: () => section().getByRole("alert"),
  });
});

test("Per form, Make fresh codes: refused as not signed in, a live session shows the renewed-meanwhile line; an ended one opens the dialog over My account (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "form-fresh", "Fred Formfresh", { twoStep: true });
  await useOwnAddress(page, testInfo);
  await signInContextWithRecoveryCode(page.context(), server.origin, account, account.recoveryCodes[0]);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await openMyAccount(page);
  await twoStepSection(page).getByRole("button", { name: "Make fresh recovery codes" }).click();
  await twoStepPassword(page).fill(account.password);
  await twoStepSection(page).getByLabel("Code from the app").fill(currentCode(account.secret).code);
  await refusedFormRow(page, playwright, server.origin, {
    path: FRESH_CODES_PATH, container: ".my-account-panel",
    submit: () => twoStepSection(page).getByRole("button", { name: "Make fresh codes" }).click(),
    alert: () => twoStepSection(page).getByRole("alert"),
  });
});

test("Per form, Turn off: refused as not signed in, a live session shows the renewed-meanwhile line; an ended one opens the dialog over My account (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "form-off", "Otto Formoff", { twoStep: true });
  await useOwnAddress(page, testInfo);
  await signInContextWithRecoveryCode(page.context(), server.origin, account, account.recoveryCodes[0]);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await openMyAccount(page);
  await twoStepSection(page).getByRole("button", { name: "Turn off two-step verification" }).click();
  await twoStepPassword(page).fill(account.password);
  await refusedFormRow(page, playwright, server.origin, {
    path: TURN_OFF_PATH, container: ".my-account-panel",
    submit: () => twoStepSection(page).getByRole("button", { name: "Turn off" }).click(),
    alert: () => twoStepSection(page).getByRole("alert"),
  });
});

test("Per form, two-step set-up's Continue: refused as not signed in, a live session shows the renewed-meanwhile line; an ended one opens the dialog over My account (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "form-setup", "Siri Formsetup");
  await useOwnAddress(page, testInfo);
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  await twoStepSection(page).getByRole("button", { name: "Turn on two-step verification" }).click();
  await twoStepPassword(page).fill(account.password);
  await refusedFormRow(page, playwright, server.origin, {
    path: TWO_STEP_START_PATH, container: ".my-account-panel",
    submit: () => twoStepSection(page).getByRole("button", { name: "Continue" }).click(),
    alert: () => twoStepSection(page).getByRole("alert"),
  });
});

test("Per form, the invite form: refused as not signed in, a live session shows the renewed-meanwhile line; an ended one opens the dialog over the invite panel, what was typed kept (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await signIn(page, server.origin, SIGN_IN_ADMIN);
  await openInvitePanel(page);
  const panel = () => page.getByRole("dialog", { name: "Invite a person" });
  await expect(panel()).toBeVisible();
  const email = emailFor("form-invite", testInfo);
  await panel().getByLabel("Email").fill(email);
  await panel().getByLabel("Name", { exact: true }).fill("Ines Forminvite");
  await panel().getByRole("radio", { name: "Standard user" }).check();
  await refusedFormRow(page, playwright, server.origin, {
    path: INVITE_PATH, container: ".invite-panel",
    submit: () => panel().getByRole("button", { name: "Create invitation" }).click(),
    alert: () => panel().getByRole("alert"),
  });
  expect(await page.locator("#invite-email").inputValue()).toBe(email);
});

test("Per form, My account's load: refused as not signed in, a live session shows the renewed-meanwhile line with Try again; an ended one opens the dialog over My account, and a same-account sign-in then shows the overview (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "form-load", "Lova Formload");
  await signIn(page, server.origin, account);
  await markDocument(page);
  // Stale: the account read refused while the session is live.
  const restore = await refuseNotSignedIn(page, ACCOUNT_PATH, "GET");
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page).getByTestId("two-step-load-failed")).toHaveText(RENEWED);
  await expect(myAccount(page).getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
  await restore();
  await myAccount(page).getByRole("button", { name: "Try again" }).click();
  await expect(myAccount(page).getByRole("heading", { name: "Profile" })).toBeVisible();
  await myAccount(page).getByRole("button", { name: "Close" }).click();
  // Ended: My account's load is refused for real; the dialog opens over it.
  await endSessionThroughApi(playwright, page.context(), server.origin);
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(endedDialog(page)).toBeVisible();
  await expect(page.locator(".my-account-panel")).toHaveCount(1);
  // My account load, then sign-in: it reads again and shows its overview, never staying on loading.
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page).getByRole("heading", { name: "Profile" })).toBeVisible();
  await expect(twoStepSection(page).getByTestId("two-step-chip")).toHaveText("Off");
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Another account, refused: a request refused as not signed in while another account is signed in reloads the page as that account (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await newAccount(playwright, server, testInfo, "refused-a", "Asta First");
  const second = await newAccount(playwright, server, testInfo, "refused-b", "Berit Second");
  await signIn(page, server.origin, first);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await signInContextAs(page.context(), server.origin, second);
  await refuseNotSignedIn(page, NAME_PATH);
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(await documentMarked(page), "the page reloaded").toBe(false);
  await expect(endedDialog(page)).toHaveCount(0);
});

test("Cannot be checked, refused: a request refused as not signed in whose session read answers 500 leaves the page as it was, and the form shows 'Sign in to do this.' (E1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "refused-unknown", "Ulla Unknown");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await refuseNotSignedIn(page, NAME_PATH);
  await answerNextSessionRead(page, jsonReply(500, { error: "server" }));
  const profile = myAccount(page).getByTestId("account-profile");
  await profile.getByRole("button", { name: "Save name" }).click();
  await expect(profile.getByRole("alert")).toHaveText(NOT_SIGNED_IN);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(signInHeading(page)).toHaveCount(0);
  await expect(profile.getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Wrong account: Save name answered account_changed shows its line by the form, then a session read reloads the page as the account now signed in (E11)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await newAccount(playwright, server, testInfo, "changed-a", "Cleo First");
  const second = await newAccount(playwright, server, testInfo, "changed-b", "Dag Second");
  await signIn(page, server.origin, first);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await signInContextAs(page.context(), server.origin, second);
  const read = await holdGets(page, SESSION_PATH);
  const profile = myAccount(page).getByTestId("account-profile");
  const refused = page.waitForResponse((response) => new URL(response.url()).pathname === NAME_PATH);
  await profile.getByRole("button", { name: "Save name" }).click();
  expect((await refused).status(), "the server refuses the change for the account the page showed").toBe(409);
  await expect(profile.getByRole("alert")).toHaveText(ACCOUNT_CHANGED);
  await read.arrived;
  expect(await documentMarked(page), "nothing reloaded before the read answered").toBe(true);
  read.release();
  await expect(page.getByTestId("account-name")).toHaveText(second.name);
  expect(await documentMarked(page), "the page reloaded").toBe(false);
});

test("Second password change: two tabs of the same account change the password; the second, answered not signed in, shows the renewed-meanwhile line and no dialog (E1, E9)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "two-tabs", "Tilde Twotabs");
  await useOwnAddress(page, testInfo);
  await signIn(page, server.origin, account);
  const second = await page.context().newPage();
  await useOwnAddress(second, testInfo);
  await second.goto(`${server.origin}/`);
  await expect(second.getByTestId("account-name")).toHaveText(account.name);
  for (const tab of [page, second]) {
    await openMyAccount(tab);
    const section = myAccount(tab).getByTestId("account-password");
    await section.getByLabel("Current password").fill(account.password);
    await section.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
    await section.getByLabel("New password again").fill(NEW_PASSWORD);
  }
  await markDocument(second);
  // The second tab's change is sent first and reaches the server only after the first tab's.
  const held = await holdOnOldCookie(second, playwright, server.origin, PASSWORD_PATH);
  await myAccount(second).getByTestId("account-password").getByRole("button", { name: "Change password" }).click();
  await held.arrived;
  await myAccount(page).getByTestId("account-password").getByRole("button", { name: "Change password" }).click();
  await expect(myAccount(page).getByTestId("account-password-status")).toContainText("Password changed.");
  held.release();
  await expect(myAccount(second).getByTestId("account-password").getByRole("alert")).toHaveText(RENEWED);
  await expect(endedDialog(second)).toHaveCount(0);
  await expect(signInHeading(second)).toHaveCount(0);
  expect(await documentMarked(second), "the page did not reload").toBe(true);
  await second.close();
});

test("Both in flight: a password change and Sign out everywhere else sent together; the one answered not signed in shows the renewed-meanwhile line by its form, and no dialog (E1; spec 6's deferred row 2)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "both", "Bo Both");
  await useOwnAddress(page, testInfo);
  await anotherSession(playwright, server.origin, account);
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  await markDocument(page);
  const password = myAccount(page).getByTestId("account-password");
  const sessions = myAccount(page).getByTestId("account-sessions-section");
  await password.getByLabel("Current password").fill(account.password);
  await password.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await password.getByLabel("New password again").fill(NEW_PASSWORD);
  const held = await holdOnOldCookie(page, playwright, server.origin, SIGN_OUT_OTHERS_PATH);
  await sessions.getByRole("button", { name: "Sign out everywhere else" }).click();
  await held.arrived;
  await password.getByRole("button", { name: "Change password" }).click();
  await expect(myAccount(page).getByTestId("account-password-status")).toContainText("Password changed.");
  held.release();
  await expect(sessions.getByRole("alert")).toHaveText(RENEWED);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(signInHeading(page)).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  const session = await page.context().request.get(`${server.origin}${SESSION_PATH}`);
  expect((await session.json()).signedIn, "the browser is still signed in").toBe(true);
});

test("Close and Escape held: while a name, sign-out-others or password request is in flight, Escape and Close leave My account open (spec 6's untested review fix, row 1)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "held-close", "Hilde Heldclose");
  await useOwnAddress(page, testInfo);
  await anotherSession(playwright, server.origin, account);
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const password = myAccount(page).getByTestId("account-password");
  await password.getByLabel("Current password").fill(account.password);
  await password.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await password.getByLabel("New password again").fill(NEW_PASSWORD);
  const cases = [
    { path: NAME_PATH, send: () => myAccount(page).getByRole("button", { name: "Save name" }).click(), done: () => myAccount(page).getByTestId("account-name-status"), line: /^Name saved\.$/ },
    { path: SIGN_OUT_OTHERS_PATH, send: () => myAccount(page).getByRole("button", { name: "Sign out everywhere else" }).click(), done: () => myAccount(page).getByTestId("account-sessions-status"), line: /^(Signed out of \d+ other sessions?\.|No other session was signed in\.)$/ },
    { path: PASSWORD_PATH, send: () => password.getByRole("button", { name: "Change password" }).click(), done: () => myAccount(page).getByTestId("account-password-status"), line: /^Password changed\./ },
  ];
  for (const { path, send, done, line } of cases) {
    const held = holdRoute(page, pathIs(path));
    await held.ready;
    await send();
    await held.arrived;
    await page.keyboard.press("Escape");
    // Close is `aria-disabled` while the request is in flight, which Playwright's click waits out
    // (until the request's own time limit ends it): pressed regardless, as a person can.
    await myAccount(page).getByRole("button", { name: "Close" }).click({ force: true });
    await settlePage(page);
    await expect(myAccount(page), `My account stays open while ${path} is in flight`).toBeVisible();
    held.release();
    await expect(done(), `the change itself went through (${path})`).toHaveText(line);
    await page.unroute(pathIs(path));
  }
  await myAccount(page).getByRole("button", { name: "Close" }).click();
  await expect(myAccount(page)).toHaveCount(0);
});

test("After a saved name: the session read answering signed out opens the dialog over My account; answering another account reloads the page (spec 6's untested review fix, row 3)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "saved-read", "Selma Savedread");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  const remove = await answerNextSessionRead(page, jsonReply(200, { signedIn: false, installationName: SIGN_IN_ADMIN.installationName }));
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await expect(endedDialog(page)).toBeVisible();
  await expect(page.locator(".my-account-panel")).toHaveCount(1);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  await remove();
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  // Only the session read after the second name's save answers another account: the resume's own
  // reads may still be running here (review).
  // Answered once by the handler itself, not with `{ times: 1 }`: that removes the route as it is
  // used, and the page's reload starts at once; a navigation request that arrived while the route was
  // being removed stayed paused, so the reload never completed (CI run 46333235563, and 3 runs in 40
  // locally). The route stays until the test ends.
  let saved = false;
  let answered = false;
  page.on("request", (request) => { if (request.method() === "POST" && new URL(request.url()).pathname === NAME_PATH) saved = true; });
  await page.route(pathIs(SESSION_PATH), (route) => {
    if (route.request().method() !== "GET" || !saved || answered) return route.fallback();
    answered = true;
    return route.fulfill(jsonReply(200, { signedIn: true, accountId: "another-account-from-the-test", name: "Another Answer", role: "standard", installationName: SIGN_IN_ADMIN.installationName }));
  });
  await myAccount(page).getByLabel("Name", { exact: true }).fill("A second name to save");
  await myAccount(page).getByRole("button", { name: "Save name" }).click();
  await page.waitForFunction(() => window.__notReloaded !== true);
  await expect(page.getByTestId("account-name")).toHaveText("A second name to save");
});

test("Read again after an unsettled change: a sign-out-others refusal, a sign-out-others with no answer and a password change with no answer each read the account again (spec 6's untested review fix, row 4)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "unsettled", "Ursa Unsettled");
  await anotherSession(playwright, server.origin, account);
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  const password = myAccount(page).getByTestId("account-password");
  await password.getByLabel("Current password").fill(account.password);
  await password.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await password.getByLabel("New password again").fill(NEW_PASSWORD);
  const cases = [
    { name: "a sign-out-others refusal", path: SIGN_OUT_OTHERS_PATH, answer: (route) => route.fulfill(jsonReply(503, { error: { code: "updating", message: "The server is being updated. Try again in a minute." } })), send: () => myAccount(page).getByRole("button", { name: "Sign out everywhere else" }).click() },
    { name: "a sign-out-others with no answer", path: SIGN_OUT_OTHERS_PATH, answer: (route) => route.abort("failed"), send: () => myAccount(page).getByRole("button", { name: "Sign out everywhere else" }).click() },
    { name: "a password change with no answer", path: PASSWORD_PATH, answer: (route) => route.abort("failed"), send: () => password.getByRole("button", { name: "Change password" }).click() },
  ];
  for (const { name, path, answer, send } of cases) {
    const handler = (route) => (route.request().method() === "POST" ? answer(route) : route.fallback());
    await page.route(pathIs(path), handler);
    const reads = countGets(page, ACCOUNT_PATH);
    await send();
    await expect.poll(reads, `the account is read again after ${name}`).toBe(1);
    await page.unroute(pathIs(path), handler);
  }
  await expect(myAccount(page).getByTestId("account-password").getByRole("alert")).toHaveText("The change may have been made. If your current password no longer works, sign in with the new one.");
});

test("Resume keeps the two-step view: after a same-account sign-in in place, My account reads again but a set-up step stays on screen (spec 7a1's resume)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "resume-setup", "Rut Resumesetup");
  await useOwnAddress(page, testInfo);
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  await twoStepSection(page).getByRole("button", { name: "Turn on two-step verification" }).click();
  await twoStepPassword(page).fill(account.password);
  await twoStepSection(page).getByRole("button", { name: "Continue" }).click();
  await expect(twoStepSection(page).getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  const key = await twoStepSection(page).getByTestId("two-step-key").textContent();
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  const reads = countGets(page, ACCOUNT_PATH);
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect.poll(reads, "My account reads its data again").toBeGreaterThanOrEqual(1);
  await settlePage(page);
  await expect(twoStepSection(page).getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  await expect(twoStepSection(page).getByTestId("two-step-key")).toHaveText(key);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Resume keeps the two-step view: after a same-account sign-in in place, fresh recovery codes not yet saved stay on screen (spec 7a1's resume)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "resume-codes", "Cai Resumecodes", { twoStep: true });
  await useOwnAddress(page, testInfo);
  await signInContextWithRecoveryCode(page.context(), server.origin, account, account.recoveryCodes[0]);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await openMyAccount(page);
  await twoStepSection(page).getByRole("button", { name: "Make fresh recovery codes" }).click();
  await twoStepPassword(page).fill(account.password);
  await twoStepSection(page).getByLabel("Code from the app").fill((await nextCode(account.secret, account.step)).code);
  await twoStepSection(page).getByRole("button", { name: "Make fresh codes" }).click();
  const codes = twoStepSection(page).getByTestId("two-step-codes");
  await expect(codes.getByRole("listitem")).toHaveCount(10);
  const shown = await codes.getByRole("listitem").allTextContents();
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const reads = countGets(page, ACCOUNT_PATH);
  await passwordInDialog(page, account);
  await dialog.getByRole("button", { name: "Use a recovery code" }).click();
  await dialog.getByLabel("Recovery code").fill(shown[0]);
  await dialog.getByRole("button", { name: "Sign in with recovery code" }).click();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect.poll(reads, "My account reads its data again").toBeGreaterThanOrEqual(1);
  await settlePage(page);
  await expect(twoStepSection(page).getByTestId("two-step-codes").getByRole("listitem")).toHaveText(shown);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Resume keeps the two-step view: after a same-account sign-in in place, the turn-off form and its typed password stay on screen (spec 7a1's resume; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "resume-off", "Oda Resumeoff", { twoStep: true });
  await useOwnAddress(page, testInfo);
  await signInContextWithRecoveryCode(page.context(), server.origin, account, account.recoveryCodes[0]);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await openMyAccount(page);
  await twoStepSection(page).getByRole("button", { name: "Turn off two-step verification" }).click();
  await twoStepPassword(page).fill(account.password);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const reads = countGets(page, ACCOUNT_PATH);
  await passwordInDialog(page, account);
  await dialog.getByRole("button", { name: "Use a recovery code" }).click();
  await dialog.getByLabel("Recovery code").fill(account.recoveryCodes[1]);
  await dialog.getByRole("button", { name: "Sign in with recovery code" }).click();
  await expect(endedDialog(page)).toHaveCount(0);
  await expect.poll(reads, "My account reads its data again").toBeGreaterThanOrEqual(1);
  await settlePage(page);
  await expect(twoStepSection(page).getByRole("heading", { name: "Turn off two-step verification" })).toBeVisible();
  await expect(twoStepPassword(page)).toHaveValue(account.password);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Two refusals at once: Save name and Make fresh codes refused together share one session read; each form stays busy, with no line and Close held, until it answers, then each shows the renewed-meanwhile line (E1; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "together", "Tore Together", { twoStep: true });
  await signInContextWithRecoveryCode(page.context(), server.origin, account, account.recoveryCodes[0]);
  const freshCodesReplies = await countHandledReplies(page, FRESH_CODES_PATH);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await typeNameInMyAccount(page);
  await twoStepSection(page).getByRole("button", { name: "Make fresh recovery codes" }).click();
  await twoStepPassword(page).fill(account.password);
  await twoStepSection(page).getByLabel("Code from the app").fill(currentCode(account.secret).code);
  await markDocument(page);
  const profile = myAccount(page).getByTestId("account-profile");
  await refuseNotSignedIn(page, NAME_PATH);
  await refuseNotSignedIn(page, FRESH_CODES_PATH);
  const read = await holdGets(page, SESSION_PATH);
  const reads = countGets(page, SESSION_PATH);
  // The session read gives up after 5 seconds (`STATE_TIMEOUT_MS`), which reads as "cannot be
  // checked", so the held part is kept short: the busy checks, then the second refusal, then release.
  await profile.getByRole("button", { name: "Save name" }).click();
  await read.arrived;
  // Busy while the read is held: the sending label, no line, and Close and Escape held.
  await expect(profile.getByRole("button", { name: "Saving…" })).toBeVisible();
  // An empty alert is hidden, so it is read by its attribute, not its role.
  await expect(profile.locator('[role="alert"]')).toHaveText("");
  await page.keyboard.press("Escape");
  await myAccount(page).getByRole("button", { name: "Close" }).click({ force: true });
  await expect(myAccount(page)).toBeVisible();
  await twoStepSection(page).getByRole("button", { name: "Make fresh codes" }).click();
  await expect(twoStepSection(page).getByRole("button", { name: "Making codes…" })).toBeVisible();
  // "Making codes…" shows the request was sent, not that its refusal reached the page. The read is
  // released only once the page has read the refusal and gone on to the shared read: released
  // earlier, the refusal finds no read running and rightly starts its own (CI run of 1110f9c).
  await freshCodesReplies.atLeast(1);
  read.release();
  await expect(profile.getByRole("alert")).toHaveText(RENEWED);
  await expect(twoStepSection(page).getByRole("alert")).toHaveText(RENEWED);
  expect(reads(), "one session read for both refusals").toBe(1);
  await expect(endedDialog(page)).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Retired read: a refusal's session read retired by a newer read in the same tab is read again, and the form still shows the renewed-meanwhile line (E1; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "retired", "Rita Retired");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  const profile = myAccount(page).getByTestId("account-profile");
  await refuseNotSignedIn(page, NAME_PATH);
  // The refusal's read is held; a visibility read started meanwhile takes a newer generation.
  let reads = 0;
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(pathIs(SESSION_PATH), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    reads += 1;
    if (reads === 1) await held;
    return route.continue().catch(() => {});
  });
  await profile.getByRole("button", { name: "Save name" }).click();
  await expect.poll(() => reads, "the refusal's read was sent").toBe(1);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect.poll(() => reads, "the newer read was sent").toBe(2);
  release();
  await expect(profile.getByRole("alert")).toHaveText(RENEWED);
  expect(reads, "the retired read was read again").toBe(3);
  await expect(endedDialog(page)).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Renamed elsewhere: a refusal whose session read finds the same account with a new name shows the renewed-meanwhile line and the new name in the menu (E1; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "renamed", "Rolf Renamed");
  await signIn(page, server.origin, account);
  const current = await (await page.context().request.get(`${server.origin}${SESSION_PATH}`)).json();
  await typeNameInMyAccount(page);
  await markDocument(page);
  await refuseNotSignedIn(page, NAME_PATH);
  await answerNextSessionRead(page, jsonReply(200, { ...current, name: "Rolf Renamed Elsewhere" }));
  const profile = myAccount(page).getByTestId("account-profile");
  await profile.getByRole("button", { name: "Save name" }).click();
  await expect(profile.getByRole("alert")).toHaveText(RENEWED);
  await expect(page.getByTestId("account-name")).toHaveText("Rolf Renamed Elsewhere");
  await expect(endedDialog(page)).toHaveCount(0);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

test("Wrong account, password and sessions: a password change or Sign out everywhere else answered account_changed shows its line by the form, then reloads as the account now signed in (E11; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const first = await newAccount(playwright, server, testInfo, "changed2-a", "Cora Firstagain");
  const second = await newAccount(playwright, server, testInfo, "changed2-b", "Dora Secondagain");
  await anotherSession(playwright, server.origin, first);
  const changed = () => jsonReply(409, { error: { code: "account_changed", message: ACCOUNT_CHANGED } });
  for (const form of ["password", "sessions"]) {
    await signInContextAs(page.context(), server.origin, first);
    await page.goto(`${server.origin}/`);
    await expect(page.getByTestId("account-name")).toHaveText(first.name);
    await openMyAccount(page);
    await markDocument(page);
    const section = myAccount(page).getByTestId(form === "password" ? "account-password" : "account-sessions-section");
    const path = form === "password" ? PASSWORD_PATH : SIGN_OUT_OTHERS_PATH;
    const handler = (route) => (route.request().method() === "POST" ? route.fulfill(changed()) : route.fallback());
    await page.route(pathIs(path), handler);
    await signInContextAs(page.context(), server.origin, second);
    const read = await holdGets(page, SESSION_PATH);
    if (form === "password") {
      await section.getByLabel("Current password").fill(first.password);
      await section.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
      await section.getByLabel("New password again").fill(NEW_PASSWORD);
      await section.getByRole("button", { name: "Change password" }).click();
    } else {
      await section.getByRole("button", { name: "Sign out everywhere else" }).click();
    }
    await expect(section.getByRole("alert")).toHaveText(ACCOUNT_CHANGED);
    await read.arrived;
    expect(await documentMarked(page), "nothing reloaded before the read answered").toBe(true);
    read.release();
    await expect(page.getByTestId("account-name")).toHaveText(second.name);
    expect(await documentMarked(page), `the page reloaded (${form})`).toBe(false);
    await read.remove();
    await page.unroute(pathIs(path), handler);
  }
});

test("Read after a change refused: a sign-out-others with no answer, after the session ended elsewhere, reads the account again and opens the dialog over My account (E1; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "after-change", "Alma Afterchange");
  await anotherSession(playwright, server.origin, account);
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  // The tokens' own read, refused once the session has ended, would open the dialog before the press.
  await expect(myAccount(page).getByTestId("access-tokens")).not.toHaveAttribute("aria-busy");
  await markDocument(page);
  await page.route(pathIs(SIGN_OUT_OTHERS_PATH), (route) => (route.request().method() === "POST" ? route.abort("failed") : route.fallback()));
  await endSessionThroughApi(playwright, page.context(), server.origin);
  const sessions = myAccount(page).getByTestId("account-sessions-section");
  await sessions.getByRole("button", { name: "Sign out everywhere else" }).click();
  await expect(endedDialog(page)).toBeVisible();
  await expect(page.locator(".my-account-panel")).toHaveCount(1);
  expect(await typedName(page)).toBe(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

// Pull request 14, review round 1.

/**
 * Takes the server's answer to the page's next session read (GET) when it arrives, but gives the
 * page that answer only at `release()`: the read is answered as it was at the moment it was sent.
 * `arrived` settles with the server's body; `request()` is the held request.
 */
async function holdNextSessionAnswer(page) {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let arrive;
  const arrived = new Promise((resolve) => { arrive = resolve; });
  let heldRequest = null;
  const handler = async (route) => {
    if (route.request().method() !== "GET" || heldRequest) return route.fallback();
    heldRequest = route.request();
    const real = await route.fetch();
    arrive(await real.json());
    await gate;
    await route.fulfill({ response: real }).catch(() => {});
  };
  await page.route(pathIs(SESSION_PATH), handler);
  return { arrived, release: () => release(), request: () => heldRequest, remove: () => page.unroute(pathIs(SESSION_PATH), handler) };
}

/**
 * Counts, in the page, the session read replies (GET) the app has handled (pull request 14, review
 * round 2). From the page's first script on, each session reply's `json()` adds one in a later task.
 * Everything the app does with the reply until its next await (`readSession`'s return, then the
 * caller's decision and its state updates) runs in microtasks chained to that promise, so it has all
 * run by then. `allHandled()` waits until the count reaches the number of session reads the page has
 * received whole (`requestfinished`), then for two frames, so a render a decision queued has been
 * drawn. Every reply in these tests is JSON the app reads. It counts one document: the page's count
 * starts again on each load, so call `allHandled()` only for reads made after the test's last
 * navigation. Test-side only: the application has no hook for it.
 */
async function countHandledSessionReads(page) {
  let finished = 0;
  page.on("requestfinished", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === SESSION_PATH) finished += 1;
  });
  await page.addInitScript((path) => {
    window.__handledSessionReads = 0;
    const json = Response.prototype.json;
    Response.prototype.json = function handledJson(...args) {
      const reading = json.apply(this, args);
      let sessionRead = false;
      try { sessionRead = new URL(this.url).pathname === path; } catch { sessionRead = false; }
      if (sessionRead) {
        const handled = () => setTimeout(() => { window.__handledSessionReads += 1; }, 0);
        reading.then(handled, handled);
      }
      return reading;
    };
  }, SESSION_PATH);
  return {
    async allHandled() {
      const expected = finished;
      await page.waitForFunction((n) => window.__handledSessionReads >= n, expected, { timeout: 10_000 }).catch(async (error) => {
        const seen = await page.evaluate(() => window.__handledSessionReads).catch(() => "unreadable");
        throw new Error(`the app handled ${seen} of the ${expected} session replies received: ${error.message}`);
      });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    },
  };
}

/**
 * Opens, in `page`, a channel of its own on the session channel, resolving `window.__signedOutSeen`
 * at the first `signed-out` message (pull request 14, review round 2). The app's channel is made when
 * its module loads, so it is older: a message is delivered to a page's channels in the order they
 * were made (HTML's BroadcastChannel `postMessage`), so once this one has it, the app's listener has
 * run. Call it before the message is posted; `signedOutSeen(page)` waits for it.
 */
async function watchSignedOut(page) {
  await page.evaluate(() => {
    window.__signedOutSeen = new Promise((resolve) => {
      const channel = new BroadcastChannel("site-survey-design-session");
      channel.addEventListener("message", (event) => {
        if (event.data?.kind !== "signed-out") return;
        channel.close();
        resolve(true);
      });
    });
  });
}

const signedOutSeen = (page) => page.evaluate(() => window.__signedOutSeen);

test("Round 1, a form opened while the resume's session check runs stays: the turn-on step opened during E1's read is not replaced by the failure text", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "resume-wait", "Ros Resumewait");
  const reads = await countHandledSessionReads(page);
  await useOwnAddress(page, testInfo);
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  await expect(twoStepSection(page).getByRole("button", { name: "Turn on two-step verification" })).toBeVisible();
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  // After the same-account sign-in, the resume's account read is refused not_signed_in, answered only
  // once the load's own session read (issued just after it) has had its reply; E1's session read,
  // which starts only once all three of the load's reads have answered, is then held until a form
  // has been opened.
  let accountRequestSeen = false;
  let loadSessionRequest = null;
  let loadSessionSettle;
  const loadSessionSettled = new Promise((resolve) => { loadSessionSettle = resolve; });
  const isGet = (request, path) => request.method() === "GET" && new URL(request.url()).pathname === path;
  page.on("request", (request) => {
    if (!accountRequestSeen && isGet(request, ACCOUNT_PATH)) accountRequestSeen = true;
    else if (accountRequestSeen && !loadSessionRequest && isGet(request, SESSION_PATH)) loadSessionRequest = request;
  });
  page.on("requestfinished", (request) => { if (request === loadSessionRequest) loadSessionSettle(); });
  page.on("requestfailed", (request) => { if (request === loadSessionRequest) loadSessionSettle(); });
  let refusedServed = false;
  let releaseLost;
  const lostGate = new Promise((resolve) => { releaseLost = resolve; });
  let lostArrive;
  const lostArrived = new Promise((resolve) => { lostArrive = resolve; });
  let lostHeld = false;
  let lostRequest = null;
  const accountHandler = async (route) => {
    if (route.request().method() !== "GET" || refusedServed) return route.fallback();
    await loadSessionSettled;
    refusedServed = true;
    return route.fulfill(notSignedInReply());
  };
  const sessionHandler = async (route) => {
    if (route.request().method() !== "GET" || !refusedServed || lostHeld) return route.fallback();
    lostHeld = true;
    lostRequest = route.request();
    lostArrive();
    await lostGate;
    return route.continue().catch(() => {});
  };
  await page.route(pathIs(ACCOUNT_PATH), accountHandler);
  await page.route(pathIs(SESSION_PATH), sessionHandler);
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await lostArrived;
  // While E1's read is out, the overview is on screen: the turn-on step is opened and a password typed.
  await twoStepSection(page).getByRole("button", { name: "Turn on two-step verification" }).click();
  await twoStepPassword(page).fill("typed while the check ran");
  // Once E1's reply has been received and every session reply handled, the resume has decided
  // whether to keep the form (review round 2).
  const lostFinished = page.waitForEvent("requestfinished", { predicate: (request) => request === lostRequest, timeout: 4_000 });
  releaseLost();
  await lostFinished;
  await reads.allHandled();
  await expect(twoStepPassword(page)).toHaveValue("typed while the check ran");
  await expect(twoStepSection(page).getByTestId("two-step-load-failed")).toHaveCount(0);
  await page.unroute(pathIs(ACCOUNT_PATH), accountHandler);
  await page.unroute(pathIs(SESSION_PATH), sessionHandler);
  expect(await documentMarked(page)).toBe(true);
});

test("Round 1, a signed-out message during the dialog's same-account read: the read answered signed in still closes the dialog, then the message's own read runs and shows the full sign-in page", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "signedout-wait", "Sid Signedoutwait");
  await signIn(page, server.origin, account);
  await openMyAccount(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  // The other tab is made before the read is held: made while it was held, its creation once took
  // 9.1 s under load, past the held read's 5-second deadline (review round 4's five-file run).
  const other = await context.newPage();
  // The dialog's read after its sign-in is answered as the server answered it when it arrived
  // (signed in), but only after another tab has signed out deliberately and said so.
  const read = await holdNextSessionAnswer(page);
  await passwordInDialog(page, account);
  expect((await read.arrived).signedIn, "the held read found the new session signed in").toBe(true);
  try {
    await other.goto(`${server.origin}/`);
    await expect(other.getByTestId("account-name")).toHaveText(account.name);
    await endSessionThroughApi(playwright, context, server.origin);
    await watchSignedOut(page);
    await other.evaluate(() => {
      const channel = new BroadcastChannel("site-survey-design-session");
      channel.postMessage({ kind: "signed-out" });
      channel.close();
    });
    // The app has had the message while its read is still held, so it waits for that read (review
    // round 2): released below, the read's same-account close must replay it.
    expect(await signedOutSeen(page)).toBe(true);
    expect(read.request(), "the dialog's read is the one held").not.toBeNull();
    // Nothing has acted on it yet: the dialog is still up, and no sign-in page shows.
    await expect(endedDialog(page)).toBeVisible();
    await expect(signInHeading(page)).toHaveCount(0);
    // The dialog first closes as the same account: the sign-in-in-place ping goes out.
    const ping = page.waitForRequest((request) => request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/session/use");
    read.release();
    await ping;
    await expect(signInHeading(page)).toBeVisible();
    await expect(endedDialog(page)).toHaveCount(0);
    await expect(page.getByTestId("account-name")).toHaveCount(0);
  } finally {
    await read.remove();
    await other.close();
  }
});

test("Round 1, the sign-in page's own read made stale by a newer one that found the session signed out: the older answer (signed in) does not open the app", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "stale-signin-read", "Sol Stalesignin");
  const reads = await countHandledSessionReads(page);
  await page.goto(`${server.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  const read = await holdNextSessionAnswer(page);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  expect((await read.arrived).signedIn, "the sign-in's own read found the session signed in").toBe(true);
  // Another tab signs out; this page's visibility read finds it signed out, which changes nothing
  // on the sign-in page.
  await endSessionThroughApi(playwright, page.context(), server.origin);
  const newer = page.waitForResponse((response) => response.request().method() === "GET" && new URL(response.url()).pathname === SESSION_PATH && response.request() !== read.request());
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  expect((await (await newer).json()).signedIn, "the newer read found the session signed out").toBe(false);
  await settlePage(page);
  // Once the held reply has been received and every session reply handled, `signedInFromPage` has
  // decided on it, and any render it queued is drawn (review round 2).
  const finished = page.waitForEvent("requestfinished", { predicate: (request) => request === read.request(), timeout: 4_000 });
  read.release();
  await finished;
  await reads.allHandled();
  await expect(signInHeading(page)).toBeVisible();
  await expect(page.getByTestId("account-name")).toHaveCount(0);
  await read.remove();
});

// ---------------------------------------------------------------------------------------------
// Story 1.21, spec 4 (D-16; criterion 20): the session-ended dialog's trap and focus on close, added
// before its mechanics move into the shared ModalDialog. Passing on the unchanged tree.

/** The session-ended dialog's first and last items: Email, and its own Sign out. */
function endedItems(page) {
  const dialog = endedDialog(page);
  return { first: dialog.getByLabel("Email"), last: dialog.getByRole("button", { name: "Sign out" }) };
}

test("Story 1.21 spec 4: session-ended dialog, Tab from the last item goes to the first and Shift+Tab from the first to the last; with focus blurred to the body, Tab goes to the first item and Shift+Tab to the last", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "d16trap", "Tess Trap");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const { first, last } = endedItems(page);
  await expect(first).toBeVisible();
  await expect(last).toBeVisible();
  // Tab from the last item wraps to the first, Shift+Tab from the first to the last.
  await last.focus();
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
  // Focus on the body (the page is inert, so this stands for focus lost): Tab brings it to the first item.
  await page.evaluate(() => document.activeElement?.blur());
  expect(await page.evaluate(() => document.activeElement === document.body), "focus is on the body").toBe(true);
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  // And Shift+Tab, from the body again, to the last.
  await page.evaluate(() => document.activeElement?.blur());
  expect(await page.evaluate(() => document.activeElement === document.body), "focus is on the body again").toBe(true);
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
});

test("Story 1.21 spec 4: session-ended dialog on a page reached signed in by cookie (the sign-in form's code not yet loaded as the dialog opens), signing in again returns focus to the element focused before the dialog opened", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "d16return", "Rhea Return");
  // Signed in through the API, so the page reached signed in by cookie never showed the sign-in
  // page; the app preloads the sign-in form's code, and here that request is held, so the code is
  // not yet loaded as the dialog opens (the path where nothing else moves focus first).
  const signedIn = await page.context().request.post(`${server.origin}${SIGN_IN_PATH}`, {
    headers: { origin: server.origin, ...APP }, data: { email: account.email, password: account.password },
  });
  expect(signedIn.status(), "the sign-in through the API").toBe(200);
  let releaseChunk;
  const held = new Promise((resolve) => { releaseChunk = resolve; });
  let chunkAsked = 0;
  let chunkAskedBeforeLoad = 0;
  let loadFired = false;
  page.once("load", () => { loadFired = true; });
  const chunk = (url) => /\/assets\/SignInPage-[^/]*\.js$/.test(new URL(url).pathname);
  await page.route(chunk, async (route) => {
    chunkAsked += 1;
    if (!loadFired) chunkAskedBeforeLoad += 1;
    await held;
    await route.continue().catch(() => {});
  });
  // The app asks for the sign-in code once the session reads as signed in. Under Playwright's
  // WebKit (the iPhone profile), when that request began before the window's load event and was
  // held here, load never fired (so page.goto timed out) and the page rendered no frames
  // (requestAnimationFrame did not run, so clicks never passed Playwright's stability check) until
  // the code arrived; Chromium did neither (pull request 32, round 2). So this test holds the app's
  // session read until load, and the code is always asked for, and held, after it; a pending
  // session read does not hold load. The app gives up on that read after 5 s (STATE_TIMEOUT_MS), so
  // this relies on load coming well within 5 s of the app's script running, as it normally does.
  const loaded = page.waitForEvent("load").catch(() => {});
  await page.route(pathIs(SESSION_PATH), async (route) => {
    if (route.request().method() === "GET") await loaded;
    await route.fallback().catch(() => {});
  });
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await typeNameInMyAccount(page);
  const nameField = myAccount(page).getByLabel("Name", { exact: true });
  await nameField.focus();
  await expect(nameField).toBeFocused();
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: ENDED_HEADING })).toBeFocused();
  // The form's code is not loaded: the dialog shows no form yet. Then it loads, and the same account signs in again.
  expect(chunkAsked, "the sign-in form's code was asked for, and is held").toBeGreaterThan(0);
  expect(chunkAskedBeforeLoad, "the sign-in form's code was not asked for before the window's load").toBe(0);
  await expect(dialog.getByLabel("Email")).toHaveCount(0);
  // Nothing in it can take focus yet, so Tab and Shift+Tab put focus on its heading.
  const heading = dialog.getByRole("heading", { name: ENDED_HEADING });
  await page.keyboard.press("Tab");
  await expect(heading).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(heading).toBeFocused();
  releaseChunk();
  await expect(dialog.getByLabel("Email")).toBeVisible();
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(nameField).toBeFocused();
});

// Story 1.17, spec 8 (D-11, D-16): "Forgot password" in the session-ended dialog. The read that finds the
// session signed out is answered by the test with `passwordResetByEmail: true` (email is off on this server);
// the request is answered by the test too. Nothing is sent to any real service.
test("Forgot password in the session-ended dialog: the control sits in the dialog; its view has a level-3 heading with focus; the request works; Back to sign in, then signing in, closes the dialog and the typed name is still there", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "forgotdialog", "Flora Forgotdialog");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await markDocument(page);
  const remove = await answerNextSessionRead(page, jsonReply(200, { signedIn: false, installationName: SIGN_IN_ADMIN.installationName, passwordResetByEmail: true }));
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await remove();
  const sent = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/password/forgot") sent.push(request.postDataJSON());
  });
  await page.route(pathIs("/api/v1/password/forgot"), (route) => route.fulfill(jsonReply(200, {})));
  await dialog.getByRole("button", { name: "Forgot password", exact: true }).click();
  const heading = dialog.getByRole("heading", { name: "Reset your password", level: 3 });
  await expect(heading).toBeFocused();
  await expect(dialog.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
  await dialog.getByLabel("Email").fill(account.email);
  await dialog.getByRole("button", { name: "Send reset link" }).click();
  await expect(dialog.getByRole("status")).toHaveText("If that email has an account here, a message with a reset link is on its way. The link works for 1 hour. If nothing arrives in a few minutes, check your spam folder or ask an administrator.");
  expect(sent).toEqual([{ email: account.email }]);
  // The pending input was not touched, and nothing signed anyone in or out.
  expect(await typedName(page)).toBe(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { within: '[data-testid="session-ended"]' });
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Back to sign in", exact: true }).click();
  await expect(dialog.getByLabel("Email")).toBeFocused();
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await expect(myAccount(page).getByLabel("Name", { exact: true })).toHaveValue(TYPED_NAME);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
});

const FORGOT_ROUTE = "/api/v1/password/forgot";
const FORGOT_REPLY_LINE = "If that email has an account here, a message with a reset link is on its way. The link works for 1 hour. If nothing arrives in a few minutes, check your spam folder or ask an administrator.";

/** Opens the session-ended dialog with the read that finds the session signed out saying `passwordResetByEmail: value`. */
async function endedWithFlag(page, value) {
  const remove = await answerNextSessionRead(page, jsonReply(200, { signedIn: false, installationName: SIGN_IN_ADMIN.installationName, passwordResetByEmail: value }));
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect(endedDialog(page)).toBeVisible();
  await remove();
}

function watchForgotRequests(page) {
  const sent = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === FORGOT_ROUTE) sent.push(request.postDataJSON());
  });
  return sent;
}

test("Forgot password in the dialog with email off: the read saying false shows the one line, focused, no view and nothing sent", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "forgotoff", "Offa Forgotoff");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await endedWithFlag(page, false);
  const sent = watchForgotRequests(page);
  const dialog = endedDialog(page);
  await dialog.getByRole("button", { name: "Forgot password", exact: true }).click();
  const line = dialog.getByRole("status");
  await expect(line).toHaveText("Ask an administrator for a reset link.");
  await expect(line).toBeFocused();
  await expect(dialog.getByRole("heading", { name: "Reset your password" })).toHaveCount(0);
  expect(sent).toEqual([]);
  expect(await typedName(page)).toBe(TYPED_NAME);
});

test("Forgot password after the dialog's own sign-out: the full sign-in page, the value unknown, the request answered {} by the test shows the one reply", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "forgotafter", "Afta Forgotafter");
  await signIn(page, server.origin, account);
  await page.locator(".account-trigger").click();
  await page.locator(".account-trigger").click();
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  await page.route(pathIs(FORGOT_ROUTE), (route) => route.fulfill(jsonReply(200, {})));
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(signInHeading(page)).toBeVisible();
  await page.getByRole("button", { name: "Forgot password", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeFocused();
  await page.getByLabel("Email").fill(account.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(FORGOT_REPLY_LINE);
});

test("Late reply after the dialog's sign-out: the request held, Sign out confirmed, then released; no reply line shows and focus does not move", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "forgotlate", "Lata Forgotlate");
  const forgotReplies = await countHandledReplies(page, FORGOT_ROUTE);
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await endedWithFlag(page, true);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(pathIs(FORGOT_ROUTE), async (route) => {
    await held;
    return route.fulfill(jsonReply(200, {}));
  });
  const dialog = endedDialog(page);
  await dialog.getByRole("button", { name: "Forgot password", exact: true }).click();
  await dialog.getByLabel("Email").fill(account.email);
  await dialog.getByRole("button", { name: "Send reset link" }).click();
  await expect(dialog.getByRole("button", { name: "Sending…" })).toBeVisible();
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  // The typed name is pending input, so the warning comes first.
  await dialog.getByRole("button", { name: "Sign out and remove it" }).click();
  await expect(signInHeading(page)).toBeVisible();
  const focusedBefore = await page.evaluate(() => `${document.activeElement?.tagName}#${document.activeElement?.id}`);
  release();
  await forgotReplies.atLeast(1);
  await settlePage(page);
  await expect(page.getByRole("main").getByRole("status")).toHaveCount(0);
  expect(await page.evaluate(() => `${document.activeElement?.tagName}#${document.activeElement?.id}`)).toBe(focusedBefore);
});

test("Two-step bound to the page's account (SCRUM-298): with the cookie now another account's, a set-up's Continue in My account is refused account_changed, the page reloads as that account with no key shown, and nothing of that account changes", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const shown = await newAccount(playwright, server, testInfo, "bound-shown", "Saga Shown");
  const other = await newAccount(playwright, server, testInfo, "bound-other", "Olof Other");
  await useOwnAddress(page, testInfo);
  await signIn(page, server.origin, shown);
  await openMyAccount(page);
  await twoStepSection(page).getByRole("button", { name: "Turn on two-step verification" }).click();
  await twoStepPassword(page).fill(shown.password);
  await signInContextAs(page.context(), server.origin, other);
  await markDocument(page);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === TWO_STEP_START_PATH);
  await twoStepSection(page).getByRole("button", { name: "Continue" }).click();
  expect((await answered).status(), "refused for the other account").toBe(409);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  expect(await documentMarked(page), "the page reloaded as that account").toBe(false);
  await expect(page.getByTestId("two-step-key")).toHaveCount(0);
  const state = await (await page.context().request.get(`${server.origin}/api/v1/account/two-step`)).json();
  expect(state.enabled, "the other account's two-step verification").toBe(false);
});

for (const { label, open, send, path, code } of [
  { label: "fresh recovery codes", open: "Make fresh recovery codes", send: "Make fresh codes", path: FRESH_CODES_PATH, code: true },
  { label: "turning it off", open: "Turn off two-step verification", send: "Turn off", path: TURN_OFF_PATH, code: false },
]) {
  test(`Two-step bound to the page's account (SCRUM-298): with the cookie now another account's, ${label} in My account is refused account_changed, the page reloads as that account with no code shown, and that account's two-step verification and codes stay`, async ({ page, playwright }, testInfo) => {
    const [server] = servers(testInfo);
    const slug = code ? "fresh" : "off";
    const shown = await newAccount(playwright, server, testInfo, `bound-${slug}-shown`, "Saga Shown");
    const other = await newAccount(playwright, server, testInfo, `bound-${slug}-other`, "Olof Other");
    await useOwnAddress(page, testInfo);
    await signIn(page, server.origin, shown);
    const { secret } = await turnOnThroughApi(page.context().request, server.origin, shown.password);
    await openMyAccount(page);
    await twoStepSection(page).getByRole("button", { name: open }).click();
    await twoStepPassword(page).fill(shown.password);
    if (code) await twoStepSection(page).getByLabel("Code from the app").fill(currentCode(secret).code);
    await signInContextAs(page.context(), server.origin, other);
    const others = await turnOnThroughApi(page.context().request, server.origin, other.password);
    await markDocument(page);
    const answered = page.waitForResponse((response) => new URL(response.url()).pathname === path);
    await twoStepSection(page).getByRole("button", { name: send, exact: true }).click();
    expect((await answered).status(), "refused for the other account").toBe(409);
    await expect(page.getByTestId("account-name")).toHaveText(other.name);
    expect(await documentMarked(page), "the page reloaded as that account").toBe(false);
    await expect(page.getByTestId("two-step-codes")).toHaveCount(0);
    const state = await (await page.context().request.get(`${server.origin}/api/v1/account/two-step`)).json();
    expect(state, "the other account's two-step verification").toMatchObject({ enabled: true, recoveryCodesRemaining: others.recoveryCodes.length });
    const still = await signInWithRecoveryCode(playwright, server.origin, other, others.recoveryCodes[0]);
    expect(still.status, "an earlier recovery code of the other account").toBe(200);
  });
}

const LEAVE_PATH = "/api/v1/session/leave-sign-in";

/** Whether the server still holds the session `cookie` names. */
async function sessionLives(playwright, origin, cookie) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.get(`${origin}${SESSION_PATH}`, { headers: { ...APP, cookie: `${cookie.name}=${cookie.value}` } });
    return (await reply.json()).signedIn;
  } finally {
    await api.dispose();
  }
}

/** On the shown password form, a second step the server takes and whose reply is lost; answers the session cookie it set. */
async function loseSecondStep(page, form, account, recoveryCode) {
  await page.route(pathIs(SECOND_STEP_PATH), async (route) => {
    await route.fetch();
    await route.abort("failed");
  }, { times: 1 });
  await form.getByLabel("Email").fill(account.email);
  await form.getByLabel("Password").fill(account.password);
  await form.getByRole("button", { name: "Sign in" }).click();
  await form.getByRole("button", { name: "Use a recovery code" }).click();
  await form.getByLabel("Recovery code").fill(recoveryCode);
  await form.getByRole("button", { name: "Sign in with recovery code" }).click();
  await expect(form.getByRole("alert")).toHaveText("The server could not be reached. Check the connection and try again.");
  const [orphan] = await cookiesNamed(page.context(), SESSION_COOKIE);
  expect(orphan, "the lost reply set the session cookie").toBeTruthy();
  return orphan;
}

/** Signs in as another tab whose sign-in does not carry the lost step's cookie, so that session is left to the page. */
async function signInElsewhere(context, origin, account, recoveryCode) {
  await context.clearCookies();
  await signInContextWithRecoveryCode(context, origin, account, recoveryCode);
}

test("A lost second step in the session-ended dialog, then the same account signs in elsewhere: the dialog closes, the typed input stays, no reload, the orphaned session is ended (SCRUM-293)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "lostdialog", "Liv Lost", { twoStep: true });
  await signInContextWithRecoveryCode(context, server.origin, account, account.recoveryCodes[0]);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  const orphan = await loseSecondStep(page, endedDialog(page), account, account.recoveryCodes[1]);
  await signInElsewhere(context, server.origin, account, account.recoveryCodes[2]);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect(endedDialog(page)).toHaveCount(0);
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  // A check that nothing reloads has to wait.
  await page.waitForTimeout(1000);
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  expect(await typedName(page)).toBe(TYPED_NAME);
  expect(await sessionLives(playwright, server.origin, orphan), "the orphaned session is ended").toBe(false);
});

test("A lost second step in the session-ended dialog, the dialog closed on its own session: the leave ends it and the dialog comes back, the typed input kept, no reload (SCRUM-293)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const context = page.context();
  const account = await newAccount(playwright, server, testInfo, "lostown", "Odile Own", { twoStep: true });
  await signInContextWithRecoveryCode(context, server.origin, account, account.recoveryCodes[0]);
  await page.goto(`${server.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await typeNameInMyAccount(page);
  await markDocument(page);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(endedDialog(page)).toBeVisible();
  const orphan = await loseSecondStep(page, endedDialog(page), account, account.recoveryCodes[1]);
  const leaving = holdRoute(page, pathIs(LEAVE_PATH));
  await leaving.ready;
  // My account reads again as the dialog closes: that read is over before the session is ended.
  const resumed = page.waitForResponse((response) => new URL(response.url()).pathname === ACCOUNT_PATH);
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
  await expect(endedDialog(page)).toHaveCount(0);
  await leaving.arrived;
  await (await resumed).finished();
  await settlePage(page);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === LEAVE_PATH);
  leaving.release();
  expect(await (await answered).json()).toEqual({ sessionEnded: true });
  await expect(endedDialog(page)).toBeVisible();
  expect(await documentMarked(page), "the page did not reload").toBe(true);
  expect(await typedName(page)).toBe(TYPED_NAME);
  expect(await sessionLives(playwright, server.origin, orphan), "the orphaned session is ended").toBe(false);
});

for (const menuOpen of [true, false]) {
  test(`A sign-out that failed under the session-ended dialog, ${menuOpen ? "its message in the open menu" : "the menu closed"}, is not said once signed in again there (E01-REQ-21)`, async ({ page, playwright }, testInfo) => {
    const [server] = servers(testInfo);
    const account = await newAccount(playwright, server, testInfo, `stale${menuOpen}`, "Stina Stale");
    const replies = await countHandledReplies(page, "/api/v1/session/sign-out");
    await signIn(page, server.origin, account);
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route(pathIs("/api/v1/session/sign-out"), async (route) => {
      await held;
      await route.fulfill({ status: 500, body: "" });
    });
    const menu = page.getByRole("group", { name: "Account" });
    await page.locator(".account-trigger").click();
    await menu.getByRole("button", { name: "Sign out" }).click();
    if (!menuOpen) {
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    }
    await endSessionUnderPage(page, playwright, server.origin);
    await expect(endedDialog(page)).toBeVisible();
    release();
    await replies.atLeast(1);
    await settlePage(page);
    await passwordInDialog(page, account);
    await expect(endedDialog(page)).toHaveCount(0);
    if (!menuOpen) await page.locator(".account-trigger").click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(menu.getByRole("alert")).toHaveCount(0);
  });
}

test("A sign-out still waiting when signed in again in the dialog, then failing: the menu stays closed and says nothing when opened (E01-REQ-21)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "latesignout", "Lena Late");
  const replies = await countHandledReplies(page, "/api/v1/session/sign-out");
  await signIn(page, server.origin, account);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(pathIs("/api/v1/session/sign-out"), async (route) => {
    await held;
    await route.fulfill({ status: 500, body: "" });
  });
  const menu = page.getByRole("group", { name: "Account" });
  await page.locator(".account-trigger").click();
  await menu.getByRole("button", { name: "Sign out" }).click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await endSessionUnderPage(page, playwright, server.origin);
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  release();
  await replies.atLeast(1);
  await settlePage(page);
  await expect(menu).toHaveCount(0);
  await page.locator(".account-trigger").click();
  await expect(menu.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(menu.getByRole("alert")).toHaveCount(0);
});

test("A sign-out still waiting when signed in again in the dialog: a new press sends its own, and the old one's failure leaves that one waiting, with no message (E01-REQ-21)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "newsignout", "Nina New");
  const replies = await countHandledReplies(page, "/api/v1/session/sign-out");
  await signIn(page, server.origin, account);
  // Each sign-out is held on its own, then answered as a failure.
  const releases = [];
  await page.route(pathIs("/api/v1/session/sign-out"), async (route) => {
    await new Promise((resolve) => { releases.push(resolve); });
    await route.fulfill({ status: 500, body: "" });
  });
  const menu = page.getByRole("group", { name: "Account" });
  await page.locator(".account-trigger").click();
  await menu.getByRole("button", { name: "Sign out" }).click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await endSessionUnderPage(page, playwright, server.origin);
  await passwordInDialog(page, account);
  await expect(endedDialog(page)).toHaveCount(0);
  await page.locator(".account-trigger").click();
  await menu.getByRole("button", { name: "Sign out" }).click();
  await expect.poll(() => releases.length, { message: "the new press sends its own request" }).toBe(2);
  releases[0]();
  await replies.atLeast(1);
  await settlePage(page);
  await expect(menu.getByRole("button", { name: "Signing out…" })).toHaveAttribute("aria-disabled", "true");
  await expect(menu.getByRole("alert")).toHaveCount(0);
  releases[1]();
  await expect(menu.getByRole("alert")).toBeVisible();
});
