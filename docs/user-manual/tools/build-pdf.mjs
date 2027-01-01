// node build-pdf.mjs: builds ../Site-Survey-Design-User-Manual.pdf from the chapters.
// Needs only what site-studio already installs: Playwright's Chromium prints the pages, and
// pdfjs-dist reads the first print back to find the page number of every heading.
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as pdfjs from "../../../site-studio/node_modules/pdfjs-dist/legacy/build/pdf.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MANUAL = join(HERE, "..");
const require = createRequire(join(MANUAL, "..", "..", "site-studio", "package.json"));
const { chromium } = require("@playwright/test");

const OUTPUT = join(MANUAL, "Site-Survey-Design-User-Manual.pdf");
const EDITION = readFileSync(join(MANUAL, "README.md"), "utf8").match(/^Edition: (.+)$/m)?.[1];
if (!EDITION) throw new Error("README.md has no line that starts with \"Edition: \".");
const CHAPTERS = readdirSync(MANUAL).filter((name) => /^\d\d-.+\.md$/.test(name)).sort();

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// The heading ids GitHub makes, so that the same links work in both places.
const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s/g, "-");
const idOf = (file, anchor) => `${file.slice(0, 2)}-${anchor}`;
const headings = [];
const problems = [];
const links = [];

function inline(text, file) {
  const kept = [];
  // Private-use characters mark where a piece of code goes back in; no chapter contains them.
  const keep = (html) => `\uE000${kept.push(html) - 1}\uE001`;
  let html = text.replace(/`([^`]+)`/g, (_, code) => keep(`<code>${escape(code)}</code>`));
  html = escape(html);
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, target) => {
    if (/^https?:/.test(target)) return `${label}`;
    const [path, anchor] = target.split("#");
    const to = path || file;
    const first = headings.find((heading) => heading.file === to && heading.level === 1);
    const id = anchor ? idOf(to, anchor) : first?.id;
    links.push({ file, target, id });
    return `<a href="#${id}">${label}</a>`;
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  return html.replace(/\uE000(\d+)\uE001/g, (_, index) => kept[Number(index)]);
}

/** The part of Markdown the chapters use: headings, paragraphs, lists, tables, quotes, code and pictures. */
function blocks(lines, file) {
  let html = "";
  for (let at = 0; at < lines.length;) {
    const line = lines[at];
    if (!line.trim()) { at += 1; continue; }
    if (/^```/.test(line)) {
      const end = lines.findIndex((other, index) => index > at && /^```/.test(other));
      if (end < 0) throw new Error(`${file}: a code block is not closed.`);
      html += `<pre>${escape(lines.slice(at + 1, end).join("\n"))}</pre>`; at = end + 1; continue;
    }
    const heading = /^(#{1,4}) (.+)$/.exec(line);
    if (heading) { html += `<h${heading[1].length} id="${idOf(file, slug(heading[2]))}">${inline(heading[2], file)}</h${heading[1].length}>`; at += 1; continue; }
    const picture = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line.trim());
    if (picture) {
      const path = join(MANUAL, picture[2]);
      if (!existsSync(path)) problems.push(`${file}: no picture ${picture[2]}`);
      const phone = /-phone\.png$/.test(path) ? " phone" : "";
      html += `<figure class="${phone}"><img src="${pathToFileURL(path).href}" alt="${escape(picture[1])}"><figcaption>${escape(picture[1])}</figcaption></figure>`; at += 1; continue;
    }
    if (/^>/.test(line)) {
      const quoted = [];
      while (at < lines.length && /^>/.test(lines[at])) quoted.push(lines[at++].replace(/^> ?/, ""));
      html += `<aside>${blocks(quoted, file)}</aside>`; continue;
    }
    if (/^\|/.test(line)) {
      const rows = [];
      while (at < lines.length && /^\|/.test(lines[at])) rows.push(lines[at++].trim().slice(1, -1).split("|").map((cell) => inline(cell.trim(), file)));
      const [head, , ...body] = rows;
      html += `<table class="columns-${head.length}"><thead><tr>${head.map((cell) => `<th>${cell}</th>`).join("")}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table>`; continue;
    }
    const item = /^(\d+\.|-) /.exec(line);
    if (item) {
      const ordered = item[1] !== "-";
      const start = ordered ? Number.parseInt(item[1], 10) : 1;
      const items = [];
      // The width of the item's own marker: what belongs to it is indented by that much, 4 from item 10 on.
      let indent = 0;
      while (at < lines.length) {
        const next = /^(\d+\.|-) (.*)$/.exec(lines[at]);
        if (next && (next[1] !== "-") === ordered) { items.push([next[2]]); indent = next[1].length + 1; at += 1; continue; }
        if (/^ {2,}\S/.test(lines[at])) { items.at(-1).push(lines[at].replace(new RegExp(`^ {1,${indent}}`), "")); at += 1; continue; }
        if (!lines[at].trim() && /^( {2,}\S|(\d+\.|-) )/.test(lines[at + 1] ?? "")) { items.at(-1).push(""); at += 1; continue; }
        break;
      }
      html += `<${ordered ? `ol start="${start}"` : "ul"}>${items.map((part) => `<li>${blocks(part, file)}</li>`).join("")}</${ordered ? "ol" : "ul"}>`; continue;
    }
    const text = [];
    while (at < lines.length && lines[at].trim() && !/^(#{1,4} |```|>|\||!\[|(\d+\.|-) )/.test(lines[at])) text.push(lines[at++].trim());
    if (text.length === 0) throw new Error(`${file}: cannot read this line: ${line}`);
    html += `<p>${inline(text.join(" "), file)}</p>`;
  }
  return html;
}

