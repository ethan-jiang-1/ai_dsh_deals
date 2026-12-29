import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { computeLedgerSignature } from '../../packages/dsh-deals-butler/src/engine/ledger/workspace.ts'
import {
  apply as applyHost,
  HOME_PATH,
  OVERRIDE_RESET_PATH,
  OVERRIDE_SAVE_PATH,
} from '../../packages/dsh-deals-butler/src/host/index.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const OWNER = { principal: { kind: 'owner' } }

type CapturedRoute = {
  readonly path: string
  readonly resource?: (request: Request, peer: { readonly principal?: { readonly kind?: string } } | undefined) => Promise<Response>
  readonly handler?: (req: IncomingMessage, res: ServerResponse, peer: { readonly principal?: { readonly kind?: string } } | undefined) => Promise<void>
}

function captureRoutes(config: { dataDir?: string; demo?: boolean } = {}) {
  const routes = new Map<string, CapturedRoute>()
  applyHost({
    effect(fn: () => unknown) { fn() },
    webServer: {
      register(value: CapturedRoute) {
        routes.set(value.path, value)
        return () => {}
      },
    },
  }, config)
  return routes
}

function makePostReq(opts: {
  url?: string
  intent: string
  body: unknown
}) {
  const raw = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)
  const stream = Readable.from([Buffer.from(raw, 'utf8')]) as Readable & {
    method: string
    url?: string
    headers: Record<string, string>
  }
  stream.method = 'POST'
  if (opts.url !== undefined) stream.url = opts.url
  stream.headers = {
    host: '127.0.0.1:4123',
    origin: 'http://127.0.0.1:4123',
    'sec-fetch-site': 'same-origin',
    'content-type': 'application/json',
    'x-deals-butler-intent': opts.intent,
  }
  return stream as unknown as IncomingMessage
}

function makeFakeRes() {
  let statusCode = 200
  let body = ''
  const res = {
    writeHead(status: number) {
      statusCode = status
    },
    end(chunk = '') {
      body += String(chunk)
    },
    get status() { return statusCode },
    json() { return JSON.parse(body) as Record<string, unknown> },
  }
  return res as unknown as ServerResponse & { readonly status: number; json(): Record<string, unknown> }
}

