import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { verifyBacklog } from '../../checks/rules/backlog.ts'
import { bugStats, createBug } from '../../tools/governance/bugs.ts'

function makeBacklogRoot() {
  const root = mkdtempSync(join(tmpdir(), 'deals-circuit-breaker-'))
  for (const dir of [
    '_backlog/bugs',
    '_backlog/issues',
    '_backlog/research',
    '_backlog/methods',
    '_backlog/_archived/fixed_bugs',
    '_backlog/_archived/suspended_bugs',
    '_backlog/_archived/settled_issues',
    '_backlog/_archived/suspended_issues',
    '_backlog/_archived/research',
  ]) {
    mkdirSync(join(root, dir), { recursive: true })
  }
  writeFileSync(
    join(root, '_backlog/bugs/README.md'),
    [
      '# bugs',
      '',
      '<!-- bug-index:start -->',
      '| 编号 | 严重级 | 来源 | 标题 | 状态 |',
      '|---|---|---|---|---|',
      '<!-- bug-index:end -->',
      '',
      '| 来源 | 数量 |',
      '|---|---|',
      '| runtime | 0 |',
      '| e2e | 0 |',
      '| contract | 0 |',
      '| audit | 0 |',
      '| toolchain | 0 |',
      '| gate | 0 |',
      '',
    ].join('\n'),
  )
  writeFileSync(join(root, '_backlog/_archived/fixed_bugs/README.md'), '# fixed\n')
  return root
}

function bugCardText({ opened, status = '修复落地', fixEvidence }: { opened: string; status?: string; fixEvidence: Record<string, unknown> }) {
  return [
    '---',
    `status: ${status}`,
    'severity: P1',
    `opened: ${opened}`,
    'source: contract',
    '---',
    '',
    '# BUG-901：测试熔断校验',
    '',
    `> 严重级别：P1｜发现：${opened}｜状态：${status}`,
    '',
    '去向：none',
    '',
    '## 复现',
    'node --test sample',
    '',
    '## 根因',
    '示例根因',
    '',
    '## 修法',
    '示例修法',
    '',
    '## 牵出的失败类',
    'regex-ast-bypass',
    '',
    '## 修复判据',
    '示例判据',
    '',
    '授权：用户授权测试',
    '',
    '## 修复落地',
    '审查：通过 — fixture',
    '',
    '```json fix-evidence',
    JSON.stringify(fixEvidence, null, 2),
    '```',
    '',
  ].join('\n')
}

