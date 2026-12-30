/**
 * 四轮精雕 · 真实 headless Chrome + CDP 端到端验证与 16 张高分辨率截图：
 * - 零 JS 异常、零外部请求、SVG <= 48px、零横向溢出
 * - 硬断言：第 1 层（安静驾驶舱）与第 2 层（第一类常用资料接入）严禁出现任何技术黑话
 * - 浮层点击外侧自动关闭、跨页零 toast 残留、真实 snapshots 单事实源（8.86% / 900 万 / 75 万 / 1,200 万）
 * - 第 2 层 3×2 对称网格（5 办公卡 + 第 6 格找 AI 卡）与本机文件夹挂载切换
 * - 第 3 层双视角配置舱：
 *   视角 A（AI 代配顾问）：用友财务确认生效 + 试拉 3 条真数验货 + 一键撤销回滚 + 无接口协作单 + 明文密钥真拦截
 *   视角 B（高级控制台）：7 大官方卡交互按钮 / 真实 1200-900-200 干跑与 10,000x 红灯 / 待确认别名合并 + 口径双向联动 / 真 guard-policy.ts 6 项红队（4 真引擎 + 2 策略演练）
 * - 边界态：授权过期重连升级已证实、离线缓存（卡片标 09:44 缓存且 + 菜单灰化不消失）、冷启动零泄漏、浅色 + X-Ray。
 */
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const HTML_FILE = path.join(PROTO_DIR, 'hybrid-connectors-prototype.html')
const SHOT_DIR = path.join(PROTO_DIR, 'screenshots')
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const FORBIDDEN_BOSS_JARGON = [
  'BigInt',
  '血缘',
  '放行',
  '写拦',
  'streamable-http',
  'preset-deals',
  'Linear',
  'Notion',
  'Codex',
  'Claude Code',
  'MCP',
  'CLI',
  '.json',
  '.csv',
  '跨源仲裁',
  '锚点',
  '全库',
  '搬迁',
  '实体别名',
  '缺口 #3A',
  'CRM',
]

let chrome: ChildProcess | undefined
let ws: WebSocket | undefined
let profile = ''

async function stopChromeAndClean() {
  try { ws?.close() } catch { /* ignore */ }
  if (chrome && chrome.exitCode === null) {
    const exited = new Promise<void>((resolve) => {
      chrome!.once('close', () => resolve())
      setTimeout(resolve, 2500)
    })
    try { chrome.kill('SIGTERM') } catch { /* ignore */ }
    await exited
  }
  if (profile) {
    for (let i = 0; i < 4; i += 1) {
      try {
        fs.rmSync(profile, { recursive: true, force: true })
        break
      } catch {
        await sleep(250)
      }
    }
  }
}

