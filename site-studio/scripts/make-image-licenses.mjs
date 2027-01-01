#!/usr/bin/env node
// The licence texts that the self-hosted images hold and that their bases do not (story 2.21, D-7, 11;
// E21-REQ-57), written into deploy/selfhost/licenses/:
// - caddy.txt: the Go standard library and every module that the pinned `caddy` program names itself, with the
//   LICENSE, NOTICE, COPYING and PATENTS files at the top of each module;
// - app-packages.txt: the same files of the packages that are in the built application;
// - workerd.txt: the licence of the runtime.
// Run from site-studio/ after `npm ci`, when a version changes:
//   docker run --rm --entrypoint caddy <the Caddy image of the Dockerfile> build-info | node scripts/make-image-licenses.mjs
// It downloads from proxy.golang.org, go.dev's source and GitHub, and needs `unzip`.
// tests/third-party-notices.test.mjs checks the packages and the versions, and the image check that caddy.txt
// names every module of the program in the image.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(site, "deploy", "selfhost", "licenses");
const LICENSE_FILE = /^(licen[sc]e|notice|copying|patents)([-._].*)?$/i;
const rule = "=".repeat(78);
const section = (title, files) => `${rule}\n${title}\n${rule}\n\n${files.map(([name, text]) => `--- ${name} ---\n\n${text.replaceAll("\r\n", "\n").trim()}\n`).join("\n")}\n`;

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

async function download(url) {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`${url} answered ${reply.status}.`);
  return Buffer.from(await reply.arrayBuffer());
}

/** A module path as the Go module proxy writes it: a capital letter is "!" and the small one. */
const escaped = (module) => module.replace(/[A-Z]/g, (letter) => `!${letter.toLowerCase()}`);

async function ofModule(module, version, folder) {
  const zip = path.join(folder, "module.zip");
  writeFileSync(zip, await download(`https://proxy.golang.org/${escaped(module)}/@v/${escaped(version)}.zip`));
  const top = `${module}@${version}/`;
  const names = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }).split("\n")
    .filter((name) => name.startsWith(top) && !name.slice(top.length).includes("/") && LICENSE_FILE.test(name.slice(top.length)))
    .sort();
  if (!names.some((name) => /\/(licen[sc]e|copying)/i.test(name))) throw new Error(`${module} ${version} holds no licence file at its top.`);
  return names.map((name) => [name.slice(top.length), execFileSync("unzip", ["-p", zip, name.replace(/[*?[\]\\]/g, "\\$&")], { encoding: "utf8" })]);
}

const info = readFileSync(0, "utf8").split("\n").map((line) => line.split("\t"));
const go = info.find(([kind]) => kind === "go")?.[1];
// A replaced module is built from what follows "=>".
const modules = [];
for (const [kind, module, version] of info) {
  if (kind === "dep") modules.push([module, version]);
  if (kind === "=>") modules[modules.length - 1] = [module, version];
}
if (!go || modules.length === 0) throw new Error("Give the output of `caddy build-info` on the standard input.");

const folder = mkdtempSync(path.join(tmpdir(), "image-licenses-"));
try {
  const goFiles = [];
  for (const name of ["LICENSE", "PATENTS"]) goFiles.push([name, (await download(`https://raw.githubusercontent.com/golang/go/${go}/${name}`)).toString("utf8")]);
  let caddy = "The licences of the program `caddy` in the web server's image: of the Go standard library and of each module\nthe program names (`caddy build-info`). Made by scripts/make-image-licenses.mjs.\n\n";
  caddy += section(`Go standard library ${go}`, goFiles);
  for (const [module, version] of modules) caddy += section(`${module} ${version}`, await ofModule(module, version, folder));
  writeFileSync(path.join(out, "caddy.txt"), caddy);

  const { packages } = JSON.parse(readFileSync(path.join(site, "package-lock.json"), "utf8"));
  const { dependencies } = JSON.parse(readFileSync(path.join(site, "package.json"), "utf8"));
  let app = "The licences of the packages in the built application. Made by scripts/make-image-licenses.mjs.\n\n";
  for (const name of [...Object.keys(dependencies), "scheduler"].sort()) {
    const at = path.join(site, "node_modules", name);
    const files = readdirSync(at).filter((file) => LICENSE_FILE.test(file)).sort().map((file) => [file, readFileSync(path.join(at, file), "utf8")]);
    // qrcode-generator ships no licence file: the notice at the head of its program, and the licence it names.
    if (files.length === 0 && name === "qrcode-generator") {
      const head = readFileSync(path.join(at, "dist", "qrcode.mjs"), "utf8").match(/^(?:\/\/.*\n)+/)[0];
      files.push(["the head of dist/qrcode.mjs", head], ["the MIT license that it names", MIT]);
    }
    if (files.length === 0) throw new Error(`${name} holds no licence file.`);
    app += section(`${name} ${packages[`node_modules/${name}`].version}`, files);
  }
  writeFileSync(path.join(out, "app-packages.txt"), app);

  const workerd = packages["node_modules/workerd"].version;
  const license = (await download(`https://raw.githubusercontent.com/cloudflare/workerd/v${workerd}/LICENSE`)).toString("utf8");
  writeFileSync(path.join(out, "workerd.txt"), `workerd ${workerd}, Cloudflare's runtime. Its own licence follows. The licences of the code compiled into the\nprogram (V8 and others) are not part of the package it comes from and are not collected here.\n\n${section(`workerd ${workerd}`, [["LICENSE", license]])}`);
  console.log(`${modules.length} modules, ${go}, workerd ${workerd}.`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
