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

const rLock = (max: number, expires = '2099-01-01', owner = '@deals-owner', reason = 'legacy baseline') => ({ max, reason, expires, owner })

test('verifyCodeInvariants passes on clean files with no ratchet file and rejects reintroduced explicit-any ratchet entries', () => {
  withTempRepo(
    {
      'packages/dsh-deals-butler/src/engine/clean.ts': [
        "import { confineToDirectorySync } from './safe-path.ts'",
        "import { readFileSync } from 'node:fs'",
        'export const read = (root: string, rel: string) => readFileSync(confineToDirectorySync(root, rel), "utf8")',
        'export const dict = new Map<string, number>()',
        'export const objDict: Record<string, number> = Object.create(null)',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-28' })
      assert.deepEqual(report.problems, [])
      assert.equal(report.counts['no-new-explicit-any'], 0)
    },
  )

  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 2,
        rules: {
          'no-new-explicit-any': { 'packages/dsh-deals-butler/src/engine/legacy.ts': rLock(1) },
        },
      }),
      'packages/dsh-deals-butler/src/engine/legacy.ts': 'export const ok = (x: unknown) => String(x)\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-28' })
      assert.ok(
        report.problems.some((p) => p.includes('零容忍') && p.includes('no-new-explicit-any') && p.includes('棘轮')),
        `expected zero-tolerance ratchet rejection: ${JSON.stringify(report.problems)}`,
      )
    },
  )
})

test('no-new-explicit-any is zero-tolerance and rejects explicit any in any scanned file with AI-friendly fix guidance', () => {
  withTempRepo(
    {
      'packages/dsh-deals-butler/src/engine/legacy.ts': 'export const a = (x: any, y: any) => [x, y]\n',
      'packages/dsh-deals-butler/src/engine/new-file.ts': 'export const b = (z: unknown) => z as any\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-28' })
      assert.ok(report.problems.some((p) => p.includes('no-new-explicit-any') && p.includes('legacy.ts') && p.includes('unknown')))
      assert.ok(report.problems.some((p) => p.includes('no-new-explicit-any') && p.includes('new-file.ts') && p.includes('schema-boundary')))
      assert.equal(report.counts['no-new-explicit-any'], 3)
    },
  )
})

test('no-json-stringify-equality rejects strict and loose JSON.stringify comparisons', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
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
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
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
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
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
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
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
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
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

test('zero-tolerance rules reject inline allow exemptions even with valid future date and owner', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
      'packages/dsh-deals-butler/src/tools/exempt-zt-json.ts': [
        '// allow-no-json-stringify-equality: legacy canonical compare | expires: 2027-01-31 | owner: @deals',
        'export const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/exempt-zt-fs.ts': [
        "import { readFileSync } from 'node:fs'",
        '// allow-no-raw-fs-without-containment: temp bypass | expires: 2027-01-31 | owner: @deals',
        "export const r = (p: string) => readFileSync(p, 'utf8')",
      ].join('\n'),
      'probes/browser/exempt-zt-wait.ts': [
        'const waitForEl = async () => true',
        '// allow-no-discarded-wait-for-selector: temp | expires: 2027-01-31 | owner: @deals',
        'export async function run() { await waitForEl().catch(() => false) }',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/alias-fs.ts': [
        "import * as fs from 'node:fs'",
        "import { readFileSync } from 'node:fs'",
        "import { confineToDirectorySync } from './safe-path.ts'",
        'export const safeCheck = (d: string, r: string) => confineToDirectorySync(d, r)',
        'export function viaAlias(p: string) { const r = readFileSync; return r(p, "utf8") }',
        'export function viaDestruct(p: string) { const { readFileSync: rf } = fs; return rf(p, "utf8") }',
        'export function viaMemberAlias(p: string) { const rf = fs.promises.readFile; return rf(p, "utf8") }',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/prop-div.ts': [
        'export const badDiv = (row: { amountCents: number; totalDays: number }) => row.amountCents / row.totalDays',
        'export const okBigDiv = (row: { amountCents: bigint; totalDays: bigint }) => row.amountCents / row.totalDays',
      ].join('\n'),
      'packages/dsh-deals-butler/src/tools/exempt-malformed.ts': [
        '// allow-no-json-stringify-equality: missing owner and date',
        'export const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-23' })
      assert.ok(report.problems.some((p) => p.includes('exempt-zt-json.ts') && p.includes('零容忍规则禁止使用内联 allow 豁免')))
      assert.ok(report.problems.some((p) => p.includes('exempt-zt-json.ts') && p.includes('no-json-stringify-equality') && !p.includes('豁免')))
      assert.ok(report.problems.some((p) => p.includes('exempt-zt-fs.ts') && p.includes('零容忍规则禁止使用内联 allow 豁免')))
      assert.ok(report.problems.some((p) => p.includes('exempt-zt-wait.ts') && p.includes('零容忍规则禁止使用内联 allow 豁免')))
      assert.ok(report.problems.some((p) => p.includes('exempt-malformed.ts') && p.includes('no-json-stringify-equality')))
      assert.equal(report.byFile['no-raw-fs-without-containment']['packages/dsh-deals-butler/src/engine/alias-fs.ts'], 3, JSON.stringify(report.problems))
      assert.equal(report.byFile['no-float-money-math']['packages/dsh-deals-butler/src/engine/prop-div.ts'], 1, JSON.stringify(report.problems))
    },
  )
})

