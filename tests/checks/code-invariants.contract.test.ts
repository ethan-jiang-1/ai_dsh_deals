import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { verifyCodeInvariants } from '../../checks/rules/code-invariants.ts'

function writeFixtureFiles(root: string, files: Record<string, string>) {
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(root, rel)
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, content, 'utf8')
  }
}

function withTempRepo(files: Record<string, string>, fn: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'deals-code-inv-'))
  try {
    writeFixtureFiles(root, files)
    fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('verifyCodeInvariants passes on clean files within ratchet ceilings', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 1,
        rules: {
          'no-new-explicit-any': { 'packages/dsh-deals-butler/src/engine/legacy.ts': 1 },
          'no-raw-fs-without-containment': {},
          'no-nullable-money-coercion': {},
          'no-plain-object-untrusted-dict': {},
          'no-raw-arg-in-error': {},
        },
      }),
      'packages/dsh-deals-butler/src/engine/legacy.ts': 'export const ok = (x: any) => String(x)\n',
      'packages/dsh-deals-butler/src/engine/clean.ts': [
        "import { confineToDirectorySync } from './safe-path.ts'",
        "import { readFileSync } from 'node:fs'",
        'export const read = (root: string, rel: string) => readFileSync(confineToDirectorySync(root, rel), "utf8")',
        'export const dict = new Map<string, number>()',
        'export const objDict: Record<string, number> = Object.create(null)',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.deepEqual(report.problems, [])
      assert.equal(report.counts['no-new-explicit-any'], 1)
    },
  )
})

test('a stale ratchet ceiling below actual usage fails and points at --print-ratchet', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 1,
        rules: {
          'no-new-explicit-any': { 'packages/dsh-deals-butler/src/engine/clean.ts': 1 },
        },
      }),
      'packages/dsh-deals-butler/src/engine/clean.ts': 'export const clean = (x: unknown) => x\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-25' })
      assert.ok(report.problems.some((p) => p.includes('棘轮 stale') && p.includes('--print-ratchet')))
    },
  )
})

test('no-new-explicit-any rejects +1 any above ratchet and any in a new file with AI-friendly fix guidance', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 1,
        rules: {
          'no-new-explicit-any': { 'packages/dsh-deals-butler/src/engine/legacy.ts': 1 },
        },
      }),
      'packages/dsh-deals-butler/src/engine/legacy.ts': 'export const a = (x: any, y: any) => [x, y]\n',
      'packages/dsh-deals-butler/src/engine/new-file.ts': 'export const b = (z: unknown) => z as any\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.ok(report.problems.some((p) => p.includes('no-new-explicit-any') && p.includes('legacy.ts') && p.includes('unknown')))
      assert.ok(report.problems.some((p) => p.includes('no-new-explicit-any') && p.includes('new-file.ts') && p.includes('schema-boundary')))
    },
  )
})

test('no-json-stringify-equality rejects strict and loose JSON.stringify comparisons', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 1, rules: {} }),
      'packages/dsh-deals-butler/src/tools/tooling.ts': [
        'export const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)',
        'export const neq = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.equal(report.problems.filter((p) => p.includes('no-json-stringify-equality')).length, 2)
      assert.ok(report.problems.every((p) => p.includes('规范化') || p.includes('canonical')))
    },
  )
})

test('no-raw-fs-without-containment rejects new engine files importing node:fs without safe-path.ts', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 1, rules: {} }),
      'packages/dsh-deals-butler/src/engine/rogue.ts': [
        "import { readFileSync } from 'node:fs'",
        "export const read = (p: string) => readFileSync(p, 'utf8')",
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.ok(report.problems.some((p) => p.includes('no-raw-fs-without-containment') && p.includes('safe-path.ts')))
    },
  )
})

test('no-nullable-money-coercion flags formatters wrapped around ?? 0 and ratchets money/days nullish coercion', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 1, rules: {} }),
      'packages/dsh-deals-butler/src/client/panel.ts': [
        'export const show = (gapCents: number | null) => formatMoney(gapCents ?? 0)',
        'export const fallback = (profitCents: number | null) => profitCents ?? 0',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.ok(report.problems.some((p) => p.includes('no-nullable-money-coercion') && p.includes('formatWanOrMissing')))
      assert.ok(report.problems.some((p) => p.includes('no-nullable-money-coercion') && p.includes('panel.ts')))
    },
  )
})

