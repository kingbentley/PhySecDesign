import { env, exports } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ENTERED_TEXT_SOURCES, enteredText } from "../shared/enteredText";
import { DATA_FORMAT_VERSION, RELEASE } from "../shared/release";
import { REFUSALS, refusalBody } from "../shared/refusal";
import { checkInput, isServerPath, ROUTE_LIST, ROUTES, statusReply } from "../shared/routes";
import { HANDLERS } from "../server/api/handlers";
import { TEST_HANDLERS } from "../server/api/testHandlers";
import { SERVED_ROUTE_LIST, TEST_ROUTES, TEST_ROUTES_ON } from "../shared/testRoutes";
import { readInput } from "../server/api/router";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";

const ORIGIN = "https://site-studio.test";
// The Worker's own default export, run inside the same runtime as the tests.
const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;

function get(path: string, init?: RequestInit): Promise<Response> {
  return worker.fetch(new Request(ORIGIN + path, init));
}

async function refusalOf(response: Response) {
  const body = (await response.json()) as { error: { code: string; message: string; field?: string } };
  expect(Object.keys(body)).toEqual(["error"]);
  return body.error;
}

describe("GET /api/v1/status", () => {
  it("answers the release and the installation's data format and creation time", async () => {
    const response = await get("/api/v1/status");
    expect(response.status).toBe(200);
    const body = statusReply.parse(await response.json());
    expect(body.release).toBe(RELEASE);
    expect(body.installation.dataFormat).toBe(DATA_FORMAT_VERSION);
    expect(Number.isNaN(Date.parse(body.installation.createdAt))).toBe(false);
    const again = statusReply.parse(await (await get("/api/v1/status")).json());
    expect(again.installation.createdAt).toBe(body.installation.createdAt);
  });

  it("refuses with an explanation while the installation's data is newer than the build", async () => {
    const stub = env.INSTALLATION.get(env.INSTALLATION.idFromName("installation"));
    const setVersion = (version: number) =>
      runInDurableObject(stub, (_instance, state) => {
        state.storage.sql.exec("UPDATE _meta SET format_version = ? WHERE id = 1", version);
      });
    await get("/api/v1/status");
    await setVersion(DATA_FORMAT_VERSION + 1);
    try {
      const response = await get("/api/v1/status");
      expect(response.status).toBe(503);
      expect((await refusalOf(response)).code).toBe("data_newer_than_build");
    } finally {
      await setVersion(DATA_FORMAT_VERSION);
    }
  });

  it("answers 503 updating with Retry-After when the object keeps refusing for a version change", async () => {
    let calls = 0;
    const updatingNamespace = {
      idFromName: () => ({}),
      get: () => ({
        fetch: async () => {
          calls += 1;
          return Response.json({ error: { code: "updating", message: "x" } }, { status: 503 });
        },
      }),
    };
    const fakeEnv = { ...env, INSTALLATION: updatingNamespace } as unknown as Env;
    const response = await handleRequest(new Request(ORIGIN + "/api/v1/status"), fakeEnv);
    expect(calls).toBe(2);
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toMatch(/^\d+$/);
    const error = await refusalOf(response);
    expect(error.code).toBe("updating");
    expect(error.message).toBe("Site Survey Design is updating, try again shortly.");
  });
});

