---
name: codebase-workbench
description: >-
  Turn any local or GitHub code repository — from compact 20-file educational
  codebases to 9,000-file / 3.5M-line production monorepos — into an interactive
  3D Filing-Cabinet + Floating Inspector offline single-file HTML codebase guide
  with warm-paper / dark-glass dual themes, real synchronized source code,
  multi-language syntax highlighting, auto-generated symbol outlines, smart card
  previews, deep links, full-text code search, offline Temml math rendering, and
  optional curated walkthroughs & interactive labs. Use when the user asks to
  turn a repository or codebase into an interactive code guide, codebase
  workbench, source reading desk, or offline HTML codebook.
---

# Codebase Workbench Skill (3D Filing-Cabinet + Floating Inspector)

Transform any code repository into a calm, tactile, **100% offline single-file HTML** source reading workbench — zero CDN requests, zero runtime frameworks (pure CSS 3D + vanilla JS + bundled offline Temml for math), scaling cleanly from 19-file classics (`nanoGPT`) to 9,000+ file production repos (`vLLM`).

All paths below are relative to this skill directory (the folder containing this `SKILL.md`).

## Skill Kit Inventory

- **Golden Repo-Agnostic Engine & Assets** (`./resources/`):
  - [drawer3d.html](./resources/drawer3d.html) — Clean HTML shell template.
  - [drawer3d.css](./resources/styles/drawer3d.css) — Warm-paper physical archive (light) & frosted glass (dark) dual-theme stylesheet, pure CSS 3D filing cabinet, docked/slide-over directory tree, split floating inspector, hanging-indent wrapped code, and MathML wrapping layout.
  - [drawer3d_app.js](./resources/js/drawer3d_app.js) — 100% repo-agnostic engine with 15-card windowed 3D drawer, chunked `content-visibility: auto` source rendering (handles 20k+ line files), multi-language & Python multiline docstring highlighting (11 languages), auto symbol outline + filter, smart SPDX-free card previews, core-first dot-demoted directory sorting, 10-bucket O(N) file + sliced code search, disambiguated local dependency pills, deep links (`#path:L10-20`), visited dots, and full keyboard/a11y navigation.
  - Starter templates: [workbench_data.template.js](./resources/js/workbench_data.template.js), [workbench_tex.template.js](./resources/js/workbench_tex.template.js), [workbench_labs.template.js](./resources/js/workbench_labs.template.js).
  - Offline math engine: `./resources/vendor/temml/` (Temml 0.14.1, MIT, bundled locally).
- **Zero-Dependency Node.js Scripts** (`./scripts/`, requires Node.js ≥ 18, zero `npm install`):
  - [scaffold_workbench.js](./scripts/scaffold_workbench.js) — One-command project scaffolder + deterministic repo extractor.
  - [extract_repo.js](./scripts/extract_repo.js) — Walks the target repo, classifies roles (`core`, `config`, `test`, `bench`, `data_script`, `doc`), extracts 1-indexed symbols & Python imports, and generates `data/repo_index.json` + `data/repo_sources.js`.
  - [audit_data.js](./scripts/audit_data.js) — Validates index/source parity, every line anchor in `WORKBENCH_DATA` / `WORKBENCH_FILE_LABS`, and every LaTeX entry in `WORKBENCH_TEX`.
  - [pack_codebook.js](./scripts/pack_codebook.js) — Bundles CSS (with base64 fonts), JS, Temml, and extracted sources into a single offline HTML file with zero external references.
- **References** (`./references/`):
  - [data_schema.md](./references/data_schema.md) — Exact data contracts for `WORKBENCH_DATA`, `WORKBENCH_TEX`, and `WORKBENCH_FILE_LABS`.
  - [authoring_and_qa.md](./references/authoring_and_qa.md) — Non-negotiable UX redlines, large-repo scale guidelines, and live browser QA checklist.

---

## Two Operating Modes

Choose the mode that matches the repository size and the user's goal:

1. **Instant Exploration Mode (Large Repos / First Pass, e.g., 500–10,000+ files)**:
   Run Step 1 → Step 5 → Step 6 directly. Even with zero hand-written annotations, the workbench automatically provides 3D folder navigation (core folders first, dot-folders last), smart SPDX-free card previews, auto-generated clickable & filterable symbol outlines, multi-language syntax highlighting, disambiguated dependency pills, sliced full-text code search, and clean hiding of the empty bottom rail.
