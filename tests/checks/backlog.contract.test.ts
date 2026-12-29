import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { verifyBacklog, nextBugId } from '../../checks/rules/backlog.ts'
import { addCard, BUG_FULL, cleanup, ISSUE_ARCHIVED, ISSUE_READY, makeBacklog } from './fixtures.ts'

function verify(root: any) {
  return verifyBacklog({ root, backlog: root + '/_backlog' })
}

function hasProblem(result: any, fragment: any) {
  return result.problems.some((problem: any) => problem.includes(fragment))
}

test('backlog fixture accepts a valid 待落地 issue and 修复就绪 bug', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'issues', '2026-12-17-fixture.md', ISSUE_READY)
    appendFileSync(join(root, '_backlog', 'issues', 'README.md'), '\n| [2026-12-17-fixture.md](2026-12-17-fixture.md) | Feature | 待落地 | 现在做 |\n')
    addCard(root, 'bugs', 'BUG-001-fixture.md', BUG_FULL)
    const result = verify(root)
    assert.deepEqual(result.problems, [])
  } finally {
    cleanup(root)
  }
})

test('backlog requires the backlog-sweep method', () => {
  const { root } = makeBacklog()
  try {
    rmSync(join(root, '_backlog', 'methods', 'backlog-sweep.md'))
    const result = verify(root)
    assert.ok(hasProblem(result, '缺少必需方法 backlog-sweep.md'))
  } finally {
    cleanup(root)
  }
})

test('待落地 requires a landing record', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'issues', '2026-12-17-fixture.md', ISSUE_READY.replace('## 落地记录\n\nfixture start\n', ''))
    appendFileSync(join(root, '_backlog', 'issues', 'README.md'), '\n| [2026-12-17-fixture.md](2026-12-17-fixture.md) | Feature | 待落地 | 现在做 |\n')
    const result = verify(root)
    assert.ok(hasProblem(result, '待落地 需要非空的 ## 落地记录'))
  } finally {
    cleanup(root)
  }
})

test('opened >= 2026-12-25 issues need a ## 真实面 section', () => {
  const { root } = makeBacklog()
  try {
    const card = ISSUE_READY.replaceAll('2026-12-17', '2026-12-25')
    addCard(root, 'issues', '2026-12-25-fixture.md', card)
    appendFileSync(join(root, '_backlog', 'issues', 'README.md'), '\n| [2026-12-25-fixture.md](2026-12-25-fixture.md) | Feature | 待落地 | 现在做 |\n')
    assert.ok(hasProblem(verify(root), '真实面'))
    writeFileSync(
      join(root, '_backlog', 'issues', '2026-12-25-fixture.md'),
      `${card}\n\n## 真实面\n\n- 真实 DSH 挂载：probe:harness；未验证：真实远端模型\n`,
    )
    assert.equal(hasProblem(verify(root), '真实面'), false)
  } finally {
    cleanup(root)
  }
})