describe("refusals", () => {
  it("refuses input that fails the route's schema without repeating the value or an unknown key", async () => {
    const response = await get("/api/v1/status?password=hunter2-secret");
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(text).not.toContain("hunter2-secret");
    expect(text).not.toContain("password");
    const error = JSON.parse(text).error;
    expect(error).toEqual({ code: "invalid_input", message: REFUSALS.invalid_input.message });
  });

  it("never echoes a secret-looking unknown key anywhere in the reply", async () => {
    const response = await get("/api/v1/status?sk_live_abc123");
    expect(response.status).toBe(400);
    const headers = [...response.headers.entries()].flat().join(" ");
    const text = await response.text();
    expect(text).not.toContain("sk_live_abc123");
    expect(headers).not.toContain("sk_live_abc123");
    expect(JSON.parse(text).error.field).toBeUndefined();
  });

  it("names nested fields in a body schema and never echoes the value", () => {
    const schema = z.object({ device: z.object({ name: z.string().min(1), height: z.number() }).strict() }).strict();
    expect(checkInput(schema, { device: { name: "Camera", height: "sekret-value" } })).toEqual({
      ok: false,
      field: "device.height",
    });
    // An unknown key is never named: the parent field is, or nothing at the top level.
    expect(checkInput(schema, { device: { name: "Camera", height: 3, extra: 1 } })).toEqual({
      ok: false,
      field: "device",
    });
    expect(checkInput(schema, { device: { name: "Camera", height: 3 }, sk_live_abc123: 1 })).toEqual({ ok: false });
    expect(checkInput(schema, { device: { name: "Camera", height: 3 } })).toEqual({
      ok: true,
      value: { device: { name: "Camera", height: 3 } },
    });
  });

  it("refuses an undeclared API address with not_found", async () => {
    for (const path of [
      "/api/v1/nope",
      "/api/other",
      "/api",
      "/mcp",
      "/mcp/anything",
      "/.well-known",
      "/.well-known/anything",
    ]) {
      const response = await get(path);
      expect(response.status, path).toBe(404);
      expect((await refusalOf(response)).code).toBe("not_found");
    }
  });

  it("reads a JSON body only with the right type, a valid length, within the cap and well formed", async () => {
    const url = new URL(ORIGIN + "/api/v1/example");
    const post = { method: "POST" as const };
    const fakeRequest = (headers: Record<string, string>, body: string) => new Request(url, { method: "POST", headers, body });
    const json = { "content-type": "application/json" };

    expect(await readInput(fakeRequest(json, '{"a":1}'), url, post)).toEqual({ ok: true, value: { a: 1 } });
    expect(await readInput(fakeRequest({ "content-type": "text/plain" }, '{"a":1}'), url, post)).toEqual({ ok: false });
    expect(await readInput(fakeRequest({ ...json, "content-length": "abc" }, '{"a":1}'), url, post)).toEqual({ ok: false });
    expect(await readInput(fakeRequest({ ...json, "content-length": "-1" }, '{"a":1}'), url, post)).toEqual({ ok: false });
    expect(await readInput(fakeRequest({ ...json, "content-length": "64" }, '{"a":1}'), url, post, 16)).toEqual({ ok: false });
    // The cap counts bytes, not characters: 8 characters of 3 bytes each exceed 16 bytes.
    expect(await readInput(fakeRequest(json, '"' + "€".repeat(8) + '"'), url, post, 16)).toEqual({ ok: false });
    expect(await readInput(fakeRequest(json, "{not json"), url, post)).toEqual({ ok: false });
  });

  describe("reading a body with a bound", () => {
    const url = new URL(ORIGIN + "/api/v1/example");
    const post = { method: "POST" as const };
    const json = { "content-type": "application/json" };
    const bytes = (text: string) => new TextEncoder().encode(text);

    /** A request whose body is the given stream. A plain object, so that nothing reads ahead of the code under test. */
    const streaming = (body: ReadableStream<Uint8Array>, headers: Record<string, string> = json) =>
      ({ headers: new Headers(headers), body }) as unknown as Request;
    const inChunks = (...chunks: Uint8Array[]) =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(chunk);
          controller.close();
        },
      });
    /** A body of 8-byte chunks that never ends, counting what is pulled from it. */
    const endless = (cancel: () => void | Promise<void> = () => undefined) => {
      const seen = { pulled: 0, cancelled: false };
      const body = new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            seen.pulled += 8;
            // Stops a reader that would not stop by itself, so that the test fails and does not hang.
            if (seen.pulled > 4096) controller.close();
            else controller.enqueue(new Uint8Array(8).fill(32));
          },
          cancel() {
            seen.cancelled = true;
            return cancel();
          },
        },
        { highWaterMark: 0 },
      );
      return { seen, body };
    };

    it("stops at the first chunk over the limit and cancels the body", async () => {
      const { seen, body } = endless();
      expect(await readInput(streaming(body), url, post, 16)).toEqual({ ok: false });
      expect(seen).toEqual({ pulled: 24, cancelled: true });
    });

    it("stops when more arrives than the declared length", async () => {
      const { seen, body } = endless();
      expect(await readInput(streaming(body, { ...json, "content-length": "8" }), url, post, 1024)).toEqual({ ok: false });
      expect(seen).toEqual({ pulled: 16, cancelled: true });
      // Text that is JSON as far as the declared length is refused all the same.
      expect(await readInput(streaming(inChunks(bytes('{"a":1}'), bytes(" ")), { ...json, "content-length": "7" }), url, post)).toEqual({ ok: false });
    });

    it("reads nothing when the declared length is over the limit", async () => {
      const { seen, body } = endless();
      expect(await readInput(streaming(body, { ...json, "content-length": "17" }), url, post, 16)).toEqual({ ok: false });
      expect(seen).toEqual({ pulled: 0, cancelled: false });
    });

    it("answers although the cancel never settles, or fails", async () => {
      const never = endless(() => new Promise<void>(() => undefined));
      expect(await readInput(streaming(never.body), url, post, 16)).toEqual({ ok: false });
      const failing = endless(() => Promise.reject(new Error("no")));
      expect(await readInput(streaming(failing.body), url, post, 16)).toEqual({ ok: false });
    });

    it("accepts a body of exactly the limit and refuses one byte more", async () => {
      const exact = () => inChunks(bytes('{"a":'), bytes("1}"));
      expect(await readInput(streaming(exact()), url, post, 7)).toEqual({ ok: true, value: { a: 1 } });
      expect(await readInput(streaming(exact()), url, post, 6)).toEqual({ ok: false });
    });

    it("joins a character split between two chunks, and drops a byte order mark", async () => {
      const whole = bytes('\ufeff{"a":"€"}');
      // Inside the mark, and inside the euro sign.
      const split = inChunks(whole.slice(0, 1), whole.slice(1, 10), whole.slice(10));
      expect(await readInput(streaming(split), url, post)).toEqual({ ok: true, value: { a: "€" } });
    });

    it("takes no body, or an empty one, as empty text", async () => {
      expect(await readInput(new Request(url, { method: "POST", headers: json }), url, post)).toEqual({ ok: false });
      expect(await readInput(new Request(url, { method: "POST", headers: json, body: "" }), url, post)).toEqual({ ok: false });
    });

    it("decodes bytes that are not UTF-8 as request.text() does, and measures the decoded text", async () => {
      const body = new Uint8Array([0x22, 0xff, 0xff, 0x22]);
      const text = await new Request(url, { method: "POST", headers: json, body }).text();
      expect(await readInput(streaming(inChunks(body)), url, post)).toEqual({ ok: true, value: JSON.parse(text) });
      // Four bytes arrive; the text they become has eight.
      expect(await readInput(streaming(inChunks(body)), url, post, 8)).toEqual({ ok: true, value: "\ufffd\ufffd" });
      expect(await readInput(streaming(inChunks(body)), url, post, 7)).toEqual({ ok: false });
    });

    it("throws when the body fails, as when the client goes away", async () => {
      const gone = new ReadableStream<Uint8Array>({
        pull(controller) {
          controller.error(new Error("client gone"));
        },
      });
      await expect(readInput(streaming(gone), url, post)).rejects.toThrow("client gone");
    });
  });

  it("refuses a declared address with the wrong method", async () => {
    const response = await get("/api/v1/status", { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, HEAD");
    expect((await refusalOf(response)).code).toBe("method_not_allowed");
  });

  // SCRUM-286: a repeated parameter would keep only its last value, so it is refused whatever the values are.
  it("refuses a repeated query parameter on a GET or DELETE route, naming it only when the route declares it", async () => {
    const declared = z.object({ id: z.string(), limit: z.string().optional() }).strict();
    const read = (query: string, method: "GET" | "DELETE" = "GET") =>
      readInput(new Request(ORIGIN + "/api/v1/example"), new URL(ORIGIN + "/api/v1/example" + query), { method, input: declared });
    for (const method of ["GET", "DELETE"] as const) {
      expect(await read("?id=a&id=b", method)).toEqual({ ok: false, field: "id" });
      expect(await read("?id=a&id=a", method)).toEqual({ ok: false, field: "id" });
      expect(await read("?id=a&limit=1&id=a", method)).toEqual({ ok: false, field: "id" });
      // Written two ways, the same name.
      expect(await read("?id=a&i%64=b", method)).toEqual({ ok: false, field: "id" });
      expect(await read("?password=a&password=b", method)).toEqual({ ok: false });
      expect(await read("?=a&=b", method)).toEqual({ ok: false });
      expect(await read("?id=a&limit=1", method)).toEqual({ ok: true, value: { id: "a", limit: "1" } });
    }
  });

  it("refuses review links on the deployed Worker with not_available", async () => {
    for (const path of ["/api/reviews/0123456789abcdef0123456789abcdef", "/api/reviews"]) {
      const response = await get(path, { method: "GET" });
      expect(response.status).toBe(404);
      const error = await refusalOf(response);
      expect(error.code).toBe("not_available");
      expect(error.message.length).toBeGreaterThan(0);
    }
  });

  it("gives every reason code a status and wording, and never names a value as a field", () => {
    for (const [code, refusal] of Object.entries(REFUSALS)) {
      expect(refusal.status, code).toBeGreaterThanOrEqual(400);
      expect(refusal.message.length, code).toBeGreaterThan(0);
    }
    expect(refusalBody("invalid_input", { field: "name" }).error.field).toBe("name");
    expect(refusalBody("invalid_input", { field: "my secret value" }).error.field).toBeUndefined();
  });
});

