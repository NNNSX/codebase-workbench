#!/usr/bin/env node
// Deterministic zero-dependency codebase extractor.
// Walks a local repository, classifies every code file, extracts 1-indexed symbol line ranges
// (Python from indentation, other languages from an outline regex), parses Python imports,
// and writes data/repo_index.json + data/repo_sources.js for the offline 3D Codebook Workbench.
//
// Usage:
//   node scripts/extract_repo.js --repo <path/to/repo> [--out <dir>] [--name <repoName>]
//                                [--max-bytes 0] [--max-file-bytes 0] [--exclude-tests] [--report-only]
"use strict";
const fs = require("fs");
const path = require("path");

const argv = process.argv.slice(2);
const VALUE_FLAGS = new Set(["--repo", "--out", "--name", "--max-bytes", "--max-file-bytes"]);
const BOOL_FLAGS = new Set(["--exclude-tests", "--report-only", "--help", "-h"]);
const opts = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (BOOL_FLAGS.has(a)) { opts[a] = true; continue; }
  if (VALUE_FLAGS.has(a)) {
    const val = argv[++i];
    if (val === undefined || val.startsWith("--")) {
      console.error("Missing value for option: " + a);
      process.exit(2);
    }
    opts[a] = val;
    continue;
  }
  console.error("Unknown argument: " + a);
  process.exit(2);
}
if (opts["--help"] || opts["-h"]) {
  console.log("Usage: node extract_repo.js --repo <path> [--out <dir>] [--name <name>] [--max-bytes 0] [--max-file-bytes 0] [--exclude-tests] [--report-only]");
  process.exit(0);
}
const parseCap = flag => {
  if (opts[flag] === undefined) return Infinity;
  const n = Number(opts[flag]);
  if (!Number.isFinite(n) || n < 0) { console.error("Invalid numeric value for " + flag + ": " + opts[flag]); process.exit(2); }
  return n === 0 ? Infinity : n;
};

const defaultRoot = path.resolve(__dirname, "..");
const REPO = opts["--repo"] ? path.resolve(process.cwd(), opts["--repo"]) : path.resolve(defaultRoot, "repo");
const OUT = opts["--out"] ? path.resolve(process.cwd(), opts["--out"]) : path.resolve(defaultRoot, "data");
const NAME = opts["--name"] || path.basename(REPO);
const MAX_BYTES = parseCap("--max-bytes");
const MAX_FILE = parseCap("--max-file-bytes");
const EXCLUDE_TESTS = Boolean(opts["--exclude-tests"]);
const REPORT_ONLY = Boolean(opts["--report-only"]);

if (!fs.existsSync(REPO) || !fs.statSync(REPO).isDirectory()) {
  console.error("Repository directory not found: " + REPO);
  process.exit(1);
}

