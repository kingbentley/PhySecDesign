// A new floor with a page of the sample PDF, then a backup file and opening it again.
import { statSync } from "node:fs";
import { PASSWORD, PEOPLE, button, open, run, say, shot, signIn, walk } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "designer6", { fresh: true });
  await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Review design").waitFor(); await page.waitForTimeout(1500);
  await button(page, "Manage").click(); await button(page, "Add floor").first().click(); await page.waitForTimeout(200); await say(page, "add-floor");
  await page.locator(".floor-manager input").last().fill("First floor"); await button(page, "Add").click(); await page.waitForTimeout(400); await say(page, "floor-added"); await button(page, "Done").click();
  await button(page, "Import site plan").click(); await button(page, "Try a sample PDF drawing set").click(); await button(page, "Use page 1").waitFor({ timeout: 20000 });
  await button(page, "Next PDF page").click(); await button(page, "Use page 2").click({ timeout: 10000 }); await page.waitForTimeout(2500); await shot(page, "plan-imported");
  await button(page, "50% overlay").click(); await page.waitForTimeout(300); await button(page, "Lock alignment").click(); await page.waitForTimeout(300); await say(page, "plan-locked");
  await button(page, "Export").click(); const download = page.waitForEvent("download"); await button(page, "Download editable project (JSON)").click(); const file = await download; const path = await file.path(); console.log("backup:", file.suggestedFilename(), statSync(path).size); await page.waitForTimeout(500); await say(page, "backup-made");
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  const chooser = page.waitForEvent("filechooser"); await page.locator(".workflow-nav").getByRole("button", { name: "Overview" }).click(); await button(page, "Open project").click();
  await (await chooser).setFiles({ name: file.suggestedFilename(), mimeType: "application/json", buffer: (await import("node:fs")).readFileSync(path) }); await page.waitForTimeout(1500); await say(page, "backup-opened");
  const wrong = page.waitForEvent("filechooser"); if (!(await button(page, "Open project").count())) await page.locator(".workflow-nav").getByRole("button", { name: "Overview" }).click(); await button(page, "Open project").click();
  await (await wrong).setFiles({ name: "notes.json", mimeType: "application/json", buffer: Buffer.from("{}") }); await page.waitForTimeout(700); await say(page, "backup-wrong-file");
});
