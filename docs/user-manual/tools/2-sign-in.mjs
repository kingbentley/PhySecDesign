import { PASSWORD, PEOPLE, button, currentCode, nextCode, open, run, save, say, shot, signIn, walk } from "./walk.mjs";
await walk(async (browser) => {
  const { alex } = PEOPLE;
  const page = await open(browser, "alex", { fresh: true });
  const phone = await open(browser, "none", { fresh: true, phone: true });
  await page.goto(run.origin); await page.getByLabel("Email", { exact: true }).waitFor(); await shot(page, "sign-in");
  await phone.goto(run.origin); await phone.getByLabel("Email", { exact: true }).waitFor(); await shot(phone, "sign-in-phone");
  await signIn(phone, alex, "not the password at all"); await phone.getByRole("alert").filter({ hasText: "match" }).waitFor(); await say(phone, "sign-in-wrong-phone");
  await button(phone, "Forgot password").click(); await phone.waitForTimeout(600); await say(phone, "forgot-email-off");

  await signIn(page, alex); await page.getByRole("heading", { name: "Projects" }).waitFor(); await shot(page, "projects-empty-admin");
  await page.locator(".account-trigger").click(); await shot(page, "account-menu");
  await button(page, "My account").click(); await button(page, "Turn on two-step verification").waitFor(); await shot(page, "my-account-admin");
  const dialog = page.getByRole("dialog");
  await button(page, "Turn on two-step verification").click(); await page.getByRole("heading", { name: "Confirm it is you" }).waitFor();
  const part = page.getByTestId("two-step-section");
  await shot(page, "two-step-password", { of: part });
  await part.getByLabel("Password", { exact: true }).fill("wrong password here"); await button(part, "Continue").click(); await page.waitForTimeout(600); await say(page, "two-step-password-wrong");
  await part.getByLabel("Password", { exact: true }).fill(PASSWORD); await button(part, "Continue").click();
  await page.getByRole("heading", { name: /Scan this code/ }).waitFor();
  const key = (await part.innerText()).match(/(?:[A-Z2-7]{4}[ \n]?){8}/)[0];
  await shot(page, "two-step-scan", { of: part });
  await part.getByLabel("Code from the app").fill("000000"); await button(part, "Turn on").click(); await page.waitForTimeout(600); await say(page, "two-step-code-wrong");
  const now = currentCode(key); await part.getByLabel("Code from the app").fill(now.code);
  await button(part, "Turn on").click(); await page.getByRole("heading", { name: "Save your recovery codes" }).waitFor();
  save({ alexKey: key, alexCodes: await part.getByTestId("two-step-codes").locator("li").allInnerTexts(), alexStep: now.step });
  await shot(page, "two-step-recovery-codes", { of: part });
  await button(part, "I have saved my codes").click(); await page.waitForTimeout(500); await shot(page, "two-step-on", { of: part });
  await button(dialog, "Close").click();
  await page.locator(".account-trigger").click(); await button(page, "Sign out").click(); await page.getByLabel("Email", { exact: true }).waitFor(); await say(page, "signed-out");

  await signIn(page, alex); await page.getByRole("heading", { name: "Two-step verification" }).waitFor(); await shot(page, "sign-in-code");
  await page.getByLabel("Code", { exact: true }).fill("123456"); await button(page, "Verify and sign in").click(); await page.waitForTimeout(600); await say(page, "sign-in-code-wrong");
  await button(page, "Use a recovery code").click(); await shot(page, "sign-in-recovery-code");
  await page.getByLabel("Recovery code").fill("aaaa-bbbb-cccc-dddd"); await button(page, "Sign in with recovery code").click(); await page.waitForTimeout(600); await say(page, "sign-in-recovery-wrong");
  await button(page, "Use a code from your authenticator app").click();
  const next = await nextCode(key, now.step); await page.getByLabel("Code", { exact: true }).fill(next.code); await button(page, "Verify and sign in").click();
  await page.getByRole("heading", { name: "Projects" }).waitFor(); save({ alexStep: next.step }); await page.keep();
});
