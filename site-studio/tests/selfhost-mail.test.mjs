// The private mail server's setting in the self-hosted image (story 2.21, part 4; D-8), without Docker: the one
// address it takes, the authority's file, the configuration the start writes, and that no refusal quotes a value.
// What the setting opens in the runtime is checked by `npm run smoke:selfhost-image -- settings`.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { LINES } from "../deploy/selfhost/start/lines.mjs";
import { mailAddress, mailConfiguration, readMailAuthority } from "../deploy/selfhost/start/mail.mjs";
import { withAddress, withBlock, withCertificate, withoutCertificate } from "../deploy/selfhost/start/network.mjs";
import { prepare } from "../deploy/selfhost/start/prepare.mjs";
import { runtimeCommand } from "../deploy/selfhost/start/runtime.mjs";
import { readSettings } from "../deploy/selfhost/start/settings.mjs";

const delivered = (name) => readFileSync(new URL(`../deploy/selfhost/${name}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const config = delivered("config.capnp");
const noOpenssl = spawnSync("openssl", ["version"]).status !== 0 && "needs openssl";
const noFlock = spawnSync("flock", ["--version"]).status !== 0 && "needs the flock program (Linux)";
const noLinks = process.platform === "win32" && "needs links that any user can make";

let work = null;
/** Two made-up authorities' certificates, and a key, made for this run. */
let first = "";
let second = "";
before(() => {
  work = mkdtempSync(path.join(tmpdir(), "selfhost-mail-"));
  if (noOpenssl) return;
  writeFileSync(path.join(work, "openssl.cnf"), "[req]\ndistinguished_name=name\nprompt=no\n[name]\n");
  const make = (name) => {
    execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes", "-config", "openssl.cnf", "-keyout", `${name}.key`, "-out", `${name}.crt`, "-days", "2", "-subj", `/CN=${name}`], { cwd: work, stdio: "ignore", env: { ...process.env, OPENSSL_CONF: path.join(work, "openssl.cnf") } });
    return readFileSync(path.join(work, `${name}.crt`), "utf8");
  };
  first = make("first");
  second = make("second");
});
after(() => rmSync(work, { recursive: true, force: true }));

function folder(t) {
  const made = mkdtempSync(path.join(work, "t-"));
  t.after(() => rmSync(made, { recursive: true, force: true }));
  return made;
}

describe("PRIVATE_MAIL_SERVER", () => {
  test("one address, written anew with the prefix that allows it alone", () => {
    for (const [value, address] of [
      ["10.1.2.3", "10.1.2.3/32"],
      ["192.168.0.9", "192.168.0.9/32"],
      ["100.64.0.1", "100.64.0.1/32"],
      ["fd00::25", "fd00::25/128"],
      ["FD00:0:0:0:0:0:0:25", "fd00::25/128"],
    ]) {
      assert.deepEqual(mailAddress(value), { ok: true, address }, value);
    }
    assert.equal(readSettings({ SITE_HOST: "a.example", PRIVATE_MAIL_SERVER: "10.1.2.3" }).settings.mailServer, "10.1.2.3/32");
    assert.equal(readSettings({ SITE_HOST: "a.example", PRIVATE_MAIL_SERVER: "" }).settings.mailServer, null);
  });

  test("a range, a name, two addresses, another spelling or an address of no other machine is refused, without the value", () => {
    const wrong = [
      "10.9.8.0/24", "10.9.8.3/32", "fd00::/8", "mail.internal.example", "public", "private", "local", "network",
      "10.9.8.3,10.9.8.4", "10.9.8.3 10.9.8.4", " 10.9.8.3", "10.9.8.3;x", '10.9.8.3"],', "[fd00::25]", "fe80::1%eth0",
      "010.9.8.3", "10.9.8", "10.9", "167838211", "0x0a010203", "10.9.8.256", "10.9.8.3.", "10.9.8.3:25",
      "127.0.0.1", "127.9.9.9", "0.0.0.0", "0.1.2.3", "169.254.169.254", "224.0.0.1", "255.255.255.255",
      "::", "::1", "0:0:0:0:0:0:0:1", "::10.9.8.3", "::ffff:10.9.8.3", "::FFFF:0a01:0203", "0:0:0:0:0:ffff:127.0.0.1", "fe80::1", "febf::1", "ff02::1",
    ];
    for (const value of wrong) {
      const read = readSettings({ SITE_HOST: "a.example", PRIVATE_MAIL_SERVER: value });
      assert.equal(read.ok, false, value);
      assert.equal(read.setting, "PRIVATE_MAIL_SERVER", value);
      assert.ok(!LINES.setting(read.setting, read.problem).includes(value.trim()) || ["public", "private", "local", "network"].includes(value), `${value}: ${read.problem}`);
    }
  });
});

describe("authorities/mail-authority.pem", { skip: noOpenssl }, () => {
  test("no file is no certificate; each certificate of the file is written anew, with nothing around it", (t) => {
    const file = path.join(folder(t), "mail-authority.pem");
    assert.deepEqual(readMailAuthority(file), { ok: true, certificates: [] });
    writeFileSync(file, `subject=first")]\n${first.replaceAll("\n", "\r\n")}\ntext between\n${second}`);
    const read = readMailAuthority(file);
    assert.deepEqual(read.certificates, [first, second]);
  });

  test("a file that is no certificate, holds a key, or cannot be used is refused, without its content", { skip: noLinks }, (t) => {
    const marker = randomBytes(12).toString("hex");
    const key = readFileSync(path.join(work, "first.key"), "utf8");
    for (const [what, make] of [
      ["no_certificate", (file) => writeFileSync(file, `${marker}\n`)],
      ["bad_certificate", (file) => writeFileSync(file, `-----BEGIN CERTIFICATE-----\n${marker}\n-----END CERTIFICATE-----\n`)],
      ["holds_key", (file) => writeFileSync(file, first + key)],
      ["not_a_file", (file) => mkdirSync(file)],
      ["too_large", (file) => writeFileSync(file, "x".repeat(1024 * 1024 + 1))],
      ["link_outside", (file) => symlinkSync(`${file}.elsewhere`, file)],
    ]) {
      const file = path.join(folder(t), "mail-authority.pem");
      make(file);
      const read = readMailAuthority(file);
      assert.equal(read.fault, what);
      const line = LINES.mailAuthority(read);
      assert.match(line, /^The server did not start\. authorities\/mail-authority\.pem /);
      assert.ok(!line.includes(marker) && !line.includes(key.split("\n")[1]), line);
    }
  });
});

