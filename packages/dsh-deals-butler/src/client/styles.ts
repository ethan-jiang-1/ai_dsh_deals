/**
 * Single canonical stylesheet for 生意管家 (unified across Home, session, rightbar,
 * Decision Desk, Config Hub, and document.body portals). Tokens live on `body`
 * to match DSH design-platform.css and switch automatically under `body[data-ds-dark-theme]`.
 */
export const SHELL_CSS = `

/* Single canonical theme layer anchored on body (matches DSH design-platform.css)
   so all mount roots and document.body portals track light/dark automatically. */
body {
  --dbt-ink: var(--dsw-alias-label-primary, #0f1115);
  --dbt-muted: var(--dsw-alias-label-secondary, #61666b);
  --dbt-surface: var(--dsw-alias-bg-base, #fff);
  --dbt-raised: var(--dsw-alias-card-fill, var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-module-platform, #fafafa)));
  --dbt-layer2: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-module-platform, #f5f6f7));
  --dbt-overlay: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff));
  --dbt-accent: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
  --dbt-brand: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6));
  --dbt-brand-text: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 76%, #0f172a);
  --dbt-danger-text: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 68%, #0f172a);
  --dbt-warn-text: color-mix(in srgb, var(--dsw-alias-state-warn-label, #b4690e) 52%, #0f172a);
  --dbt-success-text: color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 48%, #0f172a);
  --dbt-line: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.12));
  --dbt-line-soft: var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.06));
  --dbt-danger: var(--dsw-alias-state-error-primary, #ec1313);
  --dbt-warn: var(--dsw-alias-state-warn-primary, #f59e0b);
  --dbt-success: var(--dsw-alias-state-success-primary, #16a34a);
  --dbt-idle: var(--dsw-alias-state-idle-primary, #6b7280);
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
}

.dbt-root {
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
}.dbt-title {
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
}.dbt-readonly-chip {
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
.dbt-btn.is-active {
  color: var(--dbt-brand-text);
  border-color: color-mix(in srgb, var(--dbt-brand) 45%, transparent);
  background: color-mix(in srgb, var(--dbt-brand) 10%, var(--dbt-surface));
}
.dbt-btn-primary {
  border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6)) 80%, #0f172a);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6)) 80%, #0f172a);
  color: var(--dsw-alias-label-primary-inverted, #fff);
}
.dbt-btn-primary:hover:not(:disabled) {
  opacity: 0.92;
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #4176e6)) 74%, #0f172a);
}
body[data-ds-dark-theme] .dbt-btn-primary {
  border-color: var(--dsw-alias-button-info-fill, #6d96f0);
  background: var(--dsw-alias-button-info-fill, #6d96f0);
  color: var(--dsw-alias-label-primary-inverted, #151517);
}
body[data-ds-dark-theme] .dbt-btn-primary:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--dsw-alias-button-info-fill, #6d96f0);
}
.dbt-btn-ghost { border-color: transparent; color: var(--dbt-muted); padding-inline: 8px; }
.dbt-btn-ghost:hover:not(:disabled) { color: var(--dbt-ink); }
.dbt-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dbt-btn:focus-visible, .dbt-expand-btn:focus-visible, .dbt-evidence-btn:focus-visible, .dbt-drawer-close:focus-visible, .dbt-text-btn:focus-visible, .dbt-unknown-link:focus-visible, .dbt-chip-btn:focus-visible, .dbt-nav-tab:focus-visible {
  outline: 2px solid var(--dbt-brand);
  outline-offset: 2px;
}.dbt-nav-tab {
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
.dbt-demo-banner.is-quiet {
  margin-top: 8px;
  padding: 4px 10px;
  border-color: var(--dbt-line-soft);
  background: var(--dbt-raised);
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-11);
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
  min-height: 24px;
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
.dbt-expand-btn .dbt-icon { transition: transform 0.18s ease; transform-origin: center; overflow: visible; flex: 0 0 auto; }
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
.dbt-answer-negative { color: var(--dbt-danger-text); }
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
  color: var(--dbt-success-text);
  border-color: color-mix(in srgb, var(--dbt-success-text) 28%, transparent);
  background: color-mix(in srgb, var(--dbt-success) 10%, transparent);
}
.dbt-tag[data-tone="danger"] {
  color: var(--dbt-danger-text);
  border-color: color-mix(in srgb, var(--dbt-danger-text) 28%, transparent);
  background: color-mix(in srgb, var(--dbt-danger) 10%, transparent);
}
.dbt-tag[data-tone="warn"] {
  color: var(--dbt-warn-text);
  border-color: color-mix(in srgb, var(--dbt-warn-text) 30%, transparent);
  background: color-mix(in srgb, var(--dbt-warn) 11%, transparent);
}
.dbt-tag[data-tone="brand"] {
  color: var(--dbt-brand-text);
  border-color: color-mix(in srgb, var(--dbt-brand-text) 28%, transparent);
  background: color-mix(in srgb, var(--dbt-brand) 9%, transparent);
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
  min-height: 24px;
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
.dbt-danger-text { color: var(--dbt-danger-text); }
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
.dbt-metric-label { display: block; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; word-break: keep-all; }
.dbt-metric-value { display: block; margin-top: 2px; color: var(--dbt-ink); font-size: var(--dbt-fs-18); line-height: 1.25; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.dbt-metric-value.negative { color: var(--dbt-danger-text); }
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
.dbt-ruler-tag-sim { color: var(--dbt-brand-text); border-color: color-mix(in srgb, var(--dbt-brand) 40%, var(--dbt-line-soft)); }
.dbt-ruler-labels-bottom { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 4px 10px; margin-top: 6px; font-size: 10.5px; color: var(--dbt-muted); font-variant-numeric: tabular-nums; }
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
.dbt-field-err { font-size: var(--dbt-fs-11); color: var(--dbt-danger-text); }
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
ol.dbt-must-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 7px; }
ol.dbt-must-list > li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-must-num { color: var(--dbt-muted); font-variant-numeric: tabular-nums; }
.dbt-subdetails { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-subdetails summary { display: flex; align-items: center; gap: 8px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.6; font-weight: 600; cursor: pointer; list-style: none; }
.dbt-subdetails summary::-webkit-details-marker { display: none; }
.dbt-subdetails summary .dbt-detail-hint { margin-left: auto; }
.dbt-subdetails summary .dbt-icon { width: 14px; height: 14px; color: var(--dbt-muted); transition: transform 0.18s ease; }
.dbt-subdetails[open] summary .dbt-icon { transform: rotate(180deg); }
.dbt-sub-content { padding-top: 12px; }
.dbt-sub-content .dbt-detail-head:not(:first-child) { margin-top: 14px; }
.dbt-kv { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 12px; margin: 0; font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-kv dt { color: var(--dbt-muted); white-space: nowrap; }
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
  z-index: 46;
  min-height: 0;
}
.dbt-overlay { position: absolute; inset: 0; z-index: 45; }
.dbt-backdrop { position: absolute; inset: 0; background: color-mix(in srgb, var(--dbt-ink) 18%, transparent); }
.dbt-drawer { position: absolute; top: 0; right: 0; bottom: 0; z-index: 46; width: min(440px, 94%); display: flex; flex-direction: column; border-left: 1px solid var(--dbt-line); background: var(--dbt-surface); }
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
.dbt-original-error { color: var(--dbt-danger-text); font-size: var(--dbt-fs-11); line-height: 1.55; }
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

/* ===== V8.2 Owner Deal Desk & Progressive Depth ===== */
.dbt-v8-board {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 16px;
}
.dbt-v8-calm-lead {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
  font-size: var(--dbt-fs-13);
  color: var(--dbt-ink);
}
.dbt-v8-calm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.dbt-v8-calm-text { color: var(--dbt-ink); font-weight: 600; }
.dbt-v8-calm-rest { color: var(--dbt-muted); font-size: var(--dbt-fs-12); }
.dbt-v8-urgent-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.dbt-v8-urgent-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dbt-danger) 36%, var(--dbt-line-soft));
  background: color-mix(in srgb, var(--dbt-danger) 6%, var(--dbt-surface));
  color: var(--dbt-ink);
  text-align: left;
  font: inherit;
  cursor: pointer;
  min-width: 0;
}
.dbt-v8-urgent-card.is-warn {
  border-color: color-mix(in srgb, var(--dbt-warn) 42%, var(--dbt-line-soft));
  background: color-mix(in srgb, var(--dbt-warn) 7%, var(--dbt-surface));
}
.dbt-v8-urgent-card:hover { border-color: var(--dbt-danger); }
.dbt-v8-urgent-card.is-warn:hover { border-color: var(--dbt-warn); }
.dbt-v8-urgent-top { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; }
.dbt-v8-urgent-name { font-size: var(--dbt-fs-13); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dbt-v8-urgent-meta { font-size: var(--dbt-fs-12); color: var(--dbt-danger-text); font-weight: 600; }
body[data-ds-dark-theme] {
  --dbt-brand-text: color-mix(in srgb, var(--dsw-alias-button-info-fill, #7aaaff) 86%, #ffffff);
  --dbt-danger-text: color-mix(in srgb, var(--dsw-alias-state-error-primary, #f87171) 72%, #ffffff);
  --dbt-warn-text: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 74%, #ffffff);
  --dbt-success-text: color-mix(in srgb, var(--dsw-alias-state-success-primary, #4ade80) 78%, #ffffff);
}
.dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta { color: #b45309; }
.dbt-v8-w-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.dbt-v8-card-subamt { font-size: var(--dbt-fs-11); color: var(--dbt-muted); font-weight: 500; }
@media (max-width: 720px) {
  .dbt-root { flex-direction: column; }
  .dbt-v8-urgent-grid { grid-template-columns: minmax(0, 1fr); }
}.dbt-v8-focus-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--dbt-danger); flex: 0 0 auto; }

.dbt-v8-wallet {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 12px;
  background: var(--dbt-raised);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dbt-v8-wallet-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.dbt-v8-wallet-tile {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
  min-width: 0;
}
.dbt-v8-w-label { font-size: var(--dbt-fs-12); color: var(--dbt-muted); }
.dbt-v8-w-val { font-size: var(--dbt-fs-22); line-height: 1.25; font-weight: 600; color: var(--dbt-ink); }
.dbt-v8-w-sub { font-size: var(--dbt-fs-11); color: var(--dbt-muted); line-height: 1.4; }
.dbt-v8-timeline-bar { display: flex; justify-content: flex-end; }
.dbt-v8-timeline-panel {
  border-top: 1px solid var(--dbt-line-soft);
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dbt-v8-timeline-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 8px;
}
.dbt-v8-tl-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: left;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font: inherit;
  cursor: pointer;
}
.dbt-v8-tl-item:disabled { cursor: default; }
.dbt-v8-tl-item.is-danger { border-color: color-mix(in srgb, var(--dbt-danger) 45%, var(--dbt-line-soft)); }
.dbt-v8-tl-item.is-warn { border-color: color-mix(in srgb, var(--dbt-warn) 45%, var(--dbt-line-soft)); }
.dbt-v8-tl-item:hover:not(:disabled) { background: var(--dbt-fill-soft); }
.dbt-v8-tl-title { font-size: var(--dbt-fs-11); color: var(--dbt-muted); }
.dbt-v8-tl-amt { font-size: var(--dbt-fs-15); font-weight: 600; }
.dbt-v8-tl-sub { font-size: var(--dbt-fs-11); color: var(--dbt-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dbt-v8-recon { margin-top: 2px; }
.dbt-v8-missing-note { margin: 0; font-size: var(--dbt-fs-12); color: var(--dbt-muted); }

.dbt-v8-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.dbt-v8-filter-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.dbt-v8-pill {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--dbt-line-soft);
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: var(--dbt-fs-12);
  cursor: pointer;
  white-space: nowrap;
}
.dbt-v8-pill:hover { color: var(--dbt-ink); border-color: var(--dbt-line); }
.dbt-v8-pill.is-active {
  color: var(--dbt-ink);
  background: var(--dbt-fill-strong);
  border-color: var(--dbt-line);
  font-weight: 500;
}
.dbt-v8-toolbar-right { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; max-width: 100%; }
.dbt-input.dbt-v8-search, .dbt-v8-search { width: 236px; flex: 0 1 236px; min-width: 150px; max-width: 100%; padding: 5px 10px; font-size: var(--dbt-fs-12); }
@media (max-width: 640px) {
  .dbt-v8-toolbar-right { flex-wrap: wrap; width: 100%; }
  .dbt-input.dbt-v8-search, .dbt-v8-search { flex: 1 1 100%; width: 100%; }
}
.dbt-v8-view-toggle {
  display: inline-flex;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 8px;
  overflow: hidden;
  background: var(--dbt-surface);
}
.dbt-v8-view-btn {
  border: 0;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: var(--dbt-fs-12);
  padding: 4px 10px;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-v8-view-btn.is-active { background: var(--dbt-fill-strong); color: var(--dbt-ink); font-weight: 500; }

.dbt-v8-list-groups { display: flex; flex-direction: column; gap: 18px; }
.dbt-v8-group { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dbt-v8-group-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dbt-v8-group-title {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: var(--dbt-fs-13);
  font-weight: 600;
  color: var(--dbt-ink);
}
.dbt-v8-group-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--dbt-fill-soft);
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-11);
  font-weight: 500;
}
.dbt-v8-card-list { display: flex; flex-direction: column; gap: 6px; }
.dbt-v8-card-wrap {
  border: 1px solid var(--dbt-line-soft);
  border-left-width: 3px;
  border-radius: 10px;
  background: var(--dbt-raised);
  min-width: 0;
  overflow: hidden;
}
.dbt-v8-card-wrap.is-danger { border-left-color: var(--dbt-danger); }
.dbt-v8-card-wrap.is-warn { border-left-color: var(--dbt-warn); }
.dbt-v8-card-wrap.is-ok { border-left-color: var(--dbt-success); }
.dbt-v8-card-wrap.is-neutral { border-left-color: var(--dbt-line); }
.dbt-v8-deal-card {
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
  box-sizing: border-box;
}
.dbt-v8-deal-card.is-compact { flex-direction: column; align-items: stretch; gap: 6px; padding: 10px 12px; }
.dbt-v8-deal-card:hover { background: var(--dbt-fill-soft); }
.dbt-v8-card-main { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: 4px; }
.dbt-v8-card-top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dbt-v8-card-name { font-size: var(--dbt-fs-13); font-weight: 600; color: var(--dbt-ink); overflow-wrap: anywhere; word-break: break-word; }
.dbt-v8-arch-pill {
  font-size: var(--dbt-fs-11);
  color: var(--dbt-muted);
  border: 1px solid var(--dbt-line-soft);
  border-radius: 999px;
  padding: 0 7px;
  line-height: 1.5;
  white-space: nowrap;
}
.dbt-v8-card-summary {
  margin: 0;
  font-size: var(--dbt-fs-12);
  color: var(--dbt-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbt-v8-deal-card.is-compact .dbt-v8-card-summary { white-space: normal; }
.dbt-v8-card-right { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex: 0 0 auto; }
.dbt-v8-deal-card.is-compact .dbt-v8-card-right { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; width: 100%; }
.dbt-v8-deal-card.is-compact .dbt-v8-card-subamt { font-size: var(--dbt-fs-11); white-space: nowrap; }
.dbt-v8-deal-card.is-compact .dbt-v8-card-cta { align-self: flex-end; }
.dbt-v8-card-amt { font-size: var(--dbt-fs-15); font-weight: 600; color: var(--dbt-ink); white-space: nowrap; }
.dbt-v8-card-cta { font-size: var(--dbt-fs-11); color: var(--dbt-muted); white-space: nowrap; }
.dbt-v8-card-reverse { padding: 0 14px 8px; display: flex; gap: 6px; flex-wrap: wrap; }
.dbt-v8-empty-hint { margin: 0; font-size: var(--dbt-fs-12); color: var(--dbt-muted); padding: 8px 4px; }

.dbt-v8-micro-bar {
  position: relative;
  height: 5px;
  border-radius: 999px;
  background: var(--dbt-fill-strong);
  overflow: hidden;
  display: flex;
  max-width: 340px;
}
.dbt-v8-seg { height: 100%; display: block; }
.dbt-v8-seg.is-received { background: var(--dbt-success); }
.dbt-v8-seg.is-overdue { background: var(--dbt-danger); }
.dbt-v8-seg.is-upcoming { background: color-mix(in srgb, var(--dbt-ink) 30%, transparent); }
.dbt-v8-seg.is-unscheduled {
  background: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--dbt-warn) 38%, transparent),
    color-mix(in srgb, var(--dbt-warn) 38%, transparent) 3px,
    transparent 3px,
    transparent 6px
  );
}
.dbt-v8-margin-fill { height: 100%; display: block; border-radius: 999px; }
.dbt-v8-margin-fill.is-danger { background: var(--dbt-danger); }
.dbt-v8-margin-fill.is-ok { background: var(--dbt-success); }
.dbt-v8-margin-floor-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--dbt-ink);
  opacity: 0.7;
}
.dbt-v8-qual-dots { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 2px; }
.dbt-v8-qual-dot {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--dbt-fs-11);
  color: var(--dbt-muted);
}
.dbt-v8-dot-circle {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  border: 1.5px solid var(--dbt-muted);
  background: transparent;
  display: inline-block;
}
.dbt-v8-qual-dot.is-done { color: var(--dbt-ink); }
.dbt-v8-qual-dot.is-done .dbt-v8-dot-circle { background: var(--dbt-success); border-color: var(--dbt-success); }

.dbt-v8-kanban {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  align-items: start;
}
.dbt-v8-kanban-col {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 12px;
  background: var(--dbt-surface);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.dbt-v8-kanban-cards { display: flex; flex-direction: column; gap: 8px; }

/* V8.2 L1/L2 Drawer */
.dbt-v8-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: color-mix(in srgb, #000 38%, transparent);
  display: flex;
  justify-content: flex-end;
}
.dbt-v8-drawer {
  width: min(680px, 100vw);
  max-width: 100%;
  height: 100%;
  background: var(--dbt-surface);
  border-left: 1px solid var(--dbt-line);
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.dbt-v8-drawer-head {
  padding: 14px 18px;
  border-bottom: 1px solid var(--dbt-line-soft);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.dbt-v8-drawer-title-wrap { min-width: 0; }
.dbt-v8-drawer-kicker { display: flex; align-items: center; gap: 6px; font-size: var(--dbt-fs-12); color: var(--dbt-muted); flex-wrap: wrap; }
.dbt-v8-drawer-title { margin: 4px 0 0; font-size: var(--dbt-fs-18); font-weight: 600; color: var(--dbt-ink); overflow-wrap: anywhere; word-break: break-word; }
.dbt-v8-drawer-nav { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; }
.dbt-v8-flip-btn { font-size: var(--dbt-fs-12); min-height: 24px; padding: 4px 8px; white-space: nowrap; }
.dbt-v8-drawer-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 16px 18px 32px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.dbt-v8-verdict-box {
  border-radius: 10px;
  border: 1px solid var(--dbt-line-soft);
  padding: 12px 14px;
  background: var(--dbt-raised);
  font-size: var(--dbt-fs-13);
}
.dbt-v8-verdict-box.is-danger { border-color: color-mix(in srgb, var(--dbt-danger) 48%, var(--dbt-line-soft)); }
.dbt-v8-verdict-box.is-warn { border-color: color-mix(in srgb, var(--dbt-warn) 48%, var(--dbt-line-soft)); }
.dbt-v8-verdict-box.is-ok { border-color: color-mix(in srgb, var(--dbt-success) 48%, var(--dbt-line-soft)); }
.dbt-v8-facts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }
.dbt-v8-fact-tile {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 10px;
  padding: 10px 12px;
  background: var(--dbt-raised);
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dbt-v8-fact-label { font-size: var(--dbt-fs-11); color: var(--dbt-muted); }
.dbt-v8-fact-main { font-size: var(--dbt-fs-13); font-weight: 600; color: var(--dbt-ink); }
.dbt-v8-fact-sub { font-size: var(--dbt-fs-11); color: var(--dbt-muted); line-height: 1.4; }
.dbt-v8-l2-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.dbt-v8-l2-section {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 12px;
  padding: 12px 14px;
  background: var(--dbt-raised);
}
.dbt-v8-rough-banner, .dbt-v8-cash-pressure {
  margin-bottom: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 45%, var(--dbt-line-soft));
  background: color-mix(in srgb, var(--dbt-warn) 10%, var(--dbt-surface));
  font-size: var(--dbt-fs-12);
  color: var(--dbt-ink);
}
.dbt-v8-battle-card {
  border: 1px solid var(--dbt-line);
  border-radius: 10px;
  padding: 10px 12px;
  background: var(--dbt-surface);
  margin: 10px 0;
}
.dbt-v8-battle-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; font-size: var(--dbt-fs-12); }
.dbt-v8-battle-pre {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dbt-fill-soft);
  font-family: inherit;
  font-size: var(--dbt-fs-12);
  white-space: pre-wrap;
  line-height: 1.5;
}
.dbt-ruler-marker-stress {
  background: var(--dbt-warn) !important;
  width: 3px !important;
  opacity: 0.95 !important;
}
.dbt-v8-qual-list { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
.dbt-v8-qual-item { display: flex; align-items: flex-start; gap: 8px; font-size: var(--dbt-fs-13); cursor: pointer; }
.dbt-v8-qual-meta { color: var(--dbt-muted); font-size: var(--dbt-fs-12); }
.dbt-v8-pay-table { width: 100%; border-collapse: collapse; font-size: var(--dbt-fs-12); margin-top: 8px; }
.dbt-v8-pay-table th, .dbt-v8-pay-table td { padding: 7px 8px; border-bottom: 1px solid var(--dbt-line-soft); text-align: left; }
.dbt-v8-pay-table tr.is-danger td { color: var(--dbt-danger-text); font-weight: 500; }
.dbt-v8-inline-ask {
  border-top: 1px solid var(--dbt-line-soft);
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dbt-v8-ask-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.dbt-v8-replies { display: flex; flex-direction: column; gap: 8px; }
.dbt-v8-reply-item {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 8px;
  padding: 8px 10px;
  background: var(--dbt-raised);
  font-size: var(--dbt-fs-12);
}
.dbt-v8-reply-q { color: var(--dbt-muted); margin-bottom: 3px; }
.dbt-v8-reply-a { color: var(--dbt-ink); font-weight: 500; }
.dbt-v8-ask-row { display: flex; gap: 8px; }
.dbt-v8-ask-row .dbt-input { flex: 1 1 auto; min-width: 0; }
.dbt-v8-ev-section { border-top: 1px solid var(--dbt-line-soft); padding-top: 12px; }
.dbt-v8-ev-list { margin: 8px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.dbt-v8-ev-item {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 8px;
  padding: 8px 10px;
  background: var(--dbt-raised);
  font-size: var(--dbt-fs-12);
}
.dbt-v8-ev-meta { color: var(--dbt-muted); margin-bottom: 2px; font-size: var(--dbt-fs-11); }
.dbt-v8-ev-excerpt { color: var(--dbt-ink); line-height: 1.45; }

/* V8.2 Day 0 Cold Start */
.dbt-v8-day0 { padding: 28px 0; }
.dbt-v8-day0-card {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 16px;
  background: var(--dbt-raised);
  padding: 28px;
  max-width: 680px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dbt-v8-day0-eyebrow { display: inline-flex; align-items: center; gap: 6px; font-size: var(--dbt-fs-12); color: var(--dbt-muted); }
.dbt-v8-day0-title { margin: 0; font-size: var(--dbt-fs-22); font-weight: 600; color: var(--dbt-ink); }
.dbt-v8-day0-sub { margin: 0; font-size: var(--dbt-fs-13); color: var(--dbt-muted); line-height: 1.55; }
.dbt-v8-day0-status { margin: 0; font-size: var(--dbt-fs-12); color: var(--dbt-ink); font-weight: 500; }
.dbt-v8-day0-msg { margin: 0; font-size: var(--dbt-fs-12); color: var(--dbt-muted); }
.dbt-v8-day0-composer { display: flex; flex-direction: column; gap: 8px; }
.dbt-v8-day0-input { width: 100%; resize: vertical; box-sizing: border-box; font: inherit; font-size: var(--dbt-fs-13); }
.dbt-v8-day0-actions { display: flex; justify-content: flex-end; }
.dbt-v8-day0-starters { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; }
.dbt-v8-day0-starters-label { font-size: var(--dbt-fs-12); color: var(--dbt-muted); }
.dbt-v8-day0-starter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
.dbt-v8-day0-starter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font: inherit;
  font-size: var(--dbt-fs-12);
  cursor: pointer;
}
.dbt-v8-day0-starter:hover:not(:disabled) { border-color: var(--dbt-line); background: var(--dbt-fill-soft); }
.dbt-v8-day0-arrow { color: var(--dbt-muted); flex: 0 0 auto; }
.dbt-v8-day0-foot { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }

.dbt-v8-ev-kvs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.dbt-v8-ev-kv {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-fill-soft);
  font-size: var(--dbt-fs-12);
  max-width: 100%;
}
.dbt-v8-ev-kv em {
  font-style: normal;
  color: var(--dbt-muted);
}
.dbt-v8-ev-kv strong {
  color: var(--dbt-ink);
  font-weight: 500;
  overflow-wrap: anywhere;
}
.dbt-v8-orig-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.dbt-v8-orig-heading {
  font-size: var(--dbt-fs-12);
  color: var(--dbt-muted);
  font-weight: 500;
}
.dbt-v8-orig-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.dbt-v8-orig-tabs .dbt-chip-btn.is-active {
  background: var(--dbt-brand-text);
  color: var(--dbt-brand-ink, #fff);
  border-color: var(--dbt-brand-text);
}
body[data-ds-dark-theme] .dbt-v8-orig-tabs .dbt-chip-btn.is-active {
  background: var(--dbt-brand);
  color: var(--dsw-alias-label-primary-inverted, #151517);
}
.dbt-v8-orig-card {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 10px;
  padding: 12px 14px;
  background: var(--dbt-surface);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

@media (max-width: 1080px) {
  .dbt-v8-kanban { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 760px) {
  .dbt-v8-wallet-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-v8-kanban { grid-template-columns: minmax(0, 1fr); }
  .dbt-v8-deal-card { flex-direction: column; align-items: stretch; gap: 6px; }
  .dbt-v8-card-right { flex-direction: row; align-items: center; justify-content: space-between; }
  .dbt-v8-card-summary { white-space: normal; }
  .dbt-v8-search { width: 100%; }
  .dbt-v8-drawer { width: 100vw; }
  .dbt-v8-day0-card { padding: 18px; }
}


/* Native [data-sidebar-workspace-header] and [data-row-key^="workspace:"] are intentionally kept visible
   so search, ViewOptionsMenu (archive filter), workspace folding, and narrow-rail search all work. */
.dbt-new-session-guard { display: contents; }



/* Shared button, kv, tag, icon, toolview, and right-sidebar evidence primitives (available outside .dbt-root). */
.dbt-icon { width: 16px; height: 16px; display: inline-block; vertical-align: -0.15em; flex: 0 0 auto; }
.dbt-muted { color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b)); }
.dbt-warn-text { color: var(--dbt-warn-text); }
.dbt-q-label { margin: 0; font-size: var(--dbt-fs-15, 15px); line-height: 1.4; font-weight: 600; letter-spacing: -0.01em; color: var(--dbt-ink); }
.dbt-metrics-row { display: flex; flex-wrap: wrap; gap: 6px 20px; color: var(--dbt-muted); font-size: var(--dbt-fs-12, 12px); line-height: 1.7; }
.dbt-metrics-row strong { color: var(--dbt-ink); font-weight: 600; }
.dbt-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; border-bottom: 1px solid var(--dbt-line-soft); padding-bottom: 8px; }
.dbt-nav-tab {
  padding: 4px 9px; border: 1px solid transparent; border-radius: 7px;
  background: transparent; color: var(--dbt-muted); font: inherit; font-size: var(--dbt-fs-12, 12px);
  cursor: pointer; white-space: nowrap;
}
.dbt-nav-tab:hover { color: var(--dbt-ink); background: var(--dbt-fill-soft); }
.dbt-nav-tab[aria-current="page"] { color: var(--dbt-ink); font-weight: 600; border-color: var(--dbt-line-soft); background: var(--dbt-raised); }
.dbt-detail-title { margin: 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.5; font-weight: 600; }
.dbt-detail-note { margin: 8px 0 0; color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b)); font-size: var(--dbt-fs-11, 11px); line-height: 1.65; }
.dbt-risk-detail { margin: 4px 0 0; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-risk-reason { margin: 3px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.55; }
.dbt-metric-label { display: block; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; word-break: keep-all; }
.dbt-metric-value { display: block; margin-top: 2px; color: var(--dbt-ink); font-size: var(--dbt-fs-18); line-height: 1.25; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.dbt-metric-value.negative { color: var(--dbt-danger-text); }
.dbt-quote-prices { color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-quote-prices strong { color: var(--dbt-ink); font-weight: 600; }
.dbt-plain-list { list-style: none; margin: 0; padding: 0; }
.dbt-plain-list li { padding: 6px 0; border-top: 1px solid var(--dbt-line-soft); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-plain-list li:first-child { border-top: 0; padding-top: 0; }
.dbt-subdetails { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-subdetails summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.6; font-weight: 600; cursor: pointer; list-style: none; }
.dbt-subdetails summary::-webkit-details-marker { display: none; }
.dbt-subdetails summary .dbt-icon { width: 14px; height: 14px; color: var(--dbt-muted); transition: transform 0.18s ease; }
.dbt-subdetails[open] summary .dbt-icon { transform: rotate(180deg); }

/* Margin ruler (-10%..30%) shared across Home, Decision Desk, and right-sidebar Sandbox */
.dbt-ruler-wrap {
  margin: 8px 0;
  padding: 12px 14px 10px;
  border: 1px solid var(--dbt-line-soft);
  border-radius: 10px;
  background: var(--dbt-surface);
}
.dbt-ruler-labels-top { position: relative; height: 22px; font-size: var(--dbt-fs-11); white-space: nowrap; }
.dbt-ruler-track { position: relative; display: flex; height: 10px; border-radius: 999px; overflow: hidden; background: var(--dbt-fill-soft); }
.dbt-ruler-seg-neg { background: color-mix(in srgb, var(--dbt-danger) 48%, transparent); }
.dbt-ruler-seg-low { background: color-mix(in srgb, var(--dbt-danger) 24%, transparent); }
.dbt-ruler-seg-cond { background: color-mix(in srgb, var(--dbt-warn) 34%, transparent); }
.dbt-ruler-seg-good { background: color-mix(in srgb, var(--dbt-success) 32%, transparent); }
.dbt-ruler-marker { position: absolute; top: -3px; bottom: -3px; width: 2px; background: var(--dbt-ink); transform: translateX(-1px); pointer-events: none; }
.dbt-ruler-marker-sim { background: var(--dbt-brand); width: 3px; transform: translateX(-1.5px); }
.dbt-ruler-tag { position: absolute; top: 0; font-size: 10.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; padding: 1px 5px; border-radius: 4px; background: var(--dbt-surface); border: 1px solid var(--dbt-line-soft); line-height: 1.3; }
.dbt-ruler-tag-base { color: var(--dbt-ink); }
.dbt-ruler-tag-sim { color: var(--dbt-brand-text); border-color: color-mix(in srgb, var(--dbt-brand) 42%, var(--dbt-line-soft)); }
.dbt-ruler-labels-bottom { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 4px 10px; margin-top: 6px; font-size: 10.5px; color: var(--dbt-muted); font-variant-numeric: tabular-nums; }
.dbt-ruler-ticks { display: flex; justify-content: space-between; margin-top: 4px; font-size: 10.5px; color: var(--dbt-muted); font-variant-numeric: tabular-nums; }

/* Shared Quote Sandbox primitives (available in Home, Decision Desk, and right-sidebar tab) */
.dbt-sandbox { padding: 14px 16px; border: 1px solid var(--dbt-line); border-radius: 12px; background: var(--dbt-raised); display: grid; gap: 11px; }
.dbt-sandbox-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.dbt-sandbox-title { margin: 0; font-size: var(--dbt-fs-13); font-weight: 650; }
.dbt-sandbox-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; }
.dbt-field { display: grid; gap: 4px; min-width: 0; }
.dbt-field label { font-size: var(--dbt-fs-11); color: var(--dbt-muted); font-weight: 500; }
.dbt-input {
  width: 100%; box-sizing: border-box; padding: 6px 9px;
  border: 1px solid var(--dbt-line); border-radius: 7px;
  background: var(--dbt-surface); color: var(--dbt-ink);
  font: inherit; font-size: var(--dbt-fs-13); font-variant-numeric: tabular-nums;
}
.dbt-input:focus-visible { outline: 2px solid color-mix(in srgb, var(--dbt-brand) 55%, transparent); outline-offset: 1px; border-color: var(--dbt-brand-text); }
.dbt-input[aria-invalid="true"] { border-color: var(--dbt-danger); }
.dbt-field-err { font-size: var(--dbt-fs-11); color: var(--dbt-danger-text); }
.dbt-chip-btn {
  padding: 2px 8px; border: 1px solid var(--dbt-line-soft); border-radius: 6px;
  background: var(--dbt-surface); color: var(--dbt-muted);
  font: inherit; font-size: 11px; font-variant-numeric: tabular-nums; cursor: pointer;
}
.dbt-chip-btn:hover { color: var(--dbt-ink); border-color: var(--dbt-line); background: var(--dbt-fill-soft); }
.dbt-sandbox-banner { padding: 9px 12px; border-radius: 8px; font-size: var(--dbt-fs-12); line-height: 1.55; border: 1px solid var(--dbt-line); }
.dbt-sandbox-banner.invalid { border-color: var(--dbt-danger); background: color-mix(in srgb, var(--dbt-danger) 10%, var(--dbt-surface)); color: var(--dbt-ink); }
.dbt-sandbox-banner.stress { border-color: color-mix(in srgb, var(--dbt-warn) 55%, var(--dbt-line)); background: color-mix(in srgb, var(--dbt-warn) 10%, var(--dbt-surface)); }
.dbt-sandbox-banner.unsolvable { border-color: var(--dbt-danger); background: color-mix(in srgb, var(--dbt-danger) 8%, var(--dbt-surface)); }
.dbt-sandbox-results.stale { opacity: 0.55; }
.dbt-sandbox-compare { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 10px 12px; border: 1px solid var(--dbt-line-soft); border-radius: 9px; background: var(--dbt-surface); }
.dbt-cashflow-group { padding: 10px 12px; border: 1px dashed var(--dbt-line); border-radius: 9px; display: grid; gap: 8px; background: color-mix(in srgb, var(--dbt-ink) 1.5%, transparent); }
.dbt-cashflow-label { font-size: var(--dbt-fs-11); color: var(--dbt-muted); font-weight: 600; }
ol.dbt-must-list { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 6px; font-size: var(--dbt-fs-12); line-height: 1.55; }
ol.dbt-must-list > li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; color: var(--dbt-ink); }
.dbt-must-num { color: var(--dbt-muted); font-variant-numeric: tabular-nums; font-weight: 600; }

/* Right-sidebar compact sandbox overrides */
.dbt-sidebar-sandbox .dbt-sandbox { padding: 12px; gap: 10px; border-color: var(--dbt-line-soft); }
.dbt-sidebar-sandbox .dbt-sandbox-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 10px; }
.dbt-sidebar-sandbox .dbt-input { padding: 5px 8px; font-size: 12.5px; }
.dbt-sidebar-sandbox .dbt-ruler-wrap { padding: 10px 10px 8px; }
.dbt-sidebar-sandbox .dbt-ruler-labels-bottom { font-size: 10px; }
.dbt-sidebar-sandbox .dbt-sandbox-compare { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; padding: 8px; }
.dbt-sidebar-sandbox .dbt-metric-value { font-size: 15px; }
.dbt-sidebar-sandbox .dbt-scenario-row { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
.dbt-kv { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 12px; margin: 0; font-size: var(--dbt-fs-12, 12px); line-height: 1.6; }
.dbt-kv dt { color: var(--dbt-muted, var(--dsw-alias-label-secondary, #61666b)); white-space: nowrap; }
.dbt-kv dd { margin: 0; color: var(--dbt-ink, var(--dsw-alias-label-primary, #0f1115)); text-align: right; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dbt-chip-row { display: flex; flex-wrap: wrap; gap: 5px; }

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
.dbt-original-error { color: var(--dbt-danger-text); font-size: var(--dbt-fs-11); line-height: 1.55; }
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
.dbt-pulse-bad { color: var(--dbt-danger-text); }
.dbt-pulse-link {
  border: 0;
  background: transparent;
  padding: 0 2px;
  color: var(--dbt-brand-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.dbt-pulse-link:hover { text-decoration: underline; text-underline-offset: 2px; }
.dbt-starter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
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
  border-color: var(--dbt-brand-text);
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
  color: var(--dbt-brand-text);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 13%, transparent);
}
.dbt-starter-eyebrow[data-severity="critical"] {
  color: var(--dbt-danger-text);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ec1313) 14%, transparent);
}
.dbt-starter-eyebrow[data-severity="warning"] {
  color: var(--dbt-warn-text);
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
  color: var(--dbt-brand-text);
  border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 30%, transparent);
}
.dbt-anchor-pill button, .dbt-draft-chip button {
  min-height: 24px;
  min-width: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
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
  border-color: var(--dbt-brand-text);
  color: var(--dbt-brand-text);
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
.dbt-input-dock-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 8px;
}
.dbt-model-banner {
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
.dbt-input-dock-stack .dbt-drift-banner,
.dbt-input-dock-stack .dbt-model-banner {
  margin-bottom: 0;
  width: 100%;
}
.dbt-model-banner-err {
  font-size: 11.5px;
  color: var(--dbt-bad);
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
  border-color: var(--dbt-brand-text);
  color: var(--dbt-brand-text);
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
  min-width: 15px;
  width: max-content;
  padding: 0 2px;
  height: 15px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  background: var(--dsw-alias-bg-module-platform, #f5f6f7);
  color: var(--dsw-alias-label-secondary, #61666b);
}
.dbt-sb-matter-glyph[data-kind="quote"] { color: var(--dbt-danger-text); }
/* Host sidebar session-row slot is a fixed 16px column; EN glyph labels need their own width. */
span:has([data-testid="deals-row-glyph"]) { width: auto; min-width: 16px; }
.dbt-sb-matter-glyph[data-kind="deal"] { color: var(--dbt-warn-text); }
.dbt-sb-matter-glyph[data-kind="overview"] { color: var(--dbt-brand-text); }
.dbt-sb-drift-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 9.5px;
  font-weight: 600;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 16%, transparent);
  color: var(--dbt-warn-text);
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
  min-height: 24px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 28%, transparent);
  background: var(--dsw-alias-bg-base, #fff);
  color: var(--dbt-brand-text);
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
  border-color: var(--dbt-brand-text);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6)) 10%, var(--dsw-alias-bg-base, #fff));
}
@media (max-width: 760px) {
  .dbt-starter-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-pulse-strip { border-radius: 12px; }
  .dbt-header-anchor-capsule { max-width: min(175px, 42vw); font-size: 11px; padding: 2px 7px; }
}

/* Issue 01: Executive Shell Cockpit & Seams #1-#5 (100% --dsw-alias-* tokens) */
.dbt-tabular { font-variant-numeric: tabular-nums; }
.dbt-session-split { display: flex; align-items: center; gap: 4px; width: 100%; min-width: 0; }
.dbt-session-split .dbt-new-session-guard { flex: 1 1 auto; min-width: 0; }
.dbt-session-split.is-rail { flex-direction: column; gap: 4px; align-items: center; }
.dbt-quick-launch-btn {
  position: relative; flex: 0 0 30px; width: 30px; height: 32px;
  border-radius: 8px; border: 1px solid var(--dbt-line);
  background: var(--dbt-raised); color: var(--dbt-ink);
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 13px; cursor: pointer;
}
.dbt-quick-launch-btn:hover { background: var(--dsw-alias-bg-layer-2, var(--dbt-fill-soft)); }
.dbt-quick-launch-btn.is-rail { flex: 0 0 36px; width: 36px; height: 36px; border-color: transparent; background: transparent; }
.dbt-quick-launch-btn.is-rail:hover { background: var(--dsw-alias-bg-layer-2, var(--dbt-fill-soft)); }
.dbt-quick-launch-dot {
  position: absolute; top: 4px; right: 4px; width: 6px; height: 6px; border-radius: 999px;
  background: var(--dsw-alias-button-info-fill, var(--dsw-alias-trajectory-accent, #3b82f6));
}
.dbt-quick-launch-popover {
  position: fixed; z-index: 95; width: 284px; max-width: calc(100vw - 24px);
  max-height: min(460px, calc(100vh - 32px)); overflow-y: auto;
  padding: 10px; border-radius: 12px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  color: var(--dbt-ink);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  display: grid; gap: 8px;
}
.dbt-input-popover {
  z-index: 140; width: 284px; max-width: min(284px, calc(100vw - 32px));
  max-height: min(360px, calc(100vh - 120px)); overflow-y: auto;
  padding: 10px; border-radius: 12px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  color: var(--dbt-ink);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  display: grid; gap: 8px;
}
.dbt-ql-group { display: grid; gap: 3px; }
.dbt-ql-title, .dbt-menu-sec-title {
  font-size: 10.5px; font-weight: 600; color: var(--dbt-muted);
  padding: 2px 6px; letter-spacing: 0.02em;
}
.dbt-ql-item, .dbt-menu-item {
  width: 100%; border: 0; background: transparent; color: inherit;
  border-radius: 8px; padding: 6px 8px; text-align: left; cursor: pointer;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 12px;
}
.dbt-ql-item:hover, .dbt-menu-item:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2, var(--dbt-fill-soft));
}
.dbt-ql-item-label { font-weight: 500; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dbt-ql-item-detail { font-size: 11px; color: var(--dbt-muted); white-space: nowrap; }

.dbt-cov-label { font-size: 10.5px; color: var(--dbt-muted); }.dbt-source-list { display: grid; gap: 5px; }
.dbt-source-row { display: flex; align-items: center; gap: 6px; font-size: 12px; padding: 4px 6px; border-radius: 7px; background: var(--dbt-raised); }
.dbt-source-name { font-weight: 500; flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dbt-hero-calm-frame {
  width: 100%; height: 100%;
  background: radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--dsw-alias-button-info-fill, #3b82f6) 5%, transparent), transparent 58%);
}
.dbt-hero-inline-prompt {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 8px 12px; border-radius: 10px;
  border: 1px solid var(--dbt-line); background: var(--dbt-raised); font-size: 12.5px;
}
.dbt-hero-card { padding: 0; display: flex; flex-direction: column; overflow: hidden; }
.dbt-hero-card-main {
  flex: 1 1 auto; border: 0; background: transparent; color: inherit;
  text-align: left; padding: 10px 12px 6px; display: grid; gap: 4px; cursor: pointer;
}
.dbt-hero-card-main:hover { background: var(--dsw-alias-bg-layer-2, var(--dbt-fill-soft)); }
.dbt-hero-metric { font-size: 20px; font-weight: 650; line-height: 1.2; color: var(--dbt-ink); letter-spacing: -0.02em; }
.dbt-hero-card-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding: 4px 12px 8px; border-top: 1px solid var(--dbt-line-soft); font-size: 11px;
}
.dbt-hero-cache-tag { color: var(--dbt-warn, #d97706); font-size: 10.5px; }

.dbt-input-menu-wrap { position: relative; display: inline-flex; }
.dbt-menu-sec { display: grid; gap: 2px; }
.dbt-menu-sec + .dbt-menu-sec { border-top: 1px solid var(--dbt-line-soft); padding-top: 6px; }
.dbt-menu-item.is-disabled { opacity: 0.52; cursor: not-allowed; }
.dbt-menu-item-body { display: grid; gap: 1px; flex: 1 1 auto; min-width: 0; }
.dbt-menu-item-label { font-weight: 500; }
.dbt-menu-item-desc { font-size: 10.5px; color: var(--dbt-muted); }
.dbt-menu-item-badge { font-size: 10px; color: var(--dbt-muted); white-space: nowrap; }
.dbt-menu-check { width: 14px; height: 14px; border-radius: 4px; border: 1px solid var(--dbt-line); display: inline-flex; align-items: center; justify-content: center; font-size: 10px; flex: 0 0 14px; }
.dbt-menu-check.is-on { border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 80%, #0f172a); background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 80%, #0f172a); color: var(--dsw-alias-label-primary-inverted, #fff); }
body[data-ds-dark-theme] .dbt-menu-check.is-on { border-color: var(--dsw-alias-button-info-fill, #6d96f0); background: var(--dsw-alias-button-info-fill, #6d96f0); color: var(--dsw-alias-label-primary-inverted, #151517); }
.dbt-menu-footer-btn { border: 0; background: transparent; color: var(--dbt-brand-text); font-size: 11.5px; text-align: left; padding: 5px 8px; cursor: pointer; }
.dbt-companion-btn {
  display: inline-flex; align-items: center; gap: 5px;
  height: 28px; padding: 0 8px; border-radius: 8px; border: 1px solid transparent;
  background: transparent; color: var(--dsw-alias-label-secondary, var(--dbt-muted));
  font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease;
}
.dbt-companion-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, var(--dbt-fill-soft));
  color: var(--dbt-ink);
}
.dbt-companion-btn[aria-expanded="true"] {
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #3b82f6) 14%, transparent);
  color: var(--dbt-brand-text);
}
body[data-ds-dark-theme] .dbt-companion-btn[aria-expanded="true"] {
  color: var(--dbt-ink);
}

.dbt-scenario-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin: 6px 0; }
.dbt-scenario-pill {
  border: 1px solid var(--dbt-line); border-radius: 8px; background: var(--dbt-raised);
  color: var(--dbt-ink); padding: 6px 8px; display: flex; align-items: center; justify-content: space-between;
  gap: 6px; font-size: 11.5px; cursor: pointer;
}
.dbt-scenario-pill.is-bad { border-color: color-mix(in srgb, var(--dbt-danger) 40%, var(--dbt-line)); }
.dbt-cost-bars { display: grid; gap: 6px; margin-top: 10px; }
.dbt-cost-track { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: var(--dbt-fill-soft); }
.dbt-cost-track.is-loss { box-shadow: 0 0 0 1px var(--dbt-danger); }
.dbt-cost-seg.is-direct { background: var(--dsw-alias-label-secondary, #64748b); }
.dbt-cost-seg.is-labor { background: var(--dsw-alias-state-business-primary, #3b82f6); }
.dbt-cost-seg.is-warranty { background: var(--dsw-alias-state-warn-primary, #f59e0b); }
.dbt-cost-seg.is-tax { background: #7c3aed; }
body[data-ds-dark-theme] .dbt-cost-seg.is-tax { background: #a78bfa; }
.dbt-icon-label { display: inline-flex; align-items: center; gap: 4px; vertical-align: middle; }
.dbt-data-dir-summary { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dbt-data-dir-details { margin-top: 4px; }
.dbt-data-dir-details > summary { cursor: pointer; color: var(--dbt-brand-text); font-size: 11.5px; }
.dbt-data-dir-code {
  display: inline-block; max-width: 100%; overflow-wrap: anywhere;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px; padding: 3px 6px; border-radius: 6px;
  background: var(--dbt-fill-soft); color: var(--dbt-muted);
}
.dbt-day0-diag { margin: 8px 0 0; }
.dbt-day0-diag > summary { cursor: pointer; color: var(--dbt-muted); font-size: 12px; }
.dbt-day0-diag .dbt-v8-day0-msg { margin-top: 6px; }
.dbt-trial-neutral { font-size: 12px; color: var(--dbt-muted); padding: 4px 0 0; }
.dbt-cost-seg.is-adjuster { background: var(--dsw-alias-state-warn-primary, #ea580c); }
.dbt-cost-seg.is-profit { background: var(--dbt-success, #10b981); }
.dbt-cost-legend { display: flex; flex-wrap: wrap; gap: 6px 10px; font-size: 11px; color: var(--dbt-muted); }
.dbt-cost-item { display: inline-flex; align-items: center; gap: 4px; }
.dbt-cost-dot { width: 7px; height: 7px; border-radius: 999px; background: currentColor; }
.dbt-cost-item.is-direct .dbt-cost-dot { background: var(--dsw-alias-label-secondary, #64748b); }
.dbt-cost-item.is-labor .dbt-cost-dot { background: var(--dsw-alias-state-business-primary, #3b82f6); }
.dbt-cost-item.is-warranty .dbt-cost-dot { background: var(--dsw-alias-state-warn-primary, #f59e0b); }
.dbt-cost-item.is-tax .dbt-cost-dot { background: #7c3aed; }
body[data-ds-dark-theme] .dbt-cost-item.is-tax .dbt-cost-dot { background: #a78bfa; }
.dbt-cost-item.is-adjuster .dbt-cost-dot { background: var(--dsw-alias-state-warn-primary, #ea580c); }
.dbt-cost-item.is-credit .dbt-cost-dot { background: var(--dbt-success, #10b981); }
.dbt-cost-item.is-profit .dbt-cost-dot { background: var(--dbt-success, #10b981); }
.dbt-cost-item.is-loss .dbt-cost-dot { background: var(--dbt-danger, #ef4444); }
.dbt-must-list { margin-top: 10px; font-size: 11.5px; line-height: 1.5; }
.dbt-must-list ul { margin: 4px 0 0; padding-left: 16px; display: grid; gap: 2px; }
.dbt-sandbox-draft-row { margin-top: 10px; display: flex; justify-content: flex-end; }

.dbt-dossier {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
  color: var(--dbt-ink);
  font-size: 12.5px;
}
.dbt-dossier-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 14px;
  display: grid;
  align-content: start;
  gap: 12px;
}
.dbt-dossier-subtabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
}
.dbt-dossier-subtab {
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 8px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dbt-dossier-subtab.is-active {
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}
.dbt-dossier-id-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dbt-dossier-terms-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.dbt-dossier-term-cell {
  display: grid;
  gap: 2px;
  padding: 7px 8px;
  border-radius: 8px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
  min-width: 0;
}
.dbt-dossier-term-cell.is-warn {
  border-color: color-mix(in srgb, var(--dbt-warn) 46%, var(--dbt-line-soft));
  background: color-mix(in srgb, var(--dbt-warn) 7%, var(--dbt-surface));
}
.dbt-dossier-term-cell strong { font-size: 12.5px; font-weight: 650; }
.dbt-dossier-quick-asks { display: grid; gap: 6px; }
.dbt-dossier-file-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.dbt-dossier-file-row.is-active {
  border-color: var(--dbt-brand-text);
  background: color-mix(in srgb, var(--dbt-brand) 8%, var(--dbt-surface));
}
.dbt-dossier-file-main { display: grid; gap: 2px; min-width: 0; }
.dbt-dossier-file-main strong { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dbt-dossier-file-peek {
  display: grid;
  gap: 8px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
}
.dbt-dossier-bottom-dock {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-top: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
}
.dbt-sidebar-sandbox, .dbt-companion-guide { padding: 14px; display: grid; gap: 12px; color: var(--dbt-ink); font-size: 12.5px; }
.dbt-dossier-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dbt-dossier-switcher { display: flex; flex-wrap: wrap; gap: 5px; }
.dbt-dossier-chip {
  min-height: 24px; display: inline-flex; align-items: center;
  padding: 3px 9px; border-radius: 999px; border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface); color: var(--dbt-muted); font: inherit; font-size: 11px;
  cursor: pointer; white-space: nowrap; max-width: 140px; overflow: hidden; text-overflow: ellipsis;
}
.dbt-dossier-chip:hover { color: var(--dbt-ink); border-color: var(--dbt-line); }
.dbt-dossier-chip.is-active {
  color: var(--dbt-brand-text); font-weight: 600;
  border-color: color-mix(in srgb, var(--dbt-brand) 42%, transparent);
  background: color-mix(in srgb, var(--dbt-brand) 10%, var(--dbt-surface));
}
.dbt-dossier-body { display: grid; gap: 11px; }
.dbt-dossier-kpi-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
.dbt-dossier-kv-card {
  display: grid; gap: 2px; padding: 8px 10px; border-radius: 9px;
  background: var(--dbt-raised); border: 1px solid var(--dbt-line-soft); min-width: 0;
}
.dbt-dossier-kv-card strong { font-size: 14px; font-weight: 650; }
.dbt-dossier-group { display: grid; gap: 5px; }
.dbt-dossier-list-btn {
  width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 7px 10px; border-radius: 9px; border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised); color: var(--dbt-ink); text-align: left; font: inherit; font-size: 12px; cursor: pointer;
}
.dbt-dossier-list-btn:hover { background: var(--dbt-layer2); border-color: var(--dbt-line); }
.dbt-dossier-list-btn span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dbt-dossier-kv { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; padding: 8px 10px; border-radius: 9px; background: var(--dbt-raised); border: 1px solid var(--dbt-line); }
.dbt-dossier-risks { display: grid; gap: 6px; }
.dbt-dossier-risk-row { display: grid; gap: 4px; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); }
.dbt-dossier-risk-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.dbt-dossier-risk-label { flex: 1 1 auto; min-width: 0; font-weight: 600; font-size: 12px; }
.dbt-dossier-risk-detail { margin: 0; font-size: 11.5px; color: var(--dbt-muted); line-height: 1.5; }
.dbt-dossier-risk-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
.dbt-guide-head h3 { margin: 0; font-size: 15px; font-weight: 650; }
.dbt-guide-head p { margin: 3px 0 0; font-size: 12px; }
.dbt-guide-kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.dbt-guide-cards { display: grid; gap: 8px; }
.dbt-guide-card {
  width: 100%; border: 1px solid var(--dbt-line); border-radius: 11px;
  background: var(--dbt-raised); color: inherit; padding: 11px 12px;
  display: flex; align-items: flex-start; gap: 10px; text-align: left; cursor: pointer;
}
.dbt-guide-card:hover { background: var(--dbt-layer2); border-color: color-mix(in srgb, var(--dbt-brand) 42%, var(--dbt-line)); }
.dbt-guide-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--dbt-fill-soft); display: inline-flex; align-items: center; justify-content: center; flex: 0 0 32px; color: var(--dbt-brand-text); }
.dbt-guide-copy { display: grid; gap: 3px; font-size: 12px; flex: 1 1 auto; min-width: 0; }
.dbt-guide-card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.dbt-guide-card-desc { color: var(--dbt-muted); font-size: 11.5px; line-height: 1.45; }
.dbt-guide-priority { display: grid; gap: 6px; padding-top: 8px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-guide-priority-main { display: grid; gap: 1px; min-width: 0; }
.dbt-guide-priority-main strong { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* Standalone conversation.view Executive Decision Desk (replaces ui-trajectory) */
.dbt-desk-root {
  isolation: isolate;
  container-type: inline-size;
  height: 100%;
  overflow-y: auto;
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font-size: var(--dbt-base);
}
.dbt-desk-inner {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 20px clamp(14px, 3vw, 28px) 84px;
  box-sizing: border-box;
  display: grid;
  gap: 14px;
}
.dbt-bridge-list { display: grid; gap: 6px; margin-top: 8px; }
.dbt-bridge-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  font-size: 12.5px;
}
.dbt-bridge-row.is-rev { border-left: 3px solid var(--dbt-brand); }
.dbt-bridge-row.is-cost { color: var(--dbt-muted); }
.dbt-bridge-row.is-net {
  border-color: color-mix(in srgb, var(--dbt-brand) 42%, var(--dbt-line));
  background: color-mix(in srgb, var(--dbt-brand) 8%, var(--dbt-surface));
  font-weight: 650;
}
.dbt-bridge-row.is-loss {
  border-color: color-mix(in srgb, var(--dbt-danger) 48%, var(--dbt-line));
  background: color-mix(in srgb, var(--dbt-danger) 8%, var(--dbt-surface));
  color: var(--dbt-danger-text);
}
.dbt-paths-list { display: grid; gap: 8px; margin-top: 8px; }
.dbt-path-card {
  display: grid;
  gap: 6px;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
}
.dbt-path-card.is-ok { border-left: 3px solid var(--dbt-success, #16a34a); }
.dbt-path-card.is-fail { border-left: 3px solid var(--dbt-danger, #dc2626); }
.dbt-path-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12.5px; }
.dbt-path-metrics { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--dbt-muted); }
.dbt-desk-header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
.dbt-desk-title { margin: 0; font-size: 20px; font-weight: 650; letter-spacing: -0.02em; }
.dbt-desk-sub { margin: 3px 0 0; font-size: 12px; color: var(--dbt-muted); }
.dbt-desk-switcher { display: flex; flex-wrap: wrap; gap: 6px; padding-bottom: 10px; border-bottom: 1px solid var(--dbt-line-soft); }
.dbt-desk-pill {
  padding: 5px 11px; border-radius: 999px; border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised); color: var(--dbt-muted); font: inherit; font-size: 12px;
  cursor: pointer; white-space: nowrap;
}
.dbt-desk-pill:hover { color: var(--dbt-ink); border-color: var(--dbt-line); }
.dbt-desk-pill.is-active {
  color: var(--dbt-brand-text); font-weight: 600;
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
.dbt-desk-kpi-val.is-danger { color: var(--dbt-danger-text); }
.dbt-desk-kpi-val.is-warn { color: var(--dbt-warn-text); }
.dbt-desk-kpi-meta { font-size: 11px; color: var(--dbt-muted); }
.dbt-desk-section { display: grid; gap: 8px; }
.dbt-desk-section h3, .dbt-desk-card h3 { margin: 0; font-size: 13px; font-weight: 650; color: var(--dbt-ink); }
.dbt-desk-section-head, .dbt-desk-card-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.dbt-desk-priority-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
.dbt-desk-priority-card {
  display: grid; gap: 4px; padding: 12px 14px; border-radius: 11px;
  border: 1px solid var(--dbt-line); background: var(--dbt-raised); color: var(--dbt-ink);
  text-align: left; font: inherit; cursor: pointer; min-width: 0; overflow: hidden;
}
.dbt-desk-priority-card .dbt-starter-eyebrow { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.dbt-desk-priority-card[data-severity="critical"] { border-color: color-mix(in srgb, var(--dbt-danger) 42%, var(--dbt-line)); }
.dbt-desk-priority-card:hover { background: var(--dbt-layer2); border-color: var(--dbt-brand-text); }
.dbt-desk-two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.dbt-desk-card { display: grid; gap: 10px; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-raised); min-width: 0; }
.dbt-desk-item-eyebrow { font-size: 11px; color: var(--dbt-muted); font-weight: 500; }
.dbt-desk-item-title { margin: 2px 0 0; font-size: 17px; font-weight: 650; }
.dbt-desk-reason { margin: 0; font-size: 12.5px; color: var(--dbt-muted); line-height: 1.6; }
.dbt-desk-meta-strip { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; font-size: 12px; color: var(--dbt-muted); }
.dbt-desk-list { display: grid; gap: 6px; }
.dbt-desk-list-row {
  width: 100%; min-width: 0; box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface); color: var(--dbt-ink); font: inherit; font-size: 12px; text-align: left; cursor: pointer;
}
.dbt-desk-list-row > :last-child { flex-shrink: 0; white-space: nowrap; }
.dbt-desk-list-row:hover { border-color: var(--dbt-brand-text); background: var(--dbt-layer2); }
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

/* Enhanced rhythm checklist */
.dbt-rhythm-card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.dbt-rhythm-checks { margin: 4px 0 8px; padding-left: 16px; display: grid; gap: 3px; font-size: 11.5px; color: var(--dbt-muted); line-height: 1.5; }

@container (max-width: 720px) {
  .dbt-desk-body.has-evidence { grid-template-columns: minmax(0, 1fr); }
}

.dbt-ev-provenance {
  padding: 8px 10px; margin-bottom: 8px; border-radius: 9px;
  border: 1px solid var(--dbt-line); background: var(--dbt-raised); display: grid; gap: 4px; font-size: 11.5px;
}
.dbt-ev-prov-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dbt-ev-untrusted { color: var(--dbt-warn, #d97706); font-size: 11px; }
.dbt-ev-prov-link { color: var(--dbt-brand-text); font-size: 11px; text-decoration: none; }
.dbt-ev-tabs { display: flex; gap: 4px; margin-bottom: 8px; border-bottom: 1px solid var(--dbt-line-soft); padding-bottom: 6px; }
.dbt-ev-tab { border: 1px solid transparent; background: transparent; color: var(--dbt-muted); padding: 3px 9px; border-radius: 7px; font-size: 12px; cursor: pointer; }
.dbt-ev-tab.is-active { border-color: var(--dbt-line); background: var(--dbt-raised); color: var(--dbt-ink); font-weight: 600; }
.dbt-ev-compare-body { white-space: pre-wrap; padding: 10px; border-radius: 8px; border: 1px solid var(--dbt-line-soft); background: var(--dbt-fill-soft); font-size: 12px; line-height: 1.6; }
.dbt-settings-section { display: grid; gap: 12px; }
.dbt-settings-sources-card {
  display: grid; gap: 8px;
  padding: 12px 14px; border-radius: 11px; border: 1px solid var(--dbt-line); background: var(--dbt-raised);
}

/* Issue 02 Layer A: root shell.overlay Layer 2 Common Intake & Layer 3 Dual-Perspective Config Bay */
.dbt-overlay-backdrop {
  position: fixed; inset: 0; z-index: 120;
  background: color-mix(in srgb, var(--dsw-alias-bg-base, #111317) 72%, rgba(0, 0, 0, 0.56));
  backdrop-filter: blur(4px);
  display: flex; align-items: center; justify-content: center;
  padding: 20px; box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
}
.dbt-overlay-sheet {
  width: min(860px, 100%); max-height: calc(100vh - 40px); overflow-y: auto;
  border-radius: 16px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.42);
  padding: 20px 22px; box-sizing: border-box;
  display: grid; gap: 14px;
}
.dbt-overlay-sheet.is-wide { width: min(1160px, 100%); }
.dbt-overlay-head {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding-bottom: 12px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.dbt-overlay-title { margin: 0; font-size: 18px; font-weight: 650; letter-spacing: -0.015em; }
.dbt-overlay-sub { margin: 4px 0 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.dbt-overlay-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l1);
}
.dbt-intake-local-card {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 12px 14px; border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
}
.dbt-intake-local-copy { display: flex; align-items: center; gap: 10px; min-width: 0; }
.dbt-intake-meta-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  font-size: 12.5px; color: var(--dsw-alias-label-secondary);
}
.dbt-intake-offline-toggle { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-size: 12px; }
.dbt-intake-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.dbt-intake-card {
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px;
  background: var(--dsw-alias-bg-base);
  padding: 13px; display: flex; flex-direction: column; gap: 8px; min-width: 0;
}
.dbt-intake-card.is-on { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, var(--dsw-alias-border-l2)); }
.dbt-intake-card.is-warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, var(--dsw-alias-border-l2)); }
.dbt-intake-card.is-bridge { border-style: dashed; background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1)); }
.dbt-intake-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dbt-intake-glyph {
  width: 30px; height: 30px; border-radius: 8px; color: #fff;
  display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; flex: 0 0 30px;
}
.dbt-intake-glyph.is-local { background: #15803d; color: #fff; }
.dbt-intake-glyph.is-bridge { background: #1d4ed8; color: #fff; }
.dbt-intake-pill {
  font-size: 11px; padding: 2px 7px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); white-space: nowrap;
}
.dbt-intake-pill.is-on {
  color: var(--dbt-success-text);
  border-color: color-mix(in srgb, var(--dbt-success-text) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent);
}
.dbt-intake-pill.is-warn {
  color: var(--dbt-warn-text);
  border-color: color-mix(in srgb, var(--dbt-warn-text) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent);
}
.dbt-intake-card-title { font-size: 14px; font-weight: 600; }
.dbt-intake-card-desc { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.5; flex: 1 1 auto; }

.dbt-bay-switcher { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dbt-ai-split { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(240px, 1fr); gap: 14px; align-items: start; }
.dbt-ai-main { display: grid; gap: 10px; min-width: 0; }
.dbt-ai-side { display: grid; gap: 10px; min-width: 0; }
.dbt-ai-iso-bar {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 8px 11px; border-radius: 10px; font-size: 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, var(--dsw-alias-bg-base));
}
.dbt-ai-messages { display: grid; gap: 8px; }
.dbt-ai-msg {
  padding: 10px 12px; border-radius: 11px; font-size: 12.5px; line-height: 1.55;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
}
.dbt-ai-msg.is-user {
  border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, #3b82f6) 35%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #3b82f6) 8%, var(--dsw-alias-bg-base));
}
.dbt-ai-msg-role { font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dbt-proposal-card, .dbt-dryrun-box, .dbt-vendor-brief, .dbt-bay-card {
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px;
  background: var(--dsw-alias-bg-base); padding: 12px 14px; display: grid; gap: 6px; min-width: 0;
}
.dbt-proposal-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.dbt-proposal-tools { display: grid; gap: 4px; }
.dbt-bay-alert {
  padding: 9px 11px; border-radius: 9px; font-size: 12px; line-height: 1.5;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1));
}
.dbt-bay-alert.is-danger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 50%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, var(--dsw-alias-bg-base));
  color: var(--dsw-alias-state-error-primary);
}
.dbt-ai-composer { display: flex; align-items: center; gap: 8px; }
.dbt-ai-composer .dbt-input { flex: 1 1 auto; min-width: 0; }
.dbt-undo-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  font-size: 12px; padding: 6px 8px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
}
.dbt-it-shell { display: grid; gap: 12px; }
.dbt-it-tabs { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; border-bottom: 1px solid var(--dsw-alias-border-l1); padding-bottom: 10px; }
.dbt-bay-grid { display: grid; gap: 10px; }
.dbt-it-list { display: grid; gap: 6px; margin-top: 4px; }
.dbt-it-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  padding: 7px 9px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); font-size: 12.5px; min-width: 0;
}
.dbt-it-row > * { min-width: 0; overflow-wrap: anywhere; }
.dbt-custom-form { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 4px; }
.dbt-bay-table-wrap { width: 100%; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
.dbt-bay-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.dbt-bay-table th, .dbt-bay-table td {
  text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: middle;
}
.dbt-bay-table th { font-size: 11px; color: var(--dsw-alias-label-secondary); font-weight: 600; }
.dbt-bay-pre {
  margin: 0; padding: 10px 12px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.5;
  overflow-x: auto; max-height: 280px; white-space: pre-wrap; word-break: break-word;
}
@media (max-width: 900px) {
  .dbt-intake-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dbt-ai-split { grid-template-columns: minmax(0, 1fr); }
  .dbt-custom-form { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 560px) {
  .dbt-overlay-backdrop { padding: 8px; }
  .dbt-overlay-sheet { padding: 14px; }
  .dbt-intake-grid { grid-template-columns: minmax(0, 1fr); }
}

/* V6.1 Adaptive Deal Decision Canvas + True Signed Zero-Axis Cashflow */
.dbt-canvas-root { display: grid; gap: 12px; container-type: inline-size; }
.dbt-canvas-card {
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px;
  background: var(--dsw-alias-bg-base); padding: 12px 14px; display: grid; gap: 10px; min-width: 0;
}
.dbt-canvas-tv { display: grid; gap: 8px; }
.dbt-canvas-tv-title { font-size: 13.5px; color: var(--dsw-alias-label-primary); }
.dbt-canvas-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 8px; }
.dbt-canvas-kpi-grid.is-compact { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.dbt-canvas-val-success { color: var(--dsw-alias-state-success-primary, #15803d); }
.dbt-canvas-val-warn { color: var(--dsw-alias-state-warn-primary, #b45309); }
.dbt-canvas-val-danger { color: var(--dsw-alias-state-error-primary, #dc2626); }.dbt-canvas-ruler-track {
  position: relative; height: 12px; border-radius: 999px; overflow: hidden;
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1));
  border: 1px solid var(--dsw-alias-border-l1);
}
.dbt-canvas-ruler-track.is-uncertain {
  background: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 14%, transparent) 0 6px,
    transparent 6px 12px
  );
}
.dbt-canvas-ruler-uncertain-band {
  position: absolute; top: 0; bottom: 0;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 28%, transparent);
}
.dbt-canvas-zone { position: absolute; top: 0; bottom: 0; opacity: 0.24; }
.dbt-canvas-zone.is-danger { background: var(--dsw-alias-state-error-primary, #dc2626); }
.dbt-canvas-zone.is-warn { background: var(--dsw-alias-state-warn-primary, #d97706); }
.dbt-canvas-zone.is-success { background: var(--dsw-alias-state-success-primary, #16a34a); }
.dbt-canvas-tick {
  position: absolute; top: 0; bottom: 0; width: 2px; background: var(--dsw-alias-label-secondary); opacity: 0.7;
}
.dbt-canvas-dot {
  position: absolute; top: 50%; width: 10px; height: 10px; border-radius: 50%;
  transform: translate(-50%, -50%); border: 2px solid var(--dsw-alias-bg-base);
}
.dbt-canvas-dot.is-danger { background: var(--dsw-alias-state-error-primary, #dc2626); }
.dbt-canvas-dot.is-warn { background: var(--dsw-alias-state-warn-primary, #d97706); }
.dbt-canvas-dot.is-success { background: var(--dsw-alias-state-success-primary, #16a34a); }
.dbt-canvas-dot.is-neutral { background: var(--dsw-alias-label-secondary); }
.dbt-canvas-ruler-legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.dbt-canvas-lever-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
.dbt-canvas-lever {
  display: grid; gap: 6px; padding: 8px 10px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); font-size: 12px;
}
.dbt-canvas-lever.is-toggle { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dbt-canvas-lever-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dbt-canvas-range { width: 100%; accent-color: var(--dbt-brand-text); }
.dbt-canvas-bars { display: grid; gap: 8px; }
.dbt-canvas-bar-row { display: grid; gap: 4px; font-size: 12px; }
.dbt-canvas-bar-row.is-unlocked {
  padding: 6px 8px; border-radius: 8px;
  border: 1px dashed var(--dsw-alias-state-warn-primary, #d97706);
}
.dbt-canvas-bar-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.dbt-canvas-bar-track { height: 7px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1)); overflow: hidden; }
.dbt-canvas-bar-fill { display: block; height: 100%; border-radius: 999px; }
.dbt-canvas-bar-fill.is-brand { background: var(--dsw-alias-button-info-fill, #2563eb); }
.dbt-canvas-bar-fill.is-warn { background: var(--dsw-alias-state-warn-primary, #d97706); }
.dbt-canvas-bar-fill.is-danger { background: var(--dsw-alias-state-error-primary, #dc2626); }
.dbt-canvas-bar-fill.is-success { background: var(--dsw-alias-state-success-primary, #16a34a); }
.dbt-canvas-bar-fill.is-neutral { background: var(--dsw-alias-label-secondary); }
.dbt-cf-signed-wrap { display: grid; gap: 6px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dbt-cf-signed-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 12px; font-weight: 600; }
.dbt-cf-signed-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(72px, 1fr)); gap: 8px; align-items: stretch; }
.dbt-cf-col { display: flex; flex-direction: column; align-items: center; gap: 3px; }
.dbt-cf-half { height: 48px; width: 100%; display: flex; justify-content: center; }
.dbt-cf-half.is-top { align-items: flex-end; }
.dbt-cf-half.is-bottom { align-items: flex-start; }
.dbt-cf-zero-axis { width: 100%; height: 2px; background: var(--dsw-alias-border-l2); }
.dbt-cf-bar { width: 22px; border-radius: 4px; }
.dbt-cf-bar.is-pos { background: var(--dsw-alias-state-success-primary, #16a34a); border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
.dbt-cf-bar.is-neg { background: var(--dsw-alias-state-error-primary, #dc2626); border-top-left-radius: 0; border-top-right-radius: 0; }
.dbt-cf-val { font-size: 11px; }
.dbt-cf-day { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.dbt-canvas-matrix-wrap { overflow-x: auto; margin-top: 8px; }
.dbt-canvas-matrix { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.dbt-canvas-matrix th, .dbt-canvas-matrix td {
  padding: 5px 7px; border: 1px solid var(--dsw-alias-border-l1); text-align: center;
}
.dbt-canvas-matrix td.is-success { background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #16a34a) 12%, transparent); }
.dbt-canvas-matrix td.is-warn { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 14%, transparent); }
.dbt-canvas-matrix td.is-danger { background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 14%, transparent); }
.dbt-canvas-unknowns {
  margin-top: 8px; padding: 9px 11px; border-radius: 8px;
  border: 1px dashed var(--dsw-alias-state-warn-primary, #d97706); display: grid; gap: 5px;
}

/* V6.1 Full-Width Data & Configuration Hub + Bottom-Left Icon Dock + Slim Settings */
.dbt-hub-root {
  height: 100%; overflow-y: auto; container-type: inline-size;
  background: var(--dsw-alias-bg-base, #ffffff); color: var(--dsw-alias-label-primary, #0f172a);
}
.dbt-hub-inner {
  max-width: 1120px; margin: 0 auto; padding: 20px 26px 40px; display: grid; gap: 16px; min-width: 0;
  align-content: start; grid-auto-rows: max-content;
}.dbt-hub-title-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.dbt-hub-title { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
.dbt-hub-sub { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary, #64748b); }
.dbt-hub-body { min-width: 0; display: grid; gap: 16px; align-content: start; grid-auto-rows: max-content; }
.dbt-hub-inline-pane { display: grid; gap: 14px; min-width: 0; align-content: start; grid-auto-rows: max-content; }
.dbt-hub-header-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.dbt-hub-refresh-btn { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.dbt-hub-refresh-btn.is-done {
  color: var(--dbt-success-text);
  border-color: color-mix(in srgb, var(--dbt-success, #16a34a) 45%, transparent);
}
@keyframes dbt-spin { to { transform: rotate(360deg); } }
.dbt-hub-refresh-btn.is-spinning svg { animation: dbt-spin 0.9s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .dbt-hub-refresh-btn.is-spinning svg { animation: none; }
}
.dbt-hub-context-strip {
  flex: 0 0 auto;
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 8px 26px; font-size: 12.5px;
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #2563eb) 10%, var(--dsw-alias-bg-base, #fff));
  color: var(--dbt-brand-text);
  border-bottom: 1px solid var(--dsw-alias-border-l1, var(--dbt-line));
}
.dbt-hub-section-divider {
  display: grid; gap: 12px; padding-top: 16px; margin-top: 4px;
  border-top: 1px solid var(--dsw-alias-border-l1, var(--dbt-line));
}
.dbt-hub-section-title {
  margin: 0; font-size: 14px; font-weight: 650; color: var(--dbt-ink);
}
.dbt-lineage-raw-list {
  margin: 8px 0 0; max-height: 220px; overflow-y: auto; display: grid; gap: 4px;
}
.dbt-panellist-trailing-status { display: inline-flex; align-items: center; }
.dbt-panellist-status-dot {
  width: 7px; height: 7px; border-radius: 999px; display: inline-block; flex: 0 0 7px;
  background: var(--dbt-warn, #d97706);
}
.dbt-panellist-status-dot.is-error { background: var(--dbt-danger, #dc2626); }
.dbt-panellist-status-dot.is-warn,
.dbt-panellist-status-dot.is-lag,
.dbt-panellist-status-dot.is-expired { background: var(--dbt-warn, #d97706); }
.dbt-excluded-sources-bar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 2px 0;
}
.dbt-excluded-source-chip {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 500;
  background: color-mix(in srgb, var(--dbt-warn, #d97706) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--dbt-warn, #d97706) 40%, transparent);
  color: var(--dbt-warn-text);
}
.dbt-excluded-source-restore {
  border: 0; background: transparent; color: inherit; cursor: pointer;
  min-width: 24px; min-height: 24px; padding: 0;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 13px; line-height: 1; font-weight: 700;
}
.dbt-excluded-source-restore:focus-visible { outline: 2px solid var(--dbt-brand-text); border-radius: 4px; }
.dbt-hub-empty {
  display: grid; justify-items: center; align-content: center; grid-auto-rows: max-content; gap: 10px; padding: 44px 20px; border-radius: 14px;
  border: 1px dashed var(--dsw-alias-border-l2, #cbd5e1); text-align: center;
}
.dbt-hub-empty > .dbt-btn { height: auto; align-self: center; justify-self: center; }
.dbt-hub-rules-split {
  display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); gap: 16px; align-items: start;
}
.dbt-rules-input-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.dbt-lineage-wrap { display: grid; gap: 14px; min-width: 0; }
.dbt-lineage-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; min-width: 0; }
.dbt-lineage-card {
  display: grid; gap: 8px; padding: 14px 16px; border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l1, #e2e8f0); background: var(--dsw-alias-bg-layer-1, #f8fafc); min-width: 0;
}
.dbt-lineage-list { display: grid; gap: 5px; min-width: 0; }
.dbt-lineage-item {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 9px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1, #e2e8f0);
  background: var(--dsw-alias-bg-base, #ffffff); font-size: 12px; min-width: 0;
}
.dbt-lineage-file { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.dbt-panel-card {
  display: grid; gap: 10px; padding: 14px 16px; border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l1, #e2e8f0); background: var(--dsw-alias-bg-layer-1, #f8fafc); min-width: 0;
}
.dbt-code-pre {
  margin: 0; padding: 12px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1, #e2e8f0);
  background: var(--dsw-alias-bg-base, #ffffff); color: var(--dsw-alias-label-primary, #0f172a);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.5;
  overflow-x: auto; max-height: 360px;
}
.dbt-code-pre.stale { opacity: 0.6; }
.dbt-settings-kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dbt-hub-rules-stack { display: flex; flex-direction: column; gap: 16px; min-width: 0; }.dbt-arch-hub { display: flex; flex-direction: column; gap: 12px; min-width: 0; }.dbt-arch-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.dbt-arch-card {
  text-align: left; display: flex; flex-direction: column; gap: 6px; padding: 12px; border-radius: 10px; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l2, #e5e7eb);
  background: var(--dsw-alias-bg-layer-2, #ffffff);
  color: var(--dsw-alias-label-primary, #111827);
  min-width: 0;
}
.dbt-arch-card:hover { border-color: var(--dbt-brand-text); }
.dbt-arch-card.is-active {
  border-color: var(--dbt-brand-text);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #2563eb) 8%, var(--dsw-alias-bg-layer-2, #ffffff));
}
.dbt-arch-card-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; width: 100%; }
.dbt-arch-code { font-size: 11px; font-weight: 700; padding: 1px 6px; border-radius: 6px; background: var(--dsw-alias-bg-layer-1, #f3f4f6); color: var(--dsw-alias-label-secondary, #4b5563); }
.dbt-arch-card-name { font-size: 13px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.dbt-arch-card-metric { font-size: 11px; color: var(--dsw-alias-label-secondary, #6b7280); overflow-wrap: anywhere; }
.dbt-arch-detail { display: flex; flex-direction: column; gap: 14px; }
.dbt-arch-detail-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }.dbt-arch-block { min-width: 0; }
.dbt-arch-subhead { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary, #111827); }.dbt-arch-expr { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; margin-top: 2px; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary, #111827); }.dbt-arch-wf-item { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; font-size: 11px; overflow-wrap: anywhere; }.dbt-ac-card { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-radius: 10px; background: var(--dsw-alias-bg-layer-1, #fafafa); }
.dbt-ac-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.dbt-ac-list { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.dbt-ac-meta { font-size: 12px; color: var(--dsw-alias-label-secondary, #6b7280); }
.dbt-ac-notice { font-size: 12px; color: var(--dsw-alias-label-secondary, #6b7280); margin: 0; }
.dbt-ac-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dbt-ac-status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; }.dbt-consultant-wf { display: flex; flex-direction: column; gap: 10px; border-top: 1px dashed var(--dsw-alias-border-l2, #d1d5db); padding-top: 10px; }.dbt-tv-wf-role-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; padding: 4px 8px; border-radius: 6px; background: var(--dsw-alias-bg-layer-1, #f9fafb); }
.dbt-tv-wf-gates { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
@container (max-width: 960px) {
  .dbt-arch-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }}
@container (max-width: 820px) {
  .dbt-hub-rules-split { grid-template-columns: minmax(0, 1fr); }
  .dbt-intake-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dbt-ai-split { grid-template-columns: minmax(0, 1fr); }
  .dbt-custom-form { grid-template-columns: minmax(0, 1fr); }
}
@container (max-width: 680px) {
  .dbt-lineage-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-rules-input-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-intake-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-arch-grid { grid-template-columns: minmax(0, 1fr); }  .dbt-hub-inner { padding: 14px 14px 28px; }
}
@media (max-width: 960px) {
  .dbt-lineage-grid { grid-template-columns: minmax(0, 1fr); }
}

/* V7.2 Front-Desk Audit Cards & Backstage Isolated Charter Studio */
.dbt-tv-canvas-wrap { display: flex; flex-direction: column; gap: 4px; }
.dbt-tv-foot-link-row { display: flex; justify-content: flex-end; padding-top: 6px; border-top: 1px dashed var(--dsw-alias-border-l1, #e5e7eb); margin-top: 6px; }
.dbt-tv-studio-link {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  border: none;
  background: transparent;
  color: var(--dbt-muted, #64748b);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  padding: 2px 4px;
}
.dbt-tv-studio-link:hover { color: var(--dbt-brand-text); text-decoration: underline; }
.dbt-audit-inspect-btn { margin-left: auto; font-size: 12px; padding: 3px 8px; }
.dbt-audit-delta {
  margin: 8px 0;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 35%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 8%, transparent);
}
.dbt-audit-delta-title { font-size: 11px; font-weight: 700; color: var(--dbt-muted, #475569); margin-bottom: 6px; }
.dbt-audit-delta-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
  align-items: center;
}
.dbt-audit-delta-col { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dbt-audit-delta-col strong { font-size: 15px; overflow-wrap: anywhere; }
.dbt-audit-delta-col.is-locked strong { color: var(--dsw-alias-state-error-primary, #dc2626); }
.dbt-audit-delta-col.is-saved strong { color: var(--dsw-alias-state-success-primary, #16a34a); }
.dbt-audit-delta-lbl { font-size: 11px; color: var(--dbt-muted, #64748b); }
.dbt-audit-delta-arrow { color: var(--dbt-muted, #64748b); font-weight: 700; }
.dbt-wf-skeleton-list { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
.dbt-wf-clarify-box { margin: 8px 0; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 10%, transparent); }
.dbt-wf-wave-rail {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
  margin: 10px 0;
}
.dbt-wf-wave-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, #e5e7eb);
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  min-width: 0;
}
.dbt-wf-parallel-lane {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, #2563eb) 45%, transparent);
}
.dbt-wf-wave-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11px; font-weight: 700; color: var(--dbt-muted, #475569); }
.dbt-wf-step-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, #e2e8f0);
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dbt-ink, #0f172a);
  font: inherit;
  cursor: pointer;
  min-width: 0;
  overflow-wrap: anywhere;
}
.dbt-wf-step-btn:hover { border-color: var(--dbt-brand-text); }
.dbt-wf-step-btn.is-selected {
  border-color: var(--dbt-brand-text);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #2563eb) 8%, var(--dsw-alias-bg-base, #ffffff));
}
.dbt-wf-step-title { font-size: 12.5px; font-weight: 600; overflow-wrap: anywhere; }
.dbt-wf-receipt {
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, #e2e8f0);
  background: var(--dsw-alias-bg-base, #ffffff);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dbt-wf-retry-story {
  padding: 8px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #d97706) 9%, transparent);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}
.dbt-wf-check-list { display: flex; flex-direction: column; gap: 4px; }
.dbt-wf-check-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 5px 8px;
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  font-size: 12px;
}
.dbt-wf-check-row.is-locked { opacity: 0.85; }
.dbt-wf-check-lbl { min-width: 0; overflow-wrap: anywhere; }
.dbt-desk-action-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }

/* Cohesive Light Theme-Aware Topbar for Unified 「资料与规程」 */
.dbt-studio-shell { container-type: inline-size; }
.dbt-studio-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  flex-wrap: wrap;
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dbt-ink, #0f172a);
  padding: 14px 20px;
  border-bottom: 1px solid var(--dsw-alias-border-l1, #e2e8f0);
  position: sticky;
  top: 0;
  z-index: 10;
}
.dbt-studio-topbar-left { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; min-width: 0; flex: 1 1 280px; }
.dbt-studio-topbar-copy { min-width: 0; flex: 1; }
.dbt-studio-topbar .dbt-hub-title { color: var(--dbt-ink, #0f172a); margin: 0; font-size: 18px; font-weight: 700; }
.dbt-studio-topbar .dbt-hub-sub { color: var(--dbt-muted, #64748b); margin: 3px 0 0; font-size: 12.5px; }
.dbt-studio-topbar .dbt-btn {
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  color: var(--dbt-ink, #0f172a);
  border: 1px solid var(--dsw-alias-border-l2, #cbd5e1);
}
.dbt-studio-topbar .dbt-btn:hover { background: var(--dsw-alias-bg-layer-2, #f1f5f9); }
.dbt-intake-local-card.is-hero {
  border-color: color-mix(in srgb, var(--dbt-success, #16a34a) 36%, transparent);
  background: color-mix(in srgb, var(--dbt-success, #16a34a) 6%, var(--dbt-surface, #ffffff));
  padding: 16px 18px;
}
.dbt-intake-local-counts {
  font-size: 12px;
  font-weight: 600;
  color: var(--dbt-success-text);
}
.dbt-canonical-id {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid var(--dbt-line, var(--dsw-alias-border-l2, #cbd5e1));
  background: var(--dbt-raised, var(--dsw-alias-bg-layer-1, #f8fafc));
  color: var(--dbt-muted, var(--dsw-alias-label-secondary, #64748b));
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.4;
  white-space: nowrap;
}
.dbt-mobile-bottom-nav { display: none; }
.dbt-intake-grid.is-compact {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 960px) {
  .dbt-intake-grid.is-compact { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 600px) {
  .dbt-intake-grid.is-compact { grid-template-columns: minmax(0, 1fr); }
}
.dbt-intake-card.is-quiet {
  opacity: 0.86;
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
}
.dbt-lineage-file-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dbt-lineage-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--dbt-ink, #0f172a);
}
.dbt-arch-id-pair {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dbt-arch-id-key {
  font-size: 11px;
  color: var(--dbt-muted, #64748b);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.dbt-arch-id-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, #cbd5e1);
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  color: var(--dbt-ink, #0f172a);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-arch-id-chip code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 600;
}
.dbt-arch-id-copy {
  color: var(--dbt-brand-text);
  font-weight: 600;
}
.dbt-arch-field-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dbt-arch-param-key {
  font-size: 10.5px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--dsw-alias-bg-layer-1, #f1f5f9);
  color: var(--dbt-muted, #64748b);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.dbt-arch-input-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
}
.dbt-arch-input-wrap .dbt-input { flex: 1 1 auto; min-width: 0; }
.dbt-arch-input-unit {
  font-size: 13px;
  font-weight: 600;
  color: var(--dbt-muted, #64748b);
  flex: 0 0 auto;
}
.dbt-arch-clause-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.dbt-arch-clause-id {
  min-height: 24px;
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--dsw-alias-border-l2, #cbd5e1);
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  color: var(--dbt-muted, #475569);
  border-radius: 6px;
  padding: 2px 7px;
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  cursor: pointer;
  flex: 0 0 auto;
}
.dbt-arch-clause-id:hover {
  border-color: var(--dbt-brand-text);
  color: var(--dbt-brand-text);
}
.dbt-arch-wf-ids {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.dbt-studio-toggle-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  flex: 1 1 auto;
  min-width: 0;
}
.dbt-legacy-rules-details {
  border: 1px solid var(--dsw-alias-border-l1, #e2e8f0);
  border-radius: 10px;
  padding: 10px 14px;
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
}
.dbt-legacy-rules-details > summary {
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--dbt-muted, #475569);
}
.dbt-legacy-rules-body { margin-top: 12px; }
.dbt-bay-empty-card {
  border: 1px dashed var(--dsw-alias-border-l2, #cbd5e1);
  border-radius: 10px;
  padding: 14px 16px;
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
}
.dbt-bay-redteam-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  list-style: none;
}
.dbt-studio-subtabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin: 12px 0;
  border-bottom: 1px solid var(--dsw-alias-border-l2, #e2e8f0);
  padding-bottom: 8px;
}
.dbt-studio-subtab {
  border: 1px solid var(--dsw-alias-border-l2, #e2e8f0);
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  color: var(--dbt-ink, #0f172a);
  padding: 6px 12px;
  border-radius: 8px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.dbt-studio-subtab.is-active {
  background: var(--dsw-alias-button-info-fill, #2563eb);
  border-color: var(--dbt-brand-text);
  color: var(--dsw-alias-label-primary-inverted, #ffffff);
}
.dbt-studio-flow-split {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(260px, 1fr);
  gap: 12px;
  align-items: start;
}
.dbt-studio-inspector {
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, #e2e8f0);
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.dbt-studio-inspector-body { display: flex; flex-direction: column; gap: 8px; }
.dbt-studio-kv { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
.dbt-studio-moq-card {
  margin-top: 12px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2, #e2e8f0);
  background: var(--dsw-alias-bg-base, #ffffff);
}
.dbt-studio-moq-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.dbt-studio-moq-cell {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1, #e2e8f0);
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
}
.dbt-studio-trial-strip {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-button-info-fill, #2563eb) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #2563eb) 6%, transparent);
  margin-bottom: 12px;
}
.dbt-studio-toggle-list { display: flex; flex-direction: column; gap: 6px; }
.dbt-studio-toggle-row { display: flex; align-items: center; gap: 8px; font-size: 12.5px; cursor: pointer; }
.dbt-studio-save-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 14px; }
.dbt-range { width: 100%; accent-color: var(--dbt-brand-text); }
.dbt-select {
  font: inherit;
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2, #cbd5e1);
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dbt-ink, #0f172a);
}
.dbt-arch-stage { padding: 10px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l2, #e2e8f0); background: var(--dsw-alias-bg-layer-1, #f8fafc); }
.dbt-arch-stage.has-wf { border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, #2563eb) 38%, transparent); }
.dbt-arch-stage-head { display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 6px; }
.dbt-arch-stages { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.dbt-arch-consultant-body { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
.dbt-arch-path-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.dbt-arch-export-block { display: flex; flex-direction: column; gap: 6px; }
.dbt-consultant-wf-card { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1, #e2e8f0); }
.dbt-consultant-wf-meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
@container (max-width: 820px) {
  .dbt-studio-flow-split { grid-template-columns: minmax(0, 1fr); }
  .dbt-audit-delta-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-audit-delta-arrow { display: none; }
}
@media (max-width: 720px) {
  .dbt-mobile-bottom-nav {
    position: sticky;
    bottom: 0;
    z-index: 40;
    flex: 0 0 auto;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 6px;
    padding: 8px 10px calc(8px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--dbt-line, var(--dsw-alias-border-l2, #e2e8f0));
    background: var(--dbt-surface, var(--dsw-alias-bg-base, #ffffff));
  }
  .dbt-mobile-nav-btn {
    border: 1px solid var(--dbt-line-soft, var(--dsw-alias-border-l1, #e2e8f0));
    border-radius: 8px;
    background: var(--dbt-raised, var(--dsw-alias-bg-layer-1, #f8fafc));
    color: var(--dbt-ink, var(--dsw-alias-label-primary, #0f172a));
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    padding: 7px 6px;
    cursor: pointer;
  }
  .dbt-mobile-nav-btn.is-active {
    border-color: var(--dbt-brand-text);
    background: color-mix(in srgb, var(--dbt-brand, var(--dsw-alias-button-info-fill, #2563eb)) 12%, var(--dbt-surface, #ffffff));
    color: var(--dbt-brand-text);
  }
}
@media (max-width: 680px) {
  .dbt-studio-flow-split { grid-template-columns: minmax(0, 1fr); }
  .dbt-audit-delta-grid { grid-template-columns: minmax(0, 1fr); }
  .dbt-audit-delta-arrow { display: none; }
  .dbt-studio-topbar { padding: 10px 12px; }
}

/* === L1 Slot Shells, Real Dark Contrast, Portal Popovers & Missing Class Parity === */
.dbt-hero-calm-frame {
  display: contents;
}
.dbt-hero-calm-bg {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 6%, transparent), transparent 58%);
}

/* Shared right-sidebar scroll container for sandbox, guide, evidence, and empty states */
.dbt-rb-scroll-pane,
.dbt-sidebar-sandbox,
.dbt-companion-guide,
.dbt-sidebar-evidence {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  padding: 14px;
  display: grid;
  align-content: start;
  gap: 12px;
  color: var(--dbt-ink);
  font-size: 12.5px;
  box-sizing: border-box;
}
.dbt-sidebar-evidence { font-size: var(--dbt-fs-12); padding: 12px; }

/* Standalone Decision Desk (data-conversation-composer-overlay matches TrajectoryView) */
.dbt-desk-root {
  isolation: isolate;
  container-type: inline-size;
  height: 100%;
  overflow-y: auto;
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font-size: var(--dbt-base);
}
.dbt-desk-inner {
  padding-bottom: calc(var(--dsh-composer-height, 152px) + 28px);
}
.dbt-desk-evidence-card {
  position: sticky;
  top: 12px;
  max-height: calc(100vh - 180px);
  overflow-y: auto;
  min-width: 0;
}

/* Dark-mode WCAG AA contrast fixes (real DSH body[data-ds-dark-theme]) */
body[data-ds-dark-theme] .dbt-v8-urgent-card.is-warn .dbt-v8-urgent-meta,
body[data-ds-dark-theme] .dbt-canvas-val-warn,
body[data-ds-dark-theme] .dbt-warn-text,
body[data-ds-dark-theme] .dbt-hero-cache-tag,
body[data-ds-dark-theme] .dbt-ev-untrusted {
  color: var(--dsw-alias-state-warn-primary, #f59e0b);
}
.dbt-canvas-val-warn { color: #b45309; }
.dbt-tv-studio-link { color: var(--dbt-brand-text); }
body[data-ds-dark-theme] .dbt-tv-studio-link { color: var(--dsw-alias-button-info-fill, #7aaaff); }
.dbt-ac-card {
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  border-color: var(--dbt-line);
}
.dbt-ac-card .dbt-btn {
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  border-color: var(--dbt-line);
}
.dbt-ac-card .dbt-btn-primary {
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 80%, #0f172a);
  color: var(--dsw-alias-label-primary-inverted, #fff);
  border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 80%, #0f172a);
}
body[data-ds-dark-theme] .dbt-ac-card .dbt-btn-primary {
  background: var(--dsw-alias-button-info-fill, #6d96f0);
  color: var(--dsw-alias-label-primary-inverted, #151517);
  border-color: var(--dsw-alias-button-info-fill, #6d96f0);
}
.dbt-ac-card .dbt-tag {
  color: var(--dbt-muted);
  border-color: var(--dbt-line);
  background: var(--dbt-fill-soft);
}
.dbt-studio-subtab.is-active {
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 80%, #0f172a);
  border-color: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 80%, #0f172a);
  color: var(--dsw-alias-label-primary-inverted, #fff);
}
body[data-ds-dark-theme] .dbt-studio-subtab.is-active {
  background: var(--dsw-alias-button-info-fill, #6d96f0);
  border-color: var(--dsw-alias-button-info-fill, #6d96f0);
  color: var(--dsw-alias-label-primary-inverted, #151517);
}

/* Mobile z-index hierarchy: bottom nav (40) < deal drawer (60) < router modal (80) < overlay (120) */
.dbt-v8-drawer-backdrop { z-index: 60; }
.dbt-router-backdrop {
  z-index: 80;
  background: color-mix(in srgb, #000 44%, transparent);
}
body[data-ds-dark-theme] .dbt-router-backdrop {
  background: color-mix(in srgb, #000 62%, transparent);
}
.dbt-overlay-backdrop {
  z-index: 120;
  background: color-mix(in srgb, #000 44%, transparent);
}
body[data-ds-dark-theme] .dbt-overlay-backdrop {
  background: color-mix(in srgb, #000 64%, transparent);
}

/* Safe-area top clearance & flex scroll hygiene */
.dbt-v8-drawer-head {
  flex: 0 0 auto;
  padding-top: calc(var(--dsh-frame-top-clearance, 0px) + 14px);
}
.dbt-v8-drawer-body { min-height: 0; }
.dbt-studio-topbar {
  flex: 0 0 auto;
  padding-top: calc(var(--dsh-frame-top-clearance, 0px) + 12px);
}
.dbt-hub-root {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}
.dbt-hub-inner {
  flex: 1 1 auto;
  width: 100%;
  box-sizing: border-box;
}
.dbt-topbar-left { overflow: visible; }
.dbt-topbar-left .dbt-nav-tab { flex: 0 0 auto; }

/* Portal popover baseline */
.dbt-portal-popover {
  position: fixed;
  z-index: 140;
  width: 284px;
  max-width: calc(100vw - 16px);
  max-height: min(420px, calc(100vh - 24px));
  overflow-y: auto;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--dbt-line);
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  color: var(--dbt-ink);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  display: grid;
  gap: 8px;
  box-sizing: border-box;
}

/* Unified accessible Mouse Over tooltip (WCAG 1.4.13) */
.dbt-tooltip-anchor {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
}
.dbt-portal-tooltip {
  position: fixed;
  z-index: 160;
  max-width: 260px;
  padding: 6px 9px;
  border-radius: 7px;
  background: #0f172a;
  color: #f8fafc;
  font-size: 11.5px;
  font-weight: 450;
  line-height: 1.45;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.28);
  border: 1px solid rgba(255, 255, 255, 0.12);
  pointer-events: auto;
  overflow-wrap: anywhere;
  box-sizing: border-box;
}
body[data-ds-dark-theme] .dbt-portal-tooltip {
  background: #f8fafc;
  color: #0f172a;
  border-color: rgba(15, 23, 42, 0.14);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.48);
}

/* Rightbar & table overflow containment (FIX-05) */
.dbt-dossier,
.dbt-dossier-scroll,
.dbt-sidebar-evidence,
.dbt-sidebar-sandbox,
.dbt-companion-guide,
.dbt-desk-root {
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.dbt-dossier { overflow-x: hidden; }
.dbt-dossier-switcher { min-width: 0; max-width: 100%; }
.dbt-original-table-wrap { max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
.dbt-arch-input-wrap { max-width: 140px; }
.dbt-chip-btn, .dbt-pulse-link { min-height: 26px; display: inline-flex; align-items: center; }
.dbt-v8-drawer-title { word-break: keep-all; }
.dbt-v8-fact-label { word-break: keep-all; }
@media (max-width: 720px) {
  .dbt-page, .dbt-hub-inner { padding-bottom: 84px; }
  .dbt-v8-drawer-backdrop { z-index: 120; }
  .dbt-v8-drawer-title { font-size: var(--dbt-fs-18); }
  .dbt-v8-facts-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 480px) {
  .dbt-v8-facts-grid { grid-template-columns: minmax(0, 1fr); }
}

/* Width alignment for composer docks */
.dbt-intent-launcher,
.dbt-input-dock-stack,
.dbt-drift-banner,
.dbt-model-banner {
  width: min(calc(var(--dsh-composer-card-max-width, 760px) + 2 * var(--dsh-composer-side-clearance, 16px)), 100%);
  margin-inline: auto;
  box-sizing: border-box;
}

/* Grid min-width: 0 to prevent inner overflow blowouts */
.dbt-drawer-content,
.dbt-evidence-list,
.dbt-it-shell,
.dbt-bay-grid,
.dbt-tv-card,
.dbt-dossier-scroll,
.dbt-dossier-body,
.dbt-sandbox { min-width: 0; }
.dbt-drawer-header > div { min-width: 0; flex: 1 1 auto; }
.dbt-drawer-title { overflow-wrap: anywhere; }
.dbt-table-scroll { width: 100%; overflow-x: auto; min-width: 0; }
.dbt-cf-signed-grid { grid-template-columns: repeat(auto-fit, minmax(108px, 1fr)); }
.dbt-v8-tl-item:disabled { opacity: 0.6; cursor: not-allowed; }

/* Unified focus-visible ring across all surfaces */
.dbt-studio-subtab:focus-visible,
.dbt-dossier-subtab:focus-visible,
.dbt-dossier-chip:focus-visible,
.dbt-dossier-file-row:focus-visible,
.dbt-dossier-list-btn:focus-visible,
.dbt-guide-card:focus-visible,
.dbt-desk-pill:focus-visible,
.dbt-desk-list-row:focus-visible,
.dbt-desk-priority-card:focus-visible,
.dbt-scenario-pill:focus-visible,
.dbt-mobile-nav-btn:focus-visible,
.dbt-hub-refresh-btn:focus-visible,
.dbt-excluded-source-restore:focus-visible,
.dbt-companion-btn:focus-visible,
.dbt-menu-item:focus-visible,
.dbt-ql-item:focus-visible,
.dbt-router-opt:focus-visible,
.dbt-arch-card:focus-visible,
.dbt-wf-step-btn:focus-visible,
.dbt-ev-tab:focus-visible,
.dbt-pulse-link:focus-visible,
.dbt-quick-launch-btn:focus-visible,
.dbt-v8-pill:focus-visible,
.dbt-v8-tl-item:focus-visible {
  outline: 2px solid var(--dbt-brand);
  outline-offset: 2px;
}
.dbt-quick-ask-bar:focus-within {
  outline: 2px solid color-mix(in srgb, var(--dbt-brand) 65%, transparent);
  outline-offset: 1px;
  border-color: var(--dbt-brand-text);
}

/* Inline feedback, conflict confirmation, and dossier file peek */
.dbt-sandbox-banner.ok {
  border-color: color-mix(in srgb, var(--dbt-success) 48%, var(--dbt-line));
  background: color-mix(in srgb, var(--dbt-success) 10%, var(--dbt-surface));
  color: var(--dbt-ink);
}.dbt-inline-error {
  font-size: var(--dbt-fs-11);
  color: var(--dbt-danger-text);
  font-weight: 500;
}.dbt-dossier-file-entry { display: grid; gap: 6px; }
.dbt-confirm-row { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
/* Complete class definitions for ArchetypeHubView & previously undefined shared classes */
.dbt-arch-hub-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--dbt-line-soft);
}
.dbt-arch-hub-title {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  color: var(--dbt-ink);
}
.dbt-arch-hub-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.dbt-arch-detail-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dbt-studio-flow-panel {
  display: grid;
  gap: 12px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
  min-width: 0;
}
.dbt-studio-customize-panel {
  display: grid;
  gap: 12px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
  min-width: 0;
}
.dbt-arch-stage-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--dbt-fill-strong);
  color: var(--dbt-muted);
}
.dbt-arch-wf-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--dbt-ink);
  overflow-wrap: anywhere;
}
.dbt-arch-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  min-width: 0;
}
@container (max-width: 780px) {
  .dbt-arch-detail-grid { grid-template-columns: minmax(0, 1fr); }
}
.dbt-arch-formula-list,
.dbt-arch-clause-list {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 8px;
  font-size: 12px;
  color: var(--dbt-ink);
}
.dbt-arch-thresholds {
  display: grid;
  gap: 10px;
  min-width: 0;
}
.dbt-arch-field {
  display: grid;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
  min-width: 0;
}
.dbt-arch-field-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--dbt-ink);
}
.dbt-arch-field-cur {
  font-size: 12px;
  color: var(--dbt-muted);
  font-variant-numeric: tabular-nums;
}
.dbt-arch-consultant {
  border: 1px dashed var(--dbt-line);
  border-radius: 10px;
  padding: 10px 12px;
  background: var(--dbt-raised);
}
.dbt-audit-card { display: grid; gap: 10px; min-width: 0; }
.dbt-bay-redteam-details {
  border: 1px solid var(--dbt-line-soft);
  border-radius: 9px;
  padding: 8px 10px;
  background: var(--dbt-raised);
}.dbt-evidence-columns { font-size: 11px; color: var(--dbt-muted); overflow-wrap: anywhere; }
.dbt-evidence-locator { font-size: 11px; color: var(--dbt-muted); }
.dbt-evidence-source { font-size: 11px; color: var(--dbt-ink); font-weight: 500; }
.dbt-heading { display: grid; gap: 4px; min-width: 0; }
.dbt-quote-list { display: grid; gap: 10px; min-width: 0; }
.dbt-refresh { white-space: nowrap; }
.dbt-rhythm-view { display: grid; gap: 12px; min-width: 0; }
.dbt-studio { display: grid; gap: 14px; min-width: 0; }
.dbt-studio-return-btn { flex: 0 0 auto; white-space: nowrap; }
.dbt-tv-chip { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
span.dbt-tv-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-fill-soft);
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-11);
}
.dbt-draft-feedback {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  font-size: var(--dbt-fs-12);
}
.dbt-draft-feedback.is-ok {
  border-color: color-mix(in srgb, var(--dbt-success) 40%, var(--dbt-line));
  color: var(--dbt-success-text);
}
.dbt-draft-feedback.is-err {
  border-color: color-mix(in srgb, var(--dbt-danger) 45%, var(--dbt-line));
  color: var(--dbt-danger-text);
}
.dbt-draft-feedback.is-conflict {
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #f59e0b) 45%, var(--dbt-line));
  color: var(--dsw-alias-state-warn-label, var(--dbt-ink));
}
.dbt-draft-conflict-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.dbt-field-error {
  margin-top: 4px;
  color: var(--dbt-danger-text);
  font-size: var(--dbt-fs-12);
  line-height: 1.4;
}
.dbt-quick-ask-wrap {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.dbt-router-session-list {
  display: grid;
  gap: 6px;
  margin-top: 6px;
}

/* Wave 4: Hybrid Cloud Strips, Side-by-Side Conflict Compare, Connected Cloud Intake & Live Wizard */
.dbt-v8-remote-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dbt-success) 32%, var(--dbt-line));
  background: color-mix(in srgb, var(--dbt-success) 6%, var(--dbt-raised));
  font-size: var(--dbt-fs-12);
}
.dbt-v8-remote-strip-main {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.dbt-v8-remote-strip-names {
  font-weight: 600;
  color: var(--dbt-ink);
}
.dbt-v8-remote-strip-time {
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-11);
}
.dbt-v8-remote-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--dbt-brand-text);
  border: 1px solid color-mix(in srgb, var(--dbt-brand) 36%, transparent);
  background: color-mix(in srgb, var(--dbt-brand) 10%, transparent);
  white-space: nowrap;
}
.dbt-v8-conflict-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--dbt-warn-text);
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 42%, transparent);
  background: color-mix(in srgb, var(--dbt-warn) 12%, transparent);
  white-space: nowrap;
}
.dbt-v8-conflict-compare {
  display: grid;
  gap: 8px;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 40%, var(--dbt-line));
  background: color-mix(in srgb, var(--dbt-warn) 7%, var(--dbt-raised));
}
.dbt-v8-conflict-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: var(--dbt-fs-13);
}
.dbt-v8-conflict-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.dbt-v8-conflict-col {
  display: grid;
  gap: 3px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
  min-width: 0;
}
.dbt-v8-conflict-col.is-selected {
  border-color: color-mix(in srgb, var(--dbt-brand) 48%, var(--dbt-line));
}
.dbt-v8-conflict-label {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: var(--dbt-fs-11);
  color: var(--dbt-muted);
}
.dbt-v8-conflict-meta {
  font-size: var(--dbt-fs-11);
  color: var(--dbt-muted);
}
.dbt-v8-conflict-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.dbt-intake-cloud-list {
  display: grid;
  gap: 10px;
  padding: 13px 15px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--dbt-brand) 34%, var(--dbt-line));
  background: color-mix(in srgb, var(--dbt-brand) 5%, var(--dbt-surface));
}
.dbt-intake-cloud-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.dbt-intake-cloud-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dbt-intake-cloud-rows {
  display: grid;
  gap: 6px;
}
.dbt-intake-cloud-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
}
.dbt-intake-cloud-row.is-warn {
  border-color: color-mix(in srgb, var(--dbt-warn) 45%, var(--dbt-line));
}
.dbt-intake-cloud-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.dbt-intake-cloud-row-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
}
.dbt-wizard-card {
  border-color: color-mix(in srgb, var(--dbt-brand) 36%, var(--dbt-line));
}
.dbt-wizard-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.dbt-wizard-field {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.dbt-wizard-field-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--dbt-muted);
}
.dbt-wizard-stepper {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
}
.dbt-wizard-step {
  font-size: 11.5px;
  font-weight: 500;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
  color: var(--dbt-muted);
}
.dbt-wizard-step.is-current {
  border-color: var(--dbt-brand);
  color: var(--dbt-brand);
  background: color-mix(in srgb, var(--dbt-brand) 10%, var(--dbt-surface));
  font-weight: 600;
}
.dbt-wizard-step.is-done {
  border-color: color-mix(in srgb, var(--dbt-success) 45%, var(--dbt-line));
  color: var(--dbt-success-text);
  background: color-mix(in srgb, var(--dbt-success) 8%, var(--dbt-surface));
}
.dbt-oauth-slot-frame {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
  min-width: 0;
}
.dbt-it-row-wrap {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-surface);
}
.dbt-it-row-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.dbt-it-row-account {
  padding-top: 8px;
  border-top: 1px dashed var(--dbt-line-soft);
  min-width: 0;
}
.dbt-wizard-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
}
.dbt-wizard-result {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
}
.dbt-wizard-oauth-details {
  border: 1px dashed var(--dbt-line-soft);
  border-radius: 8px;
  padding: 6px 10px;
  background: var(--dbt-surface);
}
.dbt-wizard-oauth-details > summary {
  cursor: pointer;
  font-size: 12px;
  color: var(--dbt-muted);
}
.dbt-wizard-oauth-config {
  display: grid;
  gap: 8px;
  margin-top: 6px;
}
.dbt-wizard-oauth-field {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.dbt-wizard-oauth-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--dbt-muted);
}
.dbt-wizard-oauth-copy-row {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
.dbt-wizard-oauth-mono {
  flex: 1 1 220px;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
}
.dbt-quarantine-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.dbt-panellist-count {
  font-size: 12px;
  line-height: 18px;
  color: var(--dbt-muted, var(--dsw-alias-label-secondary, #475569));
}
.dbt-cold-start-card {
  border: 1px dashed var(--dbt-brand-text, #2563eb);
  border-radius: 12px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #2563eb) 6%, var(--dsw-alias-bg-base, #ffffff));
}
.dbt-cold-steps {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.dbt-cold-step {
  border: 1px solid var(--dsw-alias-border-l1, #e2e8f0);
  border-radius: 10px;
  padding: 14px;
  background: var(--dsw-alias-bg-base, #ffffff);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.dbt-quiet-office-details {
  border: 1px solid var(--dsw-alias-border-l1, #e2e8f0);
  border-radius: 10px;
  background: var(--dsw-alias-bg-base, #ffffff);
  padding: 10px 14px;
}
.dbt-quiet-office-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
  color: var(--dbt-muted, #64748b);
  list-style: none;
}
.dbt-quiet-office-summary::-webkit-details-marker {
  display: none;
}
.dbt-quiet-office-list {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-l1, #e2e8f0);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dbt-quiet-office-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.dbt-quiet-office-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.dbt-quiet-office-glyph {
  width: 26px;
  height: 26px;
  font-size: 12px;
  border-radius: 7px;
}
.dbt-it-audience-bar {
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, #cbd5e1);
  background: var(--dsw-alias-bg-layer-1, #f8fafc);
  color: var(--dbt-muted, #64748b);
  font-size: 12px;
}
.dbt-mobile-bottom-nav.is-four-col {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

/* Minke UI/UX 1.0 (V12): Knowledge Map & Data Assistant Workbench */
.dbt-km-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.85fr);
  gap: 16px;
  padding: 18px 20px;
  border-radius: 14px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
}
.dbt-km-hero-left {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}
.dbt-km-ring {
  position: relative;
  width: 72px;
  height: 72px;
  flex: 0 0 72px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.dbt-km-ring svg {
  max-width: 72px;
  max-height: 72px;
}
.dbt-km-ring-label {
  position: absolute;
  text-align: center;
  line-height: 1.1;
}
.dbt-km-ring-pct {
  font-size: 17px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.dbt-km-ring-unit {
  display: block;
  font-size: 10px;
  color: var(--dbt-muted);
  margin-top: 2px;
}
.dbt-km-hero-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}
.dbt-km-hero-desc {
  margin: 4px 0 8px;
  font-size: 13px;
  color: var(--dbt-muted);
}
.dbt-km-hero-stats {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.dbt-km-callout {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 11px;
  border: 1px solid color-mix(in srgb, var(--dbt-accent) 34%, transparent);
  background: color-mix(in srgb, var(--dbt-accent) 8%, transparent);
}
.dbt-km-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.dbt-km-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 15px 16px;
  border-radius: 12px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
}
.dbt-km-card.is-full {
  border-color: color-mix(in srgb, var(--dbt-success) 38%, transparent);
}
.dbt-km-card.is-partial {
  border-color: color-mix(in srgb, var(--dbt-warn) 42%, transparent);
}
.dbt-km-card.is-paused {
  border-color: color-mix(in srgb, var(--dbt-danger) 45%, transparent);
}
.dbt-km-card.is-span-2 {
  grid-column: 1 / -1;
}
.dbt-km-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.dbt-km-card-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
}
.dbt-km-card-help {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--dbt-muted);
}
.dbt-km-card-seen {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dbt-layer2);
  font-size: 12.5px;
}
.dbt-km-card-gap {
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px dashed color-mix(in srgb, var(--dbt-warn) 45%, transparent);
  background: color-mix(in srgb, var(--dbt-warn) 10%, transparent);
  color: var(--dbt-warn-text);
  font-size: 12px;
}
.dbt-km-card-gap.is-danger {
  border-color: color-mix(in srgb, var(--dbt-danger) 45%, transparent);
  background: color-mix(in srgb, var(--dbt-danger) 10%, transparent);
  color: var(--dbt-danger-text);
}
.dbt-km-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 2px;
}
.dbt-km-raw-details {
  border: 1px solid var(--dbt-line);
  border-radius: 12px;
  background: var(--dbt-surface);
  overflow: hidden;
}
.dbt-km-raw-summary {
  padding: 12px 16px;
  cursor: pointer;
  font-weight: 600;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.dbt-km-raw-body {
  padding: 14px 16px 16px;
  border-top: 1px solid var(--dbt-line-soft);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Data Assistant Compact 4-Source Topology & Control Hub */
.dbt-da-topo {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dbt-da-topo-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.dbt-da-topo-card {
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  border-radius: 11px;
  padding: 10px 12px;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--dbt-ink);
  transition: border-color 0.14s, background 0.14s;
}
.dbt-da-topo-card:hover {
  background: var(--dbt-raised);
  border-color: var(--dbt-accent);
}
.dbt-da-topo-card:focus-visible,
.dbt-da-intake-tab:focus-visible,
.dbt-da-subseg-btn:focus-visible,
.dbt-da-it-fold-head:focus-visible,
.dbt-chat-conn-link:focus-visible {
  outline: 2px solid var(--dbt-accent);
  outline-offset: 2px;
}
.dbt-da-topo-card.is-selected {
  border-color: var(--dbt-accent);
  background: color-mix(in srgb, var(--dbt-accent) 10%, transparent);
}
.dbt-da-topo-card.is-alert {
  border-color: color-mix(in srgb, var(--dbt-danger) 55%, transparent);
}
.dbt-da-topo-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
}
.dbt-da-topo-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  color: var(--dbt-muted);
}
.dbt-da-topo-flow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 7px 12px;
  border-radius: 9px;
  background: var(--dbt-layer2);
  border: 1px solid var(--dbt-line-soft);
  font-size: 12px;
  color: var(--dbt-muted);
}
.dbt-da-hub {
  border: 1px solid var(--dbt-line);
  border-radius: 12px;
  background: var(--dbt-surface);
  overflow: hidden;
}
.dbt-da-hub-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
}
.dbt-da-hub-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dbt-da-source-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 11px 16px;
  border-bottom: 1px solid var(--dbt-line-soft);
}
.dbt-da-source-row:last-child {
  border-bottom: none;
}
.dbt-da-source-row.is-paused {
  background: color-mix(in srgb, var(--dbt-danger) 8%, transparent);
}
.dbt-da-source-row.is-warn {
  background: color-mix(in srgb, var(--dbt-warn) 8%, transparent);
}
.dbt-da-source-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1 1 auto;
}
.dbt-da-source-left > div {
  min-width: 0;
}
.dbt-da-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: 0 0 8px;
  background: var(--dbt-idle);
}
.dbt-da-dot.is-ok { background: var(--dbt-success); }
.dbt-da-dot.is-warn { background: var(--dbt-warn); }
.dbt-da-dot.is-danger { background: var(--dbt-danger); }
.dbt-da-source-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

/* Unified 3-Tab Intake Workbench */
.dbt-da-intake {
  border: 1px solid var(--dbt-line);
  border-radius: 12px;
  background: var(--dbt-surface);
  overflow: hidden;
}
.dbt-da-intake-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
}
.dbt-da-intake-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: var(--dbt-layer2);
  border: 1px solid var(--dbt-line-soft);
}
.dbt-da-intake-tab {
  border: none;
  background: transparent;
  color: var(--dbt-muted);
  padding: 5px 11px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.dbt-da-intake-tab.is-active {
  background: color-mix(in srgb, var(--dsw-alias-button-info-fill, #4176e6) 80%, #0f172a);
  color: var(--dsw-alias-label-primary-inverted, #fff);
}
body[data-ds-dark-theme] .dbt-da-intake-tab.is-active {
  background: var(--dsw-alias-button-info-fill, #6d96f0);
  color: var(--dsw-alias-label-primary-inverted, #151517);
}
.dbt-da-intake-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dbt-da-subseg {
  display: inline-flex;
  flex-wrap: wrap;
  max-width: 100%;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: var(--dbt-layer2);
  border: 1px solid var(--dbt-line-soft);
  align-self: flex-start;
}
.dbt-da-subseg-btn {
  border: none;
  background: transparent;
  color: var(--dbt-muted);
  padding: 5px 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.dbt-da-subseg-btn.is-active {
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
.dbt-da-agent-gate {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid color-mix(in srgb, var(--dbt-success) 34%, transparent);
  background: color-mix(in srgb, var(--dbt-success) 8%, transparent);
  font-size: 12.5px;
}
.dbt-da-it-fold {
  border: 1px solid var(--dbt-line);
  border-radius: 11px;
  background: var(--dbt-surface);
  overflow: hidden;
}
.dbt-da-it-fold.is-alert {
  border-color: color-mix(in srgb, var(--dbt-danger) 55%, transparent);
}
.dbt-da-it-fold-head {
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
  color: var(--dbt-muted);
  font-size: 12.5px;
  text-align: left;
}
.dbt-da-it-fold-head:hover {
  background: var(--dbt-fill-soft);
  color: var(--dbt-ink);
}
.dbt-da-it-fold-body {
  padding: 14px 16px 16px;
  border-top: 1px solid var(--dbt-line-soft);
}
.dbt-da-detail-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  justify-content: flex-end;
}
body[data-ds-dark-theme] .dbt-da-detail-backdrop {
  background: rgba(0, 0, 0, 0.62);
}
.dbt-da-detail-panel {
  width: min(520px, 100vw);
  height: 100%;
  background: var(--dbt-overlay);
  border-left: 1px solid var(--dbt-line);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.dbt-da-detail-head {
  padding: calc(var(--dsh-frame-top-clearance, 0px) + 14px) 18px 14px;
  border-bottom: 1px solid var(--dbt-line-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.dbt-da-detail-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 18px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dbt-da-kv-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px solid var(--dbt-line-soft);
  font-size: 12.5px;
}
.dbt-da-kv-row:last-child {
  border-bottom: none;
}
.dbt-chat-conn-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 5px 10px;
  margin-bottom: 4px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 42%, transparent);
  background: color-mix(in srgb, var(--dbt-warn) 10%, transparent);
  color: var(--dbt-warn-text);
  font-size: 12px;
}
.dbt-chat-conn-bar.is-danger {
  border-color: color-mix(in srgb, var(--dbt-danger) 45%, transparent);
  background: color-mix(in srgb, var(--dbt-danger) 10%, transparent);
  color: var(--dbt-danger-text);
}
.dbt-chat-conn-link {
  border: none;
  background: transparent;
  color: inherit;
  font-weight: 600;
  font-size: 12px;
  cursor: pointer;
  text-decoration: underline;
  padding: 0;
}
@media (max-width: 900px) {
  .dbt-km-hero,
  .dbt-km-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .dbt-da-topo-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .dbt-v8-conflict-cols,
  .dbt-wizard-form,
  .dbt-cold-steps,
  .dbt-da-topo-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .dbt-intake-cloud-row-right {
    margin-left: 0;
  }
}

`

export const CSS = SHELL_CSS
