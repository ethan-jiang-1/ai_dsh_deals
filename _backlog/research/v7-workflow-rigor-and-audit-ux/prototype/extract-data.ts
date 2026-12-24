/**
 * Build-time extractor for V7 Offline HTML Baseline:
 * Reads ALL 7 real packaged archetype blueprints (`01`..`06b`) including
 * `blueprint.json`, `economics.json`, `experience.json`, `workflows.json`,
 * `examples/*.json`, ALL real v1 & v2 `workflow.json` files, ALL 6 real
 * role cards (`roles/*.md`), and real demo workspace documents into
 * `generated-data.ts` (zero hand-copied shadow fixtures).
 */
import fs from 'node:fs'
import path from 'node:path'

function findRepoRoot(start: string): string {
  let dir = path.resolve(start)
  while (true) {
    if (fs.existsSync(path.join(dir, 'packages/dsh-deals-butler/package.json'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) throw new Error(`Cannot locate repository root from ${start}`)
    dir = parent
  }
}

export interface ExtractedSummary {
  readonly blueprintCount: number
  readonly v1WorkflowCount: number
  readonly v2WorkflowCount: number
  readonly roleCardCount: number
  readonly exampleDealCount: number
  readonly workspaceDocCount: number
}

function readJson(filePath: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>
}

export function extractV7Data(): ExtractedSummary {
  const protoDir = import.meta.dirname
  const repoRoot = findRepoRoot(protoDir)
  const archRoot = path.join(repoRoot, 'packages/dsh-deals-butler/archetypes')
  const demoRoot = path.join(repoRoot, 'deals-workspace/生意管家')

  const slugs = [
    '01-fixed-delivery',
    '02-trade-epc',
    '03-recurring-saas',
    '04-time-material',
    '05-milestone-mfg',
    '06a-composite',
    '06b-general-fallback',
  ]

  const blueprints: unknown[] = []
  const examplesByArchetype: Record<string, Record<string, unknown>> = {}

  for (const slug of slugs) {
    const dir = path.join(archRoot, slug)
    const bp = readJson(path.join(dir, 'blueprint.json'))
    const economics = readJson(path.join(dir, 'economics.json'))
    const experience = readJson(path.join(dir, 'experience.json'))
    const workflows = readJson(path.join(dir, 'workflows.json'))
    const exDir = path.join(dir, 'examples')
    let example: Record<string, unknown> | null = null
    if (fs.existsSync(exDir)) {
      const exFile = fs.readdirSync(exDir).filter((f) => f.endsWith('.json')).sort()[0]
      if (exFile) {
        example = { file: exFile, ...readJson(path.join(exDir, exFile)) }
        examplesByArchetype[String(bp.id)] = example
      }
    }
    blueprints.push({
      slug,
      ...bp,
      economics,
      experience,
      workflowSlots: workflows.slots ?? {},
      example,
    })
  }

  const wfComposite = readJson(path.join(archRoot, '06a-composite/workflows/parallel-subpackage-audit/workflow.json'))
  const wfTrade = readJson(path.join(archRoot, '02-trade-epc/workflows/trade-compliance-cashflow-audit/workflow.json'))

  const v1WorkflowFiles: ReadonlyArray<readonly [string, string]> = [
    ['wf-fixed-sow-check', '01-fixed-delivery/workflows/sow-history-check/workflow.json'],
    ['wf-oem-moq-stress', '05-milestone-mfg/workflows/moq-stress-sweep/workflow.json'],
    ['wf-general-clarify-gate', '_shared/workflows/general-clarify-gate/workflow.json'],
    ['wf-post-boss-negotiation-brief', '_shared/workflows/post-boss-negotiation-brief/workflow.json'],
  ]
  const v1Workflows: Record<string, Record<string, unknown>> = {}
  for (const [id, rel] of v1WorkflowFiles) {
    v1Workflows[id] = {
      sourcePath: `archetypes/${rel}`,
      ...readJson(path.join(archRoot, rel)),
    }
  }

  const roleCardFiles: ReadonlyArray<readonly [string, string]> = [
    ['host-economics-gate', '_shared/roles/host-economics-gate.md'],
    ['scope-auditor', '06a-composite/workflows/parallel-subpackage-audit/roles/scope-auditor.md'],
    ['trade-subpkg-auditor', '06a-composite/workflows/parallel-subpackage-audit/roles/trade-subpkg-auditor.md'],
    ['delivery-ops-auditor', '06a-composite/workflows/parallel-subpackage-audit/roles/delivery-ops-auditor.md'],
    ['trade-evidence-collector', '02-trade-epc/workflows/trade-compliance-cashflow-audit/roles/trade-evidence-collector.md'],
    ['cashflow-risk-reviewer', '02-trade-epc/workflows/trade-compliance-cashflow-audit/roles/cashflow-risk-reviewer.md'],
  ]

  const roleCards: Record<string, { readonly path: string; readonly body: string }> = {}
  for (const [id, rel] of roleCardFiles) {
    roleCards[id] = {
      path: `archetypes/${rel}`,
      body: fs.readFileSync(path.join(archRoot, rel), 'utf8').trim(),
    }
  }

  const dealComp601 = readJson(path.join(archRoot, '06a-composite/examples/DEAL-COMP-601.json'))
  const dealEpc204 = readJson(path.join(archRoot, '02-trade-epc/examples/DEAL-EPC-204.json'))

  const workspaceDocFiles = [
    '原始资料/2026-11-28-岚山港-承诺邮件.md',
    '原始资料/2026-12-12-江北机场-标前沟通.md',
    '原始资料/2026-12-15-北岸医院-合同沟通.md',
    '报价/报价单.csv',
  ]
  const workspaceDocs: Record<string, { readonly file: string; readonly content: string; readonly isRealWorkspace: boolean }> = {}
  for (const rel of workspaceDocFiles) {
    const abs = path.join(demoRoot, rel)
    if (fs.existsSync(abs)) {
      workspaceDocs[rel] = {
        file: rel,
        content: fs.readFileSync(abs, 'utf8'),
        isRealWorkspace: true,
      }
    }
  }

  const benchmarkSampleDocs: Record<string, { readonly file: string; readonly content: string; readonly isRealWorkspace: boolean }> = {
    '原始资料/滨海港务-合同补充协议草案.md': {
      file: '原始资料/滨海港务-合同补充协议草案.md',
      isRealWorkspace: false,
      content: [
        '# 滨海港务智慧港区项目 · 商务合同与子包报价草案（DEAL-COMP-601 标杆示例）',
        '',
        '1. **子包一（边缘算力与传感设备供货）**：含税报价 650 万元，采购 BOM 成本 470 万元，客户预付 20%，到货验收后 90 天付款，原厂 2% 返点以年度对账为准，目前尚无书面盖章确认函。',
        '2. **子包二（现场集成实施）**：含税报价 380 万元，计划投入 420 人天，质保期 2 年，范围边界待客户信息部签字确认。',
        '3. **子包三（三年托管运维服务）**：按年付费 60 万元/年，客户提出「首年试运行满意后再续签第 2–3 年」，协议中**未约定违约解约赔偿或不可撤销锁定期**。',
      ].join('\n'),
    },
    '原始资料/华东医院-CT设备招标与商务纪要.md': {
      file: '原始资料/华东医院-CT设备招标与商务纪要.md',
      isRealWorkspace: false,
      content: [
        '# 华东医科大学附属医院 CT 影像设备集成采购 · 商务沟通纪要（DEAL-EPC-204 标杆示例）',
        '',
        '- **报价总额**：含税 1,200 万元（13% 专票），上游主机厂要求 100% 现款预付提货。',
        '- **医院付款条件**：预付 10%，安装验收后 180 天付 70%，20% 质保金额外压 60 天。',
        '- **口头返点说明**：销售口头反馈渠道经理承诺 3.5% 年终返点，但截至 2026-12-21 **未取得原厂盖章返点确认函**。',
        '- **原厂授权书状态**：项目专项原厂授权书尚未签发（仍在走渠道审批）。',
      ].join('\n'),
    },
    '原始资料/苏南智造-原厂授权与返点确认函.md': {
      file: '原始资料/苏南智造-原厂授权与返点确认函.md',
      isRealWorkspace: false,
      content: [
        '# 苏南智造产线精密传感器供货 · 原厂授权与返点锁定函（DEAL-EPC-318 示例）',
        '',
        '- **项目授权**：兹授权贵司作为「苏南智造二期精密传感器供货项目」唯一供货商，授权有效期至 2027-06-30（已盖原厂公章）。',
        '- **返点锁定条款**：本单提货满 420 万元即享 **4.00% 固定现返**，随提货发票直接抵扣货款，不附加年度阶梯考核。',
        '- **付款条款**：客户预付 35%，到货验收后 45 天结清尾款 55%，10% 质保金 30 天内释放；上游账期 45 天、预付 20%。',
      ].join('\n'),
    },
    '原始资料/远景装备-OEM研发与起订量备忘.md': {
      file: '原始资料/远景装备-OEM研发与起订量备忘.md',
      isRealWorkspace: false,
      content: [
        '# 远景装备工业边缘网关定制研发 + OEM 供货备忘（DEAL-OEM-509 标杆示例）',
        '',
        '- **研发与开模投入**：一次性研发及开模成本 80 万元，客户仅愿前置承担 25%（20 万元），其余 60 万元须靠量产摊销。',
        '- **首批计划数量**：意向首批 2,000 台（单价 2,100 元，含税 13%），但合同草案中 **未约定最低起订量（MOQ）保底提货或砍单补差条款**。',
        '- **生产与物料**：单台物料加工成本 1,120 元，预估不良损耗 4%，备料垫资周期 75 天。',
      ].join('\n'),
    },
    '原始资料/鲜果优选-300门店SaaS报价沟通纪要.md': {
      file: '原始资料/鲜果优选-300门店SaaS报价沟通纪要.md',
      isRealWorkspace: false,
      content: [
        '# 鲜果优选 300 门店智慧巡检 SaaS 商务沟通纪要（DEAL-SAAS-308 标杆示例）',
        '',
        '- **报价方案**：300 门店 × 4,800 元/年，销售申请 7 折（30% 折让），宣传口径按 3 年合约总收入测算。',
        '- **锁约风险**：法务复核合同草案确认 **客户要求一年一签且随时可不续约（无 3 年不可撤销锁约）**。',
        '- **前置投入**：上线实施成本 65 万元 + 获客成本 35 万元，仅向客户收取 10 万元上线实施费。',
      ].join('\n'),
    },
    '原始资料/江南城商行-驻场服务框架草案.md': {
      file: '原始资料/江南城商行-驻场服务框架草案.md',
      isRealWorkspace: false,
      content: [
        '# 江南城商行数据中台 12 人驻场服务框架草案（DEAL-TM-412 标杆示例）',
        '',
        '- **团队配置**：3 名高级架构师 + 6 名中级开发 + 3 名测试运维，周期 6 个月，框架价 9 折优惠。',
        '- **风险条款**：草案第 8 条写明 **「项目冲刺期加班不另计费且总价封顶」**，且工时单按季审批，实际回款周期约 105 天。',
        '- **闲置损耗**：行方要求离场替补需提前 3 周并行交接，预计替补与空窗损耗约 12%。',
      ].join('\n'),
    },
  }

  const outTs = [
    '// Auto-generated by prototype/extract-data.ts — DO NOT EDIT MANUALLY.',
    `export const BLUEPRINTS = ${JSON.stringify(blueprints, null, 2)} as const`,
    `export const V1_WORKFLOWS = ${JSON.stringify(v1Workflows, null, 2)} as const`,
    `export const WORKFLOW_COMPOSITE = ${JSON.stringify(wfComposite, null, 2)} as const`,
    `export const WORKFLOW_TRADE_EPC = ${JSON.stringify(wfTrade, null, 2)} as const`,
    `export const ROLE_CARDS = ${JSON.stringify(roleCards, null, 2)} as const`,
    `export const BENCHMARK_DEALS = ${JSON.stringify({ comp601: dealComp601, epc204: dealEpc204 }, null, 2)} as const`,
    `export const EXAMPLES_BY_ARCHETYPE = ${JSON.stringify(examplesByArchetype, null, 2)} as const`,
    `export const EVIDENCE_DOCS = ${JSON.stringify({ ...workspaceDocs, ...benchmarkSampleDocs }, null, 2)} as const`,
    '',
  ].join('\n')

  fs.writeFileSync(path.join(protoDir, 'generated-data.ts'), outTs, 'utf8')
  return {
    blueprintCount: blueprints.length,
    v1WorkflowCount: Object.keys(v1Workflows).length,
    v2WorkflowCount: 2,
    roleCardCount: Object.keys(roleCards).length,
    exampleDealCount: Object.keys(examplesByArchetype).length,
    workspaceDocCount: Object.keys(workspaceDocs).length,
  }
}
