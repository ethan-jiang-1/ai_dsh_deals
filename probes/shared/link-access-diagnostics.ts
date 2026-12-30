/**
 * Pure option parsing and page classification for the Firefox link-access probe.
 *
 * The probe reproduces the real chat path in a throwaway headless Firefox: a
 * link on another local page points at the harness URL, the link is clicked
 * with user activation, and the result is classified before the same URL is
 * opened directly. Keeping the parsing and classification here makes the
 * evidence deterministic enough to unit test without a browser.
 */

export interface LinkAccessProbeOptions {
  url?: string
  screenshotDir?: string
  firefoxPath?: string
  keep: boolean
}

/** Parse the CLI flags the Firefox link-access probe accepts. */
export function parseLinkAccessProbeOptions(argv: readonly string[]): LinkAccessProbeOptions {
  let url: string | undefined
  let screenshotDir: string | undefined
  let firefoxPath: string | undefined
  let keep = false
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--') continue
    if (arg === '--keep') {
      keep = true
      continue
    }
    if (arg === '--url' || arg === '--screenshot-dir' || arg === '--firefox') {
      const value = argv[index + 1]
      if (value === undefined || value.trim() === '') throw new Error(`${arg} 需要一个值`)
      if (arg === '--url') url = value
      else if (arg === '--screenshot-dir') screenshotDir = value
      else firefoxPath = value
      index += 1
      continue
    }
    const matched = /^--(url|screenshot-dir|firefox)=(.*)$/.exec(arg)
    if (matched !== null) {
      const value = matched[2]
      if (value.trim() === '') throw new Error(`--${matched[1]} 需要一个值`)
      if (matched[1] === 'url') url = value
      else if (matched[1] === 'screenshot-dir') screenshotDir = value
      else firefoxPath = value
      continue
    }
    if (arg.startsWith('--')) throw new Error(`未知参数：${arg}`)
  }
  if (url === undefined) throw new Error('--url 需要一个已启动 harness 的 URL')
  const parsed = new URL(url)
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('--url 必须是 http(s) URL')
  return { url, screenshotDir, firefoxPath, keep }
}

export type LinkAccessPageKind = 'landing' | 'forbidden' | 'login' | 'other'

/** Tell the DSH access fence, the 生意管家 landing page, a login page and anything else apart. */
export function classifyLinkAccessPage(text: string): LinkAccessPageKind {
  const trimmed = String(text).trim()
  if (/^forbidden$/i.test(trimmed)) return 'forbidden'
  if (/Connect to this Host|连接到此 Host|dsh web authentication required/i.test(trimmed)) return 'login'
  if (
    trimmed.includes('生意管家')
    || trimmed.includes('眼前生意盘')
    || trimmed.includes('本周三问')
    || /Minke|Business butler|Deals at a glance|This week's three questions/i.test(trimmed)
  ) return 'landing'
  return 'other'
}

/** True only after the brief itself rendered, not while the loading shell is still visible. */
export function isLoadedLandingPage(text: string): boolean {
  const raw = String(text)
  if (classifyLinkAccessPage(raw) !== 'landing') return false
  return raw.includes('在谈待拍板')
    || raw.includes('Negotiating')
    || raw.includes('已排期应收')
    || raw.includes('Scheduled to collect')
    || raw.includes('钱够不够')
    || raw.includes('Is the quarter covered?')
}
