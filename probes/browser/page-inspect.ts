#!/usr/bin/env node
/**
 * Inspect the real Business butler page in a throwaway harness or an existing
 * harness URL. Exports `inspectPage()` so `page-states.ts` can share a single
 * reusable harness profile across fixtures without redundant setups.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createCdpPage, runHarnessSetup, startIsolatedHarness, type IsolatedHarnessHandle } from '../shared/cdp-driver.ts'
import { diagnoseAccessFailure, redactToken } from '../shared/page-diagnostics.ts'
import { PageRuntimeGuard, RELEVANT_CONSOLE_ERROR_RE } from '../shared/page-runtime-guard.ts'
import { dismissWelcomeNotice, welcomeNoticeAcknowledged } from '../shared/page-welcome.ts'
import {
  assertEvidenceSurvivedCleanup,
  captureScratchDirs,
  REPO_ROOT,
  tailRedacted,
} from '../shared/runtime-fixture.ts'
import { waitFor, waitForDom, waitForFrames } from '../shared/wait-for.ts'

const harnessTool = join(REPO_ROOT, 'tools', 'harness', 'harness.ts')
const demoDataDir = join(REPO_ROOT, 'deals-workspace', '生意管家')
const DEFAULT_PROFILE = 'page-inspect'
const FIXTURE_NAMES = new Set(['demo', 'empty-dir', 'missing-dir', 'missing-opportunities', 'missing-quotes', 'imperfect-reality'])

export interface ReusableHarnessProfile {
  readonly home: string
  readonly profile: string
  readonly env: NodeJS.ProcessEnv
}

export interface InspectPageOptions {
  readonly fixture?: string
  readonly dataDir?: string
  readonly demo?: boolean
  readonly url?: string
  readonly screenshotDir?: string
  readonly expect?: readonly string[]
  readonly reject?: readonly string[]
  readonly expectAfter?: readonly string[]
  readonly rejectAfter?: readonly string[]
  readonly expandAll?: boolean
  readonly offlineRefresh?: boolean
  readonly timeoutMs?: number
  readonly reusableProfile?: ReusableHarnessProfile
}

export interface InspectPageReport {
  readonly fixture: string
  readonly demo: boolean
  readonly expandedAll: boolean
  readonly action: 'offline-refresh' | null
  readonly expectationsFailed: string[]
  readonly initialText: string
  readonly afterText: string | null
  readonly screenshots: string[]
  readonly exceptions: string[]
}

function prepareFixture(name: string, dataRoot: string, root: string): { dataDir: string; demo: boolean } {
  if (name === 'demo') return { dataDir: demoDataDir, demo: true }
  if (name === 'empty-dir') {
    mkdirSync(dataRoot, { recursive: true })
    return { dataDir: dataRoot, demo: false }
  }
  if (name === 'missing-dir') return { dataDir: join(root, 'missing', '生意管家'), demo: false }
  cpSync(demoDataDir, dataRoot, { recursive: true })
  if (name === 'imperfect-reality') {
    mkdirSync(join(dataRoot, '财务'), { recursive: true })
    writeFileSync(
      join(dataRoot, '财务', '应收对账.csv'),
      '期间,来源系统,会计应收余额,备注\n2026Q4,金蝶云星空,2450000,双轨对账演示\n',
      'utf8',
    )
    mkdirSync(join(dataRoot, '原始资料', 'L1'), { recursive: true })
    writeFileSync(
      join(dataRoot, '原始资料', 'L1', '来源状态.json'),
      JSON.stringify({ source: '邮箱与会议纪要导出', lastSyncAt: '2026-12-09T09:00:00Z', lastCoveredDate: '2026-12-09' }),
      'utf8',
    )
    return { dataDir: dataRoot, demo: false }
  }
  const remove = name === 'missing-opportunities'
    ? ['销售/商机表.csv', '销售/商机表.xlsx']
    : ['报价/报价单.csv', '报价/报价单.xlsx']
  for (const file of remove) rmSync(join(dataRoot, file), { force: true })
  return { dataDir: dataRoot, demo: false }
}

export async function inspectPage(options: InspectPageOptions): Promise<InspectPageReport> {
  const timeoutMs = options.timeoutMs ?? 120_000
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('--timeout-ms 必须是正数毫秒')
  }
  const fixtureName = options.fixture ?? (options.dataDir === undefined && options.url === undefined ? 'demo' : undefined)
  if (fixtureName !== undefined && !FIXTURE_NAMES.has(fixtureName)) {
    throw new Error(`未知 fixture：${fixtureName}（可用：${[...FIXTURE_NAMES].join(', ')}）`)
  }

  const root = mkdtempSync(join(tmpdir(), 'deals-page-inspect-'))
  const ownProfile = options.reusableProfile === undefined
  const home = options.reusableProfile?.home ?? join(root, 'home')
  const profile = options.reusableProfile?.profile ?? DEFAULT_PROFILE
  const dataRoot = join(root, 'data')
  const capturedEvidenceFiles: string[] = []
  let harness: IsolatedHarnessHandle | null = null

  try {
    const fixture = fixtureName === undefined
      ? (options.dataDir === undefined ? null : { dataDir: resolve(options.dataDir), demo: options.demo === true })
      : prepareFixture(fixtureName, dataRoot, root)
    const dataDir = fixture?.dataDir
    const demo = fixture?.demo === true
    const environment: NodeJS.ProcessEnv = {
      ...(options.reusableProfile?.env ?? process.env),
      DSH_HOME: home,
      ...(dataDir === undefined ? {} : { DEALS_DATA_DIR: dataDir }),
      ...(dataDir === undefined ? {} : { DEALS_DEMO: demo ? '1' : '0' }),
    }

    let url = options.url
    if (url === undefined) {
      if (ownProfile) {
        if (!existsSync(harnessTool)) throw new Error(`缺少 ${harnessTool}`)
        runHarnessSetup({ home, profile, env: environment })
      }
      harness = await startIsolatedHarness({ home, profile, env: environment, timeoutMs })
      url = harness.url
    }

    let expectingOfflineFailure = false
    const runtimeGuard = new PageRuntimeGuard({
      consoleErrorFilter: (text) => RELEVANT_CONSOLE_ERROR_RE.test(text),
      httpErrorFilter: (reqUrl) => !expectingOfflineFailure && reqUrl.includes('/deals-butler/'),
      redact: redactToken,
    })
    const page = await createCdpPage({
      chromeDirPrefix: 'deals-page-inspect-chrome-',
      width: 1440,
      height: 1000,
      runtimeGuard,
      screenshotDir: options.screenshotDir ? resolve(options.screenshotDir) : null,
    })
    let initialText = ''
    let afterText: string | null = null
    const screenshots: string[] = []
    try {
      const dismissWelcome = () => dismissWelcomeNotice(
        page.evaluate,
        options.url === undefined
          ? { acknowledged: () => welcomeNoticeAcknowledged(home, profile) }
          : {},
      )

      const navigation = await page.send('Page.navigate', { url })
      const navError = navigation.result?.errorText
      if (typeof navError === 'string' && navError !== '') {
        throw new Error(`打开 URL 失败：${navError}`)
      }
      let text = ''
      const pageWaitMs = Math.max(15_000, Math.min(timeoutMs, 60_000))
      const settleWaitMs = Math.max(15_000, Math.min(timeoutMs, 45_000))
      try {
        await waitFor(
          async () => {
            text = await page.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
            const diagnosis = diagnoseAccessFailure(text)
            if (diagnosis !== undefined) throw new Error(diagnosis)
            return text.includes('Business butler') || text.includes("This week's three questions") || text.includes('生意管家')
          },
          { timeoutMs: pageWaitMs, intervalMs: 250, label: '生意管家 page load' },
        )
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (!msg.startsWith('waitFor:')) throw err
      }
      if (!text.includes('Business butler') && !text.includes("This week's three questions") && !text.includes('生意管家')) {
        throw new Error(`页面没有进入生意管家：\n${tailRedacted(text)}`)
      }
      await dismissWelcome()
      await waitForFrames(page.evaluate, 3)
      await dismissWelcome()
      await waitForDom(
        page.evaluate,
        `(() => {
          const mounted = Boolean(document.querySelector('[data-testid="v8-deal-board"], [data-testid="v8-day0-coldstart"], .dbt-root'));
          const body = document.body?.innerText ?? '';
          return mounted && !body.includes('正在读取本地数据') && !body.includes('Reading local data')
            && !body.includes('读取中…') && !body.includes('Loading…');
        })()`,
        { timeoutMs: settleWaitMs, intervalMs: 250, label: 'page-inspect loading settle' },
      )
      const EXPAND_ALL_EXPR = `(() => {
        for (const button of document.querySelectorAll('button.dbt-expand-btn[aria-expanded="false"]')) button.click();
        for (const details of document.querySelectorAll('details')) details.open = true;
        return true;
      })()`
      if (options.expandAll === true) {
        await page.evaluate(EXPAND_ALL_EXPR)
        await waitForFrames(page.evaluate, 3)
      }
      if (options.expect !== undefined && options.expect.length > 0) {
        const expectedJson = JSON.stringify(options.expect)
        await waitForDom(
          page.evaluate,
          `(() => {
            ${options.expandAll === true ? 'for (const button of document.querySelectorAll(\'button.dbt-expand-btn[aria-expanded="false"]\')) button.click(); for (const details of document.querySelectorAll(\'details\')) details.open = true;' : ''}
            const body = document.body?.innerText ?? '';
            return ${expectedJson}.every((n) => body.includes(n));
          })()`,
          { timeoutMs: 20_000, intervalMs: 250, label: 'expected text' },
        )
      }
      initialText = await page.evaluate<string>('document.body?.innerText ?? ""')
      const homeShot = await page.screenshot('home.png')
      if (homeShot !== undefined) screenshots.push(homeShot)
      if (options.offlineRefresh === true) {
        expectingOfflineFailure = true
        try {
          await page.send('Network.emulateNetworkConditions', {
            offline: true,
            latency: 0,
            downloadThroughput: 0,
            uploadThroughput: 0,
          })
          await waitForFrames(page.evaluate, 2)
          const clicked = await page.evaluate<boolean>(`(() => {
            const button = [...document.querySelectorAll('button')].find((element) => ['Refresh', '重新读取'].includes((element.textContent || '').trim()));
            if (!button) return false;
            button.click();
            return true;
          })()`)
          if (clicked !== true) throw new Error('页面没有找到 Refresh 按钮')
          await waitForDom(
            page.evaluate,
            `(() => {
              const body = document.body?.innerText ?? '';
              const expected = ${JSON.stringify(options.expectAfter ?? [])};
              if (expected.length > 0 && expected.every((n) => body.includes(n))) return true;
              return /Could not|刷新失败|未读取|离线|连接失败|network|fetch/i.test(body);
            })()`,
            { timeoutMs: 10_000, intervalMs: 150, label: 'offline refresh outcome' },
          )
          await dismissWelcome()
          afterText = await page.evaluate<string>('document.body?.innerText ?? ""')
          const afterShot = await page.screenshot('after-refresh.png')
          if (afterShot !== undefined) screenshots.push(afterShot)
          await page.send('Network.emulateNetworkConditions', {
            offline: false,
            latency: 0,
            downloadThroughput: -1,
            uploadThroughput: -1,
          })
        } finally {
          expectingOfflineFailure = false
        }
      }
    } finally {
      await page.close()
    }

    const runtimeIssues = runtimeGuard.list().map((issue) => `${issue.kind}: ${issue.text}`)
    const failures: string[] = []
    for (const needle of options.expect ?? []) if (!initialText.includes(needle)) failures.push(`缺少期望文本：${needle}`)
    for (const needle of options.reject ?? []) if (initialText.includes(needle)) failures.push(`出现了禁止文本：${needle}`)
    for (const needle of options.expectAfter ?? []) if (afterText === null || !afterText.includes(needle)) failures.push(`操作后缺少期望文本：${needle}`)
    for (const needle of options.rejectAfter ?? []) if (afterText !== null && afterText.includes(needle)) failures.push(`操作后出现禁止文本：${needle}`)
    if (runtimeIssues.length > 0) failures.push(`页面运行态异常：${runtimeIssues.join('; ')}`)

    capturedEvidenceFiles.push(...screenshots)
    return {
      fixture: options.url === undefined ? (fixtureName ?? 'custom-data-dir') : 'live-url',
      demo,
      expandedAll: options.expandAll === true,
      action: options.offlineRefresh === true ? 'offline-refresh' : null,
      expectationsFailed: failures,
      initialText,
      afterText,
      screenshots,
      exceptions: runtimeIssues,
    }
  } finally {
    const scratchSnapshot = captureScratchDirs([root])
    try {
      await harness?.stop()
    } catch { /* ensure temp cleanup still runs */ }
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    } catch {
      // OS temp area fallback
    }
    if (capturedEvidenceFiles.length > 0) {
      assertEvidenceSurvivedCleanup(capturedEvidenceFiles, scratchSnapshot)
    }
  }
}

