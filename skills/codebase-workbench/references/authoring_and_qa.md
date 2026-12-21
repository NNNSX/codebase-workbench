# Design Principles, Large-Repo Scaling & Browser QA Checklist

## 1. Non-Negotiable UX Redlines

1. **Pure Files & Folders in the 3D Drawer**: Never expand AST function/method lists inside the 3D card stack or left directory tree. Symbol outlines belong inside the floating inspector's right-hand analysis pane.
2. **Left Complete Source (54%) ⇄ Right Analysis (46%)**: Keep real, untruncated source code on the left and explanation/outline/labs on the right (resizable 36%–64%). Never replace real source with summarized snippets.
3. **Zero Dashboard Chrome & Zero External CDNs**: Keep only the quiet 50px top bar, collapsible directory tree, 3D card tray, optional bottom mainline rail (auto-hidden when empty), and floating inspector. Never link Google Fonts, Three.js, React, or Tailwind CDNs.
4. **100% Grounded Line Anchors**: Every hotspot, mainline node, diff recipe, and lab highlight must point to verified 1-indexed lines checked by `scripts/audit_data.js`.

---

## 2. Large-Repository Tuning (1,000–10,000+ Files)

The bundled engine (`drawer3d_app.js` + `drawer3d.css`) is battle-tested on **vLLM (9,044 files / 3.49M lines)**:
- **Windowed 3D Drawer**: Only mounts 15 cards around `focusIdx` (`-3` to `+11`), keeping paging smooth even in 300-file folders.
- **Chunked Source Rendering**: Splits source into 100-line `.code-chunk` blocks with `content-visibility: auto` and dynamic height/width estimation (`contain-intrinsic-size`), opening 20,000-line files in ~0.3–0.7s.
- **Incremental Tree Folding**: Expanding/collapsing a folder mutates only that subtree via `DocumentFragment` / `Range.deleteContents()` with a path-keyed `Map`.
- **Sliced Core-First Search**: File matching uses a 10-bucket O(N) classifier (exact core filename matches first, zero `.sort()`); code-line search scans `core` files first in ≤8ms async slices and caps hits at 3 per file when a repo has >50 files.
- **Bundle Size Control**: For huge monorepos where tests/benchmarks make up 30–40% of the repo, pass `--exclude-tests` (and optionally `--max-file-bytes 250000`) to `scaffold_workbench.js` / `extract_repo.js`.

---

## 3. Live Browser QA Checklist

Serve `<target_dir>/dist/` or open the packed single-file HTML in Chrome/Edge/Firefox and verify:

### Desktop (`1440×900`, Light & Dark Themes)
- [ ] `0` console errors, `0` uncaught exceptions, `0` horizontal overflow (`scrollWidth <= innerWidth`).
- [ ] 3D card tabs stagger cleanly across 4 slots with no overlapping text; core folders appear ahead of dot-folders (`.github/`, `.agents/`).
- [ ] Card previews skip SPDX / Apache / MIT copyright banners and display real code or top-level symbol names.
- [ ] Clicking a folder dives into its sub-drawer; clicking breadcrumbs or pressing `Backspace` returns cleanly.
- [ ] Clicking a file opens the floating inspector: left source renders with correct language highlighting (Python multiline docstrings, Rust `//` comments & keywords, C++/CUDA, JS/TS, Bash, Markdown).
- [ ] `.fm-sync` status strip sits cleanly above the source scroll area without obscuring code lines; `.fm-badge` displays symmetric spacing (`file.py · 330 行`).
- [ ] Right pane shows curated hotspots/labs/Temml math (if authored) OR auto-generated symbol outline + inline filter (if unannotated), plus disambiguated local dependency pills (folded after 12).
- [ ] Deep link `#path:L100-110` lands cleanly near the top of the source viewport; `Esc` closes overlays in priority order (search → mods → jargon → tree overlay → inspector).
- [ ] Pressing `Tab` / `Shift+Tab` inside the inspector traps focus cleanly (and on `≥1600px` with docked tree, bridges smoothly between `#treePanel` and `#floatModal` without leaking onto blurred background cards).

### Narrow Viewport (`720×840` & `390×844`)
- [ ] Directory tree collapses into a slide-over drawer behind the `目录` button.
- [ ] Floating inspector switches cleanly between `完整源码` and `解析与实验台` tabs with zero clipped text or horizontal page overflow.
