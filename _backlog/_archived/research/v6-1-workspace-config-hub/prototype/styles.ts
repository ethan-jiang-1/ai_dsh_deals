/**
 * V6.1 Full-Width Workspace Config Hub Styles (DSH 0.3.0-rc.4 Light/Dark tokens,
 * container queries `@container`, zero external fonts/CDN).
 */
export const PROTO_CSS = `
:root {
  --bg-app: #f6f7f9;
  --bg-sidebar: #f3f4f7;
  --bg-surface: #ffffff;
  --bg-raised: #f8fafc;
  --bg-hover: rgba(15, 23, 42, 0.045);
  --bg-active: rgba(37, 99, 235, 0.10);
  --ink: #0f172a;
  --ink-soft: #334155;
  --muted: #64748b;
  --line: #e2e8f0;
  --line-soft: #edf1f6;
  --brand: #2563eb;
  --brand-hover: #1d4ed8;
  --brand-ink: #ffffff;
  --brand-soft: rgba(37, 99, 235, 0.10);
  --ok: #15803d;
  --ok-soft: rgba(21, 128, 61, 0.11);
  --warn: #b45309;
  --warn-soft: rgba(217, 119, 6, 0.12);
  --danger: #b91c1c;
  --danger-soft: rgba(220, 38, 38, 0.10);
  --shadow-modal: 0 24px 64px rgba(15, 23, 42, 0.22);
  --font: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

html[data-theme="dark"] {
  --bg-app: #111317;
  --bg-sidebar: #161920;
  --bg-surface: #1b1f27;
  --bg-raised: #222732;
  --bg-hover: rgba(255, 255, 255, 0.06);
  --bg-active: rgba(96, 165, 250, 0.18);
  --ink: #f1f5f9;
  --ink-soft: #cbd5e1;
  --muted: #94a3b8;
  --line: #2d3544;
  --line-soft: #252c39;
  --brand: #60a5fa;
  --brand-hover: #3b82f6;
  --brand-ink: #0b1220;
  --brand-soft: rgba(96, 165, 250, 0.16);
  --ok: #4ade80;
  --ok-soft: rgba(74, 222, 128, 0.14);
  --warn: #fbbf24;
  --warn-soft: rgba(251, 191, 36, 0.15);
  --danger: #f87171;
  --danger-soft: rgba(248, 113, 113, 0.16);
  --shadow-modal: 0 28px 72px rgba(0, 0, 0, 0.56);
}

*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; height: 100%; background: var(--bg-app); color: var(--ink); font-family: var(--font); font-size: 14px; line-height: 1.5; -webkit-font-smoothing: antialiased; }
button, input, select { font: inherit; color: inherit; }
.tabular { font-variant-numeric: tabular-nums; }

/* Top prototype control bar */
.proto-bar {
  min-height: 40px; display: flex; align-items: center; justify-content: space-between; gap: 8px 12px;
  flex-wrap: wrap; padding: 6px 14px; border-bottom: 1px solid var(--line); background: var(--bg-surface); font-size: 12px;
}
.proto-bar-left, .proto-bar-right { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; min-width: 0; }
.proto-pill {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: 999px;
  font-size: 11.5px; font-weight: 600; background: var(--brand-soft); color: var(--brand);
}
.proto-ctrl-btn {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 7px;
  border: 1px solid var(--line); background: var(--bg-surface); color: var(--ink-soft);
  font-size: 12px; cursor: pointer; transition: background 0.14s, border-color 0.14s;
}
.proto-ctrl-btn:hover { background: var(--bg-hover); color: var(--ink); }
.proto-ctrl-btn.is-on { border-color: var(--brand); background: var(--brand-soft); color: var(--brand); font-weight: 600; }

/* DSH Shell Frame */
.dsh-frame {
  display: flex; height: calc(100vh - 40px); min-height: 620px; width: 100%; overflow: hidden;
}

/* Left Sidebar */
.dsh-sidebar {
  width: 256px; flex: 0 0 256px; display: flex; flex-direction: column;
  background: var(--bg-sidebar); border-right: 1px solid var(--line); transition: width 0.18s ease, flex-basis 0.18s ease;
  user-select: none;
}
.dsh-sidebar.is-rail { width: 60px; flex-basis: 60px; }
.sb-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 12px 12px 8px;
}
.dsh-sidebar.is-rail .sb-head { justify-content: center; padding: 12px 8px 8px; }
.sb-brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 15px; min-width: 0; }
.sb-brand-mark {
  width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center;
  background: var(--brand-soft); color: var(--brand); flex-shrink: 0;
}
.sb-collapse-btn {
  width: 28px; height: 28px; border-radius: 7px; border: none; background: transparent;
  color: var(--muted); cursor: pointer; display: grid; place-items: center;
}
.sb-collapse-btn:hover { background: var(--bg-hover); color: var(--ink); }

.sb-nav { padding: 4px 10px; display: grid; gap: 4px; }
.dsh-sidebar.is-rail .sb-nav { padding: 4px 8px; }
.sb-new-row { display: flex; gap: 6px; margin-bottom: 4px; }
.sb-new-btn {
  flex: 1; display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px;
  border: 1px solid var(--line); background: var(--bg-surface); color: var(--ink); font-weight: 500;
  cursor: pointer; text-align: left;
}
.sb-new-btn:hover { background: var(--bg-hover); }
.dsh-sidebar.is-rail .sb-new-btn { justify-content: center; padding: 8px; }
.sb-item {
  display: flex; align-items: center; gap: 9px; padding: 8px 10px; border-radius: 9px;
  border: none; background: transparent; color: var(--ink-soft); cursor: pointer; text-align: left; width: 100%;
  font-size: 13.5px; transition: background 0.14s, color 0.14s;
}
.sb-item:hover { background: var(--bg-hover); color: var(--ink); }
.sb-item.is-active { background: var(--bg-active); color: var(--brand); font-weight: 600; }
.dsh-sidebar.is-rail .sb-item { justify-content: center; padding: 9px; }

.sb-section-label {
  padding: 12px 14px 4px; font-size: 11px; font-weight: 600; color: var(--muted); letter-spacing: 0.02em;
}
.sb-sessions { flex: 1; overflow-y: auto; padding: 0 10px; display: flex; flex-direction: column; gap: 2px; }
.sb-session-row {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding: 7px 10px; border-radius: 8px; border: none; background: transparent; color: var(--ink-soft);
  cursor: pointer; text-align: left; font-size: 13px; width: 100%;
}
.sb-session-row:hover { background: var(--bg-hover); color: var(--ink); }
.sb-session-row.is-active { background: var(--bg-active); color: var(--brand); font-weight: 600; }
.sb-session-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-badge-dot { width: 7px; height: 7px; border-radius: 999px; flex-shrink: 0; }
.sb-badge-dot.is-danger { background: var(--danger); }
.sb-badge-dot.is-ok { background: var(--ok); }

/* Bottom-Left Footer: Icon Config Hub Entry (sidebar.footer.action) + More/Settings */
.sb-footer {
  padding: 10px; border-top: 1px solid var(--line); display: grid; gap: 6px; background: var(--bg-sidebar);
}
.dsh-sidebar.is-rail .sb-footer { padding: 8px; justify-items: center; }

.sb-config-btn {
  position: relative;
  display: flex; align-items: center; gap: 10px; width: 100%;
  padding: 9px 10px; border-radius: 11px;
  border: 1px solid var(--line); background: var(--bg-surface);
  color: var(--ink); cursor: pointer; text-align: left;
  transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
}
.sb-config-btn:hover { border-color: color-mix(in srgb, var(--brand) 45%, var(--line)); background: var(--bg-surface); }
.sb-config-btn.is-active {
  border-color: var(--brand); background: var(--brand-soft);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 18%, transparent);
}
.sb-config-icon {
  width: 30px; height: 30px; border-radius: 8px; flex-shrink: 0;
  display: grid; place-items: center; background: var(--brand-soft); color: var(--brand);
}
.sb-config-btn.is-active .sb-config-icon { background: var(--brand); color: var(--brand-ink); }
.sb-config-copy { min-width: 0; flex: 1; display: grid; gap: 1px; }
.sb-config-title { font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
.sb-config-sub { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-config-dot {
  position: absolute; top: 6px; right: 6px; width: 8px; height: 8px; border-radius: 999px;
  background: var(--ok); border: 2px solid var(--bg-surface);
}
.dsh-sidebar.is-rail .sb-config-btn { width: 42px; height: 42px; padding: 0; justify-content: center; }
.dsh-sidebar.is-rail .sb-config-icon { width: 28px; height: 28px; background: transparent; }
.dsh-sidebar.is-rail .sb-config-btn.is-active .sb-config-icon { background: var(--brand); color: var(--brand-ink); }

.sb-more-btn {
  display: flex; align-items: center; gap: 9px; width: 100%; padding: 7px 10px; border-radius: 8px;
  border: none; background: transparent; color: var(--muted); cursor: pointer; font-size: 13px;
}
.sb-more-btn:hover { background: var(--bg-hover); color: var(--ink); }
.dsh-sidebar.is-rail .sb-more-btn { justify-content: center; padding: 8px; width: 42px; }

/* Main Full-Width Panel */
.dsh-main {
  flex: 1; min-width: 0; overflow-y: auto; background: var(--bg-surface); container-type: inline-size;
}
.hub-shell { max-width: 1140px; margin: 0 auto; padding: 20px 28px 40px; display: grid; gap: 18px; }

/* Sticky Config Hub Top Header + 4 Wide Tabs */
.hub-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap;
}
.hub-title-row { display: flex; align-items: center; gap: 10px; }
.hub-title { margin: 0; font-size: 21px; font-weight: 700; letter-spacing: -0.01em; }
.hub-sub { margin: 4px 0 0; font-size: 13px; color: var(--muted); }
.hub-head-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.hub-tabs {
  display: flex; align-items: center; gap: 6px; border-bottom: 1px solid var(--line);
  padding-bottom: 0; overflow-x: auto;
}
.hub-tab {
  position: relative; display: inline-flex; align-items: center; gap: 7px;
  padding: 10px 14px; border: none; background: transparent; color: var(--muted);
  font-size: 13.5px; font-weight: 500; cursor: pointer; white-space: nowrap;
  border-bottom: 2px solid transparent; margin-bottom: -1px; transition: color 0.14s, border-color 0.14s;
}
.hub-tab:hover { color: var(--ink); }
.hub-tab.is-active { color: var(--brand); font-weight: 600; border-bottom-color: var(--brand); }
.hub-tab-count {
  font-size: 11px; padding: 1px 7px; border-radius: 999px; background: var(--bg-raised);
  border: 1px solid var(--line); color: var(--muted);
}
.hub-tab.is-active .hub-tab-count { background: var(--brand-soft); border-color: transparent; color: var(--brand); }

/* Reusable Buttons & Badges */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 7px 13px; border-radius: 9px; border: 1px solid var(--line); background: var(--bg-surface);
  color: var(--ink); font-size: 13px; font-weight: 500; cursor: pointer; white-space: nowrap;
  transition: background 0.14s, border-color 0.14s;
}
.btn:hover { background: var(--bg-hover); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn-primary { background: var(--brand); border-color: var(--brand); color: var(--brand-ink); font-weight: 600; }
.btn-primary:hover { background: var(--brand-hover); border-color: var(--brand-hover); }
.btn-ghost { border-color: transparent; background: transparent; color: var(--ink-soft); }
.btn-ghost:hover { background: var(--bg-hover); color: var(--ink); }

.badge {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: 999px;
  font-size: 11.5px; font-weight: 600; white-space: nowrap;
}
.badge-ok { background: var(--ok-soft); color: var(--ok); }
.badge-warn { background: var(--warn-soft); color: var(--warn); }
.badge-danger { background: var(--danger-soft); color: var(--danger); }
.badge-neutral { background: var(--bg-raised); border: 1px solid var(--line); color: var(--muted); }
.badge-brand { background: var(--brand-soft); color: var(--brand); }

/* Cards & Grids */
.card {
  padding: 16px 18px; border-radius: 13px; border: 1px solid var(--line); background: var(--bg-raised);
  display: grid; gap: 10px; min-width: 0;
}
.card-white { background: var(--bg-surface); }
.card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.card-title { margin: 0; font-size: 15px; font-weight: 650; }
.note { margin: 0; font-size: 12.5px; color: var(--muted); }

/* Tab 1: Common Sources (Boss Zero-Jargon 3x2) */
.local-strip {
  display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
  padding: 14px 18px; border-radius: 13px; border: 1px solid var(--line); background: var(--bg-raised);
}
.local-strip-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.glyph {
  width: 38px; height: 38px; border-radius: 10px; display: grid; place-items: center;
  font-weight: 700; font-size: 15px; color: #fff; flex-shrink: 0;
}
.glyph-local { background: var(--ok-soft); color: var(--ok); }
.glyph-bridge { background: var(--brand-soft); color: var(--brand); font-size: 20px; }

.intake-meta { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: 13px; color: var(--ink-soft); }
.intake-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
@container (max-width: 820px) { .intake-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 560px) { .intake-grid { grid-template-columns: minmax(0, 1fr); } }

.app-card {
  padding: 16px; border-radius: 13px; border: 1px solid var(--line); background: var(--bg-surface);
  display: flex; flex-direction: column; gap: 10px; min-width: 0; transition: border-color 0.14s, box-shadow 0.14s;
}
.app-card.is-on { border-color: color-mix(in srgb, var(--ok) 45%, var(--line)); }
.app-card.is-bridge { border-style: dashed; background: var(--bg-raised); }
.app-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.app-card-title { font-size: 15px; font-weight: 650; }
.app-card-desc { margin: 0; font-size: 12.5px; color: var(--muted); flex: 1; }

/* Tab 2: Lineage (Full-Width 4 KPIs + Responsive 2-Col via @container) */
.kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
@container (max-width: 720px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.kpi-card {
  padding: 14px 16px; border-radius: 12px; border: 1px solid var(--line); background: var(--bg-raised);
  display: grid; gap: 4px; min-width: 0;
}
.kpi-label { font-size: 12px; color: var(--muted); }
.kpi-val { font-size: 24px; font-weight: 700; line-height: 1.15; }
.kpi-meta { font-size: 11.5px; color: var(--muted); }

.lineage-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
@container (max-width: 700px) { .lineage-grid { grid-template-columns: minmax(0, 1fr); } }
.lineage-list { display: grid; gap: 6px; }
.lineage-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 11px; border-radius: 9px; border: 1px solid var(--line-soft); background: var(--bg-surface);
  font-size: 12.5px; min-width: 0;
}
.lineage-file { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.lineage-meta { flex-shrink: 0; font-size: 12px; color: var(--muted); white-space: nowrap; }

/* Tab 3: Business Rules (Full-Width 2-Col Split) */
.rules-split { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); gap: 16px; align-items: start; }
@container (max-width: 820px) { .rules-split { grid-template-columns: minmax(0, 1fr); } }
.field-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
@container (max-width: 560px) { .field-grid { grid-template-columns: minmax(0, 1fr); } }
.field { display: grid; gap: 5px; }
.field label { font-size: 12px; font-weight: 600; color: var(--ink-soft); }
.input {
  width: 100%; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--line);
  background: var(--bg-surface); color: var(--ink); font-size: 13.5px;
}
.input:focus { outline: none; border-color: var(--brand); box-shadow: 0 0 0 2px var(--brand-soft); }
.code-pre {
  margin: 0; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--line);
  background: var(--bg-surface); font-family: var(--mono); font-size: 12px; line-height: 1.55;
  overflow-x: auto; max-height: 360px; color: var(--ink-soft);
}
.alert-box {
  padding: 10px 12px; border-radius: 9px; font-size: 12.5px; font-weight: 500;
}
.alert-danger { background: var(--danger-soft); color: var(--danger); border: 1px solid color-mix(in srgb, var(--danger) 30%, transparent); }
.alert-ok { background: var(--ok-soft); color: var(--ok); border: 1px solid color-mix(in srgb, var(--ok) 30%, transparent); }

/* Tab 4: Advanced & AI Concierge */
.sub-switcher { display: inline-flex; padding: 3px; border-radius: 10px; background: var(--bg-raised); border: 1px solid var(--line); gap: 4px; }
.sub-btn {
  padding: 6px 12px; border-radius: 7px; border: none; background: transparent; color: var(--muted);
  font-size: 12.5px; font-weight: 600; cursor: pointer;
}
.sub-btn.is-active { background: var(--bg-surface); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
.ai-split { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 16px; align-items: start; }
@container (max-width: 820px) { .ai-split { grid-template-columns: minmax(0, 1fr); } }
.chat-box { display: grid; gap: 10px; }
.chat-msg { padding: 10px 12px; border-radius: 10px; font-size: 13px; border: 1px solid var(--line-soft); background: var(--bg-surface); }
.chat-msg.is-user { background: var(--brand-soft); border-color: transparent; }
.chat-row { display: flex; gap: 8px; }
.table-wrap { overflow-x: auto; }
.data-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.data-table th, .data-table td { text-align: left; padding: 7px 9px; border-bottom: 1px solid var(--line-soft); }
.data-table th { font-size: 11.5px; color: var(--muted); font-weight: 600; }

/* Slimmed Native DSH Settings Modal (Real ~780px Total / ~530px Content) */
.modal-backdrop {
  position: fixed; inset: 0; z-index: 60; background: rgba(15, 23, 42, 0.45);
  display: grid; place-items: center; padding: 20px;
}
.settings-modal {
  width: min(780px, 95vw); max-height: 82vh; border-radius: 16px; background: var(--bg-surface);
  border: 1px solid var(--line); box-shadow: var(--shadow-modal); display: flex; flex-direction: column; overflow: hidden;
}
.settings-head {
  display: flex; align-items: center; justify-content: space-between; padding: 14px 18px;
  border-bottom: 1px solid var(--line); font-weight: 650; font-size: 15px;
}
.settings-body { display: flex; flex: 1; min-height: 360px; overflow: hidden; }
.settings-nav {
  width: 196px; flex: 0 0 196px; padding: 12px; border-right: 1px solid var(--line-soft);
  display: flex; flex-direction: column; gap: 4px;
}
.settings-nav-item {
  padding: 8px 10px; border-radius: 8px; font-size: 13px; color: var(--ink-soft);
  display: flex; align-items: center; gap: 8px;
}
.settings-nav-item.is-active { background: var(--bg-raised); color: var(--ink); font-weight: 600; }
.settings-pane { flex: 1; min-width: 0; padding: 18px 20px; overflow-y: auto; display: grid; gap: 14px; align-content: start; }

/* Conversation Preview (to prove clean 2-tab session bar) */
.conv-top {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 12px 24px 0; border-bottom: 1px solid var(--line);
}
.conv-tabs { display: flex; gap: 20px; margin-top: 8px; }
.conv-tab {
  padding: 8px 2px; font-size: 13.5px; font-weight: 500; color: var(--muted);
  border-bottom: 2px solid transparent; cursor: pointer; background: none; border-top: 0; border-left: 0; border-right: 0;
}
.conv-tab.is-active { color: var(--brand); font-weight: 600; border-bottom-color: var(--brand); }
`
