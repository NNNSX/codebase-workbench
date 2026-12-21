#!/usr/bin/env node
// Grounding & line-anchor auditor for any Codebase Workbench project.
// Validates that:
//   1. __REPO_INDEX__ and __REPO_FILES__ match 1:1 with exact line counts.
//   2. Every file path and 1-indexed line anchor in WORKBENCH_DATA (fileMeta, hotspots,
//      inlineNotes, visualFlow, archDiagram, anatomyDiagram, modRecipes, symbolNotes,
//      coreOrder) and WORKBENCH_FILE_LABS exists inside real bundled source lines.
//   3. Every LaTeX entry in WORKBENCH_TEX compiles cleanly with bundled Temml (if present).
//
// Usage:
//   node scripts/audit_data.js [--root <workbench_dir>]
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const argv = process.argv.slice(2);
const rIdx = argv.indexOf("--root");
const root = rIdx !== -1 && argv[rIdx + 1] ? path.resolve(process.cwd(), argv[rIdx + 1]) : path.resolve(__dirname, "..");

const ctx = {};
ctx.window = ctx;
ctx.globalThis = ctx;
ctx.self = ctx;
vm.createContext(ctx);
const loadIfExists = rel => {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) return false;
  vm.runInContext(fs.readFileSync(full, "utf8").replace(/^\uFEFF/, ""), ctx, { filename: rel });
  return true;
};

if (!loadIfExists("data/repo_sources.js")) {
  console.error("Missing data/repo_sources.js in " + root);
  process.exit(1);
}
loadIfExists("js/workbench_data.js");
loadIfExists("js/workbench_tex.js");
loadIfExists("js/workbench_labs.js");
loadIfExists("vendor/temml/temml.min.js");

const D = ctx.window.WORKBENCH_DATA || {};
const TEX = ctx.window.WORKBENCH_TEX || {};
const LABS = ctx.window.WORKBENCH_FILE_LABS || {};
const F = ctx.window.__REPO_FILES__ || {};
const I = ctx.window.__REPO_INDEX__ || { files: [] };
const temml = ctx.window.temml || ctx.temml || null;

