// The set-up code and the reply of the set-up state route (story 1.2): used by the Cloudflare deploy command
// (scripts/deploy-cloudflare.mjs) and by the self-hosted start (selfhost/start.mjs), so that a code is made and
// the state is read the same way on both hosts. It is in the image: it imports Node's own modules alone.
import { randomBytes } from "node:crypto";

/** 32 symbols with no 0/O or 1/I look-alikes; 32 divides 256, so `byte & 31` has no bias. */
export const SETUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** 24 symbols of 5 bits each: 120 bits, above the 20 characters CA-01 requires. */
export const SETUP_CODE_LENGTH = 24;
export const SETUP_STATE_PATH = "/api/v1/setup/state";

/** A set-up code from a cryptographic random source. */
export function generateSetupCode(random = randomBytes) {
  const bytes = random(SETUP_CODE_LENGTH);
  let code = "";
  for (const byte of bytes) code += SETUP_CODE_ALPHABET[byte & 31];
  return code;
}

/** The state from a set-up state reply, or null unless the reply is exactly `{ state: "open" | "closed" }`. */
export function parseSetupState(body) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== "state") return null;
  return body.state === "open" || body.state === "closed" ? body.state : null;
}