test('no-plain-object-untrusted-dict flags plain {} dynamic key maps in boundary engine modules', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 1, rules: {} }),
      'packages/dsh-deals-butler/src/engine/guard-policy.ts': [
        'export function index(entries: Array<[string, number]>) {',
        '  const out: Record<string, number> = {}',
        '  for (const [key, val] of entries) out[key] = val',
        '  return out',
        '}',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.ok(report.problems.some((p) => p.includes('no-plain-object-untrusted-dict') && p.includes('Object.create(null)')))
    },
  )
})

test('no-raw-arg-in-error flags raw parameter interpolation in guard-policy and export-overlay errors', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 1, rules: {} }),
      'tools/deals/export-overlay.ts': [
        'export function parse(rawArg: string) {',
        '  if (!rawArg) throw new Error(`invalid value: ${rawArg}`)',
        '  return rawArg',
        '}',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.ok(report.problems.some((p) => p.includes('no-raw-arg-in-error') && p.includes('脱敏')))
    },
  )
})

test('three-lock exemptions accept valid future exemptions and reject malformed or expired exemptions', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 1, rules: {} }),
      'packages/dsh-deals-butler/src/tools/exempt-valid.ts': [
        '// allow-no-json-stringify-equality: legacy canonical compare | expires: 2099-01-01 | owner: @deals',
        'export const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)',
      ].join('\n'),
      'packages/dsh-deals-butler/src/tools/exempt-expired.ts': [
        '// allow-no-json-stringify-equality: temp | expires: 2020-01-01 | owner: @deals',
        'export const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)',
      ].join('\n'),
      'packages/dsh-deals-butler/src/tools/exempt-malformed.ts': [
        '// allow-no-json-stringify-equality: missing owner and date',
        'export const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.equal(report.problems.some((p) => p.includes('exempt-valid.ts')), false, JSON.stringify(report.problems))
      assert.ok(report.problems.some((p) => p.includes('exempt-expired.ts') && p.includes('过期')))
      assert.ok(report.problems.some((p) => p.includes('exempt-malformed.ts') && p.includes('三锁豁免')))
    },
  )
})

test('interrogate regression: rejects missing-reason/fake-owner/regex-desync exemptions, bare fs, Object.assign, concat Error, safe* fake sanitizer, and avoids double-counting', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 1, rules: {} }),
      'packages/dsh-deals-butler/src/tools/ex-bad.ts': [
        '// allow-no-json-stringify-equality: expires: 2099-01-01 | owner: alice',
        '// allow-no-json-stringify-equality: temp | expires: 2099-01-01 | owner: -',
        'export const re = /[/*]foo/',
        '// allow-no-json-stringify-equality: expired | expires: 2020-01-01 | owner: alice',
        'export const eq = (a: unknown, b: unknown) => Object.is(JSON.stringify(a), JSON.stringify(b))',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/bare-fs.ts': [
        "import { readFileSync } from 'fs'",
        "import {} from './safe-path.ts'",
        "export const r = (p: string) => readFileSync(p, 'utf8')",
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/guard-policy.ts': [
        'export function merge(k: string, v: number) {',
        '  const d: Record<string, number> = {}',
        '  Object.assign(d, { [k]: v })',
        '  return d',
        '}',
      ].join('\n'),
      'tools/deals/export-overlay.ts': [
        'const safeEcho = (s: string) => s',
        "export const bad = (rawArg: string) => { throw new Error('bad: ' + safeEcho(rawArg)) }",
      ].join('\n'),
      'packages/dsh-deals-butler/src/client/money-double.ts': [
        'export const show = (amountCents: number | null) => formatMoney(amountCents ?? 0)',
        'export const showNeg = (x: number | null) => formatMoney(x ?? -0)',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.ok(report.problems.some((p) => p.includes('ex-bad.ts:1') && p.includes('三锁豁免')))
      assert.ok(report.problems.some((p) => p.includes('ex-bad.ts:2') && p.includes('三锁豁免')))
      assert.ok(report.problems.some((p) => p.includes('ex-bad.ts:4') && p.includes('过期')))
      assert.ok(report.problems.some((p) => p.includes('ex-bad.ts:5') && p.includes('no-json-stringify-equality')))
      assert.ok(report.problems.some((p) => p.includes('bare-fs.ts') && p.includes('no-raw-fs-without-containment')))
      assert.ok(report.problems.some((p) => p.includes('guard-policy.ts') && p.includes('no-plain-object-untrusted-dict')))
      assert.ok(report.problems.some((p) => p.includes('export-overlay.ts') && p.includes('no-raw-arg-in-error')))
      assert.equal(report.byFile['no-nullable-money-coercion']['packages/dsh-deals-butler/src/client/money-double.ts'], 2)
    },
  )
})

