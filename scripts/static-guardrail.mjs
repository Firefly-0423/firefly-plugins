/**
 * Non-native (Tier 0) plugin static import / API guardrail scan.
 *
 * SECURITY BOUNDARY NOTICE:
 * This static scan is a defense-in-depth guardrail ONLY, NOT an OS security sandbox.
 * Static analysis of JS/ESM/CJS source can be bypassed by obfuscation, dynamic evaluation,
 * or computed property/specifier construction. Untrusted plugins remain gated on host
 * runtime interception and OS sandbox verification.
 */
import { lstat, readFile, readdir } from "node:fs/promises";
import { readPackageAssets, regularFile } from "./package-assets.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = fileURLToPath(new URL("../", import.meta.url));
const SCANNABLE_JS_EXTENSIONS = new Set([".js", ".mjs", ".cjs"]);

export const FORBIDDEN_BUILTIN_MODULES = [
  "fs",
  "fs/promises",
  "child_process",
  "net",
  "tls",
  "dgram",
  "http",
  "https",
  "http2",
  "dns",
  "worker_threads",
  "cluster",
  "vm",
  "inspector",
  "module",
];

export const ALLOWED_BUILTIN_MODULES = [
  "path",
  "url",
  "crypto",
  "buffer",
  "util",
  "events",
  "stream",
  "string_decoder",
  "querystring",
  "assert",
  "zlib",
];

const FORBIDDEN_BUILTIN_SET = new Set(FORBIDDEN_BUILTIN_MODULES);
const FORBIDDEN_PROCESS_APIS = new Set(["dlopen", "binding", "_linkedBinding"]);

const REGEX_PRECEDING_KEYWORDS = new Set([
  "return",
  "throw",
  "case",
  "delete",
  "void",
  "typeof",
  "in",
  "instanceof",
  "new",
  "await",
  "yield",
  "else",
  "do",
  "export",
  "default",
]);

/**
 * Checks whether a module specifier targets one of the forbidden Node built-ins
 * (with or without `node:` prefix, including subpaths like `fs/promises` or `inspector/promises`).
 */
export function isForbiddenBuiltinSpecifier(specifier) {
  const normalized = specifier.startsWith("node:") ? specifier.slice(5) : specifier;
  if (FORBIDDEN_BUILTIN_SET.has(normalized)) return true;
  for (const forbidden of FORBIDDEN_BUILTIN_MODULES) {
    if (normalized.startsWith(`${forbidden}/`)) return true;
  }
  return false;
}

function isIdentStart(ch) {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_" || ch === "$";
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9");
}

const CONTROL_HEADERS = new Set(["if", "while", "for", "with"]);

function startsControlHeader(tokens) {
  const prev = tokens.at(-1);
  if (prev?.kind !== "id") return false;
  const keywordIndex = tokens.length - (prev.value === "await" ? 2 : 1);
  const keyword = tokens[keywordIndex];
  if (keyword?.kind !== "id" || !CONTROL_HEADERS.has(keyword.value)) return false;
  if (prev.value === "await" && keyword.value !== "for") return false;
  const before = tokens[keywordIndex - 1];
  return !isMemberAccess(before) && !(before?.kind === "punct" && before.value === "#");
}

function canStartRegex(prev) {
  if (!prev || prev.closesControlHeader) return true;
  if (prev.kind === "id") return REGEX_PRECEDING_KEYWORDS.has(prev.value);
  if (prev.kind === "punct") {
    return prev.value !== ")" && prev.value !== "]" && prev.value !== "}" && prev.value !== "++" && prev.value !== "--";
  }
  return false;
}

