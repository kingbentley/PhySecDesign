import { describe, expect, it } from "vitest";
import wranglerText from "../deploy/cloudflare/wrangler.jsonc?raw";
import selfhostText from "../deploy/selfhost/config.capnp?raw";
import imageText from "../deploy/selfhost/image.capnp?raw";
import { withAddress, withBinding, withBlock, withCertificate, withoutCertificate } from "./selfhost-network.mjs";

// Allowed platform features only (AD-16): Durable Objects with SQLite, their alarms and
// web-standard APIs. Neither host configuration may declare D1, Workflows, Queues, scheduled
// triggers or KV.

function parseJsonc(text: string): Record<string, unknown> {
  // Only whole-line comments are used in the file; string values may contain "/*".
  const withoutComments = text
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
  return JSON.parse(withoutComments) as Record<string, unknown>;
}

describe("host configurations", () => {
  it("Cloudflare: declares only the two SQLite object classes and no banned binding", () => {
    const config = parseJsonc(wranglerText);
    for (const banned of ["d1_databases", "workflows", "queues", "triggers", "kv_namespaces"]) {
      expect(config, banned).not.toHaveProperty(banned);
    }
    expect(wranglerText).not.toMatch(/"crons"/);
    expect(config.workers_dev).toBe(true);
    const objects = config.durable_objects as { bindings: { name: string; class_name: string }[] };
    expect(objects.bindings).toEqual([
      { name: "PROJECT_ROOM", class_name: "ProjectRoom" },
      { name: "INSTALLATION", class_name: "Installation" },
    ]);
    expect(config.migrations).toEqual([{ tag: "v1", new_sqlite_classes: ["ProjectRoom", "Installation"] }]);
    // Story 1.18 (D-15): the host's kind is the one plain variable.
    expect(config.vars).toEqual({ HOST_KIND: "cloudflare" });
  });

  it("Cloudflare: its log is on and leaves query strings out, where a token may have been sent (story 1.19, D-12)", () => {
    expect(parseJsonc(wranglerText).observability).toEqual({ enabled: true, redact_query_string: true });
  });

  it("self-hosted: declares only the two SQLite object classes and no banned binding", () => {
    const code = selfhostText
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n");
    for (const banned of [/kvNamespace/i, /queue/i, /\bd1\b/i, /workflow/i, /cron/i, /\/workerd\/[a-z0-9]+\.js/i]) {
      expect(code).not.toMatch(banned);
    }
    const classes = [...code.matchAll(/className = "([A-Za-z]+)", uniqueKey = "[^"]+", enableSql = true/g)].map(
      (match) => match[1],
    );
    expect(classes).toEqual(["ProjectRoom", "Installation"]);
    expect(code.match(/className = /g)).toHaveLength(2);
    expect(code).toMatch(/durableObjectStorage = \(localDisk = "do-storage"\)/);
    expect(code).toMatch(/embed "\.\.\/\.\.\/dist\/worker\/index\.js"/);
    // Story 1.18 (D-15) and story 1.19 (D-11): the host's kind and the trusted proxies are the two bindings with a
    // text in the file. As delivered the proxies are the Unix socket's peer alone (story 2.21, D-3).
    expect(code.match(/\btext = "[^"]*"/g)).toEqual(['text = "selfhost"', 'text = "unix"']);
    expect(code).toContain('(name = "HOST_KIND", text = "selfhost")');
    expect(code).toContain('(name = "TRUSTED_PROXIES", text = "unix")');
    // Story 1.18 (D-16): the runtime's default network, public addresses only, stays as delivered.
    expect(code).not.toMatch(/\bnetwork\b|globalOutbound|\ballow\b|\btrustedCertificates\b/i);
  });

  it("self-hosted: believes X-Forwarded-Proto on the image's Unix socket alone, never on a network port (story 2.21, D-3)", () => {
    const code = (text: string) => text.split(/\r?\n/).filter((line) => !line.trim().startsWith("#")).join("\n");
    expect(code(selfhostText)).not.toMatch(/forwardedProtoHeader|cfBlobHeader/);
    const image = code(imageText);
    // The services and the Worker are config.capnp's, so there is one list of bindings.
    expect(image).toContain('using Base = import "config.capnp";');
    expect(image).toContain("services = Base.services,");
    expect(image.match(/address = "[^"]*"/g)).toEqual(['address = "unix:/run/site-studio/app.sock"']);
    expect(image).toContain('http = (forwardedProtoHeader = "X-Forwarded-Proto")');
    expect(image).not.toMatch(/cfBlobHeader|bindings|modules/);
  });

  it("Cloudflare: never names TRUSTED_PROXIES, whose presence alone says self-hosted (story 1.19, D-11)", () => {
    expect(wranglerText).not.toMatch(/TRUSTED_PROXIES/i);
  });

  it("self-hosted: binds DEPLOYMENT_KEY from the environment and never as a value in the file", () => {
    // The text outside comments: a `#` outside a quoted string starts a comment to the line's end.
    const code = selfhostText
      .split(/\r?\n/)
      .map((line) => {
        let quoted = false;
        for (let index = 0; index < line.length; index += 1) {
          if (line[index] === '"') quoted = !quoted;
          else if (line[index] === "#" && !quoted) return line.slice(0, index);
        }
        return line;
      })
      .join("\n");
    // The Worker's bindings list (story 1.5, D-16).
    const worker = code.slice(code.indexOf("const siteStudio"));
    const bindings = worker.match(/bindings = \[([\s\S]*?)\n\s*\],/)?.[1];
    expect(bindings).toBeDefined();
    expect(bindings).toContain('(name = "DEPLOYMENT_KEY", fromEnvironment = "DEPLOYMENT_KEY")');
    // Exactly one binding of that name anywhere, and of the kind fromEnvironment: never text,
    // json, data or any other kind that would hold the key in the file.
    const kinds = [...code.matchAll(/name\s*=\s*"DEPLOYMENT_KEY"\s*,\s*([A-Za-z]+)\s*=/g)].map((match) => match[1]);
    expect(kinds).toEqual(["fromEnvironment"]);
    expect(code.match(/"DEPLOYMENT_KEY"/g)).toHaveLength(2);
    // Story 2.21 (D-1, 3): the set-up code too, so that no code is ever in the file.
    expect(bindings).toContain('(name = "SETUP_CODE", fromEnvironment = "SETUP_CODE")');
    expect([...code.matchAll(/name\s*=\s*"SETUP_CODE"\s*,\s*([A-Za-z]+)\s*=/g)].map((match) => match[1])).toEqual(["fromEnvironment"]);
  });

  it("uses the same compatibility date on both hosts", () => {
    const cloudflareDate = parseJsonc(wranglerText).compatibility_date;
    const selfhostDate = selfhostText.match(/compatibilityDate = "([0-9-]+)"/)?.[1];
    expect(typeof cloudflareDate).toBe("string");
    expect(selfhostDate).toBe(cloudflareDate);
  });
});

// Story 1.18, spec 5 (D-16): the commented block for a private mail server, which selfhost-email.mjs turns on and
// uses. Checked with both kinds of line ending, since a checkout on Windows has CR LF.
describe.each([
  ["LF", "\n"],
  ["CR LF", "\r\n"],
])("the private mail server's block in config.capnp (%s)", (_name, ending) => {
  const delivered = selfhostText.replace(/\r?\n/g, ending);
  const lines = (text: string) => text.split(ending);
  const active = (text: string) => lines(text).filter((line) => !line.trim().startsWith("#"));
  const NETWORK = /\bnetwork\b|globalOutbound|\ballow\b|\btlsOptions\b|\btrustBrowserCas\b|\btrustedCertificates\b/;

  it("is commented out as delivered: no network is active", () => {
    expect(active(delivered).filter((line) => NETWORK.test(line))).toEqual([]);
  });

  it("turned on, adds one network and the line that uses it, and changes nothing else", () => {
    const before = lines(delivered);
    const after = lines(withBlock(delivered));
    expect(after).toHaveLength(before.length);
    const changed = before.flatMap((line, at) => (line === after[at] ? [] : [at]));
    // Each changed line only lost its "# ".
    for (const at of changed) expect(before[at]!.replace("# ", "")).toBe(after[at]);
    expect(changed.map((at) => after[at]!.trim())).toEqual([
      '(name = "outgoing", network = (',
      'allow = ["public", "10.1.2.3/32"],',
      "tlsOptions = (",
      "trustBrowserCas = true,",
      'trustedCertificates = [embed "mail-authority.pem"],',
      "),",
      ")),",
      'globalOutbound = "outgoing",',
    ]);
  });

  it("is filled in with one address and one certificate file, and keeps the usual authorities and the public addresses", () => {
    const filled = withCertificate(withAddress(withBlock(delivered), "127.0.0.1/32"), "own.pem");
    const code = active(filled).join("\n");
    expect(code.match(/\ballow = .*/g)).toEqual(['allow = ["public", "127.0.0.1/32"],']);
    expect(code.match(/\btrustedCertificates = .*/g)).toEqual(['trustedCertificates = [embed "own.pem"],']);
    expect(code.match(/\btrustBrowserCas = .*/g)).toEqual(["trustBrowserCas = true,"]);
    const without = withoutCertificate(filled);
    expect(active(without)).toEqual(active(filled).filter((line) => !line.includes("trustedCertificates")));
    const bound = withBinding(delivered, '(name = "X", text = "y")');
    expect(lines(bound).filter((line) => !lines(delivered).includes(line))).toEqual(['    (name = "X", text = "y"),']);
  });

  it("with a marker or a line of it missing or there twice, throws", () => {
    const block = lines(delivered).filter((line) => /private mail server, part \d of 2$|^\s*# *(?:allow|trustBrowserCas|trustedCertificates|globalOutbound) = /.test(line));
    expect(block).toHaveLength(8);
    for (const line of block) {
      expect(() => withBlock(delivered.replace(line + ending, "")), `missing: ${line.trim()}`).toThrow(/config\.capnp/);
      expect(() => withBlock(delivered.replace(line + ending, (line + ending).repeat(2))), `twice: ${line.trim()}`).toThrow(/config\.capnp/);
    }
    const on = withBlock(delivered);
    expect(() => withBlock(on), "already on").toThrow(/without "# "/);
    for (const change of [(text: string) => withAddress(text, "127.0.0.1/32"), (text: string) => withCertificate(text, "own.pem"), withoutCertificate]) {
      expect(() => change(delivered)).toThrow(/0 times/);
      expect(() => change(on + on)).toThrow(/2 times/);
    }
  });
});
