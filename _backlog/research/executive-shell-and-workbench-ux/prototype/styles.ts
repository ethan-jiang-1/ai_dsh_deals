/**
 * V4「四区协同老板指挥舱」暗/浅双主题 CSS（令牌对齐 DSH 0.3.0-rc.4 --dsw-alias-*）。
 * 默认暗色呼应 2026-12-20 实机截图，支持一键切换浅色、56px 窄轨、现状痛点红绿框对照与 Slot 透视。
 */
export const PROTO_CSS = `
:root, html[data-theme="dark"] {
  --dsw-alias-bg-base: #1b1c1f;
  --dsw-alias-bg-layer-1: #222327;
  --dsw-alias-bg-layer-2: #292a2f;
  --dsw-alias-bg-overlay: #24252a;
  --dsw-specific-sidebar-fill: #151619;
  --dsw-alias-label-primary: #eceef2;
  --dsw-alias-label-secondary: #a1a6b3;
  --dsw-alias-label-tertiary: #737885;
  --dsw-alias-border-l1: rgba(255, 255, 255, 0.08);
  --dsw-alias-border-l2: rgba(255, 255, 255, 0.13);
  --dsw-alias-border-l3: rgba(255, 255, 255, 0.19);
  --dsw-alias-interactive-bg-hover: rgba(255, 255, 255, 0.07);
  --dsw-alias-interactive-bg-active: rgba(255, 255, 255, 0.12);
  --dsw-alias-state-business-primary: #5b8cff;
  --dsw-alias-state-error-primary: #f06a65;
  --dsw-alias-state-warn-primary: #f5b449;
  --dsw-alias-state-success-primary: #3ecf8e;
  --dsw-alias-bg-mask-1: rgba(0, 0, 0, 0.52);
  --shadow-pop: 0 14px 36px rgba(0, 0, 0, 0.48), 0 0 0 1px rgba(255, 255, 255, 0.08);
  --shadow-card: 0 1px 0 rgba(255, 255, 255, 0.04) inset;
  --badge-danger-bg: rgba(240, 106, 101, 0.14);
  --badge-warn-bg: rgba(245, 180, 73, 0.14);
  --badge-info-bg: rgba(91, 140, 255, 0.14);
  --badge-success-bg: rgba(62, 207, 142, 0.14);
  --highlight-bg: rgba(245, 180, 73, 0.28);
  --review-bg: #111214;
  --hero-glow: radial-gradient(620px 260px at 50% 18%, rgba(91, 140, 255, 0.07), transparent 72%);
  color-scheme: dark;
}

html[data-theme="light"] {
  --dsw-alias-bg-base: #fbfcfd;
  --dsw-alias-bg-layer-1: #ffffff;
  --dsw-alias-bg-layer-2: #f4f6f9;
  --dsw-alias-bg-overlay: #ffffff;
  --dsw-specific-sidebar-fill: #f1f3f6;
  --dsw-alias-label-primary: #17191f;
  --dsw-alias-label-secondary: #586070;
  --dsw-alias-label-tertiary: #848c9d;
  --dsw-alias-border-l1: rgba(20, 25, 40, 0.08);
  --dsw-alias-border-l2: rgba(20, 25, 40, 0.13);
  --dsw-alias-border-l3: rgba(20, 25, 40, 0.20);
  --dsw-alias-interactive-bg-hover: rgba(20, 25, 40, 0.055);
  --dsw-alias-interactive-bg-active: rgba(20, 25, 40, 0.09);
  --dsw-alias-state-business-primary: #3064e3;
  --dsw-alias-state-error-primary: #c93b37;
  --dsw-alias-state-warn-primary: #b96e08;
  --dsw-alias-state-success-primary: #148554;
  --dsw-alias-bg-mask-1: rgba(15, 23, 42, 0.28);
  --shadow-pop: 0 14px 36px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(20, 25, 40, 0.08);
  --shadow-card: 0 1px 2px rgba(15, 23, 42, 0.04);
  --badge-danger-bg: rgba(201, 59, 55, 0.10);
  --badge-warn-bg: rgba(185, 110, 8, 0.11);
  --badge-info-bg: rgba(48, 100, 227, 0.10);
  --badge-success-bg: rgba(20, 133, 84, 0.10);
  --highlight-bg: rgba(245, 180, 73, 0.34);
  --review-bg: #e7ebf0;
  --hero-glow: radial-gradient(620px 260px at 50% 18%, rgba(48, 100, 227, 0.055), transparent 72%);
  color-scheme: light;
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0; height: 100%; width: 100%; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  font-size: 14px; line-height: 1.5;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  -webkit-font-smoothing: antialiased;
}
button, input, textarea, select { font: inherit; color: inherit; }
button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
svg { flex: 0 0 auto; max-width: 48px; max-height: 48px; }
.tnum { font-variant-numeric: tabular-nums; }
.muted { color: var(--dsw-alias-label-secondary); }
.dim { color: var(--dsw-alias-label-tertiary); }
.danger { color: var(--dsw-alias-state-error-primary); }
.warn { color: var(--dsw-alias-state-warn-primary); }
.success { color: var(--dsw-alias-state-success-primary); }
.brand { color: var(--dsw-alias-state-business-primary); }

#root, .app-shell {
  height: 100%; width: 100%;
  display: flex; flex-direction: column; overflow: hidden;
}

/* ── 顶部单行评审控制条（严格 <= 44px，移动端单行横滑） ── */
.review-bar {
  flex: 0 0 auto;
  height: 40px;
  display: flex; align-items: center; gap: 8px;
  padding: 0 12px;
  background: var(--review-bg);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  overflow-x: auto; overflow-y: hidden;
  white-space: nowrap;
  scrollbar-width: none;
  font-size: 11.5px;
}
.review-bar::-webkit-scrollbar { display: none; }
.rb-tag {
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
  letter-spacing: 0.02em;
  flex: 0 0 auto;
  padding-right: 4px;
}
.rb-sep { width: 1px; height: 16px; background: var(--dsw-alias-border-l2); flex: 0 0 auto; }
.rb-group { display: inline-flex; align-items: center; gap: 2px; background: var(--dsw-alias-bg-layer-1); padding: 2px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); flex: 0 0 auto; }
.rb-btn {
  border: 0; background: transparent; color: var(--dsw-alias-label-secondary);
  padding: 3px 8px; border-radius: 5px; cursor: pointer; font-size: 11.5px; line-height: 1.3;
  white-space: nowrap; flex: 0 0 auto;
}
.rb-btn:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.rb-btn.active {
  background: var(--dsw-alias-interactive-bg-active);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.rb-chip {
  border: 1px solid var(--dsw-alias-border-l2);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  padding: 3px 8px; border-radius: 6px; cursor: pointer; font-size: 11px;
  white-space: nowrap; flex: 0 0 auto;
}
.rb-chip:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.rb-chip.active {
  border-color: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-state-business-primary);
  background: var(--badge-info-bg);
  font-weight: 600;
}

/* ── 三栏主骨架 ── */
.workspace-frame {
  flex: 1 1 auto; min-height: 0; width: 100%;
  display: flex; overflow: hidden; position: relative;
}

/* ── 左栏 Sidebar ── */
.sidebar {
  flex: 0 0 248px; width: 248px;
  display: flex; flex-direction: column;
  background: var(--dsw-specific-sidebar-fill);
  border-right: 1px solid var(--dsw-alias-border-l1);
  padding: 10px 8px 8px;
  min-height: 0; overflow: hidden;
  transition: width 160ms ease, flex-basis 160ms ease;
  position: relative;
}
.sidebar.rail {
  flex: 0 0 56px; width: 56px;
  padding: 12px 8px 8px;
  align-items: center;
}
.sb-top {
  display: flex; align-items: center; justify-content: space-between;
  height: 36px; padding: 0 6px; margin-bottom: 10px; flex: 0 0 auto;
}
.sidebar.rail .sb-top { justify-content: center; padding: 0; width: 100%; }
.sb-brand {
  display: inline-flex; align-items: center; gap: 7px;
  font-weight: 600; font-size: 16px; letter-spacing: 0.01em;
  border: 0; background: transparent; cursor: pointer; padding: 0;
  color: var(--dsw-alias-label-primary);
}
.sb-icon-btn {
  width: 28px; height: 28px; border-radius: 7px;
  display: inline-flex; align-items: center; justify-content: center;
  border: 0; background: transparent; cursor: pointer;
  color: var(--dsw-alias-label-secondary);
}
.sb-icon-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.sidebar.rail .sb-icon-btn { width: 36px; height: 36px; border-radius: 10px; }

/* 绿框 1：左上意图速启舱（分体主操作） */
.sb-cta-wrap { position: relative; margin: 0 2px 10px; flex: 0 0 auto; }
.sidebar.rail .sb-cta-wrap { width: 100%; margin: 0 0 10px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.split-cta {
  display: flex; align-items: stretch; height: 38px; width: 100%;
  border-radius: 11px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  overflow: hidden;
  box-shadow: var(--shadow-card);
}
.split-cta-main {
  flex: 1 1 auto; min-width: 0;
  border: 0; background: transparent; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 7px;
  padding: 0 10px; font-weight: 500; font-size: 13.5px;
  color: var(--dsw-alias-label-primary);
}
.split-cta-main:hover { background: var(--dsw-alias-interactive-bg-hover); }
.split-cta-main .kbd-hint {
  font-size: 11px; color: var(--dsw-alias-label-tertiary);
  margin-left: auto; opacity: 0; transition: opacity 120ms ease;
}
.split-cta-main:hover .kbd-hint, .split-cta-main:focus-visible .kbd-hint { opacity: 1; }
.split-cta-div { width: 1px; background: var(--dsw-alias-border-l1); flex: 0 0 auto; }
.split-cta-bolt {
  flex: 0 0 38px; border: 0; background: transparent; cursor: pointer;
  display: flex; align-items: center; justify-content: center; position: relative;
  color: var(--dsw-alias-state-warn-primary);
}
.split-cta-bolt:hover, .split-cta-bolt[aria-expanded="true"] {
  background: var(--badge-warn-bg);
}
.bolt-dot {
  position: absolute; top: 7px; right: 7px;
  width: 6px; height: 6px; border-radius: 999px;
  background: var(--dsw-alias-state-business-primary);
  box-shadow: 0 0 0 2px var(--dsw-alias-bg-layer-2);
}
.rail-cta-btn {
  width: 36px; height: 36px; border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; position: relative;
  color: var(--dsw-alias-label-primary);
}
.rail-cta-btn.bolt { color: var(--dsw-alias-state-warn-primary); }
.rail-cta-btn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.rail-cta-btn .bolt-dot { top: 6px; right: 6px; box-shadow: 0 0 0 2px var(--dsw-specific-sidebar-fill); }

/* 现状对照模式：原生平庸按钮 */
.legacy-new-session {
  width: 100%; height: 38px; border-radius: 11px;
  border: 1px solid var(--dsw-alias-border-l3);
  background: var(--dsw-alias-bg-layer-2);
  display: flex; align-items: center; justify-content: center; gap: 6px;
  cursor: pointer; font-weight: 500;
}

/* 导航入口 */
.sb-nav { display: flex; flex-direction: column; gap: 2px; margin-bottom: 10px; flex: 0 0 auto; width: 100%; }
.sb-nav-row {
  display: flex; align-items: center; gap: 8px;
  width: 100%; min-height: 32px; padding: 5px 10px;
  border: 0; border-radius: 9px; background: transparent; cursor: pointer;
  color: var(--dsw-alias-label-primary); text-align: left; font-size: 13.5px;
}
.sb-nav-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.sb-nav-row.active { background: var(--dsw-alias-interactive-bg-active); font-weight: 500; }
.sidebar.rail .sb-nav-row { width: 36px; height: 36px; justify-content: center; padding: 0; margin: 0 auto; position: relative; }
.sb-nav-badge {
  margin-left: auto; min-width: 17px; height: 17px; padding: 0 5px;
  border-radius: 999px; background: var(--dsw-alias-state-error-primary); color: #fff;
  font-size: 10px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center;
}
.sidebar.rail .sb-nav-badge {
  position: absolute; top: 4px; right: 4px; min-width: 7px; height: 7px; padding: 0; font-size: 0;
}

/* 事项会话列表 */
.sb-section-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 6px 10px 4px; font-size: 11.5px; color: var(--dsw-alias-label-tertiary);
  flex: 0 0 auto;
}
.sb-search {
  margin: 0 2px 6px; padding: 5px 9px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  font-size: 12px; width: calc(100% - 4px); flex: 0 0 auto;
}
.sb-list {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  display: flex; flex-direction: column; gap: 2px;
  padding-right: 2px; width: 100%;
}
.sb-list::-webkit-scrollbar { width: 4px; }
.sb-list::-webkit-scrollbar-thumb { background: var(--dsw-alias-border-l2); border-radius: 4px; }
.sb-session-row {
  display: flex; align-items: center; gap: 7px;
  width: 100%; padding: 7px 9px; border-radius: 9px;
  border: 0; background: transparent; cursor: pointer; text-align: left;
  color: var(--dsw-alias-label-secondary); position: relative;
}
.sb-session-row:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.sb-session-row.active { background: var(--dsw-alias-interactive-bg-active); color: var(--dsw-alias-label-primary); }
.matter-glyph {
  flex: 0 0 18px; width: 18px; height: 18px; border-radius: 5px;
  background: var(--dsw-alias-bg-layer-2);
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 10px; font-weight: 700;
}
.matter-glyph.quote { color: var(--dsw-alias-state-error-primary); background: var(--badge-danger-bg); }
.matter-glyph.deal { color: var(--dsw-alias-state-warn-primary); background: var(--badge-warn-bg); }
.matter-glyph.overview { color: var(--dsw-alias-state-business-primary); background: var(--badge-info-bg); }
.sb-session-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; }
.sb-mini-badge {
  flex: 0 0 auto; font-size: 9.5px; font-weight: 600; padding: 1px 5px; border-radius: 999px; white-space: nowrap;
}
.sb-mini-badge.danger { background: var(--badge-danger-bg); color: var(--dsw-alias-state-error-primary); }
.sb-mini-badge.warn { background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); }
.sb-legacy-ws { padding: 4px 10px; font-size: 12.5px; color: var(--dsw-alias-label-tertiary); display: flex; align-items: center; gap: 6px; }

/* ── 绿框 2：左下账本护盾与状态舱 ── */
.sb-foot {
  flex: 0 0 auto; display: flex; flex-direction: column; gap: 6px;
  padding-top: 8px; margin-top: 4px; width: 100%;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.sidebar.rail .sb-foot { align-items: center; }
.ledger-dock-wrap {
  position: relative; display: flex; align-items: stretch; width: 100%;
}
.ledger-dock-btn {
  width: 100%; padding: 8px 10px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  display: flex; flex-direction: column; gap: 2px; text-align: left;
  cursor: pointer; position: relative;
  transition: background 120ms ease, border-color 120ms ease;
}
.ledger-dock-btn:hover, .ledger-dock-btn[aria-expanded="true"] {
  background: var(--dsw-alias-bg-layer-2);
  border-color: var(--dsw-alias-border-l2);
}
.ledger-quick-refresh {
  position: absolute; right: 6px; bottom: 5px;
  width: 22px; height: 22px; border-radius: 6px;
  border: 0; background: transparent; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center;
  color: var(--dsw-alias-label-tertiary);
  opacity: 0; transition: opacity 120ms ease, background 120ms ease;
}
.ledger-dock-wrap:hover .ledger-quick-refresh,
.ledger-dock-wrap:focus-within .ledger-quick-refresh { opacity: 1; }
.ledger-quick-refresh:hover { background: var(--dsw-alias-interactive-bg-active); color: var(--dsw-alias-label-primary); }
.ledger-dock-row1 { display: flex; align-items: center; gap: 6px; width: 100%; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.ledger-dock-row2 { font-size: 11px; color: var(--dsw-alias-label-secondary); padding-left: 13px; padding-right: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.status-dot { width: 7px; height: 7px; border-radius: 999px; flex: 0 0 7px; }
.status-dot.demo { background: var(--dsw-alias-state-business-primary); }
.status-dot.live { background: var(--dsw-alias-state-success-primary); }
.status-dot.lag { background: var(--dsw-alias-state-warn-primary); box-shadow: 0 0 0 3px var(--badge-warn-bg); }
.status-dot.empty { background: var(--dsw-alias-label-tertiary); }
.ro-pill {
  margin-left: auto; display: inline-flex; align-items: center; gap: 3px;
  padding: 1px 6px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  font-size: 10px; font-weight: 500; color: var(--dsw-alias-label-secondary);
}
.rail-ledger-btn {
  width: 36px; height: 36px; border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; position: relative; color: var(--dsw-alias-label-secondary);
}
.rail-ledger-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.rail-ledger-btn .dot-corner {
  position: absolute; top: 6px; right: 6px; width: 6px; height: 6px; border-radius: 999px;
  box-shadow: 0 0 0 2px var(--dsw-specific-sidebar-fill);
}
.sb-account-btn {
  width: 100%; height: 34px; padding: 0 10px; border-radius: 9px;
  border: 0; background: transparent; cursor: pointer;
  display: flex; align-items: center; gap: 8px; font-size: 13px;
  color: var(--dsw-alias-label-secondary);
}
.sb-account-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.sidebar.rail .sb-account-btn { width: 36px; height: 36px; justify-content: center; padding: 0; }

/* ── 中央主画布 ── */
.main-col {
  flex: 1 1 auto; min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  background: var(--dsw-alias-bg-base);
  position: relative; overflow: hidden;
}
.main-col.hero-mode { background-image: var(--hero-glow); }
.main-header {
  flex: 0 0 46px; height: 46px;
  display: flex; align-items: center; gap: 8px;
  padding: 0 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.main-header.minimal { border-bottom-color: transparent; }
.mh-title { font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mh-spacer { flex: 1 1 auto; }
.mh-pill {
  display: inline-flex; align-items: center; gap: 5px;
  height: 28px; padding: 0 10px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px; cursor: pointer; white-space: nowrap;
}
.mh-pill:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.mh-pill.active {
  border-color: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-state-business-primary);
  background: var(--badge-info-bg);
}
.mh-pill.anchor { color: var(--dsw-alias-state-business-primary); }

.main-scroll {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  display: flex; flex-direction: column;
  padding: 16px 24px 20px;
}
.main-scroll.centered { justify-content: center; padding: 12px 24px 24px; }

/* ── 中央 V4 三层呼吸 Hero ── */
.hero-stack {
  width: 100%; max-width: 840px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 14px;
}
.hero-head-block { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px; }
.hero-title-row { display: inline-flex; align-items: center; gap: 10px; font-size: 24px; font-weight: 600; letter-spacing: -0.015em; }
.hero-preview-pill {
  font-size: 11px; font-weight: 500; padding: 2px 7px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary);
  vertical-align: middle;
}
.hero-pulse-row {
  display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 8px;
  font-size: 12.5px; color: var(--dsw-alias-label-secondary);
}
.hero-pulse-link {
  border: 0; background: transparent; color: var(--dsw-alias-state-business-primary);
  cursor: pointer; font-weight: 500; padding: 0 2px; font-size: 12.5px;
}
.hero-pulse-link:hover { text-decoration: underline; }
.hero-anchor-btn {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 9px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); font-size: 11.5px; cursor: pointer;
}
.hero-anchor-btn:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }

/* 3 张大数字零截断决策卡（宽容器 3 列；右栏分屏挤压时自动折行，禁止竖排断字） */
.hero-stack { container-type: inline-size; }
.hero-cards {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;
}
@container (max-width: 610px) {
  .hero-cards { grid-template-columns: minmax(0, 1fr); }
}
.hero-card {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 13px; padding: 13px 14px 10px;
  display: flex; flex-direction: column; gap: 5px;
  text-align: left; cursor: pointer; min-width: 0;
  transition: border-color 140ms ease, background 140ms ease, transform 140ms ease;
}
.hero-card:hover {
  background: var(--dsw-alias-bg-layer-2);
  border-color: var(--dsw-alias-border-l3);
  transform: translateY(-1px);
}
.hero-card-foot {
  margin-top: auto; padding-top: 6px;
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  font-size: 11px; color: var(--dsw-alias-label-tertiary);
}
.hero-side-btn {
  border: 0; background: transparent; padding: 2px 6px; border-radius: 6px;
  font-size: 11px; font-weight: 600; color: var(--dsw-alias-state-business-primary);
  cursor: pointer; opacity: 0.78; transition: opacity 120ms ease, background 120ms ease;
}
.hero-card:hover .hero-side-btn, .hero-side-btn:focus-visible { opacity: 1; background: var(--badge-info-bg); }
.hero-card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
.hero-big-num { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; white-space: nowrap; }
.hero-big-num.danger { color: var(--dsw-alias-state-error-primary); }
.hero-big-num.warn { color: var(--dsw-alias-state-warn-primary); }
.hero-big-num.info { color: var(--dsw-alias-state-business-primary); }
.hero-verdict {
  font-size: 10.5px; font-weight: 600; padding: 2px 6px; border-radius: 6px; white-space: nowrap;
}
.hero-verdict.danger { background: var(--badge-danger-bg); color: var(--dsw-alias-state-error-primary); }
.hero-verdict.warn { background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); }
.hero-verdict.info { background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary); }
.hero-card-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); line-height: 1.35; }
.hero-card-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.45; }

/* 空目录冷启动卡 */
.coldstart-banner {
  border: 1px dashed var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 13px; padding: 18px 20px;
  display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
}
.coldstart-banner h3 { margin: 0 0 4px; font-size: 14.5px; }
.coldstart-banner p { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }

/* 粘贴即时预演条 */
.preflight-strip {
  display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
  padding: 8px 12px; border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 30%, transparent);
  background: var(--badge-info-bg);
  font-size: 12px;
}
.preflight-strip.bad {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
  background: var(--badge-danger-bg);
}
.preflight-strip button {
  margin-left: auto; border: 0; background: transparent; color: var(--dsw-alias-label-secondary);
  cursor: pointer; font-size: 11.5px; padding: 0 4px;
}
.preflight-strip button:hover { color: var(--dsw-alias-label-primary); }

/* 输入框卡片 & 原生触发菜单 */
.composer-wrap { position: relative; width: 100%; max-width: 840px; margin: 0 auto; }
.composer-card {
  width: 100%; max-width: 840px; margin: 0 auto;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 18px; padding: 12px 14px 10px;
  display: flex; flex-direction: column; gap: 8px;
  box-shadow: var(--shadow-card);
}
.trigger-menu {
  position: absolute; left: 0; right: 0; bottom: calc(100% + 8px); z-index: 70;
  border-radius: 13px; padding: 6px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--shadow-pop);
  backdrop-filter: blur(12px);
  max-height: 290px; overflow-y: auto;
  display: flex; flex-direction: column; gap: 2px;
}
.trigger-group-head {
  font-size: 10.5px; font-weight: 600; color: var(--dsw-alias-label-tertiary);
  padding: 5px 9px 3px; letter-spacing: 0.02em;
}
.trigger-row {
  width: 100%; border: 0; background: transparent; border-radius: 8px;
  padding: 7px 9px; display: flex; align-items: center; gap: 8px;
  cursor: pointer; text-align: left; color: var(--dsw-alias-label-primary);
}
.trigger-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.trigger-row-title { font-size: 12.5px; font-weight: 600; white-space: nowrap; }
.trigger-row-alias { font-size: 11px; color: var(--dsw-alias-label-tertiary); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.trigger-row-desc { margin-left: auto; font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 220px; }
.composer-card:focus-within { border-color: var(--dsw-alias-border-l3); }
.composer-input {
  width: 100%; min-height: 54px; max-height: 180px; resize: none;
  border: 0; outline: none; background: transparent;
  font-size: 14px; line-height: 1.55; color: var(--dsw-alias-label-primary);
}
.composer-input::placeholder { color: var(--dsw-alias-label-tertiary); }
.composer-toolbar {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
}
.ct-icon-btn {
  width: 30px; height: 30px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); background: transparent;
  display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; color: var(--dsw-alias-label-secondary);
}
.ct-icon-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.perm-lock-pill {
  display: inline-flex; align-items: center; gap: 5px;
  height: 28px; padding: 0 9px; border-radius: 8px;
  background: var(--badge-success-bg);
  color: var(--dsw-alias-state-success-primary);
  font-size: 12px; font-weight: 500;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 26%, transparent);
}
.perm-native-btn {
  display: inline-flex; align-items: center; gap: 5px;
  height: 28px; padding: 0 9px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: transparent; color: var(--dsw-alias-label-secondary);
  font-size: 12px; cursor: pointer;
}
.perm-native-btn.conflict {
  border-color: var(--dsw-alias-state-error-primary);
  background: var(--badge-danger-bg);
  color: var(--dsw-alias-state-error-primary);
  font-weight: 600;
}
.ct-text-btn {
  display: inline-flex; align-items: center; gap: 4px;
  height: 28px; padding: 0 8px; border-radius: 8px;
  border: 0; background: transparent; cursor: pointer;
  color: var(--dsw-alias-label-secondary); font-size: 12px;
}
.ct-text-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.ct-model-btn {
  display: inline-flex; align-items: center; gap: 4px;
  height: 28px; padding: 0 9px; border-radius: 8px;
  border: 1px solid transparent; background: transparent; cursor: pointer;
  color: var(--dsw-alias-label-secondary); font-size: 12px;
}
.ct-model-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.ct-model-btn.missing {
  color: var(--dsw-alias-state-warn-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, transparent);
  background: var(--badge-warn-bg);
}
.send-btn {
  width: 30px; height: 30px; border-radius: 999px; border: 0;
  background: var(--dsw-alias-state-business-primary); color: #fff;
  display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; flex: 0 0 30px;
}
.send-btn:disabled { opacity: 0.35; cursor: not-allowed; background: var(--dsw-alias-label-tertiary); }
.no-model-hint {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 8px 12px; border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent);
  background: var(--badge-warn-bg);
  font-size: 12px; color: var(--dsw-alias-label-primary);
}
.no-model-hint button {
  border: 0; background: var(--dsw-alias-state-warn-primary); color: #111;
  font-weight: 600; font-size: 11.5px; padding: 3px 9px; border-radius: 6px; cursor: pointer;
}

/* 现状对照模式额外层 */
.contrast-bar {
  display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 8px;
  padding: 6px 12px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2);
  font-size: 12px; color: var(--dsw-alias-label-secondary);
}
.contrast-legacy-foot { text-align: center; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); margin-top: 2px; }
.legacy-truncate { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 标注框（仅在现状对照模式复刻用户截图红绿框） */
.mark-green { outline: 2px solid #22c55e; outline-offset: 2px; border-radius: 12px; position: relative; }
.mark-red { outline: 2px solid #ef4444; outline-offset: 2px; border-radius: 12px; position: relative; }
.mark-tag {
  position: absolute; top: -10px; right: 8px; z-index: 5;
  padding: 1px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; color: #fff;
  pointer-events: none;
}
.mark-tag.green { background: #16a34a; }
.mark-tag.red { background: #dc2626; }

/* ── 活跃会话消息流 ── */
.chat-stream { width: 100%; max-width: 780px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; padding-bottom: 16px; }
.msg { display: flex; flex-direction: column; gap: 6px; }
.msg.user { align-items: flex-end; }
.msg-bubble {
  max-width: 84%; padding: 10px 14px; border-radius: 14px;
  font-size: 13.5px; line-height: 1.6; white-space: pre-wrap;
}
.msg.user .msg-bubble { background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.msg.assistant .msg-bubble { background: transparent; padding: 2px 0; max-width: 100%; }
.tool-card {
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 9px;
}
.tc-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12.5px; }
.tc-kv { display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 6px; }
.tc-cell { padding: 7px 9px; border-radius: 8px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); }
.tc-label { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.tc-val { font-size: 13px; font-weight: 600; }
.chip-row { display: flex; flex-wrap: wrap; gap: 6px; }
.ev-chip {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 4px 9px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary); font-size: 11.5px; cursor: pointer;
}
.ev-chip:hover { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }

/* ── 本周三问首页简报 ── */
.brief-wrap { width: 100%; max-width: 820px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; padding-bottom: 24px; }
.brief-q { border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 14px; display: flex; flex-direction: column; gap: 8px; }
.brief-q-num { font-size: 11px; font-weight: 700; color: var(--dsw-alias-state-business-primary); letter-spacing: 0.06em; }
.brief-q-ans { font-size: 24px; font-weight: 600; letter-spacing: -0.02em; margin: 0; }
.coverage-bar { height: 8px; border-radius: 999px; overflow: hidden; display: flex; background: var(--dsw-alias-bg-layer-2); }
.cov-signed { background: var(--dsw-alias-state-success-primary); }
.cov-likely { background: var(--dsw-alias-state-business-primary); }
.cov-gap { background: var(--dsw-alias-state-warn-primary); opacity: 0.5; }
.deal-list { display: flex; flex-direction: column; gap: 8px; }
.deal-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 10px 12px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
}

/* ── 右侧伴读工作台（Executive Companion Dock） ── */
.rightbar {
  flex: 0 0 460px; width: 460px; min-height: 0;
  border-left: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  display: flex; flex-direction: column; overflow: hidden;
}
.rightbar.split { flex: 0 0 680px; width: 680px; }
.rightbar.fullscreen {
  position: fixed; inset: 40px 0 0 0; width: 100vw; flex: none; z-index: 45;
  border-left: 0;
}
.rb-strip {
  flex: 0 0 42px; height: 42px; padding: 0 8px;
  display: flex; align-items: center; gap: 4px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.rb-tabs { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 2px; overflow-x: auto; scrollbar-width: none; }
.rb-tabs::-webkit-scrollbar { display: none; }
.rtab {
  height: 28px; padding: 0 8px; border-radius: 7px; border: 0;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font-size: 11.5px; cursor: pointer; white-space: nowrap; flex: 0 0 auto;
  display: inline-flex; align-items: center; gap: 4px;
}
.rtab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.rtab.active { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-weight: 600; }
.rtab-close {
  margin-left: 2px; width: 15px; height: 15px; border-radius: 4px;
  display: inline-flex; align-items: center; justify-content: center;
  opacity: 0.65;
}
.rtab-close:hover { opacity: 1; background: var(--dsw-alias-interactive-bg-active); }
.rb-body { flex: 1 1 auto; min-height: 0; display: flex; overflow: hidden; }
.rb-pane { flex: 1 1 50%; min-width: 0; min-height: 0; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.rb-pane + .rb-pane { border-left: 1px solid var(--dsw-alias-border-l1); }
.rb-pane-head { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); padding-bottom: 6px; border-bottom: 1px solid var(--dsw-alias-border-l1); }

/* 右栏定制「开始」导览页（零终端！） */
.guide-wrap { margin: auto; width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 10px; padding: 12px 4px; }
.guide-kicker { text-align: center; font-size: 12px; color: var(--dsw-alias-label-secondary); margin-bottom: 4px; }
.guide-card {
  width: 100%; padding: 14px 16px; border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  display: flex; align-items: flex-start; gap: 12px; text-align: left; cursor: pointer;
}
.guide-card:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l3); }
.guide-icon {
  flex: 0 0 36px; width: 36px; height: 36px; border-radius: 10px;
  display: inline-flex; align-items: center; justify-content: center;
}
.guide-icon.blue { background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary); }
.guide-icon.amber { background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); }
.guide-icon.green { background: var(--badge-success-bg); color: var(--dsw-alias-state-success-primary); }
.guide-title { font-size: 13.5px; font-weight: 600; color: var(--dsw-alias-label-primary); margin-bottom: 2px; }
.guide-desc { font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.4; }
.guide-foot { text-align: center; font-size: 11px; color: var(--dsw-alias-label-tertiary); margin-top: 6px; }

/* 报价试算台 */
.sbx-field-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.sbx-field { display: flex; flex-direction: column; gap: 3px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.sbx-field input {
  height: 32px; padding: 0 9px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; font-size: 13px;
}
.ruler-box { padding: 12px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); display: flex; flex-direction: column; gap: 8px; }
.ruler-track { position: relative; height: 10px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); margin: 16px 0 18px; }
.ruler-zone-bad { position: absolute; left: 0; top: 0; bottom: 0; background: var(--badge-danger-bg); border-radius: 999px 0 0 999px; }
.ruler-zone-warn { position: absolute; top: 0; bottom: 0; background: var(--badge-warn-bg); }
.ruler-zone-good { position: absolute; right: 0; top: 0; bottom: 0; background: var(--badge-success-bg); border-radius: 0 999px 999px 0; }
.ruler-tick { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--dsw-alias-label-tertiary); }
.ruler-tick-lbl { position: absolute; top: 14px; font-size: 10px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }
.ruler-tick-lbl.floor { transform: translateX(-100%); padding-right: 3px; }
.ruler-tick-lbl.target { transform: translateX(0); padding-left: 3px; }
.ruler-dot { position: absolute; top: 50%; width: 14px; height: 14px; border-radius: 999px; transform: translate(-50%, -50%); border: 2px solid var(--dsw-alias-bg-base); background: var(--dsw-alias-state-business-primary); }
.ruler-dot.bad { background: var(--dsw-alias-state-error-primary); }
.ruler-dot.good { background: var(--dsw-alias-state-success-primary); }
.ruler-dot-lbl { position: absolute; top: -20px; transform: translateX(-50%); font-size: 10.5px; font-weight: 700; white-space: nowrap; }
.stress-box {
  padding: 9px 11px; border-radius: 9px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);
  background: var(--badge-danger-bg); font-size: 12px; line-height: 1.45;
}
.preset-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
.preset-pill {
  padding: 6px 9px; border-radius: 8px; text-align: left; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-width: 0;
}
.preset-pill:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l3); }
.preset-pill strong { font-size: 11.5px; color: var(--dsw-alias-label-primary); white-space: nowrap; }
.preset-pill span { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }
.cost-bar-wrap {
  padding: 10px 11px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  display: flex; flex-direction: column; gap: 8px;
}
.cost-bar { height: 10px; border-radius: 999px; overflow: hidden; display: flex; gap: 1px; background: var(--dsw-alias-bg-layer-2); }
.cost-seg { height: 100%; min-width: 2px; }
.cost-seg.slate { background: #64748b; }
.cost-seg.blue { background: var(--dsw-alias-state-business-primary); }
.cost-seg.amber { background: var(--dsw-alias-state-warn-primary); }
.cost-seg.violet { background: #8b5cf6; }
.cost-seg.green { background: var(--dsw-alias-state-success-primary); }
.cost-seg.danger { background: var(--dsw-alias-state-error-primary); }
.cost-legend { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 10px; font-size: 11px; }
.cost-leg-item { display: flex; align-items: center; gap: 5px; }
.cost-swatch { width: 7px; height: 7px; border-radius: 2px; flex: 0 0 7px; }
.cost-swatch.slate { background: #64748b; }
.cost-swatch.blue { background: var(--dsw-alias-state-business-primary); }
.cost-swatch.amber { background: var(--dsw-alias-state-warn-primary); }
.cost-swatch.violet { background: #8b5cf6; }
.cost-swatch.green { background: var(--dsw-alias-state-success-primary); }
.cost-swatch.danger { background: var(--dsw-alias-state-error-primary); }
.cost-leg-val { margin-left: auto; font-weight: 600; color: var(--dsw-alias-label-primary); }
.must-list {
  padding: 10px 11px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  display: flex; flex-direction: column; gap: 6px;
}
.must-item { display: flex; align-items: flex-start; gap: 7px; font-size: 11.5px; line-height: 1.45; }
.must-item > span:last-child { min-width: 0; flex: 1 1 auto; }
.must-tag {
  flex: 0 0 auto; font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 5px;
  background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); margin-top: 1px;
}

/* 风险明细（本单台账） */
.risk-list { display: flex; flex-direction: column; gap: 6px; }
.risk-item {
  padding: 8px 10px; border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
  display: flex; flex-direction: column; gap: 4px; font-size: 12px;
}
.risk-item-head { display: flex; align-items: center; gap: 6px; }
.risk-badge { font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 5px; }
.risk-badge.found { background: var(--badge-danger-bg); color: var(--dsw-alias-state-error-primary); }
.risk-badge.unknown { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }

/* 原文高亮 & 原始资料库（CSV 表格 + Markdown 排版） */
.csv-table-wrap {
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); overflow: auto; max-height: 430px;
}
.csv-table { width: 100%; border-collapse: collapse; font-size: 11.5px; font-variant-numeric: tabular-nums; }
.csv-table th {
  position: sticky; top: 0; z-index: 2;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  font-weight: 600; text-align: left; padding: 6px 9px; white-space: nowrap;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
}
.csv-table td {
  padding: 5px 9px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary); white-space: nowrap;
}
.csv-table tbody tr:hover td { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.md-view {
  padding: 12px 14px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-size: 12.5px; line-height: 1.65; max-height: 430px; overflow-y: auto;
  display: flex; flex-direction: column; gap: 6px;
}
.md-view h4 { margin: 4px 0 2px; font-size: 13.5px; color: var(--dsw-alias-label-primary); }
.md-view p { margin: 0; color: var(--dsw-alias-label-secondary); }
.md-view blockquote {
  margin: 2px 0; padding: 4px 10px;
  border-left: 3px solid var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); border-radius: 0 6px 6px 0;
}
.file-row {
  width: 100%; padding: 6px 8px; border-radius: 7px; border: 0;
  background: transparent; cursor: pointer; text-align: left;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 12px; color: var(--dsw-alias-label-secondary);
}
.file-row:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.file-row.active { background: var(--dsw-alias-interactive-bg-active); color: var(--dsw-alias-label-primary); font-weight: 600; }
.pre-view {
  margin: 0; padding: 10px 12px; border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px; line-height: 1.55; white-space: pre-wrap; word-break: break-word;
  overflow-y: auto; max-height: 460px;
}
.pre-view mark { background: var(--highlight-bg); color: var(--dsw-alias-label-primary); border-radius: 3px; padding: 0 2px; }

/* 通用按钮 */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  height: 30px; padding: 0 11px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); font-size: 12px; cursor: pointer; white-space: nowrap;
}
.btn:hover { background: var(--dsw-alias-bg-layer-2); }
.btn.primary {
  border-color: var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-state-business-primary); color: #fff; font-weight: 500;
}
.btn.primary:hover { opacity: 0.92; }

/* ── 固定锚点 Portal 浮层（绕开侧栏 overflow:hidden） ── */
.popover {
  position: fixed; z-index: 90;
  width: min(328px, calc(100vw - 24px));
  border-radius: 13px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--shadow-pop);
  padding: 8px;
  display: flex; flex-direction: column; gap: 4px;
}
.pop-head {
  padding: 6px 8px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  display: flex; flex-direction: column; gap: 2px;
}
.pop-item {
  width: 100%; padding: 8px 9px; border-radius: 9px; border: 0;
  background: transparent; cursor: pointer; text-align: left;
  display: flex; align-items: flex-start; gap: 8px;
  color: var(--dsw-alias-label-primary);
}
.pop-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.pop-item-body { flex: 1 1 auto; min-width: 0; }
.pop-item-title { font-size: 12.5px; font-weight: 600; line-height: 1.3; }
.pop-item-sub { font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.35; }
.pop-kbd {
  flex: 0 0 auto; font-size: 10px; color: var(--dsw-alias-label-tertiary);
  padding: 1px 5px; border-radius: 4px; border: 1px solid var(--dsw-alias-border-l1);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; align-self: center;
}
.passport-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; padding: 4px 2px 2px; }
.passport-cell {
  padding: 7px 9px; border-radius: 8px; text-align: left; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
  display: flex; flex-direction: column; gap: 1px;
}
.passport-cell:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.passport-cell-top { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.passport-cell-top strong { font-size: 12.5px; color: var(--dsw-alias-label-primary); }
.passport-cell-sub { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); }
.pop-kv { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; padding: 4px 2px 6px; }
.pop-kv-cell {
  padding: 6px; border-radius: 8px; background: var(--dsw-alias-bg-base);
  border: 1px solid var(--dsw-alias-border-l1); text-align: center; cursor: pointer;
}
.pop-kv-cell:hover { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-bg-layer-2); }
.ctx-menu {
  position: fixed; z-index: 110; width: 200px;
  border-radius: 11px; padding: 5px;
  background: var(--dsw-alias-bg-overlay); box-shadow: var(--shadow-pop);
  display: flex; flex-direction: column; gap: 1px;
}
.ctx-item {
  width: 100%; border: 0; background: transparent; border-radius: 7px;
  padding: 6px 9px; font-size: 12px; text-align: left; cursor: pointer;
  display: flex; align-items: center; gap: 7px; color: var(--dsw-alias-label-primary);
}
.ctx-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.pop-kv-lbl { font-size: 10px; color: var(--dsw-alias-label-tertiary); }
.pop-kv-val { font-size: 12.5px; font-weight: 700; }
.pop-foot-actions { display: flex; flex-wrap: wrap; gap: 5px; padding: 4px 2px 2px; }
.pop-boundary {
  margin-top: 4px; padding: 8px 10px; border-radius: 9px;
  background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1);
  font-size: 11px; color: var(--dsw-alias-label-secondary); line-height: 1.5;
}

/* ── 原生 Settings 824×800 弹窗 ── */
.modal-backdrop {
  position: fixed; inset: 0; z-index: 120;
  background: var(--dsw-alias-bg-mask-1);
  backdrop-filter: blur(4px);
  display: flex; align-items: center; justify-content: center; padding: 20px;
}
.settings-modal {
  width: min(824px, 100%); height: min(640px, 100%);
  border-radius: 16px; background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--shadow-pop);
  display: grid; grid-template-columns: 200px minmax(0, 1fr);
  overflow: hidden;
}
.sm-nav {
  background: var(--dsw-specific-sidebar-fill);
  border-right: 1px solid var(--dsw-alias-border-l1);
  padding: 16px 10px; display: flex; flex-direction: column; gap: 4px;
}
.sm-nav-title { font-size: 15px; font-weight: 600; padding: 0 10px 10px; }
.sm-nav-btn {
  width: 100%; height: 36px; padding: 0 10px; border-radius: 9px; border: 0;
  background: transparent; cursor: pointer; text-align: left;
  display: flex; align-items: center; gap: 8px;
  font-size: 13px; color: var(--dsw-alias-label-secondary);
}
.sm-nav-btn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.sm-nav-btn.active { background: var(--dsw-alias-interactive-bg-active); color: var(--dsw-alias-label-primary); font-weight: 600; }
.sm-body { padding: 18px 22px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; }
.sm-head { display: flex; align-items: center; justify-content: space-between; }
.sm-head h2 { margin: 0; font-size: 17px; }
.sm-card { padding: 13px 14px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); display: flex; flex-direction: column; gap: 9px; }
.sm-card .pre-view { max-height: 280px; }

/* Toast */
.toast {
  position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); z-index: 150;
  padding: 8px 14px; border-radius: 10px;
  background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-base);
  font-size: 12.5px; font-weight: 500; box-shadow: var(--shadow-pop);
}

/* ── DSH Slot 透视模式 ── */
.xray [data-slot-badge] { position: relative; }
.xray [data-slot-badge]::after {
  content: attr(data-slot-badge);
  position: absolute; top: -8px; left: 4px; z-index: 60;
  padding: 1px 5px; border-radius: 4px;
  background: rgba(91, 140, 255, 0.92); color: #fff;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5px; font-weight: 600; line-height: 1.3;
  pointer-events: none; white-space: nowrap;
}
.xray [data-slot-badge-align="right"]::after { left: auto; right: 0; }
.xray [data-slot-gap]::after { background: rgba(240, 106, 101, 0.92); }
.xray [data-slot-badge] { outline: 1px dashed rgba(91, 140, 255, 0.55); outline-offset: 2px; }
.xray [data-slot-gap] { outline: 1px dashed rgba(240, 106, 101, 0.65); }

/* ── 响应式 ── */
@media (max-width: 1120px) {
  .rightbar { flex: 0 0 380px; width: 380px; }
  .rightbar.split { flex: 0 0 540px; width: 540px; }
}
@media (max-width: 760px) {
  .sidebar { position: fixed; top: 40px; left: 0; bottom: 0; z-index: 40; width: 248px; }
  .sidebar.mobile-hidden { display: none; }
  .hero-cards { grid-template-columns: minmax(0, 1fr); }
  .main-scroll { padding: 12px 12px 16px; }
  .composer-toolbar { flex-wrap: nowrap; gap: 4px; }
  .perm-lock-pill { padding: 0 7px; font-size: 11px; height: 26px; white-space: nowrap; }
  .ct-text-btn { padding: 0 6px; font-size: 11px; white-space: nowrap; }
  .ct-model-btn { padding: 0 6px; font-size: 11px; white-space: nowrap; }
  .ct-icon-btn, .send-btn { width: 28px; height: 28px; flex: 0 0 28px; }
  .rightbar, .rightbar.split { position: fixed; inset: 40px 0 0 0; width: 100vw; flex: none; z-index: 45; border-left: 0; }
  .rb-body { flex-direction: column; }
  .rb-pane + .rb-pane { border-left: 0; border-top: 1px solid var(--dsw-alias-border-l1); }
  .settings-modal { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .sm-nav { flex-direction: row; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); padding: 8px; }
  .sm-nav-title { display: none; }
  .sm-nav-btn { width: auto; white-space: nowrap; }
}
`
