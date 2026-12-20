/**
 * 真实 headless Chrome + CDP 端到端验证与 10 张高分辨率视口截图：
 * - 断言零 JS 异常、零外部网络请求、全页 SVG 尺寸有界（<=48px）、零横向溢出
 * - 全链路验证：Paste-to-Anchor、真实 BigInt 算账工具卡、右栏原文高亮与 Escape 焦点恢复、
 *   12-20 底表漂移提醒与续问、首页关联徽标与对象路由浮层、3个月(44条)按事聚合与全文搜索「垫资」、
 *   归档与已归档恢复、窄栏 rail 搜索展开聚焦、Phase 1 + Slot 透视、现状痛点对照、深色、首次空态、390px 移动端。
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'session-fusion-prototype.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

try {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-session-fusion-e2e-'))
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
    const result = (res.result as { result?: { value?: T }; exceptionDetails?: unknown })?.result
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
    await sleep(140)
    await assertGeometry(name)
    const res = await cmd('Page.captureScreenshot', { format: 'png' })
    const data = String((res.result as { data?: string })?.data ?? '')
    assert.ok(data.length > 0, `${name}: 截图数据为空`)
    fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(data, 'base64'))
    console.log(`✓ shot ${name}`)
  }

  const click = async (selector: string) => {
    const ok = await evaluate<boolean>(`(() => {
      const n = document.querySelector(${JSON.stringify(selector)});
      if (!n) return false;
      n.click();
      return true;
    })()`)
    assert.equal(ok, true, `未找到可点击元素: ${selector}`)
    await sleep(90)
  }

  await cmd('Page.enable')
  await cmd('Runtime.enable')
  await cmd('Network.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false })
  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await sleep(300)

  // 1. 默认 Phase 2 活议题发起台（浅色）+ 零重复侧栏行断言
  const titleText = await evaluate<string>(`document.querySelector('.launcher-title')?.textContent ?? ''`)
  assert.ok(titleText.includes('今天想核哪件事'), `默认标题异常: ${titleText}`)
  const dupRows = await evaluate<string[]>(`(() => {
    const ids = [...document.querySelectorAll('#sb-list-region [data-testid^="session-row-"]')].map(el => el.getAttribute('data-testid'));
    const seen = new Set();
    const dups = [];
    for (const id of ids) {
      if (seen.has(id)) dups.push(id);
      seen.add(id);
    }
    return dups;
  })()`)
  assert.deepEqual(dupRows, [], `默认按事聚合侧栏存在重复会话行: ${dupRows.join(', ')}`)
  await shot('01-launcher-phase2-light.png')

  // 2. Paste-to-Anchor 实时识别 + BigInt Pre-Flight 试算预览 + 附纪要筹码
  await click('[data-testid="sample-paste-btn"]')
  const detected = await evaluate<string>(`document.querySelector('[data-testid="detected-anchor-chip"]')?.textContent ?? ''`)
  assert.ok(detected.includes('BJ-2026-1201'), `Paste-to-Anchor 未识别江北机场: ${detected}`)
  const preflight = await evaluate<string>(`document.querySelector('[data-testid="preflight-preview"]')?.textContent ?? ''`)
  assert.ok(preflight.includes('14.18%') && preflight.includes('5.78%'), `Pre-Flight 实时试算缺失预期值: ${preflight}`)
  // 测试附纪要 toggle off/on
  await click('[data-testid="sample-attach-btn"]')
  let attachCount = await evaluate<number>(`document.querySelectorAll('[data-testid="launcher-attach-chip"]').length`)
  assert.equal(attachCount, 1, '附纪要开启后应出现 1 枚附件筹码')
  await click('[data-testid="sample-attach-btn"]')
  attachCount = await evaluate<number>(`document.querySelectorAll('[data-testid="launcher-attach-chip"]').length`)
  assert.equal(attachCount, 0, '再次点击附纪要应移除附件筹码')
  await click('[data-testid="sample-attach-btn"]')
  await shot('02-paste-to-anchor-light.png')

  // 3. 发送产出真实 quote-core BigInt 工具卡 + 附件随消息带入 + 原文高亮与 Escape 焦点恢复 + ask_user_question 拍板落账本
  await click('[data-testid="launcher-send-btn"]')
  const tvText = await evaluate<string>(`document.querySelector('.tv-card')?.textContent ?? ''`)
  assert.ok(tvText.includes('BJ-2026-1201') && tvText.includes('1,600人天'), `未产出预期工具卡: ${tvText}`)
  const msgAttach = await evaluate<string>(`document.querySelector('[data-testid="msg-attach-row"]')?.textContent ?? ''`)
  assert.ok(msgAttach.includes('2026-12-19-江北机场二次沟通纪要.md'), `附件未随消息进入会话流: ${msgAttach}`)
  await click('[data-testid="evidence-chip-0"]')
  const origVisible = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="right-workbench"]'))`)
  assert.equal(origVisible, true, '右栏原文工作台未打开')

  // Escape 关闭并恢复焦点
  await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await sleep(100)
  const closed = await evaluate<boolean>(`!document.querySelector('[data-testid="right-workbench"]')`)
  assert.equal(closed, true, 'Escape 未关闭右栏')
  const focusId = await evaluate<string>(`document.activeElement?.id ?? ''`)
  assert.ok(focusId.startsWith('ev-btn-'), `Escape 未恢复焦点到证据芯片: ${focusId}`)

  // 切回 s-jb-1 验证交互式 ask_user_question 拍板卡片 → 清除「待拍板」→ 写入右栏「本单账本」
  await click('[data-testid="session-row-s-jb-1"]')
  await click('[data-testid="ask-opt-opt-floor-920"]')
  const askGone = await evaluate<boolean>(`!document.querySelector('[data-testid="ask-question-card"]')`)
  assert.equal(askGone, true, '拍板后 ask_user_question 卡片应关闭')
  const jbBadgeAfter = await evaluate<string>(`document.querySelector('[data-testid="session-row-s-jb-1"] .row-status-chip')?.textContent ?? ''`)
  assert.equal(jbBadgeAfter, '', `拍板后 s-jb-1 的「待拍板」徽标应清除，实得: ${jbBadgeAfter}`)
  await click('[data-testid="header-ledger-btn"]')
  const memoText = await evaluate<string>(`document.querySelector('[data-testid="ledger-decision-memo"]')?.textContent ?? ''`)
  assert.ok(memoText.includes('先守 920 万底线价'), `右栏本单账本未记录已拍板要点: ${memoText}`)
  await evaluate(`(() => { const s = document.querySelector('.main-scroll'); if (s) s.scrollTop = s.scrollHeight; })()`)
  await shot('03-active-session-evidence.png')

  // 4. 12-20 底表更新漂移态 + 按新账本续问对比产出 Delta 条
  await click('[data-testid="scenario-drift"]')
  const driftText = await evaluate<string>(`document.querySelector('[data-testid="drift-banner"]')?.textContent ?? ''`)
  assert.ok(driftText.includes('底表已更新') && driftText.includes('2026-12-20'), `未显示漂移横条: ${driftText}`)
  await click('[data-testid="drift-continue-btn"]')
  const driftCleared = await evaluate<boolean>(`!document.querySelector('[data-testid="drift-banner"]')`)
  assert.equal(driftCleared, true, '按新账本续问后漂移横条应消失')
  const deltaText = await evaluate<string>(`document.querySelector('[data-testid="delta-strip"]')?.textContent ?? ''`)
  assert.ok(deltaText.includes('8.86%') && deltaText.includes('13.31%') && deltaText.includes('880 万') && deltaText.includes('925 万') && deltaText.includes('180天') && deltaText.includes('150天') && deltaText.includes('已过底线'), `Delta 对比条缺失预期数值: ${deltaText}`)
  console.log(`✓ delta-strip verified: ${deltaText}`)
  await evaluate(`(() => { const s = document.querySelector('.main-scroll'); if (s) s.scrollTop = s.scrollHeight; })()`)
  await shot('04-drift-banner-12-20.png')

  // 5. 本周三问首页 + 活跃条 + 关联会话徽标 + 对象级智能路由浮层
  await click('[data-testid="scenario-week"]')
  await click('[data-testid="nav-brief-btn"]')
  const activityText = await evaluate<string>(`document.querySelector('[data-testid="brief-activity-bar"]')?.textContent ?? ''`)
  assert.ok(activityText.includes('待拍板') && activityText.includes('未读'), `本周三问缺乏活跃汇总条: ${activityText}`)
  const linked = await evaluate<string>(`document.querySelector('[data-testid="brief-linked-BJ-2026-1201"]')?.textContent ?? ''`)
  assert.ok(linked.includes('条核查'), `首页报价卡缺少关联会话徽标: ${linked}`)
  await click('[data-testid="brief-ask-BJ-2026-1201"]')
  const modalOk = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="smart-router-modal"]'))`)
  assert.equal(modalOk, true, '对象级智能路由浮层未弹出')
  await shot('05-brief-smart-router.png')
  await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await sleep(80)

  // 6. 3 个月压力测试 (44 条) + 全文检索「垫资」
  await click('[data-testid="scenario-scale3m"]')
  await evaluate(`(() => {
    const inp = document.querySelector('[data-testid="sb-search-input"]');
    inp.value = '垫资';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(120)
  const hitCount = await evaluate<number>(`document.querySelectorAll('#sb-list-region .session-row').length`)
  assert.ok(hitCount >= 3, `全文搜索「垫资」命中不足: ${hitCount}`)
  await shot('06-scale-3months-search.png')

  // 验证归档与恢复
  await evaluate(`(() => {
    const inp = document.querySelector('[data-testid="sb-search-input"]');
    inp.value = '';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await sleep(80)
  await click('[data-testid="archive-btn-s-nh-1"]')
  await click('[data-testid="filter-archived"]')
  const archivedHit = await evaluate<boolean>(`Boolean(document.querySelector('[data-testid="session-row-s-nh-1"]'))`)
  assert.equal(archivedHit, true, '归档后在「已归档」筛选中应能找回 s-nh-1')
  await click('[data-testid="archive-btn-s-nh-1"]')

  // 7. 窄栏 rail 点击搜索自动展开并聚焦输入框（非死按钮）
  await click('[data-testid="scenario-week"]')
  await click('[data-testid="sidebar-collapse-btn"]')
  await click('[data-testid="rail-search-btn"]')
  const searchFocused = await evaluate<boolean>(`document.activeElement?.id === 'sb-search-input'`)
  assert.equal(searchFocused, true, '窄栏点搜索后未展开并聚焦搜索框')

  // 8. Phase 1 + DSH Slot 透视
  await click('[data-testid="mode-phase1"]')
  await click('[data-testid="slot-xray-btn"]')
  await shot('07-phase1-slot-xray.png')
  await click('[data-testid="slot-xray-btn"]')

  // 9. 现状痛点对照（顺手断言本周三问页暴露 draftMode 下拉框）
  await click('[data-testid="mode-current"]')
  await click('[data-testid="nav-brief-btn"]')
  const hasDraftMode = await evaluate<boolean>(`(document.getElementById('root')?.textContent ?? '').includes('draftMode: keep')`)
  assert.equal(hasDraftMode, true, '现状对照本周三问页未展示 draftMode 下拉框痛点')
  await click('[data-testid="new-session-btn"]')
  const legacyText = await evaluate<string>(`document.querySelector('.legacy-hero')?.textContent ?? ''`)
  assert.ok(legacyText.includes('探索未至之境') && legacyText.includes('Standard'), `现状对照缺少穿帮文案`)
  await shot('08-current-pain-contrast.png')

  // 10. 深色主题 + 窄栏折叠态 + Phase 2 发起台
  await click('[data-testid="mode-phase2"]')
  await click('[data-testid="theme-toggle-btn"]')
  await click('[data-testid="sidebar-collapse-btn"]')
  await shot('09-dark-theme-rail.png')

  // 11. 首次空态零演示残留断言
  await click('[data-testid="theme-toggle-btn"]')
  await click('[data-testid="sidebar-collapse-btn"]')
  await click('[data-testid="scenario-empty"]')
  const emptyText = await evaluate<string>(`document.getElementById('root')?.textContent ?? ''`)
  assert.equal(emptyText.includes('江北机场'), false, '首次空态泄漏演示数据「江北机场」')
  assert.equal(emptyText.includes('岚山港'), false, '首次空态泄漏演示数据「岚山港」')

  // 12. 390×844 移动端零横向溢出 + 评审条单行高度 <= 48px
  await click('[data-testid="scenario-week"]')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await sleep(160)
  const barHeight = await evaluate<number>(`document.querySelector('.review-bar')?.getBoundingClientRect().height ?? 999`)
  assert.ok(barHeight <= 48, `移动端顶部评审条高度超标 (${barHeight}px > 48px)`)
  console.log(`✓ mobile review-bar height: ${barHeight}px`)
  await shot('10-mobile-390.png')

  assert.equal(errors.length, 0, `JS 运行异常: ${errors.join('; ')}`)
  assert.equal(remoteRequests.length, 0, `发现外部网络请求: ${remoteRequests.join('; ')}`)
  console.log('✓ e2e passed — 0 JS errors, 0 remote requests, 10 shots saved')
} finally {
  try { ws?.close() } catch {}
  try { chrome?.kill() } catch {}
  await sleep(250)
  if (profile) {
    try { fs.rmSync(profile, { recursive: true, force: true }) } catch {}
  }
}
