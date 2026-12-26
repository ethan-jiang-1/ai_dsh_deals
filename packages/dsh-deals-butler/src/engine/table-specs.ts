/**
 * L0 data contract: relative file paths, canonical field names, and the header
 * names expected in the owner's existing Chinese spreadsheets.
 */

export const TABLE_SPECS = {
  targets: {
    file: '销售/目标.csv',
    fields: {
      quarter: '季度',
      target: '目标金额',
    },
  },
  opportunities: {
    file: '销售/商机表.csv',
    fields: {
      id: '商机ID',
      name: '商机名称',
      customer: '客户',
      owner: '负责人',
      amount: '金额',
      stage: '阶段',
      expectedClose: '预计签约日',
      decisionMakerSeen: '已见决策人',
      budgetSeen: '已见预算口',
      missingCondition: '还差什么',
      amountChangeReason: '金额变化原因',
      notes: '备注',
    },
    optional: ['owner', 'missingCondition', 'amountChangeReason', 'notes'],
  },
  contracts: {
    file: '销售/合同.csv',
    fields: {
      id: '合同ID',
      oppId: '商机ID',
      customer: '客户',
      name: '合同名称',
      signedDate: '签约日',
      amount: '合同金额',
    },
    optional: ['oppId', 'customer', 'name'],
  },
  receivables: {
    file: '销售/回款计划.csv',
    fields: {
      contractId: '合同ID',
      dueDate: '应回款日',
      dueAmount: '应回款金额',
      receivedAmount: '已回款金额',
    },
    optional: ['contractId'],
  },
  interactions: {
    file: '销售/互动态.csv',
    fields: {
      id: '互动ID',
      oppId: '商机ID',
      date: '日期',
      type: '类型',
      substantive: '是否实质',
      roles: '参与角色',
      summary: '摘要',
      sourceFile: '来源文件',
      locator: '定位',
      excerpt: '原文摘录',
    },
    optional: ['id', 'type', 'roles', 'summary'],
  },
  signals: {
    file: '销售/信号.csv',
    fields: {
      id: '信号ID',
      oppId: '商机ID',
      date: '日期',
      type: '类型',
      content: '内容',
      sourceFile: '来源文件',
      locator: '定位',
      excerpt: '原文摘录',
    },
    optional: ['id', 'content'],
  },
  quotes: {
    file: '报价/报价单.csv',
    fields: {
      id: '报价ID',
      oppId: '商机ID',
      project: '项目',
      customer: '客户',
      projectType: '项目类型',
      quoteAmount: '含税报价',
      vatRate: '增值税率',
      directCost: '直接成本',
      personDays: '实施人天',
      dayRate: '人天单价',
      warrantyYears: '质保年数',
      warrantyRate: '质保费率',
      avgFunded: '平均垫资额',
      annualCapitalRate: '年化资金成本率',
      fundingDays: '垫资天数',
      surchargeRate: '附加税费率',
      advanceRatio: '首付款比例',
      scopeDefined: '范围边界是否明确',
      plannedDurationDays: '计划工期天',
      quoteDate: '报价日期',
    },
    optional: ['oppId', 'customer', 'quoteDate'],
  },
  history: {
    file: '报价/历史项目.csv',
    fields: {
      id: '项目ID',
      projectType: '项目类型',
      personDays: '人天数',
      dayRate: '人天单价',
      durationDays: '工期天',
      actualMargin: '实际毛利率',
      name: '项目名称',
      customer: '客户',
      contractAmount: '合同金额',
      closedDate: '结案日期',
      actualCollectionDays: '实际回款天数',
    },
    optional: ['id', 'actualMargin', 'name', 'customer', 'contractAmount', 'closedDate', 'actualCollectionDays'],
  },
  arReconciliation: {
    file: '财务/应收对账.csv',
    fields: {
      period: '期间',
      sourceSystem: '来源系统',
      accountingAr: '会计应收余额',
      note: '备注',
    },
    optional: ['note'],
  },
}

export const TABLE_NAMES = Object.freeze(Object.keys(TABLE_SPECS))

/**
 * Required headers for a table.
 * @param {string} tableName
 * @returns {string[]}
 */
export function requiredHeaders(tableName: string): string[] {
  const specs: Readonly<Record<string, { readonly file: string; readonly fields: Readonly<Record<string, string>>; readonly optional?: readonly string[] }>> = TABLE_SPECS
  const spec = Object.hasOwn(specs, tableName) ? specs[tableName] : undefined
  if (spec === undefined) throw new Error(`未知的数据表：${tableName}`)
  const optional = new Set(spec.optional ?? [])
  return Object.entries(spec.fields)
    .filter(([field]) => !optional.has(field))
    .map(([, header]) => header)
}

export function xlsxFileOf(spec: { readonly file: string }): string {
  return spec.file.replace(/\.csv$/i, '.xlsx')
}

export function sheetNameOf(spec: { readonly file: string }): string {
  const base = spec.file.split('/').at(-1) ?? spec.file
  return base.replace(/\.csv$/i, '')
}
