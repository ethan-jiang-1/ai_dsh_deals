/**
 * Same-origin re-entry for the launch URL.
 *
 * DSH's Host/Origin fence refuses a browser request that carries
 * `Sec-Fetch-Site: cross-site` (for example a link clicked in another local
 * DSH Web page). The token plugin runs before the fence and exchanges the
 * launch token for a Cookie with a 303 to `./`; the redirected page request is
 * then refused because the navigation's initiator is still the other origin.
 *
 * The fix is a small bootstrap page served from the pre-admission
 * `webserver/request` waterfall for that one request shape: a GET on `/` with
 * exactly one `token` query parameter from a loopback Host whose browser
 * markers would fail the fence. The page only refreshes to the same URL with
 * a marker added. That second navigation is same-origin, so the normal token
 * exchange, Cookie, fence and authentication run unchanged. It grants no
 * access of its own and does not touch the Host fence for any other request.
 */

export const ENTRY_BOOTSTRAP_PARAM = 'deals-butler-entry'
export const ENTRY_BOOTSTRAP_VALUE = 'same-origin'

export interface EntryBootstrapRequest {
  method?: string | undefined
  url?: string | undefined
  headers?: Record<string, string | string[] | undefined> | undefined
}

function header(headers: EntryBootstrapRequest['headers'], name: string): string | undefined {
  const value = headers?.[name]
  return Array.isArray(value) ? value[0] : value
}

/** Same loopback classification as DSH's own Host fence (WHATWG URL hostname form). */
export function isLoopbackHostname(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const parts = hostname.split('.')
  return parts.length === 4
    && parts[0] === '127'
    && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}

/**
 * Whether this request is the blocked launch-token entry that needs the
 * same-origin bootstrap. Everything else (direct opens, same-origin requests,
 * routes other than `/`, requests without exactly one token, non-loopback
 * Hosts and the marked retry) keeps the normal DSH admission path.
 */
export function shouldBootstrapSameOriginEntry(request: EntryBootstrapRequest): boolean {
  if (request.method !== 'GET') return false
  let url: URL
  try {
    url = new URL(request.url ?? '/', 'http://dsh.invalid')
  } catch {
    return false
  }
  if (url.pathname !== '/') return false
  if (url.searchParams.getAll('token').length !== 1) return false
  if (url.searchParams.has(ENTRY_BOOTSTRAP_PARAM)) return false

  const host = header(request.headers, 'host')
  if (host === undefined) return false
  let hostUrl: URL
  try {
    hostUrl = new URL(`http://${host}`)
  } catch {
    return false
  }
  if (!isLoopbackHostname(hostUrl.hostname)) return false

  // Firefox labels the chat link click `same-site` (same host, another port)
  // but labels the token exchange's 303 to `/` as `cross-site`; Chrome can do
  // the same. Both are the blocked entry shape and need the same-origin hop.
  const site = header(request.headers, 'sec-fetch-site')
  if (site === 'cross-site' || site === 'same-site') return true
  const origin = header(request.headers, 'origin')
  if (origin === undefined) return false
  try {
    const originUrl = new URL(origin)
    if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') return true
    return originUrl.host !== hostUrl.host
  } catch {
    return true
  }
}

/** The same URL with the one-shot marker that lets the normal token exchange run. */
export function sameOriginEntryTarget(url: URL): URL {
  const target = new URL(url)
  target.searchParams.set(ENTRY_BOOTSTRAP_PARAM, ENTRY_BOOTSTRAP_VALUE)
  return target
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll("'", '&#39;')
}

/**
 * A dependency-free HTML document: meta refresh (no script required) plus a
 * visible link as the fallback. It never renders user-supplied HTML and sends
 * the token only to the same origin it was already sent to.
 */
export function buildEntryBootstrapHtml(url: URL): string {
  const target = sameOriginEntryTarget(url)
  // A relative target keeps this page on whatever origin actually served it;
  // the request URL handed to the WebServer waterfall is path-only.
  const href = escapeHtml(`${target.pathname}${target.search}`)
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    `<meta http-equiv="refresh" content="0; url=${href}">`,
    '<title>正在打开生意管家…</title>',
    '</head>',
    '<body>',
    '<p>正在打开生意管家…</p>',
    `<p><a href="${href}">如果没有自动跳转，点这里继续</a></p>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}
