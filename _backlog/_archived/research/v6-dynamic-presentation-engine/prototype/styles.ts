/**
 * V6 Adaptive Presentation Engine Stylesheet:
 * - Mirrors DSH `--dsw-alias-*` light/dark tokens via global `:root` `--dbt-*`
 * - Uses `container-type: inline-size` on `.v6-canvas-root` for true zero-overflow adaptation
 *   across narrow dual-sidebar panes (~540px), wide full-canvas (~1080px), and 390px mobile.
 */
export const PROTO_CSS = `
:root,
html[data-theme="light"] {
  --dbt-bg: #f6f7f9;
  --dbt-surface: #ffffff;
  --dbt-raised: #f8fafc;
  --dbt-layer2: #f1f5f9;
  --dbt-ink: #0f172a;
  --dbt-muted: #526071;
  --dbt-subtle: #64748b;
  --dbt-line: #e2e8f0;
  --dbt-line-soft: #eef2f6;
  --dbt-brand: #2563eb;
  --dbt-brand-soft: rgba(37, 99, 235, 0.10);
  --dbt-success: #0f766e;
  --dbt-success-soft: rgba(15, 118, 110, 0.11);
  --dbt-warn: #b45309;
  --dbt-warn-soft: rgba(180, 83, 9, 0.12);
  --dbt-danger: #c81e1e;
  --dbt-danger-soft: rgba(200, 30, 30, 0.11);
  --dbt-shadow: 0 1px 2px rgba(15, 23, 42, 0.05), 0 8px 24px rgba(15, 23, 42, 0.05);
  --dbt-radius: 14px;
  --dbt-font: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
  --dbt-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

html[data-theme="dark"] {
  --dbt-bg: #0f131a;
  --dbt-surface: #151b24;
  --dbt-raised: #1b222e;
  --dbt-layer2: #222b3a;
  --dbt-ink: #f1f5f9;
  --dbt-muted: #9aa7b8;
  --dbt-subtle: #7f8ea3;
  --dbt-line: #2a3446;
  --dbt-line-soft: #212a38;
  --dbt-brand: #60a5fa;
  --dbt-brand-soft: rgba(96, 165, 250, 0.16);
  --dbt-success: #2dd4bf;
  --dbt-success-soft: rgba(45, 212, 191, 0.15);
  --dbt-warn: #fbbf24;
  --dbt-warn-soft: rgba(251, 191, 36, 0.16);
  --dbt-danger: #f87171;
  --dbt-danger-soft: rgba(248, 113, 113, 0.16);
  --dbt-shadow: 0 1px 3px rgba(0, 0, 0, 0.35), 0 10px 28px rgba(0, 0, 0, 0.35);
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  height: 100%;
  background: var(--dbt-bg);
  color: var(--dbt-ink);
  font-family: var(--dbt-font);
  font-size: 13px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.v6-tabular { font-variant-numeric: tabular-nums; }

/* App frame */
.v6-app {
  display: grid;
  grid-template-rows: auto 1fr;
  height: 100vh;
  overflow: hidden;
}
.v6-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 16px;
  background: var(--dbt-surface);
  border-bottom: 1px solid var(--dbt-line);
}
.v6-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.v6-brand-mark {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(135deg, #2563eb, #0f766e);
  color: #fff;
  font-weight: 700;
  font-size: 13px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.v6-brand-title { font-weight: 700; font-size: 14px; }
.v6-brand-sub { font-size: 11px; color: var(--dbt-muted); }

.v6-surface-tabs {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: var(--dbt-layer2);
  border: 1px solid var(--dbt-line);
}
.v6-stab {
  border: none;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: 7px;
  cursor: pointer;
  white-space: nowrap;
}
.v6-stab.is-active {
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.v6-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.v6-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: 8px;
  padding: 5px 10px;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  white-space: nowrap;
}
.v6-btn:hover { border-color: var(--dbt-brand); color: var(--dbt-brand); }
.v6-btn-primary {
  background: var(--dbt-brand);
  border-color: var(--dbt-brand);
  color: #fff;
}
.v6-btn-primary:hover { filter: brightness(1.06); color: #fff; }
.v6-btn-ghost { background: transparent; border-color: transparent; color: var(--dbt-muted); }
.v6-btn-ghost:hover { background: var(--dbt-layer2); color: var(--dbt-ink); border-color: transparent; }
.v6-btn-outline { background: transparent; border-color: var(--dbt-line); }

/* Shell layout */
.v6-shell {
  display: grid;
  grid-template-columns: 276px minmax(0, 1fr);
  min-height: 0;
  overflow: hidden;
}
.v6-shell.with-right {
  grid-template-columns: 276px minmax(0, 1fr) 368px;
}

.v6-left {
  background: var(--dbt-surface);
  border-right: 1px solid var(--dbt-line);
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.v6-left-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--dbt-muted);
  padding: 2px 4px;
}
.v6-deal-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.v6-deal-item {
  width: 100%;
  text-align: left;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  border-radius: 10px;
  padding: 9px 10px;
  cursor: pointer;
  color: var(--dbt-ink);
  font: inherit;
  display: grid;
  gap: 4px;
  transition: border-color 120ms ease, background 120ms ease;
}
.v6-deal-item:hover { border-color: var(--dbt-brand); }
.v6-deal-item.is-active {
  background: var(--dbt-brand-soft);
  border-color: var(--dbt-brand);
}
.v6-deal-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.v6-deal-item-name {
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.35;
}
.v6-deal-item-meta {
  font-size: 11px;
  color: var(--dbt-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.v6-coverage-box {
  margin-top: auto;
  padding: 10px;
  border-radius: 10px;
  border: 1px dashed var(--dbt-line);
  background: var(--dbt-raised);
  font-size: 11.5px;
  color: var(--dbt-muted);
  display: grid;
  gap: 4px;
}
.v6-coverage-box strong { color: var(--dbt-ink); font-size: 12px; }

/* Main & Right panes */
.v6-center {
  min-width: 0;
  overflow-y: auto;
  padding: 16px clamp(12px, 2.5vw, 24px) 32px;
}
.v6-right {
  min-width: 0;
  background: var(--dbt-surface);
  border-left: 1px solid var(--dbt-line);
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.v6-right-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--dbt-line-soft);
}
.v6-right-head strong { font-size: 13px; }

/* Canvas & Widgets (container-type: inline-size for narrow/wide responsiveness) */
.v6-canvas-root {
  container-type: inline-size;
  width: 100%;
  max-width: 1040px;
  margin: 0 auto;
}
.v6-canvas-stack {
  display: grid;
  gap: 14px;
}
.v6-card {
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  border-radius: var(--dbt-radius);
  padding: 14px 16px;
  box-shadow: var(--dbt-shadow);
  display: grid;
  gap: 12px;
  min-width: 0;
}
.v6-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.v6-card-title { margin: 0; font-size: 13.5px; font-weight: 700; }
.v6-card-sub { font-size: 11.5px; color: var(--dbt-muted); margin-top: 2px; }
.v6-card-note { font-size: 12px; color: var(--dbt-muted); background: var(--dbt-raised); padding: 8px 10px; border-radius: 8px; }

/* Badges & Tones */
.v6-badge-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.v6-verdict-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.v6-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.is-danger { color: var(--dbt-danger); }
.is-warn { color: var(--dbt-warn); }
.is-success { color: var(--dbt-success); }
.is-brand { color: var(--dbt-brand); }
.is-neutral { color: var(--dbt-muted); }

.v6-verdict-pill.is-danger, .v6-tag.is-danger { background: var(--dbt-danger-soft); color: var(--dbt-danger); }
.v6-verdict-pill.is-warn, .v6-tag.is-warn { background: var(--dbt-warn-soft); color: var(--dbt-warn); }
.v6-verdict-pill.is-success, .v6-tag.is-success { background: var(--dbt-success-soft); color: var(--dbt-success); }
.v6-verdict-pill.is-brand, .v6-tag.is-brand { background: var(--dbt-brand-soft); color: var(--dbt-brand); }
.v6-verdict-pill.is-neutral, .v6-tag.is-neutral { background: var(--dbt-layer2); color: var(--dbt-muted); }

/* Hero */
.v6-hero { border-top: 3px solid var(--dbt-brand); }
.v6-hero.is-danger { border-top-color: var(--dbt-danger); color: var(--dbt-ink); }
.v6-hero.is-warn { border-top-color: var(--dbt-warn); color: var(--dbt-ink); }
.v6-hero.is-success { border-top-color: var(--dbt-success); color: var(--dbt-ink); }
.v6-hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.v6-hero-title-group { display: grid; gap: 5px; min-width: 0; }
.v6-deal-title { margin: 0; font-size: 17px; font-weight: 700; line-height: 1.3; }
.v6-deal-sub { font-size: 12px; color: var(--dbt-muted); }
.v6-verdict-reason { margin: 0; font-size: 13px; color: var(--dbt-ink); }
.v6-fallback-note {
  font-size: 12px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dbt-warn-soft);
  color: var(--dbt-ink);
  border-left: 3px solid var(--dbt-warn);
}
.v6-delta-banner {
  font-size: 12px;
  font-weight: 600;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--dbt-brand-soft);
  color: var(--dbt-brand);
}
.v6-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.v6-kpi-cell {
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  border-radius: 10px;
  padding: 10px 12px;
  display: grid;
  gap: 2px;
  min-width: 0;
}
.v6-kpi-label { font-size: 11px; color: var(--dbt-muted); }
.v6-kpi-val { font-size: 18px; font-weight: 700; line-height: 1.25; }
.v6-kpi-delta { font-size: 11px; font-weight: 600; color: var(--dbt-brand); }
.v6-kpi-sub { font-size: 11px; color: var(--dbt-subtle); }

.v6-lens-switcher {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px solid var(--dbt-line-soft);
}
.v6-lens-label { font-size: 11.5px; color: var(--dbt-muted); font-weight: 600; }
.v6-lens-chip {
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  color: var(--dbt-muted);
  border-radius: 999px;
  padding: 3px 9px;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.v6-lens-chip:hover { border-color: var(--dbt-brand); color: var(--dbt-brand); }
.v6-lens-chip.is-active { background: var(--dbt-brand-soft); border-color: var(--dbt-brand); color: var(--dbt-brand); }

/* Threshold Ruler (fluid legend guarantees zero overlap) */
.v6-ruler-track {
  position: relative;
  height: 16px;
  border-radius: 999px;
  overflow: visible;
  background: var(--dbt-layer2);
  margin: 6px 0 4px;
}
.v6-ruler-zone {
  position: absolute;
  top: 0;
  bottom: 0;
  opacity: 0.25;
}
.v6-ruler-zone:first-child { border-radius: 999px 0 0 999px; }
.v6-ruler-zone:nth-child(3) { border-radius: 0 999px 999px 0; }
.v6-ruler-zone.is-danger { background: var(--dbt-danger); }
.v6-ruler-zone.is-warn { background: var(--dbt-warn); }
.v6-ruler-zone.is-success { background: var(--dbt-success); }
.v6-ruler-tick {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 2px;
  transform: translateX(-1px);
  border-radius: 2px;
}
.v6-ruler-tick.is-floor { background: var(--dbt-danger); }
.v6-ruler-tick.is-target { background: var(--dbt-success); }
.v6-ruler-marker {
  position: absolute;
  top: 50%;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  border: 2px solid var(--dbt-surface);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}
.v6-ruler-marker.is-current.is-danger { background: var(--dbt-danger); }
.v6-ruler-marker.is-current.is-warn { background: var(--dbt-warn); }
.v6-ruler-marker.is-current.is-success { background: var(--dbt-success); }
.v6-ruler-marker.is-current.is-neutral, .v6-ruler-marker.is-current.is-brand { background: var(--dbt-brand); }
.v6-ruler-marker.is-stress {
  width: 10px;
  height: 10px;
  background: #9333ea;
  border-radius: 2px;
  transform: translate(-50%, -50%) rotate(45deg);
}
.v6-ruler-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  font-size: 11.5px;
  color: var(--dbt-muted);
}
.v6-ruler-legend > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.v6-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.v6-dot.is-floor { background: var(--dbt-danger); }
.v6-dot.is-target { background: var(--dbt-success); }
.v6-dot.is-stress { background: #9333ea; border-radius: 2px; }

/* Lever Sandbox */
.v6-preset-row { display: flex; flex-wrap: wrap; gap: 8px; }
.v6-preset-btn {
  display: grid;
  text-align: left;
  gap: 2px;
  padding: 7px 11px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  cursor: pointer;
  font: inherit;
}
.v6-preset-btn:hover { border-color: var(--dbt-brand); background: var(--dbt-brand-soft); }
.v6-preset-btn strong { font-size: 12px; }
.v6-preset-btn span { font-size: 11px; color: var(--dbt-muted); }

.v6-levers-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}
.v6-lever-item {
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  border-radius: 10px;
  padding: 10px 12px;
  display: grid;
  gap: 7px;
}
.v6-lever-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.v6-lever-label { font-size: 12px; font-weight: 600; }
.v6-lever-vals { display: inline-flex; align-items: baseline; gap: 6px; }
.v6-lever-base { font-size: 11px; color: var(--dbt-subtle); }
.v6-range { width: 100%; accent-color: var(--dbt-brand); cursor: pointer; margin: 0; }
.v6-chip-row { display: flex; flex-wrap: wrap; gap: 5px; }
.v6-mini-chip {
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  color: var(--dbt-muted);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.v6-mini-chip.is-active, .v6-mini-chip:hover { border-color: var(--dbt-brand); color: var(--dbt-brand); font-weight: 600; }

.v6-toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.v6-toggle-btn.is-on { border-color: var(--dbt-success); background: var(--dbt-success-soft); color: var(--dbt-success); }
.v6-toggle-btn.is-off { border-color: var(--dbt-danger); background: var(--dbt-danger-soft); color: var(--dbt-danger); }
.v6-toggle-dot { width: 10px; height: 10px; border-radius: 50%; background: currentColor; flex-shrink: 0; }

/* Structure Waterfall */
.v6-wf-list { display: grid; gap: 9px; }
.v6-wf-row { display: grid; gap: 4px; padding: 6px 8px; border-radius: 8px; background: var(--dbt-raised); }
.v6-wf-row.is-unlocked { border: 1px dashed var(--dbt-warn); }
.v6-wf-meta { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.v6-wf-label { font-size: 12px; font-weight: 600; }
.v6-wf-right { display: inline-flex; gap: 8px; align-items: baseline; font-size: 12px; }
.v6-wf-share { font-size: 11px; color: var(--dbt-muted); }
.v6-wf-bar-bg { height: 7px; border-radius: 999px; background: var(--dbt-layer2); overflow: hidden; }
.v6-wf-bar-fill { height: 100%; border-radius: 999px; }
.v6-wf-bar-fill.is-danger { background: var(--dbt-danger); }
.v6-wf-bar-fill.is-warn { background: var(--dbt-warn); }
.v6-wf-bar-fill.is-success { background: var(--dbt-success); }
.v6-wf-bar-fill.is-brand { background: var(--dbt-brand); }
.v6-wf-bar-fill.is-neutral { background: var(--dbt-subtle); }
.v6-wf-note { font-size: 11px; color: var(--dbt-muted); }

/* Cashflow Timeline */
.v6-cf-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(115px, 1fr));
  gap: 10px;
}
.v6-cf-node {
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  border-radius: 10px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 4px;
}
.v6-cf-day { font-size: 11px; font-weight: 700; color: var(--dbt-muted); }
.v6-cf-bar-area {
  height: 54px;
  width: 22px;
  background: var(--dbt-layer2);
  border-radius: 6px;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
  padding: 2px;
}
.v6-cf-bar { width: 100%; border-radius: 4px; }
.v6-cf-bar.is-danger { background: var(--dbt-danger); }
.v6-cf-bar.is-warn { background: var(--dbt-warn); }
.v6-cf-bar.is-success { background: var(--dbt-success); }
.v6-cf-bar.is-brand { background: var(--dbt-brand); }
.v6-cf-cum { font-size: 13px; }
.v6-cf-delta { font-size: 11px; color: var(--dbt-muted); }
.v6-cf-label { font-size: 11.5px; font-weight: 600; }

/* Sensitivity Matrix */
.v6-matrix-wrap { width: 100%; overflow-x: auto; }
.v6-matrix { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.v6-matrix th, .v6-matrix td {
  border: 1px solid var(--dbt-line);
  padding: 6px 8px;
  text-align: center;
}
.v6-matrix th { background: var(--dbt-raised); font-weight: 600; color: var(--dbt-muted); white-space: nowrap; }
.v6-mcell.is-success { background: var(--dbt-success-soft); color: var(--dbt-success); font-weight: 600; }
.v6-mcell.is-warn { background: var(--dbt-warn-soft); color: var(--dbt-warn); font-weight: 600; }
.v6-mcell.is-danger { background: var(--dbt-danger-soft); color: var(--dbt-danger); font-weight: 600; }
.v6-mcell.is-current { outline: 2px solid var(--dbt-ink); outline-offset: -2px; font-weight: 700; }

/* Clause Guard (horizontal flex prevents vertical character stacking!) */
.v6-stress-alert {
  padding: 10px 12px;
  border-radius: 10px;
  border-left: 3px solid var(--dbt-danger);
  background: var(--dbt-danger-soft);
  color: var(--dbt-ink);
  display: grid;
  gap: 4px;
}
.v6-stress-alert.is-warn { border-left-color: var(--dbt-warn); background: var(--dbt-warn-soft); }
.v6-stress-alert.is-brand { border-left-color: var(--dbt-brand); background: var(--dbt-brand-soft); }
.v6-stress-alert p { margin: 0; font-size: 12px; }
.v6-clause-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.v6-clause-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dbt-raised);
}
.v6-clause-tag {
  flex-shrink: 0;
  white-space: nowrap;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
}
.v6-clause-tag.is-danger { background: var(--dbt-danger-soft); color: var(--dbt-danger); }
.v6-clause-tag.is-warn { background: var(--dbt-warn-soft); color: var(--dbt-warn); }
.v6-clause-tag.is-brand { background: var(--dbt-brand-soft); color: var(--dbt-brand); }
.v6-clause-text { font-size: 12.5px; color: var(--dbt-ink); min-width: 0; }

/* Evidence & Unknowns */
.v6-ev-list { display: grid; gap: 8px; }
.v6-ev-row {
  width: 100%;
  text-align: left;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  border-radius: 9px;
  padding: 9px 11px;
  cursor: pointer;
  color: var(--dbt-ink);
  font: inherit;
  display: grid;
  gap: 4px;
}
.v6-ev-row:hover { border-color: var(--dbt-brand); }
.v6-ev-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.v6-ev-file { font-size: 12px; font-weight: 600; color: var(--dbt-brand); }
.v6-ev-excerpt { font-size: 12px; color: var(--dbt-muted); }

.v6-unknowns-box {
  border: 1px dashed var(--dbt-warn);
  background: var(--dbt-warn-soft);
  border-radius: 10px;
  padding: 10px 12px;
  display: grid;
  gap: 8px;
}
.v6-unknowns-title { font-size: 12px; font-weight: 700; color: var(--dbt-warn); }
.v6-unknown-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  background: var(--dbt-surface);
  padding: 8px 10px;
  border-radius: 8px;
}
.v6-unknown-main { display: grid; gap: 2px; min-width: 0; flex: 1; }
.v6-unknown-src { font-size: 11px; color: var(--dbt-warn); font-weight: 600; }
.v6-unknown-main p { margin: 0; font-size: 12px; color: var(--dbt-muted); }

/* Chat ToolView simulation surface */
.v6-chat-stream {
  max-width: 820px;
  margin: 0 auto;
  display: grid;
  gap: 14px;
}
.v6-chat-intake {
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  border-radius: var(--dbt-radius);
  padding: 14px 16px;
  display: grid;
  gap: 10px;
  box-shadow: var(--dbt-shadow);
}
.v6-textarea {
  width: 100%;
  min-height: 70px;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  font: inherit;
  resize: vertical;
}
.v6-bubble-user {
  justify-self: end;
  max-width: 82%;
  background: var(--dbt-brand-soft);
  border: 1px solid var(--dbt-brand);
  border-radius: 12px 12px 4px 12px;
  padding: 10px 13px;
  font-size: 13px;
}
.v6-bubble-assistant {
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  border-radius: 12px;
  padding: 12px 14px;
  display: grid;
  gap: 10px;
}
.v6-tool-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--dbt-muted);
  font-family: var(--dbt-mono);
}
.v6-tv-chips { display: flex; flex-wrap: wrap; gap: 6px; }

/* Compare surface */
.v6-compare-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
  gap: 16px;
}
.v6-compare-col {
  display: grid;
  gap: 10px;
  align-content: start;
}
.v6-select {
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  border-radius: 8px;
  padding: 6px 10px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
}

/* Modal / Drawer */
.v6-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.48);
  display: grid;
  place-items: center;
  padding: 20px;
  z-index: 40;
}
.v6-modal {
  width: min(680px, 100%);
  max-height: 84vh;
  overflow-y: auto;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  border-radius: 14px;
  padding: 16px 18px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
  display: grid;
  gap: 12px;
}
.v6-modal-head {
  flex-wrap: nowrap;
  align-items: flex-start;
}
.v6-code {
  margin: 0;
  padding: 12px;
  border-radius: 10px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line);
  font-family: var(--dbt-mono);
  font-size: 11.5px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
.v6-ask-option {
  width: 100%;
  text-align: left;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  font: inherit;
  cursor: pointer;
  display: grid;
  gap: 3px;
}
.v6-ask-option:hover, .v6-ask-option.is-selected {
  border-color: var(--dbt-brand);
  background: var(--dbt-brand-soft);
}
.v6-ask-option span { font-size: 11.5px; color: var(--dbt-muted); }

/* Container query for narrow panes */
@container (max-width: 580px) {
  .v6-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .v6-levers-grid { grid-template-columns: 1fr; }
  .v6-cf-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 900px) {
  .v6-shell, .v6-shell.with-right { grid-template-columns: 1fr; }
  .v6-left, .v6-right { display: none; }
}
`