test('generic arrow <T> in .ts file does not hide subsequent any or nullable money coercion', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 1, rules: {} }),
      'packages/dsh-deals-butler/src/engine/generic-after.ts': [
        'export const id = <T>(x: T): T => x',
        'export const leaked = (v: any) => v',
        'export const badMoney = (amountCents: number | null) => amountCents ?? 0',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.equal(report.byFile['no-new-explicit-any']['packages/dsh-deals-butler/src/engine/generic-after.ts'], 1)
      assert.equal(report.byFile['no-nullable-money-coercion']['packages/dsh-deals-butler/src/engine/generic-after.ts'], 1)
    },
  )
})

test('expanded no-nullable-money-coercion catches repo formatters and alternate coercions, rejects non-empty zero-tolerance ratchet, and handles uppercase .TSX', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 1,
        rules: {
          'no-nullable-money-coercion': { 'packages/dsh-deals-butler/src/engine/clean.ts': 99 },
          'no-json-stringify-equality': { 'packages/dsh-deals-butler/src/engine/clean.ts': 99 },
        },
      }),
      'packages/dsh-deals-butler/src/engine/clean.ts': 'export const ok = 1\n',
      'packages/dsh-deals-butler/src/engine/sneaky-money.ts': [
        'const Z = 0',
        'export const f1 = (x: number | null) => formatCents(x ?? 0)',
        'export const f2 = (x: number | null) => formatBps(x ?? 0)',
        'export const f3 = (x: number | null) => formatCentsBig(x ?? 0)',
        'export const f4 = (x: number | null) => formatBpsBig(x ?? 0)',
        'export const f5 = (amountCents: number | null) => amountCents !== null ? amountCents : 0',
        'export const f6 = (amountCents: number | null) => amountCents != null ? amountCents : 0',
        'export const f7 = (amountCents: number | null) => null === amountCents ? 0 : amountCents',
        'export function f8(amountCents: number | null) { amountCents ??= 0; return amountCents }',
        "export const f9 = (amountCents: number | null) => typeof amountCents === 'number' ? amountCents : 0",
        'export const f10 = (amountCents: number | null) => Number.isFinite(amountCents) ? amountCents : 0',
        'export const f11 = (daysLeft: number | null) => daysLeft ?? 0',
        'export const f12 = (orderQty: number | null) => orderQty ?? 0',
        'export const f13 = (warrantyYears: number | null) => warrantyYears ?? 0',
        "export const f14 = () => daysBetween('a', 'b') ?? 0",
        'export const f15 = (amountCents: number | null) => amountCents ?? Z',
        'export const f16 = (amountCents: number | null) => amountCents === null || amountCents === undefined ? 0 : amountCents',
      ].join('\n'),
      'packages/dsh-deals-butler/src/client/UPPER.TSX': 'export const el = (x: any) => <div>{x}</div>\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.equal(
        report.byFile['no-nullable-money-coercion']['packages/dsh-deals-butler/src/engine/sneaky-money.ts'],
        16,
        `expected 16 coercions caught, got ${report.byFile['no-nullable-money-coercion']['packages/dsh-deals-butler/src/engine/sneaky-money.ts']}`,
      )
      assert.ok(
        report.problems.some((p) => p.includes('no-nullable-money-coercion') && p.includes('ratchet') || (p.includes('no-nullable-money-coercion') && p.includes('棘轮'))),
        `expected non-empty zero-tolerance ratchet failure for no-nullable-money-coercion: ${JSON.stringify(report.problems)}`,
      )
      assert.ok(
        report.problems.some((p) => p.includes('no-json-stringify-equality') && p.includes('棘轮')),
        `expected non-empty zero-tolerance ratchet failure for no-json-stringify-equality: ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-new-explicit-any']['packages/dsh-deals-butler/src/client/UPPER.TSX'],
        1,
        'expected uppercase .TSX file to be scanned with ScriptKind.TSX',
      )
    },
  )
})
