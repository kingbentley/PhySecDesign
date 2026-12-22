import { PASSWORD, PEOPLE, button, open, run, say, shot, signIn, walk } from "./walk.mjs";
const { lee } = PEOPLE;
const NEW = "another long lantern phrase";
await walk(async (browser) => {
  // My account, on a phone, for a third person.
  const page = await open(browser, "lee", { phone: true });
  await page.goto(`${run.origin}/projects`); await page.locator(".account-trigger").click(); await shot(page, "account-menu-phone"); await button(page, "My account").click(); await button(page, "Turn on two-step verification").waitFor(); await shot(page, "my-account-phone");
  await page.getByRole("dialog").getByLabel("Name", { exact: true }).fill("Lee R. Chen"); await say(page, "name-typed"); await button(page, "Save name").click(); await page.waitForTimeout(600); await say(page, "name-saved");
  await page.getByLabel("Current password").fill("wrong password here"); await page.getByLabel("New password", { exact: true }).fill(NEW); await page.getByLabel("New password again").fill(NEW); await button(page, "Change password").click(); await page.waitForTimeout(900); await say(page, "password-wrong");
  await page.getByLabel("Current password").fill(PASSWORD); await page.getByLabel("New password", { exact: true }).fill(NEW); await page.getByLabel("New password again").fill(NEW); await button(page, "Change password").click(); await page.waitForTimeout(1200); await say(page, "password-changed");
  const other = await open(browser, "none3", { fresh: true }); await signIn(other, { email: lee.email }, NEW); await other.getByRole("heading", { name: "Projects" }).waitFor();
  await button(page, "Close").click(); await page.locator(".account-trigger").click(); await button(page, "My account").click(); await button(page, "Sign out everywhere else").waitFor(); await button(page, "Sign out everywhere else").click(); await page.waitForTimeout(700); await say(page, "signed-out-elsewhere");
  await other.locator(".account-trigger").click(); await button(other, "My account").click(); await other.waitForTimeout(1200); await shot(other, "session-ended");
});
