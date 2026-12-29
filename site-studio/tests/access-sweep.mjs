// The reader behind tests/access-checks.test.mjs (story 1.8, D-13; SCRUM-285): finds the uses of the access
// gate's codes, tests of an installation role and reads of a live session in the parsed code, with the
// TypeScript compiler, so a comment, a quote in a regular expression or a nested template cannot hide one.
// A value is worked out where the source fixes it: joined strings (`+`, templates, `join`, `concat`), a
// constant under any name, one from another file too, an object's or an array's member, an enum's, and each
// arm of a condition. Types are not read: they decide nothing at run time.
import path from "node:path";
import ts from "typescript";

export const GATE_CODES = [
  "not_signed_in",
  "administrator_only",
  "account_changed",
  "access_changed",
  "two_step_setup_required",
  "token_not_accepted",
  "needs_a_person",
  "token_read_only",
  "too_many_requests",
];
export const ROLES = ["administrator", "standard"];
const SESSION_READ = "liveSessionAccount";

const isGateCode = (value) => GATE_CODES.includes(value);
const isRole = (value) => ROLES.includes(value);
/** A code or a role test written inside a longer text, such as an SQL statement. */
const CODE_IN_TEXT = new RegExp(`["'\`](?:${GATE_CODES.join("|")})["'\`]`);
const ROLE_IN_TEXT = new RegExp(`(?:[!=]=|<>)\\s*["'\`](?:${ROLES.join("|")})["'\`]|["'\`](?:${ROLES.join("|")})["'\`]\\s*(?:[!=]=|<>)`);

/** Words no rule is about: an expression that also accepts one of them is a general one, not a test for a code or a role. */
const NEUTRAL = ["", "a", "other", "something", "another_word", "one_more_word_here", "Some words, 12.", "0123456789abcdef"];

const OPTIONS = {
  allowJs: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noLib: true,
  noEmit: true,
  target: ts.ScriptTarget.ESNext,
  types: [],
};

const parsed = new Map();
/** One file's tree, kept for the next sweep while its text is the same. */
function parse(file, text) {
  const kept = parsed.get(file);
  if (kept?.text === text) return kept;
  const source = ts.createSourceFile(file, text, { languageVersion: ts.ScriptTarget.ESNext }, true);
  parsed.set(file, source);
  return source;
}

const EXTENSIONS = ["", ".ts", ".mts", ".mjs", ".js", "/index.ts"];

/** The sources as one program, so a name is followed to its declaration through scopes, imports and re-exports. */
export function programOf(sources) {
  const files = new Map(sources.map(({ file, text }) => [`/${file}`, text]));
  const resolve = (name, from) => {
    if (!name.startsWith(".")) return undefined;
    const base = path.posix.join(path.posix.dirname(from), name);
    const found = [...EXTENSIONS.map((extension) => base + extension), base.replace(/\.js$/, ".ts")].find((candidate) => files.has(candidate));
    return found && { resolvedFileName: found, extension: path.posix.extname(found) };
  };
  const host = {
    fileExists: (file) => files.has(file),
    readFile: (file) => files.get(file),
    getSourceFile: (file) => (files.has(file) ? parse(file, files.get(file)) : undefined),
    resolveModuleNameLiterals: (literals, from) => literals.map(({ text }) => ({ resolvedModule: resolve(text, from) })),
    getDefaultLibFileName: () => "/lib.d.ts",
    getCurrentDirectory: () => "/",
    getCanonicalFileName: (file) => file,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    writeFile: () => {},
  };
  return ts.createProgram({ rootNames: [...files.keys()], options: OPTIONS, host });
}

const MOST_VALUES = 256;
/** `texts` without repeats. Too many to work out stops the sweep: leaving some out could hide a check. */
function bounded(texts, node) {
  const all = [...new Set(texts)];
  if (all.length <= MOST_VALUES) return all;
  const source = node.getSourceFile();
  const { line } = source.getLineAndCharacterOfPosition(node.getStart());
  throw new Error(`${source.fileName.slice(1)}:${line + 1} can have more than ${MOST_VALUES} values: write it so that the sweep can follow it.`);
}

