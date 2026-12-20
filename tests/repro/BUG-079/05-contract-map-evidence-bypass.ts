#!/usr/bin/env node
/**
 * 05 — contract-map evidence gate is a substring/existence check and can be
 * bypassed while the contract-trace gate stays green:
 *
 *   A. evidence link to tests/README.md (a doc, not a test) passes the
 *      `tests/ probes/ checks/` path-prefix filter;
 *   B. a clause row with an EMPTY "必须成立的行为 / 状态" cell passes;
 *   C. the evidence cell "见 pnpm 文档" passes hasCommand via /pnpm /.
 *
 * The map claims: "每行有 … 有断言/命令或未覆盖原因 …"; checks/README's bad
 * inputs say "没有 tests/probes/checks 链接、没有复跑命令". None of these
 * rows names an assertion or an executable command.
 *
 * exit 1 = bug reproduced.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFixture, verify } from './repro-common.ts'

const root = makeFixture('05-contract-map-evidence')
const mapFile = join(root, 'docs', 'verification', 'CONTRACT-TEST-MAP.md')
const original = readFileSync(mapFile, 'utf8')
const results: string[] = []

function evidenceRow(id: string, evidence: string) {
  const line = original.split('\n').find((l) => l.startsWith(`| ${id} |`))
  if (line === undefined) throw new Error(`clause ${id} not found`)
  const cells = line.split('|')
  cells[4] = ` ${evidence} `
  return cells.join('|')
}

function check(label: string, text: string) {
  writeFileSync(mapFile, text)
  const v = verify(root)
  const passed = v.status === 0
  results.push(`${label}: verify exit ${v.status}`)
  console.log(`[${label}] verify exit ${v.status}: ${(v.stdout + v.stderr).trim().split('\n').slice(-1)[0]}`)
  return passed
}

// A — a documentation README under tests/ satisfies the "machine evidence" filter
const a = check('A docs-as-evidence', original.replace(original.split('\n').find((l) => l.startsWith('| DC-01 |'))!, evidenceRow('DC-01', '[tests README](../../tests/README.md)')))

// B — empty behaviour cell
const b = check('B empty behaviour', original.replace('\n## 边界输入台账', '\n| ZZ-01 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) |  | [tooling.test.ts](../../tests/tools/tooling.test.ts) | — |\n\n## 边界输入台账'))
writeFileSync(mapFile, original)

// C — prose containing "pnpm " counts as a rerunnable command
const c = check('C pnpm substring', original.replace('\n## 边界输入台账', '\n| ZZ-02 | [目录与读取面](../design/DATA-CONTRACT.md#目录与读取面) | x | 见 pnpm 文档 | — |\n\n## 边界输入台账'))

writeFileSync(mapFile, original)
if (a && b && c) {
  console.error('REPRO 05: contract-map accepts a docs link, an empty behaviour column, and prose containing "pnpm " as machine evidence/command')
  console.error(results.join('\n'))
  console.error('REPRO RESULT: exit 1 — bug reproduced (contract-map evidence gate bypass)')
  process.exit(1)
}
console.error('REPRO RESULT: exit 0 — bug did NOT reproduce')
process.exit(0)
