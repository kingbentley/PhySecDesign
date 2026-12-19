// Waiting until the page has acted on a reply, for a check that something does not change after it. Kept out
// of any *.spec.mjs file, which Playwright would register as tests.

/**
 * Counts the replies on `path` the page has read and acted on. An init script wraps
 * `Response.prototype.text` (how `postJson` reads a reply) and counts a reply one task after its
 * body is read, so every step the page chains on it without a timer has run by then: for a refusal,
 * up to joining or starting the session read (`onSessionLost`). Call it before the page loads, once for a page:
 * the count is one for the page, whatever the path.
 */
export async function countHandledReplies(page, path) {
  await page.addInitScript((watched) => {
    window.__handledReplies = 0;
    const text = Response.prototype.text;
    Response.prototype.text = function handledText(...args) {
      const reading = text.apply(this, args);
      let mine = false;
      try { mine = new URL(this.url).pathname === watched; } catch { mine = false; }
      if (mine) {
        const handled = () => setTimeout(() => { window.__handledReplies += 1; }, 0);
        reading.then(handled, handled);
      }
      return reading;
    };
  }, path);
  return {
    /** How many the page has handled so far. */
    handled: () => page.evaluate(() => window.__handledReplies),
    async atLeast(count) {
      await page.waitForFunction((n) => window.__handledReplies >= n, count, { timeout: 10_000 }).catch(async (error) => {
        const seen = await page.evaluate(() => window.__handledReplies).catch(() => "unreadable");
        throw new Error(`the page handled ${seen} of the ${count} replies on ${path} awaited: ${error.message}`);
      });
    },
  };
}
