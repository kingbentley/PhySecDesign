import { PEOPLE, button, open, run, save, say, shot, walk } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "alex");
  await page.goto(`${run.origin}/administration/users`); await page.getByRole("link", { name: "Jo Rivera" }).waitFor(); await shot(page, "users-list");
  await page.getByRole("link", { name: "Jo Rivera" }).click(); await button(page, "Issue a reset link").waitFor(); await shot(page, "user-details", { full: true });
  const steps = [["Change role", "user-role"], ["Sign out everywhere", "user-sign-out"], ["Reset two-step verification", "user-two-step-reset"], ["Require two-step verification", "user-two-step-require"], ["Deactivate", "user-deactivate"]];
  for (const [name, label] of steps) {
    const control = page.getByRole("button", { name }).first();
    if (!(await control.count())) { await say(page, `${label} MISSING`); continue; }
    await control.click(); await page.waitForTimeout(250); await say(page, label);
    if (label === "user-deactivate") await shot(page, label, { of: ".user-detail-step", pad: 24 });
    await button(page, "Cancel").click();
  }
  await button(page, "Issue a reset link").click(); await page.locator(".reset-link-field").waitFor();
  save({ joReset: (await page.locator(".reset-link-field").inputValue()).replace(/^http:/, "https:") });
  await shot(page, "user-reset-link", { of: ".reset-link-panel", pad: 24 });
  await button(page, "Require two-step verification").click(); await page.locator(".user-detail-step").getByRole("button").first().click(); await page.waitForTimeout(600); await say(page, "user-required");
  await page.goto(`${run.origin}/administration/users`); await page.getByText(PEOPLE.jo.email).first().waitFor(); await say(page, "users-after");
  await page.getByRole("link", { name: "Alex Morgan" }).click(); await button(page, "Save name").waitFor(); await say(page, "user-self");
});
