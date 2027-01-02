import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, inject, it } from "vitest";
import type { z } from "zod";
import type { ProjectsReply } from "../shared/projects";
import { checkInput, inputKeys, isGatedClass, isOriginChecked, ROUTE_LIST, ROUTES, type RouteDeclaration } from "../shared/routes";
import { normaliseSetupCode } from "../shared/setup";
import { SERVED_ROUTE_LIST, TEST_ROUTES, TEST_ROUTES_ON, type ServedRoute, type TestRoutes } from "../shared/testRoutes";
import { newAccessToken } from "../server/auth/accessToken";
import { hashPassword } from "../server/auth/password";
import { sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { EMAIL_SETTINGS_TABLE, EMAIL_WAITING_TABLE } from "../server/installation/emailStore";
import { TEST_CHANGES_TABLE, type Installation } from "../server/installation/Installation";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { ACCESS_TOKEN_OPERATIONS_TABLE } from "../server/objects/tokenOperations";
import { withheld } from "./project-change-helpers";
import {
  gateAccountOn,
  gateAdministrator,
  insertMembership,
  installationFor,
  jarFrom,
  post,
  projectCreatedBy,
  randomCode,
  seedAccount,
  setCookiesOf,
  signedIn,
  signIn,
  turnedOnByRoutes,
  wholeReply,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";
import { bearer, codeOf, everything, logged, operationIdAt, query, send, setAgentAccess, tokenOf, type Token } from "./token-helpers";

// Every route the server declares, with both kinds of access token (story 1.19, build 6). The tests walk the
// served routes, so a later route cannot be forgotten: without a sample input below it does not compile, and the
// walk fails. What a route must answer is taken from its declared class and project field; that the class itself
// is the right one is pinned by route-classes.test.ts. Owns criteria 12 to 14, 35, 36 and 53.
//
// The file runs in two projects (vitest.config.mjs): with the gate's test routes, and with the list of a production
// build. The acceptance seed route is in neither list; activity-seed.test.ts, which runs where it is declared, shows
// that it refuses both kinds.
//
// Tokens, passwords, codes and links are made at run time. No assertion prints one, nor a reply that may hold one.

type Kind = "read" | "draft";
const KINDS: readonly Kind[] = ["read", "draft"];
type Role = "editor" | "viewer" | null;

/** A signed-in person, and the id of an access token of theirs. */
type Party = GateBrowser & { tokenId: string };

interface World {
  installed: Installed;
  /** An administrator who is a member of no project. */
  admin: Party;
  /** Editor and Viewer of P; no members of Q. */
  editor: Party;
  viewer: Party;
  /** Editor of Q; no member of P. */
  outsider: Party;
  p: string;
  q: string;
  /** An unused invitation, and an unused reset link of `outsider`. */
  invitation: { secret: string; linkId: string };
  reset: { secret: string; linkId: string };
}

const madePassword = () => `pw-${randomCode()}`;
const madeEmail = () => `made-${randomCode()}@acme.test`;
const secretOf = (link: string) => link.slice(link.indexOf("#") + 1);

async function partyOf(who: GateBrowser): Promise<Party> {
  return { ...who, tokenId: (await tokenOf(who, { name: "Another agent" })).id };
}

const partyOn = async (installed: Installed, name: string, role: "administrator" | "standard" = "standard") =>
  partyOf(await gateAccountOn(installed, { email: madeEmail(), name, role }));

async function invitedBy(admin: GateBrowser): Promise<{ secret: string; linkId: string }> {
  const email = madeEmail();
  const response = await post(admin.installed.env, ROUTES.invite.path, { accountId: admin.accountId, email, name: "Ivy Invited", role: "standard" }, { cookies: admin.cookies });
  expect(response.status).toBe(200);
  const [row] = await query<{ link_id: string }>(admin.installed, `SELECT link_id FROM ${INVITATIONS_TABLE} WHERE email = ?`, email);
  return { secret: secretOf(((await response.json()) as { link: string }).link), linkId: row!.link_id };
}

async function resetLinkFor(admin: GateBrowser, person: GateBrowser): Promise<{ secret: string; linkId: string }> {
  const response = await post(admin.installed.env, ROUTES.accountResetLink.path, { accountId: admin.accountId, userId: person.accountId }, { cookies: admin.cookies });
  expect(response.status).toBe(200);
  const { link, linkId } = (await response.json()) as { link: string; linkId: string };
  return { secret: secretOf(link), linkId };
}

async function worldOf(name: string): Promise<World> {
  const admin = await partyOf(await gateAdministrator(`token-routes:${name}`));
  const { installed } = admin;
  const [editor, viewer, outsider] = [await partyOn(installed, "Eddie Editor"), await partyOn(installed, "Vera Viewer"), await partyOn(installed, "Olga Outsider")];
  const p = await projectCreatedBy(admin, "Head office");
  const q = await projectCreatedBy(admin, "Warehouse");
  await insertMembership(installed, { projectId: p, accountId: editor.accountId, role: "editor" });
  await insertMembership(installed, { projectId: p, accountId: viewer.accountId, role: "viewer" });
  await insertMembership(installed, { projectId: q, accountId: outsider.accountId, role: "editor" });
  await setAgentAccess(installed, true);
  return { installed, admin, editor, viewer, outsider, p, q, invitation: await invitedBy(admin), reset: await resetLinkFor(admin, outsider) };
}

// --- The sample inputs ------------------------------------------------------------------------------

/** Who sends a request, and the person it is about where it names one. */
interface Place {
  world: World;
  who: Party;
  other: Party;
}

/** A route's sample input, and for a public route what else its request needs to succeed. */
interface Asked<Input = unknown> {
  input: Input;
  cookies?: Record<string, string>;
  /** Another installation, or the same with another environment. */
  installed?: Installed;
}

type Sample<Input> = (place: Place) => Asked<Input> | Promise<Asked<Input>>;
type SampleFor<Route extends { input: z.ZodType }> = Sample<z.input<Route["input"]>>;

const nothing = () => ({ input: {} });

/** What the public routes' samples sign in with or use up; their tests fill it in. */
const forPublic = {
  /** Two people who can sign in, the second with two-step verification on. */
  plain: { email: "", password: "" },
  twoStep: { email: "", password: "" },
  recoveryCodes: [] as string[],
  /** A new administrator recovery code, and the installation as the recovery command leaves it. */
  recoverable: async (): Promise<{ code: string; installed: Installed }> => Promise.reject(new Error("Not set up.")),
  /** One such code, for the read, which uses none up and answers its expiry. */
  readable: null as { code: string; installed: Installed } | null,
};

async function recoverableOn(installed: Installed, email: string): Promise<{ code: string; installed: Installed }> {
  const symbols = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = [...crypto.getRandomValues(new Uint8Array(24))].map((byte) => symbols[byte & 31]).join("");
  const issued = { v: 1, email, codeHash: await sha256Hex(normaliseSetupCode(code)), expiresAt: Date.now() + 55 * 60_000 };
  return { code, installed: { ...installed, env: { ...installed.env, ADMIN_RECOVERY: JSON.stringify(issued) } as Env } };
}

/** An account, in the store alone, with a password made for it. */
async function personOn(installed: Installed, name: string): Promise<{ email: string; password: string }> {
  const person = { email: madeEmail(), password: madePassword() };
  await seedAccount(installed.stub, { email: person.email, hash: await hashPassword(person.password), name });
  return person;
}

/**
 * A sample for each production route, typed by the routes' ids and inputs: a route without one does not compile.
 * Where a route changes something, the sample would change it, sent by an administrator.
 */
const SAMPLES: { [Id in keyof typeof ROUTES]: SampleFor<(typeof ROUTES)[Id]> } = {
  // Public.
  status: nothing,
  setupState: nothing,
  setup: () => {
    const installed = installationFor(`token-routes:setup:${randomCode()}`);
    return { installed, input: { code: installed.setupCode, installationName: "Acme Security", name: "Ada First", email: "ada.first@acme.test", password: madePassword() } };
  },
  session: nothing,
  signIn: () => ({ input: { ...forPublic.plain } }),
  secondStep: async ({ world }) => {
    const pending = await signIn(world.installed.env, forPublic.twoStep.email, forPublic.twoStep.password);
    return { cookies: jarFrom(pending), input: { method: "recovery", code: forPublic.recoveryCodes.shift()! } };
  },
  leaveSignIn: () => ({ input: { run: "0".repeat(32) } }),
  signOut: async ({ world }) => {
    const { email, password } = await personOn(world.installed, "Sid Signedin");
    return { cookies: await signedIn(world.installed.env, email, password), input: {} };
  },
  invitationRead: ({ world }) => ({ input: { secret: world.invitation.secret } }),
  acceptInvite: async ({ world }) => ({ input: { secret: (await invitedBy(world.admin)).secret, name: "Ivy Invited", password: madePassword() } }),
  resetLinkRead: ({ world }) => ({ input: { secret: world.reset.secret } }),
  resetLinkUse: async ({ world }) => ({ input: { secret: (await resetLinkFor(world.admin, world.viewer)).secret, password: madePassword() } }),
  passwordForgot: () => ({ input: { email: "nobody@elsewhere.test" } }),
  adminRecoveryRead: () => ({ installed: forPublic.readable!.installed, input: { code: forPublic.readable!.code } }),
  adminRecoveryUse: async () => {
    const { code, installed } = await forPublic.recoverable();
    return { installed, input: { code, password: madePassword() } };
  },
  deploymentKeyState: nothing,
  // Person only.
  mapsGoogleKey: nothing,
  sessionUse: nothing,
  account: nothing,
  accountName: ({ who }) => ({ input: { accountId: who.accountId, name: "Named by an agent" } }),
  accountPassword: ({ who }) => ({ input: { accountId: who.accountId, currentPassword: madePassword(), newPassword: madePassword() } }),
  signOutOthers: ({ who }) => ({ input: { accountId: who.accountId } }),
  accessTokens: nothing,
  accessTokenCreate: ({ who }) => ({
    input: { accountId: who.accountId, name: "Made by an agent", kind: "draft", projects: "all", expiresInDays: 30, currentPassword: madePassword() },
  }),
  accessTokenRevoke: ({ who }) => ({ input: { accountId: who.accountId, tokenId: who.tokenId } }),
  twoStepState: nothing,
  twoStepStart: ({ who }) => ({ input: { accountId: who.accountId, password: madePassword() } }),
  twoStepConfirm: ({ who }) => ({ input: { accountId: who.accountId, setupId: randomCode().slice(0, 32), code: "000000" } }),
  twoStepTurnOff: ({ who }) => ({ input: { accountId: who.accountId, password: madePassword() } }),
  twoStepRecoveryCodes: ({ who }) => ({ input: { accountId: who.accountId, password: madePassword(), code: "000000" } }),
  projectCreate: ({ who }) => ({ input: { accountId: who.accountId, name: "Made by an agent", scopeName: "Initial design" } }),
  // Read.
  projects: nothing,
  project: ({ world }) => ({ input: { id: world.p } }),
  projectNews: ({ world }) => ({ input: { id: world.p, since: "0" } }),
  // As a token sends it: no account, and new identifiers and a new name each time.
  projectChange: ({ world }) => ({
    input: {
      projectId: world.p,
      operationId: operationIdAt(),
      changes: [{ action: "add", item: "building", id: crypto.randomUUID(), name: `Annexe ${crypto.randomUUID()}`, floor: { id: crypto.randomUUID(), name: "Ground floor" } }],
    },
  }),
  // Administrator only.
  invite: ({ who }) => ({ input: { accountId: who.accountId, email: madeEmail(), name: "Nina New", role: "administrator" } }),
  invitationEmail: ({ world, who }) => ({ input: { accountId: who.accountId, secret: world.invitation.secret } }),
  invitationCancel: ({ world, who }) => ({ input: { accountId: who.accountId, linkId: world.invitation.linkId } }),
  allProjects: nothing,
  projectMembers: ({ world }) => ({ input: { projectId: world.p } }),
  projectMemberAdd: ({ world, who }) => ({ input: { accountId: who.accountId, projectId: world.p, memberId: world.outsider.accountId, role: "editor" } }),
  projectMemberRole: ({ world, who }) => ({ input: { accountId: who.accountId, projectId: world.p, memberId: world.viewer.accountId, role: "editor", version: 1 } }),
  projectMemberRemove: ({ world, who }) => ({ input: { accountId: who.accountId, projectId: world.p, memberId: world.editor.accountId, version: 1 } }),
  accounts: nothing,
  accountDetail: ({ other }) => ({ input: { userId: other.accountId } }),
  accountRole: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId, role: "administrator", version: 1 } }),
  accountDeactivate: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId, version: 1 } }),
  accountReactivate: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId, version: 1 } }),
  accountRename: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId, name: "Renamed by an agent", version: 1 } }),
  accountEmail: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId, email: madeEmail(), version: 1 } }),
  accountSignOut: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId } }),
  accountResetLink: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId } }),
  accountResetLinkCancel: ({ world, who }) => ({ input: { accountId: who.accountId, linkId: world.reset.linkId } }),
  accountTwoStepReset: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId } }),
  accountTwoStepRequire: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId, required: true, version: 1 } }),
  accountTokenRevoke: ({ who, other }) => ({ input: { accountId: who.accountId, userId: other.accountId, tokenId: other.tokenId } }),
  activity: () => ({ input: { limit: "5" } }),
  settings: nothing,
  settingsInstallation: ({ who }) => ({
    input: { accountId: who.accountId, version: 1, installationName: "Renamed by an agent", publicAddress: "https://elsewhere.acme.test" },
  }),
  settingsSignIn: ({ who }) => ({ input: { accountId: who.accountId, version: 1, sessionIdleMinutes: 60, invitationDays: 3, standardUsersCreate: true } }),
  settingsMaps: ({ who }) => ({ input: { accountId: who.accountId, version: 1, googleMapsKey: null } }),
  // A mail server without its password: no key and no password is ever in this input.
  settingsEmail: ({ who }) => ({
    input: { accountId: who.accountId, version: 1, service: "smtp", sender: "survey@acme.test", host: "mail.acme.test", port: 465, encryption: "tls", user: "mailer" },
  }),
  settingsEmailTest: ({ who }) => ({ input: { accountId: who.accountId, version: 1 } }),
  settingsAgentAccess: ({ who }) => ({ input: { accountId: who.accountId, version: 2, enabled: true, maxDays: 30 } }),
};

