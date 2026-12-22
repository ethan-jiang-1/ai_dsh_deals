/**
 * Round-2 candidate: remote-cache frontmatter parser (parseRemoteFrontmatter)
 * never strips YAML inline comments, unlike the local L1 frontmatter parser
 * fixed by BUG-037. `readOnlyVerified: false # ...` is read as the string
 * "false # ..." and the code's `!== 'false'` test turns it into true:
 * provenance falsely claims 「只读核验」.
 *
 * Baseline: 5fef2c2. Repro: node runtime/hunt2/engine-parsing/repro-remote-frontmatter-comment.ts (exit 1)
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadRemoteCache } from '../../../../packages/dsh-deals-butler/src/engine/remote-cache.ts'

const root = mkdtempSync(join(tmpdir(), 'hunt2-remote-fm-'))
try {
  mkdirSync(join(root, '缓存', 'L1'), { recursive: true })
  writeFileSync(join(root, '缓存', 'L1', '2026-12-16-doc.md'), [
    '---',
    'providerLabel: 腾讯文档 # 只读缓存',
    'fetchedAt: 2026-12-16T18:00:00Z # 拉取时间',
    'readOnlyVerified: false # 该连接器未做只读核验',
    '---',
    '',
    '客户确认预算。',
  ].join('\n'))

  const snap = await loadRemoteCache(root, { asOf: '2026-12-17' })
  assert.equal(snap.documents.length, 1)
  const doc: any = snap.documents[0]
  // EVIDENCE.md: provenanceHeader carries readOnlyVerified. A YAML comment is not
  // part of the scalar value (local L1 accepts it per BUG-037), so `false ...`
  // must stay false. Actual: true.
  assert.equal(doc.provenanceHeader.readOnlyVerified, false,
    `YAML inline comment made readOnlyVerified false become ${doc.provenanceHeader.readOnlyVerified} (raw value read: ${JSON.stringify('false # 该连接器未做只读核验')})`)
} finally {
  rmSync(root, { recursive: true, force: true })
}