test('interrogate regression: rejects missing-reason/fake-owner/regex-desync exemptions, bare fs, Object.assign, concat Error, safe* fake sanitizer, and avoids double-counting', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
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
      assert.ok(report.problems.some((p) => p.includes('ex-bad.ts:1') && p.includes('零容忍规则禁止使用内联 allow 豁免')))
      assert.ok(report.problems.some((p) => p.includes('ex-bad.ts:2') && p.includes('零容忍规则禁止使用内联 allow 豁免')))
      assert.ok(report.problems.some((p) => p.includes('ex-bad.ts:4') && p.includes('零容忍规则禁止使用内联 allow 豁免')))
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
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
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
        schema: 2,
        rules: {
          'no-nullable-money-coercion': { 'packages/dsh-deals-butler/src/engine/clean.ts': rLock(99) },
          'no-json-stringify-equality': { 'packages/dsh-deals-butler/src/engine/clean.ts': rLock(99) },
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

const lock = (max: number, expires = '2099-01-01') => ({ max, reason: 'legacy baseline', expires, owner: '@deals-owner' })

test('zero-tolerance explicit-any ratchet rejection, per-function fs containment, 5 new zero-tolerance rules, and hardened nullable money coercion', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 2,
        rules: {
          'no-new-explicit-any': {
            'packages/dsh-deals-butler/src/client/expired.ts': lock(1, '2020-01-01'),
            'packages/dsh-deals-butler/src/client/zero-stale.ts': lock(0, '2099-01-01'),
          },
        },
      }),
      'packages/dsh-deals-butler/src/client/expired.ts': 'export const a = (x: any) => x\n',
      'packages/dsh-deals-butler/src/client/zero-stale.ts': 'export const b = 1\n',
      'packages/dsh-deals-companion-template/src/bad.ts': 'export const c = (x: unknown) => x as unknown as string\n',
      'packages/dsh-deals-butler/src/engine/rogue-fn.ts': [
        "import { readFileSync } from 'node:fs'",
        "import { confineToDirectorySync } from './safe-path.ts'",
        "export const good = (r: string, p: string) => readFileSync(confineToDirectorySync(r, p), 'utf8')",
        "export const bad = (p: string) => readFileSync(p, 'utf8')",
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/float-money.ts': [
        'export const tax = (amountCents: number) => amountCents * 0.13',
        'export const parsed = (priceText: string) => parseFloat(priceText)',
        'export const ok = (count: number) => count * 0.5',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/money-if.ts': [
        'export function fix1(cashCents: number | null) { if (cashCents == null) cashCents = 0; return cashCents }',
        'export function fix2(feeCents: number | null) { if (!Number.isFinite(feeCents)) feeCents = 0; return feeCents }',
        'export const fix3 = (costCents: number | null) => Number(costCents ?? 0)',
        'export const fix4 = (revenueCents: number | null) => Math.max(0, revenueCents ?? 0)',
        'export const fix5 = (balanceCents: number | null) => +(balanceCents ?? 0)',
        'export const okCount = (retryCount: number | null) => retryCount ?? 0',
      ].join('\n'),
      'packages/dsh-deals-butler/src/client/esc.ts': [
        "window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close() })",
      ].join('\n'),
      'packages/dsh-deals-butler/src/host/silent.ts': [
        'export function f() { try { return 1 } catch { /* ignore */ } }',
      ].join('\n'),
      'packages/dsh-deals-butler/src/tools/suppress.ts': [
        '// @ts-ignore legacy',
        'export const x = 1',
        "export const msg = '// @ts-expect-error in string literal must pass'",
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-26' })
      assert.ok(report.problems.some((p) => p.includes('零容忍') && p.includes('no-new-explicit-any') && p.includes('棘轮')), `zero-tolerance ratchet rejection: ${JSON.stringify(report.problems)}`)
      assert.ok(report.problems.some((p) => p.includes('expired.ts') && p.includes('no-new-explicit-any')), `expired explicit any rejected: ${JSON.stringify(report.problems)}`)
      assert.ok(report.problems.some((p) => p.includes('no-double-cast-unknown') && p.includes('companion-template')), `double cast in companion: ${JSON.stringify(report.problems)}`)
      assert.equal(report.byFile['no-raw-fs-without-containment']['packages/dsh-deals-butler/src/engine/rogue-fn.ts'], 1, `per-function fs: ${JSON.stringify(report.byFile['no-raw-fs-without-containment'])}`)
      assert.equal(report.byFile['no-float-money-math']['packages/dsh-deals-butler/src/engine/float-money.ts'], 2, `float money math: ${JSON.stringify(report.byFile['no-float-money-math'])}`)
      assert.equal(report.byFile['no-nullable-money-coercion']['packages/dsh-deals-butler/src/engine/money-if.ts'], 5, `expanded money coercions: ${JSON.stringify(report.byFile['no-nullable-money-coercion'])}`)
      assert.ok(report.problems.some((p) => p.includes('no-raw-escape-keydown') && p.includes('dialog-focus-trap')), `raw escape keydown: ${JSON.stringify(report.problems)}`)
      assert.ok(report.problems.some((p) => p.includes('no-silent-catch-in-host-tools') && p.includes('silent.ts')), `silent catch: ${JSON.stringify(report.problems)}`)
      assert.equal(report.byFile['no-ts-suppression']['packages/dsh-deals-butler/src/tools/suppress.ts'], 1, `ts suppression comment only: ${JSON.stringify(report.byFile['no-ts-suppression'])}`)
    },
  )
})

