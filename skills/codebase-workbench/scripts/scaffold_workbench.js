#!/usr/bin/env node
// One-command scaffolder for Codebase Workbench.
// Copies golden engine assets, vendor Temml, turnkey scripts, and starter templates into
// <target_dir>, then runs extract_repo.js against --repo to generate data/repo_sources.js.
//
// Usage:
//   node scripts/scaffold_workbench.js <target_dir> --repo <path/to/repo>
//        [--name <owner/repo>] [--url <https://...>] [--slug <storage_prefix>]
//        [--max-bytes 0] [--max-file-bytes 0] [--exclude-tests]
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const argv = process.argv.slice(2);
if (!argv.length || argv.includes("--help") || argv.includes("-h")) {
  console.log("Usage: node scaffold_workbench.js <target_dir> --repo <path/to/repo> [--name <owner/repo>] [--url <url>] [--slug <prefix>] [--max-bytes 0] [--max-file-bytes 0] [--exclude-tests]");
  process.exit(0);
}

const VALUE_FLAGS = new Set(["--repo", "--name", "--url", "--slug", "--max-bytes", "--max-file-bytes"]);
const BOOL_FLAGS = new Set(["--exclude-tests"]);
const opts = {};
const positional = [];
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
  if (a.startsWith("--")) {
    console.error("Unknown option: " + a);
    process.exit(2);
  }
  positional.push(a);
}

const targetArg = positional[0];
const repoArg = opts["--repo"];
if (!targetArg || !repoArg) {
  console.error("Both <target_dir> (positional) and --repo <path/to/repo> are required.");
  process.exit(2);
}

for (const nf of ["--max-bytes", "--max-file-bytes"]) {
  if (opts[nf] !== undefined) {
    const n = Number(opts[nf]);
    if (!Number.isFinite(n) || n < 0) {
      console.error("Invalid numeric value for " + nf + ": " + opts[nf]);
      process.exit(2);
    }
  }
}

const skillDir = path.resolve(__dirname, "..");
const resDir = path.join(skillDir, "resources");
const targetDir = path.resolve(process.cwd(), targetArg);
const repoDir = path.resolve(process.cwd(), repoArg);

if (!fs.existsSync(repoDir) || !fs.statSync(repoDir).isDirectory()) {
  console.error("Repository directory not found: " + repoDir);
  process.exit(1);
}

// Guard: never scaffold directly onto or inside the source repository
const normCase = p => process.platform === "win32" ? p.toLowerCase() : p;
const relInside = path.relative(normCase(repoDir), normCase(targetDir));
if (relInside === "" || (!relInside.startsWith("..") && !path.isAbsolute(relInside))) {
  console.error("Refusing to scaffold inside the source repository (--repo). Choose an output directory outside: " + repoDir);
  process.exit(2);
}

const repoName = opts["--name"] || path.basename(repoDir);
const repoUrl = opts["--url"] || "";
const slug = (opts["--slug"] || repoName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "codebook");
const title = `${repoName} · 3D 立体档案导览台`;

const escHTML = s => String(s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const escJSStr = s => JSON.stringify(String(s)).slice(1, -1).replace(/<\/script/gi, "<\\/script");

function copyFileEnsure(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function fillTemplate(src, dst, vars, escFn, overwrite) {
  if (!overwrite && fs.existsSync(dst)) return false;
  const raw = fs.readFileSync(src, "utf8");
  const txt = raw.replace(/\{\{(TITLE|REPO_NAME|REPO_URL|STORAGE_PREFIX)\}\}/g, (_, k) => escFn(vars[k] || ""));
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, txt, "utf8");
  return true;
}

// 1. Copy golden engine, CSS, and offline Temml
copyFileEnsure(path.join(resDir, "styles/drawer3d.css"), path.join(targetDir, "styles/drawer3d.css"));
copyFileEnsure(path.join(resDir, "js/drawer3d_app.js"), path.join(targetDir, "js/drawer3d_app.js"));
copyDir(path.join(resDir, "vendor/temml"), path.join(targetDir, "vendor/temml"));

// 2. Copy turnkey scripts into target project
for (const s of ["extract_repo.js", "pack_codebook.js", "audit_data.js"]) {
  copyFileEnsure(path.join(__dirname, s), path.join(targetDir, "scripts", s));
}

// 3. Render HTML shell and starter data layers (single-pass format-safe escaping; preserve existing data)
const vars = { TITLE: title, REPO_NAME: repoName, REPO_URL: repoUrl, STORAGE_PREFIX: slug };
fillTemplate(path.join(resDir, "drawer3d.html"), path.join(targetDir, "drawer3d.html"), vars, escHTML, true);
const createdData = fillTemplate(path.join(resDir, "js/workbench_data.template.js"), path.join(targetDir, "js/workbench_data.js"), vars, escJSStr, false);
const createdTex = fillTemplate(path.join(resDir, "js/workbench_tex.template.js"), path.join(targetDir, "js/workbench_tex.js"), vars, escJSStr, false);
const createdLabs = fillTemplate(path.join(resDir, "js/workbench_labs.template.js"), path.join(targetDir, "js/workbench_labs.js"), vars, escJSStr, false);

// 4. Extract target repository into <target_dir>/data/
const extractArgs = [
  path.join(targetDir, "scripts/extract_repo.js"),
  "--repo", repoDir,
  "--out", path.join(targetDir, "data"),
  "--name", repoName
];
if (opts["--max-bytes"] !== undefined) extractArgs.push("--max-bytes", opts["--max-bytes"]);
if (opts["--max-file-bytes"] !== undefined) extractArgs.push("--max-file-bytes", opts["--max-file-bytes"]);
if (opts["--exclude-tests"]) extractArgs.push("--exclude-tests");

const run = spawnSync(process.execPath, extractArgs, { stdio: "inherit" });
if (run.status !== 0) process.exit(run.status || 1);

console.log(JSON.stringify({
  scaffolded: targetDir,
  repo: repoDir,
  repoName,
  storagePrefix: slug,
  created_starters: { workbench_data: createdData, workbench_tex: createdTex, workbench_labs: createdLabs },
  next_step: `node "${path.join(targetDir, "scripts/pack_codebook.js")}" drawer3d.html "${slug}_3D档案导览台.html"`
}, null, 2));