describe("route declarations", () => {
  it("declares every route under the allowed addresses with input and reply schemas", () => {
    const ids = new Set<string>();
    const keys = new Set<string>();
    for (const route of ROUTE_LIST) {
      expect(isServerPath(route.path), route.id).toBe(true);
      expect(route.input).toBeInstanceOf(z.ZodType);
      expect(route.reply).toBeInstanceOf(z.ZodType);
      expect(route.summary.length).toBeGreaterThan(0);
      expect(ids.has(route.id)).toBe(false);
      expect(keys.has(route.method + " " + route.path)).toBe(false);
      ids.add(route.id);
      keys.add(route.method + " " + route.path);
    }
  });

  it("has one handler for each declaration and no handler without one", () => {
    expect(Object.keys(HANDLERS).sort()).toEqual(Object.keys(ROUTES).sort());
    for (const [key, route] of Object.entries(ROUTES)) expect(route.id).toBe(key);
  });

  it("has one handler for each test route, and the router serves them, only under the test-routes constant (story 1.8, D-6)", () => {
    // The server tests define the constant true (server-tests/vitest.config.mjs).
    expect(TEST_ROUTES_ON).toBe(true);
    expect(Object.keys(TEST_HANDLERS!).sort()).toEqual(Object.keys(TEST_ROUTES!).sort());
    for (const [key, route] of Object.entries(TEST_ROUTES!)) expect(route.id).toBe(key);
    expect(SERVED_ROUTE_LIST.map((route) => route.id)).toEqual([...ROUTE_LIST.map((route) => route.id), ...Object.keys(TEST_ROUTES!)]);
    // No test route shares an id, a method and path, or a handler with a production route.
    const keys = new Set(SERVED_ROUTE_LIST.map((route) => route.method + " " + route.path));
    expect(keys.size).toBe(SERVED_ROUTE_LIST.length);
    expect(new Set(SERVED_ROUTE_LIST.map((route) => route.id)).size).toBe(SERVED_ROUTE_LIST.length);
    for (const id of Object.keys(TEST_ROUTES!)) expect(Object.hasOwn(HANDLERS, id), id).toBe(false);
  });

  it("offers the entered-text type with its sources and a reference", () => {
    expect(ENTERED_TEXT_SOURCES).toEqual(["member", "agent", "reviewer_link", "import", "file_name", "pdf_text"]);
    for (const source of ENTERED_TEXT_SOURCES) {
      expect(enteredText.safeParse({ value: "Lobby camera", source, ref: "ref-1" }).success).toBe(true);
    }
    expect(enteredText.safeParse({ value: "x", source: "email", ref: "ref-1" }).success).toBe(false);
    expect(enteredText.safeParse({ value: "x", source: "member" }).success).toBe(false);
  });
});