/** The same for the gate's test routes, the one without a class included. */
const TEST_SAMPLES: { [Id in keyof TestRoutes]: SampleFor<TestRoutes[Id]> } = {
  testProjectRead: ({ world }) => ({ input: { projectId: world.p } }),
  // As a token sends it, with an identifier of its own each time (build 8); no test here sends it from a session.
  testProjectChange: ({ world }) => ({ input: { projectId: world.p, operationId: operationIdAt() } }),
  testPersonOnly: ({ world, who }) => ({ input: { accountId: who.accountId, projectId: world.p } }),
  testReviewerLink: nothing,
  testUpdateSecret: nothing,
  testUnclassified: nothing,
};

const EVERY_SAMPLE = new Map(Object.entries({ ...SAMPLES, ...TEST_SAMPLES }) as [string, Sample<unknown>][]);

/** A sample as its route's request carries it: in the query string of a GET, else as the body. */
function requestOf(route: ServedRoute, input: unknown): { path: string; method: string; body?: unknown } {
  if (route.method !== "GET") return { path: route.path, method: route.method, body: input };
  const search = new URLSearchParams(input as Record<string, string>).toString();
  return { path: search ? `${route.path}?${search}` : route.path, method: "GET" };
}

// --- The walk ---------------------------------------------------------------------------------------

