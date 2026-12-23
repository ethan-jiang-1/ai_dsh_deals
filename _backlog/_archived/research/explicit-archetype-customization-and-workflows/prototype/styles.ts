/**
 * High-craft Swiss-editorial + engineering clarity stylesheet for the
 * Explicit 6+1 Archetype & Fresh Agent Experience (AX) offline HTML prototype.
 * Zero external fonts/assets, strict light/dark CSS variables, tabular-nums,
 * zero horizontal overflow at both 1440px and 1024px viewports.
 */
export const PROTO_CSS = `
:root {
  --bg: #f4f6f9;
  --surface: #ffffff;
  --surface-2: #f8fafc;
  --surface-3: #eef2f6;
  --border: #dde3ec;
  --border-strong: #c5cedb;
  --text: #111827;
  --text-2: #475569;
  --text-3: #64748b;
  --accent: #2563eb;
  --accent-soft: #eff6ff;
  --accent-border: #bfdbfe;
  --custom: #7c3aed;
  --custom-soft: #f5f3ff;
  --custom-border: #ddd6fe;
  --ok: #059669;
  --ok-soft: #ecfdf5;
  --ok-border: #a7f3d0;
  --warn: #b45309;
  --warn-soft: #fffbeb;
  --warn-border: #fde68a;
  --danger: #dc2626;
  --danger-soft: #fef2f2;
  --danger-border: #fecaca;
  --teal: #0f766e;
  --teal-soft: #f0fdfa;
  --teal-border: #99f6e4;
  --code-bg: #0f172a;
  --code-fg: #e2e8f0;
  --code-muted: #94a3b8;
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
  --shadow-md: 0 6px 20px rgba(15, 23, 42, 0.07);
  --radius: 12px;
  --radius-sm: 8px;
}

html[data-theme="dark"] {
  --bg: #0b1120;
  --surface: #111827;
  --surface-2: #172033;
  --surface-3: #1e293b;
  --border: #263244;
  --border-strong: #37475f;
  --text: #f1f5f9;
  --text-2: #cbd5e1;
  --text-3: #94a3b8;
  --accent: #60a5fa;
  --accent-soft: rgba(59, 130, 246, 0.14);
  --accent-border: rgba(96, 165, 250, 0.35);
  --custom: #c4b5fd;
  --custom-soft: rgba(124, 58, 237, 0.18);
  --custom-border: rgba(167, 139, 250, 0.38);
  --ok: #34d399;
  --ok-soft: rgba(16, 185, 129, 0.14);
  --ok-border: rgba(52, 211, 153, 0.32);
  --warn: #fbbf24;
  --warn-soft: rgba(245, 158, 11, 0.14);
  --warn-border: rgba(251, 191, 36, 0.32);
  --danger: #f87171;
  --danger-soft: rgba(239, 68, 68, 0.15);
  --danger-border: rgba(248, 113, 113, 0.35);
  --teal: #5eead4;
  --teal-soft: rgba(20, 184, 166, 0.15);
  --teal-border: rgba(94, 234, 212, 0.3);
  --code-bg: #070b14;
  --code-fg: #e2e8f0;
  --code-muted: #94a3b8;
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.3);
  --shadow-md: 0 8px 24px rgba(0, 0, 0, 0.4);
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
  font-size: 13.5px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.tabular { font-variant-numeric: tabular-nums; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

.app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

/* ── Top Sticky Command Bar ───────────────────────────────────────────────── */
.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
}
.topbar-inner {
  max-width: 1480px;
  margin: 0 auto;
  padding: 10px 20px;
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  margin-right: auto;
}
.brand-mark {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(135deg, #2563eb 0%, #7c3aed 100%);
  color: #fff;
  display: grid;
  place-items: center;
  font-weight: 800;
  font-size: 14px;
  flex-shrink: 0;
}
.brand-title {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.25;
}
.brand-sub {
  font-size: 11.5px;
  color: var(--text-3);
}
.company-switch {
  display: flex;
  align-items: center;
  gap: 4px;
  background: var(--surface-3);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 3px;
}
.company-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
  padding: 5px 11px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;
}
.company-btn:hover { color: var(--text); }
.company-btn.is-active {
  background: var(--surface);
  color: var(--custom);
  box-shadow: var(--shadow-sm);
}
.company-btn.is-active[data-company="default"] { color: var(--accent); }

.nav-row {
  max-width: 1480px;
  margin: 0 auto;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  border-top: 1px solid var(--border);
}
.nav-tabs {
  display: flex;
  gap: 2px;
  flex-wrap: wrap;
}
.nav-tab {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 600;
  padding: 10px 11px;
  cursor: pointer;
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.nav-tab:hover { color: var(--text); }
.nav-tab.is-active { color: var(--accent); }
.nav-tab.is-active::after {
  content: '';
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 0;
  height: 2.5px;
  border-radius: 2px 2px 0 0;
  background: var(--accent);
}
.nav-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--text-3);
  padding: 6px 0;
  white-space: nowrap;
}

.icon-btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-2);
  border-radius: 8px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.icon-btn:hover { border-color: var(--border-strong); color: var(--text); }

/* ── Main Container ───────────────────────────────────────────────────────── */
.main {
  max-width: 1480px;
  width: 100%;
  margin: 0 auto;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* ── Badges & Pills ───────────────────────────────────────────────────────── */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  border: 1px solid var(--border);
  background: var(--surface-3);
  color: var(--text-2);
  white-space: nowrap;
}
.badge-accent { background: var(--accent-soft); border-color: var(--accent-border); color: var(--accent); }
.badge-custom { background: var(--custom-soft); border-color: var(--custom-border); color: var(--custom); }
.badge-ok { background: var(--ok-soft); border-color: var(--ok-border); color: var(--ok); }
.badge-warn { background: var(--warn-soft); border-color: var(--warn-border); color: var(--warn); }
.badge-danger { background: var(--danger-soft); border-color: var(--danger-border); color: var(--danger); }
.badge-teal { background: var(--teal-soft); border-color: var(--teal-border); color: var(--teal); }

/* ── Single-Source Hero Diagram ───────────────────────────────────────────── */
.hero-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px 20px;
  box-shadow: var(--shadow-sm);
}
.hero-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.hero-title { margin: 0 0 4px; font-size: 17px; font-weight: 750; letter-spacing: -0.015em; }
.hero-desc { margin: 0; font-size: 12.5px; color: var(--text-2); }

.ssot-strip {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) auto minmax(0, 1.2fr) auto minmax(0, 1.8fr);
  gap: 10px;
  align-items: stretch;
}
.ssot-box {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  background: var(--surface-2);
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.ssot-box.is-core {
  background: var(--accent-soft);
  border-color: var(--accent-border);
}
.ssot-box-title { font-size: 12px; font-weight: 700; color: var(--text); }
.ssot-arrow { display: grid; place-items: center; color: var(--text-3); font-size: 16px; font-weight: 700; }
.ssot-mini-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.ssot-mini {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

/* ── Tab 1: 6 Archetype Cards Grid ────────────────────────────────────────── */
.arch-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
@media (max-width: 1180px) {
  .arch-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ssot-strip { grid-template-columns: 1fr; }
  .ssot-arrow { transform: rotate(90deg); height: 18px; }
}
.arch-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  box-shadow: var(--shadow-sm);
  min-width: 0;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.arch-card:hover { border-color: var(--accent-border); box-shadow: var(--shadow-md); }
.arch-card.is-customized { border-color: var(--custom-border); }
.arch-card.is-fallback {
  grid-column: 1 / -1;
  background: var(--surface-2);
  border-style: dashed;
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1.4fr) auto;
  align-items: center;
  gap: 18px;
}
@media (max-width: 1180px) {
  .arch-card.is-fallback { grid-template-columns: 1fr; }
}
.arch-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.arch-code {
  display: inline-grid;
  place-items: center;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  background: var(--surface-3);
  color: var(--text-2);
  margin-right: 6px;
}
.arch-name { font-size: 14.5px; font-weight: 750; margin: 0; display: inline; }
.arch-id-sub { font-size: 11px; color: var(--text-3); margin-top: 2px; }
.arch-oneliner { margin: 0; font-size: 12.2px; color: var(--text-2); }
.formula-pill {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 7px;
  padding: 7px 10px;
  font-size: 11.5px;
  color: var(--text);
  overflow-wrap: anywhere;
}
.metrics-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.mini-kpi {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 7px;
  padding: 7px 9px;
  min-width: 0;
}
.mini-kpi-label { font-size: 10.5px; color: var(--text-3); }
.mini-kpi-val { font-size: 13.5px; font-weight: 750; margin-top: 2px; }
.mini-kpi-val.is-danger { color: var(--danger); }
.mini-kpi-val.is-warn { color: var(--warn); }
.mini-kpi-val.is-ok { color: var(--ok); }
.mini-kpi-val.is-custom { color: var(--custom); }

.stage-dots {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
}
.stage-dot {
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  padding: 4px 2px;
  text-align: center;
  font-size: 10.5px;
  color: var(--text-3);
  font-weight: 600;
}
.stage-dot.is-filled {
  background: var(--teal-soft);
  border-color: var(--teal-border);
  color: var(--teal);
}
.stage-dot.is-auth {
  background: var(--warn-soft);
  border-color: var(--warn-border);
  color: var(--warn);
}

.sig-row { display: flex; flex-wrap: wrap; gap: 5px; }
.card-actions {
  display: flex;
  gap: 8px;
  margin-top: auto;
  padding-top: 4px;
  flex-wrap: wrap;
}
.btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 8px;
  padding: 6px 11px;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.btn:hover { border-color: var(--border-strong); background: var(--surface-2); }
.btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
.btn-primary:hover { filter: brightness(0.95); background: var(--accent); }
.btn-sm { padding: 4px 8px; font-size: 11.5px; }
.btn-ghost { background: transparent; border-color: transparent; color: var(--text-2); }
.btn-ghost:hover { background: var(--surface-3); color: var(--text); }
.btn-danger-outline { color: var(--danger); border-color: var(--danger-border); background: var(--danger-soft); }

/* ── Tab 2: Workbench (Left selector + Right 4 sections) ──────────────────── */
.workbench-layout {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
@media (max-width: 1100px) {
  .workbench-layout { grid-template-columns: 1fr; }
}
.side-list {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  position: sticky;
  top: 112px;
}
.side-item {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  text-align: left;
  padding: 9px 10px;
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
}
.side-item:hover { background: var(--surface-2); }
.side-item.is-active {
  background: var(--accent-soft);
  border-color: var(--accent-border);
}
.side-item-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-weight: 700; font-size: 12.5px; }
.side-item-sub { font-size: 11px; color: var(--text-3); }

.wb-main { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 18px;
  box-shadow: var(--shadow-sm);
  min-width: 0;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.panel-title { margin: 0; font-size: 14.5px; font-weight: 750; display: flex; align-items: center; gap: 8px; }
.panel-sub { font-size: 12px; color: var(--text-3); margin: 0; }

/* Baseline vs Customized BigInt Diff Banner */
.eval-compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 900px) { .eval-compare { grid-template-columns: 1fr; } }
.eval-box {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 12px 14px;
  background: var(--surface-2);
  min-width: 0;
}
.eval-box.is-custom { background: var(--custom-soft); border-color: var(--custom-border); }
.eval-box-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.eval-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.eval-kpi-label { font-size: 10.5px; color: var(--text-3); }
.eval-kpi-val { font-size: 15px; font-weight: 800; }

.subtab-bar {
  display: flex;
  gap: 6px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.subtab-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 650;
  padding: 8px 12px;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
}
.subtab-btn.is-active { color: var(--accent); border-bottom-color: var(--accent); }

/* Formula Steps */
.formula-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
@media (max-width: 1120px) { .formula-steps { grid-template-columns: 1fr; } }
.f-step {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  min-width: 0;
}
.f-step-title { font-size: 11.5px; font-weight: 700; color: var(--accent); margin-bottom: 4px; }
.f-step-expr { font-size: 12px; font-weight: 650; color: var(--text); margin-bottom: 4px; overflow-wrap: anywhere; }
.f-step-note { font-size: 11px; color: var(--text-3); }

/* Control grids & Tables */
.two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
@media (max-width: 1100px) { .two-col { grid-template-columns: 1fr; } }

.control-list { display: flex; flex-direction: column; gap: 10px; }
.slider-row {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 9px 11px;
}
.slider-top { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 650; margin-bottom: 6px; gap: 8px; }
.slider-row input[type="range"] { width: 100%; accent-color: var(--custom); cursor: pointer; }

.adj-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  border-radius: 8px;
  padding: 8px 10px;
}
.adj-item.is-enabled { border-color: var(--custom-border); background: var(--custom-soft); }
.adj-meta { min-width: 0; }
.adj-name { font-size: 12.5px; font-weight: 700; }
.adj-note { font-size: 11px; color: var(--text-3); }

.inline-form {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
  padding: 10px;
  border-radius: 8px;
  background: var(--surface-3);
  border: 1px dashed var(--border-strong);
}
.field-input, .field-select {
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 12px;
  min-width: 0;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.data-table th, .data-table td {
  text-align: left;
  padding: 7px 8px;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}
.data-table th {
  font-size: 11px;
  color: var(--text-3);
  font-weight: 700;
  background: var(--surface-2);
}

/* Clauses & Clarifications */
.clause-list { display: flex; flex-direction: column; gap: 8px; }
.clause-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  background: var(--surface-2);
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
}
.clause-card.is-off { opacity: 0.55; }
.clause-card.is-danger { border-left: 3px solid var(--danger); }
.clause-card.is-warn { border-left: 3px solid var(--warn); }
.clause-body { min-width: 0; flex: 1; }
.clause-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-weight: 700; font-size: 12.5px; }
.clause-desc { font-size: 11.5px; color: var(--text-2); margin-top: 3px; }
.clause-pred { font-size: 11px; color: var(--text-3); margin-top: 3px; overflow-wrap: anywhere; }

/* ── 5-Stage Workflow Attach Rail ─────────────────────────────────────────── */
.wf-rail {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 1180px) { .wf-rail { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.wf-slot {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.wf-slot-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  border-bottom: 1px solid var(--border);
  padding-bottom: 6px;
}
.wf-slot-title { font-size: 12px; font-weight: 750; }
.wf-slot-empty {
  border: 1px dashed var(--border-strong);
  border-radius: 6px;
  padding: 12px 8px;
  text-align: center;
  font-size: 11px;
  color: var(--text-3);
}
.wf-chip {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 7px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.wf-chip.is-dsh-wf { border-color: var(--warn-border); background: var(--warn-soft); }
.wf-chip-title { font-size: 11.5px; font-weight: 750; line-height: 1.3; }
.wf-chip-meta { font-size: 10.5px; color: var(--text-3); }
.wf-picker {
  margin-top: 12px;
  border: 1px dashed var(--accent-border);
  background: var(--accent-soft);
  border-radius: var(--radius-sm);
  padding: 12px;
}
.wf-picker-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 8px;
}
@media (max-width: 1100px) { .wf-picker-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

/* Code / Prompt Previews */
.code-block {
  background: var(--code-bg);
  color: var(--code-fg);
  border-radius: 8px;
  padding: 12px 14px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.55;
  overflow-x: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0;
  border: 1px solid rgba(148, 163, 184, 0.2);
}

/* ── Tab 3: Fresh Agent X-Ray (AX) ────────────────────────────────────────── */
.role-switch {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.role-btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-2);
  border-radius: 9px;
  padding: 8px 13px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}
.role-btn.is-active {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
}
.ax-kpi-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 1120px) { .ax-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.ax-kpi {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 11px 12px;
  min-width: 0;
}
.ax-kpi-label { font-size: 11px; color: var(--text-3); }
.ax-kpi-after { font-size: 16px; font-weight: 800; color: var(--ok); margin-top: 2px; }
.ax-kpi-before { font-size: 11px; color: var(--text-3); text-decoration: line-through; }

.before-after {
  display: grid;
  grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.45fr);
  gap: 14px;
}
@media (max-width: 1100px) { .before-after { grid-template-columns: 1fr; } }
.ba-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px 16px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ba-card.is-before { border-top: 3px solid var(--danger); }
.ba-card.is-after { border-top: 3px solid var(--ok); }
.timeline-stage {
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
}
.timeline-head {
  background: var(--surface-3);
  padding: 6px 10px;
  font-size: 11.5px;
  font-weight: 700;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

/* ── Tab 4: DSH Native Map ────────────────────────────────────────────────── */
.dsh-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 1040px) { .dsh-grid { grid-template-columns: 1fr; } }
.dsh-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  cursor: pointer;
}
.dsh-card:hover { border-color: var(--accent-border); }
.dsh-card.is-selected { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
.dsh-card-head { display: flex; justify-content: space-between; gap: 8px; align-items: flex-start; flex-wrap: wrap; }
.anti-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 1040px) { .anti-grid { grid-template-columns: 1fr; } }
.anti-card {
  background: var(--danger-soft);
  border: 1px solid var(--danger-border);
  border-radius: var(--radius-sm);
  padding: 12px 14px;
}
.anti-title { font-size: 13px; font-weight: 750; color: var(--danger); margin-bottom: 4px; }

.pitfall-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 11px;
}
@media (max-width: 1040px) { .pitfall-grid { grid-template-columns: 1fr; } }
.pitfall-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-left: 3px solid var(--ok);
  border-radius: var(--radius-sm);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.pitfall-card.is-p3 { border-left-color: var(--warn); }
.pitfall-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.pitfall-title { font-size: 12.8px; font-weight: 750; color: var(--text); }
.pitfall-line { font-size: 11.7px; color: var(--text-2); overflow-wrap: anywhere; }
.pitfall-line strong { color: var(--text); }
.pitfall-ref { font-size: 10.8px; color: var(--text-3); overflow-wrap: anywhere; }

/* ── Tab 2: Filesystem-First Knowledge Map ────────────────────────────────── */
.fs-2hop-strip {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 10px;
  margin-top: 12px;
}
@media (max-width: 1040px) { .fs-2hop-strip { grid-template-columns: 1fr; } }
.fs-hop-box {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  background: var(--surface-2);
  font-size: 12px;
  min-width: 0;
}
.fs-hop-box.is-good { background: var(--ok-soft); border-color: var(--ok-border); }
.fs-hop-box.is-bad { background: var(--danger-soft); border-color: var(--danger-border); }

.fs-root-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.fs-root-btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-2);
  border-radius: 10px;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.fs-root-btn:hover { border-color: var(--border-strong); color: var(--text); }
.fs-root-btn.is-active {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
}
.fs-root-btn.is-active[data-fs-root="layer1"] {
  background: var(--warn-soft);
  border-color: var(--warn-border);
  color: var(--warn);
}
.fs-root-btn.is-active[data-fs-root="layer2"] {
  background: var(--teal-soft);
  border-color: var(--teal-border);
  color: var(--teal);
}
.fs-root-btn.is-active[data-fs-root="workspace"] {
  background: var(--danger-soft);
  border-color: var(--danger-border);
  color: var(--danger);
}

.fs-explorer {
  display: grid;
  grid-template-columns: 340px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}
@media (max-width: 1100px) { .fs-explorer { grid-template-columns: 1fr; } }

.fs-tree {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 720px;
  overflow-y: auto;
  min-width: 0;
}
.fs-dir {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.fs-dir-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 6px;
  background: var(--surface-3);
  font-size: 11.5px;
  font-weight: 750;
  min-width: 0;
}
.fs-dir-note {
  font-size: 10.5px;
  color: var(--text-3);
  padding: 0 6px 2px;
}
.fs-file-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-2);
  border-radius: 7px;
  padding: 5px 8px 5px 14px;
  font-size: 11.5px;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  min-width: 0;
}
.fs-file-btn:hover { background: var(--surface-2); color: var(--text); }
.fs-file-btn.is-active {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--accent);
  font-weight: 700;
}
.fs-file-btn.is-modified { border-left: 2.5px solid var(--custom); }
.fs-file-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fs-kind-tag {
  font-size: 9.5px;
  font-weight: 750;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-3);
  flex-shrink: 0;
}
.fs-kind-tag.k-map { background: var(--ok-soft); border-color: var(--ok-border); color: var(--ok); }
.fs-kind-tag.k-override { background: var(--custom-soft); border-color: var(--custom-border); color: var(--custom); }
.fs-kind-tag.k-md { background: var(--teal-soft); border-color: var(--teal-border); color: var(--teal); }
.fs-kind-tag.k-ptc { background: var(--warn-soft); border-color: var(--warn-border); color: var(--warn); }
.fs-kind-tag.k-boundary { background: var(--danger-soft); border-color: var(--danger-border); color: var(--danger); }

.fs-inspector {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 18px;
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.fs-inspector-meta {
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 11px 13px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}
.fs-path-bar {
  font-size: 12px;
  font-weight: 700;
  color: var(--text);
  overflow-wrap: anywhere;
}

.footer-note {
  max-width: 1480px;
  width: 100%;
  margin: 0 auto 24px;
  padding: 0 20px;
  font-size: 11.5px;
  color: var(--text-3);
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
`;