describe("the app's pages", () => {
  it("are served through ASSETS, not as API refusals", async () => {
    const seen: string[] = [];
    const fakeEnv = {
      ...env,
      ASSETS: {
        fetch: async (input: Request | string) => {
          const url = new URL(typeof input === "string" ? input : input.url);
          seen.push(url.pathname);
          // A disk service sends every file as application/octet-stream.
          if (url.pathname === "/index.html") {
            return new Response('<div id="root"></div>', { status: 200, headers: { "content-type": "application/octet-stream" } });
          }
          if (url.pathname === "/assets/app.js") return new Response("js", { status: 200, headers: { "content-type": "application/octet-stream" } });
          // A disk service lists a directory requested without a trailing slash.
          if (url.pathname === "/assets") return Response.json([{ name: "app.js", type: "file" }]);
          return new Response("missing", { status: 404 });
        },
      },
    } as unknown as Env;
    const page = await handleRequest(new Request(ORIGIN + "/", { headers: { accept: "text/html" } }), fakeEnv);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toMatch(/^text\/html/);
    const route = await handleRequest(new Request(ORIGIN + "/floors/2", { headers: { accept: "text/html" } }), fakeEnv);
    expect(await route.text()).toContain("root");
    const script = await handleRequest(new Request(ORIGIN + "/assets/app.js"), fakeEnv);
    expect(script.headers.get("content-type")).toMatch(/^text\/javascript/);
    expect(seen).toEqual(["/index.html", "/floors/2", "/index.html", "/assets/app.js"]);

    const listing = await handleRequest(new Request(ORIGIN + "/assets"), fakeEnv);
    expect(listing.status).toBe(404);
    expect(await listing.text()).not.toContain("app.js");
    const listingAsPage = await handleRequest(new Request(ORIGIN + "/assets", { headers: { accept: "text/html" } }), fakeEnv);
    expect(listingAsPage.status).toBe(200);
    expect(await listingAsPage.text()).toContain("root");
  });

  it("fill in a content type only for a listed extension, never for an inherited property name", async () => {
    const fakeEnv = {
      ...env,
      ASSETS: {
        // A disk service sends every file as application/octet-stream.
        fetch: async () => new Response("file", { status: 200, headers: { "content-type": "application/octet-stream" } }),
      },
    } as unknown as Env;
    for (const extension of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf"]) {
      const response = await handleRequest(new Request(`${ORIGIN}/assets/file.${extension}`), fakeEnv);
      expect(response.status, extension).toBe(200);
      expect(await response.text(), extension).toBe("file");
      expect(response.headers.get("content-type"), extension).toBe("application/octet-stream");
    }
    const styles = await handleRequest(new Request(`${ORIGIN}/assets/app.CSS`), fakeEnv);
    expect(styles.status).toBe(200);
    expect(styles.headers.get("content-type")).toBe("text/css; charset=utf-8");
  });
});
