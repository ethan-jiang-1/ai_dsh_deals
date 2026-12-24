/**
 * V7 Editorial Executive Audit Stylesheet:
 * - Harmonizes with V4–V6.1 and DSH `--dsw-alias-*` light/dark semantic tokens
 * - Tactile business-audit stamps, parallel-lane brackets, anti-self-deception
 *   delta bridge, live replay pulse, and container-query narrow/wide adaptation
 * - Zero external fonts, zero external assets, WCAG >= 4.5 contrast
 */
export const V7_CSS = `
:root,
html[data-theme="light"] {
  --dbt-bg: #f5f6f8;
  --dbt-surface: #ffffff;
  --dbt-raised: #f8fafc;
  --dbt-layer2: #eef2f6;
  --dbt-ink: #0f172a;
  --dbt-muted: #4b5563;
  --dbt-subtle: #64748b;
  --dbt-line: #dce3ec;
  --dbt-line-soft: #e9eef4;
  --dbt-brand: #1d4ed8;
  --dbt-brand-soft: rgba(29, 78, 216, 0.09);
  --dbt-success: #0f766e;
  --dbt-success-soft: rgba(15, 118, 110, 0.10);
  --dbt-warn: #b45309;
  --dbt-warn-soft: rgba(180, 83, 9, 0.11);
  --dbt-danger: #b91c1c;
  --dbt-danger-soft: rgba(185, 28, 28, 0.10);
  --dbt-stamp-border: rgba(15, 23, 42, 0.14);
  --dbt-shadow: 0 1px 2px rgba(15, 23, 42, 0.05), 0 8px 24px rgba(15, 23, 42, 0.05);
  --dbt-radius: 14px;
  --dbt-font: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
  --dbt-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

html[data-theme="dark"] {
  --dbt-bg: #0d1117;
  --dbt-surface: #141a23;
  --dbt-raised: #1a222f;
  --dbt-layer2: #222c3c;
  --dbt-ink: #f1f5f9;
  --dbt-muted: #a2b0c2;
  --dbt-subtle: #8292a8;
  --dbt-line: #2a3648;
  --dbt-line-soft: #202a38;
  --dbt-brand: #60a5fa;
  --dbt-brand-soft: rgba(96, 165, 250, 0.15);
  --dbt-success: #2dd4bf;
  --dbt-success-soft: rgba(45, 212, 191, 0.14);
  --dbt-warn: #fbbf24;
  --dbt-warn-soft: rgba(251, 191, 36, 0.15);
  --dbt-danger: #f87171;
  --dbt-danger-soft: rgba(248, 113, 113, 0.15);
  --dbt-stamp-border: rgba(241, 245, 249, 0.16);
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
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
.v7-tabular { font-variant-numeric: tabular-nums; }
.v7-mono { font-family: var(--dbt-mono); }

/* App frame */
.v7-app {
  display: grid;
  grid-template-rows: auto 1fr;
  height: 100vh;
  overflow: hidden;
}
.v7-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 16px;
  background: var(--dbt-surface);
  border-bottom: 1px solid var(--dbt-line);
  transition: background-color 140ms ease, border-color 140ms ease;
}
/* Physically distinct Studio Mode header — impossible to confuse with Run Mode! */
.v7-app[data-mode="studio"] .v7-topbar {
  background: #0f172a;
  color: #f8fafc;
  border-bottom-color: #1e293b;
}
.v7-app[data-mode="studio"] .v7-topbar .v7-brand-sub {
  color: #94a3b8;
}
.v7-app[data-mode="studio"] .v7-topbar .v7-btn {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.18);
  color: #f8fafc;
}
.v7-app[data-mode="studio"] .v7-topbar .v7-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  border-color: #60a5fa;
  color: #fff;
}
.v7-app[data-mode="studio"] .v7-topbar .v7-btn-return {
  background: #2563eb;
  border-color: #3b82f6;
  color: #fff;
}
.v7-app[data-mode="studio"] .v7-topbar .v7-btn-return:hover {
  background: #1d4ed8;
  color: #fff;
}
.v7-studio-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(96, 165, 250, 0.16);
  border: 1px solid rgba(96, 165, 250, 0.38);
  color: #bfdbfe;
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
}

/* Quiet bottom-left door in Front Desk (mirrors real DSH sidebar.footer.action) */
.v7-studio-door {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--dbt-line-soft);
}
.v7-door-btn {
  width: 100%;
  text-align: left;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  border-radius: 11px;
  padding: 10px 11px;
  cursor: pointer;
  font: inherit;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: border-color 120ms ease, background-color 120ms ease;
}
.v7-door-btn:hover {
  border-color: var(--dbt-brand);
  background: var(--dbt-brand-soft);
}
.v7-door-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-weight: 700;
  font-size: 12.5px;
}
.v7-door-sub {
  font-size: 11px;
  color: var(--dbt-muted);
  line-height: 1.4;
}
.v7-ro-foot {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--dbt-subtle);
  padding: 0 3px;
}
.v7-group-toggle {
  width: 100%;
  border: 1px dashed var(--dbt-line);
  background: transparent;
  color: var(--dbt-muted);
  border-radius: 8px;
  padding: 6px 9px;
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.v7-group-toggle:hover {
  border-color: var(--dbt-brand);
  color: var(--dbt-brand);
}
.v7-rule-link {
  border: none;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 6px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.v7-rule-link:hover {
  background: var(--dbt-layer2);
  color: var(--dbt-brand);
}
.v7-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.v7-brand-mark {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(135deg, #0f172a, #1d4ed8);
  color: #fff;
  font-weight: 700;
  font-size: 12px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  letter-spacing: -0.02em;
}
.v7-brand-title { font-weight: 700; font-size: 13.5px; white-space: nowrap; }
.v7-brand-sub { font-size: 11px; color: var(--dbt-muted); white-space: nowrap; }

.v7-surface-tabs {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border-radius: 10px;
  background: var(--dbt-layer2);
  border: 1px solid var(--dbt-line);
}
.v7-stab {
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
.v7-stab:hover { color: var(--dbt-ink); }
.v7-stab.is-active {
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.v7-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.v7-btn {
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
.v7-btn:hover { border-color: var(--dbt-brand); color: var(--dbt-brand); }
.v7-btn-primary {
  background: var(--dbt-brand);
  border-color: var(--dbt-brand);
  color: #fff;
}
.v7-btn-primary:hover { filter: brightness(1.06); color: #fff; }
.v7-btn-ghost { background: transparent; border-color: transparent; color: var(--dbt-muted); }
.v7-btn-ghost:hover { background: var(--dbt-layer2); color: var(--dbt-ink); border-color: transparent; }
.v7-btn.is-active {
  background: var(--dbt-brand-soft);
  border-color: var(--dbt-brand);
  color: var(--dbt-brand);
}

/* Shell layout */
.v7-shell {
  display: grid;
  grid-template-columns: 264px minmax(0, 1fr);
  min-height: 0;
  overflow: hidden;
}
.v7-shell.with-right {
  grid-template-columns: 264px minmax(0, 1fr) 360px;
}
.v7-shell.is-narrow-sim {
  grid-template-columns: 1fr;
  justify-items: center;
  background: var(--dbt-layer2);
  overflow-y: auto;
  padding: 16px 12px 32px;
}
.v7-shell.is-narrow-sim .v7-left,
.v7-shell.is-narrow-sim .v7-right { display: none; }
.v7-shell.is-narrow-sim .v7-center {
  width: 390px;
  max-width: 100%;
  border-radius: 16px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-bg);
  box-shadow: var(--dbt-shadow);
  overflow-y: visible;
  padding: 14px 12px 28px;
}

.v7-left {
  background: var(--dbt-surface);
  border-right: 1px solid var(--dbt-line);
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.v7-left-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--dbt-muted);
  padding: 2px 4px;
}
.v7-scenario-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.v7-scenario-item {
  width: 100%;
  text-align: left;
  border: 1px solid var(--dbt-line-soft);
  background: var(--dbt-raised);
  color: var(--dbt-ink);
  border-radius: 10px;
  padding: 9px 10px;
  cursor: pointer;
  font: inherit;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.v7-scenario-item:hover { border-color: var(--dbt-brand); }
.v7-scenario-item.is-active {
  background: var(--dbt-brand-soft);
  border-color: var(--dbt-brand);
}
.v7-scenario-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.v7-scenario-name { font-weight: 700; font-size: 12.5px; }
.v7-scenario-sub { font-size: 11px; color: var(--dbt-muted); }

.v7-left-note {
  margin-top: auto;
  padding: 10px;
  border-radius: 10px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  font-size: 11.5px;
  color: var(--dbt-muted);
  line-height: 1.55;
}
.v7-left-note strong { color: var(--dbt-ink); display: block; margin-bottom: 3px; }

.v7-center {
  overflow-y: auto;
  padding: 18px 22px 44px;
  min-width: 0;
  container-type: inline-size;
  container-name: v7-stage;
}
.v7-stage-inner {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.v7-right {
  background: var(--dbt-surface);
  border-left: 1px solid var(--dbt-line);
  overflow-y: auto;
  padding: 14px 16px 32px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Badges & Executive Stamps */
.v7-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  line-height: 1.4;
}
.v7-badge.is-danger { background: var(--dbt-danger-soft); color: var(--dbt-danger); }
.v7-badge.is-warn { background: var(--dbt-warn-soft); color: var(--dbt-warn); }
.v7-badge.is-success { background: var(--dbt-success-soft); color: var(--dbt-success); }
.v7-badge.is-brand { background: var(--dbt-brand-soft); color: var(--dbt-brand); }
.v7-badge.is-muted { background: var(--dbt-layer2); color: var(--dbt-muted); }

.v7-stamp {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 7px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.01em;
  border: 1.5px solid currentColor;
  white-space: nowrap;
}
.v7-stamp.is-danger { color: var(--dbt-danger); background: var(--dbt-danger-soft); }
.v7-stamp.is-warn { color: var(--dbt-warn); background: var(--dbt-warn-soft); }
.v7-stamp.is-success { color: var(--dbt-success); background: var(--dbt-success-soft); }
.v7-stamp.is-brand { color: var(--dbt-brand); background: var(--dbt-brand-soft); }
.v7-stamp.is-muted { color: var(--dbt-muted); background: var(--dbt-layer2); border-style: dashed; }

/* Chat framing (View 1) */
.v7-chat-bubble {
  padding: 12px 15px;
  border-radius: 12px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
}
.v7-chat-bubble.is-boss {
  background: var(--dbt-raised);
  border-left: 3px solid var(--dbt-brand);
}
.v7-chat-role {
  font-size: 11px;
  font-weight: 700;
  color: var(--dbt-muted);
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.v7-chat-text { margin: 0; font-size: 13px; color: var(--dbt-ink); }

/* Primary Executive Audit Card */
.v7-card {
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  border-radius: var(--dbt-radius);
  box-shadow: var(--dbt-shadow);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.v7-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.v7-card-kicker {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 5px;
}
.v7-card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.3;
}
.v7-card-sub {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--dbt-muted);
}
.v7-card-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

/* Live replay banner */
.v7-replay-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--dbt-brand-soft);
  border: 1px solid color-mix(in srgb, var(--dbt-brand) 32%, transparent);
  font-size: 12px;
}
.v7-replay-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--dbt-brand);
  margin-right: 7px;
  animation: v7-pulse 1.2s ease-in-out infinite;
}
@keyframes v7-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.82); }
}

/* Anti-self-deception Audit Delta Bridge */
.v7-delta-strip {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 10px;
  align-items: stretch;
  padding: 12px;
  border-radius: 12px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line);
}
.v7-delta-col {
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line-soft);
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.v7-delta-col.is-pre {
  opacity: 0.84;
}
.v7-delta-col.is-pre .v7-delta-num {
  text-decoration: line-through;
  color: var(--dbt-muted);
}
.v7-delta-col.is-post {
  border-color: color-mix(in srgb, var(--dbt-danger) 35%, var(--dbt-line));
  background: color-mix(in srgb, var(--dbt-danger-soft) 45%, var(--dbt-surface));
}
.v7-delta-bridge {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--dbt-warn-soft);
  border: 1px dashed color-mix(in srgb, var(--dbt-warn) 55%, transparent);
  color: var(--dbt-ink);
  font-size: 11.5px;
}
.v7-delta-bridge strong { color: var(--dbt-warn); font-size: 12.5px; }
.v7-delta-label { font-size: 11px; color: var(--dbt-muted); font-weight: 600; }
.v7-delta-num { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.2; }
.v7-delta-meta { font-size: 11.5px; color: var(--dbt-muted); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

/* Approval / Red-line Banner */
.v7-approval-banner {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--dbt-danger-soft);
  border: 1px solid color-mix(in srgb, var(--dbt-danger) 38%, transparent);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.v7-approval-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.v7-approval-text { font-size: 12.5px; color: var(--dbt-ink); font-weight: 600; flex: 1 1 260px; }
.v7-approval-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.v7-draft-feedback {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  font-size: 12px;
  color: var(--dbt-ink);
}

/* Clarify missing inputs panel */
.v7-clarify-box {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--dbt-warn-soft);
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 38%, transparent);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.v7-clarify-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
}
.v7-clarify-card {
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
}
.v7-clarify-field { font-size: 11px; font-weight: 700; color: var(--dbt-warn); margin-bottom: 3px; }
.v7-clarify-q { font-size: 12.5px; font-weight: 600; color: var(--dbt-ink); margin-bottom: 4px; }
.v7-clarify-impact { font-size: 11.5px; color: var(--dbt-muted); }

/* Tally strip */
.v7-tally-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: 9px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  font-size: 12px;
}
.v7-tally-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

/* Wave Sign-Off Stepper (Horizontal on wide, Vertical on narrow) */
.v7-wave-rail {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
  align-items: stretch;
}
.v7-wave-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 11px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  min-width: 0;
}
.v7-wave-col.is-parallel {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--dbt-brand) 38%, var(--dbt-line));
}
.v7-wave-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--dbt-muted);
  padding-bottom: 4px;
  border-bottom: 1px solid var(--dbt-line-soft);
}
.v7-step-card {
  width: 100%;
  text-align: left;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  border-radius: 10px;
  padding: 10px 11px;
  cursor: pointer;
  font: inherit;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.v7-step-card:hover { border-color: var(--dbt-brand); }
.v7-step-card.is-selected {
  border-color: var(--dbt-brand);
  box-shadow: 0 0 0 2px var(--dbt-brand-soft);
}
.v7-step-card.is-active-replay {
  border-color: var(--dbt-brand);
  background: color-mix(in srgb, var(--dbt-brand-soft) 50%, var(--dbt-surface));
}
.v7-step-card.is-skipped {
  border-style: dashed;
  opacity: 0.78;
  background: var(--dbt-raised);
}
.v7-step-card.is-waiting {
  opacity: 0.56;
  border-style: dashed;
}
.v7-step-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}
.v7-step-title { font-weight: 700; font-size: 12.5px; line-height: 1.35; overflow-wrap: anywhere; word-break: break-word; min-width: 0; }
.v7-step-summary { font-size: 11.5px; color: var(--dbt-muted); line-height: 1.48; overflow-wrap: anywhere; }
.v7-step-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 11px;
  color: var(--dbt-subtle);
  padding-top: 4px;
  border-top: 1px solid var(--dbt-line-soft);
}

/* Checkpoint Proof Detail Drawer (Expanded below wave rail) */
.v7-proof-panel {
  border-radius: 11px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-raised);
  padding: 13px 15px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.v7-proof-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.v7-retry-story {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 8px;
  padding: 10px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--dbt-warn-soft) 55%, var(--dbt-surface));
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 34%, transparent);
}
.v7-retry-col { font-size: 11.5px; line-height: 1.5; }
.v7-retry-col strong { display: block; font-size: 11px; color: var(--dbt-warn); margin-bottom: 2px; }

.v7-check-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.v7-check-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line-soft);
}
.v7-check-main { flex: 1 1 240px; min-width: 0; }
.v7-check-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-weight: 600;
  font-size: 12px;
}
.v7-check-detail { font-size: 11.5px; color: var(--dbt-muted); margin-top: 2px; }
.v7-lock-pill {
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 5px;
  white-space: nowrap;
}
.v7-lock-pill.is-hard { background: var(--dbt-layer2); color: var(--dbt-ink); border: 1px solid var(--dbt-line); }
.v7-lock-pill.is-policy { background: var(--dbt-brand-soft); color: var(--dbt-brand); }

/* Evidence chips */
.v7-ev-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.v7-ev-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.v7-ev-btn:hover { border-color: var(--dbt-brand); color: var(--dbt-brand); }
.v7-ev-btn.is-active { background: var(--dbt-brand-soft); border-color: var(--dbt-brand); color: var(--dbt-brand); }

/* Live V6 Financial Canvas Bridge (View 2) */
.v7-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.v7-kpi-cell {
  padding: 11px 12px;
  border-radius: 10px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
}
.v7-kpi-label { font-size: 11px; color: var(--dbt-muted); font-weight: 600; }
.v7-kpi-val { font-size: 19px; font-weight: 800; letter-spacing: -0.02em; margin-top: 2px; }
.v7-kpi-sub { font-size: 11px; color: var(--dbt-subtle); margin-top: 2px; }

.v7-lever-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}
.v7-lever-box {
  padding: 11px 12px;
  border-radius: 10px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.v7-lever-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
}
.v7-slider { width: 100%; accent-color: var(--dbt-brand); cursor: pointer; }
.v7-toggle-btn {
  padding: 6px 10px;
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
.v7-toggle-btn.is-on {
  border-color: var(--dbt-success);
  background: var(--dbt-success-soft);
  color: var(--dbt-success);
}
.v7-clause-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.v7-clause-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  font-size: 12px;
}

/* Workspace primary nav in left rail */
.v7-nav-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--dbt-line-soft);
}
.v7-nav-btn {
  width: 100%;
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dbt-ink);
  border-radius: 10px;
  padding: 8px 10px;
  cursor: pointer;
  font: inherit;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.v7-nav-btn:hover { background: var(--dbt-raised); border-color: var(--dbt-line); }
.v7-nav-btn.is-active {
  background: var(--dbt-brand-soft);
  border-color: var(--dbt-brand);
}
.v7-nav-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-weight: 700;
  font-size: 12.5px;
}
.v7-nav-desc { font-size: 11px; color: var(--dbt-muted); line-height: 1.4; }

.v7-boundary-box {
  margin-top: auto;
  padding: 10px 11px;
  border-radius: 11px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line);
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 11px;
  color: var(--dbt-muted);
  line-height: 1.45;
}
.v7-boundary-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.v7-boundary-row strong { color: var(--dbt-ink); font-size: 11.5px; display: block; }

/* View 3: Process Charter Blueprint Hub + Live Customizer */
.v7-arch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 8px;
}
.v7-arch-tile {
  text-align: left;
  padding: 10px 11px;
  border-radius: 10px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  cursor: pointer;
  font: inherit;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.v7-arch-tile:hover { border-color: var(--dbt-brand); }
.v7-arch-tile.is-active {
  background: var(--dbt-brand-soft);
  border-color: var(--dbt-brand);
  box-shadow: 0 0 0 2px var(--dbt-brand-soft);
}
.v7-subtabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  padding: 4px;
  border-radius: 10px;
  background: var(--dbt-layer2);
  border: 1px solid var(--dbt-line);
}
.v7-subtab {
  border: none;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  padding: 6px 12px;
  border-radius: 7px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.v7-subtab:hover { color: var(--dbt-ink); }
.v7-subtab.is-active {
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

/* 5-Stage Lifecycle Flow Track (for archetypes with light/hybrid workflows) */
.v7-stage-track {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}
.v7-stage-col {
  min-width: 0;
  padding: 10px;
  border-radius: 10px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.v7-stage-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--dbt-muted);
  padding-bottom: 5px;
  border-bottom: 1px solid var(--dbt-line-soft);
}
.v7-stage-empty {
  font-size: 11px;
  color: var(--dbt-subtle);
  padding: 8px;
  border-radius: 8px;
  border: 1px dashed var(--dbt-line);
  background: var(--dbt-raised);
}

/* Formula & Rules cards */
.v7-two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 12px;
}
.v7-info-box {
  padding: 12px 13px;
  border-radius: 10px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.v7-info-box h4 {
  margin: 0;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--dbt-ink);
}
.v7-formula-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.v7-formula-item {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
}
.v7-formula-expr {
  font-size: 12px;
  font-weight: 700;
  color: var(--dbt-brand);
  margin: 2px 0;
}

/* Customization Studio controls */
.v7-custom-banner {
  padding: 11px 13px;
  border-radius: 10px;
  background: var(--dbt-brand-soft);
  border: 1px solid color-mix(in srgb, var(--dbt-brand) 30%, transparent);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.v7-impact-strip {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
  padding: 11px 12px;
  border-radius: 10px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
}
.v7-impact-cell {
  padding: 9px 11px;
  border-radius: 8px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.v7-impact-cell.is-changed {
  border-color: var(--dbt-brand);
  background: var(--dbt-brand-soft);
}
.v7-th-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 9px;
}
.v7-th-card {
  padding: 10px 11px;
  border-radius: 9px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.v7-th-card.is-modified {
  border-color: var(--dbt-brand);
  box-shadow: 0 0 0 1px var(--dbt-brand-soft);
}
.v7-rule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 11px;
  border-radius: 9px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
}
.v7-rule-row.is-locked {
  background: var(--dbt-raised);
  border-style: dashed;
  opacity: 0.88;
}
.v7-seg-group {
  display: inline-flex;
  gap: 3px;
  padding: 2px;
  border-radius: 8px;
  background: var(--dbt-layer2);
  border: 1px solid var(--dbt-line);
}
.v7-seg-btn {
  border: none;
  background: transparent;
  color: var(--dbt-muted);
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 9px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}
.v7-seg-btn.is-active {
  background: var(--dbt-surface);
  color: var(--dbt-brand);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}
.v7-save-bar {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--dbt-surface);
  border: 1px solid var(--dbt-line);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.v7-save-bar-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.v7-inspector-sec {
  padding: 10px 11px;
  border-radius: 9px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.v7-inspector-sec h4 {
  margin: 0;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--dbt-muted);
}
.v7-inspector-list {
  margin: 0;
  padding-left: 16px;
  font-size: 12px;
  line-height: 1.55;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.v7-mini-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11.5px;
}
.v7-mini-table th, .v7-mini-table td {
  padding: 5px 6px;
  text-align: left;
  border-bottom: 1px solid var(--dbt-line-soft);
}
.v7-mini-table th { color: var(--dbt-muted); font-weight: 700; }

.v7-charter-policy-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 11px 13px;
  border-radius: 10px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
}
.v7-consultant-drawer {
  border-radius: 11px;
  border: 1px solid var(--dbt-line);
  background: var(--dbt-surface);
  overflow: hidden;
}
.v7-consultant-drawer > summary {
  padding: 11px 14px;
  cursor: pointer;
  font-weight: 700;
  font-size: 12.5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  list-style: none;
  background: var(--dbt-raised);
}
.v7-consultant-body {
  padding: 14px;
  border-top: 1px solid var(--dbt-line-soft);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.v7-tech-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11.5px;
}
.v7-tech-table th, .v7-tech-table td {
  text-align: left;
  padding: 6px 8px;
  border-bottom: 1px solid var(--dbt-line-soft);
}
.v7-tech-table th { color: var(--dbt-muted); font-weight: 700; background: var(--dbt-raised); }
.v7-code-pre {
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  font-family: var(--dbt-mono);
  font-size: 11px;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
}

/* Right Original Evidence Drawer */
.v7-doc-box {
  padding: 12px;
  border-radius: 10px;
  background: var(--dbt-raised);
  border: 1px solid var(--dbt-line-soft);
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}
.v7-doc-mark {
  background: color-mix(in srgb, var(--dbt-warn) 28%, transparent);
  color: var(--dbt-ink);
  padding: 1px 3px;
  border-radius: 4px;
  font-weight: 700;
}

/* Container-query responsive rules (Narrow split-pane / 390px mobile) */
@container v7-stage (max-width: 680px) {
  .v7-delta-strip { grid-template-columns: 1fr; }
  .v7-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .v7-wave-rail { grid-template-columns: 1fr; }
  .v7-retry-story { grid-template-columns: 1fr; }
  .v7-impact-strip { grid-template-columns: 1fr; }
  .v7-stage-track { grid-template-columns: 1fr; }
}
@media (max-width: 960px) {
  .v7-shell, .v7-shell.with-right { grid-template-columns: 1fr; }
  .v7-left, .v7-right { display: none; }
}
`
