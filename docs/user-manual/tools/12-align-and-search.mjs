// Plan alignment, address search and the map menu.
import { PASSWORD, button, open, run, say, shot, signIn, walk, PEOPLE } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "designer4", { fresh: true });
  await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Review design").waitFor(); await page.waitForTimeout(2000);
  const tool = (name) => button(page, `${name} tool`).click();
  const map = await page.locator(".map-viewport").boundingBox();
  const at = (x, y) => page.mouse.click(map.x + map.width * x, map.y + map.height * y);
  const panel = page.locator("aside.inspector");
  await page.locator(".plan-select").click(); await button(page, "Two-point alignment").click(); await page.waitForTimeout(1200); await shot(page, "align-1-plan");
  await at(0.36, 0.30); await page.waitForTimeout(300); await at(0.64, 0.46); await page.waitForTimeout(300); await button(page, "Match building").click(); await page.waitForTimeout(900); await say(page, "align-2-building");
  await at(0.35, 0.29); await page.waitForTimeout(300); await at(0.65, 0.47); await page.waitForTimeout(900); await shot(page, "align-3-preview"); await button(page, "Apply alignment").click(); await page.waitForTimeout(500); await say(page, "align-applied");
  await page.getByLabel("Search address or coordinates").fill("99"); await button(page, "Search property").click(); await page.waitForTimeout(500); await say(page, "search-short");
  await page.getByLabel("Search address or coordinates").fill("41.8898, -87.6366"); await button(page, "Search property").click(); await page.waitForTimeout(900); await say(page, "search-coordinates");
  await button(page, "Choose map provider").click(); await say(page, "map-menu"); await page.getByRole("button", { name: /^Google Maps/ }).click(); await page.waitForTimeout(400); await say(page, "google-dialog");
});
