import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { verifyDocsAndLinks } from '../../checks/rules/docs-and-links.ts'
import { CLIENT_CONTRACT_RULE_IDS } from '../../checks/rules/client-contracts.ts'
import { INVARIANT_RULE_IDS } from '../../checks/rules/code-invariants.ts'

function withTempRoot(files: Record<string, string>, fn: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), 'deals-docs-sync-'))
  try {
    for (const [rel, body] of Object.entries(files)) {
      const abs = join(root, rel)
      mkdirSync(dirname(abs), { recursive: true })
      writeFileSync(abs, body, 'utf8')
    }
    fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('RULE-ENFORCER-MAP sync check flags missing INVARIANT_RULE_IDS, CLIENT_CONTRACT_RULE_IDS and mismatched effectiveFrom', () => {
  const allRules = [...INVARIANT_RULE_IDS, ...CLIENT_CONTRACT_RULE_IDS].map((id) => `| ${id} | 确定性 | L2 | ok |`).join('\n')
  withTempRoot(
    {
      'checks/rules/mistake-classes.json': JSON.stringify({ schema: 1, effectiveFrom: '2026-12-26', canonical: [], legacyAliases: {} }),
      'docs/verification/RULE-ENFORCER-MAP.md': `# map\n${allRules}\n\`effectiveFrom: 2026-12-26\`\n`,
    },
    (root) => {
      const ok = verifyDocsAndLinks(root)
      assert.equal(ok.some((p) => p.includes('RULE-ENFORCER-MAP.md')), false, JSON.stringify(ok))

      const dropped = INVARIANT_RULE_IDS[INVARIANT_RULE_IDS.length - 1]
      const droppedClient = CLIENT_CONTRACT_RULE_IDS[CLIENT_CONTRACT_RULE_IDS.length - 1]
      writeFileSync(
        join(root, 'docs/verification/RULE-ENFORCER-MAP.md'),
        `# map\n${[...INVARIANT_RULE_IDS.slice(0, -1), ...CLIENT_CONTRACT_RULE_IDS.slice(0, -1)].map((id) => `| ${id} |`).join('\n')}\n\`effectiveFrom: 2026-12-27\`\n`,
      )
      const bad = verifyDocsAndLinks(root)
      assert.ok(bad.some((p) => p.includes('RULE-ENFORCER-MAP.md') && p.includes(dropped)), JSON.stringify(bad))
      assert.ok(bad.some((p) => p.includes('RULE-ENFORCER-MAP.md') && p.includes(droppedClient)), JSON.stringify(bad))
      assert.ok(bad.some((p) => p.includes('RULE-ENFORCER-MAP.md') && p.includes('effectiveFrom')), JSON.stringify(bad))
    },
  )
})

test('active moved-path check blocks closed-set pre-reorg flat paths in notes/implemented and live docs but exempts VERIFICATION.md', () => {
  withTempRoot(
    {
      'notes/implemented/process/2026-12-27-stale.md': '# Agent Note: x\n\nSee `tools/harness.ts` and `checks/agent-notes.ts` and `tools/harness-inherit-policy.ts` and `tools/default-model-inherit.ts` and `checks/backlog.ts` and `probes/behavior-eval-archetype-comparison.ts`.\n',
      'docs/design/LIVE.md': 'Live doc mentions `tools/harness.ts`.\n',
      'docs/verification/VERIFICATION.md': 'Historical log mentions `tools/harness.ts`.\n',
      'notes/rejected/process/2026-12-27-fenced.md': '```txt\ntools/harness.ts\n```\n',
    },
    (root) => {
      const probs = verifyDocsAndLinks(root)
      for (const expected of [
        'tools/harness.ts',
        'checks/agent-notes.ts',
        'checks/backlog.ts',
        'tools/harness-inherit-policy.ts',
        'tools/default-model-inherit.ts',
        'probes/behavior-eval-archetype-comparison.ts',
      ]) {
        assert.ok(
          probs.some((p) => p.includes('2026-12-27-stale.md') && p.includes(expected)),
          `expected ${expected} flagged in notes/implemented: ${JSON.stringify(probs)}`,
        )
      }
      assert.ok(probs.some((p) => p.includes('docs/design/LIVE.md') && p.includes('tools/harness.ts')), JSON.stringify(probs))
      assert.equal(probs.some((p) => p.includes('VERIFICATION.md')), false, 'VERIFICATION.md historical log must be exempt')
      assert.equal(probs.some((p) => p.includes('2026-12-27-fenced.md')), false, 'fenced code must be exempt')
    },
  )
})

test('oversized AGENTS.md files and a ROADMAP without a pending-count sentence are no longer rejected', () => {
  const longLine = 'x'.repeat(200)
  withTempRoot(
    {
      'AGENTS.md': ['# agents', ...Array.from({ length: 90 }, (_, index) => `- ${longLine} ${index}`)].join('\n'),
      'checks/AGENTS.md': ['# checks', ...Array.from({ length: 90 }, (_, index) => `- ${longLine} ${index}`)].join('\n'),
      'docs/product/ROADMAP.md': '# Roadmap\n\n## 当前阶段\n\nCurrent phase prose without a count marker.\n',
    },
    (root) => {
      const problems = verifyDocsAndLinks(root)
      assert.equal(
        problems.some((p) => p.includes('超过上限') || p.includes('超过目录级 AGENTS 上限')),
        false,
        `AGENTS size caps must be gone: ${JSON.stringify(problems)}`,
      )
      assert.equal(
        problems.some((p) => p.includes('ROADMAP')),
        false,
        `ROADMAP sentence regex must be gone: ${JSON.stringify(problems)}`,
      )

      writeFileSync(join(root, 'AGENTS.md'), '# no routes\n')
      const brokenRoutes = verifyDocsAndLinks(root)
      assert.ok(brokenRoutes.some((p) => p.includes('AGENTS.md 没有路由到')), 'root route check must remain')

      rmSync(join(root, 'checks/AGENTS.md'))
      const missingRequired = verifyDocsAndLinks(root)
      assert.ok(missingRequired.some((p) => p.includes('缺少目录级 AGENTS：checks/AGENTS.md')), 'required AGENTS check must remain')

      rmSync(join(root, 'AGENTS.md'))
      const missingRoot = verifyDocsAndLinks(root)
      assert.ok(missingRoot.some((p) => p.includes('缺少根 AGENTS.md')), 'missing root AGENTS must fail closed')
    },
  )
})
