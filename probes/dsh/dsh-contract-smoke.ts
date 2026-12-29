#!/usr/bin/env node
/**
 * Fast L2 real-DSH tool output contract probe (zero Chrome, zero hardcoded paths).
 *
 * Loads the REAL installed `@deepseek-ai/dsh` `snapshotJsonValue()` oracle and
 * verifies every tool registered by `registerTools()` emits lossless-JSON tool
 * values and bounded lossless-JSON presentationMeta.
 *
 *   pnpm probe:dsh-contract
 */
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'
import { parseDocument } from 'yaml'
import { registerTools, type RegisteredToolShape } from '../../packages/dsh-deals-butler/src/tools/tooling.ts'
import { MAX_CANVAS_META_BYTES } from '../../packages/dsh-deals-butler/src/engine/deal-canvas-core.ts'
import { validateDshSubsetValue } from '../../packages/dsh-deals-butler/src/engine/workflow/schema.ts'
import {
  loadDshSnapshotJsonValue,
  loadDshToolSchemaOracle,
  REPO_ROOT,
  resolveInstalledDshPackageDir,
} from '../shared/runtime-fixture.ts'

const YAML_JS_TAG = { tag: 'tag:yaml.org,2002:js', resolve: (value: unknown) => value }

function findPatchRow(value: unknown, id: string, depth = 0): Record<string, unknown> | null {
  if (depth > 8) return null
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findPatchRow(item, id, depth + 1)
      if (found !== null) return found
    }
    return null
  }
  if (value === null || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (record.id === id) return record
  for (const child of Object.values(record)) {
    if (child !== null && typeof child === 'object') {
      const found = findPatchRow(child, id, depth + 1)
      if (found !== null) return found
    }
  }
  return null
}

function parsePatch(text: string): unknown {
  return parseDocument(text, { schema: 'core', customTags: [YAML_JS_TAG] }).toJS()
}

const VALID_ARGS: Record<string, Record<string, unknown>> = {
  deals_scan: {},
  deals_overview: { asOf: '2026-12-17' },
  deals_health: { asOf: '2026-12-17' },
  deals_quote: { asOf: '2026-12-17' },
  deals_archetypes: { action: 'list' },
  deals_audit_workflow: { workflowId: 'wf-composite-parallel-audit', mode: 'dry-run' },
  deals_snapshot: { asOf: '2026-12-22' },
  deals_analyze_deal: {
    asOf: '2026-12-21',
    dealId: 'DSH-PROBE-EPC-01',
    title: '真实 DSH 输出契约探针单',
    customer: '测试客户',
    archetypeId: 'trade-epc',
    tradeEpc: {
      quoteAmountCents: 1_200_000_000,
      vatRateBps: 1300,
      bomCostCents: 1_000_000_000,
      bomVatRateBps: 1300,
      logisticsAndInstallCents: 20_000_000,
      logisticsVatRateBps: 600,
      surchargeRateBps: 1200,
      rebateRateBps: 400,
      rebateLocked: false,
      customerAdvanceBps: 1000,
      retentionBps: 2000,
      upstreamPrepayBps: 8000,
      supplierPayDays: 30,
      customerPayDays: 180,
      retentionExtraDays: 60,
      annualCapitalRateBps: 600,
      floorNetMarginBps: 600,
      targetNetMarginBps: 1200,
      peakCashCapCents: 500_000_000,
    },
    unknowns: [],
    evidence: [],
  },
}