2. **Curated Deep-Dive Mode (Focused / Educational Repos, e.g., 5–100 core files)**:
   Run all 6 steps — enriching `js/workbench_data.js` (file roles, line-anchored hotspots, execution mainline tour, modification diff recipes, jargon popovers), `js/workbench_tex.js` (LaTeX formula twins), and optional `js/workbench_labs.js` (per-file 60fps interactive sandboxes synchronized to real lines).

---

## Step-by-Step Runbook

> **Prerequisites**: Node.js ≥ 18 (`node -v`). No Python or `npm install` needed.

### Step 1: Scaffold Workbench & Deterministically Extract Source

From the skill directory (or using absolute paths to `scripts/scaffold_workbench.js`):

```bash
node scripts/scaffold_workbench.js <target_dir> \
  --repo <path/to/local/repo> \
  --name "<owner/repo>" \
  --url "https://github.com/<owner>/<repo>"
```

Useful flags for huge monorepos:
- `--exclude-tests`: Omit `test` and `bench` files (typically shrinks monorepo bundles by ~30–40%).
- `--max-file-bytes 250000`: Skip giant generated files over 250 KB.
- `--max-bytes 0`: Unlimited total source budget (default).

Inspect the generated `data/repo_index.json` summary (`total_files`, `total_lines`, `core_files`) to understand the repository structure before writing any commentary.

### Step 2: Keep Engine 100% Repo-Agnostic

- **Never** hardcode repository names, file paths, or explanations inside `js/drawer3d_app.js` or `styles/drawer3d.css`.
- Put ALL repository-specific content strictly in `js/workbench_data.js`, `js/workbench_tex.js`, and `js/workbench_labs.js`.

### Step 3: Author Curated Annotations (Curated Mode; Skip for Pure Auto Mode)

Consult [data_schema.md](./references/data_schema.md) and read the actual source files (with exact 1-indexed line numbers) before authoring:

1. **`js/workbench_data.js`**:
   - Set `coreOrder` to pin the 3–6 most important entry files to the front of their drawer folder.
   - Populate `fileMeta` (concise `role`, `summary`, `kv`, `highlights`, `tags`).
   - Populate `hotspots[file]` (real `[start, end]` ranges, concise `body`, `visualFlow` line anchors, `whatIf` failure analysis, optional `inlineNotes`).
   - Populate `archDiagram.nodes` (4–8 step end-to-end execution mainline driving the bottom rail & auto tour) and optional `modRecipes` (concrete diff recipes with exact line anchors) and `jargon` (plain-language popovers).
2. **`js/workbench_tex.js`**:
   - For any plain-text mathematical formula used in `kv`, `visualFlow`, or `prose`, add an exact key → LaTeX value entry so offline Temml renders publication-grade MathML.
3. **`js/workbench_labs.js`** (optional):
   - Register bespoke interactive sandboxes on `window.WORKBENCH_FILE_LABS[filePath]`. Every lab interaction should pulse-highlight real code lines via `api.focusRange(a, b, label)` and release timers/listeners via `api.onCleanup(fn)`.

### Step 4: Static Syntax & Grounding Audit

Run syntax checks and the line-anchor auditor inside `<target_dir>`:

```bash
cd <target_dir>
node --check js/workbench_data.js
node --check js/workbench_tex.js
node --check js/workbench_labs.js
node --check js/drawer3d_app.js
node scripts/audit_data.js
```

Require `errors: 0` (`status: "PASS"`). Never ship a single drifted line anchor or broken LaTeX expression.

### Step 5: Pack Standalone Offline Single-File HTML

```bash
cd <target_dir>
node scripts/pack_codebook.js drawer3d.html "<RepoName>_3D档案导览台.html"
```

Confirm `"leftovers": []` — proving zero external CDNs, zero un-inlined scripts/stylesheets, and all Temml font assets embedded as base64.

### Step 6: Live Visual & Interactive QA

Consult [authoring_and_qa.md](./references/authoring_and_qa.md) and verify the packed HTML in a real browser (`1440×900` light & dark themes, plus `720×840` narrow screen):
- `0` console/page errors and `0` horizontal overflow.
- 3D card stack tabs stagger cleanly with zero overlap; folder dive & `Backspace` return smoothly.
- Opening a file shows left synchronized source + right analysis (curated hotspots/labs or auto symbol outline + filter + disambiguated dependencies).
- Syntax highlighting matches the file's language (Python multiline docstrings, Rust/C++/CUDA/JS/TS/Go/Java/Bash/Markdown).
- Search (`/`), deep links (`#path:L10-20`), wrap toggle, copy range, theme toggle, and `Esc` / `Tab` keyboard navigation all work cleanly.
