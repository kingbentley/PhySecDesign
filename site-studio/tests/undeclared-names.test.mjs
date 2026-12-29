// A name that nothing declares passes `npm run typecheck` (it reads no .js or .jsx) and the build, and ends the page as it
// runs. TypeScript reads src/ here and only "Cannot find name" is looked at, no types.
// UNDECLARED_NAMES_ROOT names another site-studio root (a copy of src/), to plant a fault in.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = process.env.UNDECLARED_NAMES_ROOT ?? fileURLToPath(new URL("..", import.meta.url));
/** Cannot find name; the same with a suggestion; no value for a shorthand property. */
const CODES = new Set([2304, 2552, 18004]);

test("every name used in src/ is declared", () => {
  const src = path.join(root, "src");
  const files = readdirSync(src, { recursive: true }).map(String).filter((name) => /\.jsx?$/.test(name)).map((name) => path.join(src, name));
  assert.ok(files.length > 100, `only ${files.length} files found under ${src}`);
  const program = ts.createProgram(files, {
    allowJs: true, checkJs: true, noEmit: true, noResolve: true, strict: false, types: [], jsx: ts.JsxEmit.Preserve,
    target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext, lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  });
  const found = files.flatMap((file) => program.getSemanticDiagnostics(program.getSourceFile(file)))
    .filter(({ code }) => CODES.has(code))
    .map(({ file, start, messageText }) => `${path.relative(root, file.fileName)}:${file.getLineAndCharacterOfPosition(start).line + 1} ${ts.flattenDiagnosticMessageText(messageText, " ")}`);
  assert.deepEqual(found, []);
});
