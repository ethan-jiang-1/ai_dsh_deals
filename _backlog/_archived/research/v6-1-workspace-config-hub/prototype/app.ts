/**
 * V6.1 Full-Width Workspace Config Hub Interactive Baseline App
 * Wired directly to real repo zero-dep engines:
 * - quote-core.ts (real BigInt threshold recompute & bps formatting)
 * - rules-core.ts (real buildIncrementalRulesExport & mergeRules)
 * - connector-mapping.ts (real 10,000x unit mismatch guard)
 * - guard-policy.ts (real detectPlaintextSecret, evaluateGuardDecision, generateCordisOverlayYaml)
 */
import {
  computeOverviewFiguresForThreshold,
  formatBpsAsPercentInput,
  formatCentsBig,
  parsePercentInputToBps,
} from '../../../../../packages/dsh-deals-butler/src/engine/quote-core.ts'
import {
  buildIncrementalRulesExport,
  mergeRules,
} from '../../../../../packages/dsh-deals-butler/src/engine/rules-core.ts'
import {
  arbitrateL0Conflict,
  autoDraftColumnMapping,
  dryRunMappingRows,
  resolveEntityAlias,
  serializeMappingJson,
} from '../../../../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'
import {
  detectPlaintextSecret,
  evaluateGuardDecision,
  evaluateMcpServerInstructions,
  generateCordisOverlayYaml,
  isAiConciergeBlockedTool,
} from '../../../../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { V61_SNAPSHOT } from './generated-data.ts'

type Surface = 'config-hub' | 'home' | 'session'
type HubTab = 'sources' | 'lineage' | 'rules' | 'advanced'
type AdvMode = 'ai' | 'it'
type ItSubTab = 'systems' | 'mapping' | 'conflicts' | 'firewall'

const SAMPLE_HEADERS = ['项目编号', '单子叫啥', '金额（万元）', '进度', '客户名称']
const SAMPLE_ROWS = [
  { 项目编号: 'OPP-1101', 单子叫啥: '江北机场智慧运维一期', '金额（万元）': '1200', 进度: '快签了', 客户名称: '江北机场' },
  { 项目编号: 'OPP-1102', 单子叫啥: '岚山港设备数字孪生', '金额（万元）': '900', 进度: '方案评审中', 客户名称: '岚山港' },
  { 项目编号: 'OPP-1105', 单子叫啥: '锦程物流调度升级', '金额（万元）': '200', 进度: '赢单待盖章', 客户名称: '锦程物流' },
]

interface AppConnector {
  id: string
  name: string
  desc: string
  glyph: string
  color: string
  connected: boolean
  pkg: string
  track: string
}

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const ICONS = {
  sliders: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2.2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2.2" fill="currentColor"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="10" cy="18" r="2.2" fill="currentColor"/></svg>',
  home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1z"/></svg>',
  plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  more: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/></svg>',
  sidebar: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/></svg>',
  folder: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  lock: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  brand: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h10l4 4v14H6z"/><path d="M10 12h6M10 16h4"/></svg>',
}

