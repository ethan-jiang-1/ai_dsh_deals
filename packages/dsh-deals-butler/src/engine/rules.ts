import { recordRulesRead } from './read-audit.ts'
import { lstat, readFile, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { DEFAULT_RULES, RULES_FILE, RULE_LIMITS, buildIncrementalRulesExport, mergeRules } from './rules-core.ts'
import { confineRootDir, isPathInside, realpathInside } from './safe-path.ts'

export { DEFAULT_RULES, RULES_FILE, RULE_LIMITS, buildIncrementalRulesExport, mergeRules }

const MAX_RULES_BYTES = 5 * 1024 * 1024

export type RulesSource =
  | { readonly file: string; readonly status: 'missing'; readonly reason?: undefined; readonly bytes?: undefined; readonly sha256?: undefined; readonly modifiedAt?: undefined }
  | { readonly file: string; readonly status: 'error'; readonly reason: string; readonly bytes?: number; readonly sha256?: string; readonly modifiedAt?: string }
  | { readonly file: string; readonly status: 'read'; readonly bytes: number; readonly sha256: string; readonly modifiedAt?: string; readonly reason?: undefined }

export interface LoadRulesResult {
  readonly rules: ReturnType<typeof mergeRules>['rules']
  readonly overrides: Record<string, unknown>
  readonly warnings: string[]
  readonly source: RulesSource
}

/**
 * Read optional 规则.json confined to `rootDir`. A missing file is not an
 * error; escaping symlinks, non-regular files, oversized files, and malformed
 * JSON are reported to the caller and the default rules stay in effect.
 */
export async function loadRules(rootDir: string): Promise<LoadRulesResult> {
  recordRulesRead()
  const file = join(rootDir, RULES_FILE)
  if (!isPathInside(rootDir, file)) {
    const reason = '规则.json 路径不在数据目录内，已跳过'
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [reason],
      source: { file: RULES_FILE, status: 'error', reason },
    }
  }
  try {
    await lstat(file)
  } catch (error) {
    const errCode = error && typeof error === 'object' && 'code' in error ? (error as { code?: unknown }).code : undefined
    if (errCode === 'ENOENT') {
      return {
        rules: structuredClone(DEFAULT_RULES),
        overrides: {},
        warnings: [],
        source: { file: RULES_FILE, status: 'missing' },
      }
    }
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [`读取规则文件失败：${error instanceof Error ? error.message : String(error)}`],
      source: { file: RULES_FILE, status: 'error', reason: '读取失败' },
    }
  }

  let realRoot: string
  let realFile: string
  try {
    realRoot = await confineRootDir(rootDir)
    realFile = await realpathInside(realRoot, file)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    const reason = msg.includes('允许目录之外')
      ? '规则.json 经符号链接指向数据目录之外，已跳过'
      : `无法解析规则文件真实路径：${msg}`
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [reason],
      source: { file: RULES_FILE, status: 'error', reason },
    }
  }

  let info
  try {
    info = await stat(realFile)
  } catch (error) {
    const reason = `读取规则文件信息失败：${error instanceof Error ? error.message : String(error)}`
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [reason],
      source: { file: RULES_FILE, status: 'error', reason },
    }
  }
  if (!info.isFile()) {
    const reason = '规则.json 不是普通文件，已跳过'
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [reason],
      source: { file: RULES_FILE, status: 'error', reason },
    }
  }
  if (info.size > MAX_RULES_BYTES) {
    const reason = `规则.json 超过 5MB，已跳过（实际 ${info.size} 字节）`
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [reason],
      source: { file: RULES_FILE, status: 'error', reason },
    }
  }

  let rawBuffer: Buffer
  try {
    rawBuffer = await readFile(realFile)
  } catch (error) {
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [`读取规则文件失败：${error instanceof Error ? error.message : String(error)}`],
      source: { file: RULES_FILE, status: 'error', reason: '读取失败' },
    }
  }
  if (rawBuffer.length > MAX_RULES_BYTES) {
    const reason = `规则.json 超过 5MB，已跳过（实际 ${rawBuffer.length} 字节）`
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [reason],
      source: { file: RULES_FILE, status: 'error', reason },
    }
  }

  const raw = rawBuffer.toString('utf8')
  const bytes = rawBuffer.length
  const sha256 = createHash('sha256').update(rawBuffer).digest('hex')
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    return {
      rules: structuredClone(DEFAULT_RULES),
      overrides: {},
      warnings: [`规则.json 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`],
      source: {
        file: RULES_FILE,
        status: 'error',
        bytes,
        sha256,
        ...(info === undefined ? {} : { modifiedAt: info.mtime.toISOString() }),
        reason: 'JSON 解析失败，已使用默认规则',
      },
    }
  }
  const { rules, warnings } = mergeRules(parsed)
  const overrides = buildIncrementalRulesExport(parsed, {})
  return {
    rules,
    overrides,
    warnings,
    source: {
      file: RULES_FILE,
      status: 'read',
      bytes,
      sha256,
      ...(info === undefined ? {} : { modifiedAt: info.mtime.toISOString() }),
    },
  }
}
