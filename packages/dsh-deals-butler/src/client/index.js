window.__ModuleLoader__.load({
  id: '@local/dsh-deals-butler',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useState } = React
    const h = React.createElement

    const NS = 'dealsButler'
    const PANEL_ID = 'deals'
    const SNAPSHOT_URL = '/deals-butler/snapshot'

    const en = {
      panel: 'Business butler',
      title: 'Business butler',
      eyebrow: 'V0.1 · Read-only judgment',
      subtitle: 'Three questions, one weekly readout. Every conclusion points back to its source.',
      readonly: 'Read-only · no write-backs',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      loading: 'Reading local data…',
      loadFailed: 'Could not load the local data.',
      invalidSnapshot: 'The snapshot response was not valid JSON.',
      retry: 'Retry',
      dataAsOf: 'Data as of',
      quarter: 'Quarter',
      generatedAt: 'Generated',
      dataDir: 'Data folder',
      dataDirMissing: 'No data folder found.',
      figures: {
        target: 'Quarter target',
        signed: 'Signed',
        highConfidence: 'Likely in-flight',
        gap: 'Gap',
      },
      questions: {
        money: 'Is the quarter covered?',
        risk: 'Which deals are at risk?',
        quote: 'Can this quote be accepted?',
      },
      coverageTitle: 'Deals most likely to close the gap',
      missingCondition: 'Still missing',
      stage: 'Stage',
      probability: 'Stage probability',
      weekTitle: 'Since the previous snapshot',
      weekNoChanges: 'No amount or stage changes.',
      changeUp: 'up',
      changeDown: 'down',
      amount: 'Amount',
      reason: 'Why',
      collections: 'Collections',
      due: 'Due this quarter',
      received: 'Received',
      outstanding: 'Outstanding',
      overdue: 'Overdue',
      unknowns: 'Missing / needs verification',
      assumptions: 'Calculation assumptions',
      dataSources: 'Data sources',
      sourcesRead: 'Read',
      sourcesSkipped: 'Skipped',
      evidence: 'Evidence',
      numberSources: 'Sources for the figures',
      verified: 'Source verified',
      unverified: 'Source not verified',
      needsVerification: 'Needs verification',
      otherRisks: 'Other risks',
      attention: 'Needs attention',
      alsoUnverified: 'Also waiting for verification',
      quoteLabel: 'Quote',
      quoteInvalid: 'Quotes that could not be computed',
      quoteTrueMargin: 'True gross margin',
      quoteFloorMargin: 'Floor margin',
      quoteTargetMargin: 'Target margin',
      quoteFloorPrice: 'Tax-included floor',
      quoteTargetPrice: 'Target price',
      quoteAmount: 'Current tax-included quote',
      quoteCosts: 'Cost breakdown',
      quoteTotalCost: 'Total cost',
      quoteRevenueExVat: 'Revenue excl. VAT',
      quoteSensitivity: 'Sensitivity',
      quoteHistory: 'Against comparable history',
      quoteHistoryUnavailable: 'Not enough history to compare.',
      quoteHistoryNoFlag: 'No material deviation.',
      needed: 'Needed',
      historyFlag: 'Material deviation',
      quoteHistorySample: 'History sample',
      legend: 'Confidence: confirmed = backed by source text; inferred = reasoned from source text; missing = unknown.',
      footerNote: 'This page reads and computes on the host and does not write back to business systems.',
      footerAgent: 'For explanations and follow-up, open a 生意管家 session.',
      confidence: {
        confirmed: 'Confirmed',
        inferred: 'Inferred',
        missing: 'Missing',
      },
      verdict: {
        accept: 'Accept',
        conditional: 'Accept with conditions',
        reject: 'Do not accept',
      },
      health: {
        danger: 'Danger',
        watch: 'Watch',
        healthy: 'Healthy',
        unverified: 'Unverified',
      },
      noRisks: 'No confirmed risk found in the loaded materials.',
    }

    const zh = {
      panel: '生意管家',
      title: '生意管家',
      eyebrow: 'V0.1 · 只读判断',
      subtitle: '三个问题，一张本周的账。每条结论都能回到原始材料。',
      readonly: '只读 · 不写回任何系统',
      refresh: '重新读取',
      refreshing: '读取中…',
      loading: '正在读取本地数据…',
      loadFailed: '读取失败',
      invalidSnapshot: '快照返回值无法解析。',
      retry: '重试',
      dataAsOf: '数据日期',
      quarter: '季度',
      generatedAt: '生成于',
      dataDir: '数据目录',
      dataDirMissing: '没有找到数据目录。',
      figures: {
        target: '本季目标',
        signed: '已签',
        highConfidence: '高置信在途',
        gap: '缺口',
      },
      questions: {
        money: '钱够不够',
        risk: '哪单要出事',
        quote: '这笔报价能不能接',
      },
      coverageTitle: '缺口靠这几单补',
      missingCondition: '还差什么',
      stage: '阶段',
      probability: '阶段概率',
      weekTitle: '比上一份快照',
      weekNoChanges: '金额和阶段没有变化。',
      changeUp: '上调',
      changeDown: '下调',
      amount: '金额',
      reason: '为什么',
      collections: '回款',
      due: '本季应回',
      received: '已回',
      outstanding: '未回',
      overdue: '逾期',
      unknowns: '未读到 / 待核实',
      assumptions: '计算口径',
      dataSources: '数据源',
      sourcesRead: '已读',
      sourcesSkipped: '跳过',
      evidence: '证据',
      numberSources: '数字出处',
      verified: '原文已核对',
      unverified: '原文未核对',
      needsVerification: '待核实',
      otherRisks: '其他风险',
      attention: '需要关注',
      alsoUnverified: '另有材料不足的商机',
      quoteLabel: '报价',
      quoteInvalid: '无法计算的报价',
      quoteTrueMargin: '真实毛利率',
      quoteFloorMargin: '底线毛利率',
      quoteTargetMargin: '目标毛利率',
      quoteFloorPrice: '含税底线',
      quoteTargetPrice: '目标价',
      quoteAmount: '当前含税报价',
      quoteCosts: '四类成本',
      quoteTotalCost: '成本合计',
      quoteRevenueExVat: '不含税收入',
      quoteSensitivity: '敏感性',
      quoteHistory: '与历史同类项目比',
      quoteHistoryUnavailable: '历史样本不足，暂时比不了。',
      quoteHistoryNoFlag: '没有明显偏差。',
      needed: '需要',
      historyFlag: '明显偏差',
      quoteHistorySample: '历史样本',
      legend: '置信度：已证实＝有原文；推断＝有依据的推理；缺失＝不知道。',
      footerNote: '本页在宿主端直接读取并计算，不向业务系统写回数据。',
      footerAgent: '需要解释或追问时，在新会话里选择「生意管家」。',
      confidence: {
        confirmed: '已证实',
        inferred: '推断',
        missing: '缺失',
      },
      verdict: {
        accept: '能接',
        conditional: '有条件接',
        reject: '不能接',
      },
      health: {
        danger: '危险',
        watch: '观察',
        healthy: '健康',
        unverified: '待核实',
      },
      noRisks: '已读材料中未发现已证实的风险。',
    }

    const CSS = `
.dbt-root {
  height: 100%;
  overflow: auto;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}
.dbt-shell {
  max-width: 1040px;
  margin: 0 auto;
  padding: calc(var(--dsh-frame-top-clearance, 0px) + 28px) clamp(16px, 4vw, 40px) 64px;
  box-sizing: border-box;
}
.dbt-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}
.dbt-brandrow { display: flex; align-items: center; gap: 10px; }
.dbt-mark {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  flex: none;
}
.dbt-eyebrow {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  letter-spacing: .1em;
  margin-bottom: 4px;
}
.dbt-title {
  font-size: 26px;
  line-height: 1.2;
  margin: 0;
  letter-spacing: -.02em;
}
.dbt-subtitle {
  margin: 10px 0 0;
  max-width: 620px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 1.6;
}
.dbt-header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 18px;
}
.dbt-readonly {
  color: var(--dsw-alias-label-secondary);
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 11px;
  white-space: nowrap;
}
.dbt-button {
  appearance: none;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-primary);
  border-radius: 9px;
  padding: 6px 13px;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.dbt-button:hover:not(:disabled) {
  color: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary);
}
.dbt-button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.dbt-button:disabled { opacity: .6; cursor: default; }
.dbt-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  margin: 20px 0 4px;
  padding: 11px 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
}
.dbt-strip > div { min-width: 0; }
.dbt-strip strong { color: var(--dsw-alias-label-primary); font-weight: 600; margin-left: 6px; }
.dbt-strip-label { color: var(--dsw-alias-label-secondary); }
.dbt-strip-dir { flex: 1 1 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dbt-card {
  margin-top: 16px;
  padding: 20px 22px 18px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 14px;
  background: var(--dsw-alias-bg-layer-1);
  min-width: 0;
}
.dbt-card-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.dbt-q-index {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  letter-spacing: .06em;
}
.dbt-card-title { margin: 0; font-size: 18px; line-height: 1.3; }
.dbt-headline {
  margin: 12px 0 14px;
  font-size: 16px;
  line-height: 1.65;
  font-weight: 600;
}
.dbt-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.dbt-stat {
  min-width: 0;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  padding: 10px 12px;
}
.dbt-stat-label { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.dbt-stat-value {
  margin-top: 4px;
  font-size: 17px;
  line-height: 1.35;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.dbt-section { margin-top: 16px; }
.dbt-section > h3 {
  margin: 0 0 8px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 600;
}
.dbt-line { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; }
.dbt-muted { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dbt-list, .dbt-evidence-list, .dbt-footnote ul, .dbt-sources ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.dbt-list { display: grid; gap: 8px; }
.dbt-list > li {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
}
.dbt-item-title { font-size: 13px; font-weight: 600; line-height: 1.5; }
.dbt-item-meta { margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.5; }
.dbt-item-body { margin-top: 5px; font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.dbt-inline { display: inline; margin: 0; }
.dbt-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  padding: 1px 8px;
  color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.7;
  white-space: nowrap;
  vertical-align: 1px;
}
.dbt-badge[data-tone="danger"] {
  color: var(--dsw-alias-state-error-primary);
  border-color: var(--dsw-alias-state-error-primary);
}
.dbt-badge[data-tone="warn"] {
  color: var(--dsw-alias-state-warn-primary);
  border-color: var(--dsw-alias-state-warn-primary);
}
.dbt-badge[data-tone="success"] {
  color: var(--dsw-alias-state-success-primary);
  border-color: var(--dsw-alias-state-success-primary);
}
.dbt-badge[data-tone="brand"] {
  color: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary);
}
.dbt-badge[data-tone="muted"] {
  color: var(--dsw-alias-state-idle-primary);
}
.dbt-risk-line {
  margin: 8px 0 0;
  padding-left: 10px;
  border-left: 2px solid var(--dsw-alias-border-l2);
  font-size: 12px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.dbt-risk-line strong { font-weight: 600; }
.dbt-details { margin-top: 9px; font-size: 12px; }
.dbt-details > summary {
  cursor: pointer;
  color: var(--dsw-alias-label-secondary);
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.dbt-details > summary:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
  border-radius: 3px;
}
.dbt-details ul { margin-top: 7px; display: grid; gap: 7px; }
.dbt-evidence-list li {
  padding-left: 9px;
  border-left: 2px solid var(--dsw-alias-border-l1);
}
.dbt-evidence-source {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.dbt-evidence-text {
  margin-top: 3px;
  font-size: 11.5px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dbt-evidence-verified { display: block; margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; }
.dbt-footnote { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dbt-footnote > ul { margin-top: 6px; display: grid; gap: 4px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.dbt-unknowns { margin-bottom: 8px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.dbt-unknowns strong { color: var(--dsw-alias-label-primary); }
.dbt-unknowns ul { margin-top: 4px; }
.dbt-sources-group { margin-top: 6px; }
.dbt-sources-group strong { display: block; color: var(--dsw-alias-label-secondary); font-weight: 500; }
.dbt-sources-group ul { margin-top: 4px; }
.dbt-sources-group li { overflow-wrap: anywhere; }
.dbt-deal + .dbt-deal { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dbt-deal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.dbt-deal-title { margin: 0; font-size: 13px; line-height: 1.5; font-weight: 600; }
.dbt-deal-meta { margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.5; }
.dbt-quote { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dbt-quote:first-of-type { border-top: none; padding-top: 0; }
.dbt-quote-title { margin: 0; font-size: 15px; line-height: 1.4; }
.dbt-quote-meta { margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.dbt-verdict {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
  font-size: 12.5px;
  line-height: 1.6;
}
.dbt-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}
.dbt-metric { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); padding: 9px 11px; min-width: 0; }
.dbt-metric-label { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.dbt-metric-value { margin-top: 3px; font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dbt-kv { display: grid; grid-template-columns: minmax(96px, 160px) minmax(0, 1fr); gap: 5px 12px; margin: 0; font-size: 12px; line-height: 1.6; }
.dbt-kv dt { color: var(--dsw-alias-label-secondary); }
.dbt-kv dd { margin: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.dbt-must {
  margin-top: 16px;
  padding: 12px 14px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-left: 3px solid var(--dsw-alias-brand-primary);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2);
  font-size: 12.5px;
  line-height: 1.7;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.dbt-unavailable { color: var(--dsw-alias-label-secondary); line-height: 1.7; font-size: 13px; }
.dbt-unavailable strong { color: var(--dsw-alias-label-primary); }
.dbt-footer {
  margin-top: 22px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
  line-height: 1.7;
}
.dbt-footer p { margin: 3px 0; }
.dbt-error { border-color: var(--dsw-alias-state-error-primary); }
@media (max-width: 760px) {
  .dbt-shell { padding-top: calc(var(--dsh-frame-top-clearance, 0px) + 20px); }
  .dbt-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dbt-metrics { grid-template-columns: 1fr; }
  .dbt-card { padding: 16px 15px 14px; }
  .dbt-title { font-size: 22px; }
  .dbt-header-actions { padding-top: 0; }
  .dbt-kv { grid-template-columns: 1fr; gap: 1px 0; }
  .dbt-kv dd { margin-bottom: 5px; }
}
`

    const CONFIDENCE = {
      '已证实': { key: 'confidence.confirmed', tone: 'success' },
      '推断': { key: 'confidence.inferred', tone: 'brand' },
      '缺失': { key: 'confidence.missing', tone: 'muted' },
    }
    const VERDICT = {
      '能接': { key: 'verdict.accept', tone: 'success' },
      '有条件接': { key: 'verdict.conditional', tone: 'warn' },
      '不能接': { key: 'verdict.reject', tone: 'danger' },
    }
    const HEALTH = {
      '危险': { key: 'health.danger', tone: 'danger' },
      '观察': { key: 'health.watch', tone: 'warn' },
      '健康': { key: 'health.healthy', tone: 'success' },
      '待核实': { key: 'health.unverified', tone: 'muted' },
    }
    function formatMoney(cents) {
      if (cents === null || cents === undefined) return '—'
      const sign = cents < 0 ? '-' : ''
      const abs = Math.abs(cents)
      const yuan = Math.floor(abs / 100)
      const fen = abs % 100
      const grouped = String(yuan).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return `${sign}¥${grouped}${fen === 0 ? '' : `.${String(fen).padStart(2, '0')}`}`
    }

    function formatPct(bps) {
      if (bps === null || bps === undefined) return '—'
      const abs = Math.abs(bps)
      return `${bps < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}%`
    }

    function formatDateTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return value
      return date.toLocaleString()
    }

    function flattenLocale(source, prefix = '', target = {}) {
      for (const [key, value] of Object.entries(source)) {
        const full = prefix === '' ? key : `${prefix}.${key}`
        if (value !== null && typeof value === 'object' && !Array.isArray(value)) flattenLocale(value, full, target)
        else target[full] = String(value)
      }
      return target
    }

    function healthNoRisksMessageKey(value) {
      if (value === null || typeof value !== 'object') return null
      if (value.opportunityTableRead !== true || !Number.isInteger(value.checkedCount) || value.checkedCount <= 0) return null
      if (Array.isArray(value.attention) && value.attention.length > 0) return null
      if (Array.isArray(value.needsVerification) && value.needsVerification.length > 0) return null
      return 'noRisks'
    }

    function primaryRiskOf(risks) {
      const flagged = (Array.isArray(risks) ? risks : []).filter((risk) => risk?.state === '已发现')
      return flagged.find((risk) => risk.confidence === '已证实') ?? flagged[0] ?? null
    }

    function Badge({ tone = 'neutral', children }) {
      return h('span', { className: 'dbt-badge', 'data-tone': tone }, children)
    }

    function ConfidenceBadge({ value, t }) {
      const item = CONFIDENCE[value]
      return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
    }

    function HealthBadge({ value, t }) {
      const item = HEALTH[value]
      return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
    }

    function VerdictBadge({ value, t }) {
      const item = VERDICT[value]
      return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
    }

    function Icon({ size = 16 }) {
      return h('svg', {
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        fill: 'none',
        'aria-hidden': true,
        focusable: 'false',
      }, [
        h('path', { key: 'book', d: 'M10 6.5h15.5A2.5 2.5 0 0 1 28 9v18a2.5 2.5 0 0 1-2.5 2.5H10A2.5 2.5 0 0 1 7.5 27V9A2.5 2.5 0 0 1 10 6.5Z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' }),
        h('path', { key: 'spine', d: 'M12.5 6.5v23', stroke: 'currentColor', strokeWidth: 1.8 }),
        h('path', { key: 'rows', d: 'M16.5 13h7.5M16.5 18h7.5M16.5 23h5', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
        h('circle', { key: 'dot', cx: 15.4, cy: 9.7, r: 0.9, fill: 'currentColor' }),
      ])
    }

    function EvidenceDetails({ items, t, summary }) {
      const list = Array.isArray(items) ? items : []
      if (list.length === 0) return null
      return h('details', { className: 'dbt-details dbt-evidence' },
        h('summary', null, `${summary ?? t('evidence')} · ${list.length}`),
        h('ul', { className: 'dbt-evidence-list' },
          list.map((item, index) => h('li', { key: `${item.file}-${item.locator ?? index}-${index}` },
            h('div', { className: 'dbt-evidence-source' }, `${item.file}${item.locator ? ` · ${item.locator}` : ''}`),
            h('div', { className: 'dbt-evidence-text' }, item.excerpt ?? ''),
            h('span', { className: 'dbt-evidence-verified' }, item.verified === false ? t('unverified') : t('verified')),
          )),
        ),
      )
    }

    function SourcesDetails({ sources, t }) {
      if (!sources) return null
      const read = Array.isArray(sources.read) ? sources.read : []
      const skipped = Array.isArray(sources.skipped) ? sources.skipped : []
      return h('details', { className: 'dbt-details' },
        h('summary', null, t('dataSources')),
        h('div', { className: 'dbt-sources-group' },
          h('strong', null, t('sourcesRead')),
          read.length === 0
            ? h('span', { className: 'dbt-muted' }, '—')
            : h('ul', null, read.map((item, index) => h('li', { key: `${item.file}-${index}` },
              `${item.file}${item.kind === 'table' && Number.isInteger(item.rows) ? ` · ${item.rows}` : ''}`,
            ))),
        ),
        skipped.length > 0
          ? h('div', { className: 'dbt-sources-group' },
            h('strong', null, t('sourcesSkipped')),
            h('ul', null, skipped.map((item, index) => h('li', { key: `${item.file}-${index}` }, `${item.file} · ${item.reason ?? ''}`))),
          )
          : null,
      )
    }

    function UnknownList({ items, t }) {
      const list = Array.isArray(items) ? items : []
      if (list.length === 0) return null
      return h('div', { className: 'dbt-unknowns' },
        h('strong', null, t('unknowns')),
        h('ul', null, list.map((item, index) => h('li', { key: `${item.item}-${index}` },
          `${item.item}：${item.reason}${item.needed ? ` · ${t('needed')}：${item.needed}` : ''}`,
        ))),
      )
    }

    function Footnote({ unknowns, assumptions, sources, t, children }) {
      const list = Array.isArray(assumptions) ? assumptions : []
      return h('div', { className: 'dbt-footnote' },
        children ?? null,
        h(UnknownList, { items: unknowns, t }),
        list.length > 0
          ? h('details', { className: 'dbt-details' },
            h('summary', null, t('assumptions')),
            h('ul', null, list.map((item, index) => h('li', { key: index }, item))),
          )
          : null,
        h(SourcesDetails, { sources, t }),
      )
    }

    function Figure({ label, cents, confidence, t }) {
      return h('div', { className: 'dbt-stat' },
        h('div', { className: 'dbt-stat-label' }, label),
        h('div', { className: 'dbt-stat-value' }, formatMoney(cents)),
        h(ConfidenceBadge, { value: confidence, t }),
      )
    }

    function QuestionHeading({ index, id, children }) {
      return h('div', { className: 'dbt-card-head', id },
        h('span', { className: 'dbt-q-index' }, index),
        h('h2', { className: 'dbt-card-title' }, children),
      )
    }

    function OverviewCard({ value, t }) {
      const figureEvidence = value.figureEvidence ?? {}
      const allFigureEvidence = [
        ...(figureEvidence.target ?? []),
        ...(figureEvidence.signed ?? []),
        ...(figureEvidence.highConfidence ?? []),
      ]
      return h('section', { className: 'dbt-card', 'aria-labelledby': 'dbt-q-money' },
        h(QuestionHeading, { index: '01', id: 'dbt-q-money' }, t('questions.money')),
        h('p', { className: 'dbt-headline' }, value.headline),
        h('div', { className: 'dbt-stats' },
          h(Figure, { label: t('figures.target'), cents: value.figures.targetCents, confidence: value.figures.confidence.target, t }),
          h(Figure, { label: t('figures.signed'), cents: value.figures.signedCents, confidence: value.figures.confidence.signed, t }),
          h(Figure, { label: t('figures.highConfidence'), cents: value.figures.highConfidenceCents, confidence: value.figures.confidence.highConfidence, t }),
          h(Figure, { label: t('figures.gap'), cents: value.figures.gapCents, confidence: value.figures.confidence.gap, t }),
        ),
        allFigureEvidence.length > 0
          ? h(EvidenceDetails, { items: allFigureEvidence, t, summary: t('numberSources') })
          : null,
        value.gapCoverage.deals.length > 0
          ? h('div', { className: 'dbt-section' },
            h('h3', null, t('coverageTitle')),
            h('ol', { className: 'dbt-list' },
              value.gapCoverage.deals.map((deal, index) => h('li', { key: deal.opportunityId },
                h('div', { className: 'dbt-item-title' }, `${index + 1}. ${deal.name}`),
                h('div', { className: 'dbt-item-meta' }, `${deal.opportunityId} · ${deal.stage} · ${t('probability')} ${formatPct(deal.probabilityBps)} · ${formatMoney(deal.amountCents)}`),
                h('div', { className: 'dbt-item-body' }, `${t('missingCondition')}：${deal.missingCondition}`),
                h(EvidenceDetails, { items: deal.evidence, t }),
              )),
            ),
          )
          : null,
        h('div', { className: 'dbt-section' },
          h('h3', null, value.weekOverWeek.available ? `${t('weekTitle')} · ${value.weekOverWeek.baselineCapturedAt}` : t('weekTitle')),
          !value.weekOverWeek.available
            ? h('p', { className: 'dbt-line' }, value.weekOverWeek.reason)
            : value.weekOverWeek.changes.length === 0
              ? h('p', { className: 'dbt-line' }, t('weekNoChanges'))
              : h('ul', { className: 'dbt-list' },
                value.weekOverWeek.changes.map((change, index) => h('li', { key: `${change.opportunityId}-${change.field}-${index}` },
                  h('div', { className: 'dbt-item-title' }, `${change.name} · ${change.field}`),
                  h('div', { className: 'dbt-item-body' },
                    change.field === '金额'
                      ? `${change.deltaCents >= 0 ? t('changeUp') : t('changeDown')} ${formatMoney(Math.abs(change.deltaCents))}（${formatMoney(change.fromCents)} → ${formatMoney(change.toCents)}）`
                      : `${change.fromStage} → ${change.toStage}`,
                  ),
                  change.reason
                    ? h('div', { className: 'dbt-item-meta' }, `${t('reason')}：${change.reason}`)
                    : null,
                )),
              ),
        ),
        value.collections?.available
          ? h('p', { className: 'dbt-line' },
            `${t('collections')}：${t('due')} ${formatMoney(value.collections.dueCents)} · ${t('received')} ${formatMoney(value.collections.receivedCents)} · ${t('outstanding')} ${formatMoney(value.collections.outstandingCents)} · ${t('overdue')} ${formatMoney(value.collections.overdueCents)}`,
          )
          : null,
        h(Footnote, { unknowns: value.unknowns, assumptions: value.assumptions, sources: value.sources, t }),
      )
    }

    function RiskList({ risks, t }) {
      if (!risks || risks.length === 0) return null
      return h('div', null, risks.map((risk, index) => h('div', { key: `${risk.id}-${index}`, className: 'dbt-risk-line' },
        h('strong', null, risk.label),
        h(ConfidenceBadge, { value: risk.confidence, t }),
        ` ${risk.detail}`,
        risk.reasoning ? h('span', { className: 'dbt-muted' }, ` ${risk.reasoning}`) : null,
        h(EvidenceDetails, { items: risk.evidence, t }),
      )))
    }

    function HealthCard({ value, t }) {
      const noRisksKey = healthNoRisksMessageKey(value)
      return h('section', { className: 'dbt-card', 'aria-labelledby': 'dbt-q-risk' },
        h(QuestionHeading, { index: '02', id: 'dbt-q-risk' }, t('questions.risk')),
        h('p', { className: 'dbt-headline' }, value.headline),
        value.attention.length > 0
          ? h('div', { className: 'dbt-section' },
            h('h3', null, t('attention')),
            value.attention.map((deal, index) => {
              const flagged = deal.risks.filter((risk) => risk.state === '已发现')
              const unknown = deal.risks.filter((risk) => risk.state === '待核实')
              const primary = primaryRiskOf(deal.risks)
              const others = [...flagged.filter((risk) => risk !== primary), ...unknown]
              return h('article', { key: deal.opportunityId, className: index === 0 ? 'dbt-deal' : 'dbt-deal' },
                h('div', { className: 'dbt-deal-head' },
                  h('div', null,
                    h('h3', { className: 'dbt-deal-title' }, `${deal.name}`),
                    h('div', { className: 'dbt-deal-meta' }, `${deal.opportunityId} · ${deal.stage} · ${formatMoney(deal.amountCents)}`),
                  ),
                  h(HealthBadge, { value: deal.health.label, t }),
                ),
                primary
                  ? h('div', { className: 'dbt-item-body' },
                    h('strong', null, primary.label),
                    h(ConfidenceBadge, { value: primary.confidence, t }),
                    ` ${primary.detail}`,
                    h(EvidenceDetails, { items: primary.evidence, t }),
                  )
                  : null,
                others.length > 0
                  ? h('details', { className: 'dbt-details' },
                    h('summary', null, `${t('otherRisks')} · ${others.length}`),
                    others.map((risk, riskIndex) => h('div', { key: `${risk.id}-${riskIndex}`, className: 'dbt-risk-line' },
                      h('strong', null, risk.label),
                      h(ConfidenceBadge, { value: risk.confidence, t }),
                      ` ${risk.detail}`,
                      h(EvidenceDetails, { items: risk.evidence, t }),
                    )),
                  )
                  : null,
              )
            }),
          )
          : (noRisksKey !== null ? h('p', { className: 'dbt-line' }, t(noRisksKey)) : null),
        value.needsVerification.length > 0
          ? h('div', { className: 'dbt-section' },
            h('h3', null, t('alsoUnverified')),
            h('ul', { className: 'dbt-list' },
              value.needsVerification.map((deal) => h('li', { key: deal.opportunityId },
                h('div', { className: 'dbt-item-title' }, `${deal.name} · ${deal.opportunityId}`),
                h('div', { className: 'dbt-item-meta' }, `${deal.stage} · ${formatMoney(deal.amountCents)}`),
                h('div', { className: 'dbt-item-body' },
                  deal.risks.filter((risk) => risk.state === '待核实').map((risk, index) => h('div', { key: `${risk.id}-${index}`, className: 'dbt-risk-line' },
                    h('strong', null, risk.label),
                    ` ${risk.detail}`,
                  )),
                ),
              )),
            ),
          )
          : null,
        h(Footnote, { unknowns: value.unknowns, assumptions: value.assumptions, sources: value.sources, t }),
      )
    }

    function CostBreakdown({ value, t }) {
      const rows = [
        ...(value.costs?.categories ?? []).map((item) => [item.label, item.cents]),
        [t('quoteTotalCost'), value.costs?.totalCents],
        [t('quoteRevenueExVat'), value.costs?.revenueExVatCents],
      ]
      return h('dl', { className: 'dbt-kv' },
        rows.map(([label, cents], index) => [
          h('dt', { key: `dt-${index}` }, label),
          h('dd', { key: `dd-${index}` }, formatMoney(cents)),
        ]),
      )
    }

    function HistoryBlock({ value, t }) {
      if (!value.available) {
        return h('div', { className: 'dbt-muted' }, value.reason)
      }
      return h('div', null,
        h('div', { className: 'dbt-item-meta' }, `${value.projectType} · ${t('quoteHistorySample')} ${value.sampleSize}`),
        h('ul', { className: 'dbt-list', style: { marginTop: '8px' } },
          value.items.map((item) => h('li', { key: item.key },
            h('div', { className: 'dbt-item-title' }, item.label),
            h('div', { className: 'dbt-item-body' },
              `${item.currentText} / ${item.baselineText}`,
              item.deviationBps === null ? '' : ` · ${item.direction} ${formatPct(Math.abs(item.deviationBps))}`,
              item.flagged ? h('strong', { className: 'dbt-muted' }, ` · ${t('historyFlag')}`) : null,
            ),
          )),
        ),
        h(EvidenceDetails, { items: value.evidence, t }),
      )
    }

    function QuoteArticle({ quote, t }) {
      return h('article', { className: 'dbt-quote' },
        h('h3', { className: 'dbt-quote-title' }, quote.project),
        h('div', { className: 'dbt-quote-meta' },
          `${t('quoteLabel')} ${quote.quoteId}${quote.customer ? ` · ${quote.customer}` : ''} · ${quote.projectType}`,
        ),
        h('div', { className: 'dbt-verdict' },
          h(VerdictBadge, { value: quote.verdict, t }),
          h(ConfidenceBadge, { value: quote.confidence, t }),
          h('span', { className: 'dbt-line' }, quote.verdictReason),
        ),
        h('div', { className: 'dbt-metrics' },
          h('div', { className: 'dbt-metric' },
            h('div', { className: 'dbt-metric-label' }, t('quoteTrueMargin')),
            h('div', { className: 'dbt-metric-value' }, formatPct(quote.trueMarginBps)),
          ),
          h('div', { className: 'dbt-metric' },
            h('div', { className: 'dbt-metric-label' }, t('quoteFloorPrice')),
            h('div', { className: 'dbt-metric-value' }, formatMoney(quote.floorPriceCents)),
          ),
          h('div', { className: 'dbt-metric' },
            h('div', { className: 'dbt-metric-label' }, t('quoteTargetPrice')),
            h('div', { className: 'dbt-metric-value' }, formatMoney(quote.targetPriceCents)),
          ),
        ),
        h('div', { className: 'dbt-line' },
          `${t('quoteAmount')} ${formatMoney(quote.inputs.quoteAmountCents)} · ${t('quoteFloorMargin')} ${formatPct(quote.floorMarginBps)} · ${t('quoteTargetMargin')} ${formatPct(quote.targetMarginBps)}`,
        ),
        h('div', { className: 'dbt-section' },
          h('h3', null, t('quoteCosts')),
          h(CostBreakdown, { value: quote, t }),
        ),
        h('div', { className: 'dbt-section' },
          h('h3', null, t('quoteSensitivity')),
          h('ul', { className: 'dbt-list' },
            quote.sensitivity.map((item) => h('li', { key: item.key },
              h('div', { className: 'dbt-item-title' }, item.label),
              h('div', { className: 'dbt-item-meta' }, `${formatPct(item.marginBps)}（${item.deltaBps >= 0 ? '+' : ''}${formatPct(item.deltaBps)}）`),
            )),
          ),
        ),
        h('div', { className: 'dbt-section' },
          h('h3', null, t('quoteHistory')),
          h(HistoryBlock, { value: quote.historyDeviation, t }),
        ),
        h(EvidenceDetails, { items: quote.evidence, t, summary: t('numberSources') }),
        h(UnknownList, { items: quote.unknowns, t }),
        h('div', { className: 'dbt-must' }, quote.mustNegotiateText),
      )
    }

    function QuoteCard({ value, t }) {
      return h('section', { className: 'dbt-card', 'aria-labelledby': 'dbt-q-quote' },
        h(QuestionHeading, { index: '03', id: 'dbt-q-quote' }, t('questions.quote')),
        h('p', { className: 'dbt-headline' }, value.headline),
        value.unknowns?.length > 0 ? h(UnknownList, { items: value.unknowns, t }) : null,
        value.invalidQuotes?.length > 0
          ? h('div', { className: 'dbt-section' },
            h('h3', null, t('quoteInvalid')),
            h('ul', { className: 'dbt-list' },
              value.invalidQuotes.map((item, index) => h('li', { key: `${item.quoteId ?? 'row'}-${index}` },
                h('div', { className: 'dbt-item-title' }, item.quoteId || `#${item.row}`),
                h('div', { className: 'dbt-item-body' }, item.reason),
              )),
            ),
          )
          : null,
        h(Footnote, {
          unknowns: [],
          assumptions: value.assumptions,
          sources: value.sources,
          t,
        }),
        value.quotes.map((quote) => h(QuoteArticle, { key: quote.quoteId, quote, t })),
      )
    }

    function DataStrip({ data, t }) {
      return h('div', { className: 'dbt-strip' },
        h('div', null, h('span', { className: 'dbt-strip-label' }, t('dataAsOf')), h('strong', null, data.asOf)),
        h('div', null, h('span', { className: 'dbt-strip-label' }, t('quarter')), h('strong', null, data.quarter)),
        h('div', null, h('span', { className: 'dbt-strip-label' }, t('generatedAt')), h('strong', null, formatDateTime(data.generatedAt))),
        h('div', { className: 'dbt-strip-dir', title: data.dataDir ?? '' },
          h('span', { className: 'dbt-strip-label' }, t('dataDir')),
          h('strong', null, data.dataDir ?? '—'),
        ),
      )
    }

    function Unavailable({ data, t }) {
      return h('section', { className: 'dbt-card dbt-unavailable' },
        h('strong', null, data.message || t('dataDirMissing')),
        data.dataDir ? h('p', { className: 'dbt-muted' }, `${t('dataDir')}：${data.dataDir}`) : null,
      )
    }

    function HomeView({ t, data, error, loading, onRefresh }) {
      const ready = data?.ok === true
      const unavailable = data?.ok === false

      return h('div', { className: 'dbt-root' },
        h('style', null, CSS),
        h('div', { className: 'dbt-shell' },
          h('header', { className: 'dbt-header' },
            h('div', { className: 'dbt-heading' },
              h('div', { className: 'dbt-eyebrow' }, t('eyebrow')),
              h('div', { className: 'dbt-brandrow' },
                h('span', { className: 'dbt-mark' }, h(Icon, { size: 22 })),
                h('h1', { className: 'dbt-title' }, t('title')),
              ),
              h('p', { className: 'dbt-subtitle' }, t('subtitle')),
            ),
            h('div', { className: 'dbt-header-actions' },
              h('span', { className: 'dbt-readonly' }, t('readonly')),
              h('button', {
                type: 'button',
                className: 'dbt-button',
                onClick: onRefresh,
                disabled: loading,
              }, loading ? t('refreshing') : t('refresh')),
            ),
          ),
          error
            ? h('section', { className: 'dbt-card dbt-error', role: 'alert' },
              h('strong', null, t('loadFailed')),
              h('p', { className: 'dbt-muted' }, error === 'INVALID_SNAPSHOT' ? t('invalidSnapshot') : error),
            )
            : null,
          loading && data === null
            ? h('section', { className: 'dbt-card dbt-unavailable', role: 'status', 'aria-live': 'polite' }, t('loading'))
            : null,
          unavailable
            ? h(Unavailable, { data, t })
            : null,
          ready
            ? [
              h(DataStrip, { key: 'strip', data, t }),
              h(OverviewCard, { key: 'money', value: data.overview, t }),
              h(HealthCard, { key: 'risk', value: data.health, t }),
              h(QuoteCard, { key: 'quote', value: data.quotes, t }),
              h('footer', { key: 'footer', className: 'dbt-footer' },
                h('p', null, t('legend')),
                h('p', null, t('footerNote')),
                h('p', null, t('footerAgent')),
              ),
            ]
            : null,
          !ready && !unavailable && !loading && error === null
            ? h('section', { className: 'dbt-card dbt-unavailable' }, t('loadFailed'))
            : null,
        ),
      )
    }

    function Home({ t }) {
      const [state, setState] = useState({ data: null, error: null, loading: true })
      const load = useCallback(async (signal) => {
        setState((previous) => ({ ...previous, loading: true, error: null }))
        try {
          const response = await fetch(SNAPSHOT_URL, {
            method: 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
            signal,
          })
          let payload = null
          try {
            payload = await response.json()
          } catch {
            payload = null
          }
          if (!response.ok) {
            throw new Error(payload?.message || `HTTP ${response.status}`)
          }
          if (payload === null || typeof payload !== 'object') {
            throw new Error('INVALID_SNAPSHOT')
          }
          setState({ data: payload, error: null, loading: false })
        } catch (error) {
          if (error?.name === 'AbortError') return
          setState((previous) => ({
            ...previous,
            error: error instanceof Error ? error.message : String(error),
            loading: false,
          }))
        }
      }, [])

      useEffect(() => {
        const controller = new AbortController()
        void load(controller.signal)
        return () => controller.abort()
      }, [load])

      return h(HomeView, {
        data: state.data,
        error: state.error,
        loading: state.loading,
        onRefresh: () => { void load(undefined) },
        t,
      })
    }

    return {
      inject: ['slots', 'locale'],
      viewModel: { healthNoRisksMessageKey, primaryRiskOf },
      components: { HomeView, HealthCard, OverviewCard, QuoteCard, Unavailable },
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en: flattenLocale(en), zh: flattenLocale(zh) }), 'deals-butler: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, Home))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 5,
          label: () => t('panel'),
          locale: NS,
        }, Icon))
      },
    }
  },
})