/** What `work` answers, and the object's operations called meanwhile, by name, each as often as it was. */
async function withCalls<T>({ calls }: Installed, work: () => Promise<T>): Promise<{ value: T; called: string[] }> {
  const before = new Map(calls);
  const value = await work();
  return { value, called: [...calls].flatMap(([name, count]) => Array<string>(count - (before.get(name) ?? 0)).fill(name)).sort() };
}

/** What a token gets from a gated route, by the route's class and project field (D-7, D-9); `role` is the owner's stored one in P. */
function expectedCode(route: ServedRoute, kind: Kind, role: Role): string {
  if (route.class !== "read" && route.class !== "draftChange") return "needs_a_person";
  if (route.class === "draftChange" && kind === "read") return "token_read_only";
  if (route.projectField !== undefined && role === null) return "project_not_found";
  return route.class === "draftChange" && role !== "editor" ? "access_changed" : "ok";
}

/**
 * What the router answers where a class's own check is not built, or there is no class, whatever the request
 * carries. The story that opens a class must refuse a token first (deferred-intake.md, dated line 3).
 */
const CLOSED: Record<string, string> = { reviewerLink: "not_available", updateSecret: "not_found", none: "internal_error" };

interface Owner {
  who: Party;
  /** The role in P as the token reaches it: the owner's stored one, or null where P is outside the token's projects. */
  role: Role;
  kind: Kind;
  /** The token's chosen projects; all of them without it. */
  projects?: string[];
}

