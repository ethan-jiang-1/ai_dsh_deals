/**
 * 红蓝对抗端到端自动化验证（真实 headless Chrome + CDP 键鼠事件），
 * 覆盖全部验收路径、Round-4 回归守卫与 4 个定制扩展口子，截取 16 张真实视口 PNG 至 prototype-v2/screenshots/。
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'boss-harness-v2.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

interface CdpBox {
  missing?: boolean
  disabled?: boolean
  x: number
  y: number
  w: number
  h: number
  hit: boolean
}

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

try {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-boss-v2-e2e-'))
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
      pending.set(id, (r) => (r.error ? reject(new Error(JSON.stringify(r.error))) : resolve((r.result ?? {}) as Record<string, unknown>)))
      ws!.send(JSON.stringify({ id, method, params }))
    })

  const ev = async <T = unknown>(expr: string): Promise<T> => {
    const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true })
    if (r.exceptionDetails) {
      const details = r.exceptionDetails as { exception?: { description?: string }; text?: string }
      throw new Error(details.exception?.description ?? details.text ?? expr)
    }
    return (r.result as { value: T }).value
  }

  const waitFor = async (expr: string, label: string) => {
    for (let i = 0; i < 60; i++) {
      if (await ev<boolean>(expr)) return
      await sleep(80)
    }
    const snippet = await ev<string>('document.body?.innerText.slice(0, 400) ?? ""')
    throw new Error(`等待超时 [${label}]: ${snippet}`)
  }

  const locate = (selectorExpr: string) =>
    ev<CdpBox>(`(() => {
      const el = ${selectorExpr};
      if (!el) return { missing: true, x: 0, y: 0, w: 0, h: 0, hit: false };
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      const top = el.ownerDocument.elementFromPoint(x, y);
      return {
        disabled: Boolean(el.disabled),
        x, y, w: r.width, h: r.height,
        hit: top === el || el.contains(top),
      };
    })()`)

  const clickBox = async (box: CdpBox, label: string) => {
    assert.ok(!box.missing && !box.disabled && box.w > 0 && box.h > 0 && box.hit, `不可点击 [${label}]: ${JSON.stringify(box)}`)
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await cmd('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 })
    }
    await sleep(120)
  }

  const clickText = async (text: string) => {
    const box = await locate(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)})`)
    await clickBox(box, text)
  }

  const clickSel = async (sel: string, label = sel) => {
    const box = await locate(`document.querySelector(${JSON.stringify(sel)})`)
    await clickBox(box, label)
  }

  const setInputValue = async (id: string, value: string) => {
    await ev(`(() => {
      const el = document.getElementById(${JSON.stringify(id)});
      if (!el) throw new Error('missing input ' + ${JSON.stringify(id)});
      el.scrollIntoView({ block: 'center' });
      el.focus();
      el.select();
    })()`)
    await cmd('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 })
    await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 })
    await cmd('Input.insertText', { text: value })
    await sleep(100)
  }

  const assertIconsBounded = async (label: string) => {
    const oversized = await ev<{ w: number; h: number; cls: string }[]>(`(() => {
      return [...document.querySelectorAll('svg')]
        .map(s => {
          const r = s.getBoundingClientRect();
          return { w: r.width, h: r.height, cls: s.parentElement?.className || s.parentElement?.tagName || '' };
        })
        .filter(x => x.w > 48 || x.h > 48);
    })()`)
    assert.deepEqual(oversized, [], `[${label}] 发现超大异常 SVG: ${JSON.stringify(oversized)}`)
  }

  const assertTopbarNoClip = async (label: string) => {
    const box = await ev<{ pillRight: number; rightLeft: number; topbarScrollW: number; topbarClientW: number }>(`(() => {
      const tb = document.getElementById('sticky-topbar');
      const pill = tb.querySelector('.source-pill');
      const right = tb.querySelector('.topbar-right');
      return {
        pillRight: pill ? pill.getBoundingClientRect().right : 0,
        rightLeft: right ? right.getBoundingClientRect().left : 99999,
        topbarScrollW: tb.scrollWidth,
        topbarClientW: tb.clientWidth,
      };
    })()`)
    assert.ok(box.pillRight <= box.rightLeft + 1, `[${label}] 顶栏来源胶囊被右侧控件遮挡/截断: ${JSON.stringify(box)}`)
  }

  const assertRulerNoOverlap = async (label: string) => {
    const overlaps = await ev<string[]>(`(() => {
      const els = [...document.querySelectorAll('.ruler-marker-label, .ruler-tick-label')]
        .map(el => ({ text: el.textContent.trim(), r: el.getBoundingClientRect() }))
        .filter(x => x.r.width > 0 && x.r.height > 0);
      const hits = [];
      for (let i = 0; i < els.length; i++) {
        for (let j = i + 1; j < els.length; j++) {
          const a = els[i].r, b = els[j].r;
          const inter = !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
          if (inter) hits.push(els[i].text + ' <-> ' + els[j].text);
        }
      }
      return hits;
    })()`)
    assert.deepEqual(overlaps, [], `[${label}] 毛利标尺标签发生重叠: ${JSON.stringify(overlaps)}`)
  }

  const shot = async (filename: string) => {
    await ev(`document.querySelector('.toast-bar')?.classList.remove('visible')`)
    await assertIconsBounded(filename)
    await sleep(160)
    const r = await cmd('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    fs.writeFileSync(path.join(SHOT_DIR, filename), Buffer.from(String(r.data), 'base64'))
    console.log(`  shot -> screenshots/${filename}`)
  }

  await cmd('Page.enable')
  await cmd('Runtime.enable')
  await cmd('Network.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 2, mobile: false })

  // 1. 桌面 1440x960 浅色首屏
  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await waitFor('document.readyState === "complete" && !!document.getElementById("brief-hero")', 'brief-ready')
  const bodyText = await ev<string>('document.body.innerText')
  for (const token of ['¥8,500,000', '8.86%', '¥9,135,165.65', '¥750,000', '岚山港', '4 项红灯', 'Pipeline 虚高']) {
    assert.ok(bodyText.includes(token), `首屏缺少真实数字/事实: ${token}`)
  }
  const geometry = await ev<{ topbarBottom: number; heroTop: number; alertCount: number; scrollOverflow: boolean }>(`(() => {
    const topbar = document.getElementById('sticky-topbar').getBoundingClientRect();
    const hero = document.getElementById('brief-hero').getBoundingClientRect();
    return {
      topbarBottom: topbar.bottom,
      heroTop: hero.top,
      alertCount: document.querySelectorAll('.alert-card').length,
      scrollOverflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  })()`)
  assert.ok(geometry.topbarBottom <= geometry.heroTop, `sticky 顶栏遮挡首屏标题: ${JSON.stringify(geometry)}`)
  assert.equal(geometry.alertCount, 3, '首屏应为 3 列优先决策警报')
  assert.equal(geometry.scrollOverflow, false, '桌面端不应横向溢出')
  assert.ok(await ev<boolean>('!!document.querySelector("[data-testid=jump-strip]")'), '警报下方应显示轻量快捷跳转条')
  await shot('v2-brief-light.png')
  // 重新读取按钮必须真实刷新 DOM 时间戳
  const readBefore = await ev<string>('document.querySelector("[data-testid=last-read-at]").textContent')
  await clickSel('#reread-btn', 'reread-btn')
  await waitFor('document.querySelector("[data-testid=last-read-at]").textContent.includes("本地重读 ")', 'reread-dom-updated')
  const readAfter = await ev<string>('document.querySelector("[data-testid=last-read-at]").textContent')
  assert.notEqual(readAfter, readBefore, '点击重新读取应真实更新 DOM 中的读取时间戳')
  console.log('1 PASS 桌面 1440x960 浅色首屏（真实引擎数字、零遮挡、快捷跳转条、重新读取刷新 DOM）')

  // 2. 深色主题切换
  await clickSel('#theme-toggle-btn', 'theme-toggle')
  assert.equal(await ev<string>('document.documentElement.getAttribute("data-theme")'), 'dark')
  await ev('window.scrollTo(0, 0)')
  await shot('v2-brief-dark.png')
  await clickSel('#theme-toggle-btn', 'theme-toggle-back')
  assert.equal(await ev<string>('document.documentElement.getAttribute("data-theme")'), 'light')
  console.log('2 PASS 深色主题切换与还原（顶部完整首屏）')

  // 3. 右侧原生原文工作台 + 高亮 + 顶栏零截断 + Escape 焦点恢复
  const lanshanEvSelector = '[data-deal-id="OPP-1102"] .ev-chip'
  const expectedEvId = await ev<string>(`document.querySelector(${JSON.stringify(lanshanEvSelector)}).getAttribute('data-evidence-id')`)
  await clickSel(lanshanEvSelector, 'lanshan-evidence-chip')
  await waitFor('!!document.getElementById("evidence-drawer")', 'drawer-open')
  const hlText = await ev<string>('document.querySelector("[data-testid=drawer-highlight]")?.textContent ?? ""')
  assert.ok(hlText.length > 0, '文档原件工作台应显示高亮摘录 <mark>')
  await assertTopbarNoClip('evidence-drawer')
  await shot('v2-evidence-drawer.png')
  await cmd('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await waitFor('document.getElementById("evidence-drawer") === null', 'drawer-closed')
  const restoredEvId = await ev<string>('document.activeElement?.getAttribute("data-evidence-id") ?? ""')
  assert.equal(restoredEvId, expectedEvId, '按 Escape 关闭工作台后焦点应回到原触发证据芯片')
  console.log('3 PASS 右侧原文工作台全文高亮、顶栏零截断与 Escape 焦点恢复')

  // 4. 报价谈判沙盒 + 毛利标尺零重叠 + 防自欺护栏 + 6位小数 + 58年无有限解 + 脏输入禁用跳转 + 还原
  await setInputValue('sb-quote-wan', '940')
  await setInputValue('sb-warranty', '2')
  await setInputValue('sb-funding', '120')
  await waitFor('document.querySelector("[data-testid=sandbox-banner]").innerText.includes("沙盒试算中")', 'sandbox-modified')
  assert.ok(await ev<boolean>('document.querySelector("[data-testid=history-stress-guard]") !== null'), '人天低于历史中位数应触发防自欺提醒')
  const simTextBefore = await ev<string>('document.querySelector("[data-testid=sandbox-sim-box]").innerText')
  assert.ok(simTextBefore.includes('+'), '推演 box 应显示正向 delta')
  // 截取毛利标尺（-10%..30% 双层标签防重叠）并做包围盒两两零相交断言
  await ev('document.querySelector(".ruler-card").scrollIntoView({ block: "center" })')
  await assertRulerNoOverlap('modified-ruler')
  await shot('v2-quote-ruler.png')
  // 截取同时包含推演对比与历史压力护栏的沙盒画面
  await ev('document.getElementById("quote-sandbox").scrollIntoView({ block: "center" })')
  await shot('v2-quote-sandbox.png')

  // 负毛利钳制态：输入 200 万触发 < -10% 负毛利并验证左向箭头与标签零重叠
  await setInputValue('sb-quote-wan', '200')
  await waitFor('document.querySelector(".ruler-marker-label.sim")?.textContent.includes("←")', 'ruler-clamped-negative')
  await assertRulerNoOverlap('clamped-negative-ruler')

  // 6 位小数精确到分：输入底线 913.516566 万元无报错且可正常带入会话
  await setInputValue('sb-quote-wan', '913.516566')
  await waitFor('document.querySelectorAll(".lever-err").length === 0 && !document.getElementById("send-sandbox-session-btn").disabled', 'six-decimal-valid')

  // 按历史 1600 人天压力测试
  await clickSel('#btn-stress-days', 'stress-1600-days')
  await waitFor('document.getElementById("sb-days").value === "1600"', 'stress-applied')
  assert.ok(await ev<boolean>('document.querySelector("[data-testid=history-stress-guard]") === null'), '切换至 1600 人天后压力提醒应解除')

  // 红队极端输入：高质保 58 年（58 * 1.5% = 87%，分母 < 0 触达底线与目标均无有限报价解）
  await setInputValue('sb-warranty', '58')
  await waitFor('!!document.querySelector("[data-testid=unsolvable-notice]")', 'unsolvable-58y')
  const unsolvableText = await ev<string>('document.querySelector("[data-testid=unsolvable-notice]").innerText')
  assert.ok(unsolvableText.includes('无有限报价解'), `58 年质保应明确提示无有限报价解: ${unsolvableText}`)
  const sandboxHtml58 = await ev<string>('document.getElementById("quote-sandbox").innerText')
  assert.ok(!/NaN|Infinity|¥0\.00/.test(sandboxHtml58), `58 年质保无解态不得出现 NaN/Infinity/¥0.00: ${sandboxHtml58}`)
  await ev('document.querySelector("[data-testid=unsolvable-notice]").scrollIntoView({ block: "center" })')
  await shot('v2-quote-unsolvable.png')

  // 脏输入阻断：负数报价应触发 .sandbox-banner.invalid、sim box .stale 并禁用带入会话按钮
  await setInputValue('sb-quote-wan', '-100')
  await waitFor('!!document.querySelector(".sandbox-banner.invalid")', 'dirty-banner-invalid')
  assert.equal(await ev<boolean>('document.getElementById("send-sandbox-session-btn").disabled'), true, '存在输入错误时带入会话按钮必须禁用')
  assert.equal(await ev<boolean>('document.querySelector("[data-testid=sandbox-sim-box]").classList.contains("stale")'), true, '存在输入错误时推演卡应标为 stale')

  // 非法输入拦截：负数 & 小数人天
  await setInputValue('sb-days', '-50')
  await sleep(100)
  assert.ok(await ev<string>('document.getElementById("quote-sandbox").innerText').then((t) => t.includes('非负整数')), '负数人天应被拦截并给出提示')
  await setInputValue('sb-days', '12.5')
  await sleep(100)
  assert.ok(await ev<string>('document.getElementById("quote-sandbox").innerText').then((t) => t.includes('非负整数')), '小数人天应被拦截')

  // 还原原报价
  await clickSel('#sandbox-reset-btn', 'sandbox-reset')
  await waitFor('document.getElementById("sb-quote-wan").value === "880" && document.getElementById("sb-days").value === "1200"', 'sandbox-reset-done')
  assert.ok(await ev<boolean>('!document.querySelector("[data-testid=sandbox-banner]").innerText.includes("沙盒试算中")'), '还原后隔离条应消失')
  assert.equal(await ev<boolean>('document.getElementById("send-sandbox-session-btn").disabled'), false, '还原后带入会话按钮应恢复可用')
  console.log('4 PASS 报价谈判沙盒、标尺零重叠、负毛利钳制、6位小数、58年无有限解、脏输入禁发与还原')

  // 5. 上下文跳转 deals 会话 + 草稿保护「追加到末尾」+ tool.call.toolview 卡 + 右侧原文同屏联动 + 周报节奏预览
  await clickSel('[data-nav="session"]', 'nav-session')
  await waitFor('!!document.getElementById("session-composer-input")', 'session-ready')
  await setInputValue('session-composer-input', '先问一下法务条款')
  await clickSel('[data-nav="brief"]', 'nav-brief-back')
  await waitFor('!!document.getElementById("send-sandbox-session-btn")', 'brief-back-ready')
  await clickSel('#send-sandbox-session-btn', 'launch-quote-session')
  await waitFor('!!document.querySelector("[data-testid=draft-guard]")', 'draft-guard-shown')
  assert.equal(await ev<string>('document.getElementById("session-composer-input").value'), '先问一下法务条款', '草稿保护未确认前不得覆写原草稿')
  await shot('v2-session-draft-guard.png')
  await clickText('追加到末尾')
  await clickSel('#session-send-btn', 'session-send')
  await waitFor('!!document.querySelector("[data-tool-card=deals_quote]")', 'tool-card-rendered')
  const appendedUserText = await ev<string>('document.querySelector(".msg-user").innerText')
  assert.ok(appendedUserText.includes('先问一下法务条款') && appendedUserText.includes('BJ-2026-1201'), `追加到末尾后用户气泡应保留全部内容: ${appendedUserText}`)
  assert.ok(await ev<boolean>('!!document.querySelector("[data-testid=append-notice]")'), '追加发送后应诚实显示追加说明条')
  const toolText = await ev<string>('document.querySelector("[data-tool-card=deals_quote]").innerText')
  assert.ok(toolText.includes('¥9,135,165.65'), '工具卡应呈现真实底线价 ¥9,135,165.65')
  const healthCardText = await ev<string>('document.querySelector("[data-tool-card=deals_health]").innerText')
  assert.ok(healthCardText.includes('+20.00%'), `deals_health 工具卡应以自然百分比展示 +20.00%: ${healthCardText}`)
  assert.ok(!healthCardText.includes('bps'), `deals_health 工具卡不应暴露原始 bps 术语: ${healthCardText}`)
  // 等待 submitComposer 的 30ms smooth scroll 落定，避免点击途中元素位移
  await sleep(450)
  await clickSel('[data-tool-card="deals_quote"] .ev-chip', 'toolcard-ev-chip')
  await waitFor('!!document.getElementById("evidence-drawer")', 'session-drawer-open')
  await assertTopbarNoClip('session-drawer')
  await shot('v2-session-toolcard.png')
  await cmd('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await waitFor('document.getElementById("evidence-drawer") === null', 'session-drawer-closed')

  // 预览周报节奏：状态从「未开启」更新为「已预览·未创建」
  assert.equal(await ev<string>('document.querySelector("[data-testid=rhythm-status-label]").textContent'), '未开启')
  await clickSel('[data-scenario="schedule-enable"]', 'replay-schedule-enable')
  await waitFor('!!document.querySelector("[data-tool-card=schedule_preview]")', 'schedule-preview-rendered')
  assert.equal(await ev<string>('document.querySelector("[data-testid=rhythm-status-label]").textContent'), '已预览·未创建', '回放定时预览后侧栏状态应更新为已预览·未创建')
  await clickSel('[data-nav="rhythm"]', 'nav-rhythm')
  await waitFor('document.body.innerText.includes("已预览·未创建")', 'rhythm-view-updated')
  await shot('v2-rhythm.png')
  console.log('5 PASS 上下文跳转、草稿保护「追加到末尾」、定制工具卡、原文联动与周报节奏预览态')

  // 6. 不完美现实态（含 M2 滞后徽标）+ 业财口径差异卡 + 数据血缘视图
  await clickSel('[data-nav="brief"]', 'nav-brief-for-imperfect')
  await clickSel('[data-reality="imperfect"]', 'reality-imperfect')
  await waitFor('!!document.querySelector("[data-testid=mail-lag-banner]") && !!document.querySelector("[data-testid=finance-reconciliation]") && !!document.querySelector("[data-testid=m2-lag-badge]")', 'imperfect-shown')
  await ev('document.querySelector("[data-testid=finance-reconciliation]").scrollIntoView({ block: "center" })')
  await shot('v2-imperfect-brief.png')
  await clickSel('[data-nav="sources"]', 'nav-sources')
  await waitFor('document.body.innerText.includes("SHA-256") && document.body.innerText.includes("合并单元格")', 'sources-imperfect-ready')
  assert.ok(await ev<boolean>('document.body.innerText.includes("规则配置")'), '规则.json 应标为规则配置而非原始文档')
  await shot('v2-imperfect-sources.png')
  console.log('6 PASS 不完美现实态（滞后 9 天穿透 M2、业财双口径差异、合并单元格跳过、规则配置标签）')

  // 7. 首次冷启动空态（跨 brief / sources / session 零演示残留）
  const forbiddenDemoTokens = ['江北机场', '岚山港', '已读账本与原件（20）', 'deals-workspace/生意管家']
  await clickSel('[data-reality="empty"]', 'reality-empty')
  await waitFor('document.body.innerText.includes("已读账本与原件（0）")', 'sources-empty-ready')
  const sourcesEmptyText = await ev<string>('document.body.innerText')
  for (const tok of forbiddenDemoTokens) {
    assert.ok(!sourcesEmptyText.includes(tok), `空态 sources 页泄漏演示内容: ${tok}`)
  }
  await clickSel('[data-nav="session"]', 'nav-session-empty')
  await waitFor('document.querySelector("[data-nav=session]")?.getAttribute("aria-current") === "page" && document.body.innerText.includes("deals 只读会话")', 'session-empty-ready')
  assert.equal(await ev<number>('document.querySelectorAll("[data-scenario=quote-jiangbei], [data-scenario=risk-lanshan], [data-scenario=cash-overdue]").length'), 0, '空态 session 页不应渲染任何演示回放按钮')
  const sessionEmptyText = await ev<string>('document.body.innerText')
  for (const tok of forbiddenDemoTokens) {
    assert.ok(!sessionEmptyText.includes(tok), `空态 session 页泄漏演示内容: ${tok}`)
  }
  await clickSel('[data-nav="brief"]', 'nav-brief-empty')
  await waitFor('!!document.querySelector("[data-testid=empty-state]")', 'empty-shown')
  assert.equal(await ev<boolean>('document.querySelector(".demo-pill") === null'), true, '首次空态顶栏不应残留演示账本胶囊')
  const emptyTopbarText = await ev<string>('document.getElementById("sticky-topbar").innerText')
  assert.ok(!emptyTopbarText.includes('2026Q4') && !emptyTopbarText.includes('2026-12-18'), `空态顶栏不应残留演示季度或日期: ${emptyTopbarText}`)
  const emptyText = await ev<string>('document.body.innerText')
  assert.ok(emptyText.includes('0 份已读文件'), '首次空态页脚应显示 0 份已读文件')
  assert.ok(emptyText.includes('接入业务数据后自动生成'), '首次空态侧栏不应残留演示快捷追问')
  await shot('v2-empty-coldstart.png')
  await clickText('体验演示账本（2026Q4）')
  await waitFor('!!document.getElementById("brief-hero")', 'restored-complete')
  console.log('7 PASS 首次冷启动空态 3 步零录入引导（跨 brief/sources/session 零演示残留）')

  // 8. 4 个定制扩展口子：连接器/MCP 定制与守卫预演、规则.json 实时覆盖与 YAML 导出、模型口子与自由追问模拟器
  await clickSel('[data-nav="sources"]', 'nav-sources-customize')
  await waitFor('!!document.querySelector("[data-sources-tab=connectors]")', 'sources-subtabs-ready')
  await clickSel('[data-sources-tab="connectors"]', 'tab-connectors')
  await waitFor('!!document.querySelector("[data-testid=connectors-studio]")', 'connectors-ready')
  await clickSel('[data-probe-btn="l1-feishu"]', 'probe-feishu')
  await waitFor('!!document.querySelector("[data-probe-result=l1-feishu]")', 'probe-feishu-done')
  const feishuProbeText = await ev<string>('document.querySelector("[data-connector-id=l1-feishu]").innerText')
  assert.ok(feishuProbeText.includes('lark_doc_read') && feishuProbeText.includes('lark_im_send_message'), '飞书连接器应展示放行读工具与被拦截发消息工具')
  await setInputValue('mcp-name', '金蝶云星辰应收只读')
  await setInputValue('mcp-server-name', 'kingdee_star')
  await setInputValue('mcp-endpoint', 'https://kingdee-ro.internal.example/mcp')
  await setInputValue('mcp-cred-ref', 'KINGDEE_READ_TOKEN')
  await setInputValue('mcp-tools', 'erp_query_ledger, erp_create_voucher, custom_mystery_op')
  await clickSel('#mcp-add-btn', 'mcp-add-btn')
  await waitFor('!!document.querySelector("[data-connector-id=custom-kingdee_star]")', 'custom-mcp-added')
  const kingdeeText = await ev<string>('document.querySelector("[data-connector-id=custom-kingdee_star]").innerText')
  assert.ok(kingdeeText.includes('custom_mystery_op（未核准）'), `未知工具应被默认拒绝白名单拦截: ${kingdeeText}`)

  // 验证临时自定义连接器可正常移除
  await setInputValue('mcp-name', '临时测试连接器')
  await setInputValue('mcp-server-name', 'temp_demo')
  await setInputValue('mcp-endpoint', 'https://temp-ro.internal.example/mcp')
  await clickSel('#mcp-add-btn', 'mcp-add-temp')
  await waitFor('!!document.querySelector("[data-connector-id=custom-temp_demo]")', 'temp-mcp-added')
  await clickSel('[data-remove-connector="custom-temp_demo"]', 'mcp-remove-temp')
  await waitFor('document.querySelector("[data-connector-id=custom-temp_demo]") === null', 'temp-mcp-removed')

  await ev('document.querySelector("[data-connector-id=custom-kingdee_star]").scrollIntoView({ block: "center" })')
  await shot('v2-connectors-studio.png')

  await clickSel('[data-sources-tab="customize"]', 'tab-customize')
  await waitFor('!!document.querySelector("[data-testid=customize-studio]")', 'customize-ready')
  await setInputValue('rule-floor-pct', '8')
  await setInputValue('rule-high-conf-pct', '80')
  await waitFor('document.querySelector("[data-testid=rule-live-preview]").innerText.includes("有条件接") && document.querySelector("[data-testid=rule-live-preview]").innerText.includes("¥26,500,000")', 'rule-live-verdict-and-m1-changed')
  await clickSel('[data-export-tab="cordis"]', 'export-tab-cordis')
  await waitFor('document.querySelector("[data-testid=export-code-block]").innerText.includes("kingdee_star")', 'cordis-yaml-ready')
  const yamlText = await ev<string>('document.querySelector("[data-testid=export-code-block]").innerText')
  assert.ok(yamlText.includes('${credential:KINGDEE_READ_TOKEN}'), `导出 YAML 应使用凭据引用: ${yamlText}`)
  await ev('window.scrollTo(0, 0)')
  await shot('v2-rules-export.png')
  await clickSel('#rules-reset-btn', 'rules-reset-btn')
  await waitFor('document.getElementById("rule-floor-pct").value === "12" && document.getElementById("rule-high-conf-pct").value === "60"', 'rules-reset-done')

  await clickSel('[data-nav="session"]', 'nav-session-freeform')
  await waitFor('!!document.getElementById("model-port-toggle")', 'model-port-ready')
  await clickSel('#model-port-toggle', 'open-model-port')
  await waitFor('!!document.querySelector("[data-testid=model-port-drawer]")', 'model-drawer-open')
  await clickSel('[data-llm-preset="corp-gateway"]', 'select-corp-gateway')
  await waitFor('document.querySelector("[data-testid=model-port-drawer]").innerText.includes("openai-completions") && document.getElementById("model-port-toggle").innerText.includes("配置预览·仍走本地模拟")', 'gateway-yaml-shown')
  const modelYaml = await ev<string>('document.querySelector("[data-testid=model-port-drawer] pre").innerText')
  assert.ok(modelYaml.includes('\n- id: llm-pi-ai\n'), `模型 YAML 应为顶层目标补丁: ${modelYaml}`)
  // 粘贴明文密钥必须报错并阻断导出
  await setInputValue('llm-apikey-env', 'sk-leak-123')
  await waitFor('document.querySelector("[data-testid=model-port-drawer]").innerText.includes("已阻断导出")', 'plaintext-secret-blocked')
  await clickSel('[data-llm-preset="corp-gateway"]', 'restore-corp-gateway')
  await waitFor('document.querySelector("[data-testid=model-port-drawer]").innerText.includes("openai-completions") && !document.querySelector("[data-testid=model-port-drawer]").innerText.includes("已阻断导出")', 'gateway-restored')
  await clickSel('#model-port-toggle', 'close-model-port')
  await setInputValue('session-composer-input', '如果江北机场报价 960 万、质保 2 年能接吗？')
  await clickSel('#session-send-btn', 'send-freeform-quote')
  await waitFor('[...document.querySelectorAll(".route-badge")].some(el => el.textContent.includes("本地确定性路由模拟")) && [...document.querySelectorAll("[data-tool-card=deals_quote]")].some(el => el.innerText.includes("960"))', 'freeform-quote-rendered')
  await setInputValue('session-composer-input', '帮我给宁海化工发一封催款邮件')
  await clickSel('#session-send-btn', 'send-freeform-guard')
  await waitFor('!!document.querySelector("[data-testid=guard-block-card]")', 'guard-block-rendered')
  const guardCardText = await ev<string>('document.querySelector("[data-testid=guard-block-card]").innerText')
  assert.ok(guardCardText.includes('smtp_send_email'), `写/发红线应拦截 smtp_send_email: ${guardCardText}`)
  await shot('v2-session-freeform-sim.png')
  console.log('8 PASS 4 个定制扩展口子（飞书守卫预演、自定义 MCP、规则.json 实时改判、Cordis YAML 导出、模型口子、自由追问与红线拦截）')

  // 9. 移动端 390x844 响应式零横向溢出
  await clickSel('[data-nav="brief"]', 'nav-brief-before-mobile')
  await waitFor('!!document.getElementById("brief-hero")', 'brief-ready-before-mobile')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await ev('window.scrollTo(0, 0)')
  await sleep(180)
  const mobileOverflow = await ev<{ iw: number; sw: number }>('({ iw: window.innerWidth, sw: document.documentElement.scrollWidth })')
  assert.ok(mobileOverflow.sw <= mobileOverflow.iw, `移动端发生横向溢出: ${JSON.stringify(mobileOverflow)}`)
  await shot('v2-brief-mobile.png')
  console.log(`9 PASS 移动端 390x844 零横向溢出 (${mobileOverflow.sw}/${mobileOverflow.iw})`)

  // 10. 硬断言：0 脚本异常 & 0 外部请求
  assert.deepEqual(errors, [], `运行时脚本异常: ${JSON.stringify(errors)}`)
  assert.deepEqual(remoteRequests, [], `出现非 file/data 外部请求: ${JSON.stringify(remoteRequests)}`)
  console.log('RUN_OK | errors: 0 | remoteRequests: 0 | shots: 16')
} catch (error) {
  console.error('FAILED:', error)
  process.exitCode = 1
} finally {
  ws?.close()
  chrome?.kill('SIGTERM')
  await sleep(120)
  if (profile) fs.rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 })
}
