/**
 * Pure helpers shared by the page probe and its keyless tests.
 *
 * The page probe can either start an isolated harness or verify the URL a
 * launch already printed. These helpers keep that argument handling, token
 * redaction, and DSH access-failure guidance deterministic and testable
 * without a browser.
 */

export interface PageProbeOptions {
  keep: boolean
  url?: string
  screenshotDir?: string
}

/**
 * Read `--url <harness-url>` / `--url=<harness-url>`, `--screenshot-dir <dir>`
 * and `--keep` from argv. A leading `--` (which pnpm may forward) is ignored
 * so it cannot hide the flags after it.
 */
export function parsePageProbeOptions(argv: readonly string[]): PageProbeOptions {
  let keep = false
  let url: string | undefined
  let screenshotDir: string | undefined
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--') continue
    if (arg === '--keep') {
      keep = true
      continue
    }
    if (arg === '--url') {
      const value = argv[index + 1]
      if (value === undefined || value.trim() === '') throw new Error('--url 需要一个已启动 harness 的 URL')
      url = value
      index += 1
      continue
    }
    if (arg.startsWith('--url=')) {
      const value = arg.slice('--url='.length)
      if (value.trim() === '') throw new Error('--url 需要一个已启动 harness 的 URL')
      url = value
      continue
    }
    if (arg === '--screenshot-dir') {
      const value = argv[index + 1]
      if (value === undefined || value.trim() === '') throw new Error('--screenshot-dir 需要一个输出目录')
      screenshotDir = value
      index += 1
      continue
    }
    if (arg.startsWith('--screenshot-dir=')) {
      const value = arg.slice('--screenshot-dir='.length)
      if (value.trim() === '') throw new Error('--screenshot-dir 需要一个输出目录')
      screenshotDir = value
    }
  }
  return { keep, url, screenshotDir }
}

/** Remove harness token query values from logs and error text. */
export function redactToken(text: string): string {
  return String(text).replace(/token=[^\s&"'<>]+/g, 'token=<redacted>')
}

/**
 * A page unmount may abort its own in-flight snapshot fetch. Chrome reports
 * that as net::ERR_ABORTED with canceled=true; it is not a failed API call.
 * Real transport failures remain visible to the probe.
 */
export function isClientAbortedRequest(errorText: unknown, canceled?: unknown): boolean {
  return canceled === true || String(errorText ?? '') === 'net::ERR_ABORTED'
}

const FORBIDDEN_MESSAGE = '页面返回 403 forbidden：DSH Web 的 Host/Origin 请求来源校验拒绝了这次请求，不是生意管家插件报错。'
  + '启动 URL 的跨站/同站入口应由 host 的 same-origin bootstrap 处理（聊天里点 URL 或地址栏直开都应到首屏）；'
  + '现在仍看到 forbidden 说明入口回归：请用 pnpm probe:firefox-link --url 复核，停掉旧实例后重新 pnpm harness setup / pnpm start，'
  + '再用 pnpm probe:page --url 复核；不要只让用户换地址栏。'

const LOGIN_MESSAGE = '页面返回 401：登录 token 已失效，或这次请求没有带上登录 cookie。'
  + '请重新运行 pnpm start 取得新打印的 URL，并在同一浏览器里直接打开它；不要依赖旧链接。'

/**
 * Recognize the two access pages DSH itself can render instead of the app:
 * the bare `forbidden` body from its Host/Origin fence and the 401 sign-in
 * page. Return undefined for ordinary page content.
 */
export function diagnoseAccessFailure(pageText: string): string | undefined {
  const text = String(pageText).trim()
  if (/^forbidden$/i.test(text)) return FORBIDDEN_MESSAGE
  if (/Connect to this Host|连接到此 Host|dsh web authentication required/i.test(text)) return LOGIN_MESSAGE
  return undefined
}
