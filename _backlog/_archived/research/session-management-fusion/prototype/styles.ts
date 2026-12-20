/**
 * 浅/深双主题设计系统，变量语义对齐 DSH `--dsw-alias-*` tokens。
 * 遵循克制、清晰、高可读的企业经营参谋气质。
 */
export const PROTO_CSS = `
:root,
html[data-theme="light"] {
  --dsw-alias-bg-base: #fcfcfd;
  --dsw-alias-bg-layer-1: #f4f5f7;
  --dsw-alias-bg-layer-2: #eceef2;
  --dsw-alias-bg-overlay: #ffffff;
  --dsw-specific-sidebar-fill: #f5f6f8;
  --dsw-alias-border-l1: rgba(15, 23, 42, 0.08);
  --dsw-alias-border-l2: rgba(15, 23, 42, 0.14);
  --dsw-alias-label-primary: #111827;
  --dsw-alias-label-secondary: #5b6472;
  --dsw-alias-brand-primary: #3558e6;
  --dsw-alias-brand-soft: rgba(53, 88, 230, 0.10);
  --dsw-alias-state-error-primary: #c93b37;
  --dsw-alias-state-error-soft: rgba(201, 59, 55, 0.10);
  --dsw-alias-state-warn-primary: #b4690e;
  --dsw-alias-state-warn-soft: rgba(180, 105, 14, 0.12);
  --dsw-alias-state-success-primary: #16794d;
  --dsw-alias-state-success-soft: rgba(22, 121, 77, 0.11);
  --dsw-alias-state-idle-primary: #8a94a6;
  --shadow-pop: 0 12px 32px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06);
  --shadow-card: 0 1px 2px rgba(15, 23, 42, 0.04), 0 6px 20px rgba(15, 23, 42, 0.04);
  --review-bg: #171b26;
  --review-ink: #f3f4f6;
  --review-muted: #a1a9b8;
  --review-border: rgba(255, 255, 255, 0.12);
}

html[data-theme="dark"] {
  --dsw-alias-bg-base: #13161b;
  --dsw-alias-bg-layer-1: #1a1f26;
  --dsw-alias-bg-layer-2: #222831;
  --dsw-alias-bg-overlay: #1e242c;
  --dsw-specific-sidebar-fill: #101318;
  --dsw-alias-border-l1: rgba(255, 255, 255, 0.08);
  --dsw-alias-border-l2: rgba(255, 255, 255, 0.15);
  --dsw-alias-label-primary: #eef1f6;
  --dsw-alias-label-secondary: #98a2b3;
  --dsw-alias-brand-primary: #6685ff;
  --dsw-alias-brand-soft: rgba(102, 133, 255, 0.16);
  --dsw-alias-state-error-primary: #f27470;
  --dsw-alias-state-error-soft: rgba(242, 116, 112, 0.15);
  --dsw-alias-state-warn-primary: #f0b14b;
  --dsw-alias-state-warn-soft: rgba(240, 177, 75, 0.14);
  --dsw-alias-state-success-primary: #52c48c;
  --dsw-alias-state-success-soft: rgba(82, 196, 140, 0.15);
  --dsw-alias-state-idle-primary: #667085;
  --shadow-pop: 0 16px 40px rgba(0, 0, 0, 0.45);
  --shadow-card: 0 2px 10px rgba(0, 0, 0, 0.25);
  --review-bg: #0a0c10;
  --review-ink: #eef1f6;
  --review-muted: #98a2b3;
  --review-border: rgba(255, 255, 255, 0.12);
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  height: 100%;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
svg { flex: 0 0 auto; max-width: 48px; max-height: 48px; }
button, input, textarea, select { font: inherit; color: inherit; }
button { cursor: pointer; }
[hidden] { display: none !important; }
.tabular { font-variant-numeric: tabular-nums; }

.proto-shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
  width: 100%;
}

/* 顶部评审切换条（不属于正式产品 UI） */
.review-bar {
  flex: 0 0 auto;
  min-height: 40px;
  padding: 5px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  background: var(--review-bg);
  color: var(--review-ink);
  border-bottom: 1px solid var(--review-border);
  font-size: 12px;
  z-index: 40;
}
.review-group {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.review-label {
  color: var(--review-muted);
  font-size: 11px;
  margin-right: 4px;
  white-space: nowrap;
}
.review-pill {
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--review-muted);
  font-size: 11.5px;
  white-space: nowrap;
}
.review-pill:hover { color: var(--review-ink); background: rgba(255, 255, 255, 0.08); }
.review-pill.active {
  color: #fff;
  background: var(--dsw-alias-brand-primary);
  font-weight: 600;
}
.review-pill.warn.active { background: #b45309; }
.review-toggle {
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--review-border);
  background: rgba(255, 255, 255, 0.04);
  color: var(--review-ink);
  font-size: 11.5px;
  white-space: nowrap;
}
.review-toggle.active {
  border-color: #60a5fa;
  background: rgba(59, 130, 246, 0.25);
}

/* 三栏主体 */
.workspace-frame {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  position: relative;
  overflow: hidden;
  width: 100%;
}

/* 左侧 DSH 侧栏 */
.sidebar {
  flex: 0 0 284px;
  width: 284px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dsw-specific-sidebar-fill);
  border-right: 1px solid var(--dsw-alias-border-l1);
  overflow: hidden;
  position: relative;
}
.sidebar.rail {
  flex: 0 0 56px;
  width: 56px;
  align-items: center;
}
.sb-top {
  padding: 12px 12px 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
}
.sidebar.rail .sb-top { justify-content: center; padding: 10px 4px; }
.sb-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  padding: 4px 6px;
  border-radius: 8px;
  font-weight: 600;
  font-size: 15px;
  letter-spacing: -0.01em;
  min-width: 0;
  white-space: nowrap;
}
.sb-brand:hover { background: var(--dsw-alias-bg-layer-2); }
.sb-brand-icon {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: var(--dsw-alias-label-primary);
  color: var(--dsw-alias-bg-base);
  flex: 0 0 auto;
}
.icon-btn {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  display: grid;
  place-items: center;
  flex: 0 0 auto;
}
.icon-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }

.sb-primary-actions {
  padding: 0 10px 8px;
  display: grid;
  gap: 4px;
  width: 100%;
}
.sidebar.rail .sb-primary-actions { padding: 0 6px 8px; justify-items: center; }
.sb-new-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  white-space: nowrap;
}
.sb-new-btn:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.sb-new-btn.active {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-brand-soft);
  color: var(--dsw-alias-brand-primary);
}
.sb-new-btn .sb-shortcut {
  margin-left: auto;
  font-size: 11px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
}
.sidebar.rail .sb-new-btn,
.sidebar.rail .sb-panel-btn {
  width: 38px;
  height: 36px;
  padding: 0;
  justify-content: center;
  position: relative;
}
.sb-panel-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  white-space: nowrap;
}
.sb-panel-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.sb-panel-btn.active {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.sb-badge-count {
  margin-left: auto;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--dsw-alias-state-error-soft);
  color: var(--dsw-alias-state-error-primary);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.sidebar.rail .sb-badge-count {
  position: absolute;
  top: 2px;
  right: 2px;
  margin: 0;
  padding: 0 4px;
  font-size: 10px;
  line-height: 14px;
}

.sb-search-box {
  padding: 2px 10px 8px;
  display: grid;
  gap: 6px;
  width: 100%;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.sb-search-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.sb-search-icon {
  position: absolute;
  left: 9px;
  color: var(--dsw-alias-label-secondary);
  pointer-events: none;
  display: flex;
}
.sb-search-input {
  width: 100%;
  padding: 6px 26px 6px 29px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-overlay);
  font-size: 12.5px;
  outline: none;
}
.sb-search-input:focus { border-color: var(--dsw-alias-brand-primary); }
.sb-search-clear {
  position: absolute;
  right: 6px;
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 14px;
  padding: 2px 4px;
  line-height: 1;
}
.sb-controls-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.sb-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2);
}
.sb-seg button {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 5px;
  white-space: nowrap;
}
.sb-seg button.active {
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}
.sb-filter-pills {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
}
.sb-pill {
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  white-space: nowrap;
}
.sb-pill:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.sb-pill.active {
  background: var(--dsw-alias-brand-soft);
  color: var(--dsw-alias-brand-primary);
  font-weight: 600;
}

.sb-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 8px 14px;
  width: 100%;
}
.sb-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 6px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
  letter-spacing: 0.02em;
}
.sb-group-head button {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  padding: 1px 4px;
  border-radius: 4px;
}
.sb-group-head button:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }

.dossier-card {
  border: 1px solid transparent;
  border-radius: 9px;
  margin-bottom: 3px;
}
.dossier-head {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 7px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  font-size: 12.5px;
  min-width: 0;
}
.dossier-head:hover { background: var(--dsw-alias-bg-layer-2); }
.dossier-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.sb-dossier-badges {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
}
.drift-chip {
  font-size: 9.5px;
  line-height: 1;
  padding: 2px 5px;
  border-radius: 999px;
  background: var(--dsw-alias-state-warn-soft);
  color: var(--dsw-alias-state-warn-primary);
  font-weight: 600;
  white-space: nowrap;
}
.dossier-meta {
  font-size: 10.5px;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
  flex: 0 0 auto;
}
.dossier-add {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
}
.dossier-add:hover { background: var(--dsw-alias-brand-soft); color: var(--dsw-alias-brand-primary); }
.dossier-body { padding-left: 12px; display: grid; gap: 1px; }

.session-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 7px;
  border-radius: 8px;
  font-size: 12.5px;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  min-width: 0;
}
.session-row:hover { background: var(--dsw-alias-bg-layer-2); }
.session-row.active {
  background: var(--dsw-alias-brand-soft);
  color: var(--dsw-alias-brand-primary);
  font-weight: 600;
}
.session-row.archived { opacity: 0.72; }
.row-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 auto;
  background: var(--dsw-alias-state-idle-primary);
}
.row-dot.warn { background: var(--dsw-alias-state-warn-primary); }
.row-dot.done { background: var(--dsw-alias-brand-primary); }
.row-glyph {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  display: grid;
  place-items: center;
  font-size: 10.5px;
  font-weight: 700;
  flex: 0 0 auto;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
}
.row-glyph.quote { background: var(--dsw-alias-state-error-soft); color: var(--dsw-alias-state-error-primary); }
.row-glyph.deal { background: var(--dsw-alias-state-warn-soft); color: var(--dsw-alias-state-warn-primary); }
.row-glyph.overview { background: var(--dsw-alias-brand-soft); color: var(--dsw-alias-brand-primary); }
.row-text {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.row-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.35;
}
.row-snippet {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 400;
}
.row-snippet mark {
  background: var(--dsw-alias-state-warn-soft);
  color: var(--dsw-alias-label-primary);
  padding: 0 2px;
  border-radius: 2px;
}
.row-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
.row-acts {
  display: none;
  align-items: center;
  gap: 1px;
  background: var(--dsw-alias-bg-layer-2);
  padding-left: 4px;
  border-radius: 5px;
}
.session-row.active .row-acts { background: var(--dsw-alias-brand-soft); }
.session-row:hover .row-acts,
.session-row:focus-within .row-acts { display: inline-flex; }
.row-act {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  padding: 2px 3px;
  border-radius: 4px;
  font-size: 11px;
  display: inline-grid;
  place-items: center;
}
.row-act.pinned { color: var(--dsw-alias-brand-primary); }
.row-act:hover { background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); }
.row-pin-mark {
  display: inline-grid;
  place-items: center;
  color: var(--dsw-alias-brand-primary);
  opacity: 0.78;
}
.session-row:hover .row-pin-mark,
.session-row:focus-within .row-pin-mark { display: none; }
.row-status-chip {
  font-size: 10px;
  line-height: 1;
  padding: 2px 5px;
  border-radius: 999px;
  background: var(--dsw-alias-state-warn-soft);
  color: var(--dsw-alias-state-warn-primary);
  font-weight: 600;
  white-space: nowrap;
}
.row-status-chip.unread {
  background: var(--dsw-alias-brand-soft);
  color: var(--dsw-alias-brand-primary);
}
.closed-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin: 2px 4px 4px 12px;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2);
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
.closed-hint button {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-brand-primary);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.sb-foot {
  padding: 8px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
  width: 100%;
}
.sidebar.rail .sb-foot { justify-content: center; padding: 8px 4px; }

/* 2 秒决策摘要卡浮层 */
.digest-popover {
  position: fixed;
  z-index: 60;
  width: 280px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--shadow-pop);
  pointer-events: none;
  font-size: 12px;
  display: grid;
  gap: 4px;
}
.digest-title { font-weight: 600; color: var(--dsw-alias-label-primary); line-height: 1.35; }
.digest-anchor { font-size: 11px; color: var(--dsw-alias-brand-primary); }
.digest-line { font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.45; }
.digest-drift {
  margin-top: 2px;
  padding: 3px 6px;
  border-radius: 5px;
  background: var(--dsw-alias-state-warn-soft);
  color: var(--dsw-alias-state-warn-primary);
  font-size: 11px;
  font-weight: 500;
}

/* 现状痛点诊断横幅 */
.pain-hidden-note {
  margin: 4px 8px 6px;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px dashed var(--dsw-alias-state-error-primary);
  background: var(--dsw-alias-state-error-soft);
  color: var(--dsw-alias-state-error-primary);
  font-size: 11px;
  line-height: 1.45;
}

/* 主区域 */
.main-col {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-base);
  overflow: hidden;
  position: relative;
}
.main-header {
  flex: 0 0 auto;
  min-height: 52px;
  padding: 8px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}
.main-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}
.main-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}
.mobile-menu-btn { display: none; }
.anchor-capsule {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
}
.anchor-capsule:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.anchor-capsule.danger { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); background: var(--dsw-alias-state-error-soft); color: var(--dsw-alias-state-error-primary); }
.btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  white-space: nowrap;
}
.btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); }
.btn-primary {
  background: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary);
  color: #fff;
  font-weight: 500;
}
.btn-primary:hover:not(:disabled) { opacity: 0.92; background: var(--dsw-alias-brand-primary); }
.btn-ghost { border-color: transparent; color: var(--dsw-alias-label-secondary); }
.btn-ghost:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.chip-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-1);
}
.chip-tag.danger { color: var(--dsw-alias-state-error-primary); background: var(--dsw-alias-state-error-soft); border-color: transparent; }
.chip-tag.warn { color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-soft); border-color: transparent; }
.chip-tag.success { color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-soft); border-color: transparent; }
.chip-tag.brand { color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-soft); border-color: transparent; }

.main-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 24px clamp(16px, 4vw, 40px) 32px;
}

/* 活议题发起台（新会话 Hero） */
.launcher-wrap {
  max-width: 760px;
  margin: 4vh auto 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.launcher-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
}
.launcher-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.launcher-mark {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: var(--dsw-alias-label-primary);
  color: var(--dsw-alias-bg-base);
}
.launcher-title {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.025em;
}
.pulse-strip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.pulse-strip strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
.pulse-strip .bad { color: var(--dsw-alias-state-error-primary); }
.pulse-link {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-brand-primary);
  font-size: 12px;
  font-weight: 600;
  padding: 0 2px;
}

/* 待发便签（Draft Tray） */
/* 无缝嵌入主输入卡底缘的待发便签条（Draft Tray） */
.draft-tray-attached {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 7px 14px;
  margin: 0 -14px -10px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  border-radius: 0 0 15px 15px;
  background: var(--dsw-alias-bg-layer-1);
  font-size: 11.5px;
}
.draft-tray-items { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.draft-note-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  font-size: 11.5px;
}
.draft-note-chip button {
  border: 0;
  background: transparent;
  padding: 0 2px;
  font-size: 11px;
  color: var(--dsw-alias-brand-primary);
  font-weight: 600;
}
.draft-note-chip button.x { color: var(--dsw-alias-label-secondary); }

/* Paste-to-Anchor BigInt Pre-Flight 实时试算与附件筹码 */
.preflight-pill {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 5px;
  padding: 5px 9px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 11.5px;
  color: var(--dsw-alias-label-primary);
}
.preflight-pill strong { font-weight: 600; }
.preflight-pill .bad { color: var(--dsw-alias-state-error-primary); }
.preflight-pill .warn { color: var(--dsw-alias-state-warn-primary); }
.preflight-pill .good { color: var(--dsw-alias-state-success-primary); }
.attach-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.attach-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 11.5px;
  color: var(--dsw-alias-label-primary);
}
.attach-chip button {
  border: 0;
  background: transparent;
  padding: 0 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1;
}

/* 会话内交互式拍板卡片 (ask_user_question) */
.ask-card {
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 42%, transparent);
  background: var(--dsw-alias-state-warn-soft);
  padding: 12px 14px;
  display: grid;
  gap: 9px;
}
.ask-card-head {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.ask-opt-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.ask-opt {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  text-align: left;
  transition: border-color 0.14s ease, background 0.14s ease;
}
.ask-opt:hover {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-brand-soft);
}
.ask-opt strong { font-size: 12.5px; color: var(--dsw-alias-label-primary); }
.ask-opt span { font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.4; }

/* 12-20 新旧账本对比 Delta 条 */
.delta-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  padding: 8px;
  border-radius: 9px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent);
  background: var(--dsw-alias-brand-soft);
}
.delta-cell {
  display: grid;
  gap: 2px;
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--dsw-alias-bg-overlay);
}
.delta-label { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.delta-vals { font-size: 11.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.delta-vals strong { color: var(--dsw-alias-label-primary); }
.delta-badge { font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }
.delta-badge.success { color: var(--dsw-alias-state-success-primary); }
.delta-badge.warn { color: var(--dsw-alias-state-warn-primary); }
.delta-badge.danger { color: var(--dsw-alias-state-error-primary); }

/* 右栏本单账本 4 格实时指标与决策要点 */
.ledger-kv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.ledger-kv-cell {
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-overlay);
}
.ledger-kv-label { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.ledger-kv-val { font-size: 13px; font-weight: 600; margin-top: 2px; font-variant-numeric: tabular-nums; }
.ledger-kv-val.danger { color: var(--dsw-alias-state-error-primary); }
.ledger-kv-val.warn { color: var(--dsw-alias-state-warn-primary); }
.ledger-kv-val.success { color: var(--dsw-alias-state-success-primary); }
.decision-memo-box {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent);
  background: var(--dsw-alias-state-success-soft);
  font-size: 12px;
  color: var(--dsw-alias-label-primary);
  display: grid;
  gap: 2px;
}
.decision-memo-box strong { color: var(--dsw-alias-state-success-primary); font-size: 11px; }

/* 本周三问页轻量活跃条 */
.brief-activity-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.brief-activity-bar strong { color: var(--dsw-alias-label-primary); }

/* 居中主输入卡 */
.composer-card {
  border-radius: 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--shadow-card);
  padding: 12px 14px 10px;
  display: grid;
  gap: 8px;
}
.composer-card:focus-within { border-color: var(--dsw-alias-brand-primary); }
.detected-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 5px 8px;
  border-radius: 8px;
  background: var(--dsw-alias-brand-soft);
  font-size: 12px;
  color: var(--dsw-alias-brand-primary);
}
.detected-row button {
  border: 0;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  margin-left: auto;
}
.composer-textarea {
  width: 100%;
  min-height: 76px;
  border: 0;
  outline: none;
  resize: vertical;
  background: transparent;
  font-size: 14.5px;
  line-height: 1.55;
  color: var(--dsw-alias-label-primary);
}
.composer-textarea::placeholder { color: var(--dsw-alias-label-secondary); }
.composer-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 6px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.composer-tools-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.anchor-select {
  max-width: 240px;
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12px;
  color: var(--dsw-alias-label-primary);
}
.composer-hint-btn {
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px dashed var(--dsw-alias-border-l2);
  background: transparent;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}
.composer-hint-btn:hover { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }

/* 3 枚活急事筹码 */
.starter-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.starter-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 11px 12px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  text-align: left;
  min-width: 0;
}
.starter-card:hover {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-overlay);
}
.starter-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.starter-title { font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-primary); line-height: 1.4; }
.starter-sub { font-size: 11px; color: var(--dsw-alias-label-secondary); }

.composer-dock-note {
  text-align: center;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}

/* 现状痛点穿帮 Hero */
.legacy-hero {
  max-width: 720px;
  margin: 4vh auto 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}
.legacy-whale { font-size: 32px; opacity: 0.7; }
.legacy-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
.legacy-chip {
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 12.5px;
  color: var(--dsw-alias-label-primary);
}
.legacy-chip.bad { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); background: var(--dsw-alias-state-error-soft); }
.diag-list {
  width: 100%;
  margin-top: 8px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px dashed var(--dsw-alias-state-error-primary);
  background: var(--dsw-alias-state-error-soft);
  font-size: 12px;
  display: grid;
  gap: 6px;
}
.diag-list strong { color: var(--dsw-alias-state-error-primary); }

/* 会话消息流 */
.chat-wrap {
  max-width: 820px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-bottom: 12px;
}
.msg-user {
  align-self: flex-end;
  max-width: 82%;
  padding: 10px 14px;
  border-radius: 14px 14px 4px 14px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-size: 13.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  display: grid;
  gap: 6px;
}
.msg-attach-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.msg-attach-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--dsw-alias-bg-overlay);
  border: 1px solid var(--dsw-alias-border-l2);
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}
.msg-assistant {
  display: grid;
  gap: 10px;
  max-width: 100%;
}
.msg-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}
.msg-body {
  font-size: 14px;
  line-height: 1.65;
  white-space: pre-wrap;
  color: var(--dsw-alias-label-primary);
}
.msg-note {
  padding: 7px 11px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-state-warn-primary);
  background: var(--dsw-alias-state-warn-soft);
  font-size: 12px;
  color: var(--dsw-alias-state-warn-primary);
}

/* tool.call.toolview 账本卡 */
.tv-card {
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  padding: 12px 14px;
  display: grid;
  gap: 9px;
}
.tv-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12.5px;
}
.tv-headline { font-size: 13.5px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.tv-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.tv-cell {
  padding: 7px 9px;
  border-radius: 8px;
  background: var(--dsw-alias-bg-overlay);
  border: 1px solid var(--dsw-alias-border-l1);
}
.tv-cell-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.tv-cell-val { font-size: 13.5px; font-weight: 600; margin-top: 2px; }
.tv-cell-val.danger { color: var(--dsw-alias-state-error-primary); }
.tv-cell-val.warn { color: var(--dsw-alias-state-warn-primary); }
.tv-cell-val.success { color: var(--dsw-alias-state-success-primary); }
.ev-row { display: flex; flex-wrap: wrap; gap: 6px; }
.ev-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}
.ev-chip:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }

/* 底部会话输入区 & 漂移横条 */
.chat-dock {
  flex: 0 0 auto;
  padding: 10px clamp(16px, 4vw, 40px) 14px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}
.chat-dock-inner { max-width: 820px; margin: 0 auto; display: grid; gap: 8px; }
.drift-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent);
  background: var(--dsw-alias-state-warn-soft);
  font-size: 12px;
  color: var(--dsw-alias-label-primary);
}
.drift-banner strong { color: var(--dsw-alias-state-warn-primary); }
.drift-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

/* 本周三问首页（精简交互态） */
.brief-wrap { max-width: 920px; margin: 0 auto; display: grid; gap: 18px; padding-bottom: 18px; }
.brief-hero h1 { margin: 0; font-size: 24px; letter-spacing: -0.02em; }
.brief-hero p { margin: 4px 0 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.brief-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.brief-card {
  padding: 14px 15px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.brief-card.highlight { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px var(--dsw-alias-brand-soft); }
.brief-num { font-size: 24px; font-weight: 700; letter-spacing: -0.025em; }
.brief-num.danger { color: var(--dsw-alias-state-error-primary); }
.brief-card-title { font-size: 13px; font-weight: 600; }
.brief-card-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.brief-card-foot { margin-top: auto; padding-top: 6px; display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.matter-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  font-size: 11px;
  color: var(--dsw-alias-brand-primary);
  font-weight: 600;
}
.matter-badge:hover { background: var(--dsw-alias-brand-soft); }
.quick-ask-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--shadow-card);
}
.quick-ask-bar input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font-size: 13px;
}

/* 右侧停靠工作台 */
.right-pane {
  flex: 0 0 380px;
  width: 380px;
  max-width: 44vw;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.rp-head {
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}
.rp-tabs { display: flex; gap: 4px; }
.rp-tab {
  border: 0;
  background: transparent;
  padding: 4px 9px;
  border-radius: 7px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.rp-tab.active { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-weight: 600; }
.rp-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 14px; display: grid; align-content: start; gap: 12px; }
.orig-pre {
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-overlay);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.orig-pre mark {
  background: var(--dsw-alias-state-warn-soft);
  color: var(--dsw-alias-label-primary);
  padding: 1px 2px;
  border-radius: 3px;
}
.orig-table-wrap { overflow-x: auto; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-overlay); }
.orig-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.orig-table th, .orig-table td { padding: 6px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); text-align: left; }
.orig-table th { color: var(--dsw-alias-label-secondary); width: 42%; font-weight: 500; background: var(--dsw-alias-bg-layer-1); }

/* 模态浮层（对象级智能路由） */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.36);
  display: grid;
  place-items: center;
  z-index: 80;
  padding: 16px;
}
.modal-card {
  width: min(440px, 100%);
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--shadow-pop);
  padding: 18px;
  display: grid;
  gap: 12px;
}
.modal-card h3 { margin: 0; font-size: 15.5px; }
.modal-card p { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.modal-option {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  text-align: left;
}
.modal-option:hover { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-soft); }
.modal-option.primary { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-soft); }
.modal-option strong { font-size: 13px; color: var(--dsw-alias-label-primary); }
.modal-option span { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }

/* 空态冷启动 */
.empty-box {
  max-width: 560px;
  margin: 6vh auto 0;
  padding: 28px;
  border-radius: 16px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  display: grid;
  gap: 12px;
  text-align: center;
}
.empty-box h2 { margin: 0; font-size: 20px; }
.empty-box p { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); line-height: 1.6; }
.empty-steps { text-align: left; margin: 4px 0 0; padding-left: 18px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); display: grid; gap: 6px; }

/* Toast */
.toast {
  position: fixed;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  z-index: 90;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  border-radius: 999px;
  background: var(--review-bg);
  color: var(--review-ink);
  font-size: 12.5px;
  box-shadow: var(--shadow-pop);
  white-space: nowrap;
}
.toast button {
  border: 0;
  background: transparent;
  color: #93c5fd;
  font-weight: 600;
  font-size: 12px;
}

/* DSH Slot 透视标签 */
[data-slot-tag] { position: relative; }
html[data-slot-xray="1"] [data-slot-tag] {
  outline: 1.5px dashed #3b82f6 !important;
  outline-offset: 1px;
}
html[data-slot-xray="1"] [data-slot-tag]::after {
  content: attr(data-slot-tag);
  position: absolute;
  top: -15px;
  left: 0;
  z-index: 35;
  padding: 0 5px;
  border-radius: 4px;
  background: #1d4ed8;
  color: #fff;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5px;
  font-weight: 600;
  line-height: 14px;
  white-space: nowrap;
  pointer-events: none;
}
html[data-slot-xray="1"] [data-slot-align="right"]::after {
  left: auto;
  right: 0;
}
html[data-slot-xray="1"] [data-slot-align="inside-right"]::after {
  top: 2px;
  left: auto;
  right: 4px;
}
html[data-slot-xray="1"] .sb-list { overflow: visible; }
html[data-slot-xray="1"] .sidebar { overflow: visible; }
html[data-slot-xray="1"] .composer-dock-note { margin-top: 12px; padding: 3px 8px; }
html[data-slot-xray="1"] .pulse-strip { margin-top: 12px; }
html[data-slot-xray="1"] .launcher-title-row { margin-top: 8px; }
html[data-slot-xray="1"] .sb-group-head { margin-top: 18px; }
html[data-slot-xray="1"] [data-slot-tag="sidebar.session.row.leading"] { margin-top: 16px; }

.mobile-backdrop { display: none; }

@media (max-width: 1080px) {
  .starter-grid, .brief-cards { grid-template-columns: minmax(0, 1fr); }
  .tv-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .right-pane {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 35;
    width: min(380px, 94vw);
    max-width: 100%;
    box-shadow: var(--shadow-pop);
  }
}

@media (max-width: 760px) {
  .mobile-menu-btn { display: grid; }
  .sidebar {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    z-index: 50;
    width: 284px;
    flex: none;
    transform: translateX(-100%);
    transition: transform 0.18s ease;
    box-shadow: var(--shadow-pop);
  }
  .sidebar.mobile-open { transform: translateX(0); }
  .sidebar.rail { width: 284px; align-items: stretch; }
  .mobile-backdrop.open {
    display: block;
    position: absolute;
    inset: 0;
    background: rgba(15, 23, 42, 0.35);
    z-index: 45;
  }
  .review-bar {
    padding: 0 8px;
    gap: 8px;
    flex-wrap: nowrap;
    overflow-x: auto;
    height: 40px;
    min-height: 40px;
    -webkit-overflow-scrolling: touch;
  }
  .review-group { flex: 0 0 auto; flex-wrap: nowrap; }
  .review-pill, .review-toggle, .review-label { flex: 0 0 auto; }
  .ask-opt-grid { grid-template-columns: minmax(0, 1fr); }
  .delta-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .main-header { padding: 8px 12px; }
  .main-scroll { padding: 16px 12px 24px; }
  .chat-dock { padding: 8px 12px 12px; }
  .launcher-title { font-size: 21px; }
  .pulse-strip { border-radius: 14px; padding: 7px 12px; }
  .msg-user { max-width: 94%; }
  .tv-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .right-pane { width: 100%; border-left: 0; }
}
`
