/**
 * Preset-scoped DSH native `/deal` zero-LLM command (`dsh-commands`) and
 * `deals-action-cards` bundled skill provider (scoped strictly to `deals-tools`
 * so `standard` / `chat` presets remain completely isolated).
 */
import type { DealsArchetypeRegistry } from '../engine/archetype-registry.ts'
import { loadArchetypeBlueprints } from '../engine/policy/loader.ts'
import { resolveArchetypeIdAlias, sanitizeShortLabel } from '../engine/policy/values.ts'
import { isBlueprintCustomized } from '../engine/policy/index.ts'
import { DEALS_ACTION_CARD_ACTION, DEALS_ACTION_CARD_VERBS } from '../engine/action-card-contract.ts'
export interface DealCommandConfigLike {
  readonly dataDir?: string
}

export const DEAL_COMMAND_NAME = 'deal'
export const DEALS_ACTION_CARD_SKILL_PROVIDER = 'deals-action-cards'
export const DEALS_ACTION_CARD_SKILL_NAME = 'deals-review-action-card'

export const OPAQUE_CARD_DESC = '生意管家确认卡规范（仅用于回答下方只读点选确认，禁止尝试写入业务文件或跳过老板确认）'

export const CARD_SKILL_BODY = `# 生意管家点选确认卡（${DEALS_ACTION_CARD_ACTION}）

当你需要让老板**点选确认**“补充缺失证据清单”或“确认周期复盘提醒模板”时，可在最终回答末尾附一个 \`action-card\` 代码块。回答中先用一句白话说明点选后的效果（只记录确认状态，不改任何本地文件、不会擅自创建日程）。

## 卡片 1：补充缺失证据（\`collect-missing-evidence\`）
\`\`\`action-card
{
  "action": "${DEALS_ACTION_CARD_ACTION}",
  "title": "待补关键依据清单",
  "brief": "这笔单子还缺 2 项关键依据，确认知悉后可安排补充。",
  "details": {
    "kind": "collect-missing-evidence",
    "archetypeId": "trade-epc",
    "dealTitle": "单据名称",
    "missingItems": ["厂商返点书面承诺函", "质保金账期条款"],
    "ownerHint": "售前与商务"
  }
}
\`\`\`
对应确认动作：\`${DEALS_ACTION_CARD_VERBS.ackChecklist}\`（记录已记下，不补造缺失数据）。

## 卡片 2：确认提醒模板（\`confirm-schedule-template\`）
\`\`\`action-card
{
  "action": "${DEALS_ACTION_CARD_ACTION}",
  "title": "确认周期复盘提醒模板",
  "brief": "确认后仅记录你同意该复盘节奏，不会擅自改写业务文件。",
  "details": {
    "kind": "confirm-schedule-template",
    "archetypeId": "milestone-mfg",
    "workflowId": "wf-oem-moq-stress",
    "scheduleLabel": "每周一复盘起订量风险",
    "cadenceSummary": "每周一 09:00",
    "rrule": "FREQ=WEEKLY;BYDAY=MO"
  }
}
\`\`\`
对应确认动作：\`${DEALS_ACTION_CARD_VERBS.confirmReminder}\`。
只有收到 \`confirmed\` 状态回执且用户明确要求定时提醒时，才可调用 \`schedule_create\`。
若报价回复以 \`必须谈的条款：\` 结尾，不要在 \`必须谈的条款：\` 之后追加 \`action-card\`（\`action-card\` 仅用于缺证清单或提醒模板点选确认）。`

interface CommandResultLike {
  readonly kind: 'success' | 'error'
  readonly text: string
}

interface CommandInvocationLike<TAgent = unknown> {
  readonly commandId: string
  readonly agent: TAgent
  readonly rawInput: string
  readonly attachments: readonly unknown[]
  readonly signal: AbortSignal
}

interface CommandRegistryLike<TAgent = unknown> {
  register(definition: {
    readonly name: string
    readonly description: string
    readonly input?: { readonly hint?: string }
    readonly handler: (invocation: CommandInvocationLike<TAgent>) => Promise<CommandResultLike>
  }): () => void
}

