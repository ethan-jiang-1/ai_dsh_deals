import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const TRACKED_FORBIDDEN: ReadonlyArray<{ pattern: RegExp; reason: string; allow?: RegExp }> = [
  { pattern: /(^|\/)(node_modules|\.pnpm-store)(\/|$)/, reason: '依赖目录（node_modules/.pnpm-store）不能进 git' },
  { pattern: /(^|\/)runtime\/(?!README\.md$)/, reason: 'runtime/ 只允许 README.md 进 git' },
  { pattern: /(^|\/)\.DS_Store$/, reason: '.DS_Store 不能进 git' },
  { pattern: /(^|\/)(\.env)(\.|$)/i, reason: '本地环境文件不能进 git' },
  { pattern: /(^|\/)(?:\.credentials\.ya?ml|inherited-model\.patch\.ya?ml)$/i, reason: '本地凭据/模型继承配置不能进 git' },
  { pattern: /\.(?:log|tsbuildinfo|cpuprofile|heapprofile|tgz|pem|key)$/i, reason: '生成的日志/缓存/凭据不能进 git' },
  { pattern: /(^|\/)(coverage|\.nyc_output|\.cache|\.vite|_dist|dist|\.idea|\.vscode)\//, reason: '生成物/本地 IDE 目录不能进 git' },
  { pattern: /(^|\/)lib\/.*\.(?:js|mjs|cjs|jsx|map)$/i, reason: 'DSH 加载的 lib/ 是 pnpm build 的生成物，手写或提交的 JavaScript/source map 不能进 git' },
  {
    pattern: /\.(?:csv|xlsx|xls)$/i,
    reason: '真实经营数据表不能进提交；只允许 deals-workspace/ 的合成演示夹具',
    allow: /^deals-workspace\//,
  },
]

/**
 * Check the tracked file list, not the working tree: a generated file that is
 * ignored is fine, while a generated file that was force-added is the real
 * hazard. Skips cleanly outside a git checkout so the gate remains usable for
 * source tarballs.
 *
 * @param {{ root?: string }} [options]
 * @returns {{ skipped: boolean, problems: string[], tracked: number }}
 */
export function verifyTrackedHygiene({ root = process.cwd() } = {}) {
  const problems: any[] = []
  if (!existsSync(join(root, '.git'))) return { skipped: true, problems, tracked: 0 }
  const result = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  if (result.error || result.status !== 0) {
    return { skipped: false, problems: [`git ls-files 失败：${result.error?.message ?? result.stderr ?? `exit ${result.status}`}`], tracked: 0 }
  }
  const files = result.stdout.split('\0').filter(Boolean)
  for (const file of files) {
    for (const rule of TRACKED_FORBIDDEN) {
      if (rule.allow?.test(file)) continue
      if (rule.pattern.test(file)) {
        problems.push(`${file}: ${rule.reason}`)
        break
      }
    }
  }
  return { skipped: false, problems, tracked: files.length }
}
