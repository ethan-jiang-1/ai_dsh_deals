export const V10_CSS = `
:root {
  color-scheme: light;
}
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  background: var(--bg-app);
  color: var(--ink-1);
  overflow-x: hidden;
  --bg-app: #f6f7f9;
  --bg-sidebar: #f0f2f5;
  --bg-surface: #ffffff;
  --bg-elevated: #f8f9fb;
  --bg-hover: rgba(15, 23, 42, 0.055);
  --bg-active: rgba(15, 23, 42, 0.09);
  --bg-composer: #ffffff;
  --bg-bar: #1e2430;
  --ink-1: #111827;
  --ink-2: #4b5563;
  --ink-3: #6b7280;
  --line-1: rgba(15, 23, 42, 0.11);
  --line-2: rgba(15, 23, 42, 0.07);
  --accent: #3b6fe0;
  --accent-bg: rgba(59, 111, 224, 0.1);
  --accent-ink: #1d4ed8;
  --ok-bg: rgba(22, 163, 74, 0.1);
  --ok-line: rgba(22, 163, 74, 0.35);
  --ok-ink: #15803d;
  --warn-bg: rgba(217, 119, 6, 0.12);
  --warn-line: rgba(217, 119, 6, 0.35);
  --warn-ink: #b45309;
  --bad-bg: rgba(220, 38, 38, 0.1);
  --bad-line: rgba(220, 38, 38, 0.35);
  --bad-ink: #b91c1c;
  --shadow-pop: 0 14px 36px rgba(15, 23, 42, 0.16);
  --shadow-modal: 0 24px 64px rgba(15, 23, 42, 0.28);
}
body[data-ds-dark-theme] {
  color-scheme: dark;
  --bg-app: #151618;
  --bg-sidebar: #1b1c1f;
  --bg-surface: #1e1f23;
  --bg-elevated: #25262b;
  --bg-hover: rgba(255, 255, 255, 0.065);
  --bg-active: rgba(255, 255, 255, 0.11);
  --bg-composer: #25262b;
  --bg-bar: #0d0e11;
  --ink-1: #eceef2;
  --ink-2: #a9afb9;
  --ink-3: #808792;
  --line-1: rgba(255, 255, 255, 0.11);
  --line-2: rgba(255, 255, 255, 0.065);
  --accent: #6d96f0;
  --accent-bg: rgba(109, 150, 240, 0.18);
  --accent-ink: #93b4f8;
  --ok-bg: rgba(34, 197, 94, 0.14);
  --ok-line: rgba(34, 197, 94, 0.35);
  --ok-ink: #6ee79c;
  --warn-bg: rgba(245, 158, 11, 0.15);
  --warn-line: rgba(245, 158, 11, 0.36);
  --warn-ink: #fbbf4c;
  --bad-bg: rgba(248, 113, 113, 0.15);
  --bad-line: rgba(248, 113, 113, 0.4);
  --bad-ink: #fca5a5;
  --shadow-pop: 0 18px 44px rgba(0, 0, 0, 0.55);
  --shadow-modal: 0 28px 80px rgba(0, 0, 0, 0.65);
}
* { box-sizing: border-box; }
button, input, select { font: inherit; color: inherit; }

/* Top prototype review control strip */
.proto-bar {
  position: sticky;
  top: 0;
  z-index: 90;
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 5px 6px;
  padding: 5px 10px;
  min-height: 40px;
  background: var(--bg-bar);
  color: #e5e7eb;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  font-size: 11px;
  overflow-x: auto;
}
.proto-brand {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: #f9fafb;
  white-space: nowrap;
}
.proto-pill-tag {
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(109, 150, 240, 0.25);
  color: #bfdbfe;
  font-size: 10px;
  font-weight: 600;
}
.proto-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 7px;
  padding: 2px;
  flex: 0 0 auto;
}
.proto-group-label {
  color: #9ca3af;
  font-size: 10.5px;
  padding: 0 3px 0 5px;
  white-space: nowrap;
}
.proto-btn {
  border: 0;
  background: transparent;
  color: #d1d5db;
  padding: 2px 6px;
  border-radius: 5px;
  cursor: pointer;
  font-size: 11px;
  white-space: nowrap;
}
.proto-btn:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
.proto-btn.is-on { background: #3b6fe0; color: #fff; font-weight: 600; }
.proto-btn.is-warn.is-on { background: #b45309; color: #fff; }
.proto-spacer { flex: 1 1 auto; min-width: 4px; }
.proto-jump {
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: #e5e7eb;
  padding: 2px 7px;
  border-radius: 999px;
  cursor: pointer;
  font-size: 11px;
  white-space: nowrap;
  flex: 0 0 auto;
}
.proto-jump:hover { background: rgba(255, 255, 255, 0.14); }
.proto-jump.is-active { border-color: #6d96f0; background: rgba(109, 150, 240, 0.22); color: #fff; }

/* App shell */
.shell {
  display: grid;
  grid-template-columns: 268px minmax(0, 1fr) auto;
  height: calc(100vh - 40px);
  min-height: 580px;
  width: 100%;
  overflow: hidden;
  background: var(--bg-app);
}
.shell.no-rightbar { grid-template-columns: 268px minmax(0, 1fr); }

/* Sidebar */
.sidebar {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--bg-sidebar);
  border-right: 1px solid var(--line-1);
  padding: 12px 10px 10px;
  overflow: hidden;
}
.sb-brand {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 6px 12px;
}
.sb-brand-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 650;
  color: var(--ink-1);
}
.sb-collapse-icon {
  border: 0;
  background: transparent;
  color: var(--ink-2);
  width: 28px;
  height: 28px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.sb-collapse-icon:hover { background: var(--bg-hover); }
.sb-action-row {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
}
.sb-new-btn {
  flex: 1 1 auto;
  height: 36px;
  border-radius: 10px;
  border: 1px solid var(--line-1);
  background: var(--bg-elevated);
  color: var(--ink-1);
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}
.sb-new-btn:hover { background: var(--bg-active); }
.sb-bolt-btn {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  border-radius: 10px;
  border: 1px solid var(--line-1);
  background: var(--bg-elevated);
  display: grid;
  place-items: center;
  cursor: pointer;
}
.sb-bolt-btn:hover { background: var(--bg-active); }

.sb-panellist {
  display: grid;
  gap: 3px;
  margin-bottom: 14px;
}
.sb-nav-item {
  width: 100%;
  min-height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--ink-2);
  display: flex;
  align-items: center;
  gap: 9px;
  text-align: left;
  cursor: pointer;
  font-size: 13.5px;
  font-weight: 500;
}
.sb-nav-item:hover { background: var(--bg-hover); color: var(--ink-1); }
.sb-nav-item.is-active { background: var(--bg-active); color: var(--ink-1); font-weight: 600; }
.sb-nav-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-nav-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--warn-ink);
  flex: 0 0 7px;
}
.sb-nav-new-tag {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--accent-bg);
  color: var(--accent-ink);
  font-weight: 600;
}

.sb-scroll {
  flex: 1 1 auto;
  overflow-y: auto;
  min-height: 0;
}
.sb-ws-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px 6px;
  font-size: 12px;
  color: var(--ink-3);
}
.sb-ws-tools { display: inline-flex; gap: 6px; opacity: 0.78; }
.sb-folder {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 8px;
  font-size: 13px;
  color: var(--ink-1);
  font-weight: 500;
}
.sb-session-row {
  width: 100%;
  border: 0;
  background: transparent;
  padding: 7px 8px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  text-align: left;
  color: var(--ink-2);
  font-size: 13px;
}
.sb-session-row:hover { background: var(--bg-hover); color: var(--ink-1); }
.sb-session-row.is-active { background: var(--bg-active); color: var(--ink-1); font-weight: 500; }
.sb-glyph {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  display: inline-grid;
  place-items: center;
  font-size: 10.5px;
  font-weight: 700;
  flex: 0 0 18px;
}
.sb-glyph.is-quote { background: var(--bad-bg); color: var(--bad-ink); }
.sb-glyph.is-ask { background: var(--bg-hover); color: var(--ink-2); }
.sb-session-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-session-age { font-size: 11px; color: var(--ink-3); white-space: nowrap; }

.sb-foot {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--line-2);
  display: grid;
  gap: 6px;
}
.v9-ledger-dock {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 9px;
  border: 1px solid var(--line-1);
  background: var(--bg-surface);
  cursor: pointer;
  text-align: left;
  width: 100%;
}
.v9-ledger-dock:hover { background: var(--bg-hover); }
.v9-dock-body { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }
.v9-dock-title { font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.v9-dock-sub { font-size: 10.5px; color: var(--ink-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.v9-ro-chip { font-size: 10px; padding: 0 5px; border-radius: 999px; border: 1px solid var(--line-1); color: var(--ink-3); }
.sb-settings-btn {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--ink-2);
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  font-size: 13.5px;
}
.sb-settings-btn:hover { background: var(--bg-hover); color: var(--ink-1); }

/* Main column */
.main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background: var(--bg-app);
}
.topbar {
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 20px;
  border-bottom: 1px solid var(--line-2);
  background: var(--bg-app);
  flex: 0 0 auto;
}
.topbar-title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.topbar-title h1 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.topbar-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 10px;
}
.topbar-tab {
  border: 0;
  background: transparent;
  color: var(--ink-3);
  padding: 4px 10px;
  border-radius: 7px;
  cursor: pointer;
  font-size: 13px;
}
.topbar-tab.is-active { background: var(--bg-active); color: var(--ink-1); font-weight: 600; }
.topbar-anchor {
  font-size: 12px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--line-1);
  background: var(--bg-surface);
  color: var(--ink-2);
  cursor: pointer;
  white-space: nowrap;
}
.topbar-anchor:hover { background: var(--bg-hover); color: var(--ink-1); }

/* Badges & buttons */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 550;
  border: 1px solid var(--line-1);
  color: var(--ink-2);
  background: var(--bg-elevated);
  white-space: nowrap;
}
.badge.is-ok { background: var(--ok-bg); border-color: var(--ok-line); color: var(--ok-ink); }
.badge.is-warn { background: var(--warn-bg); border-color: var(--warn-line); color: var(--warn-ink); }
.badge.is-bad { background: var(--bad-bg); border-color: var(--bad-line); color: var(--bad-ink); }
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--line-1);
  background: var(--bg-surface);
  color: var(--ink-1);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.btn:hover:not(:disabled) { background: var(--bg-hover); }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-primary {
  background: #3b6fe0;
  border-color: #3b6fe0;
  color: #fff;
}
.btn-primary:hover:not(:disabled) { background: #315ec2; }
.btn-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--ink-2);
}
.btn-ghost:hover:not(:disabled) { background: var(--bg-hover); color: var(--ink-1); }

/* Session view */
.session-scroll {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 20px 24px 12px;
  min-height: 0;
}
.session-inner {
  max-width: 820px;
  margin: 0 auto;
  display: grid;
  gap: 16px;
}
.msg-user {
  justify-self: end;
  max-width: 78%;
  background: var(--bg-elevated);
  border: 1px solid var(--line-1);
  border-radius: 16px 16px 4px 16px;
  padding: 11px 15px;
  color: var(--ink-1);
}
.msg-ai {
  background: var(--bg-surface);
  border: 1px solid var(--line-2);
  border-radius: 14px;
  padding: 16px 18px;
  display: grid;
  gap: 10px;
}
.msg-ai-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--ink-2);
}
.msg-ai-kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.kpi-mini {
  background: var(--bg-elevated);
  border: 1px solid var(--line-2);
  border-radius: 10px;
  padding: 10px 12px;
  display: grid;
  gap: 2px;
}
.kpi-mini span { font-size: 11.5px; color: var(--ink-3); }
.kpi-mini strong { font-size: 17px; font-variant-numeric: tabular-nums; }
.kpi-mini strong.is-bad { color: var(--bad-ink); }
.msg-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 11.5px;
  color: var(--ink-3);
  padding-top: 4px;
  border-top: 1px solid var(--line-2);
}

/* Composer */
.composer-area {
  flex: 0 0 auto;
  padding: 8px 24px 16px;
  background: var(--bg-app);
}
.composer-wrap {
  max-width: 820px;
  margin: 0 auto;
  display: grid;
  gap: 8px;
  position: relative;
}
.composer-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.excluded-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--warn-bg);
  border: 1px solid var(--warn-line);
  color: var(--warn-ink);
  font-size: 12px;
}
.excluded-chip button {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0 2px;
  font-weight: 700;
}
.composer-box {
  position: relative;
  border-radius: 22px;
  background: var(--bg-composer);
  border: 1px solid var(--line-1);
  padding: 12px 14px 10px;
  display: grid;
  gap: 12px;
}
.composer-input {
  width: 100%;
  min-height: 36px;
  max-height: 110px;
  resize: none;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--ink-1);
  font-size: 14.5px;
  line-height: 1.5;
  padding: 2px 4px;
  font-family: inherit;
}
.composer-input::placeholder { color: var(--ink-3); }
.composer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.composer-left, .composer-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.composer-add {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 0;
  background: var(--bg-hover);
  color: var(--ink-1);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: 0 0 32px;
}
.composer-add:hover, .composer-add[aria-expanded="true"] { background: var(--bg-active); }

/* V9 red-box highlight for direct comparison */
.v9-redbox {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3px 6px;
  border: 1.5px dashed rgba(248, 113, 113, 0.85);
  border-radius: 12px;
  background: rgba(248, 113, 113, 0.06);
  position: relative;
}
.v9-dead-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--line-1);
  background: transparent;
  color: var(--ink-2);
  font-size: 12.5px;
  cursor: pointer;
}
.v9-quick-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--line-1);
  background: var(--bg-elevated);
  color: var(--ink-1);
  font-size: 12.5px;
  cursor: pointer;
}
.v9-companion-box {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--line-1);
  background: var(--bg-elevated);
  color: var(--ink-1);
  font-size: 12.5px;
  cursor: pointer;
}

/* V10 unified ghost controls */
.v10-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--ink-2);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.v10-ghost-btn:hover { background: var(--bg-hover); color: var(--ink-1); }
.v10-ghost-btn.is-on { background: var(--accent-bg); color: var(--accent-ink); }
.model-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 8px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--ink-2);
  font-size: 12.5px;
  cursor: pointer;
  white-space: nowrap;
}
.model-num {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--accent-bg);
  color: var(--accent-ink);
  font-variant-numeric: tabular-nums;
}
.send-btn {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 0;
  background: var(--accent);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: 0 0 32px;
}
.send-btn:hover { filter: brightness(1.06); }
.composer-note {
  display: flex;
  justify-content: center;
  font-size: 11.5px;
  color: var(--ink-3);
  gap: 8px;
  flex-wrap: wrap;
}

/* Popover menu */
.popover {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 10px;
  width: 318px;
  max-width: calc(100% - 20px);
  border-radius: 14px;
  border: 1px solid var(--line-1);
  background: var(--bg-surface);
  box-shadow: var(--shadow-pop);
  padding: 8px;
  z-index: 40;
  display: grid;
  gap: 4px;
}
.pop-sec {
  display: grid;
  gap: 2px;
  padding: 4px 0;
}
.pop-sec + .pop-sec {
  border-top: 1px solid var(--line-2);
  padding-top: 6px;
}
.pop-sec-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-3);
  padding: 2px 8px 4px;
}
.pop-item {
  width: 100%;
  border: 0;
  background: transparent;
  border-radius: 8px;
  padding: 6px 9px;
  display: flex;
  align-items: center;
  gap: 9px;
  text-align: left;
  cursor: pointer;
  color: var(--ink-1);
}
.pop-item svg, .sb-nav-item svg, .sb-settings-btn svg, .badge svg, .btn svg {
  flex: 0 0 auto;
}
.pop-item:hover { background: var(--bg-hover); }
.pop-item-body { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }
.pop-item-body strong { font-size: 12.5px; font-weight: 550; }
.pop-item-body span { font-size: 11.5px; color: var(--ink-3); }
.pop-check {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  border: 1px solid var(--line-1);
  display: grid;
  place-items: center;
  font-size: 11px;
  flex: 0 0 16px;
}
.pop-check.is-on { background: #3b6fe0; border-color: #3b6fe0; color: #fff; }
.pop-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--ink-3);
}

/* Comparison toast */
.toast {
  position: fixed;
  bottom: 22px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 120;
  padding: 9px 15px;
  border-radius: 10px;
  background: #111827;
  color: #f9fafb;
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: var(--shadow-pop);
  font-size: 12.5px;
  max-width: min(92vw, 560px);
}
.toast.is-warn { background: #451a03; border-color: rgba(245, 158, 11, 0.5); color: #fde68a; }

/* Hub view (Middle tab page) */
.hub-scroll {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 0 28px 40px;
  min-height: 0;
}
.hub-inner {
  max-width: 1040px;
  margin: 0 auto;
  display: grid;
  gap: 16px;
  padding-top: 18px;
}
.context-return-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 14px;
  border-radius: 10px;
  background: var(--accent-bg);
  color: var(--accent-ink);
  font-size: 12.5px;
}
.hub-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.hub-head-title {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.hub-head h2 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.015em; }
.hub-head p { margin: 4px 0 0; font-size: 13px; color: var(--ink-2); }
.hub-head-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hub-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  border-bottom: 1px solid var(--line-1);
  overflow-x: auto;
}
.hub-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  background: transparent;
  color: var(--ink-2);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.hub-tab:hover { color: var(--ink-1); }
.hub-tab.is-active { color: var(--ink-1); border-bottom-color: var(--accent); font-weight: 650; }
.hub-tab-count {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--bg-hover);
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

.card {
  background: var(--bg-surface);
  border: 1px solid var(--line-1);
  border-radius: 12px;
  padding: 16px;
}
.hero-source-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.hero-source-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.source-glyph {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--accent-bg);
  color: var(--accent-ink);
  display: grid;
  place-items: center;
  font-weight: 700;
  flex: 0 0 38px;
}
.connector-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.conn-card {
  background: var(--bg-surface);
  border: 1px solid var(--line-1);
  border-radius: 12px;
  padding: 14px;
  display: grid;
  gap: 8px;
}
.conn-card.is-quiet { opacity: 0.72; }
.conn-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.conn-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 12.5px;
  color: #fff;
}
.kpi-grid-4 {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.file-table {
  display: grid;
  gap: 6px;
}
.file-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--bg-elevated);
  font-size: 12.5px;
}
.file-row code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: var(--ink-3);
}
.rules-split {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(260px, 1fr);
  gap: 14px;
  align-items: start;
}
.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.field {
  display: grid;
  gap: 5px;
  font-size: 12.5px;
}
.field label { color: var(--ink-2); }
.field input {
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--line-1);
  background: var(--bg-elevated);
  color: var(--ink-1);
  font-variant-numeric: tabular-nums;
}
.arch-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.arch-chip {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--line-1);
  background: var(--bg-elevated);
  color: var(--ink-2);
  cursor: pointer;
  font-size: 12px;
}
.arch-chip.is-active { background: var(--accent-bg); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }

/* Home (眼前生意) view */
.deal-list { display: grid; gap: 10px; }
.deal-row {
  background: var(--bg-surface);
  border: 1px solid var(--line-1);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.deal-main { display: grid; gap: 3px; min-width: 0; }
.deal-name { font-size: 14.5px; font-weight: 600; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.deal-meta { font-size: 12px; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.deal-actions { display: flex; gap: 8px; flex-wrap: wrap; }

/* Right sidebar 伴读台 */
.rightbar {
  width: 340px;
  border-left: 1px solid var(--line-1);
  background: var(--bg-sidebar);
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}
.rb-head {
  height: 48px;
  padding: 0 14px;
  border-bottom: 1px solid var(--line-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
  font-size: 13px;
}
.rb-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 14px;
  display: grid;
  gap: 12px;
  align-content: start;
}

/* Settings Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.52);
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 20px;
}
.settings-modal {
  width: min(820px, 100%);
  min-height: 420px;
  max-height: calc(100vh - 60px);
  background: var(--bg-surface);
  border: 1px solid var(--line-1);
  border-radius: 18px;
  box-shadow: var(--shadow-modal);
  overflow: hidden;
  display: grid;
  grid-template-columns: 210px minmax(0, 1fr);
}
.settings-nav {
  background: var(--bg-sidebar);
  border-right: 1px solid var(--line-2);
  padding: 18px 12px;
  display: grid;
  gap: 4px;
  align-content: start;
}
.settings-nav h3 { margin: 0 10px 10px; font-size: 15px; font-weight: 650; }
.settings-nav-item {
  width: 100%;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--ink-2);
  padding: 9px 11px;
  display: flex;
  align-items: center;
  gap: 9px;
  text-align: left;
  cursor: pointer;
  font-size: 13.5px;
}
.settings-nav-item.is-active { background: var(--bg-active); color: var(--ink-1); font-weight: 600; }
.settings-pane {
  padding: 18px 22px;
  display: grid;
  gap: 14px;
  align-content: start;
  overflow-y: auto;
}
.settings-pane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid var(--line-2);
}

/* Responsive 390px */
@media (max-width: 820px) {
  .shell, .shell.no-rightbar {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
    min-height: calc(100vh - 80px);
    overflow: visible;
  }
  .sidebar {
    border-right: 0;
    border-bottom: 1px solid var(--line-1);
    max-height: 290px;
  }
  .rightbar { width: 100%; border-left: 0; border-top: 1px solid var(--line-1); }
  .connector-grid, .kpi-grid-4, .msg-ai-kpis, .rules-split, .field-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .settings-modal { grid-template-columns: minmax(0, 1fr); }
  .settings-nav { border-right: 0; border-bottom: 1px solid var(--line-2); }
  .session-scroll, .composer-area, .hub-scroll { padding-left: 14px; padding-right: 14px; }
}
`