test('已结 code-changing issue (opened >= 2026-12-29) forbids 审查：跳过 while pure doc or legacy round-4 cards allow it', () => {
  const { root } = makeBacklog()
  try {
    const codeCard = ISSUE_ARCHIVED
      .replaceAll('2026-12-17', '2026-12-29')
      .replace('审查：通过 — fixture review', '审查：跳过 — 匆忙跳过')
      .replace('"changes": ["fixture.txt"]', '"changes": ["packages/dsh-deals-butler/src/engine/money.ts"]')
    const withRealSurface = `${codeCard}\n\n## 真实面\n\n- 真实面：unit test\n`
    addCard(root, 'settled_issues', '2026-12-29-code-skip.md', withRealSurface)
    assert.ok(hasProblem(verify(root), '禁止写 `审查：跳过`'))

    const docOnly = withRealSurface.replaceAll('packages/dsh-deals-butler/src/engine/money.ts', 'docs/README.md')
    addCard(root, 'settled_issues', '2026-12-29-doc-skip.md', docOnly)
    assert.equal(verify(root).problems.some((p: string) => p.includes('2026-12-29-doc-skip.md') && p.includes('禁止写 `审查：跳过`')), false)

    const bareSkip = docOnly.replace('审查：跳过 — 匆忙跳过', '审查：跳过')
    addCard(root, 'settled_issues', '2026-12-29-doc-bare-skip.md', bareSkip)
    assert.ok(verify(root).problems.some((p: string) => p.includes('2026-12-29-doc-bare-skip.md') && p.includes('必须附非空理由')))

    const obfuscatedCode = withRealSurface.replaceAll('packages/dsh-deals-butler/src/engine/money.ts', '././PACKAGES/dsh-deals-butler/src/engine/money.ts')
    addCard(root, 'settled_issues', '2026-12-29-obfuscated-code-skip.md', obfuscatedCode)
    assert.ok(verify(root).problems.some((p: string) => p.includes('2026-12-29-obfuscated-code-skip.md') && p.includes('禁止写 `审查：跳过`')))

    addCard(root, 'settled_issues', '2026-12-29-what-and-eval-round-4-legacy.md', withRealSurface)
    assert.ok(verify(root).problems.some((p: string) => p.includes('2026-12-29-what-and-eval-round-4-legacy.md') && p.includes('禁止写 `审查：跳过`')))

    addCard(root, 'settled_issues', '2026-12-29-what-and-eval-round-4-b2-6-subentries.md', withRealSurface)
    assert.equal(verify(root).problems.some((p: string) => p.includes('2026-12-29-what-and-eval-round-4-b2-6-subentries.md') && p.includes('禁止写 `审查：跳过`')), false)
  } finally {
    cleanup(root)
  }
})

test('已结 with a landing record requires issue-evidence and a review line', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'settled_issues', '2026-12-17-fixture.md', ISSUE_ARCHIVED.replace(/\n审查：通过 — fixture review\n/, '\n'))
    const result = verify(root)
    assert.ok(hasProblem(result, '已结 issue 需要 `审查：'))
  } finally {
    cleanup(root)
  }
})

test('已结 issue-evidence rejects fail and blocked criteria', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'settled_issues', '2026-12-17-fixture.md', ISSUE_ARCHIVED.replace('"result": "pass"', '"result": "fail"'))
    const result = verify(root)
    assert.ok(hasProblem(result, '不能有 fail/blocked'))
  } finally {
    cleanup(root)
  }
})

test('已结 with a landing record requires a valid issue-evidence block', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'settled_issues', '2026-12-17-fixture.md', ISSUE_ARCHIVED.replace(/\n```json issue-evidence[\s\S]*?```\n/, '\n'))
    const result = verify(root)
    assert.ok(hasProblem(result, '缺少 json issue-evidence'))
  } finally {
    cleanup(root)
  }
})

test('已结 requires a live disposition link', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'settled_issues', '2026-12-17-fixture.md', ISSUE_ARCHIVED.replace('implemented — [Fixture](2026-12-17-fixture.md)', 'implemented — none'))
    const result = verify(root)
    assert.ok(hasProblem(result, '去向 需要 live Markdown link'))
  } finally {
    cleanup(root)
  }
})

test('已结 with a landing record requires non-empty acceptance criteria', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'settled_issues', '2026-12-17-fixture.md', ISSUE_ARCHIVED.replace('## 验收标准\n\n- fixture criterion\n', ''))
    const result = verify(root)
    assert.ok(hasProblem(result, '需要非空的 ## 验收标准'))
  } finally {
    cleanup(root)
  }
})

test('已结 issue（opened >= 2026-12-19）需要逃逸面清单与反例走查，Task 也不能绕过', () => {
  const { root } = makeBacklog()
  try {
    const card = ISSUE_ARCHIVED.replaceAll('2026-12-17', '2026-12-19').replace('类型：Feature', '类型：Task')
    addCard(root, 'settled_issues', '2026-12-19-fixture.md', card)
    const result = verify(root)
    assert.ok(hasProblem(result, '需要非空的 ## 逃逸面清单'))
    assert.ok(hasProblem(result, '需要非空的 ## 反例走查'))
  } finally {
    cleanup(root)
  }
})

