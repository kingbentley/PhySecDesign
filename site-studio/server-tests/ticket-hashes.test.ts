import { describe, expect, it } from "vitest";
import { toBase64 } from "../server/auth/password";
import { randomHex, sessionCookieName, sha256Hex } from "../server/auth/session";
import { INSTALLATION_NAME } from "../server/env";
import { ADMIN_RECOVERY_USED_TABLE } from "../server/installation/adminRecoveryStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { TICKETS_TABLE } from "../server/installation/signInStore";
import { ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE, ACCOUNT_CHECK_TICKETS_TABLE, ACCOUNT_PASSWORD_TICKETS_TABLE } from "../server/installation/twoStepStore";
import { callObject } from "../server/objects/call";
import { gateAdministrator, gateInputFor, installationFor, type GateBrowser, type Installed } from "./signin-helpers";
import { everything, query, setAgentAccess } from "./token-helpers";

// One-time tickets are stored as their SHA-256 (SCRUM-279). Each kind of ticket is issued and completed
// through the installation object's own operations, as the Worker calls them. The value a caller gets is
// in no table; it works once; and a wrong, expired, used or other purpose's ticket is refused, as is the
// stored hash presented as a ticket. No assertion prints a ticket or a hash: values are compared as booleans.

const SETUP_TICKETS_TABLE = "setup_tickets";
const ADDRESS = "unknown";

/** A hash as the Worker makes it, with random salt and value: nothing here is a password's. */
function newHash() {
  const random = (count: number) => toBase64(crypto.getRandomValues(new Uint8Array(count)));
  return { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: random(16), hash: random(32) };
}

const call = (installed: Installed, operation: string, input: unknown) =>
  callObject<Record<string, unknown>>(installed.env.INSTALLATION, installed.env.INSTALLATION.idFromName(INSTALLATION_NAME), operation, input);

async function issued(installed: Installed, operation: string, input: unknown): Promise<string> {
  const result = await call(installed, operation, input);
  if (!result.ok) throw new Error(`${operation} refused ${result.body.error.code}`);
  return result.value.ticket as string;
}

/** The refusal's code, or "done". */
async function outcome(installed: Installed, operation: string, input: unknown): Promise<string> {
  const result = await call(installed, operation, input);
  return result.ok ? "done" : result.body.error.code;
}

interface Kind {
  installed: Installed;
  table: string;
  /** What a missing, used, expired or other purpose's ticket answers. */
  refused: string;
  issue(): Promise<string>;
  /** A live ticket of another purpose on the same installation. */
  issueOther(): Promise<string>;
  complete(ticket: string): Promise<string>;
  /** Undoes what else a completion closes, so that only the used ticket can refuse the next one. */
  reopen?(): Promise<unknown>;
}

/** A live ticket under another code's fingerprint, stored as the build stores one. */
async function underAnotherCode(installed: Installed): Promise<string> {
  const ticket = randomHex(32);
  await query(installed, `INSERT INTO ${SETUP_TICKETS_TABLE} (ticket, fingerprint, expires_at) VALUES (?, ?, ?)`, await sha256Hex(ticket), randomHex(32), Date.now() + 60_000);
  return ticket;
}

const passwordCheck = (who: GateBrowser) => ({ gate: gateInputFor("accountPassword", who.cookies, { account: who.accountId }), address: ADDRESS, purpose: "change_password" });
const setUpCheck = (who: GateBrowser) => ({ gate: gateInputFor("twoStepStart", who.cookies, { account: who.accountId }), address: ADDRESS, purpose: "turn_on", deploymentKey: who.installed.env.DEPLOYMENT_KEY });

