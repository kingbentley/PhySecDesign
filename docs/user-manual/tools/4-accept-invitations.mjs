import { PASSWORD, PEOPLE, button, open, run, save, say, shot, walk } from "./walk.mjs";
await walk(async (browser) => {
  const { sam, jo, lee } = PEOPLE;
  const { links } = run;
  if (!run.samJoined) {
  const phone = await open(browser, "sam", { fresh: true, phone: true });
  await phone.goto(links[sam.email]); await phone.getByLabel("Password", { exact: true }).waitFor(); await shot(phone, "invitation-phone", { full: true });
  await phone.getByLabel("Password", { exact: true }).fill("short"); await phone.getByLabel("Password again").fill("shorter"); await button(phone, "Set password and sign in").click(); await phone.waitForTimeout(400); await say(phone, "invitation-errors");
  await phone.getByLabel("Password", { exact: true }).fill(PASSWORD); await phone.getByLabel("Password again").fill(PASSWORD); await button(phone, "Set password and sign in").click();
  await phone.getByRole("heading", { name: "Protect your account" }).waitFor(); await shot(phone, "two-step-offer-phone");
  await button(phone, "Skip for now").click(); await button(phone, "Project & layers").waitFor(); await phone.waitForTimeout(1500); await shot(phone, "first-project-phone"); await phone.keep(); // One project only: it opens at once.
  await phone.goto(`${run.origin}/projects`); await phone.getByRole("link", { name: "Riverside Depot" }).waitFor(); await shot(phone, "projects-phone");
  save({ samJoined: true });
  }
  for (const [who, person] of [["jo", jo], ["lee", lee]]) {
    const other = await open(browser, who, { fresh: true });
    await other.goto(links[person.email]); await other.getByLabel("Password", { exact: true }).fill(PASSWORD); await other.getByLabel("Password again").fill(PASSWORD); await button(other, "Set password and sign in").click();
    await button(other, "Skip for now").click(); await other.getByRole("heading", { name: "Projects" }).waitFor(); await say(other, `projects-${who}`); await other.keep();
  }
  const used = await open(browser, "none", { fresh: true }); await used.goto(links[jo.email]); await used.waitForTimeout(900); await shot(used, "invitation-used");
});
