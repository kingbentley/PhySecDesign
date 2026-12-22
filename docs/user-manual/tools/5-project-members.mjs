import { button, open, run, say, shot, walk } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "alex");
  await page.goto(`${run.origin}/administration/projects`); await page.getByRole("link", { name: "Riverside Depot" }).waitFor(); await shot(page, "admin-projects");
  await page.getByRole("link", { name: "Riverside Depot" }).click(); await page.getByRole("heading", { name: "Add a member" }).waitFor(); await page.waitForTimeout(500);
  await page.getByRole("combobox").first().selectOption({ index: 1 }).catch(() => {}); await shot(page, "project-members", { full: true });
  await button(page, "Add").click().catch(() => {}); await page.waitForTimeout(700); await say(page, "member-added");
  await page.getByRole("button", { name: /^Remove/ }).first().click(); await page.waitForTimeout(300); await shot(page, "member-remove", { full: true }); await button(page, "Cancel").click();
  await page.getByRole("button", { name: /^Make Viewer/ }).first().click(); await page.waitForTimeout(700); await say(page, "member-viewer");
  await page.goto(`${run.origin}/projects/not-a-project`); await page.waitForTimeout(500); await say(page, "project-not-found");
});
