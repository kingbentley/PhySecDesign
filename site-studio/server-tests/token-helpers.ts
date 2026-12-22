import { runInDurableObject } from "cloudflare:test";
import { expect } from "vitest";
import { isRefusalCode, REFUSALS } from "../shared/refusal";
import { APP_HEADER, APP_HEADER_VALUE } from "../shared/routes";
import { accessTokenHash, newAccessToken } from "../server/auth/accessToken";
import { handleRequest } from "../server/index";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import { ACCESS_TOKEN_PROJECTS_TABLE, ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { ORIGIN, type GateBrowser, type Installed } from "./signin-helpers";

// What the tests of requests with an access token share (story 1.19, builds 5, 6 and 8). Tokens are made here and
// written straight to their table. Nothing here prints a token, a hash or a reply that may hold one.

export const DAY = 24 * 60 * 60 * 1000;

export interface Token {
  id: string;
  token: string;
  hash: string;
  name: string;
}
export interface Seed {
  kind?: "read" | "draft";
  /** The chosen projects; every project without it. */
  projects?: string[];
  expiresAt?: number;
  name?: string;
}

export const query = <T extends Record<string, SqlStorageValue>>(installed: Installed, statement: string, ...bindings: SqlStorageValue[]): Promise<T[]> =>
  runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<T>(statement, ...bindings).toArray());

export const setAgentAccess = (installed: Installed, enabled: boolean) =>
  query(
    installed,
    `INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (1, 2, ?, 365) ON CONFLICT (id) DO UPDATE SET enabled = excluded.enabled`,
    enabled ? 1 : 0,
  );

/** Writes a new token of `who` straight to the table. */
export async function tokenOf(who: GateBrowser, { kind = "draft", projects, expiresAt = Date.now() + 90 * DAY, name = "Survey agent" }: Seed = {}): Promise<Token> {
  const [id, token] = [crypto.randomUUID(), newAccessToken()];
  const hash = await accessTokenHash(token);
  await runInDurableObject(who.installed.stub, (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${ACCESS_TOKENS_TABLE} (id, hash, account_id, name, kind, reach, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      hash,
      who.accountId,
      name,
      kind,
      projects ? "chosen" : "all",
      Date.now() - DAY,
      expiresAt,
    );
    for (const project of projects ?? []) state.storage.sql.exec(`INSERT INTO ${ACCESS_TOKEN_PROJECTS_TABLE} (token_id, project_id) VALUES (?, ?)`, id, project);
  });
  return { id, token, hash, name };
}

export interface Sent {
  /** The whole `Authorization` header, or several. */
  authorization?: string | string[];
  cookies?: Record<string, string>;
  body?: unknown;
  /** With the app's origin and header, as its own page sends them. */
  fromApp?: boolean;
  origin?: string;
  cf?: Record<string, unknown>;
  method?: string;
}

/** A request as an agent sends it: no origin, no app header and no cookie unless given. */
export function send(installed: Installed, path: string, { authorization = [], cookies = {}, body, fromApp, origin, cf, method }: Sent = {}): Promise<Response> {
  const headers = new Headers();
  for (const value of [authorization].flat()) headers.append("authorization", value);
  const cookie = Object.entries(cookies).map(([name, value]) => `${name}=${value}`);
  if (cookie.length > 0) headers.set("cookie", cookie.join("; "));
  if (body !== undefined) headers.set("content-type", "application/json");
  if (fromApp) headers.set(APP_HEADER, APP_HEADER_VALUE);
  if (origin ?? fromApp) headers.set("origin", origin ?? ORIGIN);
  const init = { method: method ?? (body === undefined ? "GET" : "POST"), headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...(cf ? { cf } : {}) };
  return handleRequest(new Request(ORIGIN + path, init as RequestInit), installed.env);
}

export const bearer = ({ token }: Pick<Token, "token">) => `Bearer ${token}`;

const IDENTIFIER_CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/**
 * A new operation identifier (story 1.19, build 8; D-13) whose time is the second of `at`, now unless given: the UTC
 * time, a dot and 12 random characters made here.
 */
export function operationIdAt(at = Date.now()): string {
  const random = [...crypto.getRandomValues(new Uint8Array(12))].map((byte) => IDENTIFIER_CHARACTERS[byte & 63]).join("");
  return `${new Date(Math.floor(at / 1000) * 1000).toISOString().slice(0, 19)}Z.${random}`;
}

/**
 * "ok", or the refusal's code once its status and text are seen to be the declared ones; for a reply that is no
 * declared refusal a text with its status alone. Prints no other body.
 */
export async function codeOf(reply: Response | Promise<Response>): Promise<string> {
  const response = await reply;
  if (response.status === 200) return "ok";
  const body = (await response.json().catch(() => null)) as { error?: { code?: unknown; message?: unknown } } | null;
  const code = body?.error?.code;
  if (!isRefusalCode(code)) return `undeclared reply, status ${response.status}`;
  expect([response.status, body?.error?.message], code).toEqual([REFUSALS[code].status, REFUSALS[code].message]);
  return code;
}

/** Every table's rows as one text, to compare as a boolean: it holds hashes. */
export const everything = (installed: Installed) =>
  runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    const tables = sql
      .exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name")
      .toArray();
    return JSON.stringify(tables.map(({ name }) => [name, sql.exec(`SELECT * FROM ${name}`).toArray()]));
  });

/** Runs `work` with every console line kept in `lines`. */
export async function logged<T>(lines: string[], work: () => Promise<T>): Promise<T> {
  const target = console as unknown as Record<string, unknown>;
  const methods = ["log", "info", "warn", "error", "debug", "trace"];
  const saved = methods.map((method) => [method, target[method]] as const);
  for (const method of methods) target[method] = (...args: unknown[]) => void lines.push(args.map((arg) => (arg instanceof Error ? `${arg.stack}` : String(JSON.stringify(arg)))).join(" "));
  try {
    return await work();
  } finally {
    for (const [method, value] of saved) target[method] = value;
  }
}
