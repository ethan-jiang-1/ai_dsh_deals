/**
 * Declarative archetype blueprints, shared/local v2 multi-role workflows,
 * threshold parity against kernel defaults, and example deal regression checks.
 */
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseDocument } from 'yaml'
import type { DealAnalyzeInput } from '../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts'
import { assertNoExamWords } from '../../probes/behavior-eval/exam-words.ts'

const EXPECTED_ARCHETYPE_SLUGS = [
  '01-fixed-delivery',
  '02-trade-epc',
  '03-recurring-saas',
  '04-time-material',
  '05-milestone-mfg',
  '06a-composite',
  '06b-general-fallback',
] as const

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readText(file: string): string | null {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

function isDir(file: string): boolean {
  try {
    return statSync(file).isDirectory()
  } catch {
    return false
  }
}

function readJsonRecord(root: string, file: string, fail: (msg: string) => void): JsonRecord | null {
  const raw = readText(file)
  if (raw === null) {
    fail(`缺少文件：${relative(root, file)}`)
    return null
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) {
      fail(`${relative(root, file)} 顶层必须是 JSON 对象`)
      return null
    }
    return parsed
  } catch (error) {
    fail(`${relative(root, file)} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

function walkRejectSymlinks(root: string, dir: string, fail: (msg: string) => void): void {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    const lst = lstatSync(abs)
    if (lst.isSymbolicLink()) {
      fail(`archetypes/ 禁止符号链接：${relative(root, abs)}`)
      continue
    }
    if (lst.isDirectory()) walkRejectSymlinks(root, abs, fail)
  }
}

function walkCheckExamWords(root: string, dir: string, fail: (msg: string) => void): void {
  for (const name of readdirSync(dir).sort()) {
    const abs = join(dir, name)
    const lst = lstatSync(abs)
    if (lst.isSymbolicLink()) continue
    if (lst.isDirectory()) {
      walkCheckExamWords(root, abs, fail)
      continue
    }
    if (!/\.(md|json)$/i.test(name)) continue
    const rel = relative(root, abs).replaceAll('\\', '/')
    const text = readText(abs)
    if (text === null) continue
    try {
      assertNoExamWords(text, rel)
    } catch (error) {
      fail(`archetypes 含模型可见考场词（请改用业务词，如 verdict/核验；复用 probes/behavior-eval/exam-words.ts assertNoExamWords）：${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

export async function verifyArchetypes(
  root: string,
  options: { readonly skipDynamicImports?: boolean } = {},
): Promise<string[]> {
  const problems: string[] = []
  const fail = (msg: string): void => { problems.push(msg) }
  const bundleDir = join(root, 'packages', 'dsh-deals-butler')
  const archRoot = join(bundleDir, 'archetypes')
  if (!isDir(archRoot)) {
    fail('缺少随包声明式目录 packages/dsh-deals-butler/archetypes')
    return problems
  }
  walkRejectSymlinks(root, archRoot, fail)
  walkCheckExamWords(root, archRoot, fail)
  const companionArchExamRoot = join(root, 'packages', 'dsh-deals-companion-template', 'archetypes')
  if (isDir(companionArchExamRoot) && !lstatSync(companionArchExamRoot).isSymbolicLink()) {
    walkCheckExamWords(root, companionArchExamRoot, fail)
  }
  const mapText = readText(join(archRoot, 'MAP.md'))
  if (mapText === null || mapText.trim().length < 20) {
    fail('archetypes/MAP.md 缺失或内容为空')
  }
  const registry = readJsonRecord(root, join(archRoot, 'registry.json'), fail)
  const stages = readJsonRecord(root, join(archRoot, 'stages.json'), fail)
  if (!registry || !Array.isArray(registry.entries)) {
    fail('archetypes/registry.json 非法或缺少 entries 数组')
    return problems
  }
  if (!stages || !Array.isArray(stages.stages) || stages.stages.length !== 5) {
    fail('archetypes/stages.json 非法或缺少 5 个标准阶段')
  }
  for (const schemaName of ['blueprint.schema.json', 'override.schema.json', 'workflow.schema.json', 'workflow-override.schema.json']) {
    const parsed = readJsonRecord(root, join(archRoot, '_shared', 'schemas', schemaName), fail)
    if (!parsed) {
      fail(`archetypes/_shared/schemas/${schemaName} 缺失或非法`)
    }
  }
  const sharedRolesDir = join(archRoot, '_shared', 'roles')
  if (!isDir(sharedRolesDir) || lstatSync(sharedRolesDir).isSymbolicLink()) {
    fail('archetypes/_shared/roles/ 目录缺失或为符号链接')
  } else {
    const realArchRoot = realpathSync(archRoot)
    const realSharedRoles = realpathSync(sharedRolesDir)
    if (!realSharedRoles.startsWith(`${realArchRoot}${sep}`)) {
      fail('archetypes/_shared/roles/ 越出 archetypes 根目录')
    }
    for (const reqRole of ['INDEX.md', 'host-economics-gate.md', 'evidence-collector.md', 'unknowns-triager.md']) {
      if (!existsSync(join(sharedRolesDir, reqRole))) {
        fail(`archetypes/_shared/roles/${reqRole} 缺失`)
      }
    }
    for (const f of readdirSync(sharedRolesDir).filter((n) => n.endsWith('.md')).sort()) {
      const absRole = join(sharedRolesDir, f)
      if (lstatSync(absRole).isSymbolicLink() || !realpathSync(absRole).startsWith(`${realArchRoot}${sep}`)) {
        fail(`archetypes/_shared/roles/${f} 为符号链接或越界`)
        continue
      }
      const content = readText(absRole)
      if (content !== null && Buffer.byteLength(content, 'utf8') > 4096) {
        fail(`archetypes/_shared/roles/${f} 超过 4096 字节上限`)
      }
    }
  }
  const seenWfIds = new Set<string>()
  const wfApplicableArchetypes = new Map<string, readonly string[]>()
  const validateWfSubdir = (
    wfParent: string,
    baseArchRoot: string,
    wfValidator?: (raw: unknown) => { ok: boolean; issues: ReadonlyArray<{ jsonPath: string; message: string }> },
    roleMaxBytes = 4096,
    wfMaxBytes = 4096,
    fallbackArchRoot?: string,
    idSet: Set<string> = seenWfIds,
  ): void => {
    if (!isDir(wfParent)) return
    for (const wfName of readdirSync(wfParent).sort()) {
      const wfDir = join(wfParent, wfName)
      if (!isDir(wfDir)) continue
      const wfJson = readJsonRecord(root, join(wfDir, 'workflow.json'), fail)
      if (!wfJson || typeof wfJson.id !== 'string' || !wfJson.id.trim()) {
        fail(`archetypes 工作流声明缺失或缺少 id：${relative(root, wfDir)}`)
        continue
      }
      if (idSet.has(wfJson.id) || (idSet !== seenWfIds && seenWfIds.has(wfJson.id))) {
        fail(`archetypes 工作流 id 重复：${wfJson.id}`)
      }
      idSet.add(wfJson.id)
      if (Array.isArray(wfJson.applicableArchetypes)) {
        wfApplicableArchetypes.set(
          wfJson.id,
          wfJson.applicableArchetypes.filter((id): id is string => typeof id === 'string'),
        )
      }
      const wfSkill = readText(join(wfDir, 'SKILL.md'))
      if (wfSkill !== null && Buffer.byteLength(wfSkill, 'utf8') > 6144) {
        fail(`${relative(root, join(wfDir, 'SKILL.md'))} 超过 6 KiB 内联上限`)
      }
      if (wfJson.schemaVersion !== undefined && wfJson.schemaVersion !== '2.0.0' && wfJson.schemaVersion !== '1.0.0') {
        fail(`${relative(root, join(wfDir, 'workflow.json'))} schemaVersion 不受支持：${String(wfJson.schemaVersion)}（应为 2.0.0 或 legacy 1.0.0）`)
      }
      if (wfJson.schemaVersion === '2.0.0' && wfValidator) {
        const vRes = wfValidator(wfJson)
        if (!vRes.ok) {
          for (const iss of vRes.issues) {
            fail(`${relative(root, join(wfDir, 'workflow.json'))} ${iss.jsonPath}: ${iss.message}`)
          }
        }
        const wfMdPath = join(wfDir, 'WORKFLOW.md')
        const wfMd = readText(wfMdPath)
        if (wfMd === null) {
          fail(`${relative(root, wfDir)} 缺少 WORKFLOW.md`)
        } else {
          if (Buffer.byteLength(wfMd, 'utf8') > wfMaxBytes) {
            fail(`${relative(root, wfMdPath)} 超过 ${wfMaxBytes} 字节上限`)
          }
          if (Array.isArray(wfJson.steps)) {
            for (const step of wfJson.steps) {
              if (!isRecord(step)) continue
              const sId = String(step.stepId ?? '')
              const rId = String(step.roleId ?? '')
              if (sId && !wfMd.includes(sId)) {
                fail(`${relative(root, wfMdPath)} 未提及 stepId：${sId}`)
              }
              if (rId && !wfMd.includes(rId)) {
                fail(`${relative(root, wfMdPath)} 未提及 roleId：${rId}`)
              }
            }
          }
        }
        if (Array.isArray(wfJson.steps)) {
          for (const step of wfJson.steps) {
            if (!isRecord(step)) continue
            const pRef = typeof step.promptRef === 'string' ? step.promptRef : undefined
            const rRef = typeof step.roleRef === 'string' ? step.roleRef : undefined
            if (pRef) {
              const abs = join(wfDir, pRef)
              const realWfDir = realpathSync(wfDir)
              if (!existsSync(abs) || lstatSync(abs).isSymbolicLink()) {
                fail(`${relative(root, join(wfDir, 'workflow.json'))} promptRef 指向缺失或符号链接文件：${pRef}`)
              } else {
                const realAbs = realpathSync(abs)
                if (!realAbs.startsWith(`${realWfDir}${sep}`)) {
                  fail(`${relative(root, join(wfDir, 'workflow.json'))} promptRef 经父目录符号链接越界：${pRef}`)
                }
                const txt = readText(realAbs)
                if (txt !== null && Buffer.byteLength(txt, 'utf8') > roleMaxBytes) {
                  fail(`${relative(root, abs)} 超过 ${roleMaxBytes} 字节上限`)
                }
              }
            }
            if (rRef) {
              const primary = join(baseArchRoot, rRef)
              const fallback = fallbackArchRoot ? join(fallbackArchRoot, rRef) : undefined
              const abs = existsSync(primary) ? primary : (fallback && existsSync(fallback) ? fallback : null)
              const allowedRoot = abs === primary ? realpathSync(baseArchRoot) : (fallbackArchRoot ? realpathSync(fallbackArchRoot) : '')
              if (!abs || lstatSync(abs).isSymbolicLink()) {
                fail(`${relative(root, join(wfDir, 'workflow.json'))} roleRef 指向缺失或符号链接文件：${rRef}`)
              } else {
                const realAbs = realpathSync(abs)
                if (!allowedRoot || !realAbs.startsWith(`${allowedRoot}${sep}`)) {
                  fail(`${relative(root, join(wfDir, 'workflow.json'))} roleRef 经父目录符号链接越界：${rRef}`)
                }
                const txt = readText(realAbs)
                if (txt !== null && Buffer.byteLength(txt, 'utf8') > roleMaxBytes) {
                  fail(`${relative(root, abs)} 超过 ${roleMaxBytes} 字节上限`)
                }
              }
            }
          }
        }
      }
    }
  }

  if (options.skipDynamicImports) return problems

  let declarativeEvalMod: typeof import('../../packages/dsh-deals-butler/src/engine/policy/values.ts')
  let policyEvaluatorMod: typeof import('../../packages/dsh-deals-butler/src/engine/policy/evaluator.ts')
  let blueprintLoaderMod: typeof import('../../packages/dsh-deals-butler/src/engine/policy/loader.ts')
  let dealEconMod: typeof import('../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts')
  let rulesCoreMod: typeof import('../../packages/dsh-deals-butler/src/engine/rules-core.ts')
  let workflowGateMod: typeof import('../../packages/dsh-deals-butler/src/engine/workflow/waves.ts')
  try {
    const engineDir = join(root, 'packages', 'dsh-deals-butler', 'src', 'engine')
    const importEngine = (file: string): Promise<unknown> => import(pathToFileURL(join(engineDir, file)).href)
    declarativeEvalMod = await importEngine('policy/values.ts') as typeof declarativeEvalMod
    policyEvaluatorMod = await importEngine('policy/evaluator.ts') as typeof policyEvaluatorMod
    blueprintLoaderMod = await importEngine('policy/loader.ts') as typeof blueprintLoaderMod
    dealEconMod = await importEngine('deal-economics-core.ts') as typeof dealEconMod
    rulesCoreMod = await importEngine('rules-core.ts') as typeof rulesCoreMod
    workflowGateMod = await importEngine('workflow/waves.ts') as typeof workflowGateMod
  } catch (error) {
    fail(`archetypes 动态加载评估器失败：${error instanceof Error ? error.message : String(error)}`)
    return problems
  }
  const { ARCHETYPE_DIR_SLUGS, ARCHETYPE_THRESHOLD_LIMITS, validateBuiltinClauseCatalogEntry } = declarativeEvalMod
  const { evaluateDealWithBlueprint } = policyEvaluatorMod
  const { loadArchetypeBlueprints } = blueprintLoaderMod
  const { KERNEL_ALERT_DEFAULTS, evaluateDealEconomics } = dealEconMod
  const { DEFAULT_RULES } = rulesCoreMod
  const { MAX_ROLE_MD_BYTES, MAX_WORKFLOW_MD_BYTES, validateMultiRoleWorkflowSpec } = workflowGateMod
  validateWfSubdir(join(archRoot, '_shared', 'workflows'), archRoot, validateMultiRoleWorkflowSpec, MAX_ROLE_MD_BYTES, MAX_WORKFLOW_MD_BYTES)

  const expectedSlugs = Object.values(ARCHETYPE_DIR_SLUGS)
  if (expectedSlugs.length !== EXPECTED_ARCHETYPE_SLUGS.length || expectedSlugs.some((s, i) => s !== EXPECTED_ARCHETYPE_SLUGS[i])) {
    fail('archetypes 目录清单与 EXPECTED_ARCHETYPE_SLUGS 不一致')
  }
  const entryIdBySlug = new Map<string, string>()
  for (const e of registry.entries) {
    if (isRecord(e) && 'dir' in e && 'id' in e) {
      entryIdBySlug.set(String(e.dir ?? ''), String(e.id ?? ''))
    }
  }
  for (const slug of expectedSlugs) {
    if (!entryIdBySlug.has(slug)) {
      fail(`archetypes/registry.json 缺少单型目录：${slug}`)
    }
    if (mapText !== null && !mapText.includes(slug)) {
      fail(`archetypes/MAP.md 未索引单型目录：${slug}`)
    }
    const slugDir = join(archRoot, slug)
    if (!isDir(slugDir)) {
      fail(`archetypes/${slug}/ 目录缺失`)
      continue
    }
    validateWfSubdir(join(slugDir, 'workflows'), archRoot, validateMultiRoleWorkflowSpec, MAX_ROLE_MD_BYTES, MAX_WORKFLOW_MD_BYTES)
    const bpObj = readJsonRecord(root, join(slugDir, 'blueprint.json'), fail)
    const econObj = readJsonRecord(root, join(slugDir, 'economics.json'), fail)
    const expObj = readJsonRecord(root, join(slugDir, 'experience.json'), fail)
    const wfObj = readJsonRecord(root, join(slugDir, 'workflows.json'), fail)
    for (const [jsonName, obj] of [['blueprint.json', bpObj], ['economics.json', econObj], ['experience.json', expObj], ['workflows.json', wfObj]] as const) {
      if (!obj) {
        fail(`archetypes/${slug}/${jsonName} 缺失或不是 JSON 对象`)
      }
    }
    if (bpObj && entryIdBySlug.has(slug) && bpObj.id !== entryIdBySlug.get(slug)) {
      fail(`archetypes/${slug}/blueprint.json 的 id（${String(bpObj.id)}）与 registry.json 不一致`)
    }
    if (expObj && Array.isArray(expObj.clauseRules)) {
      for (const rawClause of expObj.clauseRules) {
        const validated = validateBuiltinClauseCatalogEntry(rawClause, `archetypes/${slug}/experience.json`)
        if (!validated.value) {
          fail(validated.warning ?? `archetypes/${slug}/experience.json 包含非法 clauseRule`)
        }
      }
    }
    const skillText = readText(join(slugDir, 'SKILL.md'))
    if (skillText === null) {
      fail(`archetypes/${slug}/SKILL.md 缺失`)
    } else {
      if (Buffer.byteLength(skillText, 'utf8') > 6144) {
        fail(`archetypes/${slug}/SKILL.md 超过 6 KiB 内联上限（避免运行期静默截断）`)
      }
      const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(skillText)?.[1]
      if (!frontmatter) {
        fail(`archetypes/${slug}/SKILL.md 缺少 YAML frontmatter`)
      } else {
        const doc = parseDocument(frontmatter, { schema: 'core' })
        if (doc.errors.length > 0) {
          fail(`archetypes/${slug}/SKILL.md frontmatter 非法：${doc.errors[0].message}`)
        }
      }
    }
  }
  const loadedBase = await loadArchetypeBlueprints(join(root, '__nonexistent_layer1_check__'))
  const bpById = new Map(loadedBase.blueprints.map((b) => [b.id, b]))
  const kernelClauseSource = `${readText(join(bundleDir, 'src', 'engine', 'deal-economics-core.ts')) ?? ''}\n${readText(join(bundleDir, 'src', 'engine', 'quote-core.ts')) ?? ''}`
  const builtinCatalogIds = new Set<string>()
  for (const bp of loadedBase.blueprints) {
    for (const rule of bp.clauseRules.filter((c) => c.origin === 'builtin')) {
      builtinCatalogIds.add(rule.id)
      const kernelKey = rule.id.startsWith('fixed.') ? rule.id.slice(6) : rule.id
      if (!kernelClauseSource.includes(`key: '${kernelKey}'`)) {
        fail(`archetypes/${bp.slug}/experience.json 内置条款目录 ${rule.id} 在内核中找不到对应 key: '${kernelKey}'`)
      }
    }
  }
  const collectExampleThresholdDrift = (
    deal: unknown,
    topBlueprint: { readonly defaultThresholds: Readonly<Record<string, number>> },
    blueprintById: ReadonlyMap<string, { readonly defaultThresholds: Readonly<Record<string, number>> }>,
  ): string[] => {
    const drifts: string[] = []
    const walkNode = (
      node: unknown,
      bp: { readonly defaultThresholds: Readonly<Record<string, number>> } | undefined,
      path: string,
    ): void => {
      if (Array.isArray(node)) {
        node.forEach((item, idx) => walkNode(item, bp, `${path}[${idx}]`))
        return
      }
      if (!isRecord(node)) return
      for (const [key, value] of Object.entries(node)) {
        if (typeof value === 'number' && bp && Object.hasOwn(bp.defaultThresholds, key) && bp.defaultThresholds[key] !== value) {
          drifts.push(`${path}.${key}=${value} ≠ 蓝图默认 ${bp.defaultThresholds[key]}`)
          continue
        }
        if (Array.isArray(value)) {
          value.forEach((item, idx) => {
            const childBp = key === 'subPackages' && isRecord(item) && typeof item.archetypeId === 'string'
              ? blueprintById.get(item.archetypeId)
              : bp
            walkNode(item, childBp, `${path}.${key}[${idx}]`)
          })
        } else if (isRecord(value)) {
          walkNode(value, bp, `${path}.${key}`)
        }
      }
    }
    walkNode(deal, topBlueprint, 'sampleDeal')
    return drifts
  }
  for (const bp of loadedBase.blueprints) {
    const econKeys = Object.keys(bp.defaultThresholds).sort()
    const limitKeys = Object.keys(ARCHETYPE_THRESHOLD_LIMITS[bp.id] ?? {}).sort()
    if (econKeys.length !== limitKeys.length || econKeys.some((k, i) => k !== limitKeys[i])) {
      fail(`archetypes/${bp.slug}/economics.json 阈值键集合与 ARCHETYPE_THRESHOLD_LIMITS[${bp.id}] 不一致：json=[${econKeys.join(',')}] limits=[${limitKeys.join(',')}]`)
    }
    if (bp.id === 'fixed-delivery') {
      for (const k of ['floorMarginBps', 'targetMarginBps', 'maxStandardWarrantyYears', 'minAdvanceRatioBps', 'fundingDaysAlert'] as const) {
        if (bp.defaultThresholds[k] !== DEFAULT_RULES.quote[k]) {
          fail(`archetypes/${bp.slug}/economics.json 默认阈值 ${k}=${String(bp.defaultThresholds[k])} 与内核默认 ${String(DEFAULT_RULES.quote[k])} 漂移`)
        }
      }
    } else if (bp.id === 'trade-epc') {
      if (bp.defaultThresholds.cashTrapAlertDays !== KERNEL_ALERT_DEFAULTS.cashTrapAlertDays) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 cashTrapAlertDays=${String(bp.defaultThresholds.cashTrapAlertDays)} 与内核默认 ${KERNEL_ALERT_DEFAULTS.cashTrapAlertDays} 漂移`)
      }
      if (bp.defaultThresholds.logisticsVatRateBps !== 600) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 logisticsVatRateBps=${String(bp.defaultThresholds.logisticsVatRateBps)} 与内核默认 600 漂移`)
      }
      if (bp.defaultThresholds.retentionExtraDays !== 60) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 retentionExtraDays=${String(bp.defaultThresholds.retentionExtraDays)} 与内核默认 60 漂移`)
      }
    } else if (bp.id === 'recurring-saas') {
      if (bp.defaultThresholds.discountAlertBps !== KERNEL_ALERT_DEFAULTS.discountAlertBps) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 discountAlertBps=${String(bp.defaultThresholds.discountAlertBps)} 与内核默认 ${KERNEL_ALERT_DEFAULTS.discountAlertBps} 漂移`)
      }
    } else if (bp.id === 'time-material') {
      if (bp.defaultThresholds.billingAlertDays !== KERNEL_ALERT_DEFAULTS.billingAlertDays) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 billingAlertDays=${String(bp.defaultThresholds.billingAlertDays)} 与内核默认 ${KERNEL_ALERT_DEFAULTS.billingAlertDays} 漂移`)
      }
    } else if (bp.id === 'milestone-mfg') {
      if (bp.defaultThresholds.scrapAlertBps !== KERNEL_ALERT_DEFAULTS.scrapAlertBps) {
        fail(`archetypes/${bp.slug}/economics.json 默认阈值 scrapAlertBps=${String(bp.defaultThresholds.scrapAlertBps)} 与内核默认 ${KERNEL_ALERT_DEFAULTS.scrapAlertBps} 漂移`)
      }
    }
  }
  for (const slug of expectedSlugs) {
    const slugDir = join(archRoot, slug)
    const wfObj = readJsonRecord(root, join(slugDir, 'workflows.json'), fail)
    if (wfObj && isRecord(wfObj.slots)) {
      const archetypeId = typeof wfObj.archetypeId === 'string' ? wfObj.archetypeId : ''
      for (const list of Object.values(wfObj.slots)) {
        if (!Array.isArray(list)) continue
        for (const wfId of list) {
          if (typeof wfId !== 'string') continue
          if (!seenWfIds.has(wfId)) {
            fail(`archetypes/${slug}/workflows.json 引用了未注册的工作流：${wfId}`)
            continue
          }
          const applicable = wfApplicableArchetypes.get(wfId)
          if (archetypeId !== '' && applicable !== undefined && !applicable.includes(archetypeId)) {
            fail(`archetypes/${slug}/workflows.json 挂接的 ${wfId} 不适用于 ${archetypeId}（applicableArchetypes=[${applicable.join(', ')}]）`)
          }
        }
      }
    }
    const examplesDir = join(slugDir, 'examples')
    if (!isDir(examplesDir)) {
      fail(`archetypes/${slug}/examples/ 目录缺失`)
      continue
    }
    const exFiles = readdirSync(examplesDir).filter((n) => n.endsWith('.json')).sort()
    if (exFiles.length === 0) {
      fail(`archetypes/${slug}/examples/ 至少需要 1 个回归样例`)
      continue
    }
    for (const exFile of exFiles) {
      const ex = readJsonRecord(root, join(examplesDir, exFile), fail)
      if (!ex || !ex.sampleDeal) {
        fail(`archetypes/${slug}/examples/${exFile} 缺少 sampleDeal`)
        continue
      }
      try {
        const deal = ex.sampleDeal as DealAnalyzeInput
        const bp = bpById.get(deal.archetypeId)
        if (!bp) {
          fail(`archetypes/${slug}/examples/${exFile} 缺少对应蓝图：${deal.archetypeId}`)
          continue
        }
        for (const drift of collectExampleThresholdDrift(deal, bp, bpById)) {
          fail(`archetypes/${slug}/examples/${exFile} 样例内联阈值与蓝图默认漂移：${drift}`)
        }
        const evaluated = evaluateDealWithBlueprint(deal, bp, {}).result
        for (const clause of evaluated.clauses) {
          if (!builtinCatalogIds.has(clause.key)) {
            fail(`archetypes/${slug}/examples/${exFile} 内核产出条款 ${clause.key} 未登记在 experience.json 内置条款目录`)
          }
        }
        const direct = evaluateDealEconomics(deal, {})
        if (evaluated.verdict !== ex.expectedVerdict) {
          fail(`archetypes/${slug}/examples/${exFile} expectedVerdict 漂移：期望 ${String(ex.expectedVerdict)}，实际 ${evaluated.verdict}`)
        }
        if (evaluated.netProfitCents.toString() !== String(ex.expectedNetProfitCents)) {
          fail(`archetypes/${slug}/examples/${exFile} expectedNetProfitCents 漂移：期望 ${String(ex.expectedNetProfitCents)}，实际 ${evaluated.netProfitCents.toString()}`)
        }
        if (evaluated.verdict !== direct.verdict || evaluated.netProfitCents !== direct.netProfitCents) {
          fail(`archetypes/${slug}/examples/${exFile} 蓝图结果与内核直调不一致`)
        }
        const bpClauses = evaluated.clauses.map((c) => c.key)
        const directClauses = direct.clauses.map((c) => c.key)
        if (bpClauses.length !== directClauses.length || bpClauses.some((k, i) => k !== directClauses[i])) {
          fail(`archetypes/${slug}/examples/${exFile} 蓝图条款与内核直调不一致：bp=[${bpClauses.join(',')}] direct=[${directClauses.join(',')}]`)
        }
      } catch (error) {
        fail(`archetypes/${slug}/examples/${exFile} 引擎回归失败：${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  const companionArchRoot = join(root, 'packages', 'dsh-deals-companion-template', 'archetypes')
  if (isDir(companionArchRoot)) {
    const companionWfIds = new Set<string>()
    validateWfSubdir(
      join(companionArchRoot, '_shared', 'workflows'),
      companionArchRoot,
      validateMultiRoleWorkflowSpec,
      MAX_ROLE_MD_BYTES,
      MAX_WORKFLOW_MD_BYTES,
      archRoot,
      companionWfIds,
    )
    for (const slug of expectedSlugs) {
      validateWfSubdir(
        join(companionArchRoot, slug, 'workflows'),
        companionArchRoot,
        validateMultiRoleWorkflowSpec,
        MAX_ROLE_MD_BYTES,
        MAX_WORKFLOW_MD_BYTES,
        archRoot,
        companionWfIds,
      )
    }
  }
  return problems
}
