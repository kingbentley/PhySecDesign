import { PEOPLE, button, open, run, save, say, shot, walk } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "alex");
  await page.goto(`${run.origin}/administration/activity`); await button(page, "Export CSV").waitFor(); await page.waitForTimeout(800); await shot(page, "activity");
  await page.getByLabel("Kind").selectOption({ label: "Failed sign-ins" }); await button(page, "Apply filters").click(); await page.waitForTimeout(800); await shot(page, "activity-filtered");
  const download = page.waitForEvent("download"); await button(page, "Export CSV").click(); console.log("file name:", (await download).suggestedFilename()); await page.waitForTimeout(400); await say(page, "activity-exported");
  await page.getByLabel("From").fill("2026-12-20"); await page.getByLabel("To", { exact: true }).fill("2026-12-19"); await button(page, "Apply filters").click(); await page.waitForTimeout(300); await say(page, "activity-bad-dates");
  await page.goto(`${run.origin}/administration/users`); await page.getByRole("link", { name: PEOPLE.sam.name }).click(); await button(page, "Issue a reset link").click(); await page.waitForTimeout(900); await say(page, "reset-with-email");
  if (await button(page, "Email it").count()) { await button(page, "Email it").click(); await page.waitForTimeout(900); await say(page, "reset-emailed"); }
  await button(page, "Deactivate").click(); await page.locator(".user-detail-step").getByRole("button", { name: "Deactivate" }).click(); await page.waitForTimeout(700); await say(page, "deactivated"); await button(page, "Reactivate").click(); await page.waitForTimeout(400); await say(page, "reactivate-ask");
  const yes = page.locator(".user-detail-step").getByRole("button").first(); if (await yes.count()) await yes.click(); await page.waitForTimeout(700); await say(page, "reactivated");
  const other = await open(browser, "none6", { fresh: true });
  await other.goto(`${run.origin}/recover`); await other.waitForTimeout(500); await shot(other, "recover");
  await button(other, "Continue").click().catch(() => {}); await other.waitForTimeout(300); await say(other, "recover-empty");
  await other.getByLabel("Administrator recovery code").fill(run.recoveryCode); await other.locator("form button[type=submit]").click(); await other.waitForTimeout(900); await shot(other, "recover-password");
});
