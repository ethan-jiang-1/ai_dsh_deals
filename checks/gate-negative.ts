#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const scratch = mkdtempSync(join(tmpdir(), 'deals-gate-negative-'))
const copy = join(scratch, 'repo')

function copyFilter(source: any) {
  const rel = relative(repoRoot, source)
  if (rel === '') return true
  const normalized = rel.split(sep).join('/')
  if (/(^|\/)\.git(\/|$)/.test(normalized)) return false
  if (/(^|\/)(node_modules|\.pnpm-store|\.harness|coverage|\.nyc_output|\.cache|\.vite|dist)(\/|$)/.test(normalized)) return false
  if (normalized === 'runtime' || normalized === 'runtime/README.md') return true
  if (normalized.startsWith('runtime/')) return false
  if (normalized === '.DS_Store' || /\.(?:log|tsbuildinfo|cpuprofile|heapprofile|tgz|pem|key)$/.test(normalized)) return false
  if (/(^|\/)\.env(\.|$)/.test(normalized)) return false
  return true
}

function run(args: any) {
  return spawnSync(process.execPath, args, { cwd: copy, encoding: 'utf8' })
}

function runGate(args: any) {
  const result = run(args)
  if (result.status !== 0) {
    throw new Error(`baseline failed: node ${args.join(' ')}\n${result.stderr ?? ''}`)
  }
}

function expectFailure(label: any, file: any, mutate: any, args: any, expected: any) {
  const target = join(copy, file)
  const original = readFileSync(target, 'utf8')
  let result
  try {
    const changed = mutate(original)
    if (changed === original) throw new Error(`${label}: mutation did not change ${file}`)
    writeFileSync(target, changed)
    result = run(args)
  } finally {
    writeFileSync(target, original)
  }
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  if (result.status === 0) throw new Error(`${label}: gate still passed`)
  if (!output.includes(expected)) {
    throw new Error(`${label}: gate failed without the expected message "${expected}"\n${output}`)
  }
  console.log(`ok - ${label}`)
}

try {
  cpSync(repoRoot, copy, { recursive: true, filter: copyFilter })
  if (!existsSync(join(repoRoot, 'node_modules'))) {
    throw new Error('缺少 node_modules；先运行 pnpm install')
  }
  symlinkSync(join(repoRoot, 'node_modules'), join(copy, 'node_modules'), 'dir')

  runGate(['checks/verify.ts'])
  runGate(['checks/backlog.ts', 'verify'])

  expectFailure(
    'ROADMAP 待落地计数与活跃卡不一致',
    'docs/product/ROADMAP.md',
    (text: any) => text.replace(/卡为 (\d+) 张/, (_: any, count: any) => `卡为 ${Number(count) + 1} 张`),
    ['checks/verify.ts'],
    '当前阶段写待落地卡',
  )
  expectFailure(
    '根 AGENTS.md 超过行数上限',
    'AGENTS.md',
    (text: any) => `${text}${'补充行\n'.repeat(20)}`,
    ['checks/verify.ts'],
    'AGENTS.md 有',
  )
  expectFailure(
    '根 AGENTS.md 没有路由到开发宪章',
    'AGENTS.md',
    (text: any) => text.replaceAll('[开发宪章](CHARTER.md)', '').replaceAll('CHARTER.md', ''),
    ['checks/verify.ts'],
    'AGENTS.md 没有路由到 CHARTER.md',
  )
  expectFailure(
    'bundle 源码引入未声明的外部模块',
    'packages/dsh-deals-butler/src/engine/risks.ts',
    (text: any) => `${text}\nimport 'left-pad'\n`,
    ['checks/verify.ts'],
    '未声明的外部模块',
  )
  expectFailure(
    'preset 启用 agent-instructions',
    'packages/dsh-deals-butler/presets/deals.patch.yml',
    (text: any) => text.replace(
      '          - id: deals-tools\n',
      "          - id: agent-instructions\n            name: '@deepseek-ai/dsh-agent-instructions'\n          - id: deals-tools\n",
    ),
    ['checks/verify.ts'],
    'preset-deals 不得启用 agent-instructions',
  )
  const legacySource = join(copy, 'checks', 'legacy-source.js')
  writeFileSync(legacySource, 'export const legacy = true\n')
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('legacy JavaScript source: gate still passed')
    if (!output.includes('项目只接受 TypeScript 源文件')) {
      throw new Error(`legacy JavaScript source: gate failed without the expected message\n${output}`)
    }
    console.log('ok - 仓库只接受 TypeScript 源文件')
  } finally {
    rmSync(legacySource, { force: true })
  }
  const untypedTest = join(copy, 'tests', 'engine', 'untyped-new.test.ts')
  writeFileSync(untypedTest, 'export const fixture = true\n')
  try {
    const result = run(['checks/verify.ts'])
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    if (result.status === 0) throw new Error('untyped new test: gate still passed')
    if (!output.includes('tests 新文件名必须是 <subject>.<type>.test.ts')) {
      throw new Error(`untyped new test: gate failed without the expected message\n${output}`)
    }
    console.log('ok - 新测试文件名必须带 type 段')
  } finally {
    rmSync(untypedTest, { force: true })
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
} finally {
  if (process.env.KEEP_GATE_NEGATIVE === '1') {
    console.error(`kept ${scratch}`)
  } else {
    rmSync(scratch, { recursive: true, force: true })
  }
}
