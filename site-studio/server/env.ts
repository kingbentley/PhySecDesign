import type { Installation } from "./installation/Installation";
import type { ProjectRoom } from "./project-room/ProjectRoom";

/**
 * The bindings the Worker receives on both hosts. Routes never use them directly for storage:
 * storage goes through the project room, the installation object or the file store (AD-16).
 */
export interface Env {
  /** The app's built files: Cloudflare's assets on Cloudflare, a disk service self-hosted. */
  ASSETS: Fetcher;
  PROJECT_ROOM: DurableObjectNamespace<ProjectRoom>;
  INSTALLATION: DurableObjectNamespace<Installation>;
  /**
   * The set-up code (story 1.2): a Worker secret set by the Cloudflare deploy command while no user
   * exists. Absent self-hosted until story 2.21, so set-up is refused there. Never logged.
   */
  SETUP_CODE?: string;
  /**
   * The deployment key (story 1.5, D-14): 32 random bytes, base64url, a Worker secret the
   * Cloudflare deploy command creates once and never replaces. Self-hosted it comes from the
   * environment variable of the same name until story 2.23; an unset `fromEnvironment` binding is
   * `null`. Anything that does not parse, `""` and `null` included, counts as no key (finding 30).
   * Read by the Worker only, which passes it in the input of each installation-object operation
   * that needs it (D-22); the object never reads it from its `env`. Never logged.
   */
  DEPLOYMENT_KEY?: string | null;
  /**
   * The administrator recovery code's secret (story 1.13, D-3): JSON `{ v, email, codeHash,
   * expiresAt }` put by the recovery command (`npm run recover:cloudflare`), the only thing that
   * issues one (D-12). It holds the code's hash, never the code. Absent self-hosted until story
   * 2.23, and absent until the command first runs, so every recovery request answers
   * `admin_recovery_not_issued` there. Read by the Worker only (the recovery routes' handlers),
   * which passes the hash, the email and the expiry in each installation-object operation's input;
   * the object never reads it from its `env`. Never logged.
   */
  ADMIN_RECOVERY?: string;
}

/** The installation object always has this name (AD-2). */
export const INSTALLATION_NAME = "installation";
