import {
  APP_HEADER,
  APP_HEADER_VALUE,
  checkInput,
  getsSessionCookie,
  inputKeys,
  isGatedClass,
  isOriginChecked,
  PAGE_BINDING_FIELD,
  type RouteDeclaration,
} from "../../shared/routes";
import { OPERATION_ID_FIELD } from "../../shared/accessTokens";
import { servedRoutesForPath, type ServedRoute } from "../../shared/testRoutes";
import { prefixedCookies } from "../auth/session";
import type { Env } from "../env";
import { jsonResponse, refusalBodyResponse, refusalResponse } from "../http";
import { refusalBody } from "../../shared/refusal";
import { admitToken, classRefusal, gateFor, presentedToken } from "./gate";
import { HANDLERS, recordRouteUse, unusablePendingLines, type HandlerResult, type RequestContext } from "./handlers";
import { ACTIVITY_SEED_HANDLERS } from "./activitySeedHandler";
import { TEST_HANDLERS } from "./testHandlers";

// Answers every request under /api/v1/, /mcp and /.well-known/ through the route declarations:
// find the declaration, then its method (HEAD finds a GET's); the access gate's Worker half checks the class (story 1.8,
// D-2, D-7: a route without one, a reviewer-link and an update-secret route are refused here) and, on a
// gated route, whether the request is a session's or an access token's (story 1.19, D-6 to D-8). A token's is
// decided a first time by the installation object, before its body is read, then goes on without the origin
// rule, the use of a session and any cookie. For the others, check
// the origin rule where it applies (by the route's class, or a public route's own flag: D-4), check
// the input against its schema, and that a draft change has an operation identifier (story 1.19, D-13) and, for a
// session alone, names the account its page shows (story 2.1), record a counted use of the session (story 1.6, D-1), build the gate
// input for a gated route, run the handler, check the reply, append the cookies the handler set. In
// the test build the gate's test routes are found and handled as the others (D-6); in a production
// build they do not exist, so their paths answer not found.

const MAX_BODY_BYTES = 1024 * 1024;

export async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const candidates = servedRoutesForPath(url.pathname);
  if (candidates.length === 0) return refusalResponse("not_found");
  // HEAD is a GET without its body (SCRUM-286): it takes the GET declaration and all that follows, so it is checked,
  // admitted, counted and answered as that GET is, and the entry drops the body. Where no GET is, it is refused.
  const method = request.method === "HEAD" ? "GET" : request.method;
  const found = candidates.find((candidate) => candidate.method === method);
  if (!found) {
    const allow = candidates.flatMap((c) => (c.method === "GET" ? ["GET", "HEAD"] : [c.method]));
    return refusalResponse("method_not_allowed", { headers: { allow: allow.join(", ") } });
  }
  const unclassified = classRefusal(found);
  if (unclassified) return unclassified;
  // The class check passed, so the route declares one of the seven classes.
  const route = found as RouteDeclaration;

  // An access token's request (story 1.19): no handler and no reading of the body before the object admitted it.
  // A public route reads no token.
  const presented = isGatedClass(route.class) ? presentedToken(request) : null;
  const tokenHash = typeof presented === "string" ? await admitToken(env, request, route.id, presented) : presented;
  if (tokenHash instanceof Response) return tokenHash;

  // Before the body is read: another site's page cannot drive this request (standing rule 13). A page cannot make a
  // browser send a token by itself, so a token's request needs no such check.
  if (tokenHash === null && isOriginChecked(route) && !isFromAppOrigin(request, url)) return refusalResponse("origin_refused");

  const raw = await readInput(request, url, route);
  const input = raw.ok ? checkInput(route.input, raw.value) : null;
  if (!input || !input.ok) {
    const field = !raw.ok ? raw.field : input?.ok === false ? input.field : undefined;
    // The two sign-in steps also clear a pending sign-in cookie that names nothing usable (SCRUM-297).
    const cookies = route.id === "signIn" || route.id === "secondStep" ? await unusablePendingLines(env, requestContext(request, url, route)) : [];
    return refusalBodyResponse(refusalBody("invalid_input", { field }), {}, cookies);
  }
  // The one place that asks for the operation identifier (story 1.19, build 8; D-7 step 10) of every draft change,
  // a person's and an agent's (story 2.1); its age is judged later, by the objects. And for the page's account,
  // which a session's change names, for the gate to compare, and a token's does not.
  if (route.class === "draftChange") {
    const carries = (field: string) => (input.value as Record<string, unknown>)[field] !== undefined;
    if (!carries(OPERATION_ID_FIELD)) return refusalResponse("invalid_input", { field: OPERATION_ID_FIELD });
    if (carries(PAGE_BINDING_FIELD) !== (tokenHash === null)) return refusalResponse("invalid_input", { field: PAGE_BINDING_FIELD });
  }

  const handler = handlerFor(route.id);
  if (!handler) return refusalResponse("not_found");
  const context = requestContext(request, url, route, input.value, tokenHash);
  // A counted use (story 1.6, D-1): only a non-GET route that gets the session cookie and is
  // declared `countsAsUse: true`, after both checks passed and before the handler, so a request the
  // handler then refuses still counts. A failure is logged and the handler still runs. A token's request
  // uses no session.
  if (tokenHash === null && route.method !== "GET" && getsSessionCookie(route) && route.countsAsUse === true) {
    await recordRouteUse(env, context, route.id);
  }
  const result = await handler(input.value, env, context);
  // Each cookie the handler set or cleared is its own Set-Cookie header (A-9, E-14).
  const cookies = result.cookies ?? [];
  if (!result.ok) {
    // With the error's own text, as `request_failed` has it for an error that reaches the entry. The reply never has it.
    if (result.body.error.code === "may_have_been_saved") console.error(JSON.stringify({ event: "change_unanswered", route: route.id, error: result.cause }));
    return refusalBodyResponse(result.body, {}, cookies);
  }

  const reply = route.reply.safeParse(result.value);
  if (!reply.success) {
    console.error(JSON.stringify({ event: "reply_schema_mismatch", route: route.id }));
    return refusalResponse("internal_error");
  }
  return jsonResponse(reply.data, 200, {}, cookies);
}

