/**
 * DSH 原生定制化 Harness 设计系统（浅色默认 + 深色切换）。
 * 注释标注对应的 DSH --dsw-alias-* 语义映射，未来迁入 src/client/ 时可直接替换变量名。
 */
export const V2_CSS = `
:root, [data-theme="light"] {
  /* --dsw-alias-bg-sidebar / --dsw-alias-bg-canvas / --dsw-alias-bg-surface */
  --bg-sidebar: #f6f6f3;
  --bg-canvas: #ffffff;
  --bg-surface: #fafaf7;
  --bg-surface-hover: #f2f2ed;
  --bg-topbar: #ffffff;
  --bg-chip: #f1f1ec;
  --bg-input: #ffffff;
  --bg-mark: #fde68a;
  --ink-mark: #1f2937;

  /* --dsw-alias-text-primary / secondary / tertiary */
  --ink-primary: #141517;
  --ink-secondary: #4c5260;
  --ink-tertiary: #6e7585;

  /* --dsw-alias-border-subtle / strong */
  --line-subtle: rgba(20, 21, 23, 0.09);
  --line-strong: rgba(20, 21, 23, 0.16);
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.04);
  --shadow-drawer: -12px 0 36px rgba(15, 23, 42, 0.10);

  /* Semantic tokens — calibrated for >= 4.5:1 contrast on light surfaces */
  --accent: #18181b;
  --accent-ink: #ffffff;
  --accent-soft: #eef0f3;

  --danger: #b42318;
  --danger-bg: #fef3f2;
  --danger-deep: #fecdca;
  --danger-line: rgba(180, 35, 24, 0.24);
  --danger-bar: #d92d20;

  --warn: #9a4a06;
  --warn-bg: #fff8eb;
  --warn-line: rgba(154, 74, 6, 0.26);
  --warn-bar: #d97706;

  --good: #0f6841;
  --good-bg: #ecfdf3;
  --good-line: rgba(15, 104, 65, 0.24);
  --good-bar: #168050;

  --info: #1d4ed8;
  --info-bg: #eff6ff;
  --info-line: rgba(29, 78, 216, 0.22);

  --focus: #1d4ed8;
  --stripe: repeating-linear-gradient(
    -45deg,
    #344054,
    #344054 4px,
    #526077 4px,
    #526077 8px
  );
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
  --font-mono: ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace;
}

[data-theme="dark"] {
  --bg-sidebar: #0e1013;
  --bg-canvas: #13161b;
  --bg-surface: #1a1e25;
  --bg-surface-hover: #222731;
  --bg-topbar: #13161b;
  --bg-chip: #232833;
  --bg-input: #0f1217;
  --bg-mark: #784f07;
  --ink-mark: #fef3c7;

  --ink-primary: #eef0f4;
  --ink-secondary: #b0b8c6;
  --ink-tertiary: #848ea0;

  --line-subtle: rgba(255, 255, 255, 0.09);
  --line-strong: rgba(255, 255, 255, 0.18);
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.3);
  --shadow-drawer: -12px 0 40px rgba(0, 0, 0, 0.45);

  --accent: #f3f4f6;
  --accent-ink: #111318;
  --accent-soft: #252b36;

  --danger: #f98076;
  --danger-bg: rgba(217, 45, 32, 0.14);
  --danger-deep: rgba(217, 45, 32, 0.30);
  --danger-line: rgba(249, 128, 118, 0.35);
  --danger-bar: #ef4444;

  --warn: #fbbf55;
  --warn-bg: rgba(217, 119, 6, 0.14);
  --warn-line: rgba(251, 191, 85, 0.34);
  --warn-bar: #f59e0b;

  --good: #62d89d;
  --good-bg: rgba(22, 128, 80, 0.16);
  --good-line: rgba(98, 216, 157, 0.34);
  --good-bar: #22c55e;

  --info: #85b6ff;
  --info-bg: rgba(29, 78, 216, 0.18);
  --info-line: rgba(133, 182, 255, 0.32);

  --focus: #85b6ff;
  --stripe: repeating-linear-gradient(
    -45deg,
    #475467,
    #475467 4px,
    #667085 4px,
    #667085 8px
  );
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg-canvas);
  color: var(--ink-primary);
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  overflow-x: clip;
}
html[data-theme="dark"] { color-scheme: dark; }
html[data-theme="light"] { color-scheme: light; }

button, input, textarea, select { font: inherit; color: inherit; }
button { cursor: pointer; background: none; border: none; padding: 0; }
button:disabled { cursor: not-allowed; opacity: 0.46; }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; border-radius: 6px; }
h1, h2, h3, h4, p, ul, ol, figure { margin: 0; }
ul, ol { padding-left: 18px; }
.num { font-variant-numeric: tabular-nums; }
.mono { font-family: var(--font-mono); font-size: 12px; }
.sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
}

/* ===== 3-Column DSH AppFrame ===== */
.app-frame {
  display: flex;
  min-height: 100vh;
  width: 100%;
  background: var(--bg-canvas);
}

/* Left Sidebar */
.sidebar {
  width: 236px;
  flex: 0 0 236px;
  background: var(--bg-sidebar);
  border-right: 1px solid var(--line-subtle);
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
  padding: 16px 12px;
  z-index: 20;
}
.brand-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 16px;
}
.brand-mark {
  width: 28px; height: 28px;
  flex: 0 0 28px;
  border-radius: 8px;
  background: var(--accent);
  color: var(--accent-ink);
  display: grid;
  place-items: center;
}
.brand-title {
  font-size: 15px;
  font-weight: 680;
  letter-spacing: -0.015em;
  line-height: 1.2;
}
.brand-sub {
  font-size: 11px;
  color: var(--ink-tertiary);
  line-height: 1.2;
  margin-top: 2px;
}

.nav-primary { display: flex; flex-direction: column; gap: 3px; }
.nav-btn {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 36px;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink-secondary);
  text-align: left;
  transition: background 0.14s ease, color 0.14s ease;
}
.nav-btn:hover { background: var(--bg-surface-hover); color: var(--ink-primary); }
.nav-btn[aria-current="page"] {
  background: var(--bg-canvas);
  color: var(--ink-primary);
  font-weight: 620;
  box-shadow: var(--shadow-sm);
  border: 1px solid var(--line-subtle);
}
.nav-btn svg { width: 16px; height: 16px; flex: 0 0 16px; opacity: 0.85; }
.nav-badge {
  margin-left: auto;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--danger-bg);
  color: var(--danger);
}

.sidebar-section-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-tertiary);
  padding: 18px 10px 6px;
  letter-spacing: 0.02em;
}
.history-list { display: flex; flex-direction: column; gap: 2px; }
.history-btn {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-radius: 7px;
  font-size: 12.5px;
  color: var(--ink-secondary);
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.history-btn:hover { background: var(--bg-surface-hover); color: var(--ink-primary); }
.history-btn-text { overflow: hidden; text-overflow: ellipsis; }

.sidebar-footer {
  margin-top: auto;
  padding-top: 14px;
  border-top: 1px solid var(--line-subtle);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dot {
  width: 7px; height: 7px;
  border-radius: 999px;
  flex: 0 0 7px;
  margin-left: auto;
}
.dot.good { background: var(--good-bar); }
.dot.warn { background: var(--warn-bar); }
.dot.muted { background: var(--ink-tertiary); opacity: 0.55; }
.status-label-right {
  margin-left: auto;
  font-size: 11px;
  color: var(--ink-tertiary);
}

/* Main Column */
.main-col {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--bg-canvas);
}

/* Sticky Topbar — exact opaque 56px height, content clears naturally in normal flow */
.topbar {
  position: sticky;
  top: 0;
  z-index: 15;
  height: 56px;
  flex: 0 0 56px;
  background: var(--bg-topbar);
  border-bottom: 1px solid var(--line-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 24px;
}
.topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  overflow: hidden;
}
.topbar-title {
  font-size: 13.5px;
  font-weight: 650;
  white-space: nowrap;
}
.topbar-sep { color: var(--line-strong); user-select: none; }
.topbar-meta {
  font-size: 12px;
  color: var(--ink-tertiary);
  white-space: nowrap;
}
.demo-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--bg-chip);
  color: var(--ink-secondary);
  border: 1px solid var(--line-subtle);
  white-space: nowrap;
}
.source-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 560;
  border: 1px solid var(--line-subtle);
  background: var(--bg-surface);
  color: var(--ink-secondary);
  white-space: nowrap;
}
.source-pill:hover { border-color: var(--line-strong); color: var(--ink-primary); }
.source-pill.warn {
  background: var(--warn-bg);
  border-color: var(--warn-line);
  color: var(--warn);
}
.source-pill .p-dot { width: 6px; height: 6px; border-radius: 99px; background: var(--good-bar); }
.source-pill.warn .p-dot { background: var(--warn-bar); }
.source-pill.empty .p-dot { background: var(--ink-tertiary); }

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.segmented {
  display: inline-flex;
  background: var(--bg-sidebar);
  border: 1px solid var(--line-subtle);
  border-radius: 8px;
  padding: 2px;
  gap: 1px;
}
.seg-btn {
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 550;
  color: var(--ink-secondary);
  white-space: nowrap;
}
.seg-btn:hover { color: var(--ink-primary); }
.seg-btn[aria-pressed="true"] {
  background: var(--bg-canvas);
  color: var(--ink-primary);
  box-shadow: var(--shadow-sm);
  font-weight: 620;
}

/* Main Content Stage */
.stage {
  flex: 1 1 auto;
  width: 100%;
  max-width: 1020px;
  margin: 0 auto;
  padding: 28px 28px 40px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.app-frame.has-drawer .topbar {
  padding: 0 18px;
}
.app-frame.has-drawer .topbar-meta,
.app-frame.has-drawer .topbar-sep,
.app-frame.has-drawer .demo-pill {
  display: none;
}

.notice-bar {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid var(--warn-line);
  background: var(--warn-bg);
  color: var(--warn);
  font-size: 12.5px;
  line-height: 1.5;
}
.notice-bar svg { width: 16px; height: 16px; flex: 0 0 16px; margin-top: 2px; }
.notice-bar strong { font-weight: 650; }
.recon-head svg { width: 16px; height: 16px; flex: 0 0 16px; }
.preset-pill svg { width: 14px; height: 14px; flex: 0 0 14px; }
.btn svg { width: 14px; height: 14px; flex: 0 0 14px; }
.brand-mark svg { width: 16px; height: 16px; }
.empty-icon svg { width: 24px; height: 24px; }
.toast-bar {
  position: fixed;
  right: 20px;
  bottom: 18px;
  left: auto;
  transform: none;
  z-index: 60;
  padding: 8px 14px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 12px;
  font-weight: 550;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.22);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.16s ease;
}
.toast-bar.visible { opacity: 1; }

/* Buttons & Badges */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 580;
  border: 1px solid var(--line-strong);
  background: var(--bg-canvas);
  color: var(--ink-primary);
  white-space: nowrap;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.btn:hover:not(:disabled) { background: var(--bg-surface-hover); }
.btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}
.btn-primary:hover:not(:disabled) { opacity: 0.9; background: var(--accent); }
.btn-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--ink-secondary);
  padding: 0 8px;
}
.btn-ghost:hover:not(:disabled) { background: var(--bg-surface-hover); color: var(--ink-primary); }
.btn-sm { min-height: 27px; padding: 0 9px; font-size: 12px; border-radius: 6px; }
.btn-chip {
  min-height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 550;
  background: var(--bg-chip);
  color: var(--ink-secondary);
  border: 1px solid var(--line-subtle);
  white-space: nowrap;
}
.btn-chip:hover:not(:disabled) { color: var(--ink-primary); border-color: var(--line-strong); background: var(--bg-surface-hover); }

.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 620;
  border: 1px solid transparent;
  white-space: nowrap;
}
.badge.danger { background: var(--danger-bg); color: var(--danger); border-color: var(--danger-line); }
.badge.warn { background: var(--warn-bg); color: var(--warn); border-color: var(--warn-line); }
.badge.good { background: var(--good-bg); color: var(--good); border-color: var(--good-line); }
.badge.info { background: var(--info-bg); color: var(--info); border-color: var(--info-line); }
.badge.neutral { background: var(--bg-chip); color: var(--ink-secondary); border-color: var(--line-subtle); }

/* Evidence Chip */
.ev-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 24px;
  max-width: 100%;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11.5px;
  background: var(--bg-surface);
  color: var(--ink-secondary);
  border: 1px solid var(--line-subtle);
  transition: border-color 0.14s ease, color 0.14s ease, background 0.14s ease;
}
.ev-chip:hover { border-color: var(--info-line); color: var(--info); background: var(--info-bg); }
.ev-chip svg { width: 12px; height: 12px; flex: 0 0 12px; }
.ev-chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* Brief Header */
.brief-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.brief-eyebrow {
  font-size: 12px;
  color: var(--ink-tertiary);
  font-weight: 560;
  margin-bottom: 4px;
}
.brief-title {
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.25;
}
.brief-sub {
  margin-top: 6px;
  font-size: 13.5px;
  color: var(--ink-secondary);
  max-width: 680px;
}

/* Priority Alerts Band — 3 equal columns */
.alert-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.alert-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--line-subtle);
  background: var(--bg-surface);
  border-top: 3px solid var(--line-strong);
  min-width: 0;
}
.alert-card.critical { border-top-color: var(--danger-bar); }
.alert-card.warning { border-top-color: var(--warn-bar); }
.alert-eyebrow {
  font-size: 11px;
  font-weight: 650;
  color: var(--ink-tertiary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.alert-card.critical .alert-eyebrow { color: var(--danger); }
.alert-card.warning .alert-eyebrow { color: var(--warn); }
.alert-title {
  font-size: 15px;
  font-weight: 680;
  line-height: 1.38;
  letter-spacing: -0.015em;
}
.alert-summary {
  font-size: 12.5px;
  color: var(--ink-secondary);
  line-height: 1.55;
}
.alert-tags { display: flex; flex-wrap: wrap; gap: 5px; }
.alert-actions {
  margin-top: auto;
  padding-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.alert-rule {
  font-size: 11px;
  color: var(--ink-tertiary);
  border-top: 1px dashed var(--line-subtle);
  padding-top: 7px;
}

/* Lightweight Quick-Jump Strip */
.jump-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.jump-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 560;
  background: var(--bg-surface);
  border: 1px solid var(--line-subtle);
  color: var(--ink-secondary);
  white-space: nowrap;
  transition: border-color 0.14s ease, color 0.14s ease, background 0.14s ease;
}
.jump-pill:hover {
  border-color: var(--line-strong);
  color: var(--ink-primary);
  background: var(--bg-surface-hover);
}
.jump-pill .jp-num { font-size: 11px; font-weight: 700; color: var(--ink-tertiary); }
.jump-pill.danger .jp-meta { color: var(--danger); font-weight: 630; }
.jump-pill.warn .jp-meta { color: var(--warn); font-weight: 630; }
.jump-pill.good .jp-meta { color: var(--good); font-weight: 630; }

/* Section Frame */
.section {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 24px;
  border-top: 1px solid var(--line-subtle);
  scroll-margin-top: 72px;
}
.section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.section-num {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--ink-tertiary);
  letter-spacing: 0.04em;
  display: flex;
  align-items: center;
  gap: 8px;
}
.section-hero-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 4px;
  flex-wrap: wrap;
}
.hero-number {
  font-size: 34px;
  font-weight: 720;
  letter-spacing: -0.035em;
  line-height: 1.15;
}
.hero-number.danger { color: var(--danger); }
.hero-number.good { color: var(--good); }
.hero-number.warn { color: var(--warn); }
.section-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* M1 Figures & Coverage Bar */
.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.kpi-cell {
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--line-subtle);
  background: var(--bg-surface);
}
.kpi-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ink-secondary);
  gap: 6px;
}
.kpi-value {
  margin-top: 5px;
  font-size: 19px;
  font-weight: 680;
  letter-spacing: -0.02em;
}
.coverage-bar-wrap { display: flex; flex-direction: column; gap: 6px; }
.coverage-bar {
  height: 12px;
  border-radius: 999px;
  background: var(--bg-chip);
  border: 1px solid var(--line-subtle);
  display: flex;
  overflow: hidden;
  padding: 1px;
  gap: 2px;
}
.seg-signed { background: var(--accent); border-radius: 999px 2px 2px 999px; height: 100%; }
.seg-high { background: var(--stripe); border-radius: 2px; height: 100%; }
.seg-gap {
  background: var(--danger-bg);
  border: 1px dashed var(--danger);
  border-radius: 2px 999px 999px 2px;
  height: 100%;
}
.coverage-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 11.5px;
  color: var(--ink-secondary);
}
.leg-item { display: inline-flex; align-items: center; gap: 6px; }
.leg-swatch { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.leg-swatch.signed { background: var(--accent); }
.leg-swatch.high { background: var(--stripe); }
.leg-swatch.gap { background: var(--danger-bg); border: 1px dashed var(--danger); }

.panel {
  border: 1px solid var(--line-subtle);
  border-radius: 12px;
  background: var(--bg-surface);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.panel-title { font-size: 13.5px; font-weight: 660; }
.panel-sub { font-size: 11.5px; color: var(--ink-tertiary); }

.gap-table { display: flex; flex-direction: column; gap: 8px; }
.gap-row {
  display: grid;
  grid-template-columns: minmax(170px, 1.3fr) 115px minmax(110px, 0.9fr) minmax(180px, 1.6fr) auto;
  align-items: center;
  gap: 12px;
  padding: 11px 12px;
  border-radius: 9px;
  background: var(--bg-canvas);
  border: 1px solid var(--line-subtle);
}
.gap-row.danger-row { border-left: 3px solid var(--danger-bar); }
.gap-name { font-size: 13.5px; font-weight: 640; }
.gap-meta { font-size: 11.5px; color: var(--ink-tertiary); margin-top: 2px; }
.gap-amount { font-size: 14px; font-weight: 670; text-align: right; }
.gap-delta { font-size: 11px; text-align: right; margin-top: 2px; color: var(--danger); }
.gap-missing { font-size: 12px; color: var(--ink-secondary); line-height: 1.45; }

.two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.wow-item {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
  border-top: 1px solid var(--line-subtle);
}
.wow-item:first-of-type { border-top: none; padding-top: 0; }
.wow-left { min-width: 0; }
.wow-title { font-size: 13px; font-weight: 620; }
.wow-reason { font-size: 12px; color: var(--ink-secondary); margin-top: 2px; }
.wow-delta { font-size: 13px; font-weight: 660; white-space: nowrap; text-align: right; }
.wow-delta.up { color: var(--warn); }
.wow-delta.down { color: var(--danger); }

.recon-card {
  border: 1px solid var(--warn-line);
  background: var(--warn-bg);
  border-radius: 11px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.recon-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--warn); font-size: 13px; font-weight: 660; }
.recon-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.recon-box {
  background: var(--bg-canvas);
  border: 1px solid var(--line-subtle);
  border-radius: 8px;
  padding: 10px 12px;
}
.recon-box .label { font-size: 11.5px; color: var(--ink-secondary); }
.recon-box .val { font-size: 18px; font-weight: 700; margin-top: 2px; color: var(--ink-primary); }
.recon-box .sub { font-size: 11px; color: var(--ink-tertiary); margin-top: 2px; }
.recon-note { font-size: 12px; color: var(--ink-secondary); line-height: 1.5; }

/* M2 Risk Cards */
.deal-list { display: flex; flex-direction: column; gap: 10px; }
.deal-card {
  border: 1px solid var(--line-subtle);
  border-radius: 11px;
  background: var(--bg-surface);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.deal-card.danger { border-left: 3px solid var(--danger-bar); }
.deal-card.watch { border-left: 3px solid var(--warn-bar); }
.deal-card.unverified { border-left: 3px solid var(--ink-tertiary); }
.deal-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.deal-id-block { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.deal-name { font-size: 14.5px; font-weight: 670; }
.deal-meta { font-size: 12px; color: var(--ink-secondary); }
.risk-item-list { display: flex; flex-direction: column; gap: 7px; }
.risk-row {
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--bg-canvas);
  border: 1px solid var(--line-subtle);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.risk-row-head { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 12.5px; }
.risk-detail { font-size: 12.5px; color: var(--ink-secondary); }
.risk-quote {
  font-size: 12px;
  color: var(--ink-primary);
  padding: 5px 9px;
  border-left: 2px solid var(--line-strong);
  background: var(--bg-surface);
  border-radius: 0 5px 5px 0;
}
.ev-chips-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }

/* M5 Quote Ledger & Sandbox */
.ruler-card {
  border: 1px solid var(--line-subtle);
  border-radius: 11px;
  background: var(--bg-surface);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ruler-wrap { position: relative; padding: 62px 0 30px; }
.ruler-track {
  position: relative;
  height: 10px;
  border-radius: 999px;
  /* -10%..0% deep danger (0..25%), 0%..floor soft danger, floor..target warn, target..30% good */
  background: linear-gradient(
    90deg,
    var(--danger-deep) 0%,
    var(--danger-deep) var(--ruler-zero-pct, 25%),
    var(--danger-bg) var(--ruler-zero-pct, 25%),
    var(--danger-bg) var(--ruler-floor-pct, 55%),
    var(--warn-bg) var(--ruler-floor-pct, 55%),
    var(--warn-bg) var(--ruler-target-pct, 70%),
    var(--good-bg) var(--ruler-target-pct, 70%),
    var(--good-bg) 100%
  );
  border: 1px solid var(--line-subtle);
}
.ruler-tick {
  position: absolute;
  top: -6px;
  bottom: -6px;
  width: 2px;
  transform: translateX(-50%);
}
.ruler-tick.breakeven { background: var(--ink-secondary); opacity: 0.72; }
.ruler-tick.floor { background: var(--danger-bar); }
.ruler-tick.target { background: var(--good-bar); }
.ruler-tick-label {
  position: absolute;
  bottom: -24px;
  transform: translateX(-50%);
  font-size: 11px;
  color: var(--ink-tertiary);
  white-space: nowrap;
}
.ruler-marker {
  position: absolute;
  top: -4px;
  width: 16px; height: 16px;
  border-radius: 999px;
  transform: translateX(-50%);
  border: 2px solid var(--bg-canvas);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  z-index: 2;
}
.ruler-marker::before {
  content: '';
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  width: 1.5px;
  pointer-events: none;
}
.ruler-marker.base { background: var(--danger-bar); }
.ruler-marker.base::before { bottom: 100%; height: 12px; background: var(--danger-bar); opacity: 0.65; }
.ruler-marker.sim { background: var(--info); top: -6px; width: 20px; height: 20px; z-index: 3; }
.ruler-marker.sim::before { bottom: 100%; height: 34px; background: var(--info); opacity: 0.65; }
.ruler-marker-label {
  position: absolute;
  transform: translateX(-50%);
  font-size: 11px;
  font-weight: 660;
  white-space: nowrap;
  padding: 1px 7px;
  border-radius: 5px;
  line-height: 1.45;
  z-index: 4;
}
.ruler-marker-label.align-left { transform: translateX(0); }
.ruler-marker-label.align-right { transform: translateX(-100%); }
.ruler-marker-label.base { top: -32px; background: var(--danger-bg); color: var(--danger); border: 1px solid var(--danger-line); }
.ruler-marker-label.sim { top: -58px; background: var(--info-bg); color: var(--info); border: 1px solid var(--info-line); }
.ruler-scale-ends {
  display: flex;
  justify-content: space-between;
  font-size: 10.5px;
  color: var(--ink-tertiary);
  margin-top: 2px;
}

.price-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.price-box {
  padding: 11px 13px;
  border-radius: 9px;
  border: 1px solid var(--line-subtle);
  background: var(--bg-canvas);
}
.price-box .lbl { font-size: 11.5px; color: var(--ink-tertiary); }
.price-box .val { font-size: 17px; font-weight: 680; margin-top: 3px; }
.price-box .sub { font-size: 11.5px; color: var(--ink-secondary); margin-top: 2px; }

.cost-bar { display: flex; height: 10px; border-radius: 999px; overflow: hidden; gap: 2px; }
.cost-seg-direct { background: #334155; }
.cost-seg-labor { background: #2563eb; }
.cost-seg-warranty { background: #d97706; }
.cost-seg-fund { background: #0f766e; }
.kv-table { display: flex; flex-direction: column; }
.kv-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 7px 0;
  border-top: 1px solid var(--line-subtle);
  font-size: 12.5px;
}
.kv-row:first-child { border-top: none; }
.kv-row .k { color: var(--ink-secondary); display: flex; align-items: center; gap: 6px; }
.kv-row .v { font-weight: 620; text-align: right; }
.swatch-dot { width: 8px; height: 8px; border-radius: 2px; display: inline-block; flex: 0 0 8px; }

.history-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.history-card {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--bg-canvas);
  border: 1px solid var(--line-subtle);
}
.history-card.flagged { border-color: var(--danger-line); background: var(--danger-bg); }
.history-card .lbl { font-size: 11.5px; color: var(--ink-secondary); }
.history-card .cur { font-size: 15px; font-weight: 680; margin-top: 2px; }
.history-card .base { font-size: 11.5px; color: var(--ink-tertiary); margin-top: 2px; }

.sandbox-panel {
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  background: var(--bg-canvas);
  overflow: hidden;
}
.sandbox-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--line-subtle);
  font-size: 12.5px;
  flex-wrap: wrap;
}
.sandbox-banner.modified {
  background: var(--info-bg);
  border-bottom-color: var(--info-line);
  color: var(--info);
}
.sandbox-banner.invalid {
  background: var(--danger-bg);
  border-bottom-color: var(--danger-line);
  color: var(--danger);
}
.sandbox-body { padding: 16px; display: flex; flex-direction: column; gap: 16px; }
.lever-group-title {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--ink-tertiary);
  margin-bottom: 8px;
  letter-spacing: 0.02em;
}
.lever-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.lever-box {
  border: 1px solid var(--line-subtle);
  border-radius: 9px;
  padding: 10px 12px;
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}
.lever-box label { font-size: 12px; font-weight: 620; color: var(--ink-secondary); }
.lever-input-row { display: flex; align-items: center; gap: 6px; }
.lever-input {
  width: 100%;
  min-width: 0;
  height: 34px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid var(--line-strong);
  background: var(--bg-input);
  font-variant-numeric: tabular-nums;
  font-size: 14px;
  font-weight: 620;
}
.lever-unit { font-size: 11.5px; color: var(--ink-tertiary); flex-shrink: 0; }
.lever-quick { display: flex; flex-wrap: wrap; gap: 4px; }
.lever-err { font-size: 11px; color: var(--danger); line-height: 1.35; }
.cashline-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 11px 13px;
  border-radius: 9px;
  background: var(--bg-surface);
  border: 1px dashed var(--line-strong);
}
.cashline-note { font-size: 12px; color: var(--ink-secondary); max-width: 440px; }

.compare-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.compare-box {
  padding: 13px 14px;
  border-radius: 10px;
  border: 1px solid var(--line-subtle);
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.compare-box.sim { border-color: var(--info-line); background: var(--info-bg); }
.compare-box.stale { opacity: 0.72; border-style: dashed; border-color: var(--danger-line); }
.compare-box .lbl { font-size: 11.5px; color: var(--ink-secondary); display: flex; align-items: center; gap: 6px; justify-content: space-between; }
.compare-box .big { font-size: 23px; font-weight: 720; letter-spacing: -0.025em; }
.compare-box .meta { font-size: 12px; color: var(--ink-secondary); }

.stress-guard {
  border: 1px solid var(--danger-line);
  background: var(--danger-bg);
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.stress-guard-copy { font-size: 12.5px; color: var(--danger); line-height: 1.5; flex: 1 1 320px; }
.unsolvable-box {
  border: 1px solid var(--danger-line);
  background: var(--danger-bg);
  color: var(--danger);
  border-radius: 9px;
  padding: 10px 12px;
  font-size: 12.5px;
}

.terms-list { display: flex; flex-direction: column; gap: 6px; }
.term-item {
  display: flex;
  gap: 9px;
  align-items: flex-start;
  font-size: 12.5px;
  padding: 7px 10px;
  border-radius: 7px;
  background: var(--bg-surface);
  border: 1px solid var(--line-subtle);
}
.term-tag {
  font-size: 11px;
  font-weight: 650;
  color: var(--warn);
  background: var(--warn-bg);
  border: 1px solid var(--warn-line);
  border-radius: 5px;
  padding: 1px 6px;
  flex-shrink: 0;
}

/* ===== DSH Native Session View ===== */
.session-shell {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: calc(100vh - 120px);
}
.session-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line-subtle);
  flex-wrap: wrap;
}
.preset-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 630;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--bg-surface);
  border: 1px solid var(--line-subtle);
}
.scenario-chips { display: flex; flex-wrap: wrap; gap: 7px; }
.chat-stream { display: flex; flex-direction: column; gap: 18px; }
.msg-user {
  align-self: flex-end;
  max-width: 78%;
  padding: 10px 14px;
  border-radius: 14px 14px 4px 14px;
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 13.5px;
  line-height: 1.55;
  white-space: pre-wrap;
}
.msg-user-ctx { font-size: 11px; opacity: 0.72; margin-bottom: 3px; }
.msg-assistant {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 100%;
}

/* Bespoke tool.call.toolview Ledger Card */
.tool-card {
  border: 1px solid var(--line-subtle);
  border-radius: 10px;
  background: var(--bg-surface);
  overflow: hidden;
}
.tool-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 13px;
  border-bottom: 1px solid var(--line-subtle);
  font-size: 12px;
  flex-wrap: wrap;
}
.tool-card-title { display: flex; align-items: center; gap: 7px; font-weight: 640; }
.tool-card-body { padding: 11px 13px; display: flex; flex-direction: column; gap: 8px; }
.tool-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
  padding: 4px 0;
  border-bottom: 1px dashed var(--line-subtle);
}
.tool-row:last-of-type { border-bottom: none; }
.tool-row .tl { color: var(--ink-secondary); flex-shrink: 0; white-space: nowrap; }
.tool-row .tv { font-weight: 620; text-align: right; }
.tool-row .tv.danger { color: var(--danger); }
.tool-row .tv.warn { color: var(--warn); }
.tool-row .tv.good { color: var(--good); }

.assistant-answer {
  padding: 15px 17px;
  border-radius: 11px;
  border: 1px solid var(--line-subtle);
  background: var(--bg-canvas);
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.assistant-answer h3 { font-size: 15px; font-weight: 680; }
.assistant-answer p { font-size: 13.5px; color: var(--ink-secondary); line-height: 1.65; }
.answer-section h4 { font-size: 12.5px; font-weight: 650; margin-bottom: 5px; }
.answer-section ul { display: flex; flex-direction: column; gap: 5px; font-size: 13px; color: var(--ink-secondary); }
.blind-spot {
  font-size: 12px;
  color: var(--ink-tertiary);
  padding-top: 8px;
  border-top: 1px dashed var(--line-subtle);
}

.draft-guard {
  border: 1px solid var(--warn-line);
  background: var(--warn-bg);
  border-radius: 10px;
  padding: 11px 13px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12.5px;
  color: var(--warn);
}
.composer {
  margin-top: auto;
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  background: var(--bg-canvas);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: var(--shadow-sm);
}
.composer textarea {
  width: 100%;
  min-height: 68px;
  border: none;
  background: transparent;
  resize: vertical;
  outline: none;
  font-size: 13.5px;
  line-height: 1.5;
}
.composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.composer-hint { font-size: 11.5px; color: var(--ink-tertiary); }

/* ===== Sources & Rhythm Views ===== */
.source-table {
  border: 1px solid var(--line-subtle);
  border-radius: 11px;
  overflow: hidden;
  background: var(--bg-canvas);
}
.source-row {
  display: grid;
  grid-template-columns: minmax(210px, 1.8fr) 90px 80px minmax(160px, 1.4fr);
  gap: 10px;
  align-items: center;
  padding: 9px 13px;
  border-top: 1px solid var(--line-subtle);
  font-size: 12px;
}
.source-row.head {
  background: var(--bg-surface);
  border-top: none;
  font-weight: 640;
  color: var(--ink-secondary);
}
.source-row .file { font-weight: 560; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.matrix-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.matrix-card {
  border: 1px solid var(--line-subtle);
  border-radius: 11px;
  padding: 14px;
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.matrix-card h3 { font-size: 14px; font-weight: 670; }
.matrix-card p, .matrix-card li { font-size: 12px; color: var(--ink-secondary); line-height: 1.5; }
.rhythm-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.rhythm-card {
  border: 1px solid var(--line-subtle);
  border-radius: 11px;
  padding: 16px;
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.rhythm-card .badge { align-self: flex-start; }
.rhythm-time { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }

/* ===== Customization Ports: Subtabs, Connectors, Rules, Export, Model Drawer ===== */
.subtab-bar {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  border: 1px solid var(--line-subtle);
  background: var(--bg-sidebar);
  align-self: flex-start;
  flex-wrap: wrap;
}
.subtab-btn {
  min-height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 560;
  color: var(--ink-secondary);
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.subtab-btn:hover { color: var(--ink-primary); }
.subtab-btn[aria-selected="true"] {
  background: var(--bg-canvas);
  color: var(--ink-primary);
  box-shadow: var(--shadow-sm);
  font-weight: 640;
}
.subtab-btn svg { width: 14px; height: 14px; flex: 0 0 14px; }

.connector-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.connector-card {
  border: 1px solid var(--line-subtle);
  border-radius: 11px;
  background: var(--bg-surface);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.connector-card.active { border-color: var(--good-line); }
.connector-card.lagging { border-color: var(--warn-line); }
.connector-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.connector-title { font-size: 14px; font-weight: 660; line-height: 1.35; }
.connector-meta { font-size: 11.5px; color: var(--ink-tertiary); word-break: break-all; }
.connector-notes { font-size: 12px; color: var(--ink-secondary); line-height: 1.5; }
.connector-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.tool-pills { display: flex; flex-wrap: wrap; gap: 5px; }
.tool-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 6px;
  font-family: var(--font-mono);
  font-size: 11px;
  border: 1px solid var(--line-subtle);
}
.tool-pill.allow { background: var(--good-bg); color: var(--good); border-color: var(--good-line); }
.tool-pill.deny { background: var(--danger-bg); color: var(--danger); border-color: var(--danger-line); text-decoration: line-through; }

.probe-panel {
  border: 1px dashed var(--line-strong);
  border-radius: 8px;
  background: var(--bg-canvas);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 12px;
}
.probe-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.probe-warn { color: var(--warn); font-size: 11.5px; line-height: 1.45; }

.custom-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.form-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.form-field.full { grid-column: 1 / -1; }
.form-field label { font-size: 12px; font-weight: 620; color: var(--ink-secondary); }
.form-input, .form-select {
  width: 100%;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--line-strong);
  background: var(--bg-input);
  font-size: 12.5px;
}
.form-input.mono { font-family: var(--font-mono); font-size: 12px; }

.rules-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.rule-preview-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 13px;
  border-radius: 9px;
  background: var(--bg-canvas);
  border: 1px solid var(--line-subtle);
  font-size: 12.5px;
}

.code-export-wrap {
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  overflow: hidden;
  background: var(--bg-surface);
}
.code-export-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line-subtle);
  flex-wrap: wrap;
}
.code-export {
  margin: 0;
  padding: 13px 14px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.6;
  overflow-x: auto;
  max-height: 380px;
  overflow-y: auto;
  background: var(--bg-canvas);
  color: var(--ink-primary);
  white-space: pre;
}

.model-drawer {
  border: 1px solid var(--line-strong);
  border-radius: 11px;
  background: var(--bg-surface);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.model-drawer svg { width: 14px; height: 14px; flex: 0 0 14px; }
.route-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--bg-chip);
  color: var(--ink-secondary);
  border: 1px solid var(--line-subtle);
}
.guard-block-card {
  border: 1px solid var(--danger-line);
  background: var(--danger-bg);
  border-radius: 11px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
}
.guard-block-card h3 { font-size: 14.5px; font-weight: 680; color: var(--danger); }
.guard-block-card p { color: var(--ink-primary); line-height: 1.55; }
.guard-block-card svg { width: 15px; height: 15px; flex: 0 0 15px; }
.fallback-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }

/* ===== Empty Cold-Start View ===== */
.empty-state {
  max-width: 680px;
  margin: 34px auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  text-align: center;
  align-items: center;
}
.empty-icon {
  width: 54px; height: 54px;
  border-radius: 14px;
  background: var(--bg-surface);
  border: 1px solid var(--line-subtle);
  display: grid;
  place-items: center;
  color: var(--ink-secondary);
}
.empty-steps {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  text-align: left;
}
.empty-step {
  padding: 14px;
  border-radius: 10px;
  background: var(--bg-surface);
  border: 1px solid var(--line-subtle);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.empty-step-num { font-size: 11px; font-weight: 700; color: var(--ink-tertiary); }
.empty-step h3 { font-size: 13.5px; font-weight: 660; }
.empty-step p { font-size: 12px; color: var(--ink-secondary); line-height: 1.5; }

/* ===== Right Docked Evidence Workbench (sidebarRight) ===== */
.evidence-drawer {
  width: 430px;
  flex: 0 0 430px;
  position: sticky;
  top: 0;
  height: 100vh;
  background: var(--bg-canvas);
  border-left: 1px solid var(--line-strong);
  box-shadow: var(--shadow-drawer);
  display: flex;
  flex-direction: column;
  z-index: 35;
}
.drawer-head {
  padding: 13px 16px;
  border-bottom: 1px solid var(--line-subtle);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.drawer-head-info { min-width: 0; }
.drawer-kicker { font-size: 11px; font-weight: 640; color: var(--ink-tertiary); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.drawer-title { font-size: 14px; font-weight: 660; margin-top: 3px; word-break: break-all; }
.drawer-tabs {
  display: flex;
  gap: 5px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--line-subtle);
  overflow-x: auto;
  background: var(--bg-surface);
}
.drawer-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.drawer-doc {
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13px;
  line-height: 1.75;
  background: var(--bg-surface);
  border: 1px solid var(--line-subtle);
  border-radius: 9px;
  padding: 14px;
}
.drawer-doc mark {
  background: var(--bg-mark);
  color: var(--ink-mark);
  padding: 1px 3px;
  border-radius: 3px;
  font-weight: 600;
}
.drawer-kv {
  border: 1px solid var(--line-subtle);
  border-radius: 9px;
  overflow: hidden;
}
.drawer-kv-row {
  display: grid;
  grid-template-columns: 118px minmax(0, 1fr);
  gap: 10px;
  padding: 8px 12px;
  border-top: 1px solid var(--line-subtle);
  font-size: 12.5px;
}
.drawer-kv-row:first-child { border-top: none; }
.drawer-kv-row .dk { color: var(--ink-tertiary); }
.drawer-kv-row .dv { font-weight: 560; word-break: break-word; }

.page-footer {
  margin-top: 8px;
  padding-top: 14px;
  border-top: 1px solid var(--line-subtle);
  font-size: 11.5px;
  color: var(--ink-tertiary);
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

/* ===== Responsive ===== */
@media (max-width: 1180px) {
  .evidence-drawer {
    position: fixed;
    right: 0;
    top: 0;
    bottom: 0;
    width: min(440px, 92vw);
  }
  .alert-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lever-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .rules-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 900px) {
  .app-frame { flex-direction: column; }
  .sidebar {
    width: 100%;
    flex: 0 0 auto;
    height: auto;
    position: static;
    border-right: none;
    border-bottom: 1px solid var(--line-subtle);
    padding: 8px 12px;
    gap: 6px;
  }
  .brand-row { padding: 0 0 4px; }
  .nav-primary { flex-direction: row; flex-wrap: wrap; gap: 4px; }
  .nav-btn { width: auto; min-height: 29px; padding: 4px 8px; font-size: 12px; }
  .sidebar-section-label, .history-list { display: none; }
  .sidebar-footer {
    margin-top: 0;
    padding-top: 5px;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 3px;
  }
  .topbar { height: auto; flex-wrap: wrap; padding: 7px 12px; gap: 6px; }
  .topbar-sep, .topbar-meta { display: none; }
  .stage { padding: 18px 14px 32px; gap: 22px; }
  .alert-grid, .kpi-strip, .two-col, .price-grid, .history-grid, .compare-grid, .recon-grid, .matrix-grid, .rhythm-grid, .empty-steps, .connector-grid, .custom-form-grid, .rules-grid {
    grid-template-columns: 1fr;
  }
  .lever-grid { grid-template-columns: 1fr; }
  .gap-row { grid-template-columns: 1fr; gap: 6px; }
  .gap-amount, .gap-delta { text-align: left; }
  .source-row { grid-template-columns: 1fr auto; }
  .source-row .col-hide-sm { display: none; }
  .evidence-drawer { width: 100vw; border-left: none; }
  .msg-user { max-width: 92%; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none !important; animation: none !important; }
}
`;
