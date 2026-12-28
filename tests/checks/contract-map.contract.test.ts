import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyContractTestMap } from '../../checks/rules/contract-map.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const MAP = 'docs/verification/CONTRACT-TEST-MAP.md'

function makeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'deals-contract-map-'))
  for (const dir of ['docs', 'tests', 'probes', 'checks']) {
    cpSync(join(ROOT, dir), join(root, dir), { recursive: true })
  }
  return root
}

function withRoot(run: any) {
  const root = makeRoot()
  try {
    run(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('the contract-to-test map links every contract surface and existing machine evidence', () => {
  const result = verifyContractTestMap(ROOT)
  assert.deepEqual(result.problems, [])
  assert.ok(result.rows >= 12)
})

test('contract-map: a clause anchor must resolve to a real heading in the contract', () => {
  withRoot((root: any) => {
    const file = join(root, MAP)
    const text = readFileSync(file, 'utf8').replace('DATA-CONTRACT.md#目录与读取面', 'DATA-CONTRACT.md#不存在的标题')
    writeFileSync(file, text)
    const result = verifyContractTestMap(root)
    assert.ok(result.problems.some((problem: string) => problem.includes('找不到标题')))
  })
})

test('contract-map: a clause without evidence must say uncovered and why', () => {
  withRoot((root: any) => {
    const file = join(root, MAP)
    const text = readFileSync(file, 'utf8').replace(
      '\n## 边界输入台账',
      '\n| ZZ-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | fixture | — | — |\n\n## 边界输入台账',
    )
    writeFileSync(file, text)
    const result = verifyContractTestMap(root)
    assert.ok(result.problems.some((problem: string) => problem.includes('ZZ-01 需要 tests/probes/checks 断言链接')))
  })
})

test('contract-map: a changed contract without a fingerprint update is rejected', () => {
  withRoot((root: any) => {
    const contract = join(root, 'docs/design/DATA-CONTRACT.md')
    writeFileSync(contract, `${readFileSync(contract, 'utf8')}\n新增一条未同步的规则。\n`)
    const result = verifyContractTestMap(root)
    assert.ok(result.problems.some((problem: string) => problem.includes('合同指纹不匹配')))
  })
})

test('contract-map: every boundary ledger row needs a test or a command', () => {
  withRoot((root: any) => {
    const file = join(root, MAP)
    const text = readFileSync(file, 'utf8').replace(
      '\n## 尚未由 keyless 测试证明的表面',
      '\n| fixture 边界 | 输入 | 结果 | — |\n\n## 尚未由 keyless 测试证明的表面',
    )
    writeFileSync(file, text)
    const result = verifyContractTestMap(root)
    assert.ok(result.problems.some((problem: string) => problem.includes('边界台账「fixture 边界」需要 tests/probes/checks 断言链接')))
  })
})

test('contract-map: malformed clause rows are rejected instead of skipped', () => {
  withRoot((root: any) => {
    const file = join(root, MAP)
    const text = readFileSync(file, 'utf8').replace(
      '\n## 边界输入台账',
      '\n| dc-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | fixture | — | — |\n\n## 边界输入台账',
    )
    writeFileSync(file, text)
    const result = verifyContractTestMap(root)
    assert.ok(result.problems.some((problem: string) => problem.includes('无法解析的行')))
  })
})

test('contract-map: evidence links must point at files, not directories', () => {
  withRoot((root: any) => {
    const file = join(root, MAP)
    const text = readFileSync(file, 'utf8').replace(
      '[tooling.tooling.test.ts](../../tests/tools/tooling.tooling.test.ts)',
      '[tests](../../tests/engine/)',
    )
    writeFileSync(file, text)
    const result = verifyContractTestMap(root)
    assert.ok(result.problems.some((problem: string) => problem.includes('DC-01 的追踪目标不是文件')))
  })
})

test('contract-map: a heading inside a code fence is not a valid anchor', () => {
  withRoot((root: any) => {
    const contractFile = join(root, 'docs/design/DATA-CONTRACT.md')
    const contract = readFileSync(contractFile, 'utf8')
      + '\n```\n## 围栏里的假标题\n```\n'
    writeFileSync(contractFile, contract)
    const hash = createHash('sha256').update(contract, 'utf8').digest('hex')
    const file = join(root, MAP)
    let text = readFileSync(file, 'utf8')
      .replace('DATA-CONTRACT.md#目录与读取面', 'DATA-CONTRACT.md#围栏里的假标题')
      .replace(/"docs\/design\/DATA-CONTRACT.md": "[a-f0-9]+"/, `"docs/design/DATA-CONTRACT.md": "${hash}"`)
    writeFileSync(file, text)
    const result = verifyContractTestMap(root)
    assert.ok(result.problems.some((problem: string) => problem.includes('找不到标题')))
  })
})

test('contract-map: a command whose pnpm script does not exist is rejected', () => {
  withRoot((root: any) => {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }))
    const file = join(root, MAP)
    const text = readFileSync(file, 'utf8').replace(
      '[tooling.tooling.test.ts](../../tests/tools/tooling.tooling.test.ts)、[host-route.host.test.ts](../../tests/host/host-route.host.test.ts) | — |',
      'pnpm no-such-script-xyz | — |',
    )
    writeFileSync(file, text)
    const result = verifyContractTestMap(root)
    assert.ok(result.problems.some((problem: string) => problem.includes('不存在的 pnpm script')))
  })
})

