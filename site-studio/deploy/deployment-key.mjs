// The form of a deployment key (story 1.5), checked before one is given to a server: by the Cloudflare deploy
// command and by the self-hosted start. The server reads it the same way (server/auth/deploymentKey.ts).

export const DEPLOYMENT_KEY_BYTES = 32;
const DEPLOYMENT_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/**
 * Whether a supplied value is a deployment key: 43 base64url characters that decode to 32 bytes
 * and encode back to the same text (as the server's `parseDeploymentKey` checks).
 */
export function isDeploymentKey(value) {
  if (typeof value !== "string" || !DEPLOYMENT_KEY_PATTERN.test(value)) return false;
  const bytes = Buffer.from(value, "base64url");
  return bytes.length === DEPLOYMENT_KEY_BYTES && bytes.toString("base64url") === value;
}
