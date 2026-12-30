// V11 Prototype CSS — faithfully mirrors DSH 0.3.0-rc.4 dark & light tokens.
export const V11_CSS = `
:root {
  --bg-app: #f7f8fa;
  --bg-sidebar: #f1f3f6;
  --bg-card: #ffffff;
  --bg-card-subtle: #f4f6f9;
  --bg-hover: rgba(15, 23, 42, 0.055);
  --bg-active: rgba(15, 23, 42, 0.09);
  --border-l1: #e4e7ec;
  --border-l2: #d5dae3;
  --ink-primary: #0f172a;
  --ink-secondary: #475569;
  --ink-muted: #64748b;
  --brand: #2563eb;
  --brand-soft: rgba(37, 99, 235, 0.11);
  --brand-border: rgba(37, 99, 235, 0.32);
  --ok: #15803d;
  --ok-soft: rgba(22, 163, 74, 0.10);
  --ok-border: rgba(22, 163, 74, 0.34);
  --warn: #b45309;
  --warn-soft: rgba(217, 119, 6, 0.12);
  --warn-border: rgba(217, 119, 6, 0.34);
  --danger: #b91c1c;
  --danger-soft: rgba(220, 38, 38, 0.11);
  --danger-border: rgba(220, 38, 38, 0.34);
  --bar-bg: #11141a;
  --bar-ink: #e5e7eb;
  --bar-border: #262b35;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 12px;
  --font-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

body[data-ds-dark-theme] {
  --bg-app: #141619;
  --bg-sidebar: #1b1d21;
  --bg-card: #1d2025;
  --bg-card-subtle: #23272e;
  --bg-hover: rgba(255, 255, 255, 0.06);
  --bg-active: rgba(255, 255, 255, 0.105);
  --border-l1: #2a2e36;
  --border-l2: #343944;
  --ink-primary: #eef1f5;
  --ink-secondary: #a6b0bf;
  --ink-muted: #7c8798;
  --brand: #60a5fa;
  --brand-soft: rgba(59, 130, 246, 0.16);
  --brand-border: rgba(96, 165, 250, 0.38);
  --ok: #4ade80;
  --ok-soft: rgba(34, 197, 94, 0.12);
  --ok-border: rgba(74, 222, 128, 0.32);
  --warn: #fbbf24;
  --warn-soft: rgba(245, 158, 11, 0.13);
  --warn-border: rgba(251, 191, 36, 0.34);
  --danger: #f87171;
  --danger-soft: rgba(239, 68, 68, 0.14);
  --danger-border: rgba(248, 113, 113, 0.36);
  --bar-bg: #0e1013;
  --bar-ink: #e2e8f0;
  --bar-border: #252932;
}

*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; height: 100%; background: var(--bg-app); color: var(--ink-primary); font-family: var(--font-sans); font-size: 13.5px; line-height: 1.5; -webkit-font-smoothing: antialiased; }
button, input, select { font: inherit; color: inherit; }
.tabular { font-variant-numeric: tabular-nums; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.proto-shell { display: flex; flex-direction: column; height: 100vh; overflow: hidden; }

/* Top comparison bar */
.proto-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 7px 14px; background: var(--bar-bg); color: var(--bar-ink);
  border-bottom: 1px solid var(--bar-border); font-size: 12px; flex: none; z-index: 30;
}
.proto-bar-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.proto-tag {
  font-weight: 600; color: #93c5fd; background: rgba(59, 130, 246, 0.16);
  border: 1px solid rgba(96, 165, 250, 0.3); border-radius: 999px; padding: 2px 9px; white-space: nowrap;
}
.proto-seg {
  display: inline-flex; background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 8px; padding: 2px; gap: 2px; flex-wrap: wrap;
}
.proto-seg-btn {
  border: none; background: transparent; color: #cbd5e1; padding: 4px 9px; border-radius: 6px;
  cursor: pointer; font-size: 12px; white-space: nowrap; transition: background 0.12s, color 0.12s;
}
.proto-seg-btn:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }
.proto-seg-btn.is-active { background: #2563eb; color: #fff; font-weight: 600; }
.proto-seg-btn.is-v10.is-active { background: #475569; color: #fff; }
.proto-toggle-btn {
  border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.05); color: #e2e8f0;
  padding: 4px 9px; border-radius: 7px; cursor: pointer; font-size: 12px; white-space: nowrap;
}
.proto-toggle-btn:hover { background: rgba(255, 255, 255, 0.11); }
.proto-toggle-btn.is-on { border-color: rgba(251, 191, 36, 0.5); background: rgba(245, 158, 11, 0.18); color: #fde68a; }

/* App frame: DSH sidebar + main */
.app-frame { display: flex; flex: 1; min-height: 0; overflow: hidden; }

/* Left sidebar (DSH 0.3.0-rc.4 geometry) */
.sb {
  width: 244px; flex: none; background: var(--bg-sidebar); border-right: 1px solid var(--border-l1);
  display: flex; flex-direction: column; min-height: 0; transition: width 0.16s ease; user-select: none;
}
.sb.is-rail { width: 58px; }
.sb-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 12px 8px; gap: 8px; flex: none;
}
.sb.is-rail .sb-head { justify-content: center; padding: 12px 8px 8px; }
.sb-brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 15px; color: var(--ink-primary); min-width: 0; }
.sb-brand-mark {
  width: 24px; height: 24px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center;
  flex: none;
}
.sb-brand-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.15; }
.sb-brand-sub { font-size: 10.5px; font-weight: 500; color: var(--ink-muted); }

/* Logo & Brand Showcase Wall */
.logo-wall-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.logo-card {
  border: 1px solid var(--border-l1); border-radius: var(--radius-lg); background: var(--bg-card);
  padding: 15px; display: flex; flex-direction: column; gap: 12px; cursor: pointer; text-align: left;
  transition: border-color 0.14s, box-shadow 0.14s;
}
.logo-card:hover { border-color: var(--brand-border); }
.logo-card.is-picked { border-color: var(--brand); box-shadow: 0 0 0 2px var(--brand-soft); }
.logo-stage-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.logo-stage {
  border-radius: 10px; padding: 14px 10px; display: flex; flex-direction: column; align-items: center; gap: 10px;
}
.logo-stage.is-dark { background: #141619; border: 1px solid #2a2e36; color: #eef1f5; }
.logo-stage.is-light { background: #f8fafc; border: 1px solid #e2e8f0; color: #0f172a; }
.logo-sizes-row { display: flex; align-items: flex-end; justify-content: center; gap: 10px; }
.logo-size-cell { display: flex; flex-direction: column; align-items: center; gap: 3px; font-size: 10px; opacity: 0.72; }
.hero-preview-banner {
  border-radius: 14px; padding: 20px 24px; display: flex; align-items: center; justify-content: space-between; gap: 18px; flex-wrap: wrap;
  border: 1px solid var(--border-l2);
  background: linear-gradient(120deg, rgba(37, 99, 235, 0.12), rgba(20, 184, 166, 0.08) 55%, var(--bg-card));
}
@media (max-width: 1080px) {
  .logo-wall-grid { grid-template-columns: minmax(0, 1fr); }
}
.sb-icon-btn {
  width: 28px; height: 28px; border-radius: 7px; border: none; background: transparent; color: var(--ink-secondary);
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.sb-icon-btn:hover { background: var(--bg-hover); color: var(--ink-primary); }

.sb-new-row { display: flex; align-items: center; gap: 6px; padding: 4px 10px 10px; flex: none; }
.sb.is-rail .sb-new-row { justify-content: center; padding: 4px 8px 10px; }
.sb-new-btn {
  flex: 1; height: 34px; border-radius: 999px; border: 1px solid var(--border-l2);
  background: var(--bg-card-subtle); color: var(--ink-primary); font-weight: 500; font-size: 13px;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;
}
.sb.is-rail .sb-new-btn { flex: none; width: 36px; height: 36px; border-radius: 10px; padding: 0; }
.sb-new-btn:hover { background: var(--bg-active); }
.sb-bolt-btn {
  width: 34px; height: 34px; border-radius: 9px; border: 1px solid var(--border-l1);
  background: transparent; color: #f59e0b; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex: none;
}
.sb-bolt-btn:hover { background: var(--bg-hover); }

.sb-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 0 8px 10px; display: flex; flex-direction: column; gap: 10px; }
.sb.is-rail .sb-scroll { align-items: center; padding: 0 6px 10px; }

/* Red-zone sidebar.panellist */
.sb-panellist { display: flex; flex-direction: column; gap: 2px; }
.sb.is-rail .sb-panellist { gap: 8px; align-items: center; }
.sb-nav-row {
  position: relative; width: 100%; min-height: 34px; padding: 6px 10px; border-radius: 8px; border: none;
  background: transparent; color: var(--ink-primary); display: flex; align-items: center; gap: 9px;
  cursor: pointer; text-align: left; font-size: 13.5px; transition: background 0.12s;
}
.sb-nav-row:hover { background: var(--bg-hover); }
.sb-nav-row.is-active { background: var(--bg-active); font-weight: 600; }
.sb.is-rail .sb-nav-row { width: 38px; height: 38px; padding: 0; justify-content: center; }
.sb-nav-glyph { width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center; color: var(--ink-secondary); flex: none; }
.sb-nav-row.is-active .sb-nav-glyph { color: var(--ink-primary); }
.sb-nav-title { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sb-nav-trailing {
  margin-left: auto; font-size: 12px; color: var(--ink-muted); display: inline-flex; align-items: center; gap: 5px; flex: none;
}
.sb.is-rail .sb-nav-trailing { position: absolute; top: 5px; right: 5px; margin: 0; }
.sb.is-rail .sb-trailing-count { display: none; }
.sb-status-dot { width: 7px; height: 7px; border-radius: 999px; display: inline-block; }
.sb-status-dot.is-warn { background: var(--warn); box-shadow: 0 0 0 2px var(--warn-soft); }
.sb-status-dot.is-danger { background: var(--danger); box-shadow: 0 0 0 2px var(--danger-soft); }

/* Workspaces */
.sb-ws { border-top: 1px solid var(--border-l1); padding-top: 10px; display: flex; flex-direction: column; gap: 3px; }
.sb-ws-head {
  display: flex; align-items: center; justify-content: space-between; padding: 2px 8px 4px;
  font-size: 12px; color: var(--ink-muted);
}
.sb-ws-folder {
  display: flex; align-items: center; gap: 7px; padding: 5px 8px; font-size: 12.5px; color: var(--ink-secondary); font-weight: 500;
}
.sb-session {
  width: 100%; border: none; background: transparent; color: var(--ink-secondary); padding: 6px 8px 6px 14px;
  border-radius: 7px; display: flex; align-items: center; justify-content: space-between; gap: 6px;
  cursor: pointer; text-align: left; font-size: 12.5px;
}
.sb-session:hover { background: var(--bg-hover); color: var(--ink-primary); }
.sb-session.is-active { background: var(--bg-active); color: var(--ink-primary); font-weight: 500; }
.sb-session-name { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sb-session-pill {
  font-size: 10.5px; padding: 1px 5px; border-radius: 4px; background: var(--warn-soft);
  color: var(--warn); flex: none;
}

/* Bottom foot area (sidebar.footer.action + sidebar.settings) */
.sb-foot {
  border-top: 1px solid var(--border-l1); padding: 8px; display: flex; flex-direction: column; gap: 3px; flex: none;
}
.sb.is-rail .sb-foot { align-items: center; padding: 8px 6px; }
.sb-foot-divider { height: 1px; background: var(--border-l1); margin: 3px 4px; opacity: 0.6; }

/* Main area */
.main { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; background: var(--bg-app); }
.main-scroll { flex: 1; min-height: 0; overflow-y: auto; }

/* Context return strip */
.ctx-return {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 7px 24px; background: var(--brand-soft); border-bottom: 1px solid var(--brand-border);
  font-size: 12.5px; color: var(--ink-primary); flex: none;
}

/* Compact page header (V11 slimmed vs V10 tall) */
.page-head {
  display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
  padding: 13px 26px; border-bottom: 1px solid var(--border-l1); background: var(--bg-app); flex: none;
}
.page-head.is-v10 { padding: 16px 26px 14px; }
.page-head-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-width: 0; }
.page-title { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
.page-sub { margin: 3px 0 0; font-size: 12.5px; color: var(--ink-muted); }
.page-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.page-body { max-width: 1120px; width: 100%; margin: 0 auto; padding: 18px 26px 40px; display: flex; flex-direction: column; gap: 16px; }

/* Scheme C Master-Detail container */
.md-shell { flex: 1; min-height: 0; display: flex; overflow: hidden; }
.md-nav {
  width: 214px; flex: none; border-right: 1px solid var(--border-l1); background: var(--bg-app);
  padding: 16px 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 16px;
}
.md-group-title {
  font-size: 11px; font-weight: 600; color: var(--ink-muted); letter-spacing: 0.04em;
  padding: 0 10px 5px; text-transform: uppercase;
}
.md-group-items { display: flex; flex-direction: column; gap: 2px; }
.md-item {
  width: 100%; border: none; background: transparent; color: var(--ink-secondary);
  padding: 7px 10px; border-radius: 7px; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  cursor: pointer; text-align: left; font-size: 13px;
}
.md-item:hover { background: var(--bg-hover); color: var(--ink-primary); }
.md-item.is-active { background: var(--bg-active); color: var(--ink-primary); font-weight: 600; }
.md-content { flex: 1; min-width: 0; min-height: 0; overflow-y: auto; }
.md-content-inner { max-width: 920px; padding: 18px 26px 40px; display: flex; flex-direction: column; gap: 16px; }

/* Badges & Buttons */
.badge {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: 999px;
  font-size: 11.5px; font-weight: 500; border: 1px solid var(--border-l2); background: var(--bg-card-subtle); color: var(--ink-secondary);
  white-space: nowrap;
}
.badge.is-ok { color: var(--ok); background: var(--ok-soft); border-color: var(--ok-border); }
.badge.is-warn { color: var(--warn); background: var(--warn-soft); border-color: var(--warn-border); }
.badge.is-danger { color: var(--danger); background: var(--danger-soft); border-color: var(--danger-border); }
.badge.is-brand { color: var(--brand); background: var(--brand-soft); border-color: var(--brand-border); }

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border-l2);
  background: var(--bg-card-subtle); color: var(--ink-primary); cursor: pointer; font-size: 12.5px; font-weight: 500;
  white-space: nowrap; transition: background 0.12s, border-color 0.12s;
}
.btn:hover:not(:disabled) { background: var(--bg-active); }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.btn-primary:hover:not(:disabled) { background: #1d4ed8; }
.btn-ghost { background: transparent; border-color: transparent; color: var(--ink-secondary); }
.btn-ghost:hover:not(:disabled) { background: var(--bg-hover); color: var(--ink-primary); }

/* Tabs (V10 horizontal L1 & sub-tabs) */
.tabs { display: flex; align-items: center; gap: 6px; border-bottom: 1px solid var(--border-l1); overflow-x: auto; }
.tab-btn {
  display: inline-flex; align-items: center; gap: 6px; padding: 9px 14px; border: none;
  border-bottom: 2px solid transparent; margin-bottom: -1px; background: transparent;
  color: var(--ink-muted); font-size: 13.5px; font-weight: 500; cursor: pointer; white-space: nowrap;
}
.tab-btn:hover { color: var(--ink-primary); }
.tab-btn.is-active { color: var(--ink-primary); border-bottom-color: var(--brand); font-weight: 600; }
.tab-count {
  font-size: 11px; padding: 1px 6px; border-radius: 999px; background: var(--bg-card-subtle); color: var(--ink-secondary);
}

.seg-pills {
  display: inline-flex; gap: 4px; padding: 3px; border-radius: 9px;
  background: var(--bg-card-subtle); border: 1px solid var(--border-l1); width: fit-content; flex-wrap: wrap;
}
.seg-pill {
  border: none; background: transparent; color: var(--ink-secondary); padding: 5px 12px; border-radius: 6px;
  cursor: pointer; font-size: 12.5px; font-weight: 500; white-space: nowrap;
}
.seg-pill:hover { color: var(--ink-primary); }
.seg-pill.is-active { background: var(--bg-card); color: var(--ink-primary); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14); font-weight: 600; }

/* Cards & Grids */
.card {
  border: 1px solid var(--border-l1); border-radius: var(--radius-lg);
  background: var(--bg-card); padding: 14px 16px; display: flex; flex-direction: column; gap: 10px;
}
.hero-local {
  border: 1px solid var(--ok-border); background: linear-gradient(90deg, var(--ok-soft), var(--bg-card) 55%);
  border-radius: var(--radius-lg); padding: 13px 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
.hero-local-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.glyph-box {
  width: 34px; height: 34px; border-radius: 9px; display: inline-flex; align-items: center; justify-content: center;
  font-weight: 700; font-size: 14px; color: #fff; flex: none;
}
.glyph-box.is-local { background: #16a34a; }

.kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.kpi-card {
  border: 1px solid var(--border-l1); border-radius: var(--radius-md); background: var(--bg-card);
  padding: 12px 14px; display: flex; flex-direction: column; gap: 3px;
}
.kpi-label { font-size: 12px; color: var(--ink-muted); }
.kpi-val { font-size: 22px; font-weight: 700; line-height: 1.2; }
.kpi-val.is-warn { color: var(--warn); }
.kpi-meta { font-size: 11.5px; color: var(--ink-muted); }

.two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.list-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 0; border-bottom: 1px solid var(--border-l1); font-size: 13px;
}
.list-row:last-child { border-bottom: none; padding-bottom: 0; }
.list-row-meta { font-size: 12px; color: var(--ink-muted); white-space: nowrap; }

/* V10 3x2 gray cards vs V11 quiet collapsible list */
.v10-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.v10-card {
  border: 1px solid var(--border-l1); border-radius: var(--radius-lg); background: var(--bg-card);
  padding: 13px; display: flex; flex-direction: column; gap: 8px;
}
.v10-card.is-quiet { opacity: 0.72; }
.v10-card.is-bridge { border-color: var(--brand-border); background: linear-gradient(180deg, var(--brand-soft), var(--bg-card) 60%); }

.quiet-details {
  border: 1px solid var(--border-l1); border-radius: var(--radius-md); background: var(--bg-card);
  padding: 10px 14px;
}
.quiet-details summary {
  cursor: pointer; list-style: none; display: flex; align-items: center; justify-content: space-between;
  font-size: 13px; font-weight: 500; color: var(--ink-secondary);
}
.quiet-details summary::-webkit-details-marker { display: none; }
.quiet-office-rows { margin-top: 10px; border-top: 1px solid var(--border-l1); padding-top: 6px; display: flex; flex-direction: column; }

/* Cloud source row */
.cloud-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 10px 14px; border: 1px solid var(--border-l1); border-radius: var(--radius-md); background: var(--bg-card);
}
.cloud-row.is-warn { border-color: var(--warn-border); background: var(--warn-soft); }
.cloud-row.is-danger { border-color: var(--danger-border); background: var(--danger-soft); }

/* Rules studio */
.arch-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.arch-chip {
  border: 1px solid var(--border-l2); background: var(--bg-card); color: var(--ink-secondary);
  padding: 6px 11px; border-radius: 8px; cursor: pointer; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px;
}
.arch-chip:hover { border-color: var(--brand-border); color: var(--ink-primary); }
.arch-chip.is-active { background: var(--brand-soft); border-color: var(--brand-border); color: var(--ink-primary); font-weight: 600; }

.flow-steps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.flow-step {
  border: 1px solid var(--border-l1); border-radius: var(--radius-md); background: var(--bg-card-subtle);
  padding: 11px 12px; display: flex; flex-direction: column; gap: 5px; cursor: pointer; text-align: left;
  transition: border-color 0.12s, background 0.12s;
}
.flow-step:hover { border-color: var(--brand-border); }
.flow-step.is-active { border-color: var(--brand); background: var(--brand-soft); }
.flow-step-num { font-size: 11px; font-weight: 700; color: var(--brand); }
.flow-inspector {
  border: 1px solid var(--brand-border); border-radius: var(--radius-md); background: var(--bg-card-subtle);
  padding: 12px 14px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px;
}
.clause-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border-l1); background: var(--bg-app);
  cursor: pointer; font-size: 12.5px;
}
.clause-row:hover { border-color: var(--brand-border); }
.cold-start-card {
  border: 1px dashed var(--brand-border); border-radius: 14px; background: linear-gradient(180deg, var(--brand-soft), var(--bg-card) 55%);
  padding: 24px 22px; display: flex; flex-direction: column; gap: 14px; align-items: flex-start;
}
.cold-steps { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; width: 100%; }
.cold-step {
  border: 1px solid var(--border-l1); border-radius: var(--radius-md); background: var(--bg-card);
  padding: 14px; display: flex; flex-direction: column; gap: 8px;
}
.vendor-brief-pre {
  margin: 0; padding: 12px; border-radius: 8px; border: 1px solid var(--border-l1);
  background: var(--bg-app); color: var(--ink-secondary); font-family: var(--font-mono);
  font-size: 12px; line-height: 1.55; white-space: pre-wrap;
}
.it-audience-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border-l2); background: var(--bg-card-subtle);
  font-size: 12px; color: var(--ink-secondary);
}
.mobile-4nav { display: none; }

.form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.field { display: flex; flex-direction: column; gap: 5px; }
.field label { font-size: 12px; color: var(--ink-secondary); font-weight: 500; }
.input {
  width: 100%; padding: 7px 10px; border-radius: 8px; border: 1px solid var(--border-l2);
  background: var(--bg-app); color: var(--ink-primary); font-size: 13px;
}
.input:focus { outline: 2px solid var(--brand-border); border-color: var(--brand); }

/* Wizard split */
.wizard-split { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 12px; }
.table-wrap { overflow-x: auto; border: 1px solid var(--border-l1); border-radius: 8px; }
.data-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.data-table th, .data-table td { padding: 8px 10px; border-bottom: 1px solid var(--border-l1); text-align: left; }
.data-table th { background: var(--bg-card-subtle); color: var(--ink-secondary); font-weight: 600; }
.data-table tr:last-child td { border-bottom: none; }

/* Home / Session lightweight views */
.deal-card {
  border: 1px solid var(--border-l1); border-radius: var(--radius-md); background: var(--bg-card);
  padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
.note-banner {
  border: 1px solid var(--border-l1); border-radius: var(--radius-md); background: var(--bg-card-subtle);
  padding: 10px 14px; font-size: 12.5px; color: var(--ink-secondary); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
}
.note-banner.is-warn { border-color: var(--warn-border); background: var(--warn-soft); color: var(--ink-primary); }
.note-banner.is-danger { border-color: var(--danger-border); background: var(--danger-soft); color: var(--ink-primary); }
.note-banner.is-ok { border-color: var(--ok-border); background: var(--ok-soft); color: var(--ink-primary); }

/* Settings modal */
.modal-backdrop {
  position: fixed; inset: 0; background: rgba(0, 0, 0, 0.52); display: flex; align-items: center; justify-content: center; z-index: 60; padding: 16px;
}
.modal-card {
  width: 560px; max-width: 100%; border-radius: 14px; border: 1px solid var(--border-l2);
  background: var(--bg-card); overflow: hidden; box-shadow: 0 18px 48px rgba(0, 0, 0, 0.38);
}
.modal-head {
  display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; border-bottom: 1px solid var(--border-l1);
}
.modal-body { display: grid; grid-template-columns: 150px minmax(0, 1fr); min-height: 220px; }
.modal-nav { border-right: 1px solid var(--border-l1); padding: 10px 8px; display: flex; flex-direction: column; gap: 2px; background: var(--bg-sidebar); }
.modal-pane { padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; }

/* Responsive */
@media (max-width: 1080px) {
  .md-shell { flex-direction: column; }
  .md-nav {
    width: 100%; border-right: none; border-bottom: 1px solid var(--border-l1);
    flex-direction: row; padding: 8px 14px; gap: 12px; overflow-x: auto; align-items: center;
  }
  .md-group-title { display: none; }
  .md-group-items { flex-direction: row; gap: 4px; }
  .md-item { width: auto; white-space: nowrap; padding: 5px 10px; }
  .wizard-split { grid-template-columns: minmax(0, 1fr); }
  .flow-steps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 780px) {
  .sb { display: none; }
  .page-head { padding: 10px 14px; }
  .page-body, .md-content-inner { padding: 14px 14px 74px; }
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .two-col, .v10-grid, .form-grid, .flow-steps, .flow-inspector, .cold-steps { grid-template-columns: minmax(0, 1fr); }
  .proto-bar { padding: 6px 10px; gap: 6px; }
  .mobile-4nav {
    position: fixed; left: 0; right: 0; bottom: 0; height: 56px; z-index: 40;
    display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
    background: var(--bg-sidebar); border-top: 1px solid var(--border-l1);
    padding: 4px 6px; gap: 4px;
  }
  .mobile-4nav-btn {
    border: none; background: transparent; color: var(--ink-muted); border-radius: 8px;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
    font-size: 11px; cursor: pointer; position: relative;
  }
  .mobile-4nav-btn.is-active { background: var(--bg-active); color: var(--ink-primary); font-weight: 600; }
}
`
