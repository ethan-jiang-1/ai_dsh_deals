/**
 * Reusable production-style read-only CLI-to-MCP execution runtime.
 *
 * Security invariants:
 * - Static allowlist of read-only subcommands only.
 * - `execFile(..., { shell: false, timeout: 10_000, maxBuffer: 2 MiB })`.
 * - Rejects leading `-` (option injection), control chars, and unknown keys.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const MAX_CLI_ARG_LEN = 256
const MAX_CLI_TIMEOUT_MS = 10_000
const MAX_CLI_BUFFER_BYTES = 2 * 1024 * 1024

export interface ReadOnlyCliCommandSpec {
  readonly exe: string
  readonly fixedArgs: readonly string[]
  readonly allowedArgKeys: readonly string[]
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) return true
  }
  return false
}

export function validateSafeCliArgValue(raw: unknown): { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string } {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'CLI 参数必须是字符串' }
  }
  if (raw.length > MAX_CLI_ARG_LEN || hasControlChars(raw)) {
    return { ok: false, message: 'CLI 参数包含非法控制字符或超过长度上限' }
  }
  const trimmed = raw.trim()
  if (trimmed.startsWith('-')) {
    return { ok: false, message: 'CLI 参数禁止以连字符开头（防选项注入）' }
  }
  return { ok: true, value: trimmed }
}

export async function runAllowlistedReadOnlyCli(
  spec: ReadOnlyCliCommandSpec,
  args: Readonly<Record<string, unknown>>,
  extraEnv: Readonly<Record<string, string | undefined>> = {},
): Promise<{ readonly ok: true; readonly stdout: string } | { readonly ok: false; readonly message: string }> {
  const allowedKeys = new Set(spec.allowedArgKeys)
  const positionalArgs: string[] = []
  for (const [key, val] of Object.entries(args)) {
    if (!allowedKeys.has(key)) {
      return { ok: false, message: `不允许的 CLI 参数字段：${key}` }
    }
    if (val === undefined || val === null || val === '') continue
    const checked = validateSafeCliArgValue(val)
    if (!checked.ok) return checked
    if (checked.value !== '') positionalArgs.push(checked.value)
  }

  try {
    const { stdout } = await execFileAsync(spec.exe, [...spec.fixedArgs, ...positionalArgs], {
      shell: false,
      timeout: MAX_CLI_TIMEOUT_MS,
      maxBuffer: MAX_CLI_BUFFER_BYTES,
      encoding: 'utf8',
      env: { ...process.env, ...extraEnv },
    })
    return { ok: true, stdout }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'CLI 执行失败',
    }
  }
}
