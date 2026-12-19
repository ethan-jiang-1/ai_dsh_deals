import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { isAbsolute, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeAsOf, parseIsoDate, parseQuarter } from '../engine/dates.ts'
import { buildHomeSnapshot, findEvidenceById } from '../engine/home.ts'
import { readOriginalEvidence } from '../engine/evidence-view.ts'

const PACKAGE_ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))))
const HOME_PATH = '/deals-butler/snapshot'
const EVIDENCE_PATH = '/deals-butler/evidence'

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
export function resolveDataDir(config: any) {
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

/**
 * Demo is a fact supplied by the owner's config or the process environment,
 * never inferred from the data path. The harness start command sets
 * DEALS_DEMO=1 only when it defaults DEALS_DATA_DIR to the repository demo.
 *
 * @param {{ demo?: boolean } | undefined} config
 */
export function resolveDemo(config: any) {
  if (typeof config?.demo === 'boolean') return config.demo
  const env = typeof process.env.DEALS_DEMO === 'string' ? process.env.DEALS_DEMO.trim().toLowerCase() : ''
  return ['1', 'true', 'yes', 'on'].includes(env)
}

function jsonResponse(payload: any, status = 200) {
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
export function apply(ctx: any, config = {}) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: HOME_PATH,
    auth: 'required',
    resource: async (request: any, peer: any) => {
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
        const payload = await buildHomeSnapshot(dataDir, {
          asOf,
          demo: resolveDemo(config),
          ...(quarterParam === undefined ? {} : { quarter: quarterParam }),
        })
        const hasReadableData = [payload.overview, payload.health, payload.quotes].some((section) =>
          (section?.sources?.read ?? []).some((source: any) =>
            (source.kind === 'table' && !String(source.file ?? '').startsWith('财务/应收对账.'))
            || (source.kind === 'document' && source.origin === 'l1')))
        if (!hasReadableData) {
          return jsonResponse({
            ok: false,
            code: 'DATA_EMPTY',
            dataDir,
            message: '没有找到可读的生意数据；把包含 销售/ 表格的「生意管家」文件夹放到数据目录，或检查配置的数据目录。',
          })
        }
        const envDataDir = typeof process.env.DEALS_DATA_DIR === 'string' && process.env.DEALS_DATA_DIR.trim() !== ''
        const configDataDir = typeof (config as any)?.dataDir === 'string' && (config as any).dataDir.trim() !== ''
        const workspaceBinding = {
          dataDir,
          sharedViaEnv: envDataDir || configDataDir,
          expectedWorkspaceDir: dirname(dataDir),
        }
        return jsonResponse({ ok: true, workspaceBinding, ...payload })
      } catch (error) {
        return jsonResponse({
          ok: false,
          code: 'SNAPSHOT_FAILED',
          message: error instanceof Error ? error.message : String(error),
        }, 500)
      }
    },
  }), `deals-butler: GET ${HOME_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: EVIDENCE_PATH,
    auth: 'required',
    resource: async (request: any, peer: any) => {
      if (peer?.principal.kind !== 'owner') {
        return jsonResponse({ ok: false, code: 'FORBIDDEN', message: '只有老板（owner）可以读取这份证据。' }, 403)
      }
      const url = new URL(request.url)
      const id = url.searchParams.get('id') ?? ''
      if (!/^ev_[0-9a-f]{20}$/.test(id)) {
        return jsonResponse({ ok: false, code: 'INVALID_EVIDENCE_ID', message: '证据 ID 无效。' }, 400)
      }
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
        return jsonResponse({ ok: false, code: 'DATA_DIR_NOT_FOUND', dataDir, message: '没有找到数据目录，无法读取证据原文。' }, 404)
      }
      if (!info.isDirectory()) {
        return jsonResponse({ ok: false, code: 'DATA_DIR_NOT_DIRECTORY', dataDir, message: '插件配置的数据目录不是文件夹。' }, 404)
      }
      let snapshot
      try {
        snapshot = await buildHomeSnapshot(dataDir, {
          asOf: normalizeAsOf(asOfParam),
          demo: resolveDemo(config),
          ...(quarterParam === undefined ? {} : { quarter: quarterParam }),
        })
      } catch (error) {
        return jsonResponse({ ok: false, code: 'SNAPSHOT_FAILED', message: error instanceof Error ? error.message : String(error) }, 500)
      }
      const evidence = findEvidenceById(snapshot, id)
      if (evidence === null) {
        return jsonResponse({ ok: false, code: 'EVIDENCE_NOT_FOUND', message: '当前快照里没有这条证据；数据可能已变化，请重新读取后再试。' }, 404)
      }
      const result = await readOriginalEvidence(dataDir, evidence)
      if (!result.ok) {
        return jsonResponse({ ok: false, evidenceId: id, ...result }, result.code === 'EVIDENCE_KIND_UNSUPPORTED' ? 422 : 404)
      }
      return jsonResponse({ ok: true, evidenceId: id, ...result })
    },
  }), `deals-butler: GET ${EVIDENCE_PATH}`)
}

export { HOME_PATH, EVIDENCE_PATH }
