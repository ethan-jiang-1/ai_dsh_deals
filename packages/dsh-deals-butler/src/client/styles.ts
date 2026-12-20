export const CSS = `
.dbt-root {
  --dbt-ink: var(--dsw-alias-label-primary);
  --dbt-muted: var(--dsw-alias-label-secondary);
  --dbt-surface: var(--dsw-alias-bg-base);
  --dbt-raised: var(--dsw-alias-bg-layer-1);
  --dbt-layer2: var(--dsw-alias-bg-layer-2);
  --dbt-overlay: var(--dsw-alias-bg-overlay);
  --dbt-line: var(--dsw-alias-border-l2);
  --dbt-line-soft: var(--dsw-alias-border-l1);
  --dbt-danger: var(--dsw-alias-state-error-primary);
  --dbt-warn: var(--dsw-alias-state-warn-primary);
  --dbt-success: var(--dsw-alias-state-success-primary);
  --dbt-idle: var(--dsw-alias-state-idle-primary);
  --dbt-brand: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6));
  --dbt-fill-soft: color-mix(in srgb, var(--dbt-ink) 4%, transparent);
  --dbt-fill-strong: color-mix(in srgb, var(--dbt-ink) 8%, transparent);
  --dbt-base: var(--dsh-content-font-size, 14px);
  --dbt-fs-11: calc(var(--dbt-base) * 0.79);
  --dbt-fs-12: calc(var(--dbt-base) * 0.86);
  --dbt-fs-13: calc(var(--dbt-base) * 0.93);
  --dbt-fs-15: calc(var(--dbt-base) * 1.07);
  --dbt-fs-18: calc(var(--dbt-base) * 1.28);
  --dbt-fs-22: calc(var(--dbt-base) * 1.54);
  --dbt-fs-answer: calc(var(--dbt-base) * 2.05);
  height: 100%;
  position: relative;
  display: flex;
  flex-direction: row;
  overflow: hidden;
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font-size: var(--dbt-base);
  line-height: 1.5;
}
.dbt-root [hidden] { display: none !important; }
.dbt-root svg { flex: 0 0 auto; max-width: 48px; max-height: 48px; }
.dbt-scroll { flex: 1 1 auto; min-width: 0; min-height: 0; overflow-y: auto; }
.dbt-scroll-locked { overflow: hidden; }
.dbt-topbar {
  position: sticky;
  top: 0;
  z-index: 12;
  min-height: 52px;
  padding: calc(var(--dsh-frame-top-clearance, 0px) + 8px) clamp(14px, 3vw, 28px) 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: var(--dbt-surface);
  border-bottom: 1px solid var(--dbt-line-soft);
  box-sizing: border-box;
}
.dbt-topbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
}
.dbt-topbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}
.dbt-topbar-meta {
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-12);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dbt-root.has-drawer .dbt-topbar-meta,
.dbt-root.has-drawer .dbt-demo-tag-inline { display: none; }
.dbt-page {
  width: 100%;
  max-width: 1060px;
  min-height: calc(100% - 52px);
  margin: 0 auto;
  padding: 20px clamp(14px, 3vw, 32px) 40px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0;
}
.dbt-page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.dbt-product-line {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-12);
}
.dbt-title {
  margin: 0;
  font-size: var(--dbt-fs-answer);
  line-height: 1.15;
  letter-spacing: -0.03em;
  font-weight: 600;
}
.dbt-meta-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-12);
  line-height: 1.5;
}
.dbt-header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 2px;
}
.dbt-readonly-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 999px;
  color: var(--dbt-muted);
  background: transparent;
  font-size: var(--dbt-fs-11);
  white-space: nowrap;
}
.dbt-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border: 1px solid var(--dbt-line);
  border-radius: 8px;
  background: transparent;
  color: var(--dbt-ink);
  font: inherit;
  font-size: var(--dbt-fs-12);
  line-height: 1.4;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-btn:hover:not(:disabled) { background: var(--dbt-fill-soft); }
.dbt-btn-primary {
  border-color: var(--dbt-brand);
  background: var(--dbt-brand);
  color: var(--dsw-alias-label-primary-inverted, #fff);
}
.dbt-btn-primary:hover:not(:disabled) { opacity: 0.92; background: var(--dbt-brand); }
.dbt-btn-ghost { border-color: transparent; color: var(--dbt-muted); padding-inline: 8px; }
.dbt-btn-ghost:hover:not(:disabled) { color: var(--dbt-ink); }
.dbt-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dbt-btn:focus-visible, .dbt-expand-btn:focus-visible, .dbt-evidence-btn:focus-visible,
.dbt-drawer-close:focus-visible, .dbt-text-btn:focus-visible, .dbt-unknown-link:focus-visible,
.dbt-jump-btn:focus-visible, .dbt-chip-btn:focus-visible, .dbt-nav-tab:focus-visible {
  outline: 2px solid var(--dbt-brand);
  outline-offset: 2px;
}
.dbt-subnav {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: 4px;
}
.dbt-nav-tab {
  padding: 4px 9px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: var(--dbt-fs-12);
  cursor: pointer;
  white-space: nowrap;
}
.dbt-nav-tab:hover { color: var(--dbt-ink); background: var(--dbt-fill-soft); }
.dbt-nav-tab[aria-current="page"] {
  color: var(--dbt-ink);
  font-weight: 600;
  border-color: var(--dbt-line-soft);
  background: var(--dbt-raised);
}
.dbt-demo-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 16px;
  padding: 9px 12px;
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 30%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dbt-warn) 10%, transparent);
  color: var(--dbt-ink);
  font-size: var(--dbt-fs-12);
  line-height: 1.55;
}
.dbt-demo-tag {
  flex: none;
  padding: 1px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dbt-warn) 20%, transparent);
  color: var(--dbt-ink);
  font-size: var(--dbt-fs-11);
  font-weight: 600;
  white-space: nowrap;
}
.dbt-lag-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 12px;
  padding: 9px 12px;
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 40%, var(--dbt-line));
  border-radius: 10px;
  background: color-mix(in srgb, var(--dbt-warn) 10%, var(--dbt-surface));
  color: var(--dbt-ink);
  font-size: var(--dbt-fs-12);
  line-height: 1.55;
}
.dbt-stale, .dbt-error, .dbt-loading {
  margin-top: 14px;
  padding: 10px 14px;
  border: 1px solid var(--dbt-line);
  border-radius: 10px;
  background: var(--dbt-fill-soft);
  font-size: var(--dbt-fs-12);
  line-height: 1.6;
}
.dbt-stale, .dbt-error { border-color: color-mix(in srgb, var(--dbt-danger) 45%, var(--dbt-line)); }
.dbt-error strong, .dbt-stale strong { font-weight: 600; }
.dbt-error p { margin: 4px 0 8px; color: var(--dbt-muted); }

/* Priority alert strip */
.dbt-alerts-wrap { margin-top: 18px; }
.dbt-alerts-heading {
  margin: 0 0 10px;
  font-size: var(--dbt-fs-12);
  font-weight: 600;
  color: var(--dbt-muted);
  letter-spacing: 0.02em;
}
.dbt-alert-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.dbt-alert-grid[data-count="1"] { grid-template-columns: minmax(0, 1fr); }
.dbt-alert-grid[data-count="2"] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.dbt-alert-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 15px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 12px;
  background: var(--dbt-raised);
  min-width: 0;
}
.dbt-alert-card[data-severity="critical"] {
  border-color: color-mix(in srgb, var(--dbt-danger) 45%, var(--dbt-line-soft));
}
.dbt-alert-card[data-severity="warning"] {
  border-color: color-mix(in srgb, var(--dbt-warn) 45%, var(--dbt-line-soft));
}
.dbt-alert-eyebrow { font-size: var(--dbt-fs-11); color: var(--dbt-muted); font-weight: 500; }
.dbt-alert-title { margin: 0; font-size: var(--dbt-fs-13); line-height: 1.4; font-weight: 600; color: var(--dbt-ink); }
.dbt-alert-summary { margin: 0; font-size: var(--dbt-fs-12); line-height: 1.55; color: var(--dbt-muted); }
.dbt-alert-badges { display: flex; flex-wrap: wrap; gap: 5px; }
.dbt-alert-actions { margin-top: auto; padding-top: 6px; display: flex; flex-wrap: wrap; gap: 6px; }
.dbt-jump-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;
  padding-bottom: 14px;
}
.dbt-jump-label { font-size: var(--dbt-fs-11); color: var(--dbt-muted); margin-right: 4px; }
.dbt-jump-btn {
  padding: 3px 10px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 999px;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: var(--dbt-fs-11);
  cursor: pointer;
  white-space: nowrap;
}
.dbt-jump-btn:hover { color: var(--dbt-ink); border-color: var(--dbt-line); background: var(--dbt-fill-soft); }

.dbt-question {
  padding: 24px 0 26px;
  border-top: 1px solid var(--dbt-line);
}
.dbt-question-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 10px;
}
.dbt-question-title { display: flex; align-items: baseline; gap: 12px; min-width: 0; }
.dbt-q-index { color: var(--dbt-muted); font-size: var(--dbt-fs-11); font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
.dbt-q-label { margin: 0; font-size: var(--dbt-fs-15); line-height: 1.4; font-weight: 600; letter-spacing: -0.01em; }
.dbt-expand-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: var(--dbt-fs-12);
  line-height: 1.5;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-expand-btn:hover { color: var(--dbt-ink); background: var(--dbt-fill-soft); }
.dbt-expand-btn .dbt-icon { transition: transform 0.18s ease; }
.dbt-expand-btn[aria-expanded="true"] .dbt-icon { transform: rotate(180deg); }
.dbt-answer-line { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 10px; }
.dbt-answer-main {
  margin: 0;
  color: var(--dbt-ink);
  font-size: var(--dbt-fs-answer);
  line-height: 1.2;
  letter-spacing: -0.03em;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.dbt-answer-negative { color: var(--dbt-danger); }
.dbt-support-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin-top: 9px;
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-13);
  line-height: 1.65;
}
.dbt-support-line strong { color: var(--dbt-ink); font-weight: 500; }
.dbt-support-label { color: var(--dbt-muted); }
.dbt-sep { color: var(--dbt-muted); }
.dbt-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 999px;
  background: transparent;
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-11);
  line-height: 1.6;
  white-space: nowrap;
  vertical-align: 1px;
}
.dbt-tag[data-tone="success"] {
  color: var(--dbt-success);
  border-color: color-mix(in srgb, var(--dbt-success) 25%, transparent);
  background: color-mix(in srgb, var(--dbt-success) 9%, transparent);
}
.dbt-tag[data-tone="danger"] {
  color: var(--dbt-danger);
  border-color: color-mix(in srgb, var(--dbt-danger) 25%, transparent);
  background: color-mix(in srgb, var(--dbt-danger) 9%, transparent);
}
.dbt-tag[data-tone="warn"] {
  color: var(--dbt-warn);
  border-color: color-mix(in srgb, var(--dbt-warn) 30%, transparent);
  background: color-mix(in srgb, var(--dbt-warn) 9%, transparent);
}
.dbt-tag[data-tone="brand"] {
  color: var(--dbt-brand);
  border-color: color-mix(in srgb, var(--dbt-brand) 25%, transparent);
  background: color-mix(in srgb, var(--dbt-brand) 8%, transparent);
}
.dbt-tag[data-tone="muted"], .dbt-tag[data-tone="neutral"] { color: var(--dbt-muted); background: var(--dbt-fill-soft); }
.dbt-coverage {
  display: flex;
  height: 8px;
  margin-top: 14px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dbt-fill-soft);
}
.dbt-seg { display: block; height: 100%; min-width: 0; }
.dbt-seg-signed { background: var(--dbt-ink); }
.dbt-seg-likely {
  background-color: color-mix(in srgb, var(--dbt-ink) 18%, transparent);
  background-image: repeating-linear-gradient(135deg, color-mix(in srgb, var(--dbt-ink) 24%, transparent) 0 2px, transparent 2px 5px);
}
.dbt-seg-gap { background: transparent; }
.dbt-details { margin-top: 16px; font-size: var(--dbt-fs-12); }
.dbt-detail-block { padding-top: 14px; margin-top: 14px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-details > .dbt-detail-block:first-child { border-top: 0; padding-top: 0; margin-top: 0; }
.dbt-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
.dbt-detail-title { margin: 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.5; font-weight: 600; }
.dbt-detail-hint { margin-left: 6px; color: var(--dbt-muted); font-size: var(--dbt-fs-11); font-weight: 400; }
.dbt-detail-note, .dbt-detail-footnote { margin: 8px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.65; }
.dbt-detail-actions { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 8px; }
.dbt-evidence-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border: 1px solid var(--dbt-line);
  border-radius: 999px;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: var(--dbt-fs-11);
  line-height: 1.6;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-evidence-btn:hover { color: var(--dbt-ink); border-color: var(--dbt-ink); }
.dbt-compact-list { list-style: none; margin: 0; padding: 0; }
.dbt-compact-list > li { padding: 9px 0; border-top: 1px solid var(--dbt-line-soft); }
.dbt-compact-list > li:first-child { border-top: 0; padding-top: 0; }
.dbt-row-line { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.dbt-row-name { color: var(--dbt-ink); font-size: var(--dbt-fs-13); font-weight: 500; }
.dbt-row-amount { color: var(--dbt-ink); font-size: var(--dbt-fs-13); font-variant-numeric: tabular-nums; white-space: nowrap; }
.dbt-row-meta { margin-top: 3px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-metrics-row { display: flex; flex-wrap: wrap; gap: 6px 20px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-metrics-row strong { color: var(--dbt-ink); font-weight: 600; }
.dbt-danger-text { color: var(--dbt-danger); }
.dbt-recon-card {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 35%, var(--dbt-line-soft));
  border-radius: 10px;
  background: color-mix(in srgb, var(--dbt-warn) 7%, var(--dbt-raised));
  display: grid;
  gap: 6px;
}
.dbt-recon-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dbt-deal { padding: 12px 0; border-top: 1px solid var(--dbt-line-soft); }
.dbt-deal:first-child { border-top: 0; padding-top: 0; }
.dbt-deal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.dbt-deal-name { color: var(--dbt-ink); font-size: var(--dbt-fs-13); line-height: 1.5; font-weight: 600; }
.dbt-deal-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; margin-top: 3px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-deal-primary { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 7px; margin-top: 7px; color: var(--dbt-ink); font-size: var(--dbt-fs-13); line-height: 1.65; }
.dbt-risk-name { font-weight: 600; }
.dbt-risk-text { color: var(--dbt-muted); font-size: var(--dbt-fs-12); }
.dbt-deal-note { margin-top: 5px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-quote-detail { margin-top: 14px; }
.dbt-quote-title { margin: 0; font-size: var(--dbt-fs-15); line-height: 1.4; }
.dbt-quote-meta { margin-top: 3px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); }
.dbt-quote-reason { margin: 8px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0; margin: 14px 0 12px; }
.dbt-metric { min-width: 0; padding-right: 14px; }
.dbt-metric + .dbt-metric { padding-left: 14px; border-left: 1px solid var(--dbt-line-soft); }
.dbt-metric-label { display: block; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; }
.dbt-metric-value { display: block; margin-top: 2px; color: var(--dbt-ink); font-size: var(--dbt-fs-18); line-height: 1.25; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.dbt-metric-value.negative { color: var(--dbt-danger); }
.dbt-quote-prices { color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-quote-prices strong { color: var(--dbt-ink); font-weight: 600; }

/* Margin ruler (-10%..30%) with staggered dual-tier labels */
.dbt-ruler-wrap {
  margin: 14px 0;
  padding: 12px 14px 10px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 10px;
  background: var(--dbt-raised);
}
.dbt-ruler-labels-top {
  position: relative;
  height: 20px;
  font-size: var(--dbt-fs-11);
  white-space: nowrap;
}
.dbt-ruler-track {
  position: relative;
  display: flex;
  height: 12px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--dbt-fill-soft);
}
.dbt-ruler-seg-neg { background: color-mix(in srgb, var(--dbt-danger) 48%, transparent); }
.dbt-ruler-seg-low { background: color-mix(in srgb, var(--dbt-danger) 24%, transparent); }
.dbt-ruler-seg-cond { background: color-mix(in srgb, var(--dbt-warn) 34%, transparent); }
.dbt-ruler-seg-good { background: color-mix(in srgb, var(--dbt-success) 32%, transparent); }
.dbt-ruler-marker {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 2px;
  background: var(--dbt-ink);
  transform: translateX(-1px);
  pointer-events: none;
}
.dbt-ruler-marker-sim { background: var(--dbt-brand); width: 3px; transform: translateX(-1.5px); }
.dbt-ruler-tag {
  position: absolute;
  top: 0;
  font-size: var(--dbt-fs-11);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line-soft);
}
.dbt-ruler-tag-base { color: var(--dbt-ink); }
.dbt-ruler-tag-sim { color: var(--dbt-brand); border-color: color-mix(in srgb, var(--dbt-brand) 40%, var(--dbt-line-soft)); }
.dbt-ruler-labels-bottom {
  position: relative;
  height: 20px;
  margin-top: 4px;
  font-size: var(--dbt-fs-11);
  color: var(--dbt-muted);
  white-space: nowrap;
}
.dbt-ruler-ticks {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  font-size: var(--dbt-fs-11);
  color: var(--dbt-muted);
  font-variant-numeric: tabular-nums;
}

/* Quote sandbox */
.dbt-sandbox {
  margin-top: 16px;
  padding: 14px 16px;
  border: 1px solid var(--dbt-line);
  border-radius: 12px;
  background: var(--dbt-raised);
  display: grid;
  gap: 12px;
}
.dbt-sandbox-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.dbt-sandbox-title { margin: 0; font-size: var(--dbt-fs-13); font-weight: 600; }
.dbt-sandbox-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; }
.dbt-field { display: grid; gap: 4px; min-width: 0; }
.dbt-field label { font-size: var(--dbt-fs-11); color: var(--dbt-muted); font-weight: 500; }
.dbt-input {
  width: 100%;
  box-sizing: border-box;
  padding: 6px 9px;
  border: 1px solid var(--dbt-line);
  border-radius: 7px;
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font: inherit;
  font-size: var(--dbt-fs-13);
  font-variant-numeric: tabular-nums;
}
.dbt-input[aria-invalid="true"] { border-color: var(--dbt-danger); }
.dbt-field-err { font-size: var(--dbt-fs-11); color: var(--dbt-danger); }
.dbt-chip-row { display: flex; flex-wrap: wrap; gap: 5px; }
.dbt-chip-btn {
  padding: 2px 7px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 6px;
  background: var(--dbt-surface);
  color: var(--dbt-muted);
  font: inherit;
  font-size: var(--dbt-fs-11);
  cursor: pointer;
}
.dbt-chip-btn:hover { color: var(--dbt-ink); border-color: var(--dbt-line); }
.dbt-sandbox-banner {
  padding: 9px 12px;
  border-radius: 8px;
  font-size: var(--dbt-fs-12);
  line-height: 1.55;
  border: 1px solid var(--dbt-line);
}
.dbt-sandbox-banner.invalid {
  border-color: var(--dbt-danger);
  background: color-mix(in srgb, var(--dbt-danger) 10%, var(--dbt-surface));
  color: var(--dbt-ink);
}
.dbt-sandbox-banner.stress {
  border-color: color-mix(in srgb, var(--dbt-warn) 55%, var(--dbt-line));
  background: color-mix(in srgb, var(--dbt-warn) 10%, var(--dbt-surface));
}
.dbt-sandbox-banner.unsolvable {
  border-color: var(--dbt-danger);
  background: color-mix(in srgb, var(--dbt-danger) 8%, var(--dbt-surface));
}
.dbt-sandbox-results.stale { opacity: 0.55; }
.dbt-sandbox-compare {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 8px;
  background: var(--dbt-surface);
}
.dbt-cashflow-group {
  padding: 10px 12px;
  border: 1px dashed var(--dbt-line);
  border-radius: 8px;
  display: grid;
  gap: 8px;
}
.dbt-cashflow-label { font-size: var(--dbt-fs-11); color: var(--dbt-muted); font-weight: 600; }

.dbt-must { margin-top: 18px; padding-left: 16px; border-left: 2px solid var(--dbt-ink); }
.dbt-must-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; }
.dbt-must-title { color: var(--dbt-ink); font-size: var(--dbt-fs-13); font-weight: 600; }
.dbt-must-count { color: var(--dbt-muted); font-size: var(--dbt-fs-11); }
.dbt-must-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 7px; }
.dbt-must-list li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-must-num { color: var(--dbt-muted); font-variant-numeric: tabular-nums; }
.dbt-subdetails { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-subdetails summary { display: flex; align-items: center; gap: 8px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.6; font-weight: 600; cursor: pointer; list-style: none; }
.dbt-subdetails summary::-webkit-details-marker { display: none; }
.dbt-subdetails summary .dbt-detail-hint { margin-left: auto; }
.dbt-subdetails summary .dbt-icon { width: 14px; height: 14px; color: var(--dbt-muted); transition: transform 0.18s ease; }
.dbt-subdetails[open] summary .dbt-icon { transform: rotate(180deg); }
.dbt-sub-content { padding-top: 12px; }
.dbt-sub-content .dbt-detail-head:not(:first-child) { margin-top: 14px; }
.dbt-kv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; margin: 0; font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-kv dt { color: var(--dbt-muted); }
.dbt-kv dd { margin: 0; color: var(--dbt-ink); text-align: right; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dbt-plain-list { list-style: none; margin: 0; padding: 0; }
.dbt-plain-list li { padding: 6px 0; border-top: 1px solid var(--dbt-line-soft); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-plain-list li:first-child { border-top: 0; padding-top: 0; }
.dbt-delta { color: var(--dbt-muted); }
.dbt-quote-folder { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-quote-folder > summary { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 9px; cursor: pointer; list-style: none; }
.dbt-quote-folder > summary::-webkit-details-marker { display: none; }
.dbt-quote-summary-title { font-size: var(--dbt-fs-13); font-weight: 600; }
.dbt-quote-summary-margin { color: var(--dbt-muted); font-size: var(--dbt-fs-12); font-variant-numeric: tabular-nums; }
.dbt-unknowns { margin: 12px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-unknowns strong { color: var(--dbt-ink); }
.dbt-unknowns ul { margin: 4px 0 0; padding-left: 1em; }
.dbt-unknown-link { margin-top: 10px; padding: 0; border: 0; background: none; color: var(--dbt-muted); font: inherit; font-size: var(--dbt-fs-11); line-height: 1.6; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.dbt-unknown-link:hover { color: var(--dbt-ink); }
.dbt-empty { padding-top: 32px; }
.dbt-empty-mark { width: 48px; height: 48px; margin-bottom: 18px; display: grid; place-items: center; border: 1px solid var(--dbt-line-soft); border-radius: 14px; background: var(--dbt-fill-soft); color: var(--dbt-muted); }
.dbt-empty-title { margin: 0 0 8px; font-size: var(--dbt-fs-22); line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; }
.dbt-empty-copy { margin: 0 0 12px; max-width: 660px; color: var(--dbt-muted); font-size: var(--dbt-fs-13); line-height: 1.75; }
.dbt-empty-message { margin: 0 0 20px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-step-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; max-width: 720px; }
.dbt-step-list li { display: grid; grid-template-columns: 20px minmax(0, 1fr); gap: 10px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-step-num { color: var(--dbt-ink); font-variant-numeric: tabular-nums; font-weight: 600; }
.dbt-empty-note { margin: 20px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-text-btn { padding: 0; border: 0; background: none; color: var(--dbt-ink); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.dbt-footer { margin-top: auto; padding-top: 24px; border-top: 1px solid var(--dbt-line-soft); color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.7; }
.dbt-footer p { margin: 0; }

/* Docked 430px workbench on desktop, overlay drawer on narrow, fullscreen on mobile */
.dbt-workbench-dock {
  flex: 0 0 430px;
  width: 430px;
  max-width: 46vw;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  z-index: 21;
  min-height: 0;
}
.dbt-overlay { position: absolute; inset: 0; z-index: 20; }
.dbt-backdrop { position: absolute; inset: 0; background: color-mix(in srgb, var(--dbt-ink) 18%, transparent); }
.dbt-drawer { position: absolute; top: 0; right: 0; bottom: 0; z-index: 21; width: min(440px, 94%); display: flex; flex-direction: column; border-left: 1px solid var(--dbt-line); background: var(--dbt-surface); }
.dbt-drawer-header { flex: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: calc(var(--dsh-frame-top-clearance, 0px) + 14px) 18px 12px; border-bottom: 1px solid var(--dbt-line-soft); }
.dbt-drawer-kicker { margin-bottom: 4px; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; }
.dbt-drawer-title { margin: 0; color: var(--dbt-ink); font-size: var(--dbt-fs-18); line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; }
.dbt-drawer-sub { margin-top: 4px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.5; overflow-wrap: anywhere; }
.dbt-drawer-close { flex: none; width: 28px; height: 28px; display: grid; place-items: center; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--dbt-muted); cursor: pointer; }
.dbt-drawer-close:hover { color: var(--dbt-ink); background: var(--dbt-fill-soft); }
.dbt-drawer-body { overflow-y: auto; flex: 1 1 auto; min-height: 0; padding: 14px 18px 26px; }
.dbt-drawer-content { display: grid; gap: 14px; }
.dbt-drawer-section { padding-top: 14px; margin-top: 14px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-drawer-section:first-child { padding-top: 0; margin-top: 0; border-top: 0; }
.dbt-drawer-section h3 { margin: 0 0 8px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.5; font-weight: 600; }
.dbt-drawer-section h4 { margin: 10px 0 4px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.5; font-weight: 600; }
.dbt-drawer-note { margin: 6px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.6; }
.dbt-sources-group { margin-top: 6px; }
.dbt-sources-group strong { display: block; color: var(--dbt-muted); font-weight: 500; }
.dbt-sources-group ul { margin: 4px 0 0; padding-left: 1em; }
.dbt-sources-group li { overflow-wrap: anywhere; }
.dbt-evidence-group + .dbt-evidence-group { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-evidence-group-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; margin-bottom: 4px; }
.dbt-evidence-group-label { color: var(--dbt-ink); font-size: var(--dbt-fs-13); line-height: 1.5; font-weight: 600; }
.dbt-risk-detail { margin: 6px 0 0; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-risk-reason { margin: 4px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-evidence-list { display: grid; gap: 0; margin-top: 8px; }
.dbt-evidence-item { padding: 10px 0; border-top: 1px solid var(--dbt-line-soft); }
.dbt-evidence-item:first-child { border-top: 0; padding-top: 0; }
.dbt-evidence-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 7px; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; }
.dbt-evidence-type { display: inline-flex; padding: 1px 6px; border: 1px solid var(--dbt-line-soft); border-radius: 999px; color: var(--dbt-muted); background: var(--dbt-fill-soft); font-size: var(--dbt-fs-11); white-space: nowrap; }
.dbt-evidence-file { color: var(--dbt-ink); font-weight: 500; overflow-wrap: anywhere; }
.dbt-evidence-excerpt { margin: 6px 0 0; padding-left: 9px; border-left: 2px solid var(--dbt-line-soft); color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
.dbt-evidence-reason { margin: 5px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.55; }
.dbt-evidence-open { margin-top: 6px; }
.dbt-original { margin-top: 8px; padding: 10px 12px; border: 1px solid var(--dbt-line-soft); border-radius: 8px; background: var(--dbt-fill-soft); }
.dbt-original-status { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; }
.dbt-original-error { color: var(--dbt-danger); font-size: var(--dbt-fs-11); line-height: 1.55; }
.dbt-original-note { margin: 6px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.55; }
.dbt-original-text { margin: 8px 0 0; max-height: 320px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-original-text mark { background: color-mix(in srgb, var(--dbt-warn) 28%, transparent); color: var(--dbt-ink); padding: 0 2px; border-radius: 2px; }
.dbt-original-table-wrap { margin-top: 8px; overflow-x: auto; }
.dbt-original-table { border-collapse: collapse; width: max-content; min-width: 100%; font-size: var(--dbt-fs-11); line-height: 1.55; }
.dbt-original-table th, .dbt-original-table td { border: 1px solid var(--dbt-line-soft); padding: 4px 6px; text-align: left; vertical-align: top; }
.dbt-original-table th { color: var(--dbt-muted); font-weight: 500; background: var(--dbt-fill-soft); }

/* Sub-views (data studio & rhythm) */
.dbt-panel-card {
  margin-top: 16px;
  padding: 16px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 12px;
  background: var(--dbt-raised);
  display: grid;
  gap: 10px;
}
.dbt-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; border-bottom: 1px solid var(--dbt-line-soft); padding-bottom: 8px; }
.dbt-code-pre {
  margin: 0;
  padding: 12px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 8px;
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font-size: var(--dbt-fs-11);
  line-height: 1.5;
  overflow-x: auto;
  max-height: 360px;
  white-space: pre;
}
.dbt-code-pre.stale { opacity: 0.5; }
.dbt-rhythm-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
.dbt-rhythm-card { display: flex; flex-direction: column; gap: 6px; padding: 14px; border: 1px solid var(--dbt-line-soft); border-radius: 10px; background: var(--dbt-raised); }
.dbt-rhythm-card .dbt-tag { align-self: flex-start; }
.dbt-draft-mode {
  display: inline-flex;
  align-items: center;
  font-size: var(--dbt-fs-11);
  color: var(--dbt-muted);
}

/* Tool call structured views */
.dbt-tv-card {
  padding: 12px 14px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 10px;
  background: var(--dbt-raised);
  display: grid;
  gap: 8px;
  font-size: var(--dbt-fs-12);
}
.dbt-tv-error { border-color: color-mix(in srgb, var(--dbt-danger) 45%, var(--dbt-line)); }
.dbt-tv-pending { color: var(--dbt-muted); display: block; }
.dbt-tv-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.dbt-tv-meta { font-size: var(--dbt-fs-11); color: var(--dbt-muted); font-variant-numeric: tabular-nums; }
.dbt-tv-headline { margin: 0; color: var(--dbt-ink); font-size: var(--dbt-fs-13); line-height: 1.5; }
.dbt-tv-rows { padding-top: 6px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-tv-chips { padding-top: 6px; border-top: 1px solid var(--dbt-line-soft); display: grid; gap: 6px; }
.dbt-tv-fallback { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 220px; overflow-y: auto; font-size: var(--dbt-fs-11); color: var(--dbt-muted); }

.dbt-icon { width: 16px; height: 16px; display: inline-block; vertical-align: -0.15em; flex: 0 0 auto; }
.dbt-focus-highlight { outline: 2px solid color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 65%, transparent); outline-offset: 6px; border-radius: 10px; }
.dbt-muted { color: var(--dbt-muted); }
.dbt-line { margin: 8px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.6; }

@media (max-width: 1080px) {
  .dbt-alert-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-rhythm-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-workbench-dock { position: absolute; top: 0; right: 0; bottom: 0; width: min(440px, 94%); max-width: 100%; }
}
@media (max-width: 760px) {
  .dbt-topbar { flex-wrap: wrap; padding-inline: 12px; }
  .dbt-topbar-meta { display: none; }
  .dbt-page { padding: 16px 12px 32px; }
  .dbt-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 0; }
  .dbt-sandbox-grid, .dbt-sandbox-compare, .dbt-recon-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-title { font-size: calc(var(--dbt-base) * 1.65); }
  .dbt-answer-main { font-size: calc(var(--dbt-base) * 1.6); }
  .dbt-drawer, .dbt-workbench-dock { width: 100%; max-width: 100%; border-left: 0; }
  .dbt-question { padding: 20px 0 22px; }
}
`

