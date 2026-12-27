import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import {
  completeSetup,
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  get,
  installationFor,
  jarFrom,
  ORIGIN,
  post,
  readSession,
  refusalOf,
  SETUP_PATH,
  signedIn,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";

// New names of people and of the installation refuse hidden characters (SCRUM-287): every route that
// takes one refuses it and names the field, and a name already stored, which the rule may refuse, stays
// readable everywhere and blocks no other change. Every value is made up for the test.

/** A name with a zero width space in it. */
const HIDDEN = "Ana\u200BLima";
const STORED = "Dana\u202EAdmin";
const STORED_INSTALLATION = "Acme\u200BSecurity";
const NEW_PASSWORD = "a brand new long password";

async function refusedField(response: Response): Promise<string | undefined> {
  expect(response.status).toBe(400);
  const error = await refusalOf(response, [HIDDEN]);
  expect(error.code).toBe("invalid_input");
  return error.field;
}

async function okJson<T = Record<string, unknown>>(response: Response): Promise<T> {
  expect(response.status, await response.clone().text()).toBe(200);
  return (await response.json()) as T;
}

const run = (installed: Installed, query: string, ...bindings: SqlStorageValue[]) =>
  runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(query, ...bindings));

const nameStored = (installed: Installed, id: string) =>
  runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<{ name: string }>(`SELECT name FROM ${USERS_TABLE} WHERE id = ?`, id).one().name);

const settingsNow = (installed: Installed) =>
  runInDurableObject(installed.stub, (_instance, state) =>
    state.storage.sql.exec<{ installation_name: string; public_address: string }>(`SELECT installation_name, public_address FROM ${SETTINGS_TABLE} WHERE id = 1`).one(),
  );

const as = (who: GateBrowser, path: string, body: Record<string, unknown>) =>
  post(who.installed.env, path, { accountId: who.accountId, ...body }, { cookies: who.cookies });

async function secretOf(response: Response): Promise<string> {
  const { link } = await okJson<{ link: string }>(response);
  return link.slice(link.indexOf("#") + 1);
}

describe("a new name with a hidden character is refused at its field (SCRUM-287)", () => {
  it("by set-up, for either name", async () => {
    const installed = installationFor("hidden-setup");
    const send = (installationName: string, name: string) =>
      post(installed.env, SETUP_PATH, { code: installed.setupCode, installationName, name, email: "dana@acme.test", password: NEW_PASSWORD });
    expect(await refusedField(await send(HIDDEN, "Dana Admin"))).toBe("installationName");
    expect(await refusedField(await send("Acme Security", HIDDEN))).toBe("name");
    // Still open: nothing was written.
    await completeSetup(installed, { email: "dana@acme.test", password: NEW_PASSWORD, name: "Jose\u0301 \u{1F469}\u200D\u{1F4BB}" });
  });

  it("by invite, accept, own name, rename and the settings save", async () => {
    const who = await gateAdministrator("hidden-routes");
    const invite = (name: string) => as(who, ROUTES.invite.path, { email: "new@acme.test", name, role: "standard" });
    expect(await refusedField(await invite(HIDDEN))).toBe("name");
    const secret = await secretOf(await invite("New Person"));
    const accept = (name: string) => post(who.installed.env, ROUTES.acceptInvite.path, { secret, name, password: NEW_PASSWORD });
    expect(await refusedField(await accept(HIDDEN))).toBe("name");
    expect(await refusedField(await as(who, ROUTES.accountName.path, { name: HIDDEN }))).toBe("name");
    expect(await refusedField(await as(who, ROUTES.accountRename.path, { userId: who.accountId, name: HIDDEN, version: 1 }))).toBe("name");
    const save = await as(who, ROUTES.settingsInstallation.path, { version: 1, installationName: HIDDEN, publicAddress: ORIGIN });
    expect(await refusedField(save)).toBe("installationName");
    expect(await nameStored(who.installed, who.accountId)).toBe("Dana Admin");
    expect((await settingsNow(who.installed)).installation_name).toBe("Acme Security");
    // The invitation still works for a name without one.
    await okJson(await accept("\u0639\u0644\u06CC\u200C\u0631\u0636\u0627"));
  });
});