function tokenizeJs(source) {
  const tokens = [];
  const len = source.length;
  let i = 0;
  let line = 1;
  const templateBraceStack = [];
  const controlHeaderStack = [];
  let braceDepth = 0;

  while (i < len) {
    const ch = source[i];

    if (ch === "\n") {
      line++;
      i++;
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\v" || ch === "\f") {
      i++;
      continue;
    }

    // Line comment
    if (ch === "/" && source[i + 1] === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") i++;
      continue;
    }

    // Block comment
    if (ch === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n") line++;
        i++;
      }
      i += 2;
      continue;
    }

    // Regex literal
    if (ch === "/" && canStartRegex(tokens[tokens.length - 1])) {
      i++;
      let inClass = false;
      while (i < len) {
        const rc = source[i];
        if (rc === "\\") {
          i += 2;
          continue;
        }
        if (rc === "[") {
          inClass = true;
        } else if (rc === "]" && inClass) {
          inClass = false;
        } else if (rc === "/" && !inClass) {
          i++;
          while (i < len && isIdentPart(source[i])) i++;
          break;
        } else if (rc === "\n") {
          break;
        }
        i++;
      }
      tokens.push({ kind: "punct", value: "/", line });
      continue;
    }

    // Quoted string literal
    if (ch === "'" || ch === '"') {
      const quote = ch;
      const startLine = line;
      i++;
      let value = "";
      let escaped = false;
      while (i < len && source[i] !== quote) {
        if (source[i] === "\\") {
          escaped = true;
          if (source[i + 1] === "\n") line++;
          value += source[i + 1] ?? "";
          i += 2;
          continue;
        }
        if (source[i] === "\n") break;
        value += source[i];
        i++;
      }
      const closed = source[i] === quote;
      if (closed) i++;
      tokens.push({ kind: "string", value, line: startLine, plainQuoted: closed && !escaped });
      continue;
    }

    // Template literal
    if (ch === "`") {
      const startLine = line;
      i++;
      let value = "";
      let hasExpr = false;
      while (i < len) {
        const tc = source[i];
        if (tc === "\\") {
          if (source[i + 1] === "\n") line++;
          value += source[i + 1] ?? "";
          i += 2;
          continue;
        }
        if (tc === "$" && source[i + 1] === "{") {
          hasExpr = true;
          i += 2;
          braceDepth++;
          templateBraceStack.push(braceDepth);
          break;
        }
        if (tc === "`") {
          i++;
          break;
        }
        if (tc === "\n") line++;
        value += tc;
        i++;
      }
      tokens.push({ kind: hasExpr ? "template_head" : "string", value, line: startLine });
      continue;
    }

    // Resume template literal after closing `}` of `${...}`
    if (ch === "}" && templateBraceStack.length > 0 && templateBraceStack[templateBraceStack.length - 1] === braceDepth) {
      templateBraceStack.pop();
      braceDepth--;
      i++;
      while (i < len) {
        const tc = source[i];
        if (tc === "\\") {
          if (source[i + 1] === "\n") line++;
          i += 2;
          continue;
        }
        if (tc === "$" && source[i + 1] === "{") {
          i += 2;
          braceDepth++;
          templateBraceStack.push(braceDepth);
          break;
        }
        if (tc === "`") {
          i++;
          break;
        }
        if (tc === "\n") line++;
        i++;
      }
      tokens.push({ kind: "punct", value: "}", line });
      continue;
    }

    if (ch === "{") {
      braceDepth++;
      tokens.push({ kind: "punct", value: "{", line });
      i++;
      continue;
    }
    if (ch === "}") {
      if (braceDepth > 0) braceDepth--;
      tokens.push({ kind: "punct", value: "}", line });
      i++;
      continue;
    }

    // Identifier
    if (isIdentStart(ch)) {
      const start = i;
      i++;
      while (i < len && isIdentPart(source[i])) i++;
      tokens.push({ kind: "id", value: source.slice(start, i), line });
      continue;
    }

    // Number
    if (ch >= "0" && ch <= "9") {
      const start = i;
      i++;
      while (i < len && (isIdentPart(source[i]) || source[i] === ".")) i++;
      tokens.push({ kind: "number", value: source.slice(start, i), line });
      continue;
    }

    // Only a control header's matching ')' starts a statement, unlike a call or grouping.
    if (ch === "(") {
      controlHeaderStack.push(startsControlHeader(tokens));
    } else if (ch === ")") {
      tokens.push({ kind: "punct", value: ch, line, closesControlHeader: controlHeaderStack.pop() });
      i++;
      continue;
    }

    // Multi-char punctuation
    if (ch === "?" && source[i + 1] === ".") {
      tokens.push({ kind: "punct", value: "?.", line });
      i += 2;
      continue;
    }
    if ((ch === "+" && source[i + 1] === "+") || (ch === "-" && source[i + 1] === "-")) {
      tokens.push({ kind: "punct", value: ch + ch, line });
      i += 2;
      continue;
    }

    tokens.push({ kind: "punct", value: ch, line });
    i++;
  }

  return tokens;
}

function isMemberAccess(prev) {
  return prev?.kind === "punct" && (prev.value === "." || prev.value === "?.");
}

function isPunctuation(token, value) {
  return token?.kind === "punct" && token.value === value;
}

function isLiteralPropertyKey(token) {
  return token?.kind === "id" || token?.plainQuoted === true;
}

function isPrimitiveLiteral(token) {
  return token?.kind === "number"
    || token?.kind === "string"
    || (token?.kind === "id" && ["true", "false", "null"].includes(token.value));
}

/**
 * Recognize a narrow, statically local record shape. Unknown receivers, aliases,
 * additional references, and dynamic scopes still follow the normal guardrail.
 */