test('已结 issue 的逃逸面清单需要六格，反例走查需要必填字段', () => {
  const { root } = makeBacklog()
  try {
    const card = ISSUE_ARCHIVED.replaceAll('2026-12-17', '2026-12-19')
      + '\n## 逃逸面清单\n\nx\n\n## 反例走查\n\nx\n'
    addCard(root, 'settled_issues', '2026-12-19-fixture.md', card)
    const result = verify(root)
    assert.ok(hasProblem(result, '## 逃逸面清单需要六格'))
    assert.ok(hasProblem(result, '## 反例走查需要执行者/命令/结果/发现/未覆盖'))
  } finally {
    cleanup(root)
  }
})

test('已结 issue 填了六格逃逸面与完整反例走查后可以通过', () => {
  const { root } = makeBacklog()
  try {
    const card = ISSUE_ARCHIVED.replaceAll('2026-12-17', '2026-12-19')
      + '\n## 逃逸面清单\n\n| 逃逸面 | 结论 |\n|---|---|\n| 合同 | fixture |\n| 状态 | fixture |\n| 边界 | fixture |\n| 多出口 | fixture |\n| 信任边界 | fixture |\n| 漂移 | fixture |\n'
      + '\n## 反例走查\n\n执行者：fixture；日期：2026-12-19。命令：node --test。结果：fixture。发现：无。未覆盖：fixture。\n'
    addCard(root, 'settled_issues', '2026-12-19-fixture.md', card)
    const result = verify(root)
    assert.deepEqual(result.problems, [])
  } finally {
    cleanup(root)
  }
})

test('修复就绪 requires reproducer, root cause, fix, class and authorization', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'bugs', 'BUG-001-fixture.md', BUG_FULL.replace('## 根因（假设 → 已证）\n\nfixture\n', ''))
    const result = verify(root)
    assert.ok(hasProblem(result, '修复就绪 需要非空的 ## 根因'))
  } finally {
    cleanup(root)
  }
})

test('修复就绪 requires an authorization line', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'bugs', 'BUG-001-fixture.md', BUG_FULL.replace('- 授权：自授权（P1/P2 修理型）\n', ''))
    const result = verify(root)
    assert.ok(hasProblem(result, '修复就绪 需要一行 授权'))
  } finally {
    cleanup(root)
  }
})

test('bug frontmatter requires a known source classification', () => {
  const missing = makeBacklog()
  try {
    addCard(missing.root, 'bugs', 'BUG-001-fixture.md', BUG_FULL.replace('source: e2e\n', ''))
    const result = verify(missing.root)
    assert.ok(hasProblem(result, 'bug frontmatter 的字段顺序必须是 status、severity、opened、source'))
  } finally {
    cleanup(missing.root)
  }

  const unknown = makeBacklog()
  try {
    addCard(unknown.root, 'bugs', 'BUG-001-fixture.md', BUG_FULL.replace('source: e2e', 'source: guess'))
    const result = verify(unknown.root)
    assert.ok(hasProblem(result, 'source 必须是 runtime/e2e/contract/audit/toolchain/gate'))
  } finally {
    cleanup(unknown.root)
  }
})

test('修复落地 and 已修 bug cards require a disposition decision', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'bugs', 'BUG-001-fixture.md', BUG_FULL
      .replace('status: 修复就绪', 'status: 修复落地')
      .replace('状态：修复就绪', '状态：修复落地')
      .replace('去向：none\n', ''))
    const result = verify(root)
    assert.ok(hasProblem(result, '修复落地 需要一行 去向：none 或 去向：implemented'))
  } finally {
    cleanup(root)
  }
})

test('bug implemented disposition requires a live Agent Note link', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'bugs', 'BUG-001-fixture.md', BUG_FULL.replace('去向：none', '去向：implemented — none'))
    const result = verify(root)
    assert.ok(hasProblem(result, 'bug 的 implemented 去向 需要 live Markdown Agent Note 链接'))
  } finally {
    cleanup(root)
  }
})

