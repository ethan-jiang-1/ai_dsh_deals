/**
 * Strictly read-only diagnostic health check for the isolated deals-butler harness.
 * Never writes, creates directories, touches `~/.dsh`, or modifies any profile.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { findChromePath } from './chrome.ts'

export type DoctorCheckStatus = 'ok' | 'warn' | 'fail'

export interface DoctorCheckItem {
  readonly name: 'node' | 'dsh' | 'bundle' | 'harnessHome' | 'demoData' | 'chrome'
  readonly status: DoctorCheckStatus
  readonly detail: string
  readonly fix?: string
}

export interface HarnessDoctorReport {
  readonly ok: boolean
  readonly home: string
  readonly profile: string
  readonly checks: readonly DoctorCheckItem[]
}

export interface HarnessDoctorOptions {
  readonly repoRoot?: string
  readonly home?: string
  readonly profile?: string
  readonly requireProfile?: boolean
}

function lstatOrNull(targetPath: string) {
  try {
    return lstatSync(targetPath)
  } catch (error) {
    if (error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw error
  }
}

const DEFAULT_NODE_ENGINE = '^24.22.3 || >=26.13.1'
const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const COMPARATOR_RE = /^(>=|<=|>|<|\^|=)?(\d+)\.(\d+)\.(\d+)$/

function parseSemver(raw: string): [number, number, number] | null {
  const m = SEMVER_RE.exec(raw.trim())
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

function compareSemver(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return 1
    if (a[i] < b[i]) return -1
  }
  return 0
}

function matchesComparator(cur: readonly [number, number, number], token: string): boolean {
  const m = COMPARATOR_RE.exec(token)
  if (!m) return false
  const op = m[1] ?? '='
  const target: [number, number, number] = [Number(m[2]), Number(m[3]), Number(m[4])]
  const cmp = compareSemver(cur, target)
  if (op === '>=') return cmp >= 0
  if (op === '>') return cmp > 0
  if (op === '<=') return cmp <= 0
  if (op === '<') return cmp < 0
  if (op === '=') return cmp === 0
  if (cmp < 0) return false
  if (target[0] > 0) return compareSemver(cur, [target[0] + 1, 0, 0]) < 0
  if (target[1] > 0) return compareSemver(cur, [0, target[1] + 1, 0]) < 0
  return compareSemver(cur, [0, 0, target[2]]) === 0
}

export function satisfiesNodeEngine(current: string, rangeSpec: string): boolean {
  const cur = parseSemver(current)
  if (!cur) return false
  const branches = rangeSpec.split('||').map((branch) => branch.trim())
  if (branches.length === 0 || branches.some((branch) => branch === '')) return false
  for (const branch of branches) {
    const tokens = branch.split(/\s+/).filter(Boolean)
    if (tokens.length === 0) return false
    if (tokens.every((token) => !COMPARATOR_RE.test(token) ? false : matchesComparator(cur, token))) {
      return true
    }
  }
  return false
}

function isInsideLexical(baseDir: string, targetPath: string): boolean {
  const rel = relative(resolve(baseDir), resolve(targetPath))
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/** Check symlinked path segments strictly BELOW `baseDir` (never flagging `baseDir` itself or OS symlinks above it). */
function symlinkedSegmentBelowBase(baseDir: string, targetPath: string): string | null {
  const base = resolve(baseDir)
  let current = resolve(targetPath)
  while (current !== base) {
    const entry = lstatOrNull(current)
    if (entry !== null && entry.isSymbolicLink()) return current
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
  return null
}

function readCurrentDshMeta(repoRoot: string): { verified: string; node: string } {
  const file = join(repoRoot, 'docs', 'verification', 'current-dsh.json')
  if (!existsSync(file)) return { verified: '', node: DEFAULT_NODE_ENGINE }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { verified?: unknown; node?: unknown }
    return {
      verified: typeof parsed.verified === 'string' ? parsed.verified : '',
      node: typeof parsed.node === 'string' ? parsed.node : DEFAULT_NODE_ENGINE,
    }
  } catch {
    return { verified: '', node: DEFAULT_NODE_ENGINE }
  }
}

