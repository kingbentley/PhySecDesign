// Run as the image is built (Dockerfile): the build fails for a bundle that no start would take (E21-REQ-13).
import { readFile } from "node:fs/promises";
import { bundleProblem } from "../bundle-check.mjs";
import { LINES } from "./start/lines.mjs";
import { PATHS } from "./start/paths.mjs";

const problem = await bundleProblem(() => readFile(PATHS.bundle, "utf8"));
if (problem) {
  console.error(LINES.bundle[problem]);
  process.exit(1);
}
