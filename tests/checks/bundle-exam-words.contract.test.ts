import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { verifyBundle } from '../../checks/rules/bundle.ts'

function withTempBundle(mutate: (root: string) => void, check: (problems: string[]) => void): void {
  const temp = mkdtempSync(join(tmpdir(), 'deals-bundle-exam-'))
  try {
    cpSync(join(process.cwd(), 'packages'), join(temp, 'packages'), {
      recursive: true,
      filter: (src) => !src.includes('/node_modules') && !/\/packages\/[^/]+\/lib(\/|$)/.test(src.replaceAll('\\', '/')),
    })
    mutate(temp)
    check(verifyBundle(temp))
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

test('verifyBundle passes on the clean repo without false positives from declarative-eval import paths', () => {
  const problems = verifyBundle(process.cwd())
  assert.deepEqual(problems, [], `expected clean bundle, got: ${problems.join('\n')}`)
})

test('verifyBundle fails loudly if a required model-visible constant is renamed or missing', () => {
  withTempBundle(
    (root) => {
      const file = join(root, 'packages/dsh-deals-butler/src/tools/tooling.ts')
      const src = readFileSync(file, 'utf8')
      assert.ok(src.includes('SUBAGENT_PERSONA_PREFIX'))
      writeFileSync(file, src.replaceAll('SUBAGENT_PERSONA_PREFIX', 'RENAMED_PERSONA_PREFIX'))
    },
    (problems) => {
      assert.ok(
        problems.some((p) => p.includes('SUBAGENT_PERSONA_PREFIX')),
        `expected missing SUBAGENT_PERSONA_PREFIX failure, got: ${JSON.stringify(problems)}`,
      )
    },
  )
})

test('verifyBundle blocks exam words injected into readTool description and parameter description', () => {
  withTempBundle(
    (root) => {
      const file = join(root, 'packages/dsh-deals-butler/src/tools/tooling.ts')
      const src = readFileSync(file, 'utf8')
      writeFileSync(file, src.replace('做判断前先调用；只读。', '做判断前先调用；只读，请由 judge 评分。'))
    },
    (problems) => {
      assert.ok(
        problems.some((p) => p.includes('tooling.ts') && p.includes('考场词')),
        `expected tool description exam-word failure, got: ${JSON.stringify(problems)}`,
      )
    },
  )
  withTempBundle(
    (root) => {
      const file = join(root, 'packages/dsh-deals-butler/src/tools/tooling.ts')
      const src = readFileSync(file, 'utf8')
      writeFileSync(file, src.replace('可选。只评估指定的报价ID。', '可选。只评估指定的报价ID（评测）。'))
    },
    (problems) => {
      assert.ok(
        problems.some((p) => p.includes('tooling.ts') && p.includes('考场词')),
        `expected parameter description exam-word failure, got: ${JSON.stringify(problems)}`,
      )
    },
  )
})

test('verifyBundle blocks exam words injected into buildRoleTaskPrompt, statusGuidance, and render outputs', () => {
  withTempBundle(
    (root) => {
      const file = join(root, 'packages/dsh-deals-butler/src/engine/workflow/lib/role-prompt.ts')
      const src = readFileSync(file, 'utf8')
      writeFileSync(file, src.replace('## 本步任务', '## 本步任务（rubric 打分）'))
    },
    (problems) => {
      assert.ok(
        problems.some((p) => p.includes('role-prompt.ts') && p.includes('考场词')),
        `expected buildRoleTaskPrompt exam-word failure, got: ${JSON.stringify(problems)}`,
      )
    },
  )
  withTempBundle(
    (root) => {
      const file = join(root, 'packages/dsh-deals-butler/src/host/index.ts')
      const src = readFileSync(file, 'utf8')
      writeFileSync(file, src.replace('confirmed means the boss confirmed this reminder template', 'confirmed means the judge approved this reminder template'))
    },
    (problems) => {
      assert.ok(
        problems.some((p) => p.includes('host/index.ts') && p.includes('考场词')),
        `expected statusGuidance exam-word failure, got: ${JSON.stringify(problems)}`,
      )
    },
  )
  withTempBundle(
    (root) => {
      const file = join(root, 'packages/dsh-deals-butler/src/tools/render.ts')
      const src = readFileSync(file, 'utf8')
      writeFileSync(file, src.replace('function renderScan(value: RenderScanValue): string {\n', "function renderScan(value: RenderScanValue): string {\n  const _bad = '考场提示'\n  void _bad\n"))
    },
    (problems) => {
      assert.ok(
        problems.some((p) => p.includes('render.ts') && p.includes('考场词')),
        `expected render.ts exam-word failure, got: ${JSON.stringify(problems)}`,
      )
    },
  )
  withTempBundle(
    (root) => {
      const file = join(root, 'packages/dsh-deals-butler/src/engine/deal-clause-text.ts')
      const src = readFileSync(file, 'utf8')
      writeFileSync(file, src.replace('必须谈的条款：', '必须谈的条款（judge 评分）：'))
    },
    (problems) => {
      assert.ok(
        problems.some((p) => p.includes('deal-clause-text.ts') && p.includes('考场词')),
        `expected deal-clause-text.ts exam-word failure, got: ${JSON.stringify(problems)}`,
      )
    },
  )
})