test('BUG-451: computeLedgerSignature hashes 原始资料/ root and L1 tree while failing closed on symlinks, oversized files, and non-text binaries', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug451-'))
  const outside = mkdtempSync(join(tmpdir(), 'deals-bug451-out-'))
  const dataDir = join(root, '生意管家')
  cpSync(DEMO, dataDir, { recursive: true })
  try {
    const emailFile = join(dataDir, '原始资料', '2026-11-25-岚山港-竞品邮件.md')
    const baseSig = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    const repeatSig = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.equal(baseSig, repeatSig)
    assert.match(baseSig, /^[0-9a-f]{16}$/)

    // Reported reproducer: modifying a root evidence file in 原始资料/ must change the signature
    writeFileSync(emailFile, `${readFileSync(emailFile, 'utf8')}\n补充：竞争对手撤回报价。\n`, 'utf8')
    const afterRootMdEdit = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.notEqual(afterRootMdEdit, baseSig, 'editing 原始资料/ root .md evidence must change ledgerSignature')

    // Adjacent: .csv and .json evidence files under 原始资料/ match evidence.ts VERIFIABLE_EXTENSIONS
    const rootCsv = join(dataDir, '原始资料', '补充摘录.csv')
    writeFileSync(rootCsv, 'k,v\na,1\n', 'utf8')
    const afterCsvAdd = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.notEqual(afterCsvAdd, afterRootMdEdit, 'adding 原始资料/ root .csv must change ledgerSignature')
    writeFileSync(rootCsv, 'k,v\na,2\n', 'utf8')
    const afterCsvEdit = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.notEqual(afterCsvEdit, afterCsvAdd, 'editing 原始资料/ root .csv must change ledgerSignature')

    const rootJson = join(dataDir, '原始资料', '补充元数据.json')
    writeFileSync(rootJson, '{"note":"v1"}\n', 'utf8')
    const afterJsonAdd = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.notEqual(afterJsonAdd, afterCsvEdit, 'adding 原始资料/ root .json must change ledgerSignature')

    // Adjacent: 原始资料/L1/ nested evidence still tracked up to depth 5 below L1 (depth 6 below 原始资料)
    const l1Nested = join(dataDir, '原始资料', 'L1', 'd1', 'd2', 'd3', 'd4', 'd5')
    mkdirSync(l1Nested, { recursive: true })
    const l1Note = join(l1Nested, '2026-12-16-嵌套纪要.md')
    writeFileSync(l1Note, '# 嵌套\n\n第一版内容。\n', 'utf8')
    const afterL1Add = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.notEqual(afterL1Add, afterJsonAdd, 'adding depth-5 note under 原始资料/L1/ must change ledgerSignature')
    writeFileSync(l1Note, '# 嵌套\n\n第二版内容。\n', 'utf8')
    const afterL1Edit = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.notEqual(afterL1Edit, afterL1Add, 'editing depth-5 note under 原始资料/L1/ must change ledgerSignature')

    // Negative: symlink pointing outside dataDir is ignored safely and changes to target do not leak
    const outsideSecret = join(outside, 'secret.md')
    writeFileSync(outsideSecret, 'secret-v1\n', 'utf8')
    symlinkSync(outsideSecret, join(dataDir, '原始资料', 'escape.md'))
    const afterSymLink = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.equal(afterSymLink, afterL1Edit, 'out-of-root symlink in 原始资料/ must be skipped')
    writeFileSync(outsideSecret, 'secret-v2\n', 'utf8')
    const afterSymTargetEdit = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.equal(afterSymTargetEdit, afterL1Edit, 'editing out-of-root symlink target must not affect ledgerSignature')

    // Negative: oversized file (> 2 MiB) under 原始资料/ is skipped safely
    const bigFile = join(dataDir, '原始资料', 'huge.md')
    writeFileSync(bigFile, Buffer.alloc(2 * 1024 * 1024 + 16, 0x61))
    const afterBigAdd = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.equal(afterBigAdd, afterL1Edit, 'oversized file (> 2 MiB) under 原始资料/ must be skipped')

    // Negative: non-whitelisted extension (.pdf) is ignored safely
    const pdfFile = join(dataDir, '原始资料', '合同扫描.pdf')
    writeFileSync(pdfFile, '%PDF-1.4 dummy', 'utf8')
    const afterPdfAdd = computeLedgerSignature(dataDir, { asOf: '2026-12-17' })
    assert.equal(afterPdfAdd, afterL1Edit, 'non-whitelisted .pdf under 原始资料/ must be skipped')

    // Negative: symlinked 原始资料 directory pointing outside dataDir is ignored safely
    const symDataRoot = join(root, 'symlinked-data')
    mkdirSync(symDataRoot, { recursive: true })
    symlinkSync(outside, join(symDataRoot, '原始资料'))
    const symDirSig1 = computeLedgerSignature(symDataRoot, { asOf: '2026-12-17' })
    writeFileSync(outsideSecret, 'secret-v3\n', 'utf8')
    const symDirSig2 = computeLedgerSignature(symDataRoot, { asOf: '2026-12-17' })
    assert.equal(symDirSig1, symDirSig2, 'symlinked 原始资料 directory must fail closed')

    // Round 2 P1: 200 root junk files sorting before L1 must NOT starve 原始资料/L1/
    const starveRoot = join(root, 'starve-l1')
    mkdirSync(join(starveRoot, '原始资料', 'L1'), { recursive: true })
    for (let i = 0; i < 200; i += 1) {
      writeFileSync(join(starveRoot, '原始资料', `00-junk-${String(i).padStart(3, '0')}.txt`), `junk-${i}\n`, 'utf8')
    }
    const criticalL1 = join(starveRoot, '原始资料', 'L1', 'critical-contract.md')
    writeFileSync(criticalL1, '# 关键合同\n\n原始条款 v1\n', 'utf8')
    const starveSig1 = computeLedgerSignature(starveRoot, { asOf: '2026-12-17' })
    writeFileSync(criticalL1, '# 关键合同\n\n变更条款 v2\n', 'utf8')
    const starveSig2 = computeLedgerSignature(starveRoot, { asOf: '2026-12-17' })
    assert.notEqual(starveSig2, starveSig1, '200 root files must not starve 原始资料/L1/critical-contract.md')

    // Complementary: 150 L1 files must NOT starve 原始资料/ root evidence
    const starveL1Dir = join(root, 'starve-root')
    mkdirSync(join(starveL1Dir, '原始资料', 'L1'), { recursive: true })
    for (let i = 0; i < 150; i += 1) {
      writeFileSync(join(starveL1Dir, '原始资料', 'L1', `00-l1-${String(i).padStart(3, '0')}.md`), `l1-${i}\n`, 'utf8')
    }
    const rootEvidence = join(starveL1Dir, '原始资料', 'critical-email.md')
    writeFileSync(rootEvidence, '# 邮件\n\nv1\n', 'utf8')
    const rootSig1 = computeLedgerSignature(starveL1Dir, { asOf: '2026-12-17' })
    writeFileSync(rootEvidence, '# 邮件\n\nv2\n', 'utf8')
    const rootSig2 = computeLedgerSignature(starveL1Dir, { asOf: '2026-12-17' })
    assert.notEqual(rootSig2, rootSig1, '150 L1 files must not starve 原始资料/ root evidence')
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('BUG-452: POST /archetype-override and /reset accept validated optional asOf and match GET /snapshot signature', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-bug452-'))
  const dataDir = join(root, '生意管家')
  cpSync(DEMO, dataDir, { recursive: true })
  try {
    const routes = captureRoutes({ dataDir })
    const snapshotRoute = routes.get(HOME_PATH)!
    const saveRoute = routes.get(OVERRIDE_SAVE_PATH)!
    const resetRoute = routes.get(OVERRIDE_RESET_PATH)!

    const getSnapSig = async (asOf?: string) => {
      const url = asOf === undefined
        ? `http://localhost${HOME_PATH}`
        : `http://localhost${HOME_PATH}?asOf=${encodeURIComponent(asOf)}`
      const res = await snapshotRoute.resource!(new Request(url), OWNER)
      assert.equal(res.status, 200)
      const json = await res.json() as { ok: boolean; ledgerSignature: string }
      assert.equal(json.ok, true)
      return json.ledgerSignature
    }

    // 1. Save with query param ?asOf=2025-03-15
    const rSaveQuery = makeFakeRes()
    await saveRoute.handler!(makePostReq({
      url: `${OVERRIDE_SAVE_PATH}?asOf=2025-03-15`,
      intent: 'save-archetype-override',
      body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1400 } } },
    }), rSaveQuery, OWNER)
    assert.equal(rSaveQuery.status, 200)
    assert.equal(rSaveQuery.json().ok, true)
    assert.equal(rSaveQuery.json().ledgerSignature, await getSnapSig('2025-03-15'))

    // 2. Save with body field asOf (stripped cleanly before store validator runs)
    const rSaveBody = makeFakeRes()
    await saveRoute.handler!(makePostReq({
      url: OVERRIDE_SAVE_PATH,
      intent: 'save-archetype-override',
      body: {
        archetypeId: 'fixed-delivery',
        economics: { thresholds: { floorMarginBps: 1450 } },
        asOf: '2025-03-15',
      },
    }), rSaveBody, OWNER)
    assert.equal(rSaveBody.status, 200, `body asOf save failed: ${JSON.stringify(rSaveBody.json())}`)
    assert.equal(rSaveBody.json().ok, true)
    assert.equal(rSaveBody.json().ledgerSignature, await getSnapSig('2025-03-15'))

    // 3. Invalid asOf (query empty, query bad, body bad, body non-string, mismatched query vs body) -> 400 without mutating disk
    const overrideFile = join(dataDir, '定制叠加', 'archetypes', '01-fixed-delivery', 'economics.override.json')
    const savedBeforeInvalid = readFileSync(overrideFile, 'utf8')
    const invalidCases: Array<{ url: string; body: Record<string, unknown> }> = [
      { url: `${OVERRIDE_SAVE_PATH}?asOf=not-a-date`, body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1600 } } } },
      { url: `${OVERRIDE_SAVE_PATH}?asOf=`, body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1600 } } } },
      { url: OVERRIDE_SAVE_PATH, body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1600 } }, asOf: '2025-13-45' } },
      { url: OVERRIDE_SAVE_PATH, body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1600 } }, asOf: 20250315 } },
      { url: OVERRIDE_SAVE_PATH, body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1600 } }, asOf: '' } },
      { url: `${OVERRIDE_SAVE_PATH}?asOf=2025-03-15`, body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1600 } }, asOf: '2025-03-16' } },
    ]
    for (const bad of invalidCases) {
      const rBad = makeFakeRes()
      await saveRoute.handler!(makePostReq({ url: bad.url, intent: 'save-archetype-override', body: bad.body }), rBad, OWNER)
      assert.equal(rBad.status, 400, `expected 400 for ${JSON.stringify(bad)}`)
      assert.equal(rBad.json().ok, false)
      assert.equal(rBad.json().code, 'INVALID_AS_OF')
    }
    assert.equal(readFileSync(overrideFile, 'utf8'), savedBeforeInvalid, 'invalid asOf must not modify disk')

    // Invalid asOf on /reset must also reject with 400 before deleting override
    const rBadReset = makeFakeRes()
    await resetRoute.handler!(makePostReq({
      url: `${OVERRIDE_RESET_PATH}?asOf=bad-date`,
      intent: 'reset-archetype-override',
      body: { archetypeId: 'fixed-delivery', mode: 'reset' },
    }), rBadReset, OWNER)
    assert.equal(rBadReset.status, 400)
    assert.equal(rBadReset.json().code, 'INVALID_AS_OF')
    assert.equal(existsSync(overrideFile), true, 'invalid asOf on /reset must not delete override')

    // Round 2 P2: malformed req.url returns clean 400 INVALID_URL instead of throwing TypeError
    const rBadUrl = makeFakeRes()
    await saveRoute.handler!(makePostReq({
      url: 'http://[invalid',
      intent: 'save-archetype-override',
      body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1650 } } },
    }), rBadUrl, OWNER)
    assert.equal(rBadUrl.status, 400)
    assert.equal(rBadUrl.json().ok, false)
    assert.equal(rBadUrl.json().code, 'INVALID_URL')
    assert.equal(readFileSync(overrideFile, 'utf8'), savedBeforeInvalid, 'malformed req.url must not modify disk')

    // 4. Matching trimmed query and body asOf succeeds
    const rMatch = makeFakeRes()
    await saveRoute.handler!(makePostReq({
      url: `${OVERRIDE_SAVE_PATH}?asOf=2025-03-15`,
      intent: 'save-archetype-override',
      body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1500 } }, asOf: ' 2025-03-15 ' },
    }), rMatch, OWNER)
    assert.equal(rMatch.status, 200)
    assert.equal(rMatch.json().ledgerSignature, await getSnapSig('2025-03-15'))

    // 5. Reset with query param ?asOf=2025-03-15
    const rResetQuery = makeFakeRes()
    await resetRoute.handler!(makePostReq({
      url: `${OVERRIDE_RESET_PATH}?asOf=2025-03-15`,
      intent: 'reset-archetype-override',
      body: { archetypeId: 'fixed-delivery', mode: 'reset' },
    }), rResetQuery, OWNER)
    assert.equal(rResetQuery.status, 200)
    assert.equal(rResetQuery.json().ledgerSignature, await getSnapSig('2025-03-15'))

    // 6. Reset with body asOf matches snapshot for same asOf
    const rResetBody = makeFakeRes()
    await resetRoute.handler!(makePostReq({
      url: OVERRIDE_RESET_PATH,
      intent: 'reset-archetype-override',
      body: { archetypeId: 'fixed-delivery', mode: 'reset', asOf: '2025-03-15' },
    }), rResetBody, OWNER)
    assert.equal(rResetBody.status, 200)
    assert.equal(rResetBody.json().ledgerSignature, await getSnapSig('2025-03-15'))

    // 7. Complementary: omitted asOf continues to match default snapshot (today)
    const rDefault = makeFakeRes()
    await saveRoute.handler!(makePostReq({
      url: OVERRIDE_SAVE_PATH,
      intent: 'save-archetype-override',
      body: { archetypeId: 'fixed-delivery', economics: { thresholds: { floorMarginBps: 1420 } } },
    }), rDefault, OWNER)
    assert.equal(rDefault.status, 200)
    assert.equal(rDefault.json().ledgerSignature, await getSnapSig(undefined))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-436: DATA_EMPTY snapshot response returns valid workspaceBinding matching ok: true contract', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'deals-bug436-'))
  const namedEmpty = join(parent, '生意管家')
  const directEmpty = join(parent, 'custom-empty')
  const notDirFile = join(parent, 'not-a-dir.txt')
  mkdirSync(namedEmpty, { recursive: true })
  mkdirSync(directEmpty, { recursive: true })
  writeFileSync(notDirFile, 'file', 'utf8')
  const prevEnv = process.env.DEALS_DATA_DIR
  try {
    delete process.env.DEALS_DATA_DIR

    const namedRoutes = captureRoutes({ dataDir: namedEmpty })
    const namedRes = await namedRoutes.get(HOME_PATH)!.resource!(new Request(`http://localhost${HOME_PATH}`), OWNER)
    assert.equal(namedRes.status, 200)
    const namedPayload = await namedRes.json() as {
      ok: boolean
      code: string
      workspaceBinding?: { dataDir: string; sharedViaEnv: boolean; expectedWorkspaceDir: string; autoCreateAllowed: boolean }
    }
    assert.equal(namedPayload.ok, false)
    assert.equal(namedPayload.code, 'DATA_EMPTY')
    assert.deepEqual(namedPayload.workspaceBinding, {
      dataDir: namedEmpty,
      sharedViaEnv: true,
      expectedWorkspaceDir: parent,
      autoCreateAllowed: true,
    })

    // Direct non-生意管家 empty folder stays scoped to itself
    const directRoutes = captureRoutes({ dataDir: directEmpty })
    const directEmptyPayload = await (await directRoutes.get(HOME_PATH)!.resource!(new Request(`http://localhost${HOME_PATH}`), OWNER)).json() as {
      ok: boolean
      code: string
      workspaceBinding?: { dataDir: string; sharedViaEnv: boolean; expectedWorkspaceDir: string; autoCreateAllowed: boolean }
    }
    assert.equal(directEmptyPayload.ok, false)
    assert.equal(directEmptyPayload.code, 'DATA_EMPTY')
    assert.deepEqual(directEmptyPayload.workspaceBinding, {
      dataDir: directEmpty,
      sharedViaEnv: true,
      expectedWorkspaceDir: directEmpty,
      autoCreateAllowed: true,
    })

    // Complementary: once readable data exists, ok: true returns identical workspaceBinding
    mkdirSync(join(directEmpty, '销售'), { recursive: true })
    writeFileSync(join(directEmpty, '销售', '目标.csv'), '季度,目标金额\n2026Q4,1000000\n', 'utf8')
    const okPayload = await (await directRoutes.get(HOME_PATH)!.resource!(new Request(`http://localhost${HOME_PATH}?asOf=2026-12-17`), OWNER)).json() as {
      ok: boolean
      workspaceBinding?: { dataDir: string; sharedViaEnv: boolean; expectedWorkspaceDir: string; autoCreateAllowed: boolean }
    }
    assert.equal(okPayload.ok, true)
    assert.deepEqual(okPayload.workspaceBinding, directEmptyPayload.workspaceBinding)

    // Negative: non-existent directory and non-directory do not emit workspaceBinding
    const missingRoutes = captureRoutes({ dataDir: join(parent, 'does-not-exist') })
    const missingPayload = await (await missingRoutes.get(HOME_PATH)!.resource!(new Request(`http://localhost${HOME_PATH}`), OWNER)).json() as Record<string, unknown>
    assert.equal(missingPayload.code, 'DATA_DIR_NOT_FOUND')
    assert.equal(missingPayload.workspaceBinding, undefined)

    const notDirRoutes = captureRoutes({ dataDir: notDirFile })
    const notDirPayload = await (await notDirRoutes.get(HOME_PATH)!.resource!(new Request(`http://localhost${HOME_PATH}`), OWNER)).json() as Record<string, unknown>
    assert.equal(notDirPayload.code, 'DATA_DIR_NOT_DIRECTORY')
    assert.equal(notDirPayload.workspaceBinding, undefined)
  } finally {
    if (prevEnv === undefined) delete process.env.DEALS_DATA_DIR
    else process.env.DEALS_DATA_DIR = prevEnv
    rmSync(parent, { recursive: true, force: true })
  }
})
