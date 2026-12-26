#!/usr/bin/env node
/**
 * repro-reference-style-link-unchecked.ts — BUG candidate (gates-docs, round 2)
 *
 * checks/verify.ts checkLinks() only scans inline links `[text](dest)`.
 * Reference-style Markdown links (`[text][ref]` + `[ref]: path`) are standard
 * Markdown but checked by neither verify.ts nor checks/backlog.ts. A document
 * can therefore carry a dead reference link and `pnpm verify` stays green.
 *
 * Repro: snapshot the current working tree to /tmp (minus VCS/deps/generated
 * state) so the baseline carries the fix under test. The snapshot's
 * current-verification.json is pinned to the snapshot's own source digest
 * because an uncommitted fix may leave the working-tree record stale. Confirm
 * `node checks/verify.ts` exits 0, append a visible reference-style link plus
 * its definition to docs/verification/README.md pointing at a missing file,
 * and re-run verify. Expected: verify rejects the dead link. Actual: verify
 * stays at exit 0.
 *
 * Exit 1 while the dead reference link is ignored; exit 0 after a fix.
 */
import assert from 'node:assert/strict'
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { computeVerificationSourceDigest } from '../../../../checks/rules/verification-current.ts'
import { isGeneratedLibPath } from '../../../../checks/lib/shared-fs.ts'

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url))
const temp = mkdtempSync(join(tmpdir(), 'hunt2-gates-docs-ref-link-'))
const SKIPPED = new Set(['.git', 'node_modules', '.pnpm-store', '_dist', 'snapshots', 'dist', 'coverage', '.cache', '.vite', '.pi'])

function verifyTemp() {
  return spawnSync(process.execPath, ['checks/verify.ts'], { cwd: temp, encoding: 'utf8' })
}

try {
  cpSync(ROOT, temp, {
    recursive: true,
    filter: (source) => {
      const rel = relative(ROOT, source).split(sep).join('/')
      if (rel === '') return true
      const parts = rel.split('/')
      if (parts.some((part) => SKIPPED.has(part))) return false
      if (isGeneratedLibPath(rel)) return false
      if (rel.startsWith('runtime/') && rel !== 'runtime/README.md') return false
      return !/\.(?:tsbuildinfo|log|cpuprofile|heapprofile|tgz)$/.test(rel)
    },
  })
  symlinkSync(join(ROOT, 'node_modules'), join(temp, 'node_modules'))

  // 追加两条死引用式链接并重钉快照 digest，只跑一次 verify.ts 即可同时证明基线零无关问题且两条死链均被拦截。
  appendFileSync(
    join(temp, 'docs', 'verification', 'README.md'),
    '\n见 [不存在的参考式链接][hunt2-ghost-ref] 与 [第二个][hunt2-ghost-ref2]。\n\n[hunt2-ghost-ref]: ./hunt2-ghost-ref-does-not-exist.md\n[hunt2-ghost-ref2]: ./hunt2-ghost-ref2-does-not-exist.md\n',
  )
  const currentPath = join(temp, 'docs', 'verification', 'current-verification.json')
  const current = JSON.parse(readFileSync(currentPath, 'utf8'))
  current.sourceDigest = computeVerificationSourceDigest(temp)
  writeFileSync(currentPath, `${JSON.stringify(current, null, 2)}\n`)

  const after = verifyTemp()
  const output = `${after.stdout}\n${after.stderr}`

  assert.notEqual(
    after.status,
    0,
    'reference-style-link-unchecked: after adding two dead reference-style Markdown links to docs/verification/README.md, verify stayed exit 0 (checkLinks only matches inline [text](dest) links)',
  )
  assert.match(output, /hunt2-ghost-ref-does-not-exist\.md/)
  assert.match(output, /hunt2-ghost-ref2-does-not-exist\.md/)
  assert.match(output, /verify: 2 problem\(s\)/, `expected baseline to have 0 unrelated problems and exactly 2 dead-link problems; got:\n${output.slice(-500)}`)
  console.log('ok: reference-style dead links are detected')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
