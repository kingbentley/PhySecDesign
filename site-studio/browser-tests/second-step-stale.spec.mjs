import { expect, test } from "@playwright/test";
import { nextCode } from "./two-step-helpers.mjs";
import {
  EXPIRED,
  LEAVE_PATH,
  PASSWORD,
  SECOND_STEP_PATH,
  SESSION_COOKIE,
  accountThroughApi,
  afterFrames,
  beforeEachSecondStep,
  codeField,
  cookiesNamed,
  countRequests,
  countSecondStepRequests,
  cutSecondStepAndFailReads,
  emailFor,
  expectSignedOut,
  holdRoute,
  holdSecondStepBody,
  isPath,
  openSecondStep,
  passwordField,
  passwordStep,
  servers,
  signInElsewhere,
  signInHeading,
} from "./second-step-helpers.mjs";

// The sign-in page's second step (second-step.spec.mjs says how these files run). Story 1.6, spec 5: the sign-in
// page's leftovers from story 1.5's review rounds 4 and 5 (deferred-intake rows 22 to 28; row 29 is a record of
// repeated runs in the spec file, not a test here; D-13 and ruling 1 of 2026-11-26): what arrives late, or after the
// page has gone.

// Serial, as each server holds one installation. Each sign-in runs a deliberately slow scrypt hash.
test.describe.configure({ mode: "serial", timeout: 120_000 });

test.beforeEach(beforeEachSecondStep);

const SIGN_IN_PATH = "/api/v1/session/sign-in";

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
