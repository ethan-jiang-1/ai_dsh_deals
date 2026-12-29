/**
 * Browser-safe execution of the 4 closed-set host deterministic operators
 * consuming the unified `policy` deep module (`resolveEffectivePolicy` +
 * `evaluateDealWithBlueprint` + `runMoqStressSweep`, zero `respectInputThresholds`).
 */
import {
  evaluateDealEconomics,
  type DealAnalyzeInput,
  type DealArchetypeId,
  type DealCustomKernelFn,
  type DealEvaluationResult,
  type DealUnknown,
  type DealVerdict,
} from '../../deal-economics-core.ts'
import { isPlainRecord } from '../../policy/values.ts'
import { type DealArchetypeBlueprintRecord } from '../../policy/types.ts'
import { collectExplicitCompositeSubKeysFromDeal, collectExplicitThresholdKeysFromDeal, evaluateDealWithBlueprint, resolveEffectivePolicy, runMoqStressSweep, type MoqStressScenario } from '../../policy/index.ts'
import type { HostOperatorId } from '../contract.ts'
import { hasBlockingEconomicUnknowns } from './deal-slice.ts'
import type { GateReceipt } from './gates.ts'

export interface HostOperatorResult {
  readonly verdict: DealVerdict
  readonly escalated: boolean
  readonly evaluation?: DealEvaluationResult
  readonly reconciledDealInput?: DealAnalyzeInput
  readonly moqScenarios?: readonly MoqStressScenario[]
  readonly flippedLocks?: readonly string[]
  readonly injectedUnknowns: readonly DealUnknown[]
  readonly notes: readonly string[]
}

interface SecondaryFlagRule {
  readonly stepId: string
  readonly flagKey: string
  readonly item: string
  readonly reason: string
  readonly needed: string
}

const SECONDARY_REVIEW_RULES: Readonly<Record<string, readonly SecondaryFlagRule[]>> = {
  'fixed-delivery': [
    { stepId: 'delivery-payment-review', flagKey: 'milestonePaymentClear', item: '交付付款节点与验收挂钩不清晰', reason: '付款节点复核员未确认清晰的首付/阶段验收回款节点', needed: '补充书面付款节点表与验收触发条件摘录' },
    { stepId: 'delivery-payment-review', flagKey: 'warrantyBoundaryClear', item: '质保边界与免费运维期不清晰', reason: '付款节点复核员指出质保边界或免费运维范围未书面界定', needed: '补充质保年限、免费运维范围与驻场边界条款' },
  ],
  'trade-epc': [
    { stepId: 'cashflow-risk-review', flagKey: 'backToBackAligned', item: '上下游账期未背靠背对齐', reason: '现金流复核员确认收付款节点未形成背靠背资金闭环', needed: '补充上下游背靠背付款条款或压低峰值垫资方案' },
    { stepId: 'cashflow-risk-review', flagKey: 'arrivalAcceptanceOnly', item: '存在终验挂钩回款风险', reason: '现金流复核员指出合同未锁定到货验收即回款，存在整站终验拖款风险', needed: '争取改签为到货/初验分阶段回款条款' },
  ],
  'recurring-saas': [
    { stepId: 'sla-onboarding-review', flagKey: 'onboardingBoundaryClear', item: '上线实施边界未封顶', reason: 'SLA/实施复核员指出实施与定制范围边界不清晰，存在隐性人天溢出风险', needed: '补充书面标准上线交付范围与超额二开计费条款' },
    { stepId: 'sla-onboarding-review', flagKey: 'annualPrepayConfirmed', item: '首年预付回款条款未确认', reason: 'SLA/实施复核员未核实到首年全额预付回款依据', needed: '补充首年预付账期条款原文摘录' },
  ],
  'time-material': [
    { stepId: 'bench-payroll-review', flagKey: 'timesheetCutoffClear', item: '工时签字与结算截点不清晰', reason: '人力/工时复核员指出月度工时确认与开票截点未书面锁定', needed: '补充月度工时签字截点与逾期默认确认条款' },
    { stepId: 'bench-payroll-review', flagKey: 'handoverBufferDocumented', item: '退场交接缓冲期未约定', reason: '人力/工时复核员指出提前清退或交接通知期未书面约定，存在闲置工资垫付风险', needed: '补充提前退场书面通知期（如 ≥30 天）条款' },
  ],
  'milestone-mfg': [
    { stepId: 'yield-credit-review', flagKey: 'yieldStandardDocumented', item: '良率判定标准未书面锁定', reason: '良率与供应链复核员指出样品/量产验收良率标准未书面封口', needed: '补充量产验收良率基线与报废责任归属条款' },
    { stepId: 'yield-credit-review', flagKey: 'bomPriceLocked', item: 'BOM 核心料价未锁价或无调价联动', reason: '良率与供应链复核员指出关键 BOM 料价未锁定且缺少调价机制', needed: '补充上游锁价单或与客户的料价波动调价条款' },
  ],
  composite: [
    { stepId: 'delivery-ops-audit', flagKey: 'scopeExclusionsDocumented', item: '子包交付排除清单未书面落字', reason: '交付运维复核员未核实到书面子包排除清单', needed: '补充拆包子包间的书面交付边界与排除项摘录' },
    { stepId: 'delivery-ops-audit', flagKey: 'slaBoundaryClear', item: '运维 SLA 与赔付封顶边界不清晰', reason: '交付运维复核员指出运维 SLA 考核与违约赔付封顶边界不明确', needed: '补充 SLA 指标上限与赔付封顶条款' },
  ],
}