const sources = CHAPTERS.map((file) => ({ file, lines: readFileSync(join(MANUAL, file), "utf8").split(/\r?\n/) }));
for (const { file, lines } of sources) {
  let code = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) code = !code;
    const heading = code ? null : /^(#{1,4}) (.+)$/.exec(line);
    if (heading) headings.push({ file, level: heading[1].length, text: heading[2], id: idOf(file, slug(heading[2])) });
  }
}
const body = sources.map(({ file, lines }) => `<section class="chapter">${blocks(lines, file)}</section>`).join("");
const ids = new Set(headings.map((heading) => heading.id));
for (const link of links) if (!ids.has(link.id)) problems.push(`${link.file}: the link ${link.target} leads nowhere`);
if (problems.length) throw new Error(`The manual was not built:\n${problems.join("\n")}`);

const STYLE = `
  @page { size: A4; margin: 20mm 18mm 20mm; }
  @page :first { margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 10.5pt/1.5 "Segoe UI", "Helvetica Neue", Arial, sans-serif; color: #17231f; }
  .cover { height: 296mm; padding: 70mm 24mm 24mm; background: #007f73; color: #fff; display: flex; flex-direction: column; break-after: page; print-color-adjust: exact; }
  .cover h1 { font-size: 38pt; line-height: 1.1; margin: 0 0 6mm; color: #fff; }
  .cover p { font-size: 15pt; margin: 0 0 3mm; } .cover .edition { margin-top: auto; font-size: 10.5pt; }
  .contents { break-after: page; } .contents h1 { font-size: 22pt; margin: 0 0 6mm; }
  .contents a { display: flex; gap: 2mm; color: inherit; text-decoration: none; padding: .55mm 0; }
  .contents a i { flex: 1; border-bottom: 1px dotted #9aaaa5; margin-bottom: 1.4mm; }
  .contents .level-1 { font-weight: 600; margin-top: 2.6mm; break-after: avoid; } .contents .level-2 { padding-left: 7mm; }
  .chapter { break-before: page; } .contents + .chapter { break-before: auto; }
  h1, h2, h3, h4 { line-height: 1.25; break-after: avoid; color: #0f3d36; }
  h1 { font-size: 22pt; margin: 0 0 6mm; } h2 { font-size: 15pt; margin: 9mm 0 2.5mm; } h3 { font-size: 12pt; margin: 6mm 0 2mm; }
  p, ul, ol { margin: 0 0 3mm; } li { margin-bottom: 1.2mm; } li > p { margin-bottom: 1.2mm; } p { orphans: 3; widows: 3; }
  a { color: #006a60; }
  code { font: 9pt Consolas, "Courier New", monospace; background: #eef3f1; padding: .3mm 1mm; border-radius: 1mm; overflow-wrap: anywhere; }
  pre { font: 8.8pt/1.45 Consolas, "Courier New", monospace; background: #eef3f1; padding: 3mm; border-radius: 1.5mm; white-space: pre-wrap; overflow-wrap: anywhere; break-inside: avoid; margin: 1.5mm 0 3mm; }
  aside { border-left: 1.2mm solid #b7791f; background: #fdf6e7; padding: 3mm 4mm .5mm; margin: 0 0 4mm; break-inside: avoid; }
  table { width: 100%; border-collapse: collapse; margin: 1mm 0 5mm; font-size: 9.5pt; line-height: 1.4; }
  th { text-align: left; background: #e6efec; } th, td { border: 1px solid #c8d4d0; padding: 1.6mm 2.2mm; vertical-align: top; }
  tr { break-inside: avoid; } thead { display: table-header-group; } .columns-2 th:first-child { width: 42%; }
  figure { margin: 2mm 0 5mm; break-inside: avoid; } img { display: block; max-width: 100%; max-height: 105mm; border: 1px solid #c8d4d0; border-radius: 1.5mm; }
  .phone img { max-height: 100mm; } figcaption { font-size: 8.8pt; color: #4b5b56; margin-top: 1.2mm; }
`;
const page = (numbers) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Site Survey Design: User manual</title><style>${STYLE}</style>
  <div class="cover"><h1>Site Survey Design</h1><p>User manual</p><p style="font-size:11.5pt">For the people who install it, look after it, and use it</p><p class="edition">Edition: ${escape(EDITION)}</p></div>
  <nav class="contents"><h1>Contents</h1>${headings.filter((heading) => heading.level < 3).map((heading) => `<a class="level-${heading.level}" href="#${heading.id}"><span>${escape(heading.text)}</span><i></i><span>${numbers.get(heading.id) ?? "00"}</span></a>`).join("")}</nav>${body}</html>`;

const browser = await chromium.launch();
try {
  const tab = await browser.newPage();
  const temporary = join(MANUAL, ".build.html");
  const print = async (numbers) => {
    writeFileSync(temporary, page(numbers));
    try { await tab.goto(pathToFileURL(temporary).href, { waitUntil: "load" }); } finally { rmSync(temporary, { force: true }); }
    return tab.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true, displayHeaderFooter: true, headerTemplate: "<span></span>",
      footerTemplate: '<div style="width:100%;padding:0 18mm;font:8pt Segoe UI,Arial,sans-serif;color:#4b5b56;display:flex;justify-content:space-between"><span>Site Survey Design: User manual</span><span class="pageNumber"></span></div>' });
  };
  const numbersIn = async (pdf) => {
    const document = await pdfjs.getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
    const numbers = new Map();
    for (const { id } of headings) {
      const target = await document.getDestination(id);
      if (target) numbers.set(id, (await document.getPageIndex(target[0])) + 1);
    }
    return { numbers, pages: document.numPages };
  };
  const first = await numbersIn(await print(new Map()));
  const pdf = await print(first.numbers);
  const second = await numbersIn(pdf);
  for (const { id, level } of headings) if (level < 3 && (!second.numbers.has(id) || second.numbers.get(id) !== first.numbers.get(id))) throw new Error(`The page number of ${id} did not settle.`);
  writeFileSync(OUTPUT, pdf);
  console.log(`Built ${OUTPUT}: ${second.pages} pages, ${CHAPTERS.length} chapters, ${(pdf.length / 1_048_576).toFixed(1)} MB.`);
} finally { await browser.close(); }
