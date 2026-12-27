import { PEOPLE, button, open, run, save, say, shot, signIn, walk } from "./walk.mjs";
const { jo } = PEOPLE;
await walk(async (browser) => {
  // A reset link from an administrator, on an account that must set up two-step verification.
  let page = await open(browser, "none", { fresh: true, phone: true });
  const NEW = "another long lantern phrase";
  if (!run.joReset2) {
  await page.goto(run.joReset); await page.getByLabel("New password", { exact: true }).waitFor(); await shot(page, "reset-link-phone");
  await page.getByLabel("New password", { exact: true }).fill(NEW); await page.getByLabel("New password again").fill(NEW); await button(page, "Set password").click(); await page.getByTestId("reset-done").waitFor({ timeout: 35000 }); await say(page, "reset-done");
  save({ joReset2: "used" });
  }
  page = await open(browser, "none5", { fresh: true, phone: true });
  await page.goto(run.joReset); await page.waitForTimeout(800); await say(page, "reset-used");
  await signIn(page, jo, NEW); await page.getByText("An administrator requires").first().waitFor(); await page.waitForTimeout(500); await shot(page, "two-step-required-phone");
});