/** All tables as `everything` gives them, but for the last use of one token. */
function withoutLastUse(tables: string, tokenId: string): string {
  const parsed = JSON.parse(tables) as [string, Record<string, unknown>[]][];
  for (const row of parsed.find(([name]) => name === ACCESS_TOKENS_TABLE)![1]) if (row.id === tokenId) delete row.last_used_at;
  return JSON.stringify(parsed);
}

/**
 * Sends each route of `routes` its sample with a new token of `who`, and answers every fault found, naming the route
 * and never a value. For a public route it only asks that there is a sample: "Public routes" below walks those.
 * `other` is the person a request is about.
 */
async function walk(routes: readonly ServedRoute[], world: World, { who, role, kind, projects }: Owner, other = world.viewer): Promise<string[]> {
  const { installed } = world;
  const made = await tokenOf(who, { kind, projects });
  const authorization = bearer(made);
  const outOfReach = [...(role === null ? [world.p, "Head office"] : []), ...(who === world.outsider ? [] : [world.q, "Warehouse"])];
  const faults: string[] = [];
  for (const route of routes) {
    const fault = (what: string) => void faults.push(`${route.id}: ${what}`);
    const sample = EVERY_SAMPLE.get(route.id);
    if (!sample) fault("no sample input");
    if (!sample || route.class === "public") continue;
    const { input } = await sample({ world, who, other });
    if (!checkInput(route.input, input).ok) fault("the sample is not a valid input");
    const { path, ...request } = requestOf(route, input);

    if (!isGatedClass(route.class)) {
      await logged([], async () => {
        const without = JSON.stringify(await wholeReply(await send(installed, path, request)));
        const { value, called } = await withCalls(installed, () => send(installed, path, { ...request, authorization }));
        if (JSON.stringify(await wholeReply(value.clone())) !== without) fault("another reply than without a token");
        const code = await codeOf(value);
        if (code !== CLOSED[route.class ?? "none"]) fault(`${code}, though nothing checks its class`);
        if (called.length > 0) fault(`called ${called.join(", ")}`);
      });
      continue;
    }

    const before = await everything(installed);
    const { value, called } = await withCalls(installed, () => send(installed, path, { ...request, authorization }));
    const reply = JSON.stringify(await wholeReply(value.clone()));
    const [code, expected] = [await codeOf(value), expectedCode(route, kind, role)];
    if (code !== expected) fault(`${code}, not ${expected}`);
    if (outOfReach.some((project) => reply.includes(project))) fault("names a project the owner does not reach");
    if (called.filter((name) => name === "admitToken").length !== 1 || called.includes("recordUse")) fault(`called ${called.join(", ")}`);
    if (expected === "ok") continue;
    const after = await everything(installed);
    if (expected === "needs_a_person" || expected === "token_read_only") {
      // Its handler never ran, and nothing was written.
      if (called.length !== 1) fault(`called ${called.join(", ")}`);
      if (after !== before) fault("wrote something");
    } else if (withoutLastUse(after, made.id) !== withoutLastUse(before, made.id)) {
      // Refused by the second decision: the first has written the token's last use, and nothing else.
      fault("wrote something");
    }
  }
  return faults;
}