test('verifyBacklog enforces mistakeClass, leverageLayer, and downgrade justification for bugs opened >= 2026-12-23 while grandfathering older cards', () => {
  const root = makeBacklogRoot()
  try {
    const guardPath = 'packages/dsh-deals-butler/src/engine/safe-path.ts'
    mkdirSync(join(root, 'packages/dsh-deals-butler/src/engine'), { recursive: true })
    writeFileSync(join(root, guardPath), 'export const ok = true\n')

    const baseEvidence = {
      changes: [guardPath],
      red: { command: 'node --test a', exit: 1 },
      green: { command: 'node --test a', exit: 0 },
      guard: { path: guardPath },
    }

    // Legacy card (< 2026-12-23) without new fields stays accepted.
    writeFileSync(join(root, '_backlog/bugs/BUG-901-legacy.md'), bugCardText({ opened: '2026-12-22', fixEvidence: baseEvidence }))
    let result = verifyBacklog({ root })
    assert.equal(result.problems.some((p: string) => p.includes('mistakeClass') || p.includes('leverageLayer')), false, JSON.stringify(result.problems))

    // New card missing mistakeClass and leverageLayer fails.
    writeFileSync(join(root, '_backlog/bugs/BUG-901-legacy.md'), bugCardText({ opened: '2026-12-23', fixEvidence: baseEvidence }))
    result = verifyBacklog({ root })
    assert.ok(result.problems.some((p: string) => p.includes('mistakeClass')), JSON.stringify(result.problems))

    // New card with L3 and missing whyHigherLayerFailed fails.
    writeFileSync(
      join(root, '_backlog/bugs/BUG-901-legacy.md'),
      bugCardText({
        opened: '2026-12-23',
        fixEvidence: { ...baseEvidence, mistakeClass: 'regex-ast-bypass', leverageLayer: 'L3' },
      }),
    )
    result = verifyBacklog({ root })
    assert.ok(result.problems.some((p: string) => p.includes('whyHigherLayerFailed')), JSON.stringify(result.problems))

    // New card with L1 needs no whyHigherLayerFailed.
    writeFileSync(
      join(root, '_backlog/bugs/BUG-901-legacy.md'),
      bugCardText({
        opened: '2026-12-23',
        fixEvidence: { ...baseEvidence, mistakeClass: 'regex-ast-bypass', leverageLayer: 'L1' },
      }),
    )
    result = verifyBacklog({ root })
    assert.equal(result.problems.some((p: string) => p.includes('mistakeClass') || p.includes('leverageLayer') || p.includes('whyHigherLayerFailed')), false, JSON.stringify(result.problems))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('bugStats reports byMistakeClass, byLeverageLayer, circuitBreakerTriggered, and bug:new warns on second occurrence', () => {
  const root = makeBacklogRoot()
  try {
    const guardPath = 'guard.ts'
    writeFileSync(join(root, guardPath), 'export const ok = true\n')
    const archivedEvidence = {
      changes: [guardPath],
      red: { command: 'test', exit: 1 },
      green: { command: 'test', exit: 0 },
      guard: { path: guardPath },
      mistakeClass: 'regex-ast-bypass',
      leverageLayer: 'L2',
    }
    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-901-first.md'),
      bugCardText({ opened: '2026-12-23', status: '已修', fixEvidence: archivedEvidence }),
    )
    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-902-second.md'),
      bugCardText({ opened: '2026-12-23', status: '已修', fixEvidence: archivedEvidence }).replaceAll('BUG-901', 'BUG-902'),
    )
    const stats = bugStats(root, { all: true }) as any
    assert.equal(stats.byMistakeClass['regex-ast-bypass'], 2)
    assert.equal(stats.byLeverageLayer.L2, 2)
    assert.ok(stats.circuitBreakerTriggered.some((item: any) => item.mistakeClass === 'regex-ast-bypass' && item.count === 2))

    const run = spawnSync(process.execPath, [
      'tools/governance/bugs.ts',
      'new',
      '--root', root,
      '--title', 'Another regex bypass',
      '--severity', 'P1',
      '--source', 'gate',
      '--how', 'AST probe',
      '--symptom', 'bypassed again',
      '--mistake-class', 'regex-ast-bypass',
    ], { encoding: 'utf8' })
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
    assert.match(`${run.stdout}\n${run.stderr}`, /二次熔断/)
    const created = readFileSync(join(root, '_backlog/bugs/BUG-903-another-regex-bypass.md'), 'utf8')
    assert.match(created, /regex-ast-bypass/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('verifyBacklog hard-fails a repeated mistakeClass that stays L3 without premiseFalsified', () => {
  const root = makeBacklogRoot()
  try {
    const guardPath = 'guard.ts'
    writeFileSync(join(root, guardPath), 'export const ok = true\n')
    const baseEvidence = {
      changes: [guardPath],
      red: { command: 'test', exit: 1 },
      green: { command: 'test', exit: 0 },
      guard: { path: guardPath },
      mistakeClass: 'regex-ast-bypass',
      leverageLayer: 'L3',
      whyHigherLayerFailed: '运行时正则/分支行为；没有集中门禁可直接捕获',
    }
    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-901-first.md'),
      bugCardText({ opened: '2026-12-23', status: '已修', fixEvidence: baseEvidence }),
    )
    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-902-second.md'),
      bugCardText({ opened: '2026-12-23', status: '已修', fixEvidence: baseEvidence }).replaceAll('BUG-901', 'BUG-902'),
    )
    let result = verifyBacklog({ root })
    assert.ok(
      result.problems.some((p: string) => p.includes('二次熔断') && p.includes('premiseFalsified')),
      JSON.stringify(result.problems),
    )

    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-902-second.md'),
      bugCardText({
        opened: '2026-12-23',
        status: '已修',
        fixEvidence: {
          ...baseEvidence,
          leverageLayer: 'L1',
          premiseFalsified: '该前提已被 BUG-901 证伪：正则允许漏匹配，必须改为结构解析',
        },
      }).replaceAll('BUG-901', 'BUG-902'),
    )
    result = verifyBacklog({ root })
    assert.equal(
      result.problems.some((p: string) => p.includes('二次熔断') || p.includes('premiseFalsified')),
      false,
      JSON.stringify(result.problems),
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('interrogate regression: rejects punctuation/zwsp whyHigherLayerFailed, padded mistakeClass, symlink guard escape, and shadowed 4-backtick fix-evidence', () => {
  const root = makeBacklogRoot()
  try {
    const outside = mkdtempSync(join(tmpdir(), 'deals-outside-guard-'))
    try {
      const outsideFile = join(outside, 'external.ts')
      writeFileSync(outsideFile, 'export const bad = true\n')
      symlinkSync(outsideFile, join(root, 'escape-guard.ts'))
      writeFileSync(join(root, 'real-guard.ts'), 'export const ok = true\n')

      const base = {
        changes: ['real-guard.ts'],
        red: { command: 'node --test a', exit: 1 },
        green: { command: 'node --test a', exit: 0 },
        guard: { path: 'real-guard.ts' },
      }
      writeFileSync(
        join(root, '_backlog/bugs/BUG-312-bad-reason.md'),
        bugCardText({
          opened: '2026-12-23',
          fixEvidence: { ...base, mistakeClass: '  foo-bar  ', leverageLayer: 'L3', whyHigherLayerFailed: '------\u200b\u200b\u200b' },
        }).replaceAll('BUG-901', 'BUG-312'),
      )
      writeFileSync(
        join(root, '_backlog/bugs/BUG-313-symlink-guard.md'),
        bugCardText({
          opened: '2026-12-23',
          fixEvidence: { ...base, guard: { path: 'escape-guard.ts' }, mistakeClass: 'symlink-escape', leverageLayer: 'L1' },
        }).replaceAll('BUG-901', 'BUG-313'),
      )
      const shadowed = bugCardText({
        opened: '2026-12-23',
        fixEvidence: base,
      }).replaceAll('BUG-901', 'BUG-314').replace(
        '## 修复落地\n审查：通过 — fixture\n\n',
        [
          '## 修复落地',
          '审查：通过 — fixture',
          '',
          '````md',
          '```json fix-evidence',
          JSON.stringify({ ...base, mistakeClass: 'fake-class', leverageLayer: 'L1' }),
          '```',
          '````',
          '',
        ].join('\n'),
      )
      writeFileSync(join(root, '_backlog/bugs/BUG-314-shadowed.md'), shadowed)

      const res = verifyBacklog({ root })
      assert.ok(res.problems.some((p: string) => p.includes('BUG-312') && p.includes('mistakeClass')), JSON.stringify(res.problems))
      assert.ok(res.problems.some((p: string) => p.includes('BUG-312') && p.includes('whyHigherLayerFailed')), JSON.stringify(res.problems))
      assert.ok(res.problems.some((p: string) => p.includes('BUG-313') && p.includes('符号链接越界')), JSON.stringify(res.problems))
      assert.ok(res.problems.some((p: string) => p.includes('BUG-314') && p.includes('mistakeClass')), JSON.stringify(res.problems))
    } finally {
      rmSync(outside, { recursive: true, force: true })
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Wave 3: closed mistakeClass taxonomy rejects non-canonical IDs on active/new cards and normalizes legacyAliases in recurrence', () => {
  const root = makeBacklogRoot()
  try {
    const guardPath = 'guard.ts'
    writeFileSync(join(root, guardPath), 'export const ok = true\n')
    mkdirSync(join(root, 'checks/rules'), { recursive: true })
    writeFileSync(
      join(root, 'checks/rules/mistake-classes.json'),
      JSON.stringify({
        schema: 1,
        effectiveFrom: '2026-12-27',
        canonical: ['doc-and-map-drift', 'regex-and-ast-gate-bypass'],
        legacyAliases: { 'stale-doc-counts': 'doc-and-map-drift' },
      }),
    )
    const baseEvidence = {
      changes: [guardPath],
      red: { command: 'test', exit: 1 },
      green: { command: 'test', exit: 0 },
      guard: { path: guardPath },
    }
    // Historical archived alias (< effectiveFrom) stays valid and normalizes to doc-and-map-drift.
    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-901-old.md'),
      bugCardText({
        opened: '2026-12-25',
        status: '已修',
        fixEvidence: { ...baseEvidence, mistakeClass: 'stale-doc-counts', leverageLayer: 'L2' },
      }),
    )
    // Active card using non-canonical mistakeClass fails loud.
    writeFileSync(
      join(root, '_backlog/bugs/BUG-902-noncanonical.md'),
      bugCardText({
        opened: '2026-12-27',
        fixEvidence: { ...baseEvidence, mistakeClass: 'invented-one-off-class', leverageLayer: 'L1' },
      }).replaceAll('BUG-901', 'BUG-902'),
    )
    let res = verifyBacklog({ root })
    assert.ok(res.problems.some((p: string) => p.includes('BUG-902') && p.includes('mistake-classes.json')), JSON.stringify(res.problems))

    // Active card using canonical doc-and-map-drift at L3 triggers alias-normalized recurrence against BUG-901.
    writeFileSync(
      join(root, '_backlog/bugs/BUG-902-noncanonical.md'),
      bugCardText({
        opened: '2026-12-27',
        fixEvidence: {
          ...baseEvidence,
          mistakeClass: 'doc-and-map-drift',
          leverageLayer: 'L3',
          whyHigherLayerFailed: '临时文档修复需要补齐说明',
        },
      }).replaceAll('BUG-901', 'BUG-902'),
    )
    res = verifyBacklog({ root })
    assert.ok(res.problems.some((p: string) => p.includes('BUG-902') && p.includes('二次熔断')), JSON.stringify(res.problems))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('Precision polish: active bug opened on effectiveFrom (2026-12-26) must use canonical ID while archived cards from same day stay grandfathered', () => {
  const root = makeBacklogRoot()
  try {
    const guardPath = 'guard.ts'
    writeFileSync(join(root, guardPath), 'export const ok = true\n')
    mkdirSync(join(root, 'checks/rules'), { recursive: true })
    writeFileSync(
      join(root, 'checks/rules/mistake-classes.json'),
      JSON.stringify({
        schema: 1,
        effectiveFrom: '2026-12-26',
        canonical: ['doc-and-map-drift'],
        legacyAliases: { 'stale-doc-counts': 'doc-and-map-drift', 'old-doc-gap': 'doc-and-map-drift' },
      }),
    )
    const baseEvidence = {
      changes: [guardPath],
      red: { command: 'test', exit: 1 },
      green: { command: 'test', exit: 0 },
      guard: { path: guardPath },
    }
    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-901-old-a.md'),
      bugCardText({ opened: '2026-12-26', status: '已修', fixEvidence: { ...baseEvidence, mistakeClass: 'stale-doc-counts', leverageLayer: 'L2' } }),
    )
    writeFileSync(
      join(root, '_backlog/_archived/fixed_bugs/BUG-902-old-b.md'),
      bugCardText({ opened: '2026-12-26', status: '已修', fixEvidence: { ...baseEvidence, mistakeClass: 'old-doc-gap', leverageLayer: 'L2' } }).replaceAll('BUG-901', 'BUG-902'),
    )
    writeFileSync(
      join(root, '_backlog/bugs/BUG-903-active-alias.md'),
      bugCardText({ opened: '2026-12-26', fixEvidence: { ...baseEvidence, mistakeClass: 'stale-doc-counts', leverageLayer: 'L1' } }).replaceAll('BUG-901', 'BUG-903'),
    )
    const res = verifyBacklog({ root })
    assert.ok(
      res.problems.some((p: string) => p.includes('BUG-903') && p.includes('mistake-classes.json')),
      `expected active bug on effectiveFrom using legacyAlias to fail: ${JSON.stringify(res.problems)}`,
    )
    assert.equal(
      res.problems.some((p: string) => p.includes('BUG-902') && p.includes('二次熔断')),
      false,
      `expected archived cards on effectiveFrom with distinct raw aliases to remain grandfathered: ${JSON.stringify(res.problems)}`,
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
