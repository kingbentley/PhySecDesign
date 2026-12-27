// Drawings made for the browser tests (story 2.2): small PNGs of a size, and PDFs, one with a password. Kept out of any
// *.spec.mjs file, which Playwright would register as tests.
import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, check]);
};
/** A file to import: a PNG of `width` by `height` pixels, one dark square in it so that it can be seen. */
export function png(name, width, height) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);
  const rows = Buffer.alloc((width + 1) * height, 0xee);
  for (let y = 0; y < height; y += 1) {
    rows[y * (width + 1)] = 0;
    if (y > height / 3 && y < (2 * height) / 3) rows.fill(0x33, y * (width + 1) + 1 + Math.floor(width / 3), y * (width + 1) + 1 + Math.floor((2 * width) / 3));
  }
  const buffer = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
  return { name, mimeType: "image/png", buffer };
}

/** What the PDF standard pads a password with. */
const PADDING = Buffer.from("28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a", "hex");
const md5 = (...parts) => createHash("md5").update(Buffer.concat(parts)).digest();
function rc4(key, data) {
  const state = Array.from({ length: 256 }, (_, n) => n);
  for (let i = 0, j = 0; i < 256; i += 1) {
    j = (j + state[i] + key[i % key.length]) & 255;
    [state[i], state[j]] = [state[j], state[i]];
  }
  let [i, j] = [0, 0];
  return Buffer.from(data.map((byte) => {
    i = (i + 1) & 255;
    j = (j + state[i]) & 255;
    [state[i], state[j]] = [state[j], state[i]];
    return byte ^ state[(state[i] + state[j]) & 255];
  }));
}

/**
 * A PDF of `pages` landscape pages. With `password`, one that opens only with it (the standard security handler, revision
 * 2), for a password made up by the test.
 */
export function pdf(name, pages, password) {
  const id = md5(Buffer.from(name));
  const padded = password && Buffer.concat([Buffer.from(password), PADDING]).subarray(0, 32);
  const permissions = Buffer.from([0xfc, 0xff, 0xff, 0xff]);
  const owner = password && rc4(md5(padded).subarray(0, 5), padded);
  const key = password && md5(padded, owner, permissions, id).subarray(0, 5);
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, n) => `${3 + 2 * n} 0 R`).join(" ")}] >>`];
  for (let page = 0; page < pages; page += 1) {
    const number = 4 + 2 * page;
    const drawn = Buffer.from(`0.2 G 8 w 60 60 672 492 re S ${100 + 90 * page} 200 120 160 re f`);
    const stream = key ? rc4(md5(key, Buffer.from([number & 255, number >> 8, 0, 0, 0])).subarray(0, 10), drawn) : drawn;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << >> /Contents ${number} 0 R >>`);
    objects.push(Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`), stream, Buffer.from("\nendstream")]));
  }
  if (key) objects.push(`<< /Filter /Standard /V 1 /R 2 /P -4 /O <${owner.toString("hex")}> /U <${rc4(key, PADDING).toString("hex")}> >>`);
  const parts = [Buffer.from("%PDF-1.4\n")];
  let length = parts[0].length;
  const offsets = objects.map((object, n) => {
    const at = length;
    const written = Buffer.concat([Buffer.from(`${n + 1} 0 obj\n`), Buffer.from(object), Buffer.from("\nendobj\n")]);
    parts.push(written);
    length += written.length;
    return at;
  });
  const table = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  const encrypted = key ? ` /Encrypt ${objects.length} 0 R /ID [<${id.toString("hex")}><${id.toString("hex")}>]` : "";
  parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${encrypted} >>\nstartxref\n${length}\n%%EOF\n`));
  return { name, mimeType: "application/pdf", buffer: Buffer.concat(parts) };
}
