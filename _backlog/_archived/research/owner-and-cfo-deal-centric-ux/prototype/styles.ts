/**
 * V8 Calm Executive Paper Aesthetic
 * - Default Light mode (warm stone paper #FAF9F6 + crisp white cards + ink #18181B)
 * - Optional Dark mode (deep warm charcoal #141413)
 * - Tabular numerals, quiet hierarchy, smooth L0 -> L1 -> L2 progressive depth
 */
export const V8_CSS = `
:root {
  --bg: #F7F6F2;
  --surface: #FFFFFF;
  --surface-soft: #F2F0EA;
  --surface-hover: #FCFBFA;
  --ink: #18181B;
  --ink-2: #52525B;
  --ink-3: #71717A;
  --line: #E6E3DC;
  --line-strong: #D4CFC5;
  --accent: #1E3A5F;
  --accent-soft: #EDF2F8;
  --danger: #B9382C;
  --danger-bg: #FDF2F1;
  --danger-line: #F4CCC8;
  --warn: #A16207;
  --warn-bg: #FEF9EC;
  --warn-line: #F3E0B0;
  --ok: #166534;
  --ok-bg: #F0F9F3;
  --ok-line: #C6E6D0;
  --muted-bg: #F4F3EF;
  --shadow-sm: 0 1px 2px rgba(24, 24, 27, 0.04);
  --shadow-md: 0 8px 28px rgba(24, 24, 27, 0.08);
  --shadow-drawer: -12px 0 36px rgba(24, 24, 27, 0.12);
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --font: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

[data-theme="dark"] {
  --bg: #141413;
  --surface: #1D1D1B;
  --surface-soft: #262522;
  --surface-hover: #232320;
  --ink: #F4F3EE;
  --ink-2: #B8B5AC;
  --ink-3: #8B8880;
  --line: #2F2E2A;
  --line-strong: #43413B;
  --accent: #8AB4E8;
  --accent-soft: #1E2937;
  --danger: #F07A6E;
  --danger-bg: #2D1B1A;
  --danger-line: #5C2B27;
  --warn: #E8B84B;
  --warn-bg: #2B2415;
  --warn-line: #54421D;
  --ok: #5CC884;
  --ok-bg: #17291E;
  --ok-line: #264B34;
  --muted-bg: #262522;
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.25);
  --shadow-md: 0 8px 28px rgba(0, 0, 0, 0.45);
  --shadow-drawer: -12px 0 36px rgba(0, 0, 0, 0.55);
}

*, *::before, *::after { box-sizing: border-box; }

html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font);
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}

button, input, textarea, select {
  font-family: inherit;
  font-size: inherit;
  color: inherit;
}

button {
  cursor: pointer;
}

.num {
  font-variant-numeric: tabular-nums;
}

/* Prototype review bar (subtle, clearly marked as UX test switcher) */
.proto-bar {
  background: var(--surface-soft);
  border-bottom: 1px solid var(--line);
  padding: 6px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--ink-3);
}
.immerse-restore {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 35;
  background: var(--surface);
  color: var(--ink-2);
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 11.5px;
  box-shadow: var(--shadow-sm);
  opacity: 0.78;
  transition: opacity 0.15s;
}
.immerse-restore:hover {
  opacity: 1;
  color: var(--ink);
}

/* Executive calm 1-sentence brief inside cash pulse */
.calm-lead {
  padding-bottom: 13px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.calm-lead-text {
  font-size: 14.5px;
  color: var(--ink);
  line-height: 1.6;
}
.calm-lead-text strong {
  font-weight: 650;
}
.focus-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  margin: 0 3px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 580;
  border: 1px solid var(--danger-line);
  background: var(--danger-bg);
  color: var(--danger);
  vertical-align: baseline;
  transition: transform 0.1s, opacity 0.15s;
}
.focus-chip:hover {
  opacity: 0.86;
}
.focus-chip.warn {
  border-color: var(--warn-line);
  background: var(--warn-bg);
  color: var(--warn);
}

/* Expandable cashflow timeline strip */
.cash-timeline {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.tl-slot {
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 12px;
  text-align: left;
  width: 100%;
  transition: border-color 0.15s;
}
.tl-slot:hover {
  border-color: var(--line-strong);
}
.tl-slot.danger {
  background: var(--danger-bg);
  border-color: var(--danger-line);
}
.tl-slot.warn {
  background: var(--warn-bg);
  border-color: var(--warn-line);
}
.tl-when {
  font-size: 11.5px;
  color: var(--ink-3);
  margin-bottom: 3px;
}
.tl-amt {
  font-size: 16px;
  font-weight: 650;
  color: var(--ink);
}
.tl-who {
  font-size: 12px;
  color: var(--ink-2);
  margin-top: 3px;
}

/* Micro-visuals inside deal cards (0.3-second visual scan) */
.micro-viz {
  margin-top: 7px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.micro-bar {
  width: 160px;
  max-width: 100%;
  height: 5px;
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
  display: flex;
  flex-shrink: 0;
}
.micro-seg-ok { background: var(--ok); }
.micro-seg-danger { background: var(--danger); }
.micro-seg-wait { background: #94A3B8; }
.micro-seg-unsched {
  background: repeating-linear-gradient(
    -45deg,
    var(--warn-line),
    var(--warn-line) 3px,
    transparent 3px,
    transparent 6px
  );
}
.micro-caption {
  font-size: 11.5px;
  color: var(--ink-3);
}
.micro-dots {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--ink-3);
}
.micro-dot-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.micro-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  border: 1.5px solid var(--line-strong);
  display: inline-block;
}
.micro-dot.on {
  background: var(--ok);
  border-color: var(--ok);
}

/* Margin ruler (used in L0 quote card & L2 sandbox reality vs optimistic dual ruler) */
.ruler-box {
  position: relative;
  height: 26px;
  margin: 8px 0 4px;
}
.ruler-track {
  position: absolute;
  left: 0;
  right: 0;
  top: 11px;
  height: 6px;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--danger-line) 0%, var(--danger-line) 42%, var(--warn-line) 42%, var(--warn-line) 66%, var(--ok-line) 66%, var(--ok-line) 100%);
}
.ruler-tick {
  position: absolute;
  top: 7px;
  width: 1.5px;
  height: 14px;
  background: var(--ink-3);
  transform: translateX(-50%);
}
.ruler-marker {
  position: absolute;
  top: 5px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 2px solid var(--surface);
  transform: translateX(-50%);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
}
.ruler-marker.sim { background: var(--accent); }
.ruler-marker.danger { background: var(--danger); }
.ruler-marker.ok { background: var(--ok); }
.ruler-marker.stress { background: var(--warn); width: 11px; height: 11px; top: 6.5px; }
.ruler-labels {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--ink-3);
  margin-bottom: 10px;
}

/* Drawer poker-flip navigation */
.drawer-head-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.nav-step-btn {
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: 8px;
  padding: 5px 9px;
  font-size: 12.5px;
  color: var(--ink-2);
}
.nav-step-btn:hover:not(:disabled) {
  background: var(--surface-soft);
  color: var(--ink);
}
.nav-step-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

/* One-page negotiation battle card */
.battle-card {
  margin-top: 14px;
  border: 1px solid var(--accent);
  background: var(--accent-soft);
  border-radius: 14px;
  padding: 15px 17px;
}
.battle-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.battle-card-title {
  font-size: 14px;
  font-weight: 650;
  color: var(--accent);
  margin: 0;
}
.battle-card pre {
  margin: 0;
  font-family: var(--font);
  font-size: 13px;
  line-height: 1.65;
  white-space: pre-wrap;
  color: var(--ink);
}
.reply-thread {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 10px;
}
.proto-bar-left, .proto-bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.proto-pill-group {
  display: inline-flex;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 2px;
  gap: 2px;
}
.proto-pill {
  border: none;
  background: transparent;
  color: var(--ink-2);
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  transition: background 0.15s, color 0.15s;
}
.proto-pill.active {
  background: var(--ink);
  color: var(--bg);
}
.proto-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink-2);
  font-size: 11px;
}

/* Top bar */
.topbar {
  max-width: 1080px;
  margin: 0 auto;
  padding: 20px 20px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.brand {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
}
.brand-title {
  margin: 0;
  font-size: 22px;
  font-weight: 650;
  letter-spacing: -0.01em;
}
.brand-sub {
  color: var(--ink-3);
  font-size: 13px;
}
.topbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.btn-quiet {
  background: transparent;
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12.5px;
  color: var(--ink-2);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: border-color 0.15s, background 0.15s;
}
.btn-quiet:hover {
  background: var(--surface);
  border-color: var(--line-strong);
  color: var(--ink);
}
.btn-primary {
  background: var(--ink);
  color: var(--bg);
  border: 1px solid var(--ink);
  border-radius: 999px;
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 550;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: opacity 0.15s;
}
.btn-primary:hover {
  opacity: 0.88;
}
.btn-secondary {
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line-strong);
  border-radius: 10px;
  padding: 8px 14px;
  font-size: 13px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: background 0.15s, border-color 0.15s;
}
.btn-secondary:hover {
  background: var(--surface-soft);
}
.btn-accent {
  background: var(--accent);
  color: #FFFFFF;
  border: 1px solid var(--accent);
  border-radius: 10px;
  padding: 8px 14px;
  font-size: 13px;
  font-weight: 550;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
[data-theme="dark"] .btn-accent {
  color: #111827;
}
.btn-accent:hover {
  opacity: 0.9;
}

/* Main container */
.shell {
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 20px 80px;
}

/* Cash pulse strip (one calm line, CFO foundation in owner language) */
.cash-pulse {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  padding: 16px 20px;
  box-shadow: var(--shadow-sm);
  margin-bottom: 20px;
}
.cash-pulse-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.pulse-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: 12px;
  border-right: 1px solid var(--line);
}
.pulse-cell:last-child {
  border-right: none;
  padding-right: 0;
}
.pulse-label {
  font-size: 12px;
  color: var(--ink-3);
  display: flex;
  align-items: center;
  gap: 6px;
}
.pulse-value {
  font-size: 22px;
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.25;
}
.pulse-note {
  font-size: 12.5px;
  color: var(--ink-2);
}
.pulse-link {
  border: none;
  background: none;
  padding: 0;
  color: var(--danger);
  font-weight: 550;
  text-decoration: underline;
  text-underline-offset: 3px;
  font-size: 12.5px;
  text-align: left;
}
.pulse-link.warn {
  color: var(--warn);
}
.pulse-foot {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--ink-3);
}

/* Filter bar */
.board-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.board-controls-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.view-toggle {
  display: inline-flex;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 2px;
  gap: 2px;
}
.view-toggle button {
  border: none;
  background: transparent;
  color: var(--ink-2);
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
}
.view-toggle button.active {
  background: var(--ink);
  color: var(--bg);
}

/* Kanban 4-column board view */
.kanban-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  align-items: start;
}
.kanban-col {
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 10px;
}
.kanban-col-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
  padding: 2px 4px;
}
.kanban-col-title {
  font-size: 13px;
  font-weight: 650;
  margin: 0;
}
.kanban-col-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kanban-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 11px;
  text-align: left;
  width: 100%;
  box-shadow: var(--shadow-sm);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.kanban-card:hover {
  border-color: var(--line-strong);
  box-shadow: var(--shadow-md);
}
.kanban-card.tone-danger { border-left: 3px solid var(--danger); }
.kanban-card.tone-warn { border-left: 3px solid var(--warn); }
.kanban-card.tone-ok { border-left: 3px solid var(--ok); }
.kanban-card.tone-neutral { border-left: 3px solid var(--line-strong); }
.kanban-card-name {
  font-size: 13.5px;
  font-weight: 620;
  color: var(--ink);
  margin-bottom: 4px;
  line-height: 1.35;
}
.kanban-card-amt {
  font-size: 14px;
  font-weight: 650;
  color: var(--ink);
  margin: 5px 0 4px;
}
.kanban-card-sum {
  font-size: 12px;
  color: var(--ink-2);
  margin: 0;
  line-height: 1.45;
}

/* Inline Deal Q&A (Deputy chat strip inside L1/L2) */
.ask-box {
  margin: 18px 0;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 14px 16px;
  background: var(--surface);
}
.ask-box-title {
  font-size: 12.5px;
  font-weight: 620;
  color: var(--ink-2);
  margin: 0 0 8px;
}
.ask-chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.ask-chip {
  border: 1px solid var(--line-strong);
  background: var(--bg);
  color: var(--ink);
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 12px;
  text-align: left;
}
.ask-chip:hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.ask-reply {
  margin-top: 10px;
  padding: 11px 13px;
  border-radius: 10px;
  background: var(--accent-soft);
  border: 1px solid var(--line);
  font-size: 13px;
  color: var(--ink);
}
.ask-reply-meta {
  font-size: 11.5px;
  color: var(--accent);
  font-weight: 600;
  margin-bottom: 4px;
}
.portfolio-alert {
  border-radius: 12px;
  padding: 11px 14px;
  background: var(--danger-bg);
  border: 1px solid var(--danger-line);
  margin-bottom: 14px;
  font-size: 12.5px;
  color: var(--ink);
}
.gate-actions {
  margin-top: 8px;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.gate-pill {
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink-2);
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11.5px;
}
.gate-pill.active {
  background: var(--ink);
  color: var(--bg);
  border-color: var(--ink);
}
.stage-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.stage-tab {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-2);
  border-radius: 999px;
  padding: 6px 13px;
  font-size: 13px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: all 0.15s;
}
.stage-tab:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}
.stage-tab.active {
  background: var(--ink);
  color: var(--bg);
  border-color: var(--ink);
}
.stage-count {
  font-size: 11.5px;
  opacity: 0.78;
}
.search-input {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 13px;
  width: 220px;
  max-width: 100%;
  outline: none;
}
.search-input:focus {
  border-color: var(--ink-2);
}

/* Lifecycle group */
.group-block {
  margin-bottom: 22px;
}
.group-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  padding: 0 2px;
}
.group-title-wrap {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}
.group-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  color: var(--ink);
}
.group-hint {
  font-size: 12.5px;
  color: var(--ink-3);
}
.group-toggle {
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: var(--radius-md);
  width: 100%;
  padding: 13px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  text-align: left;
  color: var(--ink-2);
  font-size: 13.5px;
  transition: background 0.15s, border-color 0.15s;
}
.group-toggle:hover {
  background: var(--surface-hover);
  border-color: var(--line-strong);
  color: var(--ink);
}

/* Deal cards */
.deal-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.deal-card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  padding: 11px 15px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  text-align: left;
  width: 100%;
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.1s;
  box-shadow: var(--shadow-sm);
}
.deal-card:hover {
  border-color: var(--line-strong);
  box-shadow: var(--shadow-md);
}
.deal-card.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-soft);
}
.deal-card.tone-danger {
  border-left: 3px solid var(--danger);
}
.deal-card.tone-warn {
  border-left: 3px solid var(--warn);
}
.deal-card.tone-ok {
  border-left: 3px solid var(--ok);
}
.deal-card.tone-neutral {
  border-left: 3px solid var(--line-strong);
}

.deal-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}
.deal-name {
  font-size: 15px;
  font-weight: 620;
  color: var(--ink);
}
.deal-meta-inline {
  font-size: 12.5px;
  color: var(--ink-3);
}
.deal-summary {
  font-size: 13.5px;
  color: var(--ink-2);
  margin: 0;
}
.deal-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
  white-space: nowrap;
}
.deal-amount {
  font-size: 16px;
  font-weight: 650;
  color: var(--ink);
}
.deal-cta {
  font-size: 12px;
  color: var(--ink-3);
}
.deal-card:hover .deal-cta {
  color: var(--accent);
}

/* Status pills */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 550;
  border: 1px solid transparent;
}
.badge.danger {
  background: var(--danger-bg);
  color: var(--danger);
  border-color: var(--danger-line);
}
.badge.warn {
  background: var(--warn-bg);
  color: var(--warn);
  border-color: var(--warn-line);
}
.badge.ok {
  background: var(--ok-bg);
  color: var(--ok);
  border-color: var(--ok-line);
}
.badge.neutral {
  background: var(--muted-bg);
  color: var(--ink-2);
  border-color: var(--line);
}

/* Quick ask / add box at bottom of L0 */
.quick-strip {
  margin-top: 26px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  padding: 16px 18px;
  box-shadow: var(--shadow-sm);
}
.quick-strip-title {
  font-size: 13.5px;
  font-weight: 600;
  margin: 0 0 8px;
}
.quick-form {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.quick-input {
  flex: 1 1 280px;
  border: 1px solid var(--line);
  background: var(--bg);
  border-radius: 10px;
  padding: 9px 12px;
  font-size: 13.5px;
  outline: none;
}
.quick-input:focus {
  border-color: var(--accent);
  background: var(--surface);
}
.quick-samples {
  margin-top: 10px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.sample-chip {
  border: 1px dashed var(--line-strong);
  background: transparent;
  color: var(--ink-2);
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 12px;
  text-align: left;
}
.sample-chip:hover {
  background: var(--surface-soft);
  color: var(--ink);
}

/* Day 0 Cold Start (Empathy First!) */
.day0-wrap {
  max-width: 720px;
  margin: 24px auto 40px;
}
.day0-hero {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 32px 28px;
  box-shadow: var(--shadow-md);
}
.day0-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--ok);
  background: var(--ok-bg);
  border: 1px solid var(--ok-line);
  padding: 3px 10px;
  border-radius: 999px;
  margin-bottom: 14px;
}
.day0-title {
  margin: 0 0 8px;
  font-size: 24px;
  font-weight: 650;
  line-height: 1.3;
}
.day0-sub {
  margin: 0 0 20px;
  color: var(--ink-2);
  font-size: 14.5px;
}
.day0-textarea {
  width: 100%;
  min-height: 92px;
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  padding: 12px 14px;
  background: var(--bg);
  resize: vertical;
  outline: none;
  font-size: 14px;
  line-height: 1.6;
}
.day0-textarea:focus {
  border-color: var(--accent);
  background: var(--surface);
}
.day0-actions {
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.day0-examples {
  margin-top: 20px;
  padding-top: 18px;
  border-top: 1px solid var(--line);
}
.day0-examples-label {
  font-size: 12.5px;
  color: var(--ink-3);
  margin-bottom: 10px;
}
.day0-example-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
}
.day0-example-card {
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px;
  text-align: left;
  transition: border-color 0.15s, background 0.15s;
}
.day0-example-card:hover {
  border-color: var(--accent);
  background: var(--surface-hover);
}
.day0-example-card strong {
  display: block;
  font-size: 13px;
  margin-bottom: 4px;
}
.day0-example-card span {
  font-size: 12px;
  color: var(--ink-2);
}
.day0-alt {
  margin-top: 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 18px;
  background: var(--surface-soft);
  border-radius: 14px;
  font-size: 13px;
  color: var(--ink-2);
}

/* Slide-over L1 / L2 Desk */
.drawer-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(24, 24, 27, 0.28);
  z-index: 40;
  display: flex;
  justify-content: flex-end;
}
.drawer-panel {
  width: min(680px, 100vw);
  height: 100%;
  background: var(--surface);
  border-left: 1px solid var(--line);
  box-shadow: var(--shadow-drawer);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.drawer-panel.wide {
  width: min(780px, 100vw);
}
.drawer-head {
  padding: 16px 22px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  background: var(--surface);
}
.drawer-breadcrumb {
  font-size: 12px;
  color: var(--ink-3);
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.drawer-title {
  margin: 0;
  font-size: 19px;
  font-weight: 650;
}
.drawer-sub {
  margin-top: 3px;
  font-size: 13px;
  color: var(--ink-2);
}
.drawer-close {
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: 8px;
  padding: 5px 10px;
  font-size: 13px;
  color: var(--ink-2);
  flex-shrink: 0;
}
.drawer-close:hover {
  background: var(--surface-soft);
  color: var(--ink);
}
.drawer-body {
  padding: 20px 22px 32px;
  overflow-y: auto;
  flex: 1;
}

/* L1 Verdict card */
.verdict-box {
  border-radius: 14px;
  padding: 16px 18px;
  margin-bottom: 18px;
  border: 1px solid var(--line);
  background: var(--bg);
}
.verdict-box.danger {
  background: var(--danger-bg);
  border-color: var(--danger-line);
}
.verdict-box.warn {
  background: var(--warn-bg);
  border-color: var(--warn-line);
}
.verdict-box.ok {
  background: var(--ok-bg);
  border-color: var(--ok-line);
}
.verdict-headline {
  font-size: 16px;
  font-weight: 650;
  margin: 0 0 6px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.verdict-copy {
  margin: 0;
  font-size: 13.5px;
  color: var(--ink);
}

/* Key facts (3 plain-language points) */
.fact-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 18px;
}
.fact-item {
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px 14px;
}
.fact-label {
  font-size: 12px;
  color: var(--ink-3);
  margin-bottom: 3px;
}
.fact-main {
  font-size: 14px;
  font-weight: 550;
  color: var(--ink);
}
.fact-sub {
  font-size: 12.5px;
  color: var(--ink-2);
  margin-top: 2px;
}

/* L1 -> L2 Pull bar */
.pull-zone {
  margin: 20px 0;
  padding: 16px;
  border-radius: 14px;
  background: var(--accent-soft);
  border: 1px solid var(--line);
}
.pull-zone-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
  margin: 0 0 10px;
}
.pull-buttons {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

/* Evidence list */
.section-kicker {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-3);
  margin: 20px 0 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.evidence-card {
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 11px 13px;
  margin-bottom: 8px;
  background: var(--surface);
}
.evidence-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-3);
  margin-bottom: 5px;
  flex-wrap: wrap;
}
.evidence-quote {
  margin: 0;
  font-size: 13px;
  color: var(--ink);
  background: var(--bg);
  padding: 8px 10px;
  border-radius: 8px;
  border-left: 2px solid var(--line-strong);
}
.evidence-raw {
  margin-top: 8px;
  padding: 10px;
  border-radius: 8px;
  background: var(--surface-soft);
  font-family: var(--mono);
  font-size: 11.5px;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 200px;
  overflow: auto;
}

/* L2 Mode tabs inside drawer */
.l2-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}
.l2-tab {
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--ink-2);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12.5px;
  font-weight: 550;
}
.l2-tab.active {
  background: var(--accent);
  color: #FFFFFF;
  border-color: var(--accent);
}
[data-theme="dark"] .l2-tab.active {
  color: #111827;
}

/* L2-A CFO Sandbox */
.sandbox-presets {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.preset-btn {
  border: 1px solid var(--line-strong);
  background: var(--surface);
  border-radius: 999px;
  padding: 5px 11px;
  font-size: 12px;
  color: var(--ink-2);
}
.preset-btn:hover {
  border-color: var(--accent);
  color: var(--ink);
}
.sandbox-kpis {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}
.kpi-tile {
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 11px 12px;
}
.kpi-tile .k-label {
  font-size: 11.5px;
  color: var(--ink-3);
}
.kpi-tile .k-val {
  font-size: 18px;
  font-weight: 650;
  margin-top: 2px;
}
.kpi-tile .k-sub {
  font-size: 11.5px;
  color: var(--ink-2);
  margin-top: 2px;
}

.cost-bar-wrap {
  margin: 14px 0 18px;
}
.cost-bar {
  height: 14px;
  border-radius: 999px;
  overflow: hidden;
  display: flex;
  background: var(--surface-soft);
}
.cost-seg {
  height: 100%;
  transition: width 0.2s;
}
.cost-legend {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 8px;
  font-size: 12px;
  color: var(--ink-2);
}
.dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 999px;
  margin-right: 5px;
}

.slider-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.slider-card {
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 11px 13px;
}
.slider-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 6px;
  font-size: 12.5px;
}
.slider-row strong {
  font-size: 14px;
}
.slider-card input[type="range"] {
  width: 100%;
  accent-color: var(--accent);
}

.stress-card {
  border-radius: 12px;
  padding: 12px 14px;
  background: var(--warn-bg);
  border: 1px solid var(--warn-line);
  margin-bottom: 14px;
  font-size: 13px;
}

/* L2-B Structured Checkpoints / L2-C Qualification */
.gate-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.gate-card {
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 13px 15px;
  background: var(--bg);
}
.gate-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}
.gate-title {
  font-weight: 620;
  font-size: 14px;
}
.gate-desc {
  margin: 0;
  font-size: 13px;
  color: var(--ink-2);
}
.check-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 13px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  margin-bottom: 8px;
  cursor: pointer;
}
.check-row input {
  margin-top: 3px;
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
}

/* Payment table */
.pay-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  margin-bottom: 14px;
}
.pay-table th, .pay-table td {
  padding: 9px 10px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
.pay-table th {
  font-size: 12px;
  color: var(--ink-3);
  font-weight: 550;
}

/* L3 Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(24, 24, 27, 0.36);
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.modal-card {
  width: min(560px, 100%);
  max-height: 90vh;
  overflow-y: auto;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 22px 24px;
  box-shadow: var(--shadow-md);
}
.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.modal-head h2 {
  margin: 0;
  font-size: 17px;
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
}
.setting-row:last-child {
  border-bottom: none;
}
.setting-num {
  width: 84px;
  padding: 6px 8px;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  background: var(--bg);
  text-align: right;
  font-weight: 600;
}

/* Toast */
.toast {
  position: fixed;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--ink);
  color: var(--bg);
  padding: 9px 16px;
  border-radius: 999px;
  font-size: 13px;
  z-index: 80;
  box-shadow: var(--shadow-md);
}

/* Responsive */
@media (max-width: 960px) {
  .kanban-grid, .cash-timeline {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .kanban-grid, .cash-timeline {
    grid-template-columns: 1fr;
  }
  .cash-pulse-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .pulse-cell {
    border-right: none;
    border-bottom: 1px solid var(--line);
    padding-right: 0;
    padding-bottom: 10px;
  }
  .pulse-cell:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }
  .deal-card {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .deal-right {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .sandbox-kpis, .slider-grid {
    grid-template-columns: 1fr;
  }
  .search-input {
    width: 100%;
  }
}
`
