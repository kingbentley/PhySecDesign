import { pendingCookieName, randomHex } from "../server/auth/session";
import { stepAt, totpAt } from "../server/auth/totp";
import type { ObjectCallResult } from "../server/objects/call";
import { ACCOUNT_CHECK_ROUTE_OF_PURPOSE } from "../server/installation/twoStepStore";
import { base32Decode } from "../shared/twoStep";
import { gateInputFor, operationIdAt } from "./signin-helpers";

// Fixture inputs for the two-step operations (story 1.5, spec 2), shared by the three sweeps that
// run every registered operation of the installation object (setup, sign-in and invitation stores'
// pinned lists, and the two-step tables' own sweep). Each fixture prepares what its operation needs
// through the object's own operations on the live clock. The order is required: a sweep must run
// them in TWO_STEP_OPERATIONS order (twoStepState, accountCheck, startTwoStep, confirmTwoStep,
// renewRecoveryCodes, secondStep, turnOffTwoStep), after the operations that make the session and before
// endSession, because each fixture builds on the state the earlier ones left. A fixture whose
// preparation is refused still answers a well-formed input, which its operation then refuses, so
// a sweep must check each operation's result, or a refused operation passes unseen; the secondStep
// fixture's reset (off, start, confirm) instead throws when any of it is refused. Codes are
// computed at run time from the secret the start answered; nothing is written to a file.

export const TWO_STEP_OPERATIONS = [
  "twoStepState",
  "accountCheck",
  "startTwoStep",
  "confirmTwoStep",
  "renewRecoveryCodes",
  "secondStep",
  "turnOffTwoStep",
] as const;
export type TwoStepOperation = (typeof TWO_STEP_OPERATIONS)[number];

type Call = (operation: string, input: unknown) => Promise<ObjectCallResult<unknown>>;

const NO_TICKET = "0".repeat(64);

