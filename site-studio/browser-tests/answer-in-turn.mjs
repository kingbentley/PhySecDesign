// The page's POST requests to one address, answered by the test in turn and counted (story 12.1). Kept out of any
// *.spec.mjs file, which Playwright would register as tests.
import { expect } from "@playwright/test";
import { REFUSALS } from "../shared/refusal.ts";

/** The server's own reply for a refusal's code, as shared/refusal.ts words it. */
export function refusalFor(code, extra = {}) {
  const { status, message } = REFUSALS[code];
  return { status, contentType: "application/json", body: JSON.stringify({ error: { code, message, ...extra } }) };
}

/** An answer that never comes: the connection ends. */
export const NO_ANSWER = (route) => route.abort("connectionreset");

/**
 * Answers the page's POSTs to `path` with each of `answers` in turn: a reply to fulfil, or a function of the route.
 * After the last one, requests go to the server. `count()` is every POST the page has sent there, those included.
 */
export async function answerInTurn(page, path, answers) {
  let count = 0;
  await page.route((url) => url.pathname === path, (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const answer = answers[count];
    count += 1;
    if (!answer) return route.continue();
    return typeof answer === "function" ? answer(route) : route.fulfill(answer);
  });
  return { count: () => count };
}

/** The page has sent `count` requests, and sends no other by itself, nor when its tab is shown again. */
export async function expectNoneSentByItself(page, sent, count) {
  expect(sent.count(), "requests sent when asked").toBe(count);
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await page.waitForTimeout(500);
  expect(sent.count(), "no request the person did not ask for").toBe(count);
}

/**
 * An answer for `answerInTurn`: the server really makes the change, and the page is told that it may have been saved, as
 * when the store stops between the two. The cookies the lost reply would have set do not reach the browser, unless
 * `cookies` keeps them.
 */
export function madeButNotKnown({ cookies = false } = {}) {
  return async (route) => {
    const context = route.request().frame().page().context();
    const before = await context.cookies();
    const made = await route.fetch();
    expect(made.status(), "the server made the change").toBe(200);
    if (!cookies) {
      await context.clearCookies();
      await context.addCookies(before);
    }
    await route.fulfill(refusalFor("may_have_been_saved"));
  };
}