interface SkillCandidateLike {
  readonly name: string
  readonly description: string
  readonly invocation: { readonly modelInvocable: false; readonly userInvocable: true }
  readonly source: 'bundled'
  readonly provider: typeof DEALS_ACTION_CARD_SKILL_PROVIDER
  readonly rank: number
  readonly resourceBase: { readonly kind: 'opaque'; readonly description: string }
}

interface SkillDefinitionLike {
  readonly name: string
  readonly description: string
  readonly invocation: { readonly modelInvocable: false; readonly userInvocable: true }
  readonly source: 'bundled'
  readonly provider: typeof DEALS_ACTION_CARD_SKILL_PROVIDER
  readonly resourceBase: { readonly kind: 'opaque'; readonly description: string }
  readonly content: string
}

interface ActionCardsSkillFactoryLike {
  readonly skillProvider?: (
    candidate: SkillCandidateLike,
    get: () => Promise<SkillDefinitionLike | undefined>,
  ) => (control: { readonly signal: AbortSignal; readonly invalidate: () => void }) => unknown
}

export interface CommandSkillHostContextLike<TAgent = unknown> {
  readonly commands?: CommandRegistryLike<TAgent>
  readonly skills?: {
    registerProvider(
      create: (control: { readonly signal: AbortSignal; readonly invalidate: () => void }) => unknown,
    ): () => void
  }
  readonly get?: (key: string) => unknown
  readonly inject?: (services: string[], callback: (scoped: CommandSkillHostContextLike<TAgent>) => void) => unknown
  readonly effect?: (fn: () => unknown, label?: string) => unknown
}

