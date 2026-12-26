import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply, EVIDENCE_PATH, HOME_PATH } from '../../packages/dsh-deals-butler/src/host/index.ts'

const DEMO = fileURLToPath(new URL('../../deals-workspace/生意管家/', import.meta.url))
const OWNER = { principal: { kind: 'owner' } }

function captureRoutes(config: Record<string, unknown> = {}) {
  const routes = new Map<string, any>()
  const warnings: string[] = []
  const ctx = {
    logger: { warn: (msg: string) => warnings.push(msg) },
    effect(fn: () => unknown) { fn() },
    inject() {},
    webServer: {
      register(route: any) {
        routes.set(route.path, route)
        return () => {}
      },
    },
  }
  apply(ctx, config)
  return { routes, warnings }
}

test('malformed readonly-guard-policy.json and hybrid mapping emit warnings while ENOENT stays silent', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-host-obs-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(DEMO, dataDir, { recursive: true })

    // Baseline: absent optional files (ENOENT) produce zero warnings
    const clean = captureRoutes({ dataDir })
    const cleanRes = await clean.routes.get(HOME_PATH).resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), OWNER)
    assert.equal(cleanRes.status, 200)
    const cleanJson = await cleanRes.json()
    assert.equal(cleanJson.ok, true)
    assert.equal(clean.warnings.length, 0, `ENOENT should not warn, got: ${JSON.stringify(clean.warnings)}`)
    assert.equal((cleanJson.hybridSources?.warnings ?? []).length, 0)

    // Corrupt guard policy + corrupt mapping JSON: must surface structured warnings and call logger.warn
    writeFileSync(join(dataDir, 'readonly-guard-policy.json'), '{not-valid-json', 'utf8')
    writeFileSync(join(dataDir, '数据源映射.json'), '{not-valid-json', 'utf8')
    const corrupt = captureRoutes({ dataDir })
    const corruptRes = await corrupt.routes.get(HOME_PATH).resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), OWNER)
    assert.equal(corruptRes.status, 200)
    const corruptJson = await corruptRes.json()
    assert.equal(corruptJson.ok, true)
    assert.ok(corrupt.warnings.length >= 2, `corrupt optional JSON must invoke ctx.logger.warn for both files, got: ${JSON.stringify(corrupt.warnings)}`)
    assert.ok(Array.isArray(corruptJson.hybridSources?.warnings) && corruptJson.hybridSources.warnings.length >= 2, `corrupt optional JSON must populate hybridSources.warnings for both files, got: ${JSON.stringify(corruptJson.hybridSources)}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('SNAPSHOT_FAILED responses on snapshot and evidence routes redact secrets from error messages', async () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-host-redact-'))
  try {
    const dataDir = join(root, '生意管家')
    cpSync(DEMO, dataDir, { recursive: true })
    const secret = 'sk-1234567890abcdef1234'
    const badRules = JSON.stringify({ quote: { targetGrossMarginBps: `invalid-${secret}` } })
    writeFileSync(join(dataDir, '规则.json'), badRules, 'utf8')
    const { routes } = captureRoutes({ dataDir })

    const snapRes = await routes.get(HOME_PATH).resource(new Request('http://localhost/deals-butler/snapshot?asOf=2026-12-17'), OWNER)
    const snapText = await snapRes.text()
    assert.equal(snapText.includes(secret), false, `snapshot response leaked secret: ${snapText}`)

    const evRes = await routes.get(EVIDENCE_PATH).resource(new Request('http://localhost/deals-butler/evidence?id=ev_0123456789abcdef0123&asOf=2026-12-17'), OWNER)
    const evText = await evRes.text()
    assert.equal(evText.includes(secret), false, `evidence response leaked secret: ${evText}`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