export const SHELL_CSS = `
/* Native [data-sidebar-workspace-header] and [data-row-key^="workspace:"] are intentionally kept visible
   so search, ViewOptionsMenu (archive filter), workspace folding, and narrow-rail search all work. */
.dbt-new-session-guard { display: contents; }

/* Scoped fallback tokens for session/sidebar/toolview surfaces rendered outside .dbt-root
   (never overrides :root variables). */
.dbt-tv-card,
.dbt-sidebar-evidence,
.dbt-drift-banner,
.dbt-panel-matter-card,
.dbt-intent-launcher,
.dbt-router-card,
.dbt-header-anchor-capsule,
.dbt-quick-ask-bar,
.dbt-activity-bar,
.dbt-matter-badge {
  --dbt-ink: var(--dsw-alias-label-primary, #0f1115);
  --dbt-muted: var(--dsw-alias-label-secondary, #61666b);
  --dbt-surface: var(--dsw-alias-bg-base, #fff);
  --dbt-raised: var(--dsw-alias-card-fill, var(--dsw-alias-bg-module-platform, #fafafa));
  --dbt-layer2: var(--dsw-alias-bg-module-platform, #f5f6f7);
  --dbt-overlay: var(--dsw-alias-bg-base, #fff);
  --dbt-accent: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  --dbt-line: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.12));
  --dbt-line-soft: var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.06));
  --dbt-danger: var(--dsw-alias-state-error-primary, #ec1313);
  --dbt-warn: var(--dsw-alias-state-warn-primary, #f59e0b);
  --dbt-success: var(--dsw-alias-state-success-primary, #16a34a);
  --dbt-brand: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  --dbt-fill-soft: color-mix(in srgb, var(--dbt-ink) 4%, transparent);
  --dbt-base: var(--dsh-content-font-size, 14px);
  --dbt-fs-11: calc(var(--dbt-base) * 0.79);
  --dbt-fs-12: calc(var(--dbt-base) * 0.86);
  --dbt-fs-13: calc(var(--dbt-base) * 0.93);
}

/* Shared button, kv, tag, icon, toolview, and right-sidebar evidence primitives (available outside .dbt-root). */
.dbt-icon { width: 16px; height: 16px; display: inline-block; vertical-align: -0.15em; flex: 0 0 auto; }
.dbt-muted { color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b)); }
.dbt-danger-text { color: var(--dbt-danger, var(--dsw-alias-state-error-primary, #ec1313)); }
.dbt-detail-note { margin: 8px 0 0; color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b)); font-size: var(--dbt-fs-11, 11px); line-height: 1.65; }
.dbt-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 5px 10px;
  border: 1px solid var(--dbt-line, var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.12)));
  border-radius: 8px;
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dbt-ink, var(--dsw-alias-label-primary, #0f1115));
  font: inherit;
  font-size: var(--dbt-fs-12, 12px);
  line-height: 1.4;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary, #0f1115) 5%, var(--dsw-alias-bg-base, #fff)); }
.dbt-btn-primary {
  border-color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6));
  background: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6));
  color: var(--dsw-alias-label-primary-inverted, #fff);
}
.dbt-btn-primary:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
}
.dbt-btn-ghost { border-color: transparent; background: transparent; color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b)); padding-inline: 8px; }
.dbt-btn-ghost:hover:not(:disabled) { color: var(--dbt-ink, var(--dsw-alias-label-primary, #0f1115)); }
.dbt-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dbt-kv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; margin: 0; font-size: var(--dbt-fs-12, 12px); line-height: 1.6; }
.dbt-kv dt { color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b)); }
.dbt-kv dd { margin: 0; color: var(--dbt-ink, var(--dsw-alias-label-primary, #0f1115)); text-align: right; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dbt-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border: 1px solid var(--dbt-line-soft, var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.06)));
  border-radius: 999px;
  background: transparent;
  color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b));
  font-size: var(--dbt-fs-11, 11px);
  line-height: 1.6;
  white-space: nowrap;
  vertical-align: 1px;
}
.dbt-tag[data-tone="success"] {
  color: var(--dbt-success, #16a34a);
  border-color: color-mix(in srgb, var(--dbt-success, #16a34a) 25%, transparent);
  background: color-mix(in srgb, var(--dbt-success, #16a34a) 9%, transparent);
}
.dbt-tag[data-tone="danger"] {
  color: var(--dbt-danger, #ec1313);
  border-color: color-mix(in srgb, var(--dbt-danger, #ec1313) 25%, transparent);
  background: color-mix(in srgb, var(--dbt-danger, #ec1313) 9%, transparent);
}
.dbt-tag[data-tone="warn"] {
  color: var(--dbt-warn, #f59e0b);
  border-color: color-mix(in srgb, var(--dbt-warn, #f59e0b) 30%, transparent);
  background: color-mix(in srgb, var(--dbt-warn, #f59e0b) 9%, transparent);
}
.dbt-tag[data-tone="brand"] {
  color: var(--dbt-accent, #3b82f6);
  border-color: color-mix(in srgb, var(--dbt-accent, #3b82f6) 28%, transparent);
  background: color-mix(in srgb, var(--dbt-accent, #3b82f6) 8%, transparent);
}
.dbt-tag[data-tone="muted"], .dbt-tag[data-tone="neutral"] {
  color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b));
  background: color-mix(in srgb, var(--dbt-ink, #0f1115) 4%, transparent);
}
.dbt-chip-row { display: flex; flex-wrap: wrap; gap: 5px; }
.dbt-evidence-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border: 1px solid var(--dbt-line, rgba(0, 0, 0, 0.12));
  border-radius: 999px;
  background: transparent;
  color: var(--dbt-muted, #61666b);
  font: inherit;
  font-size: var(--dbt-fs-11, 11px);
  line-height: 1.6;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-evidence-btn:hover { color: var(--dbt-ink, #0f1115); border-color: var(--dbt-ink, #0f1115); }

.dbt-tv-card {
  padding: 12px 14px;
  border: 1px solid var(--dbt-line);
  border-radius: 10px;
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  display: grid;
  gap: 8px;
  font-size: var(--dbt-fs-12);
}
.dbt-tv-error { border-color: color-mix(in srgb, var(--dbt-danger) 45%, var(--dbt-line)); }
.dbt-tv-pending { color: var(--dbt-muted); display: block; }
.dbt-tv-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.dbt-tv-meta { font-size: var(--dbt-fs-11); color: var(--dbt-muted); font-variant-numeric: tabular-nums; }
.dbt-tv-headline { margin: 0; color: var(--dbt-ink); font-size: var(--dbt-fs-13); line-height: 1.5; }
.dbt-tv-rows { padding-top: 6px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-tv-chips { padding-top: 6px; border-top: 1px solid var(--dbt-line-soft); display: grid; gap: 6px; }
.dbt-tv-fallback { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 220px; overflow-y: auto; font-size: var(--dbt-fs-11); color: var(--dbt-muted); }

.dbt-sidebar-evidence { color: var(--dbt-ink); font-size: var(--dbt-fs-12); }
.dbt-evidence-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 7px; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; }
.dbt-evidence-file { color: var(--dbt-ink); font-weight: 500; overflow-wrap: anywhere; }
.dbt-evidence-excerpt { margin: 6px 0 0; padding-left: 9px; border-left: 2px solid var(--dbt-line-soft); color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
.dbt-original { margin-top: 8px; padding: 10px 12px; border: 1px solid var(--dbt-line-soft); border-radius: 8px; background: var(--dbt-fill-soft); }
.dbt-original-status { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; }
.dbt-original-error { color: var(--dbt-danger); font-size: var(--dbt-fs-11); line-height: 1.55; }
.dbt-original-note { margin: 6px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.55; }
.dbt-original-text { margin: 8px 0 0; max-height: 320px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-original-text mark { background: color-mix(in srgb, var(--dbt-warn) 28%, transparent); color: var(--dbt-ink); padding: 0 2px; border-radius: 2px; }
.dbt-original-table-wrap { margin-top: 8px; overflow-x: auto; }
.dbt-original-table { border-collapse: collapse; width: max-content; min-width: 100%; font-size: var(--dbt-fs-11); line-height: 1.55; }
.dbt-original-table th, .dbt-original-table td { border: 1px solid var(--dbt-line-soft); padding: 4px 6px; text-align: left; vertical-align: top; }
.dbt-original-table th { color: var(--dbt-muted); font-weight: 500; background: var(--dbt-fill-soft); }

.dbt-intent-launcher {
  display: grid;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 12.5px;
  color: var(--dbt-ink);
}
.dbt-pulse-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  font-size: 12px;
  color: var(--dbt-muted);
}
.dbt-pulse-strip strong { color: var(--dbt-ink); font-variant-numeric: tabular-nums; }
.dbt-pulse-bad { color: var(--dbt-danger); }
.dbt-pulse-link {
  border: 0;
  background: transparent;
  padding: 0 2px;
  color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.dbt-pulse-link:hover { text-decoration: underline; text-underline-offset: 2px; }
.dbt-starter-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.dbt-starter-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  text-align: left;
  cursor: pointer;
  min-width: 0;
}
.dbt-starter-card:hover {
  border-color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  background: var(--dbt-surface);
}
.dbt-starter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 2px;
}
.dbt-starter-eyebrow {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--dsw-alias-button-info-fill, #4176e6);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 13%, transparent);
}
.dbt-starter-eyebrow[data-severity="critical"] {
  color: var(--dsw-alias-state-error-secondary, var(--dsw-alias-state-error-primary, #ec1313));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ec1313) 14%, transparent);
}
.dbt-starter-eyebrow[data-severity="warning"] {
  color: var(--dsw-alias-state-warn-label, #b4690e);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 16%, transparent);
}
.dbt-starter-arrow {
  color: var(--dbt-muted);
  font-size: 11px;
  line-height: 1;
  flex: 0 0 auto;
}
.dbt-starter-title { font-size: 12px; font-weight: 600; line-height: 1.35; }
.dbt-starter-sub {
  font-size: 11px;
  line-height: 1.45;
  color: var(--dbt-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dbt-anchor-pill, .dbt-preflight-pill {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}
.dbt-anchor-pill {
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 10%, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 30%, transparent);
}
.dbt-anchor-pill button, .dbt-draft-chip button {
  border: 0;
  background: transparent;
  cursor: pointer;
  color: inherit;
  font-size: 11px;
  font-weight: 600;
  padding: 0 3px;
}
.dbt-anchor-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.dbt-anchor-row .dbt-pulse-link {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 7%, var(--dsw-alias-bg-base, #fff));
  font-size: 11.5px;
  text-decoration: none;
}
.dbt-anchor-row .dbt-pulse-link:hover {
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 13%, var(--dsw-alias-bg-base, #fff));
  text-decoration: none;
}
.dbt-anchor-action-btn {
  padding: 3px 9px;
  border-radius: 7px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dbt-ink);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-anchor-action-btn:hover {
  border-color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6));
  color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6));
}
.dbt-anchor-select {
  max-width: 240px;
  padding: 3px 7px;
  border-radius: 7px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dbt-ink);
  font-size: 11.5px;
}
.dbt-draft-tray {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 9px;
  border: 1px dashed var(--dbt-line);
  background: var(--dbt-raised);
  font-size: 11.5px;
}
.dbt-draft-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dbt-ink);
}
.dbt-composer-dock-note {
  text-align: center;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary, #61666b);
  padding: 3px 6px;
}
.dbt-drift-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 8px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 42%, transparent);
  background: color-mix(in srgb, var(--dbt-warn) 11%, var(--dbt-surface));
  font-size: 12px;
  color: var(--dbt-ink);
}
.dbt-header-anchor-capsule {
  display: inline-block;
  max-width: min(260px, 44vw);
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.dbt-header-anchor-capsule:hover {
  border-color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
}
.dbt-panel-matter-card {
  display: grid;
  gap: 8px;
  padding: 10px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-card-fill, var(--dsw-alias-bg-module-platform, #fafafa));
  color: var(--dbt-ink);
  font-size: 12px;
}
.dbt-panel-kv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.dbt-panel-kv-cell {
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--dsw-alias-bg-base, #fff);
  border: 1px solid var(--dbt-line-soft);
}
.dbt-delta-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 6px;
  margin-bottom: 4px;
  padding: 7px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 28%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 8%, var(--dsw-alias-bg-base, #fff));
}
.dbt-delta-cell {
  padding: 5px 7px;
  border-radius: 6px;
  background: var(--dsw-alias-bg-base, #fff);
  border: 1px solid var(--dbt-line-soft);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.dbt-sb-panellist-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--dsw-alias-state-error-primary, #c93b37);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.dbt-sb-panellist-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--dsw-alias-state-error-primary, #c93b37);
}
.dbt-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.dbt-sb-matter-glyph {
  display: inline-grid;
  place-items: center;
  width: 15px;
  height: 15px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  background: var(--dsw-alias-bg-module-platform, #f5f6f7);
  color: var(--dsw-alias-label-secondary, #61666b);
}
.dbt-sb-matter-glyph[data-kind="quote"] { color: var(--dsw-alias-state-error-primary, #c93b37); }
.dbt-sb-matter-glyph[data-kind="deal"] { color: var(--dsw-alias-state-warn-primary, #b4690e); }
.dbt-sb-matter-glyph[data-kind="overview"] { color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)); }
.dbt-sb-drift-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 9.5px;
  font-weight: 600;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 14%, transparent);
  color: var(--dsw-alias-state-warn-label, #b4690e);
  white-space: nowrap;
}
.dbt-sb-hover-digest {
  display: grid;
  gap: 3px;
  padding-top: 4px;
  border-top: 1px solid color-mix(in srgb, var(--dsw-alias-hovercard-label-primary, #fff) 16%, transparent);
  font-size: 11px;
  color: var(--dsw-alias-hovercard-label-secondary, #cfd3d6);
}
.dbt-sb-hover-digest strong { color: var(--dsw-alias-hovercard-label-primary, #fff); }
.dbt-activity-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
  padding: 7px 12px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  font-size: 12px;
  color: var(--dbt-muted);
}
.dbt-activity-bar strong { color: var(--dbt-ink); font-variant-numeric: tabular-nums; }
.dbt-matter-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 28%, transparent);
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.dbt-quick-ask-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 7px 10px;
  border-radius: 11px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-bg-base, #fff);
}
.dbt-quick-ask-bar input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--dbt-ink);
  font-size: 12.5px;
}
.dbt-router-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.36);
}
.dbt-router-card {
  width: min(440px, 100%);
  display: grid;
  gap: 10px;
  padding: 18px;
  border-radius: 14px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dbt-ink);
  box-shadow: 0 18px 42px rgba(15, 23, 42, 0.16);
}
.dbt-router-opt {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.dbt-router-opt.primary {
  border-color: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 10%, var(--dsw-alias-bg-base, #fff));
}
@media (max-width: 760px) {
  .dbt-starter-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-pulse-strip { border-radius: 12px; }
  .dbt-header-anchor-capsule { max-width: min(175px, 42vw); font-size: 11px; padding: 2px 7px; }
}
`
