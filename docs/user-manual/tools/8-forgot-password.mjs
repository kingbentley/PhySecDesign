import { readFileSync } from "node:fs";
import { PEOPLE, button, open, run, say, shot, signIn, walk } from "./walk.mjs";
const { sam } = PEOPLE;
const mail = (to, words) => readFileSync(run.mail, "utf8").trim().split("\n").map((line) => JSON.parse(line)).filter((m) => m.to?.[0] === to && m.text.includes(words)).at(-1);
await walk(async (browser) => {
  // Forgot password by email.
  let page = await open(browser, "none2", { fresh: true, phone: true });
  await page.goto(run.origin); await button(page, "Forgot password").click(); await page.getByLabel("Email", { exact: true }).fill(sam.email); await shot(page, "forgot-password-phone");
  await button(page, "Send reset link").click(); await page.waitForTimeout(2500); await say(page, "forgot-sent");
  const link = mail(sam.email, "reset the password").text.match(/https?:\/\/\S+/)[0].replace(/^http:/, "https:");
  await page.goto(link); await page.getByLabel("New password", { exact: true }).waitFor(); await say(page, "forgot-link-page");
  // Too many wrong passwords.
  page = await open(browser, "none4", { fresh: true });
  for (let index = 0; index < 6; index += 1) { await signIn(page, { email: "wait.test@example.com" }, `wrong password ${index} here`); await page.getByRole("alert").filter({ hasText: /match|many/ }).first().waitFor(); }
  await say(page, "sign-in-wait");
});