describe("The list walked", () => {
  it("is the one this project's build serves: every production route, and the gate's test routes only where they are on", () => {
    const withTestRoutes = inject("servedRoutes") === "with test routes";
    expect(TEST_ROUTES_ON).toBe(withTestRoutes);
    expect(SERVED_ROUTE_LIST.map(({ id }) => id)).toEqual([...ROUTE_LIST.map(({ id }) => id), ...(withTestRoutes ? Object.keys(TEST_SAMPLES) : [])]);
  });

  it("The table and the operation that count the test route's changes are in this build only with the gate's test routes; the stored results' table always (build 8)", async () => {
    const installed = await installationFor("token-routes:tables");
    const seen = await runInDurableObject(installed.stub, (instance: Installation, { storage }) => ({
      tables: storage.sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").toArray().map(({ name }) => name),
      operation: instance.ops.has("testChange"),
      actors: instance.testActors,
    }));
    expect(seen.tables.includes(ACCESS_TOKENS_TABLE)).toBe(true);
    expect(seen.tables.includes(ACCESS_TOKEN_OPERATIONS_TABLE)).toBe(true);
    const withTestRoutes = inject("servedRoutes") === "with test routes";
    expect([seen.tables.includes(TEST_CHANGES_TABLE), seen.operation, seen.actors]).toEqual([withTestRoutes, withTestRoutes, []]);
  });

  it("settingsEmail's sample holds no password and no key, the two secrets that route takes", async () => {
    const who = { accountId: "made-up" } as Party;
    const { input } = await SAMPLES.settingsEmail({ world: {} as World, who, other: who });
    expect(Object.keys(input).filter((field) => ["password", "key"].includes(field))).toEqual([]);
  });
});

describe("Every gated route x both kinds x four owners", { timeout: 180_000 }, () => {
  let world: World;
  beforeAll(async () => {
    world = await worldOf("walk");
  }, 120_000);

  const OWNERS = [
    ["editor", "an Editor", "editor"],
    ["viewer", "a Viewer", "viewer"],
    ["outsider", "a person who is no member", null],
    ["admin", "an administrator who is no member", null],
  ] as const;
  for (const kind of KINDS) {
    for (const [key, owner, role] of OWNERS) {
      it(`${kind}, ${owner}: each route as its class says; a person-only or administrator-only one never runs and writes nothing`, async () => {
        expect(await walk(SERVED_ROUTE_LIST, world, { who: world[key], role, kind })).toEqual([]);
      });
    }

    it(`${kind}, an administrator's on the administrator's own account: every route that takes a person, those of stories 1.10 and 1.11 among them`, async () => {
      const about = SERVED_ROUTE_LIST.filter((route) => inputKeys(route.input).includes("userId"));
      const named = ["accountDetail", "accountRename", "accountEmail", "accountSignOut", "accountResetLink", "accountTwoStepReset", "accountTwoStepRequire"];
      expect(about.map(({ id }) => id)).toEqual(expect.arrayContaining(named));
      expect(await walk(about, world, { who: world.admin, role: null, kind }, world.admin)).toEqual([]);
    });
  }

  for (const kind of KINDS) {
    it(`${kind}, an Editor of P limited to Q, of which they are no member: each project route as for no member, and neither project named`, async () => {
      expect(await walk(SERVED_ROUTE_LIST, world, { who: world.editor, role: null, kind, projects: [world.q] })).toEqual([]);
    });
  }

  it("A route with no sample: the walk fails and names it, whatever its class", async () => {
    const planted = (id: string, routeClass: ServedRoute["class"]) => ({ ...ROUTES.settings, id, class: routeClass }) as ServedRoute;
    const list = [ROUTES.project, planted("plantedRead", "read"), planted("plantedPublic", "public"), planted("plantedLink", "reviewerLink")];
    expect(await walk(list, world, { who: world.editor, role: "editor", kind: "draft" })).toEqual([
      "plantedRead: no sample input",
      "plantedPublic: no sample input",
      "plantedLink: no sample input",
    ]);
  });

  it("What a read names is what the owner's own session names, with the same role; for an administrator only what they are a member of", async () => {
    const { installed, admin } = world;
    const listOf = async (sent: Parameters<typeof send>[2]) => ((await (await send(installed, ROUTES.projects.path, sent)).json()) as ProjectsReply).projects;
    for (const kind of KINDS) {
      for (const who of [world.editor, world.viewer, world.outsider]) {
        const authorization = bearer(await tokenOf(who, { kind }));
        const own = await listOf({ cookies: who.cookies });
        expect(own.length, who.name).toBe(1);
        expect(await listOf({ authorization }), who.name).toEqual(own);
        const path = `${ROUTES.project.path}?id=${own[0]!.id}`;
        // The same but for the time of each reading (story 2.1).
        const read = async (sent: Parameters<typeof send>[2]) => ({ ...((await (await send(installed, path, sent)).json()) as object), serverTime: null });
        // A token is told no reference of who entered a text (story 2.27), its owner's session those of an Editor.
        expect(await read({ authorization }), who.name).toEqual(withheld(await read({ cookies: who.cookies })));
      }
      expect(await listOf({ authorization: bearer(await tokenOf(admin, { kind })) })).toEqual([]);
      expect((await listOf({ cookies: admin.cookies })).length).toBe(2);
    }
  });
});

