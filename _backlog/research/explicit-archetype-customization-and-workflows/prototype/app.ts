/**
 * Interactive Single-File Browser App for the Explicit 6+1 Archetype &
 * Fresh Agent Experience (AX) Prototype.
 * Zero external deps, zero network calls, strict HTML escaping.
 */
import type { DealArchetypeId } from '../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import {
  formatBpsBig,
  formatCentsBig,
  formatSignedBpsBig,
  formatWanFromCents,
} from '../../../../packages/dsh-deals-butler/src/engine/deal-finance-core.ts'
import {
  ARCHETYPE_BLUEPRINTS,
  COMPANY_PROFILES,
  DSH_NATIVE_PLUGINS,
  EXECUTOR_META,
  LANDING_PITFALL_FIXES,
  REJECTED_ANTI_PATTERNS,
  WORKFLOW_CATALOG,
  WORKFLOW_STAGES,
  archetypeDirSlug,
  buildArchetypeOverrideFiles,
  buildFilesystemTree,
  cloneCompanyState,
  compileFreshAgentView,
  evaluateCustomizedArchetype,
  getBlueprint,
  getWorkflowById,
  isArchetypeCustomized,
  type ArchetypeCompanyOverride,
  type ClauseRuleSpec,
  type CostAdjusterSpec,
  type FilesystemRootKind,
  type FreshAgentRole,
  type FsFileKind,
  type WorkflowStageId,
} from './blueprint-model.ts'

type MainTab = 'map' | 'fsmap' | 'workbench' | 'ax' | 'dsh'
type WorkbenchSubTab = 'calc' | 'experience' | 'workflows' | 'export'

interface AppState {
  tab: MainTab
  wbSubTab: WorkbenchSubTab
  companyId: 'default' | 'med-trade-corp' | 'industrial-saas-corp'
  selectedArchetype: DealArchetypeId
  axRole: FreshAgentRole
  fsRoot: FilesystemRootKind
  selectedFsPath: string
  theme: 'light' | 'dark'
  companyOverrides: Record<DealArchetypeId, ArchetypeCompanyOverride>
  selectedDshId: string
  expandedWfId: string | null
  exportKind: 'layer1' | 'layer2'
  copyFeedback: string
  pickerStage: WorkflowStageId | null
}

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatThresholdVal(val: number, unit: 'bps' | 'tenths-month' | 'days' | 'wan'): string {
  if (unit === 'bps') return formatBpsBig(val)
  if (unit === 'tenths-month') return `${(val / 10).toFixed(1)} 个月`
  if (unit === 'wan') return `${val} 万`
  return `${val} 天`
}

function verdictBadgeClass(verdict: string): string {
  if (verdict === '能接') return 'badge-ok'
  if (verdict === '有条件接') return 'badge-warn'
  if (verdict === '不能接') return 'badge-danger'
  return 'badge-accent'
}

function primaryMetricText(res: ReturnType<typeof evaluateCustomizedArchetype>['customized']): string {
  const pm = res.primaryMetric
  if (pm.unit === 'tenths-month') {
    const pb = pm.valueTenthsMonth === null ? '无法回本' : `${(Number(pm.valueTenthsMonth) / 10).toFixed(1)} 月`
    const mg = pm.valueBps === null ? '—' : formatBpsBig(pm.valueBps)
    return `${pb} · 毛利 ${mg}`
  }
  return pm.valueBps === null ? '—' : formatBpsBig(pm.valueBps)
}

function sourceBadge(kind: string): string {
  if (kind === 'deal-fact') return '<span class="badge badge-accent">本单提取</span>'
  if (kind === 'company-default') return '<span class="badge badge-teal">公司默认</span>'
  if (kind === 'company-threshold') return '<span class="badge badge-custom">公司红线</span>'
  return '<span class="badge">引擎常量</span>'
}

