import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import {
  SIGN_IN_ADMIN,
  accountThroughApi,
  completeSetupThroughApi,
  emailFor as emailForSpec,
  expectAccessible,
  nextCode,
} from "./two-step-helpers.mjs";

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
// skip the rest. Each sign-in runs a slow scrypt hash, and a test with codes may wait for the next
// time step.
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
  return accountThroughApi(playwright, server.origin, { email: emailFor(label, testInfo), name, password: PASSWORD, twoStep });
}

/** Signs `page` in on the full sign-in page with the password and waits for the app. */
async function signIn(page, origin, account) {
  await page.goto(`${origin}/`);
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

/** Opens My account from the account menu and types a name, which stays unsaved. */
async function typeNameInMyAccount(page) {
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page)).toBeVisible();
  const name = myAccount(page).getByLabel("Name", { exact: true });
  await expect(name).toBeVisible();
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
  expect(found.background, "the backdrop is opaque").toMatch(/^rgb\(\d+, \d+, \d+\)$/);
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
  await expectAccessible(page);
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

test("Held second step, Back: Back to sign in while the second step's reply is held signs out without reloading; the same account then signs in and the typed name is still there", async ({ page, playwright }, testInfo) => {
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
  const signedOut = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-out", { timeout: 20_000 });
  await dialog.getByRole("button", { name: "Back to sign in" }).click();
  expect((await signedOut).status(), "the sign-out confirms").toBe(200);
  await settlePage(page);
  await expect(dialog.getByLabel("Password")).toBeFocused();
  expect(await documentMarked(page), "the confirmed sign-out did not reload the page").toBe(true);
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
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("account-name")).toHaveText(account.name);
  await endSessionUnderPage(page, playwright, server.origin);
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
});

test("Dialog's Sign out, not confirmed: the dialog stays and says 'You are still signed in. Try again.' (D-12; review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "notout", "Nina Notout");
  await signIn(page, server.origin, account);
  await typeNameInMyAccount(page);
  await endSessionUnderPage(page, playwright, server.origin);
  const dialog = endedDialog(page);
  await expect(dialog).toBeVisible();
  const refused = (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "server" }) });
  await page.route(pathIs("/api/v1/session/sign-out"), refused);
  await dialog.getByRole("button", { name: "Sign out" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("You are still signed in. Try again.");
  await expect(signInHeading(page)).toHaveCount(0);
  await expect(page.locator(".my-account-panel")).toHaveCount(1);
  expect(await typedName(page)).toBe(TYPED_NAME);
  await page.unroute(pathIs("/api/v1/session/sign-out"), refused);
});

test("Focus and stack, the invite panel: over Invite a person, Tab stays in the dialog and Escape leaves the panel; after a same-account sign-in the panel's own Escape works (review)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  await signIn(page, server.origin, SIGN_IN_ADMIN);
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "Invite a person" }).click();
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
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { email: emailFor("invite", testInfo), name: "Ivo Invite", role: "standard" } });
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
  await endSessionUnderPage(page, playwright, origin);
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
    const held = new Promise((resolve) => { release = resolve; });
    const steer = async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      reads += 1;
      if (reads === 1) { await held; return route.continue().catch(() => {}); }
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
    release();
    await settlePage(page);
    await page.waitForTimeout(300);
    await expect(page.getByTestId("account-name")).toHaveText(newer === "fails" ? account.name : "Newer Answer");
    await page.unroute(pathIs(SESSION_PATH), steer);
  }
});

test("Over the app's own pop-up: with Review the design open (a native modal), the session-ended dialog is on top and usable, the pop-up out of reach, and after a same-account sign-in the pop-up is still open and usable (axe; follow-up)", async ({ page, playwright }, testInfo) => {
  const [server] = servers(testInfo);
  const account = await newAccount(playwright, server, testInfo, "popup", "Pia Popup");
  await signIn(page, server.origin, account);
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
  await popup.getByRole("button", { name: "Back to design" }).focus();
  await expect(popup.getByRole("button", { name: "Back to design" })).toBeFocused();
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
  await expect(signInHeading(page)).toBeVisible();
  await expect(endedDialog(page)).toHaveCount(0);
});
