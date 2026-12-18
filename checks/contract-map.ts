import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'

const MAP = join('docs', 'verification', 'CONTRACT-TEST-MAP.md')
const CONTRACTS = ['docs/design/DATA-CONTRACT.md', 'docs/design/EVIDENCE.md', 'docs/design/ARCHITECTURE.md', 'docs/operations/OPERATIONS.md']

function linksOf(line: any) {
  return [...line.matchAll(/\]\(([^)]+)\)/g)]
    .map((match) => match[1].split('#')[0])
    .filter((value) => value !== '' && !value.startsWith('http'))
}

/**
 * Every contract row must point at existing source docs and at at least one
 * machine-checked surface. This only proves the trace is live, not that the
 * test is semantically sufficient.
 *
 * @param {string} root
 * @returns {{ rows: number, problems: string[] }}
 */
export function verifyContractTestMap(root: any) {
  const mapFile = join(root, MAP)
  const problems = []
  if (!existsSync(mapFile)) return { rows: 0, problems: [`缺少 ${MAP}`] }
  const lines = readFileSync(mapFile, 'utf8').split('\n')
  const rows = lines.filter((line) => line.startsWith('| [') && line.includes(']('))
  const covered = new Set()
  let checked = 0

  for (const line of rows) {
    const links = linksOf(line)
    const targets = links.map((link) => resolve(dirname(mapFile), link))
    const contracts = targets.filter((target) => CONTRACTS.includes(relative(root, target).split(sep).join('/')))
    const evidence = targets.filter((target) => {
      const rel = relative(root, target).split(sep).join('/')
      return rel.startsWith('tests/') || rel.startsWith('probes/') || rel.startsWith('checks/')
    })
    if (contracts.length === 0) {
      problems.push(`${MAP}: 追踪行没有链接到 DATA-CONTRACT/EVIDENCE/ARCHITECTURE/OPERATIONS：${line.slice(0, 100)}`)
    }
    if (evidence.length === 0) {
      problems.push(`${MAP}: 追踪行没有 tests/probes/checks 证据：${line.slice(0, 100)}`)
    }
    for (const target of targets) {
      if (!existsSync(target)) {
        problems.push(`${MAP}: 追踪目标不存在：${relative(root, target)}`)
      }
    }
    for (const contract of contracts) covered.add(relative(root, contract).split(sep).join('/'))
    checked += 1
  }
  if (checked < 12) problems.push(`${MAP}: 只有 ${checked} 条追踪行，至少需要 12 条`)
  for (const contract of CONTRACTS) {
    if (!covered.has(contract)) problems.push(`${MAP}: 没有覆盖 ${contract}`)
  }
  return { rows: checked, problems }
}
