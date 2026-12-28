import { ACCESS_TOKEN_PREFIX } from "../shared/accessTokens";
import { isServerPath } from "../shared/routes";
import { handleApi } from "./api/router";
import { serveAsset } from "./assets";
import type { Env } from "./env";
import { refusalResponse } from "./http";
import { httpsRedirect, withHsts } from "./httpsRedirect";

// The one server build (AD-1, AD-16). The same bundle runs on Cloudflare and, self-hosted, under
// workerd. Declared routes answer /api/v1/, /mcp and /.well-known/; everything else is the app.

export { Installation } from "./installation/Installation";
export { ProjectRoom } from "./project-room/ProjectRoom";

const REVIEWS_PREFIX = "/api/reviews";

function isUnknownServerPath(path: string): boolean {
  return path === "/api" || path.startsWith("/api/") || path.startsWith("/mcp/") || path === "/.well-known";
}

/** What may stand before a token in a text: white space, as JavaScript's `\s`, and `Bearer` in any letter case with white space. */
const BEFORE_TOKEN = /^\s*(?:bearer\s+)?/i;

/**
 * Whether a text starts as one of our tokens: at once, after white space, or after `Bearer`, as a pasted header would
 * (story 1.19, build 7). The prefix itself is exact.
 */
function isTokenLike(text: string): boolean {
  return text.replace(BEFORE_TOKEN, "").startsWith(ACCESS_TOKEN_PREFIX);
}

/**
 * Whether the query string of a server address, known or not, holds something like an access token (story 1.19,
 * D-12): a name or a value, decoded once, that starts as ours do (`isTokenLike`). The app's pages read no token and
 * are not checked.
 */
function hasTokenInQuery({ pathname, searchParams }: URL): boolean {
  if (!["/api", "/mcp", "/.well-known"].some((space) => pathname === space || pathname.startsWith(space + "/"))) return false;
  return [...searchParams].flat().some((text) => isTokenLike(text));
}

/**
 * The link pages' paths, which carry `Referrer-Policy: no-referrer` (standing rule 14): the
 * invitation page (story 1.4, D-2), the password reset page (story 1.11, D-7) and the administrator
 * recovery page (story 1.13, D-11).
 */
const LINK_PAGE_PATHS: ReadonlySet<string> = new Set(["/invite", "/invite/", "/reset", "/reset/", "/recover", "/recover/"]);

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const response = await answer(request, env);
  return request.method === "HEAD" ? withoutBody(response) : response;
}

/**
 * The same status and headers with no body, for every answer to HEAD, refusals too (SCRUM-286). No `content-length`
 * is added: the runtime would not have it right for a body it never sees.
 */
function withoutBody(response: Response): Response {
  // Nothing waits for the body, so a failure to let it go changes nothing.
  void response.body?.cancel().catch(() => undefined);
  return new Response(null, response);
}

async function answer(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  // An access token sent in the address, before anything else is asked or answered: addresses are kept in logs.
  if (hasTokenInQuery(url)) return withHsts(request, refusalResponse("token_in_address"));
  // Plain HTTP that reached Cloudflare: pages go to HTTPS (D-1), server addresses are refused
  // (D-8), before anything below.
  const redirect = httpsRedirect(request);
  if (redirect) return withLinkPagePolicy(path, redirect);
  // Every answer to a request Cloudflare marks as HTTPS carries HSTS (D-8).
  return withLinkPagePolicy(path, withHsts(request, await route(request, env)));
}

/**
 * Adds `Referrer-Policy: no-referrer` to every response for the link pages' paths, by path,
 * whichever asset branch answered and on both hosts (D-2, D-12 as amended): Cloudflare's assets
 * service answers `index.html` directly, a disk service only after a 404. No other page changes.
 */
function withLinkPagePolicy(path: string, response: Response): Response {
  // A WebSocket upgrade cannot be copied (as in withHsts).
  if (!LINK_PAGE_PATHS.has(path) || response.status === 101) return response;
  const headers = new Headers(response.headers);
  headers.set("referrer-policy", "no-referrer");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function route(request: Request, env: Env): Promise<Response> {
  const path = new URL(request.url).pathname;
  try {
    // Review links stay in the local Vite development server for now (decision 2026-11-19).
    if (path === REVIEWS_PREFIX || path.startsWith(REVIEWS_PREFIX + "/")) return refusalResponse("not_available");
    if (isServerPath(path)) return await handleApi(request, env);
    // Never turn an unknown server address into the app's page.
    if (isUnknownServerPath(path)) return refusalResponse("not_found");
    return await serveAsset(request, env);
  } catch (error) {
    console.error(
      JSON.stringify({ event: "request_failed", path, error: error instanceof Error ? error.message : "unknown" }),
    );
    return refusalResponse("internal_error");
  }
}

export default {
  fetch: (request, env) => handleRequest(request, env),
} satisfies ExportedHandler<Env>;