/** A new deployment key for one test: 32 random bytes, base64url without padding. */
export function newDeploymentKey(): string {
  let binary = "";
  for (const byte of crypto.getRandomValues(new Uint8Array(32))) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Fixture inputs for the access-token operations (story 1.19, builds 3, 4b, 5 and 8), for the same sweeps, run while agent
 * access is on and the account is an administrator. Each makes what its operation needs first, and throws when that
 * is refused, so each operation succeeds.
 */
export function accessTokenFixtures(call: Call, cookies: () => Record<string, string>, accountId: () => string) {
  const gate = (route: string) => gateInputFor(route, cookies(), { account: accountId() });
  const required = async (operation: string, input: unknown) => {
    const result = await call(operation, input);
    if (!result.ok) throw new Error(`access token fixture: ${operation} refused ${result.body.error.code}`);
    return result.value;
  };
  const completion = async () => {
    const checked = await required("accountCheck", { gate: gate("accessTokenCreate"), address: "unknown", purpose: "create_access_token", expiresInDays: 1 });
    const { ticket } = checked as { ticket: string };
    return { gate: gate("accessTokenCreate"), ticket, outcome: "success", hash: randomHex(32), name: "Sweep", kind: "read", projects: "all", expiresInDays: 1 };
  };
  const madeToken = async () => ((await required("createAccessToken", await completion())) as { entry: { id: string } }).entry.id;
  return {
    accessTokens: async () => ({ gate: gateInputFor("accessTokens", cookies()) }),
    createAccessToken: completion,
    admitToken: async () => {
      const made = await completion();
      await required("createAccessToken", made);
      return { token: made.hash, route: "projects", address: "unknown" };
    },
    revokeAccessToken: async () => {
      const tokenId = await madeToken();
      return { gate: gate("accessTokenRevoke"), tokenId };
    },
    revokeAccountToken: async () => {
      const tokenId = await madeToken();
      return { gate: gate("accountTokenRevoke"), userId: accountId(), tokenId };
    },
    // The draft-change test route's operation, as a session asks it, on a project of its own.
    testChange: async () => {
      const { id } = (await required("createProject", { gate: gate("projectCreate"), name: "Change fixture", scopeName: "Initial design" })) as { id: string };
      return { gate: gateInputFor("testProjectChange", cookies(), { project: id, account: accountId() }), input: { projectId: id, accountId: accountId(), operationId: operationIdAt() } };
    },
  };
}

export function twoStepFixtures(
  call: Call,
  cookies: () => Record<string, string>,
  deploymentKey: string,
  accountId: () => string,
): Record<TwoStepOperation, () => Promise<unknown>> {
  // The routes that change something are bound to the page's account (SCRUM-298).
  const bound = (route: string) => gateInputFor(route, cookies(), { account: accountId() });
  let secret: Uint8Array | null = null;
  const ticketFor = async (purpose: "turn_on" | "turn_off" | "fresh_codes") => {
    // Story 1.8 (spec 5): the gate input of the purpose's route.
    const result = await call("accountCheck", { gate: bound(ACCOUNT_CHECK_ROUTE_OF_PURPOSE[purpose]), address: "unknown", purpose, deploymentKey });
    return result.ok ? (result.value as { ticket: string }).ticket : NO_TICKET;
  };
  return {
    twoStepState: async () => ({ gate: gateInputFor("twoStepState", cookies()), deploymentKey }),
    accountCheck: async () => ({ gate: bound("twoStepStart"), address: "unknown", purpose: "turn_on", deploymentKey }),
    startTwoStep: async () => ({ gate: bound("twoStepStart"), ticket: await ticketFor("turn_on"), outcome: "success", deploymentKey }),
    confirmTwoStep: async () => {
      const started = await call("startTwoStep", { gate: bound("twoStepStart"), ticket: await ticketFor("turn_on"), outcome: "success", deploymentKey });
      if (!started.ok) return { gate: bound("twoStepConfirm"), setupId: "0".repeat(32), code: "000000", deploymentKey };
      const value = started.value as { setupId: string; secret: string };
      secret = base32Decode(value.secret);
      return { gate: bound("twoStepConfirm"), setupId: value.setupId, code: await totpAt(secret!, stepAt(Date.now())), deploymentKey };
    },
    renewRecoveryCodes: async () => {
      const ticket = await ticketFor("fresh_codes");
      // A step later than the one the confirm accepted (D-6), still within the window.
      const code = secret ? await totpAt(secret, stepAt(Date.now()) + 1) : "000000";
      return { gate: bound("twoStepRecoveryCodes"), ticket, outcome: "success", code, deploymentKey };
    },
    secondStep: async () => {
      // A code later than the last accepted step must be in the window, and renewRecoveryCodes has
      // just taken the next step's: turn two-step verification off and on again so the last
      // accepted step is the current one. Each reset operation must succeed, and the new secret is
      // used only once its confirm has, so a failed reset fails the sweep here instead of leaving
      // the old secret to make a measured second step pass.
      const required = async (operation: string, input: unknown) => {
        const result = await call(operation, input);
        if (!result.ok) throw new Error(`secondStep fixture: ${operation} refused ${result.body.error.code}`);
        return result.value;
      };
      const state = (await required("twoStepState", { gate: gateInputFor("twoStepState", cookies()), deploymentKey })) as { email: string };
      await required("turnOffTwoStep", { gate: bound("twoStepTurnOff"), ticket: await ticketFor("turn_off"), outcome: "success" });
      const started = (await required("startTwoStep", { gate: bound("twoStepStart"), ticket: await ticketFor("turn_on"), outcome: "success", deploymentKey })) as {
        setupId: string;
        secret: string;
      };
      const fresh = base32Decode(started.secret)!;
      await required("confirmTwoStep", { gate: bound("twoStepConfirm"), setupId: started.setupId, code: await totpAt(fresh, stepAt(Date.now())), deploymentKey });
      secret = fresh;
      // The password step with no session cookie, so the sweep's own session is not ended by the second step.
      const email = state.email;
      const attempt = await call("signInAttempt", { email, address: "unknown", cookies: {} });
      const completed = attempt.ok ? await call("completeSignIn", { ticket: (attempt.value as { ticket: string }).ticket, outcome: "success" }) : null;
      const pending = completed?.ok ? (completed.value as { kind?: string; identifier: string; pendingToken?: string }) : null;
      const pendingCookies = pending?.kind === "pending" ? { [pendingCookieName(pending.identifier)]: pending.pendingToken! } : {};
      const code = secret ? await totpAt(secret, stepAt(Date.now()) + 1) : "000000";
      return { cookies: pendingCookies, address: "unknown", method: "code", code, deploymentKey };
    },
    turnOffTwoStep: async () => ({ gate: bound("twoStepTurnOff"), ticket: await ticketFor("turn_off"), outcome: "success" }),
  };
}
