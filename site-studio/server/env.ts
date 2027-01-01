import { HOST_KINDS, type HostKind } from "../shared/settings";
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
   * The set-up code (story 1.2). On Cloudflare a Worker secret set by the deploy command while no user
   * exists. Self-hosted, the environment variable of the same name, which the image's start gives the runtime
   * while no user exists (story 2.21); `null` when unset, which refuses set-up. Never logged.
   */
  SETUP_CODE?: string | null;
  /**
   * The deployment key (story 1.5, D-14): 32 random bytes, base64url, a Worker secret the
   * Cloudflare deploy command creates once and never replaces. Self-hosted it comes from the
   * environment variable of the same name until story 2.23; an unset `fromEnvironment` binding is
   * `null`. Anything that does not parse, `""` and `null` included, counts as no key (finding 30).
   * Read by the Worker, which passes it in the input of each installation-object operation that
   * needs it (D-22), and by the installation object's email job alone, which has no request to bring
   * it (story 1.17, D-4); nothing else in the object reads it from its `env`. Never logged.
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
  /**
   * Tests only (story 1.17, D-18): the address of a stand-in email service on this machine, which takes
   * the place of both services' host. `emailStandIn` says what is accepted. No host configuration and no
   * deploy script names it (`tests/outgoing-requests.test.mjs`). Read by the installation object.
   */
  EMAIL_STAND_IN?: string | null;
  /**
   * The kind of host (story 1.18, D-15): a plain word, not a secret, fixed in each host's configuration.
   * Read by the settings read's handler alone, through `hostKind`. Only texts depend on it: no rule, limit
   * or stored value does.
   */
  HOST_KIND?: string | null;
  /**
   * The self-hosted list of trusted proxies (story 1.19, D-11): addresses, ranges and the word `unix` (a Unix
   * socket's peer, story 2.21), separated by commas; the delivered `config.capnp` names `unix` alone. That it is there at all, also empty or `null`, is what says "self-hosted" where the
   * client's address is found, so the Cloudflare configuration never names it. Not a secret, but never
   * logged. Read by `clientAddress` (server/api/clientAddress.ts) alone.
   */
  TRUSTED_PROXIES?: string | null;
}

/** The host's kind, or null when the configuration gives none of the words (D-15). */
export function hostKind(env: Env): HostKind | null {
  return HOST_KINDS.find((known) => known === env.HOST_KIND) ?? null;
}

/**
 * The stand-in's address when the value is one (D-18): `http://` on `127.0.0.1` or `[::1]` with a port, and
 * nothing after it. Null for anything else.
 */
export function emailStandIn(value: string): string | null {
  const port = /^http:\/\/(?:127\.0\.0\.1|\[::1\]):(\d{1,5})$/.exec(value)?.[1];
  return port !== undefined && Number(port) >= 1 && Number(port) <= 65_535 ? value : null;
}

/** The installation object always has this name (AD-2). */
export const INSTALLATION_NAME = "installation";