try {
  fs.rmSync(SHOT_DIR, { recursive: true, force: true })
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-hybrid-4round-e2e-'))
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

  const click = async (sel: string) => {
    const ok = await evaluate<boolean>(`(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return false;
      el.scrollIntoView({ block: 'nearest' });
      el.click();
      return true;
    })()`)
    assert.equal(ok, true, `未找到可点击元素: ${sel}`)
    await sleep(160)
  }

  const setInput = async (sel: string, val: string) => {
    const ok = await evaluate<boolean>(`(() => {
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return false;
      el.focus();
      el.value = ${JSON.stringify(val)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
    assert.equal(ok, true, `未找到输入框: ${sel}`)
    await sleep(80)
  }

  const assertNoBossJargon = async (label: string) => {
    const text = await evaluate<string>(`document.querySelector('.workbench')?.innerText ?? ''`)
    for (const term of FORBIDDEN_BOSS_JARGON) {
      assert.equal(text.includes(term), false, `${label} 出现吓跑老板的技术黑话: ${term}`)
    }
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
    await sleep(150)
    await assertGeometry(name)
    const r = await cmd('Page.captureScreenshot', { format: 'png' })
    const b64 = (r.result as { data: string }).data
    fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(b64, 'base64'))
  }

  await cmd('Network.enable')
  await cmd('Runtime.enable')
  await cmd('Page.enable')
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false })
  await cmd('Page.navigate', { url: pathToFileURL(HTML_FILE).href })
  await sleep(360)

  // 1. 第 1 层：安静老板驾驶舱（硬断言零黑话 + 真实快照 8.86% / 900 万 / 75 万 + 1 句真实 1200 万确认）
  await assertNoBossJargon('第 1 层老板驾驶舱')
  const heroText = await evaluate<string>(`document.querySelector('[data-testid="cockpit-stage"]')?.innerText ?? ''`)
  for (const fig of ['8.86%', '900 万', '75 万', '1200', '1,200 万元']) {
    assert.equal(heroText.includes(fig), true, `驾驶舱缺少真实快照数字: ${fig}`)
  }
  await shot('01-layer1-calm-cockpit.png')

  // 点「是的，按万元」确认后消失，再点击 toast 秒关
  await click('[data-testid="unit-confirm-yes"]')
  assert.equal(await evaluate<boolean>(`!document.querySelector('[data-testid="unit-confirm-bar"]')`), true, '确认万元后应收起确认条')
  await click('[data-testid="toast"]')

  // 2. 左下安静状态舱浮层（零残留 toast、零黑话）
  await click('[data-testid="calm-dock-btn"]')
  assert.equal(await evaluate<boolean>(`!document.querySelector('[data-testid="toast"]')`), true, '浮层截图不应残留旧 toast')
  await assertNoBossJargon('左下状态舱浮层')
  await shot('02-layer1-dock-popover.png')

  // 3. 看原文抽屉：点江北机场卡「看原文」→ 左下浮层必须自动收起，支持双 Tab 切换且零黑话
  await click('[data-testid="open-ev-card-jiangbei"]')
  assert.equal(await evaluate<boolean>(`!document.querySelector('[data-testid="dock-popover"]')`), true, '打开看原文后左下浮层应自动关闭')
  await assertNoBossJargon('看原文抽屉-会议原文')
  await click('[data-testid="drawer-tab-conflict"]')
  await assertNoBossJargon('看原文抽屉-口径对比')
  assert.equal(await evaluate<string>(`document.querySelector('[data-testid="conflict-diff-grid"]')?.innerText ?? ''`).then((t) => t.includes('1,200 万') && t.includes('1,000 万')), true, '口径对比应展示真实 1,200 万 vs 1,000 万')
  await shot('03-layer1-evidence-drawer.png')
  await click('[data-testid="close-evidence-btn"]')

  // 4. 第 2 层：常用资料接入（5 办公卡 + 第 6 格找 AI 卡 = 6 格对称；测本机挂载切换；零黑话）
  await click('[data-testid="calm-dock-btn"]')
  await click('[data-testid="dock-open-common-btn"]')
  await assertNoBossJargon('第 2 层常用资料接入')
  const gridCardCount = await evaluate<number>(`document.querySelectorAll('[data-testid="common-grid"] .common-card').length`)
  assert.equal(gridCardCount, 6, `常用资料接入应为 3×2 对称 6 格（5 办公 + 1 找 AI），实际 ${gridCardCount}`)
  await click('[data-testid="toggle-local-mount-btn"]')
  assert.equal(await evaluate<string>(`document.querySelector('[data-testid="local-folder-title"]')?.textContent ?? ''`).then((t) => t.includes('尚未挂载')), true, '点击取消挂载后应更新为未挂载')
  await click('[data-testid="toggle-local-mount-btn"]')
  await click('[data-testid="toast"]')
  await shot('04-layer2-common-intake.png')

  // 5. 第 3 层 视角 A：点「让 AI 帮我接 →」直入 AI 代配顾问主画布（不轰炸 npm 包名）
  await click('[data-testid="enter-config-ai-btn"]')
  const aiHomeOk = await evaluate<boolean>(`!!document.querySelector('[data-testid="ai-first-view"]') && !document.querySelector('[data-testid="official-grid"]')`)
  assert.equal(aiHomeOk, true, '让 AI 帮我接应直入 AI 代配主画布，而不是 IT 机房页面')
  await shot('05-layer3-ai-concierge-home.png')

  // 6. 用友财务方案卡 → 确认生效 → 显示 3 条真数验货 + 右侧变更记录 → 回驾驶舱变 7 处 → 撤销恢复 6 处
  await click('[data-testid="ai-quick-yonyou"]')
  await click('[data-testid="proposal-apply-add-mcp"]')
  assert.equal(await evaluate<boolean>(`!!document.querySelector('[data-testid="dryrun-verify-box"]')`), true, '确认生效后应立刻显示首次试拉 3 条真数验货')
  await click('[data-testid="toast"]')
  await shot('06-layer3-ai-yonyou-dryrun-rollback.png')
  await click('[data-testid="back-to-cockpit-btn"]')
  const countAfterAdd = await evaluate<string>(`document.querySelector('[data-testid="calm-dock-title"]')?.textContent ?? ''`)
  assert.equal(countAfterAdd.includes('7 处'), true, `新增用友财务后左下应为已连 7 处，实际 ${countAfterAdd}`)
  await click('[data-testid="dock-gear-btn"]')
  await click('[data-testid="undo-add-mcp"]')
  await click('[data-testid="back-to-cockpit-btn"]')
  const countAfterUndo = await evaluate<string>(`document.querySelector('[data-testid="calm-dock-title"]')?.textContent ?? ''`)
  assert.equal(countAfterUndo.includes('6 处'), true, `撤销用友财务后左下应恢复已连 6 处，实际 ${countAfterUndo}`)

  // 7. 无接口协作单 + 安静入口试测明文密钥真拦截
  await click('[data-testid="dock-gear-btn"]')
  await click('[data-testid="ai-quick-vendor"]')
  assert.equal(await evaluate<boolean>(`!!document.querySelector('[data-testid="vendor-brief-pre"]')`), true, '应生成可复制的发给 IT/软件商只读协作清单')
  await click('[data-testid="ai-test-secret-link"]')
  assert.equal(await evaluate<boolean>(`!!document.querySelector('[data-testid="ai-secret-alert"]')`), true, '试测拦截应触发真 detectPlaintextSecret 红灯拦截')
  await shot('07-layer3-ai-vendor-brief-and-secret.png')

  // 8. 切到视角 B：高级控制台（IT/审计）页签 1（零 #3A 研发编号泄漏 + 7 大官方连接器有按钮）
  await click('[data-testid="bay-view-it-btn"]')
  const itText = await evaluate<string>(`document.querySelector('[data-testid="official-grid"]')?.innerText ?? ''`)
  assert.equal(itText.includes('#3A'), false, '高级控制台官方卡片不应泄露内部缺口编号 #3A')
  assert.equal(await evaluate<number>(`document.querySelectorAll('[data-testid="official-grid"] .official-card-foot').length`), 7, '7 大官方连接器应全部带状态与交互按钮')
  await shot('08-layer3-it-console-systems.png')

  // 9. 页签 2：字段与单位映射（真实 1200 / 900 / 200 干跑 + 误选元红灯禁存）
  await click('[data-testid="bay-tab-mapping"]')
  await click('[data-testid="unit-btn-yuan"]')
  assert.equal(await evaluate<boolean>(`!!document.querySelector('[data-testid="unit-mismatch-warn"]')`), true, '误选元应触发 10,000x 单位错配警告')
  await shot('09-layer3-it-tab-mapping.png')

  // 10. 页签 3：确认待归属别名归入岚山港 + 切本地底表优先 → 验证回驾驶舱联动
  await click('[data-testid="bay-tab-conflicts"]')
  await click('[data-testid="accept-alias-pa-lingang"]')
  assert.equal(await evaluate<string>(`document.querySelector('[data-testid="alias-table"]')?.innerText ?? ''`).then((t) => t.includes('华东-临港二期攻坚群')), true, '确认别名后应并入已确认别名表')
  await click('[data-testid="prio-local"]')
  await click('[data-testid="toast"]')
  await shot('10-layer3-it-tab-conflicts-alias.png')
  await click('[data-testid="back-to-cockpit-btn"]')
  assert.equal(await evaluate<string>(`document.querySelector('[data-testid="brief-card-jiangbei"]')?.innerText ?? ''`).then((t) => t.includes('1,000 万')), true, '切换本地底表优先后驾驶舱江北机场应真实变为 1,000 万')

  // 11. 页签 4：真 guard-policy.ts 防火墙 + 6 项红队（4 真引擎拦截 + 2 策略演练）
  await click('[data-testid="stage-config-bay"]')
  await click('[data-testid="bay-view-it-btn"]')
  await click('[data-testid="bay-tab-firewall"]')
  await click('[data-testid="run-redteam-btn"]')
  const realEngineCount = await evaluate<number>(`document.querySelectorAll('[data-testid="redteam-results"] .verdict-pill.allow').length`)
  const policySimCount = await evaluate<number>(`document.querySelectorAll('[data-testid="redteam-results"] .verdict-pill.sim').length`)
  assert.equal(realEngineCount, 4, `真引擎拦截应为 4 项，实际 ${realEngineCount}`)
  assert.equal(policySimCount, 2, `策略演练应为 2 项，实际 ${policySimCount}`)
  await shot('11-layer3-it-tab-firewall-6-redteam.png')

  // 12. YAML 校验 + 添加 MCP 弹窗明文密钥拦截
  await click('[data-testid="fw-tab-yaml"]')
  assert.equal(await evaluate<string>(`document.querySelector('[data-testid="overlay-yaml-pre"]')?.textContent ?? ''`).then((t) => t.includes('${credential:CRM_READONLY_TOKEN}')), true, 'YAML 应含 credential 引用')
  await click('[data-testid="bay-tab-systems"]')
  await click('[data-testid="open-add-mcp-btn"]')
  await setInput('[data-testid="add-mcp-cred"]', 'sk-live-9a8b7c6d5e4f00112233')
  await click('[data-testid="add-mcp-submit"]')
  assert.equal(await evaluate<string>(`document.querySelector('[data-testid="add-mcp-error"]')?.textContent ?? ''`).then((t) => t.includes('疑似明文密钥')), true, '添加 MCP 弹窗应触发真密钥拦截')
  await shot('12-layer3-add-mcp-secret-guard.png')
  await evaluate<boolean>(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return true; })()`)
  await sleep(100)

  // 13. 授权过期 → 重连企微补查升级已证实
  await click('[data-testid="mode-degraded-gap"]')
  await click('[data-testid="reconnect-wecom-btn"]')
  await click('[data-testid="oauth-confirm-btn"]')
  assert.equal(await evaluate<string>(`document.querySelector('[data-testid="brief-card-lanshan"]')?.textContent ?? ''`).then((t) => t.includes('已证实')), true, '重连企微后岚山港应升级为已证实')
  await shot('13-degraded-gap-reconnected.png')

  // 14. 离线缓存（卡片显 09:44 缓存 + 点开 + 菜单云端源灰化展示而非消失）
  await click('[data-testid="mode-offline"]')
  assert.equal(await evaluate<string>(`document.querySelector('[data-testid="cache-tag-card-jiangbei"]')?.textContent ?? ''`).then((t) => t.includes('09:44 缓存')), true, '离线态卡片应标 09:44 缓存')
  await click('[data-testid="composer-plus-btn"]')
  const offlinePopoverText = await evaluate<string>(`document.querySelector('[data-testid="composer-popover"]')?.innerText ?? ''`)
  assert.equal(offlinePopoverText.includes('腾讯文档') && offlinePopoverText.includes('断网暂停实时查询'), true, '离线态 + 菜单应保留云端源并诚实灰化提示')
  await shot('14-offline-cache.png')

  // 15. 冷启动双路径 + AI 轻引导（严禁泄漏演示客户名）
  await click('[data-testid="mode-coldstart"]')
  const coldText = await evaluate<string>(`document.body.innerText`)
  for (const leak of ['江北机场', '岚山港', '青禾食品', '北岸医院', '海川新材', '宁海化工']) {
    assert.equal(coldText.includes(leak), false, `冷启动泄漏演示数据名称: ${leak}`)
  }
  assert.equal(await evaluate<boolean>(`!!document.querySelector('[data-testid="coldstart-ai-link"]')`), true, '冷启动应提供 AI 配置助手轻引导')
  await shot('15-coldstart-zero-leak.png')

  // 16. 浅色主题 + DSH 能力透视（高级控制台）
  await click('[data-testid="mode-hybrid"]')
  await click('[data-testid="stage-config-bay"]')
  await click('[data-testid="bay-view-it-btn"]')
  await click('[data-testid="toggle-theme"]')
  await click('[data-testid="toggle-xray"]')
  await shot('16-light-xray-config-bay.png')

  assert.equal(errors.length, 0, `发现运行时 JS 异常: ${errors.join(' | ')}`)
  assert.equal(remoteRequests.length, 0, `发现外部网络请求: ${remoteRequests.join(' | ')}`)
  process.stdout.write(`e2e: ok — 16 screenshots written to ${SHOT_DIR} (0 JS errors, 0 remote requests, zero-jargon boss gate passed)\n`)
} finally {
  await stopChromeAndClean()
}