async function runCli(): Promise<void> {
  const parsed = parseArgs({
    args: process.argv.slice(2),
    options: {
      fixture: { type: 'string' },
      'data-dir': { type: 'string' },
      demo: { type: 'boolean' },
      url: { type: 'string' },
      'screenshot-dir': { type: 'string' },
      expect: { type: 'string', multiple: true },
      reject: { type: 'string', multiple: true },
      'expect-after': { type: 'string', multiple: true },
      'reject-after': { type: 'string', multiple: true },
      'expand-all': { type: 'boolean' },
      'offline-refresh': { type: 'boolean' },
      'timeout-ms': { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: false,
  })

  if (parsed.values.help === true) {
    console.log('用法：node probes/browser/page-inspect.ts [--fixture <demo|empty-dir|missing-dir|missing-opportunities|missing-quotes|imperfect-reality> | --data-dir <dir> | --url <url>] [--demo] [--expand-all] [--expect <text>]... [--reject <text>]... [--offline-refresh] [--expect-after <text>]... [--screenshot-dir <dir>] [--json]')
    process.exit(0)
  }

  const values = parsed.values
  if (values.url !== undefined && (values.fixture !== undefined || values['data-dir'] !== undefined || values.demo === true)) {
    console.error('--url 不能和 --fixture/--data-dir/--demo 同时使用')
    process.exit(2)
  }
  if (values.fixture !== undefined && values['data-dir'] !== undefined) {
    console.error('--fixture 不能和 --data-dir 同时使用')
    process.exit(2)
  }
  if ((values['expect-after'] !== undefined || values['reject-after'] !== undefined) && values['offline-refresh'] !== true) {
    console.error('--expect-after/--reject-after 需要配合 --offline-refresh')
    process.exit(2)
  }
  const timeoutMs = Number(values['timeout-ms'] ?? 120000)
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    console.error('--timeout-ms 必须是正数毫秒')
    process.exit(2)
  }

  const report = await inspectPage({
    fixture: values.fixture,
    dataDir: values['data-dir'],
    demo: values.demo,
    url: values.url,
    screenshotDir: values['screenshot-dir'],
    expect: values.expect,
    reject: values.reject,
    expectAfter: values['expect-after'],
    rejectAfter: values['reject-after'],
    expandAll: values['expand-all'],
    offlineRefresh: values['offline-refresh'],
    timeoutMs,
  })

  if (values.json === true) console.log(JSON.stringify(report, null, 2))
  else {
    console.log(`page-inspect: ${report.fixture}${report.action === null ? '' : ` (${report.action})`}; expectations ${report.expectationsFailed.length === 0 ? 'ok' : 'FAILED'}`)
    console.log('=== initial body ===')
    console.log(report.initialText)
    if (report.afterText !== null) {
      console.log('=== after action body ===')
      console.log(report.afterText)
    }
    if (report.screenshots.length > 0) console.log(`screenshots: ${report.screenshots.join(', ')}`)
    for (const failure of report.expectationsFailed) console.error(`✗ ${failure}`)
  }
  if (report.expectationsFailed.length > 0) process.exitCode = 1
}

const invokedAsScript = (() => {
  if (process.argv[1] === undefined) return false
  const argvPath = resolve(process.argv[1])
  const selfPath = fileURLToPath(import.meta.url)
  if (argvPath === selfPath) return true
  try {
    return realpathSync(argvPath) === realpathSync(selfPath)
  } catch {
    return false
  }
})()
if (invokedAsScript) {
  runCli().catch((error) => {
    console.error(`page-inspect: failed — ${redactToken(error instanceof Error ? error.message : String(error))}`)
    process.exitCode = 1
  })
}