const EQUALITY = new Set([
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);
/** Assignments that may leave the value as it is. */
const PERHAPS = new Set([ts.SyntaxKind.BarBarEqualsToken, ts.SyntaxKind.AmpersandAmpersandEqualsToken, ts.SyntaxKind.QuestionQuestionEqualsToken]);
const isAssignment = (node) =>
  ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment;
const EITHER = new Set([ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken]);
/** Methods that ask whether a text is, begins or ends with another, or whether a list or a set has it. */
const ASKING = new Set(["includes", "indexOf", "lastIndexOf", "has", "startsWith", "endsWith", "localeCompare", "is", "search", "match"]);

/** Works out the texts an expression can have, from the program's constants. */
export class Values {
  constructor(checker) {
    this.checker = checker;
    this.open = new Set();
    this.unknown = null;
  }

  /** As `of`, for a joined text with parts the source does not fix: each of those stands as a character no rule has. */
  roughly(node) {
    this.unknown = ["\0"];
    try {
      return this.of(node);
    } finally {
      this.unknown = null;
    }
  }

  /** The texts `node` can be, as far as the source fixes them; none when it does not. */
  of(node) {
    if (!node || this.open.has(node)) return [];
    this.open.add(node);
    try {
      return bounded(this.read(node), node);
    } finally {
      this.open.delete(node);
    }
  }

  read(node) {
    if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return [node.text];
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node) || ts.isTypeAssertionExpression(node)) {
      return this.of(node.expression);
    }
    if (ts.isConditionalExpression(node)) return [...this.of(node.whenTrue), ...this.of(node.whenFalse)];
    if (ts.isTemplateExpression(node)) {
      return this.joined([[node.head.text], ...node.templateSpans.flatMap((span) => [this.of(span.expression), [span.literal.text]])], node);
    }
    if (ts.isBinaryExpression(node)) {
      if (node.operatorToken.kind === ts.SyntaxKind.PlusToken) return this.joined([this.of(node.left), this.of(node.right)], node);
      // An assignment used as a value: what it assigns, or for `+=` and the like what the name can hold.
      if (isAssignment(node)) return this.of(node.operatorToken.kind === ts.SyntaxKind.EqualsToken ? node.right : node.left);
      if (EITHER.has(node.operatorToken.kind)) return [...this.of(node.left), ...this.of(node.right)];
      return [];
    }
    if (ts.isCallExpression(node)) return this.call(node);
    if (ts.isIdentifier(node)) return this.declared(this.symbolOf(node));
    if (ts.isPropertyAccessExpression(node)) {
      // A zod enumeration's own names: `installationRole.enum.administrator`.
      if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "enum") return [node.name.text];
      const declared = this.declared(this.symbolOf(node.name));
      return declared.length > 0 ? declared : this.of(this.member(node.expression, node.name.text));
    }
    if (ts.isElementAccessExpression(node)) return this.of(node.argumentExpression).flatMap((key) => this.of(this.member(node.expression, key)));
    return [];
  }

  /** Every way to join one text of each part; none when a part is not known, unless read `roughly`. */
  joined(parts, node) {
    return parts.reduce((texts, part) => bounded(texts.flatMap((text) => (part.length === 0 && this.unknown ? this.unknown : part).map((next) => text + next)), node), [""]);
  }

  call(node) {
    if (!ts.isPropertyAccessExpression(node.expression)) return [];
    const { expression: target, name } = node.expression;
    if (name.text === "concat") return this.joined([this.of(target), ...node.arguments.map((argument) => this.of(argument))], node);
    if (name.text === "toLowerCase") return this.of(target).map((text) => text.toLowerCase());
    if (name.text === "join") {
      const items = this.items(target);
      const between = node.arguments.length === 0 ? [","] : this.of(node.arguments[0]);
      if (!items) return [];
      return between.flatMap((text) => this.joined(items.flatMap((item, index) => (index === 0 ? [this.of(item)] : [[text], this.of(item)])), node));
    }
    return [];
  }

  symbolOf(name) {
    const symbol = ts.isShorthandPropertyAssignment(name.parent) ? this.checker.getShorthandAssignmentValueSymbol(name.parent) : this.checker.getSymbolAtLocation(name);
    return symbol && symbol.flags & ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(symbol) : symbol;
  }

  /** The texts a declared name can have: its first value, and for a `let` each one assigned to it in its file. */
  declared(symbol) {
    const declaration = symbol?.valueDeclaration;
    if (!declaration) return [];
    if (ts.isBindingElement(declaration)) {
      const key = declaration.propertyName ?? declaration.name;
      const holder = this.initializerOf(declaration.parent.parent);
      const byDefault = this.of(declaration.initializer);
      if (!holder) return byDefault;
      const keys = ts.isObjectBindingPattern(declaration.parent) ? this.keyTexts(key) : [String(declaration.parent.elements.indexOf(declaration))];
      return [...keys.flatMap((text) => this.of(this.member(holder, text))), ...byDefault];
    }
    if (ts.isShorthandPropertyAssignment(declaration)) return this.declared(this.checker.getShorthandAssignmentValueSymbol(declaration));
    const first = this.of(this.initializerOf(declaration));
    if (!ts.isVariableDeclaration(declaration) || declaration.parent.flags & ts.NodeFlags.Const) return first;
    return this.assigned(symbol, declaration, first);
  }

  initializerOf(declaration) {
    if (!declaration) return undefined;
    const holds =
      ts.isVariableDeclaration(declaration) || ts.isPropertyAssignment(declaration) || ts.isPropertyDeclaration(declaration) || ts.isEnumMember(declaration) || ts.isParameter(declaration);
    return holds ? declaration.initializer : undefined;
  }

  /**
   * Every text a `let` holds at some point, from its first ones on, in the order its file assigns them. An assignment
   * in the declaration's own block follows the one before it; one elsewhere may not be made, so both are kept.
   */
  assigned(symbol, declaration, first) {
    const block = declaration.parent.parent.parent;
    const held = [...first];
    let now = first;
    const visit = (node) => {
      if (isAssignment(node) && ts.isIdentifier(node.left)) {
        if (this.symbolOf(node.left) === symbol) {
          const next = node.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken ? this.joined([now, this.of(node.right)], node) : this.of(node.right);
          const isSure = !PERHAPS.has(node.operatorToken.kind) && ts.isExpressionStatement(node.parent) && node.parent.parent === block;
          now = isSure ? next : bounded([...now, ...next], node);
          held.push(...next);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(declaration.getSourceFile());
    return held;
  }

  /** The literal, array or object an expression is, followed through names and wrappers. */
  literal(node) {
    if (!node || this.open.has(node)) return undefined;
    this.open.add(node);
    try {
      if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node)) return this.literal(node.expression);
      if (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)) {
        const declaration = this.symbolOf(ts.isIdentifier(node) ? node : node.name)?.valueDeclaration;
        const held = this.initializerOf(declaration) ?? (ts.isPropertyAccessExpression(node) ? this.member(node.expression, node.name.text) : undefined);
        return this.literal(held);
      }
      if (ts.isElementAccessExpression(node)) return this.literal(this.member(node.expression, this.of(node.argumentExpression)[0]));
      // `Object.freeze(x)` and `new Set(x)` hold what `x` holds.
      if ((ts.isCallExpression(node) || ts.isNewExpression(node)) && /^(?:Object\.freeze|Set|RegExp)$/.test(node.expression.getText())) {
        return node.expression.getText() === "RegExp" ? node : this.literal(node.arguments?.[0]);
      }
      return node;
    } finally {
      this.open.delete(node);
    }
  }

  /** An array's items, a spread one's among them; undefined for anything else. */
  items(node) {
    const array = this.literal(node);
    if (!array || !ts.isArrayLiteralExpression(array)) return undefined;
    return array.elements.flatMap((element) => (ts.isSpreadElement(element) ? (this.items(element.expression) ?? [element]) : [element]));
  }

  /** The expression a member holds: an array's, an object's, an enum's, or an export of a module imported whole. */
  member(node, key) {
    const items = this.items(node);
    if (items) return items[Number(key)];
    const object = this.literal(node);
    if (object && ts.isObjectLiteralExpression(object)) {
      const property = object.properties.find((candidate) => candidate.name && this.keyTexts(candidate.name).includes(key));
      return property && ts.isShorthandPropertyAssignment(property) ? property.name : this.initializerOf(property);
    }
    const symbol = ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) ? this.symbolOf(ts.isIdentifier(node) ? node : node.name) : undefined;
    if (!symbol?.exports) return undefined;
    const members = symbol.flags & ts.SymbolFlags.Module ? this.checker.getExportsOfModule(symbol) : [...symbol.exports.values()];
    const found = members.find((candidate) => candidate.name === key);
    return this.initializerOf((found && found.flags & ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(found) : found)?.valueDeclaration);
  }

  /** The texts a property's name can be: written, quoted or worked out in brackets. */
  keyTexts(name) {
    if (ts.isComputedPropertyName(name)) return this.of(name.expression);
    return ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name) ? [name.text] : [];
  }

  /** Every regular expression an expression can be, from a literal or `RegExp(…)`; none for anything else. */
  patterns(node) {
    const found = this.literal(node);
    if (!found) return [];
    // An expression that is not valid tests for nothing.
    const made = (text, flags) => {
      try {
        return [new RegExp(text, flags.replace(/[gy]/g, ""))];
      } catch {
        return [];
      }
    };
    if (ts.isRegularExpressionLiteral(found)) {
      const end = found.text.lastIndexOf("/");
      return made(found.text.slice(1, end), found.text.slice(end + 1));
    }
    if ((ts.isNewExpression(found) || ts.isCallExpression(found)) && found.expression.getText() === "RegExp") {
      const [first, second] = found.arguments ?? [];
      const given = this.of(second);
      const flags = given.length > 0 ? given : [""];
      return [...this.patterns(first), ...this.of(first).flatMap((text) => flags.flatMap((each) => made(text, each)))];
    }
    return [];
  }
}

