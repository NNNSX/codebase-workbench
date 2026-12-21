# Codebase Workbench · 3D 立体档案源码导览台 Skill

> **将任意代码仓库（小到 19 文件的 `nanoGPT`，大到 9,044 文件 / 349 万行的 `vLLM` 整仓）转化为「3D 立体档案抽屉 + 左右同步悬浮解析窗」交互式源码精读台，并一键打包为零外部依赖的单文件离线 HTML。**

[English](README.md) | [简体中文](README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Agent Skills Standard](https://img.shields.io/badge/Agent_Skills-Open_Standard-blue.svg)](skills/codebase-workbench/SKILL.md)
[![Node.js 18+](https://img.shields.io/badge/Node.js-18%2B-339933.svg)](skills/codebase-workbench/scripts/scaffold_workbench.js)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero_Runtime_CDNs-orange.svg)](skills/codebase-workbench/resources/js/drawer3d_app.js)

---

## 为什么做这个 Skill？

读陌生代码库时，扁平目录树容易迷路，纯文字 AI 总结又和真实行号脱节。**Codebase Workbench** 是开源论文精读技能 [paper-interactive-textbook](https://github.com/NNNSX/paper-interactive-textbook) 的姐妹项目，以纯 CSS 3D + 原生 JS 打造一套 **100% 仓库无关、双击离线即用** 的源码导览工作台：

- **实体 3D 档案抽屉隐喻**：文件与文件夹沿 Z 轴错落排布（4 槽位实体耳标永不重叠），滚轮 / 方向键翻阅、点击下潜进子抽屉、`Backspace` / 面包屑顺滑上浮，并配有可折叠目录树（`≥1100px` 停靠，`≥1600px` 开窗时与解析窗并排实时可点）。
- **暖纸实体档案室 ↔ 深邃空间毛玻璃双主题**：默认温润象牙暖纸（`#F6F2EA`），一键切换暗色磨砂玻璃（`#121110`），零 Three.js / React / Tailwind 外部 CDN。
- **左完整真源码（54%）⇄ 右深度解析（46%）**：
  - **任意仓库开箱即用（极速模式）**：自动将核心目录排在隐藏点号目录之前、卡片预览自动跳过 SPDX / Apache / MIT 版权头并展示顶层符号、无人工讲解时右栏自动生成可过滤的**符号大纲**、支持 **11 种语言语法高亮**（含 Python 多行 docstring 与 Rust 生命周期保护）、本地依赖胶囊自动消歧与折叠、支持 `#path:L10-20` 深链与续读记忆。
  - **精读讲解与交互实验台（精编模式）**：可按需在数据层补充逐行锚定热点、底部全仓执行主线自动演练、现代改造 Git Diff 配方、虚线下划线术语点译、内置离线 Temml 数学公式排版，以及与左侧源码实时脉冲联动的 60fps 交互实验台。
- **超大规模整仓实测验证（vLLM 9,044 文件 / 349 万行）**：15 卡滑动窗口 3D 抽屉、每 100 行分块 `content-visibility: auto` 源码渲染（2 万行大文件顺滑打开与滚动）、增量目录树折叠、10 桶 O(N) 文件相关性排序 + ≤8ms 切片核心优先代码行搜索。
- **零依赖纯 Node.js 工具链**：仅需 Node.js ≥ 18，无需 `npm install` 也不依赖 Python，内置脚手架、抽取器、行号与公式审计器、单文件打包器。

---

## 实测效果预览

### 精编模式 — `karpathy/nanoGPT`（19 文件 · 1,487 行 · 545 KB 单文件离线 HTML）

| 3D 立体档案抽屉 + 左侧停靠目录树 | 悬浮解析窗（暖纸浅色 · 左真源码 ⇄ 右实验台 / 热点 / 离线公式） |
| :---: | :---: |
| ![nanoGPT 3D 抽屉](assets/showcase_nanogpt_drawer.png) | ![nanoGPT 浅色解析窗](assets/showcase_nanogpt_modal_light.png) |
| **深邃空间暗色毛玻璃主题** | **vLLM 整仓（9,044 文件 · 349 万行）· 核心目录优先首屏** |
| ![nanoGPT 暗色解析窗](assets/showcase_nanogpt_modal_dark.png) | ![vLLM 核心目录首屏](assets/showcase_vllm_root.png) |

### 极速整仓模式 — `vllm-project/vLLM`（9,044 文件 · 349 万行）

| 20,542 行 Rust 源码 · 原生 Rust 语法高亮 + 右栏 552 项可过滤符号大纲 | 核心优先相关性代码搜索（`def forward(` 跨 24 个核心文件） |
| :---: | :---: |
| ![vLLM Rust 高亮与符号大纲](assets/showcase_vllm_outline_rust.png) | ![vLLM 相关性搜索](assets/showcase_vllm_search.png) |

---

## 快速安装

本仓库遵循开放的 **Agent Skills** 规范（`skills/codebase-workbench/SKILL.md`），仅需本机安装 **Node.js ≥ 18**（零第三方依赖）。

### 方式 A：使用 Open Skills CLI
```bash
npx skills add NNNSX/codebase-workbench
```

### 方式 B：手动拷入任意 AI 编程工具的 Skills 目录
克隆本仓库后，将 `skills/codebase-workbench` 复制到对应路径即可自动生效：

| Agent 平台 | 工作区路径 | 全局路径 |
| :--- | :--- | :--- |
| **Antigravity** | `.agents/skills/codebase-workbench/` | `~/.gemini/antigravity/skills/codebase-workbench/` |
| **Claude Code** | `.claude/skills/codebase-workbench/` | `~/.claude/skills/codebase-workbench/` |
| **Codex CLI** | `.agents/skills/codebase-workbench/` | `~/.codex/skills/codebase-workbench/` |
| **Cursor** | `.cursor/skills/codebase-workbench/` | `~/.cursor/skills/codebase-workbench/` |

---

## 使用方式

### 1. 直接让 AI Agent 执行
在对话中给出本地仓库路径或 GitHub 仓库，说一句：

> **“把这个代码仓库做成 3D 立体档案源码导览台”**
> **“把 `karpathy/nanoGPT` 做成离线交互导览台，并补齐核心热点、主线演练和实验台”**

### 2. 或直接用零依赖命令行两步生成（极速模式）

```bash
# 1. 一键建工程并抽取源码（超大仓可加 --exclude-tests 排除测试与基准脚本瘦身）
node skills/codebase-workbench/scripts/scaffold_workbench.js ./my-workbench \
  --repo /path/to/your-repo \
  --name "owner/your-repo"

# 2. 行号与数据审计 + 打包零依赖单文件离线 HTML
cd ./my-workbench
node scripts/audit_data.js
node scripts/pack_codebook.js drawer3d.html "your-repo_3D档案导览台.html"
```

双击打开生成的 `dist/your-repo_3D档案导览台.html` 即可全离线浏览。

---

## 仓库目录结构

```text
codebase-workbench/
├── README.md
├── README.zh-CN.md
├── LICENSE
├── assets/                                        # nanoGPT 与 vLLM 实拍预览图
└── skills/
    └── codebase-workbench/
        ├── SKILL.md                               # Agent Skills 规范入口与 6 步工作流
        ├── scripts/
        │   ├── scaffold_workbench.js              # 一键脚手架（复制引擎资产 + 自动抽取源码）
        │   ├── extract_repo.js                    # 零依赖多语言抽取器（11 语言、符号区间、角色分类、导入解析）
        │   ├── audit_data.js                      # 行号越界、索引一致性与离线 Temml 公式编译审计器
        │   └── pack_codebook.js                   # 单文件离线 HTML 打包器（内嵌字体与脚本、零外链检查）
        ├── resources/
        │   ├── drawer3d.html                      # 仓库无关 HTML 页面骨架模板
        │   ├── styles/drawer3d.css                # 暖纸/暗色 CSS 3D 抽屉与悬浮解析窗样式
        │   ├── js/drawer3d_app.js                 # 仓库无关 3D 档案引擎
        │   ├── js/workbench_data.template.js      # 数据层起步模板
        │   ├── js/workbench_tex.template.js       # 离线 LaTeX 公式对照表模板
        │   ├── js/workbench_labs.template.js      # 按文件挂载交互实验台模板
        │   └── vendor/temml/                      # 内嵌离线 Temml 0.14.1（MIT）
        └── references/
            ├── data_schema.md                     # 精编数据层与实验台完整 Schema 说明
            └── authoring_and_qa.md                # 设计红线、超大仓调优与浏览器 QA 清单
```

## 开源协议

基于 [MIT License](LICENSE) 开源。内嵌公式排版库 [Temml](https://temml.org/) 同样采用 MIT 协议（见 `skills/codebase-workbench/resources/vendor/temml/LICENSE`）。