async function main() {
  const snapshotJsonValue = await loadDshSnapshotJsonValue()
  if (!snapshotJsonValue) {
    throw new Error('无法加载本机 DSH 的 dsh-util-values snapshotJsonValue；确认 dsh 已安装并在 PATH 中')
  }
  const schemaOracle = await loadDshToolSchemaOracle()
  if (!schemaOracle) {
    throw new Error('无法加载本机 DSH 的 dsh-tools JSON Schema 校验器；确认 dsh 已安装并在 PATH 中')
  }
  const dshPackageDir = resolveInstalledDshPackageDir()
  if (!dshPackageDir) throw new Error('无法从 PATH 解析已安装的 @deepseek-ai/dsh 包目录')
  const shippedPatch = parsePatch(readFileSync(
    join(dshPackageDir, 'node_modules', '@deepseek-ai', 'dsh-web-app', 'cordis.patch.yml'),
    'utf8',
  ))
  const shippedLocale = findPatchRow(shippedPatch, 'locale')
  if (!shippedLocale) throw new Error('安装版 DSH web-app 未找到 locale 行')
  const shippedConfig = shippedLocale.config
  const shippedKeys = shippedConfig && typeof shippedConfig === 'object' && !Array.isArray(shippedConfig)
    ? Object.keys(shippedConfig)
    : []
  const bundlePatch = parsePatch(readFileSync(
    join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'cordis.patch.yml'),
    'utf8',
  ))
  const bundleLocale = findPatchRow(bundlePatch, 'locale')
  if (!bundleLocale) throw new Error('bundle cordis.patch.yml 未找到 locale 行')
  const bundleConfig = bundleLocale.config
  const bundleKeys = new Set(
    bundleConfig && typeof bundleConfig === 'object' && !Array.isArray(bundleConfig)
      ? Object.keys(bundleConfig)
      : [],
  )
  for (const key of shippedKeys) {
    assert.ok(
      bundleKeys.has(key),
      `locale config 是整块覆写：上游 locale.config 键 ${key} 未在 bundle cordis.patch.yml 中复述`,
    )
  }

  // Self-check mutations: prove real DSH oracles reject hidden keys (BUG-092),
  // unsupported minimum keywords (BUG-264), and invalid argument types.
  const mutated: Record<string, unknown> = { ok: true }
  Object.defineProperty(mutated, '_hidden', { value: 1, enumerable: false })
  assert.equal(snapshotJsonValue(mutated), undefined, 'DSH snapshotJsonValue self-check failed to reject non-enumerable key')
  assert.throws(
    () => schemaOracle.assertObjectJsonSchema({ type: 'object', properties: { x: { type: 'number', minimum: 0 } } }),
    /minimum|unsupported/i,
    'DSH assertObjectJsonSchema self-check failed to reject unsupported minimum keyword',
  )
  assert.ok(
    schemaOracle.validateJsonSchemaValue({ type: 'object', properties: { x: { type: 'number' } } }, { x: 'bad' }).length > 0,
    'DSH validateJsonSchemaValue self-check failed to reject invalid argument type',
  )

  const workspace = mkdtempSync(join(tmpdir(), 'deals-dsh-contract-'))
  try {
    cpSync(join(REPO_ROOT, 'deals-workspace', '生意管家'), join(workspace, '生意管家'), { recursive: true })
    const tools: RegisteredToolShape[] = []
    registerTools({
      tools: {
        register(tool: RegisteredToolShape) { tools.push(tool); return () => {} },
        guard() { return () => {} },
      },
      workingDirectory: {
        async ensure() { return workspace },
        get() { return workspace },
      },
    }, {})

    for (const tool of tools) {
      const args = VALID_ARGS[tool.name]
      if (!args) throw new Error(`dsh-contract-smoke: tool ${tool.name} missing from VALID_ARGS`)
      schemaOracle.assertObjectJsonSchema(tool.parameters, tool.name)
      const argErrors = schemaOracle.validateJsonSchemaValue(tool.parameters, args)
      if (argErrors.length > 0) {
        throw new Error(`dsh-contract-smoke: ${tool.name} VALID_ARGS rejected by real DSH validateJsonSchemaValue(): ${argErrors.join('; ')}`)
      }
      const value = await tool.execute(args, { agent: {}, callId: `probe_${tool.name}`, signal: new AbortController().signal })
      const snapshot = snapshotJsonValue(value)
      if (snapshot === undefined) {
        throw new Error(`dsh-contract-smoke: ${tool.name} execute() value rejected by real DSH snapshotJsonValue()`)
      }
      const rendered = tool.output.render(args, snapshot)
      if (!Array.isArray(rendered) || rendered.length === 0) {
        throw new Error(`dsh-contract-smoke: ${tool.name} render() returned empty output on detached snapshot`)
      }
      if (typeof tool.output.presentationMeta === 'function') {
        const snapshotRecord = (typeof snapshot === 'object' && snapshot !== null && !Array.isArray(snapshot))
          ? snapshot as Record<string, unknown>
          : {}
        const meta = tool.output.presentationMeta(args, snapshotRecord)
        if (snapshotJsonValue(meta) === undefined) {
          throw new Error(`dsh-contract-smoke: ${tool.name} presentationMeta rejected by real DSH snapshotJsonValue()`)
        }
        const cap = tool.name === 'deals_analyze_deal' ? MAX_CANVAS_META_BYTES : 32_768
        const bytes = Buffer.byteLength(JSON.stringify(meta), 'utf8')
        if (bytes > cap) {
          throw new Error(`dsh-contract-smoke: ${tool.name} presentationMeta ${bytes} bytes > ${cap}`)
        }
      }
    }
    // Cross-check every v2 workflow step's outputSchema against REAL DSH assertObjectJsonSchema()
    const v2WfPaths: string[] = []
    const collectWfJson = (dir: string) => {
      if (!existsSync(dir)) return
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const abs = join(dir, entry.name)
        if (entry.isDirectory()) collectWfJson(abs)
        else if (entry.name === 'workflow.json') v2WfPaths.push(abs)
      }
    }
    collectWfJson(join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'archetypes'))
    collectWfJson(join(REPO_ROOT, 'packages', 'dsh-deals-companion-template', 'archetypes'))
    let checkedSchemas = 0
    for (const wfPath of v2WfPaths.sort()) {
      const parsed = JSON.parse(readFileSync(wfPath, 'utf8')) as {
        schemaVersion?: string
        id?: string
        steps?: Array<{ stepId?: string; kind?: string; outputSchema?: unknown }>
      }
      if (parsed.schemaVersion !== '2.0.0' || !Array.isArray(parsed.steps)) continue
      for (const step of parsed.steps) {
        if (step.kind === 'llm-subagent' && step.outputSchema !== undefined) {
          schemaOracle.assertObjectJsonSchema(step.outputSchema, `${parsed.id}:${step.stepId}`)
          checkedSchemas += 1
        }
      }
    }
    assert.ok(checkedSchemas >= 6, `expected >= 6 v2 workflow outputSchemas validated, got ${checkedSchemas}`)

    // Verify every dsh.client.inject package resolves cleanly inside installed DSH.
    const butlerManifest = JSON.parse(readFileSync(
      join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'package.json'),
      'utf8',
    )) as { dsh?: { client?: { inject?: unknown } } }
    const injectDeps = Array.isArray(butlerManifest.dsh?.client?.inject)
      ? butlerManifest.dsh!.client!.inject as string[]
      : []
    assert.ok(injectDeps.length > 0, 'dsh.client.inject must be non-empty')
    for (const dep of injectDeps) {
      const depPkgPath = join(dshPackageDir, 'node_modules', ...dep.split('/'), 'package.json')
      assert.ok(existsSync(depPkgPath), `dsh.client.inject package missing in installed DSH: ${dep}`)
      const depPkg = JSON.parse(readFileSync(depPkgPath, 'utf8')) as { name?: string }
      assert.equal(depPkg.name, dep, `dsh.client.inject package name mismatch: ${dep}`)
    }

    // 20-case differential parity matrix: validateDshSubsetValue vs real DSH validateJsonSchemaValue.
    const parityCases: ReadonlyArray<{ label: string; schema: Record<string, unknown>; value: unknown }> = [
      { label: 'string-ok', schema: { type: 'string' }, value: 'hello' },
      { label: 'string-bad', schema: { type: 'string' }, value: 42 },
      { label: 'number-ok', schema: { type: 'number' }, value: 12.5 },
      { label: 'number-neg-zero', schema: { type: 'number' }, value: -0 },
      { label: 'number-bad-string', schema: { type: 'number' }, value: '12.5' },
      { label: 'integer-ok', schema: { type: 'integer' }, value: 7 },
      { label: 'integer-float-bad', schema: { type: 'integer' }, value: 7.5 },
      { label: 'integer-neg-zero', schema: { type: 'integer' }, value: -0 },
      { label: 'boolean-ok', schema: { type: 'boolean' }, value: true },
      { label: 'boolean-bad', schema: { type: 'boolean' }, value: 1 },
      { label: 'null-ok', schema: { type: 'null' }, value: null },
      { label: 'null-bad', schema: { type: 'null' }, value: undefined },
      { label: 'enum-ok', schema: { type: 'string', enum: ['a', 'b'] }, value: 'a' },
      { label: 'enum-bad', schema: { type: 'string', enum: ['a', 'b'] }, value: 'c' },
      { label: 'object-required-ok', schema: { type: 'object', required: ['k'], properties: { k: { type: 'string' } }, additionalProperties: false }, value: { k: 'v' } },
      { label: 'object-required-missing', schema: { type: 'object', required: ['k'], properties: { k: { type: 'string' } }, additionalProperties: false }, value: {} },
      { label: 'object-extra-key', schema: { type: 'object', required: ['k'], properties: { k: { type: 'string' } }, additionalProperties: false }, value: { k: 'v', extra: 1 } },
      { label: 'array-items-ok', schema: { type: 'array', items: { type: 'integer' } }, value: [1, 2, 3] },
      { label: 'array-items-bad', schema: { type: 'array', items: { type: 'integer' } }, value: [1, 'two'] },
      { label: 'oneOf-two-matches', schema: { oneOf: [{ type: 'number' }, { type: 'integer' }] }, value: 5 },
    ]
    assert.equal(parityCases.length, 20)
    const parityMismatches: string[] = []
    for (const item of parityCases) {
      const oursOk = validateDshSubsetValue(item.schema, item.value).length === 0
      const dshOk = schemaOracle.validateJsonSchemaValue(item.schema, item.value).length === 0
      if (oursOk !== dshOk) {
        parityMismatches.push(`${item.label}: oursOk=${oursOk} dshOk=${dshOk}`)
      }
    }
    if (parityMismatches.length > 0) {
      throw new Error(`validateDshSubsetValue parity mismatch vs real DSH:\n${parityMismatches.join('\n')}`)
    }

    // Verify tools/harness/harness.patch.yml config overrides match shipped upstream DSH config blocks.
    const harnessPatchPath = join(REPO_ROOT, 'tools', 'harness', 'harness.patch.yml')
    const harnessPatchDoc = parseDocument(readFileSync(harnessPatchPath, 'utf8'), { schema: 'core', customTags: [YAML_JS_TAG] }).toJS() as unknown[]
    const upstreamPatches = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'].map((pkg) => {
      const patchPath = join(dshPackageDir, 'node_modules', ...pkg.split('/'), 'cordis.patch.yml')
      assert.ok(existsSync(patchPath), `upstream cordis.patch.yml missing: ${pkg}`)
      return {
        pkg,
        doc: parseDocument(readFileSync(patchPath, 'utf8'), { schema: 'core', customTags: [YAML_JS_TAG] }).toJS(),
      }
    })
    const harnessConfigOverrideIds = ['permission', 'session-query-sqlite', 'agent-preset-registry', 'ui-settings-models'] as const
    for (const overrideId of harnessConfigOverrideIds) {
      const localRow = findPatchRow(harnessPatchDoc, overrideId)
      assert.ok(localRow !== null, `tools/harness/harness.patch.yml missing override block: ${overrideId}`)
      const localCfg = localRow.config && typeof localRow.config === 'object' && !Array.isArray(localRow.config)
        ? localRow.config as Record<string, unknown>
        : {}
      const matchingUpstream = upstreamPatches
        .map(({ pkg, doc }) => ({ pkg, row: findPatchRow(doc, overrideId) }))
        .filter((entry): entry is { pkg: string; row: Record<string, unknown> } => entry.row !== null)
      assert.ok(matchingUpstream.length > 0, `upstream DSH no longer defines config block id "${overrideId}" overridden by harness.patch.yml`)
      for (const { pkg, row } of matchingUpstream) {
        const upCfg = row.config && typeof row.config === 'object' && !Array.isArray(row.config)
          ? row.config as Record<string, unknown>
          : {}
        for (const key of Object.keys(upCfg)) {
          assert.ok(
            Object.hasOwn(localCfg, key),
            `harness.patch.yml override "${overrideId}" omits upstream config key "${key}" from ${pkg} (Cordis replaces full config object)`,
          )
        }
        if (overrideId === 'permission' && upCfg.presets && typeof upCfg.presets === 'object' && !Array.isArray(upCfg.presets)) {
          const localPresets = localCfg.presets && typeof localCfg.presets === 'object' && !Array.isArray(localCfg.presets)
            ? localCfg.presets as Record<string, unknown>
            : {}
          for (const presetKey of Object.keys(upCfg.presets as Record<string, unknown>)) {
            assert.ok(
              Object.hasOwn(localPresets, presetKey),
              `harness.patch.yml permission.presets omits upstream preset "${presetKey}" from ${pkg}`,
            )
          }
        }
      }
    }

    // Verify client CSS tokens (--dsw-*), registered SlotMap names, and ISidebarRight methods against installed DSH.
    const clientDir = join(REPO_ROOT, 'packages', 'dsh-deals-butler', 'src', 'client')
    const clientFiles = readdirSync(clientDir).filter((name) => name.endsWith('.ts')).sort()

    const themeCssPath = join(
      dshPackageDir,
      'node_modules',
      '@deepseek-ai',
      'dsh-client-ui-theme',
      'src',
      'styles',
      'design-platform.css',
    )
    assert.ok(existsSync(themeCssPath), `installed DSH design-platform.css missing: ${themeCssPath}`)
    const themeCss = readFileSync(themeCssPath, 'utf8')
    const dshTokens = new Set([...themeCss.matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!))
    assert.ok(dshTokens.size >= 200, `expected >= 200 --dsw-* tokens in design-platform.css, got ${dshTokens.size}`)
    assert.equal(
      dshTokens.has('--dsw-alias-state-warning-primary'),
      false,
      'DSH token self-check failed: phantom --dsw-alias-state-warning-primary unexpectedly present',
    )
    const referencedTokens = new Set<string>()
    const missingTokens: string[] = []
    const parsedClientFiles = clientFiles.map((file) => {
      const src = readFileSync(join(clientDir, file), 'utf8')
      return { file, sf: ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS) }
    })
    for (const { file, sf } of parsedClientFiles) {
      const inspectText = (raw: string) => {
        for (const m of raw.matchAll(/var\(\s*(--dsw-[a-z0-9-]+)/g)) {
          const tok = m[1]!
          referencedTokens.add(tok)
          if (!dshTokens.has(tok)) missingTokens.push(`${file}:${tok}`)
        }
      }
      const visitTokens = (node: ts.Node) => {
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
          inspectText(node.text)
          return
        }
        if (ts.isTemplateExpression(node)) {
          inspectText(node.head.text)
          for (const span of node.templateSpans) {
            inspectText(span.literal.text)
            visitTokens(span.expression)
          }
          return
        }
        ts.forEachChild(node, visitTokens)
      }
      visitTokens(sf)
    }
    assert.ok(referencedTokens.size >= 10, `expected >= 10 referenced --dsw-* tokens, got ${referencedTokens.size}`)
    assert.deepEqual(missingTokens, [], `client references undefined DSH CSS tokens: ${missingTokens.join(', ')}`)

    const dshScopeDir = join(dshPackageDir, 'node_modules', '@deepseek-ai')
    const dshClientPkgs = readdirSync(dshScopeDir).filter((name) => name.startsWith('dsh-client-') || name === 'dsh-web-app')
    const slotNames = new Set<string>()
    const walkSlotFiles = (dir: string) => {
      if (!existsSync(dir)) return
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const abs = join(dir, entry.name)
        if (entry.isDirectory()) walkSlotFiles(abs)
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          const text = readFileSync(abs, 'utf8')
          if (!text.includes('interface SlotMap')) continue
          for (const block of text.matchAll(/interface SlotMap\s*\{([\s\S]*?)\n\}/g)) {
            for (const m of block[1]!.matchAll(/^\s*['"]([a-z][a-z0-9_.-]+)['"]\s*:/gm)) {
              slotNames.add(m[1]!)
            }
          }
        }
      }
    }
    for (const pkg of dshClientPkgs) walkSlotFiles(join(dshScopeDir, pkg, 'src'))
    assert.ok(slotNames.size >= 80, `expected >= 80 real DSH SlotMap entries, got ${slotNames.size}`)
    const registeredSlots = new Set<string>()
    const extractAstSlotName = (call: ts.CallExpression): string | null => {
      if (!ts.isPropertyAccessExpression(call.expression)) return null
      const method = call.expression.name.text
      if (method !== 'register' && method !== 'inject') return null
      const receiver = call.expression.expression
      const isSlots = (ts.isPropertyAccessExpression(receiver) && receiver.name.text === 'slots')
        || (ts.isIdentifier(receiver) && receiver.text === 'slots')
      if (!isSlots) return null
      const first = call.arguments[0]
      if (!first) return null
      if (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first)) return first.text
      if (ts.isObjectLiteralExpression(first)) {
        for (const prop of first.properties) {
          if (
            ts.isPropertyAssignment(prop)
            && (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))
            && prop.name.text === 'name'
            && (ts.isStringLiteral(prop.initializer) || ts.isNoSubstitutionTemplateLiteral(prop.initializer))
          ) {
            return prop.initializer.text
          }
        }
      }
      return null
    }
    for (const { sf } of parsedClientFiles) {
      const visitSlots = (node: ts.Node) => {
        if (ts.isCallExpression(node)) {
          const slot = extractAstSlotName(node)
          if (slot !== null) registeredSlots.add(slot)
        }
        ts.forEachChild(node, visitSlots)
      }
      visitSlots(sf)
    }
    const missingSlots = [...registeredSlots].filter((slot) => !slotNames.has(slot)).sort()
    assert.ok(registeredSlots.size >= 20, `expected >= 20 registered client slots, got ${registeredSlots.size}`)
    assert.deepEqual(missingSlots, [], `client registers slots missing from installed DSH SlotMap: ${missingSlots.join(', ')}`)

    const sidebarRightServicePath = join(
      dshScopeDir,
      'dsh-client-ui-sidebar-right',
      'src',
      'client',
      'service.ts',
    )
    assert.ok(existsSync(sidebarRightServicePath), `installed DSH ISidebarRight source missing: ${sidebarRightServicePath}`)
    const sidebarRightSrc = readFileSync(sidebarRightServicePath, 'utf8')
    const ifaceMatch = /export interface ISidebarRight\s*\{([\s\S]*?)\n\}/.exec(sidebarRightSrc)
    assert.ok(ifaceMatch, 'could not locate export interface ISidebarRight in installed DSH service.ts')
    const ifaceBody = ifaceMatch[1]!
    const requiredRightbarMembers = ['mounted', 'isExpanded', 'toggleExpanded', 'openTab', 'openContent', 'openResource'] as const
    for (const member of requiredRightbarMembers) {
      assert.match(
        ifaceBody,
        new RegExp(`\\b${member}\\b\\s*(?::|\\(|<)`),
        `ISidebarRight in installed DSH no longer exposes "${member}" used by dsh-bridge.ts`,
      )
    }
    assert.equal(
      /\bsetExpanded\b/.test(ifaceBody),
      false,
      'ISidebarRight self-check: setExpanded unexpectedly exists in installed DSH',
    )

    console.log(`dsh-contract-smoke: ok — ${tools.length} registered tool(s) + ${checkedSchemas} v2 workflow outputSchema(s) + ${injectDeps.length} client.inject package(s) + ${harnessConfigOverrideIds.length} harness.patch.yml upstream override(s) + ${parityCases.length}-case parity matrix + ${referencedTokens.size}/${dshTokens.size} --dsw-* token(s) + ${registeredSlots.size}/${slotNames.size} SlotMap slot(s) + ${requiredRightbarMembers.length} ISidebarRight member(s) passed real DSH schema + snapshotJsonValue()`)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(`dsh-contract-smoke: failed — ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