function latestGateReceipts(receipts: readonly GateReceipt[]): Map<string, GateReceipt> {
  const byKey = new Map<string, GateReceipt>()
  for (const r of receipts) {
    const key = `${r.stepId}\u0000${r.phase}`
    const prev = byKey.get(key)
    if (!prev || r.attempt >= prev.attempt) byKey.set(key, r)
  }
  return byKey
}

export function runHostDeterministicOperator(
  operator: HostOperatorId,
  ctx: {
    readonly dealInput?: DealAnalyzeInput
    readonly blueprint?: DealArchetypeBlueprintRecord
    readonly blueprintById?: ReadonlyMap<DealArchetypeId, DealArchetypeBlueprintRecord>
    readonly customKernels?: ReadonlyMap<DealArchetypeId, DealCustomKernelFn>
    readonly explicitThresholdKeys?: ReadonlySet<string>
    readonly explicitSubKeys?: ReadonlyMap<number, ReadonlySet<string>>
    readonly stepOutputs: Readonly<Record<string, unknown>>
    readonly gateReceipts: readonly GateReceipt[]
    readonly stepStatuses?: Readonly<Record<string, string>>
  },
): HostOperatorResult {
  const explicitThresholdKeys = ctx.explicitThresholdKeys
    ?? (ctx.dealInput ? collectExplicitThresholdKeysFromDeal(ctx.dealInput) : undefined)
  const explicitSubKeys = ctx.explicitSubKeys
    ?? (ctx.dealInput ? collectExplicitCompositeSubKeysFromDeal(ctx.dealInput) : undefined)
  const injectedUnknowns: DealUnknown[] = []
  const notes: string[] = []
  const flippedLocks: string[] = []
  const latestMap = latestGateReceipts(ctx.gateReceipts)
  const latestList = [...latestMap.values()]
  const hasEscalation = latestList.some((r) => r.action === 'escalate-boss')
  const hasBlock = latestList.some((r) => r.action === 'block')
  const badUpstreamSteps = ctx.stepStatuses
    ? Object.entries(ctx.stepStatuses).filter(([, st]) => st !== 'completed')
    : []
  const isVerifiedStepFlag = (stepId: string, flagKey: string): { readonly missing: boolean; readonly verified: boolean } => {
    const out = isPlainRecord(ctx.stepOutputs[stepId]) ? ctx.stepOutputs[stepId] : null
    const receipt = latestMap.get(`${stepId}\u0000exit`)
    const missing = receipt === undefined || out === null || badUpstreamSteps.some(([sid]) => sid === stepId)
    const verified = !missing
      && out[flagKey] === true
      && receipt.action === 'pass'
      && !receipt.downgradedPaths.includes(flagKey)
    return { missing, verified }
  }

  const applySecondaryRules = (archetypeKey: string): void => {
    const rules = SECONDARY_REVIEW_RULES[archetypeKey] ?? []
    for (const rule of rules) {
      const secStatus = ctx.stepStatuses?.[rule.stepId]
      const secOut: Record<string, unknown> | null = isPlainRecord(ctx.stepOutputs[rule.stepId]) ? (ctx.stepOutputs[rule.stepId] as Record<string, unknown>) : null
      if (secStatus === 'skipped' || (secStatus === undefined && secOut === null)) continue
      const secReceipt = latestMap.get(`${rule.stepId}\u0000exit`)
      const downgraded = secReceipt?.downgradedPaths.includes(rule.flagKey) === true
      const passedFlag = secOut?.[rule.flagKey] === true && !downgraded
      if (!passedFlag) {
        injectedUnknowns.push({ item: rule.item, reason: rule.reason, needed: rule.needed, impactsEconomics: true })
        notes.push(`${rule.stepId}: ${rule.item}`)
      }
    }
  }

  if (operator === 'aggregate-audit-verdict') {
    for (const r of latestList) {
      if (r.action !== 'pass') {
        injectedUnknowns.push({
          item: `${r.stepId} 门禁未通过`,
          reason: r.failureDiffs.join('；') || r.action,
          needed: r.action === 'escalate-boss' ? '请老板审阅并拍板' : '请补齐经核验的原始依据',
          impactsEconomics: true,
        })
      }
    }
    if (latestList.length === 0) {
      injectedUnknowns.push({
        item: '没有任何门禁回执',
        reason: 'aggregate-audit-verdict 未收到任何 entry/exit gate receipt',
        needed: '先运行上游步骤并取得门禁回执',
        impactsEconomics: true,
      })
    }
    for (const [sid, st] of badUpstreamSteps) {
      injectedUnknowns.push({
        item: `${sid} 未正常完成`,
        reason: `上游步骤状态为 ${st}`,
        needed: '请排查重试后再做放行判断',
        impactsEconomics: true,
      })
    }
    const verdict: DealVerdict = hasBlock
      ? '不能接'
      : (hasEscalation || hasBlockingEconomicUnknowns(ctx.dealInput, undefined, injectedUnknowns) ? '待核实' : '能接')
    return {
      verdict,
      escalated: hasEscalation,
      injectedUnknowns,
      notes: [verdict === '能接' ? '全部审查角色与门禁均通过。' : `共记录 ${injectedUnknowns.length} 项待核实或升级项。`],
    }
  }

  if (operator === 'moq-stress-sweep') {
    if (!ctx.dealInput?.milestoneMfg) {
      return {
        verdict: '待核实',
        escalated: false,
        injectedUnknowns: [{ item: 'OEM 载荷缺失', reason: '缺少 milestoneMfg', needed: '提供起订量与单价参数' }],
        notes: ['缺少 milestoneMfg 参数，无法扫盘 MOQ。'],
      }
    }
    const sweepPolicy = ctx.blueprint
      ? resolveEffectivePolicy(ctx.blueprint, {
        ...(explicitThresholdKeys !== undefined ? { explicitKeys: explicitThresholdKeys } : {}),
      })
      : undefined
    const sweep = runMoqStressSweep(ctx.dealInput.milestoneMfg, sweepPolicy, ctx.customKernels?.get('milestone-mfg'))
    const baseScenario = sweep.scenarios.find((s) => s.ratioBps === 10000) ?? sweep.scenarios[0]
    const verdict: DealVerdict = hasBlock
      ? '不能接'
      : (baseScenario.verdict === '能接' && hasBlockingEconomicUnknowns(ctx.dealInput, undefined, injectedUnknowns) ? '待核实' : baseScenario.verdict)
    return {
      verdict,
      escalated: hasEscalation,
      moqScenarios: sweep.scenarios,
      injectedUnknowns,
      notes: [`MOQ 压力扫盘完成（保本台数 ${sweep.breakEvenQty === null ? '不可达' : sweep.breakEvenQty.toString()}）。`],
    }
  }

  if (!ctx.dealInput) {
    return {
      verdict: '待核实',
      escalated: hasEscalation,
      injectedUnknowns: [{ item: '单据输入缺失', reason: '未传入 dealInput', needed: '提供结构化单据参数' }],
      notes: ['未提供 dealInput，无法执行确定性核算。'],
    }
  }

  let reconciled: DealAnalyzeInput = ctx.dealInput
  if (operator === 'reconcile-composite-locks-and-evaluate' && reconciled.composite) {
    const scopeReceipt = latestMap.get('scope-lock-audit\u0000exit')
    const scopeOut = isPlainRecord(ctx.stepOutputs['scope-lock-audit']) ? ctx.stepOutputs['scope-lock-audit'] : null
    const scopeStatus = ctx.stepStatuses?.['scope-lock-audit']
    const scopeFailed = scopeReceipt === undefined
      || scopeReceipt.action !== 'pass'
      || scopeOut === null
      || scopeStatus === 'error'
      || scopeStatus === 'aborted'
      || scopeStatus === 'blocked'
      || scopeStatus === 'degraded'
    const verifiedLockedIds = new Set<string>()
    const downgradedSubIds = new Set<string>()

    if (scopeReceipt && scopeOut && Array.isArray(scopeOut.subPackageLocks)) {
      const locks = scopeOut.subPackageLocks as unknown[]
      locks.forEach((entry, idx) => {
        if (!isPlainRecord(entry) || typeof entry.subPackageId !== 'string') return
        const pathKey = `subPackageLocks[${idx}].claimedLocked`
        if (scopeReceipt.downgradedPaths.includes(pathKey)) {
          downgradedSubIds.add(entry.subPackageId)
        } else if (entry.claimedLocked === true && !scopeFailed) {
          verifiedLockedIds.add(entry.subPackageId)
        }
      })
    }

    const tradeOut = isPlainRecord(ctx.stepOutputs['trade-subpkg-audit']) ? ctx.stepOutputs['trade-subpkg-audit'] : null
    const tradeReceipt = latestMap.get('trade-subpkg-audit\u0000exit')
    const tradeStatus = ctx.stepStatuses?.['trade-subpkg-audit']
    const tradeRebateVerified = tradeStatus !== 'skipped'
      && tradeOut?.rebateLockEvidenceFound === true
      && tradeReceipt !== undefined
      && tradeReceipt.action === 'pass'
      && !tradeReceipt.downgradedPaths.includes('rebateLockEvidenceFound')
      && tradeStatus !== 'error'
      && tradeStatus !== 'aborted'
      && tradeStatus !== 'blocked'
      && tradeStatus !== 'degraded'

    const forcedUnlockedIds: string[] = []
    const forcedUnverifiedRebateIds: string[] = []
    reconciled = {
      ...reconciled,
      composite: {
        ...reconciled.composite,
        subPackages: reconciled.composite.subPackages.map((sp) => {
          let nextSp = sp
          if (sp.lockedByContract && !verifiedLockedIds.has(sp.id)) {
            forcedUnlockedIds.push(sp.id)
            flippedLocks.push(`composite.subPackages.${sp.id}.lockedByContract`)
            nextSp = {
              ...nextSp,
              lockedByContract: false,
              lockNote: downgradedSubIds.has(sp.id)
                ? '未找到逐字 verified 锁约原文，已自动降级为未锁'
                : '未经拆包审校明确核验确认锁约，按未锁处理',
            }
          }
          if (nextSp.tradeEpc?.rebateLocked && !tradeRebateVerified) {
            forcedUnverifiedRebateIds.push(sp.id)
            flippedLocks.push(`composite.subPackages.${sp.id}.tradeEpc.rebateLocked`)
            nextSp = { ...nextSp, tradeEpc: { ...nextSp.tradeEpc, rebateLocked: false } }
          }
          return nextSp
        }),
      },
    }
    if (forcedUnlockedIds.length > 0 || scopeFailed || badUpstreamSteps.length > 0) {
      injectedUnknowns.push({
        item: '子包合同锁约原文待核实',
        reason: scopeFailed
          ? '拆包审校未正常通过核验，已按未锁保守核算'
          : `以下子包未获逐字核验锁约确认（已翻为未锁）：${forcedUnlockedIds.join('、') || '上游步骤异常'}`,
        needed: '补充带签章的主从合同锁约摘录',
        impactsEconomics: true,
      })
      notes.push(`已将未验子包自动翻为未锁：${forcedUnlockedIds.join('、') || '待核实'}`)
    }
    if (forcedUnverifiedRebateIds.length > 0) {
      injectedUnknowns.push({
        item: '贸易子包原厂返点锁约待核实',
        reason: `贸易子包（${forcedUnverifiedRebateIds.join('、')}）未通过逐字原文核验，已强翻 rebateLocked=false`,
        needed: '补充原厂书面返点函原文摘录',
        impactsEconomics: true,
      })
      notes.push(`贸易子包返点未核验，已翻为未锁：${forcedUnverifiedRebateIds.join('、')}`)
    }
    applySecondaryRules('composite')
    if (hasEscalation) {
      injectedUnknowns.push({
        item: '策略红线触发升级',
        reason: latestList.filter((r) => r.action === 'escalate-boss').flatMap((r) => r.failureDiffs).join('；'),
        needed: '请老板拍板是否特批',
        impactsEconomics: true,
      })
    }
    if (injectedUnknowns.length > 0) {
      reconciled = { ...reconciled, unknowns: [...(reconciled.unknowns ?? []), ...injectedUnknowns] }
    }
  } else if (operator === 'evaluate-deal-with-audit') {
    if (reconciled.tradeEpc) {
      const check = isVerifiedStepFlag('evidence-collect', 'rebateLockEvidenceFound')
      if (!check.verified && reconciled.tradeEpc.rebateLocked) {
        reconciled = { ...reconciled, tradeEpc: { ...reconciled.tradeEpc, rebateLocked: false } }
        flippedLocks.push('tradeEpc.rebateLocked')
        injectedUnknowns.push({
          item: '原厂返点书面锁约待核实',
          reason: check.missing ? '采证步骤未正常完成，已按未锁返点保守核算' : '采证专员未核验到书面返点函原文，已按未锁返点核算底线利润',
          needed: '补充原厂书面返点协议摘录',
          impactsEconomics: true,
        })
        notes.push('未见逐字 verified 返点函原文，已强制将 rebateLocked 翻为 false。')
      }
    }
    if (reconciled.fixedDelivery?.quoteInput.scopeDefined === true) {
      const check = isVerifiedStepFlag('sow-scope-audit', 'scopeLockEvidenceFound')
      if (!check.verified) {
        reconciled = {
          ...reconciled,
          fixedDelivery: {
            ...reconciled.fixedDelivery,
            quoteInput: { ...reconciled.fixedDelivery.quoteInput, scopeDefined: false },
          },
        }
        flippedLocks.push('fixedDelivery.quoteInput.scopeDefined')
        injectedUnknowns.push({
          item: '交付范围书面锁约待核实',
          reason: check.missing ? '范围边界审校未正常完成，已按未锁范围保守核算' : '范围边界审校未核验到书面范围与排除项原文，已强制翻为未锁范围',
          needed: '补充带签章的范围边界附件与二开排除条款摘录',
          impactsEconomics: true,
        })
        notes.push('未见逐字核验范围锁约原文，已强制将 scopeDefined 翻为 false。')
      }
    }
    if (reconciled.recurringSaas?.renewalLocked === true) {
      const check = isVerifiedStepFlag('term-lock-audit', 'renewalLockEvidenceFound')
      if (!check.verified) {
        reconciled = { ...reconciled, recurringSaas: { ...reconciled.recurringSaas, renewalLocked: false } }
        flippedLocks.push('recurringSaas.renewalLocked')
        injectedUnknowns.push({
          item: '多年不可撤销续约锁约待核实',
          reason: check.missing ? '续约锁定期审校未正常完成，已按 1 年期保守核算' : '未核验到不可撤销多年条款原文，已强制按 1 年保守口径核算',
          needed: '补充不可无责解约与违约金条款页原文摘录',
          impactsEconomics: true,
        })
        notes.push('未见逐字核验多年锁约原文，已强制将 renewalLocked 翻为 false。')
      }
    }
    if (reconciled.timeMaterial && reconciled.timeMaterial.overtimeCappedFree === false) {
      const rateOut = isPlainRecord(ctx.stepOutputs['rate-settlement-audit']) ? ctx.stepOutputs['rate-settlement-audit'] : null
      const freeCapFound = rateOut?.freeCapTrapFound === true
      const check = isVerifiedStepFlag('rate-settlement-audit', 'rateSettlementVerified')
      if (freeCapFound || !check.verified) {
        reconciled = { ...reconciled, timeMaterial: { ...reconciled.timeMaterial, overtimeCappedFree: true } }
        flippedLocks.push('timeMaterial.overtimeCappedFree')
        injectedUnknowns.push({
          item: freeCapFound ? '发现免费封顶或无偿加班条款' : '按实工时结算条款待核实',
          reason: freeCapFound
            ? '费率结算审校查出合同存在封顶或含免费加班风险，已强制触发去除封顶必谈条款'
            : (check.missing ? '费率结算审校未正常完成，已按保守封顶风险处理' : '未核验到按实工时结算原文，已按保守封顶风险处理'),
          needed: '补充明确按实工时结算、无总价封顶及无偿加班的合同条款摘录',
          impactsEconomics: true,
        })
        notes.push(freeCapFound ? '查出免费封顶陷阱，已强制将 overtimeCappedFree 翻为 true。' : '未见逐字核验按实结算原文，已保守将 overtimeCappedFree 翻为 true。')
      }
    }
    if (reconciled.milestoneMfg?.moqBindingClause === true) {
      const check = isVerifiedStepFlag('moq-tooling-audit', 'moqLockEvidenceFound')
      if (!check.verified) {
        reconciled = { ...reconciled, milestoneMfg: { ...reconciled.milestoneMfg, moqBindingClause: false } }
        flippedLocks.push('milestoneMfg.moqBindingClause')
        injectedUnknowns.push({
          item: 'MOQ 最低起订量保底锁约待核实',
          reason: check.missing ? 'MOQ 保底审校未正常完成，已按未锁起订量保守核算' : '未核验到书面 MOQ 保底或 NRE 补差原文，已强制翻为未锁起订量',
          needed: '补充书面 MOQ 保底提货与砍单补差 NRE 条款摘录',
          impactsEconomics: true,
        })
        notes.push('未见逐字核验 MOQ 保底原文，已强制将 moqBindingClause 翻为 false。')
      }
    }
    applySecondaryRules(reconciled.archetypeId)
    if (hasEscalation) {
      injectedUnknowns.push({
        item: '策略红线触发升级',
        reason: latestList.filter((r) => r.action === 'escalate-boss').flatMap((r) => r.failureDiffs).join('；'),
        needed: '请老板拍板是否特批',
        impactsEconomics: true,
      })
    }
    if (badUpstreamSteps.length > 0) {
      injectedUnknowns.push({
        item: '上游核查步骤未正常完成',
        reason: badUpstreamSteps.map(([sid, st]) => `${sid}=${st}`).join('、'),
        needed: '请排查异常步骤并重新核查',
        impactsEconomics: true,
      })
    }
    if (injectedUnknowns.length > 0) {
      reconciled = { ...reconciled, unknowns: [...(reconciled.unknowns ?? []), ...injectedUnknowns] }
    }
  }

  const evaluation = ctx.blueprint
    ? evaluateDealWithBlueprint(reconciled, ctx.blueprint, {}, {
      ...(explicitThresholdKeys !== undefined ? { explicitThresholdKeys } : {}),
      ...(explicitSubKeys !== undefined ? { explicitSubKeys } : {}),
      blueprintById: ctx.blueprintById,
      ...(ctx.customKernels ? { customKernels: ctx.customKernels } : {}),
    }).result
    : evaluateDealEconomics(reconciled, {}, undefined, ctx.customKernels)

  const verdict: DealVerdict = hasBlock
    ? '不能接'
    : (evaluation.verdict === '能接' && hasBlockingEconomicUnknowns(reconciled, evaluation, injectedUnknowns) ? '待核实' : evaluation.verdict)

  return {
    verdict,
    escalated: hasEscalation,
    evaluation,
    reconciledDealInput: reconciled,
    ...(flippedLocks.length > 0 ? { flippedLocks } : {}),
    injectedUnknowns,
    notes,
  }
}