describe("What a token is refused, a signed-in person may ask", { timeout: 180_000 }, () => {
  /** Where the sample cannot succeed: what the route's own operation answers once the gate has let it pass. */
  const PAST_THE_GATE: Record<string, string> = {
    // A password nobody has, since a sample holds no real one.
    accountPassword: "account_password_wrong",
    accessTokenCreate: "account_password_wrong",
    twoStepStart: "two_step_password_wrong",
    // Nobody here has started or turned on two-step verification.
    twoStepConfirm: "two_step_setup_expired",
    twoStepTurnOff: "two_step_off",
    twoStepRecoveryCodes: "two_step_off",
    accountTwoStepReset: "two_step_off",
    // Email is off, so nothing is sent; and no mail server's password is sent or stored, which the store refuses.
    invitationEmail: "email_off",
    settingsEmailTest: "email_off",
    settingsEmail: "invalid_input",
  };

  it("Every person-only and administrator-only route: the same sample from a signed-in administrator gets past the gate, to an operation of the route's own", async () => {
    // An installation of its own: these requests change things.
    const world = await worldOf("control");
    const { installed } = world;
    const faults: string[] = [];
    for (const route of SERVED_ROUTE_LIST) {
      if (route.class !== "personOnly" && route.class !== "administratorOnly") continue;
      const [who, other] = [await partyOn(installed, "Cora Control", "administrator"), await partyOn(installed, "Otto Other")];
      const { path, ...request } = requestOf(route, (await EVERY_SAMPLE.get(route.id)!({ world, who, other })).input);
      const { value: code, called } = await withCalls(installed, () => codeOf(send(installed, path, { ...request, cookies: who.cookies, fromApp: true })));
      if (code !== (PAST_THE_GATE[route.id] ?? "ok")) faults.push(`${route.id}: ${code}`);
      if (called.includes("admitToken") || !called.some((name) => name !== "recordUse")) faults.push(`${route.id}: called ${called.join(", ")}`);
    }
    expect(faults).toEqual([]);
  });

  it("projectCreate with each kind, of an administrator and of a standard user who may create: needs_a_person, no project; the owner signed in creates one", async () => {
    const { installed, admin, editor } = await worldOf("create");
    const allow = { accountId: admin.accountId, version: 1, sessionIdleMinutes: 60, invitationDays: 3, standardUsersCreate: true };
    expect((await post(installed.env, ROUTES.settingsSignIn.path, allow, { cookies: admin.cookies })).status).toBe(200);
    const projects = async () => (await query<{ n: number }>(installed, `SELECT COUNT(*) AS n FROM ${PROJECTS_TABLE}`))[0]!.n;
    for (const who of [admin, editor]) {
      const body = { accountId: who.accountId, name: "Made by an agent", scopeName: "Initial design" };
      const before = await projects();
      for (const kind of KINDS) {
        expect(await codeOf(send(installed, ROUTES.projectCreate.path, { authorization: bearer(await tokenOf(who, { kind })), body })), `${who.name}, ${kind}`).toBe("needs_a_person");
      }
      expect(await projects(), who.name).toBe(before);
      expect(await codeOf(send(installed, ROUTES.projectCreate.path, { cookies: who.cookies, body, fromApp: true })), who.name).toBe("ok");
      expect(await projects(), who.name).toBe(before + 1);
    }
  });
});

