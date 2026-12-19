import { readFile, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { DEFAULT_RULES, RULES_FILE, RULE_LIMITS, buildIncrementalRulesExport, mergeRules } from './rules-core.ts'

export { DEFAULT_RULES, RULES_FILE, RULE_LIMITS, buildIncrementalRulesExport, mergeRules }

/**
 * Read optional 规则.json. A missing file is not an error; a malformed one is
 * reported to the caller and the default rules stay in effect.
 */
export async function loadRules(rootDir: any) {
  const file = join(rootDir, RULES_FILE)
  let raw
  try {
    raw = await readFile(file, 'utf8')
  } catch (error) {
    if (error && typeof error === 'object' && (error as any).code === 'ENOENT') {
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

  let info
  try {
    info = await stat(file)
  } catch {
    info = undefined
  }
  const bytes = Buffer.byteLength(raw, 'utf8')
  const sha256 = createHash('sha256').update(raw, 'utf8').digest('hex')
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
