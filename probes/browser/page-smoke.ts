#!/usr/bin/env node
/**
 * Repeatable real-page probe against the isolated harness.
 *
 * It creates a throwaway DSH_HOME/profile with tools/harness/harness.ts, starts it
 * through the same start command as the owner (tools/harness/harness.ts start), opens
 * the printed URL in a throwaway headless Chrome profile, dismisses the preview
 * notice, and asserts that the Business butler panel is already the landing
 * view without clicking the sidebar and without a credentials onboarding modal
 * blocking it. It then checks that the panel renders the demo snapshot. It
 * never uses the user's browser profile or a shared/global DSH profile, and it
 * redacts the harness token from logs. It proves "the page opens and renders";
 * it is not a visual design or usability acceptance.
 *
 * With --url <url> it does not create or start a harness: it verifies that
 * already-running URL's landing page (the start-page checks, data drawer and
 * snapshot API; the risk/evidence fixture walkthrough stays with the isolated
 * run). The URL's token is never written down; output still redacts it.
 *
 *   pnpm probe:page
 *   pnpm probe:page --url 'http://127.0.0.1:<port>/?token=...'   # verify a live harness URL
 *   pnpm probe:page --url '<url>' --screenshot-dir /tmp/shots   # + PNG evidence for the live page
 *   pnpm probe:page -- --keep
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createCdpPage, runHarnessSetup, startIsolatedHarness, type CdpMessage, type IsolatedHarnessHandle } from '../shared/cdp-driver.ts'
import { diagnoseAccessFailure, isClientAbortedRequest, parsePageProbeOptions, redactToken } from '../shared/page-diagnostics.ts'
import { PageRuntimeGuard } from '../shared/page-runtime-guard.ts'
import { dismissWelcomeNotice, welcomeNoticeAcknowledged } from '../shared/page-welcome.ts'
import { assertEvidenceSurvivedCleanup, captureScratchDirs, findChromePath, REPO_ROOT as repoRoot, tailRedacted, type CapturedScratchDir } from '../shared/runtime-fixture.ts'
import { waitFor, waitForDom, waitForFrames } from '../shared/wait-for.ts'

const harnessTool = join(repoRoot, 'tools', 'harness', 'harness.ts')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const explicitDataDir = process.env.PAGE_SMOKE_DATA_DIR?.trim()
const profile = 'business-butler-page-smoke'
const options = parsePageProbeOptions(process.argv.slice(2))
const keep = options.keep
const liveUrl = options.url
const screenshotDir = options.screenshotDir ?? (process.env.PAGE_SMOKE_SCREENSHOT_DIR?.trim() || null)
const timeoutMs = Number(process.env.PAGE_SMOKE_TIMEOUT_MS ?? 90000)
const root = mkdtempSync(join(tmpdir(), 'deals-page-smoke-'))
const home = join(root, 'home')
// Copy demo fixtures into a throwaway temp dir for isolated runs so live Studio
// Save/Reset assertions NEVER mutate the repository's tracked demo workspace.
const tempDataDir = join(root, 'data')
const dataDir = explicitDataDir || (liveUrl === undefined ? tempDataDir : demoDataDir)
if (!explicitDataDir && liveUrl === undefined) {
  cpSync(demoDataDir, tempDataDir, { recursive: true })
}
const env = { ...process.env, DSH_HOME: home, DEALS_DATA_DIR: dataDir, DEALS_DEMO: '1' }

let harness: IsolatedHarnessHandle | null = null
let failure: unknown = null
const savedScreenshots: string[] = []
let capturedScratches: CapturedScratchDir[] = captureScratchDirs([root])

function redact(text: unknown): string {
  return redactToken(String(text))
}

function tail(text: unknown, lines = 30): string {
  return tailRedacted(String(text), lines)
}

function chromePath(): string | null {
  return findChromePath()
}

async function stopServer(): Promise<void> {
  await harness?.stop()
}

async function main() {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('PAGE_SMOKE_TIMEOUT_MS 必须是正数毫秒')
  const chromeBinary = chromePath()
  if (chromeBinary === null) throw new Error('找不到 Chrome；设置 CHROME_PATH 后重试')

  let url: string
  if (liveUrl === undefined) {
    if (!existsSync(harnessTool)) throw new Error(`缺少 ${harnessTool}`)
    runHarnessSetup({ home, profile, env })
    harness = await startIsolatedHarness({ home, profile, env, timeoutMs })
    url = harness.url
  } else {
    let parsed: URL
    try {
      parsed = new URL(liveUrl)
    } catch {
      throw new Error('--url 不是合法的 URL')
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('--url 必须是 http(s) URL')
    url = liveUrl
  }

  const runtimeGuard = new PageRuntimeGuard({
    consoleErrorFilter: (text) => /deals-butler|dsh-deals-butler|ERR_MODULE_NOT_FOUND|slot|Cannot read properties/i.test(text),
    httpErrorFilter: (reqUrl) => reqUrl.includes('/deals-butler/'),
  })
  const apiResponses: Array<{ url: string; status: number }> = []
  const networkFailures: Array<{ url: string; error: string }> = []
  const requestUrls = new Map<string, string>()
  const pageHandle = await createCdpPage({
    chromeBinary,
    chromeDirPrefix: 'deals-page-chrome-',
    runtimeGuard,
    enableDomains: false,
    screenshotDir,
    forbiddenScratchDirs: [root],
    onEvent: (message: CdpMessage) => {
      const params = message.params
      if (message.method === 'Network.requestWillBeSent') {
        const req = params?.request as { url?: unknown } | undefined
        const reqUrl = req?.url
        if (typeof reqUrl === 'string' && reqUrl.includes('/deals-butler/') && typeof params?.requestId === 'string') {
          requestUrls.set(params.requestId, reqUrl)
        }
      }
      if (message.method === 'Network.responseReceived') {
        const resp = params?.response as { url?: unknown; status?: unknown } | undefined
        if (typeof resp?.url === 'string' && resp.url.includes('/deals-butler/') && typeof resp.status === 'number') {
          apiResponses.push({ url: resp.url, status: resp.status })
        }
      }
      if (message.method === 'Network.loadingFailed') {
        const reqId = typeof params?.requestId === 'string' ? params.requestId : ''
        const reqUrl = requestUrls.get(reqId)
        if (typeof reqUrl === 'string' && reqUrl.includes('/deals-butler/')) {
          if (!isClientAbortedRequest(params?.errorText, params?.canceled)) {
            networkFailures.push({ url: reqUrl, error: typeof params?.errorText === 'string' ? params.errorText : 'unknown' })
          }
        }
      }
    },
  })
  capturedScratches = captureScratchDirs([root, pageHandle.chromeDir])
  const send = pageHandle.send
  const evaluate = pageHandle.evaluate

  try {
  const pageSmokeTotalMs = Math.max(30_000, Number(process.env.PAGE_SMOKE_TIMEOUT_MS ?? 90_000) || 90_000)
  const capWait = (ms: number): number => Math.min(ms, Math.max(4_000, Math.floor(pageSmokeTotalMs * 0.5)))
  async function waitForText(needles: readonly string[], attempts = 24): Promise<string> {
    let text = ''
    await waitFor(
      async () => {
        text = await evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
        return needles.some((needle) => text.includes(needle))
      },
      { timeoutMs: capWait(attempts * 350), intervalMs: 250, label: `text ${JSON.stringify(needles)}` },
    )
    return text
  }

  async function screenshot(name: string): Promise<void> {
    const outPath = await pageHandle.screenshot(name)
    if (outPath !== undefined) savedScreenshots.push(outPath)
  }

  async function clickButton(labels: readonly string[]): Promise<boolean> {
    return evaluate<boolean>(`(() => {
      const labels = ${JSON.stringify(labels)};
      const button = [...document.querySelectorAll('button, a, [role="button"]')]
        .find((element) => labels.includes((element.textContent || '').trim()));
      if (!button) return false;
      button.click();
      return true;
    })()`)
  }

  async function closeDrawer() {
    return evaluate<boolean>(`(() => {
      const topCandidates = [...document.querySelectorAll('.dbt-drawer button[aria-label], .dbt-workbench-dock button[aria-label]')]
        .filter((element) => ['Close', '关闭'].includes((element.getAttribute('aria-label') || '').trim()));
      const allCandidates = [...document.querySelectorAll('button')]
        .filter((element) => ['Close', '关闭'].includes((element.getAttribute('aria-label') || '').trim()));
      const button = topCandidates.at(-1) ?? allCandidates.at(-1);
      if (!button) return false;
      button.click();
      return true;
    })()`)
  }

  async function assertNoOnboarding() {
    const text = await evaluate<string>('document.body?.innerText ?? ""')
    const blocked = text.includes('Sign in to your DeepSeek account or add an API Key')
      || text.includes('登录 DeepSeek 账号，或添加 API Key')
      || text.includes('Get started') && text.includes('Add API Key')
      || text.includes('开始使用') && text.includes('添加 API Key')
    if (blocked) throw new Error('启动后出现模型登录引导，挡住了生意管家启动页')
  }

  async function dismissWelcome() {
    await dismissWelcomeNotice(evaluate, liveUrl === undefined
      ? { acknowledged: () => welcomeNoticeAcknowledged(home, profile) }
      : {})
  }

  // The launch URL is also clicked from another local DSH Web page (another
  // port). Firefox labels that link click same-site and the token exchange's
  // 303 cross-site, which used to hit DSH's Host/Origin fence (403 forbidden).
  // The host answers that one shape with a same-origin bootstrap; exercise it
  // in the real browser before the direct-open checks below.
  async function enterFromCrossSiteLink(targetUrl: string) {
    const escaped = targetUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
    const html = '<!doctype html><meta charset="utf-8"><title>chat-like page</title>'
      + `<h1>chat-like page</h1><a id="link" href="${escaped}">open harness</a>`
    const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html)
    const navigation = await send('Page.navigate', { url: dataUrl })
    if (typeof navigation.result?.errorText === 'string' && navigation.result.errorText !== '') {
      throw new Error(`打开跨站入口测试页失败：${navigation.result.errorText}`)
    }
    const clicked = await waitFor(
      () => evaluate<boolean>(`(() => {
        const link = document.getElementById('link');
        if (!link) return false;
        link.click();
        return true;
      })()`).catch(() => false),
      { timeoutMs: 4000, intervalMs: 100, label: 'cross-site launch link' },
    ).catch(() => false)
    if (!clicked) throw new Error('跨站入口测试页没有可点击的启动链接')
    let text = ''
    const landed = await waitFor(
      async () => {
        text = await evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
        const failure = diagnoseAccessFailure(text)
        if (failure !== undefined) throw new Error(`从另一个本地页面点击启动 URL 没有进入生意管家：${failure}`)
        return (
          text.includes('眼前生意盘')
          || text.includes('Deals at a glance')
          || text.includes('在谈待拍板')
          || text.includes('Negotiating')
          || text.includes('已排期应收')
          || text.includes('Scheduled to collect')
        )
      },
      { timeoutMs: capWait(40_000), intervalMs: 300, label: 'cross-site landing' },
    ).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.startsWith('waitFor:')) throw err
      return false
    })
    if (!landed) throw new Error(`从另一个本地页面点击启动 URL 没有到达生意管家首屏：\n${tail(text, 15)}`)
  }

  await send('Network.enable')
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await enterFromCrossSiteLink(url)
  const navigation = await send('Page.navigate', { url })
  if (typeof navigation.result?.errorText === 'string' && navigation.result.errorText !== '') {
    throw new Error(`打开 URL 失败：${navigation.result.errorText}`)
  }

  let body = ''
  let accessFailure
  await waitFor(
    async () => {
      body = await evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      accessFailure = diagnoseAccessFailure(body)
      if (accessFailure !== undefined) return true
      return body.includes('Continue') || body.includes('Business butler') || body.includes('生意管家')
        || body.includes('眼前生意盘') || body.includes('Deals at a glance')
        || body.includes('在谈待拍板') || body.includes('Negotiating')
        || body.includes('已排期应收') || body.includes('Scheduled to collect')
    },
    { timeoutMs: capWait(30_000), intervalMs: 300, label: 'initial page body' },
  )
  if (accessFailure !== undefined) throw new Error(accessFailure)
  await dismissWelcome()
  await waitForFrames(evaluate, 4)
  await dismissWelcome()
  await assertNoOnboarding()

  let panelText = ''
  await waitFor(
    async () => {
      panelText = await evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      return panelText.includes('在谈待拍板')
        || panelText.includes('Negotiating')
        || panelText.includes('已排期应收')
        || panelText.includes('Scheduled to collect')
    },
    { timeoutMs: capWait(20_000), intervalMs: 300, label: 'landing brief cards' },
  )
  if (
    !panelText.includes('在谈待拍板')
    && !panelText.includes('Negotiating')
    && !panelText.includes('已排期应收')
    && !panelText.includes('Scheduled to collect')
  ) {
    throw new Error(`启动后首屏不是 V8.2 生意管家眼前生意盘（没有点击侧栏）：\n${tail(panelText, 15)}`)
  }
  interface SnapshotProbeResult {
    readonly error?: string
    readonly ok?: boolean
    readonly demo?: boolean
    readonly dataDir?: string | null
    readonly quarter?: string | null
    readonly dealCount?: number
    readonly unscheduledCents?: number | null
    readonly timelineDates?: string[]
    readonly archetypeIds?: string[]
  }
  const snapshotProbe = await evaluate<SnapshotProbeResult>(`(async () => {
    const response = await fetch('/deals-butler/snapshot');
    const payload = await response.json().catch(() => null);
    return {
      status: response.status,
      ok: payload?.ok === true,
      demo: payload?.demo === true,
      dataDir: typeof payload?.dataDir === 'string' ? payload.dataDir : null,
      quarter: typeof payload?.quarter === 'string' ? payload.quarter : null,
      dealCount: Array.isArray(payload?.dealBoard?.deals) ? payload.dealBoard.deals.length : 0,
      unscheduledCents: payload?.dealBoard?.cashSummary?.unscheduledCents ?? null,
      timelineDates: Array.isArray(payload?.dealBoard?.cashTimeline)
        ? payload.dealBoard.cashTimeline.map((item) => item?.dueDate).filter((d) => typeof d === 'string')
        : [],
      archetypeIds: Array.isArray(payload?.archetypes?.blueprints)
        ? payload.archetypes.blueprints.map((b) => b?.id).filter((id) => typeof id === 'string')
        : [],
    };
  })()`).catch((error): SnapshotProbeResult => ({ error: String(error) }))
  if (snapshotProbe === undefined || snapshotProbe.error !== undefined || snapshotProbe.ok !== true) {
    throw new Error(`页面没有读到可用的 /deals-butler/snapshot：${JSON.stringify(snapshotProbe ?? null)}`)
  }
  if (snapshotProbe.demo) {
    if (snapshotProbe.dealCount !== 14) {
      throw new Error(`演示快照 dealBoard.deals 期望 14 单，实际 ${snapshotProbe.dealCount}`)
    }
    if (snapshotProbe.unscheduledCents !== 840000000) {
      throw new Error(`演示快照 dealBoard.cashSummary.unscheduledCents 期望 840000000，实际 ${snapshotProbe.unscheduledCents}`)
    }
    if (!Array.isArray(snapshotProbe.timelineDates) || !snapshotProbe.timelineDates.includes('2027-01-15')) {
      throw new Error(`演示快照 dealBoard.cashTimeline 缺少跨季度 2027-01-15：${JSON.stringify(snapshotProbe.timelineDates)}`)
    }
  }
  const expectedArchetypeIds = [
    'fixed-delivery',
    'trade-epc',
    'recurring-saas',
    'time-material',
    'milestone-mfg',
    'composite',
    'general-fallback',
  ]
  const actualArchetypeIds = Array.isArray(snapshotProbe.archetypeIds) ? snapshotProbe.archetypeIds : []
  if (
    actualArchetypeIds.length !== expectedArchetypeIds.length
    || !expectedArchetypeIds.every((id) => actualArchetypeIds.includes(id))
  ) {
    throw new Error(`/deals-butler/snapshot 缺少完整 6+1 类单型蓝图：期望 ${expectedArchetypeIds.join('、')}，实际 ${actualArchetypeIds.join('、') || '无'}`)
  }
  const expectedQuarter = snapshotProbe.quarter ?? '2026Q4'
  if (!panelText.includes(expectedQuarter)) throw new Error(`首页面板没有显示数据的季度 ${expectedQuarter}`)
  if (!panelText.includes('Read-only') && !panelText.includes('只读')) throw new Error('首页面板没有显示只读边界')
  if (!panelText.includes('正在做 · 等回款') && !panelText.includes('Active / waiting on cash')) throw new Error('首页没有显示「正在做 · 等回款」分段')
  if (!panelText.includes('在探索 · 观望') && !panelText.includes('Exploring / worth a look?')) throw new Error('首页没有显示「在探索 · 观望」分段')
  if (!panelText.includes('过去已结') && !panelText.includes('Past / closed & archived')) throw new Error('首页没有显示「过去已结」分段')
  for (const banned of ['本周三问', '本周晨报', '周报节奏', '规则与血缘', 'W51', '高置信在途']) {
    if (panelText.includes(banned)) throw new Error(`V8.2 L0 首屏泄露禁用黑话/周报词：${banned}`)
  }
  if (snapshotProbe.demo) {
    if (!panelText.includes('Demo data') && !panelText.includes('演示数据')) throw new Error('首页没有显示演示数据标记')
    if (!panelText.includes('This is example data') && !panelText.includes('示例数据')) throw new Error('首页没有解释演示数据来自哪里')
  }
  const overflowHome1440 = await evaluate<boolean>(`document.documentElement.scrollWidth > document.documentElement.clientWidth + 1`)
  if (overflowHome1440) throw new Error('V8.2 L0 首屏 1440px 出现横向溢出')
  await dismissWelcome()
  await assertNoOnboarding()
  await screenshot('01-home.png')

  const expectedDataDir = snapshotProbe.dataDir ?? dataDir
  const shortDataDir = expectedDataDir.replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop() || expectedDataDir
  const openedData = await clickButton(['Data & basis', '数据与口径'])
  if (!openedData) throw new Error('没有找到数据与口径入口')
  await waitForText([shortDataDir])
  const hasCopyDirBtn = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="copy-data-dir-btn"]'))`)
  if (!hasCopyDirBtn) throw new Error('数据与口径抽屉缺少 copy-data-dir-btn 复制按钮')
  await evaluate(`(() => {
    const det = document.querySelector('.dbt-data-dir-details');
    if (det && !det.hasAttribute('open')) det.querySelector('summary')?.click();
  })()`)
  const dataText = await waitForText([expectedDataDir])
  if (!dataText.includes(expectedDataDir)) throw new Error('数据与口径抽屉没有显示当前数据目录')
  if (!dataText.includes('Read information') && !dataText.includes('读取信息')) throw new Error('数据与口径抽屉没有读取信息')
  if (process.env.PAGE_SMOKE_SCROLL_DRAWER === '1') {
    await evaluate(`(() => { const element = document.querySelector('.dbt-drawer-content'); if (!element) return false; element.scrollTop = element.scrollHeight; return true; })()`)
    await waitForFrames(evaluate, 2)
  }
  await waitForFrames(evaluate, 3)
  await screenshot('01-data-drawer.png')
  if (!(await closeDrawer())) throw new Error('没有找到抽屉关闭按钮')

  if (liveUrl === undefined) {
    // V8.2: expand cross-quarter cash timeline and verify 2027-01-15 / ¥175万
    const expandedTimeline = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="v8-cash-timeline-toggle"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!expandedTimeline) throw new Error('没有找到跨季度回款时间线展开按钮 v8-cash-timeline-toggle')
    const timelineText = await waitForText(['2027-01-15'])
    if (!timelineText.includes('2027-01-15') || (!timelineText.includes('¥175万') && !timelineText.includes('¥1.75M'))) {
      throw new Error(`跨季度回款时间线缺少 2027-01-15 / ¥175万：\n${tail(timelineText, 15)}`)
    }

    // V8.2: toggle Kanban view (4 lifecycle columns, 0 overflow), then return to List view
    const toggledKanban = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="v8-view-kanban"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!toggledKanban) throw new Error('没有找到看板切换按钮 v8-view-kanban')
    await waitForDom(evaluate, `document.querySelectorAll('.dbt-v8-kanban-col').length === 4`, { timeoutMs: 3000, intervalMs: 50, label: '4 kanban columns' })
    const kanbanInfo = await evaluate<{ cols: number; overflow: boolean }>(`({
      cols: document.querySelectorAll('.dbt-v8-kanban-col').length,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    })`)
    if (kanbanInfo.cols !== 4 || kanbanInfo.overflow) {
      throw new Error(`四列看板检查失败：${JSON.stringify(kanbanInfo)}`)
    }
    await evaluate(`document.querySelector('[data-testid="v8-view-list"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-1101"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'list view OPP-1101' })

    // V8.2: open OPP-1101 deal drawer -> evidence drawer -> original preview
    const openedDeal = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="v8-deal-card-OPP-1101"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!openedDeal) throw new Error('没有找到 OPP-1101 商机卡片')
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'v8-deal-drawer' })
    const drawerReady = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`)
    if (!drawerReady) throw new Error('点击 OPP-1101 后未打开 v8-deal-drawer')
    const openedEvidence = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="v8-open-evidence-btn"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!openedEvidence) throw new Error('OPP-1101 抽屉缺少 v8-open-evidence-btn')
    // V9 single-layer DealBriefDrawer inline Level-2 original view (zero stacked double drawer)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]') && !document.querySelector('.dbt-workbench-dock'))`, { timeoutMs: 4500, intervalMs: 100, label: 'v8-drawer-original-view' })
    const inlineOrigAudit = await evaluate<{ ok: boolean; stacked: boolean; tabs: number }>(`(() => {
      const orig = document.querySelector('[data-testid="v8-drawer-original-view"]');
      const drawer = document.querySelector('[data-testid="v8-deal-drawer"]');
      const stacked = document.querySelector('.dbt-workbench-dock');
      if (!orig || !drawer) return { ok: false, stacked: Boolean(stacked), tabs: 0 };
      const r = drawer.getBoundingClientRect();
      const topEl = document.elementFromPoint(Math.max(1, r.left + r.width / 2), Math.max(1, r.top + 80));
      return {
        ok: Boolean(topEl && drawer.contains(topEl) && !stacked),
        stacked: Boolean(stacked),
        tabs: orig.querySelectorAll('[role="tab"]').length,
      };
    })()`)
    if (!inlineOrigAudit.ok) {
      throw new Error(`单层抽屉内嵌原文视图异常或回退为双层叠抽屉：${JSON.stringify(inlineOrigAudit)}`)
    }
    await waitForFrames(evaluate, 3)
    await screenshot('01-risk-evidence.png')

    // Select the 2026-12-12-江北机场-标前沟通.md evidence tab (or confirm already active) and verify real original excerpt
    const clickedDocTab = await evaluate<boolean>(`(() => {
      const orig = document.querySelector('[data-testid="v8-drawer-original-view"]');
      if (!orig) return false;
      if ((orig.textContent || '').includes('2026-12-12-江北机场-标前沟通.md')) return true;
      const tabs = [...orig.querySelectorAll('[role="tab"]')];
      const docTab = tabs.find((b) => /沟通|原件|document|note/i.test(b.textContent || '')) ?? tabs[0];
      if (!docTab) return false;
      docTab.click();
      return true;
    })()`)
    if (!clickedDocTab) throw new Error('单层抽屉原文视图缺少可切换原文标签')
    const originalText = await waitForText(['评标结果预计下周出'])
    if (!originalText.includes('评标结果预计下周出')) {
      throw new Error(`原文预览没有显示真实原文：\n${tail(originalText, 15)}`)
    }
    await waitForFrames(evaluate, 3)
    await screenshot('03-evidence-original.png')
    const returnedToBrief = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="v8-drawer-back-brief"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!returnedToBrief) throw new Error('单层抽屉原文视图缺少 v8-drawer-back-brief 返回按钮')
    await waitForDom(evaluate, `!document.querySelector('[data-testid="v8-drawer-original-view"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'original view closed' })
    if (await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]'))`)) {
      throw new Error('点击 v8-drawer-back-brief 后未返回单子详情')
    }

    // V9 evidence: actually press Escape twice via CDP and assert focus handoff both ways.
    await evaluate(`(() => {
      const btn = document.querySelector('[data-testid="v8-open-evidence-btn"]');
      if (btn) { btn.focus(); btn.click(); }
    })()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'reopened inline original view' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    const escState: {
      one: { readonly originalOpen: boolean; readonly drawerOpen: boolean; readonly activeId: string } | null
      two: { readonly drawerOpen: boolean; readonly activeId: string } | null
    } = { one: null, two: null }
    await waitFor(
      async () => {
        const state: { readonly originalOpen: boolean; readonly drawerOpen: boolean; readonly activeId: string } = await evaluate(`({
          originalOpen: Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]')),
          drawerOpen: Boolean(document.querySelector('[data-testid="v8-deal-drawer"]')),
          activeId: document.activeElement?.id ?? '',
        })`)
        escState.one = state
        return !state.originalOpen && state.drawerOpen && state.activeId === 'dbt-v8-ev-trigger-OPP-1101'
      },
      { timeoutMs: 4000, intervalMs: 100, label: 'first Escape returns to brief and focuses the evidence trigger' },
    )
    if (escState.one?.originalOpen || !escState.one?.drawerOpen || escState.one?.activeId !== 'dbt-v8-ev-trigger-OPP-1101') {
      throw new Error(`first Escape focus recovery failed: ${JSON.stringify(escState.one)}`)
    }
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await waitFor(
      async () => {
        const state: { readonly drawerOpen: boolean; readonly activeId: string } = await evaluate(`({
          drawerOpen: Boolean(document.querySelector('[data-testid="v8-deal-drawer"]')),
          activeId: document.activeElement?.id ?? '',
        })`)
        escState.two = state
        return !state.drawerOpen && state.activeId === 'dbt-v8-deal-btn-OPP-1101'
      },
      { timeoutMs: 4000, intervalMs: 100, label: 'second Escape closes drawer and focuses the deal card' },
    )
    if (escState.two?.drawerOpen) throw new Error('second Escape did not close the single DealBriefDrawer')
    if (escState.two?.activeId !== 'dbt-v8-deal-btn-OPP-1101') {
      throw new Error(`second Escape focus recovery failed: ${JSON.stringify(escState.two)}`)
    }
    // Re-open for the sandbox/workflow assertions below.
    await evaluate(`document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'reopened deal drawer' })

    // Verify L2 sandbox + V7.2 workflow trigger + Studio deep link inside OPP-1101 drawer
    const openedSandbox = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="v8-toggle-sandbox-btn"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!openedSandbox) throw new Error('OPP-1101 抽屉缺少 v8-toggle-sandbox-btn')
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="quote-sandbox"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'quote-sandbox' })
    const l2Controls = await evaluate<{ sandbox: boolean; workflowBtn: boolean; studioBtn: boolean }>(`({
      sandbox: Boolean(document.querySelector('[data-testid="quote-sandbox"]')),
      workflowBtn: Boolean(document.querySelector('[data-testid="v8-run-v7-workflow-btn"]')),
      studioBtn: Boolean(document.querySelector('[data-testid="v8-open-archetype-studio-btn"]')),
    })`)
    if (!l2Controls.sandbox || !l2Controls.workflowBtn || !l2Controls.studioBtn) {
      throw new Error(`OPP-1101 抽屉 L2/V7.2 控件缺失：${JSON.stringify(l2Controls)}`)
    }
    const closedDeal1 = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="v8-deal-drawer-close"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!closedDeal1) throw new Error('OPP-1101 抽屉缺少 v8-deal-drawer-close 关闭按钮')
    await waitForDom(evaluate, `!document.querySelector('[data-testid="v8-deal-drawer"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'v8-deal-drawer unmounted' })
    if (await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`)) {
      throw new Error('点击 v8-deal-drawer-close 后 OPP-1101 抽屉未卸载')
    }

    // V7.2 Dual-Mode Isolation + Live Studio Save/Reset + Responsive Overflow checks
    const frontDeskCheck = await evaluate<{ hasHub: boolean; sliderCount: number; overflow1440: boolean }>(`(() => ({
      hasHub: Boolean(document.querySelector('[data-testid="deals-config-hub"]')),
      sliderCount: document.querySelectorAll('input[type="range"]').length,
      overflow1440: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }))()`)
    if (frontDeskCheck.hasHub) throw new Error('前台首屏不应直接暴露后台规程工作室面板')
    if (frontDeskCheck.sliderCount > 0) throw new Error('前台首屏不应泄露任何配置滑块')
    if (frontDeskCheck.overflow1440) throw new Error('前台首屏 1440px 出现横向溢出')

    const openedDock = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('button[aria-label="管家设置"], button[aria-label="Butler Settings"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!openedDock) throw new Error('没有找到左侧栏「管家设置」入口')
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="studio-mode-topbar"]'))`, { timeoutMs: 4500, intervalMs: 100, label: 'studio-mode-topbar' })
    const studioEntered = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="deals-config-hub"]') && document.querySelector('[data-testid="studio-mode-topbar"]'))`)
    if (!studioEntered) throw new Error('进入后台工作室后未显示隔离深色顶栏')
    const directReturnBtn = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="config-hub-return-btn"]'))`)
    if (directReturnBtn) throw new Error('左栏直达管家设置不应显示常驻返回按钮')

    await evaluate(`document.querySelector('[data-testid="config-hub-tab-rules"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="archetype-hub-view"]'))`, { timeoutMs: 4500, intervalMs: 100, label: 'archetype-hub-view' })
    const pickedMfg = await evaluate<boolean>(`(() => {
      const card = document.querySelector('[data-testid="archetype-card-milestone-mfg"]');
      if (!card) return false;
      card.click();
      return true;
    })()`)
    if (!pickedMfg) throw new Error('后台工作室缺少 05-milestone-mfg 卡片')
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="studio-step-card-moq-tooling-audit"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'moq-tooling-audit step card' })
    const clickedStep = await evaluate<boolean>(`(() => {
      const step = document.querySelector('[data-testid="studio-step-card-moq-tooling-audit"]');
      if (!step) return false;
      step.click();
      return true;
    })()`)
    if (!clickedStep) throw new Error('后台工作室 05 缺少可点击岗位卡片 moq-tooling-audit')
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="studio-step-inspector"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'studio-step-inspector' })
    const inspectorOpen = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="studio-step-inspector"]'))`)
    if (!inspectorOpen) throw new Error('点击岗位卡后未展开关卡详情检视器')

    await evaluate(`document.querySelector('[data-testid="studio-subtab-customize"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="studio-save-btn"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'studio-save-btn' })
    const adjusted = await evaluate<boolean>(`(() => {
      const input = document.querySelector('[data-testid="arch-input-milestone-mfg-floorMarginBps"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setter) setter.call(input, '19');
      else input.value = '19';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`)
    if (!adjusted) throw new Error('未找到 05 毛利率底线输入框')
    const saveReady = await waitForDom(evaluate, `(() => { const b = document.querySelector('[data-testid="studio-save-btn"]'); return Boolean(b && !b.disabled); })()`, { timeoutMs: 9000, intervalMs: 100, label: 'studio save enabled' }).then(() => true).catch(() => false)
    if (!saveReady) throw new Error('改阈值后保存按钮仍为禁用（draft 未生效）')
    await evaluate(`document.querySelector('[data-testid="studio-save-btn"]')?.click()`)
    const savedOk = await waitForDom(evaluate, `(() => { const b = document.querySelector('[data-testid="studio-persist-banner"]'); return Boolean(b && b.className.includes('ok')); })()`, { timeoutMs: 6000, intervalMs: 100, label: 'studio saved banner' }).then(() => true).catch(() => false)
    if (!savedOk) throw new Error('后台工作室点击保存未成功生效')

    // Confirm real snapshot reflects saved override
    const afterSaveSnap = await evaluate<number | null>(`(async () => {
      const r = await fetch('/deals-butler/snapshot');
      const p = await r.json();
      const bp = p?.archetypes?.blueprints?.find((b) => b.id === 'milestone-mfg');
      return bp?.thresholds?.floorMarginBps ?? null;
    })()`)
    if (afterSaveSnap !== 1900) throw new Error(`保存后重拉快照未见 floorMarginBps=1900，实际=${afterSaveSnap}`)

    // Reset back to factory default and verify clean restoration
    await evaluate(`document.querySelector('[data-testid="studio-reset-btn"]')?.click()`)
    const resetOk = await waitForDom(evaluate, `(() => { const b = document.querySelector('[data-testid="studio-persist-banner"]'); return Boolean(b && b.className.includes('ok') && (b.textContent || '').includes('默认')); })()`, { timeoutMs: 6000, intervalMs: 100, label: 'studio reset banner' }).then(() => true).catch(() => false)
    if (!resetOk) throw new Error('后台工作室点击恢复出厂默认未成功')

    // Also verify 01-fixed-delivery floorMarginBps=1500 (< targetMarginBps 1800) save live-propagates to L0 dealBoard & UI, then reset cleanly
    await evaluate(`document.querySelector('[data-testid="archetype-card-fixed-delivery"]')?.click()`)
    await waitForFrames(evaluate, 2)
    await evaluate(`document.querySelector('[data-testid="studio-subtab-customize"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="arch-input-fixed-delivery-floorMarginBps"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'fixed-delivery floor input' })
    const adjFixed = await evaluate<boolean>(`(() => {
      const input = document.querySelector('[data-testid="arch-input-fixed-delivery-floorMarginBps"]');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setter) setter.call(input, '15');
      else input.value = '15';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`)
    if (!adjFixed) throw new Error('未找到 01-fixed-delivery 毛利率底线输入框')
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="studio-save-btn"]') && !document.querySelector('[data-testid="studio-save-btn"]').disabled)`, { timeoutMs: 9000, intervalMs: 100, label: 'fixed save enabled' })
    await evaluate(`document.querySelector('[data-testid="studio-save-btn"]')?.click()`)
    const fixedSaved = await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="studio-persist-banner"]')?.className.includes('ok'))`, { timeoutMs: 6000, intervalMs: 100, label: 'fixed save banner' }).then(() => true).catch(() => false)
    if (!fixedSaved) throw new Error('01-fixed-delivery 阈值保存未成功')
    const livePropagated = await evaluate<number | null>(`(async () => {
      const r = await fetch('/deals-butler/snapshot');
      const p = await r.json();
      const jb = p?.dealBoard?.deals?.find((d) => d.id === 'OPP-1101');
      return jb?.quoteSummary?.floorMarginBps ?? null;
    })()`)
    if (livePropagated !== 1500) throw new Error(`01-fixed-delivery 保存未实时同步到 L0 dealBoard OPP-1101（期望 1500，实际 ${livePropagated}）`)
    // Also verify the live UI refreshed via fusionStore.forceRefresh (return via left-sidebar 眼前生意 / Deals)
    await evaluate(`(() => {
      const btn = document.querySelector('button[aria-label="眼前生意"], button[aria-label="Deals"]')
        ?? [...document.querySelectorAll('button, [role="button"]')].find((b) => /^(眼前生意|Deals)$/.test((b.textContent || '').trim()));
      btn?.click();
    })()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="v8-deal-card-OPP-1101"]'))`, { timeoutMs: 4500, intervalMs: 100, label: 'return to OPP-1101 card' })
    await evaluate(`document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="v8-toggle-sandbox-btn"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'v8-toggle-sandbox-btn' })
    await evaluate(`document.querySelector('[data-testid="v8-toggle-sandbox-btn"]')?.click()`)
    let liveFloorText = ''
    await waitFor(
      async () => {
        liveFloorText = await evaluate<string>(`document.querySelector('[data-testid="margin-ruler"]')?.textContent || document.querySelector('[data-testid="quote-sandbox"]')?.textContent || ''`)
        return liveFloorText.includes('15.00%') || liveFloorText.includes('15.0%') || liveFloorText.includes('15%')
      },
      { timeoutMs: 6000, intervalMs: 100, label: 'live floor 15%' },
    )
    if (!liveFloorText.includes('15.00%') && !liveFloorText.includes('15.0%') && !liveFloorText.includes('15%')) {
      throw new Error(`01-fixed-delivery 保存后前台 UI 未实时刷新至 15.00% 底线：${liveFloorText.slice(0, 200)}`)
    }
    const closedDeal2 = await evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-testid="v8-deal-drawer-close"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!closedDeal2) throw new Error('OPP-1101 复核后缺少 v8-deal-drawer-close 按钮')
    await waitForDom(evaluate, `!document.querySelector('[data-testid="v8-deal-drawer"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'deal drawer closed 2' })
    // Re-enter Studio via left-sidebar 管家设置 / Butler Settings and reset 01-fixed-delivery back to factory default cleanly
    await evaluate(`document.querySelector('button[aria-label="管家设置"], button[aria-label="Butler Settings"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="config-hub-tab-rules"]'))`, { timeoutMs: 4500, intervalMs: 100, label: 'config-hub-tab-rules' })
    await evaluate(`document.querySelector('[data-testid="config-hub-tab-rules"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="archetype-card-fixed-delivery"]'))`, { timeoutMs: 4500, intervalMs: 100, label: 'fixed-delivery card' })
    await evaluate(`document.querySelector('[data-testid="archetype-card-fixed-delivery"]')?.click()`)
    await waitForFrames(evaluate, 2)
    await evaluate(`document.querySelector('[data-testid="studio-subtab-customize"]')?.click()`)
    await waitForDom(evaluate, `Boolean(document.querySelector('[data-testid="studio-reset-btn"]'))`, { timeoutMs: 4500, intervalMs: 100, label: 'studio-reset-btn' })
    await evaluate(`document.querySelector('[data-testid="studio-reset-btn"]')?.click()`)
    const fixedReset = await waitForDom(evaluate, `(() => { const b = document.querySelector('[data-testid="studio-persist-banner"]'); return Boolean(b && b.className.includes('ok') && /default|默认/i.test(b.textContent || '')); })()`, { timeoutMs: 6000, intervalMs: 100, label: 'fixed reset banner' }).then(() => true).catch(() => false)
    if (!fixedReset) throw new Error('01-fixed-delivery 恢复出厂默认未成功')

    const studioOverflow = await evaluate<boolean>(`document.documentElement.scrollWidth > document.documentElement.clientWidth + 1`)
    if (studioOverflow) throw new Error('后台工作室 1440px 出现横向溢出')
    await screenshot('04-backstage-studio.png')

    // Exit Studio cleanly back to Front-Desk via left-sidebar 眼前生意 / Deals
    await evaluate(`(() => {
      const btn = document.querySelector('button[aria-label="眼前生意"], button[aria-label="Deals"]')
        ?? [...document.querySelectorAll('button, [role="button"]')].find((b) => /^(眼前生意|Deals)$/.test((b.textContent || '').trim()));
      btn?.click();
    })()`)
    await waitForDom(evaluate, `!document.querySelector('[data-testid="studio-mode-topbar"]')`, { timeoutMs: 4000, intervalMs: 100, label: 'studio exited' })
    const exitedClean = await evaluate<boolean>(`!document.querySelector('[data-testid="studio-mode-topbar"]')`)
    if (!exitedClean) throw new Error('点击返回日常审单后未退出后台工作室')

    // 390px narrow mobile check
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await waitForFrames(evaluate, 3)
    const narrowOverflow = await evaluate<boolean>(`document.documentElement.scrollWidth > document.documentElement.clientWidth + 1`)
    if (narrowOverflow) throw new Error('前台 390px 窄屏出现横向溢出')
    const mobileBottomNav = await evaluate<{ present: boolean; display?: string; itemCount?: number; labels?: string[]; hitTestAll?: boolean }>(`(() => {
      const nav = document.querySelector('[data-testid="deals-mobile-bottom-nav"]');
      if (!nav) return { present: false };
      const buttons = [...nav.querySelectorAll('button')];
      return {
        present: true,
        display: getComputedStyle(nav).display,
        itemCount: buttons.length,
        labels: buttons.map((b) => (b.textContent || '').trim()),
        hitTestAll: buttons.every((b) => {
          const r = b.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return r.width >= 20 && r.height >= 20 && Boolean(hit && (hit === b || b.contains(hit)));
        }),
      };
    })()`)
    if (!mobileBottomNav.present || mobileBottomNav.display === 'none' || mobileBottomNav.itemCount !== 3 || !mobileBottomNav.hitTestAll) {
      throw new Error(`page-smoke 390px mobile bottom nav missing or not clickable: ${JSON.stringify(mobileBottomNav)}`)
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  }

  const pageErrorText = ['Could not load the local data.', '无法加载本地数据', 'did not activate', 'ERR_MODULE_NOT_FOUND']
  for (const marker of pageErrorText) {
    if (panelText.includes(marker)) throw new Error(`首页出现错误文本：${marker}`)
  }
  runtimeGuard.assertClean('page-smoke')
  if (networkFailures.length > 0) throw new Error(`/deals-butler/ 网络请求失败：\n${tail(JSON.stringify(networkFailures))}`)
  if (!apiResponses.some((item) => item.url.includes('/deals-butler/snapshot') && item.status === 200)) {
    throw new Error('没有观察到 /deals-butler/snapshot 200')
  }
  if (liveUrl === undefined && !apiResponses.some((item) => item.url.includes('/deals-butler/evidence') && item.status === 200)) {
    throw new Error('没有观察到 /deals-butler/evidence 200')
  }

  if (liveUrl === undefined) {
    console.log('page-smoke: ok — isolated harness started through the owner start command; the Business butler panel was the landing view without a sidebar click or credentials onboarding; brief, demo banner, data drawer, risk evidence drawer and original evidence preview rendered; console/exceptions and /deals-butler/ API 200 monitored (page render only; visual design still needs a human/browser checklist)')
  } else {
    console.log('page-smoke: ok (live URL) — the already-running harness landing view rendered without a sidebar click or credentials onboarding; brief, data drawer and /deals-butler/snapshot 200 monitored with no console exceptions or /deals-butler/ API errors (start-page verification only; the isolated probe keeps the full fixture walkthrough; visual design still needs a human/browser checklist)')
  }
  } finally {
    await pageHandle.close()
  }
}

try {
  await main()
} catch (error) {
  failure = error
  console.error(`page-smoke: failed — ${redact(error instanceof Error ? error.message : String(error))}`)
} finally {
  await stopServer()
  if (keep && liveUrl === undefined) {
    console.error(`page-smoke: kept temp home at ${root}`)
  } else {
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    } catch {
      // Leave the OS temp directory if a child still holds it.
    }
  }
  if (failure === null && savedScreenshots.length > 0) {
    try {
      assertEvidenceSurvivedCleanup(savedScreenshots, capturedScratches)
    } catch (err) {
      failure = err
      console.error(`page-smoke: failed — ${redact(err instanceof Error ? err.message : String(err))}`)
    }
  }
  if (failure !== null) process.exitCode = 1
}
