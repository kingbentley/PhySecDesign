import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";

// SCRUM-286: every page and asset refuses to be framed and holds the browser to its content type, on both hosts.

const ORIGIN = "https://survey.acme.test";
const HTML = '<div id="root"></div>';

const withAssets = (answer: (path: string, request: Request) => Response): Env =>
  ({ ...env, ASSETS: { fetch: async (request: Request) => answer(new URL(request.url).pathname, request) } }) as unknown as Env;

/** Cloudflare's assets service: it knows each file's type and answers an app route with the page itself. */
const cloudflare = withAssets((path) => {
  if (path === "/index.html") return new Response(null, { status: 307, headers: { location: "/" } });
  if (path === "/assets/app.js") return new Response("js", { headers: { "content-type": "text/javascript", etag: '"a"' } });
  return new Response(HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
});

/** Self-hosted: a disk service, which sends every file without a type of its own and answers 404 for a route. */
const selfHosted = withAssets((path) => {
  const octets = { headers: { "content-type": "application/octet-stream" } };
  if (path === "/index.html") return new Response(HTML, octets);
  if (path === "/assets") return Response.json([{ name: "app.js", type: "file" }]);
  return path.startsWith("/files/") || path === "/assets/app.js" ? new Response("file", octets) : new Response("missing", { status: 404 });
});

function expectProtected(response: Response, what: string): void {
  expect(response.headers.get("x-frame-options"), what).toBe("DENY");
  expect(response.headers.get("content-security-policy"), what).toBe("frame-ancestors 'none'");
  expect(response.headers.get("x-content-type-options"), what).toBe("nosniff");
}

describe("the headers of pages and assets", () => {
  for (const [host, hostEnv] of [["Cloudflare", cloudflare], ["self-hosted", selfHosted]] as const) {
    it(`are on every page, asset and refusal of either (${host})`, async () => {
      for (const path of ["/", "/signin", "/projects/11111111-1111-4111-8111-111111111111", "/invite", "/reset/", "/recover"]) {
        const page = await handleRequest(new Request(ORIGIN + path, { headers: { accept: "text/html" } }), hostEnv);
        expect(page.status, path).toBe(200);
        expect(await page.text(), path).toBe(HTML);
        expectProtected(page, path);
        // The link pages alone keep their referrer policy.
        expect(page.headers.get("referrer-policy"), path).toBe(/^\/(invite|reset|recover)/.test(path) ? "no-referrer" : null);
      }
      const script = await handleRequest(new Request(ORIGIN + "/assets/app.js"), hostEnv);
      expect(script.headers.get("content-type")).toMatch(/^text\/javascript/);
      expectProtected(script, "a script");
      const head = await handleRequest(new Request(ORIGIN + "/assets/app.js", { method: "HEAD" }), hostEnv);
      expectProtected(head, "HEAD");
    });
  }

  it("are on a missing asset, a hidden listing and a method the assets service answers itself", async () => {
    for (const [path, method] of [["/assets/missing.js", "GET"], ["/assets", "GET"], ["/nothing", "POST"]] as const) {
      const response = await handleRequest(new Request(ORIGIN + path, { method }), selfHosted);
      expect(response.status, path).toBe(404);
      expectProtected(response, path);
    }
  });

  it("are on a 304, whose other headers stay", async () => {
    const response = await handleRequest(new Request(ORIGIN + "/assets/app.js"), withAssets(() => new Response(null, { status: 304, headers: { etag: '"a"' } })));
    expect(response.status).toBe(304);
    expect(response.headers.get("etag")).toBe('"a"');
    expectProtected(response, "304");
  });

  it("leave a WebSocket upgrade as it is", async () => {
    const upgrade = new Response(null, { status: 101, webSocket: new WebSocketPair()[0] });
    const response = await handleRequest(new Request(ORIGIN + "/socket"), withAssets(() => upgrade));
    expect(response).toBe(upgrade);
  });

  it("find the right type for each kind of file a disk service sends without one", async () => {
    const types = {
      "a.js": "text/javascript", "worker.min.mjs": "text/javascript", "a.css": "text/css", "a.wasm": "application/wasm", "a.ttf": "font/ttf",
      "a.woff2": "font/woff2", "a.png": "image/png", "a.svg": "image/svg+xml", "a.ico": "image/x-icon", "a.pdf": "application/pdf", "a.json": "application/json",
    };
    for (const [file, type] of Object.entries(types)) {
      const response = await handleRequest(new Request(`${ORIGIN}/files/${file}`), selfHosted);
      expect(response.headers.get("content-type")?.split(";")[0], file).toBe(type);
      expectProtected(response, file);
    }
  });
});
