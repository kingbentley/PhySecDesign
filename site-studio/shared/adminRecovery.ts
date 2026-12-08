import { z } from "zod";
import { emailField } from "./setup";

// The administrator recovery code (story 1.13), written once for the Worker and the tests (standing
// rule 6). "Administrator recovery code" is never shortened to "recovery code", which names a
// person's two-step recovery codes (D-10).
//
// The recovery command (`npm run recover:cloudflare`, the only thing that issues a code; D-12)
// puts the Worker secret ADMIN_RECOVERY holding one JSON object and nothing else (D-3):
// `{ "v": 1, "email": <normalised email>, "codeHash": <SHA-256 of the normalised code, 64 lower-case
// hex>, "expiresAt": <UTC milliseconds> }`. The Worker reads it on each request and parses it here; a
// missing, empty or unparseable value, an unknown key or another `v` is "not issued" (D-8). The code
// itself is never in the secret. The installation object never reads `env`: it receives the hash,
// the email and the expiry in each operation's input (CA-51).
//
// Clock (D-3): the expiry was set by the operator's clock, one hour after the issue instant (CA-30).
// The installation object refuses as issued on a wrong clock a secret whose expiry is more than
// ADMIN_RECOVERY_TTL_MS + ADMIN_RECOVERY_CLOCK_TOLERANCE_MS (70 minutes) after its own time, and a
// code already expired when it first sees it.

/** A code works for one hour from its issue instant (CA-30). */
export const ADMIN_RECOVERY_TTL_MS = 3_600_000;
/** How far the operator's clock may run ahead of the server's before a code is refused (D-3). */
export const ADMIN_RECOVERY_CLOCK_TOLERANCE_MS = 600_000;

/** The code's hash: SHA-256, 64 lower-case hex. The secret's `codeHash` and every operation's `fingerprint`. */
export const adminRecoveryCodeHashField = z.string().regex(/^[0-9a-f]{64}$/);
/** The expiry, UTC milliseconds: a safe positive integer. The secret's and every operation's `expiresAt`. */
export const adminRecoveryExpiresAtField = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

/** The secret's whole content (D-3): exactly these four keys, unknown keys refused. */
export const adminRecoverySecret = z
  .object({
    v: z.literal(1),
    email: emailField,
    codeHash: adminRecoveryCodeHashField,
    expiresAt: adminRecoveryExpiresAtField,
  })
  .strict();

export type AdminRecoverySecret = z.output<typeof adminRecoverySecret>;

/**
 * The ADMIN_RECOVERY secret's value parsed, or null when it is absent, empty, not JSON or not exactly
 * the schema above. Never throws, and never repeats the text it was given.
 */
export function parseAdminRecoverySecret(text: unknown): AdminRecoverySecret | null {
  if (typeof text !== "string" || text === "") return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = adminRecoverySecret.safeParse(value);
  return parsed.success ? parsed.data : null;
}
