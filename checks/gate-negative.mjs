#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const scratch = mkdtempSync(join(tmpdir(), 'deals-gate-negative-'))
const copy = join(scratch, 'repo')

function copyFilter(source) {
  const rel = relative(repoRoot, source)
  if (rel === '') return true
  if (rel === '.git' || rel.startsWith('.git/')) return false
  if (rel === 'node_modules' || rel.startsWith('node_modules/')) return false
  if (rel === '.pnpm-store' || rel.startsWith('.pnpm-store/')) return false
  if (rel === 'runtime' || rel === 'runtime/README.md') return true
  if (rel.startsWith('runtime/')) return false
  if (rel === '.DS_Store' || rel.endsWith('.log')) return false
  return true
}

function run(args) {
  return spawnSync(process.execPath, args, { cwd: copy, encoding: 'utf8' })
}

function runGate(args) {
  const result = run(args)
  if (result.status !== 0) {
    throw new Error(`baseline failed: node ${args.join(' ')}\n${result.stderr ?? ''}`)
  }
}

function expectFailure(label, file, mutate, args, expected) {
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

  runGate(['checks/verify.mjs'])
  runGate(['checks/backlog.mjs', 'verify'])

  expectFailure(
    'ROADMAP 待落地计数与活跃卡不一致',
    'docs/ROADMAP.md',
    (text) => text.replace(/卡为 (\d+) 张/, (_, count) => `卡为 ${Number(count) + 1} 张`),
    ['checks/verify.mjs'],
    '当前阶段写待落地卡',
  )
  expectFailure(
    'issue 索引状态与卡片不一致',
    '_backlog/issues/README.md',
    (text) => text.replace('| Feature | 推敲中 | 未定 |', '| Feature | 已结 | 未定 |'),
    ['checks/backlog.mjs', 'verify'],
    '索引状态',
  )
  expectFailure(
    '活跃 issue 使用出口结论倾向',
    '_backlog/issues/2026-12-17-02-home-workspace-binding.md',
    (text) => text.replace('结论倾向：未定', '结论倾向：以后做'),
    ['checks/backlog.mjs', 'verify'],
    '活跃 issue 的结论倾向',
  )
  expectFailure(
    'bundle 源码引入未声明的外部模块',
    'packages/dsh-deals-butler/src/engine/risks.js',
    (text) => `${text}\nimport 'left-pad'\n`,
    ['checks/verify.mjs'],
    '未声明的外部模块',
  )
  expectFailure(
    'preset 启用 agent-instructions',
    'packages/dsh-deals-butler/presets/deals.patch.yml',
    (text) => text.replace(
      '          - id: deals-tools\n',
      "          - id: agent-instructions\n            name: '@deepseek-ai/dsh-agent-instructions'\n          - id: deals-tools\n",
    ),
    ['checks/verify.mjs'],
    'preset-deals 不得启用 agent-instructions',
  )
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
