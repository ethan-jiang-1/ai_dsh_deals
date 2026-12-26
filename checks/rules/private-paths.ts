import { readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { walkTsFiles } from '../lib/shared-fs.ts'

/**
 * Repository-owned host paths must not depend on a developer's home directory.
 * Synthetic placeholders (`boss`, `user`, `example`, `Shared`) are allowed in
 * fixtures; real user homes are not. A resolved DSH install is discovered from
 * PATH by `resolveInstalledDshPackageDir()` in `tools/harness/dsh-install.ts`.
 */
const PRIVATE_HOST_PATH_RE = /(?:[A-Za-z]:[\\/]Users[\\/]|\/(?:Users|home)\/)(?!(?:boss|user|example|Shared)(?:[\\/]|$))[^\\/\s"'`]+[\\/]/

export interface PrivateHostPathsReport {
  readonly scanned: number
  readonly problems: string[]
}

export function verifyPrivateHostPaths(root: string): PrivateHostPathsReport {
  const problems: string[] = []
  const files = walkTsFiles(root)
  for (const file of files) {
    const rel = relative(root, file).replaceAll('\\', '/')
    const lines = readFileSync(file, 'utf8').split('\n')
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? ''
      if (!PRIVATE_HOST_PATH_RE.test(line)) continue
      problems.push(
        `${rel}:${index + 1}: [no-private-host-path] 绝对本机路径依赖；改用 resolveInstalledDshPackageDir()（tools/harness/dsh-install.ts）或 os.tmpdir()/仓库相对路径`,
      )
    }
  }
  return { scanned: files.length, problems }
}