test('Precision polish: blocks spoofed ConfinedPath, inner-to-outer fs exemption, named Escape, float var, empty .catch, and probes/ invariants', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 2,
        rules: {},
      }),
      'packages/dsh-deals-butler/src/engine/safe-path.ts': [
        'declare const CONFINED_PATH_BRAND: unique symbol',
        'export type ConfinedPath = string & { readonly [CONFINED_PATH_BRAND]: true }',
        'export function isPathInside(_r: string, _t: string) { return true }',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/spoof-fs.ts': [
        "import { readFileSync } from 'node:fs'",
        "import { isPathInside } from './safe-path.ts'",
        'type ConfinedPath = string',
        "export function spoof(p: ConfinedPath) { return readFileSync(p, 'utf8') }",
        'export function outerUnsafe(p: string) {',
        '  const helper = () => isPathInside(p, p)',
        '  void helper',
        "  return readFileSync(p, 'utf8')",
        '}',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/real-confined.ts': [
        "import { readFileSync } from 'node:fs'",
        "import type { ConfinedPath as SafePath } from './safe-path.ts'",
        "import { isPathInside } from './safe-path.ts'",
        'void isPathInside',
        "export function trusted(p: SafePath) { return readFileSync(p, 'utf8') }",
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/float-var.ts': [
        'const TAX_RATE = 0.13',
        'export const calc = (amountCents: number) => amountCents * TAX_RATE',
      ].join('\n'),
      'packages/dsh-deals-butler/src/client/named-esc.ts': [
        "const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') void 0 }",
        'export const f = onKey',
        "export function sw(k: string) { switch (k) { case 'Escape': return 1; default: return 0 } }",
      ].join('\n'),
      'packages/dsh-deals-butler/src/tools/empty-dot-catch.ts': [
        'export const run = (p: Promise<void>) => p.catch(() => {})',
      ].join('\n'),
      'probes/dsh/bad-probe.ts': [
        'export const x = (v: any) => JSON.stringify(v) === JSON.stringify(v)',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-26' })
      assert.equal(
        report.byFile['no-raw-fs-without-containment']['packages/dsh-deals-butler/src/engine/spoof-fs.ts'],
        2,
        `expected both spoofed ConfinedPath and inner-to-outer escape flagged: ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-raw-fs-without-containment']['packages/dsh-deals-butler/src/engine/real-confined.ts'] ?? 0,
        0,
        `real imported ConfinedPath alias must pass: ${JSON.stringify(report.problems)}`,
      )
      assert.equal(report.byFile['no-float-money-math']['packages/dsh-deals-butler/src/engine/float-var.ts'], 1)
      assert.equal(report.byFile['no-raw-escape-keydown']['packages/dsh-deals-butler/src/client/named-esc.ts'], 2)
      assert.equal(report.byFile['no-silent-catch-in-host-tools']['packages/dsh-deals-butler/src/tools/empty-dot-catch.ts'], 1)
      assert.equal(report.byFile['no-new-explicit-any']['probes/dsh/bad-probe.ts'], 1)
      assert.equal(report.byFile['no-json-stringify-equality']['probes/dsh/bad-probe.ts'], 1)
    },
  )
})

test('S2: no-discarded-wait-for-selector is a true ZERO_TOLERANCE rule (omitted from --print-ratchet, rejects ratchet quota, single error)', async () => {
  const { execFileSync } = await import('node:child_process')
  const printedRaw = execFileSync(process.execPath, ['checks/rules/code-invariants.ts', '--print-ratchet'], { encoding: 'utf8' })
  const printed = JSON.parse(printedRaw) as { rules: Record<string, unknown> }
  assert.equal(
    Object.hasOwn(printed.rules, 'no-discarded-wait-for-selector'),
    false,
    `--print-ratchet must not emit empty zero-tolerance bucket for no-discarded-wait-for-selector`,
  )

  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 2,
        rules: {
          'no-discarded-wait-for-selector': { 'probes/e2e/bad.ts': rLock(1) },
        },
      }),
      'probes/e2e/bad.ts': 'export async function f(p: { waitForSelector: (s: string) => Promise<unknown> }) { await p.waitForSelector("x").catch(() => false) }\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-27' })
      assert.ok(
        report.problems.some((p) => p.includes('零容忍') && p.includes('no-discarded-wait-for-selector') && p.includes('棘轮')),
        `ratchet quota for no-discarded-wait-for-selector must be rejected: ${JSON.stringify(report.problems)}`,
      )
      const violationProblems = report.problems.filter((p) => p.includes('probes/e2e/bad.ts') && p.includes('no-discarded-wait-for-selector'))
      assert.equal(violationProblems.length, 1, `expected single zero-tolerance error without double-report, got: ${JSON.stringify(report.problems)}`)
    },
  )
})

test('no-jsdoc-type-tags is a true ZERO_TOLERANCE rule blocking .ts JSDoc shadow type annotations only', async () => {
  const { execFileSync } = await import('node:child_process')
  const printedRaw = execFileSync(process.execPath, ['checks/rules/code-invariants.ts', '--print-ratchet'], { encoding: 'utf8' })
  const printed = JSON.parse(printedRaw) as { rules: Record<string, unknown> }
  assert.equal(
    Object.hasOwn(printed.rules, 'no-jsdoc-type-tags'),
    false,
    '--print-ratchet must not emit empty zero-tolerance bucket for no-jsdoc-type-tags',
  )

  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
      'packages/dsh-deals-butler/src/engine/bad-jsdoc.ts': [
        '/**',
        ' * @param {string} x',
        ' * @returns {number}',
        ' */',
        'export const f = (x: string): number => x.length',
        '/** @return {boolean} */',
        'export const g = (): boolean => true',
        '/** @type {string} */',
        'export const h = "ok"',
        '/** @typedef {object} Foo */',
        'export type Foo = Record<string, never>',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/good-comments.ts': [
        '/** Explains invariant without shadow types (BUG-255). */',
        'export const ok = (x: string): string => x',
        '// mentions @param {string} as documentation text',
        "export const s = '/** @param {string} x */'",
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-27' })
      assert.equal(
        report.byFile['no-jsdoc-type-tags']['packages/dsh-deals-butler/src/engine/bad-jsdoc.ts'],
        5,
        `expected 5 JSDoc type tag findings: ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-jsdoc-type-tags']['packages/dsh-deals-butler/src/engine/good-comments.ts'] ?? 0,
        0,
        `good comments and string literals must not trigger: ${JSON.stringify(report.problems)}`,
      )
      const violationProblems = report.problems.filter((p) => p.includes('bad-jsdoc.ts') && p.includes('no-jsdoc-type-tags'))
      assert.equal(violationProblems.length, 5, `expected single zero-tolerance error per violation without double-report, got: ${JSON.stringify(report.problems)}`)
    },
  )

  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 2,
        rules: {
          'no-jsdoc-type-tags': { 'packages/dsh-deals-butler/src/engine/bad.ts': rLock(1) },
        },
      }),
      'packages/dsh-deals-butler/src/engine/bad.ts': '/** @param {string} x */\nexport const f = (x: string) => x\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-27' })
      assert.ok(
        report.problems.some((p) => p.includes('零容忍') && p.includes('no-jsdoc-type-tags') && p.includes('棘轮')),
        `ratchet quota for no-jsdoc-type-tags must be rejected: ${JSON.stringify(report.problems)}`,
      )
      const violationProblems = report.problems.filter((p) => p.includes('bad.ts') && p.includes('no-jsdoc-type-tags'))
      assert.equal(violationProblems.length, 1, `expected single zero-tolerance error without double-report, got: ${JSON.stringify(report.problems)}`)
    },
  )
})