const KINDS: Record<string, (test: string) => Promise<Kind>> = {
  "set-up": async (test) => {
    const installed = installationFor(`ticket-hashes:set-up:${test}`);
    const fingerprint = randomHex(32);
    return {
      installed,
      table: SETUP_TICKETS_TABLE,
      refused: "setup_code_wrong",
      issue: () => issued(installed, "setupAttempt", { address: ADDRESS, fingerprint }),
      issueOther: () => underAnotherCode(installed),
      complete: (ticket) =>
        outcome(installed, "createFirstAdministrator", {
          fingerprint,
          ticket,
          installationName: "Acme Security",
          publicAddress: "https://survey.acme.test",
          name: "Dana Admin",
          email: "dana@acme.test",
          passwordHash: newHash(),
        }),
      reopen: async () => {
        await query(installed, `DELETE FROM ${USERS_TABLE}`);
        await query(installed, `DELETE FROM ${SETTINGS_TABLE}`);
      },
    };
  },
  "administrator recovery": async (test) => {
    const { installed, email } = await gateAdministrator(`ticket-hashes:recovery:${test}`);
    await query(installed, `INSERT OR IGNORE INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, 'Acme Security', 'https://survey.acme.test', '2026-12-25T00:00:00.000Z')`);
    const code = { fingerprint: randomHex(32), email, expiresAt: Date.now() + 30 * 60_000 };
    return {
      installed,
      table: SETUP_TICKETS_TABLE,
      refused: "admin_recovery_code_wrong",
      issue: () => issued(installed, "adminRecoveryAttempt", { ...code, address: ADDRESS, matched: true }),
      issueOther: () => underAnotherCode(installed),
      complete: (ticket) => outcome(installed, "adminRecoveryUse", { ...code, ticket, passwordHash: newHash() }),
      reopen: () => query(installed, `DELETE FROM ${ADMIN_RECOVERY_USED_TABLE}`),
    };
  },
  "sign-in": async (test) => {
    const who = await gateAdministrator(`ticket-hashes:sign-in:${test}`);
    const { installed, email } = who;
    return {
      installed,
      table: TICKETS_TABLE,
      refused: "signin_failed",
      issue: () => issued(installed, "signInAttempt", { email, address: ADDRESS, cookies: {} }),
      issueOther: () => issued(installed, "accountCheck", passwordCheck(who)),
      complete: (ticket) => outcome(installed, "completeSignIn", { ticket, outcome: "success" }),
    };
  },
  "two-step set-up's password check": async (test) => {
    const who = await gateAdministrator(`ticket-hashes:two-step:${test}`);
    const { installed, cookies } = who;
    return {
      installed,
      table: ACCOUNT_CHECK_TICKETS_TABLE,
      refused: "two_step_password_wrong",
      issue: () => issued(installed, "accountCheck", setUpCheck(who)),
      issueOther: () => issued(installed, "accountCheck", passwordCheck(who)),
      complete: (ticket) => outcome(installed, "startTwoStep", { gate: gateInputFor("twoStepStart", cookies, { account: who.accountId }), ticket, outcome: "success", deploymentKey: installed.env.DEPLOYMENT_KEY }),
    };
  },
  "password change": async (test) => {
    const who = await gateAdministrator(`ticket-hashes:password:${test}`);
    const { installed, accountId, email } = who;
    return {
      installed,
      table: ACCOUNT_PASSWORD_TICKETS_TABLE,
      refused: "account_password_wrong",
      issue: () => issued(installed, "accountCheck", passwordCheck(who)),
      issueOther: () => issued(installed, "accountCheck", setUpCheck(who)),
      complete: async (ticket) => {
        const gate = gateInputFor("accountPassword", who.cookies, { account: accountId });
        const result = await call(installed, "changePassword", { gate, ticket, outcome: "success", email, newPasswordHash: newHash() });
        if (!result.ok) return result.body.error.code;
        // The change gives the session a new token; the next request presents it.
        who.cookies = { [sessionCookieName(result.value.identifier as string)]: result.value.sessionToken as string };
        return "done";
      },
    };
  },
  "new access token": async (test) => {
    const who = await gateAdministrator(`ticket-hashes:access-token:${test}`);
    const { installed, accountId } = who;
    await setAgentAccess(installed, true);
    const gate = gateInputFor("accessTokenCreate", who.cookies, { account: accountId });
    return {
      installed,
      table: ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE,
      refused: "account_password_wrong",
      issue: () => issued(installed, "accountCheck", { gate, address: ADDRESS, purpose: "create_access_token", expiresInDays: 1 }),
      issueOther: () => issued(installed, "accountCheck", passwordCheck(who)),
      complete: (ticket) => outcome(installed, "createAccessToken", { gate, ticket, outcome: "success", hash: randomHex(32), name: "Agent", kind: "read", projects: "all", expiresInDays: 1 }),
    };
  },
};

const storedTickets = async ({ installed, table }: Kind) => (await query<{ ticket: string }>(installed, `SELECT ticket FROM ${table}`)).map((row) => row.ticket);

describe("one-time tickets are stored as hashes (SCRUM-279)", { timeout: 60_000 }, () => {
  it.each(Object.keys(KINDS))("%s: no table holds the value, only its SHA-256; the stored hash is no ticket; the value works once", async (name) => {
    const kind = await KINDS[name]!("once");
    const ticket = await kind.issue();
    expect(/^[0-9a-f]{64}$/.test(ticket), "the caller's value is 32 bytes in hex, as before").toBe(true);
    const hash = await sha256Hex(ticket);
    const stored = await storedTickets(kind);
    expect(stored.length).toBe(1);
    expect(stored[0] === hash, "the stored value is the ticket's SHA-256").toBe(true);
    expect((await everything(kind.installed)).includes(ticket), "a table holds the ticket").toBe(false);

    expect(await kind.complete(hash), "the stored hash, presented as a ticket").toBe(kind.refused);
    expect(await kind.complete(randomHex(32)), "a wrong ticket").toBe(kind.refused);
    expect(await kind.complete(ticket), "the ticket").toBe("done");
    expect((await storedTickets(kind)).includes(hash), "the row is left").toBe(false);
    await kind.reopen?.();
    expect(await kind.complete(ticket), "the ticket again").toBe(kind.refused);
  });

  it.each(Object.keys(KINDS))("%s: an expired ticket, another purpose's and one an earlier build stored raw are refused", async (name) => {
    const kind = await KINDS[name]!("refused");
    // Issued first: set-up's and recovery's first attempt makes their code the current one.
    const expired = await kind.issue();
    expect(await kind.complete(await kind.issueOther()), "another purpose's ticket").toBe(kind.refused);

    // Its expiry is moved in the row found by the hash, so the update shows the row is there.
    const moved = await query(kind.installed, `UPDATE ${kind.table} SET expires_at = ? WHERE ticket = ? RETURNING expires_at`, Date.now() - 1, await sha256Hex(expired));
    expect(moved.length).toBe(1);
    expect(await kind.complete(expired), "an expired ticket").toBe(kind.refused);

    const raw = await kind.issue();
    const kept = await query(kind.installed, `UPDATE ${kind.table} SET ticket = ? WHERE ticket = ? RETURNING expires_at`, raw, await sha256Hex(raw));
    expect(kept.length).toBe(1);
    expect(await kind.complete(raw), "a ticket stored raw").toBe(kind.refused);
    // Nothing else is lost: a ticket issued now works beside it.
    expect(await kind.complete(await kind.issue()), "a new ticket").toBe("done");
  });
});
