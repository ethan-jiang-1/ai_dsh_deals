import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../../packages/dsh-deals-butler/src/engine/home.ts'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger-signature.ts'
import { apply as applyHost } from '../../packages/dsh-deals-butler/src/host/index.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))

function captureHostRoutes(dataDir: string) {
  const routes = new Map<string, any>()
  applyHost({
    effect(fn: any) { fn() },
    webServer: {
      register(value: any) { routes.set(value.path, value); return () => {} },
    },
  }, { dataDir, demo: false })
  return routes
}

test('Phase B1.5 Engine+Host: reads 缓存/L0/ with real BigInt cross-source conflicts, SWR freshness, and ledgerSignature sensitivity', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-b15-cache-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    const sigBefore = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })

    // Without 缓存/L0/, remoteCache is cleanly unconfigured with zero regression
    const snapWithout = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(snapWithout.remoteCache?.configured, false)
    assert.deepEqual(snapWithout.remoteCache?.conflicts ?? [], [])

    // Add 缓存/L0/商机表.csv (diverges OPP-1101 from local 1200万 to 1350万) + 来源元数据.json
    mkdirSync(join(dir, '缓存', 'L0'), { recursive: true })
    writeFileSync(join(dir, '缓存', 'L0', '来源元数据.json'), JSON.stringify({
      schemaVersion: 1,
      sourceId: 'crm-cloud-ro',
      providerLabel: '企业销售系统（只读缓存）',
      fetchedAt: '2026-12-17T09:30:00Z',
      sourceUri: 'https://crm.internal.example/deals',
      readOnlyVerified: true,
    }, null, 2), 'utf8')
    writeFileSync(join(dir, '缓存', 'L0', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
      'OPP-1101,江北机场智慧运维一期,江北机场,13500000,商务谈判,2026-12-31,是,是',
    ].join('\n'), 'utf8')

    const sigAfter = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.notEqual(sigBefore, sigAfter, 'computeLedgerSignature must change when 缓存/L0/ changes')

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(snap.remoteCache?.configured, true)
    assert.equal(snap.remoteCache?.sources?.length, 1)
    assert.equal(snap.remoteCache?.sources?.[0]?.providerLabel, '企业销售系统（只读缓存）')
    assert.equal(snap.remoteCache?.conflicts?.length, 1)

    const conflict = snap.remoteCache.conflicts[0]
    assert.equal(conflict.dealId, 'OPP-1101')
    assert.equal(conflict.localSource.amountCents, 1_200_000_000)
    assert.equal(conflict.remoteSource.amountCents, 1_350_000_000)
    assert.equal(conflict.deltaCents, 150_000_000)
    assert.ok(conflict.remoteEvidence?.evidenceId, 'remote conflict must carry an evidenceId')
    assert.equal(conflict.remoteEvidence?.kind, 'remote-table')

    // Host /deals-butler/evidence resolves remote table evidence with provenanceHeader
    const routes = captureHostRoutes(dir)
    const owner = { principal: { kind: 'owner' } }
    const evRes = await routes.get('/deals-butler/evidence').resource(
      new Request(`http://localhost/deals-butler/evidence?id=${conflict.remoteEvidence.evidenceId}&asOf=2026-12-17`),
      owner,
    )
    assert.equal(evRes.status, 200)
    const evPayload = await evRes.json()
    assert.equal(evPayload.ok, true)
    assert.equal(evPayload.kind, 'table')
    assert.equal(evPayload.provenanceHeader?.providerLabel, '企业销售系统（只读缓存）')
    assert.equal(evPayload.provenanceHeader?.fetchedAt, '2026-12-17T09:30:00Z')
    assert.equal(evPayload.provenanceHeader?.readOnlyVerified, true)
    assert.equal(evPayload.provenanceHeader?.untrustedExternal, true)
    assert.equal(evPayload.provenanceHeader?.sourceUri, 'https://crm.internal.example/deals')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Phase B1.5 Engine+Host: remote cached document enforces <=32 KiB UTF-8 truncation, provenanceHeader, and fail-closed symlink rejection', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-b15-doc-'))
  const outside = mkdtempSync(join(tmpdir(), 'deals-b15-outside-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    mkdirSync(join(dir, '缓存', 'L0'), { recursive: true })
    mkdirSync(join(dir, '缓存', 'L1'), { recursive: true })
    writeFileSync(join(outside, 'secret.txt'), 'OUTSIDE_SECRET_DO_NOT_READ', 'utf8')

    // Oversized remote cached doc (> 40 KiB with multi-byte UTF-8 chars)
    const bigBody = '【远端会议纪要】江北机场预算口复核：' + '客户确认月底签单。'.repeat(2600)
    assert.ok(Buffer.byteLength(bigBody, 'utf8') > 40 * 1024)
    writeFileSync(join(dir, '缓存', 'L1', '2026-12-16-tencent-docs-OPP-1101.md'), [
      '---',
      'providerLabel: 腾讯文档（只读缓存）',
      'fetchedAt: 2026-12-16T18:00:00Z',
      'sourceUri: https://docs.qq.com/doc/demo-opp1101',
      'opportunityId: OPP-1101',
      'readOnlyVerified: true',
      '---',
      '',
      bigBody,
    ].join('\n'), 'utf8')

    // Symlink escape inside 缓存/L1/ and 缓存/L0/
    symlinkSync(join(outside, 'secret.txt'), join(dir, '缓存', 'L1', 'escape.md'))
    symlinkSync(join(outside, 'secret.txt'), join(dir, '缓存', 'L0', '商机表.csv'))

    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    // Symlinked 缓存/L0/商机表.csv must be rejected cleanly
    assert.equal(snap.remoteCache?.conflicts?.length ?? 0, 0)
    assert.ok(snap.remoteCache?.skipped?.some((s: any) => String(s.file).includes('缓存/L0/商机表.csv')))
    assert.ok(snap.remoteCache?.skipped?.some((s: any) => String(s.file).includes('escape.md')))

    // Valid remote cached doc is surfaced and truncated to <= 32 KiB on /deals-butler/evidence
    const remoteDoc = snap.remoteCache?.documents?.find((d: any) => String(d.file).includes('tencent-docs-OPP-1101'))
    assert.ok(remoteDoc?.evidenceId, 'remote cached document must expose an evidenceId')

    const routes = captureHostRoutes(dir)
    const owner = { principal: { kind: 'owner' } }
    const evRes = await routes.get('/deals-butler/evidence').resource(
      new Request(`http://localhost/deals-butler/evidence?id=${remoteDoc.evidenceId}&asOf=2026-12-17`),
      owner,
    )
    assert.equal(evRes.status, 200)
    const evPayload = await evRes.json()
    assert.equal(evPayload.ok, true)
    assert.equal(evPayload.kind, 'document')
    assert.equal(evPayload.provenanceHeader?.providerLabel, '腾讯文档（只读缓存）')
    assert.equal(evPayload.provenanceHeader?.untrustedExternal, true)
    assert.equal(evPayload.provenanceHeader?.truncated, true)
    assert.ok(Buffer.byteLength(evPayload.text, 'utf8') <= 32 * 1024, `remote evidence text exceeded 32 KiB: ${Buffer.byteLength(evPayload.text, 'utf8')}`)
    assert.equal(evPayload.text.includes('OUTSIDE_SECRET'), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('Phase B1.5 security & precision regression: intermediate symlink dir, ledgerSignature symlink oracle, 缓存/L1/ drift, unit:wan mapping, and BigInt overflow', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-b15-sec-'))
  const outside = mkdtempSync(join(tmpdir(), 'deals-b15-sec-out-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    writeFileSync(join(outside, 'secret.csv'), 'SECRET_V1', 'utf8')

    // P1-1: ledgerSignature MUST NOT follow symlinks outside dataDir (no hash oracle)
    mkdirSync(join(dir, '缓存', 'L0'), { recursive: true })
    const sigBase = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    symlinkSync(join(outside, 'secret.csv'), join(dir, '缓存', 'L0', '商机表.csv'))
    const sigWithSym1 = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    writeFileSync(join(outside, 'secret.csv'), 'SECRET_V2_MUTATED', 'utf8')
    const sigWithSym2 = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(sigBase, sigWithSym1, 'ledgerSignature must ignore out-of-root symlink')
    assert.equal(sigWithSym1, sigWithSym2, 'ledgerSignature must not act as content oracle for symlink target')

    // P1-1: ledgerSignature MUST detect 缓存/L1/ file changes
    mkdirSync(join(dir, '缓存', 'L1'), { recursive: true })
    writeFileSync(join(dir, '缓存', 'L1', '2026-12-16-note.md'), '远端会议纪要 v1', 'utf8')
    const sigL1a = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.notEqual(sigL1a, sigBase, 'ledgerSignature must detect 缓存/L1/ addition')
    writeFileSync(join(dir, '缓存', 'L1', '2026-12-16-note.md'), '远端会议纪要 v2', 'utf8')
    const sigL1b = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.notEqual(sigL1a, sigL1b, 'ledgerSignature must detect 缓存/L1/ edit')

    // P1-2: intermediate directory symlink (缓存 -> 原始资料) must be rejected fail-closed
    rmSync(join(dir, '缓存'), { recursive: true, force: true })
    symlinkSync(join(dir, '原始资料'), join(dir, '缓存'))
    const snapSymDir = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(snapSymDir.remoteCache?.documents?.length ?? 0, 0, 'intermediate symlink 缓存 -> 原始资料 must not ingest local L1 as remote-document')
    assert.ok(snapSymDir.remoteCache?.skipped?.length > 0)

    // P1-3a: missing-standard-header 缓存/L0/商机表.csv with 数据源映射.json unit:'wan' scales by 1,000,000 (not misread as yuan)
    rmSync(join(dir, '缓存'), { recursive: true, force: true })
    mkdirSync(join(dir, '缓存', 'L0'), { recursive: true })
    writeFileSync(join(dir, '销售', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段',
      'OPP-1101,江北机场智慧运维一期,江北机场,1200,商务谈判',
    ].join('\n'), 'utf8')
    writeFileSync(join(dir, '数据源映射.json'), JSON.stringify({
      schemaVersion: 1,
      sourceId: 'crm-wan',
      sourceLabel: '万元商机表',
      targetTable: '销售/商机表',
      unit: 'wan',
      amountMultiplierToCents: 1_000_000,
      unmappedBehavior: 'degrade-to-unknown',
      fields: {
        id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: '商机ID', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: '商机名称', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: '客户', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: '金额', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: '阶段', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
        budgetSeen: { canonicalField: 'budgetSeen', canonicalLabel: '已见预算口', required: false, sourceColumn: null, status: 'unmapped', degradeBehavior: 'degrade-to-unknown' },
        decisionMakerSeen: { canonicalField: 'decisionMakerSeen', canonicalLabel: '已见决策人', required: false, sourceColumn: null, status: 'unmapped', degradeBehavior: 'degrade-to-unknown' },
      },
      stageMap: { 商务谈判: '商务谈判' },
    }, null, 2), 'utf8')
    writeFileSync(join(dir, '缓存', 'L0', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段',
      'OPP-1101,江北机场智慧运维一期,江北机场,1350,商务谈判',
    ].join('\n'), 'utf8')
    const snapMapped = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(snapMapped.remoteCache?.conflicts?.length, 1)
    assert.equal(snapMapped.remoteCache.conflicts[0].dealId, 'OPP-1101')
    assert.equal(snapMapped.remoteCache.conflicts[0].localSource.amountCents, 1_200_000_000)
    assert.equal(snapMapped.remoteCache.conflicts[0].remoteSource.amountCents, 1_350_000_000)

    // P1-3b: Huge BigInt overflow (> MAX_SAFE_INTEGER) in mapped row is skipped safely, never cast to lossy float
    writeFileSync(join(dir, '缓存', 'L0', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段',
      'OPP-1101,江北机场智慧运维一期,江北机场,1350,商务谈判',
      'OPP-1102,岚山港设备数字孪生,岚山港,900,方案报价',
      'OPP-1103,测试大额三,客户三,800,方案报价',
      'OPP-1104,超大溢出单,溢出客户,99999999999999,方案报价',
    ].join('\n'), 'utf8')
    const snapOverflow = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(snapOverflow.remoteCache?.conflicts?.length, 1)
    assert.ok(snapOverflow.remoteCache?.skipped?.some((s: any) => String(s.reason).includes('超出安全整数范围')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('remote L0 malformed amount rows are reported in skipped, not silently dropped (BUG-105)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-b105-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    mkdirSync(join(dir, '缓存', 'L0'), { recursive: true })
    writeFileSync(join(dir, '缓存', 'L0', '来源元数据.json'), JSON.stringify({
      sourceId: 'crm-cloud-ro', providerLabel: '企业销售系统', fetchedAt: '2026-12-17T09:30:00Z', readOnlyVerified: true,
    }))
    writeFileSync(join(dir, '缓存', 'L0', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,阶段,预计签约日,已见决策人,已见预算口',
      'OPP-1101,江北机场智慧运维一期,江北机场,13500000,商务谈判,2026-12-31,是,是',
      'OPP-1102,岚山港设备数字孪生,岚山港,abc,方案报价,2026-12-31,是,是',
    ].join('\n'))
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    const skippedText = JSON.stringify(snap.remoteCache.skipped)
    assert.ok(skippedText.includes('1102'), 'skipped must mention the malformed row')
    assert.ok(skippedText.includes('金额'), 'skipped must explain the amount failure')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('remote L0 duplicate headers reject the whole table instead of last-column-wins (BUG-122)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-b122-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    mkdirSync(join(dir, '缓存', 'L0'), { recursive: true })
    writeFileSync(join(dir, '缓存', 'L0', '商机表.csv'), [
      '商机ID,商机名称,客户,金额,金额,阶段',
      'OPP-1101,江北机场智慧运维一期,江北机场,13000000,13500000,商务谈判',
    ].join('\n'))
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(snap.remoteCache.conflicts.length, 0)
    assert.ok(JSON.stringify(snap.remoteCache.skipped).includes('表头重复'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('ledgerSignature covers every remote document the snapshot includes (BUG-123)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-b123-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    mkdirSync(join(dir, '缓存', 'L1'), { recursive: true })
    for (let i = 0; i < 50; i++) writeFileSync(join(dir, '缓存', 'L1', `a${String(i).padStart(2, '0')}-empty.md`), '---\n---\n')
    writeFileSync(join(dir, '缓存', 'L1', 'z-valid.md'), '---\nproviderLabel: X\n---\n# T\n\nvalid body one\n')
    const snap1 = await buildHomeSnapshot(dir, { asOf: '2026-12-17' })
    assert.ok(snap1.remoteCache.documents.some((d: any) => d.file.endsWith('z-valid.md')))
    const sig1 = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    writeFileSync(join(dir, '缓存', 'L1', 'z-valid.md'), '---\nproviderLabel: X\n---\n# T\n\nvalid body CHANGED\n')
    const sig2 = computeLedgerSignature(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.notEqual(sig1, sig2, 'editing a snapshot-visible document must change ledgerSignature')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('BUG-294: skipped/blocked remote L0 table is never reported fresh and readOnlyVerified is fail-closed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'deals-bug294-'))
  try {
    cpSync(DEMO, dir, { recursive: true })
    mkdirSync(join(dir, '缓存', 'L0'), { recursive: true })
    mkdirSync(join(dir, '缓存', 'L1'), { recursive: true })
    // Missing standard columns in 缓存/L0/商机表.csv
    writeFileSync(join(dir, '缓存', 'L0', '商机表.csv'), 'foo,bar\n1,2\n', 'utf8')
    // readOnlyVerified: NO and missing readOnlyVerified in L1 docs
    writeFileSync(join(dir, '缓存', 'L1', 'doc-no.md'), '---\nproviderLabel: X\nreadOnlyVerified: NO\n---\n\nbody one\n', 'utf8')
    writeFileSync(join(dir, '缓存', 'L1', 'doc-missing.md'), '---\nproviderLabel: X\n---\n\nbody two\n', 'utf8')
    writeFileSync(join(dir, '缓存', 'L1', 'doc-yes.md'), '---\nproviderLabel: X\nreadOnlyVerified: true\n---\n\nbody three\n', 'utf8')
    const snap = await buildHomeSnapshot(dir, { asOf: '2026-12-17', quarter: '2026Q4' })
    assert.equal(snap.remoteCache.sources.length, 0, `BUG-294: skipped remote L0 table must not be marked fresh: ${JSON.stringify(snap.remoteCache.sources)}`)
    assert.ok(snap.remoteCache.skipped.some((s: any) => String(s.file).includes('缓存/L0/商机表.csv')))
    const docNo = snap.remoteCache.documents.find((d: any) => d.file.endsWith('doc-no.md'))
    const docMissing = snap.remoteCache.documents.find((d: any) => d.file.endsWith('doc-missing.md'))
    const docYes = snap.remoteCache.documents.find((d: any) => d.file.endsWith('doc-yes.md'))
    assert.equal(docNo?.provenanceHeader?.readOnlyVerified, false)
    assert.equal(docMissing?.provenanceHeader?.readOnlyVerified, false)
    assert.equal(docYes?.provenanceHeader?.readOnlyVerified, true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
