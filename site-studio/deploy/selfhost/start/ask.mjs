// Reads from the runtime over its Unix socket (story 2.21).
import { request } from "node:http";
import { parseSetupState } from "../../setup-code.mjs";

const REPLY_MAX = 64 * 1024;

/**
 * One GET of `path` on the socket. Answers `{ status, body }` with the parsed JSON body (null when it is not
 * JSON), or null when there is no whole reply within `timeoutMs`. Never throws.
 */
export function getOverSocket(socketPath, path, host, timeoutMs = 5000) {
  return new Promise((resolve) => {
    try {
      const sent = request({ socketPath, path, headers: { host, accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) }, (response) => {
        const chunks = [];
        let size = 0;
        response.on("data", (chunk) => {
          size += chunk.length;
          if (size > REPLY_MAX) sent.destroy();
          else chunks.push(chunk);
        });
        response.on("error", () => resolve(null));
        response.on("end", () => {
          let body = null;
          try {
            body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          } catch {
            // Not JSON.
          }
          resolve({ status: response.statusCode, body });
        });
      });
      sent.on("error", () => resolve(null));
      sent.on("close", () => resolve(null));
      sent.end();
    } catch {
      resolve(null);
    }
  });
}

/** The set-up state, `"open"` or `"closed"`; null for every other answer, a refusal and no answer included. */
export async function askSetupState(socketPath, path, host, timeoutMs) {
  const reply = await getOverSocket(socketPath, path, host, timeoutMs);
  return reply?.status === 200 ? parseSetupState(reply.body) : null;
}