describe("a name stored before the rule is read as it is (SCRUM-287)", () => {
  it("sign-in, the reads, an invitation, a reset link and every other change work, and the name can be corrected", async () => {
    const who = await gateAdministrator("hidden-stored");
    const { installed } = who;
    const other = await gateAccountOn(installed, { email: "olly@acme.test", name: "Olly Other" });
    const invitation = await secretOf(await as(who, ROUTES.invite.path, { email: "later@acme.test", name: "Later Person", role: "standard" }));
    await run(installed, `UPDATE ${USERS_TABLE} SET name = ?`, STORED);
    await run(installed, `UPDATE ${SETTINGS_TABLE} SET installation_name = ? WHERE id = 1`, STORED_INSTALLATION);
    await run(installed, `UPDATE ${INVITATIONS_TABLE} SET name = ?, inviter_name = ?`, STORED, STORED);

    const cookies = await signedIn(installed.env, who.email, GATE_PASSWORD);
    expect(await okJson(await readSession(installed.env, { cookies }))).toMatchObject({ signedIn: true, name: STORED });
    expect(await okJson(await get(installed.env, ROUTES.account.path, { cookies }))).toMatchObject({ name: STORED });
    const users = await okJson(await get(installed.env, ROUTES.accounts.path, { cookies }));
    expect(JSON.stringify(users)).toContain(STORED);
    expect(await okJson(await get(installed.env, `${ROUTES.accountDetail.path}?userId=${other.accountId}`, { cookies }))).toMatchObject({ name: STORED });
    const read = await okJson(await post(installed.env, ROUTES.invitationRead.path, { secret: invitation }));
    expect(read).toMatchObject({ name: STORED, inviterName: STORED, installationName: STORED_INSTALLATION });

    const userId = other.accountId;
    const reset = await secretOf(await as(who, ROUTES.accountResetLink.path, { userId }));
    await okJson(await post(installed.env, ROUTES.resetLinkRead.path, { secret: reset }));
    await okJson(await as(who, ROUTES.accountRole.path, { userId, role: "administrator", version: 1 }));
    await okJson(await as(who, ROUTES.accountEmail.path, { userId, email: "olly2@acme.test", version: 2 }));
    const password = await post(
      installed.env,
      ROUTES.accountPassword.path,
      { accountId: who.accountId, currentPassword: GATE_PASSWORD, newPassword: NEW_PASSWORD },
      { cookies },
    );
    await okJson(password);
    const now = jarFrom(password, cookies);
    // The entries just written carry the stored name, and the log reads them.
    expect(JSON.stringify(await okJson(await get(installed.env, ROUTES.activity.path, { cookies: now })))).toContain(STORED);

    await okJson(await post(installed.env, ROUTES.accountRename.path, { accountId: who.accountId, userId, name: "Olly Other", version: 3 }, { cookies: now }));
    await okJson(await post(installed.env, ROUTES.accountName.path, { accountId: who.accountId, name: "Dana Admin" }, { cookies: now }));
    expect(await nameStored(installed, who.accountId)).toBe("Dana Admin");
    expect(await nameStored(installed, userId)).toBe("Olly Other");
  });

  it("the installation's name is sent back with a new address, and only changing it asks the rule", async () => {
    const who = await gateAdministrator("hidden-installation");
    await run(who.installed, `UPDATE ${SETTINGS_TABLE} SET installation_name = ? WHERE id = 1`, STORED_INSTALLATION);
    const save = (version: number, installationName: string, publicAddress: string) =>
      as(who, ROUTES.settingsInstallation.path, { version, installationName, publicAddress });

    const moved = await okJson(await save(1, STORED_INSTALLATION, "https://survey.example.test"));
    expect(moved).toMatchObject({ changes: [{ setting: "public_address" }] });
    expect(await refusedField(await save(2, "Acme\u200BSurveys", "https://survey.example.test"))).toBe("installationName");
    // The version is judged first.
    expect((await refusalOf(await save(1, "Acme\u200BSurveys", ORIGIN), [])).code).toBe("settings_changed");
    await okJson(await save(2, "Acme Security", "https://survey.example.test"));
    expect(await settingsNow(who.installed)).toEqual({ installation_name: "Acme Security", public_address: "https://survey.example.test" });
  });
});
