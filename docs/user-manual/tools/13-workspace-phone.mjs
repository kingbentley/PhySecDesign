// The design workspace on a phone-sized window.
import { PASSWORD, PEOPLE, button, open, run, say, shot, signIn, walk } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "designer5", { fresh: true, phone: true });
  await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Project & layers").waitFor(); await page.waitForTimeout(2000); await shot(page, "first-project-phone");
  await page.locator(".account-trigger").click(); await shot(page, "workspace-menu-phone"); await page.keyboard.press("Escape");
  await button(page, "Project & layers").click(); await page.waitForTimeout(400); await shot(page, "workspace-layers-phone"); await page.keyboard.press("Escape"); await page.waitForTimeout(300); await say(page, "after-escape");
  await page.reload(); await button(page, "Properties").waitFor(); await page.waitForTimeout(1200);
  await button(page, "Properties").click(); await page.waitForTimeout(400); await shot(page, "workspace-properties-phone");
  await page.reload(); await button(page, "Camera tool").waitFor(); await page.waitForTimeout(1200);
  await button(page, "Camera tool").click(); await page.waitForTimeout(300); await say(page, "camera-tool");
  const map = await page.locator(".map-viewport").boundingBox(); await page.mouse.click(map.x + map.width * 0.6, map.y + map.height * 0.4); await page.waitForTimeout(900); await shot(page, "camera-placed-phone");
});