describe("Public routes", { timeout: 180_000 }, () => {
  let world: World;
  let live: Token[];
  /** What is sent: the name of each case, and the header. */
  let cases: [string, string | undefined][];
  beforeAll(async () => {
    world = await worldOf("public");
    const { installed, admin, editor } = world;
    forPublic.plain = await personOn(installed, "Pat Plain");
    const { email: secondEmail, password } = (forPublic.twoStep = await personOn(installed, "Tess Twostep"));
    forPublic.recoveryCodes = (await turnedOnByRoutes(installed.env, await signedIn(installed.env, secondEmail, password), password)).recoveryCodes;
    const recovered = await partyOn(installed, "Rita Recovered", "administrator");
    forPublic.readable = await recoverableOn(installed, recovered.email);
    forPublic.recoverable = () => recoverableOn(installed, recovered.email);
    // Email saved, but not working: `whileEmailWorks` below.
    const email = { accountId: admin.accountId, version: 1, service: "resend", sender: "survey@acme.test", key: randomCode() };
    expect((await post(installed.env, ROUTES.settingsEmail.path, email, { cookies: admin.cookies })).status).toBe(200);
    const expired = await tokenOf(editor, { expiresAt: Date.now() - 1 });
    live = [await tokenOf(editor, { kind: "read" }), await tokenOf(editor, { kind: "draft" })];
    cases = [
      ["no token", undefined],
      ["a read-only token", bearer(live[0]!)],
      ["a read-and-draft token", bearer(live[1]!)],
      ["an expired token", bearer(expired)],
      ["an unknown token", bearer({ token: newAccessToken() })],
      ["a malformed token", "Bearer something"],
    ];
  }, 120_000);

  /**
   * A reply part by part. Of a cookie only its name and attributes: its value is a session's, a marker's or a
   * pending sign-in's, made anew for each reply.
   */
  async function partsOf(response: Response): Promise<Record<string, string>> {
    const cookies = setCookiesOf(response).map(({ name, attributes }) => [name, attributes]);
    const { status, headers, body } = await wholeReply(response);
    return { status: String(status), headers: JSON.stringify(headers.filter(([name]) => name !== "set-cookie")), cookies: JSON.stringify(cookies), body };
  }

  /** Sends what `asked` says once for each case, and answers every fault: another code, another reply or other calls than without a token. */
  async function compared(route: RouteDeclaration, asked: () => Promise<Asked>, fromApp: boolean, expected: string): Promise<string[]> {
    const faults: string[] = [];
    let first: Record<string, string> | null = null;
    for (const [what, authorization] of cases) {
      const { input, cookies, installed = world.installed } = await asked();
      if (!checkInput(route.input, input).ok) faults.push("the sample is not a valid input");
      const { path, ...request } = requestOf(route, input);
      const { value, called } = await withCalls(installed, () => send(installed, path, { ...request, cookies, authorization, fromApp }));
      const code = await codeOf(value.clone());
      if (code !== expected) faults.push(`${what}: ${code}, not ${expected}`);
      if (called.includes("admitToken")) faults.push(`${what}: the token was looked up`);
      const parts: Record<string, string> = { ...(await partsOf(value)), calls: called.join() };
      // Each accepted invitation makes an account of its own, whose identifier the reply names (SCRUM-298).
      if (route.id === "acceptInvite") parts.body = parts.body!.replace(/"accountId":"[^"]+"/, '"accountId":"made"');
      first ??= parts;
      for (const [part, value] of Object.entries(parts)) if (value !== first[part]) faults.push(`${what}: other ${part} than without a token`);
    }
    return faults;
  }

  /**
   * Runs `work` with email as after an accepted test message. Only "Forgot password" needs it, and only with it would
   * a reset link issued for another sample write its owner a notice. Nothing is sent: nobody has the email asked for.
   */
  async function whileEmailWorks<T>(work: () => Promise<T>): Promise<T> {
    const verified = (at: number | null) => query(world.installed, `UPDATE ${EMAIL_SETTINGS_TABLE} SET verified_at = ?`, at);
    await verified(Date.now());
    try {
      return await work();
    } finally {
      await verified(null);
    }
  }

  for (const route of SERVED_ROUTE_LIST as readonly RouteDeclaration[]) {
    if (route.class !== "public") continue;
    it(`${route.id}: succeeds with the same answer with and without a token, valid or not${isOriginChecked(route) ? "; from elsewhere than the app, origin_refused alike" : ""}`, async () => {
      const asked = async () => EVERY_SAMPLE.get(route.id)!({ world, who: world.editor, other: world.viewer });
      if (isOriginChecked(route)) {
        // Refused before anything is used up, so one sample serves every case.
        const once = await asked();
        expect(await compared(route, async () => once, false, "origin_refused")).toEqual([]);
      }
      // An invitation, link, code or sign-in of its own for each request that uses one up.
      const succeeding = () => compared(route, asked, true, "ok");
      expect(await (route.id === "passwordForgot" ? whileEmailWorks(succeeding) : succeeding())).toEqual([]);
      const notices = await query(world.installed, `SELECT id FROM ${EMAIL_WAITING_TABLE} WHERE kind = 'reset_notice'`);
      const working = await query(world.installed, `SELECT verified_at FROM ${EMAIL_SETTINGS_TABLE} WHERE verified_at IS NOT NULL`);
      expect([notices.length, working.length], "messages waiting for somebody, and email left working").toEqual([0, 0]);
      for (const made of live) expect(await codeOf(send(world.installed, ROUTES.projects.path, { authorization: bearer(made) })), "the tokens are live").toBe("ok");
    });
  }

  it("A signed-in browser's session read with a bearer header beside its cookie: signed in, as without one", async () => {
    const { editor } = world;
    expect(await compared(ROUTES.session, async () => ({ input: {}, cookies: editor.cookies }), false, "ok")).toEqual([]);
    const response = await send(world.installed, ROUTES.session.path, { cookies: editor.cookies, authorization: bearer(live[1]!) });
    expect(await response.json()).toMatchObject({ signedIn: true, accountId: editor.accountId });
  });
});

