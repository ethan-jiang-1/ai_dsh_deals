window.__ModuleLoader__.load({
  id: '@local/dsh-deals-butler',
  factory(require: any) {
    const React = require('react')
    const { useCallback, useEffect, useRef, useState } = React
    const h = React.createElement

    const NS = 'dealsButler'
    const PANEL_ID = 'deals'
    const SNAPSHOT_URL = '/deals-butler/snapshot'

    const en = {
      panel: 'Business butler',
      brandName: 'Business butler',
      sidebarLabel: 'This week',
      title: "This week's three questions",
      eyebrow: 'V0.1 · Read-only judgment',
      subtitle: 'Three questions, one weekly readout. Every conclusion points back to its source.',
      readonly: 'Read-only',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      loading: 'Reading local data…',
      loadFailed: 'Could not load the local data.',
      invalidSnapshot: 'The snapshot response was not valid JSON.',
      retry: 'Retry',
      readAt: 'Read at',
      dataAsOf: 'Data as of',
      quarter: 'Quarter',
      generatedAt: 'Generated',
      dataDir: 'Data folder',
      dataDirMissing: 'No data folder found.',
      demoTag: 'Demo data',
      demoBannerCopy: 'This is example data, not your business data.',
      dataBasis: 'Data & basis',
      dataFacts: 'Read information',
      dataNature: 'Data nature',
      businessData: 'Business data',
      dataSources: 'Data sources',
      sourcesRead: 'Read',
      sourcesSkipped: 'Skipped',
      assumptions: 'Calculation assumptions',
      unknowns: 'Missing / needs verification',
      rules: 'Rules',
      rulesSource: 'Rules file',
      rulesWarnings: 'Rule warnings',
      close: 'Close',
      expand: 'Expand',
      collapse: 'Collapse',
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
      money: {
        gap: 'Short by',
        covered: 'Covered exactly',
        surplus: 'Over by',
        missing: 'Cannot be computed',
      },
      risk: {
        cannotJudge: 'Cannot judge',
        foundCount: 'deals have a confirmed risk',
        foundCountOne: 'deal has a confirmed risk',
        pendingCount: 'deals need verification',
        pendingCountOne: 'deal needs verification',
        riskCount: 'confirmed',
        pendingRiskCount: 'needs verification',
      },
      coverageTitle: 'Gap candidate deals (by amount)',
      coverageLabel: 'Quarter coverage',
      coverageFootnote: 'Listed by amount, not win probability; not a commitment to close.',
      byAmount: 'by amount',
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
      attention: 'Needs attention',
      alsoUnverified: 'Also waiting for verification',
      needsVerification: 'Needs verification',
      whatIsMissing: 'What is missing',
      otherRisks: 'Other risks',
      noRisks: 'No confirmed risk found in the loaded materials.',
      riskOthers: 'Other deals with no confirmed risk in the loaded materials',
      evidence: 'Evidence',
      numberSources: 'Sources for the figures',
      evidenceEmpty: 'No excerpt to show; more material is needed.',
      originalDocument: 'Original document',
      originalTable: 'Original table row',
      originalSnapshot: 'Snapshot entry',
      openOriginal: 'Open original',
      closeOriginal: 'Close original',
      originalLoading: 'Reading the original…',
      originalFailed: 'Could not read the original',
      originalSourceChanged: 'The excerpt no longer matches the current source.',
      originalTruncated: 'The original is larger than the view limit.',
      reasoning: 'Why this is inferred',
      evidenceKind: {
        table: 'Table row read',
        tableUnverified: 'Table row not verified',
        documentVerified: 'Original excerpt verified',
        documentUnverified: 'Original excerpt not verified',
        snapshot: 'Snapshot entry read',
        snapshotUnverified: 'Snapshot entry not verified',
      },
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
      quoteHistorySample: 'History sample',
      quoteHistoryEvidence: 'History sample evidence',
      quoteEvidence: 'Quote evidence',
      historyFlag: 'Material deviation',
      quoteCount: 'quotes',
      quoteNone: 'No quote can be computed.',
      quoteTableMissing: 'No quote table was read.',
      mustNegotiate: 'Terms that must be negotiated',
      mustCount: 'items',
      mustNone: 'No terms must be negotiated.',
      needed: 'Needed',
      columnsLabel: 'Columns',
      sourceEmail: 'Email',
      sourceMeeting: 'Meeting',
      sourcePhone: 'Phone',
      sourceDocument: 'Document',
      legend: 'Confidence: confirmed = backed by source text; inferred = reasoned from source text; missing = unknown.',
      footerNote: 'Read-only; nothing is written back to business systems.',
      footerAgent: 'For explanations and follow-up, open a 生意管家 session.',
      staleNotice: 'This refresh failed; still showing the last good result:',
      emptyTitle: 'No business data yet',
      emptyCopy: 'The butler only reads the local 生意管家/ folder. It does not ask you to fill in forms or write back to any business system, and it has not found data for this page yet.',
      emptyStep1: 'Put the company data there: targets, opportunities, contracts, collections, quotes, and the interaction/signal inputs. Raw source files go in 原始资料/. An administrator can help with the first setup.',
      emptyStep2: 'Then choose Refresh at the top right. The three questions will appear here.',
      emptyStep3: 'Not sure what to put there? Check the required files.',
      emptyNote: 'If the data is ready but still does not appear, ask an administrator to confirm the data folder this page reads.',
    }

    const zh = {
      panel: '生意管家',
      brandName: '生意管家',
      sidebarLabel: '本周三问',
      title: '本周三问',
      eyebrow: 'V0.1 · 只读判断',
      subtitle: '三个问题，一张本周的账。每条结论都能回到原始材料。',
      readonly: '只读',
      refresh: '重新读取',
      refreshing: '读取中…',
      loading: '正在读取本地数据…',
      loadFailed: '读取失败',
      invalidSnapshot: '快照返回值无法解析。',
      retry: '重试',
      readAt: '读取于',
      dataAsOf: '数据日期',
      quarter: '季度',
      generatedAt: '生成于',
      dataDir: '数据目录',
      dataDirMissing: '没有找到数据目录。',
      demoTag: '演示数据',
      demoBannerCopy: '当前读取的是示例数据，不是你的业务数据。',
      dataBasis: '数据与口径',
      dataFacts: '读取信息',
      dataNature: '数据性质',
      businessData: '业务数据',
      dataSources: '数据源',
      sourcesRead: '已读',
      sourcesSkipped: '跳过',
      assumptions: '计算口径',
      unknowns: '未读到 / 待核实',
      rules: '规则',
      rulesSource: '规则文件',
      rulesWarnings: '规则警告',
      close: '关闭',
      expand: '展开',
      collapse: '收起',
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
      money: {
        gap: '还差',
        covered: '刚好覆盖',
        surplus: '多出',
        missing: '算不出来',
      },
      risk: {
        cannotJudge: '无法判断',
        foundCount: '单有已发现风险',
        foundCountOne: '单有已发现风险',
        pendingCount: '单待核实',
        pendingCountOne: '单待核实',
        riskCount: '项已发现',
        pendingRiskCount: '项待核实',
      },
      coverageTitle: '缺口候选（按金额）',
      coverageLabel: '本季覆盖',
      coverageFootnote: '按金额列出，不按赢单概率；不代表最终会签。',
      byAmount: '按金额',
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
      attention: '需要关注',
      alsoUnverified: '另有材料不足的商机',
      needsVerification: '待核实',
      whatIsMissing: '缺什么',
      otherRisks: '其他风险',
      noRisks: '已读材料中未发现已证实的风险。',
      riskOthers: '其余在已读材料中未见已发现风险的商机',
      evidence: '证据',
      numberSources: '数字出处',
      evidenceEmpty: '没有可展示的摘录；需要补材料。',
      originalDocument: '原文文件',
      originalTable: '原表该行',
      originalSnapshot: '快照条目',
      openOriginal: '打开原文',
      closeOriginal: '收起原文',
      originalLoading: '正在读取原文…',
      originalFailed: '读取原文失败',
      originalSourceChanged: '摘录与当前原文不一致。',
      originalTruncated: '原文超过显示上限，已截断。',
      reasoning: '推断原因',
      evidenceKind: {
        table: '表格行已读',
        tableUnverified: '表格行未核对',
        documentVerified: '原文摘录已核对',
        documentUnverified: '原文摘录未核对',
        snapshot: '快照条目已读',
        snapshotUnverified: '快照条目未核对',
      },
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
      quoteHistorySample: '历史样本',
      quoteHistoryEvidence: '历史样本证据',
      quoteEvidence: '报价证据',
      historyFlag: '明显偏差',
      quoteCount: '笔报价',
      quoteNone: '没有可计算的报价。',
      quoteTableMissing: '没有读到报价单。',
      mustNegotiate: '必须谈的条款',
      mustCount: '条',
      mustNone: '没有必须谈的条款。',
      needed: '需要',
      columnsLabel: '列',
      sourceEmail: '邮件',
      sourceMeeting: '会议',
      sourcePhone: '电话',
      sourceDocument: '文档',
      legend: '置信度：已证实＝有原文；推断＝有依据的推理；缺失＝不知道。',
      footerNote: '只读，不写回任何业务系统。',
      footerAgent: '需要解释或追问时，在新会话里选择「生意管家」。',
      staleNotice: '本次读取失败，仍显示上次结果：',
      emptyTitle: '还没有读到生意数据',
      emptyCopy: '生意管家只看本地的 生意管家/ 文件夹，不会让你填表，也不会写回任何业务系统。它还没有在这个页面读到数据。',
      emptyStep1: '把公司的数据放进来：目标、商机、合同、回款、报价和互动态/信号，原始材料放在 原始资料/。第一次接入可以让管理员帮忙。',
      emptyStep2: '数据放好后，点右上角的「重新读取」，这里会出现本周三问。',
      emptyStep3: '不确定放什么？看看需要哪些文件。',
      emptyNote: '如果数据已经准备好，但这里还是没有，请管理员确认页面读取的数据目录。',
    }

    const CSS = `
.dbt-root {
  --dbt-ink: var(--dsw-alias-label-primary);
  --dbt-muted: var(--dsw-alias-label-secondary);
  --dbt-surface: var(--dsw-alias-bg-base);
  --dbt-raised: var(--dsw-alias-bg-layer-1);
  --dbt-line: var(--dsw-alias-border-l2);
  --dbt-line-soft: var(--dsw-alias-border-l1);
  --dbt-danger: var(--dsw-alias-state-error-primary);
  --dbt-warn: var(--dsw-alias-state-warn-primary);
  --dbt-success: var(--dsw-alias-state-success-primary);
  --dbt-brand: var(--dsw-alias-brand-primary);
  --dbt-fill-soft: color-mix(in srgb, var(--dbt-ink) 4%, transparent);
  --dbt-fill-strong: color-mix(in srgb, var(--dbt-ink) 8%, transparent);
  --dbt-base: var(--dsh-content-font-size, 14px);
  --dbt-fs-11: calc(var(--dbt-base) * 0.79);
  --dbt-fs-12: calc(var(--dbt-base) * 0.86);
  --dbt-fs-13: calc(var(--dbt-base) * 0.93);
  --dbt-fs-15: calc(var(--dbt-base) * 1.07);
  --dbt-fs-18: calc(var(--dbt-base) * 1.3);
  --dbt-fs-22: calc(var(--dbt-base) * 1.58);
  --dbt-fs-answer: calc(var(--dbt-base) * 2.2);
  height: 100%;
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--dbt-surface);
  color: var(--dbt-ink);
  font-size: var(--dbt-base);
  line-height: 1.5;
}
.dbt-root [hidden] { display: none !important; }
.dbt-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.dbt-scroll-locked { overflow: hidden; }
.dbt-page {
  width: 100%;
  max-width: 980px;
  min-height: 100%;
  margin: 0 auto;
  padding: calc(var(--dsh-frame-top-clearance, 0px) + 28px) clamp(16px, 4vw, 40px) 42px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}
.dbt-page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}
.dbt-product-line {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-12);
}
.dbt-title {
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
  margin-top: 9px;
  color: var(--dbt-muted);
  font-size: var(--dbt-fs-12);
  line-height: 1.5;
}
.dbt-header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 2px;
}
.dbt-readonly-chip {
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
  gap: 6px;
  padding: 5px 10px;
  border: 1px solid var(--dbt-line);
  border-radius: 8px;
  background: transparent;
  color: var(--dbt-ink);
  font: inherit;
  font-size: var(--dbt-fs-12);
  line-height: 1.5;
  cursor: pointer;
  white-space: nowrap;
}
.dbt-btn:hover:not(:disabled) { background: var(--dbt-fill-soft); }
.dbt-btn-ghost { border-color: transparent; color: var(--dbt-muted); padding-inline: 8px; }
.dbt-btn-ghost:hover:not(:disabled) { color: var(--dbt-ink); }
.dbt-btn:disabled { opacity: 0.55; cursor: default; }
.dbt-btn:focus-visible, .dbt-expand-btn:focus-visible, .dbt-evidence-btn:focus-visible,
.dbt-drawer-close:focus-visible, .dbt-text-btn:focus-visible, .dbt-unknown-link:focus-visible {
  outline: 2px solid var(--dbt-brand);
  outline-offset: 2px;
}
.dbt-demo-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 22px;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--dbt-warn) 30%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dbt-warn) 10%, transparent);
  color: var(--dbt-ink);
  font-size: var(--dbt-fs-12);
  line-height: 1.65;
}
.dbt-demo-tag {
  flex: none;
  padding: 2px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dbt-warn) 18%, transparent);
  color: var(--dbt-ink);
  font-size: var(--dbt-fs-11);
  font-weight: 600;
  line-height: 1.5;
}
.dbt-stale, .dbt-error, .dbt-loading {
  margin-top: 16px;
  padding: 10px 14px;
  border: 1px solid var(--dbt-line);
  border-radius: 10px;
  background: var(--dbt-fill-soft);
  font-size: var(--dbt-fs-12);
  line-height: 1.65;
}
.dbt-stale, .dbt-error { border-color: color-mix(in srgb, var(--dbt-danger) 45%, var(--dbt-line)); }
.dbt-error strong, .dbt-stale strong { font-weight: 600; }
.dbt-error p { margin: 4px 0 8px; color: var(--dbt-muted); }
.dbt-question {
  padding: 26px 0 28px;
  border-top: 1px solid var(--dbt-line);
}
.dbt-question-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 11px;
}
.dbt-question-title { display: flex; align-items: baseline; gap: 12px; min-width: 0; }
.dbt-q-index { color: var(--dbt-muted); font-size: var(--dbt-fs-11); font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
.dbt-q-label { margin: 0; font-size: var(--dbt-fs-15); line-height: 1.4; font-weight: 600; letter-spacing: -0.01em; }
.dbt-expand-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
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
.dbt-expand-btn .dbt-icon { transition: transform 0.18s ease; }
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
.dbt-answer-negative { color: var(--dbt-danger); }
.dbt-support-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin-top: 10px;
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
  color: var(--dbt-success);
  border-color: color-mix(in srgb, var(--dbt-success) 25%, transparent);
  background: color-mix(in srgb, var(--dbt-success) 9%, transparent);
}
.dbt-tag[data-tone="danger"] {
  color: var(--dbt-danger);
  border-color: color-mix(in srgb, var(--dbt-danger) 25%, transparent);
  background: color-mix(in srgb, var(--dbt-danger) 9%, transparent);
}
.dbt-tag[data-tone="warn"] {
  color: var(--dbt-warn);
  border-color: color-mix(in srgb, var(--dbt-warn) 30%, transparent);
  background: color-mix(in srgb, var(--dbt-warn) 9%, transparent);
}
.dbt-tag[data-tone="brand"] {
  color: var(--dbt-brand);
  border-color: color-mix(in srgb, var(--dbt-brand) 25%, transparent);
  background: color-mix(in srgb, var(--dbt-brand) 8%, transparent);
}
.dbt-tag[data-tone="muted"], .dbt-tag[data-tone="neutral"] { color: var(--dbt-muted); background: var(--dbt-fill-soft); }
.dbt-coverage {
  display: flex;
  height: 8px;
  margin-top: 16px;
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
.dbt-details { margin-top: 18px; font-size: var(--dbt-fs-12); }
.dbt-detail-block { padding-top: 16px; margin-top: 16px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-details > .dbt-detail-block:first-child { border-top: 0; padding-top: 0; margin-top: 0; }
.dbt-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 9px; }
.dbt-detail-title { margin: 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.5; font-weight: 600; }
.dbt-detail-hint { margin-left: 6px; color: var(--dbt-muted); font-size: var(--dbt-fs-11); font-weight: 400; }
.dbt-detail-note, .dbt-detail-footnote { margin: 10px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.65; }
.dbt-detail-actions { margin-top: 16px; display: flex; flex-wrap: wrap; gap: 8px; }
.dbt-evidence-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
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
.dbt-danger-text { color: var(--dbt-danger); }
.dbt-deal { padding: 12px 0; border-top: 1px solid var(--dbt-line-soft); }
.dbt-deal:first-child { border-top: 0; padding-top: 0; }
.dbt-deal + .dbt-deal { margin-top: 12px; padding-top: 12px; }
.dbt-deal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.dbt-deal-name { color: var(--dbt-ink); font-size: var(--dbt-fs-13); line-height: 1.5; font-weight: 600; }
.dbt-deal-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; margin-top: 3px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-deal-primary { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 7px; margin-top: 7px; color: var(--dbt-ink); font-size: var(--dbt-fs-13); line-height: 1.65; }
.dbt-risk-name { font-weight: 600; }
.dbt-risk-text { color: var(--dbt-muted); font-size: var(--dbt-fs-12); }
.dbt-deal-note { margin-top: 5px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-quote-detail { margin-top: 16px; }
.dbt-quote-title { margin: 0; font-size: var(--dbt-fs-15); line-height: 1.4; }
.dbt-quote-meta { margin-top: 3px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); }
.dbt-quote-reason { margin: 8px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0; margin: 14px 0 12px; }
.dbt-metric { min-width: 0; padding-right: 16px; }
.dbt-metric + .dbt-metric { padding-left: 16px; border-left: 1px solid var(--dbt-line-soft); }
.dbt-metric-label { display: block; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; }
.dbt-metric-value { display: block; margin-top: 2px; color: var(--dbt-ink); font-size: var(--dbt-fs-18); line-height: 1.25; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.dbt-metric-value.negative { color: var(--dbt-danger); }
.dbt-quote-prices { color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-quote-prices strong { color: var(--dbt-ink); font-weight: 600; }
.dbt-must { margin-top: 20px; padding-left: 16px; border-left: 2px solid var(--dbt-ink); }
.dbt-must-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; }
.dbt-must-title { color: var(--dbt-ink); font-size: var(--dbt-fs-13); font-weight: 600; }
.dbt-must-count { color: var(--dbt-muted); font-size: var(--dbt-fs-11); }
.dbt-must-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.dbt-must-list li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-must-num { color: var(--dbt-muted); font-variant-numeric: tabular-nums; }
.dbt-subdetails { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-subdetails summary { display: flex; align-items: center; gap: 8px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.6; font-weight: 600; cursor: pointer; list-style: none; }
.dbt-subdetails summary::-webkit-details-marker { display: none; }
.dbt-subdetails summary .dbt-detail-hint { margin-left: auto; }
.dbt-subdetails summary .dbt-icon { width: 14px; height: 14px; color: var(--dbt-muted); transition: transform 0.18s ease; }
.dbt-subdetails[open] summary .dbt-icon { transform: rotate(180deg); }
.dbt-sub-content { padding-top: 12px; }
.dbt-sub-content .dbt-detail-head:not(:first-child) { margin-top: 16px; }
.dbt-kv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; margin: 0; font-size: var(--dbt-fs-12); line-height: 1.6; }
.dbt-kv dt { color: var(--dbt-muted); }
.dbt-kv dd { margin: 0; color: var(--dbt-ink); text-align: right; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dbt-kv .total { color: var(--dbt-ink); font-weight: 600; }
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
.dbt-empty { padding-top: 34px; }
.dbt-empty-mark { width: 48px; height: 48px; margin-bottom: 18px; display: grid; place-items: center; border: 1px solid var(--dbt-line-soft); border-radius: 14px; background: var(--dbt-fill-soft); color: var(--dbt-muted); }
.dbt-empty-title { margin: 0 0 8px; font-size: var(--dbt-fs-22); line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; }
.dbt-empty-copy { margin: 0 0 12px; max-width: 660px; color: var(--dbt-muted); font-size: var(--dbt-fs-13); line-height: 1.75; }
.dbt-empty-message { margin: 0 0 20px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-step-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; max-width: 720px; }
.dbt-step-list li { display: grid; grid-template-columns: 20px minmax(0, 1fr); gap: 10px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-step-num { color: var(--dbt-ink); font-variant-numeric: tabular-nums; font-weight: 600; }
.dbt-empty-note { margin: 20px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-text-btn { padding: 0; border: 0; background: none; color: var(--dbt-ink); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.dbt-footer { margin-top: auto; padding-top: 26px; border-top: 1px solid var(--dbt-line-soft); color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.7; }
.dbt-footer p { margin: 0; }
.dbt-overlay { position: absolute; inset: 0; z-index: 20; }
.dbt-backdrop { position: absolute; inset: 0; background: color-mix(in srgb, var(--dbt-ink) 18%, transparent); }
.dbt-drawer { position: absolute; top: 0; right: 0; bottom: 0; z-index: 21; width: min(440px, 94%); display: flex; flex-direction: column; border-left: 1px solid var(--dbt-line); background: var(--dbt-surface); animation: dbt-drawer-in 0.18s ease-out; }
@keyframes dbt-drawer-in { from { transform: translateX(18px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
.dbt-drawer-header { flex: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 20px 22px 14px; border-bottom: 1px solid var(--dbt-line-soft); }
.dbt-drawer-kicker { margin-bottom: 6px; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; }
.dbt-drawer-title { margin: 0; color: var(--dbt-ink); font-size: var(--dbt-fs-18); line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; }
.dbt-drawer-sub { margin-top: 5px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.55; }
.dbt-drawer-close { flex: none; width: 28px; height: 28px; display: grid; place-items: center; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--dbt-muted); cursor: pointer; }
.dbt-drawer-close:hover { color: var(--dbt-ink); background: var(--dbt-fill-soft); }
.dbt-drawer-body { overflow-y: auto; padding: 16px 22px 28px; }
.dbt-drawer .dbt-kv { grid-template-columns: minmax(88px, 120px) minmax(0, 1fr); }
.dbt-drawer .dbt-kv dd { text-align: left; }
.dbt-drawer-content { display: grid; gap: 16px; }
.dbt-drawer-section { padding-top: 16px; margin-top: 16px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-drawer-section:first-child { padding-top: 0; margin-top: 0; border-top: 0; }
.dbt-drawer-section h3 { margin: 0 0 8px; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.5; font-weight: 600; }
.dbt-drawer-section h4 { margin: 12px 0 4px; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.5; font-weight: 600; }
.dbt-drawer-section h4:first-child { margin-top: 0; }
.dbt-drawer-note { margin: 8px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.65; }
.dbt-sources-group { margin-top: 6px; }
.dbt-sources-group strong { display: block; color: var(--dbt-muted); font-weight: 500; }
.dbt-sources-group ul { margin: 4px 0 0; padding-left: 1em; }
.dbt-sources-group li { overflow-wrap: anywhere; }
.dbt-evidence-group + .dbt-evidence-group { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--dbt-line-soft); }
.dbt-evidence-group-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; margin-bottom: 4px; }
.dbt-evidence-group-label { color: var(--dbt-ink); font-size: var(--dbt-fs-13); line-height: 1.6; font-weight: 600; }
.dbt-risk-detail { margin: 7px 0 0; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-risk-reason { margin: 5px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.65; }
.dbt-evidence-list { display: grid; gap: 0; margin-top: 8px; }
.dbt-evidence-item { padding: 10px 0; border-top: 1px solid var(--dbt-line-soft); }
.dbt-evidence-item:first-child { border-top: 0; padding-top: 0; }
.dbt-evidence-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.5; }
.dbt-evidence-type { display: inline-flex; padding: 1px 6px; border: 1px solid var(--dbt-line-soft); border-radius: 999px; color: var(--dbt-muted); background: var(--dbt-fill-soft); font-size: var(--dbt-fs-11); white-space: nowrap; }
.dbt-evidence-file { color: var(--dbt-ink); font-weight: 500; overflow-wrap: anywhere; }
.dbt-evidence-locator { color: var(--dbt-muted); }
.dbt-evidence-source { color: var(--dbt-muted); }
.dbt-evidence-columns { color: var(--dbt-muted); }
.dbt-evidence-excerpt { margin: 6px 0 0; padding-left: 9px; border-left: 2px solid var(--dbt-line-soft); color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.dbt-evidence-reason { margin: 5px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.6; }
.dbt-evidence-open { margin-top: 6px; }
.dbt-original { margin-top: 8px; padding: 10px 12px; border: 1px solid var(--dbt-line-soft); border-radius: 8px; background: var(--dbt-fill-soft); }
.dbt-original-status { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; }
.dbt-original-error { color: var(--dbt-danger); font-size: var(--dbt-fs-11); line-height: 1.6; }
.dbt-original-note { margin: 6px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-11); line-height: 1.6; }
.dbt-original-text { margin: 8px 0 0; max-height: 320px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--dbt-ink); font-size: var(--dbt-fs-12); line-height: 1.7; }
.dbt-original-text mark { background: color-mix(in srgb, var(--dbt-warn) 24%, transparent); color: var(--dbt-ink); padding: 0 2px; border-radius: 2px; }
.dbt-original-table-wrap { margin-top: 8px; overflow-x: auto; }
.dbt-original-table { border-collapse: collapse; width: max-content; min-width: 100%; font-size: var(--dbt-fs-11); line-height: 1.6; }
.dbt-original-table th, .dbt-original-table td { border: 1px solid var(--dbt-line-soft); padding: 4px 6px; text-align: left; vertical-align: top; }
.dbt-original-table th { color: var(--dbt-muted); font-weight: 500; background: var(--dbt-fill-soft); }
.dbt-icon { width: 1em; height: 1em; display: inline-block; vertical-align: -0.12em; flex: none; }
.dbt-quote-folder .dbt-quote-detail { margin-top: 10px; }
.dbt-muted { color: var(--dbt-muted); }
.dbt-line { margin: 8px 0 0; color: var(--dbt-muted); font-size: var(--dbt-fs-12); line-height: 1.6; }
@media (max-width: 760px) {
  .dbt-page { padding-top: calc(var(--dsh-frame-top-clearance, 0px) + 20px); }
  .dbt-header-actions { padding-top: 0; }
  .dbt-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 0; }
  .dbt-title { font-size: calc(var(--dbt-base) * 1.75); }
  .dbt-answer-main { font-size: calc(var(--dbt-base) * 1.8); }
  .dbt-drawer { width: 100%; }
  .dbt-question { padding: 22px 0 24px; }
}
`

    // The host's workspace picker is useful in a general coding harness; in the
    // butler harness its "Workspaces" header and folder rows only add concepts the
    // owner does not need. Keep the session rows (the host's stable data attributes
    // are documented integration markers) and drop that chrome.
    const SHELL_CSS = `
[data-sidebar-workspace-header] { display: none !important; }
[data-row-key^="workspace:"] { display: none !important; }
`

    const FAVICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36" fill="none"><path d="M10 6.5h15.5A2.5 2.5 0 0 1 28 9v18a2.5 2.5 0 0 1-2.5 2.5H10A2.5 2.5 0 0 1 7.5 27V9A2.5 2.5 0 0 1 10 6.5Z" stroke="#2563EB" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 6.5v23" stroke="#1D4ED8" stroke-width="1.8"/><path d="M16.5 13h7.5M16.5 18h7.5M16.5 23h5" stroke="#0F766E" stroke-width="1.8" stroke-linecap="round"/><circle cx="15.4" cy="9.7" r="1" fill="#0F766E"/></svg>'
    const FAVICON_URL = `data:image/svg+xml,${encodeURIComponent(FAVICON_SVG)}`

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

    function formatMoney(cents: any) {
      if (cents === null || cents === undefined) return '—'
      const sign = cents < 0 ? '-' : ''
      const abs = Math.abs(cents)
      const yuan = Math.floor(abs / 100)
      const fen = abs % 100
      const grouped = String(yuan).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return `${sign}¥${grouped}${fen === 0 ? '' : `.${String(fen).padStart(2, '0')}`}`
    }

    function formatPct(bps: any) {
      if (bps === null || bps === undefined) return '—'
      const abs = Math.abs(bps)
      return `${bps < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}%`
    }

    function formatDateTime(value: any) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return value
      return date.toLocaleString()
    }

    function flattenLocale(source: any, prefix = '', target = {}) {
      for (const [key, value] of Object.entries(source)) {
        const full = prefix === '' ? key : `${prefix}.${key}`
        if (value !== null && typeof value === 'object' && !Array.isArray(value)) flattenLocale(value, full, target)
        else (target as any)[full] = String(value)
      }
      return target
    }

    function healthNoRisksMessageKey(value: any) {
      if (value === null || typeof value !== 'object') return null
      if (value.opportunityTableRead !== true || !Number.isInteger(value.checkedCount) || value.checkedCount <= 0) return null
      if (Array.isArray(value.attention) && value.attention.length > 0) return null
      if (Array.isArray(value.needsVerification) && value.needsVerification.length > 0) return null
      return 'noRisks'
    }

    function primaryRiskOf(risks: any) {
      const flagged = (Array.isArray(risks) ? risks : []).filter((risk) => risk?.state === '已发现')
      return flagged.find((risk) => risk.confidence === '已证实') ?? flagged[0] ?? null
    }

    function countPhrase(t: any, count: any, manyKey: any, oneKey: any) {
      return `${count} ${t(count === 1 ? oneKey : manyKey)}`
    }

    function evidenceKindKey(item: any) {
      const kind = item?.kind
      const verified = item?.verified !== false
      if (kind === 'table') return verified ? 'evidenceKind.table' : 'evidenceKind.tableUnverified'
      if (kind === 'snapshot') return verified ? 'evidenceKind.snapshot' : 'evidenceKind.snapshotUnverified'
      return verified ? 'evidenceKind.documentVerified' : 'evidenceKind.documentUnverified'
    }

    function coverageSegments(value: any) {
      const figures = value?.figures ?? {}
      const target = figures.targetCents
      const signed = figures.signedCents
      const high = figures.highConfidenceCents
      if (typeof target !== 'number' || target <= 0 || typeof signed !== 'number' || typeof high !== 'number') return null
      const signedPart = Math.max(0, Math.min(target, signed))
      const likelyPart = Math.max(0, Math.min(target - signedPart, high))
      return {
        target,
        signed: signedPart,
        likely: likelyPart,
        gap: Math.max(0, target - signedPart - likelyPart),
      }
    }

    function Badge({ tone = 'neutral', children }: any) {
      return h('span', { className: 'dbt-tag', 'data-tone': tone }, children)
    }

    function ConfidenceBadge({ value, t }: any) {
      const item = (CONFIDENCE as any)[value]
      return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
    }

    function HealthBadge({ value, t }: any) {
      const item = (HEALTH as any)[value]
      return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
    }

    function VerdictBadge({ value, t }: any) {
      const item = (VERDICT as any)[value]
      return h(Badge, { tone: item?.tone ?? 'muted' }, item ? t(item.key) : value)
    }

    function Icon({ name, size = 16 }: any) {
      const paths = {
        book: [
          ['path', { d: 'M10 6.5h15.5A2.5 2.5 0 0 1 28 9v18a2.5 2.5 0 0 1-2.5 2.5H10A2.5 2.5 0 0 1 7.5 27V9A2.5 2.5 0 0 1 10 6.5Z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' }],
          ['path', { d: 'M12.5 6.5v23', stroke: 'currentColor', strokeWidth: 1.8 }],
          ['path', { d: 'M16.5 13h7.5M16.5 18h7.5M16.5 23h5', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }],
        ],
        lock: [
          ['rect', { x: 8, y: 16, width: 20, height: 15, rx: 3, stroke: 'currentColor', strokeWidth: 2 }],
          ['path', { d: 'M12 16v-4a6 6 0 0 1 12 0v4', stroke: 'currentColor', strokeWidth: 2 }],
        ],
        info: [
          ['circle', { cx: 18, cy: 18, r: 11, stroke: 'currentColor', strokeWidth: 2 }],
          ['path', { d: 'M18 16v8M18 11.5v.5', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }],
        ],
        refresh: [
          ['path', { d: 'M28 15a11 11 0 1 0 2 8', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', fill: 'none' }],
          ['path', { d: 'M28 8v7h-7', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }],
        ],
        chevron: [
          ['path', { d: 'm12 14 6 6 6-6', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' }],
        ],
        doc: [
          ['path', { d: 'M10 7h10l6 6v17H10z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round', fill: 'none' }],
          ['path', { d: 'M20 7v6h6M14 19h10M14 23h7', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', fill: 'none' }],
        ],
        x: [
          ['path', { d: 'm11 11 14 14M25 11 11 25', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', fill: 'none' }],
        ],
      }
      const children = ((paths as any)[name] ?? []).map(([tag, attrs]: any, index: any) => h(tag, { key: index, ...attrs }))
      return h('svg', {
        className: 'dbt-icon',
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        fill: 'none',
        'aria-hidden': true,
        focusable: 'false',
      }, children)
    }

    function BrandMark({ size = 24 }: any) {
      return h(Icon, { name: 'book', size })
    }

    function BrandName({ t }: any) {
      return h('span', {
        style: {
          fontSize: 18,
          fontWeight: 600,
          letterSpacing: '0.01em',
          whiteSpace: 'nowrap',
          color: 'inherit',
        },
      }, t('brandName'))
    }

    function UnknownList({ t, items, title }: any) {
      const list = Array.isArray(items) ? items : []
      if (list.length === 0) return null
      return h('div', { className: 'dbt-unknowns' },
        h('strong', null, title ?? t('unknowns')),
        h('ul', null, list.map((item, index) => h('li', { key: `${item.item}-${index}` },
          `${item.item}：${item.reason}${item.needed ? ` · ${t('needed')}：${item.needed}` : ''}`,
        ))),
      )
    }

    function HighlightedSource({ text, highlight }: any) {
      const start = highlight?.start
      const end = highlight?.end
      if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= text.length && start < end) {
        return h('pre', { className: 'dbt-original-text' },
          text.slice(0, start),
          h('mark', null, text.slice(start, end)),
          text.slice(end),
        )
      }
      return h('pre', { className: 'dbt-original-text' }, text)
    }

    function OriginalContent({ t, result }: any) {
      if (!result || typeof result !== 'object') return null
      const verified = result.verified !== false
      const kindKey = result.kind === 'table'
        ? 'originalTable'
        : result.kind === 'snapshot'
          ? 'originalSnapshot'
          : 'originalDocument'
      const row = result.row
      return h('div', { className: 'dbt-original' },
        h('div', { className: 'dbt-original-status' },
          h('span', { className: 'dbt-evidence-type' }, t(kindKey)),
          verified ? null : h('span', { className: 'dbt-original-error' }, t('originalSourceChanged')),
        ),
        !verified && result.reason ? h('p', { className: 'dbt-original-note' }, result.reason) : null,
        result.truncated ? h('p', { className: 'dbt-original-note' }, t('originalTruncated')) : null,
        row && Array.isArray(row.headers) && Array.isArray(row.values)
          ? h('div', { className: 'dbt-original-table-wrap' },
            h('table', { className: 'dbt-original-table' },
              h('thead', null, h('tr', null, row.headers.map((header: any, index: any) => h('th', { key: index }, header)))),
              h('tbody', null, h('tr', null, row.headers.map((_header: any, index: any) => h('td', { key: index }, row.values[index] ?? '')))),
            ),
          )
          : (typeof result.text === 'string' ? h(HighlightedSource, { text: result.text, highlight: result.highlight }) : null),
        result.note ? h('p', { className: 'dbt-original-note' }, result.note) : null,
      )
    }

    function EvidenceItem({ t, item, asOf, quarter }: any) {
      const [open, setOpen] = useState(false)
      const [state, setState] = useState({ loading: false, data: null, error: null })
      const evidenceId = typeof item?.evidenceId === 'string' ? item.evidenceId : null
      const sourceTypeText = item?.origin === 'l1' && item.sourceType ? `L1 · ${sourceTypeLabel(t, item.sourceType)}` : null

      useEffect(() => {
        if (!open || evidenceId === null) return undefined
        const controller = new AbortController()
        setState({ loading: true, data: null, error: null })
        const params = new URLSearchParams()
        params.set('id', evidenceId)
        if (asOf) params.set('asOf', asOf)
        if (quarter) params.set('quarter', quarter)
        fetch(`/deals-butler/evidence?${params.toString()}`, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal,
        })
          .then(async (response) => {
            let payload = null
            try {
              payload = await response.json()
            } catch {
              payload = null
            }
            if (!response.ok) throw new Error(payload?.message || `HTTP ${response.status}`)
            if (payload === null || typeof payload !== 'object' || payload.ok !== true) {
              throw new Error(payload?.message || 'EVIDENCE_FAILED')
            }
            setState({ loading: false, data: payload, error: null })
          })
          .catch((error) => {
            if (error?.name === 'AbortError') return
            setState({ loading: false, data: null, error: error instanceof Error ? error.message : String(error) })
          })
        return () => controller.abort()
      }, [open, evidenceId, asOf, quarter])

      return h('div', { className: 'dbt-evidence-item' },
        h('div', { className: 'dbt-evidence-meta' },
          h('span', { className: 'dbt-evidence-type' }, t(evidenceKindKey(item))),
          h('span', { className: 'dbt-evidence-file' }, item.file ?? ''),
          sourceTypeText ? h('span', { className: 'dbt-evidence-source' }, sourceTypeText) : null,
          item.locator ? h('span', { className: 'dbt-evidence-locator' }, item.locator) : null,
          Array.isArray(item.columns) && item.columns.length > 0 ? h('span', { className: 'dbt-evidence-columns' }, `${t('columnsLabel')} ${item.columns.join('、')}`) : null,
        ),
        h('p', { className: 'dbt-evidence-excerpt' }, item.excerpt ?? ''),
        item.reason ? h('p', { className: 'dbt-evidence-reason' }, item.reason) : null,
        evidenceId === null ? null : h('button', {
          type: 'button',
          className: 'dbt-evidence-btn dbt-evidence-open',
          'aria-expanded': open,
          onClick: () => setOpen(!open),
        }, h(Icon, { name: 'doc' }), open ? t('closeOriginal') : t('openOriginal')),
        open ? (state.loading
          ? h('div', { className: 'dbt-original' }, h('p', { className: 'dbt-original-note' }, t('originalLoading')))
          : state.error
            ? h('div', { className: 'dbt-original' }, h('p', { className: 'dbt-original-error' }, `${t('originalFailed')}：${state.error}`))
            : state.data
              ? h(OriginalContent, { t, result: state.data })
              : null)
          : null,
      )
    }

    function EvidenceGroup({ t, group, asOf, quarter }: any) {
      const items = Array.isArray(group.evidence) ? group.evidence : []
      return h('section', { className: 'dbt-drawer-section dbt-evidence-group' },
        h('div', { className: 'dbt-evidence-group-head' },
          h('span', { className: 'dbt-evidence-group-label' }, group.label),
          group.confidence ? h(ConfidenceBadge, { value: group.confidence, t }) : null,
          group.state ? h(Badge, { tone: 'neutral' }, group.state) : null,
        ),
        group.detail ? h('p', { className: 'dbt-risk-detail' }, group.detail) : null,
        group.reasoning ? h('p', { className: 'dbt-risk-reason' }, `${t('reasoning')}：${group.reasoning}`) : null,
        items.length === 0
          ? h('p', { className: 'dbt-drawer-note' }, t('evidenceEmpty'))
          : h('div', { className: 'dbt-evidence-list' }, items.map((item: any, index: any) => h(EvidenceItem, { key: index, t, item, asOf, quarter }))),
      )
    }

    function EvidenceDrawer({ t, drawer, asOf, quarter }: any) {
      const groups = Array.isArray(drawer?.groups) ? drawer.groups : []
      return h('div', { className: 'dbt-drawer-content' },
        groups.length === 0
          ? h('p', { className: 'dbt-drawer-note' }, t('evidenceEmpty'))
          : groups.map((group: any, index: any) => h(EvidenceGroup, { key: index, t, group, asOf, quarter })),
        drawer?.note ? h('p', { className: 'dbt-drawer-note' }, drawer.note) : null,
      )
    }

    function sourceTypeLabel(t: any, sourceType: any) {
      if (sourceType === 'email') return t('sourceEmail')
      if (sourceType === 'meeting') return t('sourceMeeting')
      if (sourceType === 'phone') return t('sourcePhone')
      if (sourceType === 'document') return t('sourceDocument')
      return ''
    }

    function sourceLabel(t: any, item: any) {
      const origin = item.origin === 'l1' ? ' · L1' : ''
      const sourceTypeText = item.sourceType ? sourceTypeLabel(t, item.sourceType) : ''
      const sourceType = item.origin === 'l1' && sourceTypeText ? ` · ${sourceTypeText}` : ''
      const sheet = item.format === 'xlsx' && item.sheet ? ` · ${item.sheet}` : ''
      const warnings = Array.isArray(item.warnings) && item.warnings.length > 0 ? ` · ${item.warnings.join('；')}` : ''
      return `${item.file}${origin}${sourceType}${sheet}${item.kind === 'table' && Number.isInteger(item.rows) ? ` · ${item.rows}` : ''}${item.reason ? ` · ${item.reason}` : ''}${warnings}`
    }

    function collectSources(data: any) {
      const read = new Map()
      const skipped = new Map()
      for (const part of [data?.overview, data?.health, data?.quotes]) {
        for (const item of part?.sources?.read ?? []) {
          const key = `${item.kind ?? ''}|${item.file}`
          if (!read.has(key)) read.set(key, item)
        }
        for (const item of part?.sources?.skipped ?? []) {
          const key = `${item.kind ?? ''}|${item.file}|${item.reason ?? ''}`
          if (!skipped.has(key)) skipped.set(key, item)
        }
      }
      return { read: [...read.values()], skipped: [...skipped.values()] }
    }

    function SourceGroup({ t, title, items }: any) {
      return h('div', { className: 'dbt-sources-group' },
        h('strong', null, title),
        items.length === 0
          ? h('span', { className: 'dbt-muted' }, '—')
          : h('ul', null, items.map((item: any, index: any) => h('li', { key: `${item.file}-${index}` }, sourceLabel(t, item)))),
      )
    }

    function DataDrawer({ t, data }: any) {
      const sources = collectSources(data)
      const facts = [
        [t('dataAsOf'), data?.asOf ?? '—'],
        [t('quarter'), data?.quarter ?? '—'],
        [t('readAt'), formatDateTime(data?.generatedAt)],
        [t('dataDir'), data?.dataDir ?? '—'],
        [t('dataNature'), data?.ok === true ? (data.demo ? t('demoTag') : t('businessData')) : '—'],
      ]
      const questions = [
        { label: t('questions.money'), value: data?.overview },
        { label: t('questions.risk'), value: data?.health },
        { label: t('questions.quote'), value: data?.quotes },
      ]
      const unknownGroups = questions
        .map(({ label, value }) => ({ label, items: value?.unknowns ?? [] }))
        .filter((group) => group.items.length > 0)
      const assumptionGroups = questions
        .map(({ label, value }) => ({ label, items: value?.assumptions ?? [] }))
        .filter((group) => group.items.length > 0)
      const rules = data?.overview?.rulesSource ?? data?.health?.rulesSource ?? data?.quotes?.rulesSource
      const warnings = [...new Set([
        ...(data?.overview?.rulesWarnings ?? []),
        ...(data?.health?.rulesWarnings ?? []),
        ...(data?.quotes?.rulesWarnings ?? []),
      ])]
      return h('div', { className: 'dbt-drawer-content' },
        h('section', { className: 'dbt-drawer-section' },
          h('h3', null, t('dataFacts')),
          h('dl', { className: 'dbt-kv' },
            facts.flatMap(([label, value], index) => [
              h('dt', { key: `dt-${index}` }, label),
              h('dd', { key: `dd-${index}` }, value),
            ]),
          ),
        ),
        h('section', { className: 'dbt-drawer-section' },
          h('h3', null, t('dataSources')),
          h(SourceGroup, { t, title: t('sourcesRead'), items: sources.read }),
          h(SourceGroup, { t, title: t('sourcesSkipped'), items: sources.skipped }),
        ),
        (rules || warnings.length > 0) ? h('section', { className: 'dbt-drawer-section' },
          h('h3', null, t('rules')),
          rules ? h('p', { className: 'dbt-drawer-note' }, `${t('rulesSource')}：${rules.file} · ${rules.status}${rules.reason ? ` · ${rules.reason}` : ''}`) : null,
          warnings.length > 0 ? h('div', null,
            h('h4', null, t('rulesWarnings')),
            h('ul', { className: 'dbt-plain-list' }, warnings.map((warning, index) => h('li', { key: index }, warning))),
          ) : null,
        ) : null,
        h('section', { className: 'dbt-drawer-section' },
          h('h3', null, t('assumptions')),
          assumptionGroups.length === 0
            ? h('p', { className: 'dbt-drawer-note' }, '—')
            : assumptionGroups.map((group) => h('div', { key: group.label },
              h('h4', null, group.label),
              h('ul', { className: 'dbt-plain-list' }, group.items.map((item: any, index: any) => h('li', { key: index }, item))),
            )),
        ),
        h('section', { className: 'dbt-drawer-section' },
          h('h3', null, t('unknowns')),
          unknownGroups.length === 0
            ? h('p', { className: 'dbt-drawer-note' }, '—')
            : unknownGroups.map((group) => h('div', { key: group.label },
              h('h4', null, group.label),
              h('ul', { className: 'dbt-plain-list' }, group.items.map((item: any, index: any) => h('li', { key: index },
                `${item.item}：${item.reason}${item.needed ? ` · ${t('needed')}：${item.needed}` : ''}`,
              ))),
            )),
        ),
      )
    }

    function DrawerShell({ t, drawer, onClose, closeRef, drawerRef, children }: any) {
      return h('div', { className: 'dbt-overlay' },
        h('div', { className: 'dbt-backdrop', onClick: onClose, 'aria-hidden': true }),
        h('aside', {
          ref: drawerRef,
          className: 'dbt-drawer',
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': 'dbt-drawer-title',
        },
          h('header', { className: 'dbt-drawer-header' },
            h('div', null,
              drawer?.kicker ? h('div', { className: 'dbt-drawer-kicker' }, drawer.kicker) : null,
              h('h2', { id: 'dbt-drawer-title', className: 'dbt-drawer-title' }, drawer?.title ?? ''),
              drawer?.sub ? h('div', { className: 'dbt-drawer-sub' }, drawer.sub) : null,
            ),
            h('button', {
              ref: closeRef,
              type: 'button',
              className: 'dbt-drawer-close',
              'aria-label': t('close'),
              onClick: onClose,
            }, h(Icon, { name: 'x' })),
          ),
          h('div', { className: 'dbt-drawer-body' }, children),
        ),
      )
    }

    function QuestionHead({ t, index, title, open, onToggle, controls }: any) {
      return h('div', { className: 'dbt-question-head' },
        h('div', { className: 'dbt-question-title' },
          h('span', { className: 'dbt-q-index' }, index),
          h('h2', { className: 'dbt-q-label' }, title),
        ),
        h('button', {
          type: 'button',
          className: 'dbt-expand-btn',
          'aria-expanded': open,
          'aria-controls': controls,
          onClick: onToggle,
        }, h('span', null, open ? t('collapse') : t('expand')), h(Icon, { name: 'chevron' })),
      )
    }

    function EvidenceButton({ t, onClick, label }: any) {
      return h('button', { type: 'button', className: 'dbt-evidence-btn', onClick },
        h(Icon, { name: 'doc' }),
        label ?? t('evidence'),
      )
    }

    function OverviewSection({ t, value, onOpenEvidence, onOpenData }: any) {
      const [open, setOpen] = useState(false)
      const figures = value?.figures ?? {}
      const gap = figures.gapCents
      let answer
      if (gap === null || gap === undefined) answer = t('money.missing')
      else if (gap > 0) answer = `${t('money.gap')} ${formatMoney(gap)}`
      else if (gap === 0) answer = t('money.covered')
      else answer = `${t('money.surplus')} ${formatMoney(-gap)}`

      const figureEvidence = value?.figureEvidence ?? {}
      const segments = coverageSegments(value)
      const deals = value?.gapCoverage?.deals ?? []
      const week = value?.weekOverWeek
      const collections = value?.collections
      const unknowns = value?.unknowns ?? []

      const openFigures = () => onOpenEvidence({
        kicker: t('evidence'),
        title: t('numberSources'),
        sub: `${value?.quarter ?? ''} · ${value?.asOf ?? ''}`,
        groups: [
          { label: t('figures.target'), evidence: figureEvidence.target ?? [] },
          { label: t('figures.signed'), evidence: figureEvidence.signed ?? [] },
          { label: t('figures.highConfidence'), evidence: figureEvidence.highConfidence ?? [] },
        ],
      })
      const openGap = () => onOpenEvidence({
        kicker: t('evidence'),
        title: t('coverageTitle'),
        sub: t('byAmount'),
        groups: deals.map((deal: any) => ({
          label: deal.name,
          detail: `${t('missingCondition')}：${deal.missingCondition}`,
          state: deal.stage,
          confidence: null,
          evidence: deal.evidence ?? [],
        })),
      })
      const openWeek = () => onOpenEvidence({
        kicker: t('evidence'),
        title: t('weekTitle'),
        sub: week?.baselineCapturedAt ?? '',
        groups: (week?.changes ?? []).map((change: any) => ({
          label: `${change.name} · ${change.field}`,
          detail: change.reason ?? '',
          evidence: change.evidence ?? [],
        })),
      })
      const openCollections = () => onOpenEvidence({
        kicker: t('evidence'),
        title: t('collections'),
        sub: `${value?.quarter ?? ''}`,
        groups: [{ label: t('collections'), evidence: collections?.evidence ?? [] }],
      })

      return h('section', { className: 'dbt-question', 'aria-labelledby': 'dbt-q-money' },
        h('div', { id: 'dbt-q-money' },
          h(QuestionHead, {
            t,
            index: '01',
            title: t('questions.money'),
            open,
            onToggle: () => setOpen(!open),
            controls: 'dbt-details-money',
          }),
        ),
        h('div', { className: 'dbt-answer-line' },
          h('p', { className: 'dbt-answer-main' }, answer),
          h(ConfidenceBadge, { value: figures.confidence?.gap, t }),
        ),
        (gap === null || gap === undefined) && value?.headline ? h('div', { className: 'dbt-support-line' }, h('span', null, value.headline)) : null,
        h('div', { className: 'dbt-support-line' },
          h('span', null, h('span', { className: 'dbt-support-label' }, t('figures.signed')), ' ', h('strong', null, formatMoney(figures.signedCents)), ' ', h(ConfidenceBadge, { value: figures.confidence?.signed, t })),
          h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
          h('span', null, h('span', { className: 'dbt-support-label' }, t('figures.highConfidence')), ' ', h('strong', null, formatMoney(figures.highConfidenceCents)), ' ', h(ConfidenceBadge, { value: figures.confidence?.highConfidence, t })),
          h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
          h('span', null, h('span', { className: 'dbt-support-label' }, t('figures.target')), ' ', h('strong', null, formatMoney(figures.targetCents)), ' ', h(ConfidenceBadge, { value: figures.confidence?.target, t })),
        ),
        segments ? h('div', {
          className: 'dbt-coverage',
          role: 'img',
          'aria-label': `${t('coverageLabel')}：${t('figures.signed')} ${formatMoney(figures.signedCents)}，${t('figures.highConfidence')} ${formatMoney(figures.highConfidenceCents)}，${t('figures.gap')} ${formatMoney(figures.gapCents)}`,
        },
          h('span', { className: 'dbt-seg dbt-seg-signed', style: { flexGrow: segments.signed } }),
          h('span', { className: 'dbt-seg dbt-seg-likely', style: { flexGrow: segments.likely } }),
          h('span', { className: 'dbt-seg dbt-seg-gap', style: { flexGrow: segments.gap } }),
        ) : null,
        unknowns.length > 0 ? h('button', { type: 'button', className: 'dbt-unknown-link', onClick: onOpenData }, `${t('unknowns')} · ${unknowns.length}`) : null,
        h('div', { id: 'dbt-details-money', className: 'dbt-details', hidden: !open },
          deals.length > 0 ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('coverageTitle'), h('span', { className: 'dbt-detail-hint' }, t('byAmount'))),
              h(EvidenceButton, { t, label: t('evidence'), onClick: openGap }),
            ),
            h('ul', { className: 'dbt-compact-list' }, deals.map((deal: any) => h('li', { key: deal.opportunityId },
              h('div', { className: 'dbt-row-line' },
                h('span', { className: 'dbt-row-name' }, deal.name),
                h('span', { className: 'dbt-row-amount' }, formatMoney(deal.amountCents)),
              ),
              h('div', { className: 'dbt-row-meta' }, `${deal.stage} · ${t('probability')} ${formatPct(deal.probabilityBps)} · ${t('missingCondition')}：${deal.missingCondition}`),
            ))),
            h('p', { className: 'dbt-detail-footnote' }, t('coverageFootnote')),
          ) : null,
          week ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('weekTitle'), week.available && week.baselineCapturedAt ? h('span', { className: 'dbt-detail-hint' }, week.baselineCapturedAt) : null),
              week.available && (week.changes?.length ?? 0) > 0 ? h(EvidenceButton, { t, onClick: openWeek }) : null,
            ),
            !week.available
              ? h('p', { className: 'dbt-detail-note' }, week.reason ?? '')
              : (week.changes?.length ?? 0) === 0
                ? h('p', { className: 'dbt-detail-note' }, t('weekNoChanges'))
                : h('ul', { className: 'dbt-compact-list' }, week.changes.map((change: any, index: any) => h('li', { key: `${change.opportunityId}-${change.field}-${index}` },
                  h('div', { className: 'dbt-row-line' },
                    h('span', { className: 'dbt-row-name' }, change.name),
                    h('span', { className: 'dbt-row-amount' }, change.field === '金额'
                      ? `${change.deltaCents >= 0 ? '+' : '−'}${formatMoney(Math.abs(change.deltaCents))}`
                      : `${change.fromStage} → ${change.toStage}`),
                  ),
                  h('div', { className: 'dbt-row-meta' }, change.field === '金额'
                    ? `金额 ${formatMoney(change.fromCents)} → ${formatMoney(change.toCents)}${change.reason ? `；${change.reason}` : ''}`
                    : `${change.reason ?? ''}`),
                ))),
          ) : null,
          collections ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('collections')),
              collections.available ? h(EvidenceButton, { t, onClick: openCollections }) : null,
            ),
            collections.available
              ? h('div', { className: 'dbt-metrics-row' },
                h('span', null, `${t('due')} `, h('strong', null, formatMoney(collections.dueCents))),
                h('span', null, `${t('received')} `, h('strong', null, formatMoney(collections.receivedCents))),
                h('span', null, `${t('outstanding')} `, h('strong', null, formatMoney(collections.outstandingCents))),
                h('span', null, `${t('overdue')} `, h('strong', { className: collections.overdueCents > 0 ? 'dbt-danger-text' : undefined }, formatMoney(collections.overdueCents))),
              )
              : h('p', { className: 'dbt-detail-note' }, collections.reason ?? ''),
          ) : null,
          h('div', { className: 'dbt-detail-actions' }, h(EvidenceButton, { t, label: t('numberSources'), onClick: openFigures })),
          h(UnknownList, { t, items: unknowns }),
        ),
      )
    }

    function dealGroups(deal: any, pendingOnly = false) {
      return (deal?.risks ?? [])
        .filter((risk: any) => !pendingOnly || risk.state === '待核实')
        .map((risk: any) => ({
          label: risk.label,
          state: risk.state,
          confidence: risk.confidence,
          detail: risk.detail,
          reasoning: risk.reasoning,
          evidence: risk.evidence ?? [],
        }))
    }

    function DealArticle({ t, deal, onOpenEvidence, pendingOnly = false }: any) {
      const flagged = deal?.health?.flaggedCount ?? 0
      const unknownCount = deal?.health?.unknownCount ?? 0
      const primary = pendingOnly ? null : primaryRiskOf(deal?.risks)
      const open = () => onOpenEvidence({
        kicker: t('evidence'),
        title: deal.name,
        sub: `${deal.opportunityId} · ${formatMoney(deal.amountCents)} · ${deal.stage}`,
        groups: dealGroups(deal, pendingOnly),
      })
      return h('article', { className: 'dbt-deal' },
        h('div', { className: 'dbt-deal-head' },
          h('div', null,
            h('div', { className: 'dbt-deal-name' }, deal.name),
            h('div', { className: 'dbt-deal-meta' },
              h(HealthBadge, { value: deal.health?.label, t }),
              h('span', null, formatMoney(deal.amountCents)),
              h('span', { 'aria-hidden': true }, '·'),
              h('span', null, deal.stage),
              !pendingOnly && flagged > 0 ? h('span', null, `${flagged} ${t('risk.riskCount')}`) : null,
              pendingOnly && unknownCount > 0 ? h('span', null, `${unknownCount} ${t('risk.pendingRiskCount')}`) : null,
            ),
          ),
          h(EvidenceButton, { t, label: pendingOnly ? t('whatIsMissing') : t('evidence'), onClick: open }),
        ),
        primary ? h('div', { className: 'dbt-deal-primary' },
          h('span', { className: 'dbt-risk-name' }, primary.label),
          h(ConfidenceBadge, { value: primary.confidence, t }),
          h('span', { className: 'dbt-risk-text' }, primary.detail),
        ) : null,
        pendingOnly ? h('div', { className: 'dbt-deal-note' },
          (deal.risks ?? []).filter((risk: any) => risk.state === '待核实').map((risk: any, index: any) => h('div', { key: `${risk.id}-${index}` },
            h('strong', null, risk.label), `：${risk.detail}`,
          )),
        ) : null,
      )
    }

    function RiskSection({ t, value, onOpenEvidence, onOpenData }: any) {
      const [open, setOpen] = useState(false)
      const tableRead = value?.opportunityTableRead === true
      const checked = Number.isInteger(value?.checkedCount) && value.checkedCount > 0
      const flagged = Number.isInteger(value?.flaggedDealCount) ? value.flaggedDealCount : 0
      const unknownCount = Number.isInteger(value?.unknownDealCount) ? value.unknownDealCount : 0
      const noRisksKey = healthNoRisksMessageKey(value)
      let answer
      if (!tableRead || !checked) answer = t('risk.cannotJudge')
      else if (flagged > 0) answer = countPhrase(t, flagged, 'risk.foundCount', 'risk.foundCountOne')
      else if (unknownCount > 0) answer = countPhrase(t, unknownCount, 'risk.pendingCount', 'risk.pendingCountOne')
      else if (noRisksKey !== null) answer = t(noRisksKey)
      else answer = t('risk.cannotJudge')

      const attention = Array.isArray(value?.attention) ? value.attention : []
      const pending = Array.isArray(value?.needsVerification) ? value.needsVerification : []
      const unknowns = value?.unknowns ?? []
      const others = (value?.opportunities ?? []).filter((deal: any) => (deal?.health?.flaggedCount ?? 0) === 0 && (deal?.health?.unknownCount ?? 0) === 0)

      return h('section', { className: 'dbt-question', 'aria-labelledby': 'dbt-q-risk' },
        h('div', { id: 'dbt-q-risk' },
          h(QuestionHead, {
            t,
            index: '02',
            title: t('questions.risk'),
            open,
            onToggle: () => setOpen(!open),
            controls: 'dbt-details-risk',
          }),
        ),
        h('div', { className: 'dbt-answer-line' },
          h('p', { className: 'dbt-answer-main' }, answer),
          flagged > 0 && unknownCount > 0 ? h(Badge, { tone: 'warn' }, countPhrase(t, unknownCount, 'risk.pendingCount', 'risk.pendingCountOne')) : null,
        ),
        (!tableRead || !checked) && value?.headline ? h('div', { className: 'dbt-support-line' }, h('span', null, value.headline)) : null,
        attention.length > 0 ? h('div', { className: 'dbt-support-line' }, h('span', null, attention.map((deal: any) => deal.name).join(' · '))) : null,
        pending.length > 0 ? h('div', { className: 'dbt-support-line' },
          h('span', { className: 'dbt-support-label' }, `${t('needsVerification')}：`),
          h('span', null, pending.map((deal: any) => deal.name).join(' · ')),
        ) : null,
        unknowns.length > 0 ? h('button', { type: 'button', className: 'dbt-unknown-link', onClick: onOpenData }, `${t('unknowns')} · ${unknowns.length}`) : null,
        h('div', { id: 'dbt-details-risk', className: 'dbt-details', hidden: !open },
          attention.length > 0 ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('attention'), h('span', { className: 'dbt-detail-hint' }, `${attention.length}`)),
            ),
            h('div', null, attention.map((deal: any) => h(DealArticle, { key: deal.opportunityId, t, deal, onOpenEvidence }))),
          ) : null,
          pending.length > 0 ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' },
              h('h3', { className: 'dbt-detail-title' }, t('needsVerification'), h('span', { className: 'dbt-detail-hint' }, `${pending.length}`)),
            ),
            h('div', null, pending.map((deal: any) => h(DealArticle, { key: deal.opportunityId, t, deal, onOpenEvidence, pendingOnly: true }))),
          ) : null,
          others.length > 0 && tableRead ? h('p', { className: 'dbt-detail-note' }, `${t('riskOthers')}：${others.map((deal: any) => deal.name).join('、')}`) : null,
          h(UnknownList, { t, items: unknowns }),
        ),
      )
    }

    function CostBreakdown({ t, quote }: any) {
      const rows = [
        ...((quote?.costs?.categories ?? []).map((item: any) => [item.label, item.cents])),
        [t('quoteTotalCost'), quote?.costs?.totalCents],
        [t('quoteRevenueExVat'), quote?.costs?.revenueExVatCents],
      ]
      return h('dl', { className: 'dbt-kv' },
        rows.flatMap(([label, cents], index) => [
          h('dt', { key: `dt-${index}` }, label),
          h('dd', { key: `dd-${index}` }, formatMoney(cents)),
        ]),
      )
    }

    function HistoryBlock({ t, value }: any) {
      if (!value?.available) return h('p', { className: 'dbt-detail-note' }, value?.reason ?? t('quoteHistoryUnavailable'))
      return h('div', null,
        h('div', { className: 'dbt-detail-note' }, `${value.projectType ?? ''} · ${t('quoteHistorySample')} ${value.sampleSize ?? '—'}`),
        h('ul', { className: 'dbt-plain-list' }, (value.items ?? []).map((item: any) => h('li', { key: item.key },
          `${item.label}：${item.currentText} / ${item.baselineText}`,
          item.deviationBps === null || item.deviationBps === undefined ? '' : ` · ${item.direction} ${formatPct(Math.abs(item.deviationBps))}`,
          item.flagged ? h('strong', { className: 'dbt-muted' }, ` · ${t('historyFlag')}`) : null,
        ))),
      )
    }

    function QuoteDetail({ t, quote, onOpenEvidence }: any) {
      const must = Array.isArray(quote?.mustNegotiate) ? quote.mustNegotiate : []
      const history = quote?.historyDeviation
      return h('div', { className: 'dbt-quote-detail' },
        h('h3', { className: 'dbt-quote-title' }, quote.project),
        h('div', { className: 'dbt-quote-meta' },
          `${t('quoteLabel')} ${quote.quoteId}${quote.customer ? ` · ${quote.customer}` : ''} · ${quote.projectType}`,
        ),
        h('div', { className: 'dbt-answer-line' },
          h(VerdictBadge, { value: quote.verdict, t }),
          h(ConfidenceBadge, { value: quote.confidence, t }),
        ),
        h('p', { className: 'dbt-quote-reason' }, quote.verdictReason ?? ''),
        h('div', { className: 'dbt-metrics' },
          h('div', { className: 'dbt-metric' },
            h('span', { className: 'dbt-metric-label' }, t('quoteTrueMargin')),
            h('span', { className: 'dbt-metric-value' }, formatPct(quote.trueMarginBps)),
          ),
          h('div', { className: 'dbt-metric' },
            h('span', { className: 'dbt-metric-label' }, t('quoteFloorMargin')),
            h('span', { className: 'dbt-metric-value' }, formatPct(quote.floorMarginBps)),
          ),
          h('div', { className: 'dbt-metric' },
            h('span', { className: 'dbt-metric-label' }, t('quoteTargetMargin')),
            h('span', { className: 'dbt-metric-value' }, formatPct(quote.targetMarginBps)),
          ),
          h('div', { className: 'dbt-metric' },
            h('span', { className: 'dbt-metric-label' }, t('quoteAmount')),
            h('span', { className: 'dbt-metric-value' }, formatMoney(quote.inputs?.quoteAmountCents)),
          ),
        ),
        h('div', { className: 'dbt-quote-prices' },
          `${t('quoteFloorPrice')} `, h('strong', null, formatMoney(quote.floorPriceCents)),
          ` · ${t('quoteTargetPrice')} `, h('strong', null, formatMoney(quote.targetPriceCents)),
        ),
        h('div', { className: 'dbt-must' },
          h('div', { className: 'dbt-must-head' },
            h('span', { className: 'dbt-must-title' }, t('mustNegotiate')),
            h('span', { className: 'dbt-must-count' }, `${must.length} ${t('mustCount')}`),
          ),
          must.length > 0
            ? h('ol', { className: 'dbt-must-list' }, must.map((item: any, index: any) => h('li', { key: item.key ?? index },
              h('span', { className: 'dbt-must-num' }, String(index + 1)),
              h('span', null, `${item.label}：${item.demand}`),
            )))
            : h('p', { className: 'dbt-line' }, t('mustNone')),
        ),
        h('details', { className: 'dbt-subdetails' },
          h('summary', null,
            h('span', null, `${t('quoteCosts')} · ${t('quoteSensitivity')}`),
            h(Icon, { name: 'chevron' }),
          ),
          h('div', { className: 'dbt-sub-content' },
            h('div', { className: 'dbt-detail-head' }, h('h3', { className: 'dbt-detail-title' }, t('quoteCosts'))),
            h(CostBreakdown, { t, quote }),
            h('div', { className: 'dbt-detail-head' }, h('h3', { className: 'dbt-detail-title' }, t('quoteSensitivity'))),
            h('ul', { className: 'dbt-plain-list' }, (quote.sensitivity ?? []).map((item: any) => h('li', { key: item.key },
              `${item.label}：${formatPct(item.marginBps)}（`,
              h('span', { className: 'dbt-delta' }, `${item.deltaBps === null || item.deltaBps === undefined ? '—' : `${item.deltaBps >= 0 ? '+' : ''}${formatPct(item.deltaBps)}`}`),
              '）',
            ))),
          ),
        ),
        h('details', { className: 'dbt-subdetails' },
          h('summary', null,
            h('span', null, t('quoteHistory')),
            history?.available ? h('span', { className: 'dbt-detail-hint' }, `${history.projectType ?? ''} · ${history.sampleSize ?? ''}`) : null,
            h(Icon, { name: 'chevron' }),
          ),
          h('div', { className: 'dbt-sub-content' },
            h(HistoryBlock, { t, value: history }),
            (history?.evidence?.length ?? 0) > 0 ? h('div', { className: 'dbt-detail-actions' },
              h(EvidenceButton, {
                t,
                label: t('quoteHistoryEvidence'),
                onClick: () => onOpenEvidence({
                  kicker: t('evidence'),
                  title: t('quoteHistoryEvidence'),
                  sub: quote.project ?? '',
                  groups: [{ label: t('quoteHistory'), evidence: history.evidence }],
                }),
              }),
            ) : null,
          ),
        ),
        h('div', { className: 'dbt-detail-actions' },
          h(EvidenceButton, {
            t,
            label: t('quoteEvidence'),
            onClick: () => onOpenEvidence({
              kicker: t('evidence'),
              title: t('quoteEvidence'),
              sub: `${quote.quoteId} · ${quote.project}`,
              groups: [{ label: quote.project, evidence: quote.evidence ?? [] }],
            }),
          }),
        ),
        h(UnknownList, { t, items: quote.unknowns }),
      )
    }

    function QuoteSection({ t, value, onOpenEvidence, onOpenData }: any) {
      const [open, setOpen] = useState(false)
      const quotes = Array.isArray(value?.quotes) ? value.quotes : []
      const single = quotes.length === 1 ? quotes[0] : null
      let answer = value?.quotesTableRead === false ? t('quoteTableMissing') : t('quoteNone')
      let answerConfidence = value?.confidence
      if (single) {
        const info = (VERDICT as any)[single.verdict]
        answer = info ? t(info.key) : single.verdict
        answerConfidence = single.confidence
      } else if (quotes.length > 1) {
        answer = `${quotes.length} ${t('quoteCount')}`
      }
      const unknowns = value?.unknowns ?? []
      const invalid = value?.invalidQuotes ?? []
      return h('section', { className: 'dbt-question', 'aria-labelledby': 'dbt-q-quote' },
        h('div', { id: 'dbt-q-quote' },
          h(QuestionHead, {
            t,
            index: '03',
            title: t('questions.quote'),
            open,
            onToggle: () => setOpen(!open),
            controls: 'dbt-details-quote',
          }),
        ),
        h('div', { className: 'dbt-answer-line' },
          h('p', { className: `dbt-answer-main${single && single.verdict === '不能接' ? ' dbt-answer-negative' : ''}` }, answer),
          h(ConfidenceBadge, { value: answerConfidence, t }),
        ),
        single ? h('div', { className: 'dbt-support-line' },
          h('span', null, single.project),
          h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
          h('span', null, `${t('quoteTrueMargin')} `, h('strong', null, formatPct(single.trueMarginBps))),
          h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
          h('span', null, `${t('quoteFloorMargin')} `, h('strong', null, formatPct(single.floorMarginBps))),
        ) : h('div', { className: 'dbt-support-line' }, h('span', null, value?.headline ?? '')),
        single?.verdictReason ? h('p', { className: 'dbt-line' }, single.verdictReason) : null,
        unknowns.length > 0 ? h('button', { type: 'button', className: 'dbt-unknown-link', onClick: onOpenData }, `${t('unknowns')} · ${unknowns.length}`) : null,
        h('div', { id: 'dbt-details-quote', className: 'dbt-details', hidden: !open },
          invalid.length > 0 ? h('div', { className: 'dbt-detail-block' },
            h('div', { className: 'dbt-detail-head' }, h('h3', { className: 'dbt-detail-title' }, t('quoteInvalid'))),
            h('ul', { className: 'dbt-compact-list' }, invalid.map((item: any, index: any) => h('li', { key: `${item.quoteId ?? 'row'}-${index}` },
              h('div', { className: 'dbt-row-name' }, item.quoteId || `#${item.row}`),
              h('div', { className: 'dbt-row-meta' }, item.reason),
            ))),
          ) : null,
          quotes.length === 1 ? h(QuoteDetail, { t, quote: quotes[0], onOpenEvidence }) : null,
          quotes.length > 1 ? h('div', { className: 'dbt-quote-list' }, quotes.map((quote: any, index: any) => h('details', {
            key: quote.quoteId ?? index,
            className: 'dbt-quote-folder',
          },
            h('summary', null,
              h('span', { className: 'dbt-quote-summary-title' }, quote.project),
              h(VerdictBadge, { value: quote.verdict, t }),
              h('span', { className: 'dbt-quote-summary-margin' }, formatPct(quote.trueMarginBps)),
            ),
            h(QuoteDetail, { t, quote, onOpenEvidence }),
          ))) : null,
          h(UnknownList, { t, items: unknowns }),
        ),
      )
    }

    function EmptyState({ t, data, onOpenData }: any) {
      return h('section', { className: 'dbt-empty' },
        h('div', { className: 'dbt-empty-mark' }, h(Icon, { name: 'book', size: 22 })),
        h('h2', { className: 'dbt-empty-title' }, t('emptyTitle')),
        h('p', { className: 'dbt-empty-copy' }, t('emptyCopy')),
        data?.message ? h('p', { className: 'dbt-empty-message' }, data.message) : null,
        h('ol', { className: 'dbt-step-list' },
          h('li', null, h('span', { className: 'dbt-step-num' }, '1'), h('span', null, t('emptyStep1'))),
          h('li', null, h('span', { className: 'dbt-step-num' }, '2'), h('span', null, t('emptyStep2'))),
          h('li', null, h('span', { className: 'dbt-step-num' }, '3'),
            h('span', null, t('emptyStep3'), ' ', h('button', { type: 'button', className: 'dbt-text-btn', onClick: onOpenData }, t('dataBasis'))),
          ),
        ),
        h('p', { className: 'dbt-empty-note' }, t('emptyNote')),
      )
    }

    function ErrorState({ t, error, onRefresh }: any) {
      return h('section', { className: 'dbt-error', role: 'alert' },
        h('strong', null, t('loadFailed')),
        h('p', null, error === 'INVALID_SNAPSHOT' ? t('invalidSnapshot') : error),
        h('button', { type: 'button', className: 'dbt-btn', onClick: onRefresh }, t('retry')),
      )
    }

    function HomeView({ t, data, error, loading, onRefresh }: any) {
      const [drawer, setDrawer] = useState(null)
      const closeRef = useRef(null)
      const drawerRef = useRef(null)

      useEffect(() => {
        if (!drawer || typeof document === 'undefined') return undefined
        const previous = document.activeElement
        closeRef.current?.focus?.()
        const onKey = (event: any) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            setDrawer(null)
            return
          }
          if (event.key !== 'Tab' || !drawerRef.current) return
          const focusable = drawerRef.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
          if (focusable.length === 0) return
          const first = focusable[0] as HTMLElement
          const last = focusable[focusable.length - 1] as HTMLElement
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('keydown', onKey)
          if (previous && typeof (previous as HTMLElement).focus === 'function') (previous as HTMLElement).focus()
        }
      }, [drawer])

      const ready = data?.ok === true
      const empty = data !== null && data !== undefined && data.ok === false
      const openData = () => setDrawer({
        type: 'data',
        kicker: t('dataFacts'),
        title: t('dataBasis'),
        sub: data?.ok === true ? `${data.asOf} · ${data.quarter}` : (data?.message ?? ''),
      })
      const openEvidence = (value: any) => setDrawer({ type: 'evidence', ...value })
      const headerData = data?.ok === true || empty ? data : null

      return h('div', { className: 'dbt-root' },
        h('style', null, CSS),
        h('div', { className: `dbt-scroll${drawer ? ' dbt-scroll-locked' : ''}` },
          h('div', { className: 'dbt-page' },
            h('header', { className: 'dbt-page-header' },
              h('div', { className: 'dbt-heading' },
                h('div', { className: 'dbt-product-line' }, h(Icon, { name: 'book' }), h('span', null, t('panel'))),
                h('h1', { className: 'dbt-title' }, t('title')),
                ready ? h('div', { className: 'dbt-meta-line' },
                  h('span', null, data.asOf),
                  h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
                  h('span', null, data.quarter),
                  h('span', { className: 'dbt-sep', 'aria-hidden': true }, '·'),
                  h('span', null, `${t('readAt')} ${formatDateTime(data.generatedAt)}`),
                ) : null,
              ),
              h('div', { className: 'dbt-header-actions' },
                h('span', { className: 'dbt-readonly-chip' }, h(Icon, { name: 'lock', size: 12 }), t('readonly')),
                headerData ? h('button', { type: 'button', className: 'dbt-btn dbt-btn-ghost', onClick: openData }, h(Icon, { name: 'info' }), t('dataBasis')) : null,
                h('button', {
                  type: 'button',
                  className: 'dbt-btn dbt-refresh',
                  disabled: loading,
                  'aria-busy': loading,
                  onClick: onRefresh,
                }, loading ? t('refreshing') : t('refresh')),
              ),
            ),
            ready && data.demo ? h('div', { className: 'dbt-demo-banner', role: 'note' },
              h('span', { className: 'dbt-demo-tag' }, t('demoTag')),
              h('span', null, t('demoBannerCopy')),
            ) : null,
            ready && error ? h('div', { className: 'dbt-stale', role: 'status' },
              h('strong', null, t('staleNotice')),
              ' ',
              h('span', null, formatDateTime(data.generatedAt)),
              ' ',
              h('span', { className: 'dbt-muted' }, `(${error})`),
              ' ',
              h('button', { type: 'button', className: 'dbt-text-btn', onClick: onRefresh }, t('retry')),
            ) : null,
            loading && data === null ? h('section', { className: 'dbt-loading', role: 'status', 'aria-live': 'polite' }, t('loading')) : null,
            empty && error ? h(ErrorState, { t, error, onRefresh }) : null,
            empty && !error ? h(EmptyState, { t, data, onOpenData: openData }) : null,
            !data && error && !loading ? h(ErrorState, { t, error, onRefresh }) : null,
            ready ? [
              h(OverviewSection, { key: 'money', t, value: data.overview, onOpenEvidence: openEvidence, onOpenData: openData }),
              h(RiskSection, { key: 'risk', t, value: data.health, onOpenEvidence: openEvidence, onOpenData: openData }),
              h(QuoteSection, { key: 'quote', t, value: data.quotes, onOpenEvidence: openEvidence, onOpenData: openData }),
              h('footer', { key: 'footer', className: 'dbt-footer' }, h('p', null, t('footerNote'))),
            ] : null,
            !ready && !empty && !loading && !error && data === null ? h(ErrorState, { t, error: '', onRefresh }) : null,
          ),
        ),
        drawer ? h(DrawerShell, {
          t,
          drawer,
          onClose: () => setDrawer(null),
          closeRef,
          drawerRef,
        }, drawer.type === 'data' ? h(DataDrawer, { t, data }) : h(EvidenceDrawer, { t, drawer, asOf: data?.asOf, quarter: data?.quarter })) : null,
      )
    }

    function Home({ t }: any) {
      const [state, setState] = useState({ data: null, error: null, loading: true })
      const load = useCallback(async (signal: any) => {
        setState((previous: any) => ({ ...previous, loading: true, error: null }))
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
          if ((error as any)?.name === 'AbortError') return
          setState((previous: any) => ({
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
      inject: ['slots', 'locale', 'layout'],
      viewModel: {
        healthNoRisksMessageKey,
        primaryRiskOf,
        evidenceKindKey,
        coverageSegments,
      },
      components: {
        HomeView,
        EvidenceDrawer,
        DataDrawer,
        OriginalContent,
        OverviewSection,
        RiskSection,
        QuoteSection,
      },
      apply(ctx: any) {
        ctx.effect(() => ctx.locale.register(NS, { en: flattenLocale(en), zh: flattenLocale(zh) }), 'deals-butler: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.effect(() => {
          if (typeof document === 'undefined') return () => {}
          const style = document.createElement('style')
          style.setAttribute('data-deals-butler-shell', '')
          style.textContent = SHELL_CSS
          document.head.appendChild(style)
          for (const link of document.querySelectorAll('link[rel="icon"]')) link.setAttribute('href', FAVICON_URL)
          const legacyTitle = 'DeepSeek Harness'
          let brandTitle = ''
          const replaceTitle = () => {
            const current = document.title
            const nextBrand = t('brandName')
            let next = current
            if (current === legacyTitle || current === brandTitle) next = nextBrand
            else if (current.endsWith(` — ${legacyTitle}`)) {
              next = `${current.slice(0, -legacyTitle.length - 3)} — ${nextBrand}`
            } else if (brandTitle !== '' && current.endsWith(` — ${brandTitle}`)) {
              next = `${current.slice(0, -brandTitle.length - 3)} — ${nextBrand}`
            }
            brandTitle = nextBrand
            if (next !== current) document.title = next
          }
          replaceTitle()
          const offLocale = typeof ctx.locale.subscribe === 'function' ? ctx.locale.subscribe(replaceTitle) : null
          const titleNode = document.querySelector('title')
          let observer: MutationObserver | null = null
          if (typeof MutationObserver === 'function' && titleNode !== null) {
            observer = new MutationObserver(replaceTitle)
            observer.observe(titleNode, { childList: true, characterData: true, subtree: true })
          }
          return () => {
            offLocale?.()
            observer?.disconnect()
            style.remove()
          }
        }, 'deals-butler: simplified shell')
        ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({
          name: 'sidebar.brand.mark',
          priority: -1,
        }, BrandMark))
        ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({
          name: 'sidebar.brand.name',
          priority: -1,
          locale: NS,
        }, BrandName))
        ctx.slots.inject('main', () => {
          const dispose = ctx.slots.register({
            name: 'main',
            key: PANEL_ID,
            locale: NS,
          }, Home)
          if (ctx.layout.panelInfo.getSnapshot().activePanelId === null) {
            ctx.layout.selectPanel(PANEL_ID)
          }
          return dispose
        })
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 5,
          label: () => t('sidebarLabel'),
          locale: NS,
        }, Icon))
      },
    }
  },
})