let checks = 0, errors = 0;
const lineCount = entry => {
  const parts = String(entry.code || "").split(/\r\n|\n|\r/);
  if (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  return parts.length;
};
const LIMITS = {};
Object.keys(F).forEach(p => { LIMITS[p] = lineCount(F[p]); });

function checkRange(file, a, b, what) {
  checks++;
  if (!F[file]) { errors++; console.log(`  FAIL ${what} -> unknown file "${file}"`); return; }
  const lim = LIMITS[file];
  const ok = Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b >= a && b <= lim;
  if (!ok) { errors++; console.log(`  FAIL ${what} -> ${file}:L${a}-${b} outside 1..${lim}`); }
}

// 1. Index <-> sources parity
(I.files || []).forEach(f => {
  checks++;
  if (!F[f.path]) { errors++; console.log(`  FAIL index file missing in sources: ${f.path}`); return; }
  if (F[f.path].lines !== f.lines || LIMITS[f.path] !== f.lines) {
    errors++;
    console.log(`  FAIL line count drift ${f.path}: index=${f.lines} sources=${F[f.path].lines} actual=${LIMITS[f.path]}`);
  }
});
checks++;
if (Object.keys(F).length !== (I.files || []).length) {
  errors++;
  console.log(`  FAIL sources has ${Object.keys(F).length} files, index has ${(I.files || []).length}`);
}

// 2. Hotspots + inlineNotes + visualFlow
Object.keys(D.hotspots || {}).forEach(file => {
  (D.hotspots[file] || []).forEach((h, i) => {
    checkRange(file, h.start, h.end, `hotspot[${i}] "${h.title}"`);
    (h.inlineNotes || []).forEach(n => checkRange(file, n.line, n.line, `inlineNote of "${h.title}"`));
    (h.visualFlow || []).forEach(s => { if (Array.isArray(s.lines)) checkRange(file, s.lines[0], s.lines[1], `visualFlow "${s.label}" of "${h.title}"`); });
  });
});

// 3. Mainline + anatomy diagrams
((D.archDiagram || {}).nodes || []).forEach((n, i) => {
  if (!Array.isArray(n.range) || n.range.length < 2) { checks++; errors++; console.log(`  FAIL archDiagram[${i}] "${n.title}" -> missing range [start, end]`); return; }
  checkRange(n.file, n.range[0], n.range[1], `archDiagram[${i}] "${n.title}"`);
});
((D.anatomyDiagram || {}).nodes || []).forEach((n, i) => {
  if (!Array.isArray(n.range) || n.range.length < 2) { checks++; errors++; console.log(`  FAIL anatomyDiagram[${i}] "${n.title}" -> missing range [start, end]`); return; }
  checkRange(n.file, n.range[0], n.range[1], `anatomyDiagram[${i}] "${n.title}"`);
});

// 4. Mod recipes
(D.modRecipes || []).forEach(r => {
  (r.locs || []).forEach(l => {
    if (!Array.isArray(l.range) || l.range.length < 2) { checks++; errors++; console.log(`  FAIL modRecipe "${r.title}" loc "${l.label}" -> missing range [start, end]`); return; }
    checkRange(l.file, l.range[0], l.range[1], `modRecipe "${r.title}" loc "${l.label}"`);
  });
});

// 5. Symbol notes -> real extracted symbols
const fileMap = new Map((I.files || []).map(f => [f.path, f]));
Object.keys(D.symbolNotes || {}).forEach(key => {
  checks++;
  const [file, qual] = key.split("::");
  const entry = fileMap.get(file);
  const parts = (qual || "").split(".");
  const sym = entry && entry.symbols && entry.symbols.find(s => s.name === parts[0]);
  if (!sym) { errors++; console.log(`  FAIL symbolNotes "${key}" -> no such class/function`); return; }
  if (parts[1]) {
    const m = (sym.methods || []).find(x => x.name === parts[1]);
    if (!m) { errors++; console.log(`  FAIL symbolNotes "${key}" -> no such method`); return; }
    checkRange(file, m.start, m.end, `symbolNotes "${key}"`);
  } else {
    checkRange(file, sym.start, sym.end, `symbolNotes "${key}"`);
  }
});

// 6. fileMeta, coreOrder, WORKBENCH_FILE_LABS file paths
Object.keys(D.fileMeta || {}).forEach(p => { checks++; if (!F[p]) { errors++; console.log(`  FAIL fileMeta unknown file "${p}"`); } });
(D.coreOrder || []).forEach(p => { checks++; if (!F[p]) { errors++; console.log(`  FAIL coreOrder unknown file "${p}"`); } });
Object.keys(LABS).forEach(p => { checks++; if (!F[p]) { errors++; console.log(`  FAIL WORKBENCH_FILE_LABS unknown file "${p}"`); } });

// 7. WORKBENCH_TEX compilation check
const texEntries = Object.entries(TEX);
if (texEntries.length) {
  if (!temml || typeof temml.renderToString !== "function") {
    checks++; errors++; console.log("  FAIL WORKBENCH_TEX has entries but vendor/temml/temml.min.js is missing");
  } else {
    texEntries.forEach(([k, tex]) => {
      checks++;
      try { temml.renderToString(tex, { throwOnError: true }); }
      catch (e) { errors++; console.log(`  FAIL WORKBENCH_TEX "${k}": ${e.message}`); }
    });
  }
}

const summary = {
  files: Object.keys(F).length,
  total_lines: Object.values(LIMITS).reduce((a, b) => a + b, 0),
  tex_entries: Object.keys(TEX).length,
  checks,
  errors,
  status: errors ? "FAIL" : "PASS"
};
console.log(JSON.stringify(summary, null, 2));
process.exit(errors ? 1 : 0);
