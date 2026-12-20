/**
 * Repro for BUG-025 (P0): the V2-05 `ctx.tools.restrict` registration at the
 * preset scope removes every deal preset tool from the model-visible tool
 * list. A real deals session (mock OpenAI-compatible LLM, no external key)
 * sends only ["cua_run_code"]; expected deals_scan/overview/health/quote/etc.
 *
 * Run from anywhere: node _backlog/repro/BUG-025/repro-restrict-tools.ts
 * Exit 1 = the bug reproduces.
 */
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, statSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

function findRepoRoot(start: string): string {
  let dir = start
  for (let i = 0; i < 12; i += 1) {
    if (existsSync(join(dir, 'tools', 'harness.ts'))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error('repo root (tools/harness.ts) not found from ' + start)
}
const repoRoot = findRepoRoot(dirname(fileURLToPath(import.meta.url)))
const harnessTool = join(repoRoot, 'tools', 'harness.ts')
const harnessPatch = join(repoRoot, 'tools', 'harness.patch.yml')
const dataDir = join(repoRoot, 'deals-workspace', '生意管家')
const chromeBinary = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const runRoot = join(tmpdir(), 'deals-repro-restrict-' + Date.now())
const home = join(runRoot, 'home')
mkdirSync(runRoot, { recursive: true })

function tail(text: any, lines = 20) {
  return String(text).replace(/token=[^\s&]+/g, 'token=<redacted>').split('\n').slice(-lines).join('\n')
}

const seen: { toolNames: string[]; systemHead: string; roles: string[] }[] = []
let mockCalls = 0
const mock = createServer((req, res) => {
  const url = req.url ?? ''
  if (req.method === 'GET' && url.includes('/models')) {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ object: 'list', data: [{ id: 'fake-model', object: 'model', created: 0, owned_by: 'fake' }] }))
    return
  }
  if (req.method !== 'POST' || !url.includes('/chat/completions')) { res.writeHead(404); res.end(); return }
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    mockCalls += 1
    const body = JSON.parse(raw)
    const messages = Array.isArray(body.messages) ? body.messages : []
    const toolNames = Array.isArray(body.tools)
      ? body.tools.map((t: any) => String(t?.function?.name ?? t?.name ?? '')).filter(Boolean)
      : []
    seen.push({
      toolNames,
      systemHead: String(messages[0]?.content ?? '').slice(0, 200),
      roles: messages.map((m: any) => String(m.role)),
    })
    const content = toolNames.includes('deals_overview')
      ? 'E2E model saw deals tools'
      : 'E2E model saw no deals tools'
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' })
    const base = { id: `chatcmpl-${mockCalls}`, object: 'chat.completion.chunk', created: 1, model: 'fake-model' }
    res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }] })}\n\n`)
    res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`)
    res.write('data: [DONE]\n\n')
    res.end()
  })
})

