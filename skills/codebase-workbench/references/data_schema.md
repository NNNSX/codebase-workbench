# Data Schema Reference (`WORKBENCH_DATA` / `WORKBENCH_TEX` / `WORKBENCH_FILE_LABS`)

All repository-specific knowledge lives in three files under `<target_dir>/js/`. Every file path is a POSIX repo-relative string (e.g., `"src/model.py"`), and every line number is **1-indexed inclusive**.

---

## 1. `js/workbench_data.js` (`window.WORKBENCH_DATA`)

```js
window.WORKBENCH_DATA = {
  repoName: "owner/repo",             // Top-bar brand and <title>
  repoUrl: "https://github.com/...",  // Optional repo URL
  storagePrefix: "my_repo",           // Isolates localStorage (theme, wrap, split, seen, last)
  coreOrder: ["model.py", "train.py"],// Optional priority order for core files in drawers & tree

  fileMeta: {
    "model.py": {
      role: "One-line architectural role",
      summary: "2–3 sentence crisp overview of responsibilities.",
      kv: [
        ["Input → Output", "idx [B, T] → logits [B, T|1, V]"],
        ["Params", "124.44M (12L · 12H · 768D · V=50304)"]
      ],
      highlights: [
        "Key architectural insight #1.",
        "Key architectural insight #2."
      ],
      tags: "transformer attention flash"   // Space-separated keywords (indexed by search)
    }
  },

  hotspots: {
    "model.py": [
      {
        title: "Causal Self-Attention with FlashAttention",
        start: 29,
        end: 76,
        body: "Clear explanation grounded directly in lines 29–76.",
        visualFlow: [
          { label: "QKV Projection", val: "[B, T, C] → 3 × [B, T, C]", lines: [35, 35], tone: "pine" },
          { label: "Fast Path", val: "F.scaled_dot_product_attention(..., is_causal=True)", lines: [62, 64], tone: "amber" }
        ],
        kv: [["Heads", "768 / 12 = 64"]],
        whatIf: "What breaks if causal masking or residual scaling is removed.",
        inlineNotes: [
          { line: 45, text: "Auto-detects PyTorch >= 2.0 FlashAttention." }
        ]
      }
    ]
  },

  symbolNotes: {
    // Key format: "<repo_relative_path>::<TopSymbol>" or "<path>::<Class>.<method>"
    "model.py::GPT.forward": {
      body: "Triggered when clicking a non-hotspot code line inside GPT.forward.",
      visualFlow: [],
      kv: [],
      whatIf: ""
    }
  },

  archDiagram: {
    // Drives the bottom mainline rail + automated 3D drawer tour (hide rail automatically when empty)
    nodes: [
      {
        badge: "Model",                     // Short label on bottom pill (2–6 chars)
        title: "GPT Forward & Loss",        // Note: do NOT prepend "1. " (engine adds "01 · ")
        note: "One-sentence summary shown in the tour caption.",
        file: "model.py",
        range: [170, 193]
      }
    ]
  },

  modRecipes: [
    // Drives the bottom "二次修改" popover + per-file quiet fold
    {
      id: "rmsnorm",
      title: "Replace LayerNorm with RMSNorm",
      tag: "LLaMA Style",
      sub: "Drop mean centering and bias for faster normalization.",
      summary: "Short explanation of why modern LLMs prefer RMSNorm.",
      locs: [
        { file: "model.py", range: [18, 27], label: "model.py:L18–27" }
      ],
      diff: [
        ["hdr", "@@ -18,10 +18,8 @@ class RMSNorm(nn.Module):"],
        ["del", "- return F.layer_norm(input, self.weight.shape, self.weight, self.bias, 1e-5)"],
        ["add", "+ return input * torch.rsqrt(input.pow(2).mean(-1, keepdim=True) + 1e-5) * self.weight"]
      ],
      gotcha: "Remember to remove bias parameters from weight-decay grouping if needed."
    }
  ],

  jargon: {
    // Auto-linked inside prose with dotted underline + clickable plain-language popover
    flash_attn: {
      term: "FlashAttention（IO 感知融合注意力）",
      plain: "Tiles Q/K/V inside fast on-chip SRAM instead of writing the N×N matrix to HBM.",
      role: "Used in model.py:L62–64 whenever PyTorch >= 2.0 is detected."
    }
  }
};
```

> **Automatic Graceful Degradation**: If `hotspots[file]` is empty, the engine automatically renders a clickable, filterable **Auto Symbol Outline** from `repo_index.json` (`idx.symbols`). If `archDiagram.nodes` and `modRecipes` are both empty, the bottom rail collapses completely (`--rail-h: 0px`) so the 3D drawer reclaims the full stage height.

---

## 2. `js/workbench_tex.js` (`window.WORKBENCH_TEX`)

Maps exact plain-text formula strings from `kv`, `visualFlow`, `jargon`, or `prose` to standard LaTeX compiled offline via bundled Temml (`0.14.1`):

```js
window.WORKBENCH_TEX = {
  "idx [B, T] → logits [B, T|1, V]": "\\mathrm{idx}\\ [B, T] \\to \\mathrm{logits}\\ [B, T|1, V]",
  "x = x + attn(ln_1(x))": "x = x + \\mathrm{attn}(\\mathrm{ln}_1(x))"
};
```

- Every key is checked by `scripts/audit_data.js` with `temml.renderToString(tex, { throwOnError: true })`.
- Long formulas that exceed their container width automatically wrap cleanly with preserved operator spacing and `row-gap`.

---

## 3. `js/workbench_labs.js` (`window.WORKBENCH_FILE_LABS`)

Optional registry of per-file interactive sandboxes mounted at the top of the right-hand analysis pane:

```js
window.WORKBENCH_FILE_LABS = {
  "model.py": [
    {
      id: "attn-mask",
      label: "6×6 Causal Attention",
      mount(containerEl, api) {
        // Render interactive SVG/Canvas/controls into containerEl.
        // Call api.focusRange(62, 64, "FlashAttention fast path") on user interaction.
        const timer = setInterval(() => { /* ... */ }, 1000);
        api.onCleanup(() => clearInterval(timer));
      }
    }
  ]
};
```

- Always register timers, `requestAnimationFrame` loops, and window listeners (`codebook:theme`) with `api.onCleanup(fn)` so switching labs/files or closing the inspector leaks zero resources.
