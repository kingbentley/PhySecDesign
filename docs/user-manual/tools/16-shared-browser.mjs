// What happens to unsaved-elsewhere project work when somebody else signs in on the same browser.
import { PASSWORD, PEOPLE, button, open, run, say, shot, signIn, walk } from "./walk.mjs";
await walk(async (browser) => {
  const page = await open(browser, "shared", { fresh: true });
  const name = async () => { await page.goto(`${run.origin}/projects`); await page.getByRole("link", { name: "Riverside Depot" }).click(); await button(page, "Review design").waitFor(); await page.waitForTimeout(1500); };
  await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Review design").waitFor(); await page.waitForTimeout(1500);
  await button(page, "Lock alignment").click(); await page.waitForTimeout(1500); await name(); console.log("Sam's own change is kept after leaving:", await button(page, "Unlock alignment").count());
  const out = async () => { await page.locator(".account-trigger").click(); await button(page, "Sign out").click(); await page.getByLabel("Email", { exact: true }).waitFor(); };
  await out(); await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Review design").waitFor(); await page.waitForTimeout(1500); console.log("kept after signing out and in:", await button(page, "Unlock alignment").count());
  await out(); await signIn(page, PEOPLE.lee, "another long lantern phrase"); await page.getByRole("heading", { name: "Projects" }).waitFor(); await page.waitForTimeout(800); await out();
  await signIn(page, PEOPLE.sam, PASSWORD); await button(page, "Review design").waitFor(); await page.waitForTimeout(1500); console.log("kept after somebody else signed in between:", await button(page, "Unlock alignment").count());
});