// The gate's tables of stories 1.8 and 1.9 (gate.test.ts, gate-routes.test.ts) for both kinds: the rows that
// token-gate.test.ts does not already have for both. They need the gate's test routes.
describe.runIf(TEST_ROUTES_ON)("The gate's tables of stories 1.8 and 1.9, for both kinds of token", { timeout: 120_000 }, () => {
  const { testProjectRead: READ, testProjectChange: CHANGE, testPersonOnly: PERSON } = TEST_ROUTES ?? ({} as TestRoutes);
  const reading = (who: GateBrowser, made: Token, project: string) => send(who.installed, `${READ.path}?projectId=${project}`, { authorization: bearer(made) });
  /** The codes of a read and of a change of `project`. */
  const answers = async (who: GateBrowser, made: Token, project: string) => [
    await codeOf(reading(who, made, project)),
    await codeOf(send(who.installed, CHANGE.path, { authorization: bearer(made), body: { projectId: project, operationId: operationIdAt() } })),
  ];

  let world: World;
  beforeAll(async () => {
    world = await worldOf("gate");
  }, 120_000);

  for (const kind of KINDS) {
    /** A change's code: a read-only token's is refused before the project is looked at. */
    const change = (code: string) => (kind === "read" ? "token_read_only" : code);

    it(`${kind}: an unknown project, a removed member, and a change of role, membership or account between two requests, an administrator's too`, async () => {
      const { installed, admin, p, q } = world;
      const byAdmin = async (path: string, body: Record<string, unknown>) =>
        expect((await post(installed.env, path, { accountId: admin.accountId, ...body }, { cookies: admin.cookies })).status, path).toBe(200);
      for (const role of ["standard", "administrator"] as const) {
        const who = await partyOn(installed, "Max Member", role);
        const made = await tokenOf(who, { kind });
        const memberId = who.accountId;
        const missing = ["project_not_found", change("project_not_found")];
        expect(await answers(who, made, p), `${role}, no member`).toEqual(missing);
        await byAdmin(ROUTES.projectMemberAdd.path, { projectId: p, memberId, role: "editor" });
        expect(await answers(who, made, p), `${role}, added`).toEqual(["ok", change("ok")]);
        expect(await answers(who, made, q), `${role}, another project`).toEqual(missing);
        expect(await answers(who, made, crypto.randomUUID()), `${role}, an unknown project`).toEqual(missing);
        await byAdmin(ROUTES.projectMemberRole.path, { projectId: p, memberId, role: "viewer", version: 1 });
        expect(await answers(who, made, p), `${role}, made a Viewer`).toEqual(["ok", change("access_changed")]);
        await byAdmin(ROUTES.projectMemberRemove.path, { projectId: p, memberId, version: 2 });
        expect(await answers(who, made, p), `${role}, removed`).toEqual(missing);
        await byAdmin(ROUTES.projectMemberAdd.path, { projectId: p, memberId, role: "editor" });
        expect(await answers(who, made, p), `${role}, added again`).toEqual(["ok", change("ok")]);
        await byAdmin(ROUTES.accountDeactivate.path, { userId: memberId, version: 1 });
        expect(await answers(who, made, p), `${role}, deactivated`).toEqual(["token_not_accepted", "token_not_accepted"]);
      }
    });

    it(`${kind}: the page binding: a person-only route needs a person, whichever account the page names; the owner signed in is accepted, for their own account`, async () => {
      const { installed, editor, admin, p } = world;
      const asked = (accountId: string, sent: Parameters<typeof send>[2]) => codeOf(send(installed, PERSON.path, { ...sent, body: { accountId, projectId: p } }));
      const authorization = bearer(await tokenOf(editor, { kind }));
      expect([await asked(editor.accountId, { authorization }), await asked(admin.accountId, { authorization })]).toEqual(["needs_a_person", "needs_a_person"]);
      const session = { cookies: editor.cookies, fromApp: true };
      expect([await asked(editor.accountId, session), await asked(admin.accountId, session)]).toEqual(["ok", "account_changed"]);
    });

    it(`${kind}: the actor is the owner by their name at the time, via the token; a refused change records none`, async () => {
      const { installed, p } = world;
      const who = await partyOn(installed, "Rene Before");
      await insertMembership(installed, { projectId: p, accountId: who.accountId, role: "editor" });
      const made = await tokenOf(who, { kind, name: "Rene's agent" });
      const actor = (name: string) => ({ accountId: who.accountId, name, via: { tokenId: made.id, tokenName: "Rene's agent" } });
      for (const name of ["Rene Before", "Rene After"]) {
        await query(installed, `UPDATE ${USERS_TABLE} SET name = ? WHERE id = ?`, name, who.accountId);
        expect(((await (await reading(who, made, p)).json()) as { actor: unknown }).actor).toEqual(actor(name));
        expect(await answers(who, made, p)).toEqual(["ok", change("ok")]);
      }
      const recorded = await runInDurableObject(installed.stub, (instance: Installation) => instance.testActors.map((each) => structuredClone(each)));
      expect(recorded.filter(({ accountId }) => accountId === who.accountId)).toEqual(kind === "read" ? [] : [actor("Rene Before"), actor("Rene After")]);
      const results = await query(installed, `SELECT until FROM ${ACCESS_TOKEN_OPERATIONS_TABLE} WHERE caller = ?`, made.id);
      expect(results.length, "a stored result beside each change").toBe(kind === "read" ? 0 : 2);
    });
  }
});