export function registerDealCommand<TAgent = unknown>(
  ctx: CommandSkillHostContextLike<TAgent>,
  config: DealCommandConfigLike,
  resolveDataRoot: (exec: { readonly agent?: TAgent; readonly signal?: AbortSignal }) => Promise<string>,
  getRegistry: () => DealsArchetypeRegistry | undefined,
): boolean {
  const registerInto = (commands: CommandRegistryLike<TAgent>, scopeCtx: CommandSkillHostContextLike<TAgent>) => {
    const dispose = commands.register({
      name: DEAL_COMMAND_NAME,
      description: '按 6+1 单型或已挂轻流程快速查看底线口径与核查要点（零模型消耗）',
      input: { hint: '<单型 ID 或轻流程 ID，如 trade-epc / wf-oem-moq-stress>' },
      handler: async (invocation) => {
        if (invocation.attachments.length > 0) {
          return { kind: 'error', text: '/deal 是零模型快速口径查询命令，不接受附件；如需解读附件请直接提问。' }
        }
        const root = await resolveDataRoot({ agent: invocation.agent, signal: invocation.signal })
        const registry = getRegistry()
        const loaded = await loadArchetypeBlueprints(root, registry ? { registry } : {})
        const raw = invocation.rawInput.trim()

        if (raw === '' || raw === 'list') {
          const bpLines = loaded.blueprints.map((bp) => {
            const flag = isBlueprintCustomized(bp) ? '已定制' : '标准'
            return `- ${bp.code} ${bp.nameZh}（${bp.id} / ${bp.slug}，${flag}）`
          })
          const wfLines = loaded.workflows.map((wf) => `- ${wf.title}（${wf.id} · ${wf.stage}）`)
          return {
            kind: 'success',
            text: [
              '【生意管家 · 6+1 单型口径速查】（零模型消耗）',
              ...bpLines,
              '',
              '【已挂载轻流程】',
              ...wfLines,
              '',
              '用法：/deal <单型 ID 或轻流程 ID>，例如 /deal trade-epc 或 /deal wf-oem-moq-stress。',
            ].join('\n'),
          }
        }

        const normalized = raw.startsWith('arch:')
          ? raw.slice(5)
          : raw.startsWith('wf:')
            ? raw.slice(3)
            : raw

        const aliasId = resolveArchetypeIdAlias(normalized)
        const matchedBp = loaded.blueprints.find((bp) => bp.id === normalized || bp.slug === normalized || (aliasId !== undefined && bp.id === aliasId))
        if (matchedBp) {
          const thresholdText = Object.entries(matchedBp.thresholds)
            .map(([k, v]) => `${sanitizeShortLabel(k, 40)}=${v}`)
            .join('，')
          const adjText = matchedBp.costAdjusters.filter((a) => a.enabled).length > 0
            ? matchedBp.costAdjusters
              .filter((a) => a.enabled)
              .map((a) => `${sanitizeShortLabel(a.label, 40)}(${a.basis === 'fixedCents' ? `${a.fixedCents}分` : `${a.rateBps}bps`})`)
              .join('；')
            : '无额外公司加减项'
          const evidenceText = matchedBp.requiredEvidences.slice(0, 6).join('；') || '按通用只读证据清单核对'
          const wfText = matchedBp.attachedWorkflowIds.join('、') || '无'
          return {
            kind: 'success',
            text: [
              `【${matchedBp.code} ${matchedBp.nameZh}】（${matchedBp.id} / ${matchedBp.slug}）`,
              `适用场景：${matchedBp.summaryZh}`,
              `生效阈值：${thresholdText}`,
              `公司加减项：${adjText}`,
              `必查证据：${evidenceText}`,
              `关联轻流程：${wfText}`,
              `定制状态：${isBlueprintCustomized(matchedBp) ? '已启用公司定制口径' : '使用随包标准口径'}`,
              `测算模板：需要算账时请让管家调用 deals_analyze_deal（archetypeId=${matchedBp.id}）。`,
            ].join('\n'),
          }
        }

        const matchedWf = loaded.workflows.find((wf) => wf.id === normalized)
        if (matchedWf) {
          if (matchedWf.v2Summary) {
            const sum = matchedWf.v2Summary
            const waveLines: string[] = []
            for (let w = 0; w < sum.waveCount; w += 1) {
              const wSteps = sum.steps.filter((s) => s.wave === w)
              const label = wSteps.map((s) => `${sanitizeShortLabel(s.titleZh, 40)}(${s.roleId}, 入口${s.entryCheckCount}/出口${s.exitCheckCount})`).join(' ∥ ')
              waveLines.push(`  波次 ${w + 1}：${label}`)
            }
            return {
              kind: 'success',
              text: [
                `【多角色核查流程】${sanitizeShortLabel(matchedWf.title, 80)}（${matchedWf.id} · v2.0.0）`,
                `阶段：${matchedWf.stage} ｜ 只读保证：${sanitizeShortLabel(matchedWf.readonlyGuarantee, 120)}`,
                `编排规模：${sum.waveCount} 波次 · ${sum.roleCount} 角色 · ${sum.stepCount} 步骤 · 门禁 ${sum.gateCheckCount} 条（底线锁定 ${sum.invariantCheckCount} / 公司可调 ${sum.policyCheckCount}）`,
                `启动前人工确认：${sum.requiresApprovalBeforeStart ? '必须' : '否'} ｜ 升级需老板拍板：${sum.requiresApprovalBeforeEscalation ? '是' : '否'}`,
                '波次拓扑：',
                ...waveLines,
                `执行提示：让管家调用 deals_audit_workflow（workflowId=${matchedWf.id}，先 mode="dry-run" 预演）。`,
              ].join('\n'),
            }
          }
          return {
            kind: 'success',
            text: [
              `【轻流程】${sanitizeShortLabel(matchedWf.title, 80)}（${matchedWf.id}）`,
              `阶段：${matchedWf.stage} ｜ 只读保证：${sanitizeShortLabel(matchedWf.readonlyGuarantee, 120)}`,
              `摘要：${sanitizeShortLabel(matchedWf.summary, 200)}`,
              '步骤：',
              ...matchedWf.steps.map((s, idx) => `${idx + 1}. ${sanitizeShortLabel(s, 140)}`),
              `输入约定：${sanitizeShortLabel(matchedWf.inputContract, 200)}`,
            ].join('\n'),
          }
        }

        const validIds = [
          ...loaded.blueprints.map((bp) => bp.id),
          ...loaded.workflows.map((wf) => wf.id),
        ].join('、')
        return {
          kind: 'error',
          text: `未找到指定的单型或轻流程。可用标识：${validIds}`,
        }
      },
    })
    if (typeof scopeCtx.effect === 'function' && typeof dispose === 'function') {
      scopeCtx.effect(() => dispose, 'deals-tools: /deal command')
    }
    void config
  }

  if (typeof ctx?.inject === 'function') {
    let registered = false
    ctx.inject(['commands'], (scoped) => {
      if (scoped.commands && typeof scoped.commands.register === 'function') {
        registerInto(scoped.commands, scoped)
        registered = true
      }
    })
    return registered
  }
  if (ctx?.commands && typeof ctx.commands.register === 'function') {
    registerInto(ctx.commands, ctx)
    return true
  }
  return false
}