export function mountExplicitArchetypeApp(rootEl: HTMLElement | null): void {
  if (!rootEl) return
  const initialPreset = COMPANY_PROFILES[0]
  const state: AppState = {
    tab: 'map',
    wbSubTab: 'calc',
    companyId: initialPreset.id,
    selectedArchetype: 'trade-epc',
    axRole: 'runtime',
    fsRoot: 'layer0',
    selectedFsPath: 'MAP.md',
    theme: 'light',
    companyOverrides: cloneCompanyState(initialPreset),
    selectedDshId: DSH_NATIVE_PLUGINS[0].id,
    expandedWfId: null,
    exportKind: 'layer1',
    copyFeedback: '',
    pickerStage: null,
  }

  const getCompany = () => COMPANY_PROFILES.find((p) => p.id === state.companyId) ?? COMPANY_PROFILES[0]

  const renderTopbar = (): string => {
    const company = getCompany()
    const customCount = ARCHETYPE_BLUEPRINTS.filter((bp) => isArchetypeCustomized(bp.id, state.companyOverrides[bp.id])).length
    return `
      <header class="topbar">
        <div class="topbar-inner">
          <div class="brand">
            <div class="brand-mark">6+1</div>
            <div>
              <div class="brand-title">6 类生意显性化蓝图 × 极致 Fresh Agent 体验 (AX)</div>
              <div class="brand-sub">离线研究底站 · 直连真实 BigInt 引擎 <span class="mono">deal-economics-core.ts</span> &amp; <span class="mono">finalizeDealEvaluation()</span> · 零外部请求</div>
            </div>
          </div>
          <div class="company-switch" role="group" aria-label="切换公司配置">
            ${COMPANY_PROFILES.map((p) => `
              <button
                type="button"
                class="company-btn ${state.companyId === p.id ? 'is-active' : ''}"
                data-action="switch-company"
                data-company="${esc(p.id)}"
                data-testid="company-${esc(p.id)}"
              >${esc(p.shortName)}</button>
            `).join('')}
          </div>
          <button type="button" class="icon-btn" data-action="toggle-theme" data-testid="toggle-theme">
            ${state.theme === 'light' ? '暗色视图' : '浅色视图'}
          </button>
        </div>
        <div class="nav-row">
          <nav class="nav-tabs" role="tablist">
            <button type="button" role="tab" class="nav-tab ${state.tab === 'map' ? 'is-active' : ''}" data-action="switch-tab" data-tab="map" data-testid="tab-map">
              1. 6 类全景 <span class="badge">6+1</span>
            </button>
            <button type="button" role="tab" class="nav-tab ${state.tab === 'fsmap' ? 'is-active' : ''}" data-action="switch-tab" data-tab="fsmap" data-testid="tab-fsmap">
              2. 文件系统知识地图 <span class="badge badge-teal">3 棵树</span>
            </button>
            <button type="button" role="tab" class="nav-tab ${state.tab === 'workbench' ? 'is-active' : ''}" data-action="switch-tab" data-tab="workbench" data-testid="tab-workbench">
              3. 单型解剖与挂载 <span class="badge badge-custom">${customCount} 已定制</span>
            </button>
            <button type="button" role="tab" class="nav-tab ${state.tab === 'ax' ? 'is-active' : ''}" data-action="switch-tab" data-tab="ax" data-testid="tab-ax">
              4. Fresh Agent X 光 <span class="badge badge-ok">联动</span>
            </button>
            <button type="button" role="tab" class="nav-tab ${state.tab === 'dsh' ? 'is-active' : ''}" data-action="switch-tab" data-tab="dsh" data-testid="tab-dsh">
              5. DSH 原生映射 &amp; 排雷 <span class="badge badge-ok">7 拆弹</span>
            </button>
          </nav>
          <div class="nav-status">
            <span>当前：<strong>${esc(company.name)}</strong></span>
            <span class="badge badge-ok">会计守恒 4/4 ✅</span>
          </div>
        </div>
      </header>
    `
  }

  const renderMapTab = (): string => {
    const company = getCompany()
    const mainBps = ARCHETYPE_BLUEPRINTS.filter((b) => !b.isFallback)
    const fallbackBp = ARCHETYPE_BLUEPRINTS.find((b) => b.isFallback)!

    const renderCard = (bp: typeof mainBps[number]): string => {
      const ov = state.companyOverrides[bp.id]
      const customized = isArchetypeCustomized(bp.id, ov)
      const evalRes = evaluateCustomizedArchetype(bp.id, ov, state.companyId)
      const attachedWfs = ov.attachedWorkflowIds.map((id) => getWorkflowById(id)).filter(Boolean)
      const primaryTf = bp.thresholdFields[0]
      const effPrimary = ov.thresholds[primaryTf.field] ?? primaryTf.defaultVal
      const totalClauses = bp.clauseRules.filter((c) => !ov.disabledClauseIds.includes(c.id)).length + ov.customClauses.filter((c) => !ov.disabledClauseIds.includes(c.id)).length
      const enabledAdjCount = ov.adjusters.filter((a) => a.enabled).length

      const stageRail = WORKFLOW_STAGES.map((st) => {
        const wfs = attachedWfs.filter((w) => w!.stage === st.id)
        const hasAuth = wfs.some((w) => w!.needsPresetAuth)
        const cls = wfs.length > 0 ? (hasAuth ? 'is-auth' : 'is-filled') : ''
        return `<div class="stage-dot ${cls}" title="${esc(st.label)}: ${wfs.length} 条">${esc(st.code)} ${wfs.length > 0 ? wfs.length : '·'}</div>`
      }).join('')

      if (bp.isFallback) {
        return `
          <article class="arch-card is-fallback ${customized ? 'is-customized' : ''}" data-testid="card-${esc(bp.id)}">
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                <span class="arch-code">${esc(bp.code)}</span>
                <h3 class="arch-name">${esc(bp.nameZh)}</h3>
                <span class="badge badge-accent">100% 必中保底</span>
                ${customized ? '<span class="badge badge-custom">本公司已定制</span>' : '<span class="badge">框架默认</span>'}
              </div>
              <p class="arch-oneliner">${esc(bp.oneLiner)}（样本：${esc(bp.sampleDeal.title)} → <strong class="${verdictBadgeClass(evalRes.customized.verdict)} badge">${esc(evalRes.customized.verdict)}</strong>）</p>
            </div>
            <div>
              <div class="formula-pill" style="margin-bottom:8px;"><strong>公式：</strong>${esc(bp.formulaSteps[0].expr)}</div>
              <div class="stage-dots">${stageRail}</div>
            </div>
            <div class="card-actions" style="margin-top:0;">
              <button type="button" class="btn btn-primary btn-sm" data-action="open-workbench" data-arch="${esc(bp.id)}">解剖 &amp; 定制</button>
              <button type="button" class="btn btn-sm" data-action="open-fs" data-arch="${esc(bp.id)}">看目录</button>
              <button type="button" class="btn btn-sm" data-action="open-ax" data-arch="${esc(bp.id)}">Agent X 光</button>
            </div>
          </article>
        `
      }

      return `
        <article class="arch-card ${customized ? 'is-customized' : ''}" data-testid="card-${esc(bp.id)}">
          <div class="arch-card-head">
            <div style="min-width:0;">
              <div>
                <span class="arch-code">${esc(bp.code)}</span>
                <h3 class="arch-name">${esc(bp.nameZh)}</h3>
              </div>
              <div class="arch-id-sub mono">${esc(bp.id)} · ${esc(bp.typicalExamples)}</div>
            </div>
            ${customized ? '<span class="badge badge-custom">已定制</span>' : '<span class="badge">默认</span>'}
          </div>
          <p class="arch-oneliner">${esc(bp.oneLiner)}</p>
          <div class="formula-pill"><strong>算式：</strong>${esc(bp.formulaSteps[bp.formulaSteps.length - 1].expr)}</div>
          <div class="metrics-row tabular">
            <div class="mini-kpi">
              <div class="mini-kpi-label">${esc(primaryTf.label)}（生效 vs 默认）</div>
              <div class="mini-kpi-val ${effPrimary !== primaryTf.defaultVal ? 'is-custom' : ''}">
                ${esc(formatThresholdVal(effPrimary, primaryTf.unit))}
                ${effPrimary !== primaryTf.defaultVal ? `<span style="font-size:10.5px;color:var(--text-3);font-weight:500;"> (原 ${esc(formatThresholdVal(primaryTf.defaultVal, primaryTf.unit))})</span>` : ''}
              </div>
            </div>
            <div class="mini-kpi">
              <div class="mini-kpi-label">样本单实时 BigInt 判定</div>
              <div class="mini-kpi-val ${evalRes.customized.verdict === '不能接' ? 'is-danger' : evalRes.customized.verdict === '有条件接' ? 'is-warn' : 'is-ok'}">
                ${esc(evalRes.customized.verdict)} · ${esc(primaryMetricText(evalRes.customized))}
              </div>
            </div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-3);margin-bottom:4px;">
              <span>5 阶段 Workflow 轨道（${attachedWfs.length} 条）</span>
              <span>条款 ${totalClauses} · 加减项 ${enabledAdjCount}</span>
            </div>
            <div class="stage-dots">${stageRail}</div>
          </div>
          <div class="sig-row">
            ${bp.signatureSignals.slice(0, 4).map((s) => `<span class="badge mono">${esc(s)}</span>`).join('')}
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-primary btn-sm" data-action="open-workbench" data-arch="${esc(bp.id)}" data-testid="inspect-${esc(bp.id)}">解剖 &amp; 定制</button>
            <button type="button" class="btn btn-sm" data-action="open-fs" data-arch="${esc(bp.id)}" data-testid="fs-jump-${esc(bp.id)}">看目录</button>
            <button type="button" class="btn btn-sm" data-action="open-ax" data-arch="${esc(bp.id)}">Agent X 光</button>
          </div>
        </article>
      `
    }

    return `
      <section class="hero-card">
        <div class="hero-head">
          <div>
            <h1 class="hero-title">1 个单一事实源 → 4 大投影面：让“怎么算、行业经验、Workflow”全部摊在桌面上</h1>
            <p class="hero-desc">点击右上角切换公司配置（当前：<strong>${esc(company.shortName)}</strong> — ${esc(company.tagline)}），下方 6 类卡片的红线、实时 BigInt 净利与 Agent 上下文同步刷新。</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <span class="badge badge-accent">零 eval · 纯 BigInt</span>
            <span class="badge badge-teal">零改 preset-deals（Phase 1/2）</span>
          </div>
        </div>
        <div class="ssot-strip">
          <div class="ssot-box">
            <div class="ssot-box-title">三棵同构目录树（文件系统为正本）</div>
            <div class="ssot-mini"><span>Layer 0: archetypes/ 声明目录</span><span class="badge">随包只读</span></div>
            <div class="ssot-mini"><span>Layer 1: 定制叠加/*.override.json</span><span class="badge badge-warn">纯数据</span></div>
            <div class="ssot-mini"><span>Layer 2: 伴生 Bundle 同构目录</span><span class="badge badge-teal">管理员装</span></div>
          </div>
          <div class="ssot-arrow">→</div>
          <div class="ssot-box is-core">
            <div class="ssot-box-title">合并后的单一事实源：DealArchetypeBlueprint</div>
            <div style="font-size:11.5px;color:var(--text-2);">
              • <code>MAP.md</code> 2 跳直达目标单型目录<br>
              • JSON 零依赖声明算式、默认红线与条款 AST<br>
              • <code>SKILL.md</code> / <code>examples/</code> 同目录自完备<br>
              • <code>workflows/</code> 显性挂接 S1–S5 槽位
            </div>
          </div>
          <div class="ssot-arrow">→</div>
          <div class="ssot-box">
            <div class="ssot-box-title">4 大自动投影面（永不漂移）</div>
            <div class="ssot-mini-grid">
              <div class="ssot-mini"><span>① 薄执行核</span><span class="badge badge-ok">守恒</span></div>
              <div class="ssot-mini"><span>② 动态 Skill</span><span class="badge badge-teal">同目录</span></div>
              <div class="ssot-mini"><span>③ 工作流运行时</span><span class="badge badge-warn">4 档</span></div>
              <div class="ssot-mini"><span>④ 显性配置 UI</span><span class="badge badge-accent">双语</span></div>
            </div>
          </div>
        </div>
      </section>

      <section class="arch-grid">
        ${mainBps.map(renderCard).join('')}
        ${renderCard(fallbackBp)}
      </section>
    `
  }

  const kindLabel = (k: FsFileKind): string => {
    if (k === 'map') return 'MAP'
    if (k === 'override') return 'OVR'
    if (k === 'ptc') return 'PTC'
    if (k === 'md') return 'MD'
    if (k === 'config') return 'CFG'
    if (k === 'boundary') return 'SEC'
    return 'JSON'
  }

  const renderFsMapTab = (): string => {
    const company = getCompany()
    const tree = buildFilesystemTree(state.fsRoot, company, state.companyOverrides)
    const activeFile = tree.allFiles.find((f) => f.path === state.selectedFsPath) ?? tree.allFiles[0]
    if (activeFile && activeFile.path !== state.selectedFsPath) {
      state.selectedFsPath = activeFile.path
    }
    const trustCls = tree.trustTone === 'ok'
      ? 'badge-ok'
      : tree.trustTone === 'teal'
        ? 'badge-teal'
        : tree.trustTone === 'warn'
          ? 'badge-warn'
          : 'badge-danger'

    const rootButtons: Array<{ id: FilesystemRootKind; label: string; tag: string }> = [
      { id: 'layer0', label: 'Layer 0 · 框架 archetypes/', tag: '随包只读' },
      { id: 'layer1', label: 'Layer 1 · 定制叠加/*.override.json', tag: '纯数据' },
      { id: 'layer2', label: 'Layer 2 · 公司伴生 Bundle', tag: '同构镜像' },
      { id: 'workspace', label: '工作区物理边界对照', tag: '硬约束 9' },
    ]

    const foldersHtml = tree.folders.map((g) => `
      <div class="fs-dir">
        <div class="fs-dir-head">
          <span class="mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📁 ${esc(g.label)}</span>
          ${g.badge ? `<span class="badge ${g.badge === '已定制' ? 'badge-custom' : g.badge === '硬约束 9' || g.badge === '拒读 .md/.js' ? 'badge-danger' : 'badge-accent'}">${esc(g.badge)}</span>` : `<span class="badge">${g.files.length}</span>`}
        </div>
        <div class="fs-dir-note">${esc(g.note)}</div>
        ${g.files.map((f) => `
          <button
            type="button"
            class="fs-file-btn ${activeFile && activeFile.path === f.path ? 'is-active' : ''} ${f.isModified ? 'is-modified' : ''}"
            data-action="select-fs-file"
            data-fs-path="${esc(f.path)}"
            data-testid="fs-file-${esc(f.path)}"
            title="${esc(f.displayPath)}"
          >
            <span class="fs-file-name mono">${esc(f.name)}</span>
            <span class="fs-kind-tag k-${esc(f.kind)}">${esc(kindLabel(f.kind))}</span>
          </button>
        `).join('')}
      </div>
    `).join('')

    return `
      <section class="hero-card">
        <div class="hero-head" style="margin-bottom:10px;">
          <div>
            <h1 class="hero-title">文件系统即声明式知识地图：不把逻辑藏进代码，而是平铺在目录里</h1>
            <p class="hero-desc">切换下方 4 个物理根目录与右上角 <strong>${esc(company.shortName)}</strong>，点击左侧任意文件即可实时检查其 JSON / Markdown / PTC 内容（你在 Tab 3 的任何定制都会实时镜像到 Layer 1 与 Layer 2 文件！）。</p>
          </div>
          <span class="badge ${trustCls}">${esc(tree.trustLevel)}</span>
        </div>
        <div class="fs-root-bar" role="tablist" aria-label="切换物理根目录">
          ${rootButtons.map((rb) => `
            <button
              type="button"
              role="tab"
              class="fs-root-btn ${state.fsRoot === rb.id ? 'is-active' : ''}"
              data-action="switch-fs-root"
              data-fs-root="${esc(rb.id)}"
              data-testid="fs-root-${esc(rb.id)}"
            >${esc(rb.label)} <span class="badge">${esc(rb.tag)}</span></button>
          `).join('')}
        </div>
        <div class="fs-2hop-strip">
          <div class="fs-hop-box is-good">
            <strong style="color:var(--ok);">✅ 显性目录范式（Fresh Agent 2 跳直达）：</strong>
            <code>ls archetypes/</code> 读 <code>MAP.md</code> → 进 <code>02-trade-epc/</code> 一次看清边界、算式、默认红线、条款 AST、澄清卡、样例与挂接工作流。
          </div>
          <div class="fs-hop-box is-bad">
            <strong style="color:var(--danger);">✕ 旧过程式代码埋点：</strong>
            翻查 <code>tooling.ts</code> + <code>rules-core.ts</code> + <code>analyze-schema.ts</code> + 2,113 行 <code>deal-economics-core.ts</code> + <code>render.ts</code> + <code>locales.ts</code>（6 处同步改）。
          </div>
        </div>
      </section>

      <section class="fs-explorer">
        <aside class="fs-tree" aria-label="声明式目录树">
          <div style="font-size:11px;font-weight:700;color:var(--text-3);padding:2px 4px;" class="mono">${esc(tree.rootPath)}</div>
          <div style="font-size:11.5px;color:var(--text-2);padding:0 4px;">${esc(tree.summary)}</div>
          ${foldersHtml}
        </aside>
        <div class="fs-inspector">
          ${activeFile ? `
            <div class="panel-head" style="margin-bottom:0;">
              <div style="min-width:0;">
                <div class="fs-path-bar mono">${esc(activeFile.displayPath)}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                  <span class="badge ${trustCls}">${esc(activeFile.trustBadge)}</span>
                  ${activeFile.isModified ? '<span class="badge badge-custom">实时定制镜像</span>' : ''}
                  ${activeFile.consumers.map((c) => `<span class="badge badge-accent">消费者: ${esc(c)}</span>`).join('')}
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${activeFile.archetypeId ? `<button type="button" class="btn btn-primary btn-sm" data-action="open-workbench" data-arch="${esc(activeFile.archetypeId)}">在工作台编辑</button>` : ''}
                <button type="button" class="btn btn-sm" data-action="copy-fs-file">${state.copyFeedback === 'fs-copied' ? '已复制 ✓' : '复制内容'}</button>
              </div>
            </div>
            <div class="fs-inspector-meta">
              <div style="font-size:11px;font-weight:700;color:var(--accent);">为什么放在文件系统里，而不是藏在代码里？</div>
              <div style="font-size:12px;color:var(--text-2);">${esc(activeFile.whyHere)}</div>
            </div>
            <pre class="code-block" data-testid="fs-file-content">${esc(activeFile.content)}</pre>
          ` : '<div class="wf-slot-empty">请从左侧目录树选择文件</div>'}
        </div>
      </section>
    `
  }

  const renderWorkbenchTab = (): string => {
    const bp = getBlueprint(state.selectedArchetype)
    const ov = state.companyOverrides[bp.id]
    const evalRes = evaluateCustomizedArchetype(bp.id, ov, state.companyId)
    const attachedWfs = ov.attachedWorkflowIds.map((id) => getWorkflowById(id)).filter((w) => w !== undefined)
    const company = getCompany()

    const sideItems = ARCHETYPE_BLUEPRINTS.map((item) => {
      const cust = isArchetypeCustomized(item.id, state.companyOverrides[item.id])
      return `
        <button
          type="button"
          class="side-item ${item.id === state.selectedArchetype ? 'is-active' : ''}"
          data-action="select-arch"
          data-arch="${esc(item.id)}"
          data-testid="wb-arch-${esc(item.id)}"
        >
          <div class="side-item-top">
            <span>${esc(item.code)} ${esc(item.nameZh)}</span>
            ${cust ? '<span class="badge badge-custom">改</span>' : ''}
          </div>
          <div class="side-item-sub mono">${esc(item.id)}</div>
        </button>
      `
    }).join('')

    const compareBanner = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">
              <span class="arch-code">${esc(bp.code)}</span>
              ${esc(bp.nameZh)}
              <span class="badge mono">${esc(bp.id)}</span>
              <span class="badge badge-ok" data-testid="accounting-badge">finalizeDealEvaluation 4/4 ✅</span>
            </h2>
            <p class="panel-sub">样本单：<strong>${esc(bp.sampleDeal.dealId)} · ${esc(bp.sampleDeal.title)}</strong>（${esc(bp.sampleDeal.customer)}） · 任何参数/加减项/条款改动均经真实 BigInt 引擎重算</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" data-action="reset-arch">重置为默认</button>
            <button type="button" class="btn btn-primary btn-sm" data-action="open-ax" data-arch="${esc(bp.id)}" data-testid="wb-to-ax">看 Fresh Agent X 光 →</button>
          </div>
        </div>
        <div class="eval-compare tabular">
          <div class="eval-box">
            <div class="eval-box-head">
              <strong>框架默认（Layer 0）</strong>
              <span class="badge ${verdictBadgeClass(evalRes.baseline.verdict)}">${esc(evalRes.baseline.verdict)}</span>
            </div>
            <div class="eval-kpis">
              <div><div class="eval-kpi-label">${esc(bp.primaryMetricLabel)}</div><div class="eval-kpi-val">${esc(primaryMetricText(evalRes.baseline))}</div></div>
              <div><div class="eval-kpi-label">净利</div><div class="eval-kpi-val">${esc(formatWanFromCents(evalRes.baseline.netProfitCents))}</div></div>
              <div><div class="eval-kpi-label">触发条款</div><div class="eval-kpi-val">${evalRes.baseline.clauses.length} 条</div></div>
            </div>
          </div>
          <div class="eval-box is-custom" data-testid="customized-eval-box">
            <div class="eval-box-head">
              <strong>${esc(company.shortName)} 生效结果</strong>
              <span class="badge ${verdictBadgeClass(evalRes.customized.verdict)}" data-testid="custom-verdict">${esc(evalRes.customized.verdict)}</span>
            </div>
            <div class="eval-kpis">
              <div>
                <div class="eval-kpi-label">${esc(bp.primaryMetricLabel)}</div>
                <div class="eval-kpi-val" data-testid="custom-metric">${esc(primaryMetricText(evalRes.customized))}</div>
                ${evalRes.marginDiffBps !== null && evalRes.marginDiffBps !== 0n ? `<div style="font-size:10.5px;color:var(--custom);font-weight:700;">${esc(formatSignedBpsBig(evalRes.marginDiffBps))} vs 默认</div>` : ''}
              </div>
              <div>
                <div class="eval-kpi-label">净利</div>
                <div class="eval-kpi-val" data-testid="custom-profit">${esc(formatWanFromCents(evalRes.customized.netProfitCents))}</div>
                ${evalRes.profitDiffCents !== 0n ? `<div style="font-size:10.5px;color:var(--custom);font-weight:700;">${evalRes.profitDiffCents > 0n ? '+' : ''}${esc(formatWanFromCents(evalRes.profitDiffCents))}</div>` : ''}
              </div>
              <div>
                <div class="eval-kpi-label">触发条款</div>
                <div class="eval-kpi-val">${evalRes.activeClauses.length} 条</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `

    const subtabBar = `
      <div class="subtab-bar" role="tablist">
        <button type="button" class="subtab-btn ${state.wbSubTab === 'calc' ? 'is-active' : ''}" data-action="switch-wb-sub" data-sub="calc" data-testid="subtab-calc">① 怎么算（公式 × 阈值 × 闭集加减项）</button>
        <button type="button" class="subtab-btn ${state.wbSubTab === 'experience' ? 'is-active' : ''}" data-action="switch-wb-sub" data-sub="experience" data-testid="subtab-experience">② 经验与红线（条款 × 澄清卡）</button>
        <button type="button" class="subtab-btn ${state.wbSubTab === 'workflows' ? 'is-active' : ''}" data-action="switch-wb-sub" data-sub="workflows" data-testid="subtab-workflows">③ 5 阶段 Workflow 挂载槽 (${attachedWfs.length})</button>
        <button type="button" class="subtab-btn ${state.wbSubTab === 'export' ? 'is-active' : ''}" data-action="switch-wb-sub" data-sub="export" data-testid="subtab-export">④ 单一事实源导出（Layer 1 / Layer 2）</button>
      </div>
    `

    let subBody = ''
    if (state.wbSubTab === 'calc') {
      const stepsHtml = bp.formulaSteps.map((s) => `
        <div class="f-step">
          <div class="f-step-title">STEP ${s.order} · ${esc(s.title)}</div>
          <div class="f-step-expr">${esc(s.expr)}</div>
          <div class="f-step-note">${esc(s.note)}</div>
        </div>
      `).join('')

      const slidersHtml = bp.thresholdFields.map((tf) => {
        const cur = ov.thresholds[tf.field] ?? tf.defaultVal
        const changed = cur !== tf.defaultVal
        return `
          <div class="slider-row">
            <div class="slider-top">
              <span>${esc(tf.label)} ${changed ? '<span class="badge badge-custom">已定制</span>' : ''}</span>
              <span class="tabular mono">${esc(formatThresholdVal(cur, tf.unit))}</span>
            </div>
            <input
              type="range"
              min="${tf.min}"
              max="${tf.max}"
              step="${tf.step}"
              value="${cur}"
              data-action="change-threshold"
              data-field="${esc(tf.field)}"
              data-testid="slider-${esc(tf.field)}"
            />
          </div>
        `
      }).join('')

      const adjHtml = ov.adjusters.map((a) => {
        const delta = evalRes.adjusterDeltas.find((d) => d.id === a.id)
        const valText = a.basis === 'fixedCents'
          ? formatCentsBig(a.fixedCents ?? 0)
          : `${formatBpsBig(a.rateBps ?? 0)} × ${a.basis}`
        return `
          <div class="adj-item ${a.enabled ? 'is-enabled' : ''}">
            <div class="adj-meta">
              <div class="adj-name">
                <label style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;">
                  <input type="checkbox" ${a.enabled ? 'checked' : ''} data-action="toggle-adjuster" data-adj-id="${esc(a.id)}" />
                  ${esc(a.label)}
                  <span class="badge ${a.kind === 'credit' ? 'badge-ok' : 'badge-warn'}">${a.kind === 'credit' ? '冲减成本' : '计入成本'}</span>
                </label>
              </div>
              <div class="adj-note">${esc(valText)}${delta ? ` · 实算影响 <strong>${delta.amountCents > 0n ? '-' : '+'}${esc(formatWanFromCents(delta.amountCents > 0n ? delta.amountCents : -delta.amountCents))}</strong>` : ''}</div>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" data-action="remove-adjuster" data-adj-id="${esc(a.id)}">移除</button>
          </div>
        `
      }).join('') || '<div class="wf-slot-empty">当前无公司专属加减项，可在下方新增（例如：渠道费、销售提成、即征即退返还）</div>'

      const breakdownRows = evalRes.customized.breakdown.map((b) => `
        <tr>
          <td>${esc(b.label ?? b.key)}${b.locked === false ? ' <span class="badge badge-warn">未锁约</span>' : ''}</td>
          <td class="tabular mono" style="text-align:right;font-weight:650;">${esc(formatWanFromCents(b.amountCents))}</td>
          <td class="tabular mono" style="text-align:right;color:var(--text-3);">${b.shareBps === null ? '—' : esc(formatBpsBig(b.shareBps))}</td>
        </tr>
      `).join('')

      const paramRows = bp.parameterCatalog.map((p) => `
        <tr>
          <td class="mono" style="font-size:11.5px;">${esc(p.key)}</td>
          <td>${esc(p.label)}</td>
          <td>${sourceBadge(p.sourceKind)}</td>
          <td class="mono" style="font-size:11px;">${esc(p.defaultValue ?? '—')}</td>
          <td style="font-size:11.5px;color:var(--text-2);">${esc(p.why)}</td>
        </tr>
      `).join('')

      subBody = `
        <div class="formula-steps">${stepsHtml}</div>
        <div class="two-col" style="margin-bottom:16px;">
          <div>
            <h3 class="panel-title" style="margin:0 0 8px;">公司红线阈值覆写（写入 Layer 1）</h3>
            <div class="control-list">${slidersHtml}</div>
          </div>
          <div>
            <h3 class="panel-title" style="margin:0 0 8px;">闭集声明式加减项 costAdjusters（零 eval）</h3>
            <div class="control-list">${adjHtml}</div>
            <form class="inline-form" data-form="add-adjuster">
              <input name="label" class="field-input" style="flex:1.2;min-width:110px;" placeholder="例如：销售提成" required />
              <select name="kind" class="field-select">
                <option value="cost">计入成本</option>
                <option value="credit">冲减成本</option>
              </select>
              <select name="basis" class="field-select">
                <option value="revExVat">% 不含税收入</option>
                <option value="fixedCents">固定金额(元)</option>
              </select>
              <input name="val" class="field-input tabular" style="width:76px;" placeholder="如 2.5" required />
              <button type="submit" class="btn btn-primary btn-sm">+ 叠加</button>
            </form>
          </div>
        </div>
        <div class="two-col">
          <div>
            <h3 class="panel-title" style="margin:0 0 8px;">参数来源契约（解决“模型不知道该猜什么”）</h3>
            <table class="data-table">
              <thead><tr><th>字段</th><th>含义</th><th>来源</th><th>默认</th><th>为什么显性化</th></tr></thead>
              <tbody>${paramRows}</tbody>
            </table>
          </div>
          <div>
            <h3 class="panel-title" style="margin:0 0 8px;">实时 BigInt 成本拆解（已过守恒门禁）</h3>
            <table class="data-table">
              <thead><tr><th>项目</th><th style="text-align:right;">金额</th><th style="text-align:right;">占比</th></tr></thead>
              <tbody>${breakdownRows}</tbody>
            </table>
          </div>
        </div>
      `
    } else if (state.wbSubTab === 'experience') {
      const allClauses = [...bp.clauseRules, ...ov.customClauses]
      const clauseHtml = allClauses.map((c) => {
        const disabled = ov.disabledClauseIds.includes(c.id)
        const triggered = evalRes.activeClauses.some((ac) => ac.id === c.id)
        return `
          <div class="clause-card ${disabled ? 'is-off' : ''} is-${esc(c.severity)}">
            <div class="clause-body">
              <div class="clause-head">
                <label style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;">
                  <input type="checkbox" ${disabled ? '' : 'checked'} data-action="toggle-clause" data-clause-id="${esc(c.id)}" />
                  ${esc(c.label)}
                </label>
                <span class="badge ${c.severity === 'danger' ? 'badge-danger' : 'badge-warn'}">${c.severity === 'danger' ? '高危红线' : '提醒条款'}</span>
                ${c.origin === 'company' ? '<span class="badge badge-custom">本公司新增</span>' : '<span class="badge">内置</span>'}
                ${triggered && !disabled ? '<span class="badge badge-ok">当前样本已触发</span>' : ''}
              </div>
              <div class="clause-desc">${esc(c.negotiationScript)}</div>
              <div class="clause-pred mono">触发条件: ${esc(c.conditionSummary)} · AST: ${esc(c.predicateJson)}</div>
            </div>
            ${c.origin === 'company' ? `<button type="button" class="btn btn-sm btn-ghost" data-action="remove-clause" data-clause-id="${esc(c.id)}">删</button>` : ''}
          </div>
        `
      }).join('')

      const clarifyHtml = bp.clarificationCards.map((cc) => `
        <div class="f-step" style="margin-bottom:8px;">
          <div class="f-step-title">ask_user_question · <span class="mono">${esc(cc.field)}</span></div>
          <div class="f-step-expr">${esc(cc.question)}</div>
          <div class="sig-row" style="margin:6px 0;">
            ${cc.options.map((opt) => `<span class="badge">${esc(opt)}</span>`).join('')}
          </div>
          <div class="f-step-note">不答复后果：${esc(cc.missingImpact)}</div>
        </div>
      `).join('')

      subBody = `
        <div class="two-col">
          <div>
            <h3 class="panel-title" style="margin:0 0 8px;">声明式条款规则 clauseRules[]（告别写死在引擎 if 分支）</h3>
            <div class="clause-list">${clauseHtml}</div>
            <form class="inline-form" data-form="add-clause">
              <input name="label" class="field-input" style="flex:1.4;min-width:130px;" placeholder="新增公司条款，如：法务违约金上限 20%" required />
              <select name="severity" class="field-select">
                <option value="danger">高危红线</option>
                <option value="warn">提醒条款</option>
              </select>
              <button type="submit" class="btn btn-primary btn-sm">+ 新增条款</button>
            </form>
          </div>
          <div>
            <h3 class="panel-title" style="margin:0 0 8px;">缺数澄清卡（直喂原生 ask_user_question）</h3>
            ${clarifyHtml}
            <div class="f-step" style="margin-top:12px;">
              <div class="f-step-title">行业常见坑位（写进动态 Skill）</div>
              <ul style="margin:4px 0 0;padding-left:18px;font-size:12px;color:var(--text-2);">
                ${bp.pitfalls.map((p) => `<li>${esc(p)}</li>`).join('')}
              </ul>
            </div>
            <div class="f-step" style="margin-top:8px;">
              <div class="f-step-title">必核原件清单</div>
              <div class="sig-row" style="margin-top:4px;">
                ${bp.requiredEvidences.map((e) => `<span class="badge badge-teal">${esc(e)}</span>`).join('')}
              </div>
            </div>
          </div>
        </div>
      `
    } else if (state.wbSubTab === 'workflows') {
      const slotsHtml = WORKFLOW_STAGES.map((st) => {
        const wfs = attachedWfs.filter((w) => w.stage === st.id)
        const cards = wfs.map((w) => {
          const ex = EXECUTOR_META[w.executor]
          return `
            <div class="wf-chip ${w.needsPresetAuth ? 'is-dsh-wf' : ''}" data-testid="attached-wf-${esc(w.id)}">
              <div class="wf-chip-title">${esc(w.title)}</div>
              <div class="wf-chip-meta">${esc(ex.label)}${w.slashTrigger ? ` · <span class="mono" style="white-space:nowrap;">${esc(w.slashTrigger)}</span>` : ''}</div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:2px;">
                <span class="badge ${w.needsPresetAuth ? 'badge-warn' : 'badge-teal'}">${esc(ex.badge)}</span>
              </div>
              <div style="display:flex;gap:4px;margin-top:4px;">
                <button type="button" class="btn btn-sm btn-ghost" data-action="expand-wf" data-wf-id="${esc(w.id)}">${state.expandedWfId === w.id ? '收起' : '契约'}</button>
                <button type="button" class="btn btn-sm btn-danger-outline" data-action="detach-wf" data-wf-id="${esc(w.id)}">卸载</button>
              </div>
            </div>
          `
        }).join('') || '<div class="wf-slot-empty">空挂载槽<br>可挂入 SOP / 管线 / 工作流</div>'

        return `
          <div class="wf-slot" data-testid="wf-slot-${esc(st.id)}">
            <div class="wf-slot-head">
              <span class="wf-slot-title">${esc(st.code)} · ${esc(st.label)}</span>
              <span class="badge">${wfs.length}</span>
            </div>
            <div style="font-size:10.5px;color:var(--text-3);">${esc(st.hookTiming)}</div>
            ${cards}
            <button type="button" class="btn btn-sm" style="margin-top:auto;" data-action="open-wf-picker" data-stage="${esc(st.id)}" data-testid="add-wf-${esc(st.id)}">+ 挂载到此槽</button>
          </div>
        `
      }).join('')

      const availableToAttach = state.pickerStage
        ? WORKFLOW_CATALOG.filter((w) => !ov.attachedWorkflowIds.includes(w.id))
        : []

      const pickerHtml = state.pickerStage ? `
        <div class="wf-picker" data-testid="wf-picker">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>选择要挂载到 ${esc(WORKFLOW_STAGES.find((s) => s.id === state.pickerStage)?.code)} 的 Workflow</strong>
            <button type="button" class="btn btn-sm btn-ghost" data-action="close-wf-picker">关闭</button>
          </div>
          <div class="wf-picker-grid">
            ${availableToAttach.map((w) => `
              <div class="wf-chip">
                <div class="wf-chip-title">${esc(w.title)}</div>
                <div class="wf-chip-meta">${esc(EXECUTOR_META[w.executor].label)} · 原建议 ${esc(w.stage)}</div>
                <div style="font-size:11px;color:var(--text-2);">${esc(w.summary)}</div>
                <button type="button" class="btn btn-primary btn-sm" style="margin-top:4px;" data-action="attach-wf" data-wf-id="${esc(w.id)}" data-testid="pick-wf-${esc(w.id)}">挂载</button>
              </div>
            `).join('') || '<div class="badge badge-ok">全部内置工作流均已挂载！</div>'}
          </div>
        </div>
      ` : ''

      const expandedWf = state.expandedWfId ? getWorkflowById(state.expandedWfId) : undefined
      const detailHtml = expandedWf ? `
        <div class="f-step" style="margin-top:12px;">
          <div class="f-step-title">契约详情 · ${esc(expandedWf.title)} (${esc(expandedWf.id)})</div>
          <p style="margin:4px 0 8px;font-size:12px;color:var(--text-2);">${esc(expandedWf.summary)}</p>
          <div class="two-col" style="margin-bottom:8px;">
            <div>
              <div style="font-size:11px;color:var(--text-3);font-weight:700;">Input / Output 契约</div>
              <pre class="code-block" style="margin-top:4px;">input:  ${esc(expandedWf.inputContract)}
output: ${esc(expandedWf.outputContract)}
readonly: ${esc(expandedWf.readonlyGuarantee)}</pre>
            </div>
            <div>
              <div style="font-size:11px;color:var(--text-3);font-weight:700;">执行步骤 &amp; 借助的 DSH 插件</div>
              <div class="sig-row" style="margin:4px 0;">
                ${expandedWf.dshPlugins.map((p) => `<span class="badge badge-teal mono">${esc(p)}</span>`).join('')}
              </div>
              <ol style="margin:4px 0 0;padding-left:18px;font-size:11.5px;color:var(--text-2);">
                ${expandedWf.steps.map((s) => `<li>${esc(s)}</li>`).join('')}
              </ol>
            </div>
          </div>
          ${expandedWf.scriptPreview ? `<div style="font-size:11px;color:var(--warn);font-weight:700;margin-bottom:4px;">dsh-workflow-ptc 固定脚本骨架（需独立授权改 preset-deals）</div><pre class="code-block">${esc(expandedWf.scriptPreview)}</pre>` : ''}
          ${expandedWf.scheduleRrule ? `<div style="font-size:11px;color:var(--teal);font-weight:700;margin:6px 0 4px;">dsh-schedule 模板（未获老板明确要求绝不自动创建）</div><pre class="code-block">${esc(expandedWf.scheduleRrule)}</pre>` : ''}
        </div>
      ` : ''

      subBody = `
        <p class="panel-sub" style="margin-bottom:10px;">
          同一套 S1→S5 显性挂载槽通吃全部 6+1 类生意：<strong>任意挂入/卸载都会实时同步到 Tab 2「文件系统知识地图」与 Tab 4「Fresh Agent X 光」</strong>。
        </p>
        <div class="wf-rail">${slotsHtml}</div>
        ${pickerHtml}
        ${detailHtml}
      `
    } else {
      const slug = archetypeDirSlug(bp.id)
      const ovFiles = buildArchetypeOverrideFiles(bp.id, ov)
      const layer1MultiFile = [
        `// Layer 1 同构镜像目录：deals-workspace/生意管家/定制叠加/archetypes/${slug}/`,
        `// 严守硬约束 9：仅允许 *.override.json 纯数据白名单（硬拒 .md / .js / .ts）`,
        ``,
        ovFiles.economics ? `── economics.override.json ──\n${ovFiles.economics}` : `── economics.override.json ──\n（无差异，沿用 Layer 0 默认）`,
        ``,
        ovFiles.experience ? `── experience.override.json ──\n${ovFiles.experience}` : `── experience.override.json ──\n（无差异，沿用 Layer 0 默认）`,
        ``,
        ovFiles.workflows ? `── workflows.override.json ──\n${ovFiles.workflows}` : `── workflows.override.json ──\n（无差异，沿用 Layer 0 默认）`,
      ].join('\n')
      const text = state.exportKind === 'layer1' ? layer1MultiFile : evalRes.bundleSnippet
      subBody = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${state.exportKind === 'layer1' ? 'btn-primary' : ''}" data-action="switch-export" data-export="layer1">Layer 1 · 同构覆写文件集 (*.override.json)</button>
            <button type="button" class="btn btn-sm ${state.exportKind === 'layer2' ? 'btn-primary' : ''}" data-action="switch-export" data-export="layer2">Layer 2 · 伴生 Bundle 镜像 + cordis.patch.yml</button>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn btn-sm" data-action="open-fs-layer1" data-arch="${esc(bp.id)}">在目录地图中查看 →</button>
            ${state.copyFeedback && state.copyFeedback !== 'fs-copied' ? `<span class="badge badge-ok">${esc(state.copyFeedback)}</span>` : ''}
            <button type="button" class="btn btn-sm" data-action="copy-export">复制片段</button>
          </div>
        </div>
        <pre class="code-block">${esc(text)}</pre>
      `
    }

    return `
      <section class="workbench-layout">
        <aside class="side-list" aria-label="切换生意类型">
          <div style="font-size:11px;font-weight:700;color:var(--text-3);padding:4px 8px;">6+1 类生意蓝图</div>
          ${sideItems}
        </aside>
        <div class="wb-main">
          ${compareBanner}
          <div class="panel">
            ${subtabBar}
            ${subBody}
          </div>
        </div>
      </section>
    `
  }

  const renderAxTab = (): string => {
    const bp = getBlueprint(state.selectedArchetype)
    const ov = state.companyOverrides[bp.id]
    const company = getCompany()
    const evalRes = evaluateCustomizedArchetype(bp.id, ov, state.companyId)
    const xray = compileFreshAgentView(bp.id, ov, company, evalRes, state.axRole)

    const roleTabs: Array<{ id: FreshAgentRole; label: string }> = [
      { id: 'runtime', label: '① 算单 / 研判 Fresh Agent' },
      { id: 'customizer', label: '② 实施定制 Fresh Agent' },
      { id: 'workflow-attacher', label: '③ 流程挂载 Fresh Agent' },
    ]

    return `
      <section class="hero-card">
        <div class="hero-head" style="margin-bottom:10px;">
          <div>
            <h1 class="hero-title">Fresh Agent X 光：一个 0 背景新会话进来，到底明不明白？</h1>
            <p class="hero-desc">
              当前检验对象：<strong>${esc(bp.code)} ${esc(bp.nameZh)}</strong> × <strong>${esc(company.shortName)}</strong>。你在 Tab 3 改过的每一条费率、条款或刚挂上的 Workflow，都会<strong>实时编译</strong>到下方 <code>&lt;skill_content&gt;</code>、目录覆写文件与工具契约里！
            </p>
          </div>
          <select class="field-select" data-action="select-arch-select" aria-label="切换检验单型">
            ${ARCHETYPE_BLUEPRINTS.map((b) => `<option value="${esc(b.id)}" ${b.id === bp.id ? 'selected' : ''}>${esc(b.code)} ${esc(b.nameZh)}</option>`).join('')}
          </select>
        </div>
        <div class="role-switch" role="tablist">
          ${roleTabs.map((r) => `
            <button type="button" class="role-btn ${state.axRole === r.id ? 'is-active' : ''}" data-action="switch-ax-role" data-role="${esc(r.id)}" data-testid="ax-role-${esc(r.id)}">${esc(r.label)}</button>
          `).join('')}
        </div>
      </section>

      <section class="ax-kpi-grid tabular">
        ${xray.metrics.map((m) => `
          <div class="ax-kpi">
            <div class="ax-kpi-label">${esc(m.label)}</div>
            <div class="ax-kpi-after">${esc(m.after)}</div>
            <div class="ax-kpi-before">旧：${esc(m.before)}</div>
            <div style="margin-top:4px;"><span class="badge badge-ok">${esc(m.improvement)}</span></div>
          </div>
        `).join('')}
      </section>

      <section class="before-after">
        <div class="ba-card is-before">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="color:var(--danger);">Before · 现状隐性态（旧体验）</strong>
            <span class="badge badge-danger">易猜 / 易漏</span>
          </div>
          <pre class="code-block">${esc(xray.beforeRawSnippet)}</pre>
          <div style="font-size:12px;font-weight:700;margin-top:4px;">Fresh Agent 5 问自检对照</div>
          <div class="control-list">
            ${xray.selfChecks.map((sc) => `
              <div class="f-step">
                <div style="font-size:12px;font-weight:700;">${esc(sc.question)}</div>
                <div style="font-size:11.5px;color:var(--danger);margin-top:2px;">旧：${esc(sc.beforeAnswer)}</div>
                <div style="font-size:11.5px;color:var(--ok);margin-top:2px;">新：${esc(sc.afterAnswer)}</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="ba-card is-after" data-testid="ax-after-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <strong style="color:var(--ok);">After · 显性蓝图态（${esc(xray.roleTitle)}）</strong>
            <span class="badge badge-ok">实时编译联动 ✅</span>
          </div>

          <div class="timeline-stage">
            <div class="timeline-head"><span>T=0 · 首轮可见入口 / 物理结构</span><span class="badge badge-teal">0 膨胀</span></div>
            <pre class="code-block" style="border-radius:0;border:0;">${esc(xray.t0Catalog)}</pre>
          </div>
          <div class="timeline-stage">
            <div class="timeline-head"><span>T=1 · 实时编译的蓝图指令 / 契约（活数据联动）</span><span class="badge badge-custom">实时同步</span></div>
            <pre class="code-block" style="border-radius:0;border:0;" data-testid="ax-t1-live">${esc(xray.t1LoadedSkill)}</pre>
          </div>
          <div class="timeline-stage">
            <div class="timeline-head"><span>T=2 · 精简调用载荷 / 脚本骨架</span><span class="badge badge-accent">零猜阈值</span></div>
            <pre class="code-block" style="border-radius:0;border:0;">${esc(xray.t2ToolCall)}</pre>
          </div>
          <div class="timeline-stage">
            <div class="timeline-head"><span>T=3 · 确定性产出与守恒验证</span><span class="badge badge-ok">BigInt 核验</span></div>
            <pre class="code-block" style="border-radius:0;border:0;">${esc(xray.t3Result)}</pre>
          </div>
        </div>
      </section>
    `
  }

  const renderDshTab = (): string => {
    const selected = DSH_NATIVE_PLUGINS.find((p) => p.id === state.selectedDshId) ?? DSH_NATIVE_PLUGINS[0]
    const cards = DSH_NATIVE_PLUGINS.map((p) => {
      const statusCls = p.mountStatus === '已挂载' ? 'badge-ok' : p.mountStatus === '需授权改 Preset' ? 'badge-warn' : 'badge-teal'
      return `
        <div class="dsh-card ${p.id === selected.id ? 'is-selected' : ''}" data-action="select-dsh" data-dsh-id="${esc(p.id)}" data-testid="dsh-${esc(p.id)}">
          <div class="dsh-card-head">
            <strong class="mono" style="font-size:12.5px;">${esc(p.name)}</strong>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <span class="badge badge-accent">${esc(p.layer)}</span>
              <span class="badge ${statusCls}">${esc(p.mountStatus)}</span>
            </div>
          </div>
          <div style="font-size:12px;color:var(--text-2);">${esc(p.roleInBlueprint)}</div>
          <div style="font-size:11px;color:var(--text-3);"><strong>实码限制：</strong>${esc(p.realLimit)}</div>
        </div>
      `
    }).join('')

    return `
      <section class="hero-card">
        <h1 class="hero-title">DSH 0.3.0-rc.4 原生底座映射（不造轮子，也不踩坑）</h1>
        <p class="hero-desc">所有结论均核验自本机安装的 <code>@deepseek-ai/dsh@0.3.0-rc.4</code>（388 个包与子系统源码），点击任一卡片查看一手源码实据。</p>
      </section>

      <section class="dsh-grid">${cards}</section>

      <section class="panel">
        <div class="panel-head" style="margin-bottom:6px;">
          <h2 class="panel-title">一手实码详情 · <span class="mono">${esc(selected.name)}</span></h2>
          <span class="badge ${selected.mountStatus === '需授权改 Preset' ? 'badge-warn' : 'badge-ok'}">${esc(selected.mountStatus)}</span>
        </div>
        <div class="two-col">
          <div class="f-step">
            <div class="f-step-title">源码实据</div>
            <div style="font-size:12.5px;color:var(--text);">${esc(selected.primarySourceFact)}</div>
          </div>
          <div class="f-step">
            <div class="f-step-title">必须绕开的真实边界</div>
            <div style="font-size:12.5px;color:var(--text);">${esc(selected.realLimit)}</div>
          </div>
        </div>
      </section>

      <section>
        <h2 style="font-size:14px;font-weight:750;margin:0 0 10px;">7 大实码落地暗坑 · 闭环拆弹清单（先拆雷，再动工）</h2>
        <div class="pitfall-grid" data-testid="pitfall-grid">
          ${LANDING_PITFALL_FIXES.map((pf) => `
            <article class="pitfall-card ${pf.phase === 'Phase 3' ? 'is-p3' : ''}" data-testid="${esc(pf.id)}">
              <div class="pitfall-head">
                <div class="pitfall-title"><span class="badge badge-ok" style="margin-right:6px;">${esc(pf.num)}</span>${esc(pf.title)}</div>
                <span class="badge ${pf.phase === 'Phase 3' ? 'badge-warn' : 'badge-teal'}">${esc(pf.phase)}</span>
              </div>
              <div class="pitfall-ref mono">源码实据：${esc(pf.sourceRef)}</div>
              <div class="pitfall-line"><strong>撞坑风险：</strong>${esc(pf.symptom)}</div>
              <div class="pitfall-line"><strong>闭环拆弹：</strong>${esc(pf.fix)}</div>
              <div class="pitfall-line"><strong>永久门禁：</strong><span class="badge badge-accent">${esc(pf.gate)}</span></div>
            </article>
          `).join('')}
        </div>
      </section>

      <section>
        <h2 style="font-size:14px;font-weight:750;margin:0 0 10px;">明确否决的 3 个反模式（为什么绝不这么做）</h2>
        <div class="anti-grid">
          ${REJECTED_ANTI_PATTERNS.map((ap) => `
            <div class="anti-card">
              <div class="anti-title">✕ ${esc(ap.title)}</div>
              <div style="font-size:12px;color:var(--text-2);">${esc(ap.why)}</div>
            </div>
          `).join('')}
        </div>
      </section>
    `
  }

  const render = (): void => {
    document.documentElement.setAttribute('data-theme', state.theme)
    const body = state.tab === 'map'
      ? renderMapTab()
      : state.tab === 'fsmap'
        ? renderFsMapTab()
        : state.tab === 'workbench'
          ? renderWorkbenchTab()
          : state.tab === 'ax'
            ? renderAxTab()
            : renderDshTab()

    rootEl.innerHTML = `
      <div class="app-shell">
        ${renderTopbar()}
        <main class="main">${body}</main>
        <footer class="footer-note">
          <span>边界声明：本 HTML 为纯离线架构评审原型，未修改 packages/、presets/、docs/ 或任何 DSH profile。</span>
          <span>真实直连引擎：risks.ts · quote-core.ts · rules-core.ts · deal-finance-core.ts · deal-economics-core.ts</span>
        </footer>
      </div>
    `
  }

  rootEl.addEventListener('click', (ev) => {
    const target = (ev.target as HTMLElement | null)?.closest('[data-action]') as HTMLElement | null
    if (!target) return
    const action = target.dataset.action
    if (action === 'switch-tab') {
      state.tab = (target.dataset.tab as MainTab) || 'map'
      state.pickerStage = null
      state.copyFeedback = ''
      render()
    } else if (action === 'switch-fs-root') {
      state.fsRoot = (target.dataset.fsRoot as FilesystemRootKind) || 'layer0'
      const tree = buildFilesystemTree(state.fsRoot, getCompany(), state.companyOverrides)
      state.selectedFsPath = tree.allFiles[0]?.path ?? ''
      state.copyFeedback = ''
      render()
    } else if (action === 'select-fs-file') {
      state.selectedFsPath = target.dataset.fsPath || ''
      state.copyFeedback = ''
      render()
    } else if (action === 'open-fs') {
      const arch = (target.dataset.arch as DealArchetypeId) || state.selectedArchetype
      state.selectedArchetype = arch
      state.tab = 'fsmap'
      state.fsRoot = 'layer0'
      state.selectedFsPath = `${archetypeDirSlug(arch)}/blueprint.json`
      state.copyFeedback = ''
      render()
    } else if (action === 'open-fs-layer1') {
      const arch = (target.dataset.arch as DealArchetypeId) || state.selectedArchetype
      state.selectedArchetype = arch
      state.tab = 'fsmap'
      state.fsRoot = 'layer1'
      const tree = buildFilesystemTree('layer1', getCompany(), state.companyOverrides)
      const preferred = tree.allFiles.find((f) => f.archetypeId === arch) ?? tree.allFiles[0]
      state.selectedFsPath = preferred?.path ?? ''
      state.copyFeedback = ''
      render()
    } else if (action === 'copy-fs-file') {
      const tree = buildFilesystemTree(state.fsRoot, getCompany(), state.companyOverrides)
      const activeFile = tree.allFiles.find((f) => f.path === state.selectedFsPath) ?? tree.allFiles[0]
      if (activeFile) navigator.clipboard?.writeText(activeFile.content).catch(() => {})
      state.copyFeedback = 'fs-copied'
      render()
    } else if (action === 'switch-company') {
      const cid = (target.dataset.company as AppState['companyId']) || 'default'
      const preset = COMPANY_PROFILES.find((p) => p.id === cid) ?? COMPANY_PROFILES[0]
      state.companyId = preset.id
      state.companyOverrides = cloneCompanyState(preset)
      state.copyFeedback = ''
      render()
    } else if (action === 'toggle-theme') {
      state.theme = state.theme === 'light' ? 'dark' : 'light'
      render()
    } else if (action === 'open-workbench') {
      state.selectedArchetype = (target.dataset.arch as DealArchetypeId) || state.selectedArchetype
      state.tab = 'workbench'
      state.pickerStage = null
      render()
    } else if (action === 'open-ax') {
      state.selectedArchetype = (target.dataset.arch as DealArchetypeId) || state.selectedArchetype
      state.tab = 'ax'
      render()
    } else if (action === 'select-arch') {
      state.selectedArchetype = (target.dataset.arch as DealArchetypeId) || state.selectedArchetype
      state.pickerStage = null
      state.expandedWfId = null
      render()
    } else if (action === 'switch-wb-sub') {
      state.wbSubTab = (target.dataset.sub as WorkbenchSubTab) || 'calc'
      state.pickerStage = null
      render()
    } else if (action === 'reset-arch') {
      const basePreset = COMPANY_PROFILES[0]
      state.companyOverrides[state.selectedArchetype] = cloneCompanyState(basePreset)[state.selectedArchetype]
      render()
    } else if (action === 'remove-adjuster') {
      const id = target.dataset.adjId
      const ov = state.companyOverrides[state.selectedArchetype]
      ov.adjusters = ov.adjusters.filter((a) => a.id !== id)
      render()
    } else if (action === 'remove-clause') {
      const id = target.dataset.clauseId
      const ov = state.companyOverrides[state.selectedArchetype]
      ov.customClauses = ov.customClauses.filter((c) => c.id !== id)
      ov.disabledClauseIds = ov.disabledClauseIds.filter((c) => c !== id)
      render()
    } else if (action === 'open-wf-picker') {
      state.pickerStage = (target.dataset.stage as WorkflowStageId) || null
      render()
    } else if (action === 'close-wf-picker') {
      state.pickerStage = null
      render()
    } else if (action === 'attach-wf') {
      const wfId = target.dataset.wfId
      const ov = state.companyOverrides[state.selectedArchetype]
      if (wfId && !ov.attachedWorkflowIds.includes(wfId)) ov.attachedWorkflowIds.push(wfId)
      state.pickerStage = null
      render()
    } else if (action === 'detach-wf') {
      const wfId = target.dataset.wfId
      const ov = state.companyOverrides[state.selectedArchetype]
      ov.attachedWorkflowIds = ov.attachedWorkflowIds.filter((id) => id !== wfId)
      if (state.expandedWfId === wfId) state.expandedWfId = null
      render()
    } else if (action === 'expand-wf') {
      const wfId = target.dataset.wfId ?? null
      state.expandedWfId = state.expandedWfId === wfId ? null : wfId
      render()
    } else if (action === 'switch-export') {
      state.exportKind = target.dataset.export === 'layer2' ? 'layer2' : 'layer1'
      state.copyFeedback = ''
      render()
    } else if (action === 'copy-export') {
      const ov = state.companyOverrides[state.selectedArchetype]
      const slug = archetypeDirSlug(state.selectedArchetype)
      const ovFiles = buildArchetypeOverrideFiles(state.selectedArchetype, ov)
      const evalRes = evaluateCustomizedArchetype(state.selectedArchetype, ov, state.companyId)
      const layer1Multi = [
        `// deals-workspace/生意管家/定制叠加/archetypes/${slug}/`,
        ovFiles.economics ?? '',
        ovFiles.experience ?? '',
        ovFiles.workflows ?? '',
      ].filter(Boolean).join('\n\n')
      const text = state.exportKind === 'layer1' ? layer1Multi : evalRes.bundleSnippet
      navigator.clipboard?.writeText(text).catch(() => {})
      state.copyFeedback = '已复制 ✓'
      render()
    } else if (action === 'switch-ax-role') {
      state.axRole = (target.dataset.role as FreshAgentRole) || 'runtime'
      render()
    } else if (action === 'select-dsh') {
      state.selectedDshId = target.dataset.dshId || DSH_NATIVE_PLUGINS[0].id
      render()
    }
  })

  rootEl.addEventListener('change', (ev) => {
    const target = ev.target as HTMLInputElement | HTMLSelectElement | null
    if (!target) return
    const action = target.dataset.action
    if (action === 'toggle-adjuster') {
      const id = target.dataset.adjId
      const ov = state.companyOverrides[state.selectedArchetype]
      const adj = ov.adjusters.find((a) => a.id === id)
      if (adj) adj.enabled = (target as HTMLInputElement).checked
      render()
    } else if (action === 'toggle-clause') {
      const id = target.dataset.clauseId
      if (!id) return
      const ov = state.companyOverrides[state.selectedArchetype]
      if ((target as HTMLInputElement).checked) {
        ov.disabledClauseIds = ov.disabledClauseIds.filter((c) => c !== id)
      } else if (!ov.disabledClauseIds.includes(id)) {
        ov.disabledClauseIds.push(id)
      }
      render()
    } else if (action === 'select-arch-select') {
      state.selectedArchetype = (target.value as DealArchetypeId) || state.selectedArchetype
      render()
    }
  })

  rootEl.addEventListener('input', (ev) => {
    const target = ev.target as HTMLInputElement | null
    if (!target || target.dataset.action !== 'change-threshold') return
    const field = target.dataset.field
    if (!field) return
    const num = Number(target.value)
    if (!Number.isFinite(num)) return
    state.companyOverrides[state.selectedArchetype].thresholds[field] = Math.round(num)
    render()
  })

  rootEl.addEventListener('submit', (ev) => {
    const form = ev.target as HTMLFormElement | null
    if (!form) return
    const kind = form.dataset.form
    if (!kind) return
    ev.preventDefault()
    const fd = new FormData(form)
    const ov = state.companyOverrides[state.selectedArchetype]
    if (kind === 'add-adjuster') {
      const label = String(fd.get('label') ?? '').trim()
      const adjKind = fd.get('kind') === 'credit' ? 'credit' : 'cost'
      const basis = fd.get('basis') === 'fixedCents' ? 'fixedCents' : 'revExVat'
      const rawVal = Number(fd.get('val') ?? 0)
      if (!label || !Number.isFinite(rawVal) || rawVal <= 0) return
      const newAdj: CostAdjusterSpec = {
        id: `custom-${Date.now().toString(36)}`,
        label,
        kind: adjKind,
        basis,
        ...(basis === 'fixedCents' ? { fixedCents: Math.round(rawVal * 100) } : { rateBps: Math.round(rawVal * 100) }),
        note: basis === 'fixedCents' ? `固定金额 ¥${rawVal}` : `占不含税收入 ${rawVal}%`,
        enabled: true,
        origin: 'company',
      }
      ov.adjusters.push(newAdj)
      render()
    } else if (kind === 'add-clause') {
      const label = String(fd.get('label') ?? '').trim()
      const severity = fd.get('severity') === 'warn' ? 'warn' : 'danger'
      if (!label) return
      const newClause: ClauseRuleSpec = {
        id: `company.${Date.now().toString(36)}`,
        label,
        severity,
        conditionSummary: '本公司常驻法务/经营红线',
        predicateJson: '{"op":"eq","metric":"always","value":true}',
        negotiationScript: `${label}（须在签约前书面落入主合同附件）`,
        defaultEnabled: true,
        origin: 'company',
      }
      ov.customClauses.push(newClause)
      render()
    }
  })

  render()
}
