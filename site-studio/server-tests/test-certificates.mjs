// Certificates for the throwaway mail server of the server and browser tests (story 1.18, builds 1b and 6;
// D-17), made with `openssl` for one run only, in a temporary folder that is deleted afterwards, unless the
// process is killed by a signal, which leaves it behind. Nothing here is kept in the repository.
//
// - "good" names `localhost`, `127.0.0.1` and `::1`; "other" names another host. Both come from the authority
//   the runtime is told to trust (`NODE_EXTRA_CA_CERTS`, vitest.config.mjs and browser-tests/serve.mjs). "untrusted" names the same as
//   "good" and comes from a second authority that nothing trusts.
// - The authorities' keys are deleted as soon as the certificates are made.
// - The folder is deleted only by the process that made it: as its mail server stops (smtp-stand-in.mjs), and
//   when the process ends without that. Playwright's workers inherit the folder's name and start the mail
//   server themselves, so stopping it there leaves the folder to the run.
import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** The environment variables that carry the folder from the configuration to the mail server, and the id of the process that made it. */
const FOLDER_VARIABLE = "SITE_STUDIO_TEST_CERTIFICATES";
const MAKER_VARIABLE = "SITE_STUDIO_TEST_CERTIFICATES_MAKER";
const FOLDER_PREFIX = "site-studio-mail-";

const SERVER_NAMES = "DNS:localhost,IP:127.0.0.1,IP:::1";
const CERTIFICATES = {
  good: { authority: "authority", names: SERVER_NAMES },
  other: { authority: "authority", names: "DNS:other.test" },
  untrusted: { authority: "second-authority", names: SERVER_NAMES },
};

/** `openssl` on the PATH, else the one Git for Windows brings. */
function openssl() {
  const besideGit = [process.env.ProgramFiles, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs")]
    .filter(Boolean)
    .flatMap((folder) => ["usr", "mingw64"].map((part) => path.join(folder, "Git", part, "bin", "openssl.exe")))
    .filter((file) => existsSync(file));
  for (const command of ["openssl", ...besideGit]) {
    try {
      execFileSync(command, ["version"], { stdio: "ignore" });
      return command;
    } catch {
      // Not this one.
    }
  }
  throw new Error("These tests need `openssl`, to make certificates for this run. It is not on the PATH, nor beside Git for Windows.");
}

function makeCertificates(folder) {
  const command = openssl();
  const file = (name) => path.join(folder, name);
  // Our own configuration, so that none installed on this machine is read.
  writeFileSync(file("openssl.cnf"), "[req]\ndistinguished_name=name\nprompt=no\n[name]\n[authority]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\nsubjectKeyIdentifier=hash\n");
  const run = (...args) => execFileSync(command, args, { cwd: folder, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, OPENSSL_CONF: file("openssl.cnf") } });
  const key = (name) => {
    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    writeFileSync(file(`${name}.key`), privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  };
  for (const name of ["authority", "second-authority"]) {
    key(name);
    run("req", "-x509", "-new", "-config", "openssl.cnf", "-extensions", "authority", "-key", `${name}.key`, "-out", `${name}.crt`, "-days", "2", "-subj", `/CN=Site Studio test ${name}`);
  }
  Object.entries(CERTIFICATES).forEach(([name, { authority, names }], at) => {
    key(name);
    writeFileSync(file(`${name}.ext`), `subjectAltName=${names}\nextendedKeyUsage=serverAuth\n`);
    run("req", "-new", "-config", "openssl.cnf", "-key", `${name}.key`, "-out", `${name}.csr`, "-subj", `/CN=${name}`);
    run("x509", "-req", "-in", `${name}.csr`, "-CA", `${authority}.crt`, "-CAkey", `${authority}.key`, "-set_serial", String(at + 2), "-days", "2", "-extfile", `${name}.ext`, "-out", `${name}.crt`);
  });
  for (const name of ["authority", "second-authority"]) rmSync(file(`${name}.key`));
}

/** Makes this run's certificates, or finds them made, and answers the file of the authority to trust. */
export function trustedAuthority() {
  if (!process.env[FOLDER_VARIABLE]) {
    const folder = mkdtempSync(path.join(realpathSync(tmpdir()), FOLDER_PREFIX));
    process.once("exit", () => deleteFolder(folder));
    makeCertificates(folder);
    // Only now: after a failure the next load tries again and fails with the same cause.
    process.env[FOLDER_VARIABLE] = folder;
    process.env[MAKER_VARIABLE] = String(process.pid);
  }
  return path.join(process.env[FOLDER_VARIABLE], "authority.crt");
}

/** One certificate with its key, as Node's `tls` takes them. */
export function certificate(name) {
  const read = (ending) => readFileSync(path.join(process.env[FOLDER_VARIABLE], `${name}.${ending}`));
  return { key: read("key"), cert: read("crt") };
}

export const CERTIFICATE_NAMES = Object.keys(CERTIFICATES);

function deleteFolder(folder) {
  // Only ever a folder made here, also if the variables were preset by someone.
  if (path.basename(folder).startsWith(FOLDER_PREFIX)) rmSync(folder, { recursive: true, force: true });
}

/** Deletes this run's folder, in the process that made it; nothing in any other. */
export function deleteCertificates() {
  if (process.env[MAKER_VARIABLE] !== String(process.pid)) return;
  if (process.env[FOLDER_VARIABLE]) deleteFolder(process.env[FOLDER_VARIABLE]);
  delete process.env[FOLDER_VARIABLE];
  delete process.env[MAKER_VARIABLE];
}