test('bug disposition rejects non-bug-note values', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'bugs', 'BUG-001-fixture.md', BUG_FULL.replace('去向：none', '去向：deferred — 以后再说'))
    const result = verify(root)
    assert.ok(hasProblem(result, 'bug 去向 只能是 none 或 implemented'))
  } finally {
    cleanup(root)
  }
})

test('修复落地 requires a valid fix-evidence block', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'bugs', 'BUG-001-fixture.md', BUG_FULL.replace('status: 修复就绪', 'status: 修复落地').replace('状态：修复就绪', '状态：修复落地').replace(/\n```json fix-evidence[\s\S]*?```\n/, '\n'))
    const result = verify(root)
    assert.ok(hasProblem(result, '缺少 json fix-evidence'))
  } finally {
    cleanup(root)
  }
})

test('已修 requires a review line', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'fixed_bugs', 'BUG-001-fixture.md', BUG_FULL.replace('status: 修复就绪', 'status: 已修').replace('状态：修复就绪', '状态：已修').replace(/\n审查：通过 — fixture review\n/, '\n'))
    const result = verify(root)
    assert.ok(hasProblem(result, '已修卡需要 `审查：'))
  } finally {
    cleanup(root)
  }
})

test('nextBugId takes the maximum number across active and archived cards', () => {
  const { root } = makeBacklog()
  try {
    addCard(root, 'bugs', 'BUG-002-fixture.md', BUG_FULL.replace('BUG-001', 'BUG-002'))
    addCard(root, 'fixed_bugs', 'BUG-007-fixture.md', BUG_FULL.replace('BUG-001', 'BUG-007').replace('status: 修复就绪', 'status: 已修').replace('状态：修复就绪', '状态：已修'))
    assert.equal(nextBugId({ root }), 'BUG-008')
  } finally {
    cleanup(root)
  }
})

test('活跃 bug 索引只能链接活跃卡，不能指向已归档的卡', () => {
  const { root, backlog } = makeBacklog()
  try {
    addCard(root, 'bugs', 'BUG-001-fixture.md', BUG_FULL)
    addCard(root, 'fixed_bugs', 'BUG-002-fixture.md', BUG_FULL
      .replaceAll('BUG-001', 'BUG-002')
      .replace('status: 修复就绪', 'status: 已修')
      .replace('状态：修复就绪', '状态：已修'))
    const indexPath = join(backlog, 'bugs', 'README.md')
    const base = readFileSync(indexPath, 'utf8').replace(/\n?<!-- bug-index:start -->[\s\S]*?<!-- bug-index:end -->\n?/, '\n')
    writeFileSync(indexPath, `${base}\n<!-- bug-index:start -->\n| 编号 |\n|---|\n| [BUG-002](../_archived/fixed_bugs/BUG-002-fixture.md) |\n<!-- bug-index:end -->\n`)
    const result = verify(root)
    assert.ok(hasProblem(result, '活跃 bug 索引只能链接活跃卡'))
  } finally {
    cleanup(root)
  }
})

test('BUG-306: fixEvidence resolves guard.path against passed root and rejects traversal outside root', () => {
  const { root } = makeBacklog()
  try {
    writeFileSync(join(root, 'only-in-copy.unit.test.ts'), 'export const ok = true\n')
    const validCard = BUG_FULL
      .replaceAll('BUG-001', 'BUG-998')
      .replace('status: 修复就绪', 'status: 已修')
      .replace('状态：修复就绪', '状态：已修')
      .replace('checks/rules/backlog.ts', 'only-in-copy.unit.test.ts')
    addCard(root, 'fixed_bugs', 'BUG-998-root-local.md', validCard)

    const escapeCard = BUG_FULL
      .replaceAll('BUG-001', 'BUG-999')
      .replace('status: 修复就绪', 'status: 已修')
      .replace('状态：修复就绪', '状态：已修')
      .replace('checks/rules/backlog.ts', '../../../../../../../../etc/hosts')
    addCard(root, 'fixed_bugs', 'BUG-999-escape.md', escapeCard)

    const result = verify(root)
    assert.equal(
      hasProblem(result, 'only-in-copy.unit.test.ts'),
      false,
      `guard.path present in root copy must be accepted: ${JSON.stringify(result.problems)}`,
    )
    assert.ok(
      result.problems.some((p: string) => p.includes('BUG-999') && p.includes('越界')),
      `traversal guard.path must be rejected: ${JSON.stringify(result.problems)}`,
    )
  } finally {
    cleanup(root)
  }
})

