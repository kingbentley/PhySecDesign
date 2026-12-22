// The design workspace, on its own signed-in browser (project data lives in the browser).
import { PASSWORD, button, open, run, say, shot, signIn, walk, PEOPLE } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "designer", { fresh: true });
  await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Review design").waitFor(); await page.waitForTimeout(2500);
  await shot(page, "workspace"); 
  await button(page, "Manage").click(); await shot(page, "floors-manage", { of: ".floor-manager" }); await button(page, "Add building").click(); await page.waitForTimeout(200); await say(page, "add-building"); await button(page, "Cancel").first().click(); await button(page, "Done").click();
  for (const tab of ["Overview", "Revisions", "Equipment", "Materials", "Capacity", "Review"]) {
    await page.locator(".workflow-nav").getByRole("button", { name: tab, exact: true }).click(); await page.waitForTimeout(500); await shot(page, `workspace-${tab.toLowerCase()}`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    if (await page.getByRole("dialog").count()) await page.getByRole("dialog").getByRole("button", { name: /close/i }).first().click();
  }
  await button(page, "Export").click(); await page.waitForTimeout(400); await button(page, "Preview PDF").click(); await button(page, "Download PDF").waitFor({ timeout: 25000 }); await page.waitForTimeout(400); await shot(page, "workspace-export");
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await button(page, "Import site plan").click(); await shot(page, "import-plan"); await button(page, "Try a sample PDF drawing set").click(); await button(page, "Use page", false).waitFor({ timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500); await shot(page, "import-pdf-page");
});
