// node tidy-pictures.mjs: deletes the pictures no chapter shows, and makes the others smaller by
// reducing their colours. A picture that is already reduced is left alone.
import { createRequire } from "node:module";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(join(HERE, "..", "..", "..", "site-studio", "package.json"))("sharp");
const IMAGES = join(HERE, "..", "images");
const MANUAL = join(HERE, "..");
const chapters = readdirSync(MANUAL).filter((file) => /^\d\d-.+\.md$/.test(file)).map((file) => readFileSync(join(MANUAL, file), "utf8")).join("");
let before = 0, after = 0;
for (const name of readdirSync(IMAGES).filter((file) => file.endsWith(".png"))) {
  const file = join(IMAGES, name);
  if (!chapters.includes(`images/${name}`)) { rmSync(file); continue; }
  const picture = readFileSync(file);
  before += picture.length;
  const { paletteBitDepth } = await sharp(picture).metadata();
  const small = paletteBitDepth ? picture : await sharp(picture).png({ palette: true, quality: 88, effort: 7 }).toBuffer();
  if (small.length < picture.length) writeFileSync(file, small);
  after += Math.min(small.length, picture.length);
}
console.log(`Pictures: ${(before / 1_048_576).toFixed(1)} MB before, ${(after / 1_048_576).toFixed(1)} MB now.`);
