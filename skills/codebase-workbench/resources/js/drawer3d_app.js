// v8 · 3D Filing-Cabinet Drawer + Floating Inspector — Repo-Agnostic Engine
// Pure CSS 3D + vanilla JS. Every repo-specific fact (files, line anchors, labs, copy)
// is read from __REPO_INDEX__ / __REPO_FILES__ / WORKBENCH_DATA / WORKBENCH_FILE_LABS,
// plus WORKBENCH_TEX: the LaTeX twins of plain-text formulas (set with Temml when it is on the page).
(function () {
  "use strict";

  const DATA = window.WORKBENCH_DATA || {};
  const INDEX = window.__REPO_INDEX__ || { files: [], core_files: [] };
  const FILES = window.__REPO_FILES__ || {};
  const META = DATA.fileMeta || {};
  const HOTSPOTS = DATA.hotspots || {};
  const SYMBOL_NOTES = DATA.symbolNotes || {};
  const JARGON = DATA.jargon || {};
  const ARCH = (DATA.archDiagram && DATA.archDiagram.nodes) || [];
  const MODS = DATA.modRecipes || [];
  const FILE_LABS = window.WORKBENCH_FILE_LABS || {};
  const TEX = window.WORKBENCH_TEX || {};
  const MATH_ENGINE = window.temml && typeof window.temml.renderToString === "function" ? window.temml : null;
  const CORE = DATA.coreOrder || INDEX.core_files || [];
  const CORE_IDX = new Map(CORE.map((p, i) => [p, i]));              // a big repository has thousands of core files
  const coreRank = p => { const i = CORE_IDX.get(p); return i === undefined ? -1 : i; };

  const PREFIX = (DATA.storagePrefix || "codebook") + "_v8";
  const THEME_KEY = PREFIX + "_theme", WRAP_KEY = PREFIX + "_wrap", SPLIT_KEY = PREFIX + "_split";
  const SEEN_KEY = PREFIX + "_seen", LAST_KEY = PREFIX + "_last";
  const REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── 3D geometry (spec §4.2). d = i - focusIdx; all values are GPU-friendly transforms ──
  const GEOM = {
    focus: { tx: 0, ty: -18, tz: 60, rx: -2, sc: 1.02, op: 1, pe: "auto" },
    behind(d) {
      return {
        tx: 0, ty: -18 - d * 30, tz: 20 - d * 56, rx: -7, sc: 1,
        op: d <= 7 ? Math.max(0.45, 1 - d * 0.085) : Math.max(0, 0.45 - (d - 7) * 0.14),
        pe: d > 8 ? "none" : "auto"
      };
    },
    // Cards before the focus fold forward/down around their bottom edge (like flipping a
    // record forward): the whole face lands below the focus card, so it never covers it.
    front(d) {
      const k = Math.abs(d);
      return {
        tx: 0, ty: 140 + k * 40, tz: 40 + k * 30, rx: -50, sc: 1, origin: "100%",
        op: k >= 3 ? 0 : Math.max(0, 0.52 - k * 0.24), pe: k >= 2 ? "none" : "auto"
      };
    }
  };
  const TAB_SLOTS = [4, 27, 50, 73];
  // A drawer keeps only the cards the geometry can show in the page: the focused one, three folded in front of
  // it and eleven stacked behind it. A link or a click can land on any card of the folder, so the window follows.
  const WINDOW_FRONT = 3, WINDOW_BACK = 11;
  const CORE_TONES = ["vermilion", "pine", "cobalt", "ochre"];
  const ROLE_LABEL = { core: "核心文件", config: "配置", test: "测试", bench: "基准测试", data_script: "数据脚本", doc: "文档", test_bench: "测试 / 基准" };
  // Inspector split: the analysis pane's share of the width; the source pane (left) takes the rest
  const DEFAULT_SPLIT = 0.46;
  const TOUR_STEP_MS = 3500;

  // ── Helpers ──
  const $ = id => document.getElementById(id);
  const stage = $("cabinetStage"), world = $("drawerWorld"), crumbs = $("crumbs"), counter = $("drawerCounter");
  const modal = $("floatModal"), backdrop = $("modalBackdrop"), fmAnalysis = $("fmAnalysis"), fmAnalysisInner = $("fmAnalysisInner");
  const sheet = $("sourceSheet"), scroll = $("sourceScroll"), jargonPop = $("jargonPop");

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function baseName(p) { const i = p.lastIndexOf("/"); return i === -1 ? p : p.slice(i + 1); }
  function dirOf(p) { const i = p.lastIndexOf("/"); return i === -1 ? "" : p.slice(0, i); }
  function parentOf(cwd) { const i = cwd.lastIndexOf("/"); return i === -1 ? "" : cwd.slice(0, i); }
  function truncate(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  // Sparse-metadata fallback: show the first meaningful lines of the real file on the card, skipping SPDX/license headers.
  const LICENSE_RE = /spdx-license-identifier|spdx-filecopyrighttext|copyright\b|apache license|mit license|bsd license|licensed under|without warranties|permission is hereby granted|all rights reserved|https?:\/\/www\.apache\.org\/licenses|unless required by applicable law|distributed under the license|limitations under the license|see the license for|you may not use this file/i;
  const SKIP_LINE_RE = /^(?:#!|(?:#|\/\/)\s*(?:-\*-\s*)?coding[:=]|(?:#+|\/\/+|[\s/#*=\-~_]{3,})$)/i;
  function previewHTML(path) {
    const entry = FILES[path]; if (!entry) return "";
    const allLines = entry.code.slice(0, 6144).replace(/\r\n/g, "\n").split("\n");
    const picked = [];
    for (let i = 0; i < allLines.length && picked.length < 2; i++) {
      const t = allLines[i].trim();
      if (!t || SKIP_LINE_RE.test(t)) continue;
      if (t.startsWith("/*")) {
        const blk = [];
        let j = i;
        for (; j < allLines.length; j++) {
          blk.push(allLines[j]);
          if (allLines[j].includes("*/")) break;
        }
        i = j;
        if (LICENSE_RE.test(blk.join("\n"))) continue;
        for (const bl of blk) {
          const bt = bl.trim();
          if (bt && !SKIP_LINE_RE.test(bt)) {
            picked.push(bt);
            if (picked.length >= 2) break;
          }
        }
        continue;
      }
      if (t.startsWith("#") || t.startsWith("//")) {
        const pfx = t.startsWith("//") ? "//" : "#";
        const blk = [];
        let j = i;
        for (; j < allLines.length && allLines[j].trim().startsWith(pfx); j++) blk.push(allLines[j]);
        i = j - 1;
        if (LICENSE_RE.test(blk.join("\n"))) continue;
        for (const bl of blk) {
          const bt = bl.trim();
          if (bt && !SKIP_LINE_RE.test(bt)) {
            picked.push(bt);
            if (picked.length >= 2) break;
          }
        }
        continue;
      }
      picked.push(t);
    }
    const lines = picked.length ? picked : allLines.filter(l => l.trim()).slice(0, 2);
    return `<pre class="card-preview">${lines.map(l => truncate(l.trim(), 72)).map(esc).join("\n")}</pre>`;
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("toastQuiet"); if (!el) return;
    el.textContent = msg; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
  }
  function copyText(text, msg) {
    const done = () => toast(msg || "已复制到剪贴板");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, cb) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy");
      document.body.removeChild(ta); if (cb) cb();
    } catch (_) { toast("复制失败"); }
  }

  // Single-pass XSS-safe syntax highlighter (Python / Bash / C-family / Markdown / plain text)
  const PY_RE = /(#.*$)|((?:[rRbBuUfF]{0,2})(?:"""|'''))|((?:[rRbBuUfF]{0,2})(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'))|(@[A-Za-z_][\w.]*)|\b(def|class|return|if|elif|else|for|while|in|not|and|or|is|None|True|False|import|from|as|with|try|except|finally|raise|assert|yield|lambda|pass|break|continue|del|global|nonlocal|async|await)\b|\b(\d+(?:_\d+)*(?:\.\d+(?:_\d+)*)?(?:[eE][+-]?\d+)?)\b|\b([A-Za-z_]\w*)(?=\s*\()/g;
  const SH_RE = /(#.*$)|("(?:\\.|[^"\\])*"|'[^']*')|(\$\{[^}]+\}|\$[A-Za-z_]\w*)|\b(if|then|else|elif|fi|for|in|do|done|while|until|case|esac|function|export|local|return|exit|set|unset|readonly|shift|break|continue|true|false)\b|\b(\d+)\b/g;
  const CFAM_CHAR_RE = /(\/\/.*$)|(\/\*[\s\S]*?\*\/)|(\/\*[\s\S]*$)|("(?:\\.|[^"\\])*"|'(?:\\(?:x[0-9a-fA-F]{2}|u\{[^}]+\}|.)|[^'\\])')|(#!?\[[^\]]*\]|^\s*#\s*[A-Za-z_]\w*|@[A-Za-z_][\w.]*)|\b(0[xX][0-9a-fA-F_]+|\d+(?:_\d+)*(?:\.\d+(?:_\d+)*)?(?:[eE][+-]?\d+)?)\b|\b([A-Za-z_]\w*)\b/g;
  const CFAM_JS_RE = /(\/\/.*$)|(\/\*[\s\S]*?\*\/)|(\/\*[\s\S]*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`)|(#!?\[[^\]]*\]|^\s*#\s*[A-Za-z_]\w*|@[A-Za-z_][\w.]*)|\b(0[xX][0-9a-fA-F_]+|\d+(?:_\d+)*(?:\.\d+(?:_\d+)*)?(?:[eE][+-]?\d+)?)\b|\b([A-Za-z_]\w*)\b/g;
  const LANG_KW = (() => {
    const mk = s => new Set(s.split(" "));
    const cLike = mk("auto bool break case catch char class const constexpr continue default delete do double else enum explicit extern false float for friend goto if inline int long mutable namespace new noexcept nullptr operator override private protected public register return short signed sizeof static static_cast struct switch template this throw true try typedef typename union unsigned using virtual void volatile while __global__ __device__ __host__ __shared__ __constant__ __forceinline__ __restrict__ size_t uint8_t uint16_t uint32_t uint64_t int32_t int64_t");
    const jsLike = mk("as async await break case catch class const continue default delete do else enum export extends false finally for from function if implements import in instanceof interface let new null of private protected public readonly return static super switch this throw true try type typeof undefined var void while yield");
    return {
      rust: mk("as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while Some None Ok Err"),
      c: cLike, cpp: cLike, cuda: cLike,
      javascript: jsLike, typescript: jsLike,
      go: mk("break case chan const continue default defer else fallthrough for func go goto if import interface map nil package range return select struct switch true false type var"),
      java: mk("abstract boolean break byte case catch char class continue default do double else enum extends false final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch synchronized this throw throws true try void volatile while")
    };
  })();
  function findCloseTriple(s, delim, from) {
    let idx = from || 0;
    while ((idx = s.indexOf(delim, idx)) !== -1) {
      let bs = 0;
      for (let k = idx - 1; k >= 0 && s[k] === "\\"; k--) bs++;
      if (bs % 2 === 0) return idx;
      idx += 1;
    }
    return -1;
  }
  function tokenizePython(raw, st) {
    let out = "", last = 0, m;
    PY_RE.lastIndex = 0;
    while ((m = PY_RE.exec(raw)) !== null) {
      if (m.index > last) out += esc(raw.slice(last, m.index));
      const [full, cm, strOpen, strShort, dec, kw, num] = m;
      if (strOpen) {
        const delim = strOpen.slice(-3);
        const closePos = findCloseTriple(raw, delim, m.index + full.length);
        if (closePos !== -1) {
          out += `<span class="t-str">${esc(raw.slice(m.index, closePos + 3))}</span>`;
          last = PY_RE.lastIndex = closePos + 3;
          continue;
        }
        out += `<span class="t-str">${esc(raw.slice(m.index))}</span>`;
        if (st) st.triple = delim;
        return out;
      }
      const cls = cm ? "t-cm" : strShort ? "t-str" : dec ? "t-dec" : kw ? "t-kw" : num ? "t-num" : "t-fn";
      out += `<span class="${cls}">${esc(full)}</span>`;
      last = m.index + full.length;
    }
    if (last < raw.length) out += esc(raw.slice(last));
    return out;
  }
  function tokenizeBash(raw) {
    let out = "", last = 0, m;
    SH_RE.lastIndex = 0;
    while ((m = SH_RE.exec(raw)) !== null) {
      if (m.index > last) out += esc(raw.slice(last, m.index));
      const [full, cm, str, v, kw] = m;
      const cls = cm ? "t-cm" : str ? "t-str" : v ? "t-dec" : kw ? "t-kw" : "t-num";
      out += `<span class="${cls}">${esc(full)}</span>`;
      last = m.index + full.length;
    }
    if (last < raw.length) out += esc(raw.slice(last));
    return out || " ";
  }
  function tokenizeCFam(raw, lang, st) {
    const re = (lang === "javascript" || lang === "typescript") ? CFAM_JS_RE : CFAM_CHAR_RE;
    const kwSet = LANG_KW[lang];
    let out = "", last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(raw)) !== null) {
      if (m.index > last) out += esc(raw.slice(last, m.index));
      const [full, cmLine, cmBlk, cmOpen, str, dec, num, id] = m;
      if (cmOpen) {
        out += `<span class="t-cm">${esc(raw.slice(m.index))}</span>`;
        if (st) st.block = true;
        return out;
      }
      let cls = "";
      if (cmLine || cmBlk) cls = "t-cm";
      else if (str) cls = "t-str";
      else if (dec) cls = "t-dec";
      else if (num) cls = "t-num";
      else if (id) {
        if (kwSet.has(id)) cls = "t-kw";
        else {
          let j = m.index + full.length;
          while (j < raw.length && (raw[j] === " " || raw[j] === "\t")) j++;
          if (raw[j] === "(") cls = "t-fn";
        }
      }
      out += cls ? `<span class="${cls}">${esc(full)}</span>` : esc(full);
      last = m.index + full.length;
    }
    if (last < raw.length) out += esc(raw.slice(last));
    return out;
  }
  function highlightLine(raw, lang, st) {
    if (lang === "markdown") {
      if (/^\s*#{1,6}\s/.test(raw)) return `<span class="t-kw">${esc(raw)}</span>`;
      if (/^\s*(`{3}|>)/.test(raw)) return `<span class="t-cm">${esc(raw)}</span>`;
      return esc(raw).replace(/`([^`]+)`/g, '<span class="t-str">`$1`</span>');
    }
    if (lang === "bash") return tokenizeBash(raw);
    if (LANG_KW[lang]) {
      if (st && st.block) {
        const pos = raw.indexOf("*/");
        if (pos === -1) return `<span class="t-cm">${esc(raw) || " "}</span>`;
        const head = `<span class="t-cm">${esc(raw.slice(0, pos + 2))}</span>`;
        st.block = false;
        const rest = raw.slice(pos + 2);
        return rest ? head + tokenizeCFam(rest, lang, st) : head;
      }
      return tokenizeCFam(raw, lang, st) || " ";
    }
    if (st && st.triple) {
      const pos = findCloseTriple(raw, st.triple);
      if (pos === -1) return `<span class="t-str">${esc(raw) || " "}</span>`;
      const head = `<span class="t-str">${esc(raw.slice(0, pos + 3))}</span>`;
      st.triple = null;
      const rest = raw.slice(pos + 3);
      return rest ? head + tokenizePython(rest, st) : head;
    }
    return tokenizePython(raw, st) || " ";
  }

  // Jargon auto-linking inside escaped prose (data-driven, repo-agnostic)
  const JARGON_PHRASES = Object.keys(JARGON).map(k => ({ k, p: String(JARGON[k].term || "").split(/[（(]/)[0].trim() }))
    .filter(x => x.p.length >= 3).sort((a, b) => b.p.length - a.p.length);
  const JARGON_RE = JARGON_PHRASES.length
    ? new RegExp("(" + JARGON_PHRASES.map(x => x.p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g")
    : null;
  function linkJargon(escaped) {
    if (!JARGON_RE) return escaped;
    return escaped.replace(JARGON_RE, m => {
      const hit = JARGON_PHRASES.find(x => x.p === m);
      return hit ? `<span class="jargon" data-term="${esc(hit.k)}">${m}</span>` : m;
    });
  }

  // ── Notation set as math (data-driven, repo-agnostic): formulas arrive as plain text ──
  // A value is a formula when it is pure notation carrying a math sign — or a bracketed shape like [B, T, C] — and reads nothing like code.
  const MATH_CODEY = /\.\s*[A-Za-z]|[A-Za-z0-9_]\.[A-Za-z]|=\s*(True|False|None)\b|["'`#]|--|\[:,|\b(def|return|import|self|torch|not|and|or|if|else|for)\b|\w+_\w*\s*=|\w+_\w+_|[A-Za-z]{2,}_[A-Za-z]{2,}|\b[a-z]_[a-z]{2,}\b/;
  const MATH_SIGN = /[=←→×√^²³≈≤≥~]|\[\s*[A-Za-z0-9]+\s*(?:,\s*[A-Za-z0-9]+\s*)+\]|[A-Za-z0-9_)\]]\s*(\/\/|\/|\*)\s*[A-Za-z0-9_(]/;
  function isFormula(s) { return !/[\u4e00-\u9fff]/.test(s) && /[A-Za-z0-9]/.test(s) && MATH_SIGN.test(s) && !MATH_CODEY.test(s); }
  const MATH_TOKEN = /[A-Za-z]+_\w+|\^\w+|[A-Za-z]+|\d+(?:\.\d+)?(?:e-?\d+)?/g;
  function mathHTML(raw) {
    let out = "", last = 0, m;
    MATH_TOKEN.lastIndex = 0;
    while ((m = MATH_TOKEN.exec(raw))) {
      out += esc(raw.slice(last, m.index));
      const t = m[0], prev = raw[m.index - 1] || "", next = raw[m.index + t.length] || "";
      if (t[0] === "^") out += `<sup>${esc(t.slice(1))}</sup>`;
      else if (t.includes("_")) { const base = t.slice(0, t.indexOf("_")); out += (base.length === 1 ? `<i>${base}</i>` : base) + `<sub>${esc(t.slice(base.length + 1))}</sub>`; }
      else if (t.length === 1 && /[A-Za-z]/.test(t) && !/[A-Za-z0-9]/.test(prev) && !/[A-Za-z0-9]/.test(next)) out += `<i>${t}</i>`;   // a lone letter is a variable; 768D or 17GB read as unit suffixes
      else out += t;
      last = m.index + t.length;
    }
    return out + esc(raw.slice(last));
  }
  // Inside prose only a whole parenthesised expression with = ← → counts, or a phrase with a LaTeX twin:
  // bare shapes and arrow chains between words stay as written.
  const MATH_RUN = /[A-Za-z0-9_+\-*/=()[\],:^←→×√≈≤≥~ ]+/g;
  const balanced = (t, a, b) => (t.match(new RegExp("\\" + a, "g")) || []).length === (t.match(new RegExp("\\" + b, "g")) || []).length;
  // Inner HTML for a formula: its LaTeX twin through the math engine, else the built-in typesetter.
  // A twin that fails to parse falls back the same way, so a bad entry can never leave red source text.
  function mathValueHTML(raw) {
    const tex = Object.prototype.hasOwnProperty.call(TEX, raw) ? TEX[raw] : null;
    if (typeof tex === "string" && MATH_ENGINE) { try { return MATH_ENGINE.renderToString(tex, { annotate: true, throwOnError: true }); } catch (_) {} }
    return mathHTML(raw);
  }
  function withMath(html) {
    return html.split(/(<[^>]+>)/g).map(seg => seg[0] === "<" ? seg : seg.replace(MATH_RUN, m => {
      const t = m.trim(), lead = m.length - m.trimStart().length;
      const twinned = Object.prototype.hasOwnProperty.call(TEX, t);
      if (!twinned && (!/[=←→]/.test(t) || t.indexOf("(") === -1 || !balanced(t, "(", ")") || !balanced(t, "[", "]") || !isFormula(t))) return m;
      return m.slice(0, lead) + `<span class="is-math" title="${esc(t)}">${mathValueHTML(t)}</span>` + m.slice(lead + t.length);
    })).join("");
  }
  const proseHTML = raw => withMath(linkJargon(esc(raw)));
  // A formula wider than its box wraps between its tokens instead of running past the card. Formulas that fit keep
  // the math engine's own spacing. The wrapping layout has none of it, so it is switched on only where it is needed,
  // and the space the engine put between tokens is measured first and put back (--mg: inert without the class).
  // Overflow is read from the formula's box (scroll width), not from a computed width or the math element's rect: on an
  // inline box (Firefox) the first reads "auto" and the second stops at the end of the line. A formula that is a single
  // node has no row to break and is left as it is. Everything is read before anything is written, so one fit is one layout
  function fitMath() {
    if (!state.modal) return;                                                         // closed: resizing the window still sets the observer off
    const found = Array.from(fmAnalysis.querySelectorAll(".is-math")).map(el => [el, el.querySelector("math")]).filter(([el, m]) => m && el.clientWidth);   // no MathML, or inline in prose: nothing to measure against
    found.forEach(([el]) => el.classList.remove("is-math-wrap"));
    // The opening animation may still be scaling the inspector: every box is shrunk by the same factor, so divide it out
    const scale = fmAnalysis.offsetWidth ? fmAnalysis.getBoundingClientRect().width / fmAnalysis.offsetWidth : 1;
    const gapBefore = k => k.getBoundingClientRect().left - k.previousElementSibling.getBoundingClientRect().right;
    const breaks = m => Array.from(m.querySelectorAll("mrow > :not(:first-child)")).map(k => [k.previousElementSibling, gapBefore(k) / scale]);
    const wrap = found.filter(([el]) => el.scrollWidth > el.clientWidth + 1).map(([el, m]) => [el, breaks(m)]).filter(([, pairs]) => pairs.length);   // nothing to break between: left as it is
    wrap.forEach(([el, pairs]) => {
      pairs.filter(([, g]) => g > 0).forEach(([k, g]) => k.style.setProperty("--mg", g.toFixed(2) + "px"));
      el.classList.add("is-math-wrap");
    });
  }
  if (window.ResizeObserver) new ResizeObserver(() => fitMath()).observe(fmAnalysis);

  // ── Repo tree (built purely from the index) ──
  const tree = { path: "", dirs: {}, files: [], hasCore: false };
  (INDEX.files || []).forEach(f => {
    const parts = f.path.split("/");
    let node = tree, acc = "";
    const isCore = f.role === "core";
    if (isCore) node.hasCore = true;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      acc = acc ? acc + "/" + seg : seg;
      if (!node.dirs[seg]) node.dirs[seg] = { name: seg, path: acc, dirs: {}, files: [], hasCore: false };
      node = node.dirs[seg];
      if (isCore) node.hasCore = true;
    }
    node.files.push(f);
  });
  const dirCmp = dirs => (a, b) => {
    const da = a.startsWith(".") ? 2 : (dirs[a] && dirs[a].hasCore ? 0 : 1);
    const db = b.startsWith(".") ? 2 : (dirs[b] && dirs[b].hasCore ? 0 : 1);
    return (da - db) || (a < b ? -1 : a > b ? 1 : 0);
  };
  function nodeAt(cwd) {
    let node = tree;
    if (!cwd) return node;
    for (const seg of cwd.split("/")) { node = node.dirs[seg]; if (!node) return tree; }
    return node;
  }
  // nodeAt falls back to the root, so a remembered folder needs its own existence check
  function dirExists(cwd) {
    if (typeof cwd !== "string") return false;
    let node = tree;
    for (const seg of (cwd || "").split("/").filter(Boolean)) { node = node.dirs[seg]; if (!node) return false; }
    return true;
  }
  function collectFiles(node, out) {
    out = out || [];
    node.files.forEach(f => out.push(f));
    Object.keys(node.dirs).forEach(k => collectFiles(node.dirs[k], out));
    return out;
  }
  // Order: core files (coreOrder) → folders → remaining files
  function listDir(cwd) {
    const node = nodeAt(cwd);
    const core = [], others = [], dirs = [];
    node.files.forEach(f => { const ci = coreRank(f.path); if (ci !== -1) core.push([ci, f]); else others.push(f); });
    core.sort((a, b) => a[0] - b[0]);
    others.sort((a, b) => a.path.localeCompare(b.path));
    Object.keys(node.dirs).sort(dirCmp(node.dirs)).forEach(k => dirs.push(node.dirs[k]));
    const out = [];
    core.forEach(([, f]) => out.push(fileEntry(f)));
    dirs.forEach(d => {
      const all = collectFiles(d);
      out.push({
        kind: "dir", path: d.path, name: d.name, count: all.length,
        lines: all.reduce((s, f) => s + (f.lines || 0), 0), subDirs: Object.keys(d.dirs).length,
        children: [...Object.keys(d.dirs).sort(dirCmp(d.dirs)).map(k => k + "/"), ...d.files.map(f => baseName(f.path))],
        meta: {}
      });
    });
    others.forEach(f => out.push(fileEntry(f)));
    return out;
  }
  function fileEntry(f) {
    return { kind: "file", path: f.path, name: baseName(f.path), lines: f.lines, role: f.role, meta: META[f.path] || {} };
  }
  const FILE_BY_PATH = new Map((INDEX.files || []).map(f => [f.path, f]));
  const SEARCH_INDEX = (INDEX.files || []).map(f => {
    const bn = baseName(f.path).toLowerCase();
    const dot = bn.lastIndexOf(".");
    const stem = dot > 0 ? bn.slice(0, dot) : bn;
    const tier = f.role === "core" ? 0 : (f.role === "test" || f.role === "bench" || f.role === "test_bench") ? 2 : 1;
    const m = META[f.path] || {};
    const blob = (f.path + " " + (m.role || "") + " " + (m.tags || "")).toLowerCase();
    return { f, bn, stem, tier, blob };
  });
  const SCAN_FILES = [
    ...SEARCH_INDEX.filter(x => x.tier === 0).map(x => x.f),
    ...SEARCH_INDEX.filter(x => x.tier === 1).map(x => x.f),
    ...SEARCH_INDEX.filter(x => x.tier === 2).map(x => x.f)
  ];
  function symbolAt(file, n) {
    const entry = FILE_BY_PATH.get(file);
    if (!entry || !entry.symbols) return null;
    for (const s of entry.symbols) {
      if (n >= s.start && n <= s.end) {
        if (s.methods) for (const m of s.methods) {
          if (n >= m.start && n <= m.end) return { ...m, owner: s.name, key: `${file}::${s.name}.${m.name}`, label: `${s.name}.${m.name}` };
        }
        return { ...s, key: `${file}::${s.name}`, label: s.name };
      }
    }
    return null;
  }
  // What a Python file imports from this repository, found the way the interpreter does: first from the folder of
  // the file itself (a script run in place), then from the root of the repository (a package); a relative import
  // starts from the file's own package. Anything else is an outside library and is not listed
  function localDeps(path) {
    const f = FILE_BY_PATH.get(path);
    if (!f || !f.imports || f.lang !== "python") return [];
    const out = [], own = dirOf(path);
    f.imports.forEach(name => {
      const m = /^(\.*)([\w.]*)$/.exec(String(name));
      if (!m) return;
      const parts = m[2].split(".").filter(Boolean);
      let from = own;
      for (let k = 1; k < m[1].length; k++) from = dirOf(from);
      for (const root of [from, ""]) {
        const p = [root, ...parts].filter(Boolean).join("/");
        const hit = FILE_BY_PATH.has(p + ".py") ? p + ".py" : (FILE_BY_PATH.has(p + "/__init__.py") ? p + "/__init__.py" : null);
        if (hit && hit !== path && !out.includes(hit)) { out.push(hit); return; }
      }
    });
    return out;
  }

  // ── State ──
  const state = {
    cwd: "", entries: [], focusIdx: 0, cards: [],
    hoverLockUntil: 0, wheelAt: 0, diveTimer: null, enterTimer: null,
    tour: null, tourAt: 0, activeStep: -1,
    modal: null, labCleanup: [], wrap: true, split: DEFAULT_SPLIT, narrowView: "source",
    searchOpen: false, searchReturn: null, modsOpen: false,
    treeDocked: true, treeOverlay: false, treeOpen: {}, treeTab: "",
    restoreTimer: null
  };
  let lineEls = [];

  // ── Theme ──
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    const btn = $("btnTheme"); if (btn) btn.innerHTML = t === "dark" ? '<span class="gb-ico" aria-hidden="true">☀</span> 暖纸' : '<span class="gb-ico" aria-hidden="true">☾</span> 暗色';
    window.dispatchEvent(new CustomEvent("codebook:theme", { detail: t }));
  }
  function initTheme() {
    let saved = "light";
    try { saved = localStorage.getItem(THEME_KEY) || "light"; } catch (_) {}
    applyTheme(saved);
    $("btnTheme").onclick = () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    };
  }

  // ── Drawer: cards ──
  function cardHTML(e, i) {
    const slot = TAB_SLOTS[i % 4];
    const isDir = e.kind === "dir";
    const meta = e.meta || {};
    const labs = FILE_LABS[e.path] || [];
    const hsN = (HOTSPOTS[e.path] || []).length;
    const ci = coreRank(e.path);
    const tone = ci !== -1 && ci < CORE_TONES.length ? CORE_TONES[ci] : "";
    const dir = dirOf(e.path);
    let tab, head, title, role, summary, tags, foot;
    if (isDir) {
      tab = `<svg class="tab-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.2l1.6 1.8H13a1.5 1.5 0 0 1 1.5 1.5v7.2A1.5 1.5 0 0 1 13 14H3a1.5 1.5 0 0 1-1.5-1.5z"/></svg><span class="tab-name">${esc(e.name)}/</span><span class="tab-sub">${e.count}</span>`;
      head = `<span class="card-kind"><span class="ck-core" style="color:var(--ochre)">文件夹</span><span>· ${e.count} 文件${e.subDirs ? ` · ${e.subDirs} 子目录` : ""}</span></span><span class="card-badge is-quiet">${e.lines.toLocaleString()} 行</span>`;
      title = `<span>${esc(e.name)}/</span><span class="ct-path">${esc(dir ? dir + "/" : "根目录")}</span>`;
      role = `含 ${e.children.slice(0, 6).map(esc).join(" · ")}${e.children.length > 6 ? ` 等 ${e.children.length} 项` : ""}`;
      summary = "双层档案封套 · 点击下潜进入子抽屉，沿纵深继续翻阅其中的文件与文件夹。";
      tags = e.children.slice(0, 5).map(n => `<span class="tag-chip">${esc(n)}</span>`).join("");
      foot = `<span class="cf-cta">点击下潜 →</span><span class="cf-lines">${e.lines} 行 · ${e.count} 文件</span>`;
    } else {
      tab = `<span class="tab-dot"${tone ? ` style="--dot:var(--${tone})"` : ""}></span><span class="tab-name">${esc(e.name)}</span>`;
      head = `<span class="card-kind"><span class="${ci !== -1 ? "ck-core" : ""}">${esc(ROLE_LABEL[e.role] || e.role || "文件")}</span><span>· ${e.lines} 行</span></span>` +
        (labs.length ? `<span class="card-badge">${labs.length} 个交互实验台</span>`
          : hsN ? `<span class="card-badge is-quiet">${hsN} 处核心热点</span>` : `<span class="card-badge is-quiet">${e.lines} 行</span>`);
      title = `<span>${esc(e.name)}</span>${dir ? `<span class="ct-path">${esc(dir)}/</span>` : ""}`;
      const idx = !meta.role ? FILE_BY_PATH.get(e.path) : null;
      role = esc(meta.role || (idx && idx.symbols && idx.symbols.length
        ? idx.symbols.slice(0, 4).map(s => s.name).join(" · ") + (idx.symbols.length > 4 ? ` 等 ${idx.symbols.length} 符号` : "")
        : ""));
      summary = meta.summary ? esc(meta.summary) : (meta.highlights && meta.highlights.length ? esc(meta.highlights[0]) : previewHTML(e.path));
      tags = String(meta.tags || "").split(/\s+/).filter(Boolean).slice(0, 5).map((t, j) => `<span class="tag-chip ${j < 2 ? "is-tone" : ""}">${esc(t)}</span>`).join("");
      foot = `<span class="cf-cta">点击抽出解析 →</span><span class="cf-lines">L1–${e.lines}</span>`;
    }
    return `<article class="file-card-3d${isDir ? " is-folder" : ""}" role="button" tabindex="${i === state.focusIdx ? 0 : -1}" aria-label="${esc(e.path)}" data-idx="${i}" data-path="${esc(e.path)}" data-kind="${e.kind}" style="--tab-left:${slot}%;--delay:${i * 28}ms">
      <div class="file-tab">${tab}</div>
      <div class="card-face">
        <div class="card-head">${head}</div>
        <div class="card-body">
          <h3 class="card-title">${title}</h3>
          <p class="card-role">${role}</p>
          <p class="card-summary">${summary}</p>
          <div class="card-tags">${tags}</div>
          <div class="card-foot">${foot}</div>
        </div>
      </div>
    </article>`;
  }

  function styleCard(card, i) {
    const d = i - state.focusIdx;
    const g = d === 0 ? GEOM.focus : d > 0 ? GEOM.behind(d) : GEOM.front(d);
    const s = card.style;
    s.setProperty("--tx", g.tx + "px"); s.setProperty("--ty", g.ty + "px"); s.setProperty("--tz", g.tz + "px");
    s.setProperty("--rx", g.rx + "deg"); s.setProperty("--sc", g.sc); s.setProperty("--op", g.op); s.setProperty("--pe", g.pe);
    s.setProperty("--origin-y", g.origin || "50%");
    card.classList.toggle("is-focus", d === 0);
    card.classList.toggle("is-behind", d > 0);
    card.classList.toggle("is-front", d < 0);
    card.tabIndex = d === 0 ? 0 : -1;                                 // the setter skips a card whose value did not change
  }

  function layoutDrawer() {
    state.cards.forEach((card, i) => styleCard(card, i));
    const cur = state.entries[state.focusIdx];
    if (cur && counter) counter.innerHTML = `<strong>${esc(cur.kind === "dir" ? cur.name + "/" : cur.name)}</strong><span>${state.focusIdx + 1} / ${state.entries.length}</span>`;
  }

  const cardTpl = document.createElement("template");
  // state.cards is as long as the folder and has a hole where no card is in the page
  function mountCard(i, entering) {
    cardTpl.innerHTML = cardHTML(state.entries[i], i).trim();
    const card = cardTpl.content.firstChild;
    styleCard(card, i);
    // The stagger of a dive is counted from the first card of the window, so a card in the middle of a long
    // folder does not wait seconds for its turn
    if (entering) {
      card.style.setProperty("--delay", (i - Math.max(0, state.focusIdx - WINDOW_FRONT)) * 28 + "ms");
      card.style.setProperty("--tz", "-260px"); card.style.setProperty("--ty", "70px"); card.style.setProperty("--op", "0"); card.style.setProperty("--rx", "-10deg");
    } else card.style.setProperty("--delay", "0ms");
    let anchor = null;
    for (let j = i + 1; j < state.cards.length; j++) if (state.cards[j]) { anchor = state.cards[j]; break; }
    world.insertBefore(card, anchor);
    state.cards[i] = card;
    const on = state.entries[i].kind !== "dir" && seen.has(state.entries[i].path);
    card.classList.toggle("is-seen", on);
    card.setAttribute("aria-label", state.entries[i].path + (on ? "，已看过" : ""));
    const step = ARCH[state.activeStep];
    if (step && step.file === state.entries[i].path) card.classList.add("is-rail-target");
  }
  // Cards that fell out of the window are dropped, the ones that came into it are put straight in their places
  function syncWindow() {
    const lo = Math.max(0, state.focusIdx - WINDOW_FRONT), hi = Math.min(state.entries.length - 1, state.focusIdx + WINDOW_BACK);
    state.cards.forEach((card, i) => { if (i < lo || i > hi) { card.remove(); delete state.cards[i]; } });
    for (let i = lo; i <= hi; i++) if (!state.cards[i]) mountCard(i, false);
  }

  function renderDrawer(opts) {
    const o = opts || {};
    clearTimeout(state.enterTimer);
    clearTimeout(hoverTimer);
    world.querySelectorAll(".file-card-3d").forEach(el => el.remove());
    state.entries = listDir(state.cwd);
    state.focusIdx = Math.max(0, Math.min(state.focusIdx, Math.max(0, state.entries.length - 1)));
    state.cards = new Array(state.entries.length);
    if (o.enter) {
      state.hoverLockUntil = performance.now() + 900;
      for (let i = Math.max(0, state.focusIdx - WINDOW_FRONT); i <= Math.min(state.entries.length - 1, state.focusIdx + WINDOW_BACK); i++) mountCard(i, true);
      void world.offsetWidth;
      requestAnimationFrame(() => requestAnimationFrame(layoutDrawer));
      state.enterTimer = setTimeout(() => state.cards.forEach(c => c.style.setProperty("--delay", "0ms")), 1100);
    } else {
      syncWindow();
      layoutDrawer();
    }
    renderCrumbs();
    revealInTree();
    syncTreeRows();
    saveLast();
  }

  function setFocus(i, opts) {
    const n = state.entries.length; if (!n) return;
    i = Math.max(0, Math.min(n - 1, i));
    state.hoverLockUntil = performance.now() + 650;
    if (i === state.focusIdx && !(opts && opts.force)) return;
    const wasCardFocused = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("file-card-3d");
    state.focusIdx = i;
    syncWindow();
    layoutDrawer();
    syncTree();
    saveLast();
    if (wasCardFocused) { const c = state.cards[i]; if (c) { try { c.focus({ preventScroll: true }); } catch (_) {} } }
  }

  // A dive that is dropped leaves its cards mid-exit (invisible): bring them straight back
  function cancelDive() {
    if (!state.diveTimer) return;
    clearTimeout(state.diveTimer); state.diveTimer = null;
    state.cards.forEach(c => c.classList.remove("is-exiting"));
  }

  // Folder dive / breadcrumb navigation: exit (0.24s) → enter (staggered 28ms/card)
  function navigateTo(cwd, cb) {
    if (cwd === state.cwd) { if (cb) cb(); return; }
    if (state.diveTimer) { clearTimeout(state.diveTimer); state.diveTimer = null; }
    if (state.modal) { state.cwd = cwd; state.focusIdx = 0; renderDrawer({}); if (cb) cb(); return; }
    state.cards.forEach(c => c.classList.add("is-exiting"));
    state.diveTimer = setTimeout(() => {
      state.diveTimer = null;
      state.cwd = cwd; state.focusIdx = 0;
      renderDrawer({ enter: true });
      if (cb) cb();
    }, 240);
  }

  function renderCrumbs() {
    const node = nodeAt(state.cwd);
    const all = collectFiles(node);
    const parts = state.cwd ? state.cwd.split("/") : [];
    const curAttrs = ' tabindex="-1" aria-current="page"';                    // the current folder is a label, not a tab stop
    let acc = "", html = parts.length
      ? `<button class="crumb" data-cwd="" title="回到根目录抽屉">档案抽屉</button>`
      : `<button class="crumb is-current" data-cwd="" title="回到根目录抽屉"${curAttrs}>档案抽屉</button>`;
    parts.forEach((seg, i) => {
      acc = acc ? acc + "/" + seg : seg;
      const last = i === parts.length - 1;
      html += `<span class="crumb-sep">›</span><button class="crumb${last ? " is-current" : ""}" data-cwd="${esc(acc)}"${last ? curAttrs : ""}>${esc(seg)}</button>`;
    });
    html += `<span class="crumb-count">${all.length} 文件 · ${all.reduce((s, f) => s + (f.lines || 0), 0).toLocaleString()} 行</span>`;
    const held = crumbs.contains(document.activeElement), from = held ? document.activeElement.dataset.cwd : null;
    crumbs.innerHTML = html;
    // The rebuild drops the crumb that was activated (e.g. Enter on it): keep keyboard users on the bar
    if (held) {
      const again = from != null ? crumbs.querySelector(`.crumb[data-cwd="${(window.CSS && CSS.escape) ? CSS.escape(from) : from}"]`) : null;
      const target = again || crumbs.querySelector(".crumb");
      if (target) { try { target.focus({ preventScroll: true }); } catch (_) {} }
    }
  }

  // ── Drawer: interactions ──
  function openEntry(entry) {
    if (!entry) return;
    if (entry.kind === "dir") navigateTo(entry.path);
    else openFile(entry.path, null);
  }
  world.addEventListener("click", e => {
    const card = e.target.closest(".file-card-3d"); if (!card) return;
    stopTour(); $("railNote").classList.remove("show");
    openEntry(state.entries[Number(card.dataset.idx)]);
  });

  let hoverTimer = null;
  world.addEventListener("pointerover", e => {
    const card = e.target.closest(".file-card-3d"); if (!card) return;
    if (e.relatedTarget && card.contains(e.relatedTarget)) return;
    clearTimeout(hoverTimer);
    const i = Number(card.dataset.idx);
    if (i <= state.focusIdx) return;
    hoverTimer = setTimeout(() => {
      if (performance.now() < state.hoverLockUntil) return;
      if (i !== state.focusIdx) setFocus(i);
    }, 170);
  });
  world.addEventListener("pointerout", e => {
    const card = e.target.closest(".file-card-3d"); if (!card) return;
    if (e.relatedTarget && card.contains(e.relatedTarget)) return;
    clearTimeout(hoverTimer);
  });

  stage.addEventListener("wheel", e => {
    if (state.modal) return;
    if (e.target.closest && e.target.closest(".tree-panel, .tree-scrim")) return;
    if (Math.abs(e.deltaY) < 6) return;
    e.preventDefault();
    const now = performance.now();
    if (now < state.wheelAt) return;
    state.wheelAt = now + 120;
    stopTour();
    setFocus(state.focusIdx + (e.deltaY > 0 ? 1 : -1));
  }, { passive: false });

  crumbs.addEventListener("click", e => {
    const b = e.target.closest(".crumb[data-cwd]"); if (!b) return;
    stopTour(); $("railNote").classList.remove("show");
    navigateTo(b.dataset.cwd);
  });
  $("navHome").addEventListener("click", e => { e.preventDefault(); stopTour(); $("railNote").classList.remove("show"); navigateTo(""); });

  // ── Directory tree: the drawer's index (same order as listDir); docked ≥ 1100px, slide-over below ──
  const treePanel = $("treePanel"), treeBody = $("treeBody");
  const TREE_BP = window.matchMedia("(max-width: 1100px)");
  const WIDE_BP = window.matchMedia("(min-width: 1600px)");
  const treePath = row => row.hasAttribute("data-cwd") ? row.dataset.cwd : row.dataset.file;
  // Folders directly under the root start open; deeper ones open when visited or toggled
  const treeIsOpen = p => { const v = state.treeOpen[p]; return v == null ? !p.includes("/") : v; };
  let treeNarrow = TREE_BP.matches;
  function applyTreeMode() {
    const narrow = TREE_BP.matches, shown = narrow ? state.treeOverlay : state.treeDocked, btn = $("btnTree");
    document.body.classList.toggle("tree-docked", !narrow && state.treeDocked);
    document.body.classList.toggle("tree-open", narrow && state.treeOverlay);
    btn.classList.toggle("is-active", narrow && state.treeOverlay);
    btn.setAttribute("aria-expanded", shown ? "true" : "false");
    // Where the docked tree stays usable beside the inspector (≥ 1600px), the inspector is not the whole page
    modal.setAttribute("aria-modal", WIDE_BP.matches && !narrow && state.treeDocked ? "false" : "true");
    // A hidden panel must not keep the keyboard focus inside it
    if (!shown && treePanel.contains(document.activeElement)) { try { btn.focus({ preventScroll: true }); } catch (_) {} }
  }
  function toggleTree() {
    if (TREE_BP.matches) state.treeOverlay = !state.treeOverlay; else state.treeDocked = !state.treeDocked;
    applyTreeMode();
  }
  function closeTreeOverlay() {
    if (!state.treeOverlay) return;
    const card = treePanel.contains(document.activeElement) ? state.cards[state.focusIdx] : null;
    state.treeOverlay = false;
    applyTreeMode();
    if (card) { try { card.focus({ preventScroll: true }); } catch (_) {} }
  }
  $("btnTree").onclick = toggleTree;
  $("btnTreeFold").onclick = () => { state.treeDocked = false; state.treeOverlay = false; applyTreeMode(); };
  $("treeScrim").addEventListener("click", closeTreeOverlay);
  window.addEventListener("resize", () => {
    if (TREE_BP.matches !== treeNarrow) { treeNarrow = TREE_BP.matches; state.treeOverlay = false; }
    applyTreeMode();
  });

  function treeRowHTML(e, level) {
    const attrs = ` role="treeitem" aria-level="${level}" aria-selected="false" tabindex="-1" style="--depth:${level - 1}"`;
    if (e.kind === "dir") {
      const open = treeIsOpen(e.path), root = e.path === "";
      return `<button class="tree-row is-dir${root ? " is-root" : ""}${open ? " is-open" : ""}"${attrs} aria-expanded="${open}" data-cwd="${esc(e.path)}" title="${root ? "根目录" : esc(e.path) + "/"} · ${esc(e.count)} 文件"><span class="tree-tw" data-tw aria-hidden="true">${open ? "▾" : "▸"}</span><svg class="tree-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.2l1.6 1.8H13a1.5 1.5 0 0 1 1.5 1.5v7.2A1.5 1.5 0 0 1 13 14H3a1.5 1.5 0 0 1-1.5-1.5z"/></svg><span class="tree-name">${esc(e.name)}${root ? "" : "/"}</span><span class="tree-n">${esc(e.count)}</span></button>`;
    }
    const ci = coreRank(e.path), tone = ci !== -1 && ci < CORE_TONES.length ? CORE_TONES[ci] : "";
    return `<button class="tree-row is-file"${attrs} data-file="${esc(e.path)}" title="${esc(e.path)} · ${esc(e.lines)} 行"><span class="tree-tw" aria-hidden="true"></span><span class="tree-dot"${tone ? ` style="--dot:var(--${tone})"` : ""}></span><span class="tree-name">${esc(e.name)}</span></button>`;
  }
  // Every folder on the way down to the current drawer is opened so the current row is in sight
  function revealInTree() {
    let acc = "";
    state.treeOpen[""] = true;
    state.cwd.split("/").filter(Boolean).forEach(seg => { acc = acc ? acc + "/" + seg : seg; state.treeOpen[acc] = true; });
  }
  // Every row of the page by its path: a tree of thousands of rows is not searched for each mark
  let treeRows = new Map();
  const treeRow = p => treeRows.get(p) || null;
  // The rows of a folder's own entries, and under each of them the rows of the subfolders that are open
  function dirRowsHTML(cwd, level) {
    let html = "";
    listDir(cwd).forEach(e => {
      html += treeRowHTML(e, level);
      if (e.kind === "dir" && treeIsOpen(e.path)) html += dirRowsHTML(e.path, level + 1);
    });
    return html;
  }
  // Folding or unfolding a folder moves only that folder's own rows; the rest of the tree stays as it is
  function setRowOpen(row, open) {
    row.classList.toggle("is-open", open);
    row.setAttribute("aria-expanded", String(open));
    row.querySelector("[data-tw]").textContent = open ? "▾" : "▸";
    if (open) {
      const tpl = document.createElement("template");
      tpl.innerHTML = dirRowsHTML(row.dataset.cwd, Number(row.getAttribute("aria-level")) + 1);
      const added = Array.from(tpl.content.querySelectorAll(".tree-row"));
      added.forEach(r => { if (r.hasAttribute("data-file")) markRowSeen(r); treeRows.set(treePath(r), r); });
      row.after(tpl.content);
      return;
    }
    const level = Number(row.getAttribute("aria-level"));
    let el = row.nextElementSibling;
    if (!el || Number(el.getAttribute("aria-level")) <= level) return;
    while (el && Number(el.getAttribute("aria-level")) > level) el = el.nextElementSibling;
    for (let n = row.nextElementSibling; n && n !== el; n = n.nextElementSibling) treeRows.delete(treePath(n));
    const range = document.createRange();
    range.setStartAfter(row);
    if (el) range.setEndBefore(el); else range.setEndAfter(treeBody.lastElementChild);
    range.deleteContents();
  }
  function renderTree() {
    const keep = treeBody.contains(document.activeElement) ? state.treeTab : null;
    let html = treeRowHTML({ kind: "dir", path: "", name: baseName(DATA.repoName || INDEX.repo_name || "根目录"), count: (INDEX.files || []).length }, 1);
    if (treeIsOpen("")) html += dirRowsHTML("", 2);
    treeBody.innerHTML = html;
    treeRows = new Map(Array.from(treeBody.querySelectorAll(".tree-row")).map(r => [treePath(r), r]));
    // Re-rendering drops DOM focus: put it back on the same row before syncTree picks a tab stop
    if (keep == null || !focusTreeRow(keep)) syncTree();
    syncSeen();
  }
  // The rows of the current drawer are in the page: a folder on the way down that is still folded gets its rows
  function syncTreeRows() {
    let acc = "";
    for (const p of ["", ...state.cwd.split("/").filter(Boolean).map(seg => acc = acc ? acc + "/" + seg : seg)]) {
      if (!treeIsOpen(p)) state.treeOpen[p] = true;
      const row = treeRow(p);
      if (!row) { renderTree(); return; }
      if (row.getAttribute("aria-expanded") !== "true") setRowOpen(row, true);
    }
    syncTree();
  }
  // Current folder row + the drawer's focused card, mirrored; one roving tab stop.
  // Only the rows whose mark changed are touched: a tree of thousands of rows is not walked on every step
  const treeMark = { current: null, focus: null, tab: null };
  function syncTree(noScroll) {
    const cur = state.entries[state.focusIdx];
    const ae = document.activeElement, activeRow = ae && ae.closest ? ae.closest("#treeBody .tree-row") : null;
    if (!activeRow) state.treeTab = cur ? cur.path : "";
    // The tab stop must be a rendered row (the focused card's row may be folded away): current folder, else first row
    if (!treeRow(state.treeTab)) state.treeTab = treeRow(state.cwd) ? state.cwd : (treeBody.firstElementChild ? treePath(treeBody.firstElementChild) : null);
    const swap = (key, row, cls) => {
      const old = treeMark[key];
      if (old === row) return;
      if (old && old.isConnected) {
        if (cls) old.classList.remove(cls);
        if (key === "focus") old.setAttribute("aria-selected", "false");
        if (key === "tab") old.tabIndex = -1;
      }
      if (row) {
        if (cls) row.classList.add(cls);
        if (key === "focus") row.setAttribute("aria-selected", "true");
        if (key === "tab") row.tabIndex = 0;
      }
      treeMark[key] = row;
    };
    swap("current", treeRow(state.cwd), "is-current");
    swap("focus", cur ? treeRow(cur.path) : null, "is-focus");
    swap("tab", treeRow(state.treeTab), "");
    // Keep the row that actually holds focus in view; else the drawer's focused card, else the current folder.
    // A folder that was just folded or unfolded is where the reader is looking: nothing to bring into view
    const row = activeRow || treeMark.focus || treeMark.current;
    if (!row || noScroll) return;
    const r = row.getBoundingClientRect(), box = treeBody.getBoundingClientRect();
    if (r.top < box.top) treeBody.scrollTop += r.top - box.top - 8;
    else if (r.bottom > box.bottom) treeBody.scrollTop += r.bottom - box.bottom + 8;
  }
  function focusTreeRow(p) {
    const row = treeRow(p);
    if (!row) return false;
    state.treeTab = p;
    try { row.focus({ preventScroll: true }); } catch (_) {}
    syncTree();
    return true;
  }
  function toggleTreeDir(p) {
    state.treeOpen[p] = !treeIsOpen(p);
    state.treeTab = p;
    const row = treeRow(p);
    if (row) { setRowOpen(row, treeIsOpen(p)); syncTree(true); } else renderTree();
  }
  treeBody.addEventListener("click", e => {
    const row = e.target.closest(".tree-row"); if (!row) return;
    const p = treePath(row);
    state.treeTab = p;
    if (e.target.closest("[data-tw]")) { toggleTreeDir(p); return; }
    stopTour(); $("railNote").classList.remove("show");
    closeTreeOverlay();
    if (row.hasAttribute("data-cwd")) {
      state.treeOpen[p] = true;
      if (p === state.cwd) syncTreeRows(); else navigateTo(p);
    } else openFile(p, null);
  });
  function treeKey(e, row) {
    const rows = Array.from(treeBody.querySelectorAll(".tree-row"));
    const i = rows.indexOf(row), p = treePath(row), dir = row.hasAttribute("data-cwd");
    let target = null;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); target = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    } else if (e.key === "ArrowRight" && dir) {
      e.preventDefault(); if (!treeIsOpen(p)) { toggleTreeDir(p); return; } target = rows[i + 1] || null;
    } else if (e.key === "ArrowLeft" && dir && treeIsOpen(p)) {
      e.preventDefault(); toggleTreeDir(p); return;
    } else if (e.key === "ArrowLeft") {
      e.preventDefault(); target = rows.find(r => r.hasAttribute("data-cwd") && r.dataset.cwd === dirOf(p)) || null;
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault(); target = rows[e.key === "Home" ? 0 : rows.length - 1];
    }
    if (target) focusTreeRow(treePath(target));
  }

  // Micro parallax (rAF damped), zeroed when the inspector is open or motion is reduced
  const par = { rx: 0, ry: 0, tx: 0, ty: 0, raf: 0 };
  function parallaxLoop() {
    par.rx += (par.tx - par.rx) * 0.1; par.ry += (par.ty - par.ry) * 0.1;
    world.style.transform = `rotateX(${par.rx.toFixed(3)}deg) rotateY(${par.ry.toFixed(3)}deg)`;
    if (Math.abs(par.tx - par.rx) < 0.002 && Math.abs(par.ty - par.ry) < 0.002) {
      world.style.transform = `rotateX(${par.tx.toFixed(3)}deg) rotateY(${par.ty.toFixed(3)}deg)`;
      par.raf = 0; return;
    }
    par.raf = requestAnimationFrame(parallaxLoop);
  }
  function kickParallax() { if (!par.raf) par.raf = requestAnimationFrame(parallaxLoop); }
  stage.addEventListener("pointermove", e => {
    if (REDUCED || state.modal) return;
    const r = stage.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
    par.tx = Math.max(-1.8, Math.min(1.8, ny * 3.6));
    par.ty = Math.max(-2.8, Math.min(2.8, -nx * 5.6));
    kickParallax();
  });
  stage.addEventListener("pointerleave", () => { par.tx = 0; par.ty = 0; kickParallax(); });

  // ── Floating inspector: source pane ──
  // A file is laid out in stretches of a hundred lines. One that is out of sight is skipped by the browser and
  // takes the height the engine guessed for it, its real height once it has been seen (drawer3d.css).
  const CHUNK = 100;
  const ROW_PX = 83;                                                  // gutter, right padding and highlight border of a row
  const PLAIN = /^[^\t\u00a0-\uffff\u{1f000}-\u{1faff}\u{20000}-\u{10ffff}]*$/u;
  // Columns a line takes on screen: a tab runs to the next multiple of eight, an East Asian glyph is two wide
  function columns(ln) {
    if (PLAIN.test(ln)) return ln.length;
    let col = 0;
    for (const ch of ln) {
      const cp = ch.codePointAt(0);
      col += ch === "\t" ? 8 - col % 8 : (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0x1f300 && cp <= 0x1f64f) || cp >= 0x20000 ? 2 : 1;
    }
    return col;
  }
  // What a wrapped row has room for in the pane as it is now. The width of one character is laid out in the page
  // itself (a canvas would measure another font), once per font; the probe never wraps and so measures whole
  const chProbe = document.createElement("span");
  chProbe.textContent = "0".repeat(50);
  chProbe.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;pointer-events:none";
  let chKey = "", chPx = 0;
  function wrapModel() {
    const cs = getComputedStyle(sheet), key = cs.fontStyle + cs.fontWeight + cs.fontSize + cs.fontFamily + cs.fontStretch + cs.fontVariantNumeric + cs.fontFeatureSettings + cs.letterSpacing;
    if (key !== chKey) {
      sheet.appendChild(chProbe);
      const px = chProbe.getBoundingClientRect().width / 50;
      chProbe.remove();
      // A pane that is hidden (the narrow layout shows one pane at a time) has no width to measure: nothing is
      // kept of that reading, or every guess from here on would be made as if no line ever wrapped
      if (px > 0) { chKey = key; chPx = px; }
    }
    const width = scroll.clientWidth, ch = chPx || 1;                       // never measured yet: a hidden pane, guessed unwrapped
    return { wrap: state.wrap, width, avail: Math.max(8, Math.floor((width - ROW_PX) / ch - 0.02)), cap: 0.28 * width / ch };
  }
  // Rows a line takes: the first row starts at the margin, the others under the statement (its indent plus four,
  // never more than 28% of the pane; a line with a tab keeps whole tab stops there)
  function wrapRows(cols, hang, tab, m) {
    if (!m.wrap || cols <= m.avail) return 1;
    const ind = Math.min(hang, m.cap);
    return 1 + Math.ceil((cols - m.avail) / Math.max(1, m.avail - (tab ? Math.floor(ind / 8) * 8 : ind)));
  }
  let srcMetrics = null, estWidth = 0;                                // per line its columns and indent; the width they were guessed at
  function renderSource(path) {
    const entry = FILES[path];
    const dotMap = {};
    (HOTSPOTS[path] || []).forEach(h => { dotMap[h.start] = h.title; });
    const lines = entry.code.replace(/\r\n/g, "\n").split("\n");
    if (lines.length > 1 && !lines[lines.length - 1]) lines.pop();     // the line break after the last line is not a line
    const m = wrapModel(), widths = new Uint32Array(lines.length), hangs = new Uint32Array(lines.length), tabs = new Uint8Array(lines.length);
    srcMetrics = { widths, hangs, tabs }; estWidth = m.width;
    const chunks = [];
    let buf = [], rows = 0, cols = 0;
    const flush = () => { if (buf.length) { chunks.push(`<div class="code-chunk" style="--rows:${rows};--cols:${cols}">${buf.join("")}</div>`); buf = []; rows = 0; cols = 0; } };
    const hlState = { triple: null, block: false };
    lines.forEach((ln, idx) => {
      if (buf.length === CHUNK) flush();
      const n = idx + 1;
      const dot = dotMap[n] ? `<span class="anno-dot" title="${esc(dotMap[n])}"></span>` : "";
      // Where the continuation of a wrapped line starts: under the statement, its own indentation plus four characters.
      // A tab advances to the next multiple of 8, as the browser lays it out (tab-size in the stylesheet). The indent
      // shifts where those tab stops fall, so a line with a tab rounds its indent up to one to keep its columns
      let col = 0;
      for (const ch of /^[ \t]*/.exec(ln)[0]) col = ch === "\t" ? col + 8 - col % 8 : col + 1;
      const tab = ln.includes("\t"), hang = tab ? Math.ceil((col + 4) / 8) * 8 : col + 4, width = columns(ln.replace(/[ \t]+$/, ""));
      widths[idx] = width; hangs[idx] = hang; tabs[idx] = tab ? 1 : 0;    // spaces at the end of a line hang in the margin and never wrap it
      rows += wrapRows(width, hang, tab, m); if (width > cols) cols = width;
      buf.push(`<div class="code-line" data-ln="${n}"><span class="code-gutter">${dot}<span>${n}</span></span><span class="code-text${tab ? " has-tab" : ""}" style="--hang:${hang}ch">${highlightLine(ln, entry.lang, hlState)}</span></div>`);
    });
    flush();
    sheet.innerHTML = chunks.join("");
    lineEls = Array.from(sheet.querySelectorAll(".code-line"));
    applyWrap();
    // A long file brings the scrollbar with it, and the scrollbar takes a few pixels from every row: guess again
    // now, while nothing has landed on the rows yet (the observer would do it a moment later and shift them)
    if (scroll.clientWidth !== m.width) refreshChunks();
  }
  // The pane got wider or narrower, or the wrapping was switched: every chunk guesses its own height again, in a
  // fresh element, so nothing is left of the height the browser remembered from before
  function refreshChunks() {
    if (!srcMetrics || !sheet.firstElementChild) return;
    const m = wrapModel(), { widths, hangs, tabs } = srcMetrics;
    estWidth = m.width;
    sheet.querySelectorAll(".code-chunk").forEach(chunk => {
      const first = Number(chunk.firstElementChild.dataset.ln) - 1, count = chunk.children.length;
      let rows = 0, cols = 0;
      for (let i = first; i < first + count; i++) { rows += wrapRows(widths[i], hangs[i], tabs[i], m); if (widths[i] > cols) cols = widths[i]; }
      const fresh = document.createElement("div");
      fresh.className = "code-chunk";
      fresh.style.setProperty("--rows", rows); fresh.style.setProperty("--cols", cols);
      fresh.append(...chunk.childNodes);
      chunk.replaceWith(fresh);
    });
  }
  if (window.ResizeObserver) {
    let reflowTimer = 0;
    new ResizeObserver(() => {
      clearTimeout(reflowTimer);
      const width = scroll.clientWidth;
      if (!state.modal || !state.wrap || width === estWidth) return;
      // Guessed while the pane was hidden: put it right before the frame is painted
      if (estWidth === 0 || width === 0) refreshChunks(); else reflowTimer = setTimeout(refreshChunks, 150);
    }).observe(scroll);
  }
  function setSyncLabel(txt) { const el = $("fmSyncLabel"); if (el) el.textContent = txt; syncCopyLabel(); syncHash(); }
  // The copy button names what it will copy: the highlighted range, or the whole file when nothing is
  function syncCopyLabel() {
    const btn = $("btnCopy"); if (!btn) return;
    const r = state.modal && state.modal.range;
    btn.textContent = r ? `复制 L${r[0]}–${r[1]}` : "复制全文";
    btn.title = r ? `复制当前高亮行段 L${r[0]}–${r[1]}` : "复制整个文件";
  }
  function clearHighlight() {
    lineEls.forEach(el => el && el.classList.remove("is-hl", "is-sub-hl"));
    if (state.modal) state.modal.range = null;
    syncCopyLabel(); syncHash();
    fmAnalysisInner.querySelectorAll(".vflow-step.is-active").forEach(b => b.classList.remove("is-active"));
  }
  function pulseLines(a, b) {
    const els = [];
    for (let n = a; n <= b; n++) { const el = lineEls[n - 1]; if (el) els.push(el); }
    els.forEach(el => el.classList.remove("is-pulse"));
    void sheet.offsetWidth;
    els.forEach(el => el.classList.add("is-pulse"));
  }
  function markVflowActive(a, b) {
    fmAnalysisInner.querySelectorAll(".vflow-step[data-range]").forEach(btn => {
      const [x, y] = btn.dataset.range.split("-").map(Number);
      btn.classList.toggle("is-active", x >= a && y <= b);
    });
  }
  // Put a row 8 px under the top of the pane. A stretch of the file the browser has not laid out yet is only as
  // tall as the engine guessed, so a row far from the last one read is not exactly where the guess puts it: once
  // the scroll has come to rest the row is put where it belongs. A reader who takes over the scroll is left alone.
  // The place of a row is added up from layout offsets: neither the scroll position of the moment nor the
  // transform of an opening animation counts there, and a far row is a hundred times further away than a near one
  function rowTop(el) {
    let y = -scroll.clientTop;
    for (let n = el; n && n.tagName !== "BODY"; n = n.offsetParent) y += n.offsetTop;
    for (let n = scroll; n && n.tagName !== "BODY"; n = n.offsetParent) y -= n.offsetTop;
    return y;
  }
  const rowGap = el => rowTop(el) - 8 - scroll.scrollTop;
  let landRaf = 0, landCtl = null;
  function landRow(el, instant) {
    if (instant || REDUCED || !scroll.scrollTo) {
      scroll.scrollTop = Math.max(0, rowTop(el) - 8);
      for (let i = 0; i < 3; i++) { const d = rowGap(el); if (Math.abs(d) <= 1) break; scroll.scrollTop = Math.max(0, scroll.scrollTop + d); }
      return;
    }
    scroll.scrollTo({ top: Math.max(0, rowTop(el) - 8), behavior: "smooth" });
    cancelAnimationFrame(landRaf);
    if (landCtl) landCtl.abort();
    const ac = landCtl = new AbortController();
    let stopped = false, still = 0, last = scroll.scrollTop;
    const quit = () => { stopped = true; };
    ["wheel", "pointerdown", "touchstart"].forEach(t => scroll.addEventListener(t, quit, { signal: ac.signal, capture: true, passive: true }));
    document.addEventListener("keydown", quit, { signal: ac.signal, capture: true });
    const t0 = performance.now();
    const tick = () => {
      const now = scroll.scrollTop;
      still = Math.abs(now - last) < 0.5 ? still + 1 : 0; last = now;
      if (stopped || performance.now() - t0 > 1500) { ac.abort(); return; }
      if (still < 3) { landRaf = requestAnimationFrame(tick); return; }
      ac.abort();
      const d = rowGap(el);
      if (Math.abs(d) > 1) scroll.scrollTop = Math.max(0, scroll.scrollTop + d);
    };
    landRaf = requestAnimationFrame(tick);
  }
  function focusRange(a, b, label, tone, opts) {
    const m = state.modal; if (!m || !lineEls.length) return;
    const o = opts || {};
    tone = tone === "blue" ? "blue" : "amber";
    a = Math.max(1, Math.min(lineEls.length, a | 0));
    b = Math.max(a, Math.min(lineEls.length, b | 0));
    m.range = [a, b]; m.tone = tone;
    clearHighlight();
    const cls = tone === "blue" ? "is-hl" : "is-sub-hl";
    for (let n = a; n <= b; n++) { const el = lineEls[n - 1]; if (el) el.classList.add(cls); }
    m.range = [a, b];
    if (o.pulse !== false) pulseLines(a, Math.min(b, a + 12));
    const target = lineEls[Math.max(1, a - 3) - 1];
    if (target) landRow(target, o.instant);
    setSyncLabel(label || (a === b ? `同步 L${a}` : `同步 L${a}–${b}`));
    markVflowActive(a, b);
    if (o.revealNarrow && window.innerWidth <= 860) setNarrowView("source");
  }

  sheet.addEventListener("click", e => {
    const row = e.target.closest(".code-line"); if (!row) return;
    const m = state.modal; if (!m) return;
    const n = Number(row.dataset.ln);
    const hs = HOTSPOTS[m.file] || [];
    const hi = hs.findIndex(h => n >= h.start && n <= h.end);
    if (hi >= 0) {
      selectHotspot(hi, { scrollAnalysis: true, pulse: false });
      pulseLines(n, n);
      return;
    }
    const sym = symbolAt(m.file, n);
    if (sym) {
      showSymbol(sym);
      focusRange(sym.start, sym.end, `${sym.label} · L${sym.start}–${sym.end}`, "blue", { pulse: true });
      scrollToSlot();
      return;
    }
    m.symbol = null;
    const slot = $("fmSymbolSlot"); if (slot) slot.innerHTML = "";
    clearHighlight();
    setSyncLabel(`L${n} · 顶层代码，无所属符号`);
  });

  // ── Floating inspector: analysis pane ──
  function kvHTML(kv, inline) {
    return `<div class="fm-kv${inline ? " is-inline" : ""}">${kv.map(([k, v]) => { const f = Object.prototype.hasOwnProperty.call(TEX, v) || isFormula(v); return `<div class="kv"><span>${esc(k)}</span><strong${f ? ` class="is-math" title="${esc(v)}"` : ""}>${f ? mathValueHTML(v) : esc(v)}</strong></div>`; }).join("")}</div>`;
  }
  function vflowHTML(list) {
    return `<div class="vflow">${list.map(s => {
      const has = Array.isArray(s.lines) && s.lines.length === 2, f = Object.prototype.hasOwnProperty.call(TEX, s.val) || isFormula(s.val);
      return `<button class="vflow-step${s.tone ? " tone-" + esc(s.tone) : ""}"${has ? ` data-range="${s.lines[0]}-${s.lines[1]}"` : ""}>` +
        `<span class="vf-label">${esc(s.label)}</span><span class="vf-lines">${has ? "L" + s.lines[0] + (s.lines[1] !== s.lines[0] ? "–" + s.lines[1] : "") : ""}</span>` +
        `<code class="vf-val${f ? " is-math" : ""}"${f ? ` title="${esc(s.val)}"` : ""}>${f ? mathValueHTML(s.val) : esc(s.val)}</code></button>`;
    }).join("")}</div>`;
  }
  function depLabels(deps) {
    const parts = deps.map(d => d.split("/"));
    const take = parts.map(p => (p[p.length - 1] === "__init__.py" && p.length > 1) ? 2 : 1);
    while (true) {
      const seenLbl = new Map();
      deps.forEach((_, i) => {
        const lbl = parts[i].slice(-take[i]).join("/");
        if (!seenLbl.has(lbl)) seenLbl.set(lbl, []);
        seenLbl.get(lbl).push(i);
      });
      let bumped = false;
      seenLbl.forEach(idxs => {
        if (idxs.length > 1) idxs.forEach(i => { if (take[i] < parts[i].length) { take[i]++; bumped = true; } });
      });
      if (!bumped) break;
    }
    return parts.map((p, i) => p.slice(-take[i]).join("/"));
  }
  function renderOutlineRows(items) {
    return items.map(it =>
      `<button class="hs-index-item outline-item${it.isMethod ? " is-method" : ""}" data-range="${it.start}-${it.end}" data-label="${esc(it.label)} · ${it.rangeText}"><span class="hi-lines">${it.rangeText}</span><span class="hi-title"><span class="ol-kind">${it.kindTag}</span>${esc(it.displayName)}</span></button>`
    ).join("");
  }
  function renderAnalysis(path) {
    const entry = FILES[path];
    const meta = META[path] || {};
    const hs = HOTSPOTS[path] || [];
    const labs = FILE_LABS[path] || [];
    const mods = MODS.filter(r => (r.locs || []).some(l => l.file === path));
    const deps = localDeps(path);
    const depLbls = depLabels(deps);
    const depPill = (d, i) => `<button class="dep-pill" data-dep="${esc(d)}" title="切入 ${esc(d)}">↳ ${esc(depLbls[i])}</button>`;
    const idx = FILE_BY_PATH.get(path) || {};
    const dir = dirOf(path);
    const jargonKeys = Object.keys(JARGON);
    let outlineItems = [];
    if (!hs.length && idx.symbols && idx.symbols.length) {
      const seenSym = new Set();
      const pushItem = (label, displayName, kindTag, isMethod, start, end) => {
        const key = label + ":" + start;
        if (seenSym.has(key)) return;
        seenSym.add(key);
        const rangeText = start === end ? "L" + start : "L" + start + "–" + end;
        outlineItems.push({ label, displayName, kindTag, isMethod, start, end, rangeText, nameLow: displayName.toLowerCase(), searchLow: label.toLowerCase() });
      };
      idx.symbols.forEach(s => {
        const tag = s.kind === "class" ? "cls" : s.kind === "function" ? "fn" : "sym";
        pushItem(s.name, s.name, tag, false, s.start, s.end);
        if (s.methods) s.methods.forEach(m => {
          pushItem(s.name + "." + m.name, m.name, "·", true, m.start, m.end);
        });
      });
    }
    if (state.modal) state.modal.outline = outlineItems;
    fmAnalysisInner.innerHTML = `
      <div class="fm-doc">
        <div class="fm-kicker">${dir ? esc(dir) + "/ · " : "根目录 · "}${esc(entry.lang || idx.lang || "")} · ${entry.lines} 行 · ${hs.length} 处热点</div>
        <h2 class="fm-title">${esc(baseName(path))}</h2>
        ${meta.role ? `<p class="fm-role">${esc(meta.role)}</p>` : ""}
        ${meta.summary ? `<p class="fm-summary">${proseHTML(meta.summary)}</p>` : ""}
        ${meta.kv && meta.kv.length ? kvHTML(meta.kv, false) : ""}
        ${meta.highlights && meta.highlights.length ? `<ul class="fm-highlights">${meta.highlights.map(h => `<li>${proseHTML(h)}</li>`).join("")}</ul>` : ""}
        ${meta.tags ? `<div class="fm-tags">${String(meta.tags).split(/\s+/).filter(Boolean).map(t => `<span class="tag-chip">${esc(t)}</span>`).join("")}</div>` : ""}
      </div>
      ${labs.length ? `<div class="fm-labs"><div class="lab-tabs" role="tablist">${labs.map((l, i) => `<button class="lab-tab${i === 0 ? " active" : ""}" data-lab="${i}" role="tab">${esc(l.label)}</button>`).join("")}</div><div class="lab-mount" id="fmLabMount"></div></div>` : ""}
      <div id="fmSymbolSlot"></div>
      ${hs.length ? `<div class="fm-hotspots" id="fmHotspots">
        <div class="hs-head"><span class="hs-kicker">核心热点 · ${hs.length} 处</span><span class="hs-range" id="hsRange"></span></div>
        <div id="hsBody"></div>
        <div class="hs-pager"><button data-hs-step="-1" title="上一处">‹ 上一处</button><span class="hp-count" id="hsCount"></span><button data-hs-step="1" title="下一处">下一处 ›</button></div>
        <details class="quiet-fold hs-index" id="hsIndex"><summary><span>全部热点目录</span><span class="fold-meta">${hs.length} 处 ▾</span></summary><div class="quiet-fold-body">${hs.map((h, i) => `<button class="hs-index-item" data-hs="${i}"><span class="hi-lines">L${h.start}–${h.end}</span><span class="hi-title">${esc(h.title)}</span></button>`).join("")}</div></details>
      </div>` : ""}
      ${mods.length ? `<div class="fm-mods"><div class="hs-head"><span class="hs-kicker">关联二次修改 · ${mods.length}</span><span class="fold-meta">展开即联动左栏</span></div>${mods.map(r => `
        <details class="quiet-fold" data-mod="${esc(r.id)}"><summary><span>${esc(r.title)}</span><span class="fold-meta">${esc(r.tag || "")} ▾</span></summary>
        <div class="quiet-fold-body">
          ${r.sub ? `<p style="margin:0 0 6px;color:var(--ink);">${esc(r.sub)}</p>` : ""}
          ${r.summary ? `<p style="margin:0 0 8px;font-size:12.8px;">${esc(r.summary)}</p>` : ""}
          <div class="mod-pills">${(r.locs || []).map(l => `<button class="mod-pill" data-loc-file="${esc(l.file)}" data-loc-a="${l.range[0]}" data-loc-b="${l.range[1]}" data-loc-label="魔改 · ${esc(l.label)}">${esc(l.label)} →</button>`).join("")}</div>
          <div class="git-diff">${(r.diff || []).map(([cls, txt]) => `<div class="df-${esc(cls)}">${esc(txt)}</div>`).join("")}</div>
          ${r.gotcha ? `<div class="mod-gotcha"><strong>避坑提醒：</strong>${esc(r.gotcha)}</div>` : ""}
        </div></details>`).join("")}</div>` : ""}
      ${outlineItems.length ? `<div class="fm-outline" id="fmOutline"><div class="hs-head"><span class="hs-kicker">符号大纲 · ${outlineItems.length}</span></div>${outlineItems.length > 15 ? `<input class="outline-filter" id="outlineFilter" type="text" placeholder="过滤本文件符号…" autocomplete="off" aria-label="过滤本文件符号" />` : ""}<div class="outline-list" id="outlineList">${renderOutlineRows(outlineItems.slice(0, 40))}</div>${outlineItems.length > 40 ? `<button class="outline-more" id="btnOutlineMore">展开全部 ${outlineItems.length} 个符号 ▾</button>` : ""}</div>` : ""}
      ${deps.length ? `<div class="fm-deps"><span class="hs-kicker">本地模块依赖</span>${deps.slice(0, 12).map((d, i) => depPill(d, i)).join("")}${deps.length > 12 ? `<details class="dep-more"><summary>其余 ${deps.length - 12} 个依赖 ▾</summary><div class="dep-more-list">${deps.slice(12).map((d, i) => depPill(d, i + 12)).join("")}</div></details>` : ""}</div>` : ""}
      ${jargonKeys.length ? `<details class="quiet-fold fm-jargon"><summary><span>术语直白扫盲</span><span class="fold-meta">${jargonKeys.length} 条 ▾</span></summary><div class="quiet-fold-body fm-jargon-list">${jargonKeys.map(k => `<button class="jargon-row" data-term="${esc(k)}"><strong>${esc(JARGON[k].term)}</strong><span>${withMath(esc(JARGON[k].plain))}<br><span class="jr-role">在仓库里：${withMath(esc(JARGON[k].role))}</span></span></button>`).join("")}</div></details>` : ""}
    `;
    fitMath();
  }

  function scrollToSlot() {
    const slot = $("fmSymbolSlot"); if (!slot || !slot.firstChild) return;
    const top = slot.getBoundingClientRect().top - fmAnalysis.getBoundingClientRect().top + fmAnalysis.scrollTop - 10;
    fmAnalysis.scrollTo({ top: Math.max(0, top), behavior: REDUCED ? "auto" : "smooth" });
  }

  function renderHotspot(i) {
    const m = state.modal; const hs = HOTSPOTS[m.file] || []; const h = hs[i]; if (!h) return;
    m.hotspot = i; m.symbol = null;
    const slot = $("fmSymbolSlot"); if (slot) slot.innerHTML = "";
    $("hsRange").textContent = `L${h.start}–${h.end}`;
    $("hsCount").innerHTML = `<strong>${i + 1}</strong> / ${hs.length}`;
    fmAnalysisInner.querySelectorAll(".hs-index-item").forEach(b => b.classList.toggle("active", Number(b.dataset.hs) === i));
    $("hsBody").innerHTML = `
      <h3 class="hs-title"><button class="hs-title-btn" data-range="${h.start}-${h.end}" data-label="${esc(h.title)}" title="在左栏定位整段 L${h.start}–${h.end}">${esc(h.title)}</button></h3>
      <p class="hs-body">${proseHTML(h.body)}</p>
      ${h.visualFlow && h.visualFlow.length ? vflowHTML(h.visualFlow) : ""}
      ${h.kv && h.kv.length ? kvHTML(h.kv, true) : ""}
      ${h.whatIf ? `<div class="whatif"><strong>删掉 / 改错会怎样</strong>${proseHTML(h.whatIf)}</div>` : ""}
      ${h.inlineNotes && h.inlineNotes.length ? `<details class="quiet-fold"><summary><span>逐行批注 · ${h.inlineNotes.length}</span><span class="fold-meta">点击定位 ▾</span></summary><div class="quiet-fold-body"><ul class="inline-notes">${h.inlineNotes.map(n => `<li data-line="${n.line}"><code>L${n.line}</code><span>${esc(n.text)}</span></li>`).join("")}</ul></div></details>` : ""}
    `;
    fitMath();
  }

  function selectHotspot(i, opts) {
    const o = opts || {}; const m = state.modal; const hs = HOTSPOTS[m.file] || [];
    if (!hs.length) return;
    i = ((i % hs.length) + hs.length) % hs.length;
    renderHotspot(i);
    const h = hs[i];
    if (!o.keepRange) focusRange(h.start, h.end, h.title, "blue", { pulse: o.pulse !== false, revealNarrow: o.revealNarrow });
    else markVflowActive(m.range ? m.range[0] : h.start, m.range ? m.range[1] : h.end);
    if (o.scrollAnalysis) {
      const blk = $("fmHotspots");
      if (blk) fmAnalysis.scrollTo({ top: Math.max(0, blk.getBoundingClientRect().top - fmAnalysis.getBoundingClientRect().top + fmAnalysis.scrollTop - 8), behavior: REDUCED ? "auto" : "smooth" });
    }
  }

  function showSymbol(sym) {
    const m = state.modal; m.symbol = sym; m.hotspot = -1;
    const note = SYMBOL_NOTES[sym.key] || {};
    const body = $("hsBody"); if (body) body.innerHTML = "";
    const r = $("hsRange"); if (r) r.textContent = "";
    const c = $("hsCount"); if (c) c.textContent = "";
    fmAnalysisInner.querySelectorAll(".hs-index-item").forEach(b => b.classList.remove("active"));
    const slot = $("fmSymbolSlot");
    slot.innerHTML = `
      <div class="fm-symbol">
        <div class="sym-head"><span class="sym-kind">${sym.owner ? "method" : esc(sym.kind || "symbol")} · AST 定位 · 点击代码行反向解析</span><button class="sym-x" id="symClose" title="收起">✕</button></div>
        <h3 class="sym-title"><button data-range="${sym.start}-${sym.end}" data-label="${esc(sym.label)} · L${sym.start}–${sym.end}">${esc(sym.label)}</button> <span class="hs-range" style="font-size:11.4px;font-weight:500;">L${sym.start}–${sym.end}</span></h3>
        ${note.body ? `<p class="sym-body">${proseHTML(note.body)}</p>` : `<p class="sym-body">该符号暂无深度批注，可点击左栏代码行查看所属热点。</p>`}
        ${note.visualFlow && note.visualFlow.length ? vflowHTML(note.visualFlow) : ""}
        ${note.kv && note.kv.length ? kvHTML(note.kv, true) : ""}
        ${note.whatIf ? `<div class="whatif"><strong>删掉 / 改错会怎样</strong>${proseHTML(note.whatIf)}</div>` : ""}
      </div>`;
    fitMath();
    $("symClose").onclick = () => { slot.innerHTML = ""; m.symbol = null; };
  }

  // ── Labs ──
  function runLabCleanup() {
    state.labCleanup.forEach(fn => { try { fn(); } catch (_) {} });
    state.labCleanup = [];
  }
  function mountLab(i) {
    const m = state.modal; if (!m) return;
    const labs = FILE_LABS[m.file] || []; const lab = labs[i]; if (!lab) return;
    runLabCleanup();
    m.labIdx = i;
    fmAnalysisInner.querySelectorAll(".lab-tab").forEach(b => b.classList.toggle("active", Number(b.dataset.lab) === i));
    const mountEl = $("fmLabMount"); if (!mountEl) return;
    mountEl.innerHTML = "";
    lab.mount(mountEl, {
      focusRange: (a, b, label) => focusRange(a, b, label, "amber"),
      onCleanup: fn => state.labCleanup.push(fn)
    });
  }

  // Analysis pane: one delegated click handler for every data-driven control
  fmAnalysisInner.addEventListener("click", e => {
    const m = state.modal; if (!m) return;
    const labTab = e.target.closest(".lab-tab"); if (labTab) { mountLab(Number(labTab.dataset.lab)); return; }
    const step = e.target.closest("[data-hs-step]"); if (step) { selectHotspot(m.hotspot + Number(step.dataset.hsStep), { revealNarrow: true }); return; }
    const idxItem = e.target.closest(".hs-index-item[data-hs]"); if (idxItem) { selectHotspot(Number(idxItem.dataset.hs), { revealNarrow: true }); const d = $("hsIndex"); if (d) d.open = false; return; }
    const pill = e.target.closest(".mod-pill");
    if (pill) {
      const r = [Number(pill.dataset.locA), Number(pill.dataset.locB)];
      if (pill.dataset.locFile !== m.file) openFile(pill.dataset.locFile, r, { label: pill.dataset.locLabel, tone: "blue", keepView: true });
      else focusRange(r[0], r[1], pill.dataset.locLabel, "blue", { revealNarrow: true });
      return;
    }
    const dep = e.target.closest(".dep-pill"); if (dep) { openFile(dep.dataset.dep, null, { keepView: true }); return; }
    const moreBtn = e.target.closest("#btnOutlineMore");
    if (moreBtn) {
      const listEl = $("outlineList");
      if (listEl && m.outline) {
        listEl.insertAdjacentHTML("beforeend", renderOutlineRows(m.outline.slice(40)));
        if (listEl.children[40]) { try { listEl.children[40].focus(); } catch (_) {} }
      }
      moreBtn.hidden = true;
      return;
    }
    const olItem = e.target.closest(".outline-item");
    if (olItem) {
      fmAnalysisInner.querySelectorAll(".outline-item.active").forEach(b => b.classList.remove("active"));
      olItem.classList.add("active");
      m.symbol = null;
      const slot = $("fmSymbolSlot"); if (slot) slot.innerHTML = "";
    }
    const jr = e.target.closest(".jargon-row"); if (jr) { jr.classList.toggle("is-open"); return; }
    const jt = e.target.closest(".jargon[data-term]"); if (jt) { showJargonPop(jt); return; }
    const li = e.target.closest(".inline-notes li[data-line]"); if (li) { focusRange(Number(li.dataset.line), Number(li.dataset.line), `L${li.dataset.line} 批注`, "blue", { revealNarrow: true }); return; }
    const rng = e.target.closest("[data-range]");
    if (rng) { const [a, b] = rng.dataset.range.split("-").map(Number); focusRange(a, b, rng.dataset.label || `L${a}–${b}`, "blue", { revealNarrow: true }); }
  });
  fmAnalysisInner.addEventListener("input", e => {
    if (e.target.id !== "outlineFilter") return;
    const m = state.modal; if (!m || !m.outline) return;
    const listEl = $("outlineList"), moreBtn = $("btnOutlineMore");
    if (!listEl) return;
    const ql = e.target.value.trim().toLowerCase();
    if (!ql) {
      listEl.innerHTML = renderOutlineRows(m.outline.slice(0, 40));
      if (moreBtn) moreBtn.hidden = m.outline.length <= 40;
      return;
    }
    const hits = m.outline.filter(it => (ql.includes(".") ? it.searchLow : it.nameLow).includes(ql));
    const shown = hits.slice(0, 100);
    listEl.innerHTML = shown.length
      ? renderOutlineRows(shown) + (hits.length > 100 ? `<div class="outline-hint">仅显示前 100 / ${hits.length} 个匹配</div>` : "")
      : `<div class="sr-empty">未找到匹配符号</div>`;
    if (moreBtn) moreBtn.hidden = true;
  });

  function showJargonPop(target) {
    const info = JARGON[target.dataset.term]; if (!info) return;
    jargonPop.innerHTML = `
      <div class="pop-head"><span class="pop-kicker">直白扫盲</span><button class="pop-x" id="btnCloseJargon">✕</button></div>
      <div class="pop-term">${esc(info.term)}</div>
      <p class="pop-plain">${withMath(esc(info.plain))}</p>
      <div class="pop-role"><strong>在仓库里的作用：</strong>${withMath(esc(info.role))}</div>`;
    const r = target.getBoundingClientRect();
    jargonPop.style.left = Math.max(14, Math.min(window.innerWidth - 338, r.left - 24)) + "px";
    jargonPop.style.top = Math.max(58, Math.min(window.innerHeight - 230, r.bottom + 8)) + "px";
    jargonPop.classList.add("show");
    $("btnCloseJargon").onclick = hideJargonPop;
  }
  function hideJargonPop() { jargonPop.classList.remove("show"); }
  document.addEventListener("click", e => {
    if (jargonPop.classList.contains("show") && !e.target.closest("#jargonPop") && !e.target.closest(".jargon[data-term]")) hideJargonPop();
  });

  // ── Floating inspector: open / close / switch ──
  function openFile(path, range, opts) {
    const o = opts || {};
    if (!FILES[path]) return;
    stopTour();
    markSeen(path);
    const first = !state.modal;
    cancelDive();
    if (first) {
      state.modal = { file: "", range: null, tone: "blue", hotspot: -1, symbol: null, labIdx: 0 };
      stage.classList.add("is-receded");
      document.body.classList.add("is-inspecting");
      backdrop.classList.add("show");
      modal.classList.add("is-open");
      closeSearch(); closeMods();
      par.tx = 0; par.ty = 0; kickParallax();
      setTimeout(() => { try { $("btnClose").focus({ preventScroll: true }); } catch (_) {} }, 360);
    }
    // Keep the drawer aligned with the file's folder so Esc returns to its slot
    const dir = dirOf(path);
    if (dir !== state.cwd) { state.cwd = dir; state.focusIdx = 0; renderDrawer({}); }
    const fi = state.entries.findIndex(e => e.path === path);
    if (fi >= 0) setFocus(fi, { force: true });
    if (!o.keepView) setNarrowView(range ? "source" : "analysis");
    loadFile(path, range, o);
    saveLast();
  }

  function loadFile(path, range, o) {
    o = o || {};
    runLabCleanup(); hideJargonPop();
    const m = state.modal;
    const sameFile = m.file === path;
    m.file = path; m.range = null; m.hotspot = -1; m.symbol = null; m.labIdx = 0;
    const entry = FILES[path];
    const meta = META[path] || {};
    const dir = dirOf(path);
    // The bar says where the file lives; its role is the analysis pane's job
    $("fmBadge").innerHTML = `<span class="fb-dir">${esc(dir ? dir + "/" : "")}</span><span class="fb-file">${esc(baseName(path))}</span><span class="fb-meta"> · ${entry.lines} 行</span>`;
    $("fmBadge").title = meta.role || path;
    renderAnalysis(path);
    renderSource(path);
    scroll.scrollLeft = 0;
    if (!sameFile) fmAnalysis.scrollTop = 0;
    setSyncLabel("实时同步中 · 点击任意代码行反向定位");
    const labs = FILE_LABS[path] || [];
    if (labs.length) mountLab(0);
    if (Array.isArray(range) && range.length === 2) {
      focusRange(range[0], range[1], o.label || (range[0] === range[1] ? `L${range[0]}` : `L${range[0]}–${range[1]}`), o.tone || "blue", { pulse: true, instant: true });
    }
    // Activate a hotspot right away: the one given, the one containing the range, or the first.
    let auto = o.hotspot;
    const hs = HOTSPOTS[path] || [];
    if (auto == null && range) { const hi = hs.findIndex(h => range[0] >= h.start && range[0] <= h.end); if (hi >= 0) auto = hi; }
    if (auto == null && hs.length && !range) auto = 0;
    if (auto != null) selectHotspot(auto, { scrollAnalysis: Boolean(o.hotspot), pulse: false, keepRange: Boolean(range) });
    if (o.modId) expandMod(o.modId);
  }

  function expandMod(id) {
    const det = fmAnalysisInner.querySelector(`[data-mod="${(window.CSS && CSS.escape) ? CSS.escape(id) : id}"]`);
    if (!det) return;
    det.open = true;
    const top = det.getBoundingClientRect().top - fmAnalysis.getBoundingClientRect().top + fmAnalysis.scrollTop - 10;
    fmAnalysis.scrollTo({ top: Math.max(0, top), behavior: REDUCED ? "auto" : "smooth" });
  }

  function closeFile() {
    if (!state.modal) return;
    runLabCleanup(); hideJargonPop();
    const path = state.modal.file;
    state.modal = null;
    syncHash(); saveLast();
    stage.classList.remove("is-receded");
    document.body.classList.remove("is-inspecting");
    backdrop.classList.remove("show");
    modal.classList.remove("is-open");
    const card = state.cards.find(c => c && c.dataset.path === path);
    if (card) {
      card.classList.add("is-just-returned");
      setTimeout(() => card.classList.remove("is-just-returned"), 750);
      try { card.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function siblingFile(step) {
    const m = state.modal; if (!m) return;
    let list = state.entries.filter(e => e.kind === "file").map(e => e.path);
    if (!list.includes(m.file)) list = (INDEX.files || []).map(f => f.path);
    const i = list.indexOf(m.file);
    if (i === -1 || !list.length) return;
    openFile(list[(i + step + list.length) % list.length], null, { keepView: true });
  }

  $("btnClose").onclick = closeFile;
  backdrop.addEventListener("click", closeFile);
  $("btnPrevFile").onclick = () => siblingFile(-1);
  $("btnNextFile").onclick = () => siblingFile(1);

  // Wrap + copy
  function applyWrap() {
    sheet.classList.toggle("is-wrap", state.wrap);
    const b = $("btnWrap"); if (b) b.classList.toggle("is-on", state.wrap);
  }
  // Long lines wrap by default: this is a reading tool, and a clipped comment tail is lost explanation
  try { const saved = localStorage.getItem(WRAP_KEY); state.wrap = saved == null ? true : saved === "1"; } catch (_) {}
  $("btnWrap").onclick = () => {
    state.wrap = !state.wrap; applyWrap(); refreshChunks();
    try { localStorage.setItem(WRAP_KEY, state.wrap ? "1" : "0"); } catch (_) {}
  };
  $("btnCopy").onclick = () => {
    const m = state.modal; if (!m) return;
    const entry = FILES[m.file]; if (!entry) return;
    const lines = entry.code.replace(/\r\n/g, "\n").split("\n");
    const r = m.range;
    const txt = r ? lines.slice(r[0] - 1, r[1]).join("\n") : entry.code;
    copyText(txt, r ? `已复制 ${m.file}:L${r[0]}–${r[1]}` : `已复制 ${m.file}`);
  };

  // Resizable split: --split is the analysis pane's share (36% – 64%); the source pane takes the rest
  function applySplit(r) {
    state.split = Math.max(0.36, Math.min(0.64, r));
    modal.style.setProperty("--split", state.split.toFixed(4));
  }
  try { const v = Number(localStorage.getItem(SPLIT_KEY)); if (v >= 0.36 && v <= 0.64) state.split = v; } catch (_) {}
  applySplit(state.split);
  const splitter = $("fmSplitter");
  let dragging = false, startX = 0, startRatio = DEFAULT_SPLIT;
  splitter.addEventListener("pointerdown", e => {
    if (window.innerWidth <= 860) return;
    e.preventDefault();
    dragging = true; startX = e.clientX; startRatio = state.split;
    document.body.classList.add("is-dragging"); splitter.classList.add("active");
    if (splitter.setPointerCapture) { try { splitter.setPointerCapture(e.pointerId); } catch (_) {} }
  });
  splitter.addEventListener("pointermove", e => {
    if (!dragging) return;
    // The analysis pane sits to the right of the bar, so pulling the bar left widens it
    applySplit(startRatio - (e.clientX - startX) / Math.max(400, modal.clientWidth - 6));
  });
  const endDrag = e => {
    if (!dragging) return;
    dragging = false;
    document.body.classList.remove("is-dragging"); splitter.classList.remove("active");
    if (e && splitter.releasePointerCapture) { try { splitter.releasePointerCapture(e.pointerId); } catch (_) {} }
    try { localStorage.setItem(SPLIT_KEY, state.split.toFixed(4)); } catch (_) {}
  };
  splitter.addEventListener("pointerup", endDrag);
  splitter.addEventListener("pointercancel", endDrag);
  splitter.addEventListener("dblclick", () => {
    applySplit(DEFAULT_SPLIT); try { localStorage.setItem(SPLIT_KEY, String(DEFAULT_SPLIT)); } catch (_) {}
    toast(`已恢复默认比例（源码 ${Math.round((1 - DEFAULT_SPLIT) * 100)}% / 解析 ${Math.round(DEFAULT_SPLIT * 100)}%）`);
  });

  // Narrow (≤ 860px): quiet 2-tab switcher inside the inspector
  function setNarrowView(v) {
    state.narrowView = v;
    modal.dataset.narrow = v;
    document.querySelectorAll("#fmNarrowTabs button").forEach(b => b.classList.toggle("active", b.dataset.fmView === v));
  }
  $("fmNarrowTabs").addEventListener("click", e => { const b = e.target.closest("[data-fm-view]"); if (b) setNarrowView(b.dataset.fmView); });

  // ── Bottom mainline rail ──
  function renderRail() {
    $("railSteps").innerHTML = ARCH.map((n, i) =>
      `${i ? '<span class="rail-sep">→</span>' : ""}<button class="rail-step" data-step="${i}" title="${esc(n.title)} · ${esc(n.file)}:L${n.range[0]}–${n.range[1]}"><span class="rs-num">0${i + 1}</span><span>${esc(n.badge || "")}</span></button>`
    ).join("");
    $("modCount").textContent = MODS.length;
  }
  function markStep(i) {
    state.activeStep = i;
    document.querySelectorAll(".rail-step").forEach(b => b.classList.toggle("is-active", Number(b.dataset.step) === i));
  }
  function activateStep(i, opts) {
    const o = opts || {}; const n = ARCH[i]; if (!n) return;
    markStep(i);
    const go = () => {
      const idx = state.entries.findIndex(e => e.path === n.file);
      if (idx >= 0) setFocus(idx, { force: true });
      state.cards.forEach(c => c.classList.toggle("is-rail-target", c.dataset.path === n.file));
      const card = state.cards.find(c => c && c.dataset.path === n.file);
      if (card) { card.classList.remove("is-just-returned"); void card.offsetWidth; card.classList.add("is-just-returned"); setTimeout(() => card.classList.remove("is-just-returned"), 750); }
      if (o.open) openFile(n.file, n.range, { label: `主线 0${i + 1} · ${n.file}:L${n.range[0]}–${n.range[1]}`, tone: "blue", keepView: true });
    };
    if (dirOf(n.file) === state.cwd) go(); else navigateTo(dirOf(n.file), go);
    if (!o.silent) showRailNote(n, i);
  }
  function showRailNote(n, i) {
    const el = $("railNote");
    const title = String(n.title || "").replace(/^\d+\s*[.、](?!\d)\s*/, "");
    el.innerHTML = `<strong>0${i + 1} · ${esc(title)}</strong> — ${esc(n.note)} <span style="font-family:var(--mono);font-size:11px;color:var(--ink-muted);">${esc(n.file)}:L${n.range[0]}–${n.range[1]}</span><button class="rn-open" id="rnOpen">打开对应源码 ↗</button><button class="rn-close" id="rnClose" title="收起">✕</button>`;
    el.classList.add("show");
    $("rnOpen").onclick = () => { stopTour(); el.classList.remove("show"); activateStep(i, { open: true, silent: true }); };
    $("rnClose").onclick = () => el.classList.remove("show");
  }
  $("railSteps").addEventListener("click", e => {
    const b = e.target.closest(".rail-step"); if (!b) return;
    stopTour(); closeTreeOverlay();
    const i = Number(b.dataset.step); const n = ARCH[i]; if (!n) return;
    const note = $("railNote");
    // First click: dive + raise the card. Second click on the active step: pull out the file.
    const isActive = state.activeStep === i && state.cwd === dirOf(n.file) && note.classList.contains("show") && !state.diveTimer;
    if (isActive) { note.classList.remove("show"); activateStep(i, { open: true, silent: true }); }
    else activateStep(i);
  });
  // Tour: ARCH.length steps × TOUR_STEP_MS, dives across drawers and raises the matching card.
  // Pausing keeps the current step lit and its note on screen; resuming replays that step.
  function startTour() {
    const from = state.tourAt;
    stopTour(); closeTreeOverlay();
    if (!ARCH.length) return;
    const btn = $("btnTour");
    btn.classList.add("is-playing"); btn.textContent = "⏸ 暂停演练"; btn.title = "停在当前这一步";
    let i = from;
    const tick = () => {
      if (i >= ARCH.length) { stopTour(); $("railNote").classList.remove("show"); return; }
      state.tourAt = i;
      activateStep(i, { silent: true });
      document.querySelectorAll(".rail-step").forEach(b => b.classList.toggle("is-now", Number(b.dataset.step) === i));
      const lit = document.querySelector(".rail-step.is-now"); if (lit) revealRailStep(lit);
      showRailNote(ARCH[i], i);
      i++;
      state.tour = setTimeout(tick, TOUR_STEP_MS);
    };
    tick();
  }
  function revealRailStep(step) {
    const box = $("railSteps"); if (!box || box.scrollWidth <= box.clientWidth + 1) return;
    const l = step.offsetLeft - box.offsetLeft, r = l + step.offsetWidth, behavior = REDUCED ? "auto" : "smooth";
    if (l < box.scrollLeft + 4) box.scrollTo({ left: Math.max(0, l - 4), behavior });
    else if (r > box.scrollLeft + box.clientWidth - 4) box.scrollTo({ left: r - box.clientWidth + 4, behavior });
  }
  function stopTour() {
    if (state.tour) { clearTimeout(state.tour); state.tour = null; }
    state.tourAt = 0;
    const btn = $("btnTour");
    if (btn) { btn.classList.remove("is-playing"); btn.textContent = "▶ 演练"; btn.title = `按 ${(TOUR_STEP_MS / 1000).toFixed(1)} 秒节奏穿梭演示 ${ARCH.length} 步主线`; }
    document.querySelectorAll(".rail-step.is-now").forEach(b => b.classList.remove("is-now"));
  }
  function pauseTour() {
    if (state.tour) { clearTimeout(state.tour); state.tour = null; }
    const btn = $("btnTour");
    btn.classList.remove("is-playing"); btn.textContent = "▶ 继续演练"; btn.title = "从暂停的这一步继续";
  }
  $("btnTour").onclick = () => { if (state.tour) pauseTour(); else startTour(); };

  // Mods popover
  const modsPop = $("modsPop");
  function renderMods() {
    modsPop.innerHTML = `<div class="mods-head">二次修改配方 · ${MODS.length} 套</div>${MODS.map(r => `<button class="mods-item" data-mod-open="${esc(r.id)}"><strong>${esc(r.title)}</strong><span class="mi-tag">${esc(r.tag || "")}</span><span class="mi-sub">${esc(r.sub || r.summary || "")}</span></button>`).join("")}`;
  }
  function toggleMods(force) {
    state.modsOpen = typeof force === "boolean" ? force : !state.modsOpen;
    if (state.modsOpen) {
      closeSearch(); closeTreeOverlay();
      const r = $("btnMods").getBoundingClientRect();
      const w = Math.min(420, window.innerWidth * 0.92);
      modsPop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.right - w)) + "px";
      modsPop.style.top = "";
      modsPop.style.bottom = (window.innerHeight - r.top + 10) + "px";
      modsPop.classList.add("open");
    } else modsPop.classList.remove("open");
    $("btnMods").classList.toggle("is-active", state.modsOpen);
  }
  function closeMods() { toggleMods(false); }
  $("btnMods").onclick = e => { e.stopPropagation(); toggleMods(); };
  modsPop.addEventListener("click", e => {
    const b = e.target.closest("[data-mod-open]"); if (!b) return;
    const rec = MODS.find(r => r.id === b.dataset.modOpen); if (!rec || !rec.locs || !rec.locs[0]) return;
    closeMods();
    const first = rec.locs[0];
    openFile(first.file, first.range, { label: `魔改 · ${rec.title}`, tone: "blue", modId: rec.id, keepView: true });
  });
  document.addEventListener("click", e => {
    if (state.modsOpen && !e.target.closest("#modsPop") && !e.target.closest("#btnMods")) closeMods();
  });

  // ── Global search ──
  const searchLayer = $("searchLayer"), searchInput = $("searchInput"), searchResults = $("searchResults");
  // Highlighting works on the raw text, so a match can never split an HTML entity in two
  function markMatch(raw, q) {
    if (!q) return esc(raw);
    const idx = raw.toLowerCase().indexOf(q);
    if (idx === -1) return esc(raw);
    return esc(raw.slice(0, idx)) + "<mark>" + esc(raw.slice(idx, idx + q.length)) + "</mark>" + esc(raw.slice(idx + q.length));
  }
  // Code lines that contain the query (literal, case-insensitive): two characters minimum, 30 hits at most.
  // A repository of a hundred megabytes cannot be read on one keystroke, so it is read in slices of a few
  // milliseconds and the hits are reported as they come; a new query retires the scan of the old one. A file
  // that does not contain the query anywhere is not split into lines at all
  let scanSeq = 0;
  function scanCode(ql, report) {
    const seq = ++scanSeq, out = [];
    if (ql.length < 2) { report(out, true); return; }
    const files = SCAN_FILES, re = new RegExp(ql.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const fileCap = files.length > 50 ? 3 : 30;
    let i = 0, shown = false;
    const slice = () => {
      if (seq !== scanSeq) return;
      const t0 = performance.now();
      while (i < files.length && out.length < 30 && performance.now() - t0 < 8) {
        const f = files[i++], entry = FILES[f.path];
        if (!entry || !re.test(entry.code)) continue;
        const lines = entry.code.replace(/\r\n/g, "\n").split("\n");
        let fileHits = 0;
        for (let k = 0; k < lines.length && out.length < 30 && fileHits < fileCap; k++) {
          const at = lines[k].toLowerCase().indexOf(ql);
          if (at === -1) continue;
          fileHits++;
          const from = Math.max(0, at - 48);
          out.push({ path: f.path, ln: k + 1, text: (from > 0 ? "…" : "") + lines[k].slice(from, at + ql.length + 48).trim() });
        }
      }
      const done = i >= files.length || out.length >= 30;
      if (!shown || out.length || done) { shown = true; report(out, done); }     // the box says at once that lines are still being read
      if (!done) setTimeout(slice, 0);
    };
    slice();
  }
  // Matching files first, then the matching code lines. One row is always the pick: Enter opens it.
  let searchHits = [], searchScanning = false;
  function renderSearch(q, keepPick) {
    scanCode(q.trim().toLowerCase(), (hits, done) => { searchHits = hits; searchScanning = !done; paintSearch(q, keepPick); });
  }
  function paintSearch(q, keepPick) {
    const ql = q.trim().toLowerCase(), hits = searchHits;
    let list;
    if (!ql) {
      list = (INDEX.files || []).slice(0, 12);
    } else {
      const b = [[], [], [], [], [], [], [], [], [], []];
      for (let i = 0; i < SEARCH_INDEX.length; i++) {
        const x = SEARCH_INDEX[i], { bn, stem, tier, blob } = x;
        if (tier === 0 && (stem === ql || bn === ql)) b[0].push(x.f);
        else if (tier === 0 && bn.startsWith(ql)) b[1].push(x.f);
        else if (tier === 0 && bn.includes(ql)) b[2].push(x.f);
        else if (tier === 1 && (stem === ql || bn === ql || bn.startsWith(ql))) b[3].push(x.f);
        else if (tier === 1 && bn.includes(ql)) b[4].push(x.f);
        else if (tier === 2 && (stem === ql || bn === ql || bn.startsWith(ql))) b[5].push(x.f);
        else if (tier === 2 && bn.includes(ql)) b[6].push(x.f);
        else if (tier === 0 && blob.includes(ql)) b[7].push(x.f);
        else if (tier === 1 && blob.includes(ql)) b[8].push(x.f);
        else if (tier === 2 && blob.includes(ql)) b[9].push(x.f);
      }
      list = [];
      for (let k = 0; k < 10 && list.length < 12; k++) {
        for (let j = 0; j < b[k].length && list.length < 12; j++) list.push(b[k][j]);
      }
    }
    // Rows that arrive while the reader has already moved the pick must not pull it back to the top
    const picked = keepPick ? searchResults.querySelector(".sr-item.is-pick") : null;
    const was = picked ? { path: picked.dataset.openPath, line: picked.dataset.openLine || "", i: Array.from(searchResults.querySelectorAll(".sr-item")).indexOf(picked) } : null;
    const row = (attrs, inner) => `<button class="sr-item${attrs.i === 0 ? " is-pick" : ""}" id="sr-${attrs.i}" role="option" aria-selected="${attrs.i === 0}" data-open-path="${esc(attrs.path)}"${attrs.line ? ` data-open-line="${attrs.line}"` : ""}>${inner}</button>`;
    const rows = list.map((f, i) => row({ i, path: f.path }, `<span class="sr-path">${markMatch(f.path, ql)}</span><span class="sr-lines">${f.lines} 行</span><span class="sr-role">${markMatch((META[f.path] || {}).role || "", ql)}</span>`)).join("")
      + hits.map((h, i) => row({ i: list.length + i, path: h.path, line: h.ln }, `<span class="sr-path">${markMatch(h.path, ql)}:L${h.ln}</span><span class="sr-role sr-code">${markMatch(h.text, ql)}</span>`)).join("");
    searchResults.innerHTML = rows
      ? rows + `<div class="search-hint"><span>↑↓ 选择 · 回车打开 · 点击直接抽出</span><span>${list.length} / ${INDEX.files.length} 文件${hits.length ? ` · ${hits.length} 行命中` : ""}${searchScanning ? " · 正在检索代码行…" : ""}</span></div>`
      : searchScanning ? `<div class="sr-empty">正在检索代码行 “${esc(q)}”…</div>` : `<div class="sr-empty">未找到匹配 “${esc(q)}”</div>`;
    const all = searchResults.querySelectorAll(".sr-item");
    if (all.length) pickRow((was && (Array.from(all).find(r => r.dataset.openPath === was.path && (r.dataset.openLine || "") === was.line) || all[Math.min(was.i, all.length - 1)])) || all[0]);
    else searchInput.removeAttribute("aria-activedescendant");
  }
  // ↑/↓ move the pick while the box keeps focus; the picked row stays in sight
  function pickRow(row) {
    searchResults.querySelectorAll(".sr-item.is-pick").forEach(e => { e.classList.remove("is-pick"); e.setAttribute("aria-selected", "false"); });
    if (!row) return;
    row.classList.add("is-pick"); row.setAttribute("aria-selected", "true");
    searchInput.setAttribute("aria-activedescendant", row.id);
    const r = row.getBoundingClientRect(), box = searchResults.getBoundingClientRect();
    // The last row takes the hint line below it along into view
    if (row.matches(".sr-item:last-of-type")) searchResults.scrollTop = searchResults.scrollHeight;
    else if (r.top < box.top) searchResults.scrollTop += r.top - box.top - 6;
    else if (r.bottom > box.bottom) searchResults.scrollTop += r.bottom - box.bottom + 6;
  }
  function openSearch() {
    stopTour(); closeMods(); closeTreeOverlay(); cancelRestore(); state.searchOpen = true;
    state.searchReturn = document.activeElement;
    searchLayer.classList.add("open");
    searchInput.value = ""; renderSearch("");
    setTimeout(() => searchInput.focus(), 30);
  }
  function closeSearch() {
    if (!state.searchOpen) return;
    scanSeq++;
    state.searchOpen = false; searchLayer.classList.remove("open");
    // Hand focus back to where it was before the search opened; with the inspector open it must land inside it
    const back = state.searchReturn; state.searchReturn = null;
    const usable = back && back.isConnected && back.tabIndex >= 0 && back.getClientRects().length > 0 && (!state.modal || modal.contains(back));
    if (usable) { try { back.focus({ preventScroll: true }); } catch (_) {} return; }
    if (state.modal && !modal.contains(document.activeElement)) { try { $("btnClose").focus({ preventScroll: true }); } catch (_) {} }
  }
  // A line hit opens its file on that line; anything else opens the file
  function searchPick(el) {
    closeSearch();
    const n = el.dataset.openLine ? Number(el.dataset.openLine) : 0;
    openFile(el.dataset.openPath, n ? [n, n] : null);
    refocusInspector();
  }
  function refocusInspector() { if (state.modal && !modal.contains(document.activeElement)) { try { $("btnClose").focus({ preventScroll: true }); } catch (_) {} } }
  $("btnSearch").onclick = openSearch;
  searchInput.addEventListener("input", () => renderSearch(searchInput.value));
  searchInput.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const all = Array.from(searchResults.querySelectorAll(".sr-item"));
      const i = all.findIndex(r => r.classList.contains("is-pick"));
      pickRow(all[Math.max(0, Math.min(all.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]);
    } else if (e.key === "Enter") {
      const row = searchResults.querySelector(".sr-item.is-pick") || searchResults.querySelector("[data-open-path]");
      if (row) searchPick(row);
    }
  });
  searchResults.addEventListener("click", e => {
    const b = e.target.closest("[data-open-path]"); if (!b) return;
    searchPick(b);
  });
  // Tab stays inside the overlay: past the last result it wraps to the box, and back
  searchLayer.addEventListener("keydown", e => {
    if (e.key !== "Tab") return;
    const last = Array.from(searchResults.querySelectorAll("[data-open-path]")).pop() || searchInput;
    if (e.shiftKey && document.activeElement === searchInput) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); searchInput.focus(); }
  });
  searchLayer.addEventListener("click", e => { if (e.target === searchLayer) closeSearch(); });

  // ── Visited files ──
  let seen = new Set();
  try { seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]")); } catch (_) {}
  function markSeen(path) {
    if (seen.has(path)) return;
    seen.add(path);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(seen))); } catch (_) {}
    syncSeen();
  }
  // Every row and card of a file that has been opened before carries a small dot, and says so
  function markRowSeen(row) {
    const on = seen.has(row.dataset.file);
    row.classList.toggle("is-seen", on);
    if (on) row.setAttribute("aria-label", row.dataset.file + "，已看过"); else row.removeAttribute("aria-label");
  }
  function syncSeen() {
    treeBody.querySelectorAll(".tree-row[data-file]").forEach(markRowSeen);
    state.cards.forEach(card => {
      const on = card.dataset.kind !== "dir" && seen.has(card.dataset.path);
      card.classList.toggle("is-seen", on);
      card.setAttribute("aria-label", card.dataset.path + (on ? "，已看过" : ""));
    });
  }

  // ── Address bar: deep links + last place ──
  // #path opens a file; #path:L10 or #path:L10-20 highlights a range on top
  function hashTarget() {
    const m = /^#([^#:]+)(?::L(\d+)(?:-(\d+))?)?$/.exec(location.hash);
    if (!m) return null;
    let path = m[1];
    try { path = decodeURIComponent(path); } catch (_) {}
    if (!FILES[path]) return null;
    const a = m[2] == null ? null : Math.max(1, parseInt(m[2], 10));
    return { path, range: a == null ? null : [a, m[3] == null ? a : Math.max(a, parseInt(m[3], 10))] };
  }
  const rangeKey = r => r ? r[0] + "-" + r[1] : "";
  // The address always names what the inspector shows; replaceState keeps every click out of the history list
  function syncHash() {
    const m = state.modal, want = m && m.file ? "#" + encodeURI(m.file) + (m.range ? ":L" + m.range[0] + (m.range[1] !== m.range[0] ? "-" + m.range[1] : "") : "") : "";
    if (location.hash === want) return;
    try { history.replaceState(null, "", want || location.pathname + location.search); }
    catch (_) { if (want) location.replace(want); else if (location.hash) location.hash = ""; }   // browsers that refuse replaceState on file://
  }
  function saveLast() {
    const cur = state.entries[state.focusIdx];
    try { localStorage.setItem(LAST_KEY, JSON.stringify({ cwd: state.cwd, focus: cur ? cur.path : "", open: state.modal ? state.modal.file : "" })); } catch (_) {}
  }
  // Only a record with the expected shape is trusted: a broken one must never keep the page from starting
  function loadLast() {
    try {
      const d = JSON.parse(localStorage.getItem(LAST_KEY) || "null");
      return d && typeof d.cwd === "string" && typeof d.focus === "string" && typeof d.open === "string" ? d : null;
    } catch (_) { return null; }
  }
  function cancelRestore() { clearTimeout(state.restoreTimer); state.restoreTimer = null; }
  // Any input before the remembered file has risen means the reader is already ahead of it
  window.addEventListener("pointerdown", cancelRestore, true);
  window.addEventListener("keydown", cancelRestore, true);
  window.addEventListener("hashchange", () => {
    cancelRestore();
    const t = hashTarget();
    if (location.hash && !t) { toast(`地址里的文件不在仓库里：${location.hash.slice(1)}`); syncHash(); return; }
    if (!t) { if (state.modal) closeFile(); return; }                 // no file named any more: back to the drawer
    const m = state.modal;
    if (m && m.file === t.path && rangeKey(m.range) === rangeKey(t.range)) return;
    openFile(t.path, t.range);
  });
  // With the docked tree beside the inspector (≥ 1600px) the dimmed drawer sits above the backdrop and takes over its click
  stage.addEventListener("click", e => { if (state.modal && e.target === stage) closeFile(); });

  // ── Keyboard ──
  document.addEventListener("keydown", e => {
    const tag = ((document.activeElement && document.activeElement.tagName) || "").toLowerCase();
    const isInput = tag === "input" || tag === "textarea";
    if (e.key === "Escape") {
      if (state.searchOpen) { closeSearch(); return; }
      if (state.modsOpen) { closeMods(); return; }
      if (jargonPop.classList.contains("show")) { hideJargonPop(); return; }
      if (state.treeOverlay) { closeTreeOverlay(); return; }
      if (state.modal) { closeFile(); return; }
      $("railNote").classList.remove("show");
      return;
    }
    if (e.key === "Tab" && state.modal && !state.searchOpen) {
      const inClosedDetails = el => {
        for (let d = el.parentElement && el.parentElement.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) {
          if (!d.open && !(el.tagName === "SUMMARY" && el.parentElement === d)) return true;
        }
        return false;
      };
      const tabbable = root => Array.from(root.querySelectorAll("button, a[href], input, select, textarea, summary, [tabindex]"))
        .filter(el => !el.disabled && el.tabIndex >= 0 && !inClosedDetails(el) && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
      const treeTab = modal.getAttribute("aria-modal") === "false" ? tabbable(treePanel) : [];
      const modalTab = tabbable(modal);
      const popTab = jargonPop.classList.contains("show") ? tabbable(jargonPop) : [];
      const list = [...treeTab, ...modalTab, ...popTab];
      if (list.length) {
        const idx = list.indexOf(document.activeElement);
        const move = el => { try { el.focus(); } catch (_) {} };
        const nTree = treeTab.length, nModal = modalTab.length;
        if (idx === -1) { e.preventDefault(); move(e.shiftKey ? list[list.length - 1] : list[0]); }
        else if (e.shiftKey && idx === 0) { e.preventDefault(); move(list[list.length - 1]); }
        else if (!e.shiftKey && idx === list.length - 1) { e.preventDefault(); move(list[0]); }
        else if (nTree && nModal && !e.shiftKey && idx === nTree - 1) { e.preventDefault(); move(modalTab[0]); }
        else if (nTree && nModal && e.shiftKey && idx === nTree) { e.preventDefault(); move(treeTab[nTree - 1]); }
      }
      return;
    }
    if (isInput) return;
    if (e.key === "/") { e.preventDefault(); if (state.searchOpen) closeSearch(); else openSearch(); return; }
    if (state.modal) {
      if (modal.getAttribute("aria-modal") === "false") {
        const tr = document.activeElement && document.activeElement.closest ? document.activeElement.closest("#treeBody .tree-row") : null;
        if (tr) { treeKey(e, tr); return; }
      }
      const hs = HOTSPOTS[state.modal.file] || [];
      if (hs.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        selectHotspot(state.modal.hotspot + (e.key === "ArrowDown" ? 1 : -1));
      }
      return;
    }
    const treeRow = document.activeElement && document.activeElement.closest ? document.activeElement.closest("#treeBody .tree-row") : null;
    // Backspace stays global ("返回上级") even while the keyboard is inside the tree
    if (treeRow && e.key !== "Backspace") { treeKey(e, treeRow); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); stopTour(); setFocus(state.focusIdx + 1); }
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); stopTour(); setFocus(state.focusIdx - 1); }
    else if (e.key === "Enter" || e.key === " ") {
      // Enter/Space open the *focused* card (never a stale event target); native controls keep their own behavior.
      const ae = document.activeElement; const atag = ae ? ae.tagName : "";
      if (atag === "BUTTON" || atag === "A" || atag === "SUMMARY" || atag === "DETAILS") return;
      const cur = state.entries[state.focusIdx]; if (!cur) return;
      e.preventDefault(); stopTour(); $("railNote").classList.remove("show"); openEntry(cur);
    } else if (e.key === "Backspace") {
      if (state.cwd) { e.preventDefault(); stopTour(); $("railNote").classList.remove("show"); navigateTo(parentOf(state.cwd)); }
    }
  });

  // ── Init ──
  function init() {
    $("navRepo").textContent = DATA.repoName || INDEX.repo_name || "codebase";
    document.title = `${DATA.repoName || "Codebase"} · 3D 立体档案导览台`;
    $("pageTitle").textContent = document.title;
    initTheme();
    renderRail();
    // The tooltip quotes this repo's own step count; a repo without a main line gets no tour button
    if (ARCH.length) stopTour(); else { $("btnTour").hidden = true; $("railSteps").hidden = true; }
    renderMods();
    if (!MODS.length) $("btnMods").hidden = true;
    if (!ARCH.length && !MODS.length) { $("rail").hidden = true; document.body.classList.add("no-rail"); }
    // A link in the address bar wins; otherwise the tour picks up in the drawer it was left last time
    const link = hashTarget(), last = link ? null : loadLast();
    const place = link ? { cwd: dirOf(link.path), focus: link.path } : (last && dirExists(last.cwd) ? last : null);
    if (place) {
      state.cwd = place.cwd;
      state.focusIdx = Math.max(0, listDir(place.cwd).findIndex(e => e.path === place.focus));
    }
    applyTreeMode();
    renderDrawer({ enter: true });
    applyWrap();
    // The drawer lands first (staggered entry), then the file rises over it; a reader who already moved on is left alone
    const again = link ? link.path : (last && FILES[last.open] ? last.open : null);
    const home = state.cwd;
    if (again) state.restoreTimer = setTimeout(() => { state.restoreTimer = null; if (!state.modal && state.cwd === home) openFile(again, link ? link.range : null); }, 650);
  }
  init();
})();
