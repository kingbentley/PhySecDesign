// The container's health (story 2.21, E21-REQ-16): healthy only while the installation answers and the start
// has decided about the set-up code. Exit 0 healthy, 1 not.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getOverSocket } from "./start/ask.mjs";
import { PATHS } from "./start/paths.mjs";

export async function healthy({ decided, ask }) {
  if (!decided()) return false;
  const reply = await ask();
  return reply?.status === 200 && typeof reply.body?.release === "string" && typeof reply.body?.installation === "object" && reply.body.installation !== null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ok = await healthy({
    decided: () => existsSync(PATHS.decided),
    ask: () => getOverSocket(PATHS.socket, "/api/v1/status", process.env.SITE_HOST?.toLowerCase() || "localhost", 5000),
  });
  process.exit(ok ? 0 : 1);
}
