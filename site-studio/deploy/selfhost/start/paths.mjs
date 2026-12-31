// Where things are inside the application's image (deploy/selfhost/Dockerfile).
import path from "node:path";
import { fileURLToPath } from "node:url";

/** /app in the image: this file is deploy/selfhost/start/paths.mjs under it. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

export const PATHS = Object.freeze({
  workerd: path.join(ROOT, "bin", "workerd"),
  config: path.join(ROOT, "deploy", "selfhost", "config.capnp"),
  bundle: path.join(ROOT, "dist", "worker", "index.js"),
  app: path.join(ROOT, "dist", "client"),
  /** The records volume. */
  records: "/var/lib/site-studio",
  /** The socket volume, which the web server shares. */
  socketFolder: "/run/site-studio",
  socket: "/run/site-studio/app.sock",
  /** What is mounted where. */
  mountinfo: "/proc/self/mountinfo",
  /** There while the start has decided about the code and serves; in memory (/tmp). */
  decided: "/tmp/site-studio-decided",
});
