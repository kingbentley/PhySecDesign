// One request answered by the test. Kept out of any *.spec.mjs file, which Playwright would register as tests.

/**
 * Gives `handler` the page's next request on `url`, and every later one to the routes made before this one, or to the
 * server. `used()` says whether that request came.
 *
 * In place of `{ times: 1 }`, which removes the route after its use. When that was the page's last route, Playwright turns
 * interception off in the background, and a route made meanwhile is silently lost: its request goes to the server (CI
 * run 51253783206, and 149 of 150 times in a tight loop). This route stays, so interception stays on.
 */
export async function routeOnce(page, url, handler) {
  let used = false;
  await page.route(url, (route) => {
    if (used) return route.fallback();
    used = true;
    return handler(route);
  });
  return { used: () => used };
}