describe("the configuration the start writes", () => {
  const embed = 'embed "../../dist/worker/index.js"';
  const byHand = (text) => text.replace(embed, 'embed "/dist/worker/index.js"');

  test("is the block as the README's way turns it on, but for where the bundle is named", () => {
    const on = withAddress(withBlock(config), "10.1.2.3/32");
    assert.equal(mailConfiguration(config, "10.1.2.3/32", 1), byHand(withCertificate(on, "mail-authority.pem")));
    assert.equal(mailConfiguration(config, "10.1.2.3/32", 0), byHand(withoutCertificate(on)));
    const two = mailConfiguration(config, "fd00::25/128", 2);
    assert.match(two, /\n\s*trustedCertificates = \[embed "mail-authority\.pem", embed "mail-authority-2\.pem"\],\n/);
    assert.match(two, /\n\s*allow = \["public", "fd00::25\/128"\],\n\s*tlsOptions = \(\n\s*trustBrowserCas = true,\n/);
  });

  test("is not written without the setting: the image's own is served, and private addresses stay refused", { skip: noFlock }, async (t) => {
    const { paths, start, said } = place(t);
    const { configuration, settings } = await start({ SITE_HOST: "a.example" });
    assert.equal(configuration, null);
    assert.equal(existsSync(paths.generated), false);
    assert.ok(!said.join("\n").includes("PRIVATE_MAIL_SERVER"));
    const command = runtimeCommand({ paths, settings, code: null, configuration });
    assert.equal(command.args[1], paths.config);
    assert.ok(!command.args.includes("--import-path"));
  });

  test("is written into the memory folder, made anew each start, and handed to the runtime", { skip: noFlock || noOpenssl }, async (t) => {
    const { paths, start, said } = place(t);
    writeFileSync(path.join(paths.authorities, "mail-authority.pem"), first);
    mkdirSync(paths.generated);
    writeFileSync(path.join(paths.generated, "left-over"), "");
    const { configuration, settings } = await start({ SITE_HOST: "a.example", PRIVATE_MAIL_SERVER: "10.1.2.3" });
    assert.deepEqual(readdirSync(paths.generated).sort(), ["config.capnp", "image.capnp", "mail-authority.pem"]);
    assert.equal(readFileSync(path.join(paths.generated, "config.capnp"), "utf8"), mailConfiguration(config, "10.1.2.3/32", 1));
    assert.equal(readFileSync(path.join(paths.generated, "mail-authority.pem"), "utf8"), first);
    assert.equal(configuration.config, path.join(paths.generated, "image.capnp"));
    assert.ok(said.includes(LINES.mailServer("10.1.2.3/32", 1)));
    const { args } = runtimeCommand({ paths, settings, code: null, configuration });
    assert.deepEqual(args.slice(0, 4), ["serve", configuration.config, "--import-path", configuration.importPath]);
    assert.equal(path.join(configuration.importPath, "dist", "worker", "index.js"), paths.bundle);
  });

  test("a folder authorities/ that is closed to the server stops only a start that needs it", { skip: noFlock || (process.getuid?.() === 0 && "needs a user other than root") }, async (t) => {
    const { paths, start } = place(t);
    chmodSync(paths.authorities, 0);
    try {
      await assert.rejects(start({ SITE_HOST: "a.example", PRIVATE_MAIL_SERVER: "10.1.2.3" }), { message: LINES.mailAuthority({ fault: "closed_folder" }) });
      assert.equal((await start({ SITE_HOST: "a.example" })).configuration, null);
    } finally {
      chmodSync(paths.authorities, 0o755);
    }
  });

  test("a certificate without an address, or a file that is none, ends the start before the records", { skip: noFlock || noOpenssl }, async (t) => {
    for (const [content, env, line] of [
      [first, {}, LINES.mailAuthorityAlone],
      ["nothing\n", { PRIVATE_MAIL_SERVER: "10.1.2.3" }, LINES.mailAuthority({ fault: "no_certificate" })],
    ]) {
      const { paths, start } = place(t);
      writeFileSync(path.join(paths.authorities, "mail-authority.pem"), content);
      await assert.rejects(start({ SITE_HOST: "a.example", ...env }), { message: line });
      assert.deepEqual(readdirSync(paths.records), []);
    }
  });
});

/** The folders of one start, as the image has them. */
function place(t) {
  const root = folder(t);
  const paths = {
    records: path.join(root, "records"),
    socketFolder: path.join(root, "run"),
    socket: path.join(root, "run", "app.sock"),
    bundle: path.join(root, "app", "dist", "worker", "index.js"),
    config: path.join(root, "app", "deploy", "selfhost", "image.capnp"),
    authorities: path.join(root, "authorities"),
    generated: path.join(root, "generated"),
    decided: path.join(root, "decided"),
    mountinfo: path.join(root, "mountinfo"),
  };
  for (const made of [paths.records, paths.socketFolder, paths.authorities, path.dirname(paths.bundle), path.dirname(paths.config)]) mkdirSync(made, { recursive: true });
  writeFileSync(paths.bundle, "export default {};");
  writeFileSync(paths.config, delivered("image.capnp"));
  writeFileSync(path.join(path.dirname(paths.config), "config.capnp"), config);
  writeFileSync(paths.mountinfo, `2 1 0:1 / ${paths.records} rw - ext4 /dev/x rw\n`);
  const said = [];
  return { paths, said, start: (env) => prepare({ env, paths, say: (line) => said.push(line) }) };
}