type AnyHandler = (input: unknown, env: Env, context: RequestContext) => Promise<HandlerResult<unknown>>;

/**
 * The handler for a route id: a production one, or, in the test build only, a test route's, or, in an
 * acceptance build only, the seed route's (story 1.14, spec 6, D-17).
 */
function handlerFor(id: string): AnyHandler | undefined {
  if (Object.hasOwn(HANDLERS, id)) return HANDLERS[id as keyof typeof HANDLERS] as AnyHandler;
  if (TEST_HANDLERS && Object.hasOwn(TEST_HANDLERS, id)) return TEST_HANDLERS[id as keyof typeof TEST_HANDLERS] as AnyHandler;
  if (ACTIVITY_SEED_HANDLERS && Object.hasOwn(ACTIVITY_SEED_HANDLERS, id)) return ACTIVITY_SEED_HANDLERS[id as keyof typeof ACTIVITY_SEED_HANDLERS] as AnyHandler;
  return undefined;
}

/**
 * What a handler knows beyond its input. The `Cookie` header is parsed once, and only a route that
 * gets the session cookie (a gated class, or a public route flagged `readsSessionCookie`; story 1.8,
 * D-4) gets the session and marker cookies (V-12): every one whose name has the session prefix, for
 * the installation object to pick its own (A-18). A gated route also gets the gate input (story
 * 1.8, D-2), built here from those cookies and the checked input's declared fields, never by a
 * handler; every other route gets null. With `tokenHash`, an access token's request (story 1.19, D-6): no
 * cookies, and the hash in the gate input.
 * No other code reads that header but the gate's `presentedToken` (tests/cookie-header.test.mjs).
 */
export function requestContext(
  request: Request,
  url: URL,
  route: Pick<ServedRoute, "id" | "class" | "readsSessionCookie" | "projectField" | "bindsAccount">,
  input: unknown = {},
  tokenHash: string | null = null,
): RequestContext {
  const cookies = tokenHash === null && getsSessionCookie(route as Pick<RouteDeclaration, "class" | "readsSessionCookie">) ? prefixedCookies(request.headers.get("cookie")) : {};
  return { request, url, cookies, gate: gateFor(route, cookies, input, tokenHash) };
}

/**
 * True when a request comes from the app's own page: its `Origin` equals the origin of the
 * address it was sent to, and it carries the app's header. A browser sends `Origin` on every
 * cross-origin request and on same-origin POSTs, and another site cannot add the header without
 * a CORS preflight, which the server never grants.
 */
export function isFromAppOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && origin === url.origin && request.headers.get(APP_HEADER) === APP_HEADER_VALUE;
}

/**
 * A route's input: the query of a GET or DELETE route, else the JSON body. A query that names a parameter twice is
 * refused whatever the two values are, rather than read as the last of them (SCRUM-286); the refusal names it only
 * when the route declares it, so that no entered text is ever repeated.
 */
export async function readInput(
  request: Request,
  url: URL,
  route: Pick<RouteDeclaration, "method"> & Partial<Pick<RouteDeclaration, "input">>,
  maxBodyBytes: number = MAX_BODY_BYTES,
): Promise<{ ok: true; value: unknown } | { ok: false; field?: string }> {
  if (route.method === "GET" || route.method === "DELETE") {
    const seen = new Set<string>();
    for (const name of url.searchParams.keys()) {
      if (seen.has(name)) return { ok: false, field: route.input && inputKeys(route.input).includes(name) ? name : undefined };
      seen.add(name);
    }
    return { ok: true, value: Object.fromEntries(url.searchParams) };
  }
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) return { ok: false };
  const length = request.headers.get("content-length");
  let limit = maxBodyBytes;
  if (length !== null) {
    const declared = Number(length);
    if (length.trim() === "" || !Number.isFinite(declared) || declared < 0 || declared > maxBodyBytes) return { ok: false };
    limit = declared;
  }
  const text = await textWithin(request, limit);
  if (text === null) return { ok: false };
  // Decoding turns each byte that is not UTF-8 into three, so the text is measured too.
  if (new TextEncoder().encode(text).byteLength > maxBodyBytes) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/**
 * A request's body as text, decoded as `request.text()` decodes it, or null when more than `limit`
 * bytes arrive: reading stops at the chunk that passes the limit, and the rest is never pulled. A body
 * that fails while it is read, as when the client goes away, throws.
 */
async function textWithin(request: Request, limit: number): Promise<string | null> {
  if (request.body === null) return "";
  const reader = (request.body as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      // Not waited for: a source whose cancel never settles must not hold the reply.
      void reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
