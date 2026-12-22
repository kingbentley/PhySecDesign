// Survey notes, measuring, revisions, plan alignment and address search.
import { PASSWORD, button, open, run, say, shot, signIn, walk, PEOPLE } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "designer3", { fresh: true });
  await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Review design").waitFor(); await page.waitForTimeout(2000);
  const tool = (name) => button(page, `${name} tool`).click();
  const map = await page.locator(".map-viewport").boundingBox();
  const at = (x, y) => page.mouse.click(map.x + map.width * x, map.y + map.height * y);
  const panel = page.locator("aside.inspector");
  await tool("Survey"); await at(0.48, 0.60); await page.getByLabel("Survey title").fill("Entrance mounting check"); await page.getByLabel("Installation notes").fill("Solid ceiling. Conduit reaches the north wall."); await button(page, "Add measurement").click(); await page.getByRole("textbox", { name: "Measurement 1" }).fill("Mounting height"); await page.getByLabel("Value").fill("3.1"); await shot(page, "survey-note"); await button(page, "Save survey note").click(); await page.waitForTimeout(400); await say(page, "survey-saved");
  await tool("Measure"); await at(0.38, 0.4); await at(0.6, 0.4); await page.waitForTimeout(300); await say(page, "measured");
  await page.locator(".workflow-nav").getByRole("button", { name: "Revisions" }).click(); await page.getByLabel("Revision name").fill("North entrance layout"); await button(page, "Save revision").click(); await page.waitForTimeout(800); await shot(page, "revision-saved");
  await page.getByRole("button", { name: "Share and review North entrance layout" }).click(); await button(page, "Start review").click(); await page.waitForTimeout(1500); await say(page, "review-refused");
  await button(page, "Back to revisions").click(); await button(page, "Compare layouts").click(); await page.waitForTimeout(600); await shot(page, "revision-compare");
  await button(page, "History").click(); await page.getByRole("button", { name: "Restore North entrance layout" }).click(); await page.waitForTimeout(500); await say(page, "revision-restore");
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
});