async function main() {
  await new Promise<void>((r) => mock.listen(0, '127.0.0.1', () => r()))
  const mockPort = (mock.address() as any).port

  const overlayPath = join(runRoot, 'llm-overlay.yml')
  writeFileSync(overlayPath, [
    '- id: llm-pi-ai',
    '  config:',
    '    providers:',
    '      fakegw:',
    '        displayName: Fake Gateway',
    '        apiKeyEnv: FAKE_LLM_KEY',
    '        api: openai-completions',
    `        baseURL: http://127.0.0.1:${mockPort}/v1`,
    '        models:',
    '          - id: fake-model',
    '            name: Fake Model',
    '            contextWindow: 262144',
    '            maxTokens: 8192',
    '',
  ].join('\n'), 'utf8')

  const env: NodeJS.ProcessEnv = {
    ...process.env, DSH_HOME: home, DEALS_DATA_DIR: dataDir, DEALS_DEMO: '1', FAKE_LLM_KEY: 'fake-local-key',
  }
  const setup = spawnSync(process.execPath, [harnessTool, 'setup', '--home', home, '--profile', 'repro-restrict'], { cwd: repoRoot, env, encoding: 'utf8' })
  if (setup.status !== 0) throw new Error(`setup failed:\n${tail(setup.stdout + '\n' + setup.stderr)}`)
  let serverText = ''
  const server = spawn('dsh', ['--profile', 'repro-restrict', '--patch', harnessPatch, '--patch', overlayPath, '--port', '0', '--no-open'], {
    cwd: repoRoot, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.setEncoding('utf8'); server.stderr.setEncoding('utf8')
  server.stdout.on('data', (c: string) => { serverText += c })
  server.stderr.on('data', (c: string) => { serverText += c })
  let url: string | undefined
  for (let i = 0; i < 480 && !url; i += 1) {
    const m = /dsh web: (http:\/\/127\.0\.0\.1:\d+\/\?token=\S+)/.exec(serverText)
    if (m) url = m[1]
    else if (server.exitCode !== null) throw new Error(`dsh exited:\n${tail(serverText)}`)
    else await sleep(250)
  }
  if (!url) throw new Error('dsh did not start')

  const chromeDir = mkdtempSync(join(tmpdir(), 'deals-repro-restrict-chrome-'))
  const chrome = spawn(chromeBinary, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${chromeDir}`, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] })
  let cerr = ''
  chrome.stderr.setEncoding('utf8'); chrome.stderr.on('data', (c: string) => { cerr += c })
  let bws: string | undefined
  for (let i = 0; i < 120 && !bws; i += 1) {
    const m = /DevTools listening on (ws:\/\/\S+)/.exec(cerr)
    if (m) bws = m[1]; else await sleep(100)
  }
  if (!bws) throw new Error('chrome did not start')
  const port = Number(new URL(bws).port)
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json() as any
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise<void>((res, rej) => { ws.addEventListener('open', () => res(), { once: true }); ws.addEventListener('error', rej, { once: true }) })
  let seq = 0
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>()
  ws.addEventListener('message', (ev: any) => {
    const msg = JSON.parse(String(ev.data))
    if (typeof msg.id === 'number' && pending.has(msg.id)) {
      const p = pending.get(msg.id)!; pending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg)
    }
  })
  const send = (method: string, params: Record<string, any> = {}) => new Promise<any>((res, rej) => {
    const id = ++seq; pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression: string) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.result?.exceptionDetails) throw new Error('page eval error: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300))
    return r.result?.result?.value
  }
  const text = async () => String((await evaluate('document.body?.innerText ?? ""')) ?? '')
  const waitFor = async (fn: () => Promise<boolean>, ms = 20000) => {
    const until = Date.now() + ms
    while (Date.now() < until) {
      try { if (await fn()) return true } catch {}
      await sleep(300)
    }
    return false
  }

  try {
    await send('Page.enable'); await send('Runtime.enable')
    await send('Page.navigate', { url })
    await waitFor(async () => (await text()).includes('钱够不够') || (await text()).includes('Continue'), 30000)
    for (let i = 0; i < 40; i += 1) {
      const clicked = await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((el) => ['Continue', '继续'].includes((el.textContent || '').trim())); if (b) { b.click(); return true } return false })()`)
      const still = (await text()).includes('Preview Notice')
      if (!still) break
      await sleep(clicked ? 300 : 200)
    }
    await waitFor(async () => (await text()).includes('钱够不够'), 20000)
    await evaluate(`(() => { const b = document.querySelector('#dbt-section-quote button[aria-expanded]'); b?.click(); return Boolean(b) })()`)
    await sleep(400)
    await evaluate(`document.querySelector('[data-testid="session-bridge-btn"]')?.click()`)
    await waitFor(async () => String(await evaluate(`[...document.querySelectorAll('[data-composer-input], textarea')].map((e) => e.value ?? e.innerText ?? '').join(' ')`)).includes('BJ-2026-1201'), 20000)
    await sleep(500)
    await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((e) => /请选择模型|Select model/.test((e.textContent || '') + ' ' + (e.getAttribute('aria-label') || ''))); b?.click(); return Boolean(b) })()`)
    await waitFor(async () => (await evaluate(`document.querySelectorAll('[role="menuitemradio"]').length`)) > 0, 15000)
    await evaluate(`(() => { const item = [...document.querySelectorAll('[role="menuitemradio"]')].find((e) => (e.textContent || '').includes('Fake Model')); item?.click(); return Boolean(item) })()`)
    await sleep(700)
    await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((e) => (e.getAttribute('aria-label') || '') === '发送消息'); b?.click(); return Boolean(b) })()`)
    await waitFor(async () => seen.length > 0, 30000)

    const dealReq = seen.find((r) => r.systemHead.includes('你是「生意管家」'))
    if (!dealReq) throw new Error(`no deals prompt request seen: ${JSON.stringify(seen.map((r) => r.systemHead.slice(0, 80)))}`)
    console.log('REPRO tools sent to the deals model:', JSON.stringify(dealReq.toolNames))
    console.log('REPRO request roles:', JSON.stringify(dealReq.roles))
    const expected = ['deals_scan', 'deals_overview', 'deals_health', 'deals_quote', 'deals_snapshot', 'read', 'glob', 'grep', 'skill', 'schedule_create', 'schedule_edit', 'schedule_list', 'schedule_view', 'ask_user_question']
    const missing = expected.filter((name) => !dealReq.toolNames.includes(name))
    if (missing.length > 0) {
      console.error('REPRO FAIL: deals preset tools are missing from the real model request:', JSON.stringify(missing))
      process.exitCode = 1
    } else {
      console.log('REPRO PASS: deals preset tools are visible to the model')
    }
  } finally {
    try { ws.close() } catch {}
    try { chrome.kill('SIGTERM') } catch {}
    try { process.kill(-server.pid, 'SIGTERM') } catch { server.kill('SIGTERM') }
    await sleep(300)
    try { rmSync(chromeDir, { recursive: true, force: true }) } catch {}
    try { mock.close() } catch {}
    try { rmSync(runRoot, { recursive: true, force: true }) } catch {}
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.stack : e); process.exitCode = 1 })
