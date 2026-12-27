// Helpers of the sign-in page's second-step tests, which are four files by subject: second-step.spec.mjs (the form),
// second-step-back.spec.mjs ("Back to sign in" while a code is being checked), second-step-leave.spec.mjs (a second
// step whose reply is lost, and the leave that ends its session) and second-step-stale.spec.mjs (what arrives late).
// Kept out of any *.spec.mjs file, which Playwright would register as tests.
import { expect } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import {
  SIGN_IN_ADMIN,
  accountThroughApi as makeAccount,
  completeSetupThroughApi,
  emailFor as emailWith,
  watchFocusOnAppear,
} from "./two-step-helpers.mjs";
import { useOwnAddress, addressFor } from "./test-addresses.mjs";

export const PASSWORD = "a second-step tester's long passphrase";
export const SECOND_STEP_PATH = "/api/v1/session/second-step";

// The header the app's own page adds (standing rule 13).
export const APP = { "x-site-survey-design": "1" };
export const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;
export const HEADING = "Two-step verification";
export const EXPIRED = "This sign-in has expired. Sign in again with your email and password.";
export const servers = (testInfo) => signInServers(testInfo.project.name);
export const emailFor = (label, testInfo) => emailWith(label, testInfo, "secondstep");
export const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SIGN_IN_ADMIN.installationName}` });
export const secondHeading = (page) => page.getByRole("heading", { name: HEADING });
export const codeField = (page) => page.getByLabel("Code", { exact: true });
export const passwordField = (page) => page.getByLabel("Password", { exact: true });

export const LEAVE_PATH = "/api/v1/session/leave-sign-in";
export const isPath = (path) => (url) => new URL(url).pathname === path;

/** Each test starts on a server that is set up, its page counted under its own address (test-addresses.mjs). */
export async function beforeEachSecondStep({ page, request }, testInfo) {
  await completeSetupThroughApi(request, servers(testInfo)[0]);
  await useOwnAddress(page, testInfo);
}

/**
 * `two-step-helpers.mjs`'s account for these tests: its set-up is confirmed with the previous step's code, so each
 * test signs in with the current code at once. No test here depends on the wait for the next step.
 */
export const accountThroughApi = (playwright, origin, account) => makeAccount(playwright, origin, { ...account, confirmPreviousStep: true });

export async function cookiesNamed(context, pattern) {
  return (await context.cookies()).filter((cookie) => pattern.test(cookie.name));
}

/** Checks that `actual` equals `expected` without printing either on failure. */
export function expectSecretEqual(actual, expected, what) {
  expect(String(actual) === String(expected), what).toBe(true);
}

/**
 * Fills the password form on the page and signs in; with `watchHeading`, also records whether the
 * second step's heading has focus as it appears (it shows after the sign-in reply).
 */
export async function passwordStep(page, account, { watchHeading = false } = {}) {
  await page.getByLabel("Email").fill(account.email);
  await passwordField(page).fill(account.password);
  if (watchHeading) await watchFocusOnAppear(page, "heading", HEADING);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-in");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await reply;
}

/** Opens the sign-in page once and completes the password step, ending on the second step. */
export async function openSecondStep(page, origin, account, options) {
  await page.goto(`${origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await passwordStep(page, account, options);
  await expect(secondHeading(page)).toBeVisible();
}

/** Submits the shown second-step form and waits for its reply; answers the reply's status. */
export async function submitAndWait(page, button) {
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === SECOND_STEP_PATH);
  await page.getByRole("button", { name: button, exact: true }).click();
  return (await reply).status();
}

/** Records every request to the second-step route, for the "no request" rows. */
export function countSecondStepRequests(page) {
  const sent = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === SECOND_STEP_PATH) sent.push(request.method());
  });
  return sent;
}

/**
 * Counts, per path, the reply bodies the page has finished reading (the clients read each with
 * `response.json()`), so a test can tell when a held reply has reached the page's code. Call before
 * the page loads (pull request 13, review round 1).
 */
export async function countBodiesRead(page) {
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

/** Two frames and a task: what the page does in response to something that has already happened is done. */
export async function afterFrames(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
}

/** Counts the requests the page sends to `path`. */
export function countRequests(page, path) {
  const seen = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname === path) seen.push(request.url()); });
  return seen;
}

/**
 * Makes the page's second-step fetch go to the real server and come back with its headers (and so
 * its cookies) at once, while its body is held until `window.__releaseBody()`: the case where a
 * success's headers had already arrived when the person goes back. The page's abort errors the body.
 */
export async function holdSecondStepBody(page) {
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

/** The session read answers signed out; it also clears the dead cookie that leaving a second step keeps (SCRUM-293). */
export async function expectSignedOut(context, origin) {
  const session = await context.request.get(`${origin}/api/v1/session`);
  expect((await session.json()).signedIn, "the session read answers signed out").toBe(false);
  expect(await cookiesNamed(context, SESSION_COOKIE)).toEqual([]);
}

/**
 * Signs `account` in without the page and puts its cookies in the browser, as a sign-in in another tab does; answers
 * its session cookie. The request presents none of the browser's cookies, so the server replaces no session.
 */
export async function signInElsewhere(context, playwright, origin, account, testInfo) {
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
export async function sessionReadWith(playwright, origin, cookie) {
  const other = await playwright.request.newContext();
  try {
    return await (await other.get(`${origin}/api/v1/session`, { headers: { ...APP, cookie: `${cookie.name}=${cookie.value}` } })).json();
  } finally {
    await other.dispose();
  }
}

/**
 * The page's first second-step fetch goes to the real server and completes (the browser stores the
 * session cookie), but the page gets its body cut off part-way; from then on the page's session
 * reads fail as a network error does, until `window.__failSessionReads` is set false. Every other
 * request goes through (review round 4). While `window.__holdSessionReads` is set, a session read
 * goes to the server and is answered there, but the page gets the reply only at
 * `window.__releaseSessionRead()`; `window.__heldReadSignedIn` says what the server answered (review
 * round 5).
 */
export async function cutSecondStepAndFailReads(page) {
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

/**
 * Holds a route until the returned `release()`; `reached` settles when the request arrives. With
 * `fulfil`, the held request is answered with it instead of going to the server.
 */
export async function holdRoute(page, path, { fulfil } = {}) {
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