test('contract-map: existing pnpm scripts and node --test targets are accepted as commands', () => {
  withRoot((root: any) => {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }))
    const file = join(root, MAP)
    const original = readFileSync(file, 'utf8')
    const evidence = '[tooling.tooling.test.ts](../../tests/tools/tooling.tooling.test.ts)、[host-route.host.test.ts](../../tests/host/host-route.host.test.ts) | — |'
    for (const command of ['pnpm test', 'node --test tests/checks/contract-map.contract.test.ts']) {
      writeFileSync(file, original.replace(evidence, `${command} | — |`))
      assert.deepEqual(verifyContractTestMap(root).problems, [], command)
    }
  })
})

test('BUG-308: contract-map checks chained commands, pnpm exec/dlx, node --test globs, and punctuation-only uncovered reasons', () => {
  withRoot((root: any) => {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }))
    const file = join(root, MAP)
    const original = readFileSync(file, 'utf8')
    const evidence = '[tooling.tooling.test.ts](../../tests/tools/tooling.tooling.test.ts)、[host-route.host.test.ts](../../tests/host/host-route.host.test.ts) | — |'

    writeFileSync(file, original.replace(evidence, 'pnpm test && pnpm no-such-script-xyz | — |'))
    assert.ok(verifyContractTestMap(root).problems.some((p: string) => p.includes('no-such-script-xyz')), '&& chained fake pnpm script')

    writeFileSync(file, original.replace(evidence, 'pnpm test ; pnpm no-such-script-semicolon | — |'))
    assert.ok(verifyContractTestMap(root).problems.some((p: string) => p.includes('no-such-script-semicolon')), '; chained fake pnpm script')

    writeFileSync(file, original.replace(evidence, 'pnpm exec no-such-cmd-xyz | — |'))
    assert.ok(verifyContractTestMap(root).problems.some((p: string) => p.includes('no-such-cmd-xyz')), 'pnpm exec unknown bin')

    writeFileSync(file, original.replace(evidence, 'pnpm dlx some-remote-pkg | — |'))
    assert.ok(verifyContractTestMap(root).problems.some((p: string) => p.includes('dlx')), 'pnpm dlx rejected')

    writeFileSync(file, original.replace(evidence, 'node --test tests/does-not-exist-*.test.ts | — |'))
    assert.ok(verifyContractTestMap(root).problems.some((p: string) => p.includes('does-not-exist-*.test.ts')), 'zero-match node --test glob')

    writeFileSync(file, original.replace(evidence, 'node --test tests/checks/*.test.ts | — |'))
    assert.deepEqual(verifyContractTestMap(root).problems, [], 'matching node --test glob passes')

    writeFileSync(file, original.replace(evidence, '未覆盖 | -- |'))
    assert.ok(verifyContractTestMap(root).problems.some((p: string) => p.includes('DC-01 需要 tests/probes/checks 断言链接')), 'placeholder -- rejected')
  })
})
