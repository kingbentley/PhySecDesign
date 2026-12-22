// node start-installation.mjs <run file> <port>
// Starts a fresh local installation of the built application, with a stand-in email service on
// port + 50 that only writes messages to a file. Nothing leaves this computer except map pictures.
// Every value is made up for the run and written to the run file. Stop it with Ctrl+C.
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { appendFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [file, port] = process.argv.slice(2);
if (!file || !/^\d+$/.test(port ?? "")) throw new Error("Usage: node start-installation.mjs <run file> <port>");
const SITE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "site-studio");
const runFile = resolve(file);
const { generateRecoveryCode, recoveryCodeHash, recoverySecretValue } = await import(pathToFileURL(join(SITE, "scripts", "recover-administrator.mjs")).href);

const setupCode = Array.from(randomBytes(24), (byte) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[byte % 32]).join("");
const adminEmail = "alex.morgan@example.com";
const recoveryCode = generateRecoveryCode();
const recovery = recoverySecretValue({ email: adminEmail, codeHash: recoveryCodeHash(recoveryCode), expiresAt: Date.now() + 65 * 60_000 });
const mail = `${runFile}.mail.jsonl`;
writeFileSync(mail, "");
createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  appendFileSync(mail, `${body.replace(/\n/g, " ")}\n`);
  response.writeHead(200, { "content-type": "application/json" });
  response.end('{"id":"stand-in"}');
}).listen(Number(port) + 50, "127.0.0.1");
writeFileSync(runFile, JSON.stringify({ origin: `https://127.0.0.1:${port}`, setupCode, adminEmail, recoveryCode, mail }, null, 1));

const child = spawn(process.execPath, ["browser-tests/serve.mjs", `manual-${basename(runFile, ".json")}`, port, randomBytes(8).toString("hex")], {
  cwd: SITE, stdio: "inherit",
  env: { ...process.env, SETUP_CODE_FOR_TESTS: setupCode, DEPLOYMENT_KEY_FOR_TESTS: randomBytes(32).toString("base64url"), ADMIN_RECOVERY_FOR_TESTS: recovery, EMAIL_STAND_IN_FOR_TESTS: `http://127.0.0.1:${Number(port) + 50}` },
});
child.on("exit", (code) => process.exit(code ?? 1));
