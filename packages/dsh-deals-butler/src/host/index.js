import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { isAbsolute, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeAsOf, parseIsoDate, parseQuarter } from '../engine/dates.js'
import { buildHomeSnapshot } from '../engine/home.js'

const PACKAGE_ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))))
const HOME_PATH = '/deals-butler/snapshot'

export const name = 'deals-butler'
export const inject = ['webServer']

/**
 * Resolve the one data folder the owner-only home panel reads. It tries the
 * repo-relative demo folder and then cwd/生意管家 as fallbacks; an installation
 * moved into a profile should not rely on those, so a deployment sets
 * `config.dataDir` or `DEALS_DATA_DIR` (the harness start command defaults the
 * environment to this repository's demo folder).
 *
 * @param {{ dataDir?: string } | undefined} config
 */
export function resolveDataDir(config) {
  const configured = typeof config?.dataDir === 'string' ? config.dataDir.trim() : ''
  if (configured !== '') return isAbsolute(configured) ? resolve(configured) : resolve(process.cwd(), configured)
  const env = typeof process.env.DEALS_DATA_DIR === 'string' ? process.env.DEALS_DATA_DIR.trim() : ''
  if (env !== '') return isAbsolute(env) ? resolve(env) : resolve(process.cwd(), env)
  const demo = resolve(PACKAGE_ROOT, '..', '..', 'deals-workspace', '生意管家')
  if (existsSync(demo)) return demo
  const cwdCandidate = resolve(process.cwd(), '生意管家')
  if (existsSync(cwdCandidate)) return cwdCandidate
  return demo
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

/**
 * Host half: one owner-only, read-only full-snapshot resource for the home
 * panel. It does not accept a path from the request and never writes data.
 *
 * @param {any} ctx
 * @param {{ dataDir?: string }} [config]
 */
export function apply(ctx, config = {}) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: HOME_PATH,
    auth: 'required',
    resource: async (request, peer) => {
      if (peer?.principal.kind !== 'owner') {
        return jsonResponse({ ok: false, code: 'FORBIDDEN', message: '只有老板（owner）可以读取这份快照。' }, 403)
      }
      const url = new URL(request.url)
      const asOfParam = url.searchParams.get('asOf') ?? undefined
      const quarterParam = url.searchParams.get('quarter') ?? undefined
      if (asOfParam !== undefined && parseIsoDate(asOfParam) === null) {
        return jsonResponse({ ok: false, code: 'INVALID_AS_OF', message: 'asOf 必须是有效的 YYYY-MM-DD 日期。' }, 400)
      }
      if (quarterParam !== undefined) {
        try {
          parseQuarter(quarterParam)
        } catch (error) {
          return jsonResponse({ ok: false, code: 'INVALID_QUARTER', message: error instanceof Error ? error.message : String(error) }, 400)
        }
      }

      const dataDir = resolveDataDir(config)
      let info
      try {
        info = await stat(dataDir)
      } catch {
        return jsonResponse({
          ok: false,
          code: 'DATA_DIR_NOT_FOUND',
          dataDir,
          message: '没有找到数据目录；把「生意管家」文件夹放到工作区，或在插件配置里设置 dataDir。',
        })
      }
      if (!info.isDirectory()) {
        return jsonResponse({
          ok: false,
          code: 'DATA_DIR_NOT_DIRECTORY',
          dataDir,
          message: '插件配置的数据目录不是文件夹。',
        })
      }
      try {
        const asOf = normalizeAsOf(asOfParam)
        const payload = await buildHomeSnapshot(dataDir, { asOf, ...(quarterParam === undefined ? {} : { quarter: quarterParam }) })
        return jsonResponse({ ok: true, ...payload })
      } catch (error) {
        return jsonResponse({
          ok: false,
          code: 'SNAPSHOT_FAILED',
          message: error instanceof Error ? error.message : String(error),
        }, 500)
      }
    },
  }), `deals-butler: GET ${HOME_PATH}`)
}

export { HOME_PATH }