test('no-dangling-bug-ref is a true ZERO_TOLERANCE rule scoped to packages/*/src, tools, and probes comments', async () => {
  const { execFileSync } = await import('node:child_process')
  const printedRaw = execFileSync(process.execPath, ['checks/rules/code-invariants.ts', '--print-ratchet'], { encoding: 'utf8' })
  const printed = JSON.parse(printedRaw) as { rules: Record<string, unknown> }
  assert.equal(
    Object.hasOwn(printed.rules, 'no-dangling-bug-ref'),
    false,
    '--print-ratchet must not emit empty zero-tolerance bucket for no-dangling-bug-ref',
  )

  withTempRepo(
    {
      '_backlog/bugs/BUG-543-active-fixture.md': 'fixture\n',
      '_backlog/_archived/fixed_bugs/BUG-255-archived-fixture.md': 'fixture\n',
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
      'packages/dsh-deals-butler/src/engine/bug-refs.ts': [
        '// BUG-255',
        '// BUG-543',
        '// BUG-9999',
        '/* BUG-8888 */',
        "export const lit = 'BUG-7777'",
      ].join('\n'),
      'checks/gate-negative.ts': '// BUG-999 synthetic negative test\nexport const n = 1\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-27' })
      assert.equal(
        report.byFile['no-dangling-bug-ref']['packages/dsh-deals-butler/src/engine/bug-refs.ts'],
        2,
        `expected 2 dangling BUG-NNN findings: ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-dangling-bug-ref']['checks/gate-negative.ts'] ?? 0,
        0,
        `checks/ must be excluded from no-dangling-bug-ref: ${JSON.stringify(report.problems)}`,
      )
      assert.ok(
        !report.problems.some((p) => p.includes('BUG-7777')),
        `string literal BUG-7777 must not be flagged: ${JSON.stringify(report.problems)}`,
      )
      const violationProblems = report.problems.filter((p) => p.includes('bug-refs.ts') && p.includes('no-dangling-bug-ref'))
      assert.equal(violationProblems.length, 2, `expected single zero-tolerance error per violation without double-report, got: ${JSON.stringify(report.problems)}`)
    },
  )

  withTempRepo(
    {
      '_backlog/bugs/BUG-543-active-fixture.md': 'fixture\n',
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({
        schema: 2,
        rules: {
          'no-dangling-bug-ref': { 'packages/dsh-deals-butler/src/engine/bad-ref.ts': rLock(1) },
        },
      }),
      'packages/dsh-deals-butler/src/engine/bad-ref.ts': '// BUG-9999 dangling\nexport const bad = 1\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-27' })
      assert.ok(
        report.problems.some((p) => p.includes('零容忍') && p.includes('no-dangling-bug-ref') && p.includes('棘轮')),
        `ratchet quota for no-dangling-bug-ref must be rejected: ${JSON.stringify(report.problems)}`,
      )
      const violationProblems = report.problems.filter((p) => p.includes('bad-ref.ts') && p.includes('no-dangling-bug-ref'))
      assert.equal(violationProblems.length, 1, `expected single zero-tolerance error without double-report, got: ${JSON.stringify(report.problems)}`)
    },
  )
})

test('Wave 1 security hardening: blocks fs.promises/fsp aliases, same-function containment laundering, as never/chained casts, number money division, password/cookie/response leaks, and engine/client empty catch', () => {
  withTempRepo(
    {
      'checks/rules/code-invariants-ratchet.json': JSON.stringify({ schema: 2, rules: {} }),
      'packages/dsh-deals-butler/src/engine/safe-path.ts': [
        'declare const CONFINED_PATH_BRAND: unique symbol',
        'export type ConfinedPath = string & { readonly [CONFINED_PATH_BRAND]: true }',
        'export async function confineToDirectory(_r: string, p: string): Promise<ConfinedPath> { return p as ConfinedPath }',
        'export async function realpathIfExists(p: string): Promise<string | null> { return p }',
        'export async function confineRootDir(p: string): Promise<ConfinedPath> { return p as ConfinedPath }',
        'export function isPathInside(_r: string, _t: string) { return true }',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/fs-bypasses.ts': [
        "import fs, { promises as fsp } from 'node:fs'",
        "import { readFile } from 'node:fs/promises'",
        "import { confineRootDir, confineToDirectory, realpathIfExists } from './safe-path.ts'",
        'export async function viaFsp(p: string) {',
        "  return fsp.readFile(p, 'utf8')",
        '}',
        'export async function viaFsPromises(p: string) {',
        "  return fs.promises.readFile(p, 'utf8')",
        '}',
        'export async function laundered(base: string, userPath: string) {',
        "  await confineToDirectory(base, 'ok.json')",
        "  return readFile(userPath, 'utf8')",
        '}',
        'export async function viaRealpathIfExists(userPath: string) {',
        '  const p = await realpathIfExists(userPath)',
        "  return p ? readFile(p, 'utf8') : ''",
        '}',
        'export async function viaConfineRootDir(userPath: string) {',
        '  const p = await confineRootDir(userPath)',
        "  return readFile(p, 'utf8')",
        '}',
        'export async function safeRead(base: string, rel: string) {',
        '  const safe = await confineToDirectory(base, rel)',
        "  return readFile(safe, 'utf8')",
        '}',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/casts.ts': [
        'export const badNever = (x: number): string => x as never',
        'export const badChain = (x: number): string => x as object as string',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/money-div.ts': [
        'export const badMargin = (profitCents: number, revenueCents: number): number => profitCents / revenueCents',
        'export const badRound = (amountCents: number): number => Math.round(amountCents / 100)',
        'export const okBig = (profitCents: bigint, revenueCents: bigint): bigint => profitCents / revenueCents',
        'export const okBigLit = (amountBig: bigint): bigint => amountBig / 100n',
      ].join('\n'),
      'packages/dsh-deals-butler/src/host/err-leaks.ts': [
        'const jsonResponse = (payload: unknown, _status = 200) => payload',
        'const sendNodeJson = (_res: unknown, payload: unknown) => payload',
        'const redactErrorText = (s: string) => s',
        'export function badErrs(password: string, cookie: string, authorization: string, rawToken: string, rawSecret: string) {',
        '  if (!password) throw new Error(`bad: ${password}`)',
        '  if (!cookie) throw new Error(`bad: ${cookie}`)',
        '  if (!authorization) throw new Error(`bad: ${authorization}`)',
        '  if (!rawToken) return jsonResponse({ ok: false, message: `bad: ${rawToken}` }, 400)',
        '  return sendNodeJson(null, { message: rawSecret })',
        '}',
        'export function goodErr(password: string, rawToken: string) {',
        '  if (!password) throw new Error(redactErrorText(`bad: ${password}`))',
        '  return jsonResponse({ ok: false, message: redactErrorText(rawToken) }, 400)',
        '}',
      ].join('\n'),
      'packages/dsh-deals-butler/src/engine/empty-catch.ts': 'export function f() { try { return 1 } catch {} }\n',
      'packages/dsh-deals-butler/src/client/empty-catch.ts': 'export function g() { try { return 1 } catch {} }\n',
    },
    (root) => {
      const report = verifyCodeInvariants(root, { today: '2026-12-27' })
      assert.equal(
        report.byFile['no-raw-fs-without-containment']['packages/dsh-deals-butler/src/engine/fs-bypasses.ts'],
        5,
        `expected fsp.readFile, fs.promises.readFile, laundered readFile, realpathIfExists, and confineRootDir flagged (not safeRead): ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-double-cast-unknown']['packages/dsh-deals-butler/src/engine/casts.ts'],
        2,
        `expected as never and chained as flagged: ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-float-money-math']['packages/dsh-deals-butler/src/engine/money-div.ts'],
        2,
        `expected 2 float money divisions flagged (not BigInt divisions): ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-raw-arg-in-error']['packages/dsh-deals-butler/src/host/err-leaks.ts'],
        5,
        `expected password/cookie/authorization/jsonResponse/sendNodeJson leaks flagged (not redacted): ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-silent-catch-in-host-tools']['packages/dsh-deals-butler/src/engine/empty-catch.ts'],
        1,
        `expected engine empty catch flagged: ${JSON.stringify(report.problems)}`,
      )
      assert.equal(
        report.byFile['no-silent-catch-in-host-tools']['packages/dsh-deals-butler/src/client/empty-catch.ts'],
        1,
        `expected client empty catch flagged: ${JSON.stringify(report.problems)}`,
      )
    },
  )
})



test('no-discarded-wait-for-selector also blocks standalone waitFor/waitForDom/withDeadline catches', () => {
  withTempRepo(
    {
      'probes/e2e/bad-waits.ts': [
        "import { waitForDom, waitFor, withDeadline } from './shared/wait-for.ts'",
        'export async function f() {',
        '  await waitForDom(() => true, "x").catch(() => {})',
        '  await waitFor(() => true).catch(() => false)',
        '  await withDeadline(Promise.resolve(1), 10, "x").catch(() => null)',
        '  await waitFor(() => true).catch((err) => { throw err })',
        '  const kept = await waitForDom(() => true, "x").catch(() => false)',
        '  return kept',
        '}',
      ].join('\n'),
    },
    (root) => {
      const report = verifyCodeInvariants(root)
      const hits = report.problems.filter((p) => p.includes('no-discarded-wait-for-selector') && p.includes('bad-waits.ts'))
      assert.equal(hits.length, 4, JSON.stringify(report.problems))
    },
  )
})