export function registerDealsActionCardSkillProvider(ctx: CommandSkillHostContextLike): boolean {
  const candidate: SkillCandidateLike = {
    name: DEALS_ACTION_CARD_SKILL_NAME,
    description: '在回答末尾附带只读点选确认卡（补充缺失证据 / 确认提醒模板）的格式约定。',
    invocation: { modelInvocable: false, userInvocable: true },
    source: 'bundled',
    provider: DEALS_ACTION_CARD_SKILL_PROVIDER,
    rank: 600,
    resourceBase: { kind: 'opaque', description: OPAQUE_CARD_DESC },
  }
  const loadDef = async (): Promise<SkillDefinitionLike> => ({
    ...candidate,
    content: CARD_SKILL_BODY,
  })

  const registerInto = (
    skills: NonNullable<CommandSkillHostContextLike['skills']>,
    scopeCtx: CommandSkillHostContextLike,
  ) => {
    const pickFactory = () => {
      const actionCards = (scopeCtx.get?.('actionCards') ?? ctx.get?.('actionCards')) as ActionCardsSkillFactoryLike | undefined
      return typeof actionCards?.skillProvider === 'function'
        ? actionCards.skillProvider(candidate, loadDef)
        : undefined
    }
    let activeInvalidate: (() => void) | undefined
    const dispose = skills.registerProvider((control) => {
      activeInvalidate = control.invalidate
      const native = pickFactory()?.(control) as { list?: () => Promise<readonly SkillCandidateLike[]>; get?: (picked: SkillCandidateLike) => Promise<SkillDefinitionLike | undefined> } | undefined
      return {
        name: DEALS_ACTION_CARD_SKILL_PROVIDER,
        list: async () => {
          const lazyFactory = pickFactory()
          if (lazyFactory) {
            const p = lazyFactory(control) as { list: () => Promise<readonly SkillCandidateLike[]> }
            return p.list()
          }
          return native?.list ? native.list() : [candidate]
        },
        get: async (picked: SkillCandidateLike) => {
          const lazyFactory = pickFactory()
          if (lazyFactory) {
            const p = lazyFactory(control) as { get: (c: SkillCandidateLike) => Promise<SkillDefinitionLike | undefined> }
            return p.get(picked)
          }
          if (native?.get) return native.get(picked)
          return picked.name === candidate.name ? loadDef() : undefined
        },
      }
    })
    if (typeof scopeCtx.effect === 'function' && typeof dispose === 'function') {
      scopeCtx.effect(() => dispose, 'deals-tools: action card skill provider')
    }
    if (typeof scopeCtx.inject === 'function') {
      scopeCtx.inject(['actionCards'], () => { activeInvalidate?.() })
    }
  }

  if (typeof ctx?.inject === 'function') {
    let registered = false
    ctx.inject(['skills'], (scoped) => {
      if (scoped.skills && typeof scoped.skills.registerProvider === 'function') {
        registerInto(scoped.skills, scoped)
        registered = true
      }
    })
    return registered
  }
  if (ctx?.skills && typeof ctx.skills.registerProvider === 'function') {
    registerInto(ctx.skills, ctx)
    return true
  }
  return false
}
