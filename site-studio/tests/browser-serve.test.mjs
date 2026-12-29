// The browser tests' server wrapper (browser-tests/serve.mjs) and the vars-file cleanup in
// browser-tests/playwright.config.mjs, without starting Wrangler or a browser. Pull request 13's
// review, findings C8 to C10. Every value here is made up for the test; none is a real key.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { adminRecoveryVarsLine, emailStandInVarsLine, mailAuthorityEnvironment, removeQuietly, RUN_ID_PATTERN, varsFile, wranglerEnvironment } from "../browser-tests/serve.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("browser-tests/serve.mjs", () => {
  it("removes the vars file best effort: EPERM or EBUSY does not throw past Wrangler's outcome (C9)", () => {
    const calls = [];
    for (const code of ["EPERM", "EBUSY"]) {
      const rm = (file, options) => {
        calls.push([file, options]);
        throw Object.assign(new Error(`${code}: resource busy or locked`), { code });
      };
      assert.doesNotThrow(() => removeQuietly("/tmp/run-0000000000000000.vars", rm));
    }
    assert.deepEqual(calls.map(([, options]) => options), [{ force: true }, { force: true }]);
    let removed = null;
    removeQuietly("/tmp/a.vars", (file) => (removed = file));
    assert.equal(removed, "/tmp/a.vars");
  });

  it("gives Wrangler no test set-up code or test deployment key from the merged environment, exact or suffixed, in any case (C10)", () => {
    const env = {
      PATH: "/usr/bin",
      SystemRoot: "C:\\Windows",
      SETUP_CODE_FOR_TESTS: "selected-server-code",
      DEPLOYMENT_KEY_FOR_TESTS: "selected-server-key",
      SETUP_CODE_FOR_TESTS_CHROMIUM: "code-a",
      SETUP_CODE_FOR_TESTS_WEBKIT_IPHONE_SIGNIN_B: "code-b",
      DEPLOYMENT_KEY_FOR_TESTS_CHROMIUM_SIGNIN_A: "key-a",
      deployment_key_for_tests_webkit_iphone: "key-b",
      Setup_Code_For_Tests: "code-c",
      // Not test values: other names that merely start alike are kept.
      SETUP_CODE_FOR_TESTSUITE: "kept",
      BROWSER_TESTS_RUN_ID: "0123456789abcdef",
      WRANGLER_SEND_METRICS: "true",
    };
    const out = wranglerEnvironment(env);
    for (const name of Object.keys(out)) assert.doesNotMatch(name, /^(SETUP_CODE_FOR_TESTS|DEPLOYMENT_KEY_FOR_TESTS)(_|$)/i, `${name} reached Wrangler's environment`);
    const values = Object.values(out);
    for (const value of ["selected-server-code", "selected-server-key", "code-a", "code-b", "code-c", "key-a", "key-b"]) assert.ok(!values.includes(value), "a test value reached Wrangler's environment");
    assert.deepEqual(out, { PATH: "/usr/bin", SystemRoot: "C:\\Windows", SETUP_CODE_FOR_TESTSUITE: "kept", BROWSER_TESTS_RUN_ID: "0123456789abcdef", WRANGLER_SEND_METRICS: "false" });
  });

  // Wrangler's local servers register themselves by the Worker's name in one folder, by default one for the whole account:
  // the servers of a run have one name, and on Windows their writes collide and end one of them.
  it("gives each server a Wrangler registry of its own, inside its folder, in place of any inherited one", () => {
    const folders = ["chromium", "chromium-signin-a"].map((server) => path.join(root, "browser-tests", ".local", server));
    const given = folders.map((folder) => wranglerEnvironment({ PATH: "/usr/bin", WRANGLER_REGISTRY_PATH: "/inherited" }, folder).WRANGLER_REGISTRY_PATH);
    assert.deepEqual(given, folders.map((folder) => path.join(folder, "registry")));
  });

  it("runs its main when started as a script: with no arguments it stops at the usage line, before anything starts", () => {
    const result = spawnSync(process.execPath, ["browser-tests/serve.mjs"], { cwd: root, encoding: "utf8", timeout: 120_000, windowsHide: true });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Usage: node browser-tests\/serve\.mjs <project> <port> <run>/);
  });

  // Story 1.13, spec 4 (D-13): the second sign-in server of each project gets this run's
  // ADMIN_RECOVERY, built from a made-up hash here; Wrangler never sees any ADMIN_RECOVERY* name.
  // A copy of the line rule of dotenv, which Wrangler bundles to read `--env-file` (no dotenv package
  // is installed here): a name, `=`, and a single-quoted value taken verbatim, with no escapes. Taken
  // as Wrangler 4.164.0 bundles it; the real recovery in recover.spec.mjs is the end-to-end check.
  const DOTENV_LINE = /^\s*(?:export\s+)?([\w.-]+)(?:\s*=\s*?|:\s+?)(\s*'(?:\\'|[^'])*'|\s*"(?:\\"|[^"])*"|\s*`(?:\\`|[^`])*`|[^#\r\n]+)?\s*(?:#.*)?$/m;
  const parseVarsLine = (line) => {
    const match = DOTENV_LINE.exec(line);
    if (!match) return null;
    const raw = (match[2] ?? "").trim();
    const quote = raw[0];
    return { name: match[1], value: /^['"`]$/.test(quote) && raw.endsWith(quote) ? raw.slice(1, -1) : raw };
  };
  const recoveryJson = (overrides = {}) => JSON.stringify({ v: 1, email: "recover-admin-0123456789abcdef-chromium@harbourside.example", codeHash: "ab".repeat(32), expiresAt: 1_800_000_000_000, ...overrides });

  it("writes ADMIN_RECOVERY single-quoted, and the line parses back to the same JSON (D-13)", () => {
    const json = recoveryJson();
    const line = adminRecoveryVarsLine(json);
    assert.equal(line, `ADMIN_RECOVERY='${json}'
`);
    const parsed = parseVarsLine(line);
    assert.deepEqual(parsed, { name: "ADMIN_RECOVERY", value: json });
    assert.deepEqual(JSON.parse(parsed.value), JSON.parse(json));
  });

  it("refuses an ADMIN_RECOVERY_FOR_TESTS that is not exactly the secret's shape, without repeating it", () => {
    const bad = [
      "",
      "not json",
      "[]",
      recoveryJson({ v: 2 }),
      recoveryJson({ extra: 1 }),
      recoveryJson({ codeHash: "AB".repeat(32) }),
      recoveryJson({ codeHash: "ab".repeat(31) }),
      recoveryJson({ expiresAt: 0 }),
      recoveryJson({ expiresAt: 1.5 }),
      recoveryJson({ expiresAt: "1800000000000" }),
      recoveryJson({ email: "it's@harbourside.example" }),
      recoveryJson({ email: "a\nb@harbourside.example" }),
      recoveryJson({ email: "Upper@harbourside.example" }),
      recoveryJson({ email: "no-at-sign" }),
      JSON.stringify({ v: 1, email: "a@b.example", codeHash: "ab".repeat(32) }),
    ];
    for (const value of bad) {
      assert.throws(() => adminRecoveryVarsLine(value), (error) => {
        assert.ok(!value || !error.message.includes(value), "the message does not repeat the value");
        return true;
      }, value);
    }
  });

  it("gives Wrangler no ADMIN_RECOVERY* name, exact, suffixed or in any case (D-13)", () => {
    const env = {
      PATH: "/usr/bin",
      ADMIN_RECOVERY: "a",
      ADMIN_RECOVERY_FOR_TESTS: "b",
      ADMIN_RECOVERY_CODE_FOR_TESTS_CHROMIUM: "c",
      ADMIN_RECOVERY_JSON_FOR_TESTS_WEBKIT_IPHONE: "d",
      admin_recovery_email_for_tests_chromium: "e",
      ADMIN_RECOVERYX: "f",
      // Not recovery values: other names that merely contain it, or fall short of it, are kept.
      MY_ADMIN_RECOVERY: "kept",
      ADMIN_RECOVER: "kept too",
    };
    const out = wranglerEnvironment(env);
    for (const name of Object.keys(out)) assert.doesNotMatch(name, /^ADMIN_RECOVERY/i, `${name} reached Wrangler's environment`);
    assert.deepEqual(out, { PATH: "/usr/bin", MY_ADMIN_RECOVERY: "kept", ADMIN_RECOVER: "kept too", WRANGLER_SEND_METRICS: "false" });
  });

  // Story 1.17, spec 7 (D-18): the second sign-in server of each project is given EMAIL_STAND_IN, the
  // loopback address of email.spec.mjs's stand-in, through its vars file alone.
  it("writes EMAIL_STAND_IN only for an http:// loopback address with a port, and refuses anything else (D-18)", () => {
    assert.equal(emailStandInVarsLine("http://127.0.0.1:8797"), "EMAIL_STAND_IN=http://127.0.0.1:8797\n");
    const bad = [
      "",
      "https://127.0.0.1:8797",
      "http://127.0.0.1",
      "http://127.0.0.1:8797/",
      "http://127.0.0.1:8797/emails",
      "http://localhost:8797",
      "http://10.0.0.1:8797",
      "http://api.resend.com:80",
      "http://127.0.0.1:0",
      "http://127.0.0.1:70000",
      "http://127.0.0.1:8797\nDEPLOYMENT_KEY=x",
    ];
    for (const value of bad) assert.throws(() => emailStandInVarsLine(value), /EMAIL_STAND_IN_FOR_TESTS/, JSON.stringify(value));
  });

  it("gives Wrangler no EMAIL_STAND_IN name, exact, suffixed or in any case (D-18)", () => {
    const env = { PATH: "/usr/bin", EMAIL_STAND_IN: "a", EMAIL_STAND_IN_FOR_TESTS: "b", email_stand_in_for_tests: "c", MY_EMAIL_STAND_IN: "kept" };
    const out = wranglerEnvironment(env);
    for (const name of Object.keys(out)) assert.doesNotMatch(name, /^EMAIL_STAND_IN/i, `${name} reached Wrangler's environment`);
    assert.deepEqual(out, { PATH: "/usr/bin", MY_EMAIL_STAND_IN: "kept", WRANGLER_SEND_METRICS: "false" });
  });

  // Story 1.18, spec 6 (D-17): the second sign-in server of each project trusts the authority of this run's
  // mail server, through NODE_EXTRA_CA_CERTS, which Wrangler's local runtime reads.
  it("gives Wrangler the mail server's authority only when one is named, and refuses a file that is not there (story 1.18, D-17)", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "site-studio-serve-"));
    try {
      const file = path.join(folder, "authority.crt");
      writeFileSync(file, "PLACEHOLDER");
      assert.deepEqual(mailAuthorityEnvironment(file), { NODE_EXTRA_CA_CERTS: file });
      assert.deepEqual(mailAuthorityEnvironment(""), {});
      for (const missing of [path.join(folder, "none.crt"), folder]) assert.throws(() => mailAuthorityEnvironment(missing), /MAIL_AUTHORITY_FOR_TESTS/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("gives Wrangler no name of the test certificates or the test mail server, in any case (story 1.18, D-17)", () => {
    const env = { PATH: "/usr/bin", SITE_STUDIO_TEST_CERTIFICATES: "a", SITE_STUDIO_TEST_CERTIFICATES_MAKER: "b", site_studio_test_smtp_ports: "c", MAIL_AUTHORITY_FOR_TESTS: "d", MY_SITE_STUDIO_TEST: "kept" };
    assert.deepEqual(wranglerEnvironment(env), { PATH: "/usr/bin", MY_SITE_STUDIO_TEST: "kept", WRANGLER_SEND_METRICS: "false" });
  });

  it("names a vars file for each server and run inside browser-tests/.local/<server>/ (C8)", () => {
    const file = varsFile(root, "chromium", "0123456789abcdef");
    assert.equal(file, path.join(root, "browser-tests", ".local", "chromium", "run-0123456789abcdef.vars"));
    assert.notEqual(varsFile(root, "chromium", "fedcba9876543210"), file);
    assert.match(randomBytes(8).toString("hex"), RUN_ID_PATTERN);
    assert.doesNotMatch("../../x", RUN_ID_PATTERN);
  });
});

describe("browser-tests/playwright.config.mjs", () => {
  it("Chromium alone takes the local certificate as it connects, so no page request is used up on refused handshakes (story 1.17, pull request 34, round 2)", () => {
    const configUrl = new URL("../browser-tests/playwright.config.mjs", import.meta.url).href;
    const script = `const { default: config } = await import(${JSON.stringify(configUrl)}); console.log(JSON.stringify(config.projects.map(({ name, use }) => [name, use.launchOptions?.args ?? []])));`;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: root, encoding: "utf8", timeout: 120_000, windowsHide: true });
    assert.equal(result.status, 0, "the config loaded");
    assert.deepEqual(JSON.parse(result.stdout), [["chromium", ["--ignore-certificate-errors"]], ["webkit-iphone", []]]);
  });

  it("a process that loads the config without starting the servers removes only its own run's vars files at exit (C8)", () => {
    // Loading the config in a plain Node process stands for `playwright test --list` or an editor
    // listing the tests: the runner's exit hook is installed, no web server is started. Its run id
    // is given; a vars file of another run (and one of the earlier fixed name) must survive it.
    const mine = randomBytes(8).toString("hex");
    let other = randomBytes(8).toString("hex");
    while (other === mine) other = randomBytes(8).toString("hex");
    const folder = path.join(root, "browser-tests", ".local", "chromium");
    mkdirSync(folder, { recursive: true });
    const own = varsFile(root, "chromium", mine);
    const another = varsFile(root, "chromium", other);
    const fixed = path.join(folder, ".dev.vars");
    const hadFixed = existsSync(fixed);
    try {
      writeFileSync(own, "PLACEHOLDER=this run\n");
      writeFileSync(another, "PLACEHOLDER=another run\n");
      if (!hadFixed) writeFileSync(fixed, "PLACEHOLDER=another run\n");
      const env = { ...process.env, BROWSER_TESTS_RUN_ID: mine };
      delete env.TEST_WORKER_INDEX;
      const configUrl = new URL("../browser-tests/playwright.config.mjs", import.meta.url).href;
      const result = spawnSync(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(configUrl)});`], { cwd: root, env, encoding: "utf8", timeout: 120_000, windowsHide: true });
      assert.equal(result.status, 0, "the config loaded and the process exited");
      assert.equal(existsSync(own), false, "this run's vars file is removed at exit");
      assert.equal(existsSync(another), true, "another run's vars file is left alone");
      assert.equal(existsSync(fixed), true, "a .dev.vars of another run is left alone");
    } finally {
      rmSync(own, { force: true });
      rmSync(another, { force: true });
      if (!hadFixed) rmSync(fixed, { force: true });
    }
  });

  it("makes each project's administrator recovery email, code and secret once per run, the JSON's hash that of the code (D-13)", () => {
    // The check runs inside the child, which prints only "ok" or what failed: never a code or hash.
    const configUrl = new URL("../browser-tests/playwright.config.mjs", import.meta.url).href;
    const scriptUrl = new URL("../scripts/recover-administrator.mjs", import.meta.url).href;
    const env = { ...process.env, BROWSER_TESTS_RUN_ID: randomBytes(8).toString("hex") };
    delete env.TEST_WORKER_INDEX;
    for (const name of Object.keys(env)) if (/^ADMIN_RECOVERY/i.test(name) || name === "BROWSER_TESTS_RUN_START") delete env[name];
    const script = `
      const before = Date.now();
      const config = await import(${JSON.stringify(configUrl)});
      const { recoveryCodeHash } = await import(${JSON.stringify(scriptUrl)});
      const problems = [];
      const seen = new Set();
      for (const project of ["chromium", "webkit-iphone"]) {
        const first = config.adminRecoveryForTests(project);
        const again = await import(${JSON.stringify(configUrl)} + "?again").then((module) => module.adminRecoveryForTests(project));
        const secret = JSON.parse(first.json);
        if (Object.keys(secret).sort().join() !== "codeHash,email,expiresAt,v" || secret.v !== 1) problems.push(project + ": keys");
        if (secret.email !== first.email || first.email !== \`recover-admin-\${process.env.BROWSER_TESTS_RUN_ID}-\${project}@harbourside.example\`) problems.push(project + ": email");
        if (secret.codeHash !== recoveryCodeHash(first.code)) problems.push(project + ": hash");
        if (!/^[A-HJ-NP-Z2-9]{24}$/.test(first.code)) problems.push(project + ": code shape");
        const start = Number(process.env.BROWSER_TESTS_RUN_START);
        if (!(start >= before && start <= Date.now()) || secret.expiresAt !== start + 65 * 60_000 || first.expiresAt !== secret.expiresAt) problems.push(project + ": expiry");
        if (again.code !== first.code || again.json !== first.json) problems.push(project + ": not kept for the run");
        seen.add(first.code);
      }
      if (seen.size !== 2) problems.push("projects share a code");
      // Only each project's second sign-in server is given its project's secret (D-13); every other
      // server gets an empty value.
      for (const server of config.default.webServer) {
        const given = server.env.ADMIN_RECOVERY_FOR_TESTS;
        const owner = ["chromium", "webkit-iphone"].find((project) => server.command.includes(" " + project + "-signin-b "));
        const wanted = owner ? config.adminRecoveryForTests(owner).json : "";
        if (given !== wanted) problems.push("a server's recovery secret is not its own: " + server.command.split(" ")[2]);
      }
      if (config.default.webServer.filter((server) => server.env.ADMIN_RECOVERY_FOR_TESTS !== "").length !== 2) problems.push("not exactly two servers have a secret");
      process.stdout.write(problems.length ? problems.join("; ") : "ok");
    `;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: root, env, encoding: "utf8", timeout: 120_000, windowsHide: true });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, "ok");
  });

  it("gives EMAIL_STAND_IN to each project's second sign-in server alone, on a port fixed for that project and used by no server (story 1.17, D-18)", () => {
    const configUrl = new URL("../browser-tests/playwright.config.mjs", import.meta.url).href;
    const env = { ...process.env, BROWSER_TESTS_RUN_ID: randomBytes(8).toString("hex") };
    delete env.TEST_WORKER_INDEX;
    for (const name of Object.keys(env)) if (/^EMAIL_STAND_IN/i.test(name)) delete env[name];
    const script = `
      const config = await import(${JSON.stringify(configUrl)});
      const problems = [];
      const ports = new Set();
      for (const project of ["chromium", "webkit-iphone"]) {
        const port = config.emailStandInPort(project);
        if (!Number.isInteger(port) || port < 1024 || port > 65535) problems.push(project + ": port");
        ports.add(port);
      }
      if (ports.size !== 2) problems.push("the projects share a stand-in port");
      for (const server of config.default.webServer) {
        const [, , id, port] = server.command.split(" ");
        if (ports.has(Number(port)) || ports.has(Number(port) + 1000)) problems.push("a server uses a stand-in port: " + id);
        const owner = ["chromium", "webkit-iphone"].find((project) => id === project + "-signin-b");
        const wanted = owner ? "http://127.0.0.1:" + config.emailStandInPort(owner) : "";
        if (server.env.EMAIL_STAND_IN_FOR_TESTS !== wanted) problems.push("a server's stand-in is not its own: " + id);
      }
      process.stdout.write(problems.length ? problems.join("; ") : "ok");
    `;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: root, env, encoding: "utf8", timeout: 120_000, windowsHide: true });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "ok");
  });

  it("makes this run's certificates only as a server starts, so that reading the configuration needs no openssl, and names them to each project's second sign-in server alone (story 1.18, D-17)", () => {
    const configUrl = new URL("../browser-tests/playwright.config.mjs", import.meta.url).href;
    // A folder named as made by another process stands for the certificates: none is made here.
    const folder = mkdtempSync(path.join(tmpdir(), "site-studio-mail-"));
    const env = { ...process.env, BROWSER_TESTS_RUN_ID: randomBytes(8).toString("hex") };
    delete env.TEST_WORKER_INDEX;
    for (const name of Object.keys(env)) if (/^SITE_STUDIO_TEST_/i.test(name)) delete env[name];
    const script = `
      const { default: config } = await import(${JSON.stringify(configUrl)});
      const problems = [];
      if (process.env.SITE_STUDIO_TEST_CERTIFICATES !== undefined) problems.push("made as the configuration was read");
      process.env.SITE_STUDIO_TEST_CERTIFICATES = ${JSON.stringify(folder)};
      for (const server of config.webServer) {
        const id = server.command.split(" ")[2];
        const wanted = id.endsWith("-signin-b") ? ${JSON.stringify(path.join(folder, "authority.crt"))} : "";
        if ({ ...server.env }.MAIL_AUTHORITY_FOR_TESTS !== wanted) problems.push(id);
      }
      process.stdout.write(problems.length ? problems.join("; ") : "ok");
    `;
    try {
      const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: root, env, encoding: "utf8", timeout: 120_000, windowsHide: true });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, "ok");
      assert.equal(existsSync(folder), true, "a process that did not make the folder leaves it");
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("deletes the certificates only in the process that made them (story 1.18, D-17)", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "site-studio-mail-"));
    const moduleUrl = new URL("../server-tests/test-certificates.mjs", import.meta.url).href;
    const script = `const { deleteCertificates } = await import(${JSON.stringify(moduleUrl)}); deleteCertificates();`;
    const run = (maker) => spawnSync(process.execPath, ["--input-type=module", "-e", `${maker === "own" ? "process.env.SITE_STUDIO_TEST_CERTIFICATES_MAKER = String(process.pid);" : ""}${script}`], {
      cwd: root, env: { ...process.env, SITE_STUDIO_TEST_CERTIFICATES: folder, SITE_STUDIO_TEST_CERTIFICATES_MAKER: "1" }, encoding: "utf8", timeout: 120_000, windowsHide: true,
    });
    try {
      assert.equal(run("another").status, 0);
      assert.equal(existsSync(folder), true);
      assert.equal(run("own").status, 0);
      assert.equal(existsSync(folder), false);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("replaces an inherited run id that is not one, so it never reaches a path the exit hook removes (review layer, round 1)", () => {
    const configUrl = new URL("../browser-tests/playwright.config.mjs", import.meta.url).href;
    for (const inherited of ["../../outside", "0123456789ABCDEF", ""]) {
      const env = { ...process.env, BROWSER_TESTS_RUN_ID: inherited };
      delete env.TEST_WORKER_INDEX;
      const script = `await import(${JSON.stringify(configUrl)}); process.stdout.write(process.env.BROWSER_TESTS_RUN_ID);`;
      const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: root, env, encoding: "utf8", timeout: 120_000, windowsHide: true });
      assert.equal(result.status, 0);
      assert.match(result.stdout, RUN_ID_PATTERN, "the run id used is a fresh valid one");
    }
  });
});
