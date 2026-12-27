// The everyday design tasks, one after the other, on one floor of the sample project.
import { PASSWORD, button, open, run, say, shot, signIn, walk, PEOPLE } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "designer2", { fresh: true });
  await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Review design").waitFor(); await page.waitForTimeout(2000);
  const tool = (name) => button(page, `${name} tool`).click();
  const map = await page.locator(".map-viewport").boundingBox();
  const at = (x, y) => page.mouse.click(map.x + map.width * x, map.y + map.height * y);
  const panel = page.locator("aside.inspector");
  await button(page, "Lock alignment").click(); await page.waitForTimeout(300); await say(page, "locked");
  await tool("Camera"); await at(0.45, 0.55); await page.waitForTimeout(700); await shot(page, "camera-placed");
  await button(page, "DORI").first().click(); await page.waitForTimeout(900); await shot(page, "camera-dori"); await button(page, "Visibility").first().click();
  await tool("Catalog"); await page.getByRole("button", { name: "Place 8-port PoE switch" }).click(); await at(0.62, 0.45); await page.waitForTimeout(500);
  await tool("Wall"); await say(page, "wall-draft"); await at(0.40, 0.62); await at(0.55, 0.62); await page.getByLabel("Wall name").fill("Lobby partition"); await shot(page, "wall-draw"); await button(page, "Save wall").click(); await page.waitForTimeout(400); await say(page, "wall-saved");
  await tool("Obstacle"); await at(0.36, 0.42); await at(0.42, 0.42); await at(0.42, 0.48); await button(page, "Save obstruction").click(); await page.waitForTimeout(400);
  await tool("Cable"); await page.getByLabel("From device").selectOption({ index: 1 }); const to = page.getByLabel("To device"); await to.selectOption(await to.locator("option", { hasText: /^SW/ }).first().getAttribute("value")); await page.waitForTimeout(300); await shot(page, "cable-draw"); await button(page, "Save route").click(); await page.waitForTimeout(400); await say(page, "cable-saved");
  await tool("Zone"); await at(0.38, 0.55); await at(0.52, 0.55); await at(0.52, 0.70); await at(0.38, 0.70); await page.getByLabel("Zone name").fill("Main lobby"); await page.getByLabel("DORI target").selectOption({ index: 2 }); await button(page, "Save zone").click(); await page.waitForTimeout(900); await shot(page, "zone-saved"); await button(page, "Close zone review").click();
  await tool("Coverage"); await page.waitForTimeout(1200); await shot(page, "combined-coverage");
});
