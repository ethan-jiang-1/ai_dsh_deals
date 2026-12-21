/**
 * 真实 headless Chrome + CDP 端到端验证与 12 张高分辨率视口截图：
 * - 断言零 JS 异常、零外部网络请求、全页 SVG 尺寸有界（<=48px）、零横向溢出
 * - 验证红框彻底移除、输入框无 demo 污染按钮、双绿框浮层向右展开零遮挡侧栏、
 *   信任护照真实 L0/L1/快照/规则分组、原生 `/` 触发菜单、粘贴压价实参透传试算台、
 *   真 quote-core.ts 四维成本拆解与必谈条款、守 12% 底线预设、CSV 真 `<table>` 渲染、
 *   本单台账真实风险明细、主表优先证据芯片与 `原文高亮` 页签可视性、
 *   原生 Settings 增量规则校验、56px 窄轨浅色纯⚙设置、空目录冷启动零泄漏、390px 移动端。
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'executive-cockpit-v4.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

try {
  fs.rmSync(SHOT_DIR, { recursive: true, force: true })
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-exec-cockpit-v4-e2e-'))
  chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-background-networking',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )

  const endpoint = await new Promise<string>((resolve, reject) => {
    let buf = ''
    chrome!.stderr!.on('data', (d) => {
      buf += String(d)
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/)
      if (m) resolve(m[1])
    })
    chrome!.once('error', reject)
    setTimeout(() => reject(new Error('Chrome 启动超时')), 10_000)
  })

  const port = new URL(endpoint).port
  const info = (await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()) as {
    webSocketDebuggerUrl: string
  }
  ws = new WebSocket(info.webSocketDebuggerUrl)
  await once(ws, 'open')

  let seq = 0
  const pending = new Map<number, (f: Record<string, unknown>) => void>()
  const errors: string[] = []
  const remoteRequests: string[] = []

  ws.addEventListener('message', (event) => {
    const f = JSON.parse(String(event.data)) as Record<string, unknown>
    if (typeof f.id === 'number') {
      pending.get(f.id)?.(f)
      pending.delete(f.id)
    } else if (f.method === 'Runtime.exceptionThrown') {
      const params = f.params as { exceptionDetails?: { exception?: { description?: string }; text?: string } }
      errors.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? 'Unknown exception')
    } else if (f.method === 'Network.requestWillBeSent') {
      const params = f.params as { request?: { url?: string } }
      const url = params.request?.url ?? ''
      if (url && !url.startsWith('file:') && !url.startsWith('data:')) {
        remoteRequests.push(url)
      }
    }
  })

  const cmd = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const id = ++seq
      pending.set(id, (f) => {
        if (f.error) reject(new Error(JSON.stringify(f.error)))
        else resolve(f)
      })
      ws!.send(JSON.stringify({ id, method, params }))
    })

  const evaluate = async <T>(expression: string): Promise<T> => {
    const res = await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    const exc = (res.result as { exceptionDetails?: { exception?: { description?: string } } })?.exceptionDetails
    if (exc) throw new Error(`JS evaluation error: ${JSON.stringify(exc)}`)
    const result = (res.result as { result?: { value?: T } })?.result
    return result?.value as T
  }

  const assertGeometry = async (label: string) => {
    const check = await evaluate<{ badIcons: number; overflowX: boolean; docW: number; innerW: number }>(`(() => {
      const svgs = [...document.querySelectorAll('svg')];
      let badIcons = 0;
      for (const s of svgs) {
        const r = s.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.width > 48 || r.height > 48) badIcons++;
      }
      return {
        badIcons,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        docW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      };
    })()`)
    assert.equal(check.badIcons, 0, `${label}: 发现超大 SVG 图标`)
    assert.equal(check.overflowX, false, `${label}: 横向溢出 (${check.docW} > ${check.innerW})`)
  }

  const shot = async (name: string) => {
    await sleep(160)
    const res = await cmd('Page.captureScreenshot', { format: 'png' })
    const data = (res.result as { data: string }).data
    fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(data, 'base64'))
  }

  const click = async (sel: string) => {
    const ok = await evaluate<boolean>(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`)
    assert.equal(ok, true, `未找到可点击元素: ${sel}`)
    await sleep(90)
  }

  const setInputValue = async (sel: string, val: string) => {
    const ok = await evaluate<boolean>(`(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return false;
      el.focus();
      el.value = ${JSON.stringify(val)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return document.activeElement === el;
    })()`)
    assert.equal(ok, true, `输入后失去焦点或未找到元素: ${sel}`)
    await sleep(80)
  }

  await cmd('Network.enable')
  await cmd('Runtime.enable')
  await cmd('Page.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false })
  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await sleep(320)

  // 1. V4 默认暗色指挥舱（零终端、只读保护徽标、输入框无 demo 污染按钮）
  const initCheck = await evaluate<{ hasRight: boolean; hasLock: boolean; hasTerminalText: boolean; hasDemoBtnInComposer: boolean; cards: number }>(`(() => ({
    hasRight: !!document.querySelector('[data-testid="rightbar"]'),
    hasLock: !!document.querySelector('[data-testid="perm-lock-badge"]'),
    hasTerminalText: document.body.innerText.includes('新建终端'),
    hasDemoBtnInComposer: !!document.querySelector('.composer-card')?.innerText.includes('试贴压价微信'),
    cards: document.querySelectorAll('.hero-card').length,
  }))()`)
  assert.equal(initCheck.hasRight, false, 'V4 默认态右栏应折叠')
  assert.equal(initCheck.hasLock, true, 'V4 默认态应显示只读保护徽标')
  assert.equal(initCheck.hasTerminalText, false, 'V4 默认态不应出现新建终端')
  assert.equal(initCheck.hasDemoBtnInComposer, false, '真实输入框工具栏严禁混入 demo 辅助按钮')
  assert.equal(initCheck.cards, 3, 'V4 演示态应展示 3 张决策卡')
  await assertGeometry('01-v4-cockpit-dark')
  await shot('01-v4-cockpit-dark.png')

  // 2. 现状对照模式（精确复刻红框 + 双绿框 + 工作区内修改冲突）
  await click('[data-testid="view-contrast"]')
  const contrastCheck = await evaluate<boolean>(`document.body.innerText.includes('新建终端') && document.body.innerText.includes('工作区内修改')`)
  assert.equal(contrastCheck, true, '现状对照模式应显示新建终端与工作区内修改冲突')
  await assertGeometry('02-current-contrast-dark')
  await shot('02-current-contrast-dark.png')

  // 3. 切回 V4，打开绿框 1 ⚡ 快捷动作浮层（断言向右展开、零遮挡侧栏）
  await click('[data-testid="view-v4"]')
  await click('[data-testid="quick-launch-btn"]')
  const qlGeom = await evaluate<{ ok: boolean; popLeft: number; sbRight: number }>(`(() => {
    const pop = document.querySelector('[data-testid="quick-launch-popover"]');
    const sb = document.querySelector('[data-testid="sidebar"]');
    if (!pop || !sb) return { ok: false, popLeft: 0, sbRight: 0 };
    const pr = pop.getBoundingClientRect();
    const sr = sb.getBoundingClientRect();
    return { ok: pr.left >= sr.right - 2, popLeft: pr.left, sbRight: sr.right };
  })()`)
  assert.equal(qlGeom.ok, true, `绿框 1 浮层不应遮挡侧栏 (${qlGeom.popLeft} < ${qlGeom.sbRight})`)
  await assertGeometry('03-green1-quick-launch')
  await shot('03-green1-quick-launch.png')

  // 4. 打开绿框 2 账本健康与信任护照（断言零遮挡底栏、含真实分组与重读计数递增）
  await click('[data-testid="ledger-dock-btn"]')
  const popGeom = await evaluate<{ ok: boolean; hasGroups: boolean; popLeft: number; sbRight: number }>(`(() => {
    const pop = document.querySelector('[data-testid="ledger-popover"]');
    const sb = document.querySelector('[data-testid="sidebar"]');
    if (!pop || !sb) return { ok: false, hasGroups: false, popLeft: 0, sbRight: 0 };
    const pr = pop.getBoundingClientRect();
    const sr = sb.getBoundingClientRect();
    return {
      ok: pr.left >= sr.right - 2,
      hasGroups: pop.innerText.includes('L0 经营表') && pop.innerText.includes('L1 纪要邮件'),
      popLeft: pr.left,
      sbRight: sr.right,
    };
  })()`)
  assert.equal(popGeom.ok, true, `绿框 2 护照浮层不应遮挡侧栏 (${popGeom.popLeft} < ${popGeom.sbRight})`)
  assert.equal(popGeom.hasGroups, true, '账本信任护照应展示真实 L0/L1 数据源分组')
  await click('[data-testid="ledger-refresh-btn"]')
  const refreshed = await evaluate<boolean>(`document.querySelector('[data-testid="ledger-popover"]').innerText.includes('第 2 次')`)
  assert.equal(refreshed, true, '点击重读账本后应递增核验计数')
  await assertGeometry('04-green2-ledger-passport')
  await shot('04-green2-ledger-passport.png')

  // 关闭浮层，等待重读 toast 自然消退
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await sleep(2300)

  // 5. 评审条演练粘贴压价 → 断言 BigInt 即时预演 + 原生 `/` 触发菜单
  await click('[data-testid="demo-paste-btn"]')
  const preflightOk = await evaluate<boolean>(`!!document.querySelector('[data-testid="paste-preflight"]')`)
  assert.equal(preflightOk, true, '粘贴压价微信后应触发 BigInt 即时预演条')
  await click('[data-testid="composer-plus-btn"]')
  const trigOk = await evaluate<boolean>(`!!document.querySelector('[data-testid="composer-trigger-menu"]')`)
  assert.equal(trigOk, true, '点击输入框 + 应弹出原生感 / 命令菜单')
  await assertGeometry('05-paste-preflight-and-trigger')
  await shot('05-paste-preflight-and-trigger.png')

  // 6. 点击预演条「带参数展开试算台 →」验证实参 935/3/150/20 自动灌入 + 成本拆解 + 必谈条款 + CSV 真表格分屏
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await sleep(80)
  await click('[data-testid="preflight-open-sandbox"]')
  const passThrough = await evaluate<{ wan: string; war: string; fund: string; adv: string; hasCostBar: boolean; hasMust: boolean }>(`(() => ({
    wan: document.querySelector('[data-testid="sbx-quoteWan"]')?.value ?? '',
    war: document.querySelector('[data-testid="sbx-warrantyYears"]')?.value ?? '',
    fund: document.querySelector('[data-testid="sbx-fundingDays"]')?.value ?? '',
    adv: document.querySelector('[data-testid="sbx-advancePct"]')?.value ?? '',
    hasCostBar: !!document.querySelector('[data-testid="sbx-cost-breakdown"]'),
    hasMust: !!document.querySelector('[data-testid="sbx-must-negotiate"]'),
  }))()`)
  assert.equal(passThrough.wan, '935', '预演参数应自动透传报价 935 万')
  assert.equal(passThrough.war, '3', '预演参数应自动透传质保 3 年')
  assert.equal(passThrough.fund, '150', '预演参数应自动透传垫资 150 天')
  assert.equal(passThrough.adv, '20', '预演参数应自动透传预付 20%')
  assert.equal(passThrough.hasCostBar, true, '报价试算台应显示四维成本堆叠条')
  assert.equal(passThrough.hasMust, true, '报价试算台应显示必谈条款清单')

  // 打开 2-pane 分屏并选中 报价/报价单.csv 验证真 <table> 渲染
  await click('[data-testid="rightbar-split-btn"]')
  await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.file-row')];
    const hit = rows.find((r) => r.textContent && r.textContent.includes('报价/报价单.csv'));
    if (hit) hit.click();
  })()`)
  await sleep(100)
  const hasCsvTable = await evaluate<boolean>(`!!document.querySelector('[data-testid="csv-preview-table"] table')`)
  assert.equal(hasCsvTable, true, '原始资料库预览 CSV 应渲染为真正的只读 HTML 表格')
  await sleep(2300)
  await assertGeometry('06-split-sandbox-and-csv-table')
  await shot('06-split-sandbox-and-csv-table.png')

  // 验证一键「守 12% 底线」预设跳变毛利 >= 12.00%
  await click('[data-testid="sbx-preset-floor"]')
  const floorMargin = await evaluate<string>(`document.querySelector('[data-testid="sbx-margin"]')?.textContent ?? ''`)
  assert.ok(parseFloat(floorMargin) >= 12, `点守底线预设后毛利应 >= 12.00%，实际 ${floorMargin}`)

  // 7. 切到岚山港活跃会话 + 退出分屏 + 展示右栏「本单台账」（真实风险明细 + 主表 销售/商机表.csv 排首）
  await click('[data-testid="rightbar-split-btn"]')
  await evaluate(`(() => { const el = document.querySelector('[data-testid="composer-input"]'); if (el) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); } })()`)
  await click('[data-testid="sess-row-sess-deal-1102"]')
  await click('[data-testid="rtab-dossier"]')
  const dossierCheck = await evaluate<{ hasRisks: boolean; firstDossierChip: string }>(`(() => ({
    hasRisks: !!document.querySelector('[data-testid="dossier-risk-list"] .risk-item'),
    firstDossierChip: document.querySelector('[data-testid="rightbar-dossier"] .ev-chip')?.textContent ?? '',
  }))()`)
  assert.equal(dossierCheck.hasRisks, true, '本单台账应展示商机真实风险明细')
  assert.equal(dossierCheck.firstDossierChip.includes('销售/商机表.csv'), true, `本单台账首枚证据芯片应优先主表 销售/商机表.csv，实际：${dossierCheck.firstDossierChip}`)
  await assertGeometry('07-right-guide-and-dossier')
  await shot('07-right-guide-and-dossier.png')

  // 8. 切到江北机场报价会话，断言首枚证据芯片为主表 报价/报价单.csv，并验证 `原文高亮` 激活页签在可视范围内
  await click('[data-testid="sess-row-sess-quote-1201"]')
  const firstChipText = await evaluate<string>(`document.querySelector('[data-testid^="ev-chip-"]')?.textContent ?? ''`)
  assert.equal(firstChipText.includes('报价/报价单.csv'), true, `首枚证据芯片应优先主表 报价/报价单.csv，实际：${firstChipText}`)
  const chipSel = await evaluate<string>(`document.querySelector('[data-testid^="ev-chip-"]')?.getAttribute('data-testid') ?? ''`)
  await click(`[data-testid="${chipSel}"]`)
  const tabVisible = await evaluate<{ hasEv: boolean; inView: boolean }>(`(() => {
    const strip = document.getElementById('rb-tabs-strip');
    const tab = document.querySelector('[data-testid="rtab-evidence"]');
    if (!strip || !tab) return { hasEv: false, inView: false };
    const sr = strip.getBoundingClientRect();
    const tr = tab.getBoundingClientRect();
    return {
      hasEv: !!document.querySelector('[data-testid="rightbar-evidence"]'),
      inView: tr.left >= sr.left - 2 && tr.right <= sr.right + 2,
    };
  })()`)
  assert.equal(tabVisible.hasEv, true, '点击证据芯片应在右栏打开原文高亮')
  assert.equal(tabVisible.inView, true, '激活的原文高亮页签必须在页签栏可视范围内')
  await assertGeometry('08-active-chat-evidence-tab')
  await shot('08-active-chat-evidence-tab.png')

  // 9. 原生 Settings 824×800 弹窗「生意管家」页 + 真 rules-core.ts 校验
  await click('[data-testid="ledger-dock-btn"]')
  await click('[data-testid="open-deals-settings-btn"]')
  await setInputValue('[data-testid="rules-floorPct"]', '15')
  const rulesJson = await evaluate<string>(`document.querySelector('[data-testid="rules-json-out"]')?.textContent ?? ''`)
  assert.equal(rulesJson.includes('1500'), true, '修改毛利底线为 15% 后增量 JSON 应含 1500 bps')
  await assertGeometry('09-settings-deals-rules')
  await shot('09-settings-deals-rules.png')
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await sleep(80)
  const settingsGone = await evaluate<boolean>(`!document.querySelector('[data-testid="settings-modal"]')`)
  assert.equal(settingsGone, true, 'Escape 应关闭设置弹窗')

  // 10. 浅色主题 + 56px 窄轨 + 底栏切换「纯⚙设置」
  await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await click('[data-testid="toggle-theme"]')
  await click('[data-testid="toggle-rail"]')
  await click('[data-testid="toggle-footer-mode"]')
  const railCheck = await evaluate<boolean>(`document.querySelector('[data-testid="sidebar"]').classList.contains('rail') && document.documentElement.getAttribute('data-theme') === 'light'`)
  assert.equal(railCheck, true, '应进入浅色主题 + 56px 窄轨态')
  await assertGeometry('10-light-theme-and-rail')
  await shot('10-light-theme-and-rail.png')

  // 11. 空目录冷启动（断言零示例 ID 泄漏 + 零便签微点）+ DSH Slot 透视
  await click('[data-testid="toggle-rail"]')
  await click('[data-testid="toggle-theme"]')
  await click('[data-testid="scenario-empty-coldstart"]')
  await click('[data-testid="toggle-xray"]')
  const leakCheck = await evaluate<{ hasColdstart: boolean; hasLeak: boolean; hasBoltDot: boolean }>(`(() => {
    const txt = document.body.innerText ?? '';
    return {
      hasColdstart: !!document.querySelector('[data-testid="coldstart-empty-box"]'),
      hasLeak: /BJ-2026-1201|OPP-1102|HT-2026-047|江北机场/.test(txt),
      hasBoltDot: !!document.querySelector('[data-testid="bolt-dot"]'),
    };
  })()`)
  assert.equal(leakCheck.hasColdstart, true, '空目录冷启动应显示诚实空态')
  assert.equal(leakCheck.hasLeak, false, '空目录冷启动严禁泄漏任何演示单号或演示草稿')
  assert.equal(leakCheck.hasBoltDot, false, '空目录冷启动不应显示预置演示便签微点')
  await assertGeometry('11-coldstart-empty-and-xray')
  await shot('11-coldstart-empty-and-xray.png')

  // 12. 390×844 移动端（恢复演示态 + 关闭透视 + 单行评审条高度 <= 48px 与零横向溢出）
  await click('[data-testid="toggle-xray"]')
  await click('[data-testid="scenario-demo"]')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await sleep(200)
  const barH = await evaluate<number>(`document.querySelector('[data-testid="review-bar"]').getBoundingClientRect().height`)
  assert.ok(barH <= 48, `移动端评审条高度 ${barH}px 超过 48px`)
  await assertGeometry('12-mobile-390')
  await shot('12-mobile-390.png')

  assert.equal(errors.length, 0, `发现运行时 JS 异常: ${errors.join(' | ')}`)
  assert.equal(remoteRequests.length, 0, `发现外部网络请求: ${remoteRequests.join(' | ')}`)
  process.stdout.write(`e2e: ok — 12 screenshots written to ${SHOT_DIR} (0 JS errors, 0 remote requests)\n`)
} finally {
  ws?.close()
  if (chrome && chrome.exitCode === null) {
    chrome.kill('SIGTERM')
    await new Promise((r) => {
      chrome!.once('exit', r)
      setTimeout(r, 1500)
    })
  }
  if (profile) {
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }) } catch { /* ignore tmp cleanup race */ }
  }
}