/** Whether a regular expression picks out one of `words`: it accepts one and none of the neutral words. */
const picksOut = (pattern, words) => words.some((word) => pattern.test(word)) && !NEUTRAL.some((word) => pattern.test(word));

/** The function, method or handler a node is written in: the outermost one, or the top-level constant. */
function enclosingName(node) {
  let name = null;
  for (let at = node; at; at = at.parent) {
    const isFunction = (value) => value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value));
    if (ts.isConstructorDeclaration(at)) name = "constructor";
    else if (ts.isFunctionDeclaration(at) || ts.isMethodDeclaration(at) || ts.isAccessor(at) || ts.isPropertyDeclaration(at)) name = at.name?.getText() ?? name;
    else if (ts.isPropertyAssignment(at) && isFunction(at.initializer)) name = at.name.getText();
    else if (ts.isVariableDeclaration(at) && ts.isSourceFile(at.parent.parent.parent) && (name === null || isFunction(at.initializer))) name = at.name.getText();
  }
  return name ?? "(top level)";
}

/** The uses in one file, in the order they are written. */
function usesIn(source, values) {
  const file = source.fileName.slice(1);
  const lines = source.text.split(/\r?\n/);
  const hits = [];
  /** The node of each hit, in the same order. */
  const nodes = [];
  const add = (node, rule) => {
    nodes.push(node);
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    hits.push({ file, line: line + 1, within: enclosingName(node), rule, text: lines[line].trim() });
  };
  /** A name, or a member's name, that stands for the session read or, by its own text or its value, for a code. */
  const named = (node, texts, resolved = []) => {
    if (texts.includes(SESSION_READ) || resolved.includes(SESSION_READ)) add(node, "live session read");
    if (texts.some(isGateCode) || resolved.some(isGateCode)) add(node, "gate code");
  };
  const text = (node, found) => {
    if (found.some((value) => isGateCode(value) || CODE_IN_TEXT.test(value))) add(node, "gate code");
    if (found.some((value) => ROLE_IN_TEXT.test(value))) add(node, "role test");
    if (found.includes(SESSION_READ)) add(node, "live session read");
  };
  /** Whether an expression is a role, or a list or set with one in it. */
  const namesRole = (node) => node !== undefined && (values.of(node).some(isRole) || (values.items(node) ?? []).some((item) => values.of(item).some(isRole)));

  const visit = (node) => {
    if (ts.isExpressionWithTypeArguments(node)) return visit(node.expression);
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return undefined;

    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) text(node, [node.text]);
    else if (ts.isRegularExpressionLiteral(node)) {
      const patterns = values.patterns(node);
      if (patterns.some((pattern) => picksOut(pattern, GATE_CODES)) || CODE_IN_TEXT.test(node.text)) add(node, "gate code");
      if (patterns.some((pattern) => picksOut(pattern, ROLES)) || ROLE_IN_TEXT.test(node.text)) add(node, "role test");
    } else if (ts.isPropertyAccessExpression(node)) {
      visit(node.expression);
      return named(node.name, [node.name.text], values.of(node));
    } else if (ts.isIdentifier(node)) named(node, [node.text], isBeingNamed(node) ? [] : values.of(node));
    else if (ts.isElementAccessExpression(node)) {
      const before = hits.length;
      ts.forEachChild(node, visit);
      if (hits.length === before) named(node, [], values.of(node));
      return undefined;
    } else if (ts.isBinaryExpression(node) && EQUALITY.has(node.operatorToken.kind)) {
      if (values.of(node.left).some(isRole) || values.of(node.right).some(isRole)) add(node, "role test");
    } else if (ts.isCaseClause(node)) {
      if (values.of(node.expression).some(isRole)) add(node, "role test");
    } else if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ASKING.has(node.expression.name.text)) {
      if ([node.expression.expression, ...node.arguments].some(namesRole)) add(node, "role test");
      const begins = node.expression.name.text === "startsWith";
      if (begins || node.expression.name.text === "endsWith") {
        const isPartOf = (word) => values.of(node.arguments[0]).some((part) => part.length >= 3 && part !== word && (begins ? word.startsWith(part) : word.endsWith(part)));
        if (ROLES.some(isPartOf)) add(node, "role test");
        if (GATE_CODES.some(isPartOf)) add(node, "gate code");
      }
    }

    const joins =
      ts.isTemplateExpression(node) ||
      (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) ||
      (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ["join", "concat", "toLowerCase"].includes(node.expression.name.text));
    const builds = (ts.isNewExpression(node) || ts.isCallExpression(node)) && node.expression.getText(source) === "RegExp";
    const before = hits.length;
    ts.forEachChild(node, visit);
    const whole = hits.length;
    if (joins && !isPartOfJoin(node)) text(node, values.roughly(node));
    if (builds) {
      const patterns = values.patterns(node);
      if (patterns.some((pattern) => picksOut(pattern, GATE_CODES))) add(node, "gate code");
      if (patterns.some((pattern) => picksOut(pattern, ROLES))) add(node, "role test");
    }
    // A joined text counts once for a rule: as itself, or as the part of its text that already is a use. A use
    // elsewhere inside it, such as in a call in a template's `${…}`, is another one and hides nothing.
    for (let index = hits.length - 1; index >= whole; index -= 1) {
      const isCounted = hits.slice(before, whole).some((hit, part) => hit.rule === hits[index].rule && isTextOf(nodes[before + part], node));
      if (isCounted) {
        hits.splice(index, 1);
        nodes.splice(index, 1);
      }
    }
    return undefined;
  };
  visit(source);
  return hits;
}

