export const V12_CSS = `
:root {
  --bg: #0f1115;
  --bg-elev: #151921;
  --bg-card: #191e28;
  --bg-card-soft: #1d2330;
  --bg-sidebar: #12151c;
  --bg-pill: rgba(255, 255, 255, 0.06);
  --border: rgba(255, 255, 255, 0.09);
  --border-strong: rgba(255, 255, 255, 0.16);
  --text: #edf1f7;
  --text-2: #a5b0c2;
  --text-3: #768297;
  --accent: #3b82f6;
  --accent-soft: rgba(59, 130, 246, 0.14);
  --accent-border: rgba(59, 130, 246, 0.38);
  --teal: #14b8a6;
  --teal-soft: rgba(20, 184, 166, 0.13);
  --ok: #22c55e;
  --ok-soft: rgba(34, 197, 94, 0.13);
  --ok-border: rgba(34, 197, 94, 0.34);
  --warn: #f59e0b;
  --warn-soft: rgba(245, 158, 11, 0.13);
  --warn-border: rgba(245, 158, 11, 0.36);
  --danger: #ef4444;
  --danger-soft: rgba(239, 68, 68, 0.13);
  --danger-border: rgba(239, 68, 68, 0.38);
  --shadow: 0 12px 32px rgba(0, 0, 0, 0.32);
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --font: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

body:not([data-ds-dark-theme]) {
  --bg: #f6f7f9;
  --bg-elev: #ffffff;
  --bg-card: #ffffff;
  --bg-card-soft: #f2f4f8;
  --bg-sidebar: #eef1f6;
  --bg-pill: rgba(15, 23, 42, 0.05);
  --border: rgba(15, 23, 42, 0.09);
  --border-strong: rgba(15, 23, 42, 0.16);
  --text: #111827;
  --text-2: #4b5563;
  --text-3: #6b7280;
  --accent: #2563eb;
  --accent-soft: rgba(37, 99, 235, 0.1);
  --accent-border: rgba(37, 99, 235, 0.32);
  --teal: #0f766e;
  --teal-soft: rgba(15, 118, 110, 0.1);
  --ok: #15803d;
  --ok-soft: rgba(21, 128, 61, 0.1);
  --ok-border: rgba(21, 128, 61, 0.28);
  --warn: #b45309;
  --warn-soft: rgba(245, 158, 11, 0.14);
  --warn-border: rgba(217, 119, 6, 0.35);
  --danger: #b91c1c;
  --danger-soft: rgba(239, 68, 68, 0.1);
  --danger-border: rgba(220, 38, 38, 0.32);
  --shadow: 0 10px 28px rgba(15, 23, 42, 0.09);
}

* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  height: 100%;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font);
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
button, input, textarea, select {
  font-family: inherit;
  color: inherit;
}

.proto-root {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  max-width: 100vw;
  overflow-x: hidden;
}

/* Top prototype switcher bar (clearly separated from product UI) */
.proto-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 8px 14px;
  background: linear-gradient(90deg, rgba(59, 130, 246, 0.12), rgba(20, 184, 166, 0.1));
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
}
.proto-bar-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.proto-bar-label {
  font-weight: 600;
  color: var(--text-2);
  margin-right: 2px;
}
.proto-seg {
  display: inline-flex;
  flex-wrap: wrap;
  max-width: 100%;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 2px;
  gap: 2px;
}
.proto-seg-btn {
  border: none;
  background: transparent;
  color: var(--text-2);
  padding: 4px 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s, color 0.14s;
}
.proto-seg-btn:hover { color: var(--text); }
.proto-seg-btn.is-active {
  background: var(--accent);
  color: #ffffff;
}
.proto-seg-btn.is-legacy.is-active {
  background: #64748b;
  color: #ffffff;
}
.proto-chip-btn {
  border: 1px solid var(--border);
  background: var(--bg-elev);
  color: var(--text-2);
  padding: 4px 9px;
  border-radius: 7px;
  font-size: 12px;
  cursor: pointer;
}
.proto-chip-btn:hover { color: var(--text); border-color: var(--border-strong); }

/* App shell */
.app-shell {
  display: flex;
  flex: 1;
  min-height: calc(100vh - 46px);
  min-width: 0;
}

/* Sidebar */
.sidebar {
  width: 232px;
  flex: 0 0 232px;
  background: var(--bg-sidebar);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  padding: 14px 10px;
  gap: 12px;
  transition: width 0.16s ease, flex-basis 0.16s ease;
}
.sidebar.is-rail {
  width: 64px;
  flex: 0 0 64px;
  align-items: center;
  padding: 14px 8px;
}
.sb-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 4px 8px 8px;
  min-height: 36px;
}
.sb-brand-name {
  font-weight: 700;
  font-size: 15px;
  letter-spacing: 0.01em;
  white-space: nowrap;
}
.sb-brand-sub {
  font-size: 11px;
  color: var(--text-3);
  margin-left: auto;
  white-space: nowrap;
}
.sidebar.is-rail .sb-brand-name,
.sidebar.is-rail .sb-brand-sub,
.sidebar.is-rail .sb-nav-label,
.sidebar.is-rail .sb-nav-badge,
.sidebar.is-rail .sb-section-label,
.sidebar.is-rail .sb-foot-text {
  display: none;
}
.sb-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
}
.sb-nav-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-2);
  padding: 9px 11px;
  border-radius: 10px;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  position: relative;
  transition: background 0.14s, color 0.14s, border-color 0.14s;
}
.sidebar.is-rail .sb-nav-row {
  justify-content: center;
  padding: 10px;
}
.sb-nav-row:hover {
  background: var(--bg-pill);
  color: var(--text);
}
.sb-nav-row.is-active {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--text);
  font-weight: 600;
}
.sb-nav-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
}
.sb-nav-badge {
  margin-left: auto;
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--bg-pill);
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.sb-nav-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  margin-left: auto;
  flex: 0 0 8px;
}
.sb-nav-dot.is-warn { background: var(--warn); }
.sb-nav-dot.is-danger { background: var(--danger); }
.sb-nav-dot.is-ok { background: var(--ok); }
.sidebar.is-rail .sb-nav-dot {
  position: absolute;
  top: 7px;
  right: 7px;
  margin-left: 0;
}
.sb-divider {
  height: 1px;
  background: var(--border);
  margin: 4px 6px;
}
.sb-section-label {
  font-size: 11px;
  color: var(--text-3);
  padding: 2px 11px;
  letter-spacing: 0.04em;
}
.sb-foot {
  margin-top: auto;
  padding: 10px 8px 4px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}
.sb-foot-pill {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-2);
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--ok-soft);
  border: 1px solid var(--ok-border);
}

/* Main workspace */
.main-pane {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--bg);
}
.main-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 22px 28px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elev);
}
.main-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.main-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.main-sub {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: var(--text-2);
  max-width: 740px;
}
.main-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.main-scroll {
  flex: 1;
  padding: 22px 28px 40px;
  max-width: 1180px;
  width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* Common UI primitives */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-card);
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s, border-color 0.14s, transform 0.08s;
}
.btn:hover:not(:disabled) {
  background: var(--bg-card-soft);
  border-color: var(--accent-border);
}
.btn:disabled { opacity: 0.48; cursor: not-allowed; }
.btn-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
}
.btn-primary:hover:not(:disabled) {
  filter: brightness(1.07);
  background: var(--accent);
}
.btn-teal {
  background: var(--teal);
  border-color: var(--teal);
  color: #ffffff;
}
.btn-teal:hover:not(:disabled) {
  filter: brightness(1.06);
  background: var(--teal);
}
.btn-soft {
  background: var(--accent-soft);
  border-color: var(--accent-border);
  color: var(--text);
}
.btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--text-2);
}
.btn-ghost:hover:not(:disabled) {
  background: var(--bg-pill);
  border-color: transparent;
  color: var(--text);
}
.btn-sm { padding: 5px 10px; font-size: 12px; border-radius: 8px; }

.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid var(--border);
  background: var(--bg-pill);
  color: var(--text-2);
  white-space: nowrap;
}
.badge-ok { background: var(--ok-soft); border-color: var(--ok-border); color: var(--ok); }
.badge-warn { background: var(--warn-soft); border-color: var(--warn-border); color: var(--warn); }
.badge-danger { background: var(--danger-soft); border-color: var(--danger-border); color: var(--danger); }
.badge-accent { background: var(--accent-soft); border-color: var(--accent-border); color: var(--accent); }

.card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 18px 20px;
}
.muted { color: var(--text-2); }
.subtle { color: var(--text-3); font-size: 12.5px; }
.tabular { font-variant-numeric: tabular-nums; }
.mono { font-family: var(--mono); font-size: 12px; }

/* Knowledge Map hero summary */
.km-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(260px, 0.85fr);
  gap: 18px;
  padding: 20px 22px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: linear-gradient(135deg, var(--bg-card) 0%, var(--bg-card-soft) 100%);
}
.km-hero-left {
  display: flex;
  gap: 18px;
  align-items: center;
}
.km-ring-wrap {
  position: relative;
  width: 78px;
  height: 78px;
  flex: 0 0 78px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.km-ring-text {
  position: absolute;
  text-align: center;
  line-height: 1.1;
}
.km-ring-num {
  font-size: 19px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.km-ring-unit {
  font-size: 10.5px;
  color: var(--text-3);
  display: block;
  margin-top: 2px;
}
.km-hero-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
}
.km-hero-desc {
  margin: 5px 0 10px;
  color: var(--text-2);
  font-size: 13.5px;
}
.km-hero-stats {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.km-assistant-callout {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 15px 16px;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
}
.km-assistant-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.assistant-avatar {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  background: linear-gradient(135deg, var(--accent), var(--teal));
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 15px;
  flex: 0 0 36px;
}
.km-assistant-say {
  margin: 0;
  font-size: 13px;
  color: var(--text);
}

/* Alert banner (boss language) */
.boss-alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 18px;
  border-radius: var(--radius-md);
  border: 1px solid var(--warn-border);
  background: var(--warn-soft);
}
.boss-alert.is-danger {
  border-color: var(--danger-border);
  background: var(--danger-soft);
}
.boss-alert.is-ok {
  border-color: var(--ok-border);
  background: var(--ok-soft);
}

/* 5 Business Domain Cards */
.km-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: -8px;
}
.km-section-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
}
.km-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.km-domain-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 17px 18px;
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  border: 1px solid var(--border);
  transition: border-color 0.15s, transform 0.12s;
}
.km-domain-card.is-full {
  border-color: var(--ok-border);
}
.km-domain-card.is-partial {
  border-color: var(--warn-border);
}
.km-domain-card.is-paused {
  border-color: var(--danger-border);
}
.km-domain-card.is-span-2 {
  grid-column: 1 / -1;
}
.km-domain-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.km-domain-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}
.km-domain-icon {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
  font-size: 15px;
}
.km-domain-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}
.km-domain-help {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-3);
}
.km-domain-seen {
  font-size: 13px;
  color: var(--text);
  background: var(--bg-card-soft);
  border-radius: 9px;
  padding: 9px 11px;
}
.km-domain-gap {
  font-size: 12.5px;
  color: var(--warn);
  background: var(--warn-soft);
  border: 1px dashed var(--warn-border);
  border-radius: 9px;
  padding: 8px 11px;
}
.km-domain-gap.is-danger {
  color: var(--danger);
  background: var(--danger-soft);
  border-color: var(--danger-border);
}
.km-domain-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 4px;
}
.km-file-pills {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 4px;
}
.km-file-pill {
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--bg-pill);
  border: 1px solid var(--border);
  color: var(--text-2);
}

/* Connected cloud strip */
.cloud-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 18px;
  border-radius: var(--radius-md);
  background: var(--bg-card);
  border: 1px solid var(--ok-border);
}

/* Collapsible ledger details */
.quiet-details {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-card);
  overflow: hidden;
}
.quiet-details > summary {
  list-style: none;
  cursor: pointer;
  padding: 13px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-weight: 600;
  font-size: 13.5px;
}
.quiet-details > summary::-webkit-details-marker { display: none; }
.quiet-details-body {
  padding: 0 16px 16px;
  border-top: 1px solid var(--border);
}
.file-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  margin-top: 10px;
}
.file-table th, .file-table td {
  text-align: left;
  padding: 7px 8px;
  border-bottom: 1px solid var(--border);
}
.file-table th {
  color: var(--text-3);
  font-weight: 600;
  font-size: 11.5px;
}

/* Quiet bottom IT footer entry */
.it-footer-bar {
  margin-top: 12px;
  padding-top: 16px;
  border-top: 1px dashed var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--text-3);
}
.it-footer-link {
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-3);
  font-size: 12px;
  padding: 5px 10px;
  border-radius: 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.it-footer-link:hover {
  color: var(--text);
  background: var(--bg-pill);
  border-color: var(--border);
}

/* UI/UX 1.0 Compact Source Topology & Control Hub */
.compact-topo {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.compact-topo-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.topo-pill-card {
  border: 1px solid var(--border);
  background: var(--bg-card);
  border-radius: var(--radius-md);
  padding: 11px 13px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: border-color 0.14s, background 0.14s, box-shadow 0.14s;
}
.topo-pill-card:hover {
  border-color: var(--border-strong);
  background: var(--bg-card-soft);
}
.topo-pill-card.is-selected {
  border-color: var(--accent);
  background: var(--accent-soft);
  box-shadow: 0 0 0 1px var(--accent-border);
}
.topo-pill-card.is-alert {
  border-color: var(--danger-border);
}
.topo-pill-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.topo-pill-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}
.topo-pill-meta {
  font-size: 11.5px;
  color: var(--text-3);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.topo-flow-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 7px 12px;
  border-radius: 9px;
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-2);
}

/* Active Sources Control Hub */
.hub-panel {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}
.hub-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 13px 18px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elev);
}
.hub-panel-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.offline-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  cursor: pointer;
}
.offline-toggle.is-on {
  border-color: var(--warn-border);
  background: var(--warn-soft);
  color: var(--warn);
  font-weight: 600;
}
.source-list-rows {
  display: flex;
  flex-direction: column;
}
.source-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 18px;
  border-bottom: 1px solid var(--border);
  transition: background 0.12s;
}
.source-row:last-child { border-bottom: none; }
.source-row:hover { background: var(--bg-card-soft); }
.source-row.is-paused { background: var(--danger-soft); }
.source-row.is-warn { background: var(--warn-soft); }
.source-row-left {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  flex: 1;
}
.source-status-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  flex: 0 0 9px;
  background: var(--text-3);
}
.source-status-dot.is-ok { background: var(--ok); }
.source-status-dot.is-warn { background: var(--warn); }
.source-status-dot.is-danger { background: var(--danger); }
.source-row-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.source-row-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.source-row-sub {
  font-size: 12px;
  color: var(--text-3);
}
.source-row-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.undo-popover {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 18px;
  background: var(--warn-soft);
  border-bottom: 1px solid var(--warn-border);
  font-size: 12.5px;
}

/* Unified Intake Workbench (3 Clean Tabs) */
.intake-shell {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}
.intake-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border);
}
.intake-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
}
.intake-tab-btn {
  border: none;
  background: transparent;
  color: var(--text-2);
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.14s, color 0.14s;
}
.intake-tab-btn:hover { color: var(--text); }
.intake-tab-btn.is-active {
  background: var(--accent);
  color: #ffffff;
}
.intake-body {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sub-seg {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
  align-self: flex-start;
}
.sub-seg-btn {
  border: none;
  background: transparent;
  color: var(--text-2);
  padding: 5px 11px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.sub-seg-btn.is-active {
  background: var(--bg-card);
  color: var(--text);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16);
}
.sim-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 13px;
  border-radius: 10px;
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  font-size: 12.5px;
}
.form-two-col {
  display: grid;
  grid-template-columns: minmax(200px, 0.8fr) minmax(260px, 1.4fr);
  gap: 12px;
}

/* OAuth 3-Step Flow */
.oauth-stepper {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  list-style: none;
  padding: 0;
  margin: 0;
}
.oauth-step {
  padding: 8px 11px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-card-soft);
  font-size: 12px;
  color: var(--text-3);
  font-weight: 600;
}
.oauth-step.is-current {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text);
}
.oauth-step.is-done {
  border-color: var(--ok-border);
  background: var(--ok-soft);
  color: var(--ok);
}
.oauth-slot-box {
  padding: 14px 16px;
  border-radius: 11px;
  border: 1px solid var(--border-strong);
  background: var(--bg-card-soft);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* Quiet bottom IT fold bar */
.it-quiet-fold {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-card);
  overflow: hidden;
}
.it-quiet-fold.is-alert {
  border-color: var(--danger-border);
}
.it-quiet-head {
  width: 100%;
  border: none;
  background: transparent;
  padding: 11px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  cursor: pointer;
  color: var(--text-2);
  font-size: 12.5px;
}
.it-quiet-head:hover {
  background: var(--bg-pill);
  color: var(--text);
}

/* Drawer KV details */
.kv-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kv-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 0;
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
}
.kv-row:last-child { border-bottom: none; }
.kv-key { color: var(--text-3); flex: 0 0 auto; }
.kv-val { color: var(--text); text-align: right; word-break: break-all; }

/* DSH Chat Session View (Live Bridge to Data Assistant & Knowledge Map) */
.chat-shell {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  max-width: 960px;
  width: 100%;
  margin: 0 auto;
  padding: 18px 24px 20px;
  gap: 14px;
}
.context-return-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 18px;
  background: var(--accent-soft);
  border-bottom: 1px solid var(--accent-border);
  font-size: 12.5px;
}
.drift-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--ok-soft);
  border: 1px solid var(--ok-border);
  font-size: 12.5px;
}
.chat-messages {
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex: 1;
}
.chat-msg {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 88%;
}
.chat-msg.is-user {
  align-self: flex-end;
  align-items: flex-end;
}
.chat-msg.is-assistant {
  align-self: flex-start;
  width: 100%;
  max-width: 100%;
}
.chat-bubble-user {
  background: var(--accent);
  color: #ffffff;
  padding: 10px 14px;
  border-radius: 14px 14px 4px 14px;
  font-size: 13.5px;
}
.chat-bubble-ai {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.chat-tool-card {
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
  border-radius: 11px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12.5px;
}
.chat-tool-card.is-warn {
  border-color: var(--warn-border);
  background: var(--warn-soft);
}
.chat-tool-card.is-ok {
  border-color: var(--ok-border);
}
.chat-dual-compare {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.chat-dual-box {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 10px 12px;
}
.composer-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--border);
}
.composer-scope-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 7px 11px;
  border-radius: 9px;
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-2);
}
.composer-scope-strip.is-warn {
  background: var(--warn-soft);
  border-color: var(--warn-border);
  color: var(--warn);
}
.composer-box {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
}
.composer-plus-btn {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-card-soft);
  color: var(--text);
  font-size: 17px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 32px;
}
.composer-plus-btn:hover, .composer-plus-btn.is-open {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.composer-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 13.5px;
  outline: none;
}
.plus-popover {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--bg-elev);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.plus-source-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 9px;
  border-radius: 8px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  font-size: 12.5px;
  cursor: pointer;
}
.plus-source-row:hover {
  border-color: var(--accent-border);
}

/* 4-Tier Progressive Disclosure Data Assistant */
.source-topo-card {
  background: linear-gradient(135deg, var(--bg-card) 0%, var(--bg-card-soft) 100%);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.source-topo-flow {
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) auto minmax(220px, 0.95fr);
  gap: 14px;
  align-items: stretch;
}
.source-topo-sources {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.source-node {
  border: 1px solid var(--border);
  background: var(--bg-card);
  border-radius: var(--radius-md);
  padding: 11px 13px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color 0.14s, background 0.14s, transform 0.1s;
}
.source-node:hover {
  border-color: var(--accent-border);
  background: var(--bg-card-soft);
}
.source-node.is-connected {
  border-color: var(--ok-border);
}
.source-node.is-paused {
  border-color: var(--danger-border);
}
.source-node-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.source-node-tag {
  font-size: 11px;
  color: var(--text-3);
  font-weight: 500;
}
.source-topo-arrow {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
  font-size: 11.5px;
  gap: 4px;
  padding: 0 2px;
}
.source-topo-hub {
  border: 1px solid var(--accent-border);
  background: var(--accent-soft);
  border-radius: var(--radius-md);
  padding: 13px 15px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
}
.design-promise-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.design-promise-item {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.5;
}
.design-promise-item strong {
  display: block;
  color: var(--text);
  font-size: 12.5px;
  margin-bottom: 2px;
}
.active-sources-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.active-source-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 11px 14px;
  border-radius: 10px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  font-size: 13px;
}
.active-source-row.is-ok {
  border-color: var(--ok-border);
}
.active-source-row.is-paused {
  border-color: var(--danger-border);
  background: var(--danger-soft);
}
.mcp-simple-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.mcp-simple-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
}
.mcp-simple-input {
  width: 100%;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--bg-card);
  color: var(--text);
  font-size: 13px;
}
.mcp-simple-input:focus {
  outline: none;
  border-color: var(--accent);
}
.tier-stack {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.tier-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.tier-card.is-accent {
  border-color: var(--accent-border);
}
.tier-card.is-future {
  border-style: dashed;
  border-color: var(--border-strong);
  background: linear-gradient(180deg, var(--bg-card) 0%, var(--bg-card-soft) 100%);
}
.tier-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.tier-head-left {
  display: flex;
  align-items: flex-start;
  gap: 11px;
}
.tier-num {
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: var(--accent-soft);
  border: 1px solid var(--accent-border);
  color: var(--accent);
  font-weight: 800;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 28px;
  margin-top: 1px;
}
.tier-num.is-ok {
  background: var(--ok-soft);
  border-color: var(--ok-border);
  color: var(--ok);
}
.tier-num.is-teal {
  background: var(--teal-soft);
  border-color: rgba(20, 184, 166, 0.35);
  color: var(--teal);
}
.tier-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
}
.tier-sub {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--text-2);
}
.tier-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.tier-subcard {
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.office-mini-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 9px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  font-size: 13px;
}
.agent-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.agent-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 14px 15px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.agent-card.is-ready {
  border-color: var(--accent-border);
}
.security-gate-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 13px;
  border-radius: 10px;
  background: var(--ok-soft);
  border: 1px solid var(--ok-border);
  font-size: 12.5px;
}
.it-fold-box {
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  overflow: hidden;
}
.it-fold-box.is-alert {
  border-color: var(--danger-border);
  border-style: solid;
}
.it-fold-head {
  width: 100%;
  border: none;
  background: transparent;
  padding: 14px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  cursor: pointer;
  text-align: left;
}
.it-fold-head:hover {
  background: var(--bg-pill);
}
.it-fold-body {
  padding: 16px 18px 20px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Data Assistant Drawer (Scheme A) & Full Desk (Scheme B) */
.drawer-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(5, 8, 15, 0.56);
  display: flex;
  justify-content: flex-end;
  z-index: 40;
}
.drawer-panel {
  width: min(640px, 100vw);
  height: 100%;
  background: var(--bg-elev);
  border-left: 1px solid var(--border-strong);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.drawer-head {
  padding: 16px 20px;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 18px 20px 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 3 Easy Paths Tabs */
.path-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.path-tab {
  border: 1px solid var(--border);
  background: var(--bg-card);
  border-radius: var(--radius-md);
  padding: 11px 12px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: border-color 0.14s, background 0.14s;
}
.path-tab:hover { border-color: var(--border-strong); }
.path-tab.is-active {
  background: var(--accent-soft);
  border-color: var(--accent-border);
}
.path-tab-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}
.path-tab-desc {
  font-size: 11.5px;
  color: var(--text-2);
}

/* Assistant dialogue & inspection card */
.assistant-bubble {
  display: flex;
  gap: 11px;
  align-items: flex-start;
  padding: 13px 15px;
  border-radius: var(--radius-md);
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
}
.quick-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
.quick-chip {
  border: 1px solid var(--border-strong);
  background: var(--bg-card);
  color: var(--text);
  padding: 6px 11px;
  border-radius: 999px;
  font-size: 12.5px;
  cursor: pointer;
}
.quick-chip:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.quick-chip.is-selected {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
}
.boss-textarea {
  width: 100%;
  min-height: 82px;
  resize: vertical;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid var(--border-strong);
  background: var(--bg-card);
  color: var(--text);
  font-size: 13.5px;
  line-height: 1.5;
}
.boss-textarea:focus {
  outline: none;
  border-color: var(--accent);
}
.inspection-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--radius-md);
  background: var(--bg-card);
  border: 1px solid var(--ok-border);
}
.inspection-check {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--ok-soft);
  font-size: 13px;
}
.inspection-check.is-warn {
  background: var(--warn-soft);
  border: 1px solid var(--warn-border);
}
.inspection-check.is-danger {
  background: var(--danger-soft);
  border: 1px solid var(--danger-border);
}
.sample-table-wrap {
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 9px;
}
.sample-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.sample-table th, .sample-table td {
  padding: 8px 10px;
  text-align: left;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}
.sample-table th {
  background: var(--bg-card-soft);
  color: var(--text-2);
  font-weight: 600;
}

.handoff-box {
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 13px 15px;
  white-space: pre-wrap;
  font-size: 13px;
  line-height: 1.65;
  margin: 0;
}

/* IT Console view */
.it-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 18px;
  background: rgba(100, 116, 139, 0.16);
  border-bottom: 1px solid var(--border-strong);
  font-size: 12.5px;
}
.it-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.it-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.it-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
}
.it-row:last-child { border-bottom: none; }
.code-pre {
  background: var(--bg-card-soft);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 11px 13px;
  font-family: var(--mono);
  font-size: 11.5px;
  overflow-x: auto;
  margin: 8px 0 0;
  white-space: pre;
}

/* Legacy V11 comparison view */
.legacy-callout {
  padding: 12px 16px;
  border-radius: var(--radius-md);
  border: 1px dashed var(--warn-border);
  background: var(--warn-soft);
  font-size: 13px;
}
.legacy-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 10px;
}
.legacy-input {
  width: 100%;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--bg-card-soft);
  color: var(--text);
  font-size: 13px;
}

/* Deals Home & Rules preview cards */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.kpi-card {
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background: var(--bg-card);
  border: 1px solid var(--border);
}
.kpi-label { font-size: 12px; color: var(--text-3); }
.kpi-val { font-size: 20px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
.deal-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.deal-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 15px;
  border-radius: var(--radius-md);
  background: var(--bg-card);
  border: 1px solid var(--border);
}

/* Mobile bottom nav */
.mobile-nav {
  display: none;
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  background: var(--bg-elev);
  border-top: 1px solid var(--border);
  padding: 6px 8px;
  z-index: 30;
  gap: 6px;
}
.mobile-nav-btn {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--text-2);
  padding: 7px 4px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.mobile-nav-btn.is-active {
  background: var(--accent-soft);
  color: var(--accent);
}

@media (max-width: 960px) {
  .km-hero { grid-template-columns: 1fr; }
  .km-grid { grid-template-columns: 1fr; }
  .it-grid { grid-template-columns: 1fr; }
  .compact-topo-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .form-two-col { grid-template-columns: 1fr; }
  .oauth-stepper { grid-template-columns: 1fr; }
  .chat-dual-compare { grid-template-columns: 1fr; }
  .source-topo-flow { grid-template-columns: 1fr; }
  .source-topo-arrow { flex-direction: row; padding: 2px 0; }
  .source-topo-sources { grid-template-columns: 1fr; }
  .design-promise-grid { grid-template-columns: 1fr; }
  .tier-two-col { grid-template-columns: 1fr; }
  .agent-grid { grid-template-columns: 1fr; }
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .path-tabs { grid-template-columns: 1fr; }
  .legacy-form-grid { grid-template-columns: 1fr; }
}

@media (max-width: 680px) {
  .sidebar { display: none; }
  .mobile-nav { display: flex; }
  .main-header { padding: 16px 16px 12px; }
  .main-scroll { padding: 16px 16px 76px; }
  .km-hero-left { flex-direction: column; align-items: flex-start; }
}
`
