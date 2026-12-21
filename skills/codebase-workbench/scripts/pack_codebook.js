#!/usr/bin/env node
// Single-file offline HTML bundler: inlines local stylesheets (embedding relative url()
// fonts/images as base64) and (data|js|vendor)/ scripts into one zero-dependency HTML file.
//
// Usage:
//   node scripts/pack_codebook.js [--root <workbench_dir>] [drawer3d.html] [output.html]
"use strict";
const fs = require("fs");
const path = require("path");

const argv = process.argv.slice(2);
let root = path.resolve(__dirname, "..");
const pos = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--root" && argv[i + 1]) { root = path.resolve(process.cwd(), argv[++i]); continue; }
  pos.push(argv[i]);
}
const entry = pos[0] || "drawer3d.html";
const outName = pos[1] || "codebase_3d_workbench.html";

const read = p => fs.readFileSync(path.join(root, p), "utf8").replace(/^\uFEFF/, "");
let html = read(entry);
const inlined = [];

const MIME = {
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf",
  ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"
};
const unembedded = [];
const readCSS = href => read(href).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => {
  if (/^(data:|%23|#)/i.test(u)) return m;
  if (/^https?:/i.test(u)) { unembedded.push(href + " -> external " + u); return m; }
  const file = path.join(root, path.dirname(href), u.split(/[?#]/)[0]);
  const mime = MIME[path.extname(file).toLowerCase()];
  if (!mime || !fs.existsSync(file)) { unembedded.push(href + " -> " + u); return m; }
  return `url("data:${mime};base64,${fs.readFileSync(file).toString("base64")}")`;
});

html = html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/g, (m, href) => {
  inlined.push(href);
  return `<style>\n${readCSS(href)}\n</style>`;
});

const jsBlocks = [];
html = html.replace(/<script\s+src="((?:data|js|vendor)\/[^"]+)"><\/script>\s*/g, (m, src) => {
  inlined.push(src);
  const code = read(src).replace(/<\/script/gi, "<\\/script");
  jsBlocks.push(`<script>\n${code}\n</script>\n`);
  return "";
});

// Check the HTML shell BEFORE injecting repo_sources.js so source files that mention
// "<link" or "<script src=" never trigger false-positive leftovers.
const leftovers = [];
if (/<script\s+src=/i.test(html)) leftovers.push("un-inlined <script src>");
if (/<link\b/i.test(html)) leftovers.push("un-inlined <link>");
if (/<script[^>]+src="https?:/i.test(html) || /<link[^>]+href="https?:/i.test(html)) leftovers.push("external CDN reference");
unembedded.forEach(u => leftovers.push("un-embedded url(): " + u));

// Function replacer prevents "$`" / "$'" inside vendor libraries from being expanded.
html = html.replace("</body>", () => jsBlocks.join("") + "</body>");

const dist = path.join(root, "dist");
const out = path.isAbsolute(outName) ? outName : path.join(dist, outName);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html, "utf8");
console.log(JSON.stringify({
  entry,
  output: out,
  size_kb: +(fs.statSync(out).size / 1024).toFixed(1),
  inlined: inlined.length,
  scripts: jsBlocks.length,
  leftovers
}, null, 2));
process.exit(leftovers.length ? 1 : 0);