export function runHarnessDoctor(options: HarnessDoctorOptions = {}): HarnessDoctorReport {
  const repoRoot = resolve(options.repoRoot ?? process.cwd())
  const home = resolve(options.home ?? join(repoRoot, 'runtime', 'harness-home'))
  const profile = options.profile ?? 'business-butler'
  const requireProfile = options.requireProfile === true
  const expected = readCurrentDshMeta(repoRoot)
  const checks: DoctorCheckItem[] = []

  // 1. Node version
  const nodeOk = satisfiesNodeEngine(process.versions.node, expected.node)
  checks.push(nodeOk
    ? { name: 'node', status: 'ok', detail: `v${process.versions.node} (meets ${expected.node})` }
    : { name: 'node', status: 'fail', detail: `v${process.versions.node} < ${expected.node}`, fix: `升级 Node 至 ${expected.node}` })

  // 2. Installed DSH CLI (require exact version token, reject empty stdout or substring collision like rc.40 vs rc.4)
  const dshRes = spawnSync('dsh', ['--version'], { encoding: 'utf8' })
  if (dshRes.error || dshRes.status !== 0) {
    checks.push({
      name: 'dsh',
      status: 'fail',
      detail: dshRes.error ? dshRes.error.message : `dsh --version exited ${dshRes.status}`,
      fix: '确认已安装 @deepseek-ai/dsh 且 dsh 在 PATH 中',
    })
  } else {
    const rawOut = `${dshRes.stdout ?? ''}`.trim()
    const tokenMatch = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/.exec(rawOut)
    const token = tokenMatch ? tokenMatch[1] : ''
    if (token === '') {
      checks.push({
        name: 'dsh',
        status: 'warn',
        detail: `dsh --version returned no semver token (${JSON.stringify(rawOut)})`,
        fix: '检查 PATH 中的 dsh 可执行文件是否正常',
      })
    } else if (expected.verified && token !== expected.verified) {
      checks.push({
        name: 'dsh',
        status: 'warn',
        detail: `installed ${token}, repo verified ${expected.verified}`,
        fix: '若升级了 DSH，请复跑 pnpm check:full 并更新 docs/verification/current-dsh.json',
      })
    } else {
      checks.push({ name: 'dsh', status: 'ok', detail: token })
    }
  }

  // 3. Built plugin bundle outputs (non-symlink lib/ & subdirs, non-empty regular files, valid JS syntax)
  const libDir = join(repoRoot, 'packages', 'dsh-deals-butler', 'lib')
  const libStat = lstatOrNull(libDir)
  const bundleIssues: string[] = []
  if (libStat === null) {
    bundleIssues.push('packages/dsh-deals-butler/lib missing')
  } else if (libStat.isSymbolicLink() || !libStat.isDirectory()) {
    bundleIssues.push('packages/dsh-deals-butler/lib is a symlink or not a directory')
  } else {
    for (const sub of ['host', 'client', 'tools']) {
      const subDir = join(libDir, sub)
      const subStat = lstatOrNull(subDir)
      const rel = `packages/dsh-deals-butler/lib/${sub}/index.js`
      if (subStat === null) {
        bundleIssues.push(`${rel} missing`)
        continue
      }
      if (subStat.isSymbolicLink() || !subStat.isDirectory()) {
        bundleIssues.push(`packages/dsh-deals-butler/lib/${sub} is a symlink or not a directory`)
        continue
      }
      const abs = join(subDir, 'index.js')
      const lst = lstatOrNull(abs)
      if (lst === null) {
        bundleIssues.push(`${rel} missing`)
        continue
      }
      if (lst.isSymbolicLink() || !lst.isFile()) {
        bundleIssues.push(`${rel} is not a regular non-symlink file`)
        continue
      }
      if (statSync(abs).size <= 0) {
        bundleIssues.push(`${rel} is empty`)
        continue
      }
      const syntax = spawnSync(process.execPath, ['--check', abs], { encoding: 'utf8' })
      if (syntax.status !== 0) {
        bundleIssues.push(`${rel} failed syntax check`)
      }
    }
    // Check src/ <-> lib/ freshness when src/ exists (prevents silent stale-build doctor passes).
    const srcDir = join(repoRoot, 'packages', 'dsh-deals-butler', 'src')
    const srcStat = lstatOrNull(srcDir)
    if (bundleIssues.length === 0 && srcStat !== null && !srcStat.isSymbolicLink() && srcStat.isDirectory()) {
      const MTIME_TOLERANCE_MS = 50
      const collectTsFiles = (dir: string, out: string[]): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name)
          if (entry.isDirectory()) collectTsFiles(full, out)
          else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) out.push(full)
        }
      }
      for (const sub of ['host', 'tools', 'engine']) {
        const subSrc = join(srcDir, sub)
        if (!existsSync(subSrc)) continue
        const tsFiles: string[] = []
        collectTsFiles(subSrc, tsFiles)
        tsFiles.sort()
        for (const tsFile of tsFiles) {
          const relFromSrc = relative(srcDir, tsFile).replaceAll('\\', '/')
          const jsFile = join(libDir, relFromSrc.replace(/\.ts$/, '.js'))
          const jsStat = lstatOrNull(jsFile)
          if (jsStat === null || !jsStat.isFile()) {
            bundleIssues.push(`packages/dsh-deals-butler/lib/${relFromSrc.replace(/\.ts$/, '.js')} missing for src/${relFromSrc}`)
            break
          }
          if (jsStat.mtimeMs + MTIME_TOLERANCE_MS < statSync(tsFile).mtimeMs) {
            bundleIssues.push(`stale lib/ artifact: src/${relFromSrc} is newer than lib/${relFromSrc.replace(/\.ts$/, '.js')}`)
            break
          }
        }
      }
      const clientSrc = join(srcDir, 'client')
      const clientBundle = join(libDir, 'client', 'index.js')
      if (existsSync(clientSrc) && existsSync(clientBundle)) {
        const clientTsFiles: string[] = []
        collectTsFiles(clientSrc, clientTsFiles)
        clientTsFiles.sort()
        const bundleMtime = statSync(clientBundle).mtimeMs
        for (const tsFile of clientTsFiles) {
          if (bundleMtime + MTIME_TOLERANCE_MS < statSync(tsFile).mtimeMs) {
            const relFromSrc = relative(srcDir, tsFile).replaceAll('\\', '/')
            bundleIssues.push(`stale lib/ artifact: src/${relFromSrc} is newer than lib/client/index.js`)
            break
          }
        }
      }
    }
  }
  checks.push(bundleIssues.length === 0
    ? { name: 'bundle', status: 'ok', detail: 'lib/{host,client,tools}/index.js present, non-empty, and valid JS' }
    : { name: 'bundle', status: 'fail', detail: bundleIssues.join('; '), fix: '运行 pnpm build 重新构建插件产物' })

  // 4. Isolated harness home & profile integrity (strictly read-only, catches dangling symlinks via lstat)
  const homeStat = lstatOrNull(home)
  const profilesDir = join(home, 'profiles')
  const profilesStat = homeStat !== null && !homeStat.isSymbolicLink() && homeStat.isDirectory()
    ? lstatOrNull(profilesDir)
    : null
  const profileDir = join(profilesDir, profile)
  const profileStat = profilesStat !== null && !profilesStat.isSymbolicLink() && profilesStat.isDirectory()
    ? lstatOrNull(profileDir)
    : null
  const profileManifest = join(profileDir, 'package.json')
  const manifestStat = profileStat !== null && !profileStat.isSymbolicLink() && profileStat.isDirectory()
    ? lstatOrNull(profileManifest)
    : null
  const inRepoHome = isInsideLexical(repoRoot, home)
  const repoSym = inRepoHome ? symlinkedSegmentBelowBase(repoRoot, home) : null

  if ((homeStat !== null && homeStat.isSymbolicLink()) || (profilesStat !== null && profilesStat.isSymbolicLink()) || repoSym !== null) {
    const badPath = (homeStat !== null && homeStat.isSymbolicLink())
      ? home
      : ((profilesStat !== null && profilesStat.isSymbolicLink()) ? profilesDir : repoSym)
    checks.push({
      name: 'harnessHome',
      status: 'fail',
      detail: `符号链接路径拒绝：${badPath}`,
      fix: '将隔离 harness home 改为真实目录（禁止符号链接）',
    })
  } else if (homeStat !== null && !homeStat.isDirectory()) {
    checks.push({
      name: 'harnessHome',
      status: 'fail',
      detail: `harness home 不是目录：${home}`,
      fix: '移除异常文件后重跑 pnpm harness setup',
    })
  } else if (profilesStat !== null && !profilesStat.isDirectory()) {
    checks.push({
      name: 'harnessHome',
      status: 'fail',
      detail: `profiles 路径不是目录：${profilesDir}`,
      fix: '移除异常文件后重跑 pnpm harness setup',
    })
  } else if (profileStat !== null) {
    let escaped = false
    if (!profileStat.isSymbolicLink() && profileStat.isDirectory()) {
      try {
        const homeReal = realpathSync(home)
        const profReal = realpathSync(profileDir)
        escaped = profReal !== homeReal && !profReal.startsWith(`${homeReal}${sep}`)
      } catch {
        escaped = true
      }
    }
    if (profileStat.isSymbolicLink() || !profileStat.isDirectory() || escaped) {
      checks.push({
        name: 'harnessHome',
        status: 'fail',
        detail: `profile 目录为符号链接、非目录或越界：${profileDir}`,
        fix: '移除异常 profile 后重跑 pnpm harness setup',
      })
    } else if (manifestStat === null) {
      checks.push({
        name: 'harnessHome',
        status: 'fail',
        detail: `profile 目录不完整（缺少 package.json）：${profileDir}`,
        fix: '移除残缺目录后重跑 pnpm harness setup',
      })
    } else if (manifestStat.isSymbolicLink() || !manifestStat.isFile()) {
      checks.push({
        name: 'harnessHome',
        status: 'fail',
        detail: `profile package.json 为符号链接或非普通文件：${profileManifest}`,
        fix: '修复或重建隔离 profile：pnpm harness setup',
      })
    } else {
      try {
        const parsed = JSON.parse(readFileSync(profileManifest, 'utf8')) as unknown
        const isPlainObj = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
        const deps = isPlainObj ? (parsed as Record<string, unknown>).dependencies : null
        const hasPluginDep = deps !== null && typeof deps === 'object' && !Array.isArray(deps)
          && typeof (deps as Record<string, unknown>)['@local/dsh-deals-butler'] === 'string'
        if (!isPlainObj) {
          checks.push({
            name: 'harnessHome',
            status: 'fail',
            detail: `profile package.json 必须是 JSON 对象：${profileManifest}`,
            fix: '修复或重建隔离 profile：pnpm harness setup',
          })
        } else if (!hasPluginDep) {
          checks.push({
            name: 'harnessHome',
            status: 'fail',
            detail: `profile package.json 缺少 @local/dsh-deals-butler 依赖：${profileManifest}`,
            fix: '运行 pnpm harness setup 重新安装插件',
          })
        } else {
          checks.push({ name: 'harnessHome', status: 'ok', detail: `profile ${profile} ready under ${home}` })
        }
      } catch {
        checks.push({
          name: 'harnessHome',
          status: 'fail',
          detail: `profile package.json 无法解析：${profileManifest}`,
          fix: '修复或重建隔离 profile：pnpm harness setup',
        })
      }
    }
  } else {
    checks.push({
      name: 'harnessHome',
      status: requireProfile ? 'fail' : 'warn',
      detail: `profile ${profile} not yet initialized under ${home}`,
      fix: '首次启动前运行 pnpm harness setup',
    })
  }

  // 5. Demo fixture workspace
  const demoDir = join(repoRoot, 'deals-workspace', '生意管家')
  const demoCore = [
    join(demoDir, '销售', '商机表.csv'),
    join(demoDir, '销售', '目标.csv'),
    join(demoDir, '报价', '报价单.csv'),
  ]
  const missingDemo = demoCore.filter((p) => !existsSync(p) && !existsSync(p.replace(/\.csv$/, '.xlsx')))
  checks.push(existsSync(demoDir) && missingDemo.length === 0
    ? { name: 'demoData', status: 'ok', detail: 'deals-workspace/生意管家 core tables readable' }
    : { name: 'demoData', status: 'fail', detail: existsSync(demoDir) ? `missing core tables: ${missingDemo.map((p) => p.slice(repoRoot.length + 1)).join(', ')}` : 'deals-workspace/生意管家 missing', fix: '确认仓库演示夹具 deals-workspace/生意管家 完整' })

  // 6. Chrome availability (only warn — headless probes need Chrome; engine/host/CLI do not)
  const chrome = findChromePath()
  checks.push(chrome
    ? { name: 'chrome', status: 'ok', detail: chrome }
    : { name: 'chrome', status: 'warn', detail: 'Chrome not found on PATH', fix: '运行页面探针前安装 Chrome 或设置 CHROME_PATH' })

  return {
    ok: checks.every((c) => c.status !== 'fail'),
    home,
    profile,
    checks,
  }
}