const IGNORE_DIRS = new Set([
  ".git", ".hg", ".svn", "node_modules", "__pycache__", ".venv", "venv",
  "dist", "build", ".next", ".cache", "target", "vendor", ".idea", ".vscode"
]);
const CODE_EXTS = {
  ".py": "python", ".js": "javascript", ".ts": "typescript", ".tsx": "typescript",
  ".jsx": "javascript", ".mjs": "javascript", ".cjs": "javascript",
  ".go": "go", ".rs": "rust", ".c": "c", ".h": "c",
  ".cpp": "cpp", ".hpp": "cpp", ".cc": "cpp", ".cxx": "cpp",
  ".cu": "cuda", ".cuh": "cuda", ".java": "java", ".sh": "bash", ".md": "markdown"
};
const ROLE_ORDER = { core: 0, config: 1, test: 2, bench: 3, data_script: 4, doc: 5 };
const GENERIC_DEF_RE = /^\s*(?:export\s+)?(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:function|class|def|fn|func|struct|interface|trait|impl|enum|type)\s+([A-Za-z_][A-Za-z0-9_]*)/;
const PY_DEF_RE = /^(\s*)(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/;
const PY_CLASS_RE = /^(\s*)class\s+([A-Za-z_]\w*)/;
const PY_DECOR_RE = /^(\s*)@/;
const PY_IMPORT_RE = /^\s*(?:import\s+([\w.]+)|from\s+([\w.]+)\s+import\b)/gm;

const CODE_FILE = /\.(py|pyi|rs|go|ts|tsx|js|jsx|mjs|cjs|java|kt|c|h|cpp|cc|cxx|hpp|cu|cuh)$/;
function classifyRole(rel) {
  const low = rel.toLowerCase();
  if (/^\./.test(low) || /(^|\/)(docker|cmake)\/|(^|\/)(dockerfile[^/]*|makefile|setup\.[a-z]+|pyproject\.toml|package(-lock)?\.json|manifest(\.in)?|cmakelists\.txt)$/.test(low)) return "config";
  if (/^tests\//.test(low)) return /(^|\/)(setup\.py|pyproject\.toml)$/.test(low) ? "config" : "test";
  if (/^benchmarks\//.test(low)) return "bench";
  if (!low.endsWith(".md")) {
    if (/(^|\/)(bench(mark)?s?)(\/|$)|(_bench|bench_)/.test(low)) return "bench";
    const name = low.slice(low.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");
    if (/(^|\/)(tests?|testing)(\/|$)/.test(low) || (CODE_FILE.test(low) && (/^test_/.test(name) || /(^|_)tests?$/.test(name) || name === "conftest" || /\.(test|spec)\.[a-z]+$/.test(low)))) return "test";
  }
  if (/(^|\/)(config|configs|requirements)\//.test(low) && !CODE_FILE.test(low)) return "config";
  if (/(^|\/)(data|scripts|tools|examples?|demos?)\//.test(low)) return "data_script";
  if (low.endsWith(".md") || /license|(^|\/)readme/.test(low)) return "doc";
  if (/^docs\//.test(low)) return CODE_FILE.test(low) ? "data_script" : "doc";
  return "core";
}

const indentOf = line => {
  let n = 0;
  for (const ch of line) {
    if (ch === " ") n++;
    else if (ch === "\t") n += 8 - n % 8;
    else break;
  }
  return n;
};
const isBlank = line => !line.trim();
const isComment = line => /^\s*#/.test(line);

function pythonSymbols(lines) {
  const symbols = [];
  const endBefore = (from, indent) => {
    let end = from;
    for (let j = from + 1; j < lines.length; j++) {
      const l = lines[j];
      if (isBlank(l) || isComment(l)) continue;
      if (indentOf(l) <= indent && !/^\s*[)\]}]/.test(l)) break;
      end = j;
    }
    while (end > from && (isBlank(lines[end]) || isComment(lines[end]))) end--;
    return end + 1;
  };
  const startAt = i => {
    let s = i;
    while (s > 0 && PY_DECOR_RE.test(lines[s - 1])) s--;
    return s + 1;
  };
  for (let i = 0; i < lines.length; i++) {
    const c = PY_CLASS_RE.exec(lines[i]);
    if (c && c[1].length === 0) {
      const start = startAt(i), end = endBefore(i, 0), methods = [];
      for (let j = i + 1; j < end; j++) {
        const m = PY_DEF_RE.exec(lines[j]);
        if (m && m[1].length > 0) methods.push({ name: m[2], start: startAt(j), end: endBefore(j, indentOf(lines[j])) });
      }
      symbols.push({ kind: "class", name: c[2], start, end, methods });
      continue;
    }
    const d = PY_DEF_RE.exec(lines[i]);
    if (d && d[1].length === 0) symbols.push({ kind: "function", name: d[2], start: startAt(i), end: endBefore(i, 0) });
  }
  return symbols;
}

function genericSymbols(lines) {
  const symbols = [];
  lines.forEach((line, idx) => {
    const m = GENERIC_DEF_RE.exec(line);
    if (m) symbols.push({ kind: "symbol", name: m[1], start: idx + 1, end: idx + 1 });
  });
  return symbols;
}

const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function walk(dir, acc) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return acc; }
  for (const e of entries.sort((a, b) => byCode(a.name, b.name))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!IGNORE_DIRS.has(e.name)) walk(p, acc); continue; }
    if (!e.isFile()) continue;
    const rel = path.relative(REPO, p).replace(/\\/g, "/");
    const ext = path.extname(e.name).toLowerCase();
    if (!CODE_EXTS[ext]) continue;
    let bytes = 0;
    try { bytes = fs.statSync(p).size; } catch (_) { continue; }
    acc.push({ p, rel, ext, bytes });
  }
  return acc;
}

const t0 = Date.now();
const all = walk(REPO, []);
const filesMeta = [], skipped = [];
let readErrors = 0, excludedTests = 0;

