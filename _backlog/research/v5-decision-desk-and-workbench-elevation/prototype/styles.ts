/**
 * V5 single-file offline HTML baseline stylesheet.
 * Mirrors DSH light/dark alias tokens and the exact production V5 layout invariants:
 * - global `:root` `--dbt-*` semantic tokens
 * - `container-type: inline-size` on `.dbt-desk-root` + `auto-fit` responsive grids
 * - non-overlapping flex `.dbt-ruler-labels-bottom` legend
 * - `ol.dbt-must-list > li` scoping so `div.dbt-must-list ul li` stays inline
 */
export const PROTO_CSS = `
:root, html[data-theme="light"] {
  --dbt-bg: #f6f7f9;
  --dbt-surface: #ffffff;
  --dbt-raised: #f8f9fb;
  --dbt-layer2: #f1f3f6;
  --dbt-ink: #111318;
  --dbt-muted: #5d6470;
  --dbt-line: rgba(17, 19, 24, 0.16);
  --dbt-line-soft: rgba(17, 19, 24, 0.08);
  --dbt-fill-soft: rgba(17, 19, 24, 0.04);
  --dbt-fill-strong: rgba(17, 19, 24, 0.10);
  --dbt-brand: #3264d6;
  --dbt-brand-ink: #ffffff;
  --dbt-danger: #c93b3b;
  --dbt-warn: #b4690e;
  --dbt-success: #1b8a5a;
  --dbt-review-bg: #151923;
  --dbt-review-ink: #e8ecf4;
}
html[data-theme="dark"] {
  --dbt-bg: #111318;
  --dbt-surface: #171a21;
  --dbt-raised: #1e222b;
  --dbt-layer2: #262b36;
  --dbt-ink: #f1f3f7;
  --dbt-muted: #9aa3b2;
  --dbt-line: rgba(255, 255, 255, 0.16);
  --dbt-line-soft: rgba(255, 255, 255, 0.09);
  --dbt-fill-soft: rgba(255, 255, 255, 0.05);
  --dbt-fill-strong: rgba(255, 255, 255, 0.12);
  --dbt-brand: #6ea0ff;
  --dbt-brand-ink: #0f141e;
  --dbt-danger: #ff7a7a;
  --dbt-warn: #f0b156;
  --dbt-success: #4fd196;
  --dbt-review-bg: #0c0e13;
  --dbt-review-ink: #e8ecf4;
}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; background: var(--dbt-bg); color: var(--dbt-ink); font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; font-size: 13px; }
.dbt-tabular { font-variant-numeric: tabular-nums; }

.v5-app { display: grid; grid-template-rows: 44px minmax(0, 1fr); height: 100vh; overflow: hidden; }
.v5-review-bar {
  display: flex; align-items: center; gap: 8px; padding: 0 12px;
  background: var(--dbt-review-bg); color: var(--dbt-review-ink);
  border-bottom: 1px solid rgba(255,255,255,0.1);
  overflow-x: auto; white-space: nowrap; height: 44px;
}
.v5-review-brand { font-size: 12px; font-weight: 700; letter-spacing: 0.02em; color: #9ec0ff; margin-right: 4px; flex-shrink: 0; }
.v5-review-sep { width: 1px; height: 18px; background: rgba(255,255,255,0.16); flex-shrink: 0; }
.v5-rbtn {
  padding: 4px 9px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.18);
  background: transparent; color: #cfd6e4; font: inherit; font-size: 11.5px; cursor: pointer; flex-shrink: 0;
}
.v5-rbtn:hover { background: rgba(255,255,255,0.08); color: #fff; }
.v5-rbtn.is-active { background: #3264d6; border-color: #4f81f0; color: #fff; font-weight: 600; }

.v5-shell { display: grid; grid-template-columns: 248px minmax(0, 1fr); min-height: 0; overflow: hidden; }
.v5-shell.with-right { grid-template-columns: 248px minmax(0, 1fr) 416px; }

.v5-sidebar {
  display: flex; flex-direction: column; min-height: 0;
  background: var(--dbt-raised); border-right: 1px solid var(--dbt-line-soft);
  padding: 12px 10px 10px; gap: 10px; position: relative;
}
.v5-brand-row { display: flex; align-items: center; justify-content: space-between; padding: 2px 6px; font-weight: 700; font-size: 15px; }
.v5-split-cta { display: grid; grid-template-columns: minmax(0, 1fr) 34px; gap: 6px; }
.v5-cta-main, .v5-cta-bolt, .v5-nav-btn, .v5-ws-row {
  border-radius: 8px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-surface);
  color: var(--dbt-ink); font: inherit; font-size: 12.5px; padding: 7px 10px; cursor: pointer; text-align: left;
}
.v5-cta-main { font-weight: 600; text-align: center; }
.v5-cta-bolt { text-align: center; padding: 7px 0; color: var(--dbt-warn); border-color: color-mix(in srgb, var(--dbt-warn) 38%, var(--dbt-line-soft)); }
.v5-nav-btn.is-active, .v5-ws-row.is-active { background: var(--dbt-layer2); border-color: var(--dbt-line); font-weight: 600; }
.v5-sec-label { font-size: 11px; color: var(--dbt-muted); padding: 4px 6px 0; }
.v5-ws-list { display: grid; gap: 4px; }
.v5-ws-row { background: transparent; border-color: transparent; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.v5-ws-row:hover { background: var(--dbt-fill-soft); }
.v5-sidebar-spacer { flex: 1; }

.v5-dock {
  display: flex; align-items: center; gap: 6px; position: relative;
}
.v5-dock-pill {
  flex: 1; min-width: 0; display: grid; gap: 2px; padding: 7px 9px;
  border-radius: 10px; border: 1px solid var(--dbt-line); background: var(--dbt-surface);
  color: var(--dbt-ink); text-align: left; font: inherit; cursor: pointer;
}
.v5-dock-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11.5px; font-weight: 600; }
.v5-dock-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--dbt-brand); display: inline-block; margin-right: 4px; }
.v5-dock-sub { font-size: 11px; color: var(--dbt-muted); }
.v5-dock-icon-btn {
  width: 28px; height: 28px; border-radius: 7px; border: 1px solid transparent;
  background: transparent; color: var(--dbt-muted); cursor: pointer; font-size: 13px; flex-shrink: 0;
}
.v5-dock-icon-btn:hover { background: var(--dbt-fill-soft); color: var(--dbt-ink); }
.dbt-popover {
  position: absolute; left: 0; bottom: 52px; width: 296px; z-index: 40;
  padding: 14px; border-radius: 12px; border: 1px solid var(--dbt-line);
  background: var(--dbt-surface); box-shadow: 0 14px 36px rgba(0,0,0,0.22);
  display: grid; gap: 10px;
}
.dbt-popover-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.dbt-cov-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.dbt-cov-cell { display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); }
.dbt-cov-label { font-size: 11px; color: var(--dbt-muted); }

.v5-center { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--dbt-surface); }
.v5-center-head {
  padding: 10px 18px 0; border-bottom: 1px solid var(--dbt-line-soft);
  display: grid; gap: 8px; background: var(--dbt-surface); flex-shrink: 0;
}
.v5-head-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.v5-head-title { font-size: 14px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.v5-tab-strip { display: flex; align-items: center; gap: 16px; }
.v5-tab-btn {
  padding: 6px 2px 9px; border: 0; border-bottom: 2px solid transparent;
  background: transparent; color: var(--dbt-muted); font: inherit; font-size: 13px; cursor: pointer; white-space: nowrap;
}
.v5-tab-btn.is-active { color: var(--dbt-brand); border-bottom-color: var(--dbt-brand); font-weight: 600; }
.v5-center-scroll { flex: 1; min-height: 0; overflow-y: auto; }

.v5-right {
  display: flex; flex-direction: column; min-width: 0; min-height: 0;
  background: var(--dbt-surface); border-left: 1px solid var(--dbt-line-soft);
}
.v5-right-tabs {
  display: flex; align-items: center; gap: 4px; padding: 8px 12px;
  border-bottom: 1px solid var(--dbt-line-soft); background: var(--dbt-raised);
}
.v5-rtab {
  padding: 5px 10px; border-radius: 7px; border: 1px solid transparent;
  background: transparent; color: var(--dbt-muted); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap;
}
.v5-rtab.is-active { background: var(--dbt-surface); color: var(--dbt-ink); border-color: var(--dbt-line-soft); font-weight: 600; }
.v5-right-body { flex: 1; min-height: 0; overflow-y: auto; padding: 12px; }

.dbt-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  padding: 5px 10px; border: 1px solid var(--dbt-line); border-radius: 8px;
  background: var(--dbt-surface); color: var(--dbt-ink); font: inherit; font-size: 12px;
  cursor: pointer; white-space: nowrap;
}
.dbt-btn:hover { background: var(--dbt-fill-soft); }
.dbt-btn-primary { border-color: var(--dbt-brand); background: var(--dbt-brand); color: var(--dbt-brand-ink); font-weight: 600; }
.dbt-tag {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px;
  border-radius: 999px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised);
  color: var(--dbt-muted); font-size: 11px; white-space: nowrap;
}
.dbt-tag.is-danger { color: var(--dbt-danger); border-color: color-mix(in srgb, var(--dbt-danger) 40%, transparent); background: color-mix(in srgb, var(--dbt-danger) 8%, var(--dbt-surface)); }
.dbt-tag.is-warn { color: var(--dbt-warn); border-color: color-mix(in srgb, var(--dbt-warn) 40%, transparent); background: color-mix(in srgb, var(--dbt-warn) 8%, var(--dbt-surface)); }
.dbt-tag.is-brand { color: var(--dbt-brand); border-color: color-mix(in srgb, var(--dbt-brand) 38%, transparent); background: color-mix(in srgb, var(--dbt-brand) 8%, var(--dbt-surface)); }
.dbt-tag.is-ok { color: var(--dbt-success); border-color: color-mix(in srgb, var(--dbt-success) 38%, transparent); background: color-mix(in srgb, var(--dbt-success) 8%, var(--dbt-surface)); }
.dbt-danger-text { color: var(--dbt-danger); }
.dbt-warn-text { color: var(--dbt-warn); }
.dbt-muted { color: var(--dbt-muted); }

/* Hero & Composer */
.v5-hero-wrap { max-width: 780px; margin: 0 auto; padding: 36px 20px 28px; display: grid; gap: 14px; }
.v5-hero-title { text-align: center; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; margin: 0; }
.v5-pulse-strip {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 12px;
  border-radius: 10px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); font-size: 12px;
}
.v5-starter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 10px; }
.v5-starter-card {
  display: grid; gap: 5px; padding: 12px 14px; border-radius: 11px;
  border: 1px solid var(--dbt-line-soft); background: var(--dbt-surface); cursor: pointer; text-align: left;
  min-width: 0; overflow: hidden;
}
.v5-starter-card:hover { border-color: var(--dbt-brand); background: var(--dbt-raised); }
.dbt-starter-eyebrow {
  display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 600;
  background: color-mix(in srgb, var(--dbt-brand) 12%, transparent); color: var(--dbt-brand);
  max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.dbt-starter-eyebrow.is-danger { background: color-mix(in srgb, var(--dbt-danger) 12%, transparent); color: var(--dbt-danger); }
.v5-composer {
  border: 1px solid var(--dbt-line); border-radius: 14px; background: var(--dbt-surface);
  padding: 12px 14px; display: grid; gap: 12px; box-shadow: 0 4px 16px rgba(0,0,0,0.05);
}
.v5-composer textarea {
  width: 100%; border: 0; outline: 0; resize: none; background: transparent; color: var(--dbt-ink);
  font: inherit; font-size: 13px; min-height: 44px;
}
.v5-composer-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.v5-composer-left, .v5-composer-right { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.v5-pill-btn {
  display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px;
  border-radius: 999px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised);
  color: var(--dbt-ink); font: inherit; font-size: 11.5px; cursor: pointer; white-space: nowrap;
}
.v5-model-badge {
  display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px;
  border-radius: 8px; border: 1px solid var(--dbt-line-soft); font-size: 11.5px; color: var(--dbt-ink); background: var(--dbt-surface);
}
.v5-model-badge.is-missing { color: var(--dbt-danger); border-color: color-mix(in srgb, var(--dbt-danger) 42%, transparent); background: color-mix(in srgb, var(--dbt-danger) 8%, var(--dbt-surface)); }

/* Executive Decision Desk (exact V5 container-query layout) */
.dbt-desk-root {
  isolation: isolate;
  container-type: inline-size;
  height: 100%;
  overflow-y: auto;
  background: var(--dbt-surface);
  color: var(--dbt-ink);
}
.dbt-desk-inner { width: 100%; max-width: 1080px; margin: 0 auto; padding: 18px clamp(14px, 3vw, 28px) 36px; display: grid; gap: 14px; }
.dbt-desk-header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
.dbt-desk-title { margin: 0; font-size: 20px; font-weight: 650; letter-spacing: -0.02em; }
.dbt-desk-sub { margin: 3px 0 0; font-size: 12px; color: var(--dbt-muted); }
.dbt-desk-switcher { display: flex; flex-wrap: wrap; gap: 6px; padding-bottom: 10px; border-bottom: 1px solid var(--dbt-line-soft); }
.dbt-desk-pill {
  padding: 5px 11px; border-radius: 999px; border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised); color: var(--dbt-muted); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap;
}
.dbt-desk-pill.is-active {
  color: var(--dbt-brand); font-weight: 600;
  border-color: color-mix(in srgb, var(--dbt-brand) 48%, transparent);
  background: color-mix(in srgb, var(--dbt-brand) 10%, var(--dbt-surface));
}
.dbt-desk-body { display: grid; gap: 14px; align-items: start; }
.dbt-desk-body.has-evidence { grid-template-columns: minmax(0, 1.55fr) minmax(290px, 1fr); }
.dbt-desk-main, .dbt-desk-stack { display: grid; gap: 14px; min-width: 0; }
.dbt-desk-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.dbt-desk-kpi {
  display: grid; gap: 3px; padding: 12px 14px; border-radius: 11px;
  border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); min-width: 0;
}
.dbt-desk-kpi-label { font-size: 11px; color: var(--dbt-muted); }
.dbt-desk-kpi-val { font-size: 18px; font-weight: 650; line-height: 1.2; letter-spacing: -0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dbt-desk-kpi-val.is-danger { color: var(--dbt-danger); }
.dbt-desk-kpi-val.is-warn { color: var(--dbt-warn); }
.dbt-desk-kpi-meta { font-size: 11px; color: var(--dbt-muted); }
.dbt-desk-section { display: grid; gap: 8px; }
.dbt-desk-section h3, .dbt-desk-card h3 { margin: 0; font-size: 13px; font-weight: 650; }
.dbt-desk-priority-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
.dbt-desk-priority-card {
  display: grid; gap: 4px; padding: 12px 14px; border-radius: 11px;
  border: 1px solid var(--dbt-line); background: var(--dbt-raised); color: var(--dbt-ink);
  text-align: left; font: inherit; cursor: pointer; min-width: 0; overflow: hidden;
}
.dbt-desk-priority-card[data-severity="critical"] { border-color: color-mix(in srgb, var(--dbt-danger) 42%, var(--dbt-line)); }
.dbt-desk-two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.dbt-desk-card { display: grid; gap: 10px; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); min-width: 0; }
.dbt-desk-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.dbt-desk-list { display: grid; gap: 6px; }
.dbt-desk-list-row {
  width: 100%; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface); color: var(--dbt-ink); font: inherit; font-size: 12px; text-align: left; cursor: pointer;
}
.dbt-desk-list-row > :last-child { flex-shrink: 0; white-space: nowrap; }
.dbt-desk-row-name { font-weight: 500; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dbt-desk-risk-list { display: grid; gap: 8px; }
.dbt-desk-risk-card { display: grid; gap: 4px; padding: 11px 13px; border-radius: 10px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-surface); }
.dbt-desk-risk-card[data-state="已发现"] { border-color: color-mix(in srgb, var(--dbt-danger) 35%, var(--dbt-line-soft)); }
.dbt-desk-evidence-card {
  position: sticky; top: 12px; display: grid; gap: 8px; padding: 14px;
  border-radius: 12px; border: 1px solid var(--dbt-line); background: var(--dbt-raised); min-width: 0;
}
.dbt-desk-progress { height: 8px; border-radius: 999px; overflow: hidden; background: var(--dbt-fill-strong); }
.dbt-desk-progress-fill { display: block; height: 100%; background: var(--dbt-success); border-radius: 999px; }
.dbt-desk-empty { display: grid; justify-items: center; gap: 8px; padding: 48px 20px; border-radius: 14px; border: 1px dashed var(--dbt-line); text-align: center; color: var(--dbt-muted); }

@container (max-width: 720px) {
  .dbt-desk-body.has-evidence { grid-template-columns: minmax(0, 1fr); }
}

/* Shared Margin Ruler & Quote Sandbox (exact V5 fixes) */
.dbt-ruler-wrap { margin: 4px 0; padding: 12px 14px 10px; border: 1px solid var(--dbt-line-soft); border-radius: 10px; background: var(--dbt-surface); }
.dbt-ruler-labels-top { position: relative; height: 22px; font-size: 11px; white-space: nowrap; }
.dbt-ruler-track { position: relative; display: flex; height: 10px; border-radius: 999px; overflow: hidden; background: var(--dbt-fill-soft); }
.dbt-ruler-seg-neg { background: color-mix(in srgb, var(--dbt-danger) 48%, transparent); }
.dbt-ruler-seg-low { background: color-mix(in srgb, var(--dbt-danger) 24%, transparent); }
.dbt-ruler-seg-cond { background: color-mix(in srgb, var(--dbt-warn) 34%, transparent); }
.dbt-ruler-seg-good { background: color-mix(in srgb, var(--dbt-success) 32%, transparent); }
.dbt-ruler-marker { position: absolute; top: -3px; bottom: -3px; width: 2px; background: var(--dbt-ink); transform: translateX(-1px); }
.dbt-ruler-marker-sim { background: var(--dbt-brand); width: 3px; transform: translateX(-1.5px); }
.dbt-ruler-tag { position: absolute; top: 0; font-size: 10.5px; font-weight: 600; font-variant-numeric: tabular-nums; padding: 1px 5px; border-radius: 4px; background: var(--dbt-surface); border: 1px solid var(--dbt-line-soft); }
.dbt-ruler-labels-bottom { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 4px 10px; margin-top: 6px; font-size: 10.5px; color: var(--dbt-muted); font-variant-numeric: tabular-nums; }
.dbt-ruler-ticks { display: flex; justify-content: space-between; margin-top: 4px; font-size: 10.5px; color: var(--dbt-muted); font-variant-numeric: tabular-nums; }

.dbt-sandbox { padding: 14px; border: 1px solid var(--dbt-line); border-radius: 12px; background: var(--dbt-raised); display: grid; gap: 10px; }
.dbt-sandbox-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.dbt-sandbox-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dbt-field { display: grid; gap: 4px; min-width: 0; }
.dbt-field label { font-size: 11px; color: var(--dbt-muted); font-weight: 500; }
.dbt-input { width: 100%; padding: 6px 9px; border: 1px solid var(--dbt-line); border-radius: 7px; background: var(--dbt-surface); color: var(--dbt-ink); font: inherit; font-size: 12.5px; font-variant-numeric: tabular-nums; }
.dbt-chip-row { display: flex; flex-wrap: wrap; gap: 5px; }
.dbt-chip-btn { padding: 2px 8px; border: 1px solid var(--dbt-line-soft); border-radius: 6px; background: var(--dbt-surface); color: var(--dbt-muted); font: inherit; font-size: 11px; cursor: pointer; }
.dbt-chip-btn.is-active { border-color: var(--dbt-brand); color: var(--dbt-brand); font-weight: 600; }
.dbt-sandbox-compare { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 10px; border: 1px solid var(--dbt-line-soft); border-radius: 9px; background: var(--dbt-surface); }
ol.dbt-must-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; font-size: 12px; line-height: 1.55; }
ol.dbt-must-list > li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; color: var(--dbt-ink); }
.dbt-must-list { margin-top: 6px; font-size: 11.5px; line-height: 1.55; }
.dbt-must-list ul { margin: 4px 0 0; padding-left: 16px; display: grid; gap: 4px; }

/* Companion guide & dossier */
.dbt-companion-guide, .dbt-dossier { display: grid; gap: 10px; }
.dbt-guide-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.dbt-guide-card {
  display: grid; gap: 4px; padding: 11px 12px; border-radius: 10px;
  border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); color: var(--dbt-ink);
  text-align: left; font: inherit; cursor: pointer;
}
.dbt-guide-card:hover { border-color: var(--dbt-brand); }
.dbt-guide-card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.dbt-dossier-kpi-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.dbt-dossier-kv-card { display: grid; gap: 2px; padding: 9px 10px; border-radius: 9px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); }

/* Home / Lineage / Rhythm */
.dbt-lineage-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.dbt-lineage-card { display: grid; gap: 8px; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); min-width: 0; }
.dbt-lineage-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 9px; border-radius: 8px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-surface); font-size: 12px; }
.dbt-lineage-file { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.dbt-rhythm-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
.dbt-rhythm-card { display: grid; gap: 8px; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); }
.dbt-rhythm-checks { margin: 2px 0; padding-left: 16px; display: grid; gap: 3px; font-size: 11.5px; color: var(--dbt-muted); line-height: 1.5; }
.dbt-chat-msg { max-width: 82%; padding: 10px 14px; border-radius: 12px; background: var(--dbt-raised); border: 1px solid var(--dbt-line-soft); line-height: 1.6; }
.dbt-chat-msg.is-user { margin-left: auto; background: color-mix(in srgb, var(--dbt-brand) 11%, var(--dbt-surface)); border-color: color-mix(in srgb, var(--dbt-brand) 28%, transparent); }
.dbt-ev-quote { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--dbt-surface); border-left: 3px solid var(--dbt-brand); font-size: 12px; line-height: 1.65; white-space: pre-wrap; word-break: break-word; }
`;
