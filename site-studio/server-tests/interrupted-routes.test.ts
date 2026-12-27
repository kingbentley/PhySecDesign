import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { ROUTES, ROUTE_LIST, type RouteId } from "../shared/routes";
import { normaliseSetupCode, normalisePassword } from "../shared/setup";
import { HASH_QUEUE_MAX_WAITING, hashPassword, hashQueue, type PasswordHash } from "../server/auth/password";
import { pendingCookieName, sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import { operationKind, OPERATIONS } from "../server/objects/operations";
import { versionStopReason } from "../server/objects/versionGuard";
import { RELEASE } from "../shared/release";
import { get, holdHashSlot, post, wholeReply } from "./signin-helpers";

// What each route answers when the object stops or fails during its change, its step or its sending (story 12.1, story 1;
// E01-REQ-02, 05, 07, 10). The object is a stand-in that answers what each route needs to reach its change and then
// loses the reply, so every change the server offers is reached without its preparation. What a stop leaves in the real
// object is shown in interrupted-changes.test.ts for sixteen of them, and for the others in the test file of their own story.

const PASSWORD = "correct horse battery staple";
const WRONG = "not the password at all";
const NEW_PASSWORD = "a brand new long password";
const EMAIL = "dana@acme.test";
const A = crypto.randomUUID();
const B = crypto.randomUUID();
const SECRET = "A".repeat(43);
const IDENTIFIER = "a".repeat(32);
const RECOVERY_CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
let hash: PasswordHash;
let recovery: string;

beforeAll(async () => {
  hash = await hashPassword(normalisePassword(PASSWORD));
  recovery = JSON.stringify({ v: 1, email: EMAIL, codeHash: await sha256Hex(normaliseSetupCode(RECOVERY_CODE)), expiresAt: Date.now() + 50 * 60_000 });
});

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
const otherStop = () => Object.assign(new Error(versionStopReason(RELEASE, "0.0.0-another-release")), { durableObjectReset: true });
const failure = () => new Error("something else");
const FAILURES = [["a stop for another release's call", otherStop], ["a stop with no reason", bareReset], ["a call that fails without an answer", failure]] as const;

/** An installation whose object answers the steps before a change, and throws `lost` for `operation` once it was called. */
function standIn(operation: string, lost: () => Error): { env: Env; calls: Map<string, number> } {
  const calls = new Map<string, number>();
  const answers: Record<string, () => unknown> = {
    setupAttempt: () => ({ ticket: "ticket" }),
    signInAttempt: () => ({ identifier: IDENTIFIER, standIn: false, passwordHash: hash, ticket: "ticket" }),
    accountCheck: () => ({ passwordHash: hash, ticket: "ticket" }),
    adminRecoveryAttempt: () => ({ ticket: "ticket" }),
    adminRecoveryInfo: () => ({ name: "Dana", email: EMAIL, installationName: "Acme", expiresAt: new Date().toISOString() }),
    invitationInfo: () => ({ email: "robin@acme.test" }),
    resetLinkInfo: () => ({ email: EMAIL }),
    accountProfile: () => ({ accountId: A, name: "Dana", email: EMAIL }),
    recordUse: () => ({ identifier: IDENTIFIER, live: true }),
    admit: () => ({}),
    sessionInfo: () => ({ identifier: IDENTIFIER }),
  };
  const namespace = {
    idFromName: () => ({}),
    get: () => ({
      fetch: async (input: string) => {
        const name = new URL(input).pathname.slice(1);
        calls.set(name, (calls.get(name) ?? 0) + 1);
        if (name === operation) throw lost();
        const answer = answers[name];
        if (!answer) throw new Error(`The stand-in was asked ${name}.`);
        return Response.json({ value: answer() });
      },
    }),
  };
  return { env: { ...env, INSTALLATION: namespace, SETUP_CODE: "ABCD-EFGH", ADMIN_RECOVERY: recovery } as unknown as Env, calls };
}

const page = { accountId: A };
const project = { ...page, projectId: B };
const person = { ...page, userId: B };
const versioned = { ...person, version: 1 };

/** Every route that makes a change of the installation's, with the change's operation and an input that reaches it. */
const CHANGES: Partial<Record<RouteId, [operation: string, input: Record<string, unknown>]>> = {
  setup: ["createFirstAdministrator", { code: "ABCDEFGH", installationName: "Acme", name: "Dana", email: EMAIL, password: PASSWORD }],
  signIn: ["completeSignIn", { email: EMAIL, password: PASSWORD }],
  secondStep: ["secondStep", { method: "code", code: "123456" }],
  sessionUse: ["recordUse", {}],
  signOut: ["endSession", {}],
  leaveSignIn: ["endSession", { run: "0".repeat(32) }],
  invite: ["createInvitation", { ...page, email: "robin@acme.test", name: "Robin", role: "standard" }],
  acceptInvite: ["acceptInvitation", { secret: SECRET, name: "Robin", password: NEW_PASSWORD }],
  resetLinkUse: ["useResetLink", { secret: SECRET, password: NEW_PASSWORD }],
  passwordForgot: ["askPasswordReset", { email: EMAIL }],
  adminRecoveryUse: ["adminRecoveryUse", { code: RECOVERY_CODE, password: NEW_PASSWORD }],
  accountName: ["changeName", { ...page, name: "Dana Renamed" }],
  accountPassword: ["changePassword", { ...page, currentPassword: PASSWORD, newPassword: NEW_PASSWORD }],
  signOutOthers: ["endOtherSessions", page],
  accessTokenCreate: ["createAccessToken", { ...page, name: "Agent", kind: "read", projects: "all", expiresInDays: 1, currentPassword: PASSWORD }],
  accessTokenRevoke: ["revokeAccessToken", { ...page, tokenId: B }],
  twoStepStart: ["startTwoStep", { ...page, password: PASSWORD }],
  twoStepConfirm: ["confirmTwoStep", { ...page, setupId: "0".repeat(32), code: "123456" }],
  twoStepTurnOff: ["turnOffTwoStep", { ...page, password: PASSWORD }],
  twoStepRecoveryCodes: ["renewRecoveryCodes", { ...page, password: PASSWORD, code: "123456" }],
  projectCreate: ["createProject", { ...page, name: "Head office", scopeName: "Initial design" }],
  projectMemberAdd: ["addProjectMember", { ...project, memberId: A, role: "editor" }],
  projectMemberRole: ["changeProjectMemberRole", { ...project, memberId: A, role: "editor", version: 1 }],
  projectMemberRemove: ["removeProjectMember", { ...project, memberId: A, version: 1 }],
  accountRole: ["changeAccountRole", { ...versioned, role: "standard" }],
  accountDeactivate: ["deactivateAccount", versioned],
  accountReactivate: ["reactivateAccount", versioned],
  accountRename: ["renameAccount", { ...versioned, name: "Tess" }],
  accountEmail: ["changeAccountEmail", { ...versioned, email: "tess@acme.test" }],
  accountSignOut: ["signAccountOut", person],
  accountResetLink: ["issueResetLink", person],
  accountResetLinkCancel: ["cancelResetLink", { ...page, linkId: "A".repeat(22) }],
  invitationCancel: ["cancelInvitation", { ...page, linkId: "A".repeat(22) }],
  accountTwoStepReset: ["resetAccountTwoStep", person],
  accountTwoStepRequire: ["requireAccountTwoStep", { ...versioned, required: true }],
  accountTokenRevoke: ["revokeAccountToken", { ...person, tokenId: B }],
  settingsInstallation: ["settingsInstallation", { ...page, version: 1, installationName: "Acme", publicAddress: "https://survey.example.test" }],
  settingsSignIn: ["settingsSignIn", { ...page, version: 1, sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true }],
  settingsMaps: ["settingsMaps", { ...page, version: 1, googleMapsKey: null }],
  settingsEmail: ["settingsEmail", { ...page, version: 1, service: "off" }],
  settingsAgentAccess: ["settingsAgentAccess", { ...page, version: 1, enabled: true, maxDays: 30 }],
};

const codeOf = async (response: Response) => ((await response.clone().json()) as { error: { code: string } }).error.code;

/** Runs `work` with the runtime log's error lines kept. */
async function logged<T>(work: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const lines: string[] = [];
  const log = console.error;
  console.error = (line: string) => void lines.push(line);
  try {
    return { result: await work(), lines };
  } finally {
    console.error = log;
  }
}

describe("a change whose reply is lost", { timeout: 60_000 }, () => {
  it("is every one the server offers: each such operation, and each route that takes a change", () => {
    // Not asked by a route of their own: a project's last activity, whose failure changes no reply, and the changes of
    // the test and acceptance builds. A sending and a project's items are shown below and in project-changes.test.ts.
    const elsewhere = ["recordProjectActivity", "testChange", "activitySeed"];
    const operations = Object.keys(OPERATIONS).filter((name) => ["change", "repeatable"].includes(operationKind(name)) && !elsewhere.includes(name));
    // The sign-out and leaving a second step share `endSession`.
    expect([...new Set(Object.values(CHANGES).map(([operation]) => operation))].sort()).toEqual(operations.sort());
    const reads: RouteId[] = ["invitationRead", "resetLinkRead", "adminRecoveryRead"];
    const others: RouteId[] = [...reads, "projectChange", "invitationEmail", "settingsEmailTest"];
    expect([...Object.keys(CHANGES), ...others].sort()).toEqual(ROUTE_LIST.filter(({ method }) => method !== "GET").map(({ id }) => id as string).sort());
  });

  for (const [id, [operation, input]] of Object.entries(CHANGES) as [RouteId, [string, Record<string, unknown>]][]) {
    it(`${id}: may have been saved, and ${operationKind(operation) === "change" ? "one call" : "two after a stop"}`, async () => {
      for (const [what, lost] of FAILURES) {
        const target = standIn(operation, lost);
        const { result: response, lines } = await logged(() => post(target.env, ROUTES[id].path, input));
        expect([response.status, await codeOf(response)], what).toEqual([500, "may_have_been_saved"]);
        expect(response.headers.get("retry-after"), what).toBeNull();
        expect(response.headers.getSetCookie(), what).toEqual([]);
        expect(target.calls.get(operation), what).toBe(operationKind(operation) === "repeatable" && lost !== failure ? 2 : 1);
        expect(lines.map((line) => JSON.parse(line)), what).toEqual([{ event: "change_unanswered", route: id, error: lost().message }]);
        expect(await response.text(), what).not.toContain(lost().message);
      }
    });
  }
});

describe("a sign-in tells nothing of the password (E01-REQ-10)", { timeout: 60_000 }, () => {
  it("a stop as it is completed: the same reply for a right and a wrong password, with and without a pending sign-in", async () => {
    for (const cookies of [{}, { [pendingCookieName(IDENTIFIER)]: "B".repeat(43) }]) {
      for (const [what, lost] of FAILURES) {
        const replies = [];
        for (const password of [PASSWORD, WRONG]) {
          const target = standIn("completeSignIn", lost);
          const { result } = await logged(() => post(target.env, ROUTES.signIn.path, { email: EMAIL, password }, { cookies }));
          replies.push({ reply: await wholeReply(result), calls: [...target.calls] });
        }
        expect(replies[1], what).toEqual(replies[0]);
        expect(replies[0]!.reply.body, what).toContain("may_have_been_saved");
      }
    }
  });
});

describe("a stop at a step before the change (E01-REQ-05)", { timeout: 60_000 }, () => {
  const STEPS: [RouteId, string][] = [
    ["setup", "setupAttempt"],
    ["signIn", "signInAttempt"],
    ["adminRecoveryUse", "adminRecoveryAttempt"],
    ["accountPassword", "accountCheck"],
    ["accessTokenCreate", "accountCheck"],
    ["twoStepStart", "accountCheck"],
    ["twoStepTurnOff", "accountCheck"],
    ["twoStepRecoveryCodes", "accountCheck"],
  ];
  for (const [id, step] of STEPS) {
    it(`${id}, ${step}: updating, one call, the change not asked for`, async () => {
      const [operation, input] = CHANGES[id]!;
      for (const lost of [otherStop, bareReset]) {
        const target = standIn(step, lost);
        const response = await post(target.env, ROUTES[id].path, input);
        expect([response.status, await codeOf(response)]).toEqual([503, "updating"]);
        expect(response.headers.get("retry-after")).toBe("5");
        expect([target.calls.get(step), target.calls.get(operation)]).toEqual([1, undefined]);
      }
    });
  }

  it("admitting a token: updating, one call, and nothing asked after it", async () => {
    for (const lost of [otherStop, bareReset]) {
      const target = standIn("admitToken", lost);
      const request = new Request(`https://survey.acme.test${ROUTES.projects.path}`, { headers: { authorization: `Bearer ssat_${SECRET}` } });
      const response = await handleRequest(request, target.env);
      expect([response.status, await codeOf(response)]).toEqual([503, "updating"]);
      expect([...target.calls]).toEqual([["admitToken", 1]]);
    }
  });

  it("discarding a pending sign-in, for one refused as busy: still busy, one call, and the cookie cleared", async () => {
    const release = holdHashSlot();
    const waiting = Array.from({ length: HASH_QUEUE_MAX_WAITING }, () => hashQueue.run(async () => undefined));
    try {
      for (const lost of [otherStop, bareReset]) {
        const target = standIn("discardPending", lost);
        const response = await post(target.env, ROUTES.signIn.path, { email: EMAIL, password: PASSWORD }, { cookies: { [pendingCookieName(IDENTIFIER)]: "B".repeat(43) } });
        expect([response.status, await codeOf(response)]).toEqual([503, "signin_busy"]);
        expect([target.calls.get("discardPending"), target.calls.get("signInAttempt")]).toEqual([1, undefined]);
        expect(response.headers.getSetCookie()).toHaveLength(1);
      }
    } finally {
      await release();
      await Promise.all(waiting);
    }
  });

  it("looking at a pending sign-in, for a request refused as invalid: still invalid, one call, and no cookie line (SCRUM-297)", async () => {
    for (const lost of [otherStop, bareReset]) {
      const target = standIn("discardPending", lost);
      const { result: response } = await logged(() => post(target.env, ROUTES.signIn.path, { email: "" }, { cookies: { [pendingCookieName(IDENTIFIER)]: "B".repeat(43) } }));
      expect([response.status, await codeOf(response)]).toEqual([400, "invalid_input"]);
      expect(target.calls.get("discardPending")).toBe(1);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
  });

  // The attempt's end, once the password was found wrong here: it makes no change, so nothing of one was saved.
  for (const [id, field] of [
    ["accountPassword", "currentPassword"],
    ["accessTokenCreate", "currentPassword"],
    ["twoStepStart", "password"],
    ["twoStepTurnOff", "password"],
    ["twoStepRecoveryCodes", "password"],
  ] as const) {
    it(`${id} with a wrong password: updating, and one call`, async () => {
      const [operation, input] = CHANGES[id]!;
      for (const lost of [otherStop, bareReset]) {
        const target = standIn(operation, lost);
        const response = await post(target.env, ROUTES[id].path, { ...input, [field]: WRONG });
        expect([response.status, await codeOf(response)]).toEqual([503, "updating"]);
        expect(target.calls.get(operation)).toBe(1);
      }
    });
  }
});

describe("a stop while a message is sent (E01-REQ-07)", () => {
  for (const [id, operation, input] of [
    ["settingsEmailTest", "settingsEmailTest", { ...page, version: 2 }],
    ["invitationEmail", "emailInvitation", { ...page, secret: SECRET }],
  ] as const) {
    it(`${id}: not confirmed, and one call, whatever the stop's reason`, async () => {
      const ownStop = () => Object.assign(new Error(versionStopReason("0.0.0-another-release", RELEASE)), { durableObjectReset: true });
      for (const lost of [otherStop, bareReset, ownStop]) {
        const target = standIn(operation, lost);
        const response = await post(target.env, ROUTES[id].path, input);
        expect(response.status, await response.clone().text()).toBe(200);
        expect(await response.json()).toMatchObject({ outcome: "unconfirmed", recipient: null });
        expect(target.calls.get(operation)).toBe(1);
      }
    });
  }
});

describe("a read stopped (E01-REQ-06)", () => {
  it("once, then the answer; twice, then updating", async () => {
    let left = 1;
    const once = standIn("nothing", bareReset);
    const real = once.env.INSTALLATION as unknown as { get(): { fetch(input: string): Promise<Response> } };
    const target = {
      ...once.env,
      INSTALLATION: {
        idFromName: () => ({}),
        get: () => ({
          fetch: async (input: string) => {
            if (left > 0) {
              left -= 1;
              throw otherStop();
            }
            return input.endsWith("setupState") ? Response.json({ value: { state: "open" } }) : real.get().fetch(input);
          },
        }),
      },
    } as unknown as Env;
    expect((await get(target, ROUTES.setupState.path)).status).toBe(200);
    left = 2;
    const response = await get(target, ROUTES.setupState.path);
    expect([response.status, await codeOf(response), left]).toEqual([503, "updating", 0]);
  });
});