test('recurring bug cards opened >= 2026-12-28 require a valid structuralGuard path under packages/checks/tests/tools/probes', () => {
  const { root } = makeBacklog()
  try {
    mkdirSync(join(root, 'checks', 'rules'), { recursive: true })
    writeFileSync(join(root, 'checks', 'rules', 'backlog.ts'), 'export {}\n')
    writeFileSync(join(root, 'README.md'), '# fixture\n')
    const first = BUG_FULL
      .replaceAll('BUG-001', 'BUG-901')
      .replaceAll('2026-12-17', '2026-12-27')
      .replace('status: 修复就绪', 'status: 已修')
      .replace('状态：修复就绪', '状态：已修')
      .replace('"guard": {', '"mistakeClass": "ledger-sync-drift", "leverageLayer": "L1", "premiseFalsified": "旧逻辑在两个模块里各自聚合导致口径漂移", "guard": {')
    addCard(root, 'fixed_bugs', 'BUG-901-first.md', first)

    const makeRecurring = (id: string, opened: string, extraFields: string) => BUG_FULL
      .replaceAll('BUG-001', id)
      .replaceAll('2026-12-17', opened)
      .replace('status: 修复就绪', 'status: 已修')
      .replace('状态：修复就绪', '状态：已修')
      .replace('"guard": {', `"mistakeClass": "ledger-sync-drift", "leverageLayer": "L1", "premiseFalsified": "二次发生后改成单一权威模块并加门禁拦截", ${extraFields}"guard": {`)

    // Missing structuralGuard on opened >= 2026-12-28 must fail
    addCard(root, 'fixed_bugs', 'BUG-902-missing.md', makeRecurring('BUG-902', '2026-12-28', ''))
    // Out-of-scope structuralGuard must fail
    addCard(root, 'fixed_bugs', 'BUG-903-badprefix.md', makeRecurring('BUG-903', '2026-12-28', '"structuralGuard": "README.md", '))
    // Missing file structuralGuard must fail
    addCard(root, 'fixed_bugs', 'BUG-904-nofile.md', makeRecurring('BUG-904', '2026-12-28', '"structuralGuard": "checks/rules/does-not-exist.ts", '))
    // Valid structuralGuard must pass
    addCard(root, 'fixed_bugs', 'BUG-905-valid.md', makeRecurring('BUG-905', '2026-12-28', '"structuralGuard": "checks/rules/backlog.ts", '))
    // Historical card opened <= 2026-12-27 without structuralGuard must remain untouched and pass
    addCard(root, 'fixed_bugs', 'BUG-900-legacy.md', makeRecurring('BUG-900', '2026-12-27', ''))

    const result = verify(root)
    assert.ok(result.problems.some((p: string) => p.includes('BUG-902') && p.includes('structuralGuard')), JSON.stringify(result.problems))
    assert.ok(result.problems.some((p: string) => p.includes('BUG-903') && p.includes('structuralGuard')), JSON.stringify(result.problems))
    assert.ok(result.problems.some((p: string) => p.includes('BUG-904') && p.includes('structuralGuard')), JSON.stringify(result.problems))
    assert.equal(result.problems.some((p: string) => p.includes('BUG-905') && p.includes('structuralGuard')), false, JSON.stringify(result.problems))
    assert.equal(result.problems.some((p: string) => p.includes('BUG-900') && p.includes('structuralGuard')), false, JSON.stringify(result.problems))
  } finally {
    cleanup(root)
  }
})
