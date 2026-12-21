/**
 * 连接器接入与混合账本原型暗/浅双主题 CSS（令牌对齐 DSH 0.3.0-rc.4 --dsw-alias-* 与 V4 指挥舱）。
 * 默认暗色，支持一键切换浅色与 DSH 能力透视 (X-Ray)。
 */
export const PROTO_CSS = `
:root, html[data-theme="dark"] {
  --dsw-alias-bg-base: #18191d;
  --dsw-alias-bg-layer-1: #202227;
  --dsw-alias-bg-layer-2: #272a31;
  --dsw-alias-bg-overlay: #23252b;
  --dsw-specific-sidebar-fill: #131418;
  --dsw-alias-label-primary: #eef0f4;
  --dsw-alias-label-secondary: #a1a8b5;
  --dsw-alias-label-tertiary: #737a8a;
  --dsw-alias-border-l1: rgba(255, 255, 255, 0.08);
  --dsw-alias-border-l2: rgba(255, 255, 255, 0.13);
  --dsw-alias-border-l3: rgba(255, 255, 255, 0.21);
  --dsw-alias-interactive-bg-hover: rgba(255, 255, 255, 0.07);
  --dsw-alias-interactive-bg-active: rgba(255, 255, 255, 0.12);
  --dsw-alias-state-business-primary: #5b8cff;
  --dsw-alias-state-error-primary: #f06a65;
  --dsw-alias-state-warn-primary: #f5b449;
  --dsw-alias-state-success-primary: #3ecf8e;
  --dsw-alias-bg-mask-1: rgba(0, 0, 0, 0.56);
  --shadow-pop: 0 18px 42px rgba(0, 0, 0, 0.54), 0 0 0 1px rgba(255, 255, 255, 0.08);
  --badge-danger-bg: rgba(240, 106, 101, 0.14);
  --badge-warn-bg: rgba(245, 180, 73, 0.14);
  --badge-info-bg: rgba(91, 140, 255, 0.14);
  --badge-success-bg: rgba(62, 207, 142, 0.14);
  --highlight-bg: rgba(245, 180, 73, 0.30);
  --review-bg: #0f1013;
  --code-bg: #121317;
  --hero-glow: radial-gradient(640px 260px at 50% 10%, rgba(91, 140, 255, 0.09), transparent 72%);
  color-scheme: dark;
}

html[data-theme="light"] {
  --dsw-alias-bg-base: #f7f9fc;
  --dsw-alias-bg-layer-1: #ffffff;
  --dsw-alias-bg-layer-2: #f1f4f8;
  --dsw-alias-bg-overlay: #ffffff;
  --dsw-specific-sidebar-fill: #edf0f5;
  --dsw-alias-label-primary: #14171f;
  --dsw-alias-label-secondary: #535c6e;
  --dsw-alias-label-tertiary: #7f889b;
  --dsw-alias-border-l1: rgba(20, 25, 40, 0.09);
  --dsw-alias-border-l2: rgba(20, 25, 40, 0.14);
  --dsw-alias-border-l3: rgba(20, 25, 40, 0.22);
  --dsw-alias-interactive-bg-hover: rgba(20, 25, 40, 0.055);
  --dsw-alias-interactive-bg-active: rgba(20, 25, 40, 0.095);
  --dsw-alias-state-business-primary: #2d62e0;
  --dsw-alias-state-error-primary: #c93b37;
  --dsw-alias-state-warn-primary: #b96e08;
  --dsw-alias-state-success-primary: #128050;
  --dsw-alias-bg-mask-1: rgba(15, 23, 42, 0.30);
  --shadow-pop: 0 18px 42px rgba(15, 23, 42, 0.16), 0 0 0 1px rgba(20, 25, 40, 0.08);
  --badge-danger-bg: rgba(201, 59, 55, 0.10);
  --badge-warn-bg: rgba(185, 110, 8, 0.11);
  --badge-info-bg: rgba(45, 98, 224, 0.10);
  --badge-success-bg: rgba(18, 128, 80, 0.10);
  --highlight-bg: rgba(245, 180, 73, 0.38);
  --review-bg: #e3e7ee;
  --code-bg: #f1f4f8;
  --hero-glow: radial-gradient(640px 260px at 50% 10%, rgba(45, 98, 224, 0.06), transparent 72%);
  color-scheme: light;
}

*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  font-size: 13.5px; line-height: 1.5;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  -webkit-font-smoothing: antialiased;
}
button, input, textarea, select { font: inherit; color: inherit; }
button { cursor: pointer; }
button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
svg { flex: 0 0 auto; max-width: 48px; max-height: 48px; }
.tnum { font-variant-numeric: tabular-nums; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }

#root, .app-shell {
  height: 100%; width: 100%;
  display: flex; flex-direction: column; overflow: hidden;
}

/* ── 顶部评审条 ── */
.review-bar {
  flex: 0 0 40px;
  display: flex; align-items: center; gap: 8px;
  padding: 0 12px;
  background: var(--review-bg);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  overflow-x: auto; white-space: nowrap; scrollbar-width: none;
  font-size: 11.5px;
}
.review-bar::-webkit-scrollbar { display: none; }
.rb-title { font-weight: 650; color: var(--dsw-alias-label-primary); letter-spacing: 0.01em; flex: 0 0 auto; }
.rb-sub { color: var(--dsw-alias-label-tertiary); flex: 0 0 auto; }
.rb-sep { width: 1px; height: 16px; background: var(--dsw-alias-border-l2); flex: 0 0 auto; }
.rb-group {
  display: inline-flex; align-items: center; gap: 2px;
  background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px; padding: 2px; flex: 0 0 auto;
}
.rb-btn {
  border: 0; background: transparent; color: var(--dsw-alias-label-secondary);
  padding: 3px 8px; border-radius: 5px; font-size: 11.5px; font-weight: 500;
  transition: background 120ms ease, color 120ms ease;
}
.rb-btn:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.rb-btn.active { background: var(--dsw-alias-state-business-primary); color: #fff; }
.rb-spacer { flex: 1 1 auto; }

/* ── 主体三栏布局 ── */
.workbench {
  flex: 1 1 auto; min-height: 0;
  display: flex; overflow: hidden;
  position: relative;
}

/* ── 左侧导航栏（WorkBuddy 一等阵地 + 多源健康护照） ── */
.sidebar {
  flex: 0 0 264px;
  width: 264px;
  background: var(--dsw-specific-sidebar-fill);
  border-right: 1px solid var(--dsw-alias-border-l1);
  display: flex; flex-direction: column; min-height: 0;
  padding: 12px 10px 10px;
  gap: 10px;
}
.sb-brand {
  display: flex; align-items: center; gap: 9px;
  padding: 2px 6px 6px;
}
.sb-logo {
  width: 26px; height: 26px; border-radius: 8px;
  background: linear-gradient(135deg, #3b82f6, #1d4ed8);
  display: flex; align-items: center; justify-content: center;
  color: #fff; font-weight: 700; font-size: 13px; flex: 0 0 auto;
}
.sb-brand-name { font-weight: 650; font-size: 14px; }
.sb-brand-badge {
  margin-left: auto; font-size: 10px; font-weight: 600;
  padding: 1px 6px; border-radius: 999px;
  background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary);
}

.sb-split-cta {
  display: flex; align-items: stretch;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  overflow: hidden;
}
.sb-cta-main {
  flex: 1 1 auto; border: 0; background: transparent;
  padding: 8px 10px; display: flex; align-items: center; gap: 7px;
  font-size: 13px; font-weight: 600;
}
.sb-cta-main:hover { background: var(--dsw-alias-interactive-bg-hover); }
.sb-cta-quick {
  flex: 0 0 34px; border: 0; border-left: 1px solid var(--dsw-alias-border-l1);
  background: transparent; display: flex; align-items: center; justify-content: center;
  color: var(--dsw-alias-state-business-primary);
}
.sb-cta-quick:hover { background: var(--dsw-alias-interactive-bg-hover); }

.sb-nav { display: flex; flex-direction: column; gap: 3px; }
.sb-nav-item {
  border: 1px solid transparent; background: transparent;
  padding: 8px 10px; border-radius: 9px;
  display: flex; align-items: center; gap: 8px;
  flex-wrap: wrap;
  color: var(--dsw-alias-label-secondary); font-weight: 500; text-align: left;
  font-size: 13px; white-space: nowrap;
}
.sb-nav-main-row { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; }
.sb-nav-label { white-space: nowrap; flex: 0 0 auto; }
.sb-nav-item:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.sb-nav-item.active {
  background: var(--dsw-alias-bg-layer-2);
  border-color: var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-primary); font-weight: 600;
}
.sb-nav-count {
  margin-left: auto; font-size: 11px; padding: 1px 7px; border-radius: 999px;
  background: var(--badge-success-bg); color: var(--dsw-alias-state-success-primary);
  font-variant-numeric: tabular-nums; white-space: nowrap; flex: 0 0 auto;
}
.sb-nav-count.warn {
  background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary);
}
.sb-nav-count.muted {
  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-tertiary);
}

.sb-sec-label {
  font-size: 11px; font-weight: 600; letter-spacing: 0.04em;
  color: var(--dsw-alias-label-tertiary); padding: 6px 8px 2px;
}
.sb-list {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  display: flex; flex-direction: column; gap: 2px;
}
.sb-thread {
  border: 0; background: transparent; text-align: left;
  padding: 7px 9px; border-radius: 8px;
  display: flex; flex-direction: column; gap: 2px;
  color: var(--dsw-alias-label-secondary);
}
.sb-thread:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.sb-thread-title { font-size: 12.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-thread-meta { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); display: flex; align-items: center; gap: 6px; }

/* 左下绿框 2：多源健康护照 */
.passport {
  flex: 0 0 auto;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 12px;
  padding: 10px;
  display: flex; flex-direction: column; gap: 7px;
  text-align: left;
  transition: border-color 140ms ease, background 140ms ease;
}
.passport:hover { border-color: var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-2); }
.passport-top { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
.dot { width: 7px; height: 7px; border-radius: 999px; flex: 0 0 auto; background: var(--dsw-alias-label-tertiary); }
.dot.ok { background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 3px var(--badge-success-bg); }
.dot.warn { background: var(--dsw-alias-state-warn-primary); box-shadow: 0 0 0 3px var(--badge-warn-bg); }
.dot.danger { background: var(--dsw-alias-state-error-primary); box-shadow: 0 0 0 3px var(--badge-danger-bg); }
.dot.info { background: var(--dsw-alias-state-business-primary); box-shadow: 0 0 0 3px var(--badge-info-bg); }
.passport-title { font-size: 12px; font-weight: 650; white-space: nowrap; }
.passport-lock {
  margin-left: auto; font-size: 10.5px; font-weight: 600; white-space: nowrap; flex: 0 0 auto;
  color: var(--dsw-alias-state-success-primary);
  background: var(--badge-success-bg);
  padding: 1px 6px; border-radius: 999px;
}
.passport-pills { display: flex; flex-wrap: wrap; gap: 4px; }
.pp-pill {
  font-size: 10.5px; padding: 2px 6px; border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  display: inline-flex; align-items: center; gap: 4px;
}
.pp-pill.warn { color: var(--dsw-alias-state-warn-primary); border-color: rgba(245, 180, 73, 0.35); background: var(--badge-warn-bg); }
.pp-pill.ok { color: var(--dsw-alias-label-primary); }
.passport-foot {
  font-size: 10.5px; color: var(--dsw-alias-label-tertiary);
  display: flex; align-items: center; justify-content: space-between;
}

/* ── 中央舞台 ── */
.center-stage {
  flex: 1 1 auto; min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  background: var(--dsw-alias-bg-base);
  position: relative;
}
.stage-header {
  flex: 0 0 48px;
  display: flex; align-items: center; gap: 10px;
  padding: 0 18px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.stage-header-title { font-size: 14px; font-weight: 650; display: flex; align-items: center; gap: 8px; }
.stage-header-sub { font-size: 11.5px; color: var(--dsw-alias-label-tertiary); }
.stage-header-right { margin-left: auto; display: flex; align-items: center; gap: 8px; }

.lock-pill {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 11.5px; font-weight: 600;
  padding: 3px 9px; border-radius: 999px;
  background: var(--badge-success-bg); color: var(--dsw-alias-state-success-primary);
  border: 1px solid rgba(62, 207, 142, 0.25);
}
.mode-pill {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 11px; font-weight: 600;
  padding: 3px 9px; border-radius: 999px;
  background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary);
  border: 1px solid rgba(91, 140, 255, 0.25);
}
.mode-pill.warn { background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); border-color: rgba(245, 180, 73, 0.30); }

.stage-scroll {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  padding: 20px 24px 28px;
  background-image: var(--hero-glow);
  background-repeat: no-repeat;
}
.stage-inner { max-width: 880px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }

/* ── 指挥舱 Hero 与指标带 ── */
.hero-head { display: flex; flex-direction: column; gap: 6px; }
.hero-title { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
.hero-desc { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13.5px; }

.kpi-strip {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px;
}
.kpi-card {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 12px; padding: 12px 14px;
  display: flex; flex-direction: column; gap: 3px;
}
.kpi-label { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.kpi-val { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.kpi-val.warn { color: var(--dsw-alias-state-warn-primary); }
.kpi-val.ok { color: var(--dsw-alias-state-success-primary); }
.kpi-src { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); display: flex; align-items: center; gap: 4px; }

.brief-grid {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px;
}
.brief-card {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 13px; padding: 14px;
  display: flex; flex-direction: column; gap: 8px;
  transition: border-color 140ms ease, transform 140ms ease;
}
.brief-card:hover { border-color: var(--dsw-alias-border-l2); transform: translateY(-1px); }
.brief-card.warn { border-color: rgba(245, 180, 73, 0.42); }
.brief-card.danger { border-color: rgba(240, 106, 101, 0.30); }
.brief-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.conf-tag {
  font-size: 10.5px; font-weight: 650; padding: 2px 7px; border-radius: 999px;
}
.conf-tag.ok { background: var(--badge-success-bg); color: var(--dsw-alias-state-success-primary); }
.conf-tag.warn { background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); }
.conf-tag.danger { background: var(--badge-danger-bg); color: var(--dsw-alias-state-error-primary); }
.brief-deal { font-size: 11px; color: var(--dsw-alias-label-tertiary); font-weight: 500; }
.brief-title { margin: 0; font-size: 13.5px; font-weight: 650; line-height: 1.4; }
.brief-summary { margin: 0; font-size: 12.2px; color: var(--dsw-alias-label-secondary); line-height: 1.55; flex: 1 1 auto; }
.src-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.src-chip {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 10.5px; padding: 2px 7px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
}
.src-chip-dot { width: 6px; height: 6px; border-radius: 999px; flex: 0 0 auto; }
.brief-actions { display: flex; align-items: center; gap: 6px; padding-top: 2px; flex-wrap: wrap; }

/* ── 按钮体系 ── */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  padding: 6px 11px; border-radius: 8px; font-size: 12px; font-weight: 600;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  transition: background 120ms ease, border-color 120ms ease;
}
.btn:hover { background: var(--dsw-alias-interactive-bg-active); border-color: var(--dsw-alias-border-l3); }
.btn.primary {
  background: var(--dsw-alias-state-business-primary);
  border-color: transparent; color: #fff;
}
.btn.primary:hover { filter: brightness(1.08); }
.btn.warn {
  background: var(--badge-warn-bg);
  border-color: rgba(245, 180, 73, 0.45);
  color: var(--dsw-alias-state-warn-primary);
}
.btn.success {
  background: var(--badge-success-bg);
  border-color: rgba(62, 207, 142, 0.35);
  color: var(--dsw-alias-state-success-primary);
}
.btn.ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.btn.ghost:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.btn.sm { padding: 4px 9px; font-size: 11.5px; border-radius: 7px; }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }

/* ── 追问结果气泡 ── */
.turns-wrap { display: flex; flex-direction: column; gap: 12px; }
.turn-card {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 12px; padding: 13px 15px;
  display: flex; flex-direction: column; gap: 8px;
}
.turn-q { font-weight: 650; font-size: 13px; display: flex; align-items: center; gap: 8px; }
.turn-a { margin: 0; font-size: 12.5px; white-space: pre-line; line-height: 1.6; color: var(--dsw-alias-label-primary); }
.turn-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.turn-missing {
  padding: 7px 10px; border-radius: 8px; font-size: 11.5px;
  background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary);
  border: 1px solid rgba(245, 180, 73, 0.25);
}

/* ── 冷启动双路径引导 ── */
.coldstart-hero {
  max-width: 780px; margin: 28px auto 0;
  display: flex; flex-direction: column; gap: 18px;
}
.coldstart-title { margin: 0; font-size: 24px; font-weight: 700; text-align: center; }
.coldstart-sub { margin: 0; color: var(--dsw-alias-label-secondary); text-align: center; font-size: 13.5px; }
.dual-paths {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px;
}
.path-card {
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 16px; padding: 20px;
  display: flex; flex-direction: column; gap: 12px;
}
.path-card.recommended {
  border-color: rgba(91, 140, 255, 0.50);
  box-shadow: 0 0 0 1px rgba(91, 140, 255, 0.16) inset;
}
.path-badge {
  align-self: flex-start; font-size: 10.5px; font-weight: 650;
  padding: 2px 8px; border-radius: 999px;
  background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary);
}
.path-badge.muted { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.path-card h3 { margin: 0; font-size: 16px; }
.path-card p { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.path-list { margin: 0; padding-left: 16px; font-size: 12px; color: var(--dsw-alias-label-secondary); display: flex; flex-direction: column; gap: 4px; }

/* ── 底部 Composer（WorkBuddy + 连接器开关） ── */
.composer-zone {
  flex: 0 0 auto;
  padding: 10px 24px 14px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  position: relative;
}
.composer-shell {
  max-width: 880px; margin: 0 auto;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 14px;
  padding: 10px 12px 8px;
  display: flex; flex-direction: column; gap: 8px;
  position: relative;
}
.composer-input-row { display: flex; align-items: flex-end; gap: 8px; }
.composer-textarea {
  flex: 1 1 auto; border: 0; background: transparent; resize: none;
  min-height: 28px; max-height: 88px; font-size: 13.5px; line-height: 1.45;
  padding: 3px 2px;
}
.composer-textarea:focus { outline: none; }
.composer-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.plus-btn {
  width: 28px; height: 28px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 16px; font-weight: 600; color: var(--dsw-alias-label-primary);
}
.plus-btn.active { background: var(--dsw-alias-state-business-primary); color: #fff; border-color: transparent; }
.active-src-pill {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 11px; padding: 2px 8px; border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
}
.active-src-pill.warn { background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); border-color: rgba(245, 180, 73, 0.35); }
.composer-right { margin-left: auto; display: flex; align-items: center; gap: 8px; }

/* WorkBuddy 式 + 菜单弹出层 */
.composer-popover {
  position: absolute; bottom: calc(100% + 8px); left: 0;
  width: 340px; max-width: calc(100vw - 32px);
  background: var(--dsw-alias-bg-overlay);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 13px; box-shadow: var(--shadow-pop);
  padding: 12px; z-index: 40;
  display: flex; flex-direction: column; gap: 8px;
}
.pop-head { display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; font-weight: 650; }
.pop-sub { font-size: 11px; color: var(--dsw-alias-label-tertiary); margin: -4px 0 2px; }
.pop-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 6px 8px; border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid transparent;
}
.pop-row:hover { border-color: var(--dsw-alias-border-l2); }
.pop-row-info { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pop-row-name { font-size: 12px; font-weight: 600; }
.pop-row-meta { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); }

/* Switch 开关 */
.switch {
  width: 34px; height: 19px; border-radius: 999px;
  border: 0; padding: 2px;
  background: var(--dsw-alias-border-l3);
  position: relative; flex: 0 0 auto;
  transition: background 140ms ease;
}
.switch::after {
  content: ''; display: block; width: 15px; height: 15px; border-radius: 999px;
  background: #fff; transform: translateX(0); transition: transform 140ms ease;
}
.switch.on { background: var(--dsw-alias-state-success-primary); }
.switch.on::after { transform: translateX(15px); }
.switch:disabled { opacity: 0.4; cursor: not-allowed; }

/* ── 数据连接器全舞台工作面 ── */
.hub-inner { max-width: 1040px; margin: 0 auto; display: flex; flex-direction: column; gap: 22px; }
.hub-section { display: flex; flex-direction: column; gap: 11px; }
.hub-sec-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.hub-sec-title { margin: 0; font-size: 15px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.hub-sec-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); margin: 2px 0 0; }

.official-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 11px;
}
@media (max-width: 1320px) {
  .official-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.conn-card.add-card {
  border-style: dashed; border-color: var(--dsw-alias-border-l2);
  background: transparent; align-items: center; justify-content: center;
  cursor: pointer; transition: border-color 140ms ease, background 140ms ease;
}
.conn-card.add-card:hover { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-bg-layer-1); }
.add-card-icon {
  width: 36px; height: 36px; border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary);
}
.conn-card {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 13px; padding: 14px;
  display: flex; flex-direction: column; gap: 9px;
}
.conn-card.connected { border-color: rgba(62, 207, 142, 0.28); }
.conn-card.expired { border-color: rgba(245, 180, 73, 0.48); }
.conn-card-top { display: flex; align-items: center; gap: 10px; }
.brand-avatar {
  width: 34px; height: 34px; border-radius: 9px;
  display: flex; align-items: center; justify-content: center;
  color: #fff; font-weight: 700; font-size: 13px; flex: 0 0 auto;
}
.conn-title-col { min-width: 0; flex: 1 1 auto; }
.conn-name { font-size: 13.5px; font-weight: 650; display: flex; align-items: center; gap: 6px; }
.conn-pkg { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.track-badge {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: 6px;
}
.track-badge.mcp { background: var(--badge-success-bg); color: var(--dsw-alias-state-success-primary); }
.track-badge.cli { background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); }
.conn-desc { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.conn-note {
  font-size: 10.8px; color: var(--dsw-alias-label-tertiary);
  padding: 5px 8px; border-radius: 7px; background: var(--dsw-alias-bg-layer-2);
}
.conn-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; padding-top: 2px; }
.state-tag { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 600; }
.state-tag.connected { color: var(--dsw-alias-state-success-primary); }
.state-tag.expired { color: var(--dsw-alias-state-warn-primary); }
.state-tag.disconnected, .state-tag.not-installed { color: var(--dsw-alias-label-tertiary); }
.state-tag.connecting { color: var(--dsw-alias-state-business-primary); }

/* ── 自定义 MCP 列表 ── */
.mcp-list { display: flex; flex-direction: column; gap: 9px; }
.mcp-row {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 12px; padding: 13px 15px;
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
}
.mcp-row.selected { border-color: rgba(91, 140, 255, 0.50); background: var(--dsw-alias-bg-layer-2); }
.mcp-main { flex: 1 1 260px; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.mcp-name { font-size: 13.5px; font-weight: 650; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mcp-endpoint { font-size: 11px; color: var(--dsw-alias-label-tertiary); word-break: break-all; }
.mcp-actions { display: flex; align-items: center; gap: 8px; }

/* ── 真 guard-policy.ts 只读防火墙透视台 ── */
.firewall-box {
  border: 1px solid rgba(62, 207, 142, 0.30);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 14px; overflow: hidden;
}
.fw-head {
  padding: 13px 16px;
  background: var(--badge-success-bg);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
}
.fw-title { font-size: 14px; font-weight: 700; color: var(--dsw-alias-label-primary); display: flex; align-items: center; gap: 7px; }
.fw-sub { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.fw-grid {
  display: grid; grid-template-columns: 1.15fr 1fr; gap: 0;
}
.fw-col { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.fw-col + .fw-col { border-left: 1px solid var(--dsw-alias-border-l1); }
.tool-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 7px 10px; border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
}
.tool-row.blocked { border-color: rgba(240, 106, 101, 0.25); opacity: 0.92; }
.tool-name { font-size: 11.5px; font-weight: 600; }
.tool-desc { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); }
.verdict-pill {
  font-size: 10.5px; font-weight: 650; padding: 2px 7px; border-radius: 999px; white-space: nowrap;
}
.verdict-pill.allow { background: var(--badge-success-bg); color: var(--dsw-alias-state-success-primary); }
.verdict-pill.deny { background: var(--badge-danger-bg); color: var(--dsw-alias-state-error-primary); }
.verdict-pill.sim { background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary); }
.verdict-pill.off { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-tertiary); }

.rt-list { display: flex; flex-direction: column; gap: 6px; }
.rt-item {
  border: 1px solid rgba(62, 207, 142, 0.28);
  background: var(--dsw-alias-bg-layer-2);
  border-radius: 8px; padding: 7px 9px;
  display: flex; flex-direction: column; gap: 2px;
}
.rt-item.sim { border-color: rgba(91, 140, 255, 0.34); }
.rt-item-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.6px; font-weight: 650; }
.rt-reason { font-size: 10.6px; line-height: 1.42; color: var(--dsw-alias-label-secondary); }
.code-pre {
  margin: 0; padding: 10px 12px; border-radius: 9px;
  background: var(--code-bg); border: 1px solid var(--dsw-alias-border-l1);
  font-size: 10.8px; line-height: 1.48; overflow-x: auto; max-height: 220px;
  color: var(--dsw-alias-label-primary);
}
.tab-bar { display: flex; gap: 4px; border-bottom: 1px solid var(--dsw-alias-border-l1); padding-bottom: 6px; }

/* ── 右侧多源血缘证据台 ── */
.rightbar {
  flex: 0 0 360px; width: 360px;
  border-left: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  display: flex; flex-direction: column; min-height: 0;
}
.rb-head {
  flex: 0 0 48px; padding: 0 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}
.rb-head-title { font-size: 13px; font-weight: 650; }
.rb-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.prov-card {
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  border-radius: 11px; padding: 11px 12px;
  display: flex; flex-direction: column; gap: 6px; font-size: 11.5px;
}
.prov-kv { display: flex; justify-content: space-between; gap: 8px; }
.prov-k { color: var(--dsw-alias-label-tertiary); flex: 0 0 auto; }
.prov-v { color: var(--dsw-alias-label-primary); text-align: right; word-break: break-word; max-width: 242px; }
.untrusted-banner {
  padding: 7px 10px; border-radius: 8px; font-size: 11px;
  background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary);
  border: 1px solid rgba(245, 180, 73, 0.30);
}
.ev-text {
  padding: 12px; border-radius: 10px;
  background: var(--code-bg); border: 1px solid var(--dsw-alias-border-l1);
  white-space: pre-wrap; font-size: 12px; line-height: 1.65;
}
.ev-hl { background: var(--highlight-bg); border-radius: 4px; padding: 0 3px; font-weight: 600; }

/* ── 弹窗 Modal ── */
.modal-mask {
  position: fixed; inset: 0; z-index: 60;
  background: var(--dsw-alias-bg-mask-1);
  display: flex; align-items: center; justify-content: center;
  padding: 18px;
}
.modal {
  width: 560px; max-width: 100%; max-height: 86vh;
  background: var(--dsw-alias-bg-overlay);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px; box-shadow: var(--shadow-pop);
  display: flex; flex-direction: column; overflow: hidden;
}
.modal-head {
  padding: 14px 18px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  display: flex; align-items: center; justify-content: space-between;
}
.modal-head h3 { margin: 0; font-size: 15px; }
.modal-body { padding: 16px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
.modal-foot {
  padding: 12px 18px; border-top: 1px solid var(--dsw-alias-border-l1);
  display: flex; align-items: center; justify-content: flex-end; gap: 8px;
}
.field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; }
.field label { font-weight: 600; color: var(--dsw-alias-label-secondary); }
.field input, .field select {
  padding: 7px 10px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
}
.field-err {
  padding: 8px 11px; border-radius: 8px; font-size: 12px;
  background: var(--badge-danger-bg); color: var(--dsw-alias-state-error-primary);
  border: 1px solid rgba(240, 106, 101, 0.35);
}
.seg-tabs {
  display: inline-flex; padding: 3px; border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
  align-self: flex-start;
}
.seg-tabs.wrap { flex-wrap: wrap; max-width: 100%; }
.seg-btn {
  border: 0; background: transparent; padding: 5px 12px; border-radius: 7px;
  font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary);
}
.seg-btn.active { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px rgba(0,0,0,0.2); }

/* ── DSH X-Ray 透视标签 ── */
.xray-tag { display: none; }
.app-shell.xray .xray-tag {
  display: inline-flex; align-items: center; gap: 3px;
  font-size: 9.5px; font-weight: 650; font-family: ui-monospace, SFMono-Regular, monospace;
  padding: 1px 5px; border-radius: 4px;
  background: rgba(168, 85, 247, 0.18); color: #d8b4fe;
  border: 1px dashed rgba(168, 85, 247, 0.55);
  margin-left: 0; vertical-align: middle; white-space: nowrap; align-self: flex-start;
}
html[data-theme="light"] .app-shell.xray .xray-tag { color: #7e22ce; background: rgba(168, 85, 247, 0.10); }
.app-shell.xray [data-xray-box] { outline: 1px dashed rgba(168, 85, 247, 0.45); outline-offset: 2px; }

/* ── Toast（顶部居中轻浮，可点击秒关，绝不遮挡底部 Composer 或右侧 AI 配置助手） ── */
.toast {
  position: fixed; top: 48px; left: 50%; transform: translateX(-50%);
  z-index: 80; padding: 8px 14px; border-radius: 10px;
  background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2);
  box-shadow: var(--shadow-pop); font-size: 12px; font-weight: 600;
  max-width: 560px; white-space: nowrap; cursor: pointer;
}

/* ── 二轮深推：老板安心盾 / 跨源冲突条 / 差异对比 / L0 字段映射向导 / 离线态 ── */
.boss-shield-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 13px 16px; border-radius: 13px;
  border: 1px solid rgba(62, 207, 142, 0.34);
  background: var(--badge-success-bg);
}
.boss-shield-main { display: flex; align-items: center; gap: 10px; }
.boss-shield-title { font-size: 13.5px; font-weight: 700; color: var(--dsw-alias-label-primary); }
.boss-shield-sub { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }

.conflict-strip {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 10px 14px; border-radius: 11px;
  background: var(--badge-warn-bg);
  border: 1px solid rgba(245, 180, 73, 0.38);
  font-size: 12px;
}
.conflict-strip-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.conflict-strip strong { color: var(--dsw-alias-state-warn-primary); }

.diff-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.diff-box {
  padding: 9px 10px; border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  display: flex; flex-direction: column; gap: 4px; font-size: 11.5px;
}
.diff-box.winner { border-color: rgba(62, 207, 142, 0.42); background: var(--badge-success-bg); }
.diff-box-tag { font-size: 10px; font-weight: 700; color: var(--dsw-alias-label-tertiary); }
.diff-box.winner .diff-box-tag { color: var(--dsw-alias-state-success-primary); }
.diff-box-val { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }

.offline-pill {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: 11px; font-weight: 650;
  padding: 3px 9px; border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  color: var(--dsw-alias-label-primary);
  border: 1px solid rgba(148, 163, 184, 0.35);
}

.turn-plane-badge {
  font-size: 10px; font-weight: 650; padding: 1px 6px; border-radius: 5px;
  background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary);
}
.turn-kv-badge {
  font-size: 10px; padding: 1px 6px; border-radius: 5px;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-tertiary);
  border: 1px solid var(--dsw-alias-border-l1);
}

.modal.wide { width: 700px; }
.mapping-table {
  width: 100%; border-collapse: collapse; font-size: 11.8px;
}
.mapping-table th, .mapping-table td {
  text-align: left; padding: 7px 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  vertical-align: middle;
}
.mapping-table th { font-size: 10.8px; color: var(--dsw-alias-label-tertiary); font-weight: 650; }
.mapping-col-miss { color: var(--dsw-alias-state-warn-primary); font-weight: 600; }
.unit-alert {
  padding: 9px 12px; border-radius: 9px; font-size: 12px; font-weight: 600;
  background: var(--badge-danger-bg); color: var(--dsw-alias-state-error-primary);
  border: 1px solid rgba(240, 106, 101, 0.42);
}
.unit-ok {
  padding: 9px 12px; border-radius: 9px; font-size: 12px; font-weight: 600;
  background: var(--badge-success-bg); color: var(--dsw-alias-state-success-primary);
  border: 1px solid rgba(62, 207, 142, 0.32);
}
.dryrun-box {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
  border-radius: 10px; padding: 10px 12px;
  display: flex; flex-direction: column; gap: 6px;
}
.dryrun-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 11.8px; padding: 4px 0;
  border-bottom: 1px dashed var(--dsw-alias-border-l1);
}
.dryrun-row:last-child { border-bottom: 0; }
.role-seg {
  display: inline-flex; padding: 2px; border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
}
.role-seg .seg-btn { padding: 3px 10px; font-size: 11.5px; }

/* ── 三轮收口：三层导流（安静驾驶舱 / 第一类常用接入 / 第二类独立高级配置舱 + AI 配置助手） ── */
.calm-dock-wrap { position: relative; flex: 0 0 auto; }
.calm-dock-row {
  display: flex; align-items: stretch; gap: 6px;
}
.calm-dock-btn {
  flex: 1 1 auto; min-width: 0;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 10px; padding: 9px 10px;
  display: flex; align-items: center; gap: 8px;
  text-align: left; font-size: 12px; font-weight: 600;
  transition: background 120ms ease, border-color 120ms ease;
}
.calm-dock-btn:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l3); }
.calm-dock-text { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.calm-dock-title { font-size: 12px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.calm-dock-sub { font-size: 10.5px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; }
.calm-gear-btn {
  flex: 0 0 38px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 10px;
  display: flex; align-items: center; justify-content: center;
  color: var(--dsw-alias-label-secondary);
}
.calm-gear-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l3); }

.dock-popover {
  position: absolute; bottom: calc(100% + 8px); left: 0;
  width: 286px;
  background: var(--dsw-alias-bg-overlay);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 13px; box-shadow: var(--shadow-pop);
  padding: 12px; z-index: 45;
  display: flex; flex-direction: column; gap: 9px;
}
.dock-pop-list { display: flex; flex-direction: column; gap: 5px; }
.dock-pop-item {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 12px; padding: 5px 8px; border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2);
}
.dock-pop-link {
  border: 0; background: transparent; padding: 4px 2px 0;
  font-size: 11.5px; color: var(--dsw-alias-label-tertiary);
  text-align: center;
}
.dock-pop-link:hover { color: var(--dsw-alias-label-primary); text-decoration: underline; }

/* 驾驶舱内 1 句人话单位核对条 */
.unit-confirm-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  padding: 11px 14px; border-radius: 12px;
  border: 1px solid rgba(91, 140, 255, 0.30);
  background: var(--badge-info-bg);
  font-size: 12.5px;
}
.unit-confirm-bar.mismatch {
  border-color: rgba(240, 106, 101, 0.45);
  background: var(--badge-danger-bg);
}
.unit-confirm-actions { display: flex; align-items: center; gap: 7px; flex: 0 0 auto; }

/* 第一类界面：常用资料接入（极简清爽、零机房感） */
.common-wrap { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 22px; padding: 8px 0 18px; }
.common-local-card {
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 14px; padding: 18px 20px;
  display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap;
}
.common-local-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
.common-local-icon {
  width: 42px; height: 42px; border-radius: 11px;
  background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary);
  display: flex; align-items: center; justify-content: center; flex: 0 0 auto;
}
.common-grid {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px;
}
@media (max-width: 1100px) {
  .common-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.common-card {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 14px; padding: 16px;
  display: flex; flex-direction: column; gap: 10px;
}
.common-card.connected { border-color: rgba(62, 207, 142, 0.30); }
.common-card.expired { border-color: rgba(245, 180, 73, 0.45); }
.common-card-top { display: flex; align-items: center; gap: 10px; }
.common-card-name { font-size: 14.5px; font-weight: 700; }
.common-card-desc { margin: 0; font-size: 12.2px; color: var(--dsw-alias-label-secondary); line-height: 1.5; flex: 1 1 auto; }
.common-card-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

.bay-doorway {
  border: 1px dashed var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 14px; padding: 16px 20px;
  display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
}
.bay-doorway-text { font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.bay-doorway-text strong { color: var(--dsw-alias-label-primary); display: block; margin-bottom: 2px; font-size: 13.5px; }
.bay-doorway-actions { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }

/* 第二类界面：独立高级配置舱（收起老板侧栏 + 左侧 4 页签 + 右侧 AI 配置助手） */
.bay-shell {
  flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden;
  background: var(--dsw-alias-bg-base);
}
.bay-topbar {
  flex: 0 0 54px;
  display: flex; align-items: center; gap: 12px;
  padding: 0 18px;
  background: var(--dsw-specific-sidebar-fill);
  border-bottom: 1px solid var(--dsw-alias-border-l2);
}
.bay-title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
.bay-title { font-size: 15px; font-weight: 700; white-space: nowrap; }
.bay-subtitle { font-size: 11.5px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bay-top-right { margin-left: auto; display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.app-shell.xray .bay-topbar .xray-tag { align-self: center; }

.bay-tabs {
  flex: 0 0 42px;
  display: flex; align-items: center; gap: 4px;
  padding: 0 18px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.bay-tab {
  border: 0; background: transparent;
  padding: 9px 14px; font-size: 12.5px; font-weight: 600;
  color: var(--dsw-alias-label-secondary);
  border-bottom: 2px solid transparent;
  margin-bottom: -1px; white-space: nowrap;
}
.bay-tab:hover { color: var(--dsw-alias-label-primary); }
.bay-tab.active {
  color: var(--dsw-alias-state-business-primary);
  border-bottom-color: var(--dsw-alias-state-business-primary);
}

.bay-body { flex: 1 1 auto; min-height: 0; display: flex; overflow: hidden; }
.bay-main { flex: 1 1 auto; min-width: 0; min-height: 0; overflow-y: auto; padding: 20px 22px 28px; }
.bay-main-inner { max-width: 980px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }

/* AI 配置助手（物理隔离的第 2 种人） */
.ai-concierge {
  flex: 0 0 388px; width: 388px;
  border-left: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  display: flex; flex-direction: column; min-height: 0;
}
.ai-head {
  flex: 0 0 auto; padding: 12px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  display: flex; flex-direction: column; gap: 4px;
}
.ai-head-row { display: flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 700; }
.ai-head-badge {
  font-size: 10px; font-weight: 650; padding: 1px 6px; border-radius: 999px;
  background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary);
}
.ai-head-sub { font-size: 10.8px; color: var(--dsw-alias-label-tertiary); line-height: 1.4; }
.ai-quick-grid {
  flex: 0 0 auto; padding: 10px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  display: flex; flex-wrap: wrap; gap: 6px;
}
.ai-chip {
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  border-radius: 8px; padding: 5px 8px;
  font-size: 11px; font-weight: 550; color: var(--dsw-alias-label-primary);
  text-align: left;
}
.ai-chip:hover { border-color: var(--dsw-alias-state-business-primary); background: var(--badge-info-bg); }
.ai-chip.danger { color: var(--dsw-alias-state-warn-primary); border-color: rgba(245, 180, 73, 0.35); }
.ai-msgs {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  padding: 12px; display: flex; flex-direction: column; gap: 10px;
}
.ai-msg {
  padding: 9px 11px; border-radius: 10px;
  font-size: 12px; line-height: 1.55;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
}
.ai-msg.user {
  align-self: flex-end; max-width: 88%;
  background: var(--badge-info-bg);
  border-color: rgba(91, 140, 255, 0.32);
}
.ai-msg.security-alert {
  background: var(--badge-danger-bg);
  border-color: rgba(240, 106, 101, 0.48);
  color: var(--dsw-alias-state-error-primary);
  font-weight: 600;
}
.proposal-card {
  border: 1px solid rgba(62, 207, 142, 0.40);
  background: var(--dsw-alias-bg-base);
  border-radius: 11px; padding: 11px;
  display: flex; flex-direction: column; gap: 8px;
}
.proposal-card.applied { border-color: var(--dsw-alias-border-l2); opacity: 0.85; }
.proposal-title { font-size: 12.5px; font-weight: 700; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.proposal-sub { font-size: 10.8px; color: var(--dsw-alias-label-tertiary); word-break: break-word; }
.proposal-tools { display: flex; flex-wrap: wrap; gap: 4px; }
.proposal-cred {
  display: flex; align-items: center; gap: 6px; font-size: 11px;
}
.proposal-cred input {
  flex: 1 1 auto; min-width: 0;
  padding: 4px 7px; border-radius: 6px; font-size: 11px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
}
.ai-input-bar {
  flex: 0 0 auto; padding: 10px 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  display: flex; gap: 7px; align-items: flex-end;
}
.ai-input-bar textarea {
  flex: 1 1 auto; min-height: 36px; max-height: 82px; resize: none;
  padding: 7px 9px; border-radius: 8px; font-size: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
}
.alias-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.alias-table th, .alias-table td {
  text-align: left; padding: 8px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.alias-table th { font-size: 11px; color: var(--dsw-alias-label-tertiary); font-weight: 650; }
.bay-card {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 13px; padding: 16px;
  display: flex; flex-direction: column; gap: 12px;
}
@media (max-width: 1160px) {
  .ai-concierge {
    position: absolute; right: 0; top: 0; bottom: 0; z-index: 42;
    box-shadow: var(--shadow-pop);
  }
  .ai-stage-grid { grid-template-columns: minmax(0, 1fr); }
  .ai-stage-rail { display: none; }
}

/* ── 四轮精雕：V4 大号数字决策卡 / 3×2 对称常用接入 / 双视角配置舱（AI 代配台 × 高级控制台） ── */
.brief-metric-row {
  display: flex; align-items: baseline; justify-content: space-between; gap: 8px;
}
.brief-metric {
  font-size: 24px; font-weight: 750; letter-spacing: -0.025em;
  line-height: 1.15; font-variant-numeric: tabular-nums;
}
.brief-metric.danger { color: var(--dsw-alias-state-error-primary); }
.brief-metric.warn { color: var(--dsw-alias-state-warn-primary); }
.brief-metric.info { color: var(--dsw-alias-state-business-primary); }
.brief-metric.ok { color: var(--dsw-alias-state-success-primary); }
.verdict-chip {
  font-size: 10.5px; font-weight: 650; padding: 2px 7px; border-radius: 6px;
  white-space: nowrap;
}
.verdict-chip.danger { background: var(--badge-danger-bg); color: var(--dsw-alias-state-error-primary); }
.verdict-chip.warn { background: var(--badge-warn-bg); color: var(--dsw-alias-state-warn-primary); }
.verdict-chip.info { background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary); }
.cache-chip {
  font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 999px;
  background: rgba(148, 163, 184, 0.18); color: var(--dsw-alias-label-secondary);
  border: 1px solid rgba(148, 163, 184, 0.30); white-space: nowrap;
}
.coldstart-ai-link {
  align-self: center; border: 0; background: transparent; padding: 4px 10px;
  font-size: 12.5px; color: var(--dsw-alias-label-secondary);
}
.coldstart-ai-link:hover { color: var(--dsw-alias-state-business-primary); text-decoration: underline; }

/* Layer 1 右抽屉双 Tab */
.drawer-tabs {
  display: inline-flex; padding: 3px; border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
  align-self: flex-start;
}
.drawer-tab {
  border: 0; background: transparent; padding: 4px 10px; border-radius: 6px;
  font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-label-secondary);
}
.drawer-tab.active {
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
}

/* Layer 2：3×2 对称网格第 6 格「接其他企业系统 / 让 AI 帮我接」 */
.common-card.doorway-card {
  border-style: dashed;
  border-color: rgba(91, 140, 255, 0.42);
  background: linear-gradient(180deg, rgba(91, 140, 255, 0.06), transparent 72%);
}
.doorway-badge {
  width: 34px; height: 34px; border-radius: 9px;
  display: flex; align-items: center; justify-content: center;
  background: var(--badge-info-bg); color: var(--dsw-alias-state-business-primary);
  flex: 0 0 auto;
}
.doorway-actions {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
}

/* Layer 3：顶部双视角分段切换 */
.bay-mode-seg {
  display: inline-flex; align-items: center; padding: 3px; border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l2);
  gap: 2px; flex: 0 0 auto;
}
.bay-mode-btn {
  display: inline-flex; align-items: center; gap: 5px;
  border: 0; background: transparent; padding: 5px 11px; border-radius: 7px;
  font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
.bay-mode-btn:hover { color: var(--dsw-alias-label-primary); }
.bay-mode-btn.active {
  background: var(--dsw-alias-state-business-primary); color: #fff;
}

/* Layer 3 视角 A：AI 代配顾问主画布（左 64% 对话 + 右 36% 摘要与一键撤销） */
.ai-stage-grid {
  flex: 1 1 auto; min-height: 0;
  display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(320px, 1fr);
  overflow: hidden;
  position: relative;
}
.ai-stage-main {
  min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  background: var(--dsw-alias-bg-base);
  background-image: var(--hero-glow); background-repeat: no-repeat;
}
.ai-stage-scroll {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  padding: 20px 26px 16px;
}
.ai-stage-inner {
  max-width: 760px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 16px;
}
.ai-hero-strip {
  display: flex; flex-direction: column; gap: 5px;
}
.ai-hero-title {
  margin: 0; font-size: 20px; font-weight: 700; display: flex; align-items: center; gap: 8px;
}
.ai-hero-sub { margin: 0; font-size: 12.8px; color: var(--dsw-alias-label-secondary); }
.ai-intent-grid {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px;
}
.ai-intent-card {
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 11px; padding: 11px 13px;
  display: flex; flex-direction: column; gap: 3px;
  text-align: left;
  transition: border-color 120ms ease, background 120ms ease;
}
.ai-intent-card:hover {
  border-color: var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-bg-layer-2);
}
.ai-intent-title { font-size: 12.8px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.ai-intent-desc { font-size: 11.2px; color: var(--dsw-alias-label-tertiary); }
.ai-stage-msgs { display: flex; flex-direction: column; gap: 11px; }
.ai-stage-composer {
  flex: 0 0 auto; padding: 12px 26px 14px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}
.ai-stage-composer-inner {
  max-width: 760px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 6px;
}
.ai-stage-input-box {
  display: flex; align-items: flex-end; gap: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 12px; padding: 9px 10px;
}
.ai-stage-input-box textarea {
  flex: 1 1 auto; min-height: 28px; max-height: 84px; resize: none;
  border: 0; background: transparent; font-size: 13px; line-height: 1.45; padding: 2px;
}
.ai-stage-input-box textarea:focus { outline: none; }
.ai-guard-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 11px; color: var(--dsw-alias-label-tertiary);
}
.ai-guard-link {
  border: 0; background: transparent; padding: 0;
  font-size: 11px; color: var(--dsw-alias-state-business-primary);
}
.ai-guard-link:hover { text-decoration: underline; }

/* 方案卡内「首次试拉前 3 条真数验货」与「发给 IT/软件商协作单」 */
.dryrun-verify-box {
  border: 1px solid rgba(62, 207, 142, 0.32);
  background: var(--badge-success-bg);
  border-radius: 9px; padding: 9px 11px;
  display: flex; flex-direction: column; gap: 4px; font-size: 11.4px;
}
.dryrun-verify-box strong { color: var(--dsw-alias-state-success-primary); font-size: 11.5px; }
.dryrun-verify-row {
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
}
.vendor-brief-pre {
  margin: 0; padding: 10px 11px; border-radius: 8px;
  background: var(--code-bg); border: 1px solid var(--dsw-alias-border-l1);
  font-size: 11.5px; line-height: 1.55; white-space: pre-wrap;
  color: var(--dsw-alias-label-primary);
}

/* AI 代配台右侧 36%：已连摘要 + 配置变更与一键撤销 */
.ai-stage-rail {
  min-width: 0; min-height: 0; overflow-y: auto;
  border-left: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  padding: 18px 16px;
  display: flex; flex-direction: column; gap: 14px;
}
.rail-card {
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
  border-radius: 12px; padding: 13px;
  display: flex; flex-direction: column; gap: 9px;
}
.rail-card-title {
  font-size: 12.8px; font-weight: 700;
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
}
.rail-source-list { display: flex; flex-direction: column; gap: 5px; }
.rail-source-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 12px; padding: 5px 8px; border-radius: 7px;
  background: var(--dsw-alias-bg-layer-1);
}
.change-list { display: flex; flex-direction: column; gap: 8px; }
.change-item {
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  border-radius: 9px; padding: 9px 10px;
  display: flex; flex-direction: column; gap: 5px; font-size: 11.6px;
}
.change-item.undone { opacity: 0.62; }
.change-item-top {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  font-size: 11px; color: var(--dsw-alias-label-tertiary);
}
.change-item-summary { font-weight: 600; color: var(--dsw-alias-label-primary); line-height: 1.4; }
.pending-alias-box {
  border: 1px solid rgba(245, 180, 73, 0.36);
  background: var(--badge-warn-bg);
  border-radius: 10px; padding: 11px 13px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
}
.pending-alias-info { display: flex; flex-direction: column; gap: 2px; font-size: 12px; }
.pending-alias-info strong { color: var(--dsw-alias-state-warn-primary); }
.bay-card-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
.official-card-foot {
  margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding-top: 4px;
}

@media (max-width: 1120px) {
  .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .brief-grid { grid-template-columns: minmax(0, 1fr); }
  .fw-grid { grid-template-columns: minmax(0, 1fr); }
  .fw-col + .fw-col { border-left: 0; border-top: 1px solid var(--dsw-alias-border-l1); }
}
@media (max-width: 820px) {
  .sidebar { display: none; }
  .dual-paths { grid-template-columns: minmax(0, 1fr); }
  .rightbar { position: absolute; right: 0; top: 0; bottom: 0; width: 320px; max-width: 92vw; z-index: 35; box-shadow: var(--shadow-pop); }
}
`
