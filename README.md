# Codebase Workbench Skill

> **Turn any code repository — from 20-file classics (`nanoGPT`) to 9,000-file / 3.5M-line monorepos (`vLLM`) — into a tactile 3D Filing-Cabinet + Floating Inspector reading desk, packaged as a single offline HTML file.**

[English](README.md) | [简体中文](README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Agent Skills Standard](https://img.shields.io/badge/Agent_Skills-Open_Standard-blue.svg)](skills/codebase-workbench/SKILL.md)
[![Node.js 18+](https://img.shields.io/badge/Node.js-18%2B-339933.svg)](skills/codebase-workbench/scripts/scaffold_workbench.js)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero_Runtime_CDNs-orange.svg)](skills/codebase-workbench/resources/js/drawer3d_app.js)

---

## Why This Skill?

Reading an unfamiliar repository in a flat file tree or skimming generic AI summaries loses both spatial context and exact line grounding. **Codebase Workbench** is a repo-agnostic **Agent Skill** (sister project to [paper-interactive-textbook](https://github.com/NNNSX/paper-interactive-textbook)) that turns any codebase into a calm, double-click offline HTML workbench:

- **Physical 3D Filing-Cabinet Drawer**: Folders and files fan along the Z-axis with staggered physical index tabs (4 non-overlapping slots), smooth hover lift, folder diving, breadcrumb / `Backspace` navigation, and a synced collapsible directory tree (`≥1100px` docked; `≥1600px` usable live beside the open inspector).
- **Warm Paper ↔ Deep Space Glass Dual Themes**: Editorial warm ivory (`#F6F2EA`) for daytime reading and frosted charcoal glass (`#121110`) for night sessions — pure CSS 3D + vanilla JS, zero Three.js / React / Tailwind CDNs.
- **Left Complete Source (54%) ⇄ Right Analysis (46%)**:
  - **Auto-Ready for Any Repo**: Automatically generates clickable & filterable **symbol outlines**, skips SPDX/Apache/MIT license headers in card previews, sorts core code folders ahead of hidden dot-folders, disambiguates duplicate local dependency pills (`sched/utils.py`, `config/__init__.py`), and highlights **11 languages** (Python with multiline docstrings, Rust, C/C++/CUDA, JS/TS, Go, Java, Bash, Markdown).
  - **Curated Deep-Dive Support**: Add line-audited hotspots, step-by-step execution mainline tours, Git diff modification recipes, plain-language jargon popovers, offline Temml MathML equations, and bespoke 60fps interactive sandboxes synchronized to real code lines.
- **Battle-Tested at Monorepo Scale (vLLM: 9,044 files / 3.49M lines)**: 15-card windowed 3D drawer, 100-line `content-visibility: auto` source chunks (handles 20k+ line files smoothly), incremental DOM tree folding, and 10-bucket O(N) file + ≤8ms sliced core-first code search.
- **1-Command Single-File Offline Export**: Zero `npm install`, zero Python required — Node.js ≥ 18 scaffolds, extracts, audits, and packs everything (including bundled Temml fonts) into one portable HTML file.

---

## Showcase

### Curated Deep-Dive Mode — `karpathy/nanoGPT` (19 files · 1,487 lines · 545 KB offline HTML)

| 3D Filing-Cabinet Drawer + Docked Directory Tree | Floating Inspector (Warm Paper · Synced Source + Interactive Labs + Temml Math) |
| :---: | :---: |
| ![nanoGPT 3D Drawer](assets/showcase_nanogpt_drawer.png) | ![nanoGPT Light Inspector](assets/showcase_nanogpt_modal_light.png) |
| **Deep Space Dark Glass Theme** | **vLLM Monorepo (9,044 files · 3.49M lines) · Core-First Root Drawer** |
| ![nanoGPT Dark Inspector](assets/showcase_nanogpt_modal_dark.png) | ![vLLM Core-First Root](assets/showcase_vllm_root.png) |

### Instant Monorepo Mode — `vllm-project/vLLM` (9,044 files · 3.49M lines)

| 20,542-Line Rust File · Native Rust Highlighting + Auto 552-Symbol Outline | Core-First Ranked Code Search (`def forward(` Across 24 Core Files) |
| :---: | :---: |
| ![vLLM Rust Highlight & Outline](assets/showcase_vllm_outline_rust.png) | ![vLLM Ranked Search](assets/showcase_vllm_search.png) |

---

## Quick Installation

This repository follows the open **Agent Skills** layout (`skills/codebase-workbench/SKILL.md`). Only **Node.js ≥ 18** is required (zero external packages).

### Option A: Open Skills CLI (`npx skills`)
```bash
npx skills add NNNSX/codebase-workbench
```

### Option B: Manual Copy for Any AI Coding Agent
Clone the repository and copy `skills/codebase-workbench` into your agent's skills directory:

| Agent | Workspace Path | Global Path |
| :--- | :--- | :--- |
| **Antigravity** | `.agents/skills/codebase-workbench/` | `~/.gemini/antigravity/skills/codebase-workbench/` |
| **Claude Code** | `.claude/skills/codebase-workbench/` | `~/.claude/skills/codebase-workbench/` |
| **Codex CLI** | `.agents/skills/codebase-workbench/` | `~/.codex/skills/codebase-workbench/` |
| **Cursor** | `.cursor/skills/codebase-workbench/` | `~/.cursor/skills/codebase-workbench/` |

---

## Usage

### 1. Ask Your AI Agent
Drop any local repository path or GitHub repo into your agent chat and say:

> *"Turn `./my-repo` into an interactive 3D codebase workbench."*
> *"把 `karpathy/nanoGPT` 做成一个离线 3D 立体档案源码导览台，补上核心热点讲解和交互实验台。"*

### 2. Or Run the Zero-Dep CLI Directly (Instant Mode in 2 Commands)

```bash
# 1. Scaffold & extract any local repo (add --exclude-tests for slimmer monorepo bundles)
node skills/codebase-workbench/scripts/scaffold_workbench.js ./my-workbench \
  --repo /path/to/your-repo \
  --name "owner/your-repo"

# 2. Audit & bundle into a single offline HTML file
cd ./my-workbench
node scripts/audit_data.js
node scripts/pack_codebook.js drawer3d.html "your-repo_3D_workbench.html"
```

Open `dist/your-repo_3D_workbench.html` in any modern browser — completely offline, zero servers needed.

---

## Repository Structure

```text
codebase-workbench/
├── README.md
├── README.zh-CN.md
├── LICENSE
├── assets/                                        # Real showcase screenshots (nanoGPT & vLLM)
└── skills/
    └── codebase-workbench/
        ├── SKILL.md                               # Agent Skills specification & 6-step runbook
        ├── scripts/
        │   ├── scaffold_workbench.js              # One-command project scaffolder + extractor trigger
        │   ├── extract_repo.js                    # Zero-dep multi-language extractor (11 langs, symbols, roles, imports)
        │   ├── audit_data.js                      # Line-anchor, index parity, and Temml LaTeX auditor
        │   └── pack_codebook.js                   # Single-file offline HTML bundler (base64 fonts, 0 CDN check)
        ├── resources/
        │   ├── drawer3d.html                      # Repo-agnostic HTML shell template
        │   ├── styles/drawer3d.css                # Warm-paper & dark-glass CSS 3D + inspector styles
        │   ├── js/drawer3d_app.js                 # Repo-agnostic 3D drawer & floating inspector engine
        │   ├── js/workbench_data.template.js      # Starter data layer template
        │   ├── js/workbench_tex.template.js       # Starter offline LaTeX formula twins template
        │   ├── js/workbench_labs.template.js      # Starter per-file interactive lab registry template
        │   └── vendor/temml/                      # Bundled offline Temml 0.14.1 (MIT)
        └── references/
            ├── data_schema.md                     # Complete schema for curated annotations & labs
            └── authoring_and_qa.md                # UX redlines, monorepo tuning & QA checklist
```

## License

Released under the [MIT License](LICENSE). Bundled [Temml](https://temml.org/) is MIT-licensed (see `skills/codebase-workbench/resources/vendor/temml/LICENSE`).
