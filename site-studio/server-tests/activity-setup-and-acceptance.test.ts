import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { ROUTES } from "../shared/routes";
import { hashTicket } from "../server/auth/ticket";
import type { Installation } from "../server/installation/Installation";
import { toBase64 } from "../server/auth/password";
import { acceptInvitationInput, invitationSecretHash, INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { createFirstAdministratorInput, SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import {
  completeSetup,
  gateAdministrator,
  installationFor,
  jarFrom,
  post,
  projectCreatedBy,
  refusalOf,
  SETUP_PATH,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";

// Set-up's completion and an accepted invitation in the activity log (story 1.14, spec 2b; D-2, D-5,
// D-6). Supports criteria 1 (entries for the page), 4 ("Accepted") and 5 ("Set-up"); takes deferred
// rows I8 (set-up) and the acceptance parts of I1 (the memberships it adds) and I10. Each test runs
// through the routes, so the handler's network address reaches the entry. Every name, email,
// password and network address is made up for the test; passwords are made at run time and never
// written down.

const SETUP_ADDRESS = "192.0.2.41";
const ACCEPT_ADDRESS = "192.0.2.42";
const INVITEE = "robin.new@acme.test";

/** A password made at run time: never written into a file or a log. */
function madePassword(): string {
  return `${crypto.randomUUID()} ${crypto.randomUUID()}`;
}

/** The log as the read answers it, newest first. */
function entriesOf(stub: DurableObjectStub<Installation>): Promise<ActivityEntry[]> {
  return runInDurableObject(stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

function ofKind(entries: ActivityEntry[], kind: ActivityEntry["kind"]): ActivityEntry[] {
  return entries.filter((entry) => entry.kind === kind);
}

const plainTime = (value: string) => `<${value}>`;

async function userId(installed: Installed, email: string): Promise<string> {
  const [row] = await runInDurableObject(installed.stub, (_instance, state) =>
    state.storage.sql.exec<{ id: string }>(`SELECT id FROM ${USERS_TABLE} WHERE email = ?`, email).toArray(),
  );
  return row!.id;
}

describe("set-up's completion (D-2, D-5, D-6; I8; supports criterion 5)", { timeout: 60_000 }, () => {
  it("Set-up: completing set-up writes one setup_completed entry: the new administrator acts, with the installation's name and the network address; marked administrative", async () => {
    const installed = installationFor("activity-setup:done");
    const setupPassword = madePassword();
    const response = await post(
      installed.env,
      SETUP_PATH,
      { code: installed.setupCode, installationName: "Acme Security", name: "Dana Admin", email: "dana@acme.test", password: setupPassword },
      { address: SETUP_ADDRESS },
    );
    expect(response.status, await response.clone().text()).toBe(200);
    const entries = await entriesOf(installed.stub);
    expect(entries).toHaveLength(1);
    const entry = entries[0]!;
    expect(entry).toMatchObject({
      kind: "setup_completed",
      actor: { kind: "account", id: await userId(installed, "dana@acme.test"), name: "Dana Admin", email: "dana@acme.test", via: null },
      subject: null,
      project: null,
      networkAddress: SETUP_ADDRESS,
      count: 1,
      detail: { installationName: "Acme Security" },
      accounts: [],
    });
    expect(describeEntry(entry, plainTime)).toEqual({
      who: "Dana Admin",
      what: "Set-up completed",
      detail: `Installation Acme Security created. First administrator: Dana Admin (dana@acme.test). From ${SETUP_ADDRESS}.`,
    });
    expect(marksOf(entry)).toEqual(["administrative"]);
    // Neither the set-up code, the password nor its stored hash reaches any stored column of the log.
    expect(await storedSecretsFound(installed.stub, [installed.setupCode, setupPassword], "dana@acme.test")).toEqual([]);
  });

  it("Set-up without a client address: the entry reads a network address not known; the set-up code is in no stored row of the log", async () => {
    const installed = installationFor("activity-setup:unknown-address");
    const setupPassword = madePassword();
    await completeSetup(installed, { email: "dana@acme.test", password: setupPassword });
    const [entry] = await entriesOf(installed.stub);
    expect(entry).toMatchObject({ kind: "setup_completed", networkAddress: "unknown" });
    expect(describeEntry(entry!, plainTime).detail).toBe("Installation Acme Security created. First administrator: Dana Admin (dana@acme.test). From a network address not known.");
    expect(await storedSecretsFound(installed.stub, [installed.setupCode, setupPassword], "dana@acme.test")).toEqual([]);
  });

  it("Refused set-up: a wrong code, and set-up once closed, write no entry", async () => {
    const installed = installationFor("activity-setup:refused");
    const wrong = await post(installed.env, SETUP_PATH, {
      code: "0".repeat(installed.setupCode.length),
      installationName: "Acme Security",
      name: "Dana Admin",
      email: "dana@acme.test",
      password: madePassword(),
    });
    expect((await refusalOf(wrong, [])).code).toBe("setup_code_wrong");
    expect(await entriesOf(installed.stub)).toEqual([]);
    await completeSetup(installed, { email: "dana@acme.test", password: madePassword() });
    const again = await post(installed.env, SETUP_PATH, {
      code: installed.setupCode,
      installationName: "Other",
      name: "Eve Other",
      email: "eve@acme.test",
      password: madePassword(),
    });
    expect((await refusalOf(again, [])).code).toBe("setup_closed");
    expect(ofKind(await entriesOf(installed.stub), "setup_completed")).toHaveLength(1);
  });
});

type Pick = { projectId: string; role: "editor" | "viewer" };

/** Invites `email` with the projects given and answers the link's secret, failing the test unless the reply is 200. */
async function invited(who: GateBrowser, email: string, projects: Pick[], role: "standard" | "administrator" = "standard"): Promise<string> {
  const response = await post(who.installed.env, ROUTES.invite.path, { accountId: who.accountId, email, name: "Robin New", role, projects }, { cookies: who.cookies });
  expect(response.status, await response.clone().text()).toBe(200);
  const { link } = (await response.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}

function accept(installed: Installed, secret: string, address?: string, password = madePassword()) {
  return post(installed.env, ROUTES.acceptInvite.path, { secret, name: "Robin New", password }, address ? { address } : {});
}

/**
 * The values among `values`, and the stored password salt and hash of the account with `email`, that
 * any stored column of either log table contains: none is the answer wanted.
 */
function storedSecretsFound(stub: Installed["stub"], values: string[], email: string): Promise<string[]> {
  return runInDurableObject(stub, (_instance, state) => {
    const sql = state.storage.sql;
    const stored = JSON.stringify([sql.exec("SELECT * FROM activity_log").toArray(), sql.exec("SELECT * FROM activity_failure_accounts").toArray()]);
    const hash = sql.exec<{ password_salt: string; password_hash: string }>(`SELECT password_salt, password_hash FROM ${USERS_TABLE} WHERE email = ?`, email).one();
    return [...values, hash.password_salt, hash.password_hash].filter((value) => stored.includes(value));
  });
}

describe("an accepted invitation (D-2, D-5, D-6; I1, I10; supports criterion 4)", { timeout: 60_000 }, () => {
  it("Accepted with two projects: one invitation_accepted entry, the new account acting, with the role, the inviter's stored name, Added to 2 projects and the network address", async () => {
    const dana = await gateAdministrator("activity-accept:two");
    const first = await projectCreatedBy(dana, "Head office");
    const second = await projectCreatedBy(dana, "Warehouse");
    const secret = await invited(dana, INVITEE, [
      { projectId: first, role: "editor" },
      { projectId: second, role: "viewer" },
    ]);
    const acceptPassword = madePassword();
    const response = await accept(dana.installed, secret, ACCEPT_ADDRESS, acceptPassword);
    expect(response.status, await response.clone().text()).toBe(200);
    expect(Object.keys(jarFrom(response)).length).toBeGreaterThan(0);
    // Neither the invitation's secret, the password nor its stored hash reaches any stored column of the log.
    expect(await storedSecretsFound(dana.installed.stub, [secret, acceptPassword], INVITEE)).toEqual([]);

    const accepted = ofKind(await entriesOf(dana.installed.stub), "invitation_accepted");
    expect(accepted).toHaveLength(1);
    const entry = accepted[0]!;
    expect(entry).toMatchObject({
      actor: { kind: "account", id: await userId(dana.installed, INVITEE), name: "Robin New", email: INVITEE, via: null },
      subject: null,
      project: null,
      networkAddress: ACCEPT_ADDRESS,
      count: 1,
      detail: { role: "standard", inviterName: "Dana Admin", projectsAdded: 2 },
    });
    expect(describeEntry(entry, plainTime)).toEqual({
      who: "Robin New",
      what: "Invitation accepted",
      detail: `Account created as Standard user, invited by Dana Admin. Added to 2 projects. Signed in. From ${ACCEPT_ADDRESS}.`,
    });
    expect(marksOf(entry)).toEqual([]);
  });

  it("Accepted with none, and with one: Added to no project. and Added to 1 project., each with the inviter and the network address", async () => {
    const dana = await gateAdministrator("activity-accept:none-and-one");
    const none = await invited(dana, INVITEE, [], "administrator");
    expect((await accept(dana.installed, none, ACCEPT_ADDRESS)).status).toBe(200);
    const project = await projectCreatedBy(dana, "Head office");
    const one = await invited(dana, "sam.new@acme.test", [{ projectId: project, role: "viewer" }]);
    expect((await accept(dana.installed, one)).status).toBe(200);

    const [latest, earliest] = ofKind(await entriesOf(dana.installed.stub), "invitation_accepted");
    expect(earliest).toMatchObject({ networkAddress: ACCEPT_ADDRESS, detail: { role: "administrator", inviterName: "Dana Admin", projectsAdded: 0 } });
    expect(describeEntry(earliest!, plainTime).detail).toBe(
      `Account created as Administrator, invited by Dana Admin. Added to no project. Signed in. From ${ACCEPT_ADDRESS}.`,
    );
    expect(latest).toMatchObject({ networkAddress: "unknown", detail: { role: "standard", projectsAdded: 1 } });
    expect(describeEntry(latest!, plainTime).detail).toBe(
      "Account created as Standard user, invited by Dana Admin. Added to 1 project. Signed in. From a network address not known.",
    );
  });

  it("Refused acceptance: a used invitation's secret writes no second entry; the invitation's secret is in no stored row of the log", async () => {
    const dana = await gateAdministrator("activity-accept:refused");
    const secret = await invited(dana, INVITEE, []);
    const acceptPassword = madePassword();
    expect((await accept(dana.installed, secret, undefined, acceptPassword)).status).toBe(200);
    const before = ofKind(await entriesOf(dana.installed.stub), "invitation_accepted");
    expect(before).toHaveLength(1);
    const again = await accept(dana.installed, secret);
    expect((await refusalOf(again, [secret])).code).toBe("invitation_unusable");
    expect(ofKind(await entriesOf(dana.installed.stub), "invitation_accepted")).toEqual(before);
    expect(await storedSecretsFound(dana.installed.stub, [secret, acceptPassword], INVITEE)).toEqual([]);
  });
});

// --- Rollback (D-1): an append that throws leaves nothing ----------------------------------------

/** A hash as the Worker makes it, with random salt and value: nothing here is a password's. */
function newHash() {
  const random = (n: number) => toBase64(crypto.getRandomValues(new Uint8Array(n)));
  return { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: random(16), hash: random(32) };
}

function hex(bytes = 32): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Runs `work` in the object with `activityLog.append` made to throw, restoring it after; answers what was thrown, or null. */
function withAppendThrowing(stub: Installed["stub"], work: (instance: Installation) => unknown): Promise<unknown> {
  return runInDurableObject(stub, async (instance: Installation) => {
    const original = instance.activityLog.append.bind(instance.activityLog);
    instance.activityLog.append = () => {
      throw new Error("append refused for the test");
    };
    try {
      await work(instance);
      return null;
    } catch (error) {
      return error;
    } finally {
      instance.activityLog.append = original;
    }
  });
}

function countIn(stub: Installed["stub"], table: string, where = "1", ...bindings: unknown[]): Promise<number> {
  return runInDurableObject(stub, (_instance, state) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bindings).one().n);
}

describe("Rollback (D-1) at set-up and acceptance", { timeout: 60_000 }, () => {
  it("Rollback (D-1): set-up whose append throws leaves no account and no settings row; set-up stays open, the counts are unchanged and its ticket still creates the administrator", async () => {
    const installed = installationFor("activity-setup:rollback");
    const fingerprint = hex();
    const now = Date.now();
    const { ticket } = await runInDurableObject(installed.stub, (instance: Installation) => instance.setup.attempt("192.0.2.43", fingerprint, now));
    const input = createFirstAdministratorInput.parse({
      fingerprint,
      ticket,
      installationName: "Acme Security",
      publicAddress: "https://survey.acme.test",
      name: "Dana Admin",
      email: "dana@acme.test",
      passwordHash: newHash(),
      address: "192.0.2.43",
    });
    const counts = await runInDurableObject(installed.stub, (instance: Installation) => instance.setup.counts());
    const thrown = await withAppendThrowing(installed.stub, (instance) => instance.setup.createFirstAdministrator(input, now));
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as { code?: string }).code).toBeUndefined();
    expect(await countIn(installed.stub, USERS_TABLE)).toBe(0);
    expect(await countIn(installed.stub, SETTINGS_TABLE)).toBe(0);
    expect(await runInDurableObject(installed.stub, (instance: Installation) => instance.setup.hasUsers())).toBe(false);
    expect(await runInDurableObject(installed.stub, (instance: Installation) => instance.setup.counts())).toEqual(counts);
    expect(await countIn(installed.stub, "setup_tickets", "ticket = ?", await hashTicket(ticket))).toBe(1);
    expect(await entriesOf(installed.stub)).toEqual([]);
    // The same ticket still creates the administrator once the log writes again.
    await runInDurableObject(installed.stub, async (instance: Installation) => void (await instance.setup.createFirstAdministrator(input, now)));
    expect(ofKind(await entriesOf(installed.stub), "setup_completed")).toHaveLength(1);
  });

  it("Rollback (D-1): an acceptance whose append throws leaves no account, membership or session; the invitation is still acceptable", async () => {
    const dana = await gateAdministrator("activity-accept:rollback");
    const project = await projectCreatedBy(dana, "Head office");
    const secret = await invited(dana, INVITEE, [{ projectId: project, role: "editor" }]);
    const input = acceptInvitationInput.parse({
      secretHash: await invitationSecretHash(secret),
      name: "Robin New",
      passwordHash: newHash(),
      cookies: {},
      address: ACCEPT_ADDRESS,
    });
    const stub = dana.installed.stub;
    const members = await countIn(stub, PROJECT_MEMBERS_TABLE);
    const sessions = await countIn(stub, SESSIONS_TABLE);
    const entries = await entriesOf(stub);
    const thrown = await withAppendThrowing(stub, (instance) => instance.invitations.acceptInvitation(input, Date.now()));
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as { code?: string }).code).toBeUndefined();
    expect(await countIn(stub, USERS_TABLE, "email = ?", INVITEE)).toBe(0);
    expect(await countIn(stub, PROJECT_MEMBERS_TABLE)).toBe(members);
    expect(await countIn(stub, SESSIONS_TABLE)).toBe(sessions);
    expect(await countIn(stub, INVITATIONS_TABLE, "email = ?", INVITEE)).toBe(1);
    expect(await entriesOf(stub)).toEqual(entries);
    // The invitation is still acceptable through the route.
    expect((await accept(dana.installed, secret)).status).toBe(200);
    expect(ofKind(await entriesOf(stub), "invitation_accepted")).toHaveLength(1);
  });
});