function knownLocalProcessData(tokens) {
  const records = new Map();
  const references = new Map();
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    // The tokenizer cannot prove identifier identity for escapes or non-ASCII tokens.
    const uncertainIdentifier = token.kind === "punct" && (token.value === "\\" || token.value.charCodeAt(0) > 0x7f);
    if (token.kind === "template_head" || uncertainIdentifier
      || (token.kind === "id" && ["with", "eval"].includes(token.value))) return new Map();
    if (token.kind === "punct") {
      if (["{", "[", "("].includes(token.value)) depth++;
      if (["}", "]", ")"].includes(token.value)) depth--;
    }
    if (token.kind !== "id") continue;
    references.set(token.value, (references.get(token.value) ?? 0) + 1);
    if (depth !== 0 || token.value !== "const" || (i !== 0 && !isPunctuation(tokens[i - 1], ";"))) continue;
    const [name, equals, outer, processKey, colon, inner, dataKey, dataColon, value, innerEnd, outerEnd, end] =
      tokens.slice(i + 1, i + 13);
    if (name?.kind === "id" && !["process", "global", "globalThis"].includes(name.value)
      && isPunctuation(equals, "=") && isPunctuation(outer, "{")
      && isLiteralPropertyKey(processKey) && processKey.value === "process"
      && isPunctuation(colon, ":") && isPunctuation(inner, "{")
      && isLiteralPropertyKey(dataKey) && FORBIDDEN_PROCESS_APIS.has(dataKey.value)
      && isPunctuation(dataColon, ":") && isPrimitiveLiteral(value)
      && isPunctuation(innerEnd, "}") && isPunctuation(outerEnd, "}") && isPunctuation(end, ";")) {
      records.set(name.value, { after: i + 12, key: dataKey.value });
    }
  }
  for (const name of records.keys()) {
    if (references.get(name) !== 2) records.delete(name);
  }
  return records;
}

function isKnownProcessDataAccess(tokens, i, records) {
  const receiver = tokens[i - 2];
  const before = tokens[i - 3];
  if (!isMemberAccess(tokens[i - 1]) || receiver?.kind !== "id"
    || isMemberAccess(before) || isPunctuation(before, "#")) return false;
  const record = records.get(receiver.value);
  if (!record || record.after >= i - 2) return false;
  const next = tokens[i + 1];
  const key = tokens[i + 2];
  return (isMemberAccess(next) && key?.kind === "id" && key.value === record.key)
    || (isPunctuation(next, "[") && key?.plainQuoted === true && key.value === record.key
      && isPunctuation(tokens[i + 3], "]"));
}

/**
 * Scans a single JS/ESM/CJS source string for forbidden static imports and low-level process APIs.
 */
export function scanSourceForGuardrailViolations(source, relativeFile) {
  const tokens = tokenizeJs(source);
  const knownProcessData = knownLocalProcessData(tokens);
  const errors = [];

  const pushImportError = (specifier, line, via) => {
    errors.push({
      code: "guardrail_forbidden_import",
      path: "/native",
      file: relativeFile,
      message: `非原生插件禁止在 ${relativeFile}:${line} 通过 ${via} 引用内置模块 "${specifier}"（需声明 native: true 并通过对应审核）`,
    });
  };

  const pushApiError = (api, line) => {
    errors.push({
      code: "guardrail_forbidden_api",
      path: "/native",
      file: relativeFile,
      message: `非原生插件禁止在 ${relativeFile}:${line} 调用 ${api}（需声明 native: true 并通过对应审核）`,
    });
  };

  let inImportOrExportClause = false;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = tokens[i - 1];
    const next = tokens[i + 1];
    const next2 = tokens[i + 2];
    const next3 = tokens[i + 3];

    if (tok.kind === "punct" && tok.value === ";") {
      inImportOrExportClause = false;
      continue;
    }

    // Static import / export ... from "..."
    if (tok.kind === "id" && (tok.value === "import" || tok.value === "export") && !isMemberAccess(prev)) {
      if (tok.value === "import" && next?.kind === "string") {
        if (isForbiddenBuiltinSpecifier(next.value)) {
          pushImportError(next.value, tok.line, "import");
        }
        inImportOrExportClause = false;
        continue;
      }
      if (tok.value === "import" && next?.kind === "punct" && next.value === "(") {
        if (next2?.kind === "string" && isForbiddenBuiltinSpecifier(next2.value)) {
          pushImportError(next2.value, tok.line, "import()");
        }
        continue;
      }
      inImportOrExportClause = true;
      continue;
    }

    if (inImportOrExportClause && tok.kind === "id" && tok.value === "from" && next?.kind === "string") {
      if (isForbiddenBuiltinSpecifier(next.value)) {
        pushImportError(next.value, tok.line, "import/export");
      }
      inImportOrExportClause = false;
      continue;
    }

    // require("...") / require.resolve("...")
    if (tok.kind === "id" && tok.value === "require" && !isMemberAccess(prev)) {
      if (next?.kind === "punct" && next.value === "(" && next2?.kind === "string") {
        if (isForbiddenBuiltinSpecifier(next2.value)) {
          pushImportError(next2.value, tok.line, "require()");
        }
      } else if (
        next?.kind === "punct"
        && next.value === "."
        && next2?.kind === "id"
        && next2.value === "resolve"
        && next3?.kind === "punct"
        && next3.value === "("
        && tokens[i + 4]?.kind === "string"
      ) {
        const spec = tokens[i + 4].value;
        if (isForbiddenBuiltinSpecifier(spec)) {
          pushImportError(spec, tok.line, "require.resolve()");
        }
      }
      continue;
    }

    // createRequire(...)
    if (tok.kind === "id" && tok.value === "createRequire" && next?.kind === "punct" && next.value === "(") {
      errors.push({
        code: "guardrail_forbidden_import",
        path: "/native",
        file: relativeFile,
        message: `非原生插件禁止在 ${relativeFile}:${tok.line} 使用 createRequire()（需声明 native: true）`,
      });
      continue;
    }

    // process.dlopen / process.binding / process._linkedBinding / process.getBuiltinModule(...)
    if (tok.kind === "id" && tok.value === "process" && !isKnownProcessDataAccess(tokens, i, knownProcessData)) {
      if (next?.kind === "punct" && (next.value === "." || next.value === "?.") && next2?.kind === "id") {
        if (FORBIDDEN_PROCESS_APIS.has(next2.value)) {
          pushApiError(`process.${next2.value}`, tok.line);
        } else if (
          next2.value === "getBuiltinModule"
          && next3?.kind === "punct"
          && next3.value === "("
          && tokens[i + 4]?.kind === "string"
          && isForbiddenBuiltinSpecifier(tokens[i + 4].value)
        ) {
          pushImportError(tokens[i + 4].value, tok.line, "process.getBuiltinModule()");
        }
      } else if (
        next?.kind === "punct"
        && next.value === "["
        && next2?.kind === "string"
        && next3?.kind === "punct"
        && next3.value === "]"
        && FORBIDDEN_PROCESS_APIS.has(next2.value)
      ) {
        pushApiError(`process[${JSON.stringify(next2.value)}]`, tok.line);
      }
    }
  }

  return errors;
}