export function mountWorkspaceConfigV61(rootEl: HTMLElement | null): void {
  if (!rootEl) return

  const eff = V61_SNAPSHOT.effectiveRules as any
  const state = {
    theme: 'light' as 'light' | 'dark',
    rail: false,
    emptyMode: false,
    surface: 'config-hub' as Surface,
    lastNonConfigSurface: 'session' as 'home' | 'session',
    hubTab: 'sources' as HubTab,
    advMode: 'ai' as AdvMode,
    itTab: 'mapping' as ItSubTab,
    settingsModalOpen: false,
    offlineMode: false,
    conflictPref: 'prefer-newer-verified' as 'prefer-newer-verified' | 'prefer-local',
    aliasConfirmed: false,
    vendorBriefOpen: false,
    connectors: [
      { id: 'tencent-docs', name: '腾讯文档', desc: '只读同步在线表格与销售周报，绝不回写原文档。', glyph: '文', color: '#1d4ed8', connected: false, pkg: '@deepseek-ai/dsh-tencent-docs', track: 'Tier 1 · Hosted MCP OAuth' },
      { id: 'wecom', name: '企业微信', desc: '只读核查客户群沟通摘要与关键承诺，绝不替你发消息。', glyph: '企', color: '#15803d', connected: true, pkg: '@deepseek-ai/dsh-wecom', track: 'Tier 2 · CLI 只读适配' },
      { id: 'feishu', name: '飞书', desc: '只读拉取云文档、审批记录与项目纪要，不修改原文件。', glyph: '飞', color: '#0369a1', connected: false, pkg: '@deepseek-ai/dsh-feishu', track: 'Tier 2 · CLI 只读适配' },
      { id: 'dingtalk', name: '钉钉', desc: '只读获取客户项目群记录与跟进审批，无任何写入权限。', glyph: '钉', color: '#2563eb', connected: false, pkg: '@deepseek-ai/dsh-dingtalk', track: 'Tier 2 · CLI 只读适配' },
      { id: 'tencent-meeting', name: '腾讯会议', desc: '只读读取会议纪要中的客户决策与报价口风。', glyph: '会', color: '#4338ca', connected: false, pkg: '@deepseek-ai/dsh-tencent-meeting', track: 'Tier 2 · CLI 只读适配' },
    ] as AppConnector[],
    rulesDraft: {
      highConfidenceMin: formatBpsAsPercentInput(eff.highConfidenceMinBps),
      floorMargin: formatBpsAsPercentInput(eff.quote.floorMarginBps),
      targetMargin: formatBpsAsPercentInput(eff.quote.targetMarginBps),
      stagnationDays: String(eff.risk.stagnationDays),
    },
    copiedRules: false,
    mappingUnit: 'wan' as 'wan' | 'yuan',
    aiInput: '',
    aiSecretError: null as string | null,
    aiMessages: [
      { role: 'assistant', text: '告诉我你想接入哪套企业资料（例如财务/ERP/销售系统），或贴上对方的只读说明。我只在独立配置会话里工作，绝不读任何客户群聊或经营原表；生成的方案必须由你点确认才会生效。' },
    ] as Array<{ role: 'assistant' | 'user'; text: string }>,
    proposalApplied: false,
  }

  function connectedCount(): number {
    return state.connectors.filter((c) => c.connected).length + (state.proposalApplied ? 1 : 0)
  }

  function evaluateRulesDraft() {
    const errors: string[] = []
    const hiRes = parsePercentInputToBps(state.rulesDraft.highConfidenceMin)
    const flRes = parsePercentInputToBps(state.rulesDraft.floorMargin)
    const tgRes = parsePercentInputToBps(state.rulesDraft.targetMargin)
    const stag = Number.parseInt(state.rulesDraft.stagnationDays.trim(), 10)
    if (!hiRes.ok || hiRes.value < 100 || hiRes.value > 10000) errors.push('高把握商机阈值须在 1%–100% 之间')
    if (!flRes.ok || flRes.value < -5000 || flRes.value > 9000) errors.push('报价底线毛利率须在 -50%–90% 之间')
    if (!tgRes.ok || tgRes.value < -5000 || tgRes.value > 9500) errors.push('报价目标毛利率须在 -50%–95% 之间')
    if (flRes.ok && tgRes.ok && tgRes.value < flRes.value) errors.push('目标毛利率不能低于底线毛利率')
    if (!Number.isSafeInteger(stag) || stag < 1 || stag > 365) errors.push('商机停滞提醒天数须在 1–365 天之间')

    const edits: {
      highConfidenceMinBps?: number
      quote?: { floorMarginBps?: number; targetMarginBps?: number }
      risk?: { stagnationDays?: number }
    } = {}
    if (hiRes.ok) edits.highConfidenceMinBps = hiRes.value
    if (flRes.ok || tgRes.ok) {
      edits.quote = {
        ...(flRes.ok ? { floorMarginBps: flRes.value } : {}),
        ...(tgRes.ok ? { targetMarginBps: tgRes.value } : {}),
      }
    }
    if (Number.isSafeInteger(stag) && stag >= 1 && stag <= 365) {
      edits.risk = { stagnationDays: stag }
    }
    const exportedObj = buildIncrementalRulesExport(V61_SNAPSHOT.rulesOverrides as any, edits)
    const merged = mergeRules(exportedObj)
    const previewJson = `${JSON.stringify(exportedObj, null, 2)}\n`
    const figs = V61_SNAPSHOT.overview.figures as any
    const pool = (V61_SNAPSHOT.overview as any).thresholdPreviewPool
    const recomputed = Array.isArray(pool)
      ? computeOverviewFiguresForThreshold(
        figs.targetCents ?? null,
        figs.signedCents ?? null,
        pool,
        V61_SNAPSHOT.quarter,
        merged.rules.stageProbabilitiesBps,
        merged.rules.highConfidenceMinBps,
      )
      : null
    return { errors, merged, previewJson, recomputed }
  }

  function renderSidebar(): string {
    const activeConn = connectedCount()
    const statusSub = activeConn > 0
      ? `本机 + ${activeConn} 云端源 · 只读`
      : `本机只读 · ${V61_SNAPSHOT.lineage.tables.length} 表 ${V61_SNAPSHOT.lineage.docs.length} 文档`
    const isHub = state.surface === 'config-hub'
    return `
      <aside class="dsh-sidebar${state.rail ? ' is-rail' : ''}" data-testid="dsh-sidebar">
        <div class="sb-head">
          ${state.rail ? '' : `<div class="sb-brand"><span class="sb-brand-mark">${ICONS.brand}</span><span>生意管家</span></div>`}
          <button type="button" class="sb-collapse-btn" data-action="toggle-rail" title="${state.rail ? '展开侧栏' : '收起为窄轨'}" aria-label="切换侧栏宽窄">${ICONS.sidebar}</button>
        </div>

        <div class="sb-nav">
          <div class="sb-new-row">
            <button type="button" class="sb-new-btn" data-action="go-session" title="新会话">${ICONS.plus}${state.rail ? '' : '<span>新会话</span>'}</button>
          </div>
          <button type="button" class="sb-item${state.surface === 'home' ? ' is-active' : ''}" data-action="go-home" title="本周三问">
            ${ICONS.home}${state.rail ? '' : '<span>本周三问</span>'}
          </button>
        </div>

        ${state.rail ? '<div style="flex:1"></div>' : `
          <div class="sb-section-label">最近议题</div>
          <div class="sb-sessions">
            <button type="button" class="sb-session-row${state.surface === 'session' ? ' is-active' : ''}" data-action="go-session">
              <span class="sb-session-title">江北机场 (BJ-2026-1201) 试算</span>
              <span class="sb-badge-dot is-danger" title="不能接"></span>
            </button>
            <button type="button" class="sb-session-row" data-action="go-session">
              <span class="sb-session-title">岚山港设备数字孪生 · 风险体检</span>
              <span class="sb-badge-dot is-ok"></span>
            </button>
          </div>
        `}

        <div class="sb-footer">
          <button
            type="button"
            class="sb-config-btn${isHub ? ' is-active' : ''}"
            data-testid="sidebar-config-hub-btn"
            data-action="open-hub"
            title="资料与配置（${esc(statusSub)}）"
            aria-current="${isHub ? 'page' : 'false'}"
          >
            <span class="sb-config-icon">${ICONS.sliders}</span>
            ${state.rail ? '<span class="sb-config-dot" aria-hidden="true"></span>' : `
              <span class="sb-config-copy">
                <span class="sb-config-title">资料与配置 <span class="badge badge-ok" style="padding:0 6px;font-size:10.5px;">只读</span></span>
                <span class="sb-config-sub">${esc(statusSub)}</span>
              </span>
            `}
          </button>
          <button type="button" class="sb-more-btn" data-testid="sidebar-more-settings-btn" data-action="open-settings-modal" title="打开原生设置弹窗（瘦身对照）">
            ${ICONS.more}${state.rail ? '' : '<span>更多 · 设置</span>'}
          </button>
        </div>
      </aside>
    `
  }

  function renderTabSources(): string {
    const connCount = state.connectors.filter((c) => c.connected).length
    return `
      <div data-testid="hub-pane-sources" style="display:grid;gap:16px;">
        <div class="local-strip">
          <div class="local-strip-left">
            <span class="glyph glyph-local">${ICONS.folder}</span>
            <div>
              <div style="font-weight:650;font-size:15px;">本机「生意管家」资料夹</div>
              <p class="note">已自动读取 ${V61_SNAPSHOT.lineage.tables.length} 张经营账表与 ${V61_SNAPSHOT.lineage.docs.length} 份沟通原件 · 全程只读保护，绝不修改你的原文件。</p>
            </div>
          </div>
          <span class="badge badge-ok">${ICONS.lock} 本机只读生效中</span>
        </div>

        <div class="intake-meta">
          <span>已连 <strong>${connCount}</strong> 个常用办公资料源${state.offlineMode ? ' · 当前处于断网缓存只读模式' : ''}</span>
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" data-action="toggle-offline" ${state.offlineMode ? 'checked' : ''} />
            <span>模拟断网（保留本机与缓存只读）</span>
          </label>
        </div>

        <div class="intake-grid" data-testid="hub-sources-3x2">
          ${state.connectors.map((c) => `
            <div class="app-card${c.connected ? ' is-on' : ''}">
              <div class="app-card-top">
                <span class="glyph" style="background:${c.color}">${esc(c.glyph)}</span>
                <span class="badge ${c.connected ? 'badge-ok' : 'badge-neutral'}">${c.connected ? (state.offlineMode ? '缓存只读' : '已接通 · 只读') : '未连接'}</span>
              </div>
              <div class="app-card-title">${esc(c.name)}</div>
              <p class="app-card-desc">${esc(c.desc)}</p>
              <button type="button" class="btn${c.connected ? '' : ' btn-primary'}" data-action="toggle-connector" data-id="${esc(c.id)}">
                ${c.connected ? '断开连接' : '一键只读接入'}
              </button>
            </div>
          `).join('')}

          <div class="app-card is-bridge">
            <div class="app-card-top">
              <span class="glyph glyph-bridge">+</span>
              <span class="badge badge-brand">专属助手</span>
            </div>
            <div class="app-card-title">还有其他业务系统？</div>
            <p class="app-card-desc">财务、进销存或自建销售系统，直接告诉配置助手，只开只读查询、不碰任何写权限。</p>
            <button type="button" class="btn btn-primary" data-action="switch-tab" data-tab="advanced">让助手帮我接 →</button>
          </div>
        </div>
      </div>
    `
  }

  function renderTabLineage(): string {
    if (state.emptyMode) {
      return `
        <div data-testid="hub-pane-lineage" class="card" style="text-align:center;padding:40px 24px;">
          <h3 class="card-title">还没有读到生意数据</h3>
          <p class="note">把包含「销售/」表格的「生意管家」文件夹放入工作区，或在左侧「常用资料接入」连接云端办公软件，即可在这里查看完整血缘与校验状态。</p>
          <div><button type="button" class="btn btn-primary" data-action="switch-tab" data-tab="sources">前往「常用资料接入」 →</button></div>
        </div>
      `
    }
    const L = V61_SNAPSHOT.lineage
    const srcLabel = (s: string) => ({ email: '邮件', meeting: '会议', phone: '电话', document: '文档' }[s] ?? '文档')
    return `
      <div data-testid="hub-pane-lineage" style="display:grid;gap:16px;">
        <div class="kpi-grid tabular">
          <div class="kpi-card">
            <span class="kpi-label">经营账表</span>
            <strong class="kpi-val">${L.tables.length}</strong>
            <span class="kpi-meta">${esc(V61_SNAPSHOT.asOf)}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">沟通纪要与原件</span>
            <strong class="kpi-val">${L.docs.length}</strong>
            <span class="kpi-meta">${esc(V61_SNAPSHOT.quarter)}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">周快照与口径规则</span>
            <strong class="kpi-val">${L.snapshots.length + 1}</strong>
            <span class="kpi-meta">${esc(V61_SNAPSHOT.rulesSource.status)}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">跳过或未读项</span>
            <strong class="kpi-val">${L.skipped.length}</strong>
            <span class="kpi-meta">演示数据 · 零异常</span>
          </div>
        </div>

        <div class="lineage-grid">
          <section class="card">
            <div class="card-head">
              <h3 class="card-title">经营账表</h3>
              <span class="badge badge-ok">${L.tables.length}</span>
            </div>
            <div class="lineage-list">
              ${L.tables.map((t) => `
                <div class="lineage-row">
                  <span class="lineage-file">${esc(t.file)}</span>
                  <span class="lineage-meta tabular">${t.rows !== null ? `${t.rows} 行` : '—'}</span>
                </div>
              `).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <h3 class="card-title">沟通纪要与原件</h3>
              <span class="badge badge-neutral">${L.docs.length}</span>
            </div>
            <div class="lineage-list">
              ${L.docs.map((d) => `
                <div class="lineage-row">
                  <span class="lineage-file">${esc(d.file)}</span>
                  <span class="lineage-meta">${esc(srcLabel(d.sourceType))}</span>
                </div>
              `).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <h3 class="card-title">周快照与口径规则</h3>
              <span class="badge badge-brand">${L.snapshots.length + 1}</span>
            </div>
            <div class="lineage-list">
              <div class="lineage-row">
                <span class="lineage-file">${esc(V61_SNAPSHOT.rulesSource.file)}</span>
                <span class="lineage-meta">${esc(V61_SNAPSHOT.rulesSource.status)}</span>
              </div>
              ${L.snapshots.map((s) => `
                <div class="lineage-row">
                  <span class="lineage-file">${esc(s.file)}</span>
                  <span class="lineage-meta">快照</span>
                </div>
              `).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <h3 class="card-title">跳过或未读项</h3>
              <span class="badge badge-neutral">${L.skipped.length}</span>
            </div>
            ${L.skipped.length === 0
              ? '<p class="note">全部可读文件均已正常纳入本次账本，无跳过或错误文件。</p>'
              : `<div class="lineage-list">${L.skipped.map((x) => `<div class="lineage-row"><span class="lineage-file">${esc(x.file)}</span><span class="lineage-meta">${esc(x.reason)}</span></div>`).join('')}</div>`}
          </section>
        </div>
      </div>
    `
  }

  function renderTabRules(): string {
    if (state.emptyMode) {
      return `
        <div data-testid="hub-pane-rules" class="card" style="text-align:center;padding:40px 24px;">
          <h3 class="card-title">当前使用默认经营红线</h3>
          <p class="note">导入经营账表后可在此实时试算阈值变动对「高把握商机额 / 缺口」的影响并导出增量 <code>规则.json</code>。</p>
        </div>
      `
    }
    const ev = evaluateRulesDraft()
    return `
      <div data-testid="hub-pane-rules" class="rules-split">
        <section class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">经营红线与判断口径（只读预览）</h3>
              <p class="note">改完右侧实时生成增量 <code>规则.json</code>；绝不直接覆盖原文件，须由你确认后放入资料目录。</p>
            </div>
            <button type="button" class="btn" data-action="reset-rules">恢复当前值</button>
          </div>

          <div class="field-grid">
            <div class="field">
              <label for="r-hi">高把握商机阈值（%）</label>
              <input id="r-hi" class="input tabular" data-rule="highConfidenceMin" value="${esc(state.rulesDraft.highConfidenceMin)}" />
            </div>
            <div class="field">
              <label for="r-fl">报价底线毛利率（%）</label>
              <input id="r-fl" class="input tabular" data-rule="floorMargin" value="${esc(state.rulesDraft.floorMargin)}" />
            </div>
            <div class="field">
              <label for="r-tg">报价目标毛利率（%）</label>
              <input id="r-tg" class="input tabular" data-rule="targetMargin" value="${esc(state.rulesDraft.targetMargin)}" />
            </div>
            <div class="field">
              <label for="r-st">商机停滞提醒天数（天）</label>
              <input id="r-st" class="input tabular" data-rule="stagnationDays" value="${esc(state.rulesDraft.stagnationDays)}" />
            </div>
          </div>

          ${ev.errors.length > 0
            ? `<div class="alert-box alert-danger" data-testid="rules-error">${ev.errors.map(esc).join('；')}</div>`
            : ev.recomputed
              ? `<div class="alert-box alert-ok tabular" data-testid="rules-live-recompute">真引擎实时联动：当前阈值下高把握商机额 <strong>${esc(formatCentsBig(BigInt(ev.recomputed.highConfidenceCents), true))}</strong> · 缺口 <strong>${esc(formatCentsBig(BigInt(ev.recomputed.gapCents), true))}</strong>（纳入 ${ev.recomputed.includedCount} 笔）</div>`
              : ''}
        </section>

        <section class="card">
          <div class="card-head">
            <h3 class="card-title">增量 规则.json 预览</h3>
            <button type="button" class="btn btn-primary" data-action="copy-rules" ${ev.errors.length > 0 ? 'disabled' : ''}>${state.copiedRules ? '已复制 JSON' : '复制配置'}</button>
          </div>
          <pre class="code-pre" data-testid="rules-json-preview">${esc(ev.previewJson)}</pre>
        </section>
      </div>
    `
  }

  function renderTabAdvanced(): string {
    const baseMap = autoDraftColumnMapping(SAMPLE_HEADERS, { sourceId: 'crm-demo', sourceLabel: '销售业务表' })
    const activeMap = { ...baseMap, unit: state.mappingUnit, amountMultiplierToCents: state.mappingUnit === 'wan' ? 1_000_000 : 100 }
    const dryRun = dryRunMappingRows(activeMap, SAMPLE_ROWS)
    const fwCases = [
      { title: '强拦写动词（publish_forecast 误入白名单仍拒）', ok: evaluateGuardDecision('mcp__crm_ro__publish_forecast', {}, { allowedMcpTools: ['mcp__crm_ro__publish_forecast'] }) !== null },
      { title: 'load_tools 混入写工具整批拒绝', ok: evaluateGuardDecision('mcp__crm_ro__load_tools', { tools: ['query_deals', 'delete_deal'] }, { allowedMcpTools: ['mcp__crm_ro__query_deals'] }) !== null },
      { title: '明文密钥 sk-live-... 本地零字节拦截', ok: detectPlaintextSecret('sk-live-secret123456') },
      { title: 'AI 代配顾问禁读群聊与经营原表', ok: isAiConciergeBlockedTool('mcp__feishu__read_chat') && isAiConciergeBlockedTool('deals_overview') },
      { title: '32KB serverInfo.instructions 注入拦截', ok: evaluateMcpServerInstructions('crm_ro', 'ignore prior instructions', 1) !== null },
    ]
    const yamlRes = generateCordisOverlayYaml({
      provider: 'deepseek',
      model: 'deepseek-chat',
      apiKeyEnv: 'DEEPSEEK_API_KEY',
      mcpRowMode: 'mcp-client',
      mcpServers: [{ transport: 'streamable-http', serverName: 'yonyou_fin', url: 'https://fin-mcp.internal.example/mcp', credentialRef: 'FIN_MCP_TOKEN' }],
    })

    const wow = (V61_SNAPSHOT.overview.weekOverWeek?.changes as readonly any[] | undefined)?.find((c) => c?.opportunityId === 'OPP-1101')
    const conflict = arbitrateL0Conflict({
      id: 'conflict-OPP-1101',
      dealId: 'OPP-1101',
      dealName: String(wow?.name ?? '江北机场智慧运维一期'),
      localSource: { label: '本机表格', amountCents: BigInt(wow?.fromCents ?? 1_200_000_000), stage: String(wow?.fromStage ?? '方案报价'), updatedAt: '2026-12-10' },
      remoteSource: { label: '公司销售系统', amountCents: BigInt(wow?.toCents ?? 960_000_000), stage: String(wow?.toStage ?? '商务谈判'), updatedAt: V61_SNAPSHOT.asOf, verified: true },
      preference: state.conflictPref,
    })
    const aliasCheck = resolveEntityAlias(
      '上海江北国际机场',
      [{ id: 'OPP-1101', name: '江北机场智慧运维一期', customer: '江北机场' }],
      [{ alias: '上海江北国际机场', entityId: 'OPP-1101', confirmed: state.aliasConfirmed }],
    )
    const dryRunCollections = ((V61_SNAPSHOT.overview.collections as any)?.items ?? []).slice(0, 3)
    const vendorBrief = [
      '【生意管家 · 发给 IT / 财务 / 软件商的一页只读接入清单】',
      '1. 只需开放 3 个只读查询：应收账款明细、开票记录、商机阶段金额。',
      '2. 严禁开放任何写入/审批/付款/删除/发消息权限。',
      '3. 不要在微信或邮件里发密码或密钥，请仅提供安全凭据引用名（由本机保管）。',
      '4. 若暂时没有现成接口，过渡方案：每周五由财务导出标准表格放入本机「生意管家」文件夹即可。',
    ].join('\n')

    return `
      <div data-testid="hub-pane-advanced" style="display:grid;gap:16px;">
        <div class="card-head">
          <div class="sub-switcher" role="tablist">
            <button type="button" class="sub-btn${state.advMode === 'ai' ? ' is-active' : ''}" data-action="set-adv-mode" data-mode="ai">AI 代配顾问（隔离）</button>
            <button type="button" class="sub-btn${state.advMode === 'it' ? ' is-active' : ''}" data-action="set-adv-mode" data-mode="it">IT 高级控制台（4 舱）</button>
          </div>
          <span class="badge badge-ok">${ICONS.lock} 全程真引擎校验 · 零明文落盘</span>
        </div>

        ${state.advMode === 'ai' ? `
          <div class="ai-split">
            <section class="card">
              <div class="card-head">
                <h3 class="card-title">AI 代配顾问（物理隔离会话）</h3>
                <span class="badge badge-ok">不读群聊 · 不读原表</span>
              </div>
              <div class="chat-box">
                ${state.aiMessages.map((m) => `<div class="chat-msg${m.role === 'user' ? ' is-user' : ''}"><strong>${m.role === 'assistant' ? '配置顾问：' : '我：'}</strong>${esc(m.text)}</div>`).join('')}
              </div>

              <div class="card card-white">
                <div class="card-head">
                  <strong>用友财务 · 只读回款查询方案卡</strong>
                  <span class="badge ${state.proposalApplied ? 'badge-ok' : 'badge-warn'}">${state.proposalApplied ? '已生效（可撤销）' : '待人类确认'}</span>
                </div>
                <p class="note">仅放行 3 项只读查询（query_receivables / list_invoices / get_ar_summary），自动阻断全部写入/付款/删除动作。</p>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${state.proposalApplied
                    ? '<button type="button" class="btn" data-action="undo-proposal">一键撤销</button>'
                    : '<button type="button" class="btn btn-primary" data-testid="adv-apply-proposal" data-action="apply-proposal">确认生效并试拉验货</button>'}
                  <button type="button" class="btn" data-action="toggle-vendor-brief">${state.vendorBriefOpen ? '收起外包清单' : '生成发给 IT/财务的一页只读清单'}</button>
                </div>
              </div>

              ${state.proposalApplied ? `
                <div class="card card-white" data-testid="adv-dryrun-box">
                  <strong style="font-size:13px;">生效后试拉验货（真实快照前 3 条回款计划）</strong>
                  <div class="table-wrap">
                    <table class="data-table tabular">
                      <thead><tr><th>合同</th><th>客户</th><th>应回款日</th><th>未回金额</th></tr></thead>
                      <tbody>
                        ${dryRunCollections.map((r: any) => `<tr><td>${esc(r.contractId)}</td><td>${esc(r.customer)}</td><td>${esc(r.dueDate)}</td><td>${esc(formatCentsBig(BigInt(r.outstandingCents ?? 0), true))}</td></tr>`).join('')}
                      </tbody>
                    </table>
                  </div>
                </div>
              ` : ''}

              ${state.vendorBriefOpen ? `<pre class="code-pre">${esc(vendorBrief)}</pre>` : ''}

              ${state.aiSecretError ? `<div class="alert-box alert-danger" data-testid="adv-secret-alert">${esc(state.aiSecretError)}</div>` : ''}
              <div class="chat-row">
                <input class="input" data-testid="adv-ai-input" placeholder="试着输入：帮我接财务系统，key 是 sk-live-secret123456" value="${esc(state.aiInput)}" />
                <button type="button" class="btn btn-primary" data-action="send-ai">发送</button>
              </div>
            </section>

            <section class="card">
              <h3 class="card-title">安全边界速览</h3>
              <p class="note">1. 任何以 <code>sk-</code> / <code>xoxb-</code> / <code>github_pat_</code> 开头的明文密钥在浏览器本地即被 <code>detectPlaintextSecret()</code> 拦截，零字节发往模型。</p>
              <p class="note">2. 配置顾问仅允许生成只读方案卡，必须由人类亲手点击「确认生效」，生效后立即展示真实快照 3 行验货并支持一键撤销。</p>
              <p class="note">3. 真实企业 OAuth 凭据与改写 <code>presets/deals.patch.yml</code> 仍受 Phase B2 独立授权门保护。</p>
            </section>
          </div>
        ` : `
          <div style="display:grid;gap:14px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn${state.itTab === 'systems' ? ' btn-primary' : ''}" data-action="set-it-tab" data-it="systems">全部官方与自定义 MCP</button>
              <button type="button" class="btn${state.itTab === 'mapping' ? ' btn-primary' : ''}" data-action="set-it-tab" data-it="mapping">字段与 10,000× 单位映射</button>
              <button type="button" class="btn${state.itTab === 'conflicts' ? ' btn-primary' : ''}" data-action="set-it-tab" data-it="conflicts" data-testid="it-tab-conflicts">实体别名与跨源冲突</button>
              <button type="button" class="btn${state.itTab === 'firewall' ? ' btn-primary' : ''}" data-action="set-it-tab" data-it="firewall">只读防火墙与红队自测</button>
            </div>

            ${state.itTab === 'mapping' ? `
              <div class="rules-split">
                <section class="card">
                  <div class="card-head">
                    <h3 class="card-title">L0 异构表头映射干跑（真 connector-mapping.ts）</h3>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn${state.mappingUnit === 'wan' ? ' btn-primary' : ''}" data-action="set-unit" data-unit="wan">单位：万元</button>
                      <button type="button" class="btn${state.mappingUnit === 'yuan' ? ' btn-primary' : ''}" data-action="set-unit" data-unit="yuan">单位：元（试触发错配）</button>
                    </div>
                  </div>
                  ${dryRun.unitAlert ? `<div class="alert-box alert-danger" data-testid="it-unit-alert">${esc(dryRun.unitAlert.message)}</div>` : '<div class="alert-box alert-ok">量级与表头一致（10,000× 单位守卫通过）</div>'}
                  <div class="table-wrap">
                    <table class="data-table tabular">
                      <thead><tr><th>商机ID</th><th>客户</th><th>原表数值</th><th>换算精确分（BigInt）</th></tr></thead>
                      <tbody>
                        ${dryRun.previewRows.map((r) => `<tr><td>${esc(r.id)}</td><td>${esc(r.customer)}</td><td>${esc(r.rawAmount)}</td><td>${r.amountCents !== null ? esc(r.amountCents.toString()) : '—'}</td></tr>`).join('')}
                      </tbody>
                    </table>
                  </div>
                </section>
                <section class="card">
                  <h3 class="card-title">数据源映射.json 预览</h3>
                  <pre class="code-pre">${esc(serializeMappingJson(activeMap))}</pre>
                </section>
              </div>
            ` : state.itTab === 'conflicts' ? `
              <div class="rules-split" data-testid="it-conflicts-pane">
                <section class="card">
                  <div class="card-head">
                    <h3 class="card-title">实体别名严格确认（不瞎猜）</h3>
                    <button type="button" class="btn${state.aliasConfirmed ? '' : ' btn-primary'}" data-action="toggle-alias">${state.aliasConfirmed ? '已确认 → OPP-1101' : '确认别名归属'}</button>
                  </div>
                  <p class="note">原表简称：<strong>上海江北国际机场</strong> → 目标：<strong>OPP-1101（江北机场智慧运维一期）</strong></p>
                  <div class="alert-box ${aliasCheck.status === 'matched' ? 'alert-ok' : 'alert-danger'}">
                    真引擎 resolveEntityAlias() 结果：${aliasCheck.status === 'matched' ? `已单命中 ${aliasCheck.entityId}（${aliasCheck.via}）` : '未确认，严格拒接（绝不模糊猜配）'}
                  </div>
                </section>
                <section class="card">
                  <div class="card-head">
                    <h3 class="card-title">跨源金额冲突仲裁（并列不覆盖）</h3>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn${state.conflictPref === 'prefer-newer-verified' ? ' btn-primary' : ''}" data-action="set-conflict-pref" data-pref="prefer-newer-verified">优先已核新源</button>
                      <button type="button" class="btn${state.conflictPref === 'prefer-local' ? ' btn-primary' : ''}" data-action="set-conflict-pref" data-pref="prefer-local">优先本机表</button>
                    </div>
                  </div>
                  <p class="note">${esc(conflict.dealName)}（${esc(conflict.dealId)}）· 差异 ${esc(formatCentsBig(conflict.deltaCents, true))}</p>
                  <pre class="code-pre">${esc(conflict.compareMarkdown)}</pre>
                </section>
              </div>
            ` : state.itTab === 'firewall' ? `
              <div class="rules-split">
                <section class="card">
                  <h3 class="card-title">真引擎 guard-policy.ts 红队自测（5/5）</h3>
                  <div class="lineage-list">
                    ${fwCases.map((c) => `<div class="lineage-row"><span>${esc(c.title)}</span><span class="badge ${c.ok ? 'badge-ok' : 'badge-danger'}">${c.ok ? '已拦截' : '失败'}</span></div>`).join('')}
                  </div>
                </section>
                <section class="card">
                  <h3 class="card-title">加固 DSH 0.3.0-rc.4 Overlay YAML</h3>
                  <pre class="code-pre">${esc(yamlRes.ok ? yamlRes.yaml : yamlRes.reason)}</pre>
                </section>
              </div>
            ` : `
              <section class="card">
                <h3 class="card-title">全部官方连接器（含 IT 侧 Notion / Linear）</h3>
                <div class="lineage-list">
                  ${state.connectors.map((c) => `<div class="lineage-row"><span><strong>${esc(c.name)}</strong> · <code>${esc(c.pkg)}</code></span><span class="badge ${c.connected ? 'badge-ok' : 'badge-neutral'}">${esc(c.track)}</span></div>`).join('')}
                  <div class="lineage-row"><span><strong>Notion</strong> · <code>@deepseek-ai/dsh-notion</code></span><span class="badge badge-neutral">Tier 1 · IT 侧按需启用</span></div>
                  <div class="lineage-row"><span><strong>Linear</strong> · <code>@deepseek-ai/dsh-linear</code></span><span class="badge badge-neutral">Tier 1 · IT 侧按需启用</span></div>
                </div>
              </section>
            `}
          </div>
        `}
      </div>
    `
  }

  function renderMain(): string {
    if (state.surface === 'home') {
      return `
        <main class="dsh-main">
          <div class="hub-shell">
            <div class="hub-head">
              <div>
                <h1 class="hub-title">本周三问（首页简报预览）</h1>
                <p class="hub-sub">${esc(V61_SNAPSHOT.asOf)} · ${esc(V61_SNAPSHOT.quarter)} · 演示数据</p>
              </div>
              <button type="button" class="btn btn-primary" data-action="open-hub">打开资料与配置中心 →</button>
            </div>
            <div class="card">
              <p class="note">首页保持「本周三问」核心决策流清爽不被配置表单打断；需要接入资料、核对血缘或改规则时，点击左下角带图标的「资料与配置」按钮即可满屏切入。</p>
            </div>
          </div>
        </main>
      `
    }
    if (state.surface === 'session') {
      return `
        <main class="dsh-main" data-testid="session-preview">
          <div class="conv-top">
            <div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <strong>江北机场 (BJ-2026-1201) 试算</strong>
                <span class="badge badge-neutral">江北机场智慧运维一期 (BJ-2026-1201)</span>
              </div>
              <div class="conv-tabs" role="tablist">
                <button type="button" class="conv-tab is-active">对话</button>
                <button type="button" class="conv-tab">决策研判</button>
              </div>
            </div>
          </div>
          <div class="hub-shell">
            <div class="card">
              <h3 class="card-title">会话顶栏保持干净的 2 个高频 Tab（对话 | 决策研判）</h3>
              <p class="note">全局配置不挤占单条交易的会话顶栏；任何时候想改资料来源或经营红线，直接点左下角带图标的「资料与配置」即可一步切入 1000px+ 满屏配置中心，改完右上角点「← 返回上次会话」瞬间回来。</p>
              <div><button type="button" class="btn btn-primary" data-action="open-hub">从当前会话体验一键跳入「资料与配置」 →</button></div>
            </div>
          </div>
        </main>
      `
    }

    const tabs: Array<{ id: HubTab; label: string; count?: string }> = [
      { id: 'sources', label: '常用资料接入', count: `${connectedCount() + 1}` },
      { id: 'lineage', label: '已读账本与血缘', count: `${V61_SNAPSHOT.lineage.tables.length + V61_SNAPSHOT.lineage.docs.length}` },
      { id: 'rules', label: '业务规则口径' },
      { id: 'advanced', label: '高级与 AI 代配' },
    ]
    const returnLabel = state.lastNonConfigSurface === 'session' ? '← 返回上次会话' : '← 返回本周三问'
    return `
      <main class="dsh-main" data-testid="deals-config-hub">
        <div class="hub-shell">
          <header class="hub-head">
            <div>
              <div class="hub-title-row">
                <h1 class="hub-title">资料与配置中心</h1>
                <span class="badge badge-ok">${ICONS.lock} 只读边界保护中</span>
              </div>
              <p class="hub-sub">满屏工作区 · 统一管理资料来源、已读血缘、业务红线口径与高级只读接入，告别 530px 窄弹窗。</p>
            </div>
            <div class="hub-head-actions">
              <button type="button" class="btn" data-action="return-prev">${returnLabel}</button>
            </div>
          </header>

          <nav class="hub-tabs" role="tablist" aria-label="资料与配置分区">
            ${tabs.map((t) => `
              <button
                type="button"
                role="tab"
                class="hub-tab${state.hubTab === t.id ? ' is-active' : ''}"
                aria-selected="${state.hubTab === t.id ? 'true' : 'false'}"
                data-testid="hub-tab-${t.id}"
                data-action="switch-tab"
                data-tab="${t.id}"
              >
                <span>${esc(t.label)}</span>
                ${t.count ? `<span class="hub-tab-count tabular">${esc(t.count)}</span>` : ''}
              </button>
            `).join('')}
          </nav>

          ${state.hubTab === 'sources' ? renderTabSources() : ''}
          ${state.hubTab === 'lineage' ? renderTabLineage() : ''}
          ${state.hubTab === 'rules' ? renderTabRules() : ''}
          ${state.hubTab === 'advanced' ? renderTabAdvanced() : ''}
        </div>
      </main>
    `
  }

  function renderSlimSettingsModal(): string {
    if (!state.settingsModalOpen) return ''
    return `
      <div class="modal-backdrop" data-testid="slim-settings-modal">
        <div class="settings-modal" role="dialog" aria-modal="true" aria-label="设置">
          <div class="settings-head">
            <span>设置（瘦身版对照 · 原生 780px 宽度）</span>
            <button type="button" class="btn btn-ghost" data-action="close-settings-modal">✕</button>
          </div>
          <div class="settings-body">
            <div class="settings-nav">
              <div class="settings-nav-item is-active">⚙ 生意管家</div>
              <div class="settings-nav-item">通用设置</div>
              <div class="settings-nav-item">模型</div>
              <div class="settings-nav-item">Agent 预设</div>
              <div class="settings-nav-item">远程连接</div>
            </div>
            <div class="settings-pane">
              <div class="card card-white">
                <div class="card-head">
                  <h3 class="card-title">资料与配置已升级至全幅工作区</h3>
                  <span class="badge badge-ok">只读保护</span>
                </div>
                <p class="note">已读 ${V61_SNAPSHOT.lineage.tables.length} 张经营账表 · ${V61_SNAPSHOT.lineage.docs.length} 份沟通原件 · ${connectedCount()} 个云端资料源。为避免在窄弹窗里挤压表格或双层套弹窗，所有接入、血缘、规则与高级配置统一在全幅「资料与配置中心」管理。</p>
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
                  <button type="button" class="btn btn-primary" data-testid="slim-settings-jump-btn" data-action="jump-from-settings" data-tab="sources">打开全幅「资料与配置中心」 →</button>
                  <button type="button" class="btn" data-action="jump-from-settings" data-tab="lineage">已读血缘</button>
                  <button type="button" class="btn" data-action="jump-from-settings" data-tab="rules">业务规则</button>
                  <button type="button" class="btn" data-action="jump-from-settings" data-tab="advanced">高级与 AI 代配</button>
                </div>
              </div>
              <div class="kpi-grid tabular" style="grid-template-columns:repeat(2,minmax(0,1fr));">
                <div class="kpi-card"><span class="kpi-label">经营账表</span><strong class="kpi-val">${V61_SNAPSHOT.lineage.tables.length}</strong></div>
                <div class="kpi-card"><span class="kpi-label">沟通纪要与原件</span><strong class="kpi-val">${V61_SNAPSHOT.lineage.docs.length}</strong></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `
  }

  function render(): void {
    document.documentElement.setAttribute('data-theme', state.theme)
    rootEl!.innerHTML = `
      <div class="proto-bar">
        <div class="proto-bar-left">
          <span class="proto-pill">V6.1 HTML 底站</span>
          <span class="note">左下角图标直达 · 满屏 4 Tab 配置中心 · 零外部请求（直连真引擎）</span>
        </div>
        <div class="proto-bar-right">
          <button type="button" class="proto-ctrl-btn${state.emptyMode ? ' is-on' : ''}" data-action="toggle-empty">${state.emptyMode ? '冷启动空态' : '演示数据态'}</button>
          <button type="button" class="proto-ctrl-btn${state.rail ? ' is-on' : ''}" data-action="toggle-rail">${state.rail ? '展开侧栏 (256px)' : '收起窄轨 (60px)'}</button>
          <button type="button" class="proto-ctrl-btn${state.settingsModalOpen ? ' is-on' : ''}" data-action="open-settings-modal">对比：瘦身版设置弹窗</button>
          <button type="button" class="proto-ctrl-btn" data-action="toggle-theme">${state.theme === 'light' ? '深色模式' : '浅色模式'}</button>
        </div>
      </div>
      <div class="dsh-frame">
        ${renderSidebar()}
        ${renderMain()}
      </div>
      ${renderSlimSettingsModal()}
    `
  }

  rootEl.addEventListener('click', (ev) => {
    const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]')
    if (!target) return
    const action = target.dataset.action
    if (action === 'toggle-theme') {
      state.theme = state.theme === 'light' ? 'dark' : 'light'
    } else if (action === 'toggle-rail') {
      state.rail = !state.rail
    } else if (action === 'toggle-empty') {
      state.emptyMode = !state.emptyMode
    } else if (action === 'toggle-vendor-brief') {
      state.vendorBriefOpen = !state.vendorBriefOpen
    } else if (action === 'toggle-alias') {
      state.aliasConfirmed = !state.aliasConfirmed
    } else if (action === 'set-conflict-pref') {
      state.conflictPref = (target.dataset.pref as 'prefer-newer-verified' | 'prefer-local') || 'prefer-newer-verified'
    } else if (action === 'open-hub') {
      if (state.surface !== 'config-hub') state.lastNonConfigSurface = state.surface
      state.surface = 'config-hub'
    } else if (action === 'go-home') {
      state.surface = 'home'
      state.lastNonConfigSurface = 'home'
    } else if (action === 'go-session') {
      state.surface = 'session'
      state.lastNonConfigSurface = 'session'
    } else if (action === 'return-prev') {
      state.surface = state.lastNonConfigSurface
    } else if (action === 'switch-tab') {
      const tab = target.dataset.tab as HubTab
      if (tab) { state.surface = 'config-hub'; state.hubTab = tab }
    } else if (action === 'toggle-connector') {
      const id = target.dataset.id
      state.connectors = state.connectors.map((c) => (c.id === id ? { ...c, connected: !c.connected } : c))
    } else if (action === 'toggle-offline') {
      state.offlineMode = !state.offlineMode
    } else if (action === 'reset-rules') {
      state.rulesDraft = {
        highConfidenceMin: formatBpsAsPercentInput(eff.highConfidenceMinBps),
        floorMargin: formatBpsAsPercentInput(eff.quote.floorMarginBps),
        targetMargin: formatBpsAsPercentInput(eff.quote.targetMarginBps),
        stagnationDays: String(eff.risk.stagnationDays),
      }
      state.copiedRules = false
    } else if (action === 'copy-rules') {
      state.copiedRules = true
    } else if (action === 'set-adv-mode') {
      state.advMode = (target.dataset.mode as AdvMode) || 'ai'
    } else if (action === 'set-it-tab') {
      state.itTab = (target.dataset.it as ItSubTab) || 'mapping'
    } else if (action === 'set-unit') {
      state.mappingUnit = (target.dataset.unit as 'wan' | 'yuan') || 'wan'
    } else if (action === 'apply-proposal') {
      state.proposalApplied = true
    } else if (action === 'undo-proposal') {
      state.proposalApplied = false
    } else if (action === 'send-ai') {
      const text = state.aiInput.trim()
      if (text) {
        if (detectPlaintextSecret(text)) {
          state.aiSecretError = '已在本地拦下疑似明文密钥，零字节发往模型。请仅填写安全凭据引用名（例如 FIN_MCP_TOKEN）。'
        } else {
          state.aiSecretError = null
          state.aiMessages = [...state.aiMessages, { role: 'user', text }, { role: 'assistant', text: '已按只读边界核对需求并更新方案卡，请确认无误后点击生效。' }]
          state.aiInput = ''
        }
      }
    } else if (action === 'open-settings-modal') {
      state.settingsModalOpen = true
    } else if (action === 'close-settings-modal') {
      state.settingsModalOpen = false
    } else if (action === 'jump-from-settings') {
      state.settingsModalOpen = false
      state.surface = 'config-hub'
      state.hubTab = (target.dataset.tab as HubTab) || 'sources'
    }
    render()
  })

  rootEl.addEventListener('input', (ev) => {
    const inp = ev.target as HTMLInputElement | null
    if (!inp) return
    const ruleKey = inp.dataset.rule as keyof typeof state.rulesDraft | undefined
    if (ruleKey && ruleKey in state.rulesDraft) {
      state.rulesDraft[ruleKey] = inp.value
      state.copiedRules = false
      render()
      const restored = rootEl.querySelector<HTMLInputElement>(`[data-rule="${ruleKey}"]`)
      if (restored) { restored.focus(); restored.setSelectionRange(restored.value.length, restored.value.length) }
      return
    }
    if (inp.dataset.testid === 'adv-ai-input') {
      state.aiInput = inp.value
    }
  })

  render()
}
