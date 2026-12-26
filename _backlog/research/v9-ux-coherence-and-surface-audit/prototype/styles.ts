export const V9_CSS = `
:root, [data-theme="light"] {
  --bg: #f7f8fa;
  --surface: #ffffff;
  --surface-2: #f1f4f8;
  --surface-3: #e5ebf3;
  --sidebar-bg: #eef2f6;
  --ink: #111827;
  --ink-2: #374151;
  --muted: #6b7280;
  --border: #e2e7ef;
  --border-strong: #cbd3e0;
  --brand: #2563eb;
  --brand-soft: #eff6ff;
  --brand-border: #bfdbfe;
  --ok: #15803d;
  --ok-soft: #f0fdf4;
  --ok-border: #bbf7d0;
  --warn: #b45309;
  --warn-soft: #fffbeb;
  --warn-border: #fde68a;
  --danger: #c62828;
  --danger-soft: #fef2f2;
  --danger-border: #fecaca;
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
  --shadow-md: 0 8px 24px rgba(15, 23, 42, 0.09);
  --shadow-lg: 0 16px 40px rgba(15, 23, 42, 0.15);
  --radius: 12px;
  --radius-sm: 8px;
  --sidebar-w: 244px;
  --rightbar-w: 412px;
}

[data-theme="dark"] {
  --bg: #111620;
  --surface: #181e2a;
  --surface-2: #202837;
  --surface-3: #2a3447;
  --sidebar-bg: #0c1017;
  --ink: #f1f5f9;
  --ink-2: #cbd5e1;
  --muted: #8b98ae;
  --border: #263042;
  --border-strong: #37445c;
  --brand: #60a5fa;
  --brand-soft: rgba(96, 165, 250, 0.14);
  --brand-border: rgba(96, 165, 250, 0.36);
  --ok: #4ade80;
  --ok-soft: rgba(74, 222, 128, 0.12);
  --ok-border: rgba(74, 222, 128, 0.32);
  --warn: #fbbf24;
  --warn-soft: rgba(251, 191, 36, 0.12);
  --warn-border: rgba(251, 191, 36, 0.32);
  --danger: #f87171;
  --danger-soft: rgba(248, 113, 113, 0.14);
  --danger-border: rgba(248, 113, 113, 0.34);
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.25);
  --shadow-md: 0 10px 28px rgba(0, 0, 0, 0.40);
  --shadow-lg: 0 18px 48px rgba(0, 0, 0, 0.52);
}

* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; height: 100%; background: var(--bg); color: var(--ink); font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif; font-size: 13.5px; line-height: 1.5; -webkit-font-smoothing: antialiased; }
button, input, select, textarea { font: inherit; color: inherit; }
button { cursor: pointer; }
button:disabled { cursor: not-allowed; opacity: 0.62; }
.tabular { font-variant-numeric: tabular-nums; }

.app-shell { display: flex; height: 100vh; width: 100vw; overflow: hidden; }

/* ===== LEFT SIDEBAR: DISTINCT SLATE RAIL + UNIFIED ROW GRAMMAR ===== */
.sidebar {
  width: var(--sidebar-w);
  flex: 0 0 var(--sidebar-w);
  background: var(--sidebar-bg);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  padding: 14px 12px 12px;
  gap: 8px;
  min-height: 0;
}
.brand-row { display: flex; align-items: center; justify-content: space-between; padding: 2px 4px 4px; gap: 6px; }
.brand-identity { display: inline-flex; align-items: center; gap: 8px; font-size: 15.5px; font-weight: 700; letter-spacing: 0.01em; color: var(--ink); user-select: none; }
.brand-icon { width: 24px; height: 24px; border-radius: 7px; background: var(--brand); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 700; }
.icon-ghost-btn {
  width: 28px; height: 28px; border: 1px solid transparent; background: transparent; border-radius: 8px;
  color: var(--muted); display: inline-flex; align-items: center; justify-content: center;
}
.icon-ghost-btn:hover { background: var(--surface); border-color: var(--border); color: var(--ink); }

.sb-search-btn {
  width: 100%; display: flex; align-items: center; gap: 7px;
  border: 1px solid var(--border); background: var(--surface); border-radius: 9px;
  padding: 6px 10px; font-size: 12.5px; color: var(--muted); text-align: left;
}
.sb-search-btn:hover { border-color: var(--border-strong); color: var(--ink-2); }

.new-session-btn {
  width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border: 1px solid var(--brand); background: var(--brand); color: #fff; border-radius: 9px;
  padding: 8px 12px; font-weight: 600; font-size: 13px; box-shadow: var(--shadow-sm);
}
.new-session-btn:hover { filter: brightness(0.95); }
.new-session-btn.active { box-shadow: 0 0 0 2px var(--brand-border); }

.sb-nav-group { display: flex; flex-direction: column; gap: 2px; margin-top: 2px; }
.nav-item {
  width: 100%; display: flex; align-items: center; gap: 9px; position: relative;
  border: 1px solid transparent; background: transparent; border-radius: 9px; padding: 8px 10px;
  font-size: 13px; color: var(--ink-2); text-align: left;
  transition: background 0.14s ease, color 0.14s ease;
}
.nav-item:hover { background: rgba(255,255,255,0.65); color: var(--ink); }
[data-theme="dark"] .nav-item:hover { background: var(--surface-2); }
.nav-item.active { background: var(--surface); border-color: var(--border); color: var(--ink); font-weight: 650; box-shadow: var(--shadow-sm); }
.nav-item.active::before {
  content: ""; position: absolute; left: 0; top: 7px; bottom: 7px; width: 3px; border-radius: 0 3px 3px 0; background: var(--brand);
}
.nav-item-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; line-height: 1.28; }
.nav-item-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nav-item-sub { font-size: 11px; color: var(--muted); font-weight: 450; display: inline-flex; align-items: center; gap: 5px; margin-top: 2px; }
.nav-dot-ok { width: 6px; height: 6px; border-radius: 50%; background: var(--ok); flex: 0 0 auto; }
.nav-item-count { font-size: 11px; color: var(--muted); padding: 1px 6px; border-radius: 999px; background: var(--surface-3); flex: 0 0 auto; }
.nav-item.active .nav-item-count { background: var(--brand-soft); color: var(--brand); }

.sb-section-label { font-size: 11px; color: var(--muted); padding: 10px 8px 3px; font-weight: 600; }
.sb-sessions { display: flex; flex-direction: column; gap: 2px; overflow-y: auto; flex: 1 1 auto; min-height: 0; }
.sb-session-row {
  width: 100%; border: 1px solid transparent; background: transparent; border-radius: 9px; padding: 8px 10px;
  display: flex; align-items: center; gap: 8px; text-align: left; color: var(--ink-2); font-size: 12.5px; position: relative;
}
.sb-session-row:hover { background: rgba(255,255,255,0.65); color: var(--ink); }
[data-theme="dark"] .sb-session-row:hover { background: var(--surface-2); }
.sb-session-row.active { background: var(--surface); border-color: var(--border); color: var(--ink); font-weight: 600; box-shadow: var(--shadow-sm); }
.sb-session-row.active::before {
  content: ""; position: absolute; left: 0; top: 7px; bottom: 7px; width: 3px; border-radius: 0 3px 3px 0; background: var(--brand);
}
.sb-session-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-update-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--warn); flex: 0 0 auto; }

/* Unified bottom management rows (same clean row grammar as top nav!) */
.sb-bottom-zone {
  border-top: 1px solid var(--border);
  padding-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 0 0 auto;
}

/* Main column */
.main-col { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; position: relative; background: var(--bg); overflow: hidden; }
.topbar {
  min-height: 50px; padding: 8px 22px; border-bottom: 1px solid var(--border);
  background: var(--surface); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  flex: 0 0 auto;
}
.topbar-left, .topbar-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
.topbar-title { font-weight: 650; font-size: 14px; white-space: nowrap; color: var(--ink); }
.topbar-meta { font-size: 12px; color: var(--muted); white-space: nowrap; }
.mobile-menu-btn { display: none; border: 1px solid var(--border); background: var(--surface); border-radius: 8px; padding: 4px 8px; font-size: 13px; }

.chip { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; font-size: 11.5px; font-weight: 550; padding: 2px 8px; border: 1px solid var(--border); background: var(--surface-2); color: var(--ink-2); white-space: nowrap; }
.chip.ok { background: var(--ok-soft); color: var(--ok); border-color: var(--ok-border); }
.chip.warn { background: var(--warn-soft); color: var(--warn); border-color: var(--warn-border); }
.chip.danger { background: var(--danger-soft); color: var(--danger); border-color: var(--danger-border); }
.chip.brand { background: var(--brand-soft); color: var(--brand); border-color: var(--brand-border); }
.chip.muted { background: var(--surface-2); color: var(--muted); border-color: var(--border); }

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  border: 1px solid var(--border-strong); background: var(--surface); color: var(--ink);
  border-radius: 8px; padding: 6px 12px; font-size: 12.5px; font-weight: 550; white-space: nowrap;
}
.btn:hover:not(:disabled) { background: var(--surface-2); }
.btn.primary { background: var(--brand); border-color: var(--brand); color: #fff; }
.btn.primary:hover:not(:disabled) { filter: brightness(0.95); }
.btn.ghost { border-color: transparent; background: transparent; color: var(--ink-2); }
.btn.ghost:hover:not(:disabled) { background: var(--surface-2); }
.btn.sm { padding: 4px 9px; font-size: 12px; border-radius: 7px; }
.btn.toggle-active { border-color: var(--brand-border); background: var(--brand-soft); color: var(--brand); font-weight: 650; }

.page-scroll { flex: 1 1 auto; overflow-y: auto; padding: 20px 28px 40px; min-height: 0; }
.page-inner { max-width: 1080px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }

/* ===== HOME: 3-LAYER EXECUTIVE HIERARCHY ===== */
.home-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.hero-h1 { margin: 0; font-size: 25px; font-weight: 700; letter-spacing: -0.02em; }
.hero-sub { font-size: 13px; color: var(--muted); margin-top: 2px; }
.home-section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.home-section-title { font-size: 13px; font-weight: 650; color: var(--ink-2); display: inline-flex; align-items: center; gap: 6px; }

/* Layer 1: Top-3 Urgent Focus Cards (replaces 3 stacked pancake strips!) */
.urgent-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.urgent-card {
  border: 1px solid var(--border); border-top: 3px solid var(--danger); background: var(--surface);
  border-radius: var(--radius); padding: 13px 15px; box-shadow: var(--shadow-sm);
  display: flex; flex-direction: column; gap: 8px; text-align: left;
  transition: border-color 0.14s ease, transform 0.14s ease;
}
.urgent-card.warn { border-top-color: var(--warn); }
.urgent-card:hover { border-color: var(--brand-border); }
.urgent-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.urgent-metric { font-size: 20px; font-weight: 750; letter-spacing: -0.02em; line-height: 1.15; }
.urgent-metric.danger { color: var(--danger); }
.urgent-metric.warn { color: var(--warn); }
.urgent-name { font-size: 13.5px; font-weight: 650; color: var(--ink); }
.urgent-desc { font-size: 12px; color: var(--muted); line-height: 1.45; }
.urgent-actions { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: auto; padding-top: 4px; border-top: 1px dashed var(--border); font-size: 11.5px; color: var(--brand); font-weight: 600; }

/* Layer 2: 3 Money Wallets with clear visual priority */
.wallet-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.wallet-card { border: 1px solid var(--border); background: var(--surface); border-radius: var(--radius); padding: 16px 18px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column; gap: 6px; }
.wallet-label { font-size: 12px; color: var(--muted); font-weight: 550; }
.wallet-val-row { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.wallet-val { font-size: 28px; font-weight: 750; letter-spacing: -0.02em; line-height: 1.15; }
.wallet-callout { font-size: 12px; font-weight: 650; padding: 2px 7px; border-radius: 6px; }
.wallet-callout.danger { background: var(--danger-soft); color: var(--danger); }
.wallet-callout.warn { background: var(--warn-soft); color: var(--warn); }
.wallet-sub { font-size: 12px; color: var(--muted); }

/* Layer 3: Deal List (zero pill soup, clear 商机 vs 报价 labels!) */
.filter-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.filter-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.pill { border: 1px solid var(--border); background: var(--surface); color: var(--ink-2); border-radius: 999px; padding: 5px 12px; font-size: 12.5px; }
.pill.active { background: var(--ink); border-color: var(--ink); color: var(--surface); font-weight: 600; }

.stage-group { display: flex; flex-direction: column; gap: 8px; }
.stage-head { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 650; color: var(--ink-2); padding-top: 2px; }
.deal-card {
  width: 100%; border: 1px solid var(--border); border-left-width: 3px; background: var(--surface);
  border-radius: 11px; padding: 13px 16px; display: flex; align-items: center; justify-content: space-between; gap: 14px;
  text-align: left; box-shadow: var(--shadow-sm);
}
.deal-card:hover { border-color: var(--brand-border); background: var(--surface-2); }
.deal-card.danger { border-left-color: var(--danger); }
.deal-card.warn { border-left-color: var(--warn); }
.deal-card.ok { border-left-color: var(--ok); }
.deal-card.neutral { border-left-color: var(--border-strong); }
.deal-main { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.deal-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.deal-name { font-weight: 650; font-size: 14px; color: var(--ink); }
.deal-summary { font-size: 12.5px; color: var(--muted); }
.deal-right { text-align: right; flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.deal-amt { font-size: 16px; font-weight: 700; color: var(--ink); }
.deal-sub-amt { font-size: 11.5px; color: var(--muted); }

/* SINGLE-LAYER Deal Drawer */
.drawer-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.30); z-index: 60; display: flex; justify-content: flex-end; }
.drawer {
  width: min(560px, 100vw); height: 100vh; background: var(--surface); border-left: 1px solid var(--border);
  box-shadow: var(--shadow-lg); display: flex; flex-direction: column; overflow: hidden;
}
.drawer-head { padding: 16px 20px; border-bottom: 1px solid var(--border); display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.drawer-kicker { font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 6px; margin-bottom: 4px; flex-wrap: wrap; }
.drawer-title { margin: 0; font-size: 19px; font-weight: 700; }
.drawer-body { flex: 1 1 auto; overflow-y: auto; padding: 18px 20px 32px; display: flex; flex-direction: column; gap: 16px; }
.verdict-box { border: 1px solid var(--border); border-radius: 10px; padding: 11px 14px; font-weight: 600; font-size: 13.5px; display: flex; align-items: center; gap: 8px; }
.verdict-box.danger { border-color: var(--danger-border); background: var(--danger-soft); color: var(--danger); }
.verdict-box.warn { border-color: var(--warn-border); background: var(--warn-soft); color: var(--warn); }
.verdict-box.ok { border-color: var(--ok-border); background: var(--ok-soft); color: var(--ok); }
.verdict-box.neutral { border-color: var(--border); background: var(--surface-2); color: var(--ink); }
.fact-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.fact-tile { border: 1px solid var(--border); background: var(--bg); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; }
.fact-label { font-size: 11.5px; color: var(--muted); }
.fact-main { font-size: 14px; font-weight: 700; }
.fact-sub { font-size: 11.5px; color: var(--muted); }
.ev-card { border: 1px solid var(--border); background: var(--bg); border-radius: 10px; padding: 11px 13px; display: flex; flex-direction: column; gap: 7px; }
.ev-meta { font-size: 11.5px; color: var(--muted); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ev-excerpt { font-size: 12.5px; color: var(--ink); line-height: 1.55; word-break: break-word; }
.ev-kv-grid { display: flex; flex-wrap: wrap; gap: 6px; }
.ev-kv-pill {
  font-size: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 7px;
  padding: 3px 8px; color: var(--ink-2); display: inline-flex; gap: 4px;
}
.ev-kv-pill b { color: var(--muted); font-weight: 500; }
.orig-view-card { border: 1px solid var(--brand-border); background: var(--bg); border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.orig-doc-pre { white-space: pre-wrap; margin: 0; font-size: 12.5px; line-height: 1.65; color: var(--ink); font-family: inherit; }
.orig-highlight { background: var(--warn-soft); border: 1px solid var(--warn-border); border-radius: 4px; padding: 1px 4px; font-weight: 600; }
.table-scroll { width: 100%; overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); }
.clean-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.clean-table th, .clean-table td { padding: 7px 10px; border-bottom: 1px solid var(--border); text-align: left; white-space: nowrap; }
.clean-table th { background: var(--surface-2); color: var(--muted); font-weight: 600; }
.clean-table tr:last-child td { border-bottom: 0; }

/* Config Hub (资料与规程): Active Hero + Quiet Cloud Connectors + Clean Archetype Picker */
.hub-tabs { display: flex; gap: 6px; border-bottom: 1px solid var(--border); padding-bottom: 0; flex-wrap: wrap; }
.hub-tab {
  border: 0; background: transparent; padding: 10px 14px; font-size: 13px; color: var(--muted);
  border-bottom: 2px solid transparent; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
}
.hub-tab:hover { color: var(--ink); }
.hub-tab.active { color: var(--brand); border-bottom-color: var(--brand); font-weight: 650; }
.hub-tab-count { font-size: 11px; padding: 1px 6px; border-radius: 999px; background: var(--surface-2); color: var(--muted); }
.hub-tab.active .hub-tab-count { background: var(--brand-soft); color: var(--brand); }

.panel-card { border: 1px solid var(--border); background: var(--surface); border-radius: var(--radius); padding: 16px 18px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column; gap: 12px; }
.local-hero-card {
  border: 1px solid var(--ok-border); background: linear-gradient(180deg, var(--ok-soft) 0%, var(--surface) 44%);
  border-radius: var(--radius); padding: 18px 20px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column; gap: 14px;
}
.local-stat-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.local-stat-tile { background: var(--surface); border: 1px solid var(--border); border-radius: 9px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
.cloud-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.cloud-row {
  border: 1px solid var(--border); background: var(--bg); border-radius: 10px; padding: 10px 12px;
  display: flex; align-items: center; gap: 10px;
}
.cloud-row-main { flex: 1 1 auto; min-width: 0; }
.source-glyph { width: 28px; height: 28px; border-radius: 8px; color: #fff; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; flex: 0 0 auto; }
.bridge-banner {
  border: 1px solid var(--brand-border); background: var(--brand-soft); border-radius: var(--radius);
  padding: 14px 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}

.arch-grid { display: flex; flex-wrap: wrap; gap: 9px; }
.arch-card {
  flex: 1 1 225px; border: 1px solid var(--border); background: var(--surface); border-radius: 10px; padding: 11px 13px;
  text-align: left; display: flex; flex-direction: column; gap: 5px;
}
.arch-card:hover { border-color: var(--brand-border); }
.arch-card.active { border-color: var(--brand); background: var(--brand-soft); box-shadow: 0 0 0 1px var(--brand); }
.code-id-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.code-num {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700;
  padding: 1px 6px; border-radius: 5px; background: var(--surface-2); color: var(--ink); border: 1px solid var(--border);
  flex: 0 0 auto;
}
.arch-card.active .code-num { background: var(--brand); color: #fff; border-color: var(--brand); }
.code-slug {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.id-copy-btn {
  display: inline-flex; align-items: center; gap: 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; font-weight: 600;
  border: 1px solid var(--border-strong); background: var(--bg); color: var(--ink-2);
  border-radius: 7px; padding: 3px 9px; white-space: nowrap;
}
.id-copy-btn:hover { border-color: var(--brand-border); background: var(--brand-soft); color: var(--brand); }
.id-copy-btn.copied { border-color: var(--ok-border); background: var(--ok-soft); color: var(--ok); }
.param-key-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; font-weight: 500;
  color: var(--muted); background: var(--surface-2); border: 1px solid var(--border); border-radius: 5px; padding: 0 5px;
}
.clause-id-list { display: flex; flex-direction: column; gap: 6px; }
.clause-id-row {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  border: 1px solid var(--border); background: var(--bg); border-radius: 8px; padding: 7px 10px; font-size: 12.5px;
}
.clause-id-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 650;
  border: 1px solid var(--border-strong); background: var(--surface); color: var(--ink);
  border-radius: 6px; padding: 2px 7px; flex: 0 0 auto;
}
.clause-id-pill:hover { border-color: var(--brand-border); color: var(--brand); }
.clause-sev-dot { width: 7px; height: 7px; border-radius: 50%; flex: 0 0 auto; }
.clause-sev-dot.danger { background: var(--danger); }
.clause-sev-dot.warn { background: var(--warn); }
.clause-sev-dot.info { background: var(--brand); }
.wf-id-strip {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 4px;
  border-top: 1px dashed var(--border); font-size: 12px; color: var(--muted);
}
.kpi-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.kpi-box { border: 1px solid var(--border); background: var(--surface); border-radius: 10px; padding: 12px 14px; }
.kpi-box-val { font-size: 21px; font-weight: 750; margin-top: 2px; }
.field-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.field-box { border: 1px solid var(--border); background: var(--bg); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 6px; }
.field-label { display: flex; justify-content: space-between; font-size: 12.5px; font-weight: 600; }
.rule-preview-banner {
  white-space: normal; word-break: break-word; line-height: 1.5;
  border: 1px solid var(--brand-border); background: var(--brand-soft); color: var(--brand);
  border-radius: 9px; padding: 9px 12px; font-size: 12.5px; font-weight: 550;
}
.rule-preview-banner.muted-note { border-color: var(--border); background: var(--surface-2); color: var(--ink-2); }
.input { border: 1px solid var(--border-strong); background: var(--surface); border-radius: 8px; padding: 7px 10px; width: 100%; font-size: 13px; }
.code-pre { background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 12px; font-size: 11.5px; overflow-x: auto; margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.details-box { border: 1px solid var(--border); background: var(--surface); border-radius: 10px; padding: 10px 14px; }
.details-box summary { cursor: pointer; font-weight: 600; font-size: 12.5px; color: var(--ink-2); }

/* ===== SESSION WORKSPACE ===== */
.session-layout { flex: 1 1 auto; display: flex; min-height: 0; overflow: hidden; }
.session-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; overflow: hidden; position: relative; }
.session-topbar {
  padding: 8px 18px; border-bottom: 1px solid var(--border); background: var(--surface);
  display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 50px; flex: 0 0 auto;
}
.session-deal-pill {
  display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border); background: var(--surface-2);
  border-radius: 999px; padding: 4px 11px; font-size: 12px; color: var(--ink-2); max-width: 320px; min-width: 0;
}
.session-deal-pill:hover { border-color: var(--brand-border); background: var(--brand-soft); color: var(--ink); }
.session-capsule-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.view-switch { display: inline-flex; background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 2px; }
.view-switch button { border: 0; background: transparent; padding: 4px 11px; font-size: 12px; border-radius: 6px; color: var(--muted); }
.view-switch button.active { background: var(--surface); color: var(--ink); font-weight: 650; box-shadow: var(--shadow-sm); }

/* Vertically centered Blank Hero (eliminates dead 380px void!) */
.hero-scroll-wrap { flex: 1 1 auto; overflow-y: auto; padding: 24px 24px 28px; display: flex; flex-direction: column; justify-content: center; min-height: 0; }
.hero-center { max-width: 820px; margin: 0 auto; width: 100%; display: flex; flex-direction: column; gap: 16px; }
.hero-greeting { text-align: center; display: flex; flex-direction: column; gap: 6px; align-items: center; }
.hero-greeting h1 { margin: 0; font-size: 24px; font-weight: 750; letter-spacing: -0.02em; }
.pulse-bar {
  border: 1px solid var(--border); background: var(--surface); border-radius: 999px; padding: 7px 16px;
  display: inline-flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap; font-size: 12.5px; box-shadow: var(--shadow-sm);
}
.hero-card-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.hero-card {
  border: 1px solid var(--border); border-top: 3px solid var(--danger); background: var(--surface);
  border-radius: 12px; padding: 14px 15px; display: flex; flex-direction: column; gap: 7px; box-shadow: var(--shadow-sm); text-align: left;
}
.hero-card.warn { border-top-color: var(--warn); }
.hero-card:hover { border-color: var(--brand-border); background: var(--surface-2); }
.hero-card-metric { font-size: 22px; font-weight: 750; letter-spacing: -0.02em; }

/* Composer */
.composer-bar-wrap { padding: 10px 20px 14px; border-top: 1px solid var(--border); background: var(--surface); position: relative; flex: 0 0 auto; }
.composer-box { max-width: 800px; margin: 0 auto; border: 1px solid var(--border-strong); background: var(--bg); border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; position: relative; }
.composer-input { width: 100%; border: 0; background: transparent; outline: none; font-size: 13.5px; resize: none; min-height: 38px; }
.composer-controls { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.composer-left, .composer-right { display: flex; align-items: center; gap: 6px; }
.quick-popover {
  position: absolute; bottom: calc(100% + 10px); left: 0; width: min(340px, 90vw);
  max-height: 290px; overflow-y: auto; z-index: 50;
  border: 1px solid var(--border-strong); background: var(--surface); border-radius: 12px;
  box-shadow: var(--shadow-lg); padding: 8px; display: flex; flex-direction: column; gap: 4px;
}
.quick-popover.open-down { bottom: auto; top: calc(100% + 8px); }
.qp-title { font-size: 11px; font-weight: 650; color: var(--muted); padding: 4px 8px 2px; }
.qp-item { width: 100%; border: 0; background: transparent; border-radius: 8px; padding: 7px 8px; text-align: left; display: flex; flex-direction: column; gap: 1px; }
.qp-item:hover { background: var(--surface-2); }

/* Executive Chat Reply */
.chat-msg { max-width: 800px; margin: 0 auto; width: 100%; display: flex; flex-direction: column; gap: 12px; }
.msg-user { align-self: flex-end; max-width: 78%; background: var(--brand-soft); border: 1px solid var(--brand-border); border-radius: 14px 14px 4px 14px; padding: 10px 14px; font-size: 13.5px; }
.msg-ai { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 15px 17px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column; gap: 11px; }
.ai-verdict-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.ai-num-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.ai-num-cell { border: 1px solid var(--border); background: var(--bg); border-radius: 9px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; }
.ai-cite-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 11.5px; color: var(--muted); }
.drift-banner { max-width: 800px; margin: 12px auto 0; width: 100%; border: 1px solid var(--warn-border); background: var(--warn-soft); border-radius: 10px; padding: 9px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 12.5px; }

/* Decision Desk: Profit Bridge + 3-Path Comparison (ZERO echo of rightbar!) */
.desk-inner { max-width: 900px; margin: 0 auto; display: flex; flex-direction: column; gap: 11px; }
.desk-card { border: 1px solid var(--border); background: var(--surface); border-radius: var(--radius); padding: 12px 15px; box-shadow: var(--shadow-sm); display: flex; flex-direction: column; gap: 9px; }
.bridge-list { display: flex; flex-direction: column; gap: 6px; }
.bridge-row { display: grid; grid-template-columns: 108px 1fr 84px; align-items: center; gap: 10px; font-size: 12px; }
.bridge-label { color: var(--ink-2); font-weight: 550; }
.bridge-track { height: 9px; background: var(--surface-2); border-radius: 999px; overflow: hidden; }
.bridge-fill { height: 100%; border-radius: 999px; }
.bridge-fill.rev { background: var(--brand); }
.bridge-fill.cost { background: #94a3b8; }
.bridge-fill.risk { background: var(--warn); }
.bridge-fill.profit { background: var(--danger); }
.bridge-val { text-align: right; font-weight: 650; color: var(--ink); }

.path-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
.path-card { border: 1px solid var(--border); background: var(--bg); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 5px; }
.path-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.path-margin { font-size: 18px; font-weight: 750; letter-spacing: -0.02em; }

/* Rightbar (伴读台) */
.rightbar {
  width: var(--rightbar-w); flex: 0 0 var(--rightbar-w); border-left: 1px solid var(--border);
  background: var(--surface); display: flex; flex-direction: column; min-height: 0; overflow: hidden;
  box-shadow: -4px 0 18px rgba(15, 23, 42, 0.03);
}
.rb-tabs { display: flex; align-items: center; border-bottom: 1px solid var(--border); padding: 0 10px; gap: 4px; min-height: 46px; flex: 0 0 auto; background: var(--surface); }
.rb-tab {
  border: 0; background: transparent; padding: 11px 9px; font-size: 12.5px; color: var(--muted);
  border-bottom: 2px solid transparent; white-space: nowrap; display: inline-flex; align-items: center; gap: 5px;
}
.rb-tab:hover { color: var(--ink); }
.rb-tab.active { color: var(--brand); border-bottom-color: var(--brand); font-weight: 650; }
.rb-close { margin-left: auto; border: 0; background: transparent; color: var(--muted); padding: 4px 8px; font-size: 16px; border-radius: 6px; line-height: 1; }
.rb-close:hover { background: var(--surface-2); color: var(--ink); }
.rb-body { flex: 1 1 auto; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 11px; min-height: 0; }
.rb-terms-strip { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.rb-term-card {
  border: 1px solid var(--border); background: var(--bg); border-radius: 9px; padding: 7px 8px;
  display: flex; flex-direction: column; gap: 2px;
}
.rb-term-card.warn { border-color: var(--warn-border); background: var(--warn-soft); }
.rb-term-card.ok { border-color: var(--ok-border); background: var(--ok-soft); }
.rb-term-val { font-size: 12.5px; font-weight: 700; color: var(--warn); }
.rb-term-card.ok .rb-term-val { color: var(--ok); }
.rb-term-rule { font-size: 10.5px; color: var(--muted); }
.rb-must-list { display: flex; flex-direction: column; gap: 6px; }
.rb-must-item { display: flex; align-items: flex-start; gap: 7px; font-size: 12px; line-height: 1.45; }
.rb-must-num {
  width: 17px; height: 17px; border-radius: 999px; background: var(--danger-soft); color: var(--danger);
  border: 1px solid var(--danger-border); font-size: 10.5px; font-weight: 700;
  display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; margin-top: 1px;
}
.rb-must-text { min-width: 0; color: var(--ink-2); }
.rb-must-text strong { color: var(--ink); }

.rb-peek-tray { flex: 0 0 auto; border-top: 1px solid var(--border); background: var(--bg); padding: 10px 12px; }
.rb-context-card { border: 1px solid var(--border); background: var(--bg); border-radius: 11px; padding: 10px 12px; display: flex; flex-direction: column; gap: 7px; }
.rb-context-head { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 650; color: var(--ink-2); }
.rb-ask-list { display: flex; flex-direction: column; gap: 6px; }
.rb-ask-chip {
  width: 100%; border: 1px solid var(--border); background: var(--surface); border-radius: 9px;
  padding: 7px 10px; font-size: 12px; color: var(--ink-2); text-align: left;
  display: flex; align-items: center; gap: 7px; transition: border-color 0.14s ease, background 0.14s ease;
}
.rb-ask-chip:hover { border-color: var(--brand-border); background: var(--brand-soft); color: var(--ink); }
.rb-ask-chip span { flex: 1 1 auto; min-width: 0; }

.rb-file-group { display: flex; flex-direction: column; gap: 5px; }
.rb-group-head { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 650; color: var(--muted); padding: 2px 2px 1px; }
.rb-file-row {
  width: 100%; border: 1px solid var(--border); background: var(--bg); border-radius: 8px;
  padding: 7px 9px; font-size: 12px; display: flex; align-items: center; gap: 8px; text-align: left; color: var(--ink-2);
}
.rb-file-row:hover { border-color: var(--brand-border); background: var(--surface-2); color: var(--ink); }
.rb-file-row.active { border-color: var(--brand); background: var(--brand-soft); color: var(--ink); }
.rb-file-text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; line-height: 1.28; }
.rb-file-title { font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rb-file-path { font-size: 10.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rb-peek-card {
  border: 1px solid var(--brand-border); background: var(--surface); border-radius: 10px; padding: 10px 12px;
  display: flex; flex-direction: column; gap: 5px; box-shadow: var(--shadow-sm); flex: 0 0 auto;
}
.rb-peek-excerpt { font-size: 12px; line-height: 1.55; color: var(--ink-2); margin: 0; max-height: 90px; overflow-y: auto; white-space: pre-wrap; word-break: break-word; }

.rb-footer {
  flex: 0 0 auto; border-top: 1px solid var(--border); background: var(--surface);
  padding: 10px 12px 11px; display: flex; flex-direction: column; gap: 7px;
  box-shadow: 0 -4px 14px rgba(15, 23, 42, 0.04);
}
.rb-dock-cta {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  border: 1px solid var(--border); background: var(--bg); border-radius: 10px; padding: 8px 10px;
}
.rb-dock-summary { display: flex; align-items: center; gap: 8px; min-width: 0; }
.rb-dock-summary-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.rb-dock-summary-main { font-size: 12.5px; font-weight: 700; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rb-dock-summary-sub { font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rb-dock-btns { display: flex; align-items: center; gap: 5px; flex: 0 0 auto; }
.rb-icon-badge {
  width: 26px; height: 26px; border-radius: 7px; display: inline-flex; align-items: center; justify-content: center;
  background: var(--brand-soft); color: var(--brand); border: 1px solid var(--brand-border); flex: 0 0 auto;
}
.rb-icon-badge.danger { background: var(--danger-soft); color: var(--danger); border-color: var(--danger-border); }
.rb-icon-badge.ok { background: var(--ok-soft); color: var(--ok); border-color: var(--ok-border); }
.rb-icon-badge.warn { background: var(--warn-soft); color: var(--warn); border-color: var(--warn-border); }
.rb-trust-line { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 10.5px; color: var(--muted); padding: 0 2px; }
.rb-svg { flex: 0 0 auto; display: block; }

.ruler { position: relative; height: 10px; border-radius: 999px; background: linear-gradient(90deg, var(--danger-soft) 0%, var(--danger-soft) 25%, var(--warn-soft) 25%, var(--warn-soft) 55%, var(--ok-soft) 55%, var(--ok-soft) 100%); border: 1px solid var(--border); margin: 10px 0 6px; }
.ruler-pin { position: absolute; top: -4px; width: 4px; height: 16px; border-radius: 2px; background: var(--brand); transform: translateX(-50%); }
.ruler-tick { position: absolute; top: 0; width: 2px; height: 10px; background: var(--ink-2); opacity: 0.45; }

/* Search Modal & Native Settings Sheet */
.modal-backdrop {
  position: fixed; inset: 0; background: rgba(15, 23, 42, 0.34); z-index: 80;
  display: flex; align-items: flex-start; justify-content: center; padding: 12vh 16px 24px;
}
.cmd-modal {
  width: min(520px, 100%); background: var(--surface); border: 1px solid var(--border-strong);
  border-radius: 14px; box-shadow: var(--shadow-lg); overflow: hidden; display: flex; flex-direction: column;
}
.cmd-input-row { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--border); }
.cmd-input { flex: 1 1 auto; border: 0; background: transparent; outline: none; font-size: 14px; }
.cmd-list { max-height: 360px; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 3px; }
.cmd-group-label { font-size: 11px; font-weight: 650; color: var(--muted); padding: 6px 8px 2px; }
.cmd-row {
  width: 100%; border: 0; background: transparent; border-radius: 8px; padding: 8px 10px;
  display: flex; align-items: center; gap: 8px; text-align: left; font-size: 13px; color: var(--ink-2);
}
.cmd-row:hover { background: var(--brand-soft); color: var(--ink); }
.cmd-row-main { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cmd-row-sub { font-size: 11.5px; color: var(--muted); flex: 0 0 auto; }

.mobile-bottom-nav { display: none; }

@media (max-width: 1024px) {
  .urgent-grid, .wallet-grid, .hero-card-grid, .path-grid { grid-template-columns: 1fr; }
  .kpi-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cloud-list, .local-stat-row, .ai-num-grid { grid-template-columns: 1fr; }
}

@media (max-width: 720px) {
  .sidebar { display: none; }
  .sidebar.mobile-open { display: flex; position: fixed; inset: 0 auto 0 0; z-index: 70; box-shadow: var(--shadow-lg); }
  .mobile-menu-btn { display: inline-flex; }
  .desktop-only-meta { display: none; }
  .page-scroll { padding: 14px 14px 78px; }
  .hub-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; border-bottom: 0; padding-bottom: 4px; }
  .hub-tab { border: 1px solid var(--border); border-radius: 9px; padding: 8px 8px; justify-content: center; font-size: 12px; background: var(--surface); }
  .hub-tab.active { border-color: var(--brand); background: var(--brand-soft); }
  .field-grid { grid-template-columns: 1fr; }
  .arch-card { flex: 1 1 150px; }
  .rightbar { position: fixed; inset: 0 0 0 auto; width: 100vw; z-index: 65; }
  .drawer { width: 100vw; }
  .composer-bar-wrap { padding: 8px 12px 66px; }
  .mobile-bottom-nav {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
    position: fixed; left: 0; right: 0; bottom: 0; height: 54px; z-index: 48;
    background: var(--surface); border-top: 1px solid var(--border);
    padding: 4px 8px; gap: 4px; box-shadow: 0 -2px 12px rgba(15, 23, 42, 0.06);
  }
  .mobile-nav-btn {
    border: 0; background: transparent; border-radius: 8px; color: var(--muted);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
    font-size: 11px; font-weight: 550;
  }
  .mobile-nav-btn.active { background: var(--brand-soft); color: var(--brand); font-weight: 650; }
}
`
