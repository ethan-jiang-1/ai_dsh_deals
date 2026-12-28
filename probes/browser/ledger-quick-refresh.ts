#!/usr/bin/env node
/**
 * Repro: the standalone ledger dock's quick-refresh button must refresh both
 * the fusion snapshot and HomeView's `state.data`.
 *
 * Run: node probes/browser/ledger-quick-refresh.ts
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCdpPage, runHarnessSetup, startIsolatedHarness, type IsolatedHarnessHandle } from '../shared/cdp-driver.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { dismissWelcomeNotice, welcomeNoticeAcknowledged } from '../shared/page-welcome.ts'
import { REPO_ROOT, tailRedacted } from '../shared/runtime-fixture.ts'
import { waitFor, waitForDom, waitForFrames } from '../shared/wait-for.ts'

const demoDataDir = join(REPO_ROOT, 'deals-workspace', '生意管家')
const probeScratchParent = join(REPO_ROOT, 'runtime', 'probes')
mkdirSync(probeScratchParent, { recursive: true })
const root = mkdtempSync(join(probeScratchParent, 'tmp-quick-refresh-'))
const home = join(root, 'home')
const dataDir = join(root, 'data')
const profile = 'page-e2e-hunt'
cpSync(demoDataDir, dataDir, { recursive: true })

const env: NodeJS.ProcessEnv = {
  ...process.env,
  DSH_HOME: home,
  DEALS_DATA_DIR: dataDir,
  DEALS_DEMO: '0',
}

const harnessRef: { current: IsolatedHarnessHandle | null } = { current: null }

function must(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

async function main(): Promise<void> {
  runHarnessSetup({ home, profile, env, label: 'harness setup failed' })
  harnessRef.current = await startIsolatedHarness({ home, profile, env, timeoutMs: 120_000 })

  const page = await createCdpPage({
    chromeDirPrefix: 'deals-quick-refresh-chrome-',
    width: 1440,
    height: 1000,
  })
  try {
    const bodyText = () => page.evaluate<string>('document.body?.innerText ?? ""')
    const homeText = () => page.evaluate<string>('document.querySelector(".dbt-page")?.innerText ?? ""')
    const dismissWelcome = () => dismissWelcomeNotice(page.evaluate, {
      acknowledged: () => welcomeNoticeAcknowledged(home, profile),
    })

    await page.send('Page.navigate', { url: harnessRef.current.url })
    await waitForDom(
      page.evaluate,
      `(() => { const text = document.body?.innerText ?? ''; return text.includes('眼前生意盘') || text.includes('Deals at a glance') || text.includes('本周三问') || text.includes("This week's three questions"); })()`,
      { timeoutMs: 30_000, intervalMs: 250, label: 'home heading' },
    ).catch(() => {})
    await dismissWelcome()
    await waitForFrames(page.evaluate, 3)
    await dismissWelcome()
    await waitForDom(
      page.evaluate,
      `(() => { const text = document.body?.innerText ?? ''; return !text.includes('正在读取本地数据') && !text.includes('Reading local data'); })()`,
      { timeoutMs: 20_000, intervalMs: 250, label: 'initial snapshot loaded' },
    ).catch(() => {})

    const initial = await bodyText()
    must(
      initial.includes('眼前生意盘') || initial.includes('Deals at a glance'),
      `page did not reach the V8.2 home deal board:\n${tailRedacted(initial)}`,
    )
    const dock = await page.evaluate<{ present: boolean; label?: string | null; disabled?: boolean }>(`(() => {
      const button = document.querySelector('[data-testid="deals-ledger-quick-refresh"]');
      return button ? { present: true, label: button.getAttribute('aria-label'), disabled: button.disabled } : { present: false };
    })()`)
    must(dock.present === true, `ledger quick refresh button is not on the page: ${JSON.stringify(dock)}`)
    const topbar = await page.evaluate<{ present: boolean; label?: string }>(`(() => {
      const button = document.querySelector('button.dbt-refresh');
      return button ? { present: true, label: (button.textContent || '').trim() } : { present: false };
    })()`)
    must(topbar.present === true, 'top-bar refresh button is not on the page')

    const marker = '快刷新哨兵-名'
    const oppFile = join(dataDir, '销售', '商机表.csv')
    const before = readFileSync(oppFile, 'utf8')
    must(before.includes('江北机场智慧运维一期'), 'demo fixture changed; expected 江北机场智慧运维一期')
    writeFileSync(oppFile, before.replace('江北机场智慧运维一期', marker), 'utf8')
    must(!initial.includes(marker), 'marker unexpectedly already on the page')

    await page.evaluate(`document.querySelector('[data-testid="deals-ledger-quick-refresh"]').click(); true`)
    await waitFor(
      async () => (await homeText()).includes(marker),
      { timeoutMs: 15_000, intervalMs: 250, label: `quick refresh marker ${marker}` },
    ).catch(() => {})
    const afterQuick = await homeText()
    const afterQuickBody = await bodyText()
    const quickChanged = afterQuick.includes(marker)
    console.log(`ledger quick refresh: marker visible in .dbt-page after click = ${quickChanged} (whole body: ${afterQuickBody.includes(marker)})`)
    if (!quickChanged) {
      console.log('after quick refresh still shows old name:', afterQuick.includes('江北机场智慧运维一期'))
      console.log('runtime issues:', JSON.stringify(page.runtimeGuard.list()))
      console.log(`FAIL: the ledger dock quick-refresh button (aria-label=${JSON.stringify(dock.label)}) left the three-question answers on the stale snapshot`)
      console.log(`repro: node probes/browser/ledger-quick-refresh.ts → exit 1: AssertionError: quick refresh did not update HomeView (marker "${marker}" absent)`)
      process.exitCode = 1
      return
    }
    await page.evaluate(`document.querySelector('button.dbt-refresh').click(); true`)
    await waitFor(
      async () => (await homeText()).includes(marker),
      { timeoutMs: 15_000, intervalMs: 250, label: `topbar refresh marker ${marker}` },
    ).catch(() => {})
    const afterTop = await homeText()
    console.log(`topbar refresh after quick: marker visible = ${afterTop.includes(marker)}`)
    page.runtimeGuard.assertClean('ledger-quick-refresh')
    console.log('PASS: quick refresh updated the three-question answers')
  } finally {
    await page.close()
  }
}

try {
  await main()
} catch (error) {
  console.error(`repro-ledger-quick-refresh: failed — ${redactToken(error instanceof Error ? error.message : String(error))}`)
  process.exitCode = 1
} finally {
  await harnessRef.current?.stop()
  try { rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }) } catch { /* OS temp fallback */ }
}