for (const f of all) {
  const role = classifyRole(f.rel);
  if (EXCLUDE_TESTS && (role === "test" || role === "bench")) { excludedTests++; continue; }
  if (f.bytes > MAX_FILE) { skipped.push({ path: f.rel, bytes: f.bytes }); continue; }
  let text;
  try { text = fs.readFileSync(f.p, "utf8"); } catch (_) { readErrors++; continue; }
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  text = text.replace(/\r\n|\r/g, "\n");
  const parts = text.split("\n");
  if (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  const lines = parts;
  const lang = CODE_EXTS[f.ext];
  let symbols, imports = [];
  if (lang === "python") {
    symbols = pythonSymbols(lines);
    let m; PY_IMPORT_RE.lastIndex = 0;
    while ((m = PY_IMPORT_RE.exec(text))) imports.push(m[1] || m[2]);
    imports = Array.from(new Set(imports)).sort();
  } else {
    symbols = genericSymbols(lines);
  }
  filesMeta.push({ path: f.rel, lang, role, lines: lines.length, bytes: Buffer.byteLength(text, "utf8"), imports, symbols, _text: text });
}

const bundled = {};
let used = 0;
const byRole = [...filesMeta].sort((a, b) => (ROLE_ORDER[a.role] - ROLE_ORDER[b.role]) || byCode(a.path, b.path));
const bundledMeta = [];
for (const meta of byRole) {
  if (used + meta.bytes > MAX_BYTES) continue;
  bundled[meta.path] = { lang: meta.lang, role: meta.role, lines: meta.lines, code: meta._text };
  bundledMeta.push(meta);
  used += meta.bytes;
}
bundledMeta.sort((a, b) => byCode(a.path, b.path));

const indexObj = {
  repo_name: NAME,
  total_files: bundledMeta.length,
  total_lines: bundledMeta.reduce((s, f) => s + f.lines, 0),
  core_files: bundledMeta.filter(f => f.role === "core").map(f => f.path),
  files: bundledMeta.map(({ _text, ...m }) => m)
};

if (REPORT_ONLY) {
  const mb = b => (b / 1048576).toFixed(2) + " MB";
  const byExt = {}, byRoleCnt = {};
  for (const f of bundledMeta) {
    byExt[f.lang] = byExt[f.lang] || { n: 0, bytes: 0 }; byExt[f.lang].n++; byExt[f.lang].bytes += f.bytes;
    byRoleCnt[f.role] = (byRoleCnt[f.role] || 0) + 1;
  }
  console.log("== by language");
  for (const [k, v] of Object.entries(byExt).sort((a, b) => b[1].bytes - a[1].bytes)) {
    console.log("  " + k.padEnd(12), String(v.n).padStart(5), mb(v.bytes).padStart(10));
  }
  console.log("== by role");
  for (const [k, v] of Object.entries(byRoleCnt)) console.log("  " + k.padEnd(12), String(v).padStart(5));
  console.log(JSON.stringify({
    repo: NAME, total_files: indexObj.total_files, total_lines: indexObj.total_lines,
    core_files: indexObj.core_files.length, bundled_mb: +(used / 1048576).toFixed(2),
    skipped_large: skipped.length, excluded_tests: excludedTests,
    seconds: +((Date.now() - t0) / 1000).toFixed(1), read_errors: readErrors
  }, null, 2));
  process.exit(0);
}

const safeJSON = obj => JSON.stringify(obj).replace(/</g, "\\u003c");
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "repo_index.json"), JSON.stringify(indexObj));
fs.writeFileSync(
  path.join(OUT, "repo_sources.js"),
  "window.__REPO_INDEX__ = " + safeJSON(indexObj) + ";\nwindow.__REPO_FILES__ = " + safeJSON(bundled) + ";\n"
);
console.log(JSON.stringify({
  repo: NAME,
  out: OUT,
  total_files: indexObj.total_files,
  total_lines: indexObj.total_lines,
  core_files: indexObj.core_files.length,
  bundled_files: Object.keys(bundled).length,
  bundled_mb: +(used / 1048576).toFixed(2),
  skipped_large: skipped.length,
  excluded_tests: excludedTests,
  seconds: +((Date.now() - t0) / 1000).toFixed(1),
  read_errors: readErrors
}, null, 2));