/** Whether a `+` is the inner part of a longer one, which is read whole. */
const isPartOfJoin = (node) => ts.isBinaryExpression(node.parent) && node.parent.operatorToken.kind === ts.SyntaxKind.PlusToken;

/** Whether a name stands where it is declared or given a value, and is not read. */
function isBeingNamed(node) {
  const { parent } = node;
  if (ts.isShorthandPropertyAssignment(parent)) return false;
  if (ts.isDeclarationStatement(parent) || parent.name === node) return true;
  // A compound assignment used as a value is read as well.
  return isAssignment(parent) && parent.left === node && (parent.operatorToken.kind === ts.SyntaxKind.EqualsToken || ts.isExpressionStatement(parent.parent));
}

/** Whether `part` is a piece of the text `whole` makes, not something worked out inside it. */
function isTextOf(part, whole) {
  // A comparison or a question answers yes or no: it is no piece of a text.
  if (ts.isBinaryExpression(part) && part.operatorToken.kind !== ts.SyntaxKind.PlusToken) return false;
  if (ts.isCallExpression(part) && ts.isPropertyAccessExpression(part.expression) && ASKING.has(part.expression.name.text)) return false;
  for (let node = part; node !== whole; node = node.parent) {
    const { parent } = node;
    const passesOn =
      parent === whole ||
      ts.isTemplateSpan(parent) ||
      ts.isTemplateExpression(parent) ||
      ts.isParenthesizedExpression(parent) ||
      ts.isAsExpression(parent) ||
      ts.isArrayLiteralExpression(parent) ||
      (ts.isPropertyAccessExpression(parent) && ts.isCallExpression(parent.parent) && parent.parent === whole) ||
      (ts.isConditionalExpression(parent) && parent.condition !== node) ||
      (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.PlusToken);
    if (!passesOn) return false;
  }
  return true;
}

/** Every use in `sources` but the files `skipped`, whose constants are still followed. Throws for a file that does not parse. */
export function accessUses(sources, skipped = []) {
  const program = programOf(sources);
  const values = new Values(program.getTypeChecker());
  return sources
    .filter(({ file }) => !skipped.includes(file))
    .flatMap(({ file }) => {
      const source = program.getSourceFile(`/${file}`);
      const [fault] = program.getSyntacticDiagnostics(source);
      if (fault) throw new Error(`${file} does not parse: ${ts.flattenDiagnosticMessageText(fault.messageText, " ")}`);
      return usesIn(source, values);
    });
}
