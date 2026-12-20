import { ACCESS_TOKEN_PATTERN, ACCESS_TOKEN_PREFIX } from "../../shared/accessTokens";
import { bytesEqual } from "./password";
import { sha256Hex, toBase64Url } from "./session";

// A personal access token (story 1.19; CG-06, D-15): `ssat_` and 32 random bytes as base64url. The Worker
// makes it, answers it once and forgets it. Only its SHA-256 is stored and sent to the installation object.
// `isAccessTokenShaped` and `accessTokenHashesEqual` have no caller in the product until build 5, where the gate accepts a token.

const ACCESS_TOKEN_BYTES = 32;

export function newAccessToken(): string {
  return ACCESS_TOKEN_PREFIX + toBase64Url(crypto.getRandomValues(new Uint8Array(ACCESS_TOKEN_BYTES)));
}

/** True when a value has the form of a token. Says nothing of whether it is known. */
export function isAccessTokenShaped(value: string): boolean {
  return ACCESS_TOKEN_PATTERN.test(value);
}

/** The hash a token is stored as: the SHA-256 of the whole text, as 64 hex digits. */
export function accessTokenHash(token: string): Promise<string> {
  return sha256Hex(token);
}

/** Compares two stored hashes in constant time; unequal lengths are simply unequal. */
export function accessTokenHashesEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  return bytesEqual(encoder.encode(a), encoder.encode(b));
}