/**
 * Scans all `.js`, `.mjs`, `.cjs` files in a non-native (`manifest.native !== true`) plugin package.
 * Skipped when `manifest.native === true`.
 */
export async function scanPackageStaticGuardrails(root, files, manifest) {
  if (manifest?.native === true) return [];

  const errors = [];
  for (const relativeFile of files) {
    const ext = path.extname(relativeFile).toLowerCase();
    if (!SCANNABLE_JS_EXTENSIONS.has(ext)) continue;
    const fullPath = path.resolve(root, ...relativeFile.split("/"));
    const source = await readFile(fullPath, "utf8");
    errors.push(...scanSourceForGuardrailViolations(source, relativeFile));
  }
  return errors;
}

async function lstatIfPresent(file) {
  try {
    return await lstat(file);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  }
}

export async function checkPluginsGuardrail({ root = REPO_ROOT } = {}) {
  const pluginsDir = path.join(root, "plugins");
  const info = await lstatIfPresent(pluginsDir);
  if (info && (!info.isDirectory() || info.isSymbolicLink())) {
    throw new Error("plugins must be a real directory");
  }
  const directories = info ? await readdir(pluginsDir, { withFileTypes: true }) : [];
  const pluginIds = directories
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
    .map((entry) => entry.name)
    .sort();

  const violations = [];
  for (const id of pluginIds) {
    const pluginDir = path.join(pluginsDir, id);
    const manifest = JSON.parse(await regularFile(path.join(pluginDir, "firefly.plugin.json")));
    const assets = await readPackageAssets(pluginDir, id, manifest);
    const errors = await scanPackageStaticGuardrails(pluginDir, assets.keys(), manifest);
    for (const err of errors) {
      violations.push({ id, ...err });
    }
  }

  if (violations.length > 0) {
    const summary = violations.map((v) => `${v.id}: ${v.message}`).join("\n");
    throw new Error(`Static guardrail check failed:\n${summary}`);
  }

  return { checkedCount: pluginIds.length, pluginIds };
}

function parseArgs(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--check") {
      if (options.check) throw new Error("Duplicate argument: --check");
      options.check = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (!options.check) {
      throw new Error("Usage: node scripts/static-guardrail.mjs --check");
    }
    const result = await checkPluginsGuardrail({ root: REPO_ROOT });
    console.log(`[guardrail] Checked ${result.checkedCount} plugins`);
  } catch (error) {
    console.error(`[guardrail] ${error.message}`);
    process.exitCode = 1;
  }
}
